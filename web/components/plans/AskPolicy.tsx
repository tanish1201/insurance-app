"use client";
import { useRef, useState } from "react";
import { AiBadge, AiFootnote, InlineError, btn, input } from "@/components/ui";
import { api } from "@/lib/api";
import type { AskAnswer } from "@/lib/types";

const SUGGESTIONS = [
  "Is maternity covered?",
  "What is the waiting period for pre-existing diseases?",
  "Is there a co-pay for seniors?",
  "How do I make a claim?",
];
const HISTORY = 5;

interface Turn { id: number; q: string; a?: AskAnswer; error?: unknown }

/** Q&A grounded in the policy wording; keeps the last few questions on the page. */
export default function AskPolicy({ planId }: { planId: string | number }) {
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const seq = useRef(0);
  const busy = turns.some((t) => !t.a && !t.error);

  async function ask(question: string) {
    question = question.trim();
    if (!question || busy) return;
    const id = ++seq.current;
    setQ("");
    setTurns((ts) => [...ts, { id, q: question }].slice(-HISTORY));
    const update = (patch: Partial<Turn>) => setTurns((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    try {
      update({ a: await api<AskAnswer>(`/ai/plans/${planId}/ask`, { body: { question } }) });
    } catch (e) {
      update({ error: e });
    }
  }

  return (
    <section aria-labelledby="ask-title" className="rounded-2xl border border-line bg-white p-5">
      <h2 id="ask-title" className="flex items-center gap-2 text-lg font-bold">
        <AiBadge /> Ask this policy
      </h2>
      <p className="mt-1 text-sm text-muted">Answers come from the policy wording, with the clause quoted.</p>

      <div className="mt-3 flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => ask(s)}
            className="rounded-full border border-line px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {turns.length > 0 && (
        <ol aria-live="polite" className="mt-4 space-y-4">
          {turns.map((t) => (
            <li key={t.id} className="space-y-2">
              <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-white">{t.q}</p>
              {!t.a && !t.error && (
                <p className="flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-bg px-4 py-3" role="status" aria-label="Reading the policy">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="typing-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
                  ))}
                </p>
              )}
              {t.error !== undefined && <InlineError error={t.error} />}
              {t.a && (
                <div className="animate-fade-up max-w-[92%] rounded-2xl rounded-bl-sm bg-ai/60 px-4 py-3">
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{t.a.answer}</p>
                  {t.a.quoted_clause && (
                    <blockquote className="mt-3 rounded-r-lg border-l-4 border-primary bg-white px-4 py-2 text-sm text-ink">
                      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">From the policy</span>
                      &ldquo;{t.a.quoted_clause}&rdquo;
                    </blockquote>
                  )}
                  <AiFootnote source={t.a.source} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <label htmlFor="ask" className="sr-only">Your question about this policy</label>
        <input id="ask" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Are day-care procedures covered?" className={input} />
        <button type="submit" disabled={busy || !q.trim()} className={btn}>Ask</button>
      </form>
    </section>
  );
}
