"""Pure text helpers for the document summariser: PDF extraction, chunking, heading detection,
keyword topic scoring, BM25 retrieval and the extractive (no-LLM) fallback."""
import math
import re
from collections import Counter

from fallback import STOPWORDS

WORDS_PER_CHUNK = 120


def tokens(text: str) -> int:
    """Rough, slightly pessimistic token count (English legal text is ~4 characters per token)."""
    return int(len(text) / 3.6) + 1


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


# ---------- extraction ----------

def _norm_line(line: str) -> str:
    return re.sub(r"\d+", "#", line.strip().lower())


def strip_running_lines(pages: list[str]) -> list[str]:
    """Drop headers/footers: lines (digits ignored) that repeat on at least 40% of pages."""
    if len(pages) < 5:
        return pages
    counts = Counter()
    for p in pages:
        counts.update({_norm_line(l) for l in p.splitlines() if l.strip()})
    limit = max(3, int(len(pages) * 0.4))
    running = {l for l, n in counts.items() if n >= limit and len(l) < 200}
    running |= {"#", "page # of #", "# | page"}
    return ["\n".join(l for l in p.splitlines() if l.strip() and _norm_line(l) not in running) for p in pages]


# ---------- chunks ----------

def chunks(pages: list[str], size: int = WORDS_PER_CHUNK) -> list[dict]:
    """~size-word chunks that never cross a page boundary: [{page, text}] (page is 1-based)."""
    out = []
    for i, p in enumerate(pages):
        words = clean(p).split()
        for s in range(0, len(words), size):
            piece = words[s:s + size]
            if s and len(piece) < size // 3 and out and out[-1]["page"] == i + 1:
                out[-1]["text"] += " " + " ".join(piece)   # fold a tiny tail into the previous chunk
            elif piece:
                out.append({"page": i + 1, "text": " ".join(piece)})
    return out


def terms(text: str) -> list[str]:
    return [w.rstrip("s") for w in re.findall(r"[a-z0-9][a-z0-9-]*", text.lower())
            if w not in STOPWORDS and len(w) > 1]


def sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.;:!?])\s+(?=[A-Z(\"“])", clean(text))
    return [p.strip() for p in parts if 6 <= len(p.split()) <= 70]


# ---------- topics ----------

TOPICS = {
    "coverage": ["cover", "covered", "benefit", "hospitalisation", "hospitalization", "in-patient", "day care",
                 "pre-hospitalisation", "post-hospitalisation", "ambulance", "ayush", "domiciliary", "organ donor",
                 "we will pay", "shall indemnify", "medical expenses", "restore", "modern treatment"],
    "exclusions": ["exclusion", "excluded", "not covered", "shall not be liable", "not be payable", "not payable",
                   "we will not pay", "cosmetic", "war", "self-inflicted", "alcohol", "experimental", "obesity"],
    "waiting_periods": ["waiting period", "pre-existing", "months of continuous coverage", "first 30 days",
                        "specified disease", "initial waiting", "36 months", "24 months", "48 months",
                        "moratorium", "continuous coverage"],
    "costs_and_limits": ["co-payment", "co-pay", "copay", "room rent", "sub-limit", "sublimit", "deductible",
                         "capping", "proportionate", "limit", "per day", "% of sum insured", "maximum of", "up to"],
    "claim_process": ["claim", "cashless", "reimbursement", "pre-authorization", "pre-authorisation", "tpa",
                      "intimation", "documents", "network hospital", "within 30 days", "notify", "settlement"],
    "policy_terms": ["sum insured", "renewal", "renew", "no claim bonus", "cumulative bonus", "free look",
                     "portability", "migration", "grace period", "cancellation", "premium", "policy period",
                     "loyalty", "reset", "recharge"],
}
TOPIC_PATTERNS = {t: [re.compile(r"\b" + re.escape(k).replace(r"\ ", r"\s+")) for k in kws]
                  for t, kws in TOPICS.items()}


def topic_score(text: str, topic: str) -> float:
    low = text.lower()
    hits = sum(len(p.findall(low)) for p in TOPIC_PATTERNS[topic])
    distinct = sum(1 for p in TOPIC_PATTERNS[topic] if p.search(low))
    return distinct * 2 + min(hits, 12) * 0.5


# One retrieval question per summary field, for the RAG index (rag.rank_chunks).
TOPIC_QUERIES = {
    "coverage": "What hospitalisation and treatment expenses does the policy pay for: in-patient, day care, "
                "pre and post hospitalisation, ambulance, AYUSH, home treatment?",
    "exclusions": "What is excluded and not paid for under this policy?",
    "waiting_periods": "Waiting periods: first 30 days, pre-existing diseases, specified diseases and procedures",
    "costs_and_limits": "Co-payment, deductible, room rent limit, sub-limits and maximum amounts payable",
    "claim_process": "How to make a claim: cashless and reimbursement, documents needed, time limits to notify",
    "policy_terms": "Sum insured options, renewal, no claim bonus, free look period, grace period, portability, "
                    "cancellation and refund",
}


def select_passages(chs: list[dict], budget_tokens: int = 4200,
                    ranked_ids: dict[str, list[int]] | None = None) -> list[dict]:
    """Best chunks per topic, round-robin, within a token budget; returned in page order. Topic rankings come
    from the RAG index when given (ranked_ids: topic -> chunk indexes), else from keyword topic scores."""
    if ranked_ids:
        ranked = {t: [chs[i] for i in ids[:12] if 0 <= i < len(chs)] for t, ids in ranked_ids.items()}
    else:
        ranked = {t: sorted((c for c in chs if topic_score(c["text"], t) >= 4),
                            key=lambda c: -topic_score(c["text"], t)) for t in TOPICS}
    picked, used = [], 0
    if chs:  # the opening chunk usually names the product and insurer
        picked.append(chs[0])
        used += tokens(chs[0]["text"])
    progress = True
    while progress:
        progress = False
        for t in ranked:
            while ranked[t] and ranked[t][0] in picked:
                ranked[t].pop(0)
            if ranked[t]:
                c = ranked[t].pop(0)
                cost = tokens(c["text"]) + 4
                if used + cost <= budget_tokens:
                    picked.append(c)
                    used += cost
                    progress = True
    return sorted(picked, key=lambda c: chs.index(c))


def passages_text(picked: list[dict]) -> str:
    return "\n\n".join(f"[p. {c['page']}] {c['text']}" for c in picked)


# ---------- sections ----------

HEAD_KEYWORDS = re.compile(
    r"definition|benefit|cover|exclusion|waiting|term|condition|claim|grievance|renewal|sum insured|preamble|"
    r"premium|cancel|portab|schedule|add-on|optional|contact|annexure|list|moratorium|free look|ombudsman|"
    r"operative|clause|discount|bonus|eligib|disclosure|procedure|redressal|general|special|introduction|"
    r"scope|basis|features|plan|options|table|appendix|payment|limit|deductible|co-pay|restor|reset|"
    r"wellness|maternity|in-patient|hospitali[sz]ation|interpretation|policy", re.I)
SECTION_RE = re.compile(r"^(?:section|part)\s+([A-Z]|[IVX]+|\d{1,2})\b[\s.:\-–)]*(.{0,70})$", re.I)
NUM_RE = re.compile(r"^(\d{1,2})\.\s+([A-Z][A-Za-z ,&/()'’:\-]{2,60}?)[\s.:]*$")
SUBNUM_RE = re.compile(r"^(\d{1,2})\.(\d{1,2})\.?\s+([A-Z][A-Za-z ,&/()'’:\-]{2,60}?)[\s.:]*$")
TOC_TAIL = re.compile(r"(\.{3,}|\s\d{1,3})\s*$")


def _title(s: str) -> str:
    s = clean(s).strip(" .:-–")
    return s.title() if s.isupper() else s


def _heading_like(title: str) -> bool:
    words = title.split()
    return 1 <= len(words) <= 8 and not title.rstrip().endswith((",", " and", " of", " the", " or", " to"))


def detect_headings(pages: list[str]) -> list[dict]:
    """Candidate headings [{level, page, title, order}] — level 1 Section/Part, 2 top-level numbered,
    3 sub-numbered, 4 ALL-CAPS."""
    lines = [(i + 1, l.strip()) for i, p in enumerate(pages) for l in p.splitlines() if l.strip()]
    cands = []
    for order, (page, line) in enumerate(lines):
        if len(line) > 80 or TOC_TAIL.search(line):
            continue
        m = SECTION_RE.match(line)
        if m and _heading_like(m.group(2) or "x") and not re.match(r"^(section|part)\s+\w+\s*\(", line, re.I):
            cands.append({"level": 1, "page": page, "title": _title(line), "order": order})
            continue
        m = NUM_RE.match(line)
        if m and _heading_like(m.group(2)):
            cands.append({"level": 2, "page": page, "title": _title(m.group(2)), "order": order,
                          "n": int(m.group(1)), "kw": bool(HEAD_KEYWORDS.search(m.group(2)))})
            continue
        m = SUBNUM_RE.match(line)
        if m and _heading_like(m.group(3)) and HEAD_KEYWORDS.search(m.group(3)):
            cands.append({"level": 3, "page": page, "title": _title(m.group(3)), "order": order,
                          "n": int(m.group(1)), "m": int(m.group(2))})
            continue
        letters = re.sub(r"[^A-Za-z]", "", line)
        if (line.isupper() and len(letters) >= 6 and 2 <= len(line.split()) <= 7 and not re.search(r"\d", line)
                and HEAD_KEYWORDS.search(line)):
            cands.append({"level": 4, "page": page, "title": _title(line), "order": order})
    return _chain_numbers(cands)


def _head_score(c: dict) -> float:
    words = [w for w in c["title"].split() if len(w) > 3]
    caps = sum(w[0].isupper() for w in words) / len(words) if words else 1
    return 2 * c["kw"] + 2 * caps - 0.15 * len(c["title"].split())


def _chain_numbers(cands: list[dict]) -> list[dict]:
    """Keep only numbered headings that form the document's main 1, 2, 3... sequence (lists inside clauses
    reuse the same numbers, so for each number pick the most heading-like candidate after the previous one),
    plus N.M sub-headings that sit inside their parent and increase."""
    nums = [c for c in cands if c["level"] == 2]
    chain, after, n = [], -1, 1
    while True:
        options = [c for c in nums if c["n"] == n and c["order"] > after]
        if not options:
            options = [c for c in nums if c["n"] == n + 1 and c["order"] > after and c["kw"]]
            if not options or not chain:
                break
            n += 1
        best = max(options, key=lambda c: (_head_score(c), -c["order"]))
        if not best["kw"] and _head_score(best) < 1.5:
            break
        chain.append(best)
        after, n = best["order"], n + 1
    bounds = {c["n"]: (c["order"], nxt["order"] if nxt else 10 ** 9)
              for c, nxt in zip(chain, chain[1:] + [None])}
    subs, last = [], (0, 0)
    for c in cands:
        if c["level"] == 3 and c["n"] in bounds and bounds[c["n"]][0] < c["order"] < bounds[c["n"]][1]                 and (c["n"], c["m"]) > last:
            subs.append(c)
            last = (c["n"], c["m"])
    keep = [c for c in cands if c["level"] in (1, 4)] + chain + subs
    return sorted(keep, key=lambda c: c["order"])


def build_sections(pages: list[str], lo: int = 8, hi: int = 15) -> list[dict]:
    """[{title, start_page, end_page, text}] — about lo..hi sections covering the whole document."""
    cands = detect_headings(pages)
    chosen: list[dict] = []
    for level in (1, 2, 3, 4):
        if level == 4 and len(chosen) >= 3:   # ALL-CAPS lines are noisy: only when nothing better exists
            break
        chosen = sorted(chosen + [c for c in cands if c["level"] == level], key=lambda c: c["order"])
        if len(chosen) >= lo:
            break
    lines = [(i + 1, l) for i, p in enumerate(pages) for l in p.splitlines() if l.strip()]
    if len(chosen) < 3:
        return _page_sections(pages, hi)
    sections = []
    starts = [c["order"] for c in chosen]
    if starts[0] > 0:
        intro = [l for _, l in lines[:starts[0]]]
        sections.append({"title": "Introduction", "level": 9, "start_page": 1, "end_page": chosen[0]["page"],
                         "text": "\n".join(intro)})
    for k, c in enumerate(chosen):
        end = starts[k + 1] if k + 1 < len(starts) else len(lines)
        body = lines[c["order"]:end]
        sections.append({"title": c["title"], "level": c["level"], "start_page": c["page"],
                         "end_page": body[-1][0] if body else c["page"], "text": "\n".join(l for _, l in body)})

    def size(sec):
        return len(sec["text"].split())

    def merge(i):
        a, b = sections[i], sections[i + 1]
        # keep the more general heading (lower level); on a tie, the one with more text
        keep = a if (a["level"], -size(a)) <= (b["level"], -size(b)) else b
        sections[i:i + 2] = [{"title": keep["title"], "level": keep["level"], "start_page": a["start_page"],
                              "end_page": b["end_page"], "text": a["text"] + "\n" + b["text"]}]

    # fold tiny sections (TOC entries, one-paragraph headings) into a neighbour, then cap the count
    while len(sections) > 3:
        tiny = [i for i, sec in enumerate(sections) if size(sec) < 150]
        if not tiny:
            break
        i = tiny[0]   # a tiny section is usually a parent heading followed by its first sub-heading: merge forward
        merge(i - 1 if i == len(sections) - 1 else i)
    while len(sections) > hi:
        sizes = [size(sections[i]) + size(sections[i + 1]) for i in range(len(sections) - 1)]
        merge(sizes.index(min(sizes)))
    for sec in sections:
        sec.pop("level", None)
    # dedupe repeated titles (e.g. "Exclusions" twice) by adding the page
    seen = Counter(s["title"] for s in sections)
    for s in sections:
        if seen[s["title"]] > 1:
            s["title"] = f"{s['title']} (p. {s['start_page']})"
    return sections


def _page_sections(pages: list[str], hi: int) -> list[dict]:
    per = max(1, math.ceil(len(pages) / min(hi, max(1, len(pages) // 3 or 1))))
    out = []
    for s in range(0, len(pages), per):
        e = min(len(pages), s + per)
        out.append({"title": f"Pages {s + 1}–{e}" if e > s + 1 else f"Page {s + 1}",
                    "start_page": s + 1, "end_page": e, "text": "\n".join(pages[s:e])})
    return out


def page_range(s: dict) -> str:
    return str(s["start_page"]) if s["start_page"] == s["end_page"] else f"{s['start_page']}–{s['end_page']}"


def section_excerpt(section: dict, budget_tokens: int = 1500) -> str:
    """The start of the section (where the main clause usually is), within budget."""
    text = clean(section["text"])
    return text[:budget_tokens * 4]


# ---------- retrieval ----------

def bm25(chs: list[dict], query: str, k1: float = 1.4, b: float = 0.75) -> list[tuple[float, dict]]:
    q = set(terms(query))
    if not q or not chs:
        return []
    docs = [Counter(terms(c["text"])) for c in chs]
    avg = sum(sum(d.values()) for d in docs) / len(docs)
    df = Counter(t for d in docs for t in q if t in d)
    n = len(docs)
    scored = []
    for c, d in zip(chs, docs):
        length = sum(d.values()) or 1
        s = 0.0
        for t in q:
            if t in d:
                idf = math.log(1 + (n - df[t] + 0.5) / (df[t] + 0.5))
                s += idf * d[t] * (k1 + 1) / (d[t] + k1 * (1 - b + b * length / avg))
        if s > 0:
            scored.append((s, c))
    return sorted(scored, key=lambda x: -x[0])


def retrieve(chs: list[dict], query: str, budget_tokens: int = 2500, order: list[int] | None = None) -> list[dict]:
    """Top chunks within budget: BM25 ranking, or `order` (chunk indexes, best first, e.g. from the RAG index).
    The two best hits also bring the chunk just before them, because list items (e.g. "4. Cataract") often
    only make sense with the clause that introduces the list."""
    out, used = [], 0
    ranked = [chs[i] for i in order if 0 <= i < len(chs)] if order else [c for _, c in bm25(chs, query)]
    for rank, c in enumerate(ranked):
        i = chs.index(c)
        group = ([chs[i - 1]] if rank < 2 and i > 0 else []) + [c]
        for g in group:
            if g in out:
                continue
            cost = tokens(g["text"]) + 4
            if used + cost > budget_tokens:
                return out
            out.append(g)
            used += cost
    return out


def find_quote(quote, chs: list[dict]) -> tuple[str | None, int | None]:
    """(quote, page) if the quote really occurs in the document (whitespace-insensitive), else (None, None)."""
    if not isinstance(quote, str):
        return None, None
    q = clean(quote).strip('"\'“”‘’ ')
    if len(q) < 8:
        return None, None
    nq = _norm(q)
    # the quote may straddle two chunks on the same page
    pairs = [(c["text"], c["page"]) for c in chs] + \
            [(a["text"] + " " + b["text"], a["page"]) for a, b in zip(chs, chs[1:]) if a["page"] == b["page"]]
    for text, page in pairs:
        i = _norm(text).find(nq)
        if i >= 0:
            return text[i:i + len(q)], page   # the document's own characters, not the model's
    return None, None


# LLMs write typographic hyphens and quotes ("pre‑existing") where PDFs have plain ones. 1:1 character mapping,
# so positions in the normalised text are positions in the original.
_PUNCT = str.maketrans({"‐": "-", "‑": "-", "‒": "-", "–": "-", "—": "-", "−": "-",
                        "‘": "'", "’": "'", "“": '"', "”": '"', " ": " "})


def _norm(s: str) -> str:
    return s.translate(_PUNCT).lower()


# ---------- extractive fallback ----------

def _best_sentences(chs: list[dict], topic: str, n: int, used: set) -> list[str]:
    scored = []
    for c in chs:
        for s in sentences(c["text"]):
            sc = topic_score(s, topic)
            if sc >= 2.5 and s not in used:
                scored.append((sc - len(s) / 400, s))
    out = []
    for _, s in sorted(scored, key=lambda x: -x[0]):
        key = s[:60].lower()
        if any(key == o[:60].lower() for o in out):
            continue
        out.append(s if len(s) <= 260 else s[:257].rsplit(" ", 1)[0] + "…")
        used.add(s)
        if len(out) == n:
            break
    return out


def _fact(text: str, pattern: str) -> str | None:
    m = re.search(pattern, text, re.I)
    return clean(m.group(1)) if m else None


def fallback_summary(title: str, pages: list[str], chs: list[dict]) -> dict:
    full = clean(" ".join(pages))
    used: set = set()
    facts = []
    for label, pat in [
        ("Pre-existing disease waiting period",
         r"pre-existing diseases?[^.]{0,200}?(\d{1,2}\s*(?:\(\w+\)\s*)?(?:months|years))"),
        ("Initial waiting period", r"(\d{2}\s*(?:\(\w+\)\s*)?days)\s+(?:from|of)\s+the\s+(?:first\s+)?policy"),
        ("Specified disease waiting period",
         r"specified (?:diseases?|procedures?)[^.]{0,200}?(\d{1,2}\s*(?:\(\w+\)\s*)?(?:months|years))"),
        ("Free look period", r"free look period of\s+(\d{1,2}\s*(?:\(\w+\)\s*)?days)"),
        ("Grace period", r"grace period of\s+(\d{1,2}\s*(?:\(\w+\)\s*)?days)"),
    ]:
        v = _fact(full, pat)
        if v:
            facts.append({"label": label, "value": v})
    facts.insert(0, {"label": "Length", "value": f"{len(pages)} pages"})
    first = sentences(chs[0]["text"])[:2] if chs else []
    overview = (f"{title}: an automatic, extract-based summary (the AI writer is unavailable right now). "
                + " ".join(first))[:600]
    return {
        "overview": overview,
        "key_facts": facts[:8],
        "coverage": _best_sentences(chs, "coverage", 5, used),
        "exclusions": _best_sentences(chs, "exclusions", 5, used),
        "waiting_periods": _best_sentences(chs, "waiting_periods", 4, used),
        "costs_and_limits": _best_sentences(chs, "costs_and_limits", 4, used),
        "claim_process": _best_sentences(chs, "claim_process", 4, used),
        "watch_outs": _best_sentences(chs, "policy_terms", 3, used),
        "source": "fallback",
    }


def fallback_section_summary(section: dict) -> str:
    sents = sentences(section["text"])
    if not sents:
        words = clean(section["text"]).split()
        return " ".join(words[:45]) + ("…" if len(words) > 45 else "")
    out = " ".join(sents[:2])
    return out if len(out) <= 400 else out[:397].rsplit(" ", 1)[0] + "…"


def fallback_answer(chs: list[dict], question: str) -> dict:
    ranked = bm25(chs, question)
    if not ranked:
        return {"answer": "I couldn't find anything about that in this document. Please check with the insurer.",
                "quoted_text": None, "page": None, "source": "fallback"}
    best = ranked[0][1]
    q = set(terms(question))
    sents = sentences(best["text"]) or [best["text"]]
    quote = max(sents, key=lambda s: len(q & set(terms(s))))
    return {"answer": f"The most relevant passage I found is on page {best['page']}: \"{quote}\"",
            "quoted_text": quote, "page": best["page"], "source": "fallback"}
