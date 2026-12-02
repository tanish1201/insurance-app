/** Shapes for the AI document summariser (see CONTRACT.md, "AI document summariser"). */

export interface DocSample {
  id: string;
  title: string;
  insurer: string;
  pages: number;
  size_kb: number;
}

export type DocStatus = "queued" | "extracting" | "summarising" | "sections" | "done" | "failed";

export interface DocSummary {
  overview: string;
  key_facts: { label: string; value: string }[];
  coverage: string[];
  exclusions: string[];
  waiting_periods: string[];
  costs_and_limits: string[];
  claim_process: string[];
  watch_outs: string[];
  source: "llm" | "fallback";
}

export interface DocSection {
  title: string;
  pages: string;
  summary: string | null;
}

export interface DocJob {
  job_id: string;
  title: string;
  pages: number;
  words: number;
  status: DocStatus;
  progress: number;
  step: string;
  error: string | null;
  summary: DocSummary | null;
  sections: DocSection[];
  /** True once the document is searchable for /ai/compare (RAG). */
  indexed?: boolean;
}

export interface DocAnswer {
  answer: string;
  quoted_text: string | null;
  page: number | null;
  source: "llm" | "fallback";
}

/** What started the current job, so a failed job can be retried. */
export type DocOrigin = { kind: "sample"; id: string } | { kind: "file"; file: File };
