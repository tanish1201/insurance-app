"use client";
import { csr, rupees } from "@/lib/format";
import type { Plan } from "@/lib/types";
import { useCountUp, useInView } from "@/components/motion";

function Stat({ value, format, label }: { value: number; format: (n: number) => string; label: string }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  const n = useCountUp(value, inView);
  return (
    <div ref={ref} className="rounded-2xl border border-line bg-white px-5 py-4">
      <p className="text-2xl font-bold tabular-nums text-ink sm:text-3xl">{format(n)}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

export default function Stats({ plans }: { plans: Plan[] }) {
  if (!plans.length) return null;
  const insurers = new Set(plans.map((p) => p.insurer_id)).size;
  const cheapest = Math.min(...plans.map((p) => p.base_premium));
  const bestCsr = Math.max(...plans.map((p) => p.claim_settlement_ratio));
  const whole = (n: number) => String(Math.round(n));
  return (
    <section aria-label="Marketplace at a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat value={plans.length} format={whole} label="Health plans to compare" />
      <Stat value={insurers} format={whole} label="Insurers on the marketplace" />
      <Stat value={cheapest} format={(n) => rupees(n)} label="Lowest starting premium /yr" />
      <Stat value={bestCsr} format={(n) => csr(n)} label="Best claim settlement ratio" />
    </section>
  );
}
