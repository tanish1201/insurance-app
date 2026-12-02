"use client";
import { useCountUp, useInView } from "@/components/motion";
import { rupees } from "@/lib/format";
import type { Sales } from "@/lib/types";

export function Kpi({ value, format, label, d, delay = 0 }: { value: number; format: (n: number) => string; label: string; d: string; delay?: number }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const n = useCountUp(value, inView);
  return (
    <div ref={ref} className="animate-fade-up rounded-2xl border border-line bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-md" style={{ animationDelay: `${delay}ms` }}>
      <span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-ai text-primary">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={d} />
        </svg>
      </span>
      <p className="mt-3 text-2xl font-bold tabular-nums text-ink sm:text-3xl">
        <span aria-hidden>{format(n)}</span>
        <span className="sr-only">{format(value)}</span>
      </p>
      <p className="mt-0.5 text-sm text-muted">{label}</p>
    </div>
  );
}

/** Horizontal bars of premium by plan, direct-labelled; each row is readable text for screen readers. */
export function PremiumChart({ rows }: { rows: Sales["by_plan"] }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const sorted = [...rows].sort((a, b) => b.premium - a.premium);
  const max = Math.max(1, ...sorted.map((r) => r.premium));
  return (
    <div ref={ref} className="rounded-2xl border border-line bg-white p-5">
      <h3 id="chart-h" className="font-semibold text-ink">Premium by plan</h3>
      <p className="text-sm text-muted">Active policies only</p>
      {sorted.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No sales yet. Premium per plan appears here once policies are bought.</p>
      ) : (
        <ul aria-labelledby="chart-h" className="mt-5 space-y-4">
          {sorted.map((r, i) => {
            const pct = (r.premium / max) * 100;
            return (
              <li key={r.plan_id} title={`${r.plan_name}: ${rupees(r.premium)} from ${r.policies} ${r.policies === 1 ? "policy" : "policies"}`}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-ink">{r.plan_name}</span>
                  <span className="shrink-0 tabular-nums text-ink">
                    <b>{rupees(r.premium)}</b>{" "}
                    <span className="text-muted">
                      · {r.policies} {r.policies === 1 ? "policy" : "policies"}
                    </span>
                  </span>
                </div>
                <div aria-hidden className="mt-1.5 h-3 rounded-r bg-bg">
                  <div
                    className="h-full rounded-r bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
                    style={{ width: inView ? `${Math.max(pct, 1)}%` : 0, transitionDelay: `${i * 80}ms` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
