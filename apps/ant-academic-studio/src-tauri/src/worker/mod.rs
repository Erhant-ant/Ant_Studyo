use crate::error::AppError;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::{oneshot, Mutex};
use tokio::time::{timeout, Duration};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkerEventFrame {
    pub id: String,
    pub event: String,
    pub data: Value,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkerProgressPayload {
    pub job_id: String,
    pub message: String,
    pub percent: u8,
}

pub type ProgressSink = Arc<dyn Fn(WorkerProgressPayload) + Send + Sync>;

struct PendingRequest {
    tx: oneshot::Sender<Result<Value, AppError>>,
    progress: Option<ProgressSink>,
}

struct RunningWorker {
    child: Child,
    stdin: ChildStdin,
    pid: Option<u32>,
}

pub struct PythonWorkerSupervisor {
    running: Arc<Mutex<Option<RunningWorker>>>,
    pending: Arc<Mutex<HashMap<String, PendingRequest>>>,
    python_override: Option<PathBuf>,
    script_override: Option<PathBuf>,
}

impl Default for PythonWorkerSupervisor {
    fn default() -> Self {
        Self::new(None, None)
    }
}

impl PythonWorkerSupervisor {
    pub fn new(python_override: Option<PathBuf>, script_override: Option<PathBuf>) -> Self {
        Self {
            running: Arc::new(Mutex::new(None)),
            pending: Arc::new(Mutex::new(HashMap::new())),
            python_override,
            script_override,
        }
    }

    pub fn resolve_python_executable(&self) -> Result<PathBuf, AppError> {
        if let Some(path) = &self.python_override {
            if path.is_file() {
                return Ok(path.clone());
            }
            return Err(AppError::Worker(
                "Configured Python override path does not exist.".to_string(),
            ));
        }

        if let Ok(env_py) = std::env::var("ANT_ACADEMIC_PYTHON") {
            let p = PathBuf::from(env_py);
            if p.is_file() {
                return Ok(p);
            }
        }

        #[cfg(windows)]
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let candidate = PathBuf::from(local_app_data)
                .join("AntAcademicAI")
                .join(".venv")
                .join("Scripts")
                .join("python.exe");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }

        #[cfg(not(windows))]
        if let Ok(home) = std::env::var("HOME") {
            let candidate = PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("AntAcademicAI")
                .join(".venv")
                .join("bin")
                .join("python");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }

        Err(AppError::Worker(
            "Local AI Python environment (%LOCALAPPDATA%\\AntAcademicAI\\.venv) not found."
                .to_string(),
        ))
    }

    pub fn resolve_worker_script(&self) -> Result<PathBuf, AppError> {
        if let Some(path) = &self.script_override {
            if path.is_file() {
                return Ok(path.clone());
            }
            return Err(AppError::Worker(
                "Configured Python worker script override does not exist.".to_string(),
            ));
        }

        if let Ok(env_script) = std::env::var("ANT_ACADEMIC_WORKER_SCRIPT") {
            let p = PathBuf::from(env_script);
            if p.is_file() {
                return Ok(p);
            }
        }

        // Dev / workspace path relative to src-tauri Cargo manifest dir
        let manifest_parent = Path::new(env!("CARGO_MANIFEST_DIR")).parent();
        if let Some(app_root) = manifest_parent {
            let dev_candidate = app_root.join("python-worker").join("worker.py");
            if dev_candidate.is_file() {
                return Ok(dev_candidate);
            }
        }

        // Bundled executable sibling path
        if let Ok(exe_path) = std::env::current_exe() {
            if let Some(exe_dir) = exe_path.parent() {
                let bundled = exe_dir.join("python-worker").join("worker.py");
                if bundled.is_file() {
                    return Ok(bundled);
                }
            }
        }

        Err(AppError::Worker(
            "python-worker/worker.py could not be located.".to_string(),
        ))
    }

    pub async fn is_running(&self) -> bool {
        let mut guard = self.running.lock().await;
        if let Some(worker) = guard.as_mut() {
            match worker.child.try_wait() {
                Ok(None) => return true,
                Ok(Some(_)) | Err(_) => {
                    *guard = None;
                    return false;
                }
            }
        }
        false
    }

    pub async fn ensure_started(&self) -> Result<Option<u32>, AppError> {
        let mut guard = self.running.lock().await;
        if let Some(worker) = guard.as_mut() {
            if matches!(worker.child.try_wait(), Ok(None)) {
                return Ok(worker.pid);
            }
            *guard = None;
        }

        let python_exe = self.resolve_python_executable()?;
        let worker_script = self.resolve_worker_script()?;

        let mut cmd = Command::new(&python_exe);
        cmd.arg("-u")
            .arg(&worker_script)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .env("PYTHONUTF8", "1")
            .env("PYTHONIOENCODING", "utf-8")
            .env("HF_HUB_OFFLINE", "1")
            .env("TRANSFORMERS_OFFLINE", "1")
            .env("HF_DATASETS_OFFLINE", "1")
            .env("TOKENIZERS_PARALLELISM", "false")
            .env("HF_HUB_DISABLE_TELEMETRY", "1")
            .kill_on_drop(true);

        #[cfg(windows)]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = cmd
            .spawn()
            .map_err(|e| AppError::Worker(format!("Failed to spawn Python AI worker: {e}")))?;

        let pid = child.id();
        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| AppError::Worker("Python worker stdin unavailable".to_string()))?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| AppError::Worker("Python worker stdout unavailable".to_string()))?;

        let pending_map = Arc::clone(&self.pending);
        let running_ref = Arc::clone(&self.running);

        tokio::spawn(async move {
            let mut reader = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = reader.next_line().await {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let Ok(frame) = serde_json::from_str::<WorkerEventFrame>(trimmed) else {
                    continue;
                };

                if frame.event == "progress" {
                    let sink = {
                        let map = pending_map.lock().await;
                        map.get(&frame.id).and_then(|entry| entry.progress.clone())
                    };
                    if let Some(cb) = sink {
                        let message = frame
                            .data
                            .get("message")
                            .and_then(|v| v.as_str())
                            .unwrap_or("Working...")
                            .to_string();
                        let percent = frame
                            .data
                            .get("percent")
                            .and_then(|v| v.as_u64())
                            .unwrap_or(0)
                            .min(100) as u8;
                        cb(WorkerProgressPayload {
                            job_id: frame.id,
                            message,
                            percent,
                        });
                    }
                    continue;
                }

                let entry = {
                    let mut map = pending_map.lock().await;
                    map.remove(&frame.id)
                };
                if let Some(pending_req) = entry {
                    let outcome = match frame.event.as_str() {
                        "result" => Ok(frame.data),
                        "cancelled" => {
                            let msg = frame
                                .data
                                .get("message")
                                .and_then(|v| v.as_str())
                                .unwrap_or("AI job cancelled")
                                .to_string();
                            Err(AppError::Cancelled(msg))
                        }
                        "error" => {
                            let code = frame
                                .data
                                .get("code")
                                .and_then(|v| v.as_str())
                                .unwrap_or("WORKER_ERROR");
                            let msg = frame
                                .data
                                .get("message")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Unknown worker error")
                                .to_string();
                            if code == "SECURITY_ERROR" {
                                Err(AppError::Security(msg))
                            } else if code == "VALIDATION_ERROR" {
                                Err(AppError::Validation(msg))
                            } else {
                                Err(AppError::Worker(msg))
                            }
                        }
                        other => Err(AppError::Worker(format!(
                            "Unexpected worker event type: {other}"
                        ))),
                    };
                    let _ = pending_req.tx.send(outcome);
                }
            }

            // Worker closed stdout: drain any remaining waiters cleanly so nothing deadlocks
            let mut map = pending_map.lock().await;
            for (_, req) in map.drain() {
                let _ = req.tx.send(Err(AppError::Worker(
                    "Python AI worker terminated before completing request.".to_string(),
                )));
            }
            let mut run_guard = running_ref.lock().await;
            *run_guard = None;
        });

        *guard = Some(RunningWorker { child, stdin, pid });
        Ok(pid)
    }

    pub async fn send_request(
        &self,
        request_id: String,
        action: &str,
        payload: Value,
        timeout_secs: u64,
        progress: Option<ProgressSink>,
    ) -> Result<Value, AppError> {
        self.ensure_started().await?;

        let (tx, rx) = oneshot::channel();
        {
            let mut map = self.pending.lock().await;
            map.insert(request_id.clone(), PendingRequest { tx, progress });
        }

        let line = serde_json::to_string(&json!({
            "id": request_id,
            "action": action,
            "payload": payload,
        }))
        .map_err(|e| AppError::Worker(format!("Failed to serialize NDJSON request: {e}")))?;

        let write_result = {
            let mut guard = self.running.lock().await;
            if let Some(worker) = guard.as_mut() {
                let res = worker.stdin.write_all(line.as_bytes()).await;
                let res2 = if res.is_ok() {
                    worker.stdin.write_all(b"\n").await
                } else {
                    res
                };
                if res2.is_ok() {
                    worker.stdin.flush().await
                } else {
                    res2
                }
            } else {
                Err(std::io::Error::new(
                    std::io::ErrorKind::BrokenPipe,
                    "Python worker is not running",
                ))
            }
        };

        if let Err(err) = write_result {
            let mut map = self.pending.lock().await;
            map.remove(&request_id);
            return Err(AppError::Worker(format!(
                "Failed writing request to Python worker: {err}"
            )));
        }

        match timeout(Duration::from_secs(timeout_secs), rx).await {
            Ok(Ok(outcome)) => outcome,
            Ok(Err(_)) => Err(AppError::Worker(
                "Python worker response channel closed unexpectedly.".to_string(),
            )),
            Err(_) => {
                let mut map = self.pending.lock().await;
                map.remove(&request_id);
                Err(AppError::Worker(format!(
                    "Python AI worker timed out after {timeout_secs}s on '{action}'."
                )))
            }
        }
    }

    pub async fn stop(&self) -> Result<bool, AppError> {
        if !self.is_running().await {
            return Ok(false);
        }

        let shutdown_id = format!("shutdown-{}", uuid::Uuid::new_v4());
        let _ = self
            .send_request(shutdown_id, "shutdown", json!({}), 5, None)
            .await;

        let mut guard = self.running.lock().await;
        if let Some(mut worker) = guard.take() {
            let exited = timeout(Duration::from_secs(2), worker.child.wait()).await;
            if exited.is_err() {
                let _ = worker.child.kill().await;
                let _ = worker.child.wait().await;
            }
            return Ok(true);
        }
        Ok(false)
    }

    pub fn kill_blocking_on_exit(&self) {
        if let Ok(mut guard) = self.running.try_lock() {
            if let Some(mut worker) = guard.take() {
                let _ = worker.child.start_kill();
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spawns_real_python_worker_health_profile_and_clean_shutdown() {
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("tokio runtime");
        rt.block_on(async {
            let supervisor = PythonWorkerSupervisor::default();
            if supervisor.resolve_python_executable().is_err() {
                return;
            }

            assert!(!supervisor.is_running().await);
            let health = supervisor
                .send_request("rust-h1".to_string(), "health", json!({}), 15, None)
                .await
                .expect("health should succeed");

            assert_eq!(health.get("offline_enforced"), Some(&Value::Bool(true)));
            assert_eq!(health.get("trust_remote_code"), Some(&Value::Bool(false)));
            assert!(supervisor.is_running().await);

            let prof = supervisor
                .send_request(
                    "rust-p1".to_string(),
                    "set_profile",
                    json!({ "profile": "economic" }),
                    10,
                    None,
                )
                .await
                .expect("set_profile should succeed");
            assert_eq!(
                prof.get("profile"),
                Some(&Value::String("economic".to_string()))
            );

            let stopped = supervisor.stop().await.expect("stop should succeed");
            assert!(stopped);
            assert!(!supervisor.is_running().await);
        });
    }
}
