"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { SUM_INSURED_OPTIONS, lakhs, loadProfile, rupees, saveProfile } from "@/lib/format";
import type { Quote } from "@/lib/types";
import { Spinner, btn, btnGhost, input, label } from "./ui";

export const CITIES = ["Mumbai", "Delhi", "Bengaluru", "Chennai", "Kolkata", "Hyderabad", "Pune", "Ahmedabad", "Jaipur", "Lucknow", "Indore", "Kochi"];

const PRESETS: [string, string[]][] = [
  ["Just me", ["30"]],
  ["Couple", ["32", "30"]],
  ["Family of 4", ["36", "34", "8", "5"]],
  ["With parents", ["35", "62", "58"]],
];

interface Preview { count: number; from: number; best: string }

export default function QuoteForm() {
  const router = useRouter();
  const [ages, setAges] = useState<string[]>(["32"]);
  const [city, setCity] = useState("");
  const [si, setSi] = useState("500000");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const latest = useRef(0);

  // Live price preview: re-quote 400 ms after the inputs stop changing.
  useEffect(() => {
    const nums = ages.map(Number);
    if (!ages.length || ages.some((a) => a === "") || nums.some((n) => n > 99)) return;
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      setPreviewing(true);
      try {
        const quotes = await api<Quote[]>("/catalog/quotes", {
          body: { members: nums.map((age) => ({ age })), city: city.trim() || "Other", ...(si && { sum_insured: Number(si) }) },
        });
        if (id !== latest.current) return;
        setPreview(quotes.length ? { count: quotes.length, from: quotes[0].premium, best: quotes[0].plan.name } : { count: 0, from: 0, best: "" });
      } catch {
        if (id === latest.current) setPreview(null);
      } finally {
        if (id === latest.current) setPreviewing(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [ages, city, si]);

  useEffect(() => {
    const p = loadProfile();
    if (!p) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from last search
    if (p.ages.length) setAges(p.ages.map(String));
    setCity(p.city);
    setSi(p.sum_insured ? String(p.sum_insured) : "");
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const nums = ages.map(Number);
    if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 99)) return setError("Enter each age as a whole number from 0 to 99.");
    if (!city.trim()) return setError("Enter your city.");
    setError("");
    saveProfile({ ages: nums, city: city.trim(), sum_insured: si ? Number(si) : undefined });
    const q = new URLSearchParams({ ages: nums.join(","), city: city.trim() });
    if (si) q.set("sum_insured", si);
    router.push(`/quotes?${q}`);
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick family presets">
        {PRESETS.map(([name, preset]) => {
          const active = preset.join() === ages.join();
          return (
            <button
              key={name}
              type="button"
              aria-pressed={active}
              onClick={() => setAges(preset)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active ? "border-primary bg-primary text-white" : "border-line bg-white text-ink hover:border-primary hover:text-primary"
              }`}
            >
              {name}
            </button>
          );
        })}
      </div>

      <fieldset>
        <legend className={label}>Who should be covered? (ages)</legend>
        <div className="flex flex-wrap gap-2">
          {ages.map((a, i) => (
            <div key={i} className="flex items-center rounded-lg border border-line bg-white focus-within:border-primary">
              <label htmlFor={`age-${i}`} className="sr-only">
                Age of member {i + 1}
              </label>
              <input
                id={`age-${i}`}
                inputMode="numeric"
                value={a}
                onChange={(e) => setAges(ages.map((x, j) => (j === i ? e.target.value.replace(/\D/g, "").slice(0, 2) : x)))}
                className="w-14 rounded-lg bg-transparent px-3 py-2.5 text-sm focus-visible:outline-none"
                placeholder="Age"
              />
              {ages.length > 1 && (
                <button
                  type="button"
                  onClick={() => setAges(ages.filter((_, j) => j !== i))}
                  aria-label={`Remove member ${i + 1}`}
                  className="mr-1 rounded p-1 text-muted hover:bg-bg hover:text-ink"
                >
                  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              )}
            </div>
          ))}
          {ages.length < 6 && (
            <button type="button" onClick={() => setAges([...ages, ""])} className={`${btnGhost} py-2`}>
              + Add member
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted">Up to 6 members. The oldest member&apos;s age drives the premium.</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="city" className={label}>
            City
          </label>
          <input id="city" list="cities" value={city} onChange={(e) => setCity(e.target.value)} className={input} placeholder="e.g. Pune" />
          <datalist id="cities">
            {CITIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div>
          <label htmlFor="si" className={label}>
            Minimum sum insured
          </label>
          <select id="si" value={si} onChange={(e) => setSi(e.target.value)} className={input}>
            <option value="">Any</option>
            {SUM_INSURED_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {lakhs(v)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div aria-live="polite" className="min-h-14 rounded-xl bg-ai px-4 py-3 text-sm text-primary-hover">
        {previewing && !preview ? (
          <span className="flex items-center gap-2"><Spinner className="h-4 w-4" /> Checking prices…</span>
        ) : preview?.count ? (
          <div className={`transition-opacity ${previewing ? "opacity-60" : ""}`}>
            <p>
              <b className="text-ink">{preview.count} plans</b> match · from <b className="text-lg text-ink">{rupees(preview.from)}</b>/yr
            </p>
            <p className="text-xs">Cheapest: {preview.best}{city.trim() ? "" : " · add your city for an exact price"}</p>
          </div>
        ) : preview ? (
          <p>No plans match that cover. Try a lower sum insured.</p>
        ) : (
          <p>Enter ages to see live prices.</p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="submit" className={`${btn} w-full py-3 text-base`}>
        Compare quotes
      </button>
    </form>
  );
}
