"use client";
import { useRef, useState } from "react";
import { AiBadge, AiFootnote } from "@/components/ui";
import { DocIcon, type DocIconName } from "./icons";
import type { DocSummary } from "./types";

type ListKey = "coverage" | "exclusions" | "waiting_periods" | "costs_and_limits" | "claim_process" | "watch_outs";

const TABS: { key: ListKey; label: string; icon: DocIconName; tone: string; empty: string }[] = [
  { key: "coverage", label: "Coverage", icon: "check", tone: "bg-success-bg text-success", empty: "No coverage points found." },
  { key: "exclusions", label: "Exclusions", icon: "ban", tone: "bg-danger-bg text-danger", empty: "No exclusions found." },
  { key: "waiting_periods", label: "Waiting periods", icon: "clock", tone: "bg-ai text-primary-hover", empty: "No waiting periods found." },
  { key: "costs_and_limits", label: "Costs & limits", icon: "rupee", tone: "bg-ai text-primary-hover", empty: "No costs or limits found." },
  { key: "claim_process", label: "Claims", icon: "clipboard", tone: "bg-ai text-primary-hover", empty: "No claim steps found." },
  { key: "watch_outs", label: "Watch-outs", icon: "alert", tone: "bg-warn-bg text-warn", empty: "Nothing unusual flagged." },
];

/** Overview, key facts and the tabbed breakdown of a document summary. */
export default function SummaryView({ summary }: { summary: DocSummary }) {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tab = TABS[active];
  const items = summary[tab.key] ?? [];

  function onKey(e: React.KeyboardEvent) {
    const last = TABS.length - 1;
    const next =
      e.key === "ArrowRight" ? (active === last ? 0 : active + 1)
      : e.key === "ArrowLeft" ? (active === 0 ? last : active - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section aria-labelledby="summary-title" className="animate-fade-up rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <AiBadge />
        <h2 id="summary-title" className="text-lg font-bold text-ink">Summary</h2>
      </div>
      <p className="mt-3 leading-relaxed text-ink">{summary.overview}</p>

      {summary.key_facts.length > 0 && (
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {summary.key_facts.map((f, i) => (
            <div
              key={`${f.label}-${i}`}
              className="animate-fade-up rounded-xl border border-line bg-bg/60 px-3 py-3 transition hover:-translate-y-0.5 hover:shadow-sm"
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <dt className="text-xs text-muted">{f.label}</dt>
              <dd className="mt-0.5 break-words font-semibold text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div role="tablist" aria-label="Summary topics" onKeyDown={onKey} className="-mx-1 mt-6 flex gap-1 overflow-x-auto px-1 pb-1">
        {TABS.map((t, i) => {
          const selected = i === active;
          return (
            <button
              key={t.key}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.key}`}
              aria-selected={selected}
              aria-controls={`panel-${t.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                selected ? "border-primary bg-primary text-white" : "border-line bg-white text-muted hover:border-primary/60 hover:text-ink"
              }`}
            >
              {t.label}
              <span className={`ml-1.5 text-xs ${selected ? "text-white/80" : "text-muted"}`}>{(summary[t.key] ?? []).length}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${tab.key}`} aria-labelledby={`tab-${tab.key}`} tabIndex={0} className="mt-4 rounded-lg">
        {items.length === 0 ? (
          <p className="text-sm text-muted">{tab.empty}</p>
        ) : (
          <ul key={tab.key} className="space-y-2.5">
            {items.map((item, i) => (
              <li key={i} className="animate-fade-up flex gap-3 text-sm text-ink" style={{ animationDelay: `${i * 40}ms` }}>
                {tab.key === "claim_process" ? (
                  <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${tab.tone}`}>{i + 1}</span>
                ) : (
                  <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${tab.tone}`}>
                    <DocIcon name={tab.icon} className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="pt-0.5">{item}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <AiFootnote source={summary.source} />
    </section>
  );
}

/** Placeholder while the quick summary is being generated. */
export function SummarySkeleton() {
  return (
    <section aria-label="Summary loading" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <AiBadge />
        <p className="text-lg font-bold text-ink">Summary</p>
      </div>
      <div className="mt-4 space-y-2">
        <Bar w="w-full" />
        <Bar w="w-11/12" />
        <Bar w="w-3/4" />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} aria-hidden className="h-16 animate-pulse rounded-xl bg-line/60" />
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">Reading the policy and writing a quick summary…</p>
    </section>
  );
}

function Bar({ w }: { w: string }) {
  return <div aria-hidden className={`h-3.5 animate-pulse rounded bg-line/60 ${w}`} />;
}
