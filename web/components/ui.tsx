import { ApiError, errorMessage } from "@/lib/api";

export const btn =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60 transition-colors";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-bg disabled:cursor-not-allowed disabled:opacity-60 transition-colors";
export const input =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-muted/80";
export const label = "mb-1 block text-sm font-medium text-ink";

export function Card({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-2xl border border-line bg-white p-5 ${className}`}>{children}</div>;
}

/** Grey placeholder block shown while content loads. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-line/60 ${className}`} />;
}

export function AiBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-ai px-1.5 py-0.5 text-xs font-bold text-primary-hover">
      <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z" />
      </svg>
      AI
    </span>
  );
}

export function AiFootnote({ source }: { source?: string }) {
  return (
    <div className="mt-3 space-y-1 text-xs text-muted">
      {source === "fallback" && (
        <p className="rounded-md bg-warn-bg px-2 py-1 text-warn">Basic answer — AI temporarily unavailable.</p>
      )}
      <p>Not financial advice. Check the policy wording before buying.</p>
    </div>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return (
    <div className="flex items-center gap-2 py-6 text-sm text-muted" role="status">
      <Spinner className="h-4 w-4" /> {text}
    </div>
  );
}

/** Renders a friendly card for 503/network errors and a plain message for anything else. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const unavailable = error instanceof ApiError && error.unavailable;
  return (
    <div role="alert" className="rounded-2xl border border-line bg-white p-5 text-sm">
      <p className="font-semibold text-ink">
        {unavailable ? "This section is temporarily unavailable" : "Something went wrong"}
      </p>
      <p className="mt-1 text-muted">
        {unavailable ? "The rest of the app keeps working. Please try again in a moment." : errorMessage(error)}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${btnGhost} mt-3`}>
          Try again
        </button>
      )}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  if (!error) return null;
  const msg =
    error instanceof ApiError && error.unavailable ? "This service is temporarily unavailable. Please try again." : errorMessage(error);
  return (
    <p role="alert" className="text-sm text-danger">
      {msg}
    </p>
  );
}

export function StatusPill({ status }: { status: "PENDING" | "ACTIVE" | "FAILED" }) {
  const cls = {
    PENDING: "bg-warn-bg text-warn",
    ACTIVE: "bg-success-bg text-success",
    FAILED: "bg-danger-bg text-danger",
  }[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{status}</span>;
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
    </div>
  );
}
