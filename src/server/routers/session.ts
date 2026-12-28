import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { DecoyData } from "@/lib/decoy-analysis";
import { protectedProcedure, router } from "../trpc";

const PAGE = 50;

export const sessionRouter = router({
  list: protectedProcedure.input(z.object({ cursor: z.string().optional() })).query(async ({ ctx, input }) => {
    const rows = await ctx.prisma.decoySession.findMany({
      where: { orgId: ctx.orgId },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      take: PAGE + 1,
      ...(input.cursor && { cursor: { id: input.cursor }, skip: 1 }),
      select: {
        id: true, protocol: true, sourceIp: true, loggedIn: true, startedAt: true, endedAt: true,
        sensor: { select: { name: true } },
        _count: { select: { events: { where: { kind: "command" } } } },
      },
    });
    const items = rows.slice(0, PAGE);
    return { items, nextCursor: rows.length > PAGE ? items[PAGE - 1].id : undefined };
  }),

  get: protectedProcedure.input(z.object({ id: z.string() })).query(async ({ ctx, input }) => {
    const session = await ctx.prisma.decoySession.findFirst({
      where: { id: input.id, orgId: ctx.orgId },
      include: {
        sensor: { select: { name: true } },
        events: { orderBy: { ts: "asc" }, take: 1000, select: { id: true, ts: true, kind: true, data: true } },
      },
    });
    if (!session) throw new TRPCError({ code: "NOT_FOUND", message: "Session not found." });
    // Named type instead of Prisma's recursive JSON type, which the client cannot infer.
    return { ...session, events: session.events.map((e) => ({ ...e, data: e.data as DecoyData })) };
  }),
});
