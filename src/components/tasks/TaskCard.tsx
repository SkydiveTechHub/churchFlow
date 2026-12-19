"use client";

import { CalendarDays, CheckSquare, Link2, Lock, MessageSquare, Paperclip, ShieldAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { PriorityMark, StatusBadge, TaskFlags } from "../status";
import { Avatar } from "../ui";
import { activeBlocker, assigneeLabel, checklistProgress, cn, dueLabel, isBlocked, isOverdue, isWaiting, waitingOn } from "@/lib/utils";
import type { Task } from "@/lib/types";

export function TaskCard({ task, onOpen, showAssignee }: { task: Task; onOpen: (id: string) => void; showAssignee?: boolean }) {
  const { tasks, users, units, events } = useStore();
  const overdue = isOverdue(task);
  const blocked = isBlocked(task);
  const waiting = isWaiting(task, tasks);
  const cp = checklistProgress(task);
  const ev = task.eventId ? events.find((e) => e.id === task.eventId) : undefined;
  const assignee = task.assignment.kind === "user" ? users.find((u) => u.id === task.assignment.id) : users.find((u) => u.id === task.assignment.accountableId);
  const blocker = activeBlocker(task);

  return (
    <button
      onClick={() => onOpen(task.id)}
      className={cn(
        "lift group relative w-full overflow-hidden rounded-2xl border bg-surface p-4 pl-5 text-left shadow-card hover:border-primary/40",
        overdue ? "border-danger/30" : blocked ? "border-warn/30" : "border-line",
        waiting && "bg-surface-2",
      )}
    >
      {/* left status rail: colour AND shape/label elsewhere, never colour alone */}
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1.5", overdue ? "bg-danger" : blocked ? "bg-warn" : task.status === "completed" ? "bg-ok" : task.critical ? "bg-gold" : task.status === "in_progress" ? "bg-info/60" : "bg-line")} />
      <div className="flex items-start justify-between gap-3">
        <h3 className={cn("text-[15px] font-semibold leading-snug", task.status === "completed" && "text-ink-3 line-through decoration-ink-3/40")}>{task.title}</h3>
        <PriorityMark priority={task.priority} showLabel={false} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={task.status} />
        <TaskFlags task={task} all={tasks} compact />
        {!task.accepted && task.requiresAcceptance && <span className="rounded-full bg-gold-50 px-2 py-0.5 text-xs font-medium text-gold">Needs your OK</span>}
        {task.assignment.kind === "team" && !task.assignment.accountableId && <span className="rounded-full bg-info-50 px-2 py-0.5 text-xs font-medium text-info">Up for grabs</span>}
      </div>

      {blocker && !task.completedAt && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-warn-50 px-2.5 py-1.5 text-[13px] text-warn"><ShieldAlert size={14} className="mt-0.5 shrink-0" /><span>{blocker.reason}</span></p>
      )}
      {waiting && !blocker && (
        <p className="mt-2 flex items-start gap-1.5 text-[13px] text-ink-2"><Lock size={13} className="mt-0.5 shrink-0" /><span>Waiting on “{waitingOn(task, tasks)[0].title}”</span></p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-2">
        <span className={cn("inline-flex items-center gap-1.5", overdue && "font-medium text-danger")}><CalendarDays size={14} />{dueLabel(task.due)}</span>
        {cp.total > 0 && (
          <span className="inline-flex items-center gap-2"><CheckSquare size={14} />{cp.done}/{cp.total}
            <span aria-hidden className="h-1.5 w-12 overflow-hidden rounded-full bg-black/[0.08]"><span className="block h-full rounded-full bg-primary" style={{ width: `${(cp.done / cp.total) * 100}%` }} /></span>
          </span>
        )}
        {task.evidencePolicy === "required" && <span className="inline-flex items-center gap-1.5"><Paperclip size={14} />{task.evidence.length ? `${task.evidence.length} added` : "Evidence needed"}</span>}
        {task.comments.length > 0 && <span className="inline-flex items-center gap-1.5"><MessageSquare size={14} />{task.comments.length}</span>}
        {ev && <span className="inline-flex items-center gap-1.5 text-primary"><Link2 size={14} />{ev.name}</span>}
        {showAssignee && (
          <span className="ml-auto inline-flex items-center gap-1.5">
            {assignee && <Avatar user={assignee} size={20} />}
            <span className="max-w-[160px] truncate">{assigneeLabel(task, users, units)}</span>
          </span>
        )}
      </div>
    </button>
  );
}
