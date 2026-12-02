"use client";
import Link from "next/link";
import { useCallback, useState } from "react";
import { timeAgo } from "@/components/Bell";
import { Toast, useFlash } from "@/components/feedback";
import AddPlanPanel from "@/components/insurer/AddPlanPanel";
import { Kpi, PremiumChart } from "@/components/insurer/Charts";
import { ErrorState, Skeleton, StatusPill, btn } from "@/components/ui";
import { useRequireAuth } from "@/lib/auth";
import { csr, formatDate, lakhs, membersLabel, rupees } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Plan, PlanDetail, Sales } from "@/lib/types";

const PLUS = "M12 5v14M5 12h14";
const whole = (n: number) => String(Math.round(n));

export default function InsurerPage() {
  const user = useRequireAuth("insurer");
  const sales = useApi<Sales>(user ? "/orders/insurer/sales" : null);
  const plans = useApi<Plan[]>(user ? "/catalog/insurer/plans" : null);
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useFlash(4000);
  const [now] = useState(() => Date.now());
  const closePanel = useCallback(() => setAdding(false), []);
  const reloadPlans = plans.reload;
  const onAdded = useCallback(
    (p: PlanDetail) => {
      setAdding(false);
      setToast(`"${p.name}" is now live in the marketplace.`);
      reloadPlans();
    },
    [setToast, reloadPlans],
  );

  const s = sales.data;
  const avg = s && s.total_policies ? s.total_premium / s.total_policies : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="animate-fade-up">
          <p className="text-sm font-semibold text-primary">Insurer dashboard</p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{user ? `Welcome back, ${user.name.split(" ")[0]}` : "Welcome back"}</h1>
          <p className="mt-1 text-muted">Sales of your plans and what you have listed on the marketplace.</p>
        </div>
        <button type="button" onClick={() => setAdding(true)} disabled={!user} className={`${btn} animate-fade-up`} aria-haspopup="dialog">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d={PLUS} />
          </svg>
          Add plan
        </button>
      </div>

      <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s && plans.data ? (
          <>
            <Kpi value={s.total_policies} format={whole} label="Active policies" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4" />
            <Kpi value={s.total_premium} format={rupees} label="Total premium" d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10" delay={70} />
            <Kpi value={avg} format={rupees} label="Average premium" d="M3 3v18h18M7 15l4-4 3 3 5-6" delay={140} />
            <Kpi value={plans.data.length} format={whole} label="Plans listed" d="M3 7h18M3 12h18M3 17h18" delay={210} />
          </>
        ) : (
          !sales.error && [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)
        )}
      </section>

      {sales.error ? (
        <ErrorState error={sales.error} onRetry={sales.reload} />
      ) : (
        <section aria-label="Sales" className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
          {s ? <PremiumChart rows={s.by_plan} /> : <Skeleton className="h-72 rounded-2xl" />}
          {s ? (
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="px-5 pt-5">
                <h2 id="recent-h" className="font-semibold text-ink">Recent orders</h2>
                <p className="text-sm text-muted">Latest {s.recent.length} active policies</p>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table aria-labelledby="recent-h" className="w-full min-w-[34rem] text-left text-sm">
                  <thead>
                    <tr className="border-y border-line bg-bg/60 text-xs uppercase tracking-wide text-muted">
                      {["Plan", "Members", "City", "Premium", "Status", "When"].map((h) => (
                        <th key={h} scope="col" className={`px-4 py-2.5 font-semibold ${h === "Premium" ? "text-right" : ""}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {s.recent.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-muted">No orders yet.</td>
                      </tr>
                    ) : (
                      s.recent.map((o) => (
                        <tr key={o.id} className="border-b border-line transition-colors last:border-0 hover:bg-bg/60">
                          <td className="px-4 py-3">
                            <span className="block font-medium text-ink">{o.plan_name}</span>
                            {o.policy_number && <span className="font-mono text-xs text-muted">{o.policy_number}</span>}
                          </td>
                          <td className="px-4 py-3 text-muted">{membersLabel(o.members)}</td>
                          <td className="px-4 py-3 text-muted">{o.city}</td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">{rupees(o.premium)}</td>
                          <td className="px-4 py-3"><StatusPill status={o.status} /></td>
                          <td className="whitespace-nowrap px-4 py-3 text-muted">
                            <time dateTime={o.created_at} title={formatDate(o.created_at)}>{timeAgo(o.created_at, now)}</time>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Skeleton className="h-72 rounded-2xl" />
          )}
        </section>
      )}

      <section aria-labelledby="plans-h" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="plans-h" className="text-xl font-bold tracking-tight text-ink">Your plans</h2>
          <button type="button" onClick={plans.reload} disabled={plans.loading} className="rounded text-sm font-semibold text-primary hover:underline disabled:text-muted">
            {plans.loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        {plans.error ? (
          <ErrorState error={plans.error} onRetry={plans.reload} />
        ) : !plans.data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
          </div>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.data.map((p, i) => (
              <li key={p.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                <Link
                  href={`/plans/${p.id}`}
                  className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-1 hover:border-primary hover:shadow-lg"
                >
                  <span className="text-lg font-bold text-ink group-hover:text-primary">{p.name}</span>
                  <span className="mt-2 text-sm text-muted">
                    <b className="text-xl text-ink">{rupees(p.base_premium)}</b>/yr base · {lakhs(p.sum_insured)} cover
                  </span>
                  <span className="mt-4 flex flex-wrap gap-1.5 text-xs">
                    <span className={`rounded-full px-2 py-0.5 ${p.copay_percent ? "bg-warn-bg text-warn" : "bg-success-bg text-success"}`}>
                      {p.copay_percent ? `${p.copay_percent}% co-pay` : "No co-pay"}
                    </span>
                    <span className="rounded-full bg-bg px-2 py-0.5 text-ink">{p.room_rent_limit}</span>
                    <span className="rounded-full bg-bg px-2 py-0.5 text-ink">PED wait {p.waiting_period_months} mo</span>
                  </span>
                  <span className="mt-auto flex items-center justify-between pt-4 text-xs text-muted">
                    <span>{p.features.length} features · CSR {csr(p.claim_settlement_ratio)}</span>
                    <span className="font-semibold text-primary">View →</span>
                  </span>
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => setAdding(true)}
                aria-haspopup="dialog"
                className="flex h-full min-h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-sm font-semibold text-muted transition hover:border-primary hover:text-primary"
              >
                <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d={PLUS} />
                </svg>
                Add a new plan
              </button>
            </li>
          </ul>
        )}
      </section>

      <AddPlanPanel open={adding} onClose={closePanel} onAdded={onAdded} />
      <Toast message={toast} tone="success" />
    </div>
  );
}
