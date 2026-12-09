import { CURRENT_TERM, TERMS } from "@/lib/exams/terms";

export const dynamic = "force-static";

export function GET() {
  return Response.json({
    current: CURRENT_TERM,
    terms: TERMS.map((t) => ({ code: t.code, label: t.label, url: `/api/exams/${t.code}` })),
    source: "https://registrar.kfupm.edu.sa/exams-grades/final-exam-schedule/",
    note: "Unofficial mirror of the KFUPM Registrar final exam schedule. Official announcements prevail.",
  });
}
