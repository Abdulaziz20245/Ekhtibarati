import { getDataset } from "@/lib/exams/dataset";
import { REVALIDATE_SECONDS } from "@/lib/exams/registrar";
import { TERMS } from "@/lib/exams/terms";

// Prerendered per allowlisted term and regenerated at most hourly (ISR).
// Unknown terms return 404 without touching the registrar.
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return TERMS.map((t) => ({ term: t.code }));
}

export async function GET(_request: Request, context: { params: Promise<{ term: string }> }) {
  const { term } = await context.params;
  const dataset = await getDataset(term);
  return Response.json(dataset, {
    headers: {
      "Cache-Control": `public, max-age=600, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=86400`,
    },
  });
}
