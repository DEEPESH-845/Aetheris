import "server-only";
import { env } from "@/env";
import { prisma } from "@/lib/db";
import { escapeHtml, sendEmail } from "./email";

const QUIET_MS = 15 * 60_000;

async function sendSlack(url: string, text: string) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!res.ok) throw new Error(`Slack ${res.status}`);
  return true;
}

/** One alert per sensor per 15 minutes: an internet-facing decoy sees thousands of bots a day. */
export async function alertNewSession(hit: { sensorId: string; sensorName: string; orgId: string }, first: { ip: string; protocol: string }, now = new Date()) {
  // The conditional update is the claim, so concurrent batches cannot both send.
  const { count } = await prisma.sensor.updateMany({
    where: { id: hit.sensorId, OR: [{ lastAlertAt: null }, { lastAlertAt: { lt: new Date(now.getTime() - QUIET_MS) } }] },
    data: { lastAlertAt: now },
  });
  if (count === 0) return false;

  const org = await prisma.organization.findUniqueOrThrow({
    where: { id: hit.orgId },
    select: { alertSlackUrl: true, members: { where: { role: { in: ["OWNER", "ADMIN"] } }, select: { user: { select: { email: true } } } } },
  });
  const link = `${env.NEXT_PUBLIC_APP_URL}/dashboard/sessions`;
  const line = `${first.protocol.toUpperCase()} connection from ${first.ip} on decoy ${hit.sensorName}`;
  // ensureTenant stores a placeholder address when Clerk has no email for the user.
  const to = org.members.map((m) => m.user.email).filter((e) => !e.endsWith(".local"));

  const results = await Promise.allSettled([
    to.length ? sendEmail(to, `Decoy touched: ${hit.sensorName}`, `<p>${escapeHtml(line)}.</p><p><a href="${link}">Review the session</a></p><p>Further sessions on this sensor are grouped for 15 minutes.</p>`) : false,
    org.alertSlackUrl ? sendSlack(org.alertSlackUrl, `${escapeHtml(line)}\n<${link}|Review the session>`) : false,
  ]);
  for (const r of results) if (r.status === "rejected") console.error("alert delivery failed", r.reason);
  const delivered = results.some((r) => r.status === "fulfilled" && r.value);
  // Nothing got through: release the claim so the next session tries again.
  if (!delivered) await prisma.sensor.updateMany({ where: { id: hit.sensorId, lastAlertAt: now }, data: { lastAlertAt: null } });
  return delivered;
}
