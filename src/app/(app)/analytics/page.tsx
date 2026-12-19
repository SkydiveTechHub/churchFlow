"use client";

import { Info } from "lucide-react";
import { useStore } from "@/lib/store";
import { Card, PageHeader, SectionTitle, Stat } from "@/components/ui";
import { cn, isBlocked, isClosed, isOverdue, isWaiting } from "@/lib/utils";

export default function AnalyticsPage() {
  const { tasks, users, units } = useStore();
  const open = tasks.filter((t) => !isClosed(t));
  const done = tasks.filter((t) => t.status === "completed").length;
  const overdue = open.filter(isOverdue).length;
  const blocked = open.filter(isBlocked).length;
  const waiting = open.filter((t) => isWaiting(t, tasks)).length;
  const reworked = tasks.filter((t) => t.status === "returned" || t.activity.some((a) => a.action.startsWith("Returned"))).length;
  const submitted = tasks.filter((t) => t.requiresVerification).length;

  const finished = tasks.filter((t) => t.status === "completed" && t.completedAt);
  const onTime = finished.filter((t) => new Date(t.completedAt!) <= new Date(t.due)).length;

  const delay = [
    { label: "Waiting on an earlier step", n: waiting, hint: "Normal sequencing. Not a problem by itself.", color: "bg-ink-3" },
    { label: "Reported blockers", n: blocked, hint: "Someone flagged something in the way.", color: "bg-warn" },
    { label: "Overdue, no blocker", n: open.filter((t) => isOverdue(t) && !isBlocked(t)).length, hint: "Past deadline with no reason recorded.", color: "bg-danger" },
    { label: "Returned for rework", n: reworked, hint: "Reviewed and sent back with feedback.", color: "bg-violet" },
  ];
  const maxDelay = Math.max(1, ...delay.map((d) => d.n));

  const byDept = units.filter((u) => u.parentId === units.find((r) => !r.parentId)?.id && !u.archived).map((d) => {
    const members = users.filter((u) => u.memberships.some((m) => m.unitId === d.id || units.find((x) => x.id === m.unitId)?.parentId === d.id));
    const load = tasks.filter((t) => !isClosed(t) && (t.unitId === d.id || units.find((x) => x.id === t.unitId)?.parentId === d.id || units.find((x) => x.id === units.find((y) => y.id === t.unitId)?.parentId)?.parentId === d.id)).length;
    return { d, load, members: members.length || 1 };
  });

  return (
    <>
      <PageHeader title="Insights" subtitle="How work is flowing, so leaders can remove friction." />
      <p className="mb-6 flex items-start gap-2 rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary"><Info size={16} className="mt-0.5 shrink-0" />These numbers are for improving how we coordinate, not for ranking people. There are no per-person leaderboards on purpose.</p>

      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Completion rate" value={`${Math.round((done / Math.max(1, tasks.length)) * 100)}%`} sub={`${done} of ${tasks.length} tasks`} tone="ok" />
        <Stat label="Completed on time" value={finished.length ? `${Math.round((onTime / finished.length) * 100)}%` : "–"} sub={`${onTime} of ${finished.length} completed`} tone="ok" />
        <Stat label="Overdue now" value={overdue} sub="Of open tasks" tone={overdue ? "danger" : "ok"} />
        <Stat label="Awaiting review" value={tasks.filter((t) => t.status === "submitted").length} sub={`${submitted} tasks need review`} tone="violet" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle title="What is slowing work down?" hint="Different causes need different responses." />
          <Card className="divide-y divide-line">
            {delay.map((d) => (
              <div key={d.label} className="px-4 py-3">
                <div className="mb-1.5 flex items-baseline justify-between"><span className="text-sm font-medium">{d.label}</span><span className="font-display text-xl font-semibold tabular-nums">{d.n}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-black/[0.06]"><div className={cn("h-full rounded-full", d.color)} style={{ width: `${(d.n / maxDelay) * 100}%` }} /></div>
                <p className="mt-1 text-xs text-ink-3">{d.hint}</p>
              </div>
            ))}
          </Card>
        </section>

        <section>
          <SectionTitle title="Review quality" hint="How often reviewed work is sent back." />
          <Card className="p-4">
            <div className="rounded-xl bg-surface-2 p-3"><p className="text-xs text-ink-3">Rework rate</p><p className="font-display text-2xl font-semibold">{submitted ? Math.round((reworked / submitted) * 100) : 0}%</p></div>
          </Card>
        </section>

        <section className="lg:col-span-2">
          <SectionTitle title="Workload by department" hint="Open tasks per person on the team. For balancing assignments." />
          <Card className="grid gap-x-8 gap-y-3 p-4 sm:grid-cols-2">
            {byDept.map(({ d, load, members }) => {
              const per = load / members;
              return (
                <div key={d.id} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 truncate text-[13px]">{d.name}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-black/[0.06]"><div className={cn("h-full rounded-full", per > 2.5 ? "bg-warn" : "bg-primary/70")} style={{ width: `${Math.min(100, per * 28)}%` }} /></div>
                  <span className="w-20 text-right text-xs tabular-nums text-ink-2">{per.toFixed(1)} each{per > 2.5 && " · heavy"}</span>
                </div>
              );
            })}
          </Card>
        </section>

      </div>
    </>
  );
}
