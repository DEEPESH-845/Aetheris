import { ramp, type Vec3, type View } from "../story/path";
import doorway from "./doorway.json";

/**
 * What the wall of doors looks like at each moment. Pure functions, so the
 * scroll can run them backwards and the tests can walk through them.
 */
const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** The intruder's way in: along the wall, then through the decoy's door. */
export const ROUTE: [x: number, z: number][] = [
  [doorway.wallStart, doorway.channelZ],
  [0, doorway.channelZ],
  [0, -0.1],
];
const ALONG = -doorway.wallStart;
const LENGTH = ALONG + doorway.channelZ + 0.1;
const OPEN = doorway.open.at(-1)!;

/** Someone who scrolls straight away must not fly into a closed door. */
export const introAt = (intro: number, scroll: number) => Math.max(clamp01(intro), clamp01(scroll / 0.3));

export function eventsAt(intro: number) {
  // The first metres are off screen, so the line starts part of the way along.
  const line = 0.3 + 0.7 * ramp(0, 0.66, intro);
  const reached = doorway.wallStart + line * LENGTH;
  return {
    line,
    /** One per door, 1 as the line passes a door that stays shut. */
    refused: doorway.doors.map((x) => (x < 0 && intro > 0 ? 1 - clamp01(Math.abs(reached - x - 0.35) / 0.9) : 0)),
    /** The decoy's reader turns amber just before its door moves. */
    unlocked: ramp(0.5, 0.56, intro),
    /** Degrees the decoy's door has swung. */
    angle: OPEN * ramp(0.54, 0.96, intro),
    label: ramp(0.92, 1, intro),
  };
}

/** Strength of each baked door position. Shut, a little light still gets under the door. */
export function spillAt(angle: number): Vec3 {
  const [a, b, c] = doorway.open;
  if (angle <= a) return [0.06 + 0.94 * clamp01(angle / a), 0, 0];
  if (angle <= b) return [(b - angle) / (b - a), (angle - a) / (b - a), 0];
  const t = clamp01((angle - b) / (c - b));
  return [0, 1 - t, t];
}

/** The room dims as the camera settles in it, towards the dark of the section below. */
export const dimAt = (scroll: number) => 1 - 0.6 * ramp(0.6, 1, scroll);

const START = doorway.camera as { position: Vec3; target: Vec3 };
const END: View = { position: [0.1, 1.42, -0.6], target: [0, 1.2, doorway.rackZ] };
/** Swings in front of the door before going through it. */
const VIA: Vec3 = [0.1, 1.42, 4.2];

export function flightAt(scroll: number): View {
  const t = ramp(0, 1, scroll);
  const look = ramp(0, 0.6, scroll);
  return {
    position: START.position.map((a, i) => (1 - t) ** 2 * a + 2 * (1 - t) * t * VIA[i] + t * t * END.position[i]) as Vec3,
    target: START.target.map((a, i) => a + (END.target[i] - a) * look) as Vec3,
  };
}
