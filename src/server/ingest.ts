import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PLAN_LIMITS } from "@/lib/plan-limits";

export const hashSensorKey = (key: string) => createHash("sha256").update(key).digest("hex");
export const newSensorKey = () => `aes_${randomBytes(32).toString("base64url")}`;

// Everything here was typed by an attacker. Postgres rejects NUL and lone surrogates, so one bad byte would poison a batch.
const text = (max: number) => z.string().transform((s) => s.replaceAll("\0", "").toWellFormed().slice(0, max));

const eventSchema = z.object({
  id: z.string().min(1).max(64),
  session: z.string().min(1).max(64),
  protocol: z.enum(["ssh", "telnet", "http"]),
  ip: z.union([z.ipv4(), z.ipv6()]),
  ts: z.coerce.date(),
  kind: z.enum(["connect", "login_success", "login_failed", "command", "file", "http", "disconnect"]),
  data: z
    .object({ username: text(256), password: text(256), input: text(2000), url: text(2000), sha256: text(64), method: text(16), path: text(2000), userAgent: text(500) })
    .partial()
    .default({}),
});
export const ingestSchema = z.object({ events: z.array(eventSchema).max(100) });
export type IngestEvent = z.infer<typeof eventSchema>;

/**
 * Stores one batch. Retries are safe: sessions and events are unique by the sensor's own ids.
 * The sensor row lock serializes batches per sensor, which keeps the daily quota exact.
 */
export async function ingest(key: string, incoming: IngestEvent[], now = new Date()) {
  return prisma.$transaction(
    async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Sensor" WHERE "keyHash" = ${hashSensorKey(key)} FOR UPDATE`;
      if (!locked[0]) return null;
      const sensor = await tx.sensor.findUniqueOrThrow({ where: { id: locked[0].id }, include: { org: { select: { plan: true } } } });

      const today = now.toISOString().slice(0, 10);
      const used = sensor.usageDay === today ? sensor.usageCount : 0;
      const limit = PLAN_LIMITS[sensor.org.plan].eventsPerSensorPerDay;
      const events = limit === -1 ? incoming : incoming.slice(0, Math.max(0, limit - used));

      const bySession = Map.groupBy(events, (e) => e.session);
      const known = await tx.decoySession.findMany({
        where: { sensorId: sensor.id, externalId: { in: [...bySession.keys()] } },
        select: { externalId: true },
      });
      const knownIds = new Set(known.map((s) => s.externalId));
      const opened: IngestEvent[] = [];
      const logins: { id: string; ip: string; protocol: string }[] = [];
      let stored = 0;

      for (const [externalId, list] of bySession) {
        // A sensor with a fast clock must not write into the future; it would dodge retention.
        const times = list.map((e) => Math.min(e.ts.getTime(), now.getTime()));
        const lastEventAt = new Date(Math.max(...times));
        const patch = {
          lastEventAt,
          ...(list.some((e) => e.kind === "login_success") && { loggedIn: true }),
          // Null reopens a session the sensor check closed as stale.
          endedAt: list.some((e) => e.kind === "disconnect") ? lastEventAt : null,
        };
        const session = await tx.decoySession.upsert({
          where: { sensorId_externalId: { sensorId: sensor.id, externalId } },
          create: { orgId: sensor.orgId, sensorId: sensor.id, externalId, protocol: list[0].protocol, sourceIp: list[0].ip, startedAt: new Date(Math.min(...times)), ...patch },
          update: patch,
          select: { id: true },
        });
        const { count } = await tx.decoyEvent.createMany({
          data: list.map((e, i) => ({ sessionId: session.id, externalId: e.id, ts: new Date(times[i]), kind: e.kind, data: e.data as Prisma.InputJsonObject })),
          skipDuplicates: true,
        });
        stored += count;
        if (!knownIds.has(externalId)) opened.push(list[0]);
        // A command needs a login first, and gives a failed login alert another chance.
        if (list.some((e) => e.kind === "login_success" || e.kind === "command")) logins.push({ id: session.id, ip: list[0].ip, protocol: list[0].protocol });
      }

      await tx.sensor.update({ where: { id: sensor.id }, data: { lastSeenAt: now, offlineAlertAt: null, usageDay: today, usageCount: used + stored } });
      return { sensorId: sensor.id, sensorName: sensor.name, orgId: sensor.orgId, stored, dropped: incoming.length - events.length, opened, logins, wasOffline: sensor.offlineAlertAt !== null };
    },
    { timeout: 15_000 },
  );
}
