"use client";

import {
  AlertTriangle, Ban, CheckCircle2, Circle, CircleDashed, CircleDot, Clock, Flag, Hourglass, Lock, RotateCcw, SearchCheck, ShieldAlert, ShieldCheck, ShieldQuestion, Star, UserPlus, XCircle,
} from "lucide-react";
import { Badge, type Tone } from "./ui";
import { EVENT_STATUS_LABEL, PRIORITY_LABEL, READINESS_LABEL, STATUS_LABEL, activeBlocker, coverageState, isBlocked, isOverdue, isWaiting, type CoverageState } from "@/lib/utils";
import type { EventStatus, Priority, Readiness, RsvpResponse, Task, TaskStatus } from "@/lib/types";

const S_TONE: Record<TaskStatus, Tone> = {
  not_started: "neutral", in_progress: "info", submitted: "violet", completed: "ok", returned: "warn", cancelled: "neutral", skipped: "neutral",
};
const S_ICON: Record<TaskStatus, React.ReactNode> = {
  not_started: <Circle size={12} />, in_progress: <CircleDot size={12} />, submitted: <SearchCheck size={12} />, completed: <CheckCircle2 size={12} />,
  returned: <RotateCcw size={12} />, cancelled: <XCircle size={12} />, skipped: <Ban size={12} />,
};

/** Compact status glyph for dense lists: shape + colour, never colour alone. */
export function StatusIcon({ status, size = 18 }: { status: TaskStatus; size?: number }) {
  const map: Record<TaskStatus, { icon: React.ReactNode; cls: string }> = {
    not_started: { icon: <Circle size={size} />, cls: "text-ink-3" },
    in_progress: { icon: <CircleDot size={size} />, cls: "text-info" },
    submitted: { icon: <SearchCheck size={size} />, cls: "text-violet" },
    completed: { icon: <CheckCircle2 size={size} />, cls: "text-ok" },
    returned: { icon: <RotateCcw size={size} />, cls: "text-warn" },
    cancelled: { icon: <XCircle size={size} />, cls: "text-ink-3" },
    skipped: { icon: <Ban size={size} />, cls: "text-ink-3" },
  };
  const m = map[status];
  return <span className={m.cls} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]}>{m.icon}</span>;
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={S_TONE[status]} icon={S_ICON[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** Independent flags: a task can be in progress, blocked, and overdue at once. */
export function TaskFlags({ task, all, compact }: { task: Task; all: Task[]; compact?: boolean }) {
  return (
    <>
      {isOverdue(task) && <Badge tone="danger" icon={<Clock size={12} />}>Overdue</Badge>}
      {isBlocked(task) && <Badge tone="warn" icon={<ShieldAlert size={12} />}>{compact ? "Blocked" : "Blocked"}</Badge>}
      {isWaiting(task, all) && <Badge tone="neutral" icon={<Lock size={12} />}>Waiting</Badge>}
      {task.critical && !compact && <Badge tone="gold" icon={<Star size={12} />}>Critical</Badge>}
    </>
  );
}

export function PriorityMark({ priority, showLabel = true }: { priority: Priority; showLabel?: boolean }) {
  const color = { low: "text-ink-3", medium: "text-info", high: "text-warn", urgent: "text-danger" }[priority];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${color}`} title={`${PRIORITY_LABEL[priority]} priority`}>
      <Flag size={12} fill={priority === "urgent" || priority === "high" ? "currentColor" : "none"} />
      {showLabel && PRIORITY_LABEL[priority]}
    </span>
  );
}

const R_TONE: Record<Readiness, Tone> = { ready: "ok", at_risk: "warn", not_ready: "danger", in_progress: "info" };
const R_ICON: Record<Readiness, React.ReactNode> = {
  ready: <ShieldCheck size={12} />, at_risk: <AlertTriangle size={12} />, not_ready: <ShieldAlert size={12} />, in_progress: <Hourglass size={12} />,
};
export function ReadinessBadge({ state }: { state: Readiness }) {
  return <Badge tone={R_TONE[state]} icon={R_ICON[state]}>{READINESS_LABEL[state]}</Badge>;
}

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const tone: Tone = { draft: "neutral", scheduled: "primary", in_progress: "info", completed: "ok", cancelled: "danger" }[status] as Tone;
  const icon = { draft: <CircleDashed size={12} />, scheduled: <Circle size={12} />, in_progress: <CircleDot size={12} />, completed: <CheckCircle2 size={12} />, cancelled: <XCircle size={12} /> }[status];
  return <Badge tone={tone} icon={icon}>{EVENT_STATUS_LABEL[status]}</Badge>;
}

export function RsvpBadge({ response }: { response: RsvpResponse }) {
  const map: Record<RsvpResponse, { tone: Tone; label: string; icon: React.ReactNode }> = {
    confirmed: { tone: "ok", label: "Confirmed", icon: <CheckCircle2 size={12} /> },
    declined: { tone: "danger", label: "Declined", icon: <XCircle size={12} /> },
    unsure: { tone: "warn", label: "Unsure", icon: <ShieldQuestion size={12} /> },
    unanswered: { tone: "neutral", label: "No reply yet", icon: <Hourglass size={12} /> },
  };
  const m = map[response];
  return <Badge tone={m.tone} icon={m.icon}>{m.label}</Badge>;
}

export function CoverageBadge({ c }: { c: { headcount: number; assigned: string[]; atRisk?: boolean } }) {
  const st: CoverageState = coverageState(c);
  const map: Record<CoverageState, { tone: Tone; label: string; icon: React.ReactNode }> = {
    filled: { tone: "ok", label: "Filled", icon: <CheckCircle2 size={12} /> },
    partial: { tone: "warn", label: "Partly filled", icon: <UserPlus size={12} /> },
    unfilled: { tone: "danger", label: "Unfilled", icon: <UserPlus size={12} /> },
    at_risk: { tone: "danger", label: "At risk", icon: <AlertTriangle size={12} /> },
  };
  const m = map[st];
  return <Badge tone={m.tone} icon={m.icon}>{m.label}</Badge>;
}

export { activeBlocker };
