import { describe, expect, it } from "vitest";
import { eventsAt, flightAt, introAt, spillAt } from "@/components/marketing/door/door-path";
import doorway from "@/components/marketing/door/doorway.json";

const STEPS = Array.from({ length: 1001 }, (_, i) => i / 1000);
const [WIDTH, HEIGHT] = doorway.opening;
const OPEN = doorway.open.at(-1)!;

describe("hero door", () => {
  it("is refused at the shut doors in order, and only then let in", () => {
    const shut = doorway.doors.flatMap((x, i) => (x < 0 && x > -7 ? [i] : []));
    const peaks = shut.map((i) => STEPS.find((p) => eventsAt(p).refused[i] > 0.95)!);
    expect(peaks).toEqual([...peaks].sort((a, b) => a - b));
    const moves = STEPS.find((p) => eventsAt(p).angle > 1)!;
    expect(moves).toBeGreaterThan(peaks.at(-1)!);
    expect(STEPS.find((p) => eventsAt(p).unlocked > 0.5)!).toBeLessThan(moves);
  });

  it("never marks the decoy, or a door the intruder does not reach, as refused", () => {
    for (const p of STEPS) doorway.doors.forEach((x, i) => x >= 0 && expect(eventsAt(p).refused[i]).toBe(0));
  });

  it("keeps the light steady while the door swings", () => {
    for (let a = doorway.open[0]; a <= OPEN; a++) {
      expect(spillAt(a).reduce((sum, v) => sum + v)).toBeCloseTo(1);
    }
    expect(spillAt(0)[0]).toBeLessThan(0.1);
  });
});

describe("hero flight", () => {
  it("starts where Blender baked the floor's sheen", () => {
    expect(flightAt(0).position).toEqual(doorway.camera.position);
  });

  it("goes through the opening, not the wall, and stops before the servers", () => {
    for (const s of STEPS) {
      const [x, y, z] = flightAt(s).position;
      if (z < 0.3 && z > -0.5) {
        expect(Math.abs(x)).toBeLessThan(WIDTH / 2 - 0.15);
        expect(y).toBeLessThan(HEIGHT - 0.2);
      }
    }
    expect(flightAt(1).position[2]).toBeLessThan(-0.5);
    expect(flightAt(1).position[2]).toBeGreaterThan(doorway.rackZ + 1);
  });

  it("always finds the door open, even for someone who scrolls at once", () => {
    for (const s of STEPS) {
      if (flightAt(s).position[2] < 1.5) expect(eventsAt(introAt(0, s)).angle).toBeCloseTo(OPEN);
    }
  });
});
