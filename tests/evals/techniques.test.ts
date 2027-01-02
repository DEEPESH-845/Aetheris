import { describe, expect, it } from "vitest";
import { analyzeSession } from "@/lib/decoy-analysis";
import { CASES } from "./technique-cases";

/** Scores the ATT&CK rules on labelled commands. Precision matters most: a wrong technique misleads the reader. */
describe("technique eval", () => {
  it("meets the precision and recall targets", () => {
    let hits = 0, wrong = 0, missed = 0;
    const errors: string[] = [];
    for (const { input, expected } of CASES) {
      const found = analyzeSession("203.0.113.7", [{ kind: "command", data: { input } }]).techniques.map((t) => t.id).filter((id) => id !== "T1059.004");
      const extra = found.filter((id) => !expected.includes(id));
      const absent = expected.filter((id) => !found.includes(id));
      hits += found.length - extra.length;
      wrong += extra.length;
      missed += absent.length;
      if (extra.length || absent.length) errors.push(`${input}  wrong: ${extra} missed: ${absent}`);
    }
    const precision = hits / (hits + wrong);
    const recall = hits / (hits + missed);
    console.info(`[eval] techniques: precision ${precision.toFixed(2)}, recall ${recall.toFixed(2)}, ${CASES.length} commands`);
    expect(precision, errors.join("\n")).toBeGreaterThanOrEqual(0.95);
    expect(recall, errors.join("\n")).toBeGreaterThanOrEqual(0.95);
  });
});
