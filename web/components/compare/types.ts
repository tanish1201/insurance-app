/** Shapes for POST /ai/compare (see CONTRACT.md, "RAG"). */

export interface CompareRow {
  source_type: "plan" | "doc";
  source_id: string;
  title: string;
  answer: string;
  quoted_text: string | null;
  page: number | null;
}

export interface CompareResult {
  answer: string;
  rows: CompareRow[];
  source: "llm" | "fallback";
}

/** Indexing state of a picked sample PDF. */
export interface SampleJob {
  jobId: string | null;
  indexed: boolean;
  error: unknown;
}
