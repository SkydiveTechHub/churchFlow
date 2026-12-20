"use client";

import { CalendarDays, CheckSquare, Lock, MessageSquare, Paperclip, ShieldAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { PriorityMark, StatusBadge, StatusIcon, TaskFlags } from "../status";
import { Avatar } from "../ui";
import { activeBlocker, assigneeLabel, checklistProgress, cn, dueLabel, isBlocked, isOverdue, isWaiting, waitingOn } from "@/lib/utils";
import type { Task } from "@/lib/types";

function useTaskMeta(task: Task) {
  const { tasks, users, units } = useStore();
  const assignee = task.assignment.kind === "user" ? users.find((u) => u.id === task.assignment.id) : users.find((u) => u.id === task.assignment.accountableId);
  return { tasks, users, units, assignee, overdue: isOverdue(task), blocked: isBlocked(task), waiting: isWaiting(task, tasks), cp: checklistProgress(task), blocker: activeBlocker(task) };
}

/** A task as a card: used on boards and on the home screens. */
export function TaskCard({ task, onOpen, showAssignee }: { task: Task; onOpen: (id: string) => void; showAssignee?: boolean }) {
  const { tasks, users, units, assignee, overdue, blocked, waiting, cp, blocker } = useTaskMeta(task);
  return (
    <button
      onClick={() => onOpen(task.id)}
      className={cn(
        "lift group relative w-full rounded-xl border bg-surface p-3.5 text-left shadow-card",
        overdue ? "border-danger/30" : blocked ? "border-warn/30" : "border-line",
        waiting && "bg-surface-2",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 shrink-0"><StatusIcon status={task.status} /></span>
        <h3 className={cn("min-w-0 flex-1 text-sm font-semibold leading-snug", task.status === "completed" && "text-ink-3 line-through decoration-ink-3/40")}>{task.title}</h3>
        <PriorityMark priority={task.priority} showLabel={false} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[26px]">
        <TaskFlags task={task} all={tasks} compact />
        {!task.accepted && task.requiresAcceptance && <span className="rounded-md bg-gold-50 px-1.5 py-0.5 text-xs font-medium text-gold">Needs your OK</span>}
        {task.assignment.kind === "team" && !task.assignment.accountableId && <span className="rounded-md bg-info-50 px-1.5 py-0.5 text-xs font-medium text-info">Up for grabs</span>}
      </div>

      {blocker && !task.completedAt && (
        <p className="mt-2 ml-[26px] flex items-start gap-1.5 rounded-lg bg-warn-50 px-2.5 py-1.5 text-[13px] text-warn"><ShieldAlert size={14} className="mt-0.5 shrink-0" /><span>{blocker.reason}</span></p>
      )}
      {waiting && !blocker && (
        <p className="mt-2 ml-[26px] flex items-start gap-1.5 text-[13px] text-ink-2"><Lock size={13} className="mt-0.5 shrink-0" /><span>Waiting on “{waitingOn(task, tasks)[0].title}”</span></p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 pl-[26px] text-[13px] text-ink-2">
        <span className={cn("inline-flex items-center gap-1.5", overdue && "font-medium text-danger")}><CalendarDays size={13} />{dueLabel(task.due)}</span>
        {cp.total > 0 && (
          <span className="inline-flex items-center gap-1.5"><CheckSquare size={13} />{cp.done}/{cp.total}
            <span aria-hidden className="h-1 w-10 overflow-hidden rounded-full bg-black/[0.08]"><span className="block h-full rounded-full bg-primary" style={{ width: `${(cp.done / cp.total) * 100}%` }} /></span>
          </span>
        )}
        {task.evidencePolicy === "required" && <span className="inline-flex items-center gap-1.5"><Paperclip size={13} />{task.evidence.length ? task.evidence.length : "Needed"}</span>}
        {task.comments.length > 0 && <span className="inline-flex items-center gap-1.5"><MessageSquare size={13} />{task.comments.length}</span>}
        {showAssignee && (
          <span className="ml-auto inline-flex items-center gap-1.5">
            {assignee && <Avatar user={assignee} size={20} />}
            <span className="max-w-[140px] truncate">{assigneeLabel(task, users, units)}</span>
          </span>
        )}
      </div>
    </button>
  );
}

/** A task as a dense table-style row: the main list view. */
export function TaskRow({ task, onOpen, showAssignee }: { task: Task; onOpen: (id: string) => void; showAssignee?: boolean }) {
  const { tasks, users, units, assignee, overdue, waiting, cp } = useTaskMeta(task);
  return (
    <button onClick={() => onOpen(task.id)} className={cn("group flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2", waiting && "bg-surface-2/60")}>
      <StatusIcon status={task.status} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-sm font-medium", task.status === "completed" && "text-ink-3 line-through decoration-ink-3/40")}>{task.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
          <TaskFlags task={task} all={tasks} compact />
          {task.assignment.kind === "team" && !task.assignment.accountableId && <span className="rounded-md bg-info-50 px-1.5 text-info">Up for grabs</span>}
          {!task.accepted && task.requiresAcceptance && <span className="rounded-md bg-gold-50 px-1.5 text-gold">Needs your OK</span>}
          {cp.total > 0 && <span className="inline-flex items-center gap-1"><CheckSquare size={11} />{cp.done}/{cp.total}</span>}
          {task.comments.length > 0 && <span className="inline-flex items-center gap-1"><MessageSquare size={11} />{task.comments.length}</span>}
          <span className="sm:hidden">{showAssignee && assignee ? `${assignee.name.split(" ")[0]} · ` : ""}{dueLabel(task.due)}</span>
        </span>
      </span>
      {showAssignee && (
        <span className="hidden w-40 shrink-0 items-center gap-2 text-[13px] text-ink-2 md:inline-flex">
          {assignee && <Avatar user={assignee} size={22} />}
          <span className="truncate">{assigneeLabel(task, users, units)}</span>
        </span>
      )}
      <span className="hidden w-20 shrink-0 sm:block"><PriorityMark priority={task.priority} /></span>
      <span className={cn("hidden w-28 shrink-0 text-right text-[13px] sm:block", overdue ? "font-medium text-danger" : "text-ink-2")}>{dueLabel(task.due)}</span>
    </button>
  );
}

export { StatusBadge };
