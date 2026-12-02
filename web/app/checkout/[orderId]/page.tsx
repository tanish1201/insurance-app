"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon, SuccessCheck } from "@/components/buy/icons";
import { Toast, useFlash } from "@/components/feedback";
import ProposalWizard from "@/components/proposal/ProposalWizard";
import { ErrorState, InlineError, Skeleton, Spinner, StatusPill, btn, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import { formatDate, membersLabel, rupees } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Order, Payment } from "@/lib/types";

const STEPS = ["Review", "Proposal", "Pay", "Policy issued"];
const PHASES = ["Confirming payment…", "Activating policy…"];

function Stepper({ current, failed }: { current: number; failed: boolean }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Checkout progress">
      {STEPS.map((s, i) => {
        const done = i < current;
        const now = i === current;
        const bad = now && failed;
        return (
          <li key={s} className="flex flex-1 items-center gap-1.5 sm:gap-2" aria-current={now ? "step" : undefined}>
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                bad ? "bg-danger text-white" : done ? "bg-success text-white" : now ? "bg-primary text-white" : "border border-line bg-white text-muted"
              }`}
            >
              {done ? (
                <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5L20 7" />
                </svg>
              ) : bad ? "!" : i + 1}
            </span>
            <span className={`text-xs font-semibold sm:text-sm ${now ? "" : "max-sm:sr-only"} ${now || done ? "text-ink" : "text-muted"}`}>
              {s}
              <span className="sr-only">{done ? " (done)" : bad ? " (failed)" : now ? " (current)" : ""}</span>
            </span>
            {i < STEPS.length - 1 && <span aria-hidden className={`h-px flex-1 ${done ? "bg-success" : "bg-line"}`} />}
          </li>
        );
      })}
    </ol>
  );
}

function OrderBar({ o }: { o: Order }) {
  return (
    <div className="animate-fade-up flex items-center justify-between gap-4 rounded-2xl border border-line bg-white px-5 py-4" style={{ animationDelay: "80ms" }}>
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink">{o.plan_name}</p>
        <p className="truncate text-sm text-muted">{o.insurer_name} · {membersLabel(o.members)} · Order #{o.id}</p>
      </div>
      <p className="shrink-0 text-right">
        <span className="block text-lg font-bold text-ink">{rupees(o.premium)}</span>
        <span className="text-xs text-muted">per year</span>
      </p>
    </div>
  );
}

function UnderwritingNote({ note }: { note: string }) {
  const standard = note.startsWith("Standard");
  return (
    <div className={`animate-fade-up flex gap-3 rounded-2xl border p-4 text-sm ${standard ? "border-success/30 bg-success-bg" : "border-primary/20 bg-ai"}`} style={{ animationDelay: "120ms" }}>
      <Icon name={standard ? "shield" : "heart"} className={`mt-0.5 h-5 w-5 ${standard ? "text-success" : "text-primary-hover"}`} />
      <div>
        <p className="font-semibold text-ink">Proposal submitted</p>
        <p className="mt-0.5 text-ink/80">{note}</p>
      </div>
    </div>
  );
}

function Receipt({ o }: { o: Order }) {
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted">{k}</dt>
      <dd className="text-right text-ink">{v}</dd>
    </div>
  );
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-white" style={{ animationDelay: "80ms" }}>
      <div className="flex items-start justify-between gap-3 p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{o.insurer_name}</p>
          <p className="text-lg font-bold text-ink">{o.plan_name}</p>
        </div>
        <StatusPill status={o.status} />
      </div>
      <dl className="border-t border-dashed border-line px-5 py-3 text-sm">
        {row("Order", `#${o.id}`)}
        {row("Date", formatDate(o.created_at))}
        {row("Members", membersLabel(o.members))}
        {row("City", o.city)}
        {row("Cover term", "1 year")}
      </dl>
      <div className="flex items-baseline justify-between gap-4 rounded-b-2xl border-t border-dashed border-line bg-bg px-5 py-4">
        <span className="text-sm font-semibold text-ink">Total payable</span>
        <span className="text-2xl font-bold text-ink">{rupees(o.premium)}</span>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const user = useRequireAuth("customer");
  const order = useApi<Order>(user ? `/orders/${orderId}` : null);
  const [fail, setFail] = useState(false);
  const [paying, setPaying] = useState(false);
  const [polling, setPolling] = useState(false);
  const [slow, setSlow] = useState(false);
  const [phase, setPhase] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [toast, setToast] = useFlash(4000);
  const { setData } = order;

  // Poll the order every second after paying until it leaves PENDING (async via events).
  useEffect(() => {
    if (!polling) return;
    let tries = 0;
    const t = setInterval(async () => {
      tries++;
      if (tries === 2) setPhase(1);
      if (tries === 20) setSlow(true);
      try {
        const o = await api<Order>(`/orders/${orderId}`);
        setData(o);
        if (o.status !== "PENDING") setPolling(false);
      } catch {}
    }, 1000);
    return () => clearInterval(t);
  }, [polling, orderId, setData]);

  if (order.error) return <ErrorState error={order.error} onRetry={order.reload} />;
  if (!user || !order.data)
    return (
      <div className="mx-auto max-w-lg space-y-4" role="status" aria-label="Loading order">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-7" />
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    );
  const o = order.data;

  async function pay() {
    setPaying(true);
    setError(null);
    setSlow(false);
    setPhase(0);
    try {
      await api<Payment>("/payments", { body: { order_id: o.id, idempotency_key: crypto.randomUUID(), simulate_failure: fail } });
      setData({ ...o, status: "PENDING" });
      setPolling(true);
    } catch (e) {
      setError(e);
    } finally {
      setPaying(false);
    }
  }

  const waiting = polling && o.status === "PENDING";
  const active = o.status === "ACTIVE";
  const needsProposal = !active && !waiting && !o.proposal_complete;
  const step = active ? 4 : waiting ? 3 : needsProposal ? 1 : 2;

  return (
    <div className={`mx-auto space-y-5 ${needsProposal ? "max-w-2xl" : "max-w-lg"}`}>
      <Toast message={toast} tone="success" />
      <h1 className="animate-fade-up text-2xl font-bold tracking-tight text-ink">{active ? "You're covered" : "Checkout"}</h1>
      <div className="animate-fade-up rounded-2xl border border-line bg-white p-4" style={{ animationDelay: "40ms" }}>
        <Stepper current={step} failed={o.status === "FAILED" && !needsProposal} />
      </div>

      {active ? (
        <div className="animate-fade-up space-y-4" role="status">
          <div className="flex flex-col items-center text-center">
            <SuccessCheck />
            <p className="mt-3 text-lg font-bold text-ink">Payment received, policy issued</p>
            <p className="mt-1 text-sm text-muted">We&apos;ve also sent this to your notifications.</p>
          </div>
          <div className="rounded-2xl bg-ink p-6 text-white">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-white/70">InsureAI health policy</p>
              <Icon name="shield" className="h-5 w-5 text-white/80" />
            </div>
            <p className="mt-5 text-xs text-white/70">Policy number</p>
            <p className="font-mono text-xl font-semibold tracking-wider">{o.policy_number}</p>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="font-semibold">{o.plan_name}</p>
                <p className="text-sm text-white/75">{o.insurer_name}</p>
              </div>
              <p className="text-right text-sm text-white/75">{rupees(o.premium)}/yr</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/my-policies" className={`${btn} flex-1`}>View my policies</Link>
            <Link href="/" className={`${btnGhost} flex-1`}>Back to home</Link>
          </div>
        </div>
      ) : needsProposal ? (
        <>
          <OrderBar o={o} />
          <ProposalWizard
            order={o}
            user={user}
            onSubmitted={(next) => {
              setData(next);
              setToast("Proposal submitted");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </>
      ) : (
        <>
          {o.underwriting_note && !waiting && <UnderwritingNote note={o.underwriting_note} />}
          <Receipt o={o} />
          {waiting ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-line bg-white px-5 py-8 text-center">
              <Spinner className="h-8 w-8 text-primary" />
              <p role="status" aria-live="polite" className="font-semibold text-ink">
                <span key={phase} className="animate-fade-up inline-block">{PHASES[phase]}</span>
              </p>
              <p className="text-sm text-muted">
                {slow ? "This is taking longer than usual. You can check My policies later." : "Your policy is being issued. This takes a few seconds."}
              </p>
            </div>
          ) : (
            <div className="animate-fade-up space-y-4 rounded-2xl border border-line bg-white p-5" style={{ animationDelay: "160ms" }}>
              {o.status === "FAILED" && (
                <div role="alert" className="flex gap-3 rounded-xl bg-danger-bg p-4 text-sm text-danger">
                  <Icon name="alert" className="mt-0.5 h-5 w-5" />
                  <div>
                    <p className="font-semibold">Payment failed</p>
                    <p className="mt-0.5">No money was taken. Check the details and try again.</p>
                  </div>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm text-muted">
                <input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} className="h-4 w-4 accent-primary" />
                Simulate payment failure (demo)
              </label>
              <InlineError error={error} />
              <button type="button" onClick={pay} disabled={paying} className={`${btn} w-full py-3 text-base`}>
                {paying ? <Spinner className="h-4 w-4" /> : <Icon name="lock" className="h-4 w-4" />}
                {paying ? "Processing…" : o.status === "FAILED" ? `Retry payment of ${rupees(o.premium)}` : `Pay ${rupees(o.premium)} (mock)`}
              </button>
              <p className="text-center text-xs text-muted">
                This is a simulated payment. No real money moves.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
