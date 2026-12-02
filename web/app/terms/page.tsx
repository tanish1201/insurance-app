import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms & Privacy — InsureAI",
  description: "Terms & Conditions and Privacy Notice for the InsureAI demo health-insurance marketplace.",
};

const UPDATED = "1 December 2026";
const VERSION = "2026-12";

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "demo",
    title: "This is a demo",
    body: (
      <>
        <p>
          InsureAI is a demonstration marketplace built to show how buying health insurance online can work. Plans,
          insurers and prices are illustrative. <strong>Payments are simulated: no real money moves and no real policy is
          issued.</strong> Please don&apos;t enter real identity numbers or health details.
        </p>
        <p>Insurance is the subject matter of solicitation.</p>
      </>
    ),
  },
  {
    id: "about",
    title: "Who we are and what we do",
    body: (
      <>
        <p>
          InsureAI lists health insurance plans from insurers, shows quotes, and helps you compare them. When you buy, your
          proposal goes to the insurer you chose. The insurer decides whether to accept it, issues the policy, and settles
          claims. The policy wording is the final word on what is covered.
        </p>
        <p>
          Our AI advisor explains plans in plain language. It can be wrong, it is not financial advice, and you should
          check the policy wording before you buy.
        </p>
      </>
    ),
  },
  {
    id: "proposal",
    title: "Your proposal and disclosures",
    body: (
      <>
        <p>
          Before you pay, you fill in a proposal form: your details, identity proof (KYC), the health of everyone being
          insured, and a nominee. Answer every question honestly and completely.
        </p>
        <p>
          Not disclosing a material fact (such as an illness, a treatment or tobacco use) can lead to a claim being
          rejected or the policy being cancelled. Under Section 45 of the Insurance Act, 1938, an insurer cannot question a
          policy on any ground after three years from when it was issued.
        </p>
        <p>
          Depending on your answers, the insurer may ask for a medical check-up, add a waiting period, or charge an extra
          premium (a &ldquo;loading&rdquo;). You&apos;ll be told before the policy is issued.
        </p>
      </>
    ),
  },
  {
    id: "cis",
    title: "Customer Information Sheet",
    body: (
      <>
        <p>Every health policy comes with a Customer Information Sheet (CIS) that summarises, in a standard format:</p>
        <ul>
          <li>the sum insured and what is covered (hospitalisation, day-care, pre- and post-hospitalisation);</li>
          <li>what is not covered (exclusions);</li>
          <li>waiting periods, including for pre-existing diseases and specific illnesses;</li>
          <li>limits such as room rent caps, sub-limits and co-payment;</li>
          <li>how to claim, renewal terms, free-look and grievance contacts.</li>
        </ul>
        <p>
          On InsureAI you&apos;ll find these points on each plan&apos;s page, with the full policy wording. Read them before you
          buy.
        </p>
      </>
    ),
  },
  {
    id: "free-look",
    title: "Free-look period (30 days)",
    body: (
      <p>
        You have 30 days from receiving your policy document to review it. If you&apos;re not happy, you can cancel it in
        this period without giving a reason. You get your premium back, minus the premium for the days you were covered,
        any medical check-up costs, and stamp duty. Free-look doesn&apos;t apply to renewals.
      </p>
    ),
  },
  {
    id: "cancellation",
    title: "Cancellation and refunds",
    body: (
      <>
        <p>
          After the free-look period you can still cancel at any time by telling the insurer. If no claim has been made, the
          insurer refunds the premium for the unused part of the policy year, as set out in the policy wording.
        </p>
        <p>
          The insurer can cancel only for proven fraud or non-disclosure, with notice to you. Refunds go back to the original
          payment method, normally within 7 working days of approval. In this demo, no refunds are processed because no
          money is taken.
        </p>
      </>
    ),
  },
  {
    id: "claims",
    title: "Claims",
    body: (
      <>
        <p>Claims are handled by the insurer (or its Third Party Administrator), not by InsureAI.</p>
        <ul>
          <li><strong>Cashless:</strong> at a network hospital, show your policy card and the hospital requests approval from the insurer.</li>
          <li><strong>Reimbursement:</strong> pay the hospital, then send the bills and discharge summary to the insurer within the time the policy allows.</li>
          <li>Tell the insurer as early as possible: before a planned admission, or within 24 hours of an emergency one.</li>
        </ul>
      </>
    ),
  },
  {
    id: "grievances",
    title: "Complaints and grievance redressal",
    body: (
      <ol>
        <li><strong>Insurer first.</strong> Write to the insurer&apos;s Grievance Redressal Officer (GRO), whose contact details are in your policy. They must reply within 14 days.</li>
        <li><strong>Bima Bharosa.</strong> If you&apos;re not satisfied, or get no reply, you can escalate on IRDAI&apos;s Bima Bharosa portal (bimabharosa.irdai.gov.in) or call the IRDAI toll-free number 155255.</li>
        <li><strong>Insurance Ombudsman.</strong> If the issue is still unresolved after 30 days, or you disagree with the insurer&apos;s reply, you can complain free of charge to the Insurance Ombudsman for your area within one year of the insurer&apos;s final reply.</li>
      </ol>
    ),
  },
  {
    id: "data",
    title: "Privacy notice: what we collect and why",
    body: (
      <>
        <p>We follow the Digital Personal Data Protection (DPDP) Act, 2023. We collect only what we need:</p>
        <ul>
          <li><strong>Account data</strong> (name, email, password stored as a secure hash) to log you in.</li>
          <li><strong>Quote data</strong> (ages, city) to calculate premiums.</li>
          <li><strong>Proposal data</strong> (contact details, address, identity proof, health and lifestyle answers, nominee) so the insurer can verify your identity, assess the risk (underwriting) and settle claims.</li>
          <li><strong>Payment records</strong> (amount, status), never card or bank details.</li>
        </ul>
        <p>
          We store only the last four characters of your ID number. Health data is shared only with the insurer you chose,
          and never sold or used for advertising. We process it on the basis of your consent, which you give on the
          proposal form.
        </p>
      </>
    ),
  },
  {
    id: "retention",
    title: "How long we keep data",
    body: (
      <p>
        Proposal and policy records are kept for as long as the policy is active and then for the period that insurance and
        anti-money-laundering laws require (generally up to 10 years after the policy ends), so claims and disputes can be
        handled. Your cart expires after 24 hours. Data we no longer need is deleted.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights under the DPDP Act",
    body: (
      <>
        <p>You can:</p>
        <ul>
          <li>get a summary of the personal data we hold about you and who we&apos;ve shared it with;</li>
          <li>ask us to correct, complete or update it;</li>
          <li>ask us to erase it, unless the law requires us to keep it;</li>
          <li>withdraw consent at any time (this may mean the insurer can&apos;t continue your cover or process a claim);</li>
          <li>nominate someone to exercise these rights if you die or can&apos;t act;</li>
          <li>complain to our Grievance Officer, and then to the Data Protection Board of India.</li>
        </ul>
        <p>For this demo, contact the project team that runs it. No real data should be submitted.</p>
      </>
    ),
  },
  {
    id: "general",
    title: "Other terms",
    body: (
      <p>
        Prices shown are indicative until the insurer accepts your proposal. We may update these terms; the version you
        accepted is saved with your proposal. Indian law applies.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <header className="animate-fade-up mb-8">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Version {VERSION} · Updated {UPDATED}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">Terms &amp; Conditions and Privacy Notice</h1>
        <p className="mt-2 max-w-2xl text-muted">The short, plain-language version of how InsureAI works, what happens to your data, and where to go if something goes wrong.</p>
        <p className="mt-4 inline-flex rounded-xl border border-warn/30 bg-warn-bg px-4 py-2 text-sm font-medium text-warn">
          Demo marketplace: payments are simulated and no real policies are issued.
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        <nav aria-label="On this page" className="animate-fade-up lg:sticky lg:top-24 lg:self-start" style={{ animationDelay: "60ms" }}>
          <details className="rounded-2xl border border-line bg-white p-4 lg:hidden">
            <summary className="cursor-pointer text-sm font-semibold text-ink">On this page</summary>
            <Toc />
          </details>
          <div className="hidden lg:block">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">On this page</p>
            <Toc />
          </div>
        </nav>

        <article className="animate-fade-up space-y-4" style={{ animationDelay: "120ms" }}>
          {SECTIONS.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 id={`${s.id}-h`} className="text-lg font-bold text-ink">
                <span className="mr-2 text-muted tabular-nums">{i + 1}.</span>{s.title}
              </h2>
              <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink/85 [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
                {s.body}
              </div>
            </section>
          ))}
          <p className="px-1 text-sm text-muted">
            Ready to compare plans? <Link href="/#quote" className="font-semibold text-primary hover:underline">Get quotes</Link>
          </p>
        </article>
      </div>
    </div>
  );
}

function Toc() {
  return (
    <ol className="mt-3 space-y-1 text-sm">
      {SECTIONS.map((s) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="block rounded-md px-2 py-1 text-muted hover:bg-bg hover:text-ink">{s.title}</a>
        </li>
      ))}
    </ol>
  );
}
