"use client";

import { useMemo, useState } from "react";
import { CircleDot, Columns3, ListChecks, Plus, Rows3, Search, SearchCheck, Circle, RotateCcw, CheckCircle2, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate } from "@/components/shell/AppShell";
import { Button, EmptyState, Segmented, Select, TextInput } from "@/components/ui";
import { TaskCard } from "@/components/tasks/TaskCard";
import { Hero, HeroButton, Ring } from "@/components/home/parts";
import { WorkerTasks } from "@/components/tasks/WorkerTasks";
import { PRIORITY_ORDER, cn, daysFromNow, isBlocked, isClosed, isMine, isOverdue, userScope } from "@/lib/utils";
import type { Task, TaskStatus } from "@/lib/types";

type Filter = "all" | "today" | "upcoming" | "overdue" | "blocked" | "review" | "completed";
type View = "list" | "board";

const BUCKETS = ["Overdue", "Today", "Tomorrow", "This week", "Later"] as const;
function bucket(t: Task): (typeof BUCKETS)[number] {
  if (isOverdue(t)) return "Overdue";
  const d = daysFromNow(t.due);
  if (d <= 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d <= 7) return "This week";
  return "Later";
}

const COLUMNS: { status: TaskStatus; label: string; icon: React.ReactNode; tone: string }[] = [
  { status: "not_started", label: "To do", icon: <Circle size={14} />, tone: "text-ink-2" },
  { status: "in_progress", label: "In progress", icon: <CircleDot size={14} />, tone: "text-info" },
  { status: "submitted", label: "In review", icon: <SearchCheck size={14} />, tone: "text-violet" },
  { status: "returned", label: "Needs revision", icon: <RotateCcw size={14} />, tone: "text-warn" },
  { status: "completed", label: "Completed", icon: <CheckCircle2 size={14} />, tone: "text-ok" },
];

export default function TasksPage() {
  const { role } = useStore();
  return role === "worker" ? <WorkerTasks /> : <LeaderTasks />;
}

function LeaderTasks() {
  const { role, me, tasks, units } = useStore();
  const { openDetail, openTask } = useQuickCreate();
  const [scope, setScope] = useState<"mine" | "area">("mine");
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("list");
  const [unit, setUnit] = useState("");
  const [q, setQ] = useState("");

  const isLeader = role !== "worker";
  const area = useMemo(() => userScope(me, role, units), [me, role, units]);
  const showAssignee = isLeader && scope === "area";

  const base = tasks.filter((t) => (scope === "mine" || !isLeader ? isMine(t, me, units) : area.includes(t.unitId)));
  const matches = (t: Task, f: Filter) => {
    switch (f) {
      case "today": return !isClosed(t) && daysFromNow(t.due) <= 0;
      case "upcoming": return !isClosed(t) && daysFromNow(t.due) > 0;
      case "overdue": return isOverdue(t);
      case "blocked": return isBlocked(t);
      case "review": return t.status === "submitted";
      case "completed": return t.status === "completed";
      default: return !isClosed(t);
    }
  };

  const filtered = base
    .filter((t) => matches(t, filter))
    .filter((t) => !unit || t.unitId === unit)
    .filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || a.due.localeCompare(b.due) || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  const count = (f: Filter) => base.filter((t) => matches(t, f)).length;
  const chips: { v: Filter; label: string }[] = [
    { v: "all", label: "All open" }, { v: "today", label: "Today" }, { v: "upcoming", label: "Upcoming" }, { v: "overdue", label: "Overdue" }, { v: "blocked", label: "Blocked" },
    ...(isLeader ? [{ v: "review" as Filter, label: "To review" }] : []), { v: "completed", label: "Completed" },
  ];
  const unitsInUse = units.filter((u) => base.some((t) => t.unitId === u.id));
  const hasFilters = !!(q || unit);

  const live = base.filter((t) => t.status !== "cancelled" && t.status !== "skipped");
  const openN = live.filter((t) => !isClosed(t)).length;
  const overdueN = live.filter(isOverdue).length;
  const donePct = live.length ? (live.filter((t) => t.status === "completed").length / live.length) * 100 : 0;
  const team = isLeader && scope === "area";

  const grouped = BUCKETS.map((b) => ({ b, list: filtered.filter((t) => bucket(t) === b) })).filter((g) => g.list.length);
  const flat = filter === "completed" || filter === "review" || filter === "blocked";

  return (
    <>
      <Hero
        eyebrow={team ? "Your area" : "Assigned to you"}
        title={team ? "Team tasks" : "My tasks"}
        subtitle={overdueN ? `${openN} open, ${overdueN} overdue. Clear the overdue ones first.` : openN ? `${openN} open. Nothing is overdue.` : "No open tasks. Nicely done."}
        actions={isLeader ? <HeroButton solid onClick={() => openTask()}><Plus size={16} />New task</HeroButton> : undefined}
        aside={
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
            <Ring value={donePct} size={72} stroke={7} onDark label="Tasks completed">
              <span className="font-display text-xl font-semibold leading-none">{Math.round(donePct)}%</span>
            </Ring>
            <div><p className="text-sm font-semibold">Completed</p><p className="text-[13px] text-white/75">{live.length - openN} of {live.length} tasks</p></div>
          </div>
        }
      />

      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {isLeader ? <Segmented label="Scope" value={scope} onChange={setScope} options={[{ value: "mine", label: "Assigned to me" }, { value: "area", label: "My area" }]} /> : <span />}
        <Segmented label="View" value={view} onChange={setView} options={[{ value: "list", label: "List", icon: <Rows3 size={14} /> }, { value: "board", label: "Board", icon: <Columns3 size={14} /> }]} />
      </div>

      <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter tasks">
        {chips.map((c) => {
          const n = count(c.v);
          const active = filter === c.v;
          const hot = n > 0 && (c.v === "overdue" || c.v === "blocked");
          return (
            <button key={c.v} onClick={() => setFilter(c.v)} aria-pressed={active} className={cn("inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition-colors", active ? "border-primary bg-primary text-white shadow-sm" : hot ? "border-danger/30 bg-danger-50 text-danger hover:bg-danger-50/70" : "border-line-strong bg-surface text-ink-2 hover:bg-surface-2")}>
              {c.label}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-white/20 text-white" : hot ? "bg-danger/10" : "bg-black/5 text-ink-3")}>{n}</span>
            </button>
          );
        })}
      </div>

      <div className="mb-6 grid gap-2 sm:grid-cols-[1fr_200px]">
        <div className="relative"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" /><TextInput aria-label="Search tasks" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" /></div>
        <Select aria-label="Filter by team" value={unit} onChange={(e) => setUnit(e.target.value)}><option value="">All teams</option>{unitsInUse.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
      </div>

      {hasFilters && (
        <p className="-mt-3 mb-5 flex items-center gap-2 text-[13px] text-ink-2">
          Showing {filtered.length} {filtered.length === 1 ? "task" : "tasks"}
          <button onClick={() => { setQ(""); setUnit("");  }} className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2.5 py-0.5 font-medium hover:bg-black/10"><X size={12} />Clear filters</button>
        </p>
      )}

      {!filtered.length ? (
        <EmptyState
          icon={<ListChecks size={22} />}
          title={filter === "all" ? "No open tasks" : "Nothing here"}
          body={filter === "overdue" ? "No overdue tasks. Everything is on schedule." : filter === "blocked" ? "Nothing is blocked right now." : hasFilters ? "No tasks match those filters. Try clearing one." : "You're all caught up."}
          action={hasFilters ? <Button onClick={() => { setQ(""); setUnit("");  }}>Clear filters</Button> : undefined}
        />
      ) : view === "board" ? (
        <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {COLUMNS.filter((c) => c.status !== "completed" || filter === "completed").map((c) => {
            const list = filtered.filter((t) => t.status === c.status);
            return (
              <section key={c.status} aria-label={c.label} className="w-[310px] shrink-0 rounded-2xl bg-black/[0.035] p-2.5">
                <h2 className={cn("mb-2.5 flex items-center gap-2 px-1.5 pt-1 text-[13px] font-semibold", c.tone)}>{c.icon}{c.label}<span className="rounded-full bg-white px-2 text-xs tabular-nums text-ink-2">{list.length}</span></h2>
                <div className="space-y-2.5">
                  {list.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee={showAssignee} />)}
                  {!list.length && <p className="rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-3">Nothing here</p>}
                </div>
              </section>
            );
          })}
        </div>
      ) : flat ? (
        <div className="grid gap-3 lg:grid-cols-2">{filtered.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee={showAssignee} />)}</div>
      ) : (
        <div className="space-y-7">
          {grouped.map(({ b, list }) => (
            <section key={b} aria-label={b}>
              <h2 className="mb-3 flex items-center gap-2.5 font-display text-lg font-semibold">
                <span className={cn("h-2.5 w-2.5 rounded-full", b === "Overdue" ? "bg-danger" : b === "Today" ? "bg-gold" : "bg-primary/50")} aria-hidden />
                {b}
                <span className="rounded-full bg-black/5 px-2 font-sans text-xs font-semibold tabular-nums text-ink-2">{list.length}</span>
              </h2>
              <div className="grid gap-3 lg:grid-cols-2">{list.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee={showAssignee} />)}</div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
