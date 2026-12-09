import { datasetFromSnapshot } from "@/lib/exams/dataset";
import type { Dataset } from "@/lib/widget/core";

export function termDataset(): Dataset {
  const d = datasetFromSnapshot("202610");
  if (!d) throw new Error("snapshot missing");
  return d;
}

/** Riyadh wall-clock time → epoch ms (Riyadh is UTC+3). */
export function riyadh(iso: string): number {
  return Date.parse(iso + "+03:00");
}
