//! «Importa da un'altra cartella» (plan 94, answer B of user1): the PDFs picked in the system
//! dialog, read here and given to the window as names and bytes. The dialog is shown from Rust, so
//! the files picked never enter the file scope and persisted-scope never stores their paths: the
//! folder picked is used once and never remembered. Nothing is written or moved here.

use std::fs::File;
use std::io::Read;
use std::path::Path;

/// shortcut: 30 MB per PDF; a bill is far smaller. Raise it if a real PDF is refused.
pub const MAX_PDF_BYTES: u64 = 30 * 1024 * 1024;

/// The base name and the bytes of `path` when it is a PDF (it starts with `%PDF-`) of at most
/// `max` bytes; `None` when it cannot be read, is larger or is not a PDF.
pub fn read_pdf(path: &Path, max: u64) -> Option<(String, Vec<u8>)> {
    let name = path.file_name()?.to_string_lossy().into_owned();
    let file = File::open(path).ok()?;
    if file.metadata().ok()?.len() > max {
        return None;
    }
    let mut bytes = Vec::new();
    // One byte more than allowed tells a file that grew after the check.
    file.take(max + 1).read_to_end(&mut bytes).ok()?;
    if bytes.len() as u64 > max || !bytes.starts_with(b"%PDF-") {
        return None;
    }
    Some((name, bytes))
}

/// shortcut: 200 MB for all the PDFs of one pick; the files past it count as unreadable. Raise it
/// (or read in several calls) if a whole year of scanned bills is refused.
pub const MAX_TOTAL_BYTES: u64 = 200 * 1024 * 1024;

/// Reads `paths` (`read_pdf` each, within `max_total` in all) into the body the window parses
/// (`pdf-pick-tauri.ts`), raw bytes rather than JSON numbers: the count of files not read as a
/// u32, then for each PDF its name length, name (UTF-8), byte length (u32, little-endian) and bytes.
pub fn encode_picked(paths: &[std::path::PathBuf], max_each: u64, max_total: u64) -> Vec<u8> {
    let mut unreadable: u32 = 0;
    let mut total: u64 = 0;
    let mut body = vec![0u8; 4];
    for path in paths {
        match read_pdf(path, max_each) {
            Some((name, bytes)) if total + bytes.len() as u64 <= max_total => {
                total += bytes.len() as u64;
                body.extend_from_slice(&(name.len() as u32).to_le_bytes());
                body.extend_from_slice(name.as_bytes());
                body.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
                body.extend_from_slice(&bytes);
            }
            _ => unreadable += 1,
        }
    }
    body[..4].copy_from_slice(&unreadable.to_le_bytes());
    body
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn dir() -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("pick-pdfs-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn reads_a_pdf_by_name_and_bytes() {
        let p = dir().join("luce.pdf");
        fs::write(&p, b"%PDF-1.7 invented").unwrap();
        assert_eq!(
            read_pdf(&p, MAX_PDF_BYTES),
            Some(("luce.pdf".to_owned(), b"%PDF-1.7 invented".to_vec()))
        );
    }

    #[test]
    fn refuses_what_is_not_a_pdf_too_large_or_missing() {
        let d = dir();
        let text = d.join("nota.pdf");
        fs::write(&text, b"not a pdf").unwrap();
        assert_eq!(read_pdf(&text, MAX_PDF_BYTES), None);
        let big = d.join("grande.pdf");
        fs::write(&big, b"%PDF-123456").unwrap();
        assert_eq!(read_pdf(&big, 5), None);
        assert_eq!(read_pdf(&d.join("manca.pdf"), MAX_PDF_BYTES), None);
    }

    #[test]
    fn encodes_names_and_bytes_and_counts_the_rest() {
        let d = dir();
        let a = d.join("a.pdf");
        fs::write(&a, b"%PDF-a").unwrap();
        let b = d.join("b.pdf");
        fs::write(&b, b"%PDF-bb").unwrap();
        let body = encode_picked(&[a, d.join("manca.pdf"), b], MAX_PDF_BYTES, 8);
        let mut want = vec![2, 0, 0, 0, 5, 0, 0, 0];
        want.extend_from_slice(b"a.pdf");
        want.extend_from_slice(&[6, 0, 0, 0]);
        want.extend_from_slice(b"%PDF-a");
        // `b.pdf` would pass the total of 8 bytes: counted as not read.
        assert_eq!(body, want);
    }
}
