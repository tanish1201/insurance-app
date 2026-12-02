"use client";
import { useState } from "react";
import { ErrorState, InlineError, Skeleton, Spinner, btn } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { checkFile, mb } from "./api";
import { DocIcon } from "./icons";
import type { DocOrigin, DocSample } from "./types";

interface Props {
  starting: DocOrigin | null;
  error: unknown;
  onStart: (origin: DocOrigin) => void;
}

/** Drop zone + sample picker shown before a job exists. */
export default function UploadPanel({ starting, error, onStart }: Props) {
  const samples = useApi<DocSample[]>("/ai/docs/samples");
  const [drag, setDrag] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const busy = starting !== null;
  const uploading = starting?.kind === "file" ? starting.file : null;
  const unavailable = error instanceof ApiError && error.unavailable;

  function pick(file: File | undefined) {
    if (!file || busy) return;
    const problem = checkFile(file);
    setLocalError(problem);
    if (!problem) onStart({ kind: "file", file });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
      <section aria-labelledby="upload-title" className="animate-fade-up">
        <h2 id="upload-title" className="sr-only">Upload a policy document</h2>
        <label
          htmlFor="doc-file"
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            pick(e.dataTransfer.files?.[0]);
          }}
          className={`flex min-h-64 flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-white p-6 text-center transition has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary ${
            drag ? "border-primary bg-ai" : "border-line hover:border-primary/60"
          } ${busy ? "cursor-progress" : "cursor-pointer"}`}
        >
          <input
            id="doc-file"
            type="file"
            accept="application/pdf"
            className="sr-only"
            disabled={busy}
            aria-describedby="doc-file-hint"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {uploading ? (
            <div role="status" className="w-full max-w-sm">
              <Spinner className="mx-auto h-8 w-8 text-primary" />
              <p className="mt-3 font-semibold text-ink">Uploading {uploading.name}</p>
              <p className="text-sm text-muted">{mb(uploading.size)}</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-line/60">
                <div className="h-full w-full animate-pulse rounded-full bg-primary/70" />
              </div>
            </div>
          ) : (
            <>
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-ai text-primary">
                <DocIcon name="upload" className="h-7 w-7" />
              </span>
              <p className="mt-4 text-lg font-semibold text-ink">
                {drag ? "Drop to summarise" : "Drop your policy PDF here"}
              </p>
              <p id="doc-file-hint" className="mt-1 text-sm text-muted">
                or <span className="font-semibold text-primary underline-offset-2 hover:underline">browse your files</span>. PDF up to 10 MB, 150 pages.
              </p>
            </>
          )}
        </label>
        <div aria-live="polite" className="mt-3 space-y-3">
          {localError && (
            <p role="alert" className="text-sm text-danger">{localError}</p>
          )}
          {error !== null && !unavailable && <InlineError error={error} />}
          {unavailable && <ErrorState error={error} />}
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs text-muted">
          <DocIcon name="lock" className="mt-0.5 h-4 w-4" />
          Uploaded documents are processed only to generate the summary and are deleted after 24 hours.
        </p>
      </section>

      <section aria-labelledby="samples-title" className="animate-fade-up" style={{ animationDelay: "80ms" }}>
        <h2 id="samples-title" className="font-semibold text-ink">No PDF handy? Try a sample</h2>
        <p className="mt-1 text-sm text-muted">Real public policy wordings from Indian insurers.</p>
        <div className="mt-4 space-y-3">
          {samples.loading &&
            [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
          {samples.error !== null && <ErrorState error={samples.error} onRetry={samples.reload} />}
          {samples.data?.length === 0 && <p className="text-sm text-muted">No samples available right now.</p>}
          {samples.data?.map((s) => {
            const mine = starting?.kind === "sample" && starting.id === s.id;
            return (
              <article
                key={s.id}
                className="flex items-center gap-4 rounded-2xl border border-line bg-white p-4 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-bg text-muted">
                  <DocIcon name="file" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted">{s.insurer}</p>
                  <h3 className="truncate font-semibold text-ink" title={s.title}>{s.title}</h3>
                  <p className="text-xs text-muted">
                    {s.pages} pages · {s.size_kb >= 1024 ? mb(s.size_kb * 1024) : `${s.size_kb} KB`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStart({ kind: "sample", id: s.id })}
                  disabled={busy}
                  aria-label={`Summarise this sample: ${s.title}`}
                  className={`${btn} shrink-0 px-3 py-2`}
                >
                  {mine ? <Spinner className="h-4 w-4" /> : null}
                  <span className="hidden sm:inline">Summarise this sample</span>
                  <span className="sm:hidden">Summarise</span>
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
