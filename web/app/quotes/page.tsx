"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PlanCard from "@/components/PlanCard";
import CompareDialog from "@/components/plans/CompareDialog";
import SearchSummary, { type Search } from "@/components/plans/SearchSummary";
import { CloseIcon, noRoomLimit, ratioPct } from "@/components/plans/shared";
import { ErrorState, PageTitle, Skeleton, btn, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";
import { parseAges, saveProfile } from "@/lib/format";
import type { Quote } from "@/lib/types";

const SORTS = {
  price: { label: "Lowest price", fn: (a: Quote, b: Quote) => a.premium - b.premium },
  cover: { label: "Highest cover", fn: (a: Quote, b: Quote) => b.plan.sum_insured - a.plan.sum_insured || a.premium - b.premium },
  csr: { label: "Best claim ratio", fn: (a: Quote, b: Quote) => b.plan.claim_settlement_ratio - a.plan.claim_settlement_ratio || a.premium - b.premium },
};
type SortKey = keyof typeof SORTS;

const FILTERS = {
  copay: { label: "No co-pay", test: (q: Quote) => q.plan.copay_percent === 0 },
  room: { label: "No room-rent limit", test: (q: Quote) => noRoomLimit(q.plan) },
  wait: { label: "Pre-existing wait ≤ 36 months", test: (q: Quote) => q.plan.waiting_period_months <= 36 },
};
type FilterKey = keyof typeof FILTERS;

const MAX_COMPARE = 3;
const toggleCls = (on: boolean) =>
  `shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
    on ? "border-primary bg-primary text-white" : "border-line bg-white text-ink hover:border-primary hover:text-primary"
  }`;

/** First plan (in price order) holding the best value for each badge. */
function computeBadges(quotes: Quote[]) {
  const badges = new Map<number, string[]>();
  if (quotes.length < 2) return badges;
  const byPrice = [...quotes].sort(SORTS.price.fn);
  const pick = (label: string, score: (q: Quote) => number) => {
    const best = byPrice.reduce((a, b) => (score(b) > score(a) ? b : a));
    badges.set(best.plan.id, [...(badges.get(best.plan.id) ?? []), label]);
  };
  pick("Cheapest", (q) => -q.premium);
  pick("Most cover", (q) => q.plan.sum_insured);
  pick("Best claim ratio", (q) => ratioPct(q.plan.claim_settlement_ratio));
  return badges;
}

export default function QuotesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const agesParam = params.get("ages") ?? "";
  const city = params.get("city") ?? "";
  const sumInsured = Number(params.get("sum_insured")) || undefined;
  const members = useMemo(() => parseAges(agesParam).map((age) => ({ age })), [agesParam]);

  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [sort, setSort] = useState<SortKey>("price");
  const [filters, setFilters] = useState<Set<FilterKey>>(new Set());
  const [picks, setPicks] = useState<number[]>([]);
  const [comparing, setComparing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setError(null);
    setQuotes(null);
    try {
      const res = await api<Quote[]>("/catalog/quotes", { body: { members, city, ...(sumInsured ? { sum_insured: sumInsured } : {}) } });
      if (id === latest.current) setQuotes(res);
    } catch (e) {
      if (id === latest.current) setError(e);
    }
  }, [members, city, sumInsured]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch when the query changes
    if (members.length && city) load();
  }, [load, members.length, city]);

  const shown = useMemo(
    () => (quotes ?? []).filter((q) => [...filters].every((f) => FILTERS[f].test(q))).sort(SORTS[sort].fn),
    [quotes, filters, sort],
  );
  const badges = useMemo(() => computeBadges(quotes ?? []), [quotes]);
  const byId = useMemo(() => new Map((quotes ?? []).map((q) => [q.plan.id, q])), [quotes]);
  const picked = picks.map((id) => byId.get(id)).filter((q): q is Quote => !!q);

  function requote(s: Search) {
    saveProfile({ ages: s.ages, city: s.city, sum_insured: s.sumInsured });
    const q = new URLSearchParams({ ages: s.ages.join(","), city: s.city });
    if (s.sumInsured) q.set("sum_insured", String(s.sumInsured));
    router.replace(`/quotes?${q}`, { scroll: false });
  }
  const toggleFilter = (f: FilterKey) =>
    setFilters((cur) => {
      const next = new Set(cur);
      if (!next.delete(f)) next.add(f);
      return next;
    });
  const togglePick = (id: number) => setPicks((all) => {
      const cur = all.filter((x) => byId.has(x));
      return cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(0, MAX_COMPARE);
    });
  const removePick = (id: number) => {
    const next = picks.filter((x) => x !== id);
    setPicks(next);
    if (next.length < 2) setComparing(false);
  };

  if (!members.length || !city) {
    return (
      <div className="mx-auto max-w-md text-center">
        <PageTitle title="Get quotes" subtitle="Tell us who to cover and where you live." />
        <Link href="/#quote" className={btnGhost}>Start a quote</Link>
      </div>
    );
  }

  return (
    <div className={picked.length ? "pb-28" : ""}>
      <h1 className="animate-fade-up text-2xl font-bold tracking-tight sm:text-3xl">Your quotes</h1>
      <p className="animate-fade-up mt-1 text-muted" style={{ animationDelay: "60ms" }}>
        Prices for your family and city. Tick up to {MAX_COMPARE} plans to compare side by side.
      </p>

      <div className="animate-fade-up mt-5" style={{ animationDelay: "120ms" }}>
        <SearchSummary search={{ ages: members.map((m) => m.age), city, sumInsured }} onApply={requote} />
      </div>

      <div className="sticky top-16 z-10 -mx-4 mt-4 border-b border-line bg-bg/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="group" aria-label="Sort by" className="inline-flex rounded-xl border border-line bg-white p-1">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={sort === k}
                onClick={() => setSort(k)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${sort === k ? "bg-primary text-white" : "text-ink hover:bg-bg"}`}
              >
                {SORTS[k].label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Filters" className="flex flex-wrap gap-2">
            {(Object.keys(FILTERS) as FilterKey[]).map((k) => (
              <button key={k} type="button" aria-pressed={filters.has(k)} onClick={() => toggleFilter(k)} className={toggleCls(filters.has(k))}>
                {FILTERS[k].label}
              </button>
            ))}
          </div>
          <p className="ml-auto text-sm text-muted" aria-live="polite">
            {quotes ? (
              <>
                <b className="text-ink">{shown.length}</b> of {quotes.length} plans
              </>
            ) : (
              "Finding plans…"
            )}
          </p>
        </div>
      </div>

      <div className="mt-5">
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !quotes ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading quotes">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="space-y-3 rounded-2xl border border-line bg-white p-5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-8 w-32" />
                <Skeleton className="h-1.5 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="animate-fade-up mx-auto max-w-md rounded-2xl border border-line bg-white p-8 text-center">
            <svg aria-hidden width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="mx-auto text-muted">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5M8.5 11h5" />
            </svg>
            {quotes.length ? (
              <>
                <p className="mt-3 font-semibold text-ink">No plans match these filters</p>
                <p className="mt-1 text-sm text-muted">Try removing a filter. {quotes.length} plans are available for your search.</p>
                <button type="button" onClick={() => setFilters(new Set())} className={`${btn} mt-4`}>Clear filters</button>
              </>
            ) : (
              <>
                <p className="mt-3 font-semibold text-ink">No plans match these details</p>
                <p className="mt-1 text-sm text-muted">A lower minimum sum insured usually brings more plans in.</p>
                {sumInsured && (
                  <button type="button" onClick={() => requote({ ages: members.map((m) => m.age), city })} className={`${btn} mt-4`}>
                    Show any cover amount
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <ul key={`${sort}|${[...filters].join()}`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((q, i) => {
              const checked = picks.includes(q.plan.id);
              return (
                <li key={q.plan.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                  <PlanCard
                    plan={q.plan}
                    premium={q.premium}
                    members={members}
                    city={city}
                    badges={badges.get(q.plan.id)}
                    compare={{ checked, disabled: !checked && picked.length >= MAX_COMPARE, onChange: () => togglePick(q.plan.id) }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-8 text-sm text-muted">
        Not sure which to pick?{" "}
        <Link href="/advisor" className="font-semibold text-primary hover:underline">Ask the AI Advisor</Link>
      </p>

      {picked.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 shadow-[0_-4px_16px_rgba(20,23,31,0.08)] backdrop-blur">
          <div className="animate-fade-up mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
            <p className="text-sm font-semibold text-ink">
              Compare <span className="text-muted">({picked.length}/{MAX_COMPARE})</span>
            </p>
            <ul className="flex min-w-0 flex-1 flex-wrap gap-2">
              {picked.map((q) => (
                <li key={q.plan.id} className="inline-flex items-center gap-1 rounded-full bg-ai py-1 pl-3 pr-1 text-xs font-semibold text-primary-hover">
                  <span className="max-w-[10rem] truncate">{q.plan.name}</span>
                  <button type="button" onClick={() => removePick(q.plan.id)} aria-label={`Remove ${q.plan.name} from comparison`} className="rounded-full p-0.5 hover:bg-white">
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPicks([])} className={btnGhost}>Clear</button>
              <button type="button" onClick={() => setComparing(true)} disabled={picked.length < 2} className={btn} title={picked.length < 2 ? "Pick at least 2 plans" : undefined}>
                Compare{picked.length < 2 ? " (pick 2+)" : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      <CompareDialog quotes={picked} members={members} city={city} open={comparing && picked.length >= 2} onClose={() => setComparing(false)} onRemove={removePick} />
    </div>
  );
}
