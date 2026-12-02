"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { Notification } from "@/lib/types";

/** "just now", "2 min ago", "3 h ago", "4 days ago", then a date. */
export function timeAgo(iso: string, now: number) {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} ${Math.round(s / 86400) === 1 ? "day" : "days"} ago`;
  return formatDate(iso);
}

/** Calls `close` on Escape or a click outside `ref` while `open`. */
export function useDismiss(ref: React.RefObject<HTMLElement | null>, open: boolean, close: (viaEscape: boolean) => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(true);
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [ref, open, close]);
}

const TYPES: Record<string, { d: string; cls: string }> = {
  "user.registered": { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6", cls: "bg-ai text-primary" },
  "order.created": { d: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0", cls: "bg-ai text-primary" },
  "payment.succeeded": { d: "M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3", cls: "bg-success-bg text-success" },
  "payment.failed": { d: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM15 9l-6 6M9 9l6 6", cls: "bg-danger-bg text-danger" },
  "order.activated": { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4", cls: "bg-success-bg text-success" },
};
const FALLBACK = { d: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0", cls: "bg-bg text-muted" };

export default function Bell() {
  const [items, setItems] = useState<Notification[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [down, setDown] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const poll = useCallback(async () => {
    try {
      setItems(await api<Notification[]>("/notifications"));
      setDown(false);
    } catch {
      setDown(true); // notification-service down: keep the bell, just show a note
    }
    setNow(Date.now());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch then poll
    poll();
    const t = setInterval(poll, 10_000);
    return () => clearInterval(t);
  }, [poll]);

  const close = useCallback((esc: boolean) => {
    setOpen(false);
    if (esc) btnRef.current?.focus();
  }, []);
  useDismiss(ref, open, close);

  const unread = items.filter((n) => !n.read).length;

  async function markAll() {
    setItems((xs) => xs.map((n) => ({ ...n, read: true })));
    try {
      await api("/notifications/read-all", { method: "POST" });
    } catch {}
  }

  return (
    <div className="relative" ref={ref}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setNow(Date.now());
        }}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative rounded-lg p-2 text-ink transition-colors hover:bg-bg"
      >
        <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={FALLBACK.d} />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center">
            <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-danger/60 motion-reduce:animate-none" />
            <span className="relative grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          </span>
        )}
      </button>
      {open && (
        <div
          role="region"
          aria-label="Notifications"
          className="absolute right-0 z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] origin-top-right rounded-2xl border border-line bg-white shadow-xl transition duration-200 starting:-translate-y-1 starting:scale-95 starting:opacity-0 motion-reduce:transition-none"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold">
              Notifications {unread > 0 && <span className="ml-1 rounded-full bg-ai px-2 py-0.5 text-xs text-primary-hover">{unread} new</span>}
            </p>
            <button
              type="button"
              onClick={markAll}
              disabled={!unread}
              className="rounded text-xs font-semibold text-primary hover:underline disabled:text-muted disabled:no-underline"
            >
              Mark all read
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {down && <li className="px-4 py-3 text-sm text-muted">Notifications are temporarily unavailable.</li>}
            {!down && items.length === 0 && (
              <li className="flex flex-col items-center px-4 py-8 text-center">
                <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-success-bg text-success">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                <p className="mt-2 text-sm font-semibold text-ink">You are all caught up</p>
                <p className="text-xs text-muted">Order and payment updates will show up here.</p>
              </li>
            )}
            {items.map((n) => {
              const t = TYPES[n.type] ?? FALLBACK;
              return (
                <li key={n.id} className={`flex gap-3 border-b border-line px-4 py-3 text-sm last:border-0 ${n.read ? "" : "bg-ai/50"}`}>
                  <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${t.cls}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={t.d} />
                    </svg>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-ink">{n.message}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      <time dateTime={n.created_at} title={formatDate(n.created_at)}>{timeAgo(n.created_at, now)}</time>
                    </p>
                  </div>
                  {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Unread</span></span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
