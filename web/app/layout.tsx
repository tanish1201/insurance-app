import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import Header, { Logo } from "@/components/Header";
import { Loading } from "@/components/ui";
import { AuthProvider } from "@/lib/auth";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "InsureAI — Health insurance, explained",
  description: "Compare health insurance plans from top insurers, with an AI advisor that explains every policy.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <AuthProvider>
          {/* Header reads usePathname: with cacheComponents it must sit inside Suspense for dynamic routes. */}
          <Suspense fallback={<div aria-hidden className="sticky top-0 z-20 h-16 bg-white/85" />}>
            <Header />
          </Suspense>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  );
}

const FOOTER = [
  { title: "Product", links: [["/#quote", "Get quotes"], ["/#explore-title", "Browse plans"], ["/advisor", "AI Advisor"], ["/my-policies", "My policies"]] },
  { title: "For insurers", links: [["/insurer", "Insurer dashboard"], ["/signup", "List your plans"], ["/login", "Log in"]] },
];

function Footer() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg font-bold tracking-tight text-ink">
            <Logo size={24} /> InsureAI
          </Link>
          <p className="mt-2 max-w-xs text-sm text-muted">Compare health insurance plans and understand every policy with an AI advisor.</p>
        </div>
        {FOOTER.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{col.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {col.links.map(([href, text]) => (
                <li key={href}>
                  <Link href={href} className="rounded text-ink hover:text-primary hover:underline">{text}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">Legal</h2>
          <p className="mt-3 text-sm text-muted">Demo marketplace. Payments are simulated. Not financial advice.</p>
          <Link href="/terms" className="mt-2 inline-block rounded text-sm text-ink hover:text-primary hover:underline">Terms, privacy &amp; disclosures</Link>
        </div>
      </div>
      <p className="border-t border-line py-4 text-center text-xs text-muted">InsureAI is a demo project. Plan data is illustrative.</p>
    </footer>
  );
}
