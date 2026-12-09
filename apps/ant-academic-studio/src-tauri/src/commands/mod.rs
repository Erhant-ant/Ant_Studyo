use crate::db::{CreateDocumentInput, DatabaseHealth, DocumentSummary};
use crate::error::SerializableError;
use crate::security::validate_loopback_ollama_url;
use crate::text::{analyze_metrics, TextMetrics};
use crate::AppState;
use serde::Serialize;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecurityPosture {
    pub local_only: bool,
    pub telemetry_enabled: bool,
    pub cloud_uploads_allowed: bool,
    pub ollama_endpoint: String,
    pub trust_remote_code: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDiagnostics {
    pub app_name: String,
    pub app_version: String,
    pub phase: String,
    pub runtime: String,
    pub platform: String,
    pub arch: String,
    pub database: DatabaseHealth,
    pub security: SecurityPosture,
}

#[tauri::command]
pub fn get_app_diagnostics(state: State<'_, AppState>) -> Result<AppDiagnostics, SerializableError> {
    let database = state.db.health_check()?;
    let ollama_endpoint = validate_loopback_ollama_url("http://127.0.0.1:11434")?;

    Ok(AppDiagnostics {
        app_name: "Ant Academic Studio".to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        phase: "Phase 1 — Foundation".to_string(),
        runtime: "tauri-desktop".to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        database,
        security: SecurityPosture {
            local_only: true,
            telemetry_enabled: false,
            cloud_uploads_allowed: false,
            ollama_endpoint,
            trust_remote_code: false,
        },
    })
}

#[tauri::command]
pub fn list_documents(state: State<'_, AppState>) -> Result<Vec<DocumentSummary>, SerializableError> {
    Ok(state.db.list_documents()?)
}

#[tauri::command]
pub fn create_document(
    state: State<'_, AppState>,
    input: CreateDocumentInput,
) -> Result<DocumentSummary, SerializableError> {
    Ok(state.db.create_document(input)?)
}

#[tauri::command]
pub fn search_documents(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<DocumentSummary>, SerializableError> {
    Ok(state.db.search_documents_fts(&query)?)
}

#[tauri::command]
pub fn delete_document(
    state: State<'_, AppState>,
    id: String,
) -> Result<bool, SerializableError> {
    Ok(state.db.delete_document(&id)?)
}

#[tauri::command]
pub fn analyze_text_metrics(text: String) -> TextMetrics {
    analyze_metrics(&text)
}
