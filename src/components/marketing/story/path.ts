import room from "./room.json";

/**
 * What the room looks like at each point of the scroll. Pure functions of `p`
 * (0..1 across the pinned section), so scrubbing backwards is exact and testable.
 */
export type Vec3 = [number, number, number];
export interface View {
  position: Vec3;
  target: Vec3;
}

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
/** 0 before `a`, 1 after `b`, eased at both ends. */
export function ramp(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

const SHOTS = room.shots as { id: string; position: Vec3; target: Vec3 }[];

/** Camera moves between consecutive shots; the camera rests in the gaps. */
const MOVES: { from: number; to: number; via?: View }[] = [
  { from: 0.13, to: 0.31 },
  // Round the end of the row, so the decoy is seen edge-on before it is seen from behind.
  { from: 0.42, to: 0.62, via: { position: [6, 2, -0.2], target: [1.5, 0.95, -0.2] } },
  { from: 0.7, to: 0.88, via: { position: [7.4, 3.1, 1.4], target: [1.9, 1, 1.4] } },
];

/** Quadratic through `via` at the halfway point, or a straight line without one. */
function mix(a: Vec3, b: Vec3, via: Vec3 | undefined, t: number): Vec3 {
  return a.map((start, i) => {
    const end = b[i];
    if (!via) return start + (end - start) * t;
    const control = 2 * via[i] - (start + end) / 2;
    return (1 - t) ** 2 * start + 2 * (1 - t) * t * control + t * t * end;
  }) as Vec3;
}

export function viewAt(p: number): View {
  let i = 0;
  while (i < MOVES.length - 1 && p >= MOVES[i + 1].from) i++;
  const { from, to, via } = MOVES[i];
  const t = ramp(from, to, p);
  const [a, b] = [SHOTS[i], SHOTS[i + 1]];
  return { position: mix(a.position, b.position, via?.position, t), target: mix(a.target, b.target, via?.target, t) };
}

/** Three failed passwords, then one that works. */
const ATTEMPTS = [0.375, 0.4, 0.425];

export function levelsAt(p: number) {
  return {
    /** The decoy's front lights: on once the sensor is running. */
    decoy: 0.12 + 0.88 * ramp(0.03, 0.12, p),
    /** How far the intruder has got, from the gateway to the decoy. */
    intruder: ramp(0.17, 0.36, p),
    /** 1 at the moment a password is refused. */
    refused: Math.max(...ATTEMPTS.map((at) => 1 - clamp01(Math.abs(p - at) / 0.009))),
    /** Whether the props behind the decoy are drawn: only once the camera has left its front. */
    backstage: viewAt(p).position[0] > 1.2 && p > 0.4 ? 1 : 0,
    /** The container behind the false front. */
    container: ramp(0.45, 0.58, p),
    /** The record travelling from the decoy to the desk. */
    report: ramp(0.71, 0.84, p),
    screen: ramp(0.8, 0.86, p),
    /** Lines shown on the monitor, 0..1. */
    lines: clamp01((p - 0.83) / 0.12),
  };
}

/** Each label sits centred just above its point. */
export const LABELS: { id: string; title: string; detail: string; at: Vec3; show: [number, number] }[] = [
  { id: "decoy", title: "web-01", detail: "the decoy", at: [1.5, 2.2, 0], show: [0.04, 0.16] },
  { id: "intruder", title: "203.0.113.7", detail: "the intruder", at: [1.5, 0.32, 0.5], show: [0.33, 0.45] },
  { id: "front", title: "False front", detail: "nothing behind it to steal", at: [1.5, 2.2, -0.1], show: [0.59, 0.71] },
  { id: "container", title: "One container", detail: "the only thing really running", at: [1.5, 0.5, -0.6], show: [0.61, 0.71] },
];

export function labelOpacity([from, to]: [number, number], p: number): number {
  return ramp(from, from + 0.025, p) * (1 - ramp(to - 0.025, to, p));
}
