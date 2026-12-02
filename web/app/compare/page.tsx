import type { Metadata } from "next";
import { Suspense } from "react";
import CompareApp from "@/components/compare/CompareApp";
import { Loading } from "@/components/ui";

export const metadata: Metadata = {
  title: "Compare policies — InsureAI",
  description: "Ask one question across up to four plans or policy wordings and see each answer side by side, quoted from the policy text.",
};

export default function ComparePage() {
  // CompareApp reads ?plans= via useSearchParams, so it needs its own Suspense boundary.
  return (
    <Suspense fallback={<Loading />}>
      <CompareApp />
    </Suspense>
  );
}
