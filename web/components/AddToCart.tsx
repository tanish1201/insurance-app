"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Member } from "@/lib/types";
import { Toast, useFlash } from "./feedback";
import { InlineError, Spinner, btn } from "./ui";

/** "Add to cart" button. Sends signed-out users to /login and back; confirms with a Toast. */
export default function AddToCart({
  planId,
  members,
  city,
  className = "",
  onAdded,
}: {
  planId: number;
  members: Member[];
  city: string;
  className?: string;
  onAdded?: () => void;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [toast, setToast] = useFlash();

  async function add() {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    if (!members.length || !city.trim()) {
      setError(new Error("Enter members' ages and a city first."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/cart/items", { body: { plan_id: planId, members, city: city.trim() } });
      setAdded(true);
      setToast("Added to cart");
      onAdded?.();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (user?.role === "insurer") return <p className="text-xs text-muted">Log in as a customer to buy.</p>;

  return (
    <div className={`space-y-2 ${className}`}>
      {added ? (
        <div className="flex min-h-10 flex-wrap items-center gap-3 text-sm">
          <span className="inline-flex items-center gap-1.5 font-semibold text-success">
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l5 5L20 7" />
            </svg>
            In your cart
          </span>
          <Link href="/cart" className="font-semibold text-primary hover:underline">
            View cart
          </Link>
        </div>
      ) : (
        <button type="button" onClick={add} disabled={busy} className={`${btn} w-full sm:w-auto`}>
          {busy && <Spinner className="h-4 w-4" />}
          {user ? "Add to cart" : "Log in to add to cart"}
        </button>
      )}
      <InlineError error={error} />
      <Toast message={toast} tone="success" />
    </div>
  );
}
