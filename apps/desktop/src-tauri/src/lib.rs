mod move_pdf;
mod open_file;
mod pick_pdfs;
mod python_reader;
mod trash_pdf;

use python_reader::ReadError;
use std::path::Path;
use tauri::Manager;
use tauri_plugin_fs::FsExt;

/// The interpreter of the bundled reader, and the resource folder. In a debug build `PYTHON` may
/// name another interpreter (the dev convention of the tests and scripts/estratti.mjs); a release
/// build only runs the `python/` resource.
fn interpreter(
    app: &tauri::AppHandle,
) -> Result<(std::path::PathBuf, std::path::PathBuf), ReadError> {
    let resources = app
        .path()
        .resource_dir()
        .map_err(|_| ReadError::PythonMissing)?;
    let dev_override = if cfg!(debug_assertions) {
        std::env::var_os("PYTHON")
    } else {
        None
    };
    let interpreter = python_reader::choose_interpreter(
        python_reader::bundled_interpreter(&resources, cfg!(windows)),
        dev_override,
    );
    Ok((interpreter, resources))
}

/// Reads one PDF with the bundled reader (plan 23): the PDF and the profiles folder must be in
/// the file scope, that is in the folder the user picked, as for every command of the file
/// plugin. In a debug build `PYTHON` may name another interpreter (the dev convention of the
/// tests and scripts/estratti.mjs); a release build only runs the `python/` resource.
fn read_bill(
    app: &tauri::AppHandle,
    pdf: &str,
    profiles: &str,
    at: &str,
    pages: Option<&str>,
) -> Result<String, ReadError> {
    let scope = app.try_fs_scope().ok_or(ReadError::Internal)?;
    let allowed = |path: &Path| scope.is_allowed(path);
    let pdf = python_reader::checked_path(pdf, false, &allowed)?;
    let profiles = python_reader::checked_path(profiles, true, &allowed)?;
    let (interpreter, resources) = interpreter(app)?;
    let ocr_data = python_reader::ocr_data(&resources);
    let args = python_reader::extract_args(&pdf, &profiles, at, pages, ocr_data.as_deref());
    python_reader::run(
        &interpreter,
        &args,
        python_reader::TIMEOUT,
        python_reader::MAX_STDOUT_BYTES,
    )
}

/// The stdout of `python -I -m bollette_pdf extract`, or `{ code, message }` in Italian. Off the
/// main thread: the window stays responsive while Python reads.
#[tauri::command]
async fn read_bill_pdf(
    app: tauri::AppHandle,
    pdf: String,
    profiles: String,
    at: String,
    pages: Option<String>,
) -> Result<String, serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || {
        read_bill(&app, &pdf, &profiles, &at, pages.as_deref())
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// The plain text of one PDF, DOCX or DOC (plan 76): `python -I -m bollette_pdf text`, with the
/// same checks as a PDF; the file must be in the file scope (the tenant folder the user picked).
/// `ocr: false` reads the text layer only (plan 77, the receipt search); absent, scans get OCR.
#[tauri::command]
async fn read_file_text(
    app: tauri::AppHandle,
    file: String,
    ocr: Option<bool>,
) -> Result<String, serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = app.try_fs_scope().ok_or(ReadError::Internal)?;
        let allowed = |path: &Path| scope.is_allowed(path);
        let file = python_reader::checked_path(&file, false, &allowed)?;
        if !python_reader::is_text_file(&file) {
            return Err(ReadError::PathForbidden);
        }
        let (interpreter, resources) = interpreter(&app)?;
        let ocr_data = if ocr.unwrap_or(true) {
            python_reader::ocr_data(&resources)
        } else {
            None
        };
        python_reader::run(
            &interpreter,
            &python_reader::text_args(&file, ocr_data.as_deref()),
            python_reader::TIMEOUT,
            python_reader::MAX_STDOUT_BYTES,
        )
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// Opens a file or folder with the system app (plan 79): only a PDF, an XLSX or a folder in the
/// file scope (the folder the user picked), as `open_file::openable` decides. The opener plugin is
/// not registered: its own commands are unreachable from the window, this is the only way in.
#[tauri::command]
async fn open_path(app: tauri::AppHandle, path: String) -> Result<(), serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = app.try_fs_scope().ok_or(ReadError::Internal)?;
        let allowed = |p: &Path| scope.is_allowed(p);
        let (real, dir) = open_file::openable(&path, &allowed)?;
        open_file::open(&real, dir)
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// Moves the PDF of a bill (plan 80, R502): only when the file at `from` is the PDF of
/// `file_hash`, never over another file, both ends in the file scope (`move_pdf::move_checked`).
/// Resolves with `moved`, `not-the-file`, `file-exists` or `reserved-left`.
#[tauri::command]
async fn move_pdf(
    app: tauri::AppHandle,
    from: String,
    to: String,
    file_hash: String,
) -> Result<String, serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = app.try_fs_scope().ok_or(ReadError::Internal)?;
        let allowed = |p: &Path| scope.is_allowed(p);
        move_pdf::move_checked(&from, &to, &file_hash, &allowed).map(|m| m.code().to_owned())
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// Puts in the system trash (R610, never a permanent delete) the PDF `from` left in a Da_smistare,
/// only when the filed copy `kept` is there with the same bytes (`trash_pdf::trash_checked`).
/// Resolves with `trashed`, `not-the-file` or `no-copy`; on any other doubt it fails and the file
/// stays.
#[tauri::command]
async fn trash_pdf(
    app: tauri::AppHandle,
    from: String,
    kept: String,
    file_hash: String,
) -> Result<String, serde_json::Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = app.try_fs_scope().ok_or(ReadError::Internal)?;
        let allowed = |p: &Path| scope.is_allowed(p);
        trash_pdf::trash_checked(&from, &kept, &file_hash, &allowed, &trash_pdf::system_trash)
            .map(|t| t.code().to_owned())
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// The PDFs of «Importa da un'altra cartella» (several) and of «Aggiungi bolletta» and «Collega il
/// PDF» (one) (plan 94), and with `word` the Word templates of «Importa modelli» (R521): the
/// system dialog, shown from Rust over the window so nothing picked enters the file scope or
/// persisted-scope; an empty body when nothing is picked, else the names and bytes of
/// `pick_pdfs::encode_picked`. No path goes back.
#[tauri::command]
async fn pick_pdfs(
    window: tauri::WebviewWindow,
    multiple: bool,
    word: Option<bool>,
) -> Result<tauri::ipc::Response, serde_json::Value> {
    use tauri_plugin_dialog::DialogExt;
    let (filter, extension, head) = if word == Some(true) {
        ("Word", "docx", pick_pdfs::WORD)
    } else {
        ("PDF", "pdf", pick_pdfs::PDF)
    };
    tauri::async_runtime::spawn_blocking(move || {
        let dialog = window
            .dialog()
            .file()
            .set_parent(&window)
            .add_filter(filter, &[extension]);
        let picked = if multiple {
            dialog.blocking_pick_files().unwrap_or_default()
        } else {
            dialog.blocking_pick_file().into_iter().collect()
        };
        let paths: Vec<_> = picked
            .into_iter()
            .filter_map(|p| p.into_path().ok())
            .collect();
        tauri::ipc::Response::new(if paths.is_empty() {
            Vec::new()
        } else {
            pick_pdfs::encode_picked(
                &paths,
                pick_pdfs::MAX_PDF_BYTES,
                pick_pdfs::MAX_TOTAL_BYTES,
                head,
            )
        })
    })
    .await
    .map_err(|_| ReadError::Internal.to_value())
}

/// «Importa estratto conto» (plan 94), and with `excel` «Importa annualità conclusa» (plan 95):
/// the system dialog for one XLSX, shown from Rust so the file
/// never enters the file scope or persisted-scope, then its sheets as `python -I -m bollette_pdf table`
/// reads them (plan 71), and its bytes, read again after Python (a file changed meanwhile is refused). An empty
/// body when nothing is picked, else three chunks (`pick_pdfs::push_chunk`): the name, the table
/// (JSON) and the bytes. No path goes back. With `excel` («Importa annualità conclusa», plan 95)
/// the dialog says «Excel» and the bytes are not sent: two chunks.
#[tauri::command]
async fn pick_statement(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    excel: Option<bool>,
) -> Result<tauri::ipc::Response, serde_json::Value> {
    use tauri_plugin_dialog::DialogExt;
    let filter = if excel == Some(true) {
        "Excel"
    } else {
        "Estratto conto"
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Some(picked) = window
            .dialog()
            .file()
            .set_parent(&window)
            .add_filter(filter, &["xlsx"])
            .blocking_pick_file()
        else {
            return Ok(tauri::ipc::Response::new(Vec::new()));
        };
        let raw = picked.into_path().map_err(|_| ReadError::PathForbidden)?;
        // The path comes from the dialog, not from the window: no scope to check it against.
        let file = python_reader::checked_path(&raw.to_string_lossy(), false, &|_| true)?;
        if !python_reader::is_xlsx(&file) {
            return Err(ReadError::PathForbidden);
        }
        let read = || pick_pdfs::read_capped(&file, pick_pdfs::MAX_PDF_BYTES);
        let bytes = read().ok_or(ReadError::PathForbidden)?;
        let (interpreter, _) = interpreter(&app)?;
        let table = python_reader::run(
            &interpreter,
            &python_reader::table_args(&file),
            python_reader::TIMEOUT,
            python_reader::MAX_STDOUT_BYTES,
        )?;
        if read().as_ref() != Some(&bytes) {
            return Err(ReadError::PathForbidden);
        }
        let name = file.file_name().map(|n| n.to_string_lossy().into_owned());
        let mut body = Vec::new();
        pick_pdfs::push_chunk(&mut body, name.unwrap_or_default().as_bytes());
        pick_pdfs::push_chunk(&mut body, table.as_bytes());
        if excel != Some(true) {
            pick_pdfs::push_chunk(&mut body, &bytes);
        }
        Ok(tauri::ipc::Response::new(body))
    })
    .await
    .unwrap_or(Err(ReadError::Internal))
    .map_err(|error| error.to_value())
}

/// Starts the window. The folder dialog adds the picked folder to the file plugin's scope at
/// runtime and persisted-scope restores it after a restart (docs/rules/disco-app.md); it is
/// registered after the file plugin, whose scope it reads at setup. The updater checks for a new
/// version (the app's only network call) and the process plugin restarts after installing it.
/// `read_bill_pdf` (plan 23), `read_file_text` (plan 76), `open_path` (plan 79), `move_pdf`
/// (plan 80), `trash_pdf` (R610), `pick_pdfs` and `pick_statement` (plan 94) are its own commands.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            read_bill_pdf,
            pick_statement,
            read_file_text,
            open_path,
            move_pdf,
            trash_pdf,
            pick_pdfs
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
