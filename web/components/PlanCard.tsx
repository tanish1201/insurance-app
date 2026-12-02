import Link from "next/link";
import { lakhs, rupees } from "@/lib/format";
import type { Member, Plan } from "@/lib/types";
import AddToCart from "./AddToCart";
import { CheckIcon, CsrMeter, PlanPills } from "./plans/shared";
import { btnGhost } from "./ui";

export default function PlanCard({
  plan,
  premium,
  members,
  city,
  rank,
  badges = [],
  compare,
  className = "",
  style,
}: {
  plan: Plan;
  premium?: number;
  members: Member[];
  city: string;
  /** Legacy single badge; merged with `badges`. */
  rank?: string;
  badges?: string[];
  /** Shows a "Compare" checkbox when given. */
  compare?: { checked: boolean; disabled?: boolean; onChange: () => void };
  className?: string;
  style?: React.CSSProperties;
}) {
  const tags = rank ? [rank, ...badges.filter((b) => b !== rank)] : badges;
  return (
    <article
      style={style}
      className={`flex h-full flex-col rounded-2xl border bg-white p-5 transition hover:-translate-y-1 hover:border-primary hover:shadow-lg ${
        compare?.checked ? "border-primary ring-1 ring-primary" : "border-line"
      } ${className}`}
    >
      {tags.length > 0 && (
        <ul className="mb-3 flex flex-wrap gap-1.5" aria-label="Badges">
          {tags.map((t) => (
            <li key={t} className="rounded-full bg-ai px-2.5 py-0.5 text-xs font-semibold text-primary-hover">
              {t}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{plan.insurer_name}</p>
          <h3 className="mt-0.5 text-lg font-bold text-ink">
            <Link href={`/plans/${plan.id}`} className="hover:text-primary">
              {plan.name}
            </Link>
          </h3>
        </div>
        {compare && (
          <label className={`flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs font-semibold ${compare.disabled ? "cursor-not-allowed text-muted" : "cursor-pointer text-ink hover:border-primary"}`}>
            <input type="checkbox" checked={compare.checked} disabled={compare.disabled} onChange={compare.onChange} className="h-4 w-4 accent-primary" />
            Compare
          </label>
        )}
      </div>

      <p className="mt-3 text-sm text-muted">
        {premium === undefined && "from "}
        <b className="text-2xl text-ink">{rupees(premium ?? plan.base_premium)}</b>/yr · {lakhs(plan.sum_insured)} cover
      </p>

      <div className="mt-3">
        <CsrMeter ratio={plan.claim_settlement_ratio} />
      </div>
      <div className="mt-3">
        <PlanPills plan={plan} />
      </div>

      <ul className="mt-4 flex-1 space-y-1.5 text-sm text-ink">
        {plan.features.slice(0, 3).map((f) => (
          <li key={f} className="flex gap-2">
            <CheckIcon className="mt-0.5 text-success" />
            {f}
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-start">
        <Link href={`/plans/${plan.id}`} className={btnGhost}>
          Details
        </Link>
        <AddToCart planId={plan.id} members={members} city={city} />
      </div>
    </article>
  );
}
