export type Role = "customer" | "insurer";
export interface User { id: number; email: string; name: string; role: Role; insurer_id: number | null }
export interface Plan {
  id: number; insurer_id: number; insurer_name: string; claim_settlement_ratio: number; name: string;
  sum_insured: number; base_premium: number; features: string[]; waiting_period_months: number;
  copay_percent: number; room_rent_limit: string; created_at: string;
}
export interface PlanDetail extends Plan { policy_text: string }
export interface Member { age: number }
export interface Quote { plan: Plan; premium: number }
export interface CartItem {
  plan_id: number; plan_name: string; insurer_name: string; sum_insured: number;
  members: Member[]; city: string; premium: number;
}
export type OrderStatus = "PENDING" | "ACTIVE" | "FAILED";
export interface Order {
  id: number; user_id: number; plan_id: number; insurer_id: number; plan_name: string; insurer_name: string;
  members: Member[]; city: string; premium: number; status: OrderStatus; policy_number: string | null; created_at: string;
  proposal_complete: boolean; underwriting_note: string | null;
}
export interface Payment { id: number; order_id: number; amount: number; status: "SUCCEEDED" | "FAILED"; idempotency_key: string; created_at: string }
export interface Notification { id: number; type: string; message: string; read: boolean; created_at: string }
export type AiSource = "llm" | "fallback";
export interface ChatMessage { role: "user" | "assistant"; content: string }
export interface ChatReply { reply: string; recommended_plan_ids: number[]; source: AiSource }
export interface PlanSummary { summary: string; highlights: string[]; watch_outs: string[]; source: AiSource }
export interface AskAnswer { answer: string; quoted_clause: string | null; source: AiSource }
export interface Sales {
  total_policies: number; total_premium: number;
  by_plan: { plan_id: number; plan_name: string; policies: number; premium: number }[];
  recent: Order[];
}

// Proposal form (CONTRACT.md "Proposal form")
export type Gender = "male" | "female" | "other";
export type Relationship = "self" | "spouse" | "son" | "daughter" | "father" | "mother" | "other";
export type IncomeBand = "<5L" | "5-10L" | "10-25L" | ">25L";
export type IdType = "PAN" | "AADHAAR" | "PASSPORT" | "VOTER_ID" | "DRIVING_LICENCE";
export type Condition =
  | "diabetes" | "hypertension" | "heart_disease" | "thyroid" | "asthma" | "cancer" | "kidney_disease" | "other";
export interface Proposer {
  full_name: string; dob: string; gender: Gender; mobile: string; email: string; address_line: string;
  city: string; state: string; pincode: string; occupation: string; annual_income: IncomeBand;
}
export interface Kyc { id_type: IdType; id_number: string; ckyc_number?: string | null }
export interface ProposalMember {
  full_name: string; relationship: Relationship; dob: string; gender: Gender; height_cm: number; weight_kg: number;
  conditions: Condition[]; condition_details?: string | null; medications?: string | null;
  hospitalised_last_4_years: boolean; tobacco: boolean; alcohol: boolean;
}
export interface Nominee { full_name: string; relationship: Relationship; dob: string; appointee_name?: string | null }
export interface PreviousPolicy { has_previous: boolean; insurer?: string | null; policy_number?: string | null }
export type DeclarationKey = "info_true" | "read_policy_wording" | "free_look_ack" | "data_consent" | "kyc_consent" | "terms_accepted";
export type Declarations = Record<DeclarationKey, boolean>;
export interface Proposal {
  proposer: Proposer; kyc: Kyc; members: ProposalMember[]; nominee: Nominee;
  previous_policy: PreviousPolicy; declarations: Declarations;
}
/** GET /orders/{id}/proposal: ID numbers come back masked. */
export interface StoredProposal extends Proposal { terms_version: string; submitted_at: string | null }
