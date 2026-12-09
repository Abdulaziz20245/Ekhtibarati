import type { Exam } from "@/lib/widget/core";

/** Calendar export. The schedule has no end times, so events assume this length. */
export const ASSUMED_DURATION_MS = 2 * 60 * 60 * 1000;

function utcStamp(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** RFC 5545 text escaping. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** RFC 5545 line folding at 75 octets. */
export function foldLine(line: string): string {
  const bytes = new TextEncoder();
  const out: string[] = [];
  let current = "";
  for (const ch of line) {
    if (bytes.encode(current + ch).length > (out.length ? 74 : 75)) {
      out.push(current);
      current = ch;
    } else current += ch;
  }
  out.push(current);
  return out.join("\r\n ");
}

export function buildIcs(exams: Exam[], opts: { term: string; nowMs: number; siteUrl: string }): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MyExams//KFUPM Final Exams//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:اختباراتي | MyExams",
  ];
  for (const e of exams) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id.replace("#", "-")}-${opts.term}@myexams`,
      `DTSTAMP:${utcStamp(opts.nowMs)}`,
      `DTSTART:${utcStamp(e.startMs)}`,
      `DTEND:${utcStamp(e.startMs + ASSUMED_DURATION_MS)}`,
      `SUMMARY:${escapeText(`${e.code} Final Exam`)}`,
      `LOCATION:${escapeText(e.location)}`,
      `DESCRIPTION:${escapeText(
        `${e.title}\nUnofficial (MyExams). End time assumed; verify on the KFUPM Registrar's official schedule.\n${opts.siteUrl}`,
      )}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT12H",
      `DESCRIPTION:${escapeText(`${e.code} exam tomorrow`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
