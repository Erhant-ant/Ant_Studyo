from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

import psutil

from app.core.config import Settings, get_settings
from app.core.errors import DependencyMissingError

_CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0
_VERSION_CACHE: dict[str, tuple[float, str | None]] = {}
_CACHE_LOCK = threading.Lock()
_CACHE_TTL_SECONDS = 300.0


@dataclass(frozen=True)
class ProcessResult:
    returncode: int
    stdout: str
    stderr: str
    cancelled: bool = False
    timed_out: bool = False


def resolve_ffmpeg_path(settings: Settings | None = None) -> Path | None:
    cfg = settings or get_settings()
    if cfg.ffmpeg_path is not None:
        return cfg.ffmpeg_path if cfg.ffmpeg_path.is_file() else None
    local_bin = cfg.project_root / "tools" / "ffmpeg" / "bin" / (
        "ffmpeg.exe" if sys.platform == "win32" else "ffmpeg"
    )
    if local_bin.is_file():
        return local_bin.resolve()
    which_path = shutil.which("ffmpeg")
    return Path(which_path).resolve() if which_path else None


def resolve_ffprobe_path(settings: Settings | None = None) -> Path | None:
    cfg = settings or get_settings()
    if cfg.ffprobe_path is not None:
        return cfg.ffprobe_path if cfg.ffprobe_path.is_file() else None
    local_bin = cfg.project_root / "tools" / "ffmpeg" / "bin" / (
        "ffprobe.exe" if sys.platform == "win32" else "ffprobe"
    )
    if local_bin.is_file():
        return local_bin.resolve()
    which_path = shutil.which("ffprobe")
    return Path(which_path).resolve() if which_path else None


def resolve_deno_path() -> Path | None:
    which_path = shutil.which("deno")
    if which_path:
        return Path(which_path).resolve()
    candidate = Path.home() / ".deno" / "bin" / ("deno.exe" if sys.platform == "win32" else "deno")
    if candidate.is_file():
        return candidate.resolve()
    return None


def require_ffmpeg(settings: Settings | None = None) -> Path:
    path = resolve_ffmpeg_path(settings)
    if path is None or not path.is_file():
        raise DependencyMissingError(
            code="FFMPEG_NOT_FOUND",
            message=(
                "FFmpeg binary could not be found. "
                "Run scripts/install-ffmpeg.ps1 or configure AAC_FFMPEG_PATH."
            ),
        )
    return path


def require_ffprobe(settings: Settings | None = None) -> Path:
    path = resolve_ffprobe_path(settings)
    if path is None or not path.is_file():
        raise DependencyMissingError(
            code="FFPROBE_NOT_FOUND",
            message=(
                "FFprobe binary could not be found. "
                "Run scripts/install-ffmpeg.ps1 or configure AAC_FFPROBE_PATH."
            ),
        )
    return path


def kill_process_tree(pid: int) -> None:
    """Terminate a process and all its children safely."""
    try:
        parent = psutil.Process(pid)
    except psutil.NoSuchProcess:
        return
    children = parent.children(recursive=True)
    for child in children:
        try:
            child.kill()
        except psutil.NoSuchProcess:
            pass
    try:
        parent.kill()
    except psutil.NoSuchProcess:
        pass


def run_process(
    args: list[str],
    *,
    timeout: float | None = 120.0,
    cancel_event: threading.Event | None = None,
    on_stdout_line: Callable[[str], None] | None = None,
    cwd: Path | None = None,
    capture_stdout: bool = True,
) -> ProcessResult:
    """Run an external binary with shell=False, bounded stderr, timeout, and cancellation."""
    if not args:
        raise ValueError("Process argument list cannot be empty")

    env = os.environ.copy()
    env.setdefault("PYTHONUTF8", "1")

    proc = subprocess.Popen(
        args,
        shell=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        stdin=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
        cwd=str(cwd) if cwd else None,
        creationflags=_CREATE_NO_WINDOW,
        env=env,
    )

    stderr_tail: deque[str] = deque(maxlen=250)
    stdout_chunks: list[str] = []

    def _drain_stderr() -> None:
        assert proc.stderr is not None
        for line in proc.stderr:
            stderr_tail.append(line.rstrip("\r\n"))

    def _drain_stdout() -> None:
        assert proc.stdout is not None
        for line in proc.stdout:
            clean = line.rstrip("\r\n")
            if capture_stdout:
                stdout_chunks.append(clean)
            if on_stdout_line is not None:
                try:
                    on_stdout_line(clean)
                except Exception:
                    pass

    t_out = threading.Thread(target=_drain_stdout, daemon=True)
    t_err = threading.Thread(target=_drain_stderr, daemon=True)
    t_out.start()
    t_err.start()

    start = time.monotonic()
    cancelled = False
    timed_out = False

    while proc.poll() is None:
        if cancel_event is not None and cancel_event.is_set():
            cancelled = True
            kill_process_tree(proc.pid)
            break
        if timeout is not None and (time.monotonic() - start) > timeout:
            timed_out = True
            kill_process_tree(proc.pid)
            break
        time.sleep(0.05)

    try:
        proc.wait(timeout=5)
    except subprocess.TimeoutExpired:
        kill_process_tree(proc.pid)
        proc.wait(timeout=2)

    t_out.join(timeout=2)
    t_err.join(timeout=2)

    return ProcessResult(
        returncode=proc.returncode if proc.returncode is not None else -1,
        stdout="\n".join(stdout_chunks) if capture_stdout else "",
        stderr="\n".join(stderr_tail),
        cancelled=cancelled,
        timed_out=timed_out,
    )


def get_tool_version(binary_path: Path | None, version_arg: str = "-version") -> str | None:
    if binary_path is None or not binary_path.is_file():
        return None
    cache_key = f"{binary_path}|{version_arg}"
    now = time.monotonic()
    with _CACHE_LOCK:
        cached = _VERSION_CACHE.get(cache_key)
        if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
            return cached[1]

    try:
        res = run_process([str(binary_path), version_arg], timeout=10.0)
        first_line = res.stdout.splitlines()[0].strip() if res.stdout else None
    except Exception:
        first_line = None

    with _CACHE_LOCK:
        _VERSION_CACHE[cache_key] = (now, first_line)
    return first_line


def get_ytdlp_version() -> str | None:
    try:
        import yt_dlp.version  # type: ignore[import-not-found]

        return str(yt_dlp.version.__version__)
    except Exception:
        return None


def get_ffmpeg_encoders(settings: Settings | None = None) -> set[str]:
    ffmpeg = require_ffmpeg(settings)
    res = run_process([str(ffmpeg), "-hide_banner", "-encoders"], timeout=15.0)
    encoders: set[str] = set()
    pattern = re.compile(r"^\s*[A-Z.]{6}\s+([A-Za-z0-9_]+)\s+")
    for line in res.stdout.splitlines():
        match = pattern.match(line)
        if match:
            encoders.add(match.group(1))
    return encoders


def clear_version_cache() -> None:
    with _CACHE_LOCK:
        _VERSION_CACHE.clear()
