import { expect, vi } from "vitest";
import { prisma } from "@/lib/db";
import { POST } from "@/app/api/ingest/route";
import { GET } from "@/app/api/cron/sensors/route";
import { appRouter } from "@/server/routers/_app";

export const MINUTE = 60_000;
export const SLACK = "https://hooks.slack.com/services/T0/B0/abc";

/** The sensor check looks at every sensor, so tests live in 2020, where rows from real development are never overdue. */
export const START = Date.parse("2020-03-02T08:00:00Z");

export interface Sent { at: number; to: "slack" | "email"; text: string; recipients?: string[] }

/** One org with one sensor, a movable clock and every outgoing alert captured. */
export async function decoy(name: string) {
  const orgId = `org_${name}_${Date.now().toString(36)}`;
  const userId = `user_${orgId}`;
  const sent: Sent[] = [];
  let status = 200;
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (status === 200) sent.push(url.startsWith("https://hooks.slack.com/") ? { at: Date.now(), to: "slack", text: body.text } : { at: Date.now(), to: "email", text: `${body.subject}\n${body.html}`, recipients: [body.to].flat() });
    return new Response("{}", { status });
  });

  await prisma.organization.create({
    data: { id: orgId, name, slug: orgId, alertSlackUrl: SLACK, members: { create: { role: "OWNER", user: { create: { id: userId, email: `${orgId}@example.com` } } } } },
  });
  const caller = (role: "OWNER" | "MEMBER" = "OWNER") => appRouter.createCaller({ userId, orgId, role, ip: null, prisma });
  const sensor = await caller().sensor.create({ name: "edge" });

  let n = 0;
  return {
    orgId, sensor, sent, caller,
    slack: (match = /./) => sent.filter((s) => s.to === "slack" && match.test(s.text)),
    at: (minute: number) => vi.setSystemTime(START + minute * MINUTE),
    failDelivery: (fail: boolean) => { status = fail ? 500 : 200; },
    event: (session: string, kind: string, extra: object = {}) => ({ id: `e${n++}`, session, protocol: "ssh", ip: "203.0.113.7", ts: Date.now(), kind, ...extra }),
    async post(events: object[] = []) {
      const body = JSON.stringify({ events });
      const res = await POST(new Request("http://localhost/api/ingest", { method: "POST", body, headers: { authorization: `Bearer ${sensor.key}`, "content-length": String(Buffer.byteLength(body)) } }));
      expect(res.status).toBe(200);
      return res.json();
    },
    check: (secret = process.env.CRON_SECRET) => GET(new Request("http://localhost/api/cron/sensors", { headers: { authorization: `Bearer ${secret}` } })),
    async end() {
      vi.useRealTimers();
      vi.unstubAllGlobals();
      await prisma.auditLog.deleteMany({ where: { orgId } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    },
  };
}
export type Decoy = Awaited<ReturnType<typeof decoy>>;
