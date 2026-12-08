//! Opening a file or folder of the picked folder with the system app (plan 79): Finder or
//! Explorer for a folder, the default app for a PDF or an XLSX. Never a URL, never a program.

use crate::python_reader::{ReadError, checked_path};
use std::path::{Path, PathBuf};

/// The real path and whether it is a folder, when it may be opened: absolute, existing, inside
/// the file scope after links are resolved (`checked_path`), and either a `.pdf` or `.xlsx` file
/// or a folder that is not a macOS bundle (`Contents/Info.plist`, whatever its extension: `.app`,
/// `.workflow`, `.prefPane`…), which the system could run rather than show.
pub fn openable(raw: &str, allowed: &dyn Fn(&Path) -> bool) -> Result<(PathBuf, bool), ReadError> {
    let dir = Path::new(raw).is_dir();
    let real = checked_path(raw, dir, allowed)?;
    let ok = if dir {
        !real.join("Contents").join("Info.plist").is_file()
    } else {
        let extension = real
            .extension()
            .and_then(|e| e.to_str())
            .map(str::to_ascii_lowercase);
        matches!(extension.as_deref(), Some("pdf" | "xlsx"))
    };
    if ok {
        Ok((real, dir))
    } else {
        Err(ReadError::PathForbidden)
    }
}

/// Opens what `openable` let through. On macOS a folder goes to the Finder by name
/// (`open -a Finder`), not to the default app of its kind.
pub fn open(path: &Path, dir: bool) -> Result<(), ReadError> {
    let with = if dir && cfg!(target_os = "macos") {
        Some("Finder")
    } else {
        None
    };
    tauri_plugin_opener::open_path(path, with).map_err(|_| ReadError::OpenFailed)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_pdf_xlsx_and_plain_folders_inside_the_scope() {
        let root = std::env::temp_dir().join(format!("robin-open-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let folder = root.join("gruppo");
        let outside = root.join("fuori");
        for dir in [
            &folder.join("03.Bollette"),
            &folder.join("Azione.workflow/Contents"),
            &folder.join("Cartella/Contents"),
            &outside,
        ] {
            std::fs::create_dir_all(dir).unwrap();
        }
        for name in ["a.pdf", "b.XLSX", "c.sh", "d.exe", "e"] {
            std::fs::write(folder.join(name), b"x").unwrap();
        }
        std::fs::write(outside.join("f.pdf"), b"x").unwrap();
        // A bundle, whatever its extension, has Contents/Info.plist; a plain Contents folder is not one.
        std::fs::write(folder.join("Azione.workflow/Contents/Info.plist"), b"x").unwrap();
        let inside = std::fs::canonicalize(&folder).unwrap();
        let allowed = move |p: &Path| p.starts_with(&inside);
        let at = |name: &str| folder.join(name).to_str().unwrap().to_owned();

        assert_eq!(openable(&at("a.pdf"), &allowed).map(|r| r.1), Ok(false));
        assert_eq!(openable(&at("b.XLSX"), &allowed).map(|r| r.1), Ok(false));
        assert_eq!(
            openable(&at("03.Bollette"), &allowed).map(|r| r.1),
            Ok(true)
        );
        assert_eq!(openable(&at("Cartella"), &allowed).map(|r| r.1), Ok(true));
        for refused in ["c.sh", "d.exe", "e", "Azione.workflow", "manca.pdf"] {
            assert_eq!(
                openable(&at(refused), &allowed),
                Err(ReadError::PathForbidden),
                "{refused}"
            );
        }
        let out = outside.join("f.pdf");
        assert_eq!(
            openable(out.to_str().unwrap(), &allowed),
            Err(ReadError::PathForbidden)
        );
        assert_eq!(
            openable("gruppo/a.pdf", &allowed),
            Err(ReadError::PathForbidden)
        );
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&out, folder.join("link.pdf")).unwrap();
            std::os::unix::fs::symlink(&outside, folder.join("fuori-link")).unwrap();
            for link in ["link.pdf", "fuori-link"] {
                assert_eq!(
                    openable(&at(link), &allowed),
                    Err(ReadError::PathForbidden),
                    "{link}"
                );
            }
        }
        std::fs::remove_dir_all(&root).unwrap();
    }
}
