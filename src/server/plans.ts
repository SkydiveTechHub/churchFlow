import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema, type Db } from "@/db";
import type { TemplateStep, Workflow, WorkflowLink, WorkflowTemplate } from "@/lib/types";
import { HttpError } from "./errors";
import type { Viewer } from "./viewer";

/* Templates and workflows. Both follow one rule (viewer.canEditPlan) and are scoped to the viewer's organization. */

const { workflowTemplates, workflows, workflowStages, workflowStageTasks, tasks, templateSteps, templateStepDependencies, templateParts, templateLinks, workflowLinks, taskDependencies, checklistItems, taskActivity } = schema;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const text = (max: number) => z.string().trim().min(1).max(max);
const description = z.string().trim().max(2000).default("");
const existing = { id: text(64), version: z.number().int().positive() };

const stepInput = z.strictObject({
  /** Chosen by the client; only used to say which steps depend on which. */
  key: text(64),
  title: text(200),
  instructions: z.string().trim().max(2000).default(""),
  stage: z.number().int().min(0).max(29),
  unitId: text(64).optional(),
  dueOffsetHours: z.number().int().min(-24 * 365).max(24 * 365),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  evidencePolicy: z.enum(["none", "optional", "required"]),
  requiresVerification: z.boolean(),
  critical: z.boolean(),
  checklist: z.array(text(200)).max(30),
  dependsOn: z.array(text(64)).max(20),
});

const templateFields = {
  name: text(120),
  description,
  status: z.enum(["draft", "published", "retired"]),
  stages: z.array(text(120)).min(1).max(30),
  steps: z.array(stepInput).max(100),
  /** Ids of the templates a combined plan is made of (one per department). Empty for an ordinary template. */
  parts: z.array(text(64)).max(20).default([]),
  /** Handoffs between departments in a combined plan: a step in one hands `deliverable` to a step in another. */
  links: z.array(z.strictObject({ from: text(64), to: text(64), deliverable: text(200) })).max(100).default([]),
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
  /** Starts a workflow from a template: one task per step, due dates counted from `date`. */
  z.strictObject({ action: z.literal("start"), templateId: text(64), name: text(120), description, date: z.coerce.date() }),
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
  if (!rows.length) return [];
  const ids = rows.map((t) => t.id);
  const steps = await db.select().from(templateSteps).where(inArray(templateSteps.templateId, ids)).orderBy(asc(templateSteps.position));
  const deps = steps.length ? await db.select().from(templateStepDependencies).where(inArray(templateStepDependencies.stepId, steps.map((s) => s.id))) : [];
  const [parts, links] = await Promise.all([
    db.select().from(templateParts).where(inArray(templateParts.masterId, ids)).orderBy(asc(templateParts.position)),
    db.select().from(templateLinks).where(inArray(templateLinks.masterId, ids)),
  ]);
  return rows.map((t) => ({
    id: t.id, name: t.name, description: t.description, version: t.version, status: t.status, stages: t.stages,
    steps: steps.filter((s) => s.templateId === t.id).map((s): TemplateStep => ({
      key: s.id, title: s.title, instructions: s.instructions, stage: s.stage, unitId: s.unitId ?? undefined,
      dueOffsetHours: s.dueOffsetHours, priority: s.priority, evidencePolicy: s.evidencePolicy,
      requiresVerification: s.requiresVerification, critical: s.critical, checklist: s.checklist,
      dependsOn: deps.filter((d) => d.stepId === s.id).map((d) => d.dependsOnId),
    })),
    parts: parts.filter((x) => x.masterId === t.id).map((x) => x.partId),
    links: links.filter((l) => l.masterId === t.id).map((l) => ({ id: l.id, from: l.fromStepId, to: l.toStepId, deliverable: l.deliverable })),
    updatedAt: t.updatedAt.toISOString(), createdByAdmin: t.createdByAdmin, canEdit: viewer.canEditPlan(t),
  }));
}

/** Rejects steps that point at missing steps, at themselves, in a loop, or at a stage or team that doesn't exist. */
function checkSteps(viewer: Viewer, stages: string[], steps: z.infer<typeof stepInput>[]) {
  const keys = new Set(steps.map((s) => s.key));
  if (keys.size !== steps.length) throw new HttpError(400, "Each step needs its own key.");
  const teams = new Set(viewer.units.filter((u) => u.parentId && !u.archived).map((u) => u.id));
  for (const s of steps) {
    if (s.stage >= stages.length) throw new HttpError(400, `“${s.title}” is in a stage that doesn't exist.`);
    if (s.unitId && !teams.has(s.unitId)) throw new HttpError(400, `“${s.title}”: choose a team that exists in your church.`);
    if (s.dependsOn.some((k) => !keys.has(k) || k === s.key)) throw new HttpError(400, `“${s.title}” depends on a step that doesn't exist.`);
  }
  // A loop (A waits for B, B waits for A) would lock the work forever.
  const state = new Map<string, 1 | 2>();
  const byKey = new Map(steps.map((s) => [s.key, s]));
  const visit = (k: string): boolean => {
    if (state.get(k) === 2) return false;
    if (state.get(k) === 1) return true;
    state.set(k, 1);
    const looped = byKey.get(k)!.dependsOn.some(visit);
    state.set(k, 2);
    return looped;
  };
  if (steps.some((s) => visit(s.key))) throw new HttpError(400, "Steps can't wait on each other in a circle.");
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
    const usedAsPart = row
      ? (await tx.select({ id: templateParts.masterId }).from(templateParts).where(eq(templateParts.partId, row.id)).limit(1)).length > 0
      : false;
    if (input.action === "delete") {
      if (usedAsPart) throw new HttpError(409, "This template is part of a combined plan. Remove it from that plan first.");
      await tx.delete(workflowTemplates).where(eq(workflowTemplates.id, input.id));
      return { id: input.id };
    }

    const same = await tx.select({ id: workflowTemplates.id, name: workflowTemplates.name }).from(workflowTemplates)
      .where(eq(workflowTemplates.organizationId, org));
    if (same.some((t) => t.id !== row?.id && t.name.toLowerCase() === input.name.toLowerCase())) {
      throw new HttpError(409, "A template with that name already exists.");
    }
    checkSteps(viewer, input.stages, input.steps);
    const partIds = [...new Set(input.parts)];
    if (partIds.length) await checkCombined(tx, org, row?.id, usedAsPart, partIds, input);

    const values = { name: input.name, description: input.description, status: input.status, stages: input.stages, taskCount: input.steps.length, updatedAt: new Date() };
    let id: string;
    let kept = new Set<string>();
    if (input.action === "create") {
      [{ id }] = await tx.insert(workflowTemplates)
        .values({ ...values, organizationId: org, createdById: viewer.id, createdByAdmin: viewer.isAdmin })
        .returning({ id: workflowTemplates.id });
    } else {
      if (row!.version !== input.version) throw stale();
      id = input.id;
      await tx.update(workflowTemplates).set({ ...values, version: input.version + 1 }).where(eq(workflowTemplates.id, id));
      kept = new Set((await tx.select({ id: templateSteps.id }).from(templateSteps).where(eq(templateSteps.templateId, id))).map((r) => r.id));
    }

    // Steps that already exist keep their id, so handoffs from other plans that point at them survive an edit.
    const ids = new Map(input.steps.map((s) => [s.key, kept.has(s.key) ? s.key : crypto.randomUUID()]));
    const keep = [...ids.values()];
    const gone = [...kept].filter((k) => !keep.includes(k));
    if (gone.length) await tx.delete(templateSteps).where(inArray(templateSteps.id, gone));
    for (const [position, s] of input.steps.entries()) {
      const fields = {
        position, stage: s.stage, title: s.title, instructions: s.instructions, unitId: s.unitId ?? null, dueOffsetHours: s.dueOffsetHours,
        priority: s.priority, evidencePolicy: s.evidencePolicy, requiresVerification: s.requiresVerification, critical: s.critical, checklist: s.checklist,
      };
      await tx.insert(templateSteps).values({ id: ids.get(s.key)!, templateId: id, ...fields })
        .onConflictDoUpdate({ target: templateSteps.id, set: fields });
    }
    if (keep.length) await tx.delete(templateStepDependencies).where(inArray(templateStepDependencies.stepId, keep));
    const deps = input.steps.flatMap((s) => [...new Set(s.dependsOn)].map((k) => ({ stepId: ids.get(s.key)!, dependsOnId: ids.get(k)! })));
    if (deps.length) await tx.insert(templateStepDependencies).values(deps);

    await tx.delete(templateParts).where(eq(templateParts.masterId, id));
    await tx.delete(templateLinks).where(eq(templateLinks.masterId, id));
    if (partIds.length) {
      await tx.insert(templateParts).values(partIds.map((partId, position) => ({ masterId: id, partId, position })));
      if (input.links.length) await tx.insert(templateLinks).values(input.links.map((l) => ({ masterId: id, fromStepId: l.from, toStepId: l.to, deliverable: l.deliverable })));
    }
    return { id };
  });
}

/**
 * A combined plan is made of ordinary templates (never of other combined plans), and its links must join steps of
 * two different departments without ever making the work wait in a circle.
 */
async function checkCombined(tx: Tx, org: string, selfId: string | undefined, usedAsPart: boolean, partIds: string[], input: Exclude<z.infer<typeof templateInput>, { action: "delete" }>) {
  if (input.steps.length) throw new HttpError(400, "A combined plan is made of other templates and has no steps of its own.");
  if (usedAsPart) throw new HttpError(400, "This template is part of a combined plan, so it can't be a combined plan itself.");
  if (selfId && partIds.includes(selfId)) throw new HttpError(400, "A plan can't include itself.");
  const found = await tx.select({ id: workflowTemplates.id }).from(workflowTemplates)
    .where(and(inArray(workflowTemplates.id, partIds), eq(workflowTemplates.organizationId, org)));
  if (found.length !== partIds.length) throw new HttpError(400, "One of the chosen templates doesn't exist.");
  const nested = await tx.select({ id: templateParts.masterId }).from(templateParts).where(inArray(templateParts.masterId, partIds)).limit(1);
  if (nested.length) throw new HttpError(400, "A combined plan can't include another combined plan.");

  const steps = await tx.select({ id: templateSteps.id, templateId: templateSteps.templateId }).from(templateSteps).where(inArray(templateSteps.templateId, partIds));
  const owner = new Map(steps.map((s) => [s.id, s.templateId]));
  const seen = new Set<string>();
  for (const l of input.links) {
    if (!owner.has(l.from) || !owner.has(l.to)) throw new HttpError(400, "A handoff points at a step that isn't in the chosen templates.");
    if (owner.get(l.from) === owner.get(l.to)) throw new HttpError(400, "A handoff must connect two different departments.");
    const pair = l.from + ">" + l.to;
    if (seen.has(pair)) throw new HttpError(400, "That handoff is listed twice.");
    seen.add(pair);
  }
  // Work waits on: its own steps' dependencies plus the handoffs that feed it. A loop here would lock it forever.
  const deps = steps.length ? await tx.select().from(templateStepDependencies).where(inArray(templateStepDependencies.stepId, steps.map((s) => s.id))) : [];
  const waitsOn = new Map<string, string[]>();
  for (const d of deps) waitsOn.set(d.stepId, [...(waitsOn.get(d.stepId) ?? []), d.dependsOnId]);
  for (const l of input.links) waitsOn.set(l.to, [...(waitsOn.get(l.to) ?? []), l.from]);
  const state = new Map<string, 1 | 2>();
  const loops = (k: string): boolean => {
    if (state.get(k) === 2) return false;
    if (state.get(k) === 1) return true;
    state.set(k, 1);
    const found = (waitsOn.get(k) ?? []).some(loops);
    state.set(k, 2);
    return found;
  };
  if ([...owner.keys()].some(loops)) throw new HttpError(400, "These handoffs make departments wait on each other in a circle.");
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
  const [stages, links, handoffRows] = await Promise.all([
    db.select().from(workflowStages).where(inArray(workflowStages.workflowId, ids)).orderBy(asc(workflowStages.position)),
    attached(db, ids),
    db.select().from(workflowLinks).where(inArray(workflowLinks.workflowId, ids)),
  ]);
  // A handoff is shown to people on either end of it (and to anyone who leads both), with enough detail to follow it.
  const linkTaskIds = [...new Set(handoffRows.flatMap((h) => [h.fromTaskId, h.toTaskId]))];
  const linkTasks = new Map((linkTaskIds.length ? await db.select().from(tasks).where(inArray(tasks.id, linkTaskIds)) : []).map((t) => [t.id, t]));
  const handoffsOf = (workflowId: string): WorkflowLink[] =>
    handoffRows.filter((h) => h.workflowId === workflowId).flatMap((h) => {
      const from = linkTasks.get(h.fromTaskId), to = linkTasks.get(h.toTaskId);
      if (!from || !to || !(viewer.canView(from) || viewer.canView(to))) return [];
      return [{
        id: h.id, deliverable: h.deliverable, fromTaskId: from.id, toTaskId: to.id,
        fromTitle: from.title, toTitle: to.title, fromUnitId: from.assigneeUnitId ?? from.unitId, toUnitId: to.assigneeUnitId ?? to.unitId,
        fromStatus: from.status, toStatus: to.status, fromDue: from.dueAt.toISOString(),
      }];
    });
  return rows.map((w) => ({
    id: w.id, name: w.name, description: w.description, version: w.version,
    templateName: w.templateName ?? undefined, templateVersion: w.templateVersion ?? undefined,
    createdByAdmin: w.createdByAdmin,
    parentId: w.parentId ?? undefined,
    links: handoffsOf(w.id),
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
  if (input.action === "start") return db.transaction((tx) => startFromTemplate(tx, viewer, org, input));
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

/**
 * Starts a workflow from a template. An ordinary template becomes one workflow. A combined plan becomes a master
 * workflow holding one workflow per department, with the handoffs between them wired up as dependencies.
 */
async function startFromTemplate(tx: Tx, viewer: Viewer, org: string, input: Extract<z.infer<typeof workflowInput>, { action: "start" }>) {
  const [template] = await tx.select().from(workflowTemplates)
    .where(and(eq(workflowTemplates.id, input.templateId), eq(workflowTemplates.organizationId, org)));
  if (!template || template.status !== "published") throw new HttpError(400, "Choose a published template.");

  const parts = await tx.select().from(templateParts).where(eq(templateParts.masterId, template.id)).orderBy(asc(templateParts.position));
  if (!parts.length) return { id: (await instantiate(tx, viewer, org, template, input.name, input.description, input.date)).id };

  const partTemplates = await tx.select().from(workflowTemplates).where(inArray(workflowTemplates.id, parts.map((p) => p.partId)));
  const [master] = await tx.insert(workflows)
    .values({ name: input.name, description: input.description, templateName: template.name, templateVersion: template.version, organizationId: org, createdById: viewer.id, createdByAdmin: viewer.isAdmin })
    .returning({ id: workflows.id });
  const taskOfStep = new Map<string, string>();
  for (const part of parts) {
    const t = partTemplates.find((x) => x.id === part.partId);
    if (!t) continue;
    if (t.status !== "published") throw new HttpError(400, `“${t.name}” isn't published yet, so this plan can't start.`);
    const made = await instantiate(tx, viewer, org, t, t.name, t.description, input.date, master.id);
    for (const [step, task] of made.tasks) taskOfStep.set(step, task);
  }

  const links = await tx.select().from(templateLinks).where(eq(templateLinks.masterId, template.id));
  const wired = links.flatMap((l) => {
    const from = taskOfStep.get(l.fromStepId), to = taskOfStep.get(l.toStepId);
    return from && to ? [{ deliverable: l.deliverable, from, to }] : [];
  });
  if (wired.length) {
    await tx.insert(workflowLinks).values(wired.map((w) => ({ workflowId: master.id, fromTaskId: w.from, toTaskId: w.to, deliverable: w.deliverable })));
    await tx.insert(taskDependencies).values(wired.map((w) => ({ taskId: w.to, dependsOnId: w.from }))).onConflictDoNothing();
  }
  return { id: master.id };
}

/**
 * Turns one ordinary template into a running workflow: its stages, and one task per step. The tasks are copies, so
 * editing the template afterwards never changes work that has started. Steps that wait on others stay locked until those finish.
 */
async function instantiate(tx: Tx, viewer: Viewer, org: string, template: typeof workflowTemplates.$inferSelect, name: string, description: string, date: Date, parentId?: string) {
  const steps = await tx.select().from(templateSteps).where(eq(templateSteps.templateId, template.id)).orderBy(asc(templateSteps.position));
  if (!steps.length) throw new HttpError(400, `“${template.name}” has no steps yet. Add some steps to it first.`);
  const deps = await tx.select().from(templateStepDependencies).where(inArray(templateStepDependencies.stepId, steps.map((s) => s.id)));

  // Every team in the template must be one the person starting it leads, so nobody hands work to a team they can't see.
  const teamOf = (unitId: string | null) => viewer.units.find((u) => u.id === unitId && u.parentId && !u.archived);
  for (const s of steps) {
    const team = teamOf(s.unitId);
    if (team && !viewer.managed.has(team.id)) {
      throw new HttpError(403, `This plan includes work for ${team.name}, which you don't lead. Ask an admin to start it.`);
    }
  }

  const [workflow] = await tx.insert(workflows)
    .values({ name, description, templateName: template.name, templateVersion: template.version, parentId, organizationId: org, createdById: viewer.id, createdByAdmin: viewer.isAdmin })
    .returning({ id: workflows.id });
  const stageIds: string[] = [];
  for (const [position, stageName] of template.stages.entries()) {
    const [made] = await tx.insert(workflowStages).values({ workflowId: workflow.id, position, name: stageName }).returning({ id: workflowStages.id });
    stageIds.push(made.id);
  }

  const taskIds = new Map<string, string>();
  for (const s of steps) {
    const team = teamOf(s.unitId);
    // A step whose team was removed falls to whoever started the workflow, so nothing is silently dropped.
    const unitId = team?.id ?? viewer.units.find((u) => viewer.managed.has(u.id) && u.parentId)?.id ?? viewer.units.find((u) => !u.parentId)!.id;
    const [task] = await tx.insert(tasks).values({
      title: s.title, instructions: s.instructions, unitId,
      assignmentKind: team ? "team" : "user",
      assigneeUserId: team ? null : viewer.id,
      assigneeUnitId: team ? team.id : null,
      creatorId: viewer.id, priority: s.priority,
      dueAt: new Date(date.getTime() + s.dueOffsetHours * 3600_000),
      evidencePolicy: s.evidencePolicy, requiresVerification: s.requiresVerification, critical: s.critical,
      requiresAcceptance: false, accepted: true, claimable: !!team, workflowId: workflow.id,
    }).returning({ id: tasks.id });
    taskIds.set(s.id, task.id);
    if (s.checklist.length) await tx.insert(checklistItems).values(s.checklist.map((text, position) => ({ taskId: task.id, position, text })));
    await tx.insert(taskActivity).values({ taskId: task.id, byId: viewer.id, action: "Created task", detail: `From “${template.name}”: ${name}` });
    await tx.insert(workflowStageTasks).values({ stageId: stageIds[Math.min(s.stage, stageIds.length - 1)], taskId: task.id });
  }
  const links = deps.map((d) => ({ taskId: taskIds.get(d.stepId)!, dependsOnId: taskIds.get(d.dependsOnId)! }));
  if (links.length) await tx.insert(taskDependencies).values(links);
  return { id: workflow.id, tasks: taskIds };
}
