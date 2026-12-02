"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import AddToCart from "@/components/AddToCart";
import { CITIES } from "@/components/QuoteForm";
import AskPolicy from "@/components/plans/AskPolicy";
import PolicyClauses from "@/components/plans/PolicyClauses";
import { AlertIcon, CheckIcon, CsrMeter, noRoomLimit } from "@/components/plans/shared";
import { AiBadge, AiFootnote, Card, ErrorState, Skeleton, input, label } from "@/components/ui";
import { api } from "@/lib/api";
import { lakhs, loadProfile, parseAges, rupees } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { PlanDetail, PlanSummary, Quote } from "@/lib/types";

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const plan = useApi<PlanDetail>(`/catalog/plans/${id}`);

  if (plan.error) return <ErrorState error={plan.error} onRetry={plan.reload} />;
  if (!plan.data) return <PageSkeleton />;
  const p = plan.data;

  const tile = "rounded-xl border border-line bg-bg/60 px-4 py-3";
  const facts: [string, string, string?][] = [
    ["Sum insured", lakhs(p.sum_insured)],
    ["Starting premium", `${rupees(p.base_premium)}/yr`],
    ["Co-pay", p.copay_percent ? `${p.copay_percent}%` : "None", p.copay_percent ? "text-warn" : "text-success"],
    ["Room rent", p.room_rent_limit, noRoomLimit(p) ? "text-success" : undefined],
    ["Pre-existing wait", `${p.waiting_period_months} months`],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="plan-title" className="animate-fade-up rounded-2xl border border-line bg-white p-5 sm:p-7 lg:col-start-1 lg:row-start-1">
        <Link href="/quotes" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }} className="text-sm font-semibold text-primary hover:underline">
          ← Back
        </Link>
        <p className="mt-3 text-sm font-semibold uppercase tracking-wide text-muted">{p.insurer_name}</p>
        <h1 id="plan-title" className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{p.name}</h1>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {p.features.map((f) => (
            <li key={f} className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2.5 py-1 text-xs font-medium text-success">
              <CheckIcon className="h-3.5 w-3.5 text-success" /> {f}
            </li>
          ))}
        </ul>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {facts.map(([k, v, cls], i) => (
            <div key={k} className={`animate-fade-up ${tile}`} style={{ animationDelay: `${100 + i * 60}ms` }}>
              <dt className="text-xs text-muted">{k}</dt>
              <dd className={`mt-0.5 font-semibold ${cls ?? "text-ink"}`}>{v}</dd>
            </div>
          ))}
          <div className={`animate-fade-up ${tile}`} style={{ animationDelay: `${100 + facts.length * 60}ms` }}>
            <dt className="sr-only">Claim settlement ratio</dt>
            <dd><CsrMeter ratio={p.claim_settlement_ratio} label="Claims settled" /></dd>
          </div>
        </dl>
        <Link href={`/compare?plans=${p.id}`} className="mt-5 inline-block text-sm font-semibold text-primary hover:underline">
          Compare with other plans →
        </Link>
      </section>

      <aside aria-label="Your price" className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <BuyBox planId={p.id} basePremium={p.base_premium} />
      </aside>

      <div className="space-y-6 lg:col-start-1 lg:row-start-2">
        <AiSummary id={id} />
        <AskPolicy planId={id} />
        <PolicyClauses text={p.policy_text} />
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]" role="status" aria-label="Loading plan">
      <div className="space-y-4 rounded-2xl border border-line bg-white p-7">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-9 w-2/3" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}
        </div>
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

function AiSummary({ id }: { id: string }) {
  const s = useApi<PlanSummary>(`/ai/plans/${id}/summary`);
  return (
    <section className="rounded-2xl border border-line bg-white p-5" aria-labelledby="ai-summary" aria-busy={s.loading}>
      <h2 id="ai-summary" className="flex items-center gap-2 text-lg font-bold">
        <AiBadge /> AI summary
      </h2>
      {s.error ? (
        <div className="mt-3"><ErrorState error={s.error} onRetry={s.reload} /></div>
      ) : !s.data ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-2/3" />
          <div className="grid gap-4 pt-3 sm:grid-cols-2">
            {[0, 1].map((k) => (
              <div key={k} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
              </div>
            ))}
          </div>
          <span className="sr-only">Reading the policy…</span>
        </div>
      ) : (
        <div className="animate-fade-up">
          <p className="mt-3 text-sm leading-relaxed text-ink">{s.data.summary}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-success-bg/60 p-4">
              <h3 className="text-sm font-semibold text-success">Highlights</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-ink">
                {s.data.highlights.map((h) => (
                  <li key={h} className="flex gap-2"><CheckIcon className="mt-0.5 text-success" /> {h}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-warn-bg/70 p-4">
              <h3 className="text-sm font-semibold text-warn">Watch out for</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-ink">
                {s.data.watch_outs.map((h) => (
                  <li key={h} className="flex gap-2"><AlertIcon className="mt-0.5 text-warn" /> {h}</li>
                ))}
              </ul>
            </div>
          </div>
          <AiFootnote source={s.data.source} />
        </div>
      )}
    </section>
  );
}

function BuyBox({ planId, basePremium }: { planId: number; basePremium: number }) {
  const [ages, setAges] = useState("");
  const [city, setCity] = useState("");
  const [priced, setPriced] = useState<{ key: string; premium: number | null } | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const p = loadProfile();
    if (!p) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from last quote search
    setAges(p.ages.join(", "));
    setCity(p.city);
  }, []);

  const agesList = parseAges(ages);
  const members = agesList.map((age) => ({ age }));
  const ready = members.length > 0 && !!city.trim();
  const key = `${agesList.join(",")}|${city.trim()}`;
  const pricing = ready && priced?.key !== key;
  const premium = priced?.premium ?? null;

  // Debounced re-quote whenever members or city change.
  useEffect(() => {
    if (!ready) return;
    const id = ++latest.current;
    const t = setTimeout(async () => {
      let premium: number | null = null;
      try {
        const [r] = await api<Quote[]>("/catalog/quotes", { body: { members, city: city.trim(), plan_ids: [planId] } });
        premium = r?.premium ?? null;
      } catch {}
      if (id === latest.current) setPriced({ key, premium });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` captures members + city
  }, [key, planId]);

  return (
    <Card className="animate-fade-up space-y-4 p-5 shadow-sm">
      <h2 className="text-lg font-bold">Your price</h2>
      <div aria-live="polite" className="rounded-xl bg-ai px-4 py-3">
        {!ready ? (
          <p className="text-sm text-primary-hover">
            From <b className="text-xl text-ink">{rupees(basePremium)}</b>/yr. Enter ages and city for your exact price.
          </p>
        ) : pricing && premium === null ? (
          <Skeleton className="h-8 w-36 bg-white/70" />
        ) : premium !== null ? (
          <p className={`text-sm text-primary-hover transition-opacity ${pricing ? "opacity-60" : ""}`}>
            <b className="text-3xl tabular-nums text-ink">{rupees(premium)}</b>/yr
            <span className="block text-xs">for {members.length} {members.length === 1 ? "member" : "members"} in {city.trim()}</span>
          </p>
        ) : (
          <p className="text-sm text-danger">Couldn&apos;t price this plan right now.</p>
        )}
      </div>
      <div>
        <label htmlFor="buy-ages" className={label}>Members&apos; ages</label>
        <input id="buy-ages" inputMode="numeric" value={ages} onChange={(e) => setAges(e.target.value)} placeholder="e.g. 34, 31, 4" className={input} />
        {agesList.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Members">
            {agesList.map((a, i) => (
              <li key={i} className="rounded-full bg-bg px-2.5 py-0.5 text-xs font-semibold text-ink">{a} yrs</li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <label htmlFor="buy-city" className={label}>City</label>
        <input id="buy-city" list="buy-cities" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune" className={input} />
        <datalist id="buy-cities">
          {CITIES.map((c) => <option key={c} value={c} />)}
        </datalist>
      </div>
      <AddToCart key={key} planId={planId} members={members} city={city} className="[&_button]:w-full" />
      <p className="text-xs text-muted">Secure checkout. Policy number issued instantly after payment.</p>
    </Card>
  );
}
