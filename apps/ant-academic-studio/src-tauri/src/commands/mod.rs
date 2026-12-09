use crate::db::{
    AddDictionaryTermInput, AddIgnoredRuleInput, AnalysisRunRecord, CreateDocumentInput,
    DatabaseHealth, DocumentSummary, DocumentVersion, IgnoredRuleEntry, PersonalDictionaryEntry,
    ReferenceRecord, SaveAnalysisRunInput, SaveVersionInput, UpdateDocumentInput,
    UpsertReferenceInput,
};
use crate::error::SerializableError;
use crate::queue::{
    AcademicReviewInput, AiDetectionInput, AiJobEvent, AiProbeInput, AiProbeResult,
    AiRuntimeStatus, AiUnloadResult, LocalCorpusDocInput, LocalSimilarityInput, VerifyDoiInput,
    VerifyIntegrityInput, WordSynonymsInput,
};
use crate::security::validate_loopback_ollama_url;
use crate::text::{analyze_metrics, TextMetrics};
use crate::AppState;
use serde::Serialize;
use serde_json::Value;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};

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
        phase: "Phase 10 — Optimization, ONNX Comparison & Security Audit".to_string(),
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
pub fn update_document(
    state: State<'_, AppState>,
    input: UpdateDocumentInput,
) -> Result<DocumentSummary, SerializableError> {
    Ok(state.db.update_document(input)?)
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
pub fn save_document_version(
    state: State<'_, AppState>,
    input: SaveVersionInput,
) -> Result<DocumentVersion, SerializableError> {
    Ok(state.db.save_document_version(input)?)
}

#[tauri::command]
pub fn list_document_versions(
    state: State<'_, AppState>,
    document_id: String,
) -> Result<Vec<DocumentVersion>, SerializableError> {
    Ok(state.db.list_document_versions(&document_id)?)
}

#[tauri::command]
pub fn restore_document_version(
    state: State<'_, AppState>,
    document_id: String,
    version_id: String,
) -> Result<DocumentSummary, SerializableError> {
    Ok(state.db.restore_document_version(&document_id, &version_id)?)
}

#[tauri::command]
pub fn analyze_text_metrics(text: String) -> TextMetrics {
    analyze_metrics(&text)
}

#[tauri::command]
pub async fn get_ai_runtime_status(
    state: State<'_, AppState>,
    start_if_stopped: Option<bool>,
) -> Result<AiRuntimeStatus, SerializableError> {
    Ok(state
        .ai
        .get_status(start_if_stopped.unwrap_or(false))
        .await?)
}

#[tauri::command]
pub async fn set_ai_performance_profile(
    state: State<'_, AppState>,
    profile: String,
) -> Result<String, SerializableError> {
    Ok(state.ai.set_profile(&profile).await?)
}

#[tauri::command]
pub async fn start_ai_worker(
    state: State<'_, AppState>,
) -> Result<AiRuntimeStatus, SerializableError> {
    Ok(state.ai.get_status(true).await?)
}

#[tauri::command]
pub async fn stop_ai_worker(state: State<'_, AppState>) -> Result<bool, SerializableError> {
    Ok(state.ai.stop_worker().await?)
}

#[tauri::command]
pub async fn run_ai_model_probe(
    app: AppHandle,
    state: State<'_, AppState>,
    input: AiProbeInput,
) -> Result<AiProbeResult, SerializableError> {
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    Ok(state.ai.run_model_probe(input, Some(sink)).await?)
}

#[tauri::command]
pub async fn cancel_ai_job(
    state: State<'_, AppState>,
    job_id: Option<String>,
) -> Result<bool, SerializableError> {
    Ok(state.ai.cancel_job(job_id).await?)
}

#[tauri::command]
pub async fn unload_ai_models(
    state: State<'_, AppState>,
    include_ollama: Option<bool>,
) -> Result<AiUnloadResult, SerializableError> {
    Ok(state
        .ai
        .unload_all_models(include_ollama.unwrap_or(true))
        .await?)
}

#[tauri::command]
pub async fn run_ai_detection(
    app: AppHandle,
    state: State<'_, AppState>,
    input: AiDetectionInput,
) -> Result<Value, SerializableError> {
    let doc_id_to_save = input.document_id.clone();
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    let result = state.ai.run_ai_detection(input, Some(sink)).await?;

    if let Some(doc_id) = doc_id_to_save.filter(|s| !s.trim().is_empty()) {
        let engine = result
            .get("engine")
            .and_then(|v| v.as_str())
            .unwrap_or("ant-ai-detector-v1")
            .to_string();
        let calibration_state = result
            .get("calibration_status")
            .and_then(|v| v.as_str())
            .unwrap_or("uncalibrated_heuristic_temperature")
            .to_string();
        let model_versions_json = result
            .get("model_versions")
            .map(|v| v.to_string())
            .unwrap_or_else(|| "{}".to_string());
        let duration_ms = result
            .get("duration_ms")
            .and_then(|v| v.as_i64())
            .unwrap_or(0);
        let _ = state.db.save_analysis_run(SaveAnalysisRunInput {
            document_id: doc_id,
            engine,
            model_versions_json,
            calibration_state,
            result_json: result.to_string(),
            duration_ms,
        });
    }

    Ok(result)
}

#[tauri::command]
pub fn list_analysis_runs(
    state: State<'_, AppState>,
    document_id: String,
) -> Result<Vec<AnalysisRunRecord>, SerializableError> {
    Ok(state.db.list_analysis_runs(&document_id)?)
}

#[tauri::command]
pub fn list_personal_dictionary(
    state: State<'_, AppState>,
) -> Result<Vec<PersonalDictionaryEntry>, SerializableError> {
    Ok(state.db.list_personal_dictionary()?)
}

#[tauri::command]
pub fn add_personal_dictionary_term(
    state: State<'_, AppState>,
    input: AddDictionaryTermInput,
) -> Result<PersonalDictionaryEntry, SerializableError> {
    Ok(state.db.add_personal_dictionary_term(input)?)
}

#[tauri::command]
pub fn remove_personal_dictionary_term(
    state: State<'_, AppState>,
    id: String,
) -> Result<bool, SerializableError> {
    Ok(state.db.remove_personal_dictionary_term(&id)?)
}

#[tauri::command]
pub fn list_ignored_rules(
    state: State<'_, AppState>,
    document_id: String,
) -> Result<Vec<IgnoredRuleEntry>, SerializableError> {
    Ok(state.db.list_ignored_rules(&document_id)?)
}

#[tauri::command]
pub fn add_ignored_rule(
    state: State<'_, AppState>,
    input: AddIgnoredRuleInput,
) -> Result<IgnoredRuleEntry, SerializableError> {
    Ok(state.db.add_ignored_rule(input)?)
}

#[tauri::command]
pub fn remove_ignored_rule(
    state: State<'_, AppState>,
    id: String,
) -> Result<bool, SerializableError> {
    Ok(state.db.remove_ignored_rule(&id)?)
}

#[tauri::command]
pub async fn run_academic_review(
    app: AppHandle,
    state: State<'_, AppState>,
    input: AcademicReviewInput,
) -> Result<Value, SerializableError> {
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    Ok(state.ai.run_academic_review(input, Some(sink)).await?)
}

#[tauri::command]
pub async fn run_word_synonyms(
    app: AppHandle,
    state: State<'_, AppState>,
    input: WordSynonymsInput,
) -> Result<Value, SerializableError> {
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    Ok(state.ai.run_word_synonyms(input, Some(sink)).await?)
}

#[tauri::command]
pub async fn verify_scientific_integrity(
    app: AppHandle,
    state: State<'_, AppState>,
    input: VerifyIntegrityInput,
) -> Result<Value, SerializableError> {
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    Ok(state
        .ai
        .verify_scientific_integrity(input, Some(sink))
        .await?)
}

#[tauri::command]
pub fn list_references(state: State<'_, AppState>) -> Result<Vec<ReferenceRecord>, SerializableError> {
    Ok(state.db.list_references()?)
}

#[tauri::command]
pub fn upsert_references_batch(
    state: State<'_, AppState>,
    items: Vec<UpsertReferenceInput>,
) -> Result<Vec<ReferenceRecord>, SerializableError> {
    Ok(state.db.upsert_references_batch(items)?)
}

#[tauri::command]
pub fn delete_reference(state: State<'_, AppState>, id: String) -> Result<bool, SerializableError> {
    Ok(state.db.delete_reference(&id)?)
}

#[tauri::command]
pub async fn run_local_similarity(
    app: AppHandle,
    state: State<'_, AppState>,
    mut input: LocalSimilarityInput,
) -> Result<Value, SerializableError> {
    // Automatically compare against other local SQLite manuscripts when caller did not override corpus
    if input.corpus_documents.is_empty() {
        let active_id = input.active_document_id.clone();
        if let Ok(all_docs) = state.db.list_documents() {
            input.corpus_documents = all_docs
                .into_iter()
                .filter(|d| Some(d.id.as_str()) != active_id.as_deref() && !d.content_text.trim().is_empty())
                .take(40)
                .map(|d| LocalCorpusDocInput {
                    id: d.id,
                    title: d.title,
                    text: d.content_text,
                })
                .collect();
        }
    }
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    Ok(state.ai.run_local_similarity(input, Some(sink)).await?)
}

#[tauri::command]
pub async fn verify_doi_metadata(
    app: AppHandle,
    state: State<'_, AppState>,
    input: VerifyDoiInput,
) -> Result<Value, SerializableError> {
    let ref_id = input.reference_id.clone();
    let sink: Arc<dyn Fn(AiJobEvent) + Send + Sync> = Arc::new(move |ev| {
        let _ = app.emit("ai://job-event", ev);
    });
    let result = state.ai.verify_doi_metadata(input, Some(sink)).await?;

    if let (Some(id), Some(status)) = (
        ref_id.filter(|s| !s.trim().is_empty()),
        result.get("status").and_then(|v| v.as_str()),
    ) {
        let _ = state.db.update_reference_verification(&id, status);
    }

    Ok(result)
}
