use crate::error::AppError;
use crate::security::sanitize_fts5_query;
use crate::text::analyze_metrics;
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

pub const CURRENT_SCHEMA_VERSION: i64 = 4;

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseHealth {
    pub ready: bool,
    pub sqlite_version: String,
    pub fts5_enabled: bool,
    pub schema_version: i64,
    pub document_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentSummary {
    pub id: String,
    pub title: String,
    pub language: String,
    pub profile: String,
    pub content_text: String,
    pub content_html: String,
    pub word_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentVersion {
    pub id: String,
    pub document_id: String,
    pub content_text: String,
    pub content_html: String,
    pub word_count: i64,
    pub trigger_reason: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateDocumentInput {
    pub title: String,
    pub language: String,
    pub profile: String,
    pub content_text: String,
    #[serde(default)]
    pub content_html: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateDocumentInput {
    pub id: String,
    pub title: String,
    pub language: String,
    pub profile: String,
    pub content_text: String,
    #[serde(default)]
    pub content_html: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveVersionInput {
    pub document_id: String,
    pub content_text: String,
    #[serde(default)]
    pub content_html: String,
    pub trigger_reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisRunRecord {
    pub id: String,
    pub document_id: String,
    pub engine: String,
    pub model_versions_json: String,
    pub calibration_state: String,
    pub result_json: String,
    pub duration_ms: i64,
    pub created_at: String,
}

#[derive(Debug, Clone)]
pub struct SaveAnalysisRunInput {
    pub document_id: String,
    pub engine: String,
    pub model_versions_json: String,
    pub calibration_state: String,
    pub result_json: String,
    pub duration_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonalDictionaryEntry {
    pub id: String,
    pub term: String,
    pub language: String,
    pub discipline: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddDictionaryTermInput {
    pub term: String,
    pub language: String,
    #[serde(default)]
    pub discipline: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IgnoredRuleEntry {
    pub id: String,
    pub document_id: String,
    pub rule_code: String,
    pub span_hash: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AddIgnoredRuleInput {
    pub document_id: String,
    pub rule_code: String,
    pub span_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceRecord {
    pub id: String,
    pub citekey: String,
    pub title: String,
    pub authors_json: String,
    pub year: String,
    pub venue: String,
    pub doi: String,
    pub csl_json: String,
    pub source_format: String,
    pub verified_status: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertReferenceInput {
    pub citekey: String,
    pub title: String,
    #[serde(default = "default_empty_array_json")]
    pub authors_json: String,
    #[serde(default)]
    pub year: String,
    #[serde(default)]
    pub venue: String,
    #[serde(default)]
    pub doi: String,
    #[serde(default = "default_empty_object_json")]
    pub csl_json: String,
    #[serde(default = "default_manual_format")]
    pub source_format: String,
}

fn default_empty_array_json() -> String {
    "[]".to_string()
}

fn default_empty_object_json() -> String {
    "{}".to_string()
}

fn default_manual_format() -> String {
    "manual".to_string()
}

fn validate_metadata(title: &str, language: &str, profile: &str) -> Result<String, AppError> {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation(
            "Document title cannot be empty".to_string(),
        ));
    }
    if trimmed.chars().count() > 200 {
        return Err(AppError::Validation(
            "Document title exceeds 200 character limit".to_string(),
        ));
    }
    if !matches!(language, "tr-TR" | "en-US") {
        return Err(AppError::Validation(
            "Unsupported language code (allowed: tr-TR, en-US)".to_string(),
        ));
    }
    if !matches!(profile, "article" | "thesis" | "proposal") {
        return Err(AppError::Validation(
            "Unsupported profile (allowed: article, thesis, proposal)".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

fn validate_trigger_reason(reason: &str) -> Result<(), AppError> {
    if !matches!(reason, "manual" | "autosave" | "import" | "before_restore") {
        return Err(AppError::Validation(
            "Unsupported version trigger reason".to_string(),
        ));
    }
    Ok(())
}

impl Database {
    pub fn open_file(path: &Path) -> Result<Self, AppError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        Self::init_connection(conn)
    }

    pub fn open_in_memory() -> Result<Self, AppError> {
        let conn = Connection::open_in_memory()?;
        Self::init_connection(conn)
    }

    fn init_connection(conn: Connection) -> Result<Self, AppError> {
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;
            PRAGMA busy_timeout = 5000;
            PRAGMA synchronous = NORMAL;
            ",
        )?;

        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
        };
        db.run_migrations()?;
        Ok(db)
    }

    fn run_migrations(&self) -> Result<(), AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at TEXT NOT NULL
            );
            ",
        )?;

        let existing_version: i64 = conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;

        if existing_version < 1 {
            conn.execute_batch(
                "
                BEGIN IMMEDIATE;

                CREATE TABLE IF NOT EXISTS documents (
                    rowid INTEGER PRIMARY KEY AUTOINCREMENT,
                    id TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'tr-TR',
                    profile TEXT NOT NULL DEFAULT 'article',
                    content_text TEXT NOT NULL DEFAULT '',
                    word_count INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
                    title,
                    content_text,
                    content='documents',
                    content_rowid='rowid',
                    tokenize='unicode61'
                );

                CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
                    INSERT INTO documents_fts(rowid, title, content_text)
                    VALUES (new.rowid, new.title, new.content_text);
                END;

                CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
                    INSERT INTO documents_fts(documents_fts, rowid, title, content_text)
                    VALUES ('delete', old.rowid, old.title, old.content_text);
                END;

                CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE ON documents BEGIN
                    INSERT INTO documents_fts(documents_fts, rowid, title, content_text)
                    VALUES ('delete', old.rowid, old.title, old.content_text);
                    INSERT INTO documents_fts(rowid, title, content_text)
                    VALUES (new.rowid, new.title, new.content_text);
                END;

                CREATE TABLE IF NOT EXISTS document_versions (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    content_text TEXT NOT NULL,
                    word_count INTEGER NOT NULL DEFAULT 0,
                    trigger_reason TEXT NOT NULL DEFAULT 'manual',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS analysis_runs (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    engine TEXT NOT NULL,
                    calibration_state TEXT NOT NULL,
                    result_json TEXT NOT NULL,
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS personal_dictionary (
                    id TEXT PRIMARY KEY,
                    term TEXT NOT NULL,
                    language TEXT NOT NULL,
                    discipline TEXT NOT NULL DEFAULT 'general',
                    created_at TEXT NOT NULL,
                    UNIQUE(term, language)
                );

                CREATE TABLE IF NOT EXISTS ignored_rules (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    rule_code TEXT NOT NULL,
                    span_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                COMMIT;
                ",
            )?;

            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![1_i64, now],
            )?;
        }

        if existing_version < 2 {
            conn.execute_batch(
                "
                BEGIN IMMEDIATE;
                ALTER TABLE documents ADD COLUMN content_html TEXT NOT NULL DEFAULT '';
                ALTER TABLE document_versions ADD COLUMN content_html TEXT NOT NULL DEFAULT '';
                CREATE INDEX IF NOT EXISTS idx_document_versions_doc_created
                    ON document_versions(document_id, created_at DESC);
                COMMIT;
                ",
            )?;

            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![2_i64, now],
            )?;
        }

        if existing_version < 3 {
            conn.execute_batch(
                "
                BEGIN IMMEDIATE;
                CREATE TABLE IF NOT EXISTS analysis_runs (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    engine TEXT NOT NULL,
                    calibration_state TEXT NOT NULL,
                    result_json TEXT NOT NULL,
                    duration_ms INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
                );
                ALTER TABLE analysis_runs ADD COLUMN model_versions_json TEXT NOT NULL DEFAULT '{}';
                CREATE INDEX IF NOT EXISTS idx_analysis_runs_doc_created
                    ON analysis_runs(document_id, created_at DESC);
                COMMIT;
                ",
            )?;

            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![3_i64, now],
            )?;
        }

        if existing_version < 4 {
            conn.execute_batch(
                "
                BEGIN IMMEDIATE;
                CREATE TABLE IF NOT EXISTS references_library (
                    id TEXT PRIMARY KEY,
                    citekey TEXT NOT NULL,
                    title TEXT NOT NULL,
                    authors_json TEXT NOT NULL DEFAULT '[]',
                    year TEXT NOT NULL DEFAULT '',
                    venue TEXT NOT NULL DEFAULT '',
                    doi TEXT NOT NULL DEFAULT '',
                    csl_json TEXT NOT NULL DEFAULT '{}',
                    source_format TEXT NOT NULL DEFAULT 'manual',
                    verified_status TEXT NOT NULL DEFAULT 'unverified',
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_references_library_doi
                    ON references_library(doi);
                CREATE INDEX IF NOT EXISTS idx_references_library_citekey
                    ON references_library(citekey);
                COMMIT;
                ",
            )?;

            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
                params![CURRENT_SCHEMA_VERSION, now],
            )?;
        }

        Ok(())
    }

    pub fn health_check(&self) -> Result<DatabaseHealth, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let sqlite_version: String =
            conn.query_row("SELECT sqlite_version()", [], |row| row.get(0))?;
        let fts5_enabled: bool = conn
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_compile_options WHERE compile_options LIKE 'ENABLE_FTS5%')",
                [],
                |row| row.get(0),
            )
            .unwrap_or(false);
        let schema_version: i64 = conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;
        let document_count: i64 =
            conn.query_row("SELECT COUNT(*) FROM documents", [], |row| row.get(0))?;

        Ok(DatabaseHealth {
            ready: true,
            sqlite_version,
            fts5_enabled,
            schema_version,
            document_count,
        })
    }

    pub fn create_document(&self, input: CreateDocumentInput) -> Result<DocumentSummary, AppError> {
        let title = validate_metadata(&input.title, &input.language, &input.profile)?;
        let metrics = analyze_metrics(&input.content_text);
        let word_count = metrics.words as i64;
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        conn.execute(
            "INSERT INTO documents (id, title, language, profile, content_text, content_html, word_count, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                id,
                title,
                input.language,
                input.profile,
                input.content_text,
                input.content_html,
                word_count,
                now,
                now
            ],
        )?;

        Ok(DocumentSummary {
            id,
            title,
            language: input.language,
            profile: input.profile,
            content_text: input.content_text,
            content_html: input.content_html,
            word_count,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn update_document(&self, input: UpdateDocumentInput) -> Result<DocumentSummary, AppError> {
        let title = validate_metadata(&input.title, &input.language, &input.profile)?;
        let metrics = analyze_metrics(&input.content_text);
        let word_count = metrics.words as i64;
        let now = Utc::now().to_rfc3339();

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute(
            "UPDATE documents
             SET title = ?1, language = ?2, profile = ?3, content_text = ?4, content_html = ?5, word_count = ?6, updated_at = ?7
             WHERE id = ?8",
            params![
                title,
                input.language,
                input.profile,
                input.content_text,
                input.content_html,
                word_count,
                now,
                input.id
            ],
        )?;

        if affected == 0 {
            return Err(AppError::NotFound(format!(
                "Document not found: {}",
                input.id
            )));
        }

        let created_at: String = conn.query_row(
            "SELECT created_at FROM documents WHERE id = ?1",
            params![input.id],
            |row| row.get(0),
        )?;

        Ok(DocumentSummary {
            id: input.id,
            title,
            language: input.language,
            profile: input.profile,
            content_text: input.content_text,
            content_html: input.content_html,
            word_count,
            created_at,
            updated_at: now,
        })
    }

    pub fn list_documents(&self) -> Result<Vec<DocumentSummary>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, title, language, profile, content_text, content_html, word_count, created_at, updated_at
             FROM documents
             ORDER BY updated_at DESC, rowid DESC",
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(DocumentSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                language: row.get(2)?,
                profile: row.get(3)?,
                content_text: row.get(4)?,
                content_html: row.get(5)?,
                word_count: row.get(6)?,
                created_at: row.get(7)?,
                updated_at: row.get(8)?,
            })
        })?;

        let mut docs = Vec::new();
        for item in rows {
            docs.push(item?);
        }
        Ok(docs)
    }

    pub fn search_documents_fts(&self, raw_query: &str) -> Result<Vec<DocumentSummary>, AppError> {
        let safe_query = sanitize_fts5_query(raw_query);
        if safe_query.is_empty() {
            return self.list_documents();
        }

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT d.id, d.title, d.language, d.profile, d.content_text, d.content_html, d.word_count, d.created_at, d.updated_at
             FROM documents d
             INNER JOIN documents_fts fts ON d.rowid = fts.rowid
             WHERE documents_fts MATCH ?1
             ORDER BY bm25(documents_fts), d.updated_at DESC",
        )?;

        let rows = stmt.query_map(params![safe_query], |row| {
            Ok(DocumentSummary {
                id: row.get(0)?,
                title: row.get(1)?,
                language: row.get(2)?,
                profile: row.get(3)?,
                content_text: row.get(4)?,
                content_html: row.get(5)?,
                word_count: row.get(6)?,
                created_at: row.get(7)?,
                updated_at: row.get(8)?,
            })
        })?;

        let mut docs = Vec::new();
        for item in rows {
            docs.push(item?);
        }
        Ok(docs)
    }

    pub fn delete_document(&self, id: &str) -> Result<bool, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute("DELETE FROM documents WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("Document not found: {id}")));
        }
        Ok(true)
    }

    pub fn save_document_version(
        &self,
        input: SaveVersionInput,
    ) -> Result<DocumentVersion, AppError> {
        validate_trigger_reason(&input.trigger_reason)?;
        let metrics = analyze_metrics(&input.content_text);
        let word_count = metrics.words as i64;
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM documents WHERE id = ?1)",
            params![input.document_id],
            |row| row.get(0),
        )?;
        if !exists {
            return Err(AppError::NotFound(format!(
                "Document not found: {}",
                input.document_id
            )));
        }

        conn.execute(
            "INSERT INTO document_versions (id, document_id, content_text, content_html, word_count, trigger_reason, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![
                id,
                input.document_id,
                input.content_text,
                input.content_html,
                word_count,
                input.trigger_reason,
                now
            ],
        )?;

        Ok(DocumentVersion {
            id,
            document_id: input.document_id,
            content_text: input.content_text,
            content_html: input.content_html,
            word_count,
            trigger_reason: input.trigger_reason,
            created_at: now,
        })
    }

    pub fn list_document_versions(&self, document_id: &str) -> Result<Vec<DocumentVersion>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, document_id, content_text, content_html, word_count, trigger_reason, created_at
             FROM document_versions
             WHERE document_id = ?1
             ORDER BY created_at DESC, rowid DESC
             LIMIT 100",
        )?;

        let rows = stmt.query_map(params![document_id], |row| {
            Ok(DocumentVersion {
                id: row.get(0)?,
                document_id: row.get(1)?,
                content_text: row.get(2)?,
                content_html: row.get(3)?,
                word_count: row.get(4)?,
                trigger_reason: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?;

        let mut versions = Vec::new();
        for item in rows {
            versions.push(item?);
        }
        Ok(versions)
    }

    pub fn restore_document_version(
        &self,
        document_id: &str,
        version_id: &str,
    ) -> Result<DocumentSummary, AppError> {
        let mut conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let tx = conn.transaction()?;

        let (curr_title, curr_lang, curr_profile, curr_text, curr_html, curr_words, created_at): (
            String,
            String,
            String,
            String,
            String,
            i64,
            String,
        ) = tx
            .query_row(
                "SELECT title, language, profile, content_text, content_html, word_count, created_at
                 FROM documents WHERE id = ?1",
                params![document_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                        row.get(6)?,
                    ))
                },
            )
            .map_err(|_| AppError::NotFound(format!("Document not found: {document_id}")))?;

        let (target_text, target_html, target_words): (String, String, i64) = tx
            .query_row(
                "SELECT content_text, content_html, word_count
                 FROM document_versions WHERE id = ?1 AND document_id = ?2",
                params![version_id, document_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .map_err(|_| AppError::NotFound(format!("Version not found: {version_id}")))?;

        let now = Utc::now().to_rfc3339();
        let backup_id = Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO document_versions (id, document_id, content_text, content_html, word_count, trigger_reason, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, 'before_restore', ?6)",
            params![backup_id, document_id, curr_text, curr_html, curr_words, now],
        )?;

        tx.execute(
            "UPDATE documents
             SET content_text = ?1, content_html = ?2, word_count = ?3, updated_at = ?4
             WHERE id = ?5",
            params![target_text, target_html, target_words, now, document_id],
        )?;

        tx.commit()?;

        Ok(DocumentSummary {
            id: document_id.to_string(),
            title: curr_title,
            language: curr_lang,
            profile: curr_profile,
            content_text: target_text,
            content_html: target_html,
            word_count: target_words,
            created_at,
            updated_at: now,
        })
    }

    pub fn save_analysis_run(
        &self,
        input: SaveAnalysisRunInput,
    ) -> Result<AnalysisRunRecord, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let exists: i64 = conn.query_row(
            "SELECT COUNT(*) FROM documents WHERE id = ?1",
            params![input.document_id],
            |row| row.get(0),
        )?;
        if exists == 0 {
            return Err(AppError::NotFound(format!(
                "Document not found: {}",
                input.document_id
            )));
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO analysis_runs (id, document_id, engine, model_versions_json, calibration_state, result_json, duration_ms, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                id,
                input.document_id,
                input.engine,
                input.model_versions_json,
                input.calibration_state,
                input.result_json,
                input.duration_ms,
                now
            ],
        )?;

        Ok(AnalysisRunRecord {
            id,
            document_id: input.document_id,
            engine: input.engine,
            model_versions_json: input.model_versions_json,
            calibration_state: input.calibration_state,
            result_json: input.result_json,
            duration_ms: input.duration_ms,
            created_at: now,
        })
    }

    pub fn list_analysis_runs(&self, document_id: &str) -> Result<Vec<AnalysisRunRecord>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, document_id, engine, model_versions_json, calibration_state, result_json, duration_ms, created_at
             FROM analysis_runs
             WHERE document_id = ?1
             ORDER BY created_at DESC
             LIMIT 50",
        )?;

        let rows = stmt
            .query_map(params![document_id], |row| {
                Ok(AnalysisRunRecord {
                    id: row.get(0)?,
                    document_id: row.get(1)?,
                    engine: row.get(2)?,
                    model_versions_json: row.get(3)?,
                    calibration_state: row.get(4)?,
                    result_json: row.get(5)?,
                    duration_ms: row.get(6)?,
                    created_at: row.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(rows)
    }

    pub fn list_personal_dictionary(&self) -> Result<Vec<PersonalDictionaryEntry>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, term, language, discipline, created_at
             FROM personal_dictionary
             ORDER BY created_at DESC, term ASC
             LIMIT 500",
        )?;

        let rows = stmt
            .query_map([], |row| {
                Ok(PersonalDictionaryEntry {
                    id: row.get(0)?,
                    term: row.get(1)?,
                    language: row.get(2)?,
                    discipline: row.get(3)?,
                    created_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(rows)
    }

    pub fn add_personal_dictionary_term(
        &self,
        input: AddDictionaryTermInput,
    ) -> Result<PersonalDictionaryEntry, AppError> {
        let trimmed = input.term.trim();
        if trimmed.is_empty() {
            return Err(AppError::Validation(
                "Dictionary term cannot be empty".to_string(),
            ));
        }
        if trimmed.chars().count() > 100 {
            return Err(AppError::Validation(
                "Dictionary term exceeds 100 character limit".to_string(),
            ));
        }
        if !matches!(input.language.as_str(), "tr-TR" | "en-US") {
            return Err(AppError::Validation(
                "Unsupported language code (allowed: tr-TR, en-US)".to_string(),
            ));
        }
        let discipline = input
            .discipline
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && s.chars().count() <= 60)
            .unwrap_or("general")
            .to_string();

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        if let Ok(existing) = conn.query_row(
            "SELECT id, term, language, discipline, created_at
             FROM personal_dictionary
             WHERE term = ?1 AND language = ?2",
            params![trimmed, input.language],
            |row| {
                Ok(PersonalDictionaryEntry {
                    id: row.get(0)?,
                    term: row.get(1)?,
                    language: row.get(2)?,
                    discipline: row.get(3)?,
                    created_at: row.get(4)?,
                })
            },
        ) {
            return Ok(existing);
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO personal_dictionary (id, term, language, discipline, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, trimmed, input.language, discipline, now],
        )?;

        Ok(PersonalDictionaryEntry {
            id,
            term: trimmed.to_string(),
            language: input.language,
            discipline,
            created_at: now,
        })
    }

    pub fn remove_personal_dictionary_term(&self, id: &str) -> Result<bool, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute("DELETE FROM personal_dictionary WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn list_ignored_rules(&self, document_id: &str) -> Result<Vec<IgnoredRuleEntry>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, document_id, rule_code, span_hash, created_at
             FROM ignored_rules
             WHERE document_id = ?1
             ORDER BY created_at DESC
             LIMIT 500",
        )?;

        let rows = stmt
            .query_map(params![document_id], |row| {
                Ok(IgnoredRuleEntry {
                    id: row.get(0)?,
                    document_id: row.get(1)?,
                    rule_code: row.get(2)?,
                    span_hash: row.get(3)?,
                    created_at: row.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(rows)
    }

    pub fn add_ignored_rule(
        &self,
        input: AddIgnoredRuleInput,
    ) -> Result<IgnoredRuleEntry, AppError> {
        let rule_code = input.rule_code.trim();
        let span_hash = input.span_hash.trim();
        if rule_code.is_empty() || rule_code.len() > 80 {
            return Err(AppError::Validation(
                "Invalid rule_code length (1..80 characters required)".to_string(),
            ));
        }
        if span_hash.is_empty() || span_hash.len() > 64 {
            return Err(AppError::Validation(
                "Invalid span_hash length (1..64 characters required)".to_string(),
            ));
        }

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let doc_exists: i64 = conn.query_row(
            "SELECT COUNT(*) FROM documents WHERE id = ?1",
            params![input.document_id],
            |row| row.get(0),
        )?;
        if doc_exists == 0 {
            return Err(AppError::NotFound(format!(
                "Document not found: {}",
                input.document_id
            )));
        }

        if let Ok(existing) = conn.query_row(
            "SELECT id, document_id, rule_code, span_hash, created_at
             FROM ignored_rules
             WHERE document_id = ?1 AND rule_code = ?2 AND span_hash = ?3",
            params![input.document_id, rule_code, span_hash],
            |row| {
                Ok(IgnoredRuleEntry {
                    id: row.get(0)?,
                    document_id: row.get(1)?,
                    rule_code: row.get(2)?,
                    span_hash: row.get(3)?,
                    created_at: row.get(4)?,
                })
            },
        ) {
            return Ok(existing);
        }

        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO ignored_rules (id, document_id, rule_code, span_hash, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, input.document_id, rule_code, span_hash, now],
        )?;

        Ok(IgnoredRuleEntry {
            id,
            document_id: input.document_id,
            rule_code: rule_code.to_string(),
            span_hash: span_hash.to_string(),
            created_at: now,
        })
    }

    pub fn remove_ignored_rule(&self, id: &str) -> Result<bool, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute("DELETE FROM ignored_rules WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn list_references(&self) -> Result<Vec<ReferenceRecord>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, citekey, title, authors_json, year, venue, doi, csl_json, source_format, verified_status, created_at
             FROM references_library
             ORDER BY created_at DESC, year DESC, title ASC
             LIMIT 2000",
        )?;

        let rows = stmt
            .query_map([], |row| {
                Ok(ReferenceRecord {
                    id: row.get(0)?,
                    citekey: row.get(1)?,
                    title: row.get(2)?,
                    authors_json: row.get(3)?,
                    year: row.get(4)?,
                    venue: row.get(5)?,
                    doi: row.get(6)?,
                    csl_json: row.get(7)?,
                    source_format: row.get(8)?,
                    verified_status: row.get(9)?,
                    created_at: row.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(rows)
    }

    pub fn upsert_references_batch(
        &self,
        items: Vec<UpsertReferenceInput>,
    ) -> Result<Vec<ReferenceRecord>, AppError> {
        if items.is_empty() {
            return Ok(vec![]);
        }
        if items.len() > 500 {
            return Err(AppError::Validation(
                "Batch import exceeds 500 references per request.".to_string(),
            ));
        }

        let mut conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let tx = conn.transaction()?;
        let mut saved: Vec<ReferenceRecord> = Vec::with_capacity(items.len());

        for item in items {
            let title = item.title.trim();
            if title.is_empty() || title.chars().count() > 600 {
                return Err(AppError::Validation(
                    "Reference title must be between 1 and 600 characters.".to_string(),
                ));
            }
            let citekey = item.citekey.trim();
            if citekey.is_empty() || citekey.chars().count() > 160 {
                return Err(AppError::Validation(
                    "Reference citekey must be between 1 and 160 characters.".to_string(),
                ));
            }
            let source_format = item.source_format.trim();
            if !matches!(
                source_format,
                "bibtex" | "ris" | "csl_json" | "manual" | "zotero"
            ) {
                return Err(AppError::Validation(format!(
                    "Unsupported reference source format: '{source_format}'."
                )));
            }
            let doi = item.doi.trim().to_lowercase();
            let year = item.year.trim().to_string();
            let venue = item.venue.trim().to_string();

            let existing_id: Option<String> = if !doi.is_empty() {
                tx.query_row(
                    "SELECT id FROM references_library WHERE LOWER(doi) = ?1 LIMIT 1",
                    params![doi],
                    |row| row.get(0),
                )
                .ok()
            } else {
                tx.query_row(
                    "SELECT id FROM references_library WHERE citekey = ?1 AND year = ?2 AND title = ?3 LIMIT 1",
                    params![citekey, year, title],
                    |row| row.get(0),
                )
                .ok()
            };

            let now = Utc::now().to_rfc3339();
            if let Some(id) = existing_id {
                tx.execute(
                    "UPDATE references_library
                     SET citekey = ?1, title = ?2, authors_json = ?3, year = ?4, venue = ?5, doi = ?6, csl_json = ?7, source_format = ?8
                     WHERE id = ?9",
                    params![
                        citekey,
                        title,
                        item.authors_json,
                        year,
                        venue,
                        doi,
                        item.csl_json,
                        source_format,
                        id
                    ],
                )?;
                let (verified_status, created_at): (String, String) = tx.query_row(
                    "SELECT verified_status, created_at FROM references_library WHERE id = ?1",
                    params![id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                saved.push(ReferenceRecord {
                    id,
                    citekey: citekey.to_string(),
                    title: title.to_string(),
                    authors_json: item.authors_json,
                    year,
                    venue,
                    doi,
                    csl_json: item.csl_json,
                    source_format: source_format.to_string(),
                    verified_status,
                    created_at,
                });
            } else {
                let id = Uuid::new_v4().to_string();
                tx.execute(
                    "INSERT INTO references_library
                     (id, citekey, title, authors_json, year, venue, doi, csl_json, source_format, verified_status, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'unverified', ?10)",
                    params![
                        id,
                        citekey,
                        title,
                        item.authors_json,
                        year,
                        venue,
                        doi,
                        item.csl_json,
                        source_format,
                        now
                    ],
                )?;
                saved.push(ReferenceRecord {
                    id,
                    citekey: citekey.to_string(),
                    title: title.to_string(),
                    authors_json: item.authors_json,
                    year,
                    venue,
                    doi,
                    csl_json: item.csl_json,
                    source_format: source_format.to_string(),
                    verified_status: "unverified".to_string(),
                    created_at: now,
                });
            }
        }

        tx.commit()?;
        Ok(saved)
    }

    pub fn update_reference_verification(
        &self,
        id: &str,
        verified_status: &str,
    ) -> Result<bool, AppError> {
        if !matches!(
            verified_status,
            "unverified" | "verified_crossref" | "verified_openalex" | "not_found" | "network_error"
        ) {
            return Err(AppError::Validation(format!(
                "Unsupported verification status: '{verified_status}'."
            )));
        }
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute(
            "UPDATE references_library SET verified_status = ?1 WHERE id = ?2",
            params![verified_status, id],
        )?;
        Ok(affected > 0)
    }

    pub fn delete_reference(&self, id: &str) -> Result<bool, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let affected = conn.execute("DELETE FROM references_library WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn initializes_sqlite_fts5_and_persists_turkish_documents() {
        let dir = tempdir().expect("tempdir");
        let db_path = dir.path().join("workspace.sqlite3");
        let db = Database::open_file(&db_path).expect("open db");

        let health = db.health_check().expect("health");
        assert!(health.ready);
        assert!(health.fts5_enabled);
        assert_eq!(health.schema_version, CURRENT_SCHEMA_VERSION);
        assert_eq!(health.document_count, 0);

        let created = db
            .create_document(CreateDocumentInput {
                title: "Yüksek Lisans Yöntem Bölümü".to_string(),
                language: "tr-TR".to_string(),
                profile: "thesis".to_string(),
                content_text: "İstatistiksel korelasyon analizi (r = 0.42, p < 0.05) yapılmıştır."
                    .to_string(),
                content_html: "<p>İstatistiksel korelasyon analizi (r = 0.42, p &lt; 0.05) yapılmıştır.</p>"
                    .to_string(),
            })
            .expect("create");

        assert!(created.word_count >= 7);

        let fts_hits = db.search_documents_fts("korelasyon").expect("fts search");
        assert_eq!(fts_hits.len(), 1);
        assert_eq!(fts_hits[0].id, created.id);

        // Update document and verify FTS5 trigger reflects new text
        let updated = db
            .update_document(UpdateDocumentInput {
                id: created.id.clone(),
                title: created.title.clone(),
                language: "tr-TR".to_string(),
                profile: "thesis".to_string(),
                content_text: "Regresyon modeli güncellenmiştir (R2 = 0.71).".to_string(),
                content_html: "<p>Regresyon modeli güncellenmiştir (R<sup>2</sup> = 0.71).</p>"
                    .to_string(),
            })
            .expect("update");
        assert!(updated.content_html.contains("<sup>2</sup>"));
        assert_eq!(db.search_documents_fts("regresyon").expect("fts").len(), 1);
        assert_eq!(
            db.search_documents_fts("korelasyon").expect("old gone").len(),
            0
        );

        // Save versions and verify non-destructive restore creates `before_restore` backup
        let v1 = db
            .save_document_version(SaveVersionInput {
                document_id: created.id.clone(),
                content_text: "İlk sürüm metni.".to_string(),
                content_html: "<p>İlk sürüm metni.</p>".to_string(),
                trigger_reason: "manual".to_string(),
            })
            .expect("save v1");

        let restored = db
            .restore_document_version(&created.id, &v1.id)
            .expect("restore");
        assert_eq!(restored.content_text, "İlk sürüm metni.");

        let versions = db.list_document_versions(&created.id).expect("versions");
        assert_eq!(versions.len(), 2);
        assert!(versions.iter().any(|v| v.trigger_reason == "before_restore"));

        // SQL injection & malformed FTS operators must never crash or drop tables.
        let safe_hits = db
            .search_documents_fts("'; DROP TABLE documents; -- OR *")
            .expect("safe fts");
        assert!(safe_hits.is_empty());

        assert!(db.delete_document(&created.id).expect("delete"));
        assert_eq!(db.list_documents().expect("list after delete").len(), 0);
    }

    #[test]
    fn migrates_v1_database_to_v2_without_data_loss() {
        let dir = tempdir().expect("tempdir");
        let db_path = dir.path().join("legacy_v1.sqlite3");

        // Simulate an existing Phase 1 v1 SQLite database
        {
            let conn = Connection::open(&db_path).expect("raw open");
            conn.execute_batch(
                "
                CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
                INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2026-12-09T12:00:00Z');
                CREATE TABLE documents (
                    rowid INTEGER PRIMARY KEY AUTOINCREMENT,
                    id TEXT NOT NULL UNIQUE,
                    title TEXT NOT NULL,
                    language TEXT NOT NULL DEFAULT 'tr-TR',
                    profile TEXT NOT NULL DEFAULT 'article',
                    content_text TEXT NOT NULL DEFAULT '',
                    word_count INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE document_versions (
                    id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    content_text TEXT NOT NULL,
                    word_count INTEGER NOT NULL DEFAULT 0,
                    trigger_reason TEXT NOT NULL DEFAULT 'manual',
                    created_at TEXT NOT NULL
                );
                INSERT INTO documents (id, title, language, profile, content_text, word_count, created_at, updated_at)
                VALUES ('doc-v1', 'Eski Tez Taslağı', 'tr-TR', 'thesis', 'Eski içerik', 2, '2026-12-09T12:00:00Z', '2026-12-09T12:00:00Z');
                ",
            )
            .expect("seed v1");
        }

        let migrated = Database::open_file(&db_path).expect("migrate v1 -> v4");
        let health = migrated.health_check().expect("health");
        assert_eq!(health.schema_version, 4);
        let docs = migrated.list_documents().expect("docs");
        assert_eq!(docs.len(), 1);
        assert_eq!(docs[0].title, "Eski Tez Taslağı");
        assert_eq!(docs[0].content_html, "");

        let run = migrated
            .save_analysis_run(SaveAnalysisRunInput {
                document_id: "doc-v1".to_string(),
                engine: "ant-ai-detector-v1".to_string(),
                model_versions_json: "{\"berturk\":\"v2\"}".to_string(),
                calibration_state: "uncalibrated_heuristic_temperature".to_string(),
                result_json: "{\"label\":\"insufficient_text\"}".to_string(),
                duration_ms: 42,
            })
            .expect("save analysis run");
        assert_eq!(run.engine, "ant-ai-detector-v1");
        let runs = migrated.list_analysis_runs("doc-v1").expect("list runs");
        assert_eq!(runs.len(), 1);
        assert_eq!(runs[0].duration_ms, 42);
    }

    #[test]
    fn rejects_invalid_language_or_empty_title() {
        let db = Database::open_in_memory().expect("in-memory db");
        assert!(db
            .create_document(CreateDocumentInput {
                title: "   ".to_string(),
                language: "tr-TR".to_string(),
                profile: "article".to_string(),
                content_text: "Test".to_string(),
                content_html: String::new(),
            })
            .is_err());

        assert!(db
            .create_document(CreateDocumentInput {
                title: "Valid Title".to_string(),
                language: "xx-XX".to_string(),
                profile: "article".to_string(),
                content_text: "Test".to_string(),
                content_html: String::new(),
            })
            .is_err());
    }

    #[test]
    fn persists_personal_dictionary_and_ignored_rules_idempotently() {
        let db = Database::open_in_memory().expect("in-memory db");
        let doc = db
            .create_document(CreateDocumentInput {
                title: "Dil Denetim Testi".to_string(),
                language: "tr-TR".to_string(),
                profile: "article".to_string(),
                content_text: "Örnek akademik metin.".to_string(),
                content_html: "<p>Örnek akademik metin.</p>".to_string(),
            })
            .expect("create doc");

        let term1 = db
            .add_personal_dictionary_term(AddDictionaryTermInput {
                term: "BERTurk".to_string(),
                language: "tr-TR".to_string(),
                discipline: Some("nlp".to_string()),
            })
            .expect("add term");
        let term1_dup = db
            .add_personal_dictionary_term(AddDictionaryTermInput {
                term: "BERTurk".to_string(),
                language: "tr-TR".to_string(),
                discipline: None,
            })
            .expect("idempotent add");
        assert_eq!(term1.id, term1_dup.id);
        assert_eq!(db.list_personal_dictionary().expect("list dict").len(), 1);

        let ignored = db
            .add_ignored_rule(AddIgnoredRuleInput {
                document_id: doc.id.clone(),
                rule_code: "informal_expression".to_string(),
                span_hash: "a1b2c3d4".to_string(),
            })
            .expect("add ignored rule");
        let ignored_dup = db
            .add_ignored_rule(AddIgnoredRuleInput {
                document_id: doc.id.clone(),
                rule_code: "informal_expression".to_string(),
                span_hash: "a1b2c3d4".to_string(),
            })
            .expect("idempotent ignored rule");
        assert_eq!(ignored.id, ignored_dup.id);
        assert_eq!(db.list_ignored_rules(&doc.id).expect("list ignored").len(), 1);

        assert!(db.remove_ignored_rule(&ignored.id).expect("remove ignored"));
        assert!(db.list_ignored_rules(&doc.id).expect("empty ignored").is_empty());

        assert!(db
            .remove_personal_dictionary_term(&term1.id)
            .expect("remove term"));
        assert!(db.list_personal_dictionary().expect("empty dict").is_empty());
    }

    #[test]
    fn upserts_deduplicates_and_verifies_local_references_library() {
        let db = Database::open_in_memory().expect("in-memory db");
        let first = db
            .upsert_references_batch(vec![UpsertReferenceInput {
                citekey: "yilmaz2024".to_string(),
                title: "Akademik Yazım ve Ölçme".to_string(),
                authors_json: "[\"Yılmaz, Ahmet\"]".to_string(),
                year: "2024".to_string(),
                venue: "Eğitim Dergisi".to_string(),
                doi: "10.1007/s40979-026-00226-w".to_string(),
                csl_json: "{}".to_string(),
                source_format: "bibtex".to_string(),
            }])
            .expect("upsert");
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].verified_status, "unverified");

        // Re-importing same DOI deduplicates cleanly
        let second = db
            .upsert_references_batch(vec![UpsertReferenceInput {
                citekey: "yilmaz2024b".to_string(),
                title: "Akademik Yazım ve Ölçme (Güncel)".to_string(),
                authors_json: "[\"Yılmaz, Ahmet\"]".to_string(),
                year: "2024".to_string(),
                venue: "Eğitim Dergisi".to_string(),
                doi: "10.1007/S40979-026-00226-W".to_string(),
                csl_json: "{}".to_string(),
                source_format: "ris".to_string(),
            }])
            .expect("dedup upsert");
        assert_eq!(second[0].id, first[0].id);
        assert_eq!(db.list_references().expect("list refs").len(), 1);

        assert!(db
            .update_reference_verification(&first[0].id, "verified_crossref")
            .expect("update status"));
        assert_eq!(
            db.list_references().expect("list")[0].verified_status,
            "verified_crossref"
        );
        assert!(db.delete_reference(&first[0].id).expect("delete ref"));
        assert!(db.list_references().expect("empty").is_empty());
    }

    #[test]
    fn resists_sql_injection_across_documents_search_dictionary_and_references() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let sqli = "'; DROP TABLE documents; DROP TABLE references_library; --";

        let doc = db
            .create_document(CreateDocumentInput {
                title: sqli.to_string(),
                language: "tr-TR".to_string(),
                profile: "article".to_string(),
                content_text: format!("Güvenli metin {sqli}"),
                content_html: "<p>Güvenli metin</p>".to_string(),
            })
            .expect("create doc with sqli title");

        let _ = db
            .search_documents_fts(sqli)
            .expect("fts5 search with sqli safely parameterized");
        let literal_hits = db
            .search_documents_fts("DROP TABLE")
            .expect("fts5 search matches literal text");
        assert_eq!(literal_hits.len(), 1);

        let dict = db
            .add_personal_dictionary_term(AddDictionaryTermInput {
                term: sqli.to_string(),
                language: "tr-TR".to_string(),
                discipline: Some("article".to_string()),
            })
            .expect("add dict sqli");
        assert_eq!(dict.term, sqli);

        let refs = db
            .upsert_references_batch(vec![UpsertReferenceInput {
                citekey: "sqli2026".to_string(),
                title: sqli.to_string(),
                authors_json: "[\"Yılmaz, A.\"]".to_string(),
                year: "2026".to_string(),
                venue: sqli.to_string(),
                doi: String::new(),
                csl_json: "{}".to_string(),
                source_format: "manual".to_string(),
            }])
            .expect("upsert ref sqli");
        assert_eq!(refs.len(), 1);

        // Verify all tables and rows remain completely intact
        assert_eq!(db.list_documents().expect("docs intact").len(), 1);
        assert_eq!(db.list_documents().expect("docs")[0].id, doc.id);
        assert_eq!(db.list_references().expect("refs intact").len(), 1);
    }
}
