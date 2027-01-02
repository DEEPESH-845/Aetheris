import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decoyState, networkSummary, type DecoyStatus } from "@/lib/decoy-state";
import { replayDelay } from "@/lib/replay";
import { type Decoy, decoy, MINUTE } from "./decoy";

const NOW = Date.parse("2027-01-02T10:00:00Z");
const sensor = (name: string, over: Partial<DecoyStatus> = {}) => ({ name, lastSeenAt: new Date(NOW - MINUTE), openSession: null, ...over });
const session = (loggedIn: boolean) => ({ loggedIn });

describe("decoy state", () => {
  it("names what the decoy is doing", () => {
    expect(decoyState(sensor("a", { lastSeenAt: null }), NOW)).toBe("waiting");
    expect(decoyState(sensor("a"), NOW)).toBe("quiet");
    expect(decoyState(sensor("a", { lastSeenAt: new Date(NOW - 4 * MINUTE) }), NOW)).toBe("offline");
    expect(decoyState(sensor("a", { openSession: session(false) }), NOW)).toBe("touched");
    expect(decoyState(sensor("a", { openSession: session(true) }), NOW)).toBe("inside");
  });

  it("keeps an intruder visible when the sensor stops reporting", () => {
    expect(decoyState(sensor("a", { lastSeenAt: new Date(NOW - 9 * MINUTE), openSession: session(true) }), NOW)).toBe("inside");
  });
});

describe("network summary", () => {
  it("leads with the most urgent thing", () => {
    const offline = sensor("lab", { lastSeenAt: new Date(NOW - 9 * MINUTE) });
    const inside = sensor("edge-1", { openSession: session(true) });
    expect(networkSummary([sensor("a"), offline, inside], NOW)).toBe("Someone is inside edge-1");
    expect(networkSummary([inside, inside], NOW)).toBe("Someone is inside 2 decoys");
    expect(networkSummary([sensor("a"), offline], NOW)).toBe("lab is offline");
    expect(networkSummary([sensor("a", { openSession: session(false) }), offline], NOW)).toBe("Someone is connected to a");
  });

  it("never calls a decoy quiet before it has reported", () => {
    expect(networkSummary([sensor("a"), sensor("new", { lastSeenAt: null })], NOW)).toBe("new is waiting for its first report");
    expect(networkSummary([sensor("a")], NOW)).toBe("Your decoy is quiet");
    expect(networkSummary([sensor("a"), sensor("b"), sensor("c")], NOW)).toBe("All 3 decoys are quiet");
    expect(networkSummary([], NOW)).toBe("No decoys yet");
  });
});

describe("replay", () => {
  it("keeps the intruder's rhythm but never stalls or flickers", () => {
    expect(replayDelay(0, 700)).toBe(700);
    expect(replayDelay(0, 10 * MINUTE)).toBe(1500);
    expect(replayDelay(5, 5)).toBe(200);
    expect(replayDelay(900, 100)).toBe(200);
  });
});

describe("sensor list", () => {
  let d: Decoy;
  let other: Decoy;
  beforeAll(async () => {
    d = await decoy("network");
  });
  afterAll(async () => {
    await other?.end();
    await d.end();
  });

  const only = async (of: Decoy) => (await of.caller().sensor.list()).sensors[0];

  it("puts a decoy in the office unless told otherwise, and rejects unknown places", async () => {
    expect(await only(d)).toMatchObject({ place: "office", openSession: null });
    await expect(d.caller().sensor.create({ name: "x", place: "moon" as "cloud" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("reports a login ahead of a newer connection, and nothing once sessions end", async () => {
    await d.post([d.event("s1", "connect"), d.event("s1", "login_success", { username: "root", password: "x" })]);
    d.at(1);
    await d.post([d.event("s2", "connect")]);
    expect((await only(d)).openSession).toMatchObject({ loggedIn: true, sourceIp: "203.0.113.7" });
    await d.post([d.event("s1", "disconnect"), d.event("s2", "disconnect")]);
    expect((await only(d)).openSession).toBeNull();
  });

  it("does not show another organisation's intruder", async () => {
    other = await decoy("network-other");
    await other.post([other.event("s9", "connect")]);
    expect((await only(other)).openSession).not.toBeNull();
    expect((await only(d)).openSession).toBeNull();
  });
});
