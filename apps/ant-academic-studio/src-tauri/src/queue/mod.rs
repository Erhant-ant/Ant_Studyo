use crate::error::AppError;
use crate::security::validate_loopback_ollama_url;
use crate::worker::{ProgressSink, PythonWorkerSupervisor, WorkerProgressPayload};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;
use tokio::sync::{Mutex, Semaphore};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelSlotStatusDto {
    pub key: String,
    pub hf_id: String,
    pub role: String,
    pub cached_locally: bool,
    pub loaded: bool,
    pub snapshot_dir: Option<String>,
    pub last_load_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaStatusDto {
    pub endpoint: String,
    pub reachable: bool,
    pub default_model: String,
    pub default_model_available: bool,
    pub installed_models: Vec<String>,
    pub blocked_models: Vec<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiRuntimeStatus {
    pub python_available: bool,
    pub worker_running: bool,
    pub worker_pid: Option<u32>,
    pub python_version: Option<String>,
    pub profile: String,
    pub ram_rss_mb: f64,
    pub active_job_id: Option<String>,
    pub offline_enforced: bool,
    pub trust_remote_code: bool,
    pub models: Vec<ModelSlotStatusDto>,
    pub ollama: OllamaStatusDto,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProbeInput {
    pub target: String,
    pub text: Option<String>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiDetectionInput {
    pub text: String,
    pub language: Option<String>,
    pub document_id: Option<String>,
    pub include_sentences: Option<bool>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AcademicReviewInput {
    pub text: String,
    pub language: String,
    pub profile: Option<String>,
    pub max_suggestions: Option<u8>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WordSynonymsInput {
    pub word: String,
    pub sentence: String,
    pub language: String,
    pub profile: Option<String>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyIntegrityInput {
    pub original: String,
    pub suggested: String,
    pub source_text: Option<String>,
    pub language: String,
    pub use_minilm: Option<bool>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalCorpusDocInput {
    pub id: String,
    pub title: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSimilarityInput {
    pub active_text: String,
    pub active_title: Option<String>,
    pub active_document_id: Option<String>,
    #[serde(default)]
    pub corpus_documents: Vec<LocalCorpusDocInput>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyDoiInput {
    pub doi: String,
    pub reference_id: Option<String>,
    pub explicit_user_consent: bool,
    pub provider: Option<String>,
    pub job_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiProbeResult {
    pub job_id: String,
    pub target: String,
    pub load_ms: u64,
    pub inference_ms: u64,
    pub ram_rss_mb: f64,
    pub tokens_per_sec: Option<f64>,
    pub calibrated: Option<bool>,
    pub json_valid: Option<bool>,
    pub details: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiUnloadResult {
    pub unloaded_hf_models: Vec<String>,
    pub ollama_unloaded: bool,
    pub ram_after_mb: f64,
    pub ram_freed_mb: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiJobEvent {
    pub job_id: String,
    pub state: String,
    pub message: String,
    pub percent: u8,
}

pub struct AiRuntimeService {
    supervisor: Arc<PythonWorkerSupervisor>,
    heavy_queue: Arc<Semaphore>,
    profile: Arc<Mutex<String>>,
    active_job_id: Arc<Mutex<Option<String>>>,
}

impl Default for AiRuntimeService {
    fn default() -> Self {
        Self::new(PythonWorkerSupervisor::default())
    }
}

impl AiRuntimeService {
    pub fn new(supervisor: PythonWorkerSupervisor) -> Self {
        Self {
            supervisor: Arc::new(supervisor),
            // Strictly 1 heavy local AI job at a time (16 GB RAM / 4 GB VRAM discipline)
            heavy_queue: Arc::new(Semaphore::new(1)),
            profile: Arc::new(Mutex::new("balanced".to_string())),
            active_job_id: Arc::new(Mutex::new(None)),
        }
    }

    pub fn validate_profile(raw: &str) -> Result<String, AppError> {
        match raw.trim() {
            "economic" | "balanced" | "high_performance" => Ok(raw.trim().to_string()),
            other => Err(AppError::Validation(format!(
                "Invalid AI performance profile: '{other}'. Expected economic, balanced, or high_performance."
            ))),
        }
    }

    pub fn validate_probe_target(raw: &str) -> Result<String, AppError> {
        match raw.trim() {
            "berturk" | "xlmr" | "minilm" | "ollama_qwen" => Ok(raw.trim().to_string()),
            other => Err(AppError::Validation(format!(
                "Invalid probe target: '{other}'. Allowed: berturk, xlmr, minilm, ollama_qwen."
            ))),
        }
    }

    pub async fn get_status(&self, start_if_stopped: bool) -> Result<AiRuntimeStatus, AppError> {
        let python_ok = self.supervisor.resolve_python_executable().is_ok()
            && self.supervisor.resolve_worker_script().is_ok();
        let current_profile = self.profile.lock().await.clone();
        let active_job = self.active_job_id.lock().await.clone();
        let endpoint = validate_loopback_ollama_url("http://127.0.0.1:11434")?;

        if !python_ok {
            return Ok(AiRuntimeStatus {
                python_available: false,
                worker_running: false,
                worker_pid: None,
                python_version: None,
                profile: current_profile,
                ram_rss_mb: 0.0,
                active_job_id: active_job,
                offline_enforced: true,
                trust_remote_code: false,
                models: vec![],
                ollama: OllamaStatusDto {
                    endpoint,
                    reachable: false,
                    default_model: "qwen3.5:4b".to_string(),
                    default_model_available: false,
                    installed_models: vec![],
                    blocked_models: vec![],
                    error: Some("Python AI environment not detected.".to_string()),
                },
                error: Some(
                    "Local AI Python environment (%LOCALAPPDATA%\\AntAcademicAI\\.venv) not found."
                        .to_string(),
                ),
            });
        }

        if !start_if_stopped && !self.supervisor.is_running().await {
            return Ok(AiRuntimeStatus {
                python_available: true,
                worker_running: false,
                worker_pid: None,
                python_version: None,
                profile: current_profile,
                ram_rss_mb: 0.0,
                active_job_id: active_job,
                offline_enforced: true,
                trust_remote_code: false,
                models: vec![],
                ollama: OllamaStatusDto {
                    endpoint,
                    reachable: false,
                    default_model: "qwen3.5:4b".to_string(),
                    default_model_available: false,
                    installed_models: vec![],
                    blocked_models: vec![],
                    error: None,
                },
                error: None,
            });
        }

        let health_val = self
            .supervisor
            .send_request(
                format!("health-{}", Uuid::new_v4()),
                "health",
                json!({ "ollama_endpoint": endpoint }),
                15,
                None,
            )
            .await?;

        Self::parse_worker_health(health_val, current_profile)
    }

    pub async fn set_profile(&self, raw_profile: &str) -> Result<String, AppError> {
        let validated = Self::validate_profile(raw_profile)?;
        {
            let mut guard = self.profile.lock().await;
            *guard = validated.clone();
        }
        if self.supervisor.is_running().await {
            let _ = self
                .supervisor
                .send_request(
                    format!("profile-{}", Uuid::new_v4()),
                    "set_profile",
                    json!({ "profile": validated }),
                    10,
                    None,
                )
                .await?;
        }
        Ok(validated)
    }

    pub async fn stop_worker(&self) -> Result<bool, AppError> {
        {
            let mut active = self.active_job_id.lock().await;
            *active = None;
        }
        self.supervisor.stop().await
    }

    pub async fn cancel_job(&self, job_id: Option<String>) -> Result<bool, AppError> {
        if !self.supervisor.is_running().await {
            return Ok(false);
        }
        let target_id = match job_id {
            Some(id) if !id.trim().is_empty() => id.trim().to_string(),
            _ => self.active_job_id.lock().await.clone().unwrap_or_default(),
        };
        let resp = self
            .supervisor
            .send_request(
                format!("cancel-{}", Uuid::new_v4()),
                "cancel",
                json!({ "job_id": target_id }),
                5,
                None,
            )
            .await?;
        Ok(resp
            .get("cancelled")
            .and_then(|v| v.as_bool())
            .unwrap_or(false))
    }

    pub async fn unload_all_models(&self, include_ollama: bool) -> Result<AiUnloadResult, AppError> {
        if !self.supervisor.is_running().await {
            return Ok(AiUnloadResult {
                unloaded_hf_models: vec![],
                ollama_unloaded: false,
                ram_after_mb: 0.0,
                ram_freed_mb: 0.0,
            });
        }
        let _permit = self
            .heavy_queue
            .acquire()
            .await
            .map_err(|_| AppError::LockPoisoned)?;
        let resp = self
            .supervisor
            .send_request(
                format!("unload-{}", Uuid::new_v4()),
                "unload_all",
                json!({ "include_ollama": include_ollama }),
                30,
                None,
            )
            .await?;

        Ok(AiUnloadResult {
            unloaded_hf_models: resp
                .get("unloaded_hf_models")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(ToString::to_string))
                        .collect()
                })
                .unwrap_or_default(),
            ollama_unloaded: resp
                .get("ollama_unloaded")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            ram_after_mb: resp
                .get("ram_after_mb")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            ram_freed_mb: resp
                .get("ram_freed_mb")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
        })
    }

    pub async fn run_model_probe(
        &self,
        input: AiProbeInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<AiProbeResult, AppError> {
        let target = Self::validate_probe_target(&input.target)?;
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("probe-{}", Uuid::new_v4()));

        if let Some(cb) = &on_event {
            cb(AiJobEvent {
                job_id: job_id.clone(),
                state: "queued".to_string(),
                message: format!("Queued local model probe ({target})..."),
                percent: 5,
            });
        }

        // Single heavy AI job queue: blocks concurrent heavy jobs safely
        let _permit = self
            .heavy_queue
            .acquire()
            .await
            .map_err(|_| AppError::LockPoisoned)?;

        {
            let mut active = self.active_job_id.lock().await;
            *active = Some(job_id.clone());
        }

        // Sync active profile before running probe
        let profile = self.profile.lock().await.clone();
        let _ = self
            .supervisor
            .send_request(
                format!("sync-prof-{}", Uuid::new_v4()),
                "set_profile",
                json!({ "profile": profile }),
                10,
                None,
            )
            .await;

        let progress_sink: Option<ProgressSink> = on_event.as_ref().map(|cb| {
            let cb_clone = Arc::clone(cb);
            Arc::new(move |payload: WorkerProgressPayload| {
                cb_clone(AiJobEvent {
                    job_id: payload.job_id,
                    state: "running".to_string(),
                    message: payload.message,
                    percent: payload.percent,
                });
            }) as ProgressSink
        });

        let payload = json!({
            "target": target,
            "text": input.text,
        });

        let outcome = self
            .supervisor
            .send_request(job_id.clone(), "probe_model", payload, 180, progress_sink)
            .await;

        {
            let mut active = self.active_job_id.lock().await;
            if active.as_deref() == Some(job_id.as_str()) {
                *active = None;
            }
        }

        match outcome {
            Ok(val) => {
                if let Some(cb) = &on_event {
                    cb(AiJobEvent {
                        job_id: job_id.clone(),
                        state: "completed".to_string(),
                        message: "Local inference probe complete.".to_string(),
                        percent: 100,
                    });
                }
                Ok(AiProbeResult {
                    job_id,
                    target,
                    load_ms: val.get("load_ms").and_then(|v| v.as_u64()).unwrap_or(0),
                    inference_ms: val
                        .get("inference_ms")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0),
                    ram_rss_mb: val
                        .get("ram_rss_mb")
                        .and_then(|v| v.as_f64())
                        .unwrap_or(0.0),
                    tokens_per_sec: val.get("tokens_per_sec").and_then(|v| v.as_f64()),
                    calibrated: val.get("calibrated").and_then(|v| v.as_bool()),
                    json_valid: val.get("json_valid").and_then(|v| v.as_bool()),
                    details: val,
                })
            }
            Err(err) => {
                if let Some(cb) = &on_event {
                    let state = if matches!(err, AppError::Cancelled(_)) {
                        "cancelled"
                    } else {
                        "error"
                    };
                    cb(AiJobEvent {
                        job_id: job_id.clone(),
                        state: state.to_string(),
                        message: err.to_string(),
                        percent: 0,
                    });
                }
                Err(err)
            }
        }
    }

    pub async fn run_ai_detection(
        &self,
        input: AiDetectionInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if let Some(lang) = &input.language {
            if !matches!(lang.as_str(), "tr-TR" | "en-US") {
                return Err(AppError::Validation(format!(
                    "Unsupported language hint: '{lang}'. Allowed: tr-TR, en-US."
                )));
            }
        }
        if input.text.len() > 250_000 {
            return Err(AppError::Validation(
                "Input text exceeds 250,000 byte limit for single detection pass.".to_string(),
            ));
        }

        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("detect-{}", Uuid::new_v4()));

        if let Some(cb) = &on_event {
            cb(AiJobEvent {
                job_id: job_id.clone(),
                state: "queued".to_string(),
                message: "Queued local AI signal detection...".to_string(),
                percent: 5,
            });
        }

        let _permit = self
            .heavy_queue
            .acquire()
            .await
            .map_err(|_| AppError::LockPoisoned)?;

        {
            let mut active = self.active_job_id.lock().await;
            *active = Some(job_id.clone());
        }

        let profile = self.profile.lock().await.clone();
        let _ = self
            .supervisor
            .send_request(
                format!("sync-prof-{}", Uuid::new_v4()),
                "set_profile",
                json!({ "profile": profile }),
                10,
                None,
            )
            .await;

        let progress_sink: Option<ProgressSink> = on_event.as_ref().map(|cb| {
            let cb_clone = Arc::clone(cb);
            Arc::new(move |payload: WorkerProgressPayload| {
                cb_clone(AiJobEvent {
                    job_id: payload.job_id,
                    state: "running".to_string(),
                    message: payload.message,
                    percent: payload.percent,
                });
            }) as ProgressSink
        });

        let payload = json!({
            "text": input.text,
            "language": input.language,
            "include_sentences": input.include_sentences.unwrap_or(true),
        });

        let outcome = self
            .supervisor
            .send_request(job_id.clone(), "detect_ai", payload, 300, progress_sink)
            .await;

        {
            let mut active = self.active_job_id.lock().await;
            if active.as_deref() == Some(job_id.as_str()) {
                *active = None;
            }
        }

        match outcome {
            Ok(val) => {
                if let Some(cb) = &on_event {
                    cb(AiJobEvent {
                        job_id,
                        state: "completed".to_string(),
                        message: "AI signal analysis complete.".to_string(),
                        percent: 100,
                    });
                }
                Ok(val)
            }
            Err(err) => {
                if let Some(cb) = &on_event {
                    let state = if matches!(err, AppError::Cancelled(_)) {
                        "cancelled"
                    } else {
                        "error"
                    };
                    cb(AiJobEvent {
                        job_id,
                        state: state.to_string(),
                        message: err.to_string(),
                        percent: 0,
                    });
                }
                Err(err)
            }
        }
    }

    pub async fn run_academic_review(
        &self,
        input: AcademicReviewInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if !matches!(input.language.as_str(), "tr-TR" | "en-US") {
            return Err(AppError::Validation(format!(
                "Unsupported language: '{}'. Allowed: tr-TR, en-US.",
                input.language
            )));
        }
        let trimmed = input.text.trim();
        if trimmed.is_empty() {
            return Err(AppError::Validation(
                "Input text for academic review cannot be empty.".to_string(),
            ));
        }
        if input.text.len() > 12_000 {
            return Err(AppError::Validation(
                "Input text exceeds 12,000 byte limit for single local LLM academic review pass."
                    .to_string(),
            ));
        }
        let profile = input.profile.unwrap_or_else(|| "article".to_string());
        if !matches!(profile.as_str(), "article" | "thesis" | "proposal") {
            return Err(AppError::Validation(format!(
                "Unsupported writing profile: '{profile}'."
            )));
        }
        let max_suggestions = input.max_suggestions.unwrap_or(5).clamp(1, 8);
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("review-{}", Uuid::new_v4()));

        self.run_serialized_worker_job(
            job_id,
            "academic_review",
            "Queued local Qwen3.5 academic review...",
            "Academic review complete.",
            json!({
                "text": input.text,
                "language": input.language,
                "profile": profile,
                "max_suggestions": max_suggestions,
            }),
            180,
            on_event,
        )
        .await
    }

    pub async fn run_word_synonyms(
        &self,
        input: WordSynonymsInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if !matches!(input.language.as_str(), "tr-TR" | "en-US") {
            return Err(AppError::Validation(format!(
                "Unsupported language: '{}'. Allowed: tr-TR, en-US.",
                input.language
            )));
        }
        let word = input.word.trim();
        if word.is_empty() || word.chars().count() > 80 {
            return Err(AppError::Validation(
                "Selected word or phrase must be between 1 and 80 characters.".to_string(),
            ));
        }
        let sentence = input.sentence.trim();
        if sentence.is_empty() || sentence.chars().count() > 1500 {
            return Err(AppError::Validation(
                "Surrounding sentence context must be between 1 and 1500 characters.".to_string(),
            ));
        }
        let profile = input.profile.unwrap_or_else(|| "article".to_string());
        if !matches!(profile.as_str(), "article" | "thesis" | "proposal") {
            return Err(AppError::Validation(format!(
                "Unsupported writing profile: '{profile}'."
            )));
        }
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("syn-{}", Uuid::new_v4()));

        self.run_serialized_worker_job(
            job_id,
            "word_synonyms",
            "Queued context-aware local word recommender...",
            "Word recommendations ready.",
            json!({
                "word": word,
                "sentence": sentence,
                "language": input.language,
                "profile": profile,
            }),
            120,
            on_event,
        )
        .await
    }

    pub async fn verify_scientific_integrity(
        &self,
        input: VerifyIntegrityInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if !matches!(input.language.as_str(), "tr-TR" | "en-US") {
            return Err(AppError::Validation(format!(
                "Unsupported language: '{}'. Allowed: tr-TR, en-US.",
                input.language
            )));
        }
        let original = input.original.trim();
        let suggested = input.suggested.trim();
        if original.is_empty() || original.chars().count() > 4000 {
            return Err(AppError::Validation(
                "Original span must be between 1 and 4000 characters.".to_string(),
            ));
        }
        if suggested.is_empty() || suggested.chars().count() > 4000 {
            return Err(AppError::Validation(
                "Suggested replacement must be between 1 and 4000 characters.".to_string(),
            ));
        }
        if let Some(src) = &input.source_text {
            if src.len() > 250_000 {
                return Err(AppError::Validation(
                    "Source text exceeds 250,000 byte limit.".to_string(),
                ));
            }
        }
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("guard-{}", Uuid::new_v4()));

        self.run_serialized_worker_job(
            job_id,
            "verify_integrity",
            "Running Scientific Integrity Guard (Invariants + MiniLM)...",
            "Scientific integrity check complete.",
            json!({
                "original": original,
                "suggested": suggested,
                "source_text": input.source_text,
                "language": input.language,
                "use_minilm": input.use_minilm.unwrap_or(true),
            }),
            90,
            on_event,
        )
        .await
    }

    pub async fn run_local_similarity(
        &self,
        input: LocalSimilarityInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if input.active_text.trim().is_empty() {
            return Err(AppError::Validation(
                "Active manuscript text cannot be empty for local similarity analysis.".to_string(),
            ));
        }
        if input.active_text.len() > 250_000 {
            return Err(AppError::Validation(
                "Active manuscript exceeds 250,000 byte limit for local similarity.".to_string(),
            ));
        }
        if input.corpus_documents.len() > 50 {
            return Err(AppError::Validation(
                "Local similarity supports up to 50 comparison documents per run.".to_string(),
            ));
        }
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("sim-{}", Uuid::new_v4()));

        let corpus_payload: Vec<Value> = input
            .corpus_documents
            .into_iter()
            .take(50)
            .map(|doc| {
                let bounded: String = doc.text.chars().take(60_000).collect();
                json!({
                    "id": doc.id,
                    "title": doc.title,
                    "text": bounded,
                })
            })
            .collect();

        self.run_serialized_worker_job(
            job_id,
            "local_similarity",
            "Running offline MiniLM local similarity analysis...",
            "Local similarity analysis complete.",
            json!({
                "active_text": input.active_text,
                "active_title": input.active_title.unwrap_or_else(|| "Active Draft".to_string()),
                "corpus_documents": corpus_payload,
            }),
            150,
            on_event,
        )
        .await
    }

    pub async fn verify_doi_metadata(
        &self,
        input: VerifyDoiInput,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if !input.explicit_user_consent {
            return Err(AppError::Security(
                "Opt-in DOI verification requires explicit user consent (local-first default)."
                    .to_string(),
            ));
        }
        let doi = input.doi.trim();
        if doi.len() < 7 || doi.len() > 200 || !doi.starts_with("10.") || !doi.contains('/') {
            return Err(AppError::Validation(format!(
                "Invalid DOI syntax: '{doi}'. Expected format '10.xxxx/...'."
            )));
        }
        if doi.chars().any(|c| c.is_whitespace()) || doi.contains("..") {
            return Err(AppError::Security(
                "DOI contains disallowed whitespace or path traversal characters.".to_string(),
            ));
        }
        let provider = input.provider.unwrap_or_else(|| "auto".to_string());
        if !matches!(provider.as_str(), "auto" | "crossref" | "openalex") {
            return Err(AppError::Validation(format!(
                "Unsupported DOI provider: '{provider}'. Allowed: auto, crossref, openalex."
            )));
        }
        let job_id = input
            .job_id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("doi-{}", Uuid::new_v4()));

        self.run_serialized_worker_job(
            job_id,
            "verify_doi",
            "Checking opt-in DOI metadata (Crossref / OpenAlex)...",
            "Opt-in DOI verification finished.",
            json!({
                "doi": doi,
                "explicit_user_consent": true,
                "provider": provider,
            }),
            30,
            on_event,
        )
        .await
    }

    #[allow(clippy::too_many_arguments)]
    async fn run_serialized_worker_job(
        &self,
        job_id: String,
        action: &str,
        queued_msg: &str,
        done_msg: &str,
        payload: Value,
        timeout_secs: u64,
        on_event: Option<Arc<dyn Fn(AiJobEvent) + Send + Sync>>,
    ) -> Result<Value, AppError> {
        if let Some(cb) = &on_event {
            cb(AiJobEvent {
                job_id: job_id.clone(),
                state: "queued".to_string(),
                message: queued_msg.to_string(),
                percent: 5,
            });
        }

        let _permit = self
            .heavy_queue
            .acquire()
            .await
            .map_err(|_| AppError::LockPoisoned)?;

        {
            let mut active = self.active_job_id.lock().await;
            *active = Some(job_id.clone());
        }

        let active_profile = self.profile.lock().await.clone();
        let _ = self
            .supervisor
            .send_request(
                format!("sync-prof-{}", Uuid::new_v4()),
                "set_profile",
                json!({ "profile": active_profile }),
                10,
                None,
            )
            .await;

        let progress_sink: Option<ProgressSink> = on_event.as_ref().map(|cb| {
            let cb_clone = Arc::clone(cb);
            Arc::new(move |payload: WorkerProgressPayload| {
                cb_clone(AiJobEvent {
                    job_id: payload.job_id,
                    state: "running".to_string(),
                    message: payload.message,
                    percent: payload.percent,
                });
            }) as ProgressSink
        });

        let outcome = self
            .supervisor
            .send_request(job_id.clone(), action, payload, timeout_secs, progress_sink)
            .await;

        {
            let mut active = self.active_job_id.lock().await;
            if active.as_deref() == Some(job_id.as_str()) {
                *active = None;
            }
        }

        match outcome {
            Ok(val) => {
                if let Some(cb) = &on_event {
                    cb(AiJobEvent {
                        job_id,
                        state: "completed".to_string(),
                        message: done_msg.to_string(),
                        percent: 100,
                    });
                }
                Ok(val)
            }
            Err(err) => {
                if let Some(cb) = &on_event {
                    let state = if matches!(err, AppError::Cancelled(_)) {
                        "cancelled"
                    } else {
                        "error"
                    };
                    cb(AiJobEvent {
                        job_id,
                        state: state.to_string(),
                        message: err.to_string(),
                        percent: 0,
                    });
                }
                Err(err)
            }
        }
    }

    pub fn kill_on_exit(&self) {
        self.supervisor.kill_blocking_on_exit();
    }

    fn parse_worker_health(val: Value, fallback_profile: String) -> Result<AiRuntimeStatus, AppError> {
        let models = val
            .get("models")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|item| {
                        Some(ModelSlotStatusDto {
                            key: item.get("key")?.as_str()?.to_string(),
                            hf_id: item.get("hf_id")?.as_str()?.to_string(),
                            role: item.get("role")?.as_str()?.to_string(),
                            cached_locally: item
                                .get("cached_locally")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false),
                            loaded: item
                                .get("loaded")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false),
                            snapshot_dir: item
                                .get("snapshot_dir")
                                .and_then(|v| v.as_str())
                                .map(ToString::to_string),
                            last_load_ms: item.get("last_load_ms").and_then(|v| v.as_u64()),
                        })
                    })
                    .collect()
            })
            .unwrap_or_default();

        let ollama_obj = val.get("ollama");
        let ollama = OllamaStatusDto {
            endpoint: ollama_obj
                .and_then(|o| o.get("endpoint"))
                .and_then(|v| v.as_str())
                .unwrap_or("http://127.0.0.1:11434")
                .to_string(),
            reachable: ollama_obj
                .and_then(|o| o.get("reachable"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            default_model: ollama_obj
                .and_then(|o| o.get("default_model"))
                .and_then(|v| v.as_str())
                .unwrap_or("qwen3.5:4b")
                .to_string(),
            default_model_available: ollama_obj
                .and_then(|o| o.get("default_model_available"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            installed_models: ollama_obj
                .and_then(|o| o.get("installed_models"))
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(ToString::to_string))
                        .collect()
                })
                .unwrap_or_default(),
            blocked_models: ollama_obj
                .and_then(|o| o.get("blocked_models"))
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|x| x.as_str().map(ToString::to_string))
                        .collect()
                })
                .unwrap_or_default(),
            error: ollama_obj
                .and_then(|o| o.get("error"))
                .and_then(|v| v.as_str())
                .map(ToString::to_string),
        };

        Ok(AiRuntimeStatus {
            python_available: true,
            worker_running: true,
            worker_pid: val.get("pid").and_then(|v| v.as_u64()).map(|n| n as u32),
            python_version: val
                .get("python_version")
                .and_then(|v| v.as_str())
                .map(ToString::to_string),
            profile: val
                .get("profile")
                .and_then(|v| v.as_str())
                .map(ToString::to_string)
                .unwrap_or(fallback_profile),
            ram_rss_mb: val
                .get("ram_rss_mb")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            active_job_id: val
                .get("active_job_id")
                .and_then(|v| v.as_str())
                .map(ToString::to_string),
            offline_enforced: val
                .get("offline_enforced")
                .and_then(|v| v.as_bool())
                .unwrap_or(true),
            trust_remote_code: val
                .get("trust_remote_code")
                .and_then(|v| v.as_bool())
                .unwrap_or(false),
            models,
            ollama,
            error: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_profiles_and_probe_targets() {
        assert!(AiRuntimeService::validate_profile("economic").is_ok());
        assert!(AiRuntimeService::validate_profile("balanced").is_ok());
        assert!(AiRuntimeService::validate_profile("high_performance").is_ok());
        assert!(AiRuntimeService::validate_profile("turbo").is_err());

        assert!(AiRuntimeService::validate_probe_target("berturk").is_ok());
        assert!(AiRuntimeService::validate_probe_target("xlmr").is_ok());
        assert!(AiRuntimeService::validate_probe_target("minilm").is_ok());
        assert!(AiRuntimeService::validate_probe_target("ollama_qwen").is_ok());
        assert!(AiRuntimeService::validate_probe_target("deepseek").is_err());
    }

    #[test]
    fn lazy_status_does_not_spawn_worker_when_stopped() {
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("tokio runtime");
        rt.block_on(async {
            let svc = AiRuntimeService::default();
            let status = svc.get_status(false).await.expect("lazy status ok");
            assert!(!status.worker_running);
            assert_eq!(status.ram_rss_mb, 0.0);
            assert!(status.offline_enforced);
            assert!(!status.trust_remote_code);
        });
    }

    #[test]
    fn validates_writing_review_and_synonym_inputs_before_spawning_worker() {
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("tokio runtime");
        rt.block_on(async {
            let svc = AiRuntimeService::default();

            assert!(svc
                .run_academic_review(
                    AcademicReviewInput {
                        text: "   ".to_string(),
                        language: "tr-TR".to_string(),
                        profile: Some("article".to_string()),
                        max_suggestions: Some(4),
                        job_id: None,
                    },
                    None
                )
                .await
                .is_err());

            assert!(svc
                .run_word_synonyms(
                    WordSynonymsInput {
                        word: "".to_string(),
                        sentence: "Örnek cümle.".to_string(),
                        language: "tr-TR".to_string(),
                        profile: Some("article".to_string()),
                        job_id: None,
                    },
                    None
                )
                .await
                .is_err());

            assert!(svc
                .verify_scientific_integrity(
                    VerifyIntegrityInput {
                        original: "   ".to_string(),
                        suggested: "Öneri".to_string(),
                        source_text: None,
                        language: "tr-TR".to_string(),
                        use_minilm: Some(true),
                        job_id: None,
                    },
                    None
                )
                .await
                .is_err());

            assert!(svc
                .verify_doi_metadata(
                    VerifyDoiInput {
                        doi: "10.1007/s40979-026-00226-w".to_string(),
                        reference_id: None,
                        explicit_user_consent: false,
                        provider: Some("auto".to_string()),
                        job_id: None,
                    },
                    None
                )
                .await
                .is_err());
        });
    }
}
