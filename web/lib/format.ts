const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const rupees = (n: number) => `₹${inr.format(n)}`;

export function lakhs(n: number) {
  if (n >= 10_000_000) return `₹${+(n / 10_000_000).toFixed(2)} Cr`;
  return `₹${+(n / 100_000).toFixed(1)} L`;
}

export const membersLabel = (m: { age: number }[]) =>
  `${m.length} ${m.length === 1 ? "member" : "members"} (${m.map((x) => x.age).join(", ")})`;

export const parseAges = (s: string) =>
  s.split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 120);

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const SUM_INSURED_OPTIONS = [300000, 500000, 1000000, 2500000, 5000000];

const PROFILE_KEY = "insureai.profile";
export interface Profile { ages: number[]; city: string; sum_insured?: number }

export function loadProfile(): Profile | null {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
  } catch {
    return null;
  }
}
export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {}
}

/** claim_settlement_ratio arrives as a fraction (0.97); tolerate a percent too. */
export const csr = (r: number) => `${Math.round((r <= 1 ? r * 100 : r) * 10) / 10}%`;
