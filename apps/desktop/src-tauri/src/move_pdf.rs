//! Moving the PDF of a bill (plan 80, R502): read, compared with its SHA-256 and moved in one
//! command, so a file put in its place meanwhile is never the one moved. Never over another file,
//! nothing deleted.

use crate::python_reader::ReadError;
use sha2::{Digest, Sha256};
use std::ffi::OsStr;
use std::fs::OpenOptions;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};

/// What became of the move; `ReservedLeft`: the name was taken with an empty file and the rename
/// failed, so that empty file stays (the app deletes nothing). `Busy`: another program holds the
/// PDF open (Windows); found before the name is taken, so nothing is created.
#[derive(Debug, PartialEq, Eq)]
pub enum MoveOutcome {
    Moved,
    NotTheFile,
    FileExists,
    ReservedLeft,
    Busy,
}

impl MoveOutcome {
    pub fn code(&self) -> &'static str {
        match self {
            MoveOutcome::Moved => "moved",
            MoveOutcome::NotTheFile => "not-the-file",
            MoveOutcome::FileExists => "file-exists",
            MoveOutcome::ReservedLeft => "reserved-left",
            MoveOutcome::Busy => "busy",
        }
    }
}

pub fn is_pdf(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("pdf"))
}

/// The real path of `raw` (absolute, existing, a folder when `dir`, links resolved) when it is in
/// the file scope. Kept verbatim (`\\?\…` on Windows), the form the scope holds: unlike
/// `checked_path`, which strips it for Python, a stripped mapped or network drive is not in it.
pub fn real(raw: &Path, dir: bool, allowed: &dyn Fn(&Path) -> bool) -> Result<PathBuf, ReadError> {
    if !raw.is_absolute() {
        return Err(ReadError::PathForbidden);
    }
    let real = std::fs::canonicalize(raw).map_err(|_| ReadError::PathForbidden)?;
    let kind = if dir { real.is_dir() } else { real.is_file() };
    if kind && allowed(&real) {
        Ok(real)
    } else {
        Err(ReadError::PathForbidden)
    }
}

/// The SHA-256 of the file at `path`, as the core's `hashBytes`.
pub fn sha256(path: &Path) -> Result<String, ReadError> {
    let bytes = std::fs::read(path).map_err(|_| ReadError::Internal)?;
    Ok(Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

/// A plain file name Windows accepts too: no `:` (an NTFS stream), no `<>"/\|?*`, no control.
fn plain_name(name: &OsStr) -> bool {
    name.to_str().is_some_and(|n| {
        !n.is_empty()
            && !n
                .chars()
                .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
    })
}

/// Whether the file at `path` cannot be renamed now because a program has it open. Windows refuses
/// to rename a file that another program (a PDF viewer, a scan under way) holds open without
/// delete sharing, and refuses the same way to open it with delete access; the handle opened here
/// closes at once. Only that refusal is «open in another program»: any other failure of the open
/// (no permission, a disk error) is an error, and nothing is created either way.
#[cfg(windows)]
fn held_open(path: &Path) -> Result<bool, ReadError> {
    use std::os::windows::fs::OpenOptionsExt;
    const DELETE: u32 = 0x0001_0000;
    // FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE: whoever has it open is not disturbed.
    const SHARE_ALL: u32 = 0x7;
    const ERROR_SHARING_VIOLATION: i32 = 32;
    const ERROR_LOCK_VIOLATION: i32 = 33;
    match OpenOptions::new()
        .access_mode(DELETE)
        .share_mode(SHARE_ALL)
        .open(path)
    {
        Ok(_) => Ok(false),
        Err(error)
            if matches!(
                error.raw_os_error(),
                Some(ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION)
            ) =>
        {
            Ok(true)
        }
        Err(_) => Err(ReadError::Internal),
    }
}

/// Elsewhere a file that is open can be renamed.
#[cfg(not(windows))]
fn held_open(_path: &Path) -> Result<bool, ReadError> {
    Ok(false)
}

/// Moves the PDF `from` to `to` when its SHA-256 is `file_hash`. Both absolute and in the file
/// scope after links are resolved: `from` an existing `.pdf`, `to` a plain `.pdf` name in a folder
/// that exists (the caller makes it). The name is taken with `create_new` before the rename, which
/// then replaces only that empty file; a PDF that cannot be renamed now (`held_open`) is `Busy`
/// before that.
/// shortcut: a file swapped at `from` between the reading and the rename (microseconds) still
/// moves, and something written into the empty file reserved at `to` before the rename is
/// replaced; a rename that never replaces needs a call of each system (`renamex_np` with
/// `RENAME_EXCL` on macOS, `MoveFileExW` without `MOVEFILE_REPLACE_EXISTING` on Windows).
pub fn move_checked(
    from: &str,
    to: &str,
    file_hash: &str,
    allowed: &dyn Fn(&Path) -> bool,
) -> Result<MoveOutcome, ReadError> {
    let source = real(Path::new(from), false, allowed)?;
    let target = Path::new(to);
    let name = match target.components().next_back() {
        Some(Component::Normal(name)) if plain_name(name) => name,
        _ => return Err(ReadError::PathForbidden),
    };
    let parent = target.parent().ok_or(ReadError::PathForbidden)?;
    let target = real(parent, true, allowed)?.join(name);
    if !is_pdf(&source) || !is_pdf(&target) || !allowed(&target) {
        return Err(ReadError::PathForbidden);
    }
    if sha256(&source)? != file_hash {
        return Ok(MoveOutcome::NotTheFile);
    }
    if held_open(&source)? {
        return Ok(MoveOutcome::Busy);
    }
    match OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
    {
        Ok(_) => {}
        Err(error) if error.kind() == ErrorKind::AlreadyExists => {
            return Ok(MoveOutcome::FileExists);
        }
        Err(_) => return Err(ReadError::Internal),
    }
    Ok(match std::fs::rename(&source, &target) {
        Ok(()) => MoveOutcome::Moved,
        Err(_) => MoveOutcome::ReservedLeft,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sha(bytes: &[u8]) -> String {
        Sha256::digest(bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect()
    }

    #[test]
    fn moves_only_its_own_pdf_never_over_a_file_and_only_inside_the_scope() {
        let root = std::env::temp_dir().join(format!("robin-move-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let folder = root.join("gruppo");
        let outside = root.join("fuori");
        for dir in [
            &folder.join("Da_smistare"),
            &folder.join("2026-2027"),
            &outside,
        ] {
            std::fs::create_dir_all(dir).unwrap();
        }
        let inside = std::fs::canonicalize(&folder).unwrap();
        let allowed = move |p: &Path| p.starts_with(&inside);
        let at = |rel: &str| folder.join(rel).to_str().unwrap().to_owned();
        let pdf = b"%PDF bolletta";
        let hash = sha(pdf);
        std::fs::write(folder.join("Da_smistare/a.pdf"), pdf).unwrap();
        std::fs::write(folder.join("Da_smistare/altro.pdf"), b"%PDF altro").unwrap();
        std::fs::write(folder.join("2026-2027/preso.pdf"), b"%PDF chi c'era").unwrap();
        std::fs::write(folder.join("Da_smistare/a.sh"), pdf).unwrap();
        std::fs::write(outside.join("f.pdf"), pdf).unwrap();

        // Another file where the PDF should be: nothing moves.
        assert_eq!(
            move_checked(
                &at("Da_smistare/altro.pdf"),
                &at("2026-2027/b.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::NotTheFile)
        );
        assert!(!folder.join("2026-2027/b.pdf").exists());
        // A name already taken: nothing moves, nothing is replaced.
        assert_eq!(
            move_checked(
                &at("Da_smistare/a.pdf"),
                &at("2026-2027/preso.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::FileExists)
        );
        assert_eq!(
            std::fs::read(folder.join("2026-2027/preso.pdf")).unwrap(),
            b"%PDF chi c'era"
        );
        assert_eq!(
            move_checked(
                &at("Da_smistare/a.pdf"),
                &at("2026-2027/b.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::Moved)
        );
        assert_eq!(std::fs::read(folder.join("2026-2027/b.pdf")).unwrap(), pdf);
        assert!(!folder.join("Da_smistare/a.pdf").exists());

        let outside_pdf = outside.join("f.pdf").to_str().unwrap().to_owned();
        let outside_to = outside.join("g.pdf").to_str().unwrap().to_owned();
        for (from, to) in [
            (outside_pdf.clone(), at("2026-2027/c.pdf")),
            (at("2026-2027/b.pdf"), outside_to),
            (at("Da_smistare/a.sh"), at("2026-2027/d.pdf")),
            (at("2026-2027/b.pdf"), at("2026-2027/e.sh")),
            (at("2026-2027/b.pdf"), at("manca/e.pdf")),
            (at("2026-2027/b.pdf"), at("2026-2027/..")),
            ("Da_smistare/a.pdf".to_owned(), at("2026-2027/f.pdf")),
        ] {
            assert_eq!(
                move_checked(&from, &to, &hash, &allowed),
                Err(ReadError::PathForbidden),
                "{from} -> {to}"
            );
        }
        assert!(std::path::Path::new(&outside_pdf).exists());
        // A name Windows refuses, or an NTFS stream (`x:y.pdf`): refused.
        for bad in ["2026-2027/a:b.pdf", "2026-2027/a?.pdf", "2026-2027/a|b.pdf"] {
            assert_eq!(
                move_checked(&at("2026-2027/b.pdf"), &at(bad), &hash, &allowed),
                Err(ReadError::PathForbidden),
                "{bad}"
            );
        }
        // The scope sees the real folder joined with the name, as it holds it (not stripped).
        let seen = std::cell::RefCell::new(Vec::new());
        let inside2 = std::fs::canonicalize(&folder).unwrap();
        let record = |p: &Path| {
            seen.borrow_mut().push(p.to_path_buf());
            p.starts_with(&inside2)
        };
        std::fs::write(folder.join("Da_smistare/c.pdf"), pdf).unwrap();
        assert_eq!(
            move_checked(
                &at("Da_smistare/c.pdf"),
                &at("2026-2027/c.pdf"),
                &hash,
                &record
            ),
            Ok(MoveOutcome::Moved)
        );
        let real_dir = std::fs::canonicalize(folder.join("2026-2027")).unwrap();
        assert!(seen.borrow().contains(&real_dir.join("c.pdf")));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[cfg(windows)]
    #[test]
    fn leaves_nothing_when_another_program_holds_the_pdf_open() {
        use std::os::windows::fs::OpenOptionsExt;
        let root = std::env::temp_dir().join(format!("robin-move-busy-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let folder = root.join("gruppo");
        std::fs::create_dir_all(folder.join("Da_smistare")).unwrap();
        std::fs::create_dir_all(folder.join("2026-2027")).unwrap();
        let inside = std::fs::canonicalize(&folder).unwrap();
        let allowed = move |p: &Path| p.starts_with(&inside);
        let at = |rel: &str| folder.join(rel).to_str().unwrap().to_owned();
        let pdf = b"%PDF bolletta";
        let hash = sha(pdf);
        std::fs::write(folder.join("Da_smistare/a.pdf"), pdf).unwrap();
        // As a viewer holds it: others may read (the hash is still checked), not delete or rename.
        const FILE_SHARE_READ: u32 = 0x1;
        let holder = OpenOptions::new()
            .read(true)
            .share_mode(FILE_SHARE_READ)
            .open(folder.join("Da_smistare/a.pdf"))
            .unwrap();
        assert_eq!(
            move_checked(
                &at("Da_smistare/a.pdf"),
                &at("2026-2027/a.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::Busy)
        );
        // Nothing took the name, and the PDF is where it was.
        assert!(!folder.join("2026-2027/a.pdf").exists());
        assert!(folder.join("Da_smistare/a.pdf").exists());
        // Closed: it moves as before.
        drop(holder);
        assert_eq!(
            move_checked(
                &at("Da_smistare/a.pdf"),
                &at("2026-2027/a.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::Moved)
        );
        assert_eq!(std::fs::read(folder.join("2026-2027/a.pdf")).unwrap(), pdf);
        assert!(!folder.join("Da_smistare/a.pdf").exists());
        let _ = std::fs::remove_dir_all(&root);
    }

    #[cfg(unix)]
    #[test]
    fn never_follows_a_link_out_or_over_a_dangling_one() {
        use std::os::unix::fs::symlink;
        let root = std::env::temp_dir().join(format!("robin-move-link-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let folder = root.join("gruppo");
        let outside = root.join("fuori");
        std::fs::create_dir_all(folder.join("Da_smistare")).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        let inside = std::fs::canonicalize(&folder).unwrap();
        let allowed = move |p: &Path| p.starts_with(&inside);
        let at = |rel: &str| folder.join(rel).to_str().unwrap().to_owned();
        let pdf = b"%PDF bolletta";
        let hash = sha(pdf);
        std::fs::write(outside.join("f.pdf"), pdf).unwrap();
        symlink(outside.join("f.pdf"), folder.join("Da_smistare/link.pdf")).unwrap();
        assert_eq!(
            move_checked(
                &at("Da_smistare/link.pdf"),
                &at("Da_smistare/x.pdf"),
                &hash,
                &allowed
            ),
            Err(ReadError::PathForbidden)
        );
        std::fs::write(folder.join("Da_smistare/a.pdf"), pdf).unwrap();
        symlink(
            outside.join("nuovo.pdf"),
            folder.join("Da_smistare/rotto.pdf"),
        )
        .unwrap();
        assert_eq!(
            move_checked(
                &at("Da_smistare/a.pdf"),
                &at("Da_smistare/rotto.pdf"),
                &hash,
                &allowed
            ),
            Ok(MoveOutcome::FileExists)
        );
        assert!(!outside.join("nuovo.pdf").exists());
        assert!(folder.join("Da_smistare/a.pdf").exists());
        let _ = std::fs::remove_dir_all(&root);
    }
}
