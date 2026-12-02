"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AiBadge } from "@/components/ui";
import { startJob } from "./api";
import { DocIcon, type DocIconName } from "./icons";
import JobView from "./JobView";
import UploadPanel from "./UploadPanel";
import type { DocOrigin } from "./types";

const PERKS: [DocIconName, string, string][] = [
  ["clipboard", "Plain-language summary", "Coverage, exclusions, waiting periods, costs and claims on one screen."],
  ["book", "Section by section", "Every chapter of the wording condensed, with page numbers."],
  ["send", "Ask anything", "Get answers quoted from the document, with the page they came from."],
];

/** /documents: upload or pick a sample, then follow the job (?job=<id>). */
export default function DocumentsApp() {
  const router = useRouter();
  const jobId = useSearchParams().get("job");
  const [origin, setOrigin] = useState<DocOrigin | null>(null);
  const [starting, setStarting] = useState<DocOrigin | null>(null);
  const [startError, setStartError] = useState<unknown>(null);

  async function start(o: DocOrigin) {
    if (starting) return;
    setStarting(o);
    setStartError(null);
    try {
      const { job_id } = await startJob(o);
      setOrigin(o);
      router.push(`/documents?job=${encodeURIComponent(job_id)}`);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setStartError(e);
    } finally {
      setStarting(null);
    }
  }

  function reset() {
    setStartError(null);
    router.push("/documents");
  }

  if (jobId) {
    return (
      <JobView
        key={jobId}
        jobId={jobId}
        onReset={reset}
        onRetry={origin ? () => start(origin) : undefined}
        retrying={starting !== null}
        retryError={startError}
      />
    );
  }

  return (
    <div className="space-y-10">
      <header className="max-w-2xl">
        <p className="animate-fade-up inline-flex items-center gap-2 rounded-full bg-ai px-3 py-1 text-xs font-semibold text-primary-hover">
          <AiBadge /> Policy document summariser
        </p>
        <h1 className="animate-fade-up mt-4 text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl" style={{ animationDelay: "60ms" }}>
          Understand any policy document in minutes
        </h1>
        <p className="animate-fade-up mt-3 text-lg text-muted" style={{ animationDelay: "120ms" }}>
          Upload a 40-page policy wording and get the cover, the exclusions and the fine print in plain language, then ask it questions.
        </p>
      </header>

      <UploadPanel starting={starting} error={startError} onStart={start} />

      <ul className="grid gap-4 sm:grid-cols-3">
        {PERKS.map(([icon, title, text], i) => (
          <li
            key={title}
            className="animate-fade-up rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            style={{ animationDelay: `${160 + i * 60}ms` }}
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-ai text-primary">
              <DocIcon name={icon} className="h-4 w-4" />
            </span>
            <p className="mt-3 font-semibold text-ink">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
