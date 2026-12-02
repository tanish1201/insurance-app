"use client";
import { useEffect, useState } from "react";

/** A message that clears itself after `ms`. Usage: const [toast, setToast] = useFlash(); */
export function useFlash(ms = 3000) {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), ms);
    return () => clearTimeout(t);
  }, [message, ms]);
  return [message, setMessage] as const;
}

/** Top-centre confirmation, e.g. "Added to cart" (top, so it never covers bottom bars). */
export function Toast({ message, tone = "ink" }: { message: string | null; tone?: "ink" | "success" | "danger" }) {
  if (!message) return null;
  const bg = { ink: "bg-ink", success: "bg-success", danger: "bg-danger" }[tone];
  return (
    <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
      <p role="status" className={`animate-fade-up rounded-xl ${bg} px-4 py-3 text-sm font-medium text-white shadow-lg`}>
        {message}
      </p>
    </div>
  );
}
