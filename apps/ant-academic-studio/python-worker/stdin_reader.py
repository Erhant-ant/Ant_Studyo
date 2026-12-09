"""Lock-free NDJSON stdin line reader.

Why this exists (verified on Windows 11 + Python 3.13.16 + numpy 2.5.5):
a thread blocked inside `sys.stdin.readline()` on an open anonymous pipe holds a
CRT/pipe lock that deadlocks native DLL initialization (`numpy._core`, OpenBLAS,
torch) performed on another thread. On Windows we therefore never block inside a
read call: we poll `PeekNamedPipe` and only call `os.read` when bytes are ready.
"""

from __future__ import annotations

import os
import sys
import threading
import time
from collections.abc import Iterator

_POLL_MIN_S = 0.01
_POLL_MAX_S = 0.05


def _iter_lines_windows_pipe(stop_event: threading.Event) -> Iterator[str] | None:
    import ctypes
    import msvcrt
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    peek = kernel32.PeekNamedPipe
    peek.argtypes = [
        wintypes.HANDLE,
        ctypes.c_void_p,
        wintypes.DWORD,
        ctypes.c_void_p,
        ctypes.POINTER(wintypes.DWORD),
        ctypes.c_void_p,
    ]
    peek.restype = wintypes.BOOL

    fd = sys.stdin.fileno()
    handle = msvcrt.get_osfhandle(fd)
    available = wintypes.DWORD(0)

    # Probe once: console or file handles are not pipes -> caller falls back.
    if not peek(handle, None, 0, None, ctypes.byref(available), None):
        return None

    def generator() -> Iterator[str]:
        buffer = b""
        delay = _POLL_MIN_S
        while not stop_event.is_set():
            if not peek(handle, None, 0, None, ctypes.byref(available), None):
                break  # ERROR_BROKEN_PIPE: writer closed -> EOF
            if available.value == 0:
                time.sleep(delay)
                delay = min(_POLL_MAX_S, delay * 1.5)
                continue
            delay = _POLL_MIN_S
            chunk = os.read(fd, available.value)
            if not chunk:
                break
            buffer += chunk
            while b"\n" in buffer:
                raw, buffer = buffer.split(b"\n", 1)
                yield raw.decode("utf-8", errors="replace")
        if buffer.strip():
            yield buffer.decode("utf-8", errors="replace")

    return generator()


def _iter_lines_blocking(stop_event: threading.Event) -> Iterator[str]:
    while not stop_event.is_set():
        raw = sys.stdin.readline()
        if not raw:
            break
        yield raw


def iter_stdin_lines(stop_event: threading.Event) -> Iterator[str]:
    """Yields decoded NDJSON lines from stdin until EOF or `stop_event` is set."""
    if sys.platform == "win32":
        windows_iter = _iter_lines_windows_pipe(stop_event)
        if windows_iter is not None:
            yield from windows_iter
            return
    yield from _iter_lines_blocking(stop_event)
