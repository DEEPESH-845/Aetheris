import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, adminProcedure } from "../trpc";
import { z } from "zod";
import { orgSettingsSchema, parseOrgSettings } from "@/lib/org-settings";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { escapeHtml, sendEmail } from "../email";
import { env } from "@/env";

export const orgRouter = router({
  getCurrent: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.organization.findUnique({
      where: { id: ctx.orgId },
      omit: { alertSlackUrl: true },
      include: {
        members: { include: { user: true, team: true } },
        _count: { select: { simulations: true, auditLogs: true } },
      },
    });
  }),

  update: adminProcedure
    .input(z.object({ name: z.string().trim().min(1).max(80) }))
    .mutation(async ({ ctx, input }) => {
      const org = await ctx.prisma.organization.update({
        where: { id: ctx.orgId },
        data: { name: input.name },
        omit: { alertSlackUrl: true },
      });
      await ctx.prisma.auditLog.create({
        data: { orgId: ctx.orgId, userId: ctx.userId, action: "org.updated", resource: ctx.orgId, ip: ctx.ip, details: { name: input.name } },
      });
      return org;
    }),

  getSettings: protectedProcedure.query(async ({ ctx }) => {
    const org = await ctx.prisma.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { settings: true } });
    return parseOrgSettings(org.settings);
  }),

  updateSettings: adminProcedure
    .input(orgSettingsSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.prisma.organization.update({ where: { id: ctx.orgId }, data: { settings: input } });
      await ctx.prisma.auditLog.create({
        data: { orgId: ctx.orgId, userId: ctx.userId, action: "org.settings_updated", resource: ctx.orgId, ip: ctx.ip, details: input },
      });
      return input;
    }),

  listMembers: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.membership.findMany({
      where: { orgId: ctx.orgId },
      include: { user: true, team: true },
    });
  }),

  inviteMember: adminProcedure
    .input(z.object({
      email: z.string().email().max(254),
      role: z.enum(["ADMIN", "MEMBER", "VIEWER"]),
      teamId: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const crypto = await import("crypto");
      const token = crypto.randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const email = input.email.toLowerCase();

      const org = await ctx.prisma.organization.findUniqueOrThrow({ where: { id: ctx.orgId }, select: { plan: true } });
      const seats = PLAN_LIMITS[org.plan].members;
      const [members, pending] = await Promise.all([
        ctx.prisma.membership.count({ where: { orgId: ctx.orgId } }),
        ctx.prisma.invitation.count({ where: { orgId: ctx.orgId, acceptedAt: null, expiresAt: { gt: new Date() }, email: { not: email } } }),
      ]);
      if (seats !== -1 && members + pending >= seats) {
        throw new TRPCError({ code: "FORBIDDEN", message: `Your plan includes ${seats} seats. Remove a member or pending invite, or upgrade.` });
      }

      const invitation = await ctx.prisma.invitation.upsert({
        where: { orgId_email: { orgId: ctx.orgId, email } },
        create: { orgId: ctx.orgId, email, role: input.role, token, expiresAt },
        update: { role: input.role, token, expiresAt, acceptedAt: null },
        include: { org: { select: { name: true } } },
      });
      const url = `${env.NEXT_PUBLIC_APP_URL}/invite/${token}`;
      const orgName = escapeHtml(invitation.org.name);
      const emailed = await sendEmail(
        email,
        `You have been invited to ${invitation.org.name} on Aetheris`,
        `<p>You have been invited to join <strong>${orgName}</strong> on Aetheris as ${input.role.toLowerCase()}.</p><p><a href="${url}">Accept the invitation</a> (valid for seven days).</p>`,
      );
      await ctx.prisma.auditLog.create({
        data: { orgId: ctx.orgId, userId: ctx.userId, action: "member.invited", resource: email, ip: ctx.ip, details: { role: input.role, emailed } },
      });
      return { id: invitation.id, email, role: invitation.role, expiresAt, url, emailed };
    }),

  listInvitations: adminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.prisma.invitation.findMany({
      where: { orgId: ctx.orgId, acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, token: true, expiresAt: true },
    });
    return rows.map(({ token, ...r }) => ({ ...r, url: `${env.NEXT_PUBLIC_APP_URL}/invite/${token}` }));
  }),

  revokeInvitation: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const { count } = await ctx.prisma.invitation.deleteMany({ where: { id: input.id, orgId: ctx.orgId, acceptedAt: null } });
      if (count === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Invitation not found." });
      await ctx.prisma.auditLog.create({
        data: { orgId: ctx.orgId, userId: ctx.userId, action: "member.invite_revoked", resource: input.id, ip: ctx.ip },
      });
      return { id: input.id };
    }),

  removeMember: adminProcedure
    .input(z.object({ membershipId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const target = await ctx.prisma.membership.findFirst({
        where: { id: input.membershipId, orgId: ctx.orgId },
        include: { user: { select: { email: true } } },
      });
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "Member not found in this organization." });
      if (target.role === "OWNER") throw new TRPCError({ code: "FORBIDDEN", message: "Owners cannot be removed." });
      if (target.role === "ADMIN" && ctx.role !== "OWNER") {
        throw new TRPCError({ code: "FORBIDDEN", message: "Only an owner can remove an admin." });
      }

      await ctx.prisma.membership.delete({ where: { id: target.id } });
      await ctx.prisma.auditLog.create({
        data: { orgId: ctx.orgId, userId: ctx.userId, action: "member.removed", resource: target.user.email, ip: ctx.ip },
      });
      return { id: target.id };
    }),
});
