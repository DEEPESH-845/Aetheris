import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => { process.env.CRON_SECRET = "test-cron-secret"; });
vi.mock("@clerk/nextjs/server", () => ({ clerkClient: async () => ({}), auth: async () => ({ userId: null }) }));

import { prisma } from "@/lib/db";
import { decoy, MINUTE, START, type Decoy } from "../decoy";

/**
 * Replays traffic minute by minute and scores what a team would have received.
 * Targets: no missed login, no false outage, a login alert within a minute, an outage alert within 20, and few enough messages to read.
 */
interface Step { minute: number; session: string; kind: string; ip: string }
interface Scenario {
  name: string;
  minutes: number;
  traffic: Step[];
  /** Addresses whose login must be reported. */
  intruders: string[];
  maxAlerts: number;
  /** Minutes in which the sensor is dead: no events, no heartbeat. */
  outage?: [from: number, to: number];
}

const bot = (n: number) => `198.18.${Math.floor(n / 250)}.${(n % 250) + 1}`;
const scan = (n: number, minutes: number): Step[] => Array.from({ length: n }, (_, i) => ({ minute: Math.floor((i * minutes) / n), session: `scan${i}`, kind: "connect", ip: bot(i) }));
const login = (minute: number, ip: string): Step[] => [
  { minute, session: `login-${ip}-${minute}`, kind: "connect", ip },
  { minute, session: `login-${ip}-${minute}`, kind: "login_success", ip },
];

const scenarios: Scenario[] = [
  { name: "quiet internal decoy", minutes: 240, traffic: [], intruders: [], maxAlerts: 0 },
  { name: "one intruder on a quiet network", minutes: 60, traffic: login(20, "10.0.4.17"), intruders: ["10.0.4.17"], maxAlerts: 1 },
  { name: "intruder hidden in a bot scan", minutes: 60, traffic: [...scan(300, 60), ...login(7, "203.0.113.50")], intruders: ["203.0.113.50"], maxAlerts: 6 },
  { name: "three intruders in one quiet window", minutes: 30, traffic: [...scan(50, 30), ...login(3, "203.0.113.1"), ...login(5, "203.0.113.2"), ...login(8, "203.0.113.3")], intruders: ["203.0.113.1", "203.0.113.2", "203.0.113.3"], maxAlerts: 6 },
  { name: "one bot logging in every minute", minutes: 60, traffic: Array.from({ length: 60 }, (_, m) => login(m, "198.51.100.5")).flat(), intruders: ["198.51.100.5"], maxAlerts: 5 },
  // The cap hides most of these on purpose, so only the volume is scored.
  { name: "botnet of 60 addresses that all get in", minutes: 60, traffic: Array.from({ length: 60 }, (_, m) => login(m, bot(m))).flat(), intruders: [], maxAlerts: 16 },
  { name: "sensor dies for an hour", minutes: 120, traffic: [], intruders: [], maxAlerts: 2, outage: [30, 90] },
  { name: "sensor restarts for 5 minutes", minutes: 60, traffic: [], intruders: [], maxAlerts: 0, outage: [30, 35] },
];

async function replay(d: Decoy, s: Scenario) {
  for (let minute = 0; minute < s.minutes; minute++) {
    d.at(minute);
    const dead = s.outage && minute >= s.outage[0] && minute < s.outage[1];
    if (!dead) await d.post(s.traffic.filter((t) => t.minute === minute).map((t) => d.event(t.session, t.kind, { ip: t.ip })));
    if (minute % 10 === 9) await d.check();
  }
  const reported = (ip: string) => d.slack(/logged in/i).find((a) => a.text.includes(`${ip} `) || a.text.includes(`${ip}.`) || a.text.includes(`${ip}\n`));
  const delays = s.intruders.map((ip) => {
    const first = s.traffic.find((t) => t.ip === ip && t.kind === "login_success")!;
    const alert = reported(ip);
    return alert ? (alert.at - START) / MINUTE - first.minute : Infinity;
  });
  const offline = d.slack(/stopped reporting/i);
  return {
    missed: delays.filter((x) => x === Infinity).length,
    slowestLogin: Math.max(0, ...delays.filter(Number.isFinite)),
    alerts: d.slack().length,
    falseOutages: offline.length - (s.outage && s.outage[1] - s.outage[0] > 20 ? 1 : 0),
    outageDelay: offline[0] && s.outage ? (offline[0].at - START) / MINUTE - s.outage[0] : null,
    recovered: d.slack(/reporting again/i).length === offline.length,
  };
}

let d: Decoy | undefined;
afterEach(async () => { await d?.end(); });
afterAll(() => prisma.$disconnect());

describe("alerting eval", () => {
  it.each(scenarios)("$name", async (s) => {
    d = await decoy("eval");
    const score = await replay(d, s);
    console.info(`[eval] ${s.name}: ${JSON.stringify(score)}`);
    expect(score.missed, "missed logins").toBe(0);
    expect(score.slowestLogin, "minutes until the login alert").toBeLessThanOrEqual(1);
    expect(score.alerts, "messages sent").toBeLessThanOrEqual(s.maxAlerts);
    expect(score.falseOutages, "false or missing outage alerts").toBe(0);
    expect(score.outageDelay ?? 0, "minutes until the outage alert").toBeLessThanOrEqual(20);
    expect(score.recovered, "every outage alert is followed by a recovery").toBe(true);
  }, 30_000);
});
