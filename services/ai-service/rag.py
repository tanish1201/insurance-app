"""RAG index: policy-wording chunks in knowledge_db (Postgres + pgvector), searched by keyword (full-text) and
vector similarity fused with reciprocal rank. Optional by design: when the database or the embedding model is
unavailable, search() returns None and callers use the in-memory BM25 path they had before.

source_id is "plan-<id>" for catalog plans and the job_id for uploaded/sample documents. Chunks come from
docs_text.chunks(), so chunk_no lines up with the chunk list the doc routes already build from the page text.
"""
import hashlib
import logging
import os
import re
import threading
import time

from sqlalchemy import create_engine, text

import docs_text as dt
from common.events import start_consumer
from common.http import CircuitBreaker

log = logging.getLogger("ai-service.rag")
MODEL_NAME = "BAAI/bge-small-en-v1.5"   # 384-d, ~65 MB, CPU; baked into the image by services/Dockerfile
RRF_K = 60                              # standard reciprocal-rank-fusion constant
CANDIDATES = 30                         # per search side, before fusion

URL = os.getenv("DATABASE_URL")
engine = create_engine(URL, pool_pre_ping=True, connect_args={
    "connect_timeout": 3, "options": "-c statement_timeout=3000"}) if URL else None
breaker = CircuitBreaker(threshold=3, reset_after=30)
ready = False                           # schema exists and the model loaded
_model = None
_model_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS chunks (
  id          bigserial PRIMARY KEY,
  source_type text NOT NULL,
  source_id   text NOT NULL,
  title       text NOT NULL,
  chunk_no    int  NOT NULL,
  page        int,
  text        text NOT NULL,
  sha         char(64) NOT NULL,
  embedding   vector(384) NOT NULL,
  tsv         tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, chunk_no)
);
CREATE INDEX IF NOT EXISTS chunks_tsv ON chunks USING gin (tsv);
"""
# shortcut: no HNSW index; an exact scan of a few thousand chunks takes milliseconds and stays correct under
# source_id filters. Add `USING hnsw (embedding vector_cosine_ops)` + hnsw.iterative_scan past ~100k chunks.

UPSERT = """
INSERT INTO chunks (source_type, source_id, title, chunk_no, page, text, sha, embedding)
VALUES (:source_type, :source_id, :title, :chunk_no, :page, :text, :sha, CAST(:embedding AS vector))
ON CONFLICT (source_id, chunk_no) DO UPDATE SET title = EXCLUDED.title, page = EXCLUDED.page,
  text = EXCLUDED.text, sha = EXCLUDED.sha, embedding = EXCLUDED.embedding, created_at = now()
"""

FILTERS = """(CAST(:ids AS text[]) IS NULL OR source_id = ANY(CAST(:ids AS text[])))
    AND (CAST(:types AS text[]) IS NULL OR source_type = ANY(CAST(:types AS text[])))"""
SEARCH = f"""
WITH vec AS (
  SELECT id, row_number() OVER (ORDER BY embedding <=> CAST(:qvec AS vector)) AS r
  FROM chunks WHERE :use_vec AND {FILTERS}
  ORDER BY embedding <=> CAST(:qvec AS vector) LIMIT {CANDIDATES}),
fts AS (
  SELECT id, row_number() OVER (ORDER BY ts_rank(tsv, q) DESC) AS r
  FROM chunks, to_tsquery('english', :tsq) q
  WHERE :use_fts AND tsv @@ q AND {FILTERS}
  ORDER BY ts_rank(tsv, q) DESC LIMIT {CANDIDATES})
SELECT c.source_type, c.source_id, c.title, c.chunk_no, c.page, c.text,
       coalesce(1.0 / ({RRF_K} + vec.r), 0) + coalesce(1.0 / ({RRF_K} + fts.r), 0) AS score
FROM vec FULL JOIN fts USING (id) JOIN chunks c USING (id)
ORDER BY score DESC LIMIT :k
"""


def _embedder():
    global _model
    with _model_lock:
        if _model is None:
            from fastembed import TextEmbedding
            _model = TextEmbedding(MODEL_NAME, cache_dir=os.getenv("MODEL_CACHE", "/models"))
    return _model


def _vec(v) -> str:
    return "[" + ",".join(f"{x:.6f}" for x in v) + "]"


def _tsquery(query: str) -> str:
    """OR of the question's content words, so one missing word never empties the keyword side."""
    words = dict.fromkeys(w for t in dt.terms(query) for w in re.findall(r"[a-z0-9]+", t) if len(w) > 1)
    return " | ".join(words)


# ---------- indexing ----------

def index(source_type: str, source_id: str, title: str, chunks: list[dict]) -> int:
    """Upsert one source's chunks ([{page, text}]); unchanged chunks are skipped by hash. Returns how many
    were embedded. Raises if the database or model is unavailable (callers decide whether that matters)."""
    rows = [{"source_type": source_type, "source_id": source_id, "title": title, "chunk_no": i,
             "page": c.get("page") if source_type == "doc" else None, "text": c["text"],
             "sha": hashlib.sha256(c["text"].encode()).hexdigest()} for i, c in enumerate(chunks)]
    with engine.begin() as conn:
        have = dict(conn.execute(text("SELECT chunk_no, sha FROM chunks WHERE source_id = :s"),
                                 {"s": source_id}).all())
        todo = [r for r in rows if have.get(r["chunk_no"]) != r["sha"]]
        if todo:
            for r, v in zip(todo, _embedder().passage_embed([r["text"] for r in todo], batch_size=32)):
                r["embedding"] = _vec(v)
            conn.execute(text(UPSERT), todo)
        conn.execute(text("DELETE FROM chunks WHERE source_id = :s AND chunk_no >= :n"),
                     {"s": source_id, "n": len(rows)})
        conn.execute(text("UPDATE chunks SET title = :t WHERE source_id = :s AND title <> :t"),
                     {"s": source_id, "t": title})
    return len(todo)


def index_plan(plan: dict) -> int:
    title = f"{plan['insurer_name']} {plan['name']}"
    return index("plan", f"plan-{plan['id']}", title, dt.chunks([plan.get("policy_text") or ""]))


# ---------- search ----------

def search(query: str, source_ids: list[str] | None = None, types: list[str] | None = None, k: int = 8,
           mode: str = "hybrid") -> list[dict] | None:
    """Best chunks first: [{source_type, source_id, title, chunk_no, page, text, score}].
    None when the index is unavailable (not ready, breaker open, query failed). mode: hybrid | keyword | vector."""
    if not ready or not breaker.allow():
        return None
    qvec = None
    if mode != "keyword":
        try:
            qvec = _vec(next(iter(_embedder().query_embed([query]))))
        except Exception:
            log.warning("Query embedding failed; keyword search only", exc_info=True)
    tsq = _tsquery(query) if mode != "vector" else ""
    params = {"qvec": qvec, "use_vec": qvec is not None, "tsq": tsq, "use_fts": bool(tsq),
              "ids": source_ids, "types": types, "k": k}
    if not params["use_vec"] and not params["use_fts"]:
        return []
    try:
        with engine.connect() as conn:
            rows = conn.execute(text(SEARCH), params).mappings().all()
    except Exception:
        breaker.failure()
        log.warning("knowledge_db search failed", exc_info=True)
        return None
    breaker.success()
    return [{**r, "score": round(float(r["score"]), 5)} for r in rows]


def rank_chunks(chs: list[dict], query: str, source_id: str) -> list[int] | None:
    """Chunk indexes of one source, best first: in-memory BM25 fused with the index's vector search.
    On the eval set this beat both BM25 alone and Postgres full-text + vector (eval/run_eval.py).
    None when the index is unavailable (callers then use BM25 alone)."""
    hits = search(query, [source_id], k=CANDIDATES, mode="vector")
    if hits is None:
        return None
    bm25 = [chs.index(c) for _, c in dt.bm25(chs, query)][:CANDIDATES]
    scores: dict[int, float] = {}
    for ranking in (bm25, [h["chunk_no"] for h in hits]):
        for r, i in enumerate(ranking):
            scores[i] = scores.get(i, 0) + 1 / (RRF_K + r + 1)
    return sorted(scores, key=lambda i: -scores[i])


# ---------- background worker ----------

def start(get_plans, get_plan) -> None:
    """Create the schema, load the model, back-fill plans, follow plan.published, sweep old documents."""
    if engine is None:
        log.warning("DATABASE_URL not set: RAG disabled, using in-memory retrieval")
        return
    threading.Thread(target=_worker, args=(get_plans, get_plan), daemon=True, name="rag-indexer").start()


def _worker(get_plans, get_plan) -> None:
    global ready
    for attempt in range(60):
        try:
            with engine.begin() as conn:
                conn.execute(text(SCHEMA))
            _embedder()
            ready = True
            break
        except Exception as exc:
            log.warning("RAG not ready (attempt %d): %s", attempt + 1, exc)
            time.sleep(5)
    if not ready:
        log.error("RAG disabled: knowledge_db or the embedding model never became available")
        return
    log.info("RAG index ready")

    def on_plan(event: dict) -> None:   # raising leaves the event unacknowledged, so it is retried
        n = index_plan(get_plan(event["plan_id"]))
        log.info("Indexed plan %s (%d chunks embedded)", event["plan_id"], n)

    start_consumer("ai-indexer", {"plan.published": on_plan})
    backfilled = False
    while True:
        if not backfilled:
            try:
                plans = get_plans()
                n = sum(index_plan(get_plan(p["id"])) for p in plans)
                backfilled = bool(plans)
                log.info("Plan back-fill: %d plans, %d chunks embedded", len(plans), n)
            except Exception:  # catalog down (Unavailable) or the index failed
                log.warning("Plan back-fill failed; retrying in 60 s", exc_info=True)
        try:
            # Uploaded documents are user data: keep their chunks only as long as the 24 h doc job.
            with engine.begin() as conn:
                conn.execute(text("DELETE FROM chunks WHERE source_type = 'doc' "
                                  "AND created_at < now() - interval '24 hours'"))
        except Exception:
            log.warning("Chunk cleanup failed", exc_info=True)
        time.sleep(60 if not backfilled else 3600)
