import "server-only";
import { env } from "@/env";
import { prisma } from "@/lib/db";
import type { ingest } from "./ingest";
import { escapeHtml, sendEmail } from "./email";

const QUIET_MS = 15 * 60_000;
const HOUR_MS = 60 * 60_000;
const LOGIN_ALERTS_PER_HOUR = 10;
const OFFLINE_AFTER_MS = 10 * 60_000;
const STALE_AFTER_MS = HOUR_MS;

async function sendSlack(url: string, text: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!res.ok) throw new Error(`Slack ${res.status}`);
}

type Delivery = "sent" | "failed" | "off";
interface Message { subject: string; line: string; path: string; action: string; note?: string }

/** Sends to every channel the org has. "off" means the channel is not set up. */
export async function deliver(orgId: string, { subject, line, path, action, note }: Message): Promise<{ email: Delivery; slack: Delivery }> {
  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: orgId },
    select: { alertSlackUrl: true, members: { where: { role: { in: ["OWNER", "ADMIN"] } }, select: { user: { select: { email: true } } } } },
  });
  const link = `${env.NEXT_PUBLIC_APP_URL}${path}`;
  // ensureTenant stores a placeholder address when Clerk has no email for the user.
  const to = org.members.map((m) => m.user.email).filter((e) => !e.endsWith(".local"));
  const noteHtml = note ? `<p>${escapeHtml(note)}</p>` : "";

  const attempt = async (send: Promise<boolean | void>): Promise<Delivery> => {
    try {
      return (await send) === false ? "failed" : "sent";
    } catch (err) {
      console.error("alert delivery failed", err);
      return "failed";
    }
  };
  const [email, slack] = await Promise.all([
    to.length && env.RESEND_API_KEY && env.EMAIL_FROM ? attempt(sendEmail(to, subject, `<p>${escapeHtml(line)}</p><p><a href="${link}">${action}</a></p>${noteHtml}`)) : "off",
    org.alertSlackUrl ? attempt(sendSlack(org.alertSlackUrl, `${escapeHtml(line)}\n${note ? `${escapeHtml(note)}\n` : ""}<${link}|${action}>`)) : "off",
  ] as const);
  return { email, slack };
}

async function delivered(orgId: string, message: Message) {
  const { email, slack } = await deliver(orgId, message);
  return email === "sent" || slack === "sent";
}

type Batch = NonNullable<Awaited<ReturnType<typeof ingest>>>;

/** Decides what one stored batch is worth telling the team. */
export async function alertBatch(batch: Batch, now = new Date()) {
  const { orgId, sensorId, sensorName } = batch;
  const loginAlerts = await alertLogins(batch, now);
  const others: Promise<unknown>[] = [];
  // A login alert already covers the connections it arrived with.
  if (!loginAlerts && batch.opened[0]) others.push(alertNewSession(batch, batch.opened[0], now));
  if (batch.dropped > 0) others.push(alertLimit(batch, now));
  if (batch.wasOffline) {
    others.push(deliver(orgId, { subject: `Decoy back online: ${sensorName}`, line: `Decoy ${sensorName} is reporting again.`, path: "/dashboard/sensors", action: "Open sensors" }));
  }
  for (const r of await Promise.allSettled(others)) if (r.status === "rejected") console.error("alert failed", sensorId, r.reason);
}

/**
 * A login is the event this product exists for, so it ignores the connection quiet window.
 * One alert per session, one per address per 15 minutes, ten per sensor per hour.
 */
async function alertLogins({ sensorId, sensorName, orgId, logins }: Batch, now: Date) {
  if (logins.length === 0) return 0;
  const claimed = await prisma.$transaction(async (tx) => {
    // The sensor lock makes concurrent batches claim one after the other.
    await tx.$queryRaw`SELECT "id" FROM "Sensor" WHERE "id" = ${sensorId} FOR UPDATE`;
    const recent = await tx.decoySession.findMany({
      where: { sensorId, alertedAt: { gt: new Date(now.getTime() - HOUR_MS) } },
      select: { sourceIp: true, alertedAt: true },
    });
    let sentThisHour = recent.length;
    const quietIps = new Set(recent.filter((s) => s.alertedAt!.getTime() > now.getTime() - QUIET_MS).map((s) => s.sourceIp));
    const claims: ((typeof logins)[number] & { last: boolean })[] = [];
    for (const login of logins) {
      if (sentThisHour >= LOGIN_ALERTS_PER_HOUR) break;
      if (quietIps.has(login.ip)) continue;
      const { count } = await tx.decoySession.updateMany({ where: { id: login.id, alertedAt: null }, data: { alertedAt: now } });
      if (count === 0) continue;
      quietIps.add(login.ip);
      claims.push({ ...login, last: ++sentThisHour === LOGIN_ALERTS_PER_HOUR });
    }
    if (claims.length) await tx.sensor.update({ where: { id: sensorId }, data: { lastAlertAt: now } });
    return claims;
  });

  await Promise.all(
    claimed.map(async ({ id, ip, protocol, last }) => {
      const ok = await delivered(orgId, {
        subject: `Login on decoy ${sensorName}`,
        line: `Someone logged in to decoy ${sensorName} from ${ip} over ${protocol.toUpperCase()}.`,
        path: `/dashboard/sessions/${id}`,
        action: "Review the session",
        note: last ? `This sensor reached ${LOGIN_ALERTS_PER_HOUR} login alerts in an hour. Further login alerts are paused until the rate drops; sessions are still recorded.` : undefined,
      });
      // Nothing got through: release the claim so the next command tries again.
      if (!ok) await prisma.decoySession.updateMany({ where: { id, alertedAt: now }, data: { alertedAt: null } });
    }),
  );
  return claimed.length;
}

/** One alert per sensor per 15 minutes: an internet-facing decoy sees thousands of bots a day. */
async function alertNewSession({ sensorId, sensorName, orgId }: Batch, first: { ip: string; protocol: string }, now: Date) {
  // The conditional update is the claim, so concurrent batches cannot both send.
  const { count } = await prisma.sensor.updateMany({
    where: { id: sensorId, OR: [{ lastAlertAt: null }, { lastAlertAt: { lt: new Date(now.getTime() - QUIET_MS) } }] },
    data: { lastAlertAt: now },
  });
  if (count === 0) return;
  const ok = await delivered(orgId, {
    subject: `Decoy touched: ${sensorName}`,
    line: `${first.protocol.toUpperCase()} connection from ${first.ip} on decoy ${sensorName}.`,
    path: "/dashboard/sessions",
    action: "Review the session",
    note: "Further connections to this sensor are grouped for 15 minutes. A login is always reported separately.",
  });
  // Nothing got through: release the claim so the next session tries again.
  if (!ok) await prisma.sensor.updateMany({ where: { id: sensorId, lastAlertAt: now }, data: { lastAlertAt: null } });
}

async function alertLimit({ sensorId, sensorName, orgId }: Batch, now: Date) {
  const today = now.toISOString().slice(0, 10);
  const { count } = await prisma.sensor.updateMany({ where: { id: sensorId, limitAlertDay: { not: today } }, data: { limitAlertDay: today } });
  if (count === 0) return;
  const ok = await delivered(orgId, {
    subject: `Decoy limit reached: ${sensorName}`,
    line: `Decoy ${sensorName} reached its daily event limit. New events, logins included, are dropped until 00:00 UTC.`,
    path: "/dashboard/sensors",
    action: "Open sensors",
  });
  if (!ok) await prisma.sensor.updateMany({ where: { id: sensorId, limitAlertDay: today }, data: { limitAlertDay: "" } });
}

/** Run every few minutes: reports sensors that went silent and closes sessions whose end never arrived. */
export async function checkSensors(now = new Date()) {
  const silent = {
    // A day is long enough to retry a failed delivery, and keeps abandoned sensors from being retried forever.
    lastSeenAt: { lt: new Date(now.getTime() - OFFLINE_AFTER_MS), gt: new Date(now.getTime() - 24 * HOUR_MS) },
    offlineAlertAt: null,
  };
  const sensors = await prisma.sensor.findMany({ where: silent, select: { id: true, name: true, orgId: true } });
  const results = await Promise.allSettled(
    sensors.map(async ({ id, name, orgId }) => {
      // Repeats the condition, so a sensor that just reported is left alone.
      const { count } = await prisma.sensor.updateMany({ where: { id, ...silent }, data: { offlineAlertAt: now } });
      if (count === 0) return false;
      const ok = await delivered(orgId, {
        subject: `Decoy offline: ${name}`,
        line: `Decoy ${name} stopped reporting. Nobody is watching that network until it is back.`,
        path: "/dashboard/sensors",
        action: "Open sensors",
      });
      if (!ok) await prisma.sensor.updateMany({ where: { id, offlineAlertAt: now }, data: { offlineAlertAt: null } });
      return ok;
    }),
  );
  for (const r of results) if (r.status === "rejected") console.error("offline alert failed", r.reason);

  // The ISO string keeps the comparison in UTC whatever the database session's time zone is.
  const stale = new Date(now.getTime() - STALE_AFTER_MS).toISOString();
  const closed = await prisma.$executeRaw`UPDATE "DecoySession" SET "endedAt" = "lastEventAt" WHERE "endedAt" IS NULL AND "lastEventAt" < ${stale}::timestamp`;
  return { offline: results.filter((r) => r.status === "fulfilled" && r.value).length, closed };
}
