/**
 * The only upstream the server talks to. The URL is built from a fixed origin
 * and an allowlisted term code, so no request input can redirect it (no SSRF,
 * no open proxy).
 */
import { findTerm } from "./terms";

export const REGISTRAR_ORIGIN = "https://registrar.kfupm.edu.sa";
export const REGISTRAR_PAGE_URL = `${REGISTRAR_ORIGIN}/exams-grades/final-exam-schedule/`;
export const REVALIDATE_SECONDS = 3600;

const TIMEOUT_MS = 8000;
const RETRY_DELAYS_MS = [400, 1200];

export function registrarApiUrl(term: string): string {
  if (!findTerm(term)) throw new Error(`Term ${term} is not allowlisted`);
  return `${REGISTRAR_ORIGIN}/api/final-examination-schedule?term_code=${term}`;
}

export class UpstreamError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetches the raw rows for a term with a timeout and limited retries.
 * The response goes through Next.js's shared Data Cache (revalidated hourly),
 * so concurrent and repeated renders do not each hit the registrar.
 */
export async function fetchRegistrarRows(
  term: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ rows: unknown[]; retrievedAt: string }> {
  const url = registrarApiUrl(term);
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: "application/json", "User-Agent": "MyExams/1.0 (student exam widget)" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        next: { revalidate: REVALIDATE_SECONDS, tags: [`exams-${term}`] },
      } as RequestInit);
      if (!res.ok) throw new UpstreamError(`Registrar responded ${res.status}`);
      const body: unknown = await res.json();
      const data = (body as { data?: unknown })?.data;
      if (!Array.isArray(data)) throw new UpstreamError("Unexpected registrar response shape");
      const dateHeader = res.headers.get("date");
      const parsed = dateHeader ? Date.parse(dateHeader) : NaN;
      return {
        rows: data,
        retrievedAt: new Date(Number.isNaN(parsed) ? Date.now() : parsed).toISOString(),
      };
    } catch (err) {
      lastError = err;
      if (attempt < RETRY_DELAYS_MS.length) await sleep(RETRY_DELAYS_MS[attempt]);
    }
  }
  throw lastError instanceof Error ? lastError : new UpstreamError("Registrar request failed");
}
