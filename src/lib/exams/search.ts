import type { Exam } from "@/lib/widget/core";

const compact = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Course search: case-insensitive and space-insensitive for codes
 * ("swe363", "SWE 363", "swe-363"), plus plain substring matching on titles.
 * Results are ranked: exact code, code prefix, department, code contains, title.
 */
export function searchExams(exams: Exam[], query: string, limit = 40): Exam[] {
  const q = compact(query);
  const words = query.toLowerCase().replace(/\s+/g, " ").trim();
  if (!q && !words) return [];
  const scored: { e: Exam; score: number }[] = [];
  for (const e of exams) {
    const code = compact(e.code);
    let score = -1;
    if (q && code === q) score = 0;
    else if (q && code.startsWith(q)) score = 1;
    else if (q && q.length >= 3 && code.includes(q)) score = 3;
    else if (words.length >= 2 && e.title.toLowerCase().includes(words)) score = 4;
    if (score >= 0) scored.push({ e, score });
  }
  scored.sort((a, b) => a.score - b.score || a.e.code.localeCompare(b.e.code) || a.e.startMs - b.e.startMs);
  return scored.slice(0, limit).map((s) => s.e);
}
