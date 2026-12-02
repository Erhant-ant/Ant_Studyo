from __future__ import annotations

import shutil
import sys

import httpx
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import AppError
from app.core.paths import get_storage_paths
from app.services.tools import (
    clear_version_cache,
    get_tool_version,
    get_ytdlp_version,
    resolve_ffmpeg_path,
    run_process,
)


class DependencyUpdateInfo(BaseModel):
    name: str
    installed_version: str | None = None
    latest_version: str | None = None
    update_available: bool = False
    rollback_available: bool = False
    error: str | None = None


class UpdatesCheckResponse(BaseModel):
    yt_dlp: DependencyUpdateInfo
    ffmpeg: DependencyUpdateInfo


class UpdateActionResponse(BaseModel):
    target: str
    status: str
    version: str | None = None
    message: str


def check_updates(settings: Settings) -> UpdatesCheckResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    yt_current = get_ytdlp_version()
    yt_latest: str | None = None
    yt_err: str | None = None
    try:
        with httpx.Client(timeout=10.0, follow_redirects=False) as client:
            resp = client.get("https://pypi.org/pypi/yt-dlp/json")
            if resp.status_code == 200:
                yt_latest = str(resp.json().get("info", {}).get("version") or "") or None
            else:
                yt_err = f"HTTP {resp.status_code}"
    except Exception as exc:
        yt_err = str(exc)

    yt_rollback = (storage.database / "ytdlp_prev_version.txt").is_file()
    yt_info = DependencyUpdateInfo(
        name="yt-dlp",
        installed_version=yt_current,
        latest_version=yt_latest,
        update_available=bool(yt_current and yt_latest and yt_current != yt_latest),
        rollback_available=yt_rollback,
        error=yt_err,
    )

    ff_path = resolve_ffmpeg_path(settings)
    ff_current = get_tool_version(ff_path, "-version")
    ff_latest: str | None = None
    ff_err: str | None = None
    try:
        with httpx.Client(timeout=10.0, follow_redirects=False) as client:
            resp = client.get("https://api.github.com/repos/GyanD/codexffmpeg/releases/latest")
            if resp.status_code == 200:
                ff_latest = str(resp.json().get("tag_name") or "") or None
            else:
                ff_err = f"HTTP {resp.status_code}"
    except Exception as exc:
        ff_err = str(exc)

    ff_rollback = (settings.project_root / "tools" / "ffmpeg.bak").is_dir()
    ff_avail = False
    if ff_current and ff_latest:
        ff_avail = ff_latest not in ff_current

    ff_info = DependencyUpdateInfo(
        name="ffmpeg",
        installed_version=ff_current,
        latest_version=ff_latest,
        update_available=ff_avail,
        rollback_available=ff_rollback,
        error=ff_err,
    )
    return UpdatesCheckResponse(yt_dlp=yt_info, ffmpeg=ff_info)


def apply_ytdlp_update(settings: Settings) -> UpdateActionResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    current = get_ytdlp_version()
    uv_bin = shutil.which("uv")
    if not uv_bin:
        raise AppError(
            code="UV_NOT_FOUND",
            message="uv package manager is required for controlled yt-dlp updates.",
            status_code=503,
        )

    if current:
        (storage.database / "ytdlp_prev_version.txt").write_text(current, encoding="utf-8")

    res = run_process(
        [uv_bin, "pip", "install", "--python", sys.executable, "--upgrade", "yt-dlp[default]"],
        timeout=120.0,
    )
    if res.returncode != 0:
        raise AppError(
            code="UPDATE_FAILED",
            message="Failed to update yt-dlp.",
            status_code=500,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )
    new_ver = get_ytdlp_version()
    return UpdateActionResponse(
        target="yt-dlp",
        status="updated",
        version=new_ver,
        message=f"yt-dlp updated cleanly ({current} -> {new_ver}).",
    )


def rollback_ytdlp(settings: Settings) -> UpdateActionResponse:
    storage = get_storage_paths(settings.resolved_storage_dir)
    marker = storage.database / "ytdlp_prev_version.txt"
    if not marker.is_file():
        raise AppError(
            code="NO_ROLLBACK_AVAILABLE",
            message="No previous yt-dlp version recorded for rollback.",
            status_code=404,
        )
    prev = marker.read_text(encoding="utf-8").strip()
    is_valid_ver = (
        1 <= len(prev) <= 64
        and prev[0].isdigit()
        and "." in prev
        and ".." not in prev
        and all(ch.isalnum() or ch in "._-" for ch in prev)
    )
    if not is_valid_ver:
        raise AppError(
            code="INVALID_VERSION_MARKER",
            message="Recorded rollback version marker is invalid.",
            status_code=422,
        )
    uv_bin = shutil.which("uv")
    if not uv_bin:
        raise AppError(code="UV_NOT_FOUND", message="uv is required for rollback.", status_code=503)

    res = run_process(
        [uv_bin, "pip", "install", "--python", sys.executable, f"yt-dlp[default]=={prev}"],
        timeout=120.0,
    )
    if res.returncode != 0:
        raise AppError(
            code="ROLLBACK_FAILED",
            message="Failed to rollback yt-dlp.",
            status_code=500,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )
    return UpdateActionResponse(
        target="yt-dlp",
        status="rolled_back",
        version=prev,
        message=f"yt-dlp restored to {prev}.",
    )


def apply_ffmpeg_update(settings: Settings) -> UpdateActionResponse:
    script = (settings.project_root / "scripts" / "install-ffmpeg.ps1").resolve()
    if not script.is_file():
        raise AppError(
            code="SCRIPT_NOT_FOUND", message="install-ffmpeg.ps1 not found.", status_code=404
        )

    ffmpeg_dir = settings.project_root / "tools" / "ffmpeg"
    bak_dir = settings.project_root / "tools" / "ffmpeg.bak"
    if ffmpeg_dir.is_dir():
        if bak_dir.exists():
            shutil.rmtree(bak_dir, ignore_errors=True)
        shutil.copytree(ffmpeg_dir, bak_dir)

    ps = shutil.which("powershell") or "powershell"
    res = run_process(
        [ps, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script), "-Force"],
        timeout=300.0,
    )
    clear_version_cache()
    if res.returncode != 0:
        # Automatic rollback on failed update
        if bak_dir.is_dir():
            shutil.rmtree(ffmpeg_dir, ignore_errors=True)
            shutil.copytree(bak_dir, ffmpeg_dir)
            clear_version_cache()
        raise AppError(
            code="UPDATE_FAILED",
            message="FFmpeg update failed and previous version was restored.",
            status_code=500,
            details={"stderr": res.stderr[-400:] if res.stderr else ""},
        )
    ver = get_tool_version(resolve_ffmpeg_path(settings), "-version")
    return UpdateActionResponse(
        target="ffmpeg",
        status="updated",
        version=ver,
        message="FFmpeg updated with SHA-256 verification.",
    )


def rollback_ffmpeg(settings: Settings) -> UpdateActionResponse:
    ffmpeg_dir = settings.project_root / "tools" / "ffmpeg"
    bak_dir = settings.project_root / "tools" / "ffmpeg.bak"
    if not bak_dir.is_dir():
        raise AppError(
            code="NO_ROLLBACK_AVAILABLE",
            message="No FFmpeg backup directory available for rollback.",
            status_code=404,
        )
    shutil.rmtree(ffmpeg_dir, ignore_errors=True)
    shutil.copytree(bak_dir, ffmpeg_dir)
    clear_version_cache()
    ver = get_tool_version(resolve_ffmpeg_path(settings), "-version")
    return UpdateActionResponse(
        target="ffmpeg",
        status="rolled_back",
        version=ver,
        message="FFmpeg restored from previous backup.",
    )
