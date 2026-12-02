"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthShell, Field, PasswordInput, isEmail, safeNext } from "@/components/auth/AuthShell";
import { InlineError, Spinner, btn } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useApi } from "@/lib/useApi";
import type { Plan, Role, User } from "@/lib/types";

const ROLES = [
  { value: "customer", title: "Customer", text: "Buy cover for yourself or your family", d: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" },
  { value: "insurer", title: "Insurer", text: "List plans and track your sales", d: "M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" },
] as const;

type Key = "name" | "email" | "password" | "insurer_id";

export default function SignupPage() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { signIn } = useAuth();
  const [role, setRole] = useState<Role>("customer");
  const [form, setForm] = useState({ name: "", email: "", password: "", insurer_id: "" });
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Insurer list for the insurer_id hint (public catalogue; optional).
  const { data: plans } = useApi<Plan[]>(role === "insurer" ? "/catalog/plans" : null);
  const insurers = [...new Map((plans ?? []).map((p) => [p.insurer_id, p.insurer_name])).entries()].sort((a, b) => a[0] - b[0]);

  const errors: Partial<Record<Key, string>> = {
    name: form.name.trim() ? undefined : "Enter your name.",
    email: !form.email.trim() ? "Enter your email." : !isEmail(form.email) ? "Enter a valid email address." : undefined,
    password: form.password.length < 6 ? "Use at least 6 characters." : undefined,
    insurer_id: role === "insurer" && !(Number(form.insurer_id) >= 1 && Number.isInteger(Number(form.insurer_id))) ? "Enter your insurer's numeric ID." : undefined,
  };
  const shown = (k: Key) => (touched[k] ? errors[k] : undefined);
  const bind = (k: Key) => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true, insurer_id: true });
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role,
        ...(role === "insurer" ? { insurer_id: Number(form.insurer_id) } : {}),
      };
      const res = await api<{ token: string; user: User }>("/auth/signup", { body });
      signIn(res.token, res.user);
      router.push(role === "insurer" ? "/insurer" : (safeNext(next) ?? "/"));
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  const strength = form.password.length === 0 ? 0 : form.password.length < 6 ? 1 : form.password.length < 10 ? 2 : 3;

  return (
    <AuthShell title="Create your account" subtitle="Buy cover for your family, or sell plans as an insurer.">
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink">I am a</legend>
          <div className="grid grid-cols-2 gap-3">
            {ROLES.map((r) => {
              const on = role === r.value;
              return (
                <label
                  key={r.value}
                  className={`relative flex cursor-pointer flex-col gap-2 rounded-2xl border p-4 transition has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                    on ? "border-primary bg-ai/60 shadow-sm" : "border-line bg-white hover:-translate-y-0.5 hover:border-primary/60"
                  }`}
                >
                  <input type="radio" name="role" value={r.value} checked={on} onChange={() => setRole(r.value)} className="sr-only" />
                  <span aria-hidden className={`grid h-9 w-9 place-items-center rounded-xl ${on ? "bg-primary text-white" : "bg-bg text-ink"}`}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={r.d} />
                    </svg>
                  </span>
                  <span className="text-sm font-semibold text-ink">{r.title}</span>
                  <span className="text-xs text-muted">{r.text}</span>
                  <span
                    aria-hidden
                    className={`absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full border ${on ? "border-primary bg-primary text-white" : "border-line"}`}
                  >
                    {on && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field id="name" label={role === "insurer" ? "Your name" : "Full name"} error={shown("name")}>
          {(a) => <input {...a} autoComplete="name" {...bind("name")} />}
        </Field>
        <Field id="email" label="Email" error={shown("email")}>
          {(a) => <input {...a} type="email" autoComplete="email" {...bind("email")} />}
        </Field>
        <Field
          id="password"
          label="Password"
          error={shown("password")}
          hint={
            <span className="flex items-center gap-2">
              <span aria-hidden className="flex gap-1">
                {[1, 2, 3].map((i) => (
                  <span key={i} className={`h-1 w-6 rounded-full transition-colors ${strength >= i ? ["", "bg-danger", "bg-warn", "bg-success"][strength] : "bg-line"}`} />
                ))}
              </span>
              At least 6 characters.
            </span>
          }
        >
          {(a) => <PasswordInput {...a} autoComplete="new-password" {...bind("password")} />}
        </Field>
        {role === "insurer" && (
          <div className="animate-fade-up">
            <Field
              id="insurer_id"
              label="Insurer ID"
              error={shown("insurer_id")}
              hint={
                insurers.length
                  ? `The numeric ID of the insurer you represent: ${insurers.map(([id, n]) => `${id} ${n}`).join(", ")}.`
                  : "The numeric ID of the insurer you represent (e.g. 1)."
              }
            >
              {(a) => <input {...a} type="number" min={1} inputMode="numeric" {...bind("insurer_id")} />}
            </Field>
          </div>
        )}
        <InlineError error={error} />
        <button type="submit" disabled={busy} className={`${btn} w-full py-3`}>
          {busy && <Spinner className="h-4 w-4" />} {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
