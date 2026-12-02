"use client";
import Link from "next/link";
import { useState } from "react";
import { csr, lakhs, rupees } from "@/lib/format";
import type { Plan } from "@/lib/types";

const TIERS = [
  { key: "budget", label: "Budget", hint: "Up to ₹5 L cover", test: (p: Plan) => p.sum_insured <= 500_000 },
  { key: "balanced", label: "Balanced", hint: "₹5–10 L cover", test: (p: Plan) => p.sum_insured > 500_000 && p.sum_insured <= 1_000_000 },
  { key: "premium", label: "Premium", hint: "Above ₹10 L cover", test: (p: Plan) => p.sum_insured > 1_000_000 },
] as const;

const SORTS = {
  price: { label: "Lowest price", fn: (a: Plan, b: Plan) => a.base_premium - b.base_premium },
  cover: { label: "Highest cover", fn: (a: Plan, b: Plan) => b.sum_insured - a.sum_insured },
  csr: { label: "Best claim ratio", fn: (a: Plan, b: Plan) => b.claim_settlement_ratio - a.claim_settlement_ratio },
};

export default function PlanExplorer({ plans }: { plans: Plan[] }) {
  const [tier, setTier] = useState<(typeof TIERS)[number]["key"]>("balanced");
  const [sort, setSort] = useState<keyof typeof SORTS>("price");
  if (!plans.length) return null;

  const current = TIERS.find((t) => t.key === tier)!;
  const shown = plans.filter(current.test).sort(SORTS[sort].fn);

  return (
    <section aria-labelledby="explore-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="explore-title" className="scroll-mt-24 text-2xl font-bold tracking-tight sm:text-3xl">Explore plans</h2>
          <p className="mt-1 text-muted">Starting prices for one adult under 30. Get a quote for your family&apos;s exact price.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm text-ink">
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
      </div>

      <div role="tablist" aria-label="Plan tiers" className="mt-5 inline-flex rounded-xl border border-line bg-white p-1">
        {TIERS.map((t) => {
          const active = t.key === tier;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={active}
              onClick={() => setTier(t.key)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors sm:px-4 ${active ? "bg-primary text-white" : "text-ink hover:bg-bg"}`}
            >
              {t.label} <span className={`font-normal ${active ? "text-white/80" : "text-muted"}`}>({plans.filter(t.test).length})</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">{current.hint}</p>

      <ul role="tabpanel" key={tier + sort} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p, i) => {
          const ratio = p.claim_settlement_ratio <= 1 ? p.claim_settlement_ratio * 100 : p.claim_settlement_ratio;
          return (
            <li key={p.id} className="animate-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
              <Link
                href={`/plans/${p.id}`}
                className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-1 hover:border-primary hover:shadow-lg"
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">{p.insurer_name}</span>
                <span className="mt-0.5 text-lg font-bold text-ink group-hover:text-primary">{p.name}</span>
                <span className="mt-3 text-sm text-muted">
                  from <b className="text-xl text-ink">{rupees(p.base_premium)}</b>/yr · {lakhs(p.sum_insured)} cover
                </span>
                <span className="mt-4 block text-xs text-muted">Claim settlement ratio <b className="text-ink">{csr(p.claim_settlement_ratio)}</b></span>
                <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-bg">
                  <span className="block h-full rounded-full bg-success" style={{ width: `${ratio}%` }} />
                </span>
                <span className="mt-4 flex flex-wrap gap-1.5 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${p.copay_percent ? "bg-warn-bg text-warn" : "bg-success-bg text-success"}`}>
                    {p.copay_percent ? `${p.copay_percent}% co-pay` : "No co-pay"}
                  </span>
                  <span className="rounded-full bg-bg px-2 py-0.5 text-ink">{p.room_rent_limit}</span>
                  <span className="rounded-full bg-bg px-2 py-0.5 text-ink">PED wait {p.waiting_period_months} mo</span>
                </span>
                <span className="mt-auto pt-4 text-sm font-semibold text-primary">View plan and AI summary →</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
