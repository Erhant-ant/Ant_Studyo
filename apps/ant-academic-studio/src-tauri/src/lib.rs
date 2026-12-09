pub mod commands;
pub mod db;
pub mod error;
pub mod security;
pub mod text;

use db::Database;
use std::path::PathBuf;
use tauri::Manager;

pub struct AppState {
    pub db: Database,
    pub workspace_dir: PathBuf,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_local_data_dir()
                .map_err(|e| std::io::Error::other(e.to_string()))?;
            let db_path = app_data_dir.join("ant-academic-studio.sqlite3");
            let db = Database::open_file(&db_path)
                .map_err(|e| std::io::Error::other(e.to_string()))?;

            app.manage(AppState {
                db,
                workspace_dir: app_data_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_diagnostics,
            commands::list_documents,
            commands::create_document,
            commands::update_document,
            commands::search_documents,
            commands::delete_document,
            commands::save_document_version,
            commands::list_document_versions,
            commands::restore_document_version,
            commands::analyze_text_metrics,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Ant Academic Studio");
}
