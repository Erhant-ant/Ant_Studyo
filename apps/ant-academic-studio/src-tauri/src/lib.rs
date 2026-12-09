pub mod commands;
pub mod db;
pub mod error;
pub mod queue;
pub mod security;
pub mod text;
pub mod worker;

use db::Database;
use queue::AiRuntimeService;
use std::path::PathBuf;
use tauri::{Manager, RunEvent};

pub struct AppState {
    pub db: Database,
    pub workspace_dir: PathBuf,
    pub ai: AiRuntimeService,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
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
                ai: AiRuntimeService::default(),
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
            commands::get_ai_runtime_status,
            commands::set_ai_performance_profile,
            commands::start_ai_worker,
            commands::stop_ai_worker,
            commands::run_ai_model_probe,
            commands::cancel_ai_job,
            commands::unload_ai_models,
            commands::run_ai_detection,
            commands::list_analysis_runs,
            commands::list_personal_dictionary,
            commands::add_personal_dictionary_term,
            commands::remove_personal_dictionary_term,
            commands::list_ignored_rules,
            commands::add_ignored_rule,
            commands::remove_ignored_rule,
            commands::run_academic_review,
            commands::run_word_synonyms,
            commands::verify_scientific_integrity,
            commands::list_references,
            commands::upsert_references_batch,
            commands::delete_reference,
            commands::run_local_similarity,
            commands::verify_doi_metadata,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Ant Academic Studio");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<AppState>() {
                state.ai.kill_on_exit();
            }
        }
    });
}
