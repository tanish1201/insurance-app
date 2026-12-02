"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import AddToCart from "@/components/AddToCart";
import { csr, lakhs, rupees } from "@/lib/format";
import type { Member, Quote } from "@/lib/types";
import { CheckIcon, CloseIcon, ratioPct, roomScore } from "./shared";

type Row = { label: string; show: (q: Quote) => string; score: (q: Quote) => number };

const ROWS: Row[] = [
  { label: "Premium / yr", show: (q) => rupees(q.premium), score: (q) => -q.premium },
  { label: "Sum insured", show: (q) => lakhs(q.plan.sum_insured), score: (q) => q.plan.sum_insured },
  { label: "Co-pay", show: (q) => (q.plan.copay_percent ? `${q.plan.copay_percent}%` : "None"), score: (q) => -q.plan.copay_percent },
  { label: "Room rent", show: (q) => q.plan.room_rent_limit, score: (q) => roomScore(q.plan) },
  { label: "Pre-existing wait", show: (q) => `${q.plan.waiting_period_months} months`, score: (q) => -q.plan.waiting_period_months },
  { label: "Claim settlement", show: (q) => csr(q.plan.claim_settlement_ratio), score: (q) => ratioPct(q.plan.claim_settlement_ratio) },
];

/** Modal side-by-side comparison; the best value in each row is highlighted. */
export default function CompareDialog({
  quotes,
  members,
  city,
  open,
  onClose,
  onRemove,
}: {
  quotes: Quote[];
  members: Member[];
  city: string;
  open: boolean;
  onClose: () => void;
  onRemove: (planId: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="compare-title"
      className="m-auto max-h-[90vh] w-[calc(100%-1rem)] max-w-5xl rounded-2xl border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-ink/50"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-white px-5 py-4">
        <h2 id="compare-title" className="text-lg font-bold">Compare plans</h2>
        <button type="button" onClick={onClose} aria-label="Close comparison" className="rounded-lg p-2 text-muted hover:bg-bg hover:text-ink">
          <CloseIcon />
        </button>
      </div>
      <div className="overflow-x-auto p-5">
        <table className="w-full min-w-[36rem] border-separate border-spacing-0 text-sm">
          <caption className="sr-only">Side-by-side comparison. Best value in each row is marked.</caption>
          <thead>
            <tr>
              <th scope="col" className="w-36 text-left align-bottom text-xs font-semibold text-muted">Plan</th>
              {quotes.map((q) => (
                <th key={q.plan.id} scope="col" className="px-3 pb-3 text-left align-top font-normal">
                  <span className="block text-xs font-semibold uppercase tracking-wide text-muted">{q.plan.insurer_name}</span>
                  <Link href={`/plans/${q.plan.id}`} className="block font-bold text-ink hover:text-primary">{q.plan.name}</Link>
                  <button type="button" onClick={() => onRemove(q.plan.id)} className="mt-1 text-xs font-semibold text-primary hover:underline">
                    Remove
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => {
              const scores = quotes.map((q) => r.score(q));
              const best = Math.max(...scores);
              const distinct = new Set(scores).size > 1;
              return (
                <tr key={r.label}>
                  <th scope="row" className="border-t border-line py-3 pr-3 text-left font-medium text-muted">{r.label}</th>
                  {quotes.map((q, i) => {
                    const win = distinct && scores[i] === best;
                    return (
                      <td key={q.plan.id} className="border-t border-line px-3 py-3">
                        <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${win ? "bg-success-bg font-semibold text-success" : ""}`}>
                          {win && <CheckIcon className="text-success" />}
                          {r.show(q)}
                          {win && <span className="sr-only"> (best)</span>}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            <tr>
              <th scope="row" className="border-t border-line py-3 pr-3 text-left align-top font-medium text-muted">Features</th>
              {quotes.map((q) => (
                <td key={q.plan.id} className="border-t border-line px-3 py-3 align-top">
                  <ul className="space-y-1">
                    {q.plan.features.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                </td>
              ))}
            </tr>
            <tr>
              <td className="border-t border-line" />
              {quotes.map((q) => (
                <td key={q.plan.id} className="border-t border-line px-3 py-3 align-top">
                  <AddToCart planId={q.plan.id} members={members} city={city} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </dialog>
  );
}
