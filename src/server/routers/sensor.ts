import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { PLACE_KEYS, type Place } from "@/lib/decoy-state";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { deliver } from "../alerts";
import { hashSensorKey, newSensorKey } from "../ingest";
import { adminProcedure, protectedProcedure, router } from "../trpc";

export const sensorRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const org = await ctx.prisma.organization.findUniqueOrThrow({
      where: { id: ctx.orgId },
      select: {
        plan: true,
        sensors: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true, name: true, place: true, keyPrefix: true, lastSeenAt: true, usageDay: true, usageCount: true,
            _count: { select: { sessions: true } },
            // The one worth showing: a login beats a connection, then the newest.
            sessions: {
              where: { endedAt: null },
              orderBy: [{ loggedIn: "desc" }, { startedAt: "desc" }],
              take: 1,
              select: { id: true, sourceIp: true, loggedIn: true, lastEventAt: true },
            },
          },
        },
      },
    });
    const today = new Date().toISOString().slice(0, 10);
    return {
      canManage: ctx.role === "OWNER" || ctx.role === "ADMIN",
      eventsPerDay: PLAN_LIMITS[org.plan].eventsPerSensorPerDay,
      sensors: org.sensors.map(({ usageDay, usageCount, _count, sessions, place, ...s }) => ({ ...s, place: place as Place, openSession: sessions[0] ?? null, usedToday: usageDay === today ? usageCount : 0, sessionCount: _count.sessions })),
    };
  }),

  /** Returns the raw key once; only its hash is stored. */
  create: adminProcedure
    .input(z.object({ name: z.string().trim().min(1).max(60), place: z.enum(PLACE_KEYS).default("office") }))
    .mutation(async ({ ctx, input }) => {
      const key = newSensorKey();
      return ctx.prisma.$transaction(async (tx) => {
        // Lock the org so two concurrent creates cannot both pass the limit check.
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${ctx.orgId} FOR UPDATE`;
        const org = await tx.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { plan: true, _count: { select: { sensors: true } } } });
        const limit = PLAN_LIMITS[org.plan].sensors;
        if (limit !== -1 && org._count.sensors >= limit) {
          throw new TRPCError({ code: "FORBIDDEN", message: `Your plan includes ${limit} ${limit === 1 ? "sensor" : "sensors"}. Remove one or upgrade.` });
        }
        const sensor = await tx.sensor.create({
          data: { orgId: ctx.orgId, name: input.name, place: input.place, keyHash: hashSensorKey(key), keyPrefix: key.slice(0, 10) },
          select: { id: true, name: true },
        });
        await tx.auditLog.create({ data: { orgId: ctx.orgId, userId: ctx.userId, action: "sensor.created", resource: sensor.id, ip: ctx.ip, details: { name: input.name, place: input.place } } });
        return { ...sensor, key };
      });
    }),

  remove: adminProcedure.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.prisma.sensor.deleteMany({ where: { id: input.id, orgId: ctx.orgId } });
    if (count === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Sensor not found." });
    await ctx.prisma.auditLog.create({ data: { orgId: ctx.orgId, userId: ctx.userId, action: "sensor.removed", resource: input.id, ip: ctx.ip } });
    return { id: input.id };
  }),

  getAlerts: adminProcedure.query(async ({ ctx }) => {
    const org = await ctx.prisma.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { alertSlackUrl: true } });
    return { slackUrl: org.alertSlackUrl ?? "" };
  }),

  setAlerts: adminProcedure
    // Pinned to Slack's host: a free-form URL would let a tenant make our server call internal addresses.
    .input(z.object({ slackUrl: z.union([z.literal(""), z.string().max(300).regex(/^https:\/\/hooks\.slack\.com\/[\w/-]+$/, "Use a https://hooks.slack.com/ webhook URL.")]) }))
    .mutation(async ({ ctx, input }) => {
      await ctx.prisma.organization.update({ where: { id: ctx.orgId }, data: { alertSlackUrl: input.slackUrl || null } });
      await ctx.prisma.auditLog.create({ data: { orgId: ctx.orgId, userId: ctx.userId, action: "sensor.alerts_updated", resource: ctx.orgId, ip: ctx.ip, details: { slack: Boolean(input.slackUrl) } } });
      return input;
    }),

  testAlerts: adminProcedure.mutation(async ({ ctx }) => {
    const action = "sensor.alerts_tested";
    const recent = await ctx.prisma.auditLog.count({ where: { orgId: ctx.orgId, action, createdAt: { gt: new Date(Date.now() - 60_000) } } });
    if (recent > 0) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Wait a minute before you send another test." });
    // Set here rather than by the column default, so the check above reads the same clock.
    await ctx.prisma.auditLog.create({ data: { orgId: ctx.orgId, userId: ctx.userId, action, resource: ctx.orgId, ip: ctx.ip, createdAt: new Date() } });
    return deliver(ctx.orgId, { subject: "Aetheris test alert", line: "This is a test alert from Aetheris. Nothing happened on your decoys.", path: "/dashboard/sensors", action: "Open sensors" });
  }),
});
