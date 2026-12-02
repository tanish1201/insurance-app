"use client";
import { input, label as labelCls } from "@/components/ui";
import { fieldId } from "./model";

const invalidCls = "border-danger";

function Help({ path, hint, error }: { path: string; hint?: React.ReactNode; error?: string }) {
  return (
    <>
      {hint && !error && <p id={`${fieldId(path)}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
      {error && <p id={`${fieldId(path)}-error`} className="mt-1 text-xs font-medium text-danger">{error}</p>}
    </>
  );
}

const describedBy = (path: string, hint?: React.ReactNode, error?: string) =>
  error ? `${fieldId(path)}-error` : hint ? `${fieldId(path)}-hint` : undefined;

interface Base {
  path: string;
  label: string;
  error?: string;
  hint?: React.ReactNode;
  className?: string;
  optional?: boolean;
}

export function TextField({
  path, label, error, hint, className = "", optional, value, onChange, ...rest
}: Base & { value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const id = fieldId(path);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(path, hint, error)}
        aria-required={!optional || undefined}
        className={`${input} ${error ? invalidCls : ""}`}
        {...rest}
      />
      <Help path={path} hint={hint} error={error} />
    </div>
  );
}

export function TextArea({
  path, label, error, hint, className = "", optional, value, onChange, placeholder,
}: Base & { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = fieldId(path);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>
        {label} {optional && <span className="font-normal text-muted">(optional)</span>}
      </label>
      <textarea
        id={id}
        value={value}
        rows={3}
        maxLength={1000}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(path, hint, error)}
        className={`${input} ${error ? invalidCls : ""}`}
      />
      <Help path={path} hint={hint} error={error} />
    </div>
  );
}

export function SelectField<T extends string>({
  path, label, error, hint, className = "", value, onChange, options, placeholder = "Select…",
}: Base & { value: T | ""; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; placeholder?: string }) {
  const id = fieldId(path);
  return (
    <div className={className}>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        aria-invalid={!!error || undefined}
        aria-describedby={describedBy(path, hint, error)}
        aria-required
        className={`${input} ${error ? invalidCls : ""} ${value ? "" : "text-muted"}`}
      >
        <option value="" disabled>{placeholder}</option>
        {options.map(([v, text]) => (
          <option key={v} value={v} className="text-ink">{text}</option>
        ))}
      </select>
      <Help path={path} hint={hint} error={error} />
    </div>
  );
}

/** Yes / No radio pair for a disclosure question. */
export function YesNo({ path, label, value, onChange }: { path: string; label: string; value: boolean; onChange: (v: boolean) => void }) {
  const id = fieldId(path);
  return (
    <fieldset className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="text-sm text-ink">{label}</span>
      <div className="inline-flex shrink-0 rounded-lg border border-line p-0.5">
        {[false, true].map((v) => (
          <label
            key={String(v)}
            className={`cursor-pointer rounded-md px-4 py-1.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${
              value === v ? (v ? "bg-warn-bg text-warn" : "bg-primary text-white") : "text-muted hover:bg-bg"
            }`}
          >
            <input type="radio" name={id} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
            {v ? "Yes" : "No"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Checkbox({
  id, checked, onChange, children, error,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; error?: string }) {
  return (
    <div>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-ink">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
        />
        <span>{children}</span>
      </label>
      {error && <p id={`${id}-error`} className="ml-7 mt-1 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn"; title: string; children: React.ReactNode }) {
  const cls = tone === "warn" ? "border-warn/30 bg-warn-bg text-warn" : "border-primary/20 bg-ai text-primary-hover";
  return (
    <div className={`rounded-xl border p-4 text-sm ${cls}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-1 text-ink/80">{children}</div>
    </div>
  );
}
