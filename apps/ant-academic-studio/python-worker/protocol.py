"""Strict NDJSON protocol schemas for the isolated Ant Academic Studio Python worker."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

PerformanceProfile = Literal["economic", "balanced", "high_performance"]
HfModelKey = Literal["berturk", "xlmr", "minilm"]
ProbeTarget = Literal["berturk", "xlmr", "minilm", "ollama_qwen"]

PROFILE_POLICIES: dict[PerformanceProfile, dict[str, Any]] = {
    "economic": {
        "max_loaded_hf_models": 1,
        "unload_after_job": True,
        "idle_unload_seconds": 15,
        "ollama_keep_alive": "0s",
    },
    "balanced": {
        "max_loaded_hf_models": 1,
        "unload_after_job": False,
        "idle_unload_seconds": 120,
        "ollama_keep_alive": "2m",
    },
    "high_performance": {
        "max_loaded_hf_models": 2,
        "unload_after_job": False,
        "idle_unload_seconds": 300,
        "ollama_keep_alive": "5m",
    },
}


class WorkerRequest(BaseModel):
    """Single NDJSON command arriving on stdin from the Rust supervisor."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    action: Literal[
        "health",
        "set_profile",
        "load_model",
        "unload_model",
        "unload_all",
        "probe_model",
        "detect_ai",
        "academic_review",
        "word_synonyms",
        "verify_integrity",
        "local_similarity",
        "verify_doi",
        "ollama_generate",
        "cancel",
        "shutdown",
    ]
    payload: dict[str, Any] = Field(default_factory=dict)


class WorkerEvent(BaseModel):
    """Single NDJSON event emitted on stdout to the Rust supervisor."""

    model_config = ConfigDict(extra="forbid")

    id: str
    event: Literal["progress", "result", "cancelled", "error"]
    data: dict[str, Any] = Field(default_factory=dict)


class ModelSlotStatus(BaseModel):
    key: HfModelKey
    hf_id: str
    role: str
    cached_locally: bool
    loaded: bool
    snapshot_dir: str | None = None
    last_load_ms: int | None = None
    last_used_epoch: float | None = None


class OllamaStatus(BaseModel):
    endpoint: str
    reachable: bool
    default_model: str
    default_model_available: bool
    installed_models: list[str] = Field(default_factory=list)
    blocked_models: list[str] = Field(default_factory=list)
    error: str | None = None


class WorkerHealth(BaseModel):
    pid: int
    python_version: str
    profile: PerformanceProfile
    ram_rss_mb: float
    active_job_id: str | None
    offline_enforced: bool = True
    trust_remote_code: bool = False
    models: list[ModelSlotStatus]
    ollama: OllamaStatus


class OllamaGeneratePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = Field(min_length=1, max_length=16000)
    system: str | None = Field(default=None, max_length=4000)
    model: str = Field(default="qwen3.5:4b", min_length=1, max_length=128)
    endpoint: str = Field(default="http://127.0.0.1:11434")
    temperature: float = Field(default=0.1, ge=0.0, le=0.5)
    num_ctx: int = Field(default=4096, ge=512, le=8192)
    num_predict: int = Field(default=256, ge=16, le=2048)
    json_schema: dict[str, Any] | None = None
    keep_alive: str | None = None


class DetectAiPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(max_length=250_000)
    language: Literal["tr-TR", "en-US"] | None = None
    include_sentences: bool = True


class AcademicReviewPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=12_000)
    language: Literal["tr-TR", "en-US"] = "tr-TR"
    profile: Literal["article", "thesis", "proposal"] = "article"
    max_suggestions: int = Field(default=5, ge=1, le=8)
    model: str = Field(default="qwen3.5:4b", min_length=1, max_length=128)
    endpoint: str = Field(default="http://127.0.0.1:11434")


class WordSynonymsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    word: str = Field(min_length=1, max_length=80)
    sentence: str = Field(min_length=1, max_length=1500)
    language: Literal["tr-TR", "en-US"] = "tr-TR"
    profile: Literal["article", "thesis", "proposal"] = "article"
    model: str = Field(default="qwen3.5:4b", min_length=1, max_length=128)
    endpoint: str = Field(default="http://127.0.0.1:11434")


class VerifyIntegrityPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    original: str = Field(min_length=1, max_length=4000)
    suggested: str = Field(min_length=1, max_length=4000)
    source_text: str | None = Field(default=None, max_length=250_000)
    language: Literal["tr-TR", "en-US"] = "tr-TR"
    use_minilm: bool = True


class LocalCorpusDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=128)
    title: str = Field(max_length=300)
    text: str = Field(max_length=65_000)


class LocalSimilarityPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    active_text: str = Field(min_length=1, max_length=250_000)
    active_title: str = Field(default="Active Draft", max_length=300)
    corpus_documents: list[LocalCorpusDocument] = Field(default_factory=list, max_length=50)
    use_minilm: bool = True


class VerifyDoiPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    doi: str = Field(min_length=5, max_length=200)
    explicit_user_consent: bool = False
    provider: Literal["auto", "crossref", "openalex"] = "auto"
