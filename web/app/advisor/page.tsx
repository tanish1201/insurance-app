"use client";
import { useEffect, useRef, useState } from "react";
import PlanCard from "@/components/PlanCard";
import { AiAvatar, Icon, ICONS } from "@/components/buy/icons";
import { AiBadge, AiFootnote, InlineError, btnGhost, input, label } from "@/components/ui";
import { api } from "@/lib/api";
import { loadProfile, parseAges } from "@/lib/format";
import type { ChatMessage, ChatReply, Plan } from "@/lib/types";

const STARTERS: [keyof typeof ICONS, string, string][] = [
  ["family", "Young family", "I'm 32, married with one kid in Pune, budget ₹15,000"],
  ["heart", "Senior parents", "Best plan for my parents aged 62 and 58 in Delhi?"],
  ["rupee", "On a budget", "I'm 26, single, in Bengaluru. What's the cheapest good cover?"],
  ["shield", "Fewer surprises", "Which plans have no co-pay and no room rent limit?"],
];

interface Turn extends ChatMessage {
  plans?: number[];
  source?: string;
}

/** Simple client-side follow-ups based on how many plans the last answer recommended. */
function followUps(count: number) {
  if (count >= 2) return ["Compare these plans", "Which has the shortest waiting period?", "Show cheaper options"];
  if (count === 1) return ["Why this plan?", "What should I watch out for?", "Show cheaper options"];
  return ["Suggest plans for my family", "How much cover do I need?", "What does co-pay mean?"];
}

export default function AdvisorPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [ages, setAges] = useState("");
  const [city, setCity] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const autoSent = useRef(false);

  async function send(content: string, prior: Turn[] = turns) {
    if (!content.trim() || busy) return;
    const history: Turn[] = [...prior, { role: "user", content: content.trim() }];
    setTurns(history);
    setText("");
    if (box.current) box.current.style.height = "";
    setBusy(true);
    setError(null);
    try {
      const res = await api<ChatReply>("/ai/advisor/chat", {
        body: { messages: history.map(({ role, content }) => ({ role, content })) },
      });
      setTurns([...history, { role: "assistant", content: res.reply, plans: res.recommended_plan_ids, source: res.source }]);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const p = loadProfile();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from last quote search
    if (p) setAges(p.ages.join(", "));
    if (p) setCity(p.city);
    api<Plan[]>("/catalog/plans").then(setPlans, () => {});
    // Auto-send ?q= once, then drop it from the URL so a reload doesn't re-ask.
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && !autoSent.current) {
      autoSent.current = true;
      window.history.replaceState(null, "", window.location.pathname);
      send(q, []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns, busy]);

  function grow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function startOver() {
    setTurns([]);
    setError(null);
    setText("");
    box.current?.focus();
  }

  const members = parseAges(ages).map((age) => ({ age }));
  const byId = new Map(plans.map((p) => [p.id, p]));
  const last = turns[turns.length - 1];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="animate-fade-up mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          AI Advisor <AiBadge />
        </h1>
        <p className="mt-1 text-muted">Describe your family, city and budget. The advisor recommends plans and explains why.</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-label="Conversation" className="animate-fade-up flex flex-col rounded-2xl border border-line bg-white" style={{ animationDelay: "80ms" }}>
          <div className="min-h-[24rem] space-y-5 p-4 sm:p-6" aria-live="polite">
            {turns.length === 0 && (
              <div>
                <div className="flex items-start gap-3">
                  <AiAvatar />
                  <p className="rounded-2xl rounded-tl-sm bg-bg px-4 py-3 text-sm text-ink">
                    Hi! Tell me who you want to cover, where you live and roughly what you can spend. Or start with one of these:
                  </p>
                </div>
                <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                  {STARTERS.map(([icon, title, q], i) => (
                    <li key={q} className="animate-fade-up" style={{ animationDelay: `${120 + i * 60}ms` }}>
                      <button
                        type="button"
                        onClick={() => send(q)}
                        className="flex h-full w-full gap-3 rounded-2xl border border-line bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-ai text-primary-hover">
                          <Icon name={icon} className="h-[18px] w-[18px]" />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-ink">{title}</span>
                          <span className="mt-0.5 block text-sm text-muted">{q}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {turns.map((t, i) =>
              t.role === "user" ? (
                <div key={i} className="animate-fade-up flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-white">{t.content}</p>
                </div>
              ) : (
                <div key={i} className="animate-fade-up space-y-3">
                  <div className="flex items-start gap-3">
                    <AiAvatar />
                    <div className="min-w-0 max-w-[92%] rounded-2xl rounded-tl-sm bg-bg px-4 py-3 text-sm">
                      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted">
                        Advisor <AiBadge />
                      </p>
                      <p className="whitespace-pre-wrap leading-relaxed text-ink">{t.content}</p>
                      <AiFootnote source={t.source} />
                    </div>
                  </div>
                  {!!t.plans?.length && (
                    <div className="grid gap-3 sm:pl-11 md:grid-cols-2">
                      {t.plans.map((id, j) => {
                        const p = byId.get(id);
                        return p ? (
                          <div key={id} className="animate-fade-up" style={{ animationDelay: `${150 + j * 120}ms` }}>
                            <PlanCard plan={p} members={members} city={city} />
                          </div>
                        ) : null;
                      })}
                    </div>
                  )}
                  {t === last && !busy && (
                    <div className="flex flex-wrap gap-2 sm:pl-11" aria-label="Suggested follow-ups">
                      {followUps(t.plans?.length ?? 0).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => send(f)}
                          className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary"
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}

            {busy && (
              <div className="flex items-start gap-3" role="status">
                <AiAvatar />
                <p className="flex gap-1 rounded-2xl rounded-tl-sm bg-bg px-4 py-3.5">
                  <span className="sr-only">Advisor is typing</span>
                  {[0, 150, 300].map((d) => (
                    <span key={d} aria-hidden className="typing-dot h-2 w-2 rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
                  ))}
                </p>
              </div>
            )}
            <InlineError error={error} />
            <div ref={end} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="flex items-end gap-2 border-t border-line p-3 sm:p-4"
          >
            <label htmlFor="msg" className="sr-only">
              Message the advisor
            </label>
            <textarea
              id="msg"
              ref={box}
              rows={1}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                grow(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  send(text);
                }
              }}
              placeholder="Ask about plans, coverage, budget…"
              aria-describedby="msg-hint"
              className={`${input} max-h-40 resize-none leading-5`}
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              aria-label="Send"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Icon name="send" className="h-[18px] w-[18px]" />
            </button>
          </form>
          <p id="msg-hint" className="px-4 pb-3 text-xs text-muted">
            Enter to send, Shift + Enter for a new line.
          </p>
        </section>

        <aside className="animate-fade-up space-y-4 lg:sticky lg:top-24" style={{ animationDelay: "160ms" }}>
          <div className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-semibold text-ink">Your details</h2>
            <p className="mt-1 text-sm text-muted">Used to price recommended plans and add them to your cart.</p>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="adv-ages" className={label}>
                  Members&apos; ages
                </label>
                <input id="adv-ages" value={ages} onChange={(e) => setAges(e.target.value)} placeholder="e.g. 32, 30, 4" className={input} />
              </div>
              <div>
                <label htmlFor="adv-city" className={label}>
                  City
                </label>
                <input id="adv-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune" className={input} />
              </div>
            </div>
          </div>
          <button type="button" onClick={startOver} disabled={busy || turns.length === 0} className={`${btnGhost} w-full`}>
            <Icon name="refresh" className="h-4 w-4" /> Start over
          </button>
        </aside>
      </div>
    </div>
  );
}
