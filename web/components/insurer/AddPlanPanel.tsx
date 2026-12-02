"use client";
import { useEffect, useRef, useState } from "react";
import { InlineError, Spinner, btn, btnGhost, input, label } from "@/components/ui";
import { api } from "@/lib/api";
import { SUM_INSURED_OPTIONS, lakhs, rupees } from "@/lib/format";
import type { PlanDetail } from "@/lib/types";

const EMPTY = {
  name: "",
  sum_insured: "500000",
  base_premium: "",
  features: "",
  waiting_period_months: "24",
  copay_percent: "0",
  room_rent_limit: "No limit",
  policy_text: "",
};
type K = keyof typeof EMPTY;

/** Slide-over dialog for publishing a plan, with a live preview card. */
export default function AddPlanPanel({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (p: PlanDetail) => void }) {
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const panel = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);

  // Focus on open, Escape to close, Tab trapped inside, focus restored and scroll unlocked on close.
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !panel.current) return;
      const els = panel.current.querySelectorAll<HTMLElement>("button:not([disabled]),input,select,textarea,a[href]");
      const [a, z] = [els[0], els[els.length - 1]];
      const target = e.shiftKey ? (document.activeElement === a ? z : null) : document.activeElement === z ? a : null;
      if (target) {
        e.preventDefault();
        target.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const set = (k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const features = f.features.split(",").map((s) => s.trim()).filter(Boolean);
  const copay = Number(f.copay_percent) || 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const plan = await api<PlanDetail>("/catalog/insurer/plans", {
        body: {
          name: f.name.trim(),
          sum_insured: Number(f.sum_insured),
          base_premium: Number(f.base_premium),
          features,
          waiting_period_months: Number(f.waiting_period_months),
          copay_percent: Number(f.copay_percent),
          room_rent_limit: f.room_rent_limit.trim(),
          policy_text: f.policy_text,
        },
      });
      setF(EMPTY);
      onAdded(plan);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const field = (k: K, text: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`f-${k}`} className={label}>{text}</label>
      <input id={`f-${k}`} required value={f[k]} onChange={set(k)} className={input} {...props} />
    </div>
  );
  const section = (title: string, children: React.ReactNode) => (
    <fieldset className="space-y-3 rounded-2xl border border-line p-4">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</legend>
      {children}
    </fieldset>
  );

  return (
    <div className="fixed inset-0 z-40">
      <div aria-hidden onClick={onClose} className="absolute inset-0 bg-ink/40 transition-opacity duration-300 starting:opacity-0 motion-reduce:transition-none" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-plan-h"
        className="absolute inset-y-0 right-0 flex w-full max-w-3xl flex-col bg-bg shadow-2xl transition-transform duration-300 ease-out starting:translate-x-full motion-reduce:transition-none"
      >
        <div className="flex items-center justify-between border-b border-line bg-white px-5 py-4">
          <div>
            <h2 id="add-plan-h" className="text-lg font-bold text-ink">Add a plan</h2>
            <p className="text-sm text-muted">It goes live in the marketplace as soon as you publish.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-ink hover:bg-bg">
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="grid flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1fr_16rem]">
            <div className="space-y-5">
              {section(
                "Basics",
                <>
                  <div>
                    <label htmlFor="f-name" className={label}>Plan name</label>
                    <input ref={first} id="f-name" required value={f.name} onChange={set("name")} className={input} placeholder="e.g. Family Shield Plus" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="f-sum_insured" className={label}>Sum insured</label>
                      <select id="f-sum_insured" value={f.sum_insured} onChange={set("sum_insured")} className={input}>
                        {SUM_INSURED_OPTIONS.map((v) => <option key={v} value={v}>{lakhs(v)}</option>)}
                      </select>
                    </div>
                    {field("base_premium", "Base premium (₹/yr)", { type: "number", min: 1, inputMode: "numeric", placeholder: "e.g. 8500" })}
                  </div>
                </>,
              )}
              {section(
                "Terms",
                <div className="grid grid-cols-2 gap-3">
                  {field("waiting_period_months", "PED waiting (months)", { type: "number", min: 0 })}
                  {field("copay_percent", "Co-pay %", { type: "number", min: 0, max: 100 })}
                  <div className="col-span-2">{field("room_rent_limit", "Room rent limit", { placeholder: "e.g. Single private room" })}</div>
                </div>,
              )}
              {section(
                "Features and wording",
                <>
                  {field("features", "Features (comma separated)", { placeholder: "Cashless hospitals, No claim bonus 50%" })}
                  <div>
                    <label htmlFor="f-policy_text" className={label}>Policy wording</label>
                    <textarea
                      id="f-policy_text"
                      required
                      rows={6}
                      value={f.policy_text}
                      onChange={set("policy_text")}
                      className={input}
                      placeholder="Paste the policy text. The AI uses it for summaries and Q&A."
                    />
                  </div>
                </>,
              )}
            </div>

            <div className="md:sticky md:top-0 md:self-start">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Live preview</p>
              <div aria-live="polite" className="flex flex-col rounded-2xl border border-line bg-white p-5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">Your insurer</span>
                <span className="mt-0.5 break-words text-lg font-bold text-ink">{f.name.trim() || "Plan name"}</span>
                <span className="mt-3 text-sm text-muted">
                  from <b className="text-xl text-ink">{f.base_premium ? rupees(Number(f.base_premium)) : "₹—"}</b>/yr · {lakhs(Number(f.sum_insured))} cover
                </span>
                <span className="mt-4 flex flex-wrap gap-1.5 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${copay ? "bg-warn-bg text-warn" : "bg-success-bg text-success"}`}>{copay ? `${copay}% co-pay` : "No co-pay"}</span>
                  {f.room_rent_limit.trim() && <span className="rounded-full bg-bg px-2 py-0.5 text-ink">{f.room_rent_limit.trim()}</span>}
                  <span className="rounded-full bg-bg px-2 py-0.5 text-ink">PED wait {f.waiting_period_months || 0} mo</span>
                </span>
                {features.length > 0 && (
                  <ul className="mt-4 space-y-1 text-sm text-ink">
                    {features.slice(0, 5).map((x) => (
                      <li key={x} className="flex gap-2">
                        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-success">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                        {x}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line bg-white px-5 py-4">
            <div className="mr-auto"><InlineError error={error} /></div>
            <button type="button" onClick={onClose} className={btnGhost}>Cancel</button>
            <button type="submit" disabled={busy} className={btn}>
              {busy && <Spinner className="h-4 w-4" />} Publish plan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
