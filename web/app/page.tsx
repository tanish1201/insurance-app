import Link from "next/link";
import QuoteForm from "@/components/QuoteForm";
import HomeSections from "@/components/home/HomeSections";
import { Reveal, RotatingWord } from "@/components/motion";
import { AiBadge, Card, btn, btnGhost } from "@/components/ui";

const points = [
  ["Compare in seconds", "Ranked quotes from multiple insurers, priced for your family and city."],
  ["Policies in plain language", "An AI summary of every plan, plus answers quoted from the policy wording."],
  ["Buy and track online", "Add to cart, compare side by side, pay and get your policy number instantly."],
];

const steps = [
  ["Tell us who to cover", "Ages, city and the cover you want. Prices update as you type."],
  ["Compare or ask the AI", "Rank plans by price, cover or claim ratio, or describe your needs to the Advisor."],
  ["Understand the fine print", "Every plan has an AI summary, and you can ask questions answered from its policy text."],
  ["Buy in a minute", "Pay securely and get your policy number instantly, with updates in your notifications."],
];

const jargon = [
  ["Sum insured", "The most the insurer pays in a policy year. On a family floater, everyone shares it."],
  ["Co-payment", "The share of every claim you pay yourself. A 20% co-pay on a ₹1 lakh bill means you pay ₹20,000."],
  ["Waiting period", "Time after buying before some conditions are covered, e.g. 24–48 months for pre-existing diseases."],
  ["Room rent limit", "A cap on the hospital room you can choose. Pick a costlier room and other charges are cut in proportion."],
  ["No-claim bonus", "Extra cover added for every year without a claim, at no extra premium."],
  ["Claim settlement ratio", "The share of claims an insurer pays out. Higher is better: it signals fewer rejected claims."],
];

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="grid items-start gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
        <div className="pt-2 lg:pt-8">
          <p className="animate-fade-up inline-flex items-center gap-2 rounded-full bg-ai px-3 py-1 text-xs font-semibold text-primary-hover">
            <AiBadge /> AI-first health insurance
          </p>
          <h1 className="animate-fade-up mt-4 text-4xl font-bold leading-tight tracking-tight text-ink sm:text-5xl" style={{ animationDelay: "80ms" }}>
            Health cover that fits your <RotatingWord words={["family", "parents", "budget", "city"]} />, explained clearly.
          </h1>
          <p className="animate-fade-up mt-4 max-w-xl text-lg text-muted" style={{ animationDelay: "160ms" }}>
            Compare plans from leading insurers, ask our AI Advisor what suits you, and understand every clause before you buy.
          </p>
          <div className="animate-fade-up mt-6 flex flex-wrap gap-3" style={{ animationDelay: "240ms" }}>
            <Link href="/advisor" className={`${btnGhost} border-primary text-primary`}>
              Talk to AI Advisor
            </Link>
            <Link href="#explore-title" className={btnGhost}>
              Browse plans
            </Link>
          </div>
          <ul className="mt-8 space-y-4">
            {points.map(([t, d], i) => (
              <li key={t} className="animate-fade-up flex gap-3" style={{ animationDelay: `${320 + i * 80}ms` }}>
                <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                <div>
                  <p className="font-semibold text-ink">{t}</p>
                  <p className="text-sm text-muted">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <Card className="animate-fade-up p-6 shadow-sm sm:p-8">
          <h2 id="quote" className="scroll-mt-24 text-xl font-bold text-ink">
            Get quotes
          </h2>
          <p className="mb-5 mt-1 text-sm text-muted">Pick a preset or enter ages. No sign-up needed.</p>
          <QuoteForm />
        </Card>
      </section>

      <HomeSections />

      <Reveal>
        <section aria-labelledby="how-title">
          <h2 id="how-title" className="text-2xl font-bold tracking-tight sm:text-3xl">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d], i) => (
              <li key={t} className="rounded-2xl border border-line bg-white p-5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ai text-sm font-bold text-primary-hover">{i + 1}</span>
                <p className="mt-3 font-semibold text-ink">{t}</p>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </li>
            ))}
          </ol>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="jargon-title" className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 id="jargon-title" className="text-2xl font-bold tracking-tight sm:text-3xl">Insurance jargon, decoded</h2>
            <p className="mt-2 text-muted">The terms that decide what you actually get paid. Tap one to see what it means.</p>
            <Link href="/advisor" className={`${btnGhost} mt-4`}>Ask the AI about any term</Link>
          </div>
          <div className="divide-y divide-line rounded-2xl border border-line bg-white">
            {jargon.map(([term, meaning]) => (
              <details key={term} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {term}
                  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted transition-transform group-open:rotate-45">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </summary>
                <p className="animate-fade-up mt-2 text-sm text-muted">{meaning}</p>
              </details>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-line bg-white p-8 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Ready to see your price?</h2>
            <p className="mt-1 text-muted">It takes under a minute, and you can buy online today.</p>
          </div>
          <Link href="#quote" className={`${btn} px-6 py-3 text-base`}>Get my quotes</Link>
        </section>
      </Reveal>
    </div>
  );
}
