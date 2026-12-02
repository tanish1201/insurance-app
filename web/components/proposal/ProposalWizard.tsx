"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/buy/icons";
import { InlineError, Spinner, btn, btnGhost } from "@/components/ui";
import { api } from "@/lib/api";
import type { Order, User } from "@/lib/types";
import {
  clearSaved, emptyDraft, fieldId, loadSaved, save, toPayload, validateDeclarations, validateMembers,
  validateNominee, validateProposer, type Draft, type Errors,
} from "./model";
import { MembersStep, NomineeStep, ProposerStep, ReviewStep } from "./steps";

const SUB_STEPS = [
  { title: "Proposer & KYC", blurb: "Your details and identity proof." },
  { title: "Members' health", blurb: "Health details for everyone being insured." },
  { title: "Nominee & previous cover", blurb: "Who receives claims, and any policy you're porting." },
  { title: "Review & declarations", blurb: "Check your answers and give your consent." },
];
const HEADING = "pf-step-heading";

function Progress({ step }: { step: number }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">
        Proposal form · Step {step + 1} of {SUB_STEPS.length}
      </p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5" aria-label="Proposal form progress">
        {SUB_STEPS.map((s, i) => (
          <li key={s.title} aria-current={i === step ? "step" : undefined}>
            <span className={`block h-1.5 rounded-full transition-colors ${i < step ? "bg-success" : i === step ? "bg-primary" : "bg-line"}`} />
            <span className={`mt-1.5 hidden text-xs sm:block ${i === step ? "font-semibold text-ink" : "text-muted"}`}>{s.title}</span>
            <span className="sr-only">{s.title}{i < step ? " (done)" : i === step ? " (current)" : ""}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ProposalWizard({ order, user, onSubmitted }: {
  order: Order; user: User | null; onSubmitted: (o: Order) => void;
}) {
  // Restore progress after a refresh (ID numbers are never saved, so they must be re-entered).
  const [initial] = useState(() => {
    const saved = loadSaved(order.id);
    return saved && saved.draft.members?.length === order.members.length
      ? saved
      : { step: 0, draft: emptyDraft(order.members, order.city, user) };
  });
  const [step, setStep] = useState(Math.min(initial.step, SUB_STEPS.length - 1));
  const [draft, setDraft] = useState<Draft>(initial.draft);
  const [errors, setErrors] = useState<Errors>({});
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<unknown>(null);

  const validators = [
    (d: Draft) => validateProposer(d),
    (d: Draft) => validateMembers(d, order.members),
    (d: Draft) => validateNominee(d),
    (d: Draft) => validateDeclarations(d),
  ];

  useEffect(() => save(order.id, step, draft), [order.id, step, draft]);

  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(focus.id);
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus]);

  function update(fn: (d: Draft) => Draft) {
    const next = fn(draft);
    setDraft(next);
    // Once errors are showing, clear each one as soon as it's fixed.
    if (Object.keys(errors).length) {
      const now = validators[step](next);
      setErrors(Object.fromEntries(Object.entries(now).filter(([k]) => k in errors)));
    }
  }

  function goTo(n: number) {
    setStep(n);
    setErrors({});
    setServerError(null);
    setFocus({ id: HEADING });
  }

  function showErrors(at: number, e: Errors) {
    setStep(at);
    setErrors(e);
    setFocus({ id: fieldId(Object.keys(e)[0]) });
  }

  function next() {
    const e = validators[step](draft);
    if (Object.keys(e).length) showErrors(step, e);
    else goTo(step + 1);
  }

  async function submit() {
    for (let i = 0; i < validators.length; i++) {
      const e = validators[i](draft);
      if (Object.keys(e).length) return showErrors(i, e);
    }
    setSubmitting(true);
    setServerError(null);
    try {
      const o = await api<Order>(`/orders/${order.id}/proposal`, { method: "PUT", body: toPayload(draft) });
      clearSaved(order.id);
      onSubmitted(o);
    } catch (e) {
      setServerError(e);
      setFocus({ id: "pf-server-error" });
    } finally {
      setSubmitting(false);
    }
  }

  const last = step === SUB_STEPS.length - 1;
  const allTicked = Object.values(draft.declarations).every(Boolean);
  const props = { draft, errors, update };

  return (
    <div className="space-y-4">
      <div className="animate-fade-up rounded-2xl border border-line bg-white p-5">
        <Progress step={step} />
        <h2 id={HEADING} tabIndex={-1} className="mt-4 text-xl font-bold text-ink outline-none">{SUB_STEPS[step].title}</h2>
        <p className="mt-0.5 text-sm text-muted">{SUB_STEPS[step].blurb}</p>
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (last) submit();
          else next();
        }}
        className="space-y-4"
      >
        <div key={step} className="animate-fade-up">
          {step === 0 && <ProposerStep {...props} />}
          {step === 1 && <MembersStep {...props} quoted={order.members} />}
          {step === 2 && <NomineeStep {...props} />}
          {step === 3 && <ReviewStep {...props} goTo={goTo} planId={order.plan_id} />}
        </div>

        {Object.keys(errors).length > 0 && (
          <p role="alert" className="flex items-center gap-2 text-sm font-medium text-danger">
            <Icon name="alert" className="h-4 w-4" />
            {Object.keys(errors).length === 1 ? "Please fix the highlighted field." : `Please fix the ${Object.keys(errors).length} highlighted fields.`}
          </p>
        )}
        {serverError != null && (
          <div id="pf-server-error" tabIndex={-1} className="rounded-xl bg-danger-bg p-4 outline-none">
            <InlineError error={serverError} />
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button type="button" onClick={() => goTo(step - 1)} disabled={step === 0 || submitting} className={`${btnGhost} ${step === 0 ? "invisible" : ""}`}>
            Back
          </button>
          {last ? (
            <button type="submit" disabled={!allTicked || submitting} className={`${btn} py-3 sm:min-w-56`}>
              {submitting ? <Spinner className="h-4 w-4" /> : <Icon name="shield" className="h-4 w-4" />}
              {submitting ? "Submitting…" : "Submit proposal"}
            </button>
          ) : (
            <button type="submit" className={`${btn} sm:min-w-40`}>
              Continue <Icon name="arrow" className="h-4 w-4" />
            </button>
          )}
        </div>
        {last && !allTicked && <p className="text-center text-xs text-muted sm:text-right">Tick all six declarations to submit.</p>}
      </form>
    </div>
  );
}
