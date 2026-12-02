"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/buy/icons";
import { Toast, useFlash } from "@/components/feedback";
import { ErrorState, InlineError, PageTitle, Skeleton, Spinner, btn, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";
import { useRequireAuth } from "@/lib/auth";
import { lakhs, membersLabel, rupees } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import type { CartItem, Order } from "@/lib/types";

const Best = () => <span className="ml-2 rounded-full bg-success-bg px-2 py-0.5 text-xs font-semibold text-success">Best</span>;

function CartSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-white p-5" role="status" aria-label="Loading cart">
      <div className="grid grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyCart() {
  return (
    <div className="animate-fade-up rounded-2xl border border-line bg-white px-6 py-12 text-center">
      <svg aria-hidden className="mx-auto h-28 w-28 text-primary" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="60" cy="60" r="54" className="text-ai" stroke="currentColor" fill="currentColor" />
        <path d="M30 38h10l9 38h34l8-28H44" />
        <circle cx="54" cy="88" r="4" />
        <circle cx="78" cy="88" r="4" />
        <path d="M66 54v14M59 61h14" className="text-muted" stroke="currentColor" />
      </svg>
      <h2 className="mt-4 text-lg font-bold text-ink">Your cart is empty</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Add a few plans to compare premiums and cover side by side, then check out the one you like.</p>
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Link href="/#quote" className={btn}>Get quotes</Link>
        <Link href="/advisor" className={btnGhost}>Ask the AI Advisor</Link>
      </div>
    </div>
  );
}

export default function CartPage() {
  const user = useRequireAuth("customer");
  const cart = useApi<{ items: CartItem[] }>(user ? "/cart" : null);
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [toast, setToast] = useFlash();

  async function remove(item: CartItem) {
    setBusy(item.plan_id);
    setError(null);
    try {
      cart.setData(await api<{ items: CartItem[] }>(`/cart/items/${item.plan_id}`, { method: "DELETE" }));
      setToast(`Removed ${item.plan_name} from your cart`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function checkout(planId: number) {
    setBusy(planId);
    setError(null);
    try {
      const order = await api<Order>("/orders/checkout", { body: { plan_id: planId } });
      router.push(`/checkout/${order.id}`);
    } catch (e) {
      setError(e);
      setBusy(null);
    }
  }

  const items = cart.data?.items ?? [];
  const many = items.length > 1;
  const minPremium = Math.min(...items.map((i) => i.premium));
  const maxCover = Math.max(...items.map((i) => i.sum_insured));
  const total = items.reduce((s, i) => s + i.premium, 0);
  const rows: [string, (i: CartItem) => React.ReactNode][] = [
    ["Annual premium", (i) => (
      <span className="inline-flex flex-wrap items-center">
        <span className="text-lg font-bold text-ink">{rupees(i.premium)}</span>
        <span className="ml-0.5 text-muted">/yr</span>
        {many && i.premium === minPremium && <Best />}
      </span>
    )],
    ["Sum insured", (i) => (
      <span className="inline-flex flex-wrap items-center font-semibold text-ink">
        {lakhs(i.sum_insured)}
        {many && i.sum_insured === maxCover && <Best />}
      </span>
    )],
    ["Members", (i) => membersLabel(i.members)],
    ["City", (i) => i.city],
  ];

  return (
    <div>
      <PageTitle
        title="Your cart"
        subtitle={many ? "Compare your shortlisted plans side by side." : items.length ? "Review your plan, then check out." : undefined}
      />
      {!user || (!cart.data && !cart.error) ? (
        <CartSkeleton />
      ) : cart.error ? (
        <ErrorState error={cart.error} onRetry={cart.reload} />
      ) : items.length === 0 ? (
        <EmptyCart />
      ) : (
        <div className="space-y-4">
          <InlineError error={error} />
          <div className="animate-fade-up max-h-[75vh] overflow-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[36rem] border-separate border-spacing-0 text-left text-sm">
              <caption className="sr-only">Plans in your cart, compared</caption>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 top-0 z-20 w-36 border-b border-line bg-white p-4 align-bottom text-xs font-semibold uppercase tracking-wide text-muted">
                    {items.length} {many ? "plans" : "plan"}
                  </th>
                  {items.map((i) => (
                    <th key={i.plan_id} scope="col" className="sticky top-0 z-10 min-w-48 border-b border-line bg-white p-4 align-top font-normal">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{i.insurer_name}</p>
                          <Link href={`/plans/${i.plan_id}`} className="text-base font-bold text-ink hover:text-primary hover:underline">
                            {i.plan_name}
                          </Link>
                        </div>
                        <button
                          type="button"
                          onClick={() => remove(i)}
                          disabled={busy !== null}
                          aria-label={`Remove ${i.plan_name}`}
                          className="-mr-1 rounded-lg p-1.5 text-muted transition-colors hover:bg-danger-bg hover:text-danger disabled:opacity-50"
                        >
                          {busy === i.plan_id ? <Spinner className="h-4 w-4" /> : <Icon name="x" className="h-4 w-4" />}
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, render]) => (
                  <tr key={name} className="transition-colors hover:bg-bg/60">
                    <th scope="row" className="sticky left-0 z-10 border-b border-line bg-white p-4 font-medium text-muted">
                      {name}
                    </th>
                    {items.map((i) => (
                      <td key={i.plan_id} className="border-b border-line p-4 text-ink">
                        {render(i)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="sticky left-0 z-10 bg-white p-4" />
                  {items.map((i) => (
                    <td key={i.plan_id} className="p-4">
                      <button type="button" onClick={() => checkout(i.plan_id)} disabled={busy !== null} className={`${btn} w-full`}>
                        {busy === i.plan_id && <Spinner className="h-4 w-4" />} Checkout
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-1 rounded-2xl border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">
              Total if you buy all {items.length} {many ? "plans" : "plan"}
              <span className="block text-xs">Each plan is checked out and paid separately.</span>
            </p>
            <p className="text-2xl font-bold text-ink">
              {rupees(total)}
              <span className="text-sm font-normal text-muted">/yr</span>
            </p>
          </div>
        </div>
      )}
      <Toast message={toast} />
    </div>
  );
}
