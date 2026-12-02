"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DocIcon } from "@/components/docs/icons";
import type { DocJob, DocSample } from "@/components/docs/types";
import { ErrorState, InlineError, PageTitle, Skeleton, Spinner, btn, input, label } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { lakhs } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Plan } from "@/lib/types";
import CompareResultView from "./CompareResult";
import type { CompareResult, SampleJob } from "./types";

const MAX = 4;
const POLL_MS = 2000;
const MAX_POLLS = 60; // ~2 minutes; indexing normally takes 5–15 s
const SUGGESTIONS = [
  "What is the waiting period for pre-existing diseases?",
  "Is there a room rent limit?",
  "Is maternity covered?",
  "What is the free look period?",
  "Are there co-payments?",
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const chip = (on: boolean) =>
  `flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
    on ? "border-primary bg-ai ring-1 ring-primary" : "border-line bg-white hover:border-primary hover:shadow-md"
  }`;

/** /compare: pick 2–4 plans or sample policy PDFs and ask one question across them (?plans=1,2 preselects plans). */
export default function CompareApp() {
  const params = useSearchParams();
  const plans = useApi<Plan[]>("/catalog/plans");
  const samples = useApi<DocSample[]>("/ai/docs/samples");
  const [planIds, setPlanIds] = useState<number[]>(() =>
    [...new Set((params.get("plans") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX),
  );
  const [sampleIds, setSampleIds] = useState<string[]>([]);
  const [jobs, setJobs] = useState<Record<string, SampleJob>>({});
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  // Ignore ?plans= ids that aren't in the catalog once it has loaded.
  const pickedPlans = plans.data ? planIds.filter((id) => plans.data!.some((p) => p.id === id)) : planIds;
  const count = pickedPlans.length + sampleIds.length;
  const full = count >= MAX;
  const indexing = sampleIds.some((id) => !jobs[id]?.indexed);
  const canCompare = count >= 2 && !indexing && !busy;

  const setJob = (id: string, patch: Partial<SampleJob>) =>
    setJobs((j) => ({ ...j, [id]: { ...(j[id] ?? { jobId: null, indexed: false, error: null }), ...patch } }));

  /** Starts a sample's job and polls until it is searchable. Keeps polling if deselected so re-picking is instant. */
  async function track(id: string) {
    setJob(id, { jobId: null, indexed: false, error: null });
    try {
      const { job_id } = await api<{ job_id: string }>(`/ai/docs/samples/${encodeURIComponent(id)}`, { method: "POST" });
      setJob(id, { jobId: job_id });
      let failures = 0;
      for (let i = 0; i < MAX_POLLS && live.current; i++) {
        try {
          const j = await api<DocJob>(`/ai/docs/${encodeURIComponent(job_id)}`);
          failures = 0;
          if (j.indexed) return setJob(id, { indexed: true });
          if (j.status === "failed") throw new ApiError(500, "failed", j.error ?? "We couldn't read this document.");
        } catch (e) {
          const hard = e instanceof ApiError && ((e.status >= 400 && e.status < 500) || e.code === "failed");
          if (hard || ++failures >= 3) throw e;
        }
        await sleep(POLL_MS);
      }
      if (live.current) throw new ApiError(504, "timeout", "Indexing is taking longer than expected. Remove it and try again.");
    } catch (e) {
      if (live.current) setJob(id, { error: e });
    }
  }

  function togglePlan(id: number) {
    setPlanIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  function toggleSample(id: string) {
    if (sampleIds.includes(id)) return setSampleIds((ids) => ids.filter((x) => x !== id));
    setSampleIds((ids) => [...ids, id]);
    const j = jobs[id];
    if (!j || j.error) track(id);
  }

  async function compare(q: string) {
    const text = q.trim();
    if (!text || !canCompare) return;
    setBusy(true);
    setError(null);
    try {
      const doc_ids = sampleIds.map((id) => jobs[id].jobId!);
      setResult(await api<CompareResult>("/ai/compare", { body: { question: text, plan_ids: pickedPlans, doc_ids } }));
    } catch (e) {
      setResult(null);
      setError(
        e instanceof ApiError && e.status === 409
          ? new Error("One of the documents is still being indexed. Please try again in a few seconds.")
          : e,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageTitle
        title="Compare policies"
        subtitle="Pick 2 to 4 plans or policy wordings, ask one question, and see each answer side by side with the clause it came from."
      />

      <section aria-labelledby="pick-title" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="pick-title" className="text-lg font-bold text-ink">1. Choose what to compare</h2>
          <p aria-live="polite" className={`text-sm font-semibold ${count >= 2 ? "text-primary" : "text-muted"}`}>
            {count} of {MAX} selected{count < 2 && " · pick at least 2"}
          </p>
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-muted">Plans</h3>
          {plans.error !== null ? (
            <ErrorState error={plans.error} onRetry={plans.reload} />
          ) : !plans.data ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {plans.data.map((p) => {
                const on = pickedPlans.includes(p.id);
                return (
                  <li key={p.id}>
                    <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => togglePlan(p.id)} className={chip(on)}>
                      <Tick on={on} />
                      <span className="min-w-0">
                        <span className="block text-xs text-muted">{p.insurer_name}</span>
                        <span className="block font-semibold text-ink">{p.name}</span>
                        <span className="block text-xs text-muted">Sum insured {lakhs(p.sum_insured)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-sm font-semibold text-muted">Real policy wordings (PDF)</h3>
          {samples.error !== null ? (
            <ErrorState error={samples.error} onRetry={samples.reload} />
          ) : !samples.data ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {samples.data.map((s) => {
                const on = sampleIds.includes(s.id);
                const j = jobs[s.id];
                return (
                  <li key={s.id}>
                    <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => toggleSample(s.id)} className={chip(on)}>
                      <Tick on={on} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs text-muted">{s.insurer}</span>
                        <span className="block truncate font-semibold text-ink" title={s.title}>{s.title}</span>
                        <span className="flex items-center gap-1 text-xs text-muted">
                          <DocIcon name="file" className="h-3 w-3" /> {s.pages} pages
                        </span>
                        {on && (
                          <span className="mt-1 block text-xs" aria-live="polite">
                            {j?.error ? (
                              <span className="text-danger">Couldn&apos;t index. Deselect and pick again to retry.</span>
                            ) : j?.indexed ? (
                              <span className="font-semibold text-success">Ready</span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-primary-hover">
                                <Spinner className="h-3 w-3" /> Indexing…
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="ask-title" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="ask-title" className="text-lg font-bold text-ink">2. Ask a question</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setQuestion(s);
                compare(s);
              }}
              disabled={busy}
              className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:border-primary hover:bg-ai hover:text-primary-hover disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            compare(question);
          }}
          className="mt-4"
        >
          <label htmlFor="compare-question" className={label}>Your question</label>
          <div className="flex gap-2">
            <input
              id="compare-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. Is there a room rent limit?"
              maxLength={500}
              className={input}
            />
            <button type="submit" className={`${btn} shrink-0`} disabled={!canCompare || !question.trim()}>
              {busy ? <Spinner className="h-4 w-4" /> : <DocIcon name="send" className="h-4 w-4" />}
              Compare
            </button>
          </div>
          {count >= 2 && indexing && (
            <p className="mt-2 text-xs text-muted">Compare unlocks once the selected documents have finished indexing.</p>
          )}
        </form>
      </section>

      <div aria-live="polite" aria-busy={busy}>
        {busy ? (
          <CompareSkeleton n={count} />
        ) : error !== null ? (
          <InlineError error={error} />
        ) : result ? (
          <CompareResultView result={result} />
        ) : null}
      </div>
    </div>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on ? "border-primary bg-primary text-white" : "border-line bg-white"}`}
    >
      {on && <DocIcon name="check" className="h-3.5 w-3.5" />}
    </span>
  );
}

function CompareSkeleton({ n }: { n: number }) {
  return (
    <div className="space-y-4" role="status">
      <div className="rounded-2xl border border-line bg-white p-5">
        <p className="flex w-fit gap-1 rounded-2xl bg-bg px-4 py-3" aria-hidden>
          {[0, 150, 300].map((d) => (
            <span key={d} className="typing-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
          ))}
        </p>
        <span className="sr-only">Reading the policies… this can take up to 20 seconds.</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: Math.max(n, 2) }, (_, i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
      </div>
    </div>
  );
}
