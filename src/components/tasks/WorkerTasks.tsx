"use client";

import { useState } from "react";
import { ArrowRight, CalendarClock, CheckCircle2, Hourglass, ListChecks, PartyPopper, Search, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate } from "../shell/AppShell";
import { Button, EmptyState, Segmented, TextInput } from "../ui";
import { TaskCard } from "./TaskCard";
import { PriorityMark, StatusBadge } from "../status";
import { Ring } from "../home/parts";
import { PRIORITY_ORDER, cn, daysFromNow, dueLabel, isBlocked, isClosed, isMine, isOverdue, isWaiting } from "@/lib/utils";
import type { Task } from "@/lib/types";

type Tab = "todo" | "waiting" | "done";

export function WorkerTasks() {
  const { me, tasks, units } = useStore();
  const { openDetail } = useQuickCreate();
  const [tab, setTab] = useState<Tab>("todo");
  const [q, setQ] = useState("");

  const all = tasks.filter((t) => isMine(t, me, units) && t.status !== "cancelled" && t.status !== "skipped");
  const open = all.filter((t) => !isClosed(t));
  const claimable = open.filter((t) => t.assignment.kind === "team" && !t.assignment.accountableId);
  const isHeld = (t: Task) => t.status === "submitted" || isWaiting(t, tasks) || isBlocked(t);
  const todo = open.filter((t) => !isHeld(t) && !claimable.includes(t));
  const waiting = open.filter((t) => isHeld(t) && !claimable.includes(t));
  const done = all.filter((t) => t.status === "completed").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const pct = all.length ? (done.length / all.length) * 100 : 0;

  const needsYou = (t: Task) => t.status === "returned" || (t.requiresAcceptance && !t.accepted) || isOverdue(t);
  const sorted = [...todo].sort((a, b) => Number(needsYou(b)) - Number(needsYou(a)) || a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const focus = sorted[0];

  const search = (list: Task[]) => list.filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()));
  const groups: { label: string; hint?: string; list: Task[] }[] = [
    { label: "Needs you first", hint: "Overdue, returned, or waiting for your OK", list: sorted.filter((t) => t !== focus && needsYou(t)) },
    { label: "Today and tomorrow", list: sorted.filter((t) => t !== focus && !needsYou(t) && daysFromNow(t.due) <= 1) },
    { label: "This week", list: sorted.filter((t) => t !== focus && !needsYou(t) && daysFromNow(t.due) > 1 && daysFromNow(t.due) <= 7) },
    { label: "Later", list: sorted.filter((t) => t !== focus && !needsYou(t) && daysFromNow(t.due) > 7) },
  ].map((g) => ({ ...g, list: search(g.list) })).filter((g) => g.list.length);

  const showFocus = tab === "todo" && focus && (!q || focus.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gold">Assigned to you</p>
          <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight sm:text-[34px]">My tasks</h1>
          <p className="mt-0.5 text-[15px] text-ink-2">{open.length ? `${open.length} open across ${me.memberships.length} ${me.memberships.length === 1 ? "team" : "teams"}.` : "Nothing open right now."}</p>
        </div>
        <Ring value={pct} size={76} stroke={8} label="Tasks completed">
          <span className="font-display text-xl font-semibold leading-none">{done.length}</span>
          <span className="text-[10px] uppercase tracking-wide text-ink-3">of {all.length}</span>
        </Ring>
      </header>

      {showFocus && (
        <section aria-label="Do this now" className="hero mb-7 rounded-2xl p-5 sm:p-6">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#f3cf8b]"><Sparkles size={14} />{needsYou(focus) ? "Start here" : "Do this next"}</p>
          <h2 className="mt-1.5 font-display text-2xl font-semibold leading-snug sm:text-[28px]">{focus.title}</h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-white/85">
            <span className={cn("inline-flex items-center gap-1.5", isOverdue(focus) && "font-semibold text-[#ffb4b8]")}><CalendarClock size={14} />{dueLabel(focus.due)}</span>
            <span className="rounded-full bg-white px-2 py-0.5"><StatusBadge status={focus.status} /></span>
            <span className="rounded-full bg-white px-2 py-0.5"><PriorityMark priority={focus.priority} /></span>
          </div>
          <button onClick={() => openDetail(focus.id)} className="hero-btn-solid mt-4 inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold">
            Open task <ArrowRight size={16} />
          </button>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented<Tab> label="Task list" value={tab} onChange={setTab} options={[
          { value: "todo", label: "To do", count: todo.length + claimable.length },
          { value: "waiting", label: "On hold", count: waiting.length },
          { value: "done", label: "Done", count: done.length },
        ]} />
        {all.length > 6 && (
          <div className="relative w-full sm:w-64"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" /><TextInput aria-label="Search my tasks" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
        )}
      </div>

      {tab === "todo" && (
        <div className="space-y-7">
          {groups.map((g) => (
            <section key={g.label} aria-label={g.label}>
              <div className="mb-3"><h2 className="font-display text-lg font-semibold">{g.label} <span className="ml-1 font-sans text-xs font-semibold tabular-nums text-ink-3">{g.list.length}</span></h2>{g.hint && <p className="text-[13px] text-ink-3">{g.hint}</p>}</div>
              <div className="space-y-3">{g.list.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} />)}</div>
            </section>
          ))}
          {search(claimable).length > 0 && (
            <section aria-label="Up for grabs">
              <div className="mb-3"><h2 className="font-display text-lg font-semibold">Up for grabs</h2><p className="text-[13px] text-ink-3">Your team hasn&apos;t picked these up. Open one to claim it.</p></div>
              <div className="space-y-3">{search(claimable).map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee />)}</div>
            </section>
          )}
          {!focus && !claimable.length && (
            <EmptyState icon={<PartyPopper size={22} />} title="You're all caught up" body="Nothing to do right now. Thank you for serving." action={<Button onClick={() => setTab("done")}>See what you&apos;ve finished</Button>} />
          )}
          {focus && !groups.length && !claimable.length && <p className="rounded-2xl border border-dashed border-line-strong p-5 text-center text-sm text-ink-3">That&apos;s everything. Finish the task above and you&apos;re clear.</p>}
        </div>
      )}

      {tab === "waiting" && (
        waiting.length ? (
          <>
            <p className="mb-3 flex items-center gap-2 text-[13px] text-ink-2"><Hourglass size={14} />Nothing for you to do here yet. These are with a reviewer, waiting on an earlier task, or blocked.</p>
            <div className="space-y-3">{search(waiting).map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} />)}</div>
          </>
        ) : <EmptyState icon={<ListChecks size={22} />} title="Nothing on hold" body="No tasks are waiting on review, blockers or earlier steps." />
      )}

      {tab === "done" && (
        done.length ? <div className="space-y-3">{search(done).map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} />)}</div>
          : <EmptyState icon={<CheckCircle2 size={22} />} title="Nothing finished yet" body="Completed tasks will collect here." />
      )}
    </>
  );
}
