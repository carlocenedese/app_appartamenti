//! Putting in the system trash a PDF left in a Da_smistare whose bill is registered and whose copy
//! is filed (R610, user1 21 December 2026). This is the only code of the app that takes a file of
//! the user away: every check is made here, in one command, right before the trash, and on any
//! doubt or error the file stays. Never a permanent delete.

use crate::move_pdf::{is_pdf, real, sha256};
use crate::python_reader::ReadError;
use std::path::Path;

/// What became of the leftover; both refusals leave it where it is.
#[derive(Debug, PartialEq, Eq)]
pub enum TrashOutcome {
    Trashed,
    /// The leftover is not the PDF of the bill.
    NotTheFile,
    /// The filed copy is empty, has other bytes, or is the leftover itself (a hard link).
    NoCopy,
}

impl TrashOutcome {
    pub fn code(&self) -> &'static str {
        match self {
            TrashOutcome::Trashed => "trashed",
            TrashOutcome::NotTheFile => "not-the-file",
            TrashOutcome::NoCopy => "no-copy",
        }
    }
}

/// A regular file by its own entry: a link, whatever it points to, is refused.
fn not_a_link(raw: &Path) -> Result<(), ReadError> {
    match std::fs::symlink_metadata(raw) {
        Ok(meta) if meta.file_type().is_file() => Ok(()),
        _ => Err(ReadError::PathForbidden),
    }
}

/// Whether the real paths are `<group>/<apartment>/Da_smistare/<file>` and, in the same group,
/// `<group>/<apartment>/Bollette/…/<file>`; never in `_app` or `Riservato_proprietari`.
fn in_their_places(source: &Path, kept: &Path) -> bool {
    let Some(group) = source.ancestors().nth(3) else {
        return false;
    };
    let parts = |path: &Path| -> Option<Vec<String>> {
        let inside = path.strip_prefix(group).ok()?;
        inside
            .iter()
            .map(|part| part.to_str().map(str::to_ascii_lowercase))
            .collect()
    };
    let (Some(from), Some(to)) = (parts(source), parts(kept)) else {
        return false;
    };
    from[1] == "da_smistare"
        && to.len() >= 3
        && to[1] == "bollette"
        && !from
            .iter()
            .chain(&to)
            .any(|part| part == "_app" || part == "riservato_proprietari")
}

/// Puts `from` in the trash with `trash` when its SHA-256 is `file_hash` and `kept`, another file,
/// has the same bytes. Both absolute, existing, in the file scope after links are resolved, not
/// links themselves, `.pdf`, and in their places (`in_their_places`).
/// shortcut: a file swapped at `from` between the reading and the trash (microseconds) goes to the
/// trash too, from where it can be put back; closing that needs a trash that takes an open file,
/// which neither system has.
pub fn trash_checked(
    from: &str,
    kept: &str,
    file_hash: &str,
    allowed: &dyn Fn(&Path) -> bool,
    trash: &dyn Fn(&Path) -> Result<(), ReadError>,
) -> Result<TrashOutcome, ReadError> {
    let (from, kept) = (Path::new(from), Path::new(kept));
    not_a_link(from)?;
    not_a_link(kept)?;
    let source = real(from, false, allowed)?;
    let copy = real(kept, false, allowed)?;
    if !is_pdf(&source) || !is_pdf(&copy) || !in_their_places(&source, &copy) {
        return Err(ReadError::PathForbidden);
    }
    if source == copy || same_file::is_same_file(&source, &copy).map_err(|_| ReadError::Internal)? {
        return Ok(TrashOutcome::NoCopy);
    }
    let size = std::fs::metadata(&copy)
        .map_err(|_| ReadError::Internal)?
        .len();
    if size == 0 || sha256(&copy)? != file_hash {
        return Ok(TrashOutcome::NoCopy);
    }
    if sha256(&source)? != file_hash {
        return Ok(TrashOutcome::NotTheFile);
    }
    trash(&source)?;
    // The system said yes but the file is still there: it was not trashed.
    match std::fs::symlink_metadata(&source) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(TrashOutcome::Trashed),
        _ => Err(ReadError::Internal),
    }
}

/// The Trash of macOS, through `NSFileManager` (no Finder, so no permission to ask). On a volume
/// without a trash it fails and the file stays: it never deletes.
#[cfg(target_os = "macos")]
pub fn system_trash(path: &Path) -> Result<(), ReadError> {
    use objc2_foundation::{NSFileManager, NSURL};
    let url = NSURL::from_file_path(path).ok_or(ReadError::Internal)?;
    // No detail of the error: it holds the path.
    NSFileManager::defaultManager()
        .trashItemAtURL_resultingItemURL_error(&url, None)
        .map_err(|_| ReadError::Internal)
}

/// The Recycle Bin of Windows, through `IFileOperation`, which wants a single-threaded apartment:
/// a thread of its own. A file that cannot be recycled (a network drive) would be deleted for good
/// by the same call: `RecycleOnly` stops it before, and the file stays.
#[cfg(windows)]
pub fn system_trash(path: &Path) -> Result<(), ReadError> {
    let path = crate::python_reader::without_verbatim_drive(path.to_path_buf());
    std::thread::spawn(move || windows_bin::recycle(&path))
        .join()
        .ok()
        .and_then(Result::ok)
        .ok_or(ReadError::Internal)
}

/// No trash on other systems (the app is built for macOS and Windows only): the file stays.
#[cfg(not(any(target_os = "macos", windows)))]
pub fn system_trash(_path: &Path) -> Result<(), ReadError> {
    Err(ReadError::Internal)
}

#[cfg(windows)]
mod windows_bin {
    use std::path::Path;
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoCreateInstance,
        CoInitializeEx, CoUninitialize,
    };
    use windows::Win32::UI::Shell::{
        FOF_ALLOWUNDO, FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FOF_WANTNUKEWARNING,
        FOFX_EARLYFAILURE, FOFX_RECYCLEONDELETE, FileOperation, IFileOperation,
        IFileOperationProgressSink, IFileOperationProgressSink_Impl, IShellItem,
        SHCreateItemFromParsingName, TSF_DELETE_RECYCLE_IF_POSSIBLE,
    };
    use windows_core::{Error, HRESULT, HSTRING, PCWSTR, Ref, Result, implement};

    const E_ABORT: HRESULT = HRESULT(0x8000_4004_u32 as i32);

    pub fn recycle(path: &Path) -> Result<()> {
        // SAFETY: this thread is new and ours; every COM object of `operate` is dropped before
        // `CoUninitialize`.
        unsafe {
            CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).ok()?;
            let done = operate(path);
            CoUninitialize();
            done
        }
    }

    unsafe fn operate(path: &Path) -> Result<()> {
        unsafe {
            let operation: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
            operation.SetOperationFlags(
                FOFX_RECYCLEONDELETE
                    | FOF_ALLOWUNDO
                    | FOF_NOCONFIRMATION
                    | FOF_WANTNUKEWARNING
                    | FOF_SILENT
                    | FOF_NOERRORUI
                    | FOFX_EARLYFAILURE,
            )?;
            let item: IShellItem =
                SHCreateItemFromParsingName(&HSTRING::from(path.as_os_str()), None)?;
            let sink: IFileOperationProgressSink = RecycleOnly.into();
            operation.DeleteItem(&item, &sink)?;
            operation.PerformOperations()?;
            if operation.GetAnyOperationsAborted()?.as_bool() {
                return Err(Error::from_hresult(E_ABORT));
            }
            Ok(())
        }
    }

    /// Refuses, before anything is touched, a delete that would not go to the Recycle Bin.
    /// Documented by Microsoft: an error of `PreDeleteItem` cancels the delete
    /// (nf-shobjidl_core-ifileoperationprogresssink-predeleteitem) and its flag 0x80 means
    /// «Recycle on file delete, if possible» (ne-shobjidl_core-_transfer_source_flags). Not
    /// documented: that Windows clears it for a file too big for the bin, a drive without one or
    /// a bin turned off. For those `FOF_WANTNUKEWARNING`, which overrides part of
    /// `FOF_NOCONFIRMATION`, asks before destroying a file
    /// (nf-shobjidl_core-ifileoperation-setoperationflags). To be tried on a real Windows.
    #[implement(IFileOperationProgressSink)]
    struct RecycleOnly;

    impl IFileOperationProgressSink_Impl for RecycleOnly_Impl {
        fn PreDeleteItem(&self, flags: u32, _: Ref<IShellItem>) -> Result<()> {
            if flags & TSF_DELETE_RECYCLE_IF_POSSIBLE.0 as u32 == 0 {
                return Err(Error::from_hresult(E_ABORT));
            }
            Ok(())
        }
        fn StartOperations(&self) -> Result<()> {
            Ok(())
        }
        fn FinishOperations(&self, _: HRESULT) -> Result<()> {
            Ok(())
        }
        fn PreRenameItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> {
            Ok(())
        }
        fn PostRenameItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: &PCWSTR,
            _: HRESULT,
            _: Ref<IShellItem>,
        ) -> Result<()> {
            Ok(())
        }
        fn PreMoveItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: Ref<IShellItem>,
            _: &PCWSTR,
        ) -> Result<()> {
            Ok(())
        }
        fn PostMoveItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: Ref<IShellItem>,
            _: &PCWSTR,
            _: HRESULT,
            _: Ref<IShellItem>,
        ) -> Result<()> {
            Ok(())
        }
        fn PreCopyItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: Ref<IShellItem>,
            _: &PCWSTR,
        ) -> Result<()> {
            Ok(())
        }
        fn PostCopyItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: Ref<IShellItem>,
            _: &PCWSTR,
            _: HRESULT,
            _: Ref<IShellItem>,
        ) -> Result<()> {
            Ok(())
        }
        fn PostDeleteItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: HRESULT,
            _: Ref<IShellItem>,
        ) -> Result<()> {
            Ok(())
        }
        fn PreNewItem(&self, _: u32, _: Ref<IShellItem>, _: &PCWSTR) -> Result<()> {
            Ok(())
        }
        fn PostNewItem(
            &self,
            _: u32,
            _: Ref<IShellItem>,
            _: &PCWSTR,
            _: &PCWSTR,
            _: u32,
            _: HRESULT,
            _: Ref<IShellItem>,
        ) -> Result<()> {
            Ok(())
        }
        fn UpdateProgress(&self, _: u32, _: u32) -> Result<()> {
            Ok(())
        }
        fn ResetTimer(&self) -> Result<()> {
            Ok(())
        }
        fn PauseTimer(&self) -> Result<()> {
            Ok(())
        }
        fn ResumeTimer(&self) -> Result<()> {
            Ok(())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;
    use std::path::PathBuf;

    const PDF: &[u8] = b"%PDF bolletta";

    /// An invented group in a temporary folder: a leftover, its filed copy, and a fake trash that
    /// counts its calls and only then takes the file away.
    struct Group {
        root: PathBuf,
        hash: String,
        calls: Cell<u32>,
        broken: Cell<bool>,
    }

    impl Group {
        fn new(name: &str) -> Self {
            let root =
                std::env::temp_dir().join(format!("robin-trash-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            let mut group = Group {
                root,
                hash: String::new(),
                calls: Cell::new(0),
                broken: Cell::new(false),
            };
            group.put("gruppo/Casa/Da_smistare/a.pdf", PDF);
            group.put("gruppo/Casa/Bollette/Gas/2026/a.pdf", PDF);
            group.hash = sha256(&group.path(LEFT)).unwrap();
            group
        }
        fn path(&self, rel: &str) -> PathBuf {
            self.root.join(rel)
        }
        fn put(&self, rel: &str, bytes: &[u8]) {
            let path = self.path(rel);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, bytes).unwrap();
        }
        fn run(&self, from: &str, kept: &str) -> Result<TrashOutcome, ReadError> {
            let inside = std::fs::canonicalize(self.path("gruppo")).unwrap();
            trash_checked(
                self.path(from).to_str().unwrap(),
                self.path(kept).to_str().unwrap(),
                &self.hash,
                &|p| p.starts_with(&inside),
                &|p| {
                    self.calls.set(self.calls.get() + 1);
                    if self.broken.get() {
                        return Err(ReadError::Internal);
                    }
                    std::fs::remove_file(p).map_err(|_| ReadError::Internal)
                },
            )
        }
        /// Refused: the trash is never called and the leftover is still there.
        fn stays(&self, from: &str, kept: &str, expected: Result<TrashOutcome, ReadError>) {
            assert_eq!(self.run(from, kept), expected, "{from} / {kept}");
            assert_eq!(self.calls.get(), 0, "{from} / {kept}");
        }
    }

    impl Drop for Group {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.root);
        }
    }

    const LEFT: &str = "gruppo/Casa/Da_smistare/a.pdf";
    const FILED: &str = "gruppo/Casa/Bollette/Gas/2026/a.pdf";

    #[test]
    fn trashes_a_leftover_whose_filed_copy_has_the_same_bytes() {
        let g = Group::new("ok");
        assert_eq!(g.run(LEFT, FILED), Ok(TrashOutcome::Trashed));
        assert_eq!(g.calls.get(), 1);
        assert!(!g.path(LEFT).exists());
        assert_eq!(std::fs::read(g.path(FILED)).unwrap(), PDF);
        // Filed under another apartment of the group (a shared notice): its copy counts too.
        g.put("gruppo/Altra/Da_smistare/a.pdf", PDF);
        assert_eq!(
            g.run("gruppo/Altra/Da_smistare/a.pdf", FILED),
            Ok(TrashOutcome::Trashed)
        );
    }

    #[test]
    fn leaves_the_file_on_any_doubt_about_the_bytes() {
        let mut g = Group::new("bytes");
        g.put("gruppo/Casa/Da_smistare/altro.pdf", b"%PDF altro");
        g.put("gruppo/Casa/Bollette/vuoto.pdf", b"");
        g.put("gruppo/Casa/Bollette/diverso.pdf", b"%PDF altro");
        let forbidden = || Err(ReadError::PathForbidden);
        g.stays(
            "gruppo/Casa/Da_smistare/altro.pdf",
            FILED,
            Ok(TrashOutcome::NotTheFile),
        );
        g.stays(
            LEFT,
            "gruppo/Casa/Bollette/vuoto.pdf",
            Ok(TrashOutcome::NoCopy),
        );
        g.stays(
            LEFT,
            "gruppo/Casa/Bollette/diverso.pdf",
            Ok(TrashOutcome::NoCopy),
        );
        g.stays(LEFT, "gruppo/Casa/Bollette/manca.pdf", forbidden());
        // A leftover and a copy both empty: equal bytes prove nothing.
        g.put("gruppo/Casa/Da_smistare/vuoto.pdf", b"");
        g.hash = sha256(&g.path("gruppo/Casa/Da_smistare/vuoto.pdf")).unwrap();
        g.stays(
            "gruppo/Casa/Da_smistare/vuoto.pdf",
            "gruppo/Casa/Bollette/vuoto.pdf",
            Ok(TrashOutcome::NoCopy),
        );
    }

    #[test]
    fn leaves_the_file_outside_its_places() {
        let g = Group::new("places");
        for rel in [
            "fuori/Casa/Da_smistare/a.pdf",
            "fuori/Casa/Bollette/a.pdf",
            "gruppo/Casa/Contratti/a.pdf",
            "gruppo/Casa/Da_smistare/sotto/a.pdf",
            "gruppo/Casa/Da_smistare/b.pdf",
            "gruppo/Casa/Da_smistare/a.txt",
            "gruppo/Casa/Riservato_proprietari/a.pdf",
            "gruppo/Riservato_proprietari/Da_smistare/a.pdf",
            "gruppo/Riservato_proprietari/Bollette/a.pdf",
            "gruppo/_app/Da_smistare/a.pdf",
        ] {
            g.put(rel, PDF);
        }
        let forbidden = || Err(ReadError::PathForbidden);
        for from in [
            "fuori/Casa/Da_smistare/a.pdf",
            "gruppo/Casa/Contratti/a.pdf",
            "gruppo/Casa/Da_smistare/sotto/a.pdf",
            "gruppo/Casa/Da_smistare/a.txt",
            "gruppo/Casa/Riservato_proprietari/a.pdf",
            "gruppo/Riservato_proprietari/Da_smistare/a.pdf",
            "gruppo/_app/Da_smistare/a.pdf",
            "gruppo/Casa/Da_smistare/manca.pdf",
            "gruppo/Casa/Da_smistare",
            // The filed copy itself is never trashed.
            FILED,
        ] {
            g.stays(from, FILED, forbidden());
        }
        for kept in [
            "fuori/Casa/Bollette/a.pdf",
            "gruppo/Casa/Contratti/a.pdf",
            "gruppo/Casa/Da_smistare/b.pdf",
            "gruppo/Riservato_proprietari/Bollette/a.pdf",
            // The same path as the leftover.
            LEFT,
        ] {
            g.stays(LEFT, kept, forbidden());
        }
        assert_eq!(
            trash_checked(
                "Da_smistare/a.pdf",
                "Bollette/a.pdf",
                &g.hash,
                &|_| true,
                &|_| panic!("trashed")
            ),
            forbidden()
        );
    }

    #[test]
    fn leaves_a_hard_link_of_the_filed_copy() {
        let g = Group::new("hard");
        let link = "gruppo/Casa/Da_smistare/stesso.pdf";
        std::fs::hard_link(g.path(FILED), g.path(link)).unwrap();
        g.stays(link, FILED, Ok(TrashOutcome::NoCopy));
        assert!(g.path(link).exists());
    }

    #[cfg(unix)]
    #[test]
    fn never_follows_a_link() {
        use std::os::unix::fs::symlink;
        let g = Group::new("link");
        g.put("fuori/a.pdf", PDF);
        g.put("fuori/Da_smistare/a.pdf", PDF);
        symlink(
            g.path("fuori/a.pdf"),
            g.path("gruppo/Casa/Da_smistare/fuori.pdf"),
        )
        .unwrap();
        // Inside the same Da_smistare: following it would trash the other file.
        symlink(g.path(LEFT), g.path("gruppo/Casa/Da_smistare/dentro.pdf")).unwrap();
        // The filed «copy» is only a link to the leftover: trashing it would lose the PDF.
        symlink(g.path(LEFT), g.path("gruppo/Casa/Bollette/link.pdf")).unwrap();
        std::fs::create_dir_all(g.path("gruppo/Terza")).unwrap();
        symlink(
            g.path("fuori/Da_smistare"),
            g.path("gruppo/Terza/Da_smistare"),
        )
        .unwrap();
        // Nor is a link a filed copy when what it points to is one.
        symlink(g.path(FILED), g.path("gruppo/Casa/Bollette/altro.pdf")).unwrap();
        let forbidden = || Err(ReadError::PathForbidden);
        g.stays(LEFT, "gruppo/Casa/Bollette/altro.pdf", forbidden());
        g.stays("gruppo/Casa/Da_smistare/fuori.pdf", FILED, forbidden());
        g.stays("gruppo/Casa/Da_smistare/dentro.pdf", FILED, forbidden());
        g.stays("gruppo/Terza/Da_smistare/a.pdf", FILED, forbidden());
        g.stays(LEFT, "gruppo/Casa/Bollette/link.pdf", forbidden());
        assert!(g.path(LEFT).exists());
    }

    #[test]
    fn keeps_the_file_when_the_trash_fails_or_only_says_it_worked() {
        let g = Group::new("broken");
        g.broken.set(true);
        assert_eq!(g.run(LEFT, FILED), Err(ReadError::Internal));
        assert_eq!(g.calls.get(), 1);
        assert_eq!(std::fs::read(g.path(LEFT)).unwrap(), PDF);
        let inside = std::fs::canonicalize(g.path("gruppo")).unwrap();
        assert_eq!(
            trash_checked(
                g.path(LEFT).to_str().unwrap(),
                g.path(FILED).to_str().unwrap(),
                &g.hash,
                &|p| p.starts_with(&inside),
                &|_| Ok(()),
            ),
            Err(ReadError::Internal)
        );
    }

    /// Puts one invented file in the real trash: run by hand (`cargo test -- --ignored`).
    #[test]
    #[ignore = "fills the real trash"]
    fn the_real_trash_takes_the_file() {
        let g = Group::new("vero");
        system_trash(&std::fs::canonicalize(g.path(LEFT)).unwrap()).unwrap();
        assert!(!g.path(LEFT).exists());
        assert!(g.path(FILED).exists());
    }
}
