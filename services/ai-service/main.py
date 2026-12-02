"""ai-service: advisor chat, plan summary, policy Q&A and the document summariser. LLM first, fallback always."""
import json
import logging
import os
import re
import time
from typing import Literal

from fastapi import HTTPException
from openai import OpenAI, RateLimitError
from pydantic import BaseModel, Field

import fallback
import prompts
from common.app import create_app
from common.http import Unavailable, call

CATALOG = "http://catalog-service:8002/v1/catalog"
log = logging.getLogger("ai-service")
app = create_app("ai-service")

API_KEY = os.getenv("LLM_API_KEY", "")
MODEL = os.getenv("LLM_MODEL") or "llama-3.3-70b-versatile"
llm = OpenAI(base_url=os.getenv("LLM_BASE_URL") or "https://api.groq.com/openai/v1",
             api_key=API_KEY, timeout=15, max_retries=0) if API_KEY else None

plans_cache: list[dict] = []
details_cache: dict[int, dict] = {}
summary_cache: dict[tuple, dict] = {}


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatIn(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=40)


class AskIn(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


def get_plans() -> list[dict]:
    """Catalog plan list; the last good copy if catalog is down."""
    global plans_cache
    try:
        resp = call("GET", f"{CATALOG}/plans")
        if resp.status_code == 200:
            plans_cache = resp.json()
    except Unavailable:
        log.warning("catalog unavailable, using %d cached plans", len(plans_cache))
    return plans_cache


def get_plan(plan_id: int) -> dict:
    """PlanDetail from catalog; cached copy if catalog is down; 404 if it doesn't exist."""
    try:
        resp = call("GET", f"{CATALOG}/plans/{plan_id}")
    except Unavailable:
        if plan_id in details_cache:
            return details_cache[plan_id]
        raise
    if resp.status_code == 404:
        raise HTTPException(404, "Plan not found")
    if resp.status_code != 200:
        if plan_id in details_cache:
            return details_cache[plan_id]
        raise Unavailable("catalog-service")
    details_cache[plan_id] = resp.json()
    return details_cache[plan_id]


def get_quotes(ages: list[int], city: str) -> list[dict]:
    """Catalog quotes; computed locally from cached plans if catalog is down."""
    try:
        resp = call("POST", f"{CATALOG}/quotes", json={"members": [{"age": a} for a in ages], "city": city})
        if resp.status_code == 200:
            return resp.json()
    except Unavailable:
        pass
    return sorted(({"plan": p, "premium": fallback.premium(p, ages, city)} for p in plans_cache),
                  key=lambda q: q["premium"])


def parse_json(text: str) -> dict | None:
    """First JSON object found in the text, or None."""
    decoder = json.JSONDecoder()
    start = text.find("{")
    while start != -1:
        try:
            obj, _ = decoder.raw_decode(text, start)
            if isinstance(obj, dict):
                return obj
        except ValueError:
            pass
        start = text.find("{", start + 1)
    return None


def ask_llm(system: str, messages: list[dict]) -> dict | None:
    """Call the LLM and parse its JSON reply; None on any failure."""
    if llm is None:
        return None
    for attempt in range(2):
        try:
            # Reasoning models (gpt-oss) spend part of max_tokens thinking, so leave headroom.
            resp = llm.chat.completions.create(model=MODEL, temperature=0.2, max_tokens=2500,
                                               response_format={"type": "json_object"},
                                               messages=[{"role": "system", "content": system}, *messages])
            data = parse_json(resp.choices[0].message.content or "")
            if data is None:
                log.warning("LLM reply was not JSON")
            return data
        except RateLimitError as exc:
            # Free tier is 8k tokens/min; a short wait usually frees enough for one interactive call.
            wait = retry_after(exc)
            if attempt == 0 and wait <= 6:
                log.info("LLM 429, retrying in %.1fs", wait)
                time.sleep(wait + 0.3)
                continue
            log.warning("LLM rate limited: %s", exc)
            return None
        except Exception as exc:  # timeouts, auth, network: always degrade
            log.warning("LLM call failed: %s", exc)
            return None
    return None


def retry_after(exc: RateLimitError) -> float:
    """Seconds Groq asks us to wait (header, else the 'try again in Xs/ms' text); 99 if unknown."""
    try:
        return float(exc.response.headers.get("retry-after"))
    except (TypeError, ValueError, AttributeError):
        pass
    m = re.search(r"try again in ([\d.]+)(ms|s)", str(exc))
    if not m:
        return 99.0
    return float(m.group(1)) / (1000 if m.group(2) == "ms" else 1)


def str_list(value, limit: int) -> list[str]:
    return [str(v).strip() for v in value if str(v).strip()][:limit] if isinstance(value, list) else []


def verified_clause(clause, policy_text: str) -> str | None:
    """Keep the quote only if it is really in the policy text."""
    if not isinstance(clause, str):
        return None
    clause = clause.strip().strip('"\'“”').strip()
    return clause if clause and clause in policy_text else None


@app.post("/v1/ai/advisor/chat")
def advisor_chat(body: ChatIn):
    messages = [m.model_dump() for m in body.messages][-12:]
    plans = get_plans()
    profile = fallback.parse_profile(messages)
    ages, city = profile["ages"], profile["city"]
    if plans:
        compact = [prompts.compact_plan(p, fallback.premium(p, ages, city) if ages and city else None)
                   for p in plans]
        last = messages[-1]["content"] if messages[-1]["role"] == "user" else ""
        clauses = (rag.search(last, types=["plan"], k=3) or []) if last else []
        context = prompts.advisor_context(compact, fallback.profile_note(profile), clauses)
        data = ask_llm(prompts.ADVISOR + "\n\n" + context, messages)
        if data and isinstance(data.get("reply"), str) and data["reply"].strip():
            known = {p["id"] for p in plans}
            ids = [i for i in data.get("recommended_plan_ids") or [] if isinstance(i, int) and i in known]
            return {"reply": data["reply"].strip(), "recommended_plan_ids": list(dict.fromkeys(ids))[:3],
                    "source": "llm"}
    quotes = get_quotes(ages or [30], city or "Other") if plans and (ages or city or profile["budget"]) else []
    reply, ids = fallback.advisor(profile, quotes)
    return {"reply": reply, "recommended_plan_ids": ids, "source": "fallback"}


@app.get("/v1/ai/plans/{plan_id}/summary")
def plan_summary(plan_id: int):
    plan = get_plan(plan_id)
    key = (plan_id, plan.get("created_at"))
    if key in summary_cache:
        return summary_cache[key]
    data = ask_llm(prompts.SUMMARY, [{"role": "user", "content": prompts.plan_context(plan)}])
    if data and isinstance(data.get("summary"), str) and str_list(data.get("highlights"), 5):
        summary_cache[key] = {"summary": data["summary"].strip(), "highlights": str_list(data["highlights"], 5),
                              "watch_outs": str_list(data.get("watch_outs"), 4), "source": "llm"}
        return summary_cache[key]
    return {**fallback.summary(plan), "source": "fallback"}


@app.post("/v1/ai/plans/{plan_id}/ask")
def plan_ask(plan_id: int, body: AskIn):
    plan = get_plan(plan_id)
    policy_text = plan.get("policy_text") or ""
    content = f"{prompts.plan_context(plan)}\n\nQUESTION: {body.question}"
    data = ask_llm(prompts.ASK, [{"role": "user", "content": content}])
    if data and isinstance(data.get("answer"), str) and data["answer"].strip():
        return {"answer": data["answer"].strip(), "quoted_clause": verified_clause(data.get("quoted_clause"), policy_text),
                "source": "llm"}
    answer, clause = fallback.ask(policy_text, body.question)
    return {"answer": answer, "quoted_clause": clause, "source": "fallback"}


# AI document summariser (long policy-wording PDFs) and RAG answers. Routes live in docs.py. They use their own
# model, and optionally their own endpoint (e.g. Azure AI Foundry), so doc jobs never eat the advisor's quota.
import docs  # noqa: E402
import docs_prompts  # noqa: E402
import docs_text as dt  # noqa: E402
import rag  # noqa: E402

DOCS_KEY = os.getenv("LLM_DOCS_API_KEY", "")
docs_llm = OpenAI(base_url=os.getenv("LLM_DOCS_BASE_URL") or None, api_key=DOCS_KEY, timeout=15,
                  max_retries=0) if DOCS_KEY else llm
docs.setup(docs_llm, os.getenv("LLM_DOCS_MODEL") or "openai/gpt-oss-20b", parse_json)
app.include_router(docs.router)
rag.start(get_plans, get_plan)


class SearchIn(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    source_ids: list[str] | None = Field(None, max_length=20)
    types: list[Literal["doc", "plan"]] | None = None
    k: int = Field(8, ge=1, le=20)


@app.post("/v1/ai/search")
def search(body: SearchIn):
    results = rag.search(body.query, body.source_ids, body.types, body.k)
    if results is None:
        raise Unavailable("knowledge-index")
    return {"results": results}


class CompareIn(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    plan_ids: list[int] = Field(default_factory=list, max_length=4)
    doc_ids: list[str] = Field(default_factory=list, max_length=4)


def compare_sources(body: CompareIn) -> list[dict]:
    """Each source with its full chunk list (for local fallback and quote checks)."""
    plan_ids, doc_ids = list(dict.fromkeys(body.plan_ids)), list(dict.fromkeys(body.doc_ids))
    if not 2 <= len(plan_ids) + len(doc_ids) <= 4:
        raise HTTPException(422, "Pick 2 to 4 policies to compare.")
    sources = []
    for pid in plan_ids:
        plan = get_plan(pid)
        sources.append({"source_type": "plan", "source_id": f"plan-{pid}", "paged": False,
                        "title": f"{plan['insurer_name']} {plan['name']}",
                        "chunks": dt.chunks([plan.get("policy_text") or ""])})
    for jid in doc_ids:
        job, pages = docs.load(jid), docs.load_pages(jid)
        if not job or pages is None:
            raise HTTPException(404, "Document not found (documents expire after 24 hours). Please add it again.")
        if rag.ready and not job.get("indexed"):
            raise HTTPException(409, f"“{job['title']}” is still being indexed. Try again in a few seconds.")
        sources.append({"source_type": "doc", "source_id": jid, "paged": True, "title": job["title"],
                        "chunks": dt.chunks(pages)})
    return sources


@app.post("/v1/ai/compare")
def compare(body: CompareIn):
    sources = compare_sources(body)
    blocks = []
    for n, s in enumerate(sources, 1):
        order = rag.rank_chunks(s["chunks"], body.question, s["source_id"])
        picked = dt.retrieve(s["chunks"], body.question, budget_tokens=700, order=order)
        lines = [(f"[p. {c['page']}] " if s["paged"] else "") + c["text"] for c in picked]
        blocks.append(f"SOURCE {n}: {s['title']}\n" + ("\n".join(lines) or "(no relevant passage found)"))
    user = f"QUESTION: {body.question}\n\n" + "\n\n".join(blocks)
    data = docs.llm_json(docs_prompts.COMPARE, user, max_tokens=1600, effort="medium", max_wait=10, timeout=13,
                         priority=True)
    rows_in = {str(r.get("source")): r for r in (data or {}).get("rows") or [] if isinstance(r, dict)}
    if data and isinstance(data.get("answer"), str) and data["answer"].strip() and rows_in:
        rows = []
        for n, s in enumerate(sources, 1):
            r = rows_in.get(str(n)) or {}
            quote, page = dt.find_quote(r.get("quoted_text"), s["chunks"])
            if page is None and isinstance(r.get("page"), int) and any(c["page"] == r["page"] for c in s["chunks"]):
                page = r["page"]   # quote not verbatim, but the model's page is a real page of this document
            answer = r.get("answer") if isinstance(r.get("answer"), str) and r["answer"].strip() \
                else "The AI did not find an answer in this policy's wording."
            rows.append({"source_type": s["source_type"], "source_id": s["source_id"], "title": s["title"],
                         "answer": answer.strip(), "quoted_text": quote, "page": page if s["paged"] else None})
        return {"answer": data["answer"].strip(), "rows": rows, "source": "llm"}
    rows = []
    for s in sources:
        fb = dt.fallback_answer(s["chunks"], body.question)
        answer = fb["answer"] if s["paged"] or not fb["quoted_text"] \
            else f"The most relevant passage in this plan's wording: \"{fb['quoted_text']}\""   # plans have no pages
        rows.append({"source_type": s["source_type"], "source_id": s["source_id"], "title": s["title"],
                     "answer": answer, "quoted_text": fb["quoted_text"],
                     "page": fb["page"] if s["paged"] else None})
    return {"answer": "The AI is unavailable right now, so here is the most relevant passage from each policy.",
            "rows": rows, "source": "fallback"}
