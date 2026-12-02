"use client";
import { useState } from "react";
import { input, label as labelCls } from "@/components/ui";

const BENEFITS = [
  ["Compare in seconds", "Ranked quotes from multiple insurers, priced for your family and city.", "M3 3v18h18M7 15l4-4 3 3 5-6"],
  ["Every policy explained", "AI summaries and answers quoted straight from the policy wording.", "M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"],
  ["Buy and track online", "Pay, get your policy number instantly and follow every update.", "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4"],
];

/** Split auth layout: ink value panel on desktop, form card on the right. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-3xl border border-line bg-white lg:grid-cols-[1fr_1.1fr]">
      <aside className="hidden flex-col justify-between bg-ink p-10 text-white lg:flex">
        <div>
          <h2 className="animate-fade-up text-3xl font-bold leading-tight tracking-tight">Health cover, without the fine-print surprises.</h2>
          <ul className="mt-8 space-y-6">
            {BENEFITS.map(([t, d, path], i) => (
              <li key={t} className="animate-fade-up flex gap-4" style={{ animationDelay: `${120 + i * 90}ms` }}>
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={path} />
                  </svg>
                </span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="mt-0.5 text-sm text-white/75">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-10 flex items-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-sm text-white/85">
          <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
            <rect x="3" y="11" width="18" height="11" rx="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          Payments are simulated in this demo. No real money moves.
        </p>
      </aside>
      <div className="animate-fade-up p-6 sm:p-10">
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

/** Labelled input with an inline error and optional hint, wired up via aria-describedby. */
export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: React.ReactNode;
  children: (aria: { id: string; "aria-invalid": boolean; "aria-describedby"?: string; className: string }) => React.ReactNode;
}) {
  const describedBy = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": describedBy,
        className: `${input} ${error ? "border-danger" : ""}`,
      })}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={`${props.className ?? ""} pr-11`} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted hover:text-ink"
      >
        <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {show && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </div>
  );
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** Only same-origin paths are allowed as a post-login redirect. */
export const safeNext = (next: string | null) => (next?.startsWith("/") && !next.startsWith("//") ? next : null);
