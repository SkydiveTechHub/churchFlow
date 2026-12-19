export type Role = "admin" | "dept_head" | "team_lead" | "worker";

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  dept_head: "Department Head",
  team_lead: "Team Lead",
  worker: "Worker / Volunteer",
};

export interface Membership {
  unitId: string;
  role: Role;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  hue: number; // avatar hue
  memberships: Membership[];
  status: "active" | "invited";
}

export interface OrgUnit {
  id: string;
  name: string;
  parentId: string | null;
  leaderId?: string;
  kind: "church" | "department" | "team" | "sub-team";
  archived?: boolean;
}

export type TaskStatus =
  | "not_started"
  | "in_progress"
  | "submitted"
  | "completed"
  | "returned"
  | "cancelled"
  | "skipped";

export type Priority = "low" | "medium" | "high" | "urgent";
export type EvidencePolicy = "none" | "optional" | "required";

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Evidence {
  id: string;
  kind: "file" | "link" | "note";
  label: string;
  value: string; // filename, url or note text
  by: string;
  at: string;
}

export interface Blocker {
  id: string;
  reason: string;
  waitingOn?: string;
  since: string;
  resolvedAt?: string;
  resolution?: string;
  by: string;
}

export interface Comment {
  id: string;
  by: string;
  at: string;
  text: string;
}

export interface ActivityRecord {
  id: string;
  by: string;
  at: string;
  action: string;
  detail?: string;
}

export interface Assignment {
  kind: "user" | "team";
  id: string; // user id or unit id
  accountableId?: string; // person accountable for a team task
}

export interface Task {
  id: string;
  title: string;
  instructions: string;
  unitId: string;
  assignment: Assignment;
  creatorId: string;
  priority: Priority;
  status: TaskStatus;
  start?: string;
  due: string;
  durationMin?: number;
  dependsOn: string[];
  checklist: ChecklistItem[];
  evidencePolicy: EvidencePolicy;
  requiresVerification: boolean;
  requiresAcceptance: boolean;
  accepted: boolean;
  claimable?: boolean;
  critical?: boolean;
  evidence: Evidence[];
  blockers: Blocker[];
  comments: Comment[];
  activity: ActivityRecord[];
  eventId?: string;
  phase?: EventPhase;
  workflowId?: string;
  reviewFeedback?: string;
  completedAt?: string;
  verifiedBy?: string;
  /** Set by the server: what the signed-in user may do with this task. */
  can?: { work: boolean; manage: boolean };
}

export type EventPhase = "before" | "during" | "after";
export type EventStatus = "draft" | "scheduled" | "in_progress" | "completed" | "cancelled";
export type Visibility = "church" | "department" | "team" | "restricted";
export type RsvpResponse = "confirmed" | "declined" | "unsure" | "unanswered";

export interface Participant {
  userId: string;
  response: RsvpResponse;
  via: string[]; // unit names / "Individual"
  reason?: string;
  respondedAt?: string;
  history: { at: string; response: RsvpResponse; reason?: string }[];
}

export interface CoverageRequirement {
  id: string;
  role: string;
  headcount: number;
  assigned: string[]; // user ids
  atRisk?: boolean;
  unitId?: string;
}

export interface EventChange {
  id: string;
  at: string;
  by: string;
  summary: string;
  fields?: { label: string; from: string; to: string }[];
  impacts?: string[];
}

export interface ChurchEvent {
  id: string;
  name: string;
  description: string;
  type: string;
  start: string;
  end: string;
  venue: string;
  organizerId: string;
  status: EventStatus;
  visibility: Visibility;
  templateName?: string;
  responseDeadline?: string;
  responsesClosed: boolean;
  invitedUnits: string[];
  participants: Participant[];
  coverage: CoverageRequirement[];
  changes: EventChange[];
  conflicts?: string[];
  /** Snapshot of template-generated work, waiting for the event to be scheduled. Generated once. */
  pendingWork?: PlannedWork[];
}

export interface PlannedWork {
  title: string;
  phase: EventPhase;
  unitId: string;
  /** hours relative to event start (negative = before) */
  dueOffsetHours: number;
  critical?: boolean;
}

export interface Handoff {
  id: string;
  deliverable: string;
  fromTaskId: string;
  toTaskId: string;
  fromUserId: string;
  toUserId: string;
  status: "pending" | "ready" | "received" | "delayed";
  due: string;
  link?: string;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  eventId?: string;
  templateName?: string;
  templateVersion?: number;
  stages: { name: string; taskIds: string[] }[];
  handoffs: Handoff[];
  version: number;
  createdByAdmin: boolean;
  /** Set by the server. */
  canEdit: boolean;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  version: number;
  status: "published" | "draft" | "retired";
  stages: string[];
  updatedAt: string;
  createdByAdmin: boolean;
  /** Set by the server. */
  canEdit: boolean;
}

export type NotificationKind =
  | "assignment"
  | "reminder"
  | "overdue"
  | "submission"
  | "review"
  | "blocker"
  | "unlock"
  | "handoff"
  | "event"
  | "invitation"
  | "coverage"
  | "readiness"
  | "mention";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
  forRoles?: Role[];
  forUserId?: string;
}

export type Readiness = "ready" | "at_risk" | "not_ready" | "in_progress";
