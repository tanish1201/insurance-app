"use client";
import { useEffect, useRef, useState } from "react";
import { AiBadge, AiFootnote, InlineError, btn, input } from "@/components/ui";
import { api } from "@/lib/api";
import { DocIcon } from "./icons";
import type { DocAnswer } from "./types";

const SUGGESTIONS = [
  "What is not covered?",
  "How do I make a cashless claim?",
  "Is maternity covered?",
  "What is the waiting period for pre-existing diseases?",
];

interface Turn {
  question: string;
  answer?: DocAnswer;
  error?: unknown;
}

/** Q&A over the document, with quoted text and page references. History is kept for the session. */
export default function AskDocument({ jobId, ready }: { jobId: string; ready: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns, busy]);

  async function ask(q: string) {
    const question = q.trim();
    if (!question || busy || !ready) return;
    setText("");
    setBusy(true);
    setTurns((t) => [...t, { question }]);
    let update: Partial<Turn>;
    try {
      update = { answer: await api<DocAnswer>(`/ai/docs/${encodeURIComponent(jobId)}/ask`, { body: { question } }) };
    } catch (e) {
      update = { error: e };
    }
    setTurns((t) => t.map((turn, i) => (i === t.length - 1 ? { ...turn, ...update } : turn)));
    setBusy(false);
  }

  const asked = new Set(turns.map((t) => t.question));

  return (
    <section aria-labelledby="ask-title" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <AiBadge />
        <h2 id="ask-title" className="text-lg font-bold text-ink">Ask this document</h2>
      </div>
      <p className="mt-1 text-sm text-muted">
        {ready ? "Answers are quoted from the policy text, with the page they came from." : "You can ask questions once the text has been extracted."}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {SUGGESTIONS.filter((s) => !asked.has(s)).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => ask(s)}
            disabled={busy || !ready}
            className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors hover:border-primary hover:bg-ai hover:text-primary-hover disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <div aria-live="polite" className="mt-4 space-y-4">
        {turns.map((t, i) => (
          <div key={i} className="space-y-2">
            <p className="animate-fade-up ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-white">{t.question}</p>
            {t.answer && (
              <div className="animate-fade-up max-w-[92%] rounded-2xl rounded-bl-sm bg-bg px-3 py-2.5 text-sm text-ink">
                <p className="whitespace-pre-line">{t.answer.answer}</p>
                {t.answer.quoted_text && (
                  <blockquote className="mt-2 border-l-2 border-primary pl-3 text-xs italic leading-relaxed text-muted">
                    &ldquo;{t.answer.quoted_text}&rdquo;
                  </blockquote>
                )}
                {t.answer.page != null && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-white px-1.5 py-0.5 text-xs font-semibold text-muted">
                    <DocIcon name="book" className="h-3 w-3" /> Page {t.answer.page}
                  </p>
                )}
                {t.answer.source === "fallback" && (
                  <p className="mt-2 rounded-md bg-warn-bg px-2 py-1 text-xs text-warn">Basic answer — AI temporarily unavailable.</p>
                )}
              </div>
            )}
            {t.error !== undefined && (
              <div className="flex flex-wrap items-center gap-3">
                <InlineError error={t.error} />
                <button
                  type="button"
                  onClick={() => ask(t.question)}
                  disabled={busy}
                  className="text-sm font-semibold text-primary hover:underline disabled:opacity-50"
                >
                  Ask again
                </button>
              </div>
            )}
          </div>
        ))}
        {busy && (
          <p className="flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-bg px-4 py-3" role="status" aria-label="Reading the document">
            {[0, 150, 300].map((d) => (
              <span key={d} className="typing-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
            ))}
          </p>
        )}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
        className="mt-4 flex gap-2"
      >
        <label htmlFor="doc-question" className="sr-only">Ask a question about this document</label>
        <input
          id="doc-question"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Is there a room rent limit?"
          maxLength={500}
          disabled={!ready}
          className={input}
        />
        <button type="submit" className={`${btn} shrink-0`} disabled={busy || !ready || !text.trim()} aria-label="Ask">
          <DocIcon name="send" className="h-4 w-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
      {turns.some((t) => t.answer) && <AiFootnote />}
    </section>
  );
}
