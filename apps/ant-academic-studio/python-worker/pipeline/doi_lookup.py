"""Strict opt-in single-DOI metadata lookup via Crossref and OpenAlex (Phase 9).

Security & scientific honesty invariants:
- Strictly OFF by default: refuses to perform any HTTP call unless
  `explicit_user_consent=True` is passed explicitly.
- NEVER sends document text, manuscript content, or user data — ONLY the single
  syntax-validated DOI string (`10.xxxx/...`).
- Strictly allowlists `https://api.crossref.org/works/` and
  `https://api.openalex.org/works/https://doi.org/` only.
- NEVER claims a reference is fake when lookup returns 404 or fails offline.
"""

from __future__ import annotations

import re
import threading
import time
from typing import Any, Literal
from urllib.parse import quote

import httpx

from adapters.base import ProgressCallback, check_cancelled
from adapters.ollama_adapter import SecurityPolicyError

DoiProvider = Literal["auto", "crossref", "openalex"]

_DOI_STRICT_RE = re.compile(r"^10\.\d{4,9}/[-._;()/:A-Za-z0-9]+$")

HONESTY_NOTE = (
    "A failed or unmatched Crossref/OpenAlex lookup does NOT prove a citation is fabricated; "
    "books, theses, regional journals, or recent preprints may not be indexed."
)


def validate_strict_doi(raw_doi: str) -> str:
    cleaned = raw_doi.strip()
    if cleaned.lower().startswith("https://doi.org/"):
        cleaned = cleaned[16:].strip()
    elif cleaned.lower().startswith("http://doi.org/"):
        cleaned = cleaned[15:].strip()
    elif cleaned.lower().startswith("doi:"):
        cleaned = cleaned[4:].strip()

    if len(cleaned) > 200 or ".." in cleaned or not _DOI_STRICT_RE.match(cleaned):
        raise ValueError(f"Invalid DOI format: '{raw_doi}'. Expected '10.xxxx/...'.")
    return cleaned


def _parse_crossref_message(msg: dict[str, Any], doi: str) -> dict[str, Any]:
    titles = msg.get("title") or []
    title = str(titles[0]).strip() if isinstance(titles, list) and titles else ""
    authors_raw = msg.get("author") or []
    authors: list[str] = []
    if isinstance(authors_raw, list):
        for a in authors_raw[:10]:
            if not isinstance(a, dict):
                continue
            fam = str(a.get("family") or "").strip()
            giv = str(a.get("given") or "").strip()
            if fam and giv:
                authors.append(f"{fam}, {giv}")
            elif fam:
                authors.append(fam)
    year = ""
    for date_key in ("published-print", "published-online", "issued", "created"):
        parts = (msg.get(date_key) or {}).get("date-parts")
        if isinstance(parts, list) and parts and isinstance(parts[0], list) and parts[0]:
            year = str(parts[0][0])
            break
    venues = msg.get("container-title") or []
    venue = str(venues[0]).strip() if isinstance(venues, list) and venues else ""
    return {
        "doi": doi,
        "title": title,
        "authors": authors,
        "year": year,
        "venue": venue,
        "url": f"https://doi.org/{doi}",
    }


def _parse_openalex_work(work: dict[str, Any], doi: str) -> dict[str, Any]:
    title = str(work.get("display_name") or work.get("title") or "").strip()
    year = str(work.get("publication_year") or "").strip()
    authors: list[str] = []
    for auth in (work.get("authorships") or [])[:10]:
        if isinstance(auth, dict):
            name = str((auth.get("author") or {}).get("display_name") or "").strip()
            if name:
                authors.append(name)
    venue = str(
        ((work.get("primary_location") or {}).get("source") or {}).get("display_name") or ""
    ).strip()
    return {
        "doi": doi,
        "title": title,
        "authors": authors,
        "year": year,
        "venue": venue,
        "url": f"https://doi.org/{doi}",
    }


def run_doi_lookup_pipeline(
    doi: str,
    explicit_user_consent: bool,
    provider: DoiProvider = "auto",
    cancel_event: threading.Event | None = None,
    on_progress: ProgressCallback | None = None,
) -> dict[str, Any]:
    """Queries Crossref and/or OpenAlex for a single validated DOI after explicit opt-in."""
    if not explicit_user_consent:
        raise SecurityPolicyError(
            "Opt-in DOI lookup blocked: explicit_user_consent must be True."
        )
    check_cancelled(cancel_event)
    clean_doi = validate_strict_doi(doi)
    quoted = quote(clean_doi, safe="/")
    t0 = time.perf_counter()

    headers = {
        "User-Agent": "AntAcademicStudio/0.1 (local-first-opt-in-doi-check)",
        "Accept": "application/json",
    }
    timeout = httpx.Timeout(connect=4.0, read=8.0, write=4.0, pool=4.0)

    order: list[Literal["crossref", "openalex"]] = (
        ["crossref", "openalex"]
        if provider == "auto"
        else [provider]
    )

    last_error: str | None = None
    saw_not_found = False

    with httpx.Client(timeout=timeout, headers=headers, follow_redirects=False) as client:
        for idx, target in enumerate(order):
            check_cancelled(cancel_event)
            if on_progress:
                on_progress(f"Querying {target} for single DOI metadata...", 35 + idx * 35)
            try:
                if target == "crossref":
                    url = f"https://api.crossref.org/works/{quoted}"
                    resp = client.get(url)
                    if resp.status_code == 200:
                        payload = resp.json()
                        msg = payload.get("message") if isinstance(payload, dict) else None
                        if isinstance(msg, dict):
                            return {
                                "engine": "ant-optin-doi-verifier-v1",
                                "doi": clean_doi,
                                "status": "verified_crossref",
                                "provider_used": "crossref",
                                "metadata": _parse_crossref_message(msg, clean_doi),
                                "honesty_note": HONESTY_NOTE,
                                "duration_ms": int((time.perf_counter() - t0) * 1000),
                                "error": None,
                            }
                    elif resp.status_code == 404:
                        saw_not_found = True
                    else:
                        last_error = f"Crossref HTTP {resp.status_code}"
                else:
                    url = f"https://api.openalex.org/works/https://doi.org/{quoted}"
                    resp = client.get(url)
                    if resp.status_code == 200:
                        payload = resp.json()
                        if isinstance(payload, dict) and payload.get("id"):
                            return {
                                "engine": "ant-optin-doi-verifier-v1",
                                "doi": clean_doi,
                                "status": "verified_openalex",
                                "provider_used": "openalex",
                                "metadata": _parse_openalex_work(payload, clean_doi),
                                "honesty_note": HONESTY_NOTE,
                                "duration_ms": int((time.perf_counter() - t0) * 1000),
                                "error": None,
                            }
                    elif resp.status_code == 404:
                        saw_not_found = True
                    else:
                        last_error = f"OpenAlex HTTP {resp.status_code}"
            except Exception as exc:
                last_error = str(exc)

    status = "not_found" if saw_not_found and last_error is None else "network_error"
    return {
        "engine": "ant-optin-doi-verifier-v1",
        "doi": clean_doi,
        "status": status,
        "provider_used": None,
        "metadata": None,
        "honesty_note": HONESTY_NOTE,
        "duration_ms": int((time.perf_counter() - t0) * 1000),
        "error": last_error,
    }
