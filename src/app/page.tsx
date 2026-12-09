import { ExamApp } from "@/components/exam-app";
import { getDataset } from "@/lib/exams/dataset";
import { CURRENT_TERM, findTerm } from "@/lib/exams/terms";
import { GITHUB_URL } from "@/lib/site";

// Regenerated in the background at most once an hour (ISR). If the Registrar
// is unreachable during regeneration, the last good page keeps being served.
export const revalidate = 3600;

export default async function Home() {
  const dataset = await getDataset(CURRENT_TERM);
  const term = findTerm(CURRENT_TERM);
  return (
    <ExamApp
      dataset={dataset}
      configuredSiteUrl={process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") ?? ""}
      githubUrl={GITHUB_URL}
      termLabelAr={term?.labelAr ?? dataset.termLabel}
    />
  );
}
