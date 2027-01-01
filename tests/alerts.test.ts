import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env.CRON_SECRET = "test-cron-secret";
  process.env.RESEND_API_KEY = "re_test";
  process.env.EMAIL_FROM = "Aetheris <alerts@example.com>";
});
vi.mock("@clerk/nextjs/server", () => ({ clerkClient: async () => ({}), auth: async () => ({ userId: null }) }));

import { prisma } from "@/lib/db";
import { decoy, type Decoy } from "./decoy";

let d: Decoy;
beforeEach(async () => { d = await decoy("alerts"); });
afterEach(async () => { vi.restoreAllMocks(); await d.end(); });
afterAll(() => prisma.$disconnect());

const LOGIN = /logged in/i;
const OFFLINE = /stopped reporting/i;
const BACK = /reporting again/i;
const LIMIT = /daily event limit/i;

describe("login alerts", () => {
  it("alerts on a login even when a connection alert just went out", async () => {
    await d.post([d.event("scan", "connect", { ip: "198.51.100.1" })]);
    d.at(1);
    await d.post([d.event("intruder", "connect")]);
    await d.post([d.event("intruder", "login_success", { data: { username: "root", password: "x" } })]);

    expect(d.slack()).toHaveLength(2);
    const [login] = d.slack(LOGIN);
    expect(login.text).toContain("203.0.113.7");
    const { items } = await d.caller().session.list({});
    expect(login.text).toContain(`/dashboard/sessions/${items.find((s) => s.loggedIn)!.id}`);
  });

  it("sends one message, not two, when the connection and the login arrive together", async () => {
    await d.post([d.event("s", "connect"), d.event("s", "login_success"), d.event("s", "command", { data: { input: "id" } })]);
    expect(d.slack()).toHaveLength(1);
    expect(d.slack(LOGIN)).toHaveLength(1);
  });

  it("alerts once per session, and once per address within 15 minutes", async () => {
    await d.post([d.event("a", "login_success")]);
    await d.post([d.event("a", "command", { data: { input: "ls" } })]);
    await d.post([d.event("b", "login_success")]);
    expect(d.slack(LOGIN)).toHaveLength(1);
    await d.post([d.event("c", "login_success", { ip: "198.51.100.9" })]);
    expect(d.slack(LOGIN)).toHaveLength(2);
    d.at(16);
    await d.post([d.event("d", "login_success")]);
    expect(d.slack(LOGIN)).toHaveLength(3);
  });

  it("stays quiet about failed logins", async () => {
    await d.post([d.event("s", "connect")]);
    await d.post([d.event("s", "login_failed"), d.event("s", "login_failed")]);
    expect(d.slack()).toHaveLength(1);
    expect(d.slack(LOGIN)).toHaveLength(0);
  });

  it("caps logins at 10 an hour and says so in the last one", async () => {
    for (let i = 0; i < 14; i++) await d.post([d.event(`s${i}`, "login_success", { ip: `198.51.100.${i}` })]);
    const logins = d.slack(LOGIN);
    expect(logins).toHaveLength(10);
    expect(logins[8].text).not.toMatch(/paused/i);
    expect(logins[9].text).toMatch(/paused/i);
    d.at(61);
    await d.post([d.event("later", "login_success", { ip: "198.51.100.99" })]);
    expect(d.slack(LOGIN)).toHaveLength(11);
  });

  it("tries again on the next command when delivery failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    d.failDelivery(true);
    await d.post([d.event("s", "login_success")]);
    d.failDelivery(false);
    await d.post([d.event("s", "command", { data: { input: "ls" } })]);
    expect(d.slack(LOGIN)).toHaveLength(1);
  });

  it("alerts once when two batches with the same login race", async () => {
    await Promise.all([d.post([d.event("s", "login_success")]), d.post([d.event("s", "command", { data: { input: "id" } })])]);
    expect(d.slack(LOGIN)).toHaveLength(1);
  });
});

describe("daily limit alert", () => {
  it("says once a day that events are being dropped", async () => {
    await prisma.sensor.update({ where: { id: d.sensor.id }, data: { usageDay: "2020-03-02", usageCount: 2_000 } });
    for (let i = 0; i < 3; i++) expect((await d.post([d.event("s", "connect")])).dropped).toBe(1);
    expect(d.slack(LIMIT)).toHaveLength(1);

    d.at(24 * 60);
    await prisma.sensor.update({ where: { id: d.sensor.id }, data: { usageDay: "2020-03-03", usageCount: 2_000 } });
    await d.post([d.event("s", "connect")]);
    expect(d.slack(LIMIT)).toHaveLength(2);
  });
});

describe("sensor check", () => {
  it("refuses callers without the cron secret", async () => {
    expect((await d.check("wrong")).status).toBe(401);
  });

  it("reports an offline sensor once, then its return once", async () => {
    await d.post();
    d.at(9);
    expect((await d.check()).status).toBe(200);
    expect(d.sent).toHaveLength(0);

    for (const minute of [11, 21, 31]) { d.at(minute); await d.check(); }
    expect(d.slack(OFFLINE)).toHaveLength(1);

    d.at(40);
    await d.post();
    await d.post();
    expect(d.slack(BACK)).toHaveLength(1);

    d.at(55);
    await d.check();
    expect(d.slack(OFFLINE)).toHaveLength(2);
  });

  it("does not report a sensor that was never started", async () => {
    d.at(600);
    await d.check();
    expect(d.sent).toHaveLength(0);
  });

  it("tries again at the next check when delivery failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await d.post();
    d.at(15);
    d.failDelivery(true);
    await d.check();
    d.failDelivery(false);
    d.at(25);
    await d.check();
    expect(d.slack(OFFLINE)).toHaveLength(1);
  });

  it("closes a session an hour after its last event and reopens it if more arrives", async () => {
    const only = async () => (await d.caller().session.list({})).items[0];
    await d.post([d.event("s", "connect")]);
    d.at(5);
    await d.post([d.event("s", "login_failed")]);
    d.at(60);
    await d.check();
    expect((await only()).endedAt).toBeNull();
    d.at(66);
    await d.check();
    expect((await only()).endedAt).toEqual(new Date("2020-03-02T08:05:00Z"));
    await d.post([d.event("s", "command", { data: { input: "ls" } })]);
    expect((await only()).endedAt).toBeNull();
  });
});

describe("test alert", () => {
  it("reports each channel's real result and writes an audit row", async () => {
    expect(await d.caller().sensor.testAlerts()).toEqual({ email: "sent", slack: "sent" });
    expect(d.sent.find((s) => s.to === "email")!.recipients).toEqual([`${d.orgId}@example.com`]);
    const { logs } = await d.caller().audit.list({});
    expect(logs.map((l) => l.action)).toContain("sensor.alerts_tested");

    d.at(2);
    vi.spyOn(console, "error").mockImplementation(() => {});
    d.failDelivery(true);
    expect(await d.caller().sensor.testAlerts()).toEqual({ email: "failed", slack: "failed" });

    d.at(4);
    await d.caller().sensor.setAlerts({ slackUrl: "" });
    d.failDelivery(false);
    expect(await d.caller().sensor.testAlerts()).toEqual({ email: "sent", slack: "off" });
  });

  it("is for admins, once a minute", async () => {
    await expect(d.caller("MEMBER").sensor.testAlerts()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await d.caller().sensor.testAlerts();
    await expect(d.caller().sensor.testAlerts()).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});
