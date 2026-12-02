"use client";
import { useEffect, useState } from "react";
import { ErrorState, InlineError, Skeleton, Spinner, btn, btnGhost } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import AskDocument from "./AskDocument";
import SectionsOutline from "./SectionsOutline";
import SummaryView, { SummarySkeleton } from "./SummaryView";
import { DocIcon } from "./icons";
import type { DocJob, DocStatus, DocSummary } from "./types";

const POLL_MS = 1500;
const STAGES = ["Extracting text", "Quick summary", "Section summaries", "Done"];
const STAGE_OF: Record<DocStatus, number> = { queued: 0, extracting: 0, summarising: 1, sections: 2, done: 4, failed: -1 };
const WPM = 200;

interface Props {
  jobId: string;
  onReset: () => void;
  /** Re-submits the same document; absent when we no longer have it (e.g. after a refresh). */
  onRetry?: () => void;
  retrying: boolean;
  retryError: unknown;
}

function summaryWords(s: DocSummary) {
  const all = [s.overview, ...s.key_facts.flatMap((f) => [f.label, f.value]), ...s.coverage, ...s.exclusions, ...s.waiting_periods, ...s.costs_and_limits, ...s.claim_process, ...s.watch_outs];
  return all.join(" ").split(/\s+/).filter(Boolean).length;
}

/** Polls a summariser job and renders progress, summary, sections and Q&A. Mount with key={jobId}. */
export default function JobView({ jobId, onReset, onRetry, retrying, retryError }: Props) {
  const [job, setJob] = useState<DocJob | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const tick = async () => {
      try {
        const j = await api<DocJob>(`/ai/docs/${encodeURIComponent(jobId)}`);
        if (!live) return;
        failures = 0;
        setJob(j);
        setError(null);
        if (j.status === "done" || j.status === "failed") return;
      } catch (e) {
        if (!live) return;
        failures += 1;
        // Tolerate brief blips while polling; give up on hard errors or repeated failures.
        const hard = e instanceof ApiError && e.status >= 400 && e.status < 500;
        if (hard || failures >= 3) {
          setError(e);
          return;
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    tick();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [jobId, attempt]);

  const anotherBtn = (
    <button type="button" onClick={onReset} className={btnGhost}>
      <DocIcon name="plus" className="h-4 w-4" /> Summarise another document
    </button>
  );

  if (error !== null && !job) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-xl space-y-4">
        {missing ? (
          <div role="alert" className="rounded-2xl border border-line bg-white p-6">
            <p className="font-semibold text-ink">This summary is no longer available</p>
            <p className="mt-1 text-sm text-muted">Documents and their summaries are deleted after 24 hours. Upload the document again to get a fresh summary.</p>
          </div>
        ) : (
          <ErrorState
            error={error}
            onRetry={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}
          />
        )}
        {anotherBtn}
      </div>
    );
  }

  if (!job) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading document">
        <Skeleton className="h-36 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  const failed = job.status === "failed";
  const done = job.status === "done";
  const stage = STAGE_OF[job.status];
  const readMin = Math.max(1, Math.round(job.words / WPM));
  const summaryMin = job.summary ? Math.max(1, Math.round(summaryWords(job.summary) / WPM)) : 2;
  const progress = Math.max(0, Math.min(100, done ? 100 : job.progress));

  return (
    <div className="space-y-6">
      <section aria-labelledby="doc-title" className="animate-fade-up rounded-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ai text-primary">
              <DocIcon name="file" className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 id="doc-title" className="break-words text-xl font-bold tracking-tight text-ink sm:text-2xl">
                {job.title || "Your policy document"}
              </h1>
              {job.pages > 0 ? (
                <p className="mt-1 text-sm text-muted">
                  ~{job.pages} pages · {job.words.toLocaleString("en-IN")} words
                  <span className="mt-1 block font-medium text-primary-hover sm:ml-2 sm:mt-0 sm:inline">
                    {readMin} min read <span aria-hidden>→</span>
                    <span className="sr-only">condensed to a</span> {summaryMin} min summary
                  </span>
                </p>
              ) : (
                <Skeleton className="mt-2 h-4 w-56" />
              )}
            </div>
          </div>
          <div className="shrink-0">{anotherBtn}</div>
        </div>

        {!failed && (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-3 text-sm">
              <p aria-live="polite" className="flex min-w-0 items-center gap-2 font-medium text-ink">
                {done ? (
                  <DocIcon name="check" className="h-4 w-4 text-success" />
                ) : (
                  <Spinner className="h-4 w-4 text-primary" />
                )}
                <span className="truncate">{done ? "Summary complete" : job.step || "Working…"}</span>
              </p>
              <span className="shrink-0 tabular-nums text-muted">{progress}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Summarising document"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-2 h-2 overflow-hidden rounded-full bg-line/60"
            >
              <div className={`h-full rounded-full transition-[width] duration-700 ${done ? "bg-success" : "bg-primary"}`} style={{ width: `${progress}%` }} />
            </div>
            <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STAGES.map((label, i) => {
                const complete = i < stage || (done && i === STAGES.length - 1);
                const active = i === stage;
                return (
                  <li
                    key={label}
                    aria-current={active ? "step" : undefined}
                    className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium sm:text-sm ${
                      complete ? "bg-success-bg text-success" : active ? "bg-ai text-primary-hover" : "bg-bg text-muted"
                    }`}
                  >
                    {complete ? (
                      <DocIcon name="check" className="h-4 w-4" />
                    ) : active ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <span aria-hidden className="h-2 w-2 rounded-full bg-line" />
                    )}
                    <span>{label}</span>
                    <span className="sr-only">{complete ? "(complete)" : active ? "(in progress)" : "(pending)"}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </section>

      {failed ? (
        <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-line bg-white p-6">
          <div className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-danger-bg text-danger">
              <DocIcon name="alert" className="h-5 w-5" />
            </span>
            <div>
              <p className="font-semibold text-ink">We couldn&rsquo;t summarise this document</p>
              <p className="mt-1 text-sm text-muted">{job.error || "Something went wrong while processing the file."}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            {onRetry && (
              <button type="button" onClick={onRetry} disabled={retrying} className={btn}>
                {retrying ? <Spinner className="h-4 w-4" /> : <DocIcon name="refresh" className="h-4 w-4" />} Try again
              </button>
            )}
            {anotherBtn}
          </div>
          {retryError !== null && (
            <div className="mt-3">
              <InlineError error={retryError} />
            </div>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-6">
            {job.summary ? <SummaryView summary={job.summary} /> : <SummarySkeleton />}
            <AskDocument jobId={job.job_id || jobId} ready={stage >= 1} />
          </div>
          <div className="min-w-0 lg:sticky lg:top-24">
            <SectionsOutline sections={job.sections ?? []} extracting={!done} />
          </div>
        </div>
      )}
      {error !== null && job && !failed && (
        <div className="flex flex-wrap items-center gap-3">
          <InlineError error={error} />
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Resume updates
          </button>
        </div>
      )}
    </div>
  );
}
