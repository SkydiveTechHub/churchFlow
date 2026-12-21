"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Lock, PackageCheck, ShieldAlert, Truck } from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate } from "@/components/shell/AppShell";
import { Avatar, Badge, Card, EmptyState, Progress, SectionTitle } from "@/components/ui";
import { StatusBadge } from "@/components/status";
import { activeBlocker, assigneeLabel, cn, dueLabel, handoffState, isBlocked, isOverdue, isWaiting, waitingOn } from "@/lib/utils";
import type { Task, Workflow } from "@/lib/types";
import { MasterActions, WorkflowActions } from "@/components/plans/WorkflowForm";

export default function WorkflowDetail() {
  const { id } = useParams<{ id: string }>();
  const { workflows, tasks, users } = useStore();
  const { openDetail } = useQuickCreate();
  const w = workflows.find((x) => x.id === id);
  if (!w) return <EmptyState icon={<ShieldAlert size={22} />} title="Workflow not found" body="It may have been removed." action={<Link href="/workflows" className="text-primary">Back to workflows</Link>} />;

  const departments = workflows.filter((c) => c.parentId === w.id);
  if (departments.length) return <MasterView master={w} departments={departments} />;
  const parent = w.parentId ? workflows.find((x) => x.id === w.parentId) : undefined;

  const get = (tid: string) => tasks.find((t) => t.id === tid)!;
  const all = w.stages.flatMap((s) => s.taskIds).map(get).filter(Boolean);
  const done = all.filter((t) => t.status === "completed").length;
  const current = all.find((t) => t.status !== "completed" && !isWaiting(t, tasks));

  return (
    <>
      <Link href={parent ? `/workflows/${parent.id}` : "/workflows"} className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink"><ArrowLeft size={14} />{parent ? parent.name : "Workflows"}</Link>
      <header className="mb-6">
        <div className="mb-1.5 flex flex-wrap gap-1.5">{w.templateName && <Badge tone="primary">{w.templateName} · v{w.templateVersion}</Badge>}{w.createdByAdmin && <Badge tone="gold">Admin</Badge>}</div>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight">{w.name}</h1>
        <p className="mt-1 text-ink-2">{w.description}</p>
        <div className="mt-4 max-w-md"><div className="mb-1.5 flex justify-between text-[13px]"><span className="text-ink-2">{done} of {all.length} steps complete</span><span className="font-medium tabular-nums">{all.length ? Math.round((done / all.length) * 100) : 0}%</span></div><Progress value={all.length ? (done / all.length) * 100 : 0} label="Workflow progress" /></div>
        {w.templateName && <p className="mt-3 text-[12px] text-ink-3">This workflow keeps the template version it started from. Later template edits won&apos;t change it.</p>}
        {w.canEdit && <div className="mt-4"><WorkflowActions workflow={w} /></div>}
      </header>

      {/* Flow */}
      <SectionTitle title="Flow" hint="Each step unlocks when the one before it is done. Steps that need review unlock after approval." />
      <div className="mb-8 overflow-x-auto pb-3 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
        <ol className="flex min-w-max items-stretch gap-0">
          {w.stages.map((st, i) => (
            <li key={st.name + i} className="flex items-stretch">
              <div className="w-[236px]">
                <p className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-ink-3"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/10 text-[11px]">{i + 1}</span>{st.name}</p>
                <div className="space-y-2">
                  {st.taskIds.map((tid) => <StepCard key={tid} task={get(tid)} isCurrent={current?.id === tid} onOpen={openDetail} />)}
                </div>
              </div>
              {i < w.stages.length - 1 && <div className="flex w-10 items-center justify-center pt-6 text-ink-3" aria-hidden><ArrowRight size={18} /></div>}
            </li>
          ))}
        </ol>
      </div>

      {/* Handoffs */}
      <SectionTitle title="Handoffs" hint="What is passed from one person to the next." />
      {w.handoffs.length ? (
        <div className="space-y-3">
          {w.handoffs.map((h) => {
            const from = users.find((u) => u.id === h.fromUserId), to = users.find((u) => u.id === h.toUserId);
            const fromTask = get(h.fromTaskId);
            const state = h.status === "delayed" ? "delayed" : fromTask?.status === "completed" ? "ready" : "pending";
            return (
              <Card key={h.id} className={cn("p-4", state === "delayed" && "border-warn/30")}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", state === "delayed" ? "bg-warn-50 text-warn" : state === "ready" ? "bg-ok-50 text-ok" : "bg-black/[0.05] text-ink-2")}>{state === "ready" ? <PackageCheck size={18} /> : <Truck size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{h.deliverable}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2"><Avatar user={from} size={18} />{from?.name.split(" ")[0]}<ArrowRight size={12} /><Avatar user={to} size={18} />{to?.name.split(" ")[0]}<span className="text-ink-3">· due {dueLabel(h.due)}</span></p>
                  </div>
                  <Badge tone={state === "delayed" ? "warn" : state === "ready" ? "ok" : "neutral"} icon={state === "delayed" ? <Clock size={12} /> : state === "ready" ? <CheckCircle2 size={12} /> : <Lock size={12} />}>{state === "delayed" ? "Delayed" : state === "ready" ? "Ready to hand over" : "Not ready yet"}</Badge>
                </div>
                {state === "delayed" && <p className="mt-2 rounded-lg bg-warn-50 px-3 py-2 text-[13px] text-ink">The sender is waiting on an outside input. See the blocker on the sermon slides task. Leaders have been notified.</p>}
              </Card>
            );
          })}
        </div>
      ) : <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">No handoffs in this workflow. Steps run independently.</p>}
    </>
  );
}

function StepCard({ task, isCurrent, onOpen }: { task: Task; isCurrent: boolean; onOpen: (id: string) => void }) {
  const { tasks, users, units } = useStore();
  const waiting = isWaiting(task, tasks);
  const blocked = isBlocked(task);
  const overdue = isOverdue(task);
  const completed = task.status === "completed";
  const wait = waitingOn(task, tasks)[0];
  const owner = task.assignment.kind === "user" ? users.find((u) => u.id === task.assignment.id) : users.find((u) => u.id === task.assignment.accountableId);

  return (
    <button onClick={() => onOpen(task.id)} className={cn(
      "w-full rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:shadow-md",
      completed ? "border-ok/30" : blocked ? "border-warn/50" : overdue ? "border-danger/40" : isCurrent ? "border-primary ring-2 ring-primary/15" : "border-line",
      waiting && "bg-surface-2",
    )}>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={task.status} />
        {isCurrent && !completed && <Badge tone="primary">Current</Badge>}
        {waiting && <Badge tone="neutral" icon={<Lock size={11} />}>Waiting</Badge>}
        {blocked && <Badge tone="warn" icon={<ShieldAlert size={11} />}>Blocked</Badge>}
        {overdue && <Badge tone="danger" icon={<Clock size={11} />}>Overdue</Badge>}
      </div>
      <p className={cn("text-sm font-semibold leading-snug", waiting && "text-ink-2")}>{task.title}</p>
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-2">{owner && <Avatar user={owner} size={18} />}<span className="truncate">{assigneeLabel(task, users, units)}</span></p>
      <p className="mt-0.5 text-xs text-ink-3">{dueLabel(task.due)}</p>
      {waiting && wait && <p className="mt-1.5 text-[12px] text-ink-3">Starts after “{wait.title}”</p>}
      {blocked && <p className="mt-1.5 text-[12px] text-warn">{activeBlocker(task)?.reason}</p>}
    </button>
  );
}

/** A master workflow (e.g. "Sunday service"): its departments, and what they hand to each other. */
function MasterView({ master, departments }: { master: Workflow; departments: Workflow[] }) {
  const { tasks, units } = useStore();
  const get = (tid: string) => tasks.find((t) => t.id === tid);
  const tasksOf = (w: Workflow) => w.stages.flatMap((s) => s.taskIds).map(get).filter((t): t is Task => !!t);
  const all = departments.flatMap(tasksOf);
  const done = all.filter((t) => t.status === "completed").length;
  const late = master.links.filter((l) => handoffState(l) === "late").length;
  const unitName = (id: string) => units.find((u) => u.id === id)?.name ?? "A team";

  return (
    <>
      <Link href="/workflows" className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink"><ArrowLeft size={14} />Workflows</Link>
      <header className="mb-6">
        <div className="mb-1.5 flex flex-wrap gap-1.5">{master.templateName && <Badge tone="primary">{master.templateName} · v{master.templateVersion}</Badge>}<Badge tone="neutral">{departments.length} departments</Badge></div>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-tight">{master.name}</h1>
        {master.description && <p className="mt-1 text-ink-2">{master.description}</p>}
        <div className="mt-4 max-w-md"><div className="mb-1.5 flex justify-between text-[13px]"><span className="text-ink-2">{done} of {all.length} tasks complete</span><span className="font-medium tabular-nums">{all.length ? Math.round((done / all.length) * 100) : 0}%</span></div><Progress value={all.length ? (done / all.length) * 100 : 0} label="Overall progress" /></div>
        {late > 0 && <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-danger-50 px-3 py-1.5 text-[13px] font-medium text-danger"><Clock size={14} />{late} handoff{late === 1 ? " is" : "s are"} late</p>}
        {master.canEdit && <div className="mt-4"><MasterActions workflow={master} /></div>}
      </header>

      <SectionTitle title="Departments" hint="Each department runs its own workflow. Open one to see its tasks." />
      <div className="mb-8 grid gap-4 md:grid-cols-2">
        {departments.map((d) => {
          const ts = tasksOf(d);
          const finished = ts.filter((t) => t.status === "completed").length;
          const overdue = ts.filter(isOverdue).length;
          const waiting = ts.filter((t) => isWaiting(t, tasks)).length;
          const blocked = ts.filter(isBlocked).length;
          return (
            <Link key={d.id} href={`/workflows/${d.id}`}>
              <Card className="h-full p-4 transition-shadow hover:shadow-md">
                <p className="font-semibold">{d.name}</p>
                <Progress value={ts.length ? (finished / ts.length) * 100 : 0} className="mt-3" label={`${d.name} progress`} />
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className="text-ink-2">{finished} of {ts.length} done</span>
                  {waiting > 0 && <span className="text-ink-2">{waiting} waiting on others</span>}
                  {overdue > 0 && <span className="font-medium text-danger">{overdue} overdue</span>}
                  {blocked > 0 && <span className="font-medium text-warn">{blocked} blocked</span>}
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      <SectionTitle title="Handoffs between teams" hint="What one team needs from another. The waiting task unlocks when the sender finishes." />
      {master.links.length ? (
        <div className="space-y-3">
          {master.links.map((l) => {
            const state = handoffState(l);
            return (
              <Card key={l.id} className={cn("p-4", state === "late" && "border-danger/30")}>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", state === "late" ? "bg-danger-50 text-danger" : state === "delivered" ? "bg-ok-50 text-ok" : "bg-black/[0.05] text-ink-2")}>{state === "delivered" ? <PackageCheck size={18} /> : <Truck size={18} />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{l.deliverable}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">{unitName(l.fromUnitId)} <span className="text-ink-3">“{l.fromTitle}”</span><ArrowRight size={12} />{unitName(l.toUnitId)} <span className="text-ink-3">“{l.toTitle}”</span></p>
                  </div>
                  <Badge tone={state === "late" ? "danger" : state === "delivered" ? "ok" : "neutral"} icon={state === "late" ? <Clock size={12} /> : state === "delivered" ? <CheckCircle2 size={12} /> : <Lock size={12} />}>
                    {state === "late" ? `Late · was due ${dueLabel(l.fromDue)}` : state === "delivered" ? "Handed over" : `Due ${dueLabel(l.fromDue)}`}
                  </Badge>
                </div>
              </Card>
            );
          })}
        </div>
      ) : <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">No handoffs you&apos;re involved in. Departments run independently.</p>}
    </>
  );
}
