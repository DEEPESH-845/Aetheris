/** Where a decoy stands. Stored as the key; the order is the order on screen. */
export const PLACES = {
  edge: { label: "Internet edge", advice: "Reachable from the internet. Expect constant scans, so it shows who is probing you." },
  office: { label: "Office network", advice: "Next to laptops and printers. Nobody has a reason to connect, so any visit matters." },
  cloud: { label: "Cloud", advice: "In the same private network as your servers. Catches someone moving between them." },
} as const;
export type Place = keyof typeof PLACES;
export const PLACE_KEYS = Object.keys(PLACES) as [Place, ...Place[]];

// Sensors report at least once a minute.
const OFFLINE_AFTER_MS = 3 * 60_000;

export interface DecoyStatus {
  lastSeenAt: Date | string | null;
  openSession: { loggedIn: boolean } | null;
}
export type DecoyState = "inside" | "touched" | "offline" | "waiting" | "quiet";

export function decoyState(s: DecoyStatus, now: number): DecoyState {
  if (s.openSession) return s.openSession.loggedIn ? "inside" : "touched";
  if (!s.lastSeenAt) return "waiting";
  return now - new Date(s.lastSeenAt).getTime() < OFFLINE_AFTER_MS ? "quiet" : "offline";
}

const SENTENCES: [DecoyState, (who: string, many: boolean) => string][] = [
  ["inside", (who) => `Someone is inside ${who}`],
  ["touched", (who) => `Someone is connected to ${who}`],
  ["offline", (who, many) => `${who} ${many ? "are" : "is"} offline`],
  ["waiting", (who, many) => `${who} ${many ? "are waiting for their" : "is waiting for its"} first report`],
];

/** One sentence for the whole network: the most urgent state wins. */
export function networkSummary(sensors: (DecoyStatus & { name: string })[], now: number) {
  if (sensors.length === 0) return "No decoys yet";
  for (const [state, say] of SENTENCES) {
    const hit = sensors.filter((s) => decoyState(s, now) === state);
    if (hit.length > 0) return say(hit.length === 1 ? hit[0].name : `${hit.length} decoys`, hit.length > 1);
  }
  return sensors.length === 1 ? "Your decoy is quiet" : `All ${sensors.length} decoys are quiet`;
}
