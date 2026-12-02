"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthShell, Field, PasswordInput, isEmail, safeNext } from "@/components/auth/AuthShell";
import { InlineError, Spinner, btn } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { User } from "@/lib/types";

const DEMO = [
  { email: "customer@demo.com", title: "Customer", text: "Get quotes, buy and track policies", d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" },
  { email: "insurer@demo.com", title: "Insurer", text: "See sales and publish new plans", d: "M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" },
];

export default function LoginPage() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState({ email: false, password: false });
  const [busy, setBusy] = useState<string | null>(null); // "form" or a demo email
  const [error, setError] = useState<unknown>(null);

  const errors = {
    email: !email.trim() ? "Enter your email." : !isEmail(email) ? "Enter a valid email address." : undefined,
    password: !password ? "Enter your password." : undefined,
  };

  async function login(em: string, pw: string, who: string) {
    setBusy(who);
    setError(null);
    try {
      const res = await api<{ token: string; user: User }>("/auth/login", { body: { email: em.trim(), password: pw } });
      signIn(res.token, res.user);
      router.push(safeNext(next) ?? (res.user.role === "insurer" ? "/insurer" : "/"));
    } catch (e) {
      setError(e);
      setBusy(null);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if (errors.email || errors.password) return;
    login(email, password, "form");
  }

  return (
    <AuthShell title="Log in" subtitle="Welcome back to InsureAI.">
      <section aria-labelledby="demo-h" className="mt-6">
        <h2 id="demo-h" className="text-sm font-semibold text-ink">Try a demo account</h2>
        <p className="text-xs text-muted">One click signs you in. Password for both: <code className="font-mono text-ink">demo1234</code></p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {DEMO.map((d) => (
            <button
              key={d.email}
              type="button"
              disabled={!!busy}
              onClick={() => {
                setEmail(d.email);
                setPassword("demo1234");
                login(d.email, "demo1234", d.email);
              }}
              className="group flex items-start gap-3 rounded-2xl border border-line bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-primary hover:shadow-md disabled:pointer-events-none disabled:opacity-60"
            >
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ai text-primary">
                {busy === d.email ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={d.d} />
                  </svg>
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink group-hover:text-primary">Demo {d.title.toLowerCase()}</span>
                <span className="block text-xs text-muted">{d.text}</span>
                <span className="mt-1 block truncate font-mono text-xs text-muted">{d.email}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> or sign in with email <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="email" label="Email" error={touched.email ? errors.email : undefined}>
          {(a) => (
            <input
              {...a}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            />
          )}
        </Field>
        <Field id="password" label="Password" error={touched.password ? errors.password : undefined}>
          {(a) => (
            <PasswordInput
              {...a}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            />
          )}
        </Field>
        <InlineError error={error} />
        <button type="submit" disabled={!!busy} className={`${btn} w-full py-3`}>
          {busy === "form" && <Spinner className="h-4 w-4" />} {busy === "form" ? "Signing in…" : "Log in"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New here?{" "}
        <Link href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
