"use client";
import Link from "next/link";
import { useState } from "react";
import { AiBadge, AiFootnote, InlineError, btn, btnGhost, input } from "@/components/ui";
import { api } from "@/lib/api";
import { lakhs, rupees } from "@/lib/format";
import type { ChatReply, Plan } from "@/lib/types";

const PROMPTS = [
  "I'm 32, married with one kid in Pune, budget ₹15,000",
  "Cover for my parents aged 62 and 58 in Delhi",
  "Which plans have no co-pay?",
];

export default function AdvisorTeaser({ plans }: { plans: Plan[] }) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [reply, setReply] = useState<ChatReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const byId = new Map(plans.map((p) => [p.id, p]));

  async function ask(q: string) {
    if (!q.trim() || busy) return;
    setAsked(q.trim());
    setQuestion("");
    setReply(null);
    setError(null);
    setBusy(true);
    try {
      setReply(await api<ChatReply>("/ai/advisor/chat", { body: { messages: [{ role: "user", content: q.trim() }] } }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const recommended = (reply?.recommended_plan_ids ?? []).map((id) => byId.get(id)).filter((p): p is Plan => !!p);

  return (
    <section aria-labelledby="advisor-title" className="grid gap-6 rounded-3xl bg-ink p-6 text-white sm:p-10 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <p className="inline-flex"><AiBadge /></p>
        <h2 id="advisor-title" className="mt-3 text-3xl font-bold tracking-tight">Not sure what you need? Just ask.</h2>
        <p className="mt-3 text-white/75">
          Describe your family, city and budget in your own words. The AI Advisor picks plans from the catalogue and tells you why.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => ask(p)}
              disabled={busy}
              className="rounded-full border border-white/25 px-3 py-1.5 text-left text-xs font-medium text-white/90 transition-colors hover:border-white hover:bg-white/10 disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4 text-ink sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="flex gap-2"
        >
          <label htmlFor="teaser-q" className="sr-only">Ask the AI Advisor</label>
          <input
            id="teaser-q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. I'm 45 with diabetes in Chennai"
            className={input}
          />
          <button type="submit" className={btn} disabled={busy || !question.trim()}>Ask</button>
        </form>

        <div aria-live="polite" className="mt-4 min-h-40">
          {!asked && <p className="text-sm text-muted">Answers appear here, with plans you can open straight away.</p>}
          {asked && <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-white">{asked}</p>}
          {busy && (
            <p className="mt-3 flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-bg px-4 py-3" aria-label="Advisor is typing">
              {[0, 150, 300].map((d) => (
                <span key={d} className="typing-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
              ))}
            </p>
          )}
          {error !== null && <div className="mt-3"><InlineError error={error} /></div>}
          {reply && (
            <div className="animate-fade-up mt-3">
              <p className="whitespace-pre-line rounded-2xl rounded-bl-sm bg-bg px-3 py-2 text-sm">{reply.reply}</p>
              {recommended.length > 0 && (
                <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                  {recommended.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/plans/${p.id}`}
                        className="block h-full rounded-xl border border-line p-3 text-sm transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                      >
                        <span className="block text-xs text-muted">{p.insurer_name}</span>
                        <span className="block font-semibold">{p.name}</span>
                        <span className="mt-1 block text-xs text-muted">{lakhs(p.sum_insured)} · from {rupees(p.base_premium)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <AiFootnote source={reply.source} />
              <Link href={`/advisor?q=${encodeURIComponent(asked)}`} className={`${btnGhost} mt-3`}>Continue in the full Advisor</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
