import type { Metadata } from "next";
import { Suspense } from "react";
import DocumentsApp from "@/components/docs/DocumentsApp";
import { Loading } from "@/components/ui";

export const metadata: Metadata = {
  title: "Policy document summariser — InsureAI",
  description: "Upload a health insurance policy wording and get a plain-language summary, section by section, with answers quoted from the document.",
};

export default function DocumentsPage() {
  // DocumentsApp reads ?job= via useSearchParams, so it needs its own Suspense boundary.
  return (
    <Suspense fallback={<Loading />}>
      <DocumentsApp />
    </Suspense>
  );
}
