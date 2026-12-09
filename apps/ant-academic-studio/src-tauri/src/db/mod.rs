use crate::error::AppError;
use crate::security::sanitize_fts5_query;
use crate::text::analyze_metrics;
use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

pub const CURRENT_SCHEMA_VERSION: i64 = 1;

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
    pub word_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateDocumentInput {
    pub title: String,
    pub language: String,
    pub profile: String,
    pub content_text: String,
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
        let title = input.title.trim();
        if title.is_empty() {
            return Err(AppError::Validation(
                "Document title cannot be empty".to_string(),
            ));
        }
        if title.chars().count() > 200 {
            return Err(AppError::Validation(
                "Document title exceeds 200 character limit".to_string(),
            ));
        }
        let language = match input.language.as_str() {
            "tr-TR" | "en-US" => input.language,
            _ => {
                return Err(AppError::Validation(
                    "Unsupported language code (allowed: tr-TR, en-US)".to_string(),
                ));
            }
        };
        let profile = match input.profile.as_str() {
            "article" | "thesis" | "proposal" => input.profile,
            _ => {
                return Err(AppError::Validation(
                    "Unsupported profile (allowed: article, thesis, proposal)".to_string(),
                ));
            }
        };

        let metrics = analyze_metrics(&input.content_text);
        let word_count = metrics.words as i64;
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();

        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        conn.execute(
            "INSERT INTO documents (id, title, language, profile, content_text, word_count, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                id,
                title,
                language,
                profile,
                input.content_text,
                word_count,
                now,
                now
            ],
        )?;

        Ok(DocumentSummary {
            id,
            title: title.to_string(),
            language,
            profile,
            content_text: input.content_text,
            word_count,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn list_documents(&self) -> Result<Vec<DocumentSummary>, AppError> {
        let conn = self.conn.lock().map_err(|_| AppError::LockPoisoned)?;
        let mut stmt = conn.prepare(
            "SELECT id, title, language, profile, content_text, word_count, created_at, updated_at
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
                word_count: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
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
            "SELECT d.id, d.title, d.language, d.profile, d.content_text, d.word_count, d.created_at, d.updated_at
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
                word_count: row.get(5)?,
                created_at: row.get(6)?,
                updated_at: row.get(7)?,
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
            })
            .expect("create");

        assert!(created.word_count >= 7);

        let fts_hits = db
            .search_documents_fts("korelasyon")
            .expect("fts search");
        assert_eq!(fts_hits.len(), 1);
        assert_eq!(fts_hits[0].id, created.id);

        // SQL injection & malformed FTS operators must never crash or drop tables.
        let safe_hits = db
            .search_documents_fts("'; DROP TABLE documents; -- OR *")
            .expect("safe fts");
        assert!(safe_hits.is_empty());

        let remaining = db.list_documents().expect("list");
        assert_eq!(remaining.len(), 1);

        assert!(db.delete_document(&created.id).expect("delete"));
        assert_eq!(db.list_documents().expect("list after delete").len(), 0);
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
            })
            .is_err());

        assert!(db
            .create_document(CreateDocumentInput {
                title: "Valid Title".to_string(),
                language: "xx-XX".to_string(),
                profile: "article".to_string(),
                content_text: "Test".to_string(),
            })
            .is_err());
    }
}
