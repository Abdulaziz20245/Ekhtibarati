import type { Dataset } from "@/lib/widget/core";
import { normalizeRows } from "./normalize";
import { fetchRegistrarRows, registrarApiUrl, REGISTRAR_PAGE_URL } from "./registrar";
import { getSnapshot, snapshotRows } from "./snapshots";
import { findTerm } from "./terms";

/** Fewer rows than this means the registrar returned something broken. */
const MIN_ROWS = 20;

export class DataUnavailableError extends Error {}

/**
 * During `next build` and in development a failed upstream request falls back
 * to the verified snapshot. In production at runtime we rethrow instead: the
 * page and API are incrementally regenerated, and Next.js keeps serving the
 * last successfully generated version when regeneration throws. That is the
 * durable last-known-good copy, and it is always at least as new as the snapshot.
 */
function shouldFallBackToSnapshot(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build";
}

export function datasetFromSnapshot(term: string): Dataset | null {
  const info = findTerm(term);
  const snap = getSnapshot(term);
  if (!info || !snap) return null;
  const { exams } = normalizeRows(snapshotRows(snap), term);
  return {
    v: 1,
    term,
    termLabel: info.label,
    source: "snapshot",
    fetchedAt: snap.retrievedAt,
    sourceUrl: REGISTRAR_PAGE_URL,
    exams,
  };
}

export async function getDataset(term: string): Promise<Dataset> {
  const info = findTerm(term);
  if (!info) throw new DataUnavailableError(`Unknown term ${term}`);
  try {
    const { rows, retrievedAt } = await fetchRegistrarRows(term);
    const { exams, rejected } = normalizeRows(rows, term);
    if (exams.length < MIN_ROWS) {
      throw new DataUnavailableError(`Only ${exams.length} usable rows (${rejected} rejected)`);
    }
    return {
      v: 1,
      term,
      termLabel: info.label,
      source: "live",
      fetchedAt: retrievedAt,
      sourceUrl: REGISTRAR_PAGE_URL,
      exams,
    };
  } catch (err) {
    console.warn(`[exams] Registrar unavailable for ${term} (${registrarApiUrl(term)}):`, (err as Error).message);
    if (shouldFallBackToSnapshot()) {
      const snap = datasetFromSnapshot(term);
      if (snap) return snap;
    }
    throw err;
  }
}
