import { ApiError, TOKEN_KEY, api } from "@/lib/api";
import type { DocOrigin } from "./types";

export const MAX_BYTES = 10 * 1024 * 1024;

/** Client-side checks before upload; returns an error message or null. */
export function checkFile(file: File): string | null {
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return "Please choose a PDF file.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_BYTES) return `This file is ${mb(file.size)}. The limit is 10 MB.`;
  return null;
}

export const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Multipart upload (lib/api JSON-encodes bodies, so this uses fetch directly with the same error shape). */
export async function uploadDoc(file: File): Promise<{ job_id: string }> {
  const body = new FormData();
  body.append("file", file);
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  let res: Response;
  try {
    res = await fetch("/api/ai/docs", {
      method: "POST",
      body,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "network_error", "Could not reach the server.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    const fallback = res.status === 413 ? "This file is too large. The limit is 10 MB." : `Upload failed (${res.status}).`;
    throw new ApiError(res.status, err?.code ?? "error", err?.message ?? fallback);
  }
  return data as { job_id: string };
}

export function startJob(origin: DocOrigin) {
  return origin.kind === "file"
    ? uploadDoc(origin.file)
    : api<{ job_id: string }>(`/ai/docs/samples/${encodeURIComponent(origin.id)}`, { method: "POST" });
}
