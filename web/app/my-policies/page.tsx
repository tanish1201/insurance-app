"use client";
import Link from "next/link";
import { Icon } from "@/components/buy/icons";
import { useCountUp } from "@/components/motion";
import { ErrorState, PageTitle, Skeleton, StatusPill, btn, btnGhost } from "@/components/ui";
import { useRequireAuth } from "@/lib/auth";
import { formatDate, membersLabel, rupees } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { Order } from "@/lib/types";

function Stat({ label, value, format, delay }: { label: string; value: number; format: (n: number) => string; delay: number }) {
  const n = useCountUp(value, true);
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-white p-5" style={{ animationDelay: `${delay}ms` }}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-ink sm:text-3xl">
        <span aria-hidden>{format(Math.round(n))}</span>
        <span className="sr-only">{format(value)}</span>
      </p>
    </div>
  );
}

function PolicyCard({ o, delay }: { o: Order; delay: number }) {
  return (
    <article className="animate-fade-up flex h-full flex-col rounded-2xl bg-ink p-6 text-white transition hover:-translate-y-0.5 hover:shadow-lg" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-white/70">{o.insurer_name}</p>
        <span className="rounded-full bg-success-bg px-2.5 py-0.5 text-xs font-semibold text-success">Active</span>
      </div>
      <p className="mt-1 text-lg font-bold">{o.plan_name}</p>
      <p className="mt-6 text-xs text-white/70">Policy number</p>
      <p className="font-mono text-lg font-semibold tracking-wider sm:text-xl">{o.policy_number}</p>
      <dl className="mt-auto grid grid-cols-2 gap-3 pt-6 text-sm">
        <div>
          <dt className="text-xs text-white/70">Members</dt>
          <dd>{membersLabel(o.members)}</dd>
        </div>
        <div className="text-right">
          <dt className="text-xs text-white/70">Premium</dt>
          <dd className="font-semibold">{rupees(o.premium)}/yr</dd>
        </div>
        <div>
          <dt className="text-xs text-white/70">City</dt>
          <dd>{o.city}</dd>
        </div>
        <div className="text-right">
          <dt className="text-xs text-white/70">Since</dt>
          <dd>{formatDate(o.created_at)}</dd>
        </div>
      </dl>
    </article>
  );
}

export default function MyPoliciesPage() {
  const user = useRequireAuth("customer");
  const orders = useApi<Order[]>(user ? "/orders" : null);

  if (orders.error) return <ErrorState error={orders.error} onRetry={orders.reload} />;

  const all = orders.data;
  const active = all?.filter((o) => o.status === "ACTIVE") ?? [];
  const open = all?.filter((o) => o.status !== "ACTIVE") ?? [];

  return (
    <div className="space-y-8">
      <PageTitle title="My policies" subtitle="Your active cover and any orders waiting for payment." />

      {!all ? (
        <div className="space-y-6" role="status" aria-label="Loading policies">
          <div className="grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}
          </div>
        </div>
      ) : all.length === 0 ? (
        <div className="animate-fade-up rounded-2xl border border-line bg-white px-6 py-12 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-ai text-primary-hover">
            <Icon name="shield" className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-ink">No policies yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Compare plans for your family and buy online. Your policy shows up here the moment it&apos;s issued.</p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link href="/#quote" className={btn}>Get quotes</Link>
            <Link href="/advisor" className={btnGhost}>Ask the AI Advisor</Link>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-3">
            <Stat label="Active policies" value={active.length} format={String} delay={0} />
            <Stat label="Total annual premium" value={active.reduce((s, o) => s + o.premium, 0)} format={rupees} delay={80} />
            <Stat label="People covered" value={active.reduce((s, o) => s + o.members.length, 0)} format={String} delay={160} />
          </section>

          <section aria-labelledby="active-title">
            <h2 id="active-title" className="text-lg font-bold text-ink">Active policies</h2>
            {active.length ? (
              <ul className="mt-3 grid gap-4 md:grid-cols-2">
                {active.map((o, i) => (
                  <li key={o.id}>
                    <PolicyCard o={o} delay={120 + i * 80} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">None yet. Complete a payment below to activate your cover.</p>
            )}
          </section>

          {open.length > 0 && (
            <section aria-labelledby="open-title">
              <h2 id="open-title" className="text-lg font-bold text-ink">Awaiting payment</h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                {open.map((o) => (
                  <li key={o.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-ink">{o.plan_name}</p>
                        <StatusPill status={o.status} />
                      </div>
                      <p className="mt-0.5 text-sm text-muted">
                        {o.insurer_name} · {rupees(o.premium)}/yr · Order #{o.id} · {formatDate(o.created_at)}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {o.proposal_complete ? `Proposal submitted. ${o.underwriting_note ?? ""}` : "Proposal form not filled in yet."}
                      </p>
                    </div>
                    <Link href={`/checkout/${o.id}`} className={`${btnGhost} shrink-0`}>
                      {!o.proposal_complete ? "Complete proposal" : o.status === "FAILED" ? "Retry payment" : "Complete payment"}
                      <Icon name="arrow" className="h-4 w-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
