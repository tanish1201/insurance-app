import { csr } from "@/lib/format";
import type { Plan } from "@/lib/types";

/** claim_settlement_ratio as a 0–100 number. */
export const ratioPct = (r: number) => (r <= 1 ? r * 100 : r);
export const noRoomLimit = (p: Plan) => /no limit/i.test(p.room_rent_limit);
/** Higher is better: no limit > single private room > percentage cap. */
export const roomScore = (p: Plan) => (noRoomLimit(p) ? 2 : /single|private/i.test(p.room_rent_limit) ? 1 : 0);

function Icon({ d, className = "" }: { d: string; className?: string }) {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      <path d={d} />
    </svg>
  );
}
export const CheckIcon = ({ className = "text-success" }: { className?: string }) => <Icon d="M5 12l5 5L20 7" className={className} />;
export const AlertIcon = ({ className = "text-warn" }: { className?: string }) => (
  <Icon d="M12 3.5l9 16H3zM12 10v4M12 17v.01" className={className} />
);
export const CloseIcon = ({ className = "" }: { className?: string }) => <Icon d="M6 6l12 12M18 6L6 18" className={className} />;
export const ChevronIcon = ({ className = "" }: { className?: string }) => <Icon d="M6 9l6 6 6-6" className={className} />;

export function CsrMeter({ ratio, label = "Claim settlement ratio" }: { ratio: number; label?: string }) {
  return (
    <div>
      <p className="text-xs text-muted">
        {label} <b className="text-ink">{csr(ratio)}</b>
      </p>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratioPct(ratio))}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg"
      >
        <div className="h-full rounded-full bg-success" style={{ width: `${ratioPct(ratio)}%` }} />
      </div>
    </div>
  );
}

export function PlanPills({ plan }: { plan: Plan }) {
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <span className={`rounded-full px-2 py-0.5 ${plan.copay_percent ? "bg-warn-bg text-warn" : "bg-success-bg text-success"}`}>
        {plan.copay_percent ? `${plan.copay_percent}% co-pay` : "No co-pay"}
      </span>
      <span className={`rounded-full px-2 py-0.5 ${noRoomLimit(plan) ? "bg-success-bg text-success" : "bg-bg text-ink"}`}>
        {noRoomLimit(plan) ? "No room-rent limit" : plan.room_rent_limit}
      </span>
      <span className="rounded-full bg-bg px-2 py-0.5 text-ink">PED wait {plan.waiting_period_months} mo</span>
    </div>
  );
}
