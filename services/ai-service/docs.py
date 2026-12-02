"""AI document summariser: long policy-wording PDFs → quick summary, section summaries and Q&A.

Jobs live in Redis (`docjob:{id}`, page texts under `docpages:{id}`, both 24 h TTL) so any replica can serve
them; a background thread does the work and writes progress as it goes. The free LLM tier allows ~8,000
tokens per minute, so every call goes through one token bucket that follows Groq's rate-limit headers.
Without an LLM (no key, errors, rate limits) everything degrades to extractive summaries.
"""
import hashlib
import io
import json
import logging
import os
import re
import threading
import time
import uuid
from pathlib import Path

import openai
import redis
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from pypdf import PdfReader
from pypdf.errors import DependencyError

import docs_prompts as prompts
import docs_text as dt
import rag

log = logging.getLogger("ai-service.docs")
router = APIRouter()
r = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://redis:6379/0"), decode_responses=True)

TTL = 24 * 3600
MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 150
STALE_AFTER = 150          # seconds without a progress write → the worker died; resume it
PDF_TYPES = {"application/pdf", "application/x-pdf", "application/acrobat", "application/octet-stream"}
SAMPLES_DIR = Path(__file__).parent / "samples"
SAMPLES = json.loads((SAMPLES_DIR / "samples.json").read_text(encoding="utf-8"))
PUBLIC_FIELDS = ("job_id", "title", "pages", "words", "status", "progress", "step", "error", "summary", "sections", "indexed")

# Set by main.py (shares its OpenAI-compatible client and JSON parser).
_llm = None
_model = ""
_parse_json = None


def setup(llm, model: str, parse_json) -> None:
    global _llm, _model, _parse_json
    _llm, _model, _parse_json = llm, model, parse_json
    log.info("Documents LLM: %s at %s", model, getattr(llm, "base_url", None) if llm else "none (fallback only)")


# ---------- rate limiting ----------

class TokenBucket:
    """Tokens-per-minute budget shared by every LLM call in this process. Refills continuously, is corrected
    from the provider's x-ratelimit-remaining-tokens header, and is emptied on a 429 for retry-after seconds.
    Callers are served first-come-first-served (so a big quick-summary call is not starved by a stream of small
    section calls), except interactive Q&A calls, which jump the queue."""

    def __init__(self, per_minute: int):
        self.limit, self.rate = per_minute, per_minute / 60
        self.remaining, self.at = float(per_minute), time.monotonic()
        self.lock = threading.Lock()
        self.queue: list[object] = []
        self.headroom = max(0.0, 8000.0 - per_minute)   # provider limit minus ours (synced from headers)

    def _available(self) -> float:
        return min(self.limit, self.remaining + (time.monotonic() - self.at) * self.rate)

    def take(self, need: int, max_wait: float | None = None, on_wait=None, priority: bool = False) -> bool:
        """Block until `need` tokens are available and it's our turn. on_wait(seconds | None) is called while
        waiting (None = waiting behind other requests). False if max_wait would be exceeded.
        Priority calls (Q&A, quick summary) may also use the headroom above our own limit."""
        need = min(need, self.limit + (self.headroom if priority else 0))
        deadline = time.monotonic() + max_wait if max_wait is not None else None
        me = object()
        with self.lock:
            self.queue.insert(0, me) if max_wait is not None else self.queue.append(me)
        try:
            while True:
                with self.lock:
                    wait = None
                    if self.queue[0] is me:
                        available = self._available() + (self.headroom if priority else 0)
                        if available >= need:
                            self.remaining, self.at = available - need, time.monotonic()
                            return True
                        wait = (need - available) / self.rate + 0.5
                if deadline is not None and time.monotonic() + (wait or 0) > deadline:
                    return False
                if on_wait:
                    on_wait(wait)
                time.sleep(min(wait or 1, 5))
        finally:
            with self.lock:
                self.queue.remove(me)

    def update(self, headers, refund: int = 0) -> None:
        """Sync with the provider. Its header still counts the whole max_tokens reservation, but the unused
        part is refunded as soon as the call completes (measured on Groq), so add that back."""
        try:
            remaining = float(headers.get("x-ratelimit-remaining-tokens"))
            provider_limit = float(headers.get("x-ratelimit-limit-tokens") or self.limit)
        except (TypeError, ValueError):
            return
        with self.lock:
            self.headroom = max(0.0, provider_limit - self.limit)   # left for other callers of the same model
            self.remaining = min(self.limit, remaining + max(0, refund) - self.headroom)
            self.at = time.monotonic()

    def rate_limited(self, seconds: float, need: int) -> None:
        """After a 429: nothing is available for `seconds`, then just enough for the rejected request."""
        with self.lock:
            self.remaining, self.at = float(min(need, self.limit)) - seconds * self.rate, time.monotonic()


# Kept below the provider's 8,000 TPM per model so other callers of the same model still get through.
bucket = TokenBucket(int(os.getenv("LLM_DOCS_TOKENS_PER_MINUTE", "6000")))


# Request options, adjusted at runtime: providers (Groq, Azure AI Foundry, ...) differ in what they accept for
# gpt-oss. A 400 naming one of these turns it off (or renames it) and the call is retried.
_compat = {"max_tokens_param": "max_tokens", "json_mode": True, "reasoning_effort": True}


def _request_options(max_tokens: int, effort: str) -> dict:
    opts = {_compat["max_tokens_param"]: max_tokens}
    if _compat["json_mode"]:
        opts["response_format"] = {"type": "json_object"}   # without it, parse_json still finds the object
    if _compat["reasoning_effort"]:
        opts["extra_body"] = {"reasoning_effort": effort}
    return opts


def _drop_unsupported(message: str) -> bool:
    """True if the error named a parameter we can change; the caller retries."""
    m = message.lower()
    if "reasoning_effort" in m and _compat["reasoning_effort"]:
        _compat["reasoning_effort"] = False
    elif "max_tokens" in m and _compat["max_tokens_param"] == "max_tokens":
        _compat["max_tokens_param"] = "max_completion_tokens"
    elif "response_format" in m and _compat["json_mode"]:
        _compat["json_mode"] = False
    else:
        return False
    log.warning("LLM provider rejected a parameter; now using %s", _compat)
    return True


def llm_json(system: str, user: str, max_tokens: int, effort: str = "low", max_wait: float | None = None,
             timeout: float = 45, on_wait=None, priority: bool = False) -> dict | None:
    """One JSON-mode LLM call within the token budget; None on any failure (callers fall back)."""
    if _llm is None:
        return None
    need = dt.tokens(system) + dt.tokens(user) + max_tokens + 20
    deadline = time.monotonic() + max_wait if max_wait is not None else None
    for attempt in range(3):
        left = None if deadline is None else deadline - time.monotonic()
        if (left is not None and left <= 0) or not bucket.take(need, left, on_wait, priority):
            log.info("LLM budget not available within %ss", max_wait)
            return None
        try:
            raw = _llm.with_options(timeout=timeout).chat.completions.with_raw_response.create(
                model=_model, temperature=0.2,
                messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                **_request_options(max_tokens, effort))
            resp = raw.parse()
            used = resp.usage.completion_tokens if resp.usage else max_tokens
            bucket.update(raw.headers, refund=max_tokens - used)
            data = _parse_json(resp.choices[0].message.content or "")
            if data is None:
                log.warning("LLM reply was not JSON (finish_reason=%s)", resp.choices[0].finish_reason)
            return data
        except openai.RateLimitError as exc:
            try:
                retry_after = float(exc.response.headers.get("retry-after") or 10)
            except ValueError:
                retry_after = 10
            log.warning("LLM 429, retry after %.1fs (attempt %d)", retry_after, attempt + 1)
            bucket.rate_limited(retry_after, need)   # interactive callers retry only within their deadline
        except openai.BadRequestError as exc:
            if not _drop_unsupported(str(exc)):
                log.warning("LLM call rejected: %s", exc)
                return None
        except Exception as exc:  # timeouts, auth, network, 4xx/5xx: degrade
            log.warning("LLM call failed: %s", exc)
            return None
    return None


# ---------- job storage ----------

def _job_key(job_id: str) -> str:
    return f"docjob:{job_id}"


def _pages_key(job_id: str) -> str:
    return f"docpages:{job_id}"


def save(job: dict) -> None:
    job["updated_at"] = time.time()
    r.set(_job_key(job["job_id"]), json.dumps(job, ensure_ascii=False), ex=TTL)


def load(job_id: str) -> dict | None:
    raw = r.get(_job_key(job_id))
    return json.loads(raw) if raw else None


def load_pages(job_id: str) -> list[str] | None:
    raw = r.get(_pages_key(job_id))
    return json.loads(raw) if raw else None


def public(job: dict) -> dict:
    return {k: job.get(k) for k in PUBLIC_FIELDS}


def new_job(title: str, pages: int, **internal) -> dict:
    job = {"job_id": uuid.uuid4().hex[:16], "title": title, "pages": pages, "words": 0, "status": "queued",
           "progress": 0, "step": "Waiting to start", "error": None, "summary": None, "sections": [],
           "created_at": time.time(), **internal}
    save(job)
    return job


def start(job_id: str, pdf: bytes | None = None) -> None:
    threading.Thread(target=process, args=(job_id, pdf), daemon=True, name=f"docjob-{job_id}").start()


def reusable(job_id: str | None) -> dict | None:
    """A previous job for the same file that is still running or finished with the LLM."""
    job = load(job_id) if job_id else None
    if not job or job["status"] == "failed":
        return None
    if job["status"] == "done" and (job.get("summary") or {}).get("source") != "llm" and _llm is not None:
        return None
    if job["status"] == "done" and rag.ready and not job.get("indexed"):
        start(job["job_id"])   # finished before the index existed: rerun only adds the index (rest is kept)
    return job


# ---------- processing ----------

def process(job_id: str, pdf: bytes | None = None) -> None:
    job = load(job_id)
    if not job:
        return
    try:
        _run(job, pdf)
    except Exception:
        log.exception("Document job %s failed", job_id)
        job.update(status="failed", step="Failed", error="Something went wrong while reading this document. "
                                                         "Please try again.")
        save(job)


def _source_pdf(job: dict, pdf: bytes | None):
    if pdf is not None:
        return io.BytesIO(pdf)
    if job.get("sample_id"):
        return SAMPLES_DIR / f"{job['sample_id']}.pdf"
    return None


def _run(job: dict, pdf: bytes | None) -> None:
    job_id = job["job_id"]
    pages = load_pages(job_id)
    if pages is None:
        src = _source_pdf(job, pdf)
        if src is None:
            job.update(status="failed", step="Failed", error="Processing was interrupted. Please upload the file again.")
            save(job)
            return
        reader = PdfReader(src)
        n = len(reader.pages)
        raw = []
        for i, page in enumerate(reader.pages):
            try:
                raw.append(page.extract_text() or "")
            except Exception:  # one broken page shouldn't sink the document
                raw.append("")
            if i % 2 == 0 or i == n - 1:
                job.update(status="extracting", progress=round(20 * (i + 1) / n), step=f"Reading page {i + 1} of {n}")
                save(job)
        pages = dt.strip_running_lines(raw)
        r.set(_pages_key(job_id), json.dumps(pages, ensure_ascii=False), ex=TTL)
    sections = dt.build_sections(pages)
    if not job["sections"]:
        job["sections"] = [{"title": s["title"], "pages": dt.page_range(s), "summary": None} for s in sections]
    job["pages"] = len(pages)
    job["words"] = sum(len(p.split()) for p in pages)
    chs = dt.chunks(pages)
    # Before the summary: embedding takes ~2 s, the summary may wait a minute for the LLM rate limit.
    if rag.ready and not job.get("indexed"):
        try:
            rag.index("doc", job_id, job["title"], chs)
            job["indexed"] = True
            save(job)
        except Exception:  # Q&A keeps working on the in-memory BM25 path
            log.warning("Indexing document %s failed", job_id, exc_info=True)

    if not job.get("summary"):
        job.update(status="summarising", progress=22, step="Writing the quick summary")
        save(job)
        def waiting(seconds):
            job["step"] = ("Writing the quick summary (waiting for the AI rate limit, "
                           f"~{max(1, round(seconds))}s)" if seconds
                           else "Writing the quick summary (queued behind another document)")
            save(job)

        job["summary"] = quick_summary(job, pages, chs, waiting)
    job.update(status="sections", progress=35, step="Quick summary ready")
    save(job)

    total = len(job["sections"])
    failures = 0
    for i, (sec, pub) in enumerate(zip(sections, job["sections"])):
        if pub.get("summary"):
            continue
        step = f"Summarising section {i + 1} of {total}: {pub['title']}"
        job.update(progress=35 + round(65 * i / max(total, 1)), step=step)
        save(job)

        def waiting(seconds, step=step):
            job["step"] = (f"{step} (pacing AI requests, ~{max(1, round(seconds))}s)" if seconds
                           else f"{step} (queued behind another document)")
            save(job)

        text = None
        if _llm is not None and failures < 2 and job["summary"].get("source") == "llm":
            data = llm_json(prompts.SECTION_SUMMARY,
                            f"DOCUMENT: {job['title']}\nSECTION: {pub['title']} (pages {pub['pages']})\n\n"
                            f"TEXT:\n{dt.section_excerpt(sec, 1500)}",
                            max_tokens=900, effort="low", on_wait=waiting)
            text = data.get("summary").strip() if data and isinstance(data.get("summary"), str) else None
            failures = 0 if text else failures + 1
        pub["summary"] = text or dt.fallback_section_summary(sec)
        job["step"] = step
        save(job)
    job.update(status="done", progress=100, step="Done")
    save(job)


def _str_list(value, limit: int) -> list[str]:
    return [str(v).strip() for v in value if str(v).strip()][:limit] if isinstance(value, list) else []


def quick_summary(job: dict, pages: list[str], chs: list[dict], on_wait=None) -> dict:
    # RAG: one hybrid search per summary field over the indexed document; keyword topic scoring if not indexed.
    ranked = {t: rag.rank_chunks(chs, q, job["job_id"]) for t, q in dt.TOPIC_QUERIES.items()} \
        if job.get("indexed") else {}
    # More passages when the provider allows more tokens per minute (Groq free tier 3,500; Azure up to 9,000).
    budget = max(3500, min(9000, bucket.limit // 5))
    picked = dt.select_passages(chs, budget_tokens=budget,
                                ranked_ids=ranked if ranked and all(v is not None for v in ranked.values()) else None)
    user = f"DOCUMENT: {job['title']} ({len(pages)} pages)\n\nPASSAGES:\n{dt.passages_text(picked)}"
    data = llm_json(prompts.DOC_SUMMARY, user, max_tokens=2200, effort="low", timeout=60,
                    on_wait=on_wait, priority=True)
    lists = ("coverage", "exclusions", "waiting_periods", "costs_and_limits", "claim_process", "watch_outs")
    if data and isinstance(data.get("overview"), str) and data["overview"].strip()             and sum(bool(_str_list(data.get(k), 7)) for k in lists) >= 4:
        facts = [{"label": str(f["label"]).strip(), "value": str(f["value"]).strip()}
                 for f in data.get("key_facts") or []
                 if isinstance(f, dict) and f.get("label") and f.get("value")][:8]
        return {"overview": data["overview"].strip(), "key_facts": facts,
                **{k: _str_list(data.get(k), 7) for k in lists},
                "source": "llm"}
    if data:
        log.warning("Quick summary JSON incomplete (keys %s); using the extractive summary", sorted(data))
    return dt.fallback_summary(job["title"], pages, chs)


# ---------- routes ----------

class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


def _sample(sample_id: str) -> dict:
    s = next((s for s in SAMPLES if s["id"] == sample_id), None)
    if not s:
        raise HTTPException(404, "Sample document not found")
    return s


@router.get("/v1/ai/docs/samples")
def list_samples():
    return [{k: s[k] for k in ("id", "title", "insurer", "pages", "size_kb", "source_url")} for s in SAMPLES]


@router.post("/v1/ai/docs/samples/{sample_id}", status_code=202)
def summarise_sample(sample_id: str, fresh: bool = False):
    s = _sample(sample_id)
    cache_key = f"docsample:{sample_id}"
    job = None if fresh else reusable(r.get(cache_key))
    if job:
        return {"job_id": job["job_id"]}
    job = new_job(s["title"], s["pages"], sample_id=sample_id)
    r.set(cache_key, job["job_id"], ex=TTL)
    start(job["job_id"])
    return {"job_id": job["job_id"]}


def _title_for(reader: PdfReader, filename: str) -> str:
    try:
        meta = (reader.metadata.title or "").strip() if reader.metadata else ""
    except Exception:
        meta = ""
    if 2 <= len(meta.split()) <= 15 and not re.search(r"\.(docx?|pdf)$|microsoft|untitled", meta, re.I):
        return meta
    stem = re.sub(r"\.pdf$", "", filename or "Document", flags=re.I)
    return re.sub(r"[_]+", " ", stem).strip()[:120] or "Document"


@router.post("/v1/ai/docs", status_code=202)
def upload(file: UploadFile = File(...), fresh: bool = False):
    name = file.filename or "document.pdf"
    if (file.content_type or "").lower() not in PDF_TYPES and not name.lower().endswith(".pdf"):
        raise HTTPException(400, "Please upload a PDF file.")
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(400, "The file is larger than 10 MB. Please upload a smaller PDF.")
    if b"%PDF" not in data[:1024]:
        raise HTTPException(400, "This file is not a PDF. Please upload a PDF file.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted and not reader.decrypt(""):
            raise HTTPException(400, "This PDF is password protected. Please upload an unlocked copy.")
        n = len(reader.pages)
    except HTTPException:
        raise
    except DependencyError:  # AES-encrypted PDFs need the optional `cryptography` package
        raise HTTPException(400, "This PDF is encrypted, so we can't read it. Please upload an unlocked copy.")
    except Exception:
        raise HTTPException(400, "We couldn't read this PDF. It may be damaged.")
    if n == 0:
        raise HTTPException(400, "This PDF has no pages.")
    if n > MAX_PAGES:
        raise HTTPException(400, f"This PDF has {n} pages; the limit is {MAX_PAGES}.")
    probe = sorted({round(i * (n - 1) / 7) for i in range(8)}) if n > 8 else range(n)
    words = 0
    for i in probe:
        try:
            words += len((reader.pages[i].extract_text() or "").split())
        except Exception:
            pass
    if words < 20:
        raise HTTPException(400, "This PDF looks like a scanned image with no selectable text, so we can't read it. "
                                 "Please upload the insurer's original (text) PDF.")
    sha = hashlib.sha256(data).hexdigest()
    job = None if fresh else reusable(r.get(f"docsha:{sha}"))
    if job:
        return {"job_id": job["job_id"]}
    job = new_job(_title_for(reader, name), n, sha=sha)
    r.set(f"docsha:{sha}", job["job_id"], ex=TTL)
    start(job["job_id"], data)
    return {"job_id": job["job_id"]}


@router.get("/v1/ai/docs/{job_id}")
def get_job(job_id: str):
    job = load(job_id)
    if not job:
        raise HTTPException(404, "Document job not found (jobs expire after 24 hours)")
    if job["status"] not in ("done", "failed") and time.time() - job.get("updated_at", 0) > STALE_AFTER \
            and r.set(f"docjob:{job_id}:resume", 1, nx=True, ex=STALE_AFTER):
        log.warning("Resuming stalled document job %s", job_id)
        start(job_id)
    return public(job)


@router.post("/v1/ai/docs/{job_id}/ask")
def ask(job_id: str, body: AskIn):
    job = load(job_id)
    if not job:
        raise HTTPException(404, "Document job not found (jobs expire after 24 hours)")
    pages = load_pages(job_id)
    if pages is None:
        if job["status"] in ("queued", "extracting"):
            raise HTTPException(409, "Still reading the document. Please ask again in a few seconds.")
        raise HTTPException(404, "This document is no longer available. Please upload it again.")
    chs = dt.chunks(pages)
    order = rag.rank_chunks(chs, body.question, job_id) if job.get("indexed") else None
    picked = dt.retrieve(chs, body.question, budget_tokens=1800, order=order)
    if not picked:
        return dt.fallback_answer(chs, body.question)
    user = f"DOCUMENT: {job['title']}\n\nPASSAGES:\n{dt.passages_text(sorted(picked, key=chs.index))}" \
           f"\n\nQUESTION: {body.question}"
    data = llm_json(prompts.DOC_ASK, user, max_tokens=1200, effort="medium", max_wait=14, timeout=10,
                    priority=True)
    if data and isinstance(data.get("answer"), str) and data["answer"].strip():
        quote, page = dt.find_quote(data.get("quoted_text"), chs)
        if page is None and isinstance(data.get("page"), int) and 1 <= data["page"] <= len(pages):
            page = data["page"]
        return {"answer": data["answer"].strip(), "quoted_text": quote, "page": page, "source": "llm"}
    return dt.fallback_answer(chs, body.question)
