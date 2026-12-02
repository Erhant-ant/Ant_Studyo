from __future__ import annotations

import logging
import re
from logging.handlers import RotatingFileHandler
from pathlib import Path

_TOKEN_QUERY_RE = re.compile(r"([?&](?:token|sig|exp)=)([^&\s]+)", re.IGNORECASE)
_HEADER_TOKEN_RE = re.compile(r"(X-AAC-Token['\"]?\s*[:=]\s*['\"]?)([^\s'\",}]+)", re.IGNORECASE)
_URL_QUERY_RE = re.compile(r"(https?://[^\s?#]+)\?([^\s#]+)", re.IGNORECASE)


def redact_sensitive(text: str) -> str:
    """Mask session tokens, HMAC signatures, and arbitrary URL query strings in logs."""
    masked = _TOKEN_QUERY_RE.sub(r"\1[REDACTED]", text)
    masked = _HEADER_TOKEN_RE.sub(r"\1[REDACTED]", masked)
    masked = _URL_QUERY_RE.sub(r"\1?[REDACTED]", masked)
    return masked


class RedactingFilter(logging.Filter):
    """Logging filter that scrubs sensitive tokens and query params from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_sensitive(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    redact_sensitive(arg) if isinstance(arg, str) else arg
                    for arg in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: (redact_sensitive(v) if isinstance(v, str) else v)
                    for k, v in record.args.items()
                }
        return True


def configure_logging(log_dir: Path, level: str = "INFO") -> None:
    """Configure rotating file + console logging for the application."""
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / "backend.log"

    numeric_level = getattr(logging, level.upper(), logging.INFO)
    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    redactor = RedactingFilter()

    file_handler = RotatingFileHandler(
        filename=str(log_file),
        maxBytes=5 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)
    file_handler.addFilter(redactor)

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(formatter)
    console_handler.addFilter(redactor)

    root_logger = logging.getLogger()
    root_logger.setLevel(numeric_level)
    for existing in list(root_logger.handlers):
        root_logger.removeHandler(existing)
        try:
            existing.close()
        except Exception:
            pass

    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)

    # Quiet noisy third-party loggers slightly
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)
