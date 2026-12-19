import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema, type Db } from "@/db";
import type { Workflow, WorkflowTemplate } from "@/lib/types";
import { HttpError } from "./errors";
import type { Viewer } from "./viewer";

/* Templates and workflows. Both follow one rule (viewer.canEditPlan) and are scoped to the viewer's organization. */

const { workflowTemplates, workflows, workflowStages, workflowStageTasks, tasks } = schema;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const text = (max: number) => z.string().trim().min(1).max(max);
const description = z.string().trim().max(2000).default("");
const existing = { id: text(64), version: z.number().int().positive() };

const templateFields = {
  name: text(120),
  description,
  status: z.enum(["draft", "published", "retired"]),
  stages: z.array(text(120)).min(1).max(30),
};
export const templateInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), ...templateFields }),
  z.strictObject({ action: z.literal("update"), ...existing, ...templateFields }),
  z.strictObject({ action: z.literal("delete"), id: text(64) }),
]);

const workflowFields = {
  name: text(120),
  description,
  stages: z.array(z.strictObject({ name: text(120), taskIds: z.array(text(64)).max(100) })).min(1).max(30),
};
export const workflowInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), templateId: text(64).optional(), ...workflowFields }),
  z.strictObject({ action: z.literal("update"), ...existing, ...workflowFields }),
  z.strictObject({ action: z.literal("delete"), id: text(64) }),
]);

/** The church (root unit) is the organization. */
const orgOf = (viewer: Viewer) => viewer.units.find((u) => !u.parentId)?.id;
/** Any leader may read; workers get nothing. */
const reader = (viewer: Viewer) => (viewer.managed.size ? orgOf(viewer) : undefined);

function requireAuthor(viewer: Viewer): string {
  const org = orgOf(viewer);
  if (!org || !viewer.canAuthor) throw new HttpError(403, "Only admins and team leads can do that.");
  return org;
}

function requireEdit(viewer: Viewer, row: { createdByAdmin: boolean }) {
  if (!viewer.canEditPlan(row)) throw new HttpError(403, "This was created by an admin. Only an admin can change it.");
}

const stale = () => new HttpError(409, "Someone else changed this. Close the form and try again.");

export async function listTemplates(viewer: Viewer): Promise<WorkflowTemplate[]> {
  const org = reader(viewer);
  if (!org) return [];
  const rows = await db.select().from(workflowTemplates).where(eq(workflowTemplates.organizationId, org)).orderBy(asc(workflowTemplates.name));
  return rows.map((t) => ({
    id: t.id, name: t.name, description: t.description, version: t.version, status: t.status, stages: t.stages,
    updatedAt: t.updatedAt.toISOString(), createdByAdmin: t.createdByAdmin, canEdit: viewer.canEditPlan(t),
  }));
}

export async function changeTemplate(viewer: Viewer, input: z.infer<typeof templateInput>) {
  const org = requireAuthor(viewer);
  return db.transaction(async (tx) => {
    let row: typeof workflowTemplates.$inferSelect | undefined;
    if (input.action !== "create") {
      [row] = await tx.select().from(workflowTemplates)
        .where(and(eq(workflowTemplates.id, input.id), eq(workflowTemplates.organizationId, org))).for("update");
      if (!row) throw new HttpError(404, "Template not found.");
      requireEdit(viewer, row);
    }
    if (input.action === "delete") {
      await tx.delete(workflowTemplates).where(eq(workflowTemplates.id, input.id));
      return { id: input.id };
    }

    const same = await tx.select({ id: workflowTemplates.id, name: workflowTemplates.name }).from(workflowTemplates)
      .where(eq(workflowTemplates.organizationId, org));
    if (same.some((t) => t.id !== row?.id && t.name.toLowerCase() === input.name.toLowerCase())) {
      throw new HttpError(409, "A template with that name already exists.");
    }
    const values = { name: input.name, description: input.description, status: input.status, stages: input.stages, updatedAt: new Date() };
    if (input.action === "create") {
      const [made] = await tx.insert(workflowTemplates)
        .values({ ...values, organizationId: org, createdById: viewer.id, createdByAdmin: viewer.isAdmin })
        .returning({ id: workflowTemplates.id });
      return made;
    }
    if (row!.version !== input.version) throw stale();
    await tx.update(workflowTemplates).set({ ...values, version: input.version + 1 }).where(eq(workflowTemplates.id, input.id));
    return { id: input.id };
  });
}

/** Tasks attached to workflows, in any of their stages. */
async function attached(tx: Tx | Db, workflowIds: string[]) {
  return tx.select({ workflowId: workflowStages.workflowId, stageId: workflowStages.id, task: tasks })
    .from(workflowStageTasks)
    .innerJoin(workflowStages, eq(workflowStages.id, workflowStageTasks.stageId))
    .innerJoin(tasks, eq(tasks.id, workflowStageTasks.taskId))
    .where(inArray(workflowStages.workflowId, workflowIds));
}

/**
 * Editing rewrites the stages, so a non-admin must manage every task already inside:
 * otherwise they could drop (or never even see) another team's work.
 */
const canEditWorkflow = (viewer: Viewer, row: { createdByAdmin: boolean }, inside: (typeof tasks.$inferSelect)[]) =>
  viewer.canEditPlan(row) && inside.every((t) => viewer.canManage(t));

export async function listWorkflows(viewer: Viewer): Promise<Workflow[]> {
  const org = reader(viewer);
  if (!org) return [];
  const rows = await db.select().from(workflows).where(eq(workflows.organizationId, org)).orderBy(asc(workflows.name));
  if (!rows.length) return [];
  const ids = rows.map((w) => w.id);
  const [stages, links] = await Promise.all([
    db.select().from(workflowStages).where(inArray(workflowStages.workflowId, ids)).orderBy(asc(workflowStages.position)),
    attached(db, ids),
  ]);
  return rows.map((w) => ({
    id: w.id, name: w.name, description: w.description, version: w.version,
    templateName: w.templateName ?? undefined, templateVersion: w.templateVersion ?? undefined,
    createdByAdmin: w.createdByAdmin,
    canEdit: canEditWorkflow(viewer, w, links.filter((l) => l.workflowId === w.id).map((l) => l.task)),
    stages: stages.filter((s) => s.workflowId === w.id).map((s) => ({
      name: s.name,
      taskIds: links.filter((l) => l.stageId === s.id && viewer.canView(l.task)).map((l) => l.task.id),
    })),
    handoffs: [], // not editable yet
  }));
}

export async function changeWorkflow(viewer: Viewer, input: z.infer<typeof workflowInput>) {
  const org = requireAuthor(viewer);
  return db.transaction(async (tx) => {
    let row: typeof workflows.$inferSelect | undefined;
    if (input.action !== "create") {
      [row] = await tx.select().from(workflows).where(and(eq(workflows.id, input.id), eq(workflows.organizationId, org))).for("update");
      if (!row) throw new HttpError(404, "Workflow not found.");
      requireEdit(viewer, row);
      const inside = (await attached(tx, [row.id])).map((l) => l.task);
      if (!canEditWorkflow(viewer, row, inside)) throw new HttpError(403, "This workflow includes tasks from teams you don't lead.");
    }
    if (input.action === "delete") {
      // Stages go with it; tasks stay (tasks.workflow_id is set to null).
      await tx.delete(workflows).where(eq(workflows.id, input.id));
      return { id: input.id };
    }

    const wanted = input.stages.flatMap((s) => s.taskIds);
    if (new Set(wanted).size !== wanted.length) throw new HttpError(400, "A task can only be in one stage.");
    const found = wanted.length ? await tx.select().from(tasks).where(inArray(tasks.id, wanted)).for("update") : [];
    if (found.length !== wanted.length || !found.every((t) => viewer.canManage(t))) {
      throw new HttpError(403, "You can only add tasks from teams you lead.");
    }
    if (found.some((t) => t.workflowId && t.workflowId !== row?.id)) throw new HttpError(409, "A selected task is already in another workflow.");

    const values = { name: input.name, description: input.description };
    let id: string;
    if (input.action === "create") {
      let from: { templateName: string; templateVersion: number } | undefined;
      if (input.templateId) {
        const [t] = await tx.select().from(workflowTemplates)
          .where(and(eq(workflowTemplates.id, input.templateId), eq(workflowTemplates.organizationId, org)));
        if (!t || t.status !== "published") throw new HttpError(400, "Choose a published template.");
        from = { templateName: t.name, templateVersion: t.version };
      }
      [{ id }] = await tx.insert(workflows)
        .values({ ...values, ...from, organizationId: org, createdById: viewer.id, createdByAdmin: viewer.isAdmin })
        .returning({ id: workflows.id });
    } else {
      if (row!.version !== input.version) throw stale();
      id = input.id;
      await tx.update(workflows).set({ ...values, version: input.version + 1 }).where(eq(workflows.id, id));
      await tx.delete(workflowStages).where(eq(workflowStages.workflowId, id));
      await tx.update(tasks).set({ workflowId: null }).where(eq(tasks.workflowId, id));
    }

    for (const [position, stage] of input.stages.entries()) {
      const [made] = await tx.insert(workflowStages).values({ workflowId: id, position, name: stage.name }).returning({ id: workflowStages.id });
      if (stage.taskIds.length) {
        await tx.insert(workflowStageTasks).values(stage.taskIds.map((taskId) => ({ stageId: made.id, taskId })));
        await tx.update(tasks).set({ workflowId: id }).where(inArray(tasks.id, stage.taskIds));
      }
    }
    return { id };
  });
}
