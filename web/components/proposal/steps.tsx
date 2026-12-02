"use client";
import Link from "next/link";
import { Icon } from "@/components/buy/icons";
import type { Condition, DeclarationKey, Member } from "@/lib/types";
import { Checkbox, Notice, SelectField, TextArea, TextField, YesNo } from "./fields";
import {
  CONDITIONS, DECLARATIONS, GENDERS, ID_TYPES, INCOMES, RELATIONSHIPS, STATES, ageFrom, ageMismatch, bmi,
  fieldId, nomineeIsMinor, todayIso, type Draft, type Errors, type MemberDraft,
} from "./model";

export interface StepProps {
  draft: Draft;
  errors: Errors;
  update: (fn: (d: Draft) => Draft) => void;
}

const grid = "grid gap-4 sm:grid-cols-2";
const section = "space-y-4 rounded-2xl border border-line bg-white p-5";
const h3 = "text-base font-bold text-ink";

/* ------------------------------------------------------------------ 1. Proposer & KYC */

export function ProposerStep({ draft, errors, update }: StepProps) {
  const p = draft.proposer;
  const set = (patch: Partial<Draft["proposer"]>) => update((d) => ({ ...d, proposer: { ...d.proposer, ...patch } }));
  const setKyc = (patch: Partial<Draft["kyc"]>) => update((d) => ({ ...d, kyc: { ...d.kyc, ...patch } }));
  const idType = ID_TYPES[draft.kyc.id_type];
  return (
    <div className="space-y-4">
      <Notice title="Why we ask">
        Insurers must verify who they insure. KYC (Know Your Customer) is mandatory under IRDAI rules and the Prevention
        of Money Laundering Act (PMLA). Your details go only to the insurer you chose.
      </Notice>
      <section className={section} aria-labelledby="pf-h-proposer">
        <h3 id="pf-h-proposer" className={h3}>About you (the proposer)</h3>
        <div className={grid}>
          <TextField path="proposer.full_name" label="Full name as on your ID" value={p.full_name} onChange={(v) => set({ full_name: v })} error={errors["proposer.full_name"]} autoComplete="name" maxLength={100} className="sm:col-span-2" />
          <TextField path="proposer.dob" label="Date of birth" type="date" max={todayIso()} value={p.dob} onChange={(v) => set({ dob: v })} error={errors["proposer.dob"]} autoComplete="bday" hint="You must be 18 or older" />
          <SelectField path="proposer.gender" label="Gender" value={p.gender} onChange={(v) => set({ gender: v })} options={GENDERS} error={errors["proposer.gender"]} />
          <TextField path="proposer.mobile" label="Mobile number" type="tel" inputMode="numeric" maxLength={10} value={p.mobile} onChange={(v) => set({ mobile: v.replace(/\D/g, "") })} error={errors["proposer.mobile"]} autoComplete="tel-national" hint="10 digits, no +91" placeholder="98XXXXXXXX" />
          <TextField path="proposer.email" label="Email" type="email" value={p.email} onChange={(v) => set({ email: v })} error={errors["proposer.email"]} autoComplete="email" maxLength={200} />
          <TextField path="proposer.address_line" label="Address" value={p.address_line} onChange={(v) => set({ address_line: v })} error={errors["proposer.address_line"]} autoComplete="street-address" maxLength={300} placeholder="House no., street, locality" className="sm:col-span-2" />
          <TextField path="proposer.city" label="City" value={p.city} onChange={(v) => set({ city: v })} error={errors["proposer.city"]} autoComplete="address-level2" maxLength={120} />
          <SelectField path="proposer.state" label="State / UT" value={p.state} onChange={(v) => set({ state: v })} options={STATES.map((s) => [s, s] as const)} error={errors["proposer.state"]} />
          <TextField path="proposer.pincode" label="PIN code" inputMode="numeric" maxLength={6} value={p.pincode} onChange={(v) => set({ pincode: v.replace(/\D/g, "") })} error={errors["proposer.pincode"]} autoComplete="postal-code" />
          <TextField path="proposer.occupation" label="Occupation" value={p.occupation} onChange={(v) => set({ occupation: v })} error={errors["proposer.occupation"]} maxLength={120} placeholder="e.g. Salaried, Self-employed" />
          <SelectField path="proposer.annual_income" label="Annual income" value={p.annual_income} onChange={(v) => set({ annual_income: v })} options={INCOMES} error={errors["proposer.annual_income"]} className="sm:col-span-2" />
        </div>
      </section>
      <section className={section} aria-labelledby="pf-h-kyc">
        <h3 id="pf-h-kyc" className={h3}>Identity proof (KYC)</h3>
        <div className={grid}>
          <SelectField path="kyc.id_type" label="ID type" value={draft.kyc.id_type} onChange={(v) => setKyc({ id_type: v, id_number: "" })} options={Object.entries(ID_TYPES).map(([k, t]) => [k as keyof typeof ID_TYPES, t.label] as const)} />
          <TextField path="kyc.id_number" label={`${idType.label} number`} value={draft.kyc.id_number} onChange={(v) => setKyc({ id_number: v.toUpperCase() })} error={errors["kyc.id_number"]} hint={`${idType.hint}. We store only the last 4 characters.`} autoComplete="off" spellCheck={false} maxLength={24} />
          <TextField path="kyc.ckyc_number" label="CKYC number" optional inputMode="numeric" maxLength={14} value={draft.kyc.ckyc_number} onChange={(v) => setKyc({ ckyc_number: v.replace(/\D/g, "") })} error={errors["kyc.ckyc_number"]} hint="14 digits, if you already have a Central KYC record" autoComplete="off" className="sm:col-span-2" />
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ 2. Members' health */

function MemberCard({ m, i, quoted, errors, set }: {
  m: MemberDraft; i: number; quoted: number; errors: Errors; set: (patch: Partial<MemberDraft>) => void;
}) {
  const k = `members.${i}.`;
  const off = ageMismatch(m, quoted);
  const b = bmi(m.height_cm, m.weight_kg);
  const toggle = (c: Condition, on: boolean) =>
    set({ conditions: on ? [...m.conditions, c] : m.conditions.filter((x) => x !== c) });
  return (
    <section className={section} aria-labelledby={`pf-h-member-${i}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={`pf-h-member-${i}`} className={h3}>Member {i + 1}{m.full_name.trim() ? `: ${m.full_name.trim()}` : ""}</h3>
        <span className="rounded-full bg-bg px-2.5 py-0.5 text-xs font-semibold text-muted">Quoted age {quoted}</span>
      </div>
      <div className={grid}>
        <TextField path={k + "full_name"} label="Full name" value={m.full_name} onChange={(v) => set({ full_name: v })} error={errors[k + "full_name"]} maxLength={100} className="sm:col-span-2" />
        <SelectField path={k + "relationship"} label="Relationship to you" value={m.relationship} onChange={(v) => set({ relationship: v })} options={RELATIONSHIPS} error={errors[k + "relationship"]} />
        <SelectField path={k + "gender"} label="Gender" value={m.gender} onChange={(v) => set({ gender: v })} options={GENDERS} error={errors[k + "gender"]} />
        <div className="sm:col-span-2">
          <TextField path={k + "dob"} label="Date of birth" type="date" max={todayIso()} value={m.dob} onChange={(v) => set({ dob: v })} error={errors[k + "dob"]} />
          {off !== null && !errors[k + "dob"] && (
            <p role="status" className="mt-1 flex items-start gap-1.5 text-xs font-medium text-warn">
              <Icon name="alert" className="mt-px h-3.5 w-3.5" />
              This date of birth gives age {off}, but you were quoted for age {quoted}. Check the date, or get a new quote.
            </p>
          )}
        </div>
        <TextField path={k + "height_cm"} label="Height (cm)" inputMode="numeric" maxLength={3} value={m.height_cm} onChange={(v) => set({ height_cm: v.replace(/\D/g, "") })} error={errors[k + "height_cm"]} placeholder="e.g. 170" />
        <TextField path={k + "weight_kg"} label="Weight (kg)" inputMode="numeric" maxLength={3} value={m.weight_kg} onChange={(v) => set({ weight_kg: v.replace(/\D/g, "") })} error={errors[k + "weight_kg"]} placeholder="e.g. 68" />
      </div>
      <p aria-live="polite" className="text-sm text-muted">
        {b ? (
          <>BMI <span className="font-semibold tabular-nums text-ink">{b.value}</span>{" "}
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${b.ok ? "bg-success-bg text-success" : "bg-warn-bg text-warn"}`}>{b.band}</span>
            {ageFrom(m.dob) !== null && (ageFrom(m.dob) ?? 0) < 18 && <span className="ml-1 text-xs">(adult bands; children use growth charts)</span>}
          </>
        ) : "Enter height and weight to see BMI."}
      </p>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-ink">Has this person ever been diagnosed with or treated for:</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CONDITIONS.map(([c, text]) => (
            <Checkbox key={c} id={fieldId(`${k}conditions.${c}`)} checked={m.conditions.includes(c)} onChange={(on) => toggle(c, on)}>{text}</Checkbox>
          ))}
        </div>
        {m.conditions.length === 0 && <p className="text-xs text-muted">Leave all unticked if none apply.</p>}
      </fieldset>
      {m.conditions.length > 0 && (
        <TextArea path={k + "condition_details"} label="Details of the conditions" value={m.condition_details} onChange={(v) => set({ condition_details: v })} error={errors[k + "condition_details"]} placeholder="Since when, current treatment, last check-up result" />
      )}
      <TextArea path={k + "medications"} label="Regular medications" optional value={m.medications} onChange={(v) => set({ medications: v })} placeholder="Name and dose, e.g. Metformin 500 mg twice daily" />
      <div className="space-y-3 border-t border-line pt-4">
        <YesNo path={k + "hospitalised_last_4_years"} label="Hospitalised in the last 4 years?" value={m.hospitalised_last_4_years} onChange={(v) => set({ hospitalised_last_4_years: v })} />
        <YesNo path={k + "tobacco"} label="Uses tobacco in any form (smoking, chewing)?" value={m.tobacco} onChange={(v) => set({ tobacco: v })} />
        <YesNo path={k + "alcohol"} label="Drinks alcohol regularly?" value={m.alcohol} onChange={(v) => set({ alcohol: v })} />
      </div>
    </section>
  );
}

export function MembersStep({ draft, errors, update, quoted }: StepProps & { quoted: Member[] }) {
  const setMember = (i: number, patch: Partial<MemberDraft>) =>
    update((d) => ({ ...d, members: d.members.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  return (
    <div className="space-y-4">
      <Notice tone="warn" title="Disclose everything, even if it seems minor">
        Not disclosing a material fact (an illness, treatment, or habit) can lead to a claim being rejected or the policy
        being cancelled, under Section 45 of the Insurance Act, 1938. Honest answers protect your claims.
      </Notice>
      {draft.members.map((m, i) => (
        <MemberCard key={i} m={m} i={i} quoted={quoted[i]?.age ?? 0} errors={errors} set={(p) => setMember(i, p)} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ 3. Nominee & previous insurance */

export function NomineeStep({ draft, errors, update }: StepProps) {
  const n = draft.nominee;
  const pp = draft.previous_policy;
  const set = (patch: Partial<Draft["nominee"]>) => update((d) => ({ ...d, nominee: { ...d.nominee, ...patch } }));
  const setPrev = (patch: Partial<Draft["previous_policy"]>) =>
    update((d) => ({ ...d, previous_policy: { ...d.previous_policy, ...patch } }));
  const minor = nomineeIsMinor(draft);
  return (
    <div className="space-y-4">
      <section className={section} aria-labelledby="pf-h-nominee">
        <div>
          <h3 id="pf-h-nominee" className={h3}>Nominee</h3>
          <p className="mt-0.5 text-sm text-muted">The person who receives any claim amount if something happens to you.</p>
        </div>
        <div className={grid}>
          <TextField path="nominee.full_name" label="Nominee's full name" value={n.full_name} onChange={(v) => set({ full_name: v })} error={errors["nominee.full_name"]} maxLength={100} className="sm:col-span-2" />
          <SelectField path="nominee.relationship" label="Relationship to you" value={n.relationship} onChange={(v) => set({ relationship: v })} options={RELATIONSHIPS.filter(([r]) => r !== "self")} error={errors["nominee.relationship"]} />
          <TextField path="nominee.dob" label="Nominee's date of birth" type="date" max={todayIso()} value={n.dob} onChange={(v) => set({ dob: v })} error={errors["nominee.dob"]} />
          {minor && (
            <div className="animate-fade-up sm:col-span-2">
              <TextField path="nominee.appointee_name" label="Appointee's full name" value={n.appointee_name} onChange={(v) => set({ appointee_name: v })} error={errors["nominee.appointee_name"]} maxLength={100} hint="The nominee is under 18. An appointee (an adult) receives the money on their behalf until they turn 18." />
            </div>
          )}
        </div>
      </section>
      <section className={section} aria-labelledby="pf-h-prev">
        <h3 id="pf-h-prev" className={h3}>Previous health insurance</h3>
        <YesNo path="previous_policy.has_previous" label="Do you have (or recently had) a health policy you want to port?" value={pp.has_previous} onChange={(v) => setPrev({ has_previous: v })} />
        {pp.has_previous && (
          <div className={`${grid} animate-fade-up`}>
            <TextField path="previous_policy.insurer" label="Previous insurer" value={pp.insurer} onChange={(v) => setPrev({ insurer: v })} error={errors["previous_policy.insurer"]} maxLength={120} />
            <TextField path="previous_policy.policy_number" label="Previous policy number" value={pp.policy_number} onChange={(v) => setPrev({ policy_number: v })} error={errors["previous_policy.policy_number"]} maxLength={40} />
            <p className="text-xs text-muted sm:col-span-2">
              Portability lets you carry over waiting periods already served. Apply at least 45 days before your current policy renews.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ 4. Review & declarations */

const labelOf = <T extends string>(opts: readonly (readonly [T, string])[], v: string) => opts.find(([k]) => k === v)?.[1] ?? "—";
const fmtDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const maskId = (v: string) => (v.length > 4 ? "•".repeat(v.length - 4) + v.slice(-4) : v || "—");

function Summary({ title, onEdit, rows }: { title: string; onEdit: () => void; rows: [string, React.ReactNode][] }) {
  return (
    <section className="rounded-2xl border border-line bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h3 className={h3}>{title}</h3>
        <button type="button" onClick={onEdit} className="rounded text-sm font-semibold text-primary hover:underline">
          Edit<span className="sr-only"> {title}</span>
        </button>
      </div>
      <dl className="grid gap-x-6 gap-y-2 px-5 py-4 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="break-words text-ink">{v || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ReviewStep({ draft, errors, update, goTo, planId }: StepProps & { goTo: (step: number) => void; planId: number }) {
  const p = draft.proposer;
  const yes = (b: boolean) => (b ? "Yes" : "No");
  const setDecl = (k: DeclarationKey, v: boolean) =>
    update((d) => ({ ...d, declarations: { ...d.declarations, [k]: v } }));
  const link = "font-semibold text-primary underline underline-offset-2";
  const text: Record<DeclarationKey, React.ReactNode> = {
    info_true: "The information I have given in this form is true and complete. I have not hidden any illness, treatment or habit.",
    read_policy_wording: (
      <>I have read the <Link href={`/plans/${planId}`} target="_blank" className={link}>policy wording</Link> and the{" "}
        <Link href="/terms#cis" target="_blank" className={link}>Customer Information Sheet</Link>, and I understand what is and isn&apos;t covered.</>
    ),
    free_look_ack: "I understand I have a 30-day free-look period: I can cancel within 30 days of receiving the policy and get a refund, minus proportionate risk premium and any medical check-up costs.",
    data_consent: "I consent to the insurer and InsureAI processing my and my family's personal and health data for underwriting and claims, under the Digital Personal Data Protection (DPDP) Act, 2023. I can withdraw this consent later.",
    kyc_consent: "I consent to verification of my identity (KYC), including fetching or creating my record in the Central KYC Registry (CKYC).",
    terms_accepted: <>I accept the <Link href="/terms" target="_blank" className={link}>Terms &amp; Conditions and Privacy Notice</Link>.</>,
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Check everything below. Tap <span className="font-semibold text-ink">Edit</span> to change a section.</p>
      <Summary
        title="Proposer & KYC"
        onEdit={() => goTo(0)}
        rows={[
          ["Name", p.full_name], ["Date of birth", fmtDate(p.dob)], ["Gender", labelOf(GENDERS, p.gender)],
          ["Mobile", p.mobile], ["Email", p.email],
          ["Address", [p.address_line, p.city, p.state, p.pincode].filter(Boolean).join(", ")],
          ["Occupation", p.occupation], ["Annual income", labelOf(INCOMES, p.annual_income)],
          ["ID", `${ID_TYPES[draft.kyc.id_type].label} ${maskId(draft.kyc.id_number)}`],
          ["CKYC number", draft.kyc.ckyc_number ? maskId(draft.kyc.ckyc_number) : "Not provided"],
        ]}
      />
      {draft.members.map((m, i) => {
        const b = bmi(m.height_cm, m.weight_kg);
        return (
          <Summary
            key={i}
            title={`Member ${i + 1}: ${m.full_name || "—"}`}
            onEdit={() => goTo(1)}
            rows={[
              ["Relationship", labelOf(RELATIONSHIPS, m.relationship)], ["Date of birth", fmtDate(m.dob)],
              ["Gender", labelOf(GENDERS, m.gender)],
              ["Height / weight", m.height_cm && m.weight_kg ? `${m.height_cm} cm / ${m.weight_kg} kg${b ? ` (BMI ${b.value})` : ""}` : ""],
              ["Conditions", m.conditions.length ? m.conditions.map((c) => labelOf(CONDITIONS, c)).join(", ") : "None"],
              ...(m.conditions.length ? [["Condition details", m.condition_details] as [string, string]] : []),
              ["Medications", m.medications || "None"],
              ["Hospitalised (4 yrs)", yes(m.hospitalised_last_4_years)], ["Tobacco", yes(m.tobacco)], ["Alcohol", yes(m.alcohol)],
            ]}
          />
        );
      })}
      <Summary
        title="Nominee & previous insurance"
        onEdit={() => goTo(2)}
        rows={[
          ["Nominee", draft.nominee.full_name], ["Relationship", labelOf(RELATIONSHIPS, draft.nominee.relationship)],
          ["Nominee's date of birth", fmtDate(draft.nominee.dob)],
          ...(nomineeIsMinor(draft) ? [["Appointee", draft.nominee.appointee_name] as [string, string]] : []),
          ["Previous policy", draft.previous_policy.has_previous ? `${draft.previous_policy.insurer} · ${draft.previous_policy.policy_number}` : "None"],
        ]}
      />
      <fieldset className="space-y-4 rounded-2xl border border-line bg-white p-5">
        <legend className="sr-only">Declarations</legend>
        <h3 className={h3} aria-hidden>Declarations</h3>
        <p className="-mt-2 text-sm text-muted">Tick each box to confirm. All are needed to submit.</p>
        {DECLARATIONS.map((k) => (
          <Checkbox key={k} id={fieldId(`declarations.${k}`)} checked={draft.declarations[k]} onChange={(v) => setDecl(k, v)} error={errors[`declarations.${k}`]}>
            {text[k]}
          </Checkbox>
        ))}
      </fieldset>
    </div>
  );
}
