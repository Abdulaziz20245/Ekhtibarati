import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import snapshot from "@/data/snapshots/202610.json";
import { datasetFromSnapshot } from "@/lib/exams/dataset";

describe("verified registrar snapshot", () => {
  it("is byte-for-byte the response retrieved from the registrar API", () => {
    const digest = createHash("sha256").update(JSON.stringify(snapshot.rows)).digest("hex");
    expect(digest).toBe(snapshot.sha256);
  });

  it("normalizes all 720 courses without rejecting any", () => {
    const d = datasetFromSnapshot("202610")!;
    expect(d.exams).toHaveLength(720);
    expect(d.source).toBe("snapshot");
    expect(new Set(d.exams.map((e) => e[0])).size).toBe(720);
  });

  it("keeps known official entries exactly", () => {
    const d = datasetFromSnapshot("202610")!;
    const find = (id: string) => d.exams.find((e) => e[0] === id);
    expect(find("ICS321")).toEqual([
      "ICS321", "ICS 321", "Database Systems", "2026-12-24", "19:00",
      "54-021-1 (Male); 54-021-2 (Female)",
    ]);
    expect(find("AE211")?.slice(1, 5)).toEqual(["AE 211", "Fundamentals of Thermo-Fluids", "2026-12-14", "08:00"]);
    expect(find("ENGL102")?.[4]).toBe("09:30");
    // Stray whitespace in titles is cleaned, not kept.
    expect(find("AE646")?.[2]).toBe("Orbital Analysis & Determination");
    expect(find("EM621")?.[2]).toBe("Design of Experiments and Engineering Simulation");
  });
});
