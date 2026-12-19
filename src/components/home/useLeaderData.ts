"use client";

import { useStore } from "@/lib/store";
import { isBlocked, isClosed, isMine, isOverdue, unitScope, userScope } from "@/lib/utils";
import type { Task } from "@/lib/types";

/** Everything the leader homes need, scoped to the signed-in leader's area. */
export function useLeaderData() {
  const { role, me, tasks, units, users, workflows } = useStore();
  const scope = userScope(me, role, units);
  const scoped = tasks.filter((t: Task) => scope.includes(t.unitId));
  const open = scoped.filter((t) => !isClosed(t));
  const overdue = open.filter(isOverdue);
  const blocked = open.filter(isBlocked);
  const review = open.filter((t) => t.status === "submitted");
  const unclaimed = open.filter((t) => t.assignment.kind === "team" && !t.assignment.accountableId);
  const completed = scoped.filter((t) => t.status === "completed");
  const donePct = scoped.length ? (completed.length / scoped.length) * 100 : 0;

  const rootUnit = role === "admin" ? units.find((u) => !u.parentId)!.id : (me.memberships.find((m) => m.role !== "worker") ?? me.memberships[0]).unitId;
  const rootName = units.find((u) => u.id === rootUnit)?.name ?? "";

  const critOpen = tasks.filter((t) => t.critical && !isClosed(t) && (isOverdue(t) || isBlocked(t)));

  const attention = [
    ...overdue.map((t) => ({ t, why: "Overdue", tone: "danger" as const })),
    ...blocked.filter((t) => !overdue.includes(t)).map((t) => ({ t, why: "Blocked", tone: "warn" as const })),
    ...review.map((t) => ({ t, why: "Review", tone: "violet" as const })),
    ...unclaimed.map((t) => ({ t, why: "Unclaimed", tone: "info" as const })),
  ].filter((x, i, arr) => arr.findIndex((y) => y.t.id === x.t.id && y.why === x.why) === i);

  const rows = units
    .filter((u) => u.parentId === rootUnit && !u.archived)
    .map((u) => {
      const ids = unitScope(units, u.id);
      const list = tasks.filter((t) => ids.includes(t.unitId));
      const done = list.filter((t) => t.status === "completed").length;
      return { u, total: list.length, done, overdue: list.filter(isOverdue).length, blocked: list.filter(isBlocked).length };
    })
    .filter((r) => r.total > 0);

  const wfs = workflows.map((w) => {
    const ts = w.stages.flatMap((s) => s.taskIds).map((id) => tasks.find((t) => t.id === id)!).filter(Boolean);
    return { w, done: ts.filter((t) => t.status === "completed").length, total: ts.length, delayed: w.handoffs.filter((h) => h.status === "delayed").length };
  });

  const workload = users
    .filter((u) => u.status === "active")
    .map((u) => ({ u, n: tasks.filter((t) => !isClosed(t) && isMine(t, u, units) && scope.includes(t.unitId)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  const maxLoad = Math.max(1, ...workload.map((w) => w.n));

  return { role, me, users, scope, scoped, open, overdue, blocked, review, unclaimed, completed, donePct, rootUnit, rootName, critOpen, attention, rows, wfs, workload, maxLoad };
}
