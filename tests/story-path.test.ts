import { describe, expect, it } from "vitest";
import { LABELS, labelOpacity, levelsAt, viewAt } from "@/components/marketing/story/path";
import room from "@/components/marketing/story/room.json";

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const STEPS = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe("landing story camera", () => {
  it("rests on each Blender shot in the middle of its step's reading time", () => {
    [0.06, 0.36, 0.66, 0.95].forEach((p, i) => {
      expect(distance(viewAt(p).position, room.shots[i].position)).toBeLessThan(0.001);
      expect(distance(viewAt(p).target, room.shots[i].target)).toBeLessThan(0.001);
    });
  });

  it("never jumps, in either direction", () => {
    for (let i = 1; i < STEPS.length; i++) {
      expect(distance(viewAt(STEPS[i]).position, viewAt(STEPS[i - 1]).position)).toBeLessThan(0.3);
    }
  });

  it("stays above the floor and never passes through a rack", () => {
    const half = 0.45 + 0.1;
    for (const p of STEPS) {
      const [x, y, z] = viewAt(p).position;
      expect(y).toBeGreaterThan(0.5);
      const inside = room.racks.some((r) => Math.abs(x - r) < half && z < 0.1 && z > -1.2);
      expect(inside, `camera inside a rack at ${p}`).toBe(false);
    }
  });
});

describe("landing story events", () => {
  it("keeps the false front a secret until the camera goes round it", () => {
    expect(levelsAt(0.06).backstage).toBe(0);
    expect(levelsAt(0.4).backstage).toBe(0);
    expect(levelsAt(0.66).backstage).toBe(1);
  });

  it("keeps cause before effect", () => {
    const first = (key: "intruder" | "refused" | "container" | "report" | "screen", at: number) =>
      STEPS.find((p) => levelsAt(p)[key] >= at)!;
    expect(first("intruder", 1)).toBeLessThan(first("refused", 0.5));
    expect(first("refused", 0.5)).toBeLessThan(first("container", 0.5));
    expect(first("container", 1)).toBeLessThan(first("report", 0.01));
    expect(first("report", 0.9)).toBeLessThan(first("screen", 0.9));
  });

  it("keeps every level within range, even past the ends", () => {
    for (const p of [-0.1, ...STEPS, 1.1]) {
      for (const level of Object.values(levelsAt(p))) {
        expect(level).toBeGreaterThanOrEqual(0);
        expect(level).toBeLessThanOrEqual(1);
      }
    }
  });

  it("shows every label fully at some point and hides it at both ends", () => {
    for (const { show } of LABELS) {
      expect(Math.max(...STEPS.map((p) => labelOpacity(show, p)))).toBeGreaterThan(0.99);
      expect(labelOpacity(show, 0)).toBe(0);
      expect(labelOpacity(show, 1)).toBe(0);
    }
  });
});
