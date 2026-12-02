import { DocIcon } from "@/components/docs/icons";
import { AiBadge, AiFootnote } from "@/components/ui";
import type { CompareResult } from "./types";

// Literal class names so Tailwind picks them up.
const COLS: Record<number, string> = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

/** Overall answer, then one card per source with its quote and page. */
export default function CompareResultView({ result }: { result: CompareResult }) {
  return (
    <section aria-labelledby="result-title" className="animate-fade-up space-y-4">
      <div className="rounded-2xl border border-line bg-white p-5 sm:p-6">
        <h2 id="result-title" className="flex items-center gap-2 text-lg font-bold text-ink">
          <AiBadge /> Answer
        </h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{result.answer}</p>
      </div>
      <ul className={`grid gap-4 md:grid-cols-2 ${COLS[result.rows.length] ?? ""}`}>
        {result.rows.map((r) => (
          <li key={r.source_id} className="flex flex-col rounded-2xl border border-line bg-white p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{r.source_type === "plan" ? "Plan" : "Policy PDF"}</p>
            <h3 className="mt-0.5 font-semibold text-ink">{r.title}</h3>
            <p className="mt-2 whitespace-pre-line text-sm text-ink">{r.answer}</p>
            {r.quoted_text && (
              <blockquote className="mt-3 border-l-2 border-primary pl-3 text-xs italic leading-relaxed text-muted">
                &ldquo;{r.quoted_text}&rdquo;
              </blockquote>
            )}
            {r.page != null && (
              <p className="mt-3 inline-flex w-fit items-center gap-1 rounded-md bg-bg px-1.5 py-0.5 text-xs font-semibold text-muted">
                <DocIcon name="book" className="h-3 w-3" /> Page {r.page}
              </p>
            )}
          </li>
        ))}
      </ul>
      <AiFootnote source={result.source} />
    </section>
  );
}
