"use client";
import { useState } from "react";
import { CITIES } from "@/components/QuoteForm";
import { btn, btnGhost, input, label } from "@/components/ui";
import { SUM_INSURED_OPTIONS, lakhs, parseAges } from "@/lib/format";
import { CloseIcon } from "./shared";

export interface Search { ages: number[]; city: string; sumInsured?: number }

const chip = "inline-flex items-center gap-1 rounded-full bg-bg px-2.5 py-1 text-xs font-semibold text-ink";

/** Shows the current search as chips, with an inline editor that calls `onApply`. */
export default function SearchSummary({ search, onApply }: { search: Search; onApply: (s: Search) => void }) {
  const [editing, setEditing] = useState(false);
  const [ages, setAges] = useState<number[]>([]);
  const [ageDraft, setAgeDraft] = useState("");
  const [city, setCity] = useState("");
  const [si, setSi] = useState("");
  const [error, setError] = useState("");

  function open() {
    setAges(search.ages);
    setCity(search.city);
    setSi(search.sumInsured ? String(search.sumInsured) : "");
    setAgeDraft("");
    setError("");
    setEditing(true);
  }

  function addAges() {
    const more = parseAges(ageDraft).filter((n) => n <= 99);
    if (more.length) setAges((a) => [...a, ...more].slice(0, 6));
    setAgeDraft("");
  }

  function apply(e: React.FormEvent) {
    e.preventDefault();
    const all = [...ages, ...parseAges(ageDraft).filter((n) => n <= 99)].slice(0, 6);
    if (!all.length) return setError("Add at least one member's age.");
    if (!city.trim()) return setError("Enter your city.");
    onApply({ ages: all, city: city.trim(), sumInsured: si ? Number(si) : undefined });
    setEditing(false);
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <dt className="text-muted">Members</dt>
            {search.ages.map((a, i) => (
              <dd key={i} className={chip}>{a} yrs</dd>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="text-muted">City</dt>
            <dd className={chip}>{search.city}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <dt className="text-muted">Cover</dt>
            <dd className={chip}>{search.sumInsured ? `${lakhs(search.sumInsured)}+` : "Any"}</dd>
          </div>
        </dl>
        <button type="button" onClick={open} className={`${btnGhost} shrink-0`} aria-expanded={false}>
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
          </svg>
          Edit
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={apply} noValidate className="animate-fade-up space-y-4 rounded-2xl border border-primary bg-white p-4" aria-label="Edit search">
      <fieldset>
        <legend className={label}>Members&apos; ages</legend>
        <div className="flex flex-wrap items-center gap-2">
          {ages.map((a, i) => (
            <span key={i} className={chip}>
              {a} yrs
              <button type="button" onClick={() => setAges(ages.filter((_, j) => j !== i))} aria-label={`Remove age ${a}`} className="rounded-full p-0.5 text-muted hover:bg-white hover:text-ink">
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {ages.length < 6 && (
            <span className="flex items-center gap-1">
              <label htmlFor="edit-age" className="sr-only">Add a member&apos;s age</label>
              <input
                id="edit-age"
                inputMode="numeric"
                value={ageDraft}
                onChange={(e) => setAgeDraft(e.target.value.replace(/[^\d, ]/g, ""))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addAges();
                  }
                }}
                placeholder="Age"
                className="w-20 rounded-lg border border-line px-2 py-1.5 text-sm"
              />
              <button type="button" onClick={addAges} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-primary hover:bg-bg">
                Add
              </button>
            </span>
          )}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="edit-city" className={label}>City</label>
          <input id="edit-city" list="edit-cities" value={city} onChange={(e) => setCity(e.target.value)} className={input} />
          <datalist id="edit-cities">
            {CITIES.map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
        <div>
          <label htmlFor="edit-si" className={label}>Minimum sum insured</label>
          <select id="edit-si" value={si} onChange={(e) => setSi(e.target.value)} className={input}>
            <option value="">Any</option>
            {SUM_INSURED_OPTIONS.map((v) => <option key={v} value={v}>{lakhs(v)}</option>)}
          </select>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={btn}>Update quotes</button>
        <button type="button" onClick={() => setEditing(false)} className={btnGhost}>Cancel</button>
      </div>
    </form>
  );
}
