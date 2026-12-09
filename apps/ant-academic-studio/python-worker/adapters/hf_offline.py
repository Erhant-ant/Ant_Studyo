"""Non-negotiable offline Hugging Face enforcement and local cache discovery."""

from __future__ import annotations

import os
from pathlib import Path

REQUIRED_OFFLINE_ENV: dict[str, str] = {
    "HF_HUB_OFFLINE": "1",
    "TRANSFORMERS_OFFLINE": "1",
    "HF_DATASETS_OFFLINE": "1",
    "TOKENIZERS_PARALLELISM": "false",
    "HF_HUB_DISABLE_TELEMETRY": "1",
    "HF_HUB_DISABLE_PROGRESS_BARS": "1",
    "TQDM_DISABLE": "1",
}


def enforce_offline_hf_env() -> None:
    """Locks Hugging Face libraries strictly into offline, telemetry-free mode."""
    for key, value in REQUIRED_OFFLINE_ENV.items():
        os.environ[key] = value


def get_hf_hub_cache_dir() -> Path:
    """Resolves the local Hugging Face hub cache without touching any remote network."""
    explicit_hub = os.environ.get("HF_HUB_CACHE") or os.environ.get("HUGGINGFACE_HUB_CACHE")
    if explicit_hub:
        return Path(explicit_hub)
    hf_home = os.environ.get("HF_HOME")
    if hf_home:
        return Path(hf_home) / "hub"
    return Path.home() / ".cache" / "huggingface" / "hub"


def resolve_local_hf_snapshot(hf_id: str) -> Path | None:
    """Returns the local cached snapshot directory for `hf_id` if present and containing weights."""
    folder_name = f"models--{hf_id.replace('/', '--')}"
    model_root = get_hf_hub_cache_dir() / folder_name
    snapshots_root = model_root / "snapshots"
    if not snapshots_root.is_dir():
        return None

    # Prefer ref/main if available so snapshot resolution is deterministic
    ref_main = model_root / "refs" / "main"
    if ref_main.is_file():
        commit = ref_main.read_text(encoding="utf-8", errors="ignore").strip()
        candidate = snapshots_root / commit
        if _snapshot_has_weights(candidate):
            return candidate

    for child in sorted(snapshots_root.iterdir()):
        if _snapshot_has_weights(child):
            return child
    return None


def _snapshot_has_weights(snapshot_dir: Path) -> bool:
    if not snapshot_dir.is_dir():
        return False
    has_config = (snapshot_dir / "config.json").is_file()
    has_safetensors = (snapshot_dir / "model.safetensors").is_file()
    return has_config and has_safetensors
