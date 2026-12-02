"use client";
import { useState } from "react";
import { Skeleton } from "@/components/ui";
import { DocIcon } from "./icons";
import type { DocSection } from "./types";

/** Accordion of detected sections; each summary fills in as the backend produces it. */
export default function SectionsOutline({ sections, extracting }: { sections: DocSection[]; extracting: boolean }) {
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const done = sections.filter((s) => s.summary).length;
  const allOpen = sections.length > 0 && open.size === sections.length;

  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <section aria-labelledby="sections-title" className="rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="sections-title" className="font-bold text-ink">Sections</h2>
          {sections.length > 0 && (
            <p className="text-sm text-muted" aria-live="polite">
              {done} of {sections.length} sections summarised
            </p>
          )}
        </div>
        {sections.length > 1 && (
          <button
            type="button"
            onClick={() => setOpen(allOpen ? new Set() : new Set(sections.map((_, i) => i)))}
            className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-ai"
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>

      {sections.length > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden>
          <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${(done / sections.length) * 100}%` }} />
        </div>
      )}

      {sections.length === 0 ? (
        <div className="mt-4 space-y-2">
          {extracting ? (
            [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)
          ) : (
            <p className="text-sm text-muted">No sections were detected in this document.</p>
          )}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          {sections.map((s, i) => {
            const isOpen = open.has(i);
            return (
              <li key={`${s.title}-${i}`}>
                <h3>
                  <button
                    type="button"
                    id={`sec-btn-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`sec-panel-${i}`}
                    onClick={() => toggle(i)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-bg"
                  >
                    {s.summary ? (
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-success-bg text-success">
                        <DocIcon name="check" className="h-3 w-3" />
                        <span className="sr-only">Summarised:</span>
                      </span>
                    ) : (
                      <span className="grid h-5 w-5 shrink-0 place-items-center">
                        <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-muted/60" />
                        <span className="sr-only">Pending:</span>
                      </span>
                    )}
                    <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{s.title}</span>
                    {s.pages && <span className="shrink-0 text-xs text-muted">p. {s.pages}</span>}
                    <DocIcon name="chevron" className={`h-4 w-4 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                </h3>
                <div id={`sec-panel-${i}`} role="region" aria-labelledby={`sec-btn-${i}`} hidden={!isOpen} className="px-3 pb-4 pl-11">
                  {s.summary ? (
                    <p className="animate-fade-up text-sm leading-relaxed text-muted">{s.summary}</p>
                  ) : (
                    <div className="space-y-2">
                      <span className="sr-only">Summary in progress</span>
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-4/5" />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
