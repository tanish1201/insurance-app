/** Proposal form state, options and validation. Validation mirrors order-service (CONTRACT.md "Proposal form"). */
import type {
  Condition, DeclarationKey, Gender, IdType, IncomeBand, Member, Proposal, Relationship, User,
} from "@/lib/types";

export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
  // Union territories
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi",
  "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

export const GENDERS: [Gender, string][] = [["male", "Male"], ["female", "Female"], ["other", "Other"]];
export const RELATIONSHIPS: [Relationship, string][] = [
  ["self", "Self"], ["spouse", "Spouse"], ["son", "Son"], ["daughter", "Daughter"],
  ["father", "Father"], ["mother", "Mother"], ["other", "Other"],
];
export const INCOMES: [IncomeBand, string][] = [
  ["<5L", "Below ₹5 lakh"], ["5-10L", "₹5–10 lakh"], ["10-25L", "₹10–25 lakh"], [">25L", "Above ₹25 lakh"],
];
export const CONDITIONS: [Condition, string][] = [
  ["diabetes", "Diabetes"], ["hypertension", "High blood pressure"], ["heart_disease", "Heart disease"],
  ["thyroid", "Thyroid disorder"], ["asthma", "Asthma / lung disease"], ["cancer", "Cancer"],
  ["kidney_disease", "Kidney disease"], ["other", "Other condition"],
];

export const ID_TYPES: Record<IdType, { label: string; pattern: RegExp; hint: string; error: string }> = {
  PAN: { label: "PAN card", pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/, hint: "10 characters, e.g. ABCDE1234F", error: "PAN must look like ABCDE1234F (5 letters, 4 digits, 1 letter)" },
  AADHAAR: { label: "Aadhaar", pattern: /^\d{12}$/, hint: "12 digits, e.g. 1234 5678 9012", error: "Aadhaar number must be 12 digits" },
  PASSPORT: { label: "Passport", pattern: /^[A-Z][0-9]{7}$/, hint: "1 letter + 7 digits, e.g. K1234567", error: "Passport number must be 1 letter followed by 7 digits" },
  VOTER_ID: { label: "Voter ID (EPIC)", pattern: /^[A-Z]{3}[0-9]{7}$/, hint: "3 letters + 7 digits, e.g. ABC1234567", error: "Voter ID must be 3 letters followed by 7 digits" },
  DRIVING_LICENCE: { label: "Driving licence", pattern: /^[A-Z]{2}[0-9]{2}[A-Z0-9]{9,13}$/, hint: "e.g. MH12 20110012345", error: "Enter a valid driving licence number, e.g. MH1220110012345" },
};

export const DECLARATIONS: DeclarationKey[] = [
  "info_true", "read_policy_wording", "free_look_ack", "data_consent", "kyc_consent", "terms_accepted",
];

export interface MemberDraft {
  full_name: string; relationship: Relationship | ""; dob: string; gender: Gender | "";
  height_cm: string; weight_kg: string; conditions: Condition[]; condition_details: string; medications: string;
  hospitalised_last_4_years: boolean; tobacco: boolean; alcohol: boolean;
}

export interface Draft {
  proposer: {
    full_name: string; dob: string; gender: Gender | ""; mobile: string; email: string; address_line: string;
    city: string; state: string; pincode: string; occupation: string; annual_income: IncomeBand | "";
  };
  kyc: { id_type: IdType; id_number: string; ckyc_number: string };
  members: MemberDraft[];
  nominee: { full_name: string; relationship: Relationship | ""; dob: string; appointee_name: string };
  previous_policy: { has_previous: boolean; insurer: string; policy_number: string };
  declarations: Record<DeclarationKey, boolean>;
}

export type Errors = Record<string, string>;

export function emptyDraft(members: Member[], city: string, user: User | null): Draft {
  return {
    proposer: {
      full_name: user?.name ?? "", dob: "", gender: "", mobile: "", email: user?.email ?? "", address_line: "",
      city, state: "", pincode: "", occupation: "", annual_income: "",
    },
    kyc: { id_type: "PAN", id_number: "", ckyc_number: "" },
    members: members.map((_, i) => ({
      full_name: "", relationship: i === 0 ? "self" : "", dob: "", gender: "", height_cm: "", weight_kg: "",
      conditions: [], condition_details: "", medications: "", hospitalised_last_4_years: false, tobacco: false, alcohol: false,
    })),
    nominee: { full_name: "", relationship: "", dob: "", appointee_name: "" },
    previous_policy: { has_previous: false, insurer: "", policy_number: "" },
    declarations: { info_true: false, read_policy_wording: false, free_look_ack: false, data_consent: false, kyc_consent: false, terms_accepted: false },
  };
}

/** Whole years between an ISO date and today; null for an empty/invalid date. */
export function ageFrom(dob: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split("-").map(Number);
  const t = new Date();
  return t.getFullYear() - y - (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d) ? 1 : 0);
}

export const todayIso = () => {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
};

export function bmi(heightCm: string, weightKg: string): { value: number; band: string; ok: boolean } | null {
  const h = Number(heightCm) / 100;
  const w = Number(weightKg);
  if (!h || !w || h < 0.3 || w < 2) return null;
  const value = Math.round((w / (h * h)) * 10) / 10;
  const band = value < 18.5 ? "Underweight" : value < 25 ? "Healthy" : value < 30 ? "Overweight" : "Obese";
  return { value, band, ok: band === "Healthy" };
}

export const cleanId = (v: string) => v.replace(/[\s-]/g, "").toUpperCase();

const req = (e: Errors, key: string, v: string, msg: string) => {
  if (!v.trim()) e[key] = msg;
};

function checkDob(e: Errors, key: string, v: string, who: string) {
  if (!v) e[key] = `Enter ${who} date of birth`;
  else if (v > todayIso()) e[key] = "Date of birth cannot be in the future";
  else if (v < "1900-01-01") e[key] = "Enter a valid date of birth";
}

export function validateProposer(d: Draft): Errors {
  const e: Errors = {};
  const p = d.proposer;
  if (p.full_name.trim().length < 2) e["proposer.full_name"] = "Enter your full name as on your ID";
  checkDob(e, "proposer.dob", p.dob, "your");
  if (!e["proposer.dob"] && (ageFrom(p.dob) ?? 0) < 18) e["proposer.dob"] = "The proposer must be at least 18 years old";
  if (!p.gender) e["proposer.gender"] = "Select a gender";
  if (!/^[6-9]\d{9}$/.test(p.mobile.trim())) e["proposer.mobile"] = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email.trim())) e["proposer.email"] = "Enter a valid email address";
  if (p.address_line.trim().length < 5) e["proposer.address_line"] = "Enter your house number and street";
  req(e, "proposer.city", p.city, "Enter your city");
  req(e, "proposer.state", p.state, "Select your state or UT");
  if (!/^[1-9]\d{5}$/.test(p.pincode.trim())) e["proposer.pincode"] = "Enter a valid 6-digit PIN code";
  req(e, "proposer.occupation", p.occupation, "Enter your occupation");
  if (!p.annual_income) e["proposer.annual_income"] = "Select your income band";
  const id = cleanId(d.kyc.id_number);
  if (!id) e["kyc.id_number"] = "Enter your ID number";
  else if (!ID_TYPES[d.kyc.id_type].pattern.test(id)) e["kyc.id_number"] = ID_TYPES[d.kyc.id_type].error;
  const ck = d.kyc.ckyc_number.trim();
  if (ck && !/^\d{14}$/.test(ck)) e["kyc.ckyc_number"] = "CKYC number must be 14 digits";
  return e;
}

export function ageMismatch(m: MemberDraft, quoted: number): number | null {
  const a = ageFrom(m.dob);
  return a !== null && Math.abs(a - quoted) > 1 ? a : null;
}

export function validateMembers(d: Draft, quoted: Member[]): Errors {
  const e: Errors = {};
  d.members.forEach((m, i) => {
    const k = `members.${i}.`;
    if (m.full_name.trim().length < 2) e[k + "full_name"] = "Enter the member's full name";
    if (!m.relationship) e[k + "relationship"] = "Select a relationship";
    checkDob(e, k + "dob", m.dob, "the member's");
    const off = ageMismatch(m, quoted[i]?.age ?? 0);
    if (!e[k + "dob"] && off !== null)
      e[k + "dob"] = `This date of birth gives age ${off}, but the quote was for age ${quoted[i]?.age}. Get a new quote if the age is different.`;
    if (!m.gender) e[k + "gender"] = "Select a gender";
    const h = Number(m.height_cm);
    if (!Number.isInteger(h) || h < 30 || h > 250) e[k + "height_cm"] = "Enter height in cm (30–250)";
    const w = Number(m.weight_kg);
    if (!Number.isInteger(w) || w < 2 || w > 300) e[k + "weight_kg"] = "Enter weight in kg (2–300)";
    if (m.conditions.length && !m.condition_details.trim()) e[k + "condition_details"] = "Describe the conditions you ticked";
  });
  return e;
}

export function nomineeIsMinor(d: Draft) {
  const a = ageFrom(d.nominee.dob);
  return a !== null && a < 18;
}

export function validateNominee(d: Draft): Errors {
  const e: Errors = {};
  const n = d.nominee;
  if (n.full_name.trim().length < 2) e["nominee.full_name"] = "Enter the nominee's full name";
  if (!n.relationship) e["nominee.relationship"] = "Select a relationship";
  checkDob(e, "nominee.dob", n.dob, "the nominee's");
  if (!e["nominee.dob"] && nomineeIsMinor(d) && !n.appointee_name.trim())
    e["nominee.appointee_name"] = "The nominee is under 18, so name an appointee";
  const pp = d.previous_policy;
  if (pp.has_previous) {
    req(e, "previous_policy.insurer", pp.insurer, "Enter the previous insurer");
    req(e, "previous_policy.policy_number", pp.policy_number, "Enter the previous policy number");
  }
  return e;
}

export function validateDeclarations(d: Draft): Errors {
  const e: Errors = {};
  for (const k of DECLARATIONS) if (!d.declarations[k]) e[`declarations.${k}`] = "Please tick this box to continue";
  return e;
}

export const fieldId = (path: string) => `pf-${path.replace(/\./g, "-")}`;

const opt = (v: string) => v.trim() || null;

export function toPayload(d: Draft): Proposal {
  const p = d.proposer;
  return {
    proposer: {
      ...p, full_name: p.full_name.trim(), mobile: p.mobile.trim(), email: p.email.trim(), pincode: p.pincode.trim(),
      gender: p.gender as Gender, annual_income: p.annual_income as IncomeBand,
    },
    kyc: { id_type: d.kyc.id_type, id_number: cleanId(d.kyc.id_number), ckyc_number: opt(d.kyc.ckyc_number) },
    members: d.members.map((m) => ({
      ...m, relationship: m.relationship as Relationship, gender: m.gender as Gender,
      height_cm: Number(m.height_cm), weight_kg: Number(m.weight_kg),
      condition_details: m.conditions.length ? opt(m.condition_details) : null, medications: opt(m.medications),
    })),
    nominee: {
      ...d.nominee, relationship: d.nominee.relationship as Relationship,
      appointee_name: nomineeIsMinor(d) ? opt(d.nominee.appointee_name) : null,
    },
    previous_policy: d.previous_policy.has_previous
      ? { has_previous: true, insurer: opt(d.previous_policy.insurer), policy_number: opt(d.previous_policy.policy_number) }
      : { has_previous: false },
    declarations: d.declarations,
  };
}

// Progress survives a refresh (sessionStorage, per order). The ID numbers are never stored.
const key = (orderId: number | string) => `insureai.proposal.${orderId}`;

export function loadSaved(orderId: number | string): { step: number; draft: Draft } | null {
  try {
    const raw = sessionStorage.getItem(key(orderId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function save(orderId: number | string, step: number, draft: Draft) {
  try {
    const safe: Draft = { ...draft, kyc: { ...draft.kyc, id_number: "", ckyc_number: "" } };
    sessionStorage.setItem(key(orderId), JSON.stringify({ step, draft: safe }));
  } catch {}
}

export function clearSaved(orderId: number | string) {
  try {
    sessionStorage.removeItem(key(orderId));
  } catch {}
}
