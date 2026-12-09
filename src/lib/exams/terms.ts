/**
 * Terms the app serves. This list is also the allowlist for upstream requests:
 * the server only ever asks the registrar for these exact term codes.
 * To add a term, append it here (and optionally add a verified snapshot).
 */
export interface TermInfo {
  code: string;
  label: string;
  labelAr: string;
}

export const TERMS: TermInfo[] = [{ code: "202610", label: "Term 261", labelAr: "الفصل 261" }];

export const CURRENT_TERM = TERMS[0].code;

export function findTerm(code: string): TermInfo | undefined {
  return TERMS.find((t) => t.code === code);
}
