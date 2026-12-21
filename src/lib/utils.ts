import type {
  ChurchEvent,
  OrgUnit,
  Readiness,
  Role,
  Task,
  TaskStatus,
  User,
  WorkflowLink,
} from "./types";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------------- time ---------------- */

const nowMs = () => Date.now();
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o });

export const fmtDate = (iso: string) => fmt({ weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
export const fmtDateLong = (iso: string) => fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
export const fmtTime = (iso: string) => fmt({ hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
export const fmtDateTime = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`;
export const fmtMonthYear = (iso: string) => fmt({ month: "long", year: "numeric" }).format(new Date(iso));

export function dayKey(iso: string) {
  return iso.slice(0, 10);
}

export function daysFromNow(iso: string) {
  const a = Date.UTC(...(dayKey(iso).split("-").map((v, i) => (i === 1 ? +v - 1 : +v)) as [number, number, number]));
  const b = Date.UTC(...(dayKey(nowIso()).split("-").map((v, i) => (i === 1 ? +v - 1 : +v)) as [number, number, number]));
  return Math.round((a - b) / 86400000);
}

export function relativeDay(iso: string) {
  const d = daysFromNow(iso);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d > 1 && d < 7) return fmt({ weekday: "long" }).format(new Date(iso));
  return fmtDate(iso);
}

export function relativeTime(iso: string) {
  const diff = nowMs() - new Date(iso).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d ago`;
  return fmtDate(iso);
}

export function dueLabel(iso: string) {
  return `${relativeDay(iso)}, ${fmtTime(iso)}`;
}

export const nowIso = () => new Date().toISOString();

/* ---------------- people & org ---------------- */

export function initials(name: string) {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function unitChildren(units: OrgUnit[], id: string) {
  return units.filter((u) => u.parentId === id);
}

/** Id of a unit plus all of its descendants. */
export function unitScope(units: OrgUnit[], id: string): string[] {
  const out = [id];
  for (const c of unitChildren(units, id)) out.push(...unitScope(units, c.id));
  return out;
}

export function unitPath(units: OrgUnit[], id: string): string {
  const names: string[] = [];
  let cur: OrgUnit | undefined = units.find((u) => u.id === id);
  while (cur && cur.parentId) {
    names.unshift(cur.name);
    cur = units.find((u) => u.id === cur!.parentId);
  }
  return names.join(" › ");
}

export function usersInUnit(users: User[], units: OrgUnit[], unitId: string) {
  const scope = unitScope(units, unitId);
  return users.filter((u) => u.memberships.some((m) => scope.includes(m.unitId)));
}

/** The user's units (direct memberships) and everything beneath them. */
export function userScope(user: User, role: Role, units: OrgUnit[]): string[] {
  const set = new Set<string>();
  for (const m of user.memberships) {
    if (role === "admin" || m.role === "admin") units.forEach((u) => set.add(u.id));
    else if (m.role === "worker") set.add(m.unitId);
    else unitScope(units, m.unitId).forEach((x) => set.add(x));
  }
  return [...set];
}

/* ---------------- tasks (derived state) ---------------- */

const DONE: TaskStatus[] = ["completed", "cancelled", "skipped"];
export const isClosed = (t: Task) => DONE.includes(t.status);

export const isOverdue = (t: Task) => !isClosed(t) && t.status !== "submitted" && new Date(t.due).getTime() < nowMs();
/** Where a handoff between departments stands: handed over, late (the sender is past due), or still waiting. */
export function handoffState(l: Pick<WorkflowLink, "fromStatus" | "fromDue">): "delivered" | "late" | "waiting" {
  if (l.fromStatus === "completed") return "delivered";
  if (l.fromStatus !== "cancelled" && l.fromStatus !== "skipped" && new Date(l.fromDue).getTime() < nowMs()) return "late";
  return "waiting";
}
export const activeBlocker = (t: Task) => t.blockers.find((b) => !b.resolvedAt);
export const isBlocked = (t: Task) => !!activeBlocker(t) && !isClosed(t);

/** A predecessor satisfies a dependency if completed (and verified when verification is required). */
export function dependencySatisfied(pred: Task | undefined) {
  if (!pred) return true;
  if (pred.status === "skipped" || pred.status === "cancelled") return true; // handled explicitly in UI
  if (pred.status !== "completed") return false;
  return true;
}

export function waitingOn(task: Task, all: Task[]): Task[] {
  return task.dependsOn.map((id) => all.find((t) => t.id === id)).filter((p): p is Task => !!p && !dependencySatisfied(p));
}

export const isWaiting = (task: Task, all: Task[]) => !isClosed(task) && waitingOn(task, all).length > 0;

export function downstream(task: Task, all: Task[]): Task[] {
  const out: Task[] = [];
  const walk = (id: string) => {
    for (const t of all) if (t.dependsOn.includes(id) && !out.includes(t)) { out.push(t); walk(t.id); }
  };
  walk(task.id);
  return out;
}

export function checklistProgress(t: Task) {
  const done = t.checklist.filter((c) => c.done).length;
  return { done, total: t.checklist.length };
}

export function canAssigneeAct(task: Task, userId: string, users: User[], units: OrgUnit[]) {
  if (task.assignment.kind === "user") return task.assignment.id === userId;
  if (task.assignment.accountableId) return task.assignment.accountableId === userId;
  const u = users.find((x) => x.id === userId);
  return !!u && usersInUnit([u], units, task.assignment.id).length > 0;
}

export function isMine(task: Task, user: User, units: OrgUnit[]) {
  if (task.assignment.kind === "user") return task.assignment.id === user.id;
  if (task.assignment.accountableId === user.id) return true;
  const scope = unitScope(units, task.assignment.id);
  return user.memberships.some((m) => scope.includes(m.unitId));
}

export function assigneeLabel(task: Task, users: User[], units: OrgUnit[]) {
  if (task.assignment.kind === "user") return users.find((u) => u.id === task.assignment.id)?.name ?? "Unassigned";
  const unit = units.find((u) => u.id === task.assignment.id)?.name ?? "Team";
  const acc = task.assignment.accountableId && users.find((u) => u.id === task.assignment.accountableId)?.name;
  return acc ? `${unit} · ${acc}` : `${unit} (unclaimed)`;
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Awaiting review",
  completed: "Completed",
  returned: "Needs revision",
  cancelled: "Cancelled",
  skipped: "Skipped",
};

export const PRIORITY_LABEL = { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" } as const;
export const PRIORITY_ORDER = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

/* ---------------- events: coverage & readiness ---------------- */

export type CoverageState = "unfilled" | "partial" | "filled" | "at_risk";

export function coverageState(c: { headcount: number; assigned: string[]; atRisk?: boolean }): CoverageState {
  if (c.assigned.length === 0) return c.atRisk ? "at_risk" : "unfilled";
  if (c.assigned.length < c.headcount) return c.atRisk ? "at_risk" : "partial";
  return "filled";
}

export interface ReadinessReason {
  severity: "critical" | "warning" | "ok";
  text: string;
  next?: string;
  taskId?: string;
  owner?: string;
}

export function eventReadiness(event: ChurchEvent, tasks: Task[], users: User[], units: OrgUnit[]): { state: Readiness; reasons: ReadinessReason[]; pct: number; critical: { done: number; total: number } } {
  const work = tasks.filter((t) => t.eventId === event.id && t.status !== "cancelled" && t.status !== "skipped");
  const critical = work.filter((t) => t.critical);
  const critOpen = critical.filter((t) => t.status !== "completed");
  const pct = work.length ? Math.round((work.filter((t) => t.status === "completed").length / work.length) * 100) : 0;
  const reasons: ReadinessReason[] = [];
  const days = daysFromNow(event.start);

  for (const t of critOpen) {
    const owner = assigneeLabel(t, users, units);
    const blocker = activeBlocker(t);
    if (blocker) reasons.push({ severity: days <= 3 ? "critical" : "warning", text: `Critical task blocked: “${t.title}”. ${blocker.reason}.`, next: blocker.waitingOn ? `Follow up with ${blocker.waitingOn}` : "Resolve the blocker", taskId: t.id, owner });
    else if (isOverdue(t)) reasons.push({ severity: "critical", text: `Critical task overdue: “${t.title}”.`, next: "Reassign or extend the deadline", taskId: t.id, owner });
    else if (t.status === "not_started" && daysFromNow(t.due) <= 2) reasons.push({ severity: "warning", text: `Critical task not started and due ${relativeDay(t.due)}: “${t.title}”.`, next: "Check that the owner has seen it", taskId: t.id, owner });
  }
  const otherOverdue = work.filter((t) => !t.critical && isOverdue(t));
  for (const t of otherOverdue) reasons.push({ severity: "warning", text: `Overdue: “${t.title}”.`, next: "Ask for an update", taskId: t.id, owner: assigneeLabel(t, users, units) });

  let gaps = 0;
  for (const c of event.coverage) {
    const st = coverageState(c);
    if (st !== "filled") {
      gaps++;
      reasons.push({ severity: st === "at_risk" || st === "unfilled" ? "critical" : "warning", text: `${c.role}: ${c.assigned.length} of ${c.headcount} assigned.`, next: "Assign someone to this role" });
    }
  }

  const hasCritical = reasons.some((r) => r.severity === "critical");
  let state: Readiness;
  const allCritDone = critOpen.length === 0;
  if (event.status === "completed" || event.status === "cancelled" || event.status === "draft") state = "in_progress";
  else if (hasCritical && days <= 3) state = "not_ready";
  else if (reasons.length) state = "at_risk";
  else if (allCritDone && gaps === 0 && work.length > 0) state = "ready";
  else state = "in_progress";
  if (state === "at_risk" && !reasons.length) state = "in_progress";
  if (hasCritical && days > 3 && state === "in_progress") state = "at_risk";
  if (reasons.length === 0) reasons.push({ severity: "ok", text: allCritDone ? "All critical tasks are complete and every role is covered." : "No issues found. Critical work is progressing." });

  return { state, reasons, pct, critical: { done: critical.length - critOpen.length, total: critical.length } };
}

export function eventsOverlap(a: ChurchEvent, b: ChurchEvent) {
  return new Date(a.start) < new Date(b.end) && new Date(b.start) < new Date(a.end);
}

export function rsvpCounts(e: ChurchEvent) {
  const c = { confirmed: 0, declined: 0, unsure: 0, unanswered: 0 };
  for (const p of e.participants) c[p.response]++;
  return c;
}

export const EVENT_STATUS_LABEL = { draft: "Draft", scheduled: "Scheduled", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled" } as const;
export const READINESS_LABEL: Record<Readiness, string> = { ready: "Ready", at_risk: "At risk", not_ready: "Not ready", in_progress: "In progress" };
export const VISIBILITY_LABEL = { church: "Church-wide", department: "Department", team: "Team", restricted: "Restricted" } as const;
