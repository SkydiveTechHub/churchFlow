import "server-only";
import { asc, desc, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import type { AppNotification, OrgUnit, Task, User } from "@/lib/types";
import type { Viewer } from "./viewer";
import { listTemplates, listWorkflows } from "./plans";
import { listInvitations } from "./org";

const iso = (d: Date) => d.toISOString();

/** Tasks the viewer may see, in the shape the UI uses. */
export async function listTasks(viewer: Viewer): Promise<Task[]> {
  // Filtering in memory is fine at one church's scale; move into SQL if task counts reach the thousands.
  if (!viewer.units.length) return [];
  const s = schema;
  const unitIds = viewer.units.map((u) => u.id);
  const inOrg = inArray(s.tasks.unitId, unitIds);
  // One round trip: tasks and all their children are read together, then trimmed to what this person may see.
  const [all, allDeps, allItems, allEvidence, allBlockers, allComments, allActivity] = await Promise.all([
    db.select().from(s.tasks).where(inOrg).orderBy(desc(s.tasks.createdAt)),
    db.select({ r: s.taskDependencies }).from(s.taskDependencies).innerJoin(s.tasks, eq(s.tasks.id, s.taskDependencies.taskId)).where(inOrg),
    db.select({ r: s.checklistItems }).from(s.checklistItems).innerJoin(s.tasks, eq(s.tasks.id, s.checklistItems.taskId)).where(inOrg).orderBy(asc(s.checklistItems.position)),
    db.select({ r: s.taskEvidence }).from(s.taskEvidence).innerJoin(s.tasks, eq(s.tasks.id, s.taskEvidence.taskId)).where(inOrg).orderBy(asc(s.taskEvidence.at)),
    db.select({ r: s.taskBlockers }).from(s.taskBlockers).innerJoin(s.tasks, eq(s.tasks.id, s.taskBlockers.taskId)).where(inOrg).orderBy(asc(s.taskBlockers.since)),
    db.select({ r: s.taskComments }).from(s.taskComments).innerJoin(s.tasks, eq(s.tasks.id, s.taskComments.taskId)).where(inOrg).orderBy(asc(s.taskComments.at)),
    db.select({ r: s.taskActivity }).from(s.taskActivity).innerJoin(s.tasks, eq(s.tasks.id, s.taskActivity.taskId)).where(inOrg).orderBy(asc(s.taskActivity.at)),
  ]);
  const rows = all.filter((t) => viewer.canView(t));
  if (!rows.length) return [];
  const seen = new Set(rows.map((t) => t.id));
  const deps = allDeps.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const items = allItems.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const evidence = allEvidence.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const blockers = allBlockers.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const comments = allComments.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const activity = allActivity.map((x) => x.r).filter((x) => seen.has(x.taskId));
  const of = <T extends { taskId: string }>(list: T[], id: string) => list.filter((x) => x.taskId === id);

  return rows.map((t) => ({
    id: t.id,
    title: t.title,
    instructions: t.instructions,
    unitId: t.unitId,
    assignment: {
      kind: t.assignmentKind,
      id: (t.assignmentKind === "user" ? t.assigneeUserId : t.assigneeUnitId)!,
      accountableId: t.accountableId ?? undefined,
    },
    creatorId: t.creatorId,
    priority: t.priority,
    status: t.status,
    start: t.startsAt ? iso(t.startsAt) : undefined,
    due: iso(t.dueAt),
    durationMin: t.durationMin ?? undefined,
    dependsOn: of(deps, t.id).map((d) => d.dependsOnId),
    checklist: of(items, t.id).map(({ id, text, done }) => ({ id, text, done })),
    evidencePolicy: t.evidencePolicy,
    requiresVerification: t.requiresVerification,
    requiresAcceptance: t.requiresAcceptance,
    accepted: t.accepted,
    claimable: t.claimable,
    critical: t.critical,
    evidence: of(evidence, t.id).map((e) => ({ id: e.id, kind: e.kind, label: e.label, value: e.value, by: e.byId, at: iso(e.at) })),
    blockers: of(blockers, t.id).map((b) => ({
      id: b.id, reason: b.reason, waitingOn: b.waitingOn ?? undefined, since: iso(b.since),
      resolvedAt: b.resolvedAt ? iso(b.resolvedAt) : undefined, resolution: b.resolution ?? undefined, by: b.byId,
    })),
    comments: of(comments, t.id).map((c) => ({ id: c.id, by: c.byId, at: iso(c.at), text: c.text })),
    activity: of(activity, t.id).map((a) => ({ id: a.id, by: a.byId, at: iso(a.at), action: a.action, detail: a.detail ?? undefined })),
    eventId: t.eventId ?? undefined,
    phase: t.phase ?? undefined,
    workflowId: t.workflowId ?? undefined,
    reviewFeedback: t.reviewFeedback ?? undefined,
    completedAt: t.completedAt ? iso(t.completedAt) : undefined,
    verifiedBy: t.verifiedBy ?? undefined,
    // Server-computed permissions so the UI only offers what the API will accept.
    can: { work: viewer.canWork(t), manage: viewer.canManage(t) },
  }));
}

export async function loadSnapshot(viewer: Viewer) {
  const orgIds = viewer.units.map((u) => u.id);
  // Everything in one parallel batch: a single database round trip of wall time.
  const [membershipRows, members, noteRows, readRows, tasks, templates, workflows, invitations] = await Promise.all([
    db.select().from(schema.memberships).where(inArray(schema.memberships.unitId, orgIds)),
    db
      .select()
      .from(schema.users)
      .where(or(eq(schema.users.id, viewer.id), inArray(schema.users.id, db.select({ u: schema.memberships.userId }).from(schema.memberships).where(inArray(schema.memberships.unitId, orgIds)))))
      .orderBy(asc(schema.users.name)),
    db.select().from(schema.notifications).where(eq(schema.notifications.forUserId, viewer.id)).orderBy(desc(schema.notifications.at)).limit(100),
    db.select().from(schema.notificationReads).where(eq(schema.notificationReads.userId, viewer.id)),
    listTasks(viewer),
    listTemplates(viewer),
    listWorkflows(viewer),
    listInvitations(viewer),
  ]);

  const orgMemberships = membershipRows;

  const users: User[] = members.map((u) => {
    const mine = orgMemberships.filter((m) => m.userId === u.id).map(({ unitId, role }) => ({ unitId, role }));
    // Contact details are only for the person themselves and the leaders responsible for them.
    const showContact = u.id === viewer.id || viewer.isAdmin || mine.some((m) => viewer.managed.has(m.unitId));
    return {
      id: u.id,
      name: u.name,
      email: showContact ? u.email : "",
      phone: showContact ? (u.phone ?? undefined) : undefined,
      hue: u.hue || [...u.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7),
      status: u.status,
      memberships: mine,
    };
  });

  const units: OrgUnit[] = viewer.units.map((u) => ({
    id: u.id, name: u.name, parentId: u.parentId, leaderId: u.leaderId ?? undefined, kind: u.kind, archived: u.archived,
  }));

  const read = new Set(readRows.map((r) => r.notificationId));
  const notifications: AppNotification[] = noteRows.map((n) => ({
    id: n.id, kind: n.kind, title: n.title, body: n.body, at: iso(n.at), href: n.href, read: read.has(n.id), forUserId: viewer.id,
  }));

  return { meId: viewer.id, role: viewer.role, managedUnitIds: [...viewer.managed], users, units, tasks, notifications, templates, workflows, canAuthor: viewer.canAuthor, invitations, preview: false as boolean };
}

export type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;
