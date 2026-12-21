import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema, type Db } from "@/db";
import { ancestors } from "./access";
import { HttpError } from "./errors";
import { sendPushAfterResponse, type PushMessage } from "./push";
import type { Viewer } from "./viewer";

const { tasks, memberships, checklistItems, taskActivity, taskBlockers, taskComments, taskEvidence, taskDependencies, notifications } = schema;

const text = (max: number) => z.string().trim().min(1).max(max);
const dueAt = z.iso.datetime({ offset: true }).transform((v) => new Date(v));

/* Unknown keys are rejected, so clients can't set status, creator, unit, etc. */
export const createTaskInput = z.strictObject({
  title: text(200),
  instructions: z.string().trim().max(5000).default(""),
  assignment: z.strictObject({ kind: z.enum(["user", "team"]), id: text(64) }),
  due: dueAt,
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  evidencePolicy: z.enum(["none", "optional", "required"]).default("none"),
  requiresVerification: z.boolean().default(false),
  critical: z.boolean().default(false),
  checklist: z.array(text(300)).max(50).default([]),
});

export const taskActionInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("accept") }),
  z.strictObject({ action: z.literal("claim") }),
  z.strictObject({ action: z.literal("start") }),
  z.strictObject({ action: z.literal("finish") }),
  z.strictObject({ action: z.literal("verify") }),
  z.strictObject({ action: z.literal("return"), feedback: text(2000) }),
  z.strictObject({ action: z.literal("toggleChecklist"), itemId: text(100) }),
  z.strictObject({ action: z.literal("comment"), text: text(2000) }),
  z.strictObject({ action: z.literal("addEvidence"), kind: z.enum(["link", "note"]), label: text(200), value: text(2000) }),
  z.strictObject({ action: z.literal("block"), reason: text(1000), waitingOn: z.string().trim().max(200).optional() }),
  z.strictObject({ action: z.literal("unblock"), resolution: text(1000) }),
  z.strictObject({ action: z.literal("reassign"), userId: text(64), reason: text(500) }),
  z.strictObject({ action: z.literal("setDue"), due: dueAt, reason: text(500) }),
]);

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type TaskRow = typeof tasks.$inferSelect;

const CLOSED = ["completed", "cancelled", "skipped"];

/**
 * The unit a person's task belongs to, derived on the server (never trusted from the client).
 * Throws unless the viewer is allowed to assign work to that person.
 */
async function unitForAssignee(tx: Tx, viewer: Viewer, userId: string): Promise<string> {
  const [user] = await tx.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId));
  if (!user) throw new HttpError(400, "That person doesn't exist.");
  const theirs = await tx.select().from(memberships).where(eq(memberships.userId, userId));
  const live = theirs.filter((m) => viewer.units.some((u) => u.id === m.unitId && !u.archived));
  const shared = live.find((m) => viewer.managed.has(m.unitId));
  if (shared) return shared.unitId;
  throw new HttpError(403, "You can only assign work to people in teams you lead.");
}

/** Leaders responsible for a unit: its leads and those above it, plus organization admins. */
async function leadersOf(tx: Tx, viewer: Viewer, unitId: string): Promise<string[]> {
  const chain = ancestors(viewer.units, unitId);
  const rows = await tx.select().from(memberships).where(inArray(memberships.unitId, chain));
  return [...new Set(rows.filter((m) => m.role !== "worker").map((m) => m.userId))];
}

async function notify(
  tx: Tx,
  viewer: Viewer,
  pushes: PushMessage[],
  to: (string | null)[],
  n: { kind: "assignment" | "submission" | "review" | "blocker" | "unlock"; title: string; body: string; taskId: string },
) {
  const recipients = [...new Set(to)].filter((id): id is string => !!id && id !== viewer.id);
  if (!recipients.length) return;
  const href = `/tasks?task=${n.taskId}`;
  await tx.insert(notifications).values(recipients.map((forUserId) => ({ kind: n.kind, title: n.title, body: n.body, href, forUserId })));
  // Only collected here: nothing is sent unless the transaction commits.
  pushes.push({ userIds: recipients, title: n.title, body: n.body, href });
}

/**
 * When a task is completed, tell whoever was waiting on it that their task is ready, naming the handoff if there is one.
 * A task with several things to wait for is announced only when the last one is done.
 */
async function announceUnlocked(tx: Tx, viewer: Viewer, pushes: PushMessage[], done: TaskRow) {
  const waiting = await tx.select({ id: taskDependencies.taskId }).from(taskDependencies).where(eq(taskDependencies.dependsOnId, done.id));
  if (!waiting.length) return;
  const handoffs = await tx.select().from(schema.workflowLinks).where(and(eq(schema.workflowLinks.fromTaskId, done.id), inArray(schema.workflowLinks.toTaskId, waiting.map((w) => w.id))));
  for (const { id } of waiting) {
    const [next] = await tx.select().from(tasks).where(eq(tasks.id, id));
    if (!next || CLOSED.includes(next.status)) continue;
    const open = await tx.select({ status: tasks.status }).from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.dependsOnId)).where(eq(taskDependencies.taskId, id));
    if (open.some((d) => !CLOSED.includes(d.status))) continue;
    const people = next.assignmentKind === "user"
      ? [next.assigneeUserId]
      : (await tx.select({ userId: memberships.userId }).from(memberships).where(eq(memberships.unitId, next.assigneeUnitId!))).map((m) => m.userId);
    const deliverable = handoffs.find((h) => h.toTaskId === id)?.deliverable;
    await notify(tx, viewer, pushes, people, {
      kind: "unlock",
      title: `Ready to start: ${next.title}`,
      body: deliverable ? `${deliverable} is ready. “${done.title}” is done.` : `“${done.title}” is done, so this can start.`,
      taskId: next.id,
    });
  }
}

const log = (tx: Tx, viewer: Viewer, taskId: string, action: string, detail?: string) =>
  tx.insert(taskActivity).values({ taskId, byId: viewer.id, action, detail });

export async function createTask(viewer: Viewer, input: z.infer<typeof createTaskInput>) {
  const pushes: PushMessage[] = [];
  const created = await db.transaction(async (tx) => {
    const { assignment } = input;
    let unitId: string;
    if (assignment.kind === "team") {
      const unit = viewer.units.find((u) => u.id === assignment.id && !u.archived && u.parentId);
      if (!unit) throw new HttpError(400, "Choose an active team.");
      if (!viewer.managed.has(unit.id)) throw new HttpError(403, "You can only assign work to teams you lead.");
      unitId = unit.id;
    } else {
      // Only leaders and admins create work.
      if (!viewer.managed.size) throw new HttpError(403, "Only leaders can create tasks.");
      unitId = await unitForAssignee(tx, viewer, assignment.id);
    }

    const forPerson = assignment.kind === "user";
    const self = forPerson && assignment.id === viewer.id;
    const [task] = await tx
      .insert(tasks)
      .values({
        title: input.title,
        instructions: input.instructions,
        unitId,
        assignmentKind: assignment.kind,
        assigneeUserId: forPerson ? assignment.id : null,
        assigneeUnitId: forPerson ? null : assignment.id,
        creatorId: viewer.id,
        priority: input.priority,
        dueAt: input.due,
        evidencePolicy: input.evidencePolicy,
        requiresVerification: input.requiresVerification,
        requiresAcceptance: forPerson && !self,
        accepted: !forPerson || self,
        claimable: !forPerson,
        critical: input.critical,
      })
      .returning({ id: tasks.id });

    if (input.checklist.length) {
      await tx.insert(checklistItems).values(input.checklist.map((t, position) => ({ taskId: task.id, position, text: t })));
    }
    await log(tx, viewer, task.id, "Created task");
    if (forPerson) {
      await notify(tx, viewer, pushes, [assignment.id], { kind: "assignment", title: `New task: ${input.title}`, body: `${viewer.name} assigned this to you.`, taskId: task.id });
    }
    return { id: task.id };
  });
  sendPushAfterResponse(pushes);
  return created;
}

export async function actOnTask(viewer: Viewer, taskId: string, input: z.infer<typeof taskActionInput>) {
  const pushes: PushMessage[] = [];
  await db.transaction(async (tx) => {
    // Row lock: concurrent actions on one task are applied one at a time.
    const [task] = await tx.select().from(tasks).where(eq(tasks.id, taskId)).for("update");
    // Same answer for "missing" and "not yours to see", so ids can't be probed.
    if (!task || !viewer.canView(task)) throw new HttpError(404, "Task not found.");
    await apply(tx, viewer, pushes, task, input);
    await tx.update(tasks).set({ updatedAt: new Date() }).where(eq(tasks.id, task.id));
  });
  sendPushAfterResponse(pushes);
}

async function apply(tx: Tx, viewer: Viewer, pushes: PushMessage[], task: TaskRow, input: z.infer<typeof taskActionInput>) {
  const manage = viewer.canManage(task);
  const work = viewer.canWork(task);
  const unclaimed = task.assignmentKind === "team" && !task.accountableId;
  const set = (values: Partial<typeof tasks.$inferInsert>) => tx.update(tasks).set(values).where(eq(tasks.id, task.id));
  const openBlocker = async () =>
    (await tx.select().from(taskBlockers).where(and(eq(taskBlockers.taskId, task.id), isNull(taskBlockers.resolvedAt))))[0];

  const requireOpen = () => {
    if (CLOSED.includes(task.status)) throw new HttpError(409, "This task is already closed.");
  };
  const requireWorker = () => {
    if (!work) throw new HttpError(403, "Only the person doing this task can do that.");
    if (unclaimed) throw new HttpError(409, "Claim this task first.");
  };
  const requireWorkerOrLeader = () => {
    if (!work && !manage) throw new HttpError(403, "You can't change this task.");
  };
  const requireLeader = () => {
    if (!manage) throw new HttpError(403, "Only a leader of this team can do that.");
  };

  // Comments are the only thing allowed on a closed task.
  if (input.action === "comment") {
    await tx.insert(taskComments).values({ taskId: task.id, byId: viewer.id, text: input.text });
    return;
  }
  requireOpen();

  switch (input.action) {
    case "accept":
      requireWorker();
      if (!task.requiresAcceptance || task.accepted) throw new HttpError(409, "Nothing to accept.");
      await set({ accepted: true });
      await log(tx, viewer, task.id, "Accepted assignment");
      return;

    case "claim":
      if (!unclaimed || !task.claimable) throw new HttpError(409, "Someone has already claimed this task.");
      if (!work) throw new HttpError(403, "Only members of this team can claim it.");
      await set({ accountableId: viewer.id, accepted: true });
      await log(tx, viewer, task.id, "Claimed task", `${viewer.name} is now accountable`);
      return;

    case "start": {
      requireWorker();
      if (task.status !== "not_started" && task.status !== "returned") throw new HttpError(409, "This task can't be started now.");
      if (task.requiresAcceptance && !task.accepted) throw new HttpError(409, "Accept this task before starting.");
      const deps = await tx
        .select({ title: tasks.title, status: tasks.status })
        .from(taskDependencies)
        .innerJoin(tasks, eq(tasks.id, taskDependencies.dependsOnId))
        .where(eq(taskDependencies.taskId, task.id));
      const pending = deps.find((d) => !CLOSED.includes(d.status));
      if (pending) throw new HttpError(409, `Waiting on “${pending.title}”.`);
      await set({ status: "in_progress" });
      await log(tx, viewer, task.id, task.status === "returned" ? "Resumed revision" : "Started work");
      return;
    }

    case "finish": {
      requireWorker();
      if (task.status !== "in_progress") throw new HttpError(409, "Start the task before finishing it.");
      const items = await tx.select().from(checklistItems).where(eq(checklistItems.taskId, task.id));
      const done = items.filter((i) => i.done).length;
      if (done < items.length) throw new HttpError(409, `Finish the checklist first (${done}/${items.length} done).`);
      if (task.evidencePolicy === "required") {
        const evidence = await tx.select({ id: taskEvidence.id }).from(taskEvidence).where(eq(taskEvidence.taskId, task.id)).limit(1);
        if (!evidence.length) throw new HttpError(409, "This task requires evidence. Add a link or note first.");
      }
      if (await openBlocker()) throw new HttpError(409, "Resolve the blocker before finishing.");
      if (task.requiresVerification) {
        await set({ status: "submitted", reviewFeedback: null });
        await log(tx, viewer, task.id, "Submitted for review");
        await notify(tx, viewer, pushes, await leadersOf(tx, viewer, task.unitId), { kind: "submission", title: "Submitted for review", body: `${viewer.name} submitted “${task.title}”.`, taskId: task.id });
      } else {
        await set({ status: "completed", completedAt: new Date() });
        await log(tx, viewer, task.id, "Marked completed");
        await announceUnlocked(tx, viewer, pushes, task);
      }
      return;
    }

    case "verify":
    case "return": {
      requireLeader();
      if (task.status !== "submitted") throw new HttpError(409, "This task isn't waiting for review.");
      // No self-approval, except for admins (an organization may only have one).
      if (work && !viewer.isAdmin) throw new HttpError(403, "Another leader needs to review your own work.");
      const doer = task.assigneeUserId ?? task.accountableId;
      if (input.action === "verify") {
        await set({ status: "completed", completedAt: new Date(), verifiedBy: viewer.id });
        await log(tx, viewer, task.id, "Verified and completed");
        await announceUnlocked(tx, viewer, pushes, task);
        await notify(tx, viewer, pushes, [doer], { kind: "review", title: "Approved", body: `${viewer.name} approved “${task.title}”.`, taskId: task.id });
      } else {
        await set({ status: "returned", reviewFeedback: input.feedback });
        await log(tx, viewer, task.id, "Returned for revision", input.feedback);
        await notify(tx, viewer, pushes, [doer], { kind: "review", title: "Revision requested", body: `${viewer.name} returned “${task.title}”. ${input.feedback}`, taskId: task.id });
      }
      return;
    }

    case "toggleChecklist": {
      requireWorkerOrLeader();
      if (task.status === "submitted") throw new HttpError(409, "This task is waiting for review.");
      // Scoped by task id as well, so an item from another task can't be toggled through this one.
      const where = and(eq(checklistItems.id, input.itemId), eq(checklistItems.taskId, task.id));
      const [item] = await tx.select().from(checklistItems).where(where);
      if (!item) throw new HttpError(404, "Checklist item not found.");
      await tx.update(checklistItems).set({ done: !item.done }).where(where);
      return;
    }

    case "addEvidence":
      requireWorkerOrLeader();
      if (input.kind === "link" && !/^https?:\/\/\S+$/i.test(input.value)) throw new HttpError(400, "Links must start with http:// or https://");
      await tx.insert(taskEvidence).values({ taskId: task.id, kind: input.kind, label: input.label, value: input.value, byId: viewer.id });
      await log(tx, viewer, task.id, "Added evidence", input.label);
      return;

    case "block":
      requireWorkerOrLeader();
      if (await openBlocker()) throw new HttpError(409, "There is already an open blocker.");
      await tx.insert(taskBlockers).values({ taskId: task.id, reason: input.reason, waitingOn: input.waitingOn || null, byId: viewer.id });
      await log(tx, viewer, task.id, "Reported blocker", input.reason);
      await notify(tx, viewer, pushes, await leadersOf(tx, viewer, task.unitId), { kind: "blocker", title: `Blocker: ${task.title}`, body: input.reason, taskId: task.id });
      return;

    case "unblock": {
      requireWorkerOrLeader();
      const blocker = await openBlocker();
      if (!blocker) throw new HttpError(409, "This task has no open blocker.");
      await tx.update(taskBlockers).set({ resolvedAt: new Date(), resolution: input.resolution }).where(eq(taskBlockers.id, blocker.id));
      await log(tx, viewer, task.id, "Resolved blocker", input.resolution);
      return;
    }

    case "reassign": {
      requireLeader();
      const unitId = await unitForAssignee(tx, viewer, input.userId);
      const self = input.userId === viewer.id;
      const [to] = await tx.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, input.userId));
      await set({
        assignmentKind: "user", assigneeUserId: input.userId, assigneeUnitId: null, accountableId: null, claimable: false,
        // The root is only the fallback for someone with no team; don't move the task out of its team for that.
        unitId: unitId === viewer.units.find((u) => !u.parentId)?.id ? task.unitId : unitId,
        requiresAcceptance: !self, accepted: self, status: "not_started", reviewFeedback: null,
      });
      await log(tx, viewer, task.id, "Reassigned", `${to.name}. ${input.reason}`);
      await notify(tx, viewer, pushes, [input.userId], { kind: "assignment", title: "Task reassigned to you", body: task.title, taskId: task.id });
      return;
    }

    case "setDue":
      requireLeader();
      await set({ dueAt: input.due });
      await log(tx, viewer, task.id, "Deadline changed", input.reason);
      return;
  }
}
