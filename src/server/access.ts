/** Pure permission rules, kept free of I/O so they are easy to test. */
import type { Membership, Role } from "@/lib/types";

export interface UnitNode {
  id: string;
  parentId: string | null;
}

export interface TaskRef {
  unitId: string;
  creatorId: string;
  assignmentKind: "user" | "team";
  assigneeUserId: string | null;
  assigneeUnitId: string | null;
  accountableId: string | null;
}

export interface Access {
  role: Role;
  isAdmin: boolean;
  /** Units this person leads, including everything beneath them (all units for admins). */
  managed: Set<string>;
  /** Units this person belongs to directly or through a sub-unit. */
  belongs: Set<string>;
  canManage: (t: TaskRef) => boolean;
  /** May do the work: the assignee, the accountable person, or (unclaimed) a team member. */
  canWork: (t: TaskRef) => boolean;
  canView: (t: TaskRef) => boolean;
  /** May create templates and workflows: admins and team leads. */
  canAuthor: boolean;
  /** May change or delete a template or workflow of their own organization. */
  canEditPlan: (p: { createdByAdmin: boolean }) => boolean;
}

export function subtree(units: UnitNode[], rootId: string): string[] {
  return [rootId, ...units.filter((u) => u.parentId === rootId).flatMap((u) => subtree(units, u.id))];
}

export function ancestors(units: UnitNode[], unitId: string): string[] {
  const unit = units.find((u) => u.id === unitId);
  if (!unit) return [];
  return [unit.id, ...(unit.parentId ? ancestors(units, unit.parentId) : [])];
}

/** All units of the organization (root and descendants) that the given units belong to. */
export function organizationOf<T extends UnitNode>(units: T[], memberUnitIds: string[]): T[] {
  const rootId = memberUnitIds.map((id) => ancestors(units, id).at(-1)).find(Boolean);
  if (!rootId) return [];
  const ids = new Set(subtree(units, rootId));
  return units.filter((u) => ids.has(u.id));
}

const RANK: Role[] = ["admin", "dept_head", "team_lead", "worker"];

export function buildAccess(userId: string, memberships: Membership[], units: UnitNode[]): Access {
  const role = RANK.find((r) => memberships.some((m) => m.role === r)) ?? "worker";
  const isAdmin = role === "admin";
  const managed = new Set(
    isAdmin ? units.map((u) => u.id) : memberships.filter((m) => m.role !== "worker").flatMap((m) => subtree(units, m.unitId)),
  );
  // A member of a sub-team is also a member of every team above it.
  const belongs = new Set(memberships.flatMap((m) => ancestors(units, m.unitId)));

  const own = new Set(units.map((u) => u.id));
  // An admin is only an admin of their own organization: `managed` never reaches outside it.
  const canManage = (t: TaskRef) => managed.has(t.unitId);
  const canWork = (t: TaskRef) => {
    if (t.assignmentKind === "user") return t.assigneeUserId === userId;
    if (t.accountableId) return t.accountableId === userId;
    return !!t.assigneeUnitId && belongs.has(t.assigneeUnitId);
  };
  const canView = (t: TaskRef) =>
    own.has(t.unitId) &&
    (canManage(t) ||
      canWork(t) ||
      t.creatorId === userId ||
      (t.assignmentKind === "team" && !!t.assigneeUnitId && belongs.has(t.assigneeUnitId)));

  const canAuthor = isAdmin || memberships.some((m) => m.role === "team_lead");
  const canEditPlan = (p: { createdByAdmin: boolean }) => isAdmin || (canAuthor && !p.createdByAdmin);

  return { role, isAdmin, managed, belongs, canManage, canWork, canView, canAuthor, canEditPlan };
}
