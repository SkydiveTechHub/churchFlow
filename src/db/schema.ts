import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/* All timestamps are timestamptz; the API layer converts to/from ISO strings. */
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());

/* ------------------------------------------------------------------ */
/* Enums (values mirror src/lib/types.ts)                              */
/* ------------------------------------------------------------------ */

export const roleEnum = pgEnum("role", ["admin", "dept_head", "team_lead", "worker"]);
export const userStatusEnum = pgEnum("user_status", ["active", "invited"]);
export const unitKindEnum = pgEnum("unit_kind", ["church", "department", "team", "sub-team"]);
export const taskStatusEnum = pgEnum("task_status", [
  "not_started", "in_progress", "submitted", "completed", "returned", "cancelled", "skipped",
]);
export const priorityEnum = pgEnum("priority", ["low", "medium", "high", "urgent"]);
export const evidencePolicyEnum = pgEnum("evidence_policy", ["none", "optional", "required"]);
export const evidenceKindEnum = pgEnum("evidence_kind", ["file", "link", "note"]);
export const assignmentKindEnum = pgEnum("assignment_kind", ["user", "team"]);
export const phaseEnum = pgEnum("event_phase", ["before", "during", "after"]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "scheduled", "in_progress", "completed", "cancelled"]);
export const visibilityEnum = pgEnum("visibility", ["church", "department", "team", "restricted"]);
export const rsvpEnum = pgEnum("rsvp_response", ["confirmed", "declined", "unsure", "unanswered"]);
export const handoffStatusEnum = pgEnum("handoff_status", ["pending", "ready", "received", "delayed"]);
export const templateStatusEnum = pgEnum("template_status", ["published", "draft", "retired"]);
export const notificationKindEnum = pgEnum("notification_kind", [
  "assignment", "reminder", "overdue", "submission", "review", "blocker", "unlock",
  "handoff", "event", "invitation", "coverage", "readiness", "mention",
]);

/* ------------------------------------------------------------------ */
/* People & organization                                               */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    hue: integer("hue").notNull().default(0),
    status: userStatusEnum("status").notNull().default("invited"),
    // Profile of a Supabase Auth user: id is the Supabase user id (auth.users.id)
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`),
    check("users_hue_range", sql`${t.hue} between 0 and 360`),
  ],
);

export const orgUnits = pgTable(
  "org_units",
  {
    id: id(),
    name: text("name").notNull(),
    parentId: text("parent_id").references((): AnyPgColumn => orgUnits.id, { onDelete: "restrict" }),
    leaderId: text("leader_id").references(() => users.id, { onDelete: "set null" }),
    kind: unitKindEnum("kind").notNull(),
    archived: boolean("archived").notNull().default(false),
    /** The church this unit belongs to (the root unit points at itself): the tenant boundary. */
    organizationId: text("organization_id").notNull().references((): AnyPgColumn => orgUnits.id, { onDelete: "restrict" }),
  },
  (t) => [
    index("org_units_org_idx").on(t.organizationId),
    index("org_units_parent_idx").on(t.parentId),
    index("org_units_leader_idx").on(t.leaderId),
    // exactly the church is the root; every other unit must have a parent
    check("org_units_root_is_church", sql`(${t.parentId} is null) = (${t.kind} = 'church')`),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    unitId: text("unit_id").notNull().references(() => orgUnits.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.unitId] }), index("memberships_unit_idx").on(t.unitId)],
);

/* ------------------------------------------------------------------ */
/* Templates, events, workflows                                        */
/* ------------------------------------------------------------------ */

export const workflowTemplates = pgTable(
  "workflow_templates",
  {
    id: id(),
    organizationId: text("organization_id").notNull().references(() => orgUnits.id, { onDelete: "cascade" }),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    /** Fixed at creation: team leads can never change what an admin made. */
    createdByAdmin: boolean("created_by_admin").notNull(),
    stages: text("stages").array().notNull().default(sql`'{}'::text[]`),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    version: integer("version").notNull().default(1),
    status: templateStatusEnum("status").notNull().default("draft"),
    taskCount: integer("task_count").notNull().default(0),
    departments: text("departments").array().notNull().default(sql`'{}'::text[]`),
    phases: phaseEnum("phases").array().notNull().default(sql`'{}'::event_phase[]`),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("workflow_templates_org_name_uq").on(t.organizationId, sql`lower(${t.name})`)],
);

/** One piece of work a template creates when a workflow is started from it. */
export const templateSteps = pgTable(
  "template_steps",
  {
    id: id(),
    templateId: text("template_id").notNull().references(() => workflowTemplates.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    /** Index into workflow_templates.stages. */
    stage: integer("stage").notNull().default(0),
    title: text("title").notNull(),
    instructions: text("instructions").notNull().default(""),
    /** The team that does it. Null if that team was later removed: the person starting the workflow does it instead. */
    unitId: text("unit_id").references(() => orgUnits.id, { onDelete: "set null" }),
    /** Hours from the workflow's date: negative is before it (-48 = two days before), positive after. */
    dueOffsetHours: integer("due_offset_hours").notNull().default(0),
    priority: priorityEnum("priority").notNull().default("medium"),
    evidencePolicy: evidencePolicyEnum("evidence_policy").notNull().default("none"),
    requiresVerification: boolean("requires_verification").notNull().default(false),
    critical: boolean("critical").notNull().default(false),
    checklist: text("checklist").array().notNull().default(sql`'{}'::text[]`),
  },
  (t) => [index("template_steps_template_idx").on(t.templateId)],
);

export const templateStepDependencies = pgTable(
  "template_step_dependencies",
  {
    stepId: text("step_id").notNull().references(() => templateSteps.id, { onDelete: "cascade" }),
    dependsOnId: text("depends_on_id").notNull().references(() => templateSteps.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.stepId, t.dependsOnId] }),
    index("template_step_deps_dep_idx").on(t.dependsOnId),
    check("template_step_deps_not_self", sql`${t.stepId} <> ${t.dependsOnId}`),
  ],
);

/** A combined plan (e.g. "Sunday service") is made of other templates, one per department. */
export const templateParts = pgTable(
  "template_parts",
  {
    masterId: text("master_id").notNull().references(() => workflowTemplates.id, { onDelete: "cascade" }),
    partId: text("part_id").notNull().references(() => workflowTemplates.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (t) => [primaryKey({ columns: [t.masterId, t.partId] }), check("template_parts_not_self", sql`${t.masterId} <> ${t.partId}`)],
);

/** "This step in one department hands something to that step in another." */
export const templateLinks = pgTable(
  "template_links",
  {
    id: id(),
    masterId: text("master_id").notNull().references(() => workflowTemplates.id, { onDelete: "cascade" }),
    fromStepId: text("from_step_id").notNull().references(() => templateSteps.id, { onDelete: "cascade" }),
    toStepId: text("to_step_id").notNull().references(() => templateSteps.id, { onDelete: "cascade" }),
    deliverable: text("deliverable").notNull(),
  },
  (t) => [index("template_links_master_idx").on(t.masterId), unique("template_links_pair_uq").on(t.fromStepId, t.toStepId)],
);

export const events = pgTable(
  "events",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    type: text("type").notNull(),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    venue: text("venue").notNull().default(""),
    organizerId: text("organizer_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: eventStatusEnum("status").notNull().default("draft"),
    visibility: visibilityEnum("visibility").notNull().default("church"),
    templateName: text("template_name"),
    responseDeadline: ts("response_deadline"),
    responsesClosed: boolean("responses_closed").notNull().default(false),
    conflicts: text("conflicts").array().notNull().default(sql`'{}'::text[]`),
    /** Snapshot of template-generated work awaiting scheduling (PlannedWork[]). */
    pendingWork: jsonb("pending_work"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("events_starts_idx").on(t.startsAt),
    index("events_organizer_idx").on(t.organizerId),
    check("events_end_after_start", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const eventInvitedUnits = pgTable(
  "event_invited_units",
  {
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    unitId: text("unit_id").notNull().references(() => orgUnits.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.unitId] }), index("event_invited_units_unit_idx").on(t.unitId)],
);

export const eventParticipants = pgTable(
  "event_participants",
  {
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    response: rsvpEnum("response").notNull().default("unanswered"),
    via: text("via").array().notNull().default(sql`'{}'::text[]`),
    reason: text("reason"),
    respondedAt: ts("responded_at"),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] }), index("event_participants_user_idx").on(t.userId)],
);

export const rsvpHistory = pgTable(
  "rsvp_history",
  {
    id: id(),
    eventId: text("event_id").notNull(),
    userId: text("user_id").notNull(),
    at: ts("at").notNull().defaultNow(),
    response: rsvpEnum("response").notNull(),
    reason: text("reason"),
  },
  (t) => [index("rsvp_history_participant_idx").on(t.eventId, t.userId, t.at)],
);

export const coverageRequirements = pgTable(
  "coverage_requirements",
  {
    id: id(),
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    headcount: integer("headcount").notNull(),
    atRisk: boolean("at_risk").notNull().default(false),
    unitId: text("unit_id").references(() => orgUnits.id, { onDelete: "set null" }),
  },
  (t) => [index("coverage_event_idx").on(t.eventId), check("coverage_headcount_pos", sql`${t.headcount} > 0`)],
);

export const coverageAssignments = pgTable(
  "coverage_assignments",
  {
    coverageId: text("coverage_id").notNull().references(() => coverageRequirements.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.coverageId, t.userId] }), index("coverage_assignments_user_idx").on(t.userId)],
);

export const eventChanges = pgTable(
  "event_changes",
  {
    id: id(),
    eventId: text("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    at: ts("at").notNull().defaultNow(),
    byId: text("by_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    summary: text("summary").notNull(),
    fields: jsonb("fields"), // { label, from, to }[]
    impacts: text("impacts").array().notNull().default(sql`'{}'::text[]`),
  },
  (t) => [index("event_changes_event_idx").on(t.eventId, t.at)],
);

export const workflows = pgTable(
  "workflows",
  {
    id: id(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    eventId: text("event_id").references(() => events.id, { onDelete: "set null" }),
    templateName: text("template_name"),
    templateVersion: integer("template_version"),
    /** Set on a department's workflow: the master workflow (e.g. "Sunday service") it is part of. */
    parentId: text("parent_id").references((): AnyPgColumn => workflows.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").notNull().references(() => orgUnits.id, { onDelete: "cascade" }),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdByAdmin: boolean("created_by_admin").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [index("workflows_event_idx").on(t.eventId), index("workflows_org_idx").on(t.organizationId)],
);

/** A handoff between two departments in a master workflow. The dependency itself is a row in task_dependencies. */
export const workflowLinks = pgTable(
  "workflow_links",
  {
    id: id(),
    workflowId: text("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
    fromTaskId: text("from_task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    toTaskId: text("to_task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    deliverable: text("deliverable").notNull(),
  },
  (t) => [index("workflow_links_workflow_idx").on(t.workflowId), index("workflow_links_to_idx").on(t.toTaskId)],
);

export const workflowStages = pgTable(
  "workflow_stages",
  {
    id: id(),
    workflowId: text("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
  },
  (t) => [unique("workflow_stages_pos_uq").on(t.workflowId, t.position)],
);

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

export const tasks = pgTable(
  "tasks",
  {
    id: id(),
    title: text("title").notNull(),
    instructions: text("instructions").notNull().default(""),
    unitId: text("unit_id").notNull().references(() => orgUnits.id, { onDelete: "restrict" }),
    assignmentKind: assignmentKindEnum("assignment_kind").notNull(),
    assigneeUserId: text("assignee_user_id").references(() => users.id, { onDelete: "restrict" }),
    assigneeUnitId: text("assignee_unit_id").references(() => orgUnits.id, { onDelete: "restrict" }),
    accountableId: text("accountable_id").references(() => users.id, { onDelete: "restrict" }),
    creatorId: text("creator_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    priority: priorityEnum("priority").notNull().default("medium"),
    status: taskStatusEnum("status").notNull().default("not_started"),
    startsAt: ts("starts_at"),
    dueAt: ts("due_at").notNull(),
    durationMin: integer("duration_min"),
    evidencePolicy: evidencePolicyEnum("evidence_policy").notNull().default("none"),
    requiresVerification: boolean("requires_verification").notNull().default(false),
    requiresAcceptance: boolean("requires_acceptance").notNull().default(false),
    accepted: boolean("accepted").notNull().default(true),
    claimable: boolean("claimable").notNull().default(false),
    critical: boolean("critical").notNull().default(false),
    eventId: text("event_id").references(() => events.id, { onDelete: "set null" }),
    phase: phaseEnum("phase"),
    workflowId: text("workflow_id").references(() => workflows.id, { onDelete: "set null" }),
    reviewFeedback: text("review_feedback"),
    completedAt: ts("completed_at"),
    verifiedBy: text("verified_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("tasks_assignee_user_idx").on(t.assigneeUserId),
    index("tasks_assignee_unit_idx").on(t.assigneeUnitId),
    index("tasks_unit_idx").on(t.unitId),
    index("tasks_event_idx").on(t.eventId),
    index("tasks_workflow_idx").on(t.workflowId),
    index("tasks_status_due_idx").on(t.status, t.dueAt),
    check(
      "tasks_assignment_shape",
      sql`(${t.assignmentKind} = 'user' and ${t.assigneeUserId} is not null and ${t.assigneeUnitId} is null)
       or (${t.assignmentKind} = 'team' and ${t.assigneeUnitId} is not null and ${t.assigneeUserId} is null)`,
    ),
    check("tasks_completed_has_timestamp", sql`${t.status} <> 'completed' or ${t.completedAt} is not null`),
    check("tasks_duration_pos", sql`${t.durationMin} is null or ${t.durationMin} > 0`),
  ],
);

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    dependsOnId: text("depends_on_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.dependsOnId] }),
    index("task_dependencies_dep_idx").on(t.dependsOnId),
    check("task_dependencies_not_self", sql`${t.taskId} <> ${t.dependsOnId}`),
  ],
);

export const checklistItems = pgTable(
  "checklist_items",
  {
    id: id(),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
  },
  (t) => [index("checklist_task_idx").on(t.taskId, t.position)],
);

export const taskEvidence = pgTable(
  "task_evidence",
  {
    id: id(),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    kind: evidenceKindEnum("kind").notNull(),
    label: text("label").notNull(),
    value: text("value").notNull(), // filename / storage key, url, or note text
    byId: text("by_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("task_evidence_task_idx").on(t.taskId)],
);

export const taskBlockers = pgTable(
  "task_blockers",
  {
    id: id(),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    waitingOn: text("waiting_on"),
    since: ts("since").notNull().defaultNow(),
    resolvedAt: ts("resolved_at"),
    resolution: text("resolution"),
    byId: text("by_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  },
  (t) => [
    index("task_blockers_task_idx").on(t.taskId),
    // at most one open blocker per task
    uniqueIndex("task_blockers_one_open_uq").on(t.taskId).where(sql`${t.resolvedAt} is null`),
  ],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: id(),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    byId: text("by_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    at: ts("at").notNull().defaultNow(),
    text: text("text").notNull(),
  },
  (t) => [index("task_comments_task_idx").on(t.taskId, t.at)],
);

/** Append-only audit trail. */
export const taskActivity = pgTable(
  "task_activity",
  {
    id: id(),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    byId: text("by_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    at: ts("at").notNull().defaultNow(),
    action: text("action").notNull(),
    detail: text("detail"),
  },
  (t) => [index("task_activity_task_idx").on(t.taskId, t.at)],
);

export const workflowStageTasks = pgTable(
  "workflow_stage_tasks",
  {
    stageId: text("stage_id").notNull().references(() => workflowStages.id, { onDelete: "cascade" }),
    taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.stageId, t.taskId] }), index("workflow_stage_tasks_task_idx").on(t.taskId)],
);

export const handoffs = pgTable(
  "handoffs",
  {
    id: id(),
    workflowId: text("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
    deliverable: text("deliverable").notNull(),
    fromTaskId: text("from_task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    toTaskId: text("to_task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    fromUserId: text("from_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    toUserId: text("to_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: handoffStatusEnum("status").notNull().default("pending"),
    dueAt: ts("due_at").notNull(),
    link: text("link"),
  },
  (t) => [
    index("handoffs_workflow_idx").on(t.workflowId),
    index("handoffs_from_task_idx").on(t.fromTaskId),
    index("handoffs_to_task_idx").on(t.toTaskId),
    index("handoffs_to_user_idx").on(t.toUserId),
  ],
);

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

/**
 * A notification targets one user (forUserId), everyone holding one of forRoles, or - when both are
 * null - the whole church.
 * Read state is per user (notification_reads) so a role broadcast is not read for everyone at once.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    kind: notificationKindEnum("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    at: ts("at").notNull().defaultNow(),
    href: text("href").notNull(),
    forUserId: text("for_user_id").references(() => users.id, { onDelete: "cascade" }),
    forRoles: roleEnum("for_roles").array(),
  },
  (t) => [index("notifications_user_idx").on(t.forUserId, t.at)],
);

export const notificationReads = pgTable(
  "notification_reads",
  {
    notificationId: text("notification_id").notNull().references(() => notifications.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    readAt: ts("read_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.notificationId, t.userId] })],
);

/**
 * One browser's Web Push subscription. It belongs to the login session that created it, so signing
 * out (or revoking the session) stops alerts to that device.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("push_subscriptions_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Invitations                                                         */
/* ------------------------------------------------------------------ */

/** Invite link; only a hash of the token is stored. Single-use unless `reusable`. No email = anyone holding it. */
export const invitations = pgTable(
  "invitations",
  {
    id: id(),
    tokenHash: text("token_hash").notNull().unique(),
    email: text("email"),
    reusable: boolean("reusable").notNull().default(false),
    unitId: text("unit_id").notNull().references(() => orgUnits.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull(),
    invitedById: text("invited_by_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    acceptedAt: ts("accepted_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("invitations_unit_idx").on(t.unitId),
    index("invitations_invited_by_idx").on(t.invitedById),
    check("invitations_reusable_is_open_worker", sql`not ${t.reusable} or (${t.email} is null and ${t.role} = 'worker')`),
  ],
);
