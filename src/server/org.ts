import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { organizationOf } from "./access";
import { isChurchAdminEmail } from "./church-admin";
import { HttpError } from "./errors";
import type { Viewer } from "./viewer";

const { orgUnits, memberships, users, tasks, invitations } = schema;
const name = z.string().trim().min(1).max(100);
const id = z.string().min(1).max(64);
const role = z.enum(["admin", "dept_head", "team_lead", "worker"]);
type Role = z.infer<typeof role>;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const orgActionInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("addUnit"), name, parentId: id }),
  z.strictObject({ action: z.literal("renameUnit"), unitId: id, name }),
  z.strictObject({ action: z.literal("archiveUnit"), unitId: id }),
  z.strictObject({ action: z.literal("assignMember"), unitId: id, userId: id, role }),
  z.strictObject({ action: z.literal("invite"), unitId: id, email: z.email().max(200).optional(), reusable: z.boolean().optional(), role }),
  z.strictObject({ action: z.literal("cancelInvite"), unitId: id, invitationId: id }),
]);
export const createOrganizationInput = z.strictObject({ name });
export const acceptInvitationInput = z.strictObject({ token: z.string().min(20).max(100) });

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** One organization per account. Locking the user row makes the check race-free. */
async function organizationIdOf(tx: Tx, userId: string) {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
  const mine = await tx.select().from(memberships).where(eq(memberships.userId, userId));
  const units = organizationOf(await tx.select().from(orgUnits), mine.map((m) => m.unitId));
  return units.find((u) => !u.parentId)?.id;
}

async function putMember(tx: Tx, userId: string, unitId: string, role: Role) {
  await tx
    .insert(memberships)
    .values({ userId, unitId, role })
    .onConflictDoUpdate({ target: [memberships.userId, memberships.unitId], set: { role } });
  if (role === "dept_head" || role === "team_lead") {
    await tx.update(orgUnits).set({ leaderId: userId }).where(and(eq(orgUnits.id, unitId), isNull(orgUnits.leaderId)));
  }
}

/** Only the church administrator (ADMIN_EMAIL) can create the organization. */
export async function createOrganization(viewer: Viewer, input: z.infer<typeof createOrganizationInput>) {
  if (!isChurchAdminEmail(viewer.email)) throw new HttpError(403, "Only the church administrator can create an organization.");
  await db.transaction(async (tx) => {
    if (await organizationIdOf(tx, viewer.id)) throw new HttpError(409, "You already belong to an organization.");
    const [root] = await tx
      .insert(orgUnits)
      .values({ name: input.name, parentId: null, kind: "church", leaderId: viewer.id })
      .returning({ id: orgUnits.id });
    await tx.insert(memberships).values({ userId: viewer.id, unitId: root.id, role: "admin" });
  });
}

/**
 * Administrators can do everything in their organization. A lead can add sub-departments under the
 * units they lead and assign existing members there. Members can do neither.
 */
export async function changeOrg(viewer: Viewer, input: z.infer<typeof orgActionInput>) {
  const unit = viewer.units.find((u) => u.id === (input.action === "addUnit" ? input.parentId : input.unitId));
  if (!unit) throw new HttpError(404, "That unit doesn't exist.");
  if (!viewer.managed.has(unit.id)) throw new HttpError(403, "You don't lead this department.");
  if (unit.archived) throw new HttpError(409, "That unit is archived.");

  /** True for the unit(s) a lead was appointed to, as opposed to the ones beneath them. */
  const leadsDirectly = viewer.memberships.some((m) => m.unitId === unit.id && m.role !== "worker");
  const requireAdminOrAbove = () => {
    if (!viewer.isAdmin && leadsDirectly) throw new HttpError(403, "Only an administrator can change the department you lead.");
  };

  switch (input.action) {
    case "addUnit": {
      const kind = unit.kind === "church" ? "department" : unit.kind === "department" ? "team" : "sub-team";
      await db.insert(orgUnits).values({ name: input.name, parentId: unit.id, kind });
      return;
    }
    case "renameUnit":
      requireAdminOrAbove();
      await db.update(orgUnits).set({ name: input.name }).where(eq(orgUnits.id, unit.id));
      return;
    case "archiveUnit": {
      requireAdminOrAbove();
      if (!unit.parentId) throw new HttpError(409, "The organization itself can't be archived.");
      if (viewer.units.some((u) => u.parentId === unit.id && !u.archived)) throw new HttpError(409, "Archive its sub-departments first.");
      const open = await db
        .select({ id: tasks.id })
        .from(tasks)
        .where(and(eq(tasks.unitId, unit.id), sql`${tasks.status} not in ('completed', 'cancelled', 'skipped')`))
        .limit(1);
      if (open.length) throw new HttpError(409, "Finish or reassign this unit's open tasks first.");
      await db.update(orgUnits).set({ archived: true }).where(eq(orgUnits.id, unit.id));
      return;
    }
    case "assignMember": {
      checkRole(viewer, unit.parentId, input.role);
      if (!viewer.isAdmin) {
        if (input.userId === viewer.id) throw new HttpError(403, "You can't change your own role.");
        // Appointing a co-lead of your own department is the administrator's call.
        if (leadsDirectly && input.role !== "worker") throw new HttpError(403, "Only an administrator can appoint leads of this department.");
      }
      await db.transaction(async (tx) => {
        // Only people already in this organization; outsiders have to be invited.
        const rootId = viewer.units.find((u) => !u.parentId)!.id;
        if ((await organizationIdOf(tx, input.userId)) !== rootId) throw new HttpError(404, "That person isn't in your organization.");
        const [current] = await tx.select().from(memberships).where(and(eq(memberships.userId, input.userId), eq(memberships.unitId, unit.id)));
        if (!viewer.isAdmin && leadsDirectly && current && current.role !== "worker") {
          throw new HttpError(403, "Only an administrator can change another lead's role.");
        }
        if (current?.role === "admin" && input.role !== "admin") {
          const admins = await tx.select().from(memberships).where(and(eq(memberships.role, "admin"), eq(memberships.unitId, unit.id)));
          if (admins.length === 1) throw new HttpError(409, "This is the only administrator.");
        }
        await putMember(tx, input.userId, unit.id, input.role);
      });
      return;
    }
    case "invite": {
      if (!viewer.isAdmin) throw new HttpError(403, "Only an administrator can invite people.");
      checkRole(viewer, unit.parentId, input.role);
      // A link anyone can use must not hand out leadership.
      if (!input.email && input.role !== "worker") throw new HttpError(400, "A link without an email can only add workers.");
      if (input.email && input.reusable) throw new HttpError(400, "An email invitation can only be used once.");
      const token = randomBytes(24).toString("base64url");
      const email = input.email?.toLowerCase() ?? null;
      await db.transaction(async (tx) => {
        // A new invite replaces any unused one for the same person and unit.
        if (email) await tx.delete(invitations).where(and(eq(invitations.email, email), eq(invitations.unitId, unit.id), isNull(invitations.acceptedAt)));
        await tx.insert(invitations).values({
          tokenHash: hash(token), email, reusable: input.reusable ?? false, unitId: unit.id, role: input.role, invitedById: viewer.id,
          expiresAt: new Date(Date.now() + 7 * 86400000),
        });
      });
      return { path: `/invite/${token}` };
    }
    case "cancelInvite": {
      if (!viewer.isAdmin) throw new HttpError(403, "Only an administrator can cancel invitations.");
      // Scoped to the unit checked above, so another organization's invitation can't be reached.
      const gone = await db
        .delete(invitations)
        .where(and(eq(invitations.id, input.invitationId), eq(invitations.unitId, unit.id), isNull(invitations.acceptedAt)))
        .returning({ id: invitations.id });
      if (!gone.length) throw new HttpError(404, "That invitation was already used or cancelled.");
      return;
    }
  }
}

function checkRole(viewer: Viewer, parentId: string | null, role: Role) {
  if (role === "admin" && (parentId || !viewer.isAdmin)) throw new HttpError(403, "Administrators are added by an administrator, at the organization level.");
  if (role === "dept_head" && !viewer.isAdmin) throw new HttpError(403, "Only an administrator can appoint a department head.");
}

/** Links that still work, for the administrator to review and cancel. Never includes tokens. */
export async function listInvitations(viewer: Viewer) {
  if (!viewer.isAdmin || !viewer.units.length) return [];
  const rows = await db
    .select({ id: invitations.id, unitId: invitations.unitId, email: invitations.email, reusable: invitations.reusable, role: invitations.role, expiresAt: invitations.expiresAt })
    .from(invitations)
    .where(and(inArray(invitations.unitId, viewer.units.map((u) => u.id)), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())))
    .orderBy(invitations.expiresAt);
  return rows.map((r) => ({ ...r, expiresAt: r.expiresAt.toISOString() }));
}

/** An unused, unexpired invitation for this token, or undefined. */
export async function findInvitation(token: string) {
  const [row] = await db
    .select({ email: invitations.email, role: invitations.role, unitName: orgUnits.name })
    .from(invitations)
    .innerJoin(orgUnits, eq(orgUnits.id, invitations.unitId))
    .where(and(eq(invitations.tokenHash, hash(token)), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())));
  return row;
}

export async function acceptInvitation(viewer: Viewer, input: z.infer<typeof acceptInvitationInput>) {
  await db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.tokenHash, hash(input.token)), isNull(invitations.acceptedAt), gt(invitations.expiresAt, new Date())))
      .for("update");
    if (!invite) throw new HttpError(404, "This invitation has expired or was already used.");
    // If an address was named, the link alone isn't enough: it must be opened by that address.
    if (invite.email && invite.email !== viewer.email.toLowerCase()) throw new HttpError(403, "This invitation is for a different email address.");

    const all = await tx.select().from(orgUnits);
    const rootId = organizationOf(all, [invite.unitId]).find((u) => !u.parentId)?.id;
    const mine = await organizationIdOf(tx, viewer.id);
    if (mine && mine !== rootId) throw new HttpError(409, "You already belong to another organization.");
    if (all.find((u) => u.id === invite.unitId)?.archived) throw new HttpError(409, "That department has been archived.");

    const [current] = await tx.select().from(memberships).where(and(eq(memberships.userId, viewer.id), eq(memberships.unitId, invite.unitId)));
    // Don't let an existing member (e.g. the admin trying the link) use up an open invite.
    if (current && !invite.email) throw new HttpError(409, "You're already a member of this team.");
    // Never let an old invite lower a role someone already holds.
    if (!current || current.role === "worker") await putMember(tx, viewer.id, invite.unitId, invite.role);
    if (!invite.reusable) await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, invite.id));
  });
}
