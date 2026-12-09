import snapshot202610 from "@/data/snapshots/202610.json";

/**
 * Verified copies of the registrar's response, used only when the registrar
 * cannot be reached and no newer copy has been served yet.
 */
export interface Snapshot {
  source: string;
  retrievedAt: string;
  sha256: string;
  fields: string[];
  rows: (string | null)[][];
}

const SNAPSHOTS: Record<string, Snapshot> = {
  "202610": snapshot202610 as Snapshot,
};

export function getSnapshot(term: string): Snapshot | undefined {
  return SNAPSHOTS[term];
}

/** Turns stored tuples back into registrar-shaped objects. */
export function snapshotRows(s: Snapshot): Record<string, string | null>[] {
  return s.rows.map((r) => Object.fromEntries(s.fields.map((f, i) => [f, r[i] ?? null])));
}
