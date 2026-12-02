"""Retrieval eval: does the top-k contain a chunk that answers the question? No LLM tokens used.
Indexes the bundled sample PDFs under temporary source ids, then compares the old in-memory BM25 with the
index's keyword, vector and hybrid modes. Run inside the container:
    docker compose exec ai-service python eval/run_eval.py
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pypdf import PdfReader  # noqa: E402

import docs  # noqa: E402
import docs_text as dt  # noqa: E402
import rag  # noqa: E402
from sqlalchemy import text  # noqa: E402

K = 8
GOLDEN = json.loads((Path(__file__).parent / "golden.json").read_text(encoding="utf-8"))
# bm25: the old in-memory path. keyword/vector/db_hybrid: rag.search modes (db_hybrid serves cross-source search).
# hybrid: rag.rank_chunks, what doc Q&A and compare use.
MODES = ("bm25", "keyword", "vector", "db_hybrid", "hybrid")


def main() -> None:
    rag.ready = True   # this is a separate process; the service has already created the schema
    totals = {m: 0 for m in MODES}
    cases = 0
    misses = []
    for sample in docs.SAMPLES:
        pages = dt.strip_running_lines([p.extract_text() or "" for p in
                                        PdfReader(docs.SAMPLES_DIR / f"{sample['id']}.pdf").pages])
        chs = dt.chunks(pages)
        sid = f"eval-{sample['id']}"
        rag.index("doc", sid, sample["title"], chs)
        for g in GOLDEN:
            hit = lambda c: re.search(g["match"], c["text"], re.I | re.S)   # noqa: E731
            if not any(hit(c) for c in chs):
                continue   # this document doesn't contain the answer; not a fair case
            cases += 1
            ranked = {"bm25": [c for _, c in dt.bm25(chs, g["q"])][:K],
                      "hybrid": [chs[i] for i in rag.rank_chunks(chs, g["q"], sid) or []][:K]}
            for mode in ("keyword", "vector", "db_hybrid"):
                hits = rag.search(g["q"], [sid], k=K, mode=mode.removeprefix("db_")) or []
                ranked[mode] = [chs[h["chunk_no"]] for h in hits]
            for mode in MODES:
                ok = any(hit(c) for c in ranked[mode])
                totals[mode] += ok
                if mode == "hybrid" and not ok:
                    misses.append(f"{sample['id']}: {g['q']}")
        with rag.engine.begin() as conn:
            conn.execute(text("DELETE FROM chunks WHERE source_id = :s"), {"s": sid})
    print(f"{cases} cases (questions x documents that contain an answer), hit@{K}:")
    for mode in MODES:
        print(f"  {mode:8} {totals[mode]:3}/{cases}  {100 * totals[mode] / cases:5.1f}%")
    for m in misses:
        print("  hybrid miss:", m)
    if totals["hybrid"] < totals["bm25"]:
        sys.exit("FAIL: hybrid retrieval is worse than the old BM25 path")


if __name__ == "__main__":
    main()
