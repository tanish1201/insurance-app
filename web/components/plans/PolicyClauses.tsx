"use client";
import { useMemo, useState } from "react";
import { ChevronIcon } from "./shared";

interface Clause { n: string; title: string; body: string }

/** Splits policy text on lines starting with "<number>." — text before the first clause is the preamble. */
function parse(text: string) {
  const clauses: Clause[] = [];
  const intro: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\.\s*(.*)$/);
    if (m) {
      const t = m[2].match(/^([^.]{1,60})\.\s+([\s\S]*)$/);
      clauses.push({ n: m[1], title: t ? t[1] : `Clause ${m[1]}`, body: t ? t[2] : m[2] });
    } else if (clauses.length) {
      if (line.trim()) clauses[clauses.length - 1].body += `\n${line}`;
    } else if (line.trim()) intro.push(line.trim());
  }
  return { intro, clauses };
}

export default function PolicyClauses({ text }: { text: string }) {
  const { intro, clauses } = useMemo(() => parse(text), [text]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const allOpen = clauses.length > 0 && open.size === clauses.length;

  const toggle = (n: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(n)) next.add(n);
      return next;
    });

  return (
    <section aria-labelledby="policy-title" className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 id="policy-title" className="text-lg font-bold">Policy wording</h2>
          {intro.length > 0 && <p className="text-sm text-muted">{intro.join(" ")}</p>}
        </div>
        {clauses.length > 0 && (
          <button
            type="button"
            aria-pressed={allOpen}
            onClick={() => setOpen(allOpen ? new Set() : new Set(clauses.map((c) => c.n)))}
            className="rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-bg"
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        )}
      </div>
      {clauses.length === 0 ? (
        <p className="whitespace-pre-wrap border-t border-line px-5 py-4 text-sm leading-relaxed">{text}</p>
      ) : (
        <ol className="divide-y divide-line border-t border-line">
          {clauses.map((c) => {
            const isOpen = open.has(c.n);
            return (
              <li key={c.n}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`clause-${c.n}`}
                    onClick={() => toggle(c.n)}
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left font-semibold text-ink hover:bg-bg"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ai text-xs font-bold text-primary-hover">{c.n}</span>
                    <span className="flex-1">{c.title}</span>
                    <ChevronIcon className={`text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                </h3>
                <div id={`clause-${c.n}`} hidden={!isOpen} className="px-5 pb-4 pl-15 text-sm leading-relaxed whitespace-pre-line text-ink">
                  {c.body}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
