import Link from "next/link";
import { AiBadge, btn } from "@/components/ui";

/** Homepage card pointing to the policy document summariser. */
export default function DocsTeaser() {
  return (
    <section
      aria-labelledby="docs-teaser-title"
      className="flex flex-col gap-5 rounded-3xl border border-line bg-white p-6 transition hover:-translate-y-0.5 hover:shadow-md sm:flex-row sm:items-center sm:p-8"
    >
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-ai text-primary">
        <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5" />
        </svg>
      </span>
      <div className="flex-1">
        <p className="inline-flex"><AiBadge /></p>
        <h2 id="docs-teaser-title" className="mt-2 text-2xl font-bold tracking-tight text-ink">Already have a policy? Make sense of it.</h2>
        <p className="mt-1 text-muted">
          Upload any policy wording PDF and get the cover, exclusions and waiting periods in plain language, then ask it questions.
        </p>
      </div>
      <Link href="/documents" className={`${btn} shrink-0 px-5 py-3`}>Summarise a policy</Link>
    </section>
  );
}
