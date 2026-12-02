"use client";
import { ErrorState } from "@/components/ui";
import { useApi } from "@/lib/useApi";
import type { Plan } from "@/lib/types";
import AdvisorTeaser from "./AdvisorTeaser";
import DocsTeaser from "./DocsTeaser";
import PlanExplorer from "./PlanExplorer";
import Stats from "./Stats";
import { Reveal } from "@/components/motion";

/** Catalogue-driven homepage sections; one plans fetch shared by all of them. */
export default function HomeSections() {
  const { data, error, reload } = useApi<Plan[]>("/catalog/plans");
  const plans = data ?? [];
  return (
    <>
      {error !== null && <ErrorState error={error} onRetry={reload} />}
      <Stats plans={plans} />
      <Reveal><AdvisorTeaser plans={plans} /></Reveal>
      <Reveal><DocsTeaser /></Reveal>
      <Reveal><PlanExplorer plans={plans} /></Reveal>
    </>
  );
}
