"use client";

import Link from "next/link";
import { AlertTriangle, BarChart3, CheckCircle2, Clock, GitBranch, Inbox, ListChecks, Plus, SearchCheck, ShieldAlert, UsersRound } from "lucide-react";
import { useQuickCreate } from "../shell/AppShell";
import { Avatar, Card, EmptyState, Progress } from "../ui";
import { AttentionRow, Hero, HeroButton, Kpi, Ring, Section, greeting } from "./parts";
import { useLeaderData } from "./useLeaderData";
import { dueLabel, fmtDateLong, nowIso } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/types";

type D = ReturnType<typeof useLeaderData>;

/* ---------------------------------------------------------------- */
/* Persona wrapper: one data hook, three deliberately different homes */
/* ---------------------------------------------------------------- */

export function LeaderHome() {
  const d = useLeaderData();
  if (d.role === "admin") return <AdminHome d={d} />;
  if (d.role === "dept_head") return <DeptHeadHome d={d} />;
  return <TeamLeadHome d={d} />;
}

/* ============================ ADMIN ============================ */
/* Church-wide pulse: which department needs help? */

function AdminHome({ d }: { d: D }) {
  const { openTask } = useQuickCreate();
  const firstName = d.me.name.split(" ")[0];

  return (
    <>
      <Hero
        eyebrow={`${ROLE_LABEL[d.role]} · ${fmtDateLong(nowIso())}`}
        title={`${greeting()}, ${firstName}`}
        subtitle={d.overdue.length || d.blocked.length ? `${d.overdue.length} overdue and ${d.blocked.length} blocked. Start with what needs attention below.` : "Everything is on track. A good week to plan ahead."}
        actions={
          <>
            <HeroButton solid onClick={() => openTask()}><Plus size={16} />Assign a task</HeroButton>
            <HeroButton href="/organization"><UsersRound size={16} />Organization</HeroButton>
          </>
        }
        aside={
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
            <Ring value={d.donePct} size={84} stroke={8} onDark label="Church-wide tasks completed">
              <span className="font-display text-2xl font-semibold leading-none">{Math.round(d.donePct)}%</span>
              <span className="text-[10px] uppercase tracking-wide text-white/70">done</span>
            </Ring>
            <div>
              <p className="text-sm font-semibold">{d.completed.length} of {d.scoped.length}</p>
              <p className="text-[13px] text-white/75">tasks completed</p>
            </div>
          </div>
        }
      />

      {d.critOpen.length > 0 && <CriticalBanner d={d} />}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Open tasks" value={d.open.length} sub={`${d.completed.length} completed`} icon={<ListChecks size={18} />} href="/tasks" />
        <Kpi label="Overdue" value={d.overdue.length} sub={d.overdue.length ? "Past their deadline" : "None. Great."} icon={<Clock size={18} />} tone={d.overdue.length ? "danger" : "ok"} href="/tasks" />
        <Kpi label="Blocked" value={d.blocked.length} sub={d.blocked.length ? "Waiting on something" : "Nothing in the way"} icon={<ShieldAlert size={18} />} tone={d.blocked.length ? "warn" : "ok"} href="/tasks" />
        <Kpi label="Awaiting review" value={d.review.length} sub={d.review.length ? "Needs sign-off" : "Nothing waiting"} icon={<SearchCheck size={18} />} tone="violet" href="/tasks" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
$1
        </div>
        <aside className="space-y-8">
          <DepartmentRings d={d} title="Departments" />
          <WorkflowsSection d={d} />
        </aside>
      </div>
    </>
  );
}

/* ========================= DEPARTMENT HEAD ========================= */
/* Run my department: clear the review queue, keep teams moving. */

function DeptHeadHome({ d }: { d: D }) {
  const { openTask } = useQuickCreate();
  return (
    <>
      <Hero
        eyebrow={`${ROLE_LABEL[d.role]} · ${fmtDateLong(nowIso())}`}
        title={`${d.rootName} department`}
        subtitle={d.review.length ? `${d.review.length} ${d.review.length === 1 ? "task is" : "tasks are"} waiting for your review.` : d.overdue.length ? `${d.overdue.length} overdue ${d.overdue.length === 1 ? "task needs" : "tasks need"} a nudge.` : "Your department is on track."}
        actions={
          <>
            <HeroButton solid onClick={() => openTask()}><Plus size={16} />Assign a task</HeroButton>
            <HeroButton href="/analytics"><BarChart3 size={16} />Insights</HeroButton>
          </>
        }
        aside={
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
            <Ring value={d.donePct} size={84} stroke={8} onDark label="Department tasks completed">
              <span className="font-display text-2xl font-semibold leading-none">{Math.round(d.donePct)}%</span>
              <span className="text-[10px] uppercase tracking-wide text-white/70">done</span>
            </Ring>
            <div>
              <p className="text-sm font-semibold">{d.completed.length} of {d.scoped.length}</p>
              <p className="text-[13px] text-white/75">tasks completed</p>
            </div>
          </div>
        }
      />

      {d.critOpen.length > 0 && <CriticalBanner d={d} />}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Awaiting review" value={d.review.length} sub={d.review.length ? "Needs your sign-off" : "Nothing waiting"} icon={<SearchCheck size={18} />} tone="violet" href="/tasks" />
        <Kpi label="Overdue" value={d.overdue.length} sub={d.overdue.length ? "Past their deadline" : "None. Great."} icon={<Clock size={18} />} tone={d.overdue.length ? "danger" : "ok"} href="/tasks" />
        <Kpi label="Blocked" value={d.blocked.length} sub={d.blocked.length ? "Waiting on something" : "Nothing in the way"} icon={<ShieldAlert size={18} />} tone={d.blocked.length ? "warn" : "ok"} href="/tasks" />
        <Kpi label="Open tasks" value={d.open.length} sub={`${d.unclaimed.length} unclaimed`} icon={<ListChecks size={18} />} href="/tasks" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <AttentionSection d={d} />
          <DepartmentRings d={d} title="Your teams" layout="grid" />
        </div>
        <aside className="space-y-8">
          <WorkflowsSection d={d} />
          <WorkloadSection d={d} />
        </aside>
      </div>
    </>
  );
}

/* ============================ TEAM LEAD ============================ */
/* Today-focused: review submissions, hand out unclaimed work, balance the load. */

function TeamLeadHome({ d }: { d: D }) {
  const { openTask, openDetail } = useQuickCreate();
  const todo = d.review.length + d.unclaimed.length + d.overdue.length;
  return (
    <>
      <Hero
        eyebrow={`${ROLE_LABEL[d.role]} · ${fmtDateLong(nowIso())}`}
        title={`${d.rootName} team`}
        subtitle={todo ? `${todo} ${todo === 1 ? "item" : "items"} to handle today. Start with the queue below.` : "Your team is on track. Nothing needs you right now."}
        actions={
          <>
            <HeroButton solid onClick={() => openTask()}><Plus size={16} />Assign a task</HeroButton>
            <HeroButton href="/tasks"><ListChecks size={16} />My tasks</HeroButton>
          </>
        }
        aside={
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
            <Ring value={d.donePct} size={84} stroke={8} onDark label="Team tasks completed">
              <span className="font-display text-2xl font-semibold leading-none">{Math.round(d.donePct)}%</span>
              <span className="text-[10px] uppercase tracking-wide text-white/70">done</span>
            </Ring>
            <div>
              <p className="text-sm font-semibold">{d.open.length} open</p>
              <p className="text-[13px] text-white/75">{d.completed.length} completed</p>
            </div>
          </div>
        }
      />

      <div className="mb-8 grid grid-cols-3 gap-3">
        <Kpi label="To review" value={d.review.length} sub={d.review.length ? "Submitted for you" : "All reviewed"} icon={<SearchCheck size={18} />} tone="violet" href="/tasks" />
        <Kpi label="Unclaimed" value={d.unclaimed.length} sub={d.unclaimed.length ? "Needs an owner" : "All claimed"} icon={<UsersRound size={18} />} tone={d.unclaimed.length ? "info" : "ok"} href="/tasks" />
        <Kpi label="Overdue" value={d.overdue.length} sub={d.overdue.length ? "Past deadline" : "None. Great."} icon={<Clock size={18} />} tone={d.overdue.length ? "danger" : "ok"} href="/tasks" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <AttentionSection d={d} title="Your queue" hint="Review, assign and unblock. Work top to bottom." />
          <WorkloadSection d={d} />
        </div>
        <aside className="space-y-8">
          {d.open.length > 0 && (
            <Section title="Due soon">
              <Card className="divide-y divide-line rounded-2xl">
                {[...d.open].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4).map((t) => (
                  <button key={t.id} onClick={() => openDetail(t.id)} className="block w-full px-4 py-2.5 text-left hover:bg-surface-2">
                    <span className="block truncate text-sm font-medium">{t.title}</span>
                    <span className="block text-xs text-ink-3">{dueLabel(t.due)}</span>
                  </button>
                ))}
              </Card>
            </Section>
          )}
        </aside>
      </div>
    </>
  );
}

/* ============================ shared sections ============================ */

function CriticalBanner({ d }: { d: D }) {
  const { openDetail } = useQuickCreate();
  return (
    <div role="alert" className="mb-6 rounded-2xl border border-danger/25 bg-danger-50/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-danger"><AlertTriangle size={16} />Critical work at risk ({d.critOpen.length})</p>
      <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {d.critOpen.map((t) => (
          <li key={t.id}>
            <button onClick={() => openDetail(t.id)} className="text-left text-sm hover:underline">
              <span className="font-medium">{t.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AttentionSection({ d, title = "Needs attention", hint = "The few things worth a leader's time today." }: { d: D; title?: string; hint?: string }) {
  const { openDetail } = useQuickCreate();
  const list = d.attention.slice(0, 7);
  return (
    <Section title={title} hint={hint} href="/tasks" hrefLabel="All tasks">
      {list.length ? (
        <Card className="divide-y divide-line overflow-hidden rounded-2xl">
          {list.map(({ t, why, tone }, i) => (
            <AttentionRow key={t.id + why + i} label={why} tone={tone} title={t.title} meta={dueLabel(t.due)} onClick={() => openDetail(t.id)} />
          ))}
        </Card>
      ) : <EmptyState icon={<Inbox size={22} />} title="Nothing needs you right now" body="No overdue, blocked or waiting-for-review work in your area." />}
    </Section>
  );
}

function DepartmentRings({ d, title, layout = "list" }: { d: D; title: string; layout?: "list" | "grid" }) {
  if (!d.rows.length) return null;
  const tile = (r: D["rows"][number]) => {
    const pct = (r.done / r.total) * 100;
    const tone = r.overdue ? "danger" : r.blocked ? "warn" : "primary";
    return (
      <div key={r.u.id} className="rounded-2xl border border-line bg-surface p-3.5 shadow-card">
        <div className="mb-2 flex items-center justify-between gap-2 text-sm"><span className="font-semibold">{r.u.name}</span><span className="tabular-nums text-ink-2">{r.done}/{r.total}</span></div>
        <Progress value={pct} tone={tone} label={`${r.u.name} progress`} />
        <p className="mt-1.5 flex min-h-4 gap-2 text-xs">
          {r.overdue > 0 && <span className="font-medium text-danger">{r.overdue} overdue</span>}
          {r.blocked > 0 && <span className="font-medium text-warn">{r.blocked} blocked</span>}
          {!r.overdue && !r.blocked && <span className="inline-flex items-center gap-1 text-ok"><CheckCircle2 size={12} />On track</span>}
        </p>
      </div>
    );
  };
  return (
    <Section title={title} hint="Tasks completed">
      <div className={layout === "grid" ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>{d.rows.map(tile)}</div>
    </Section>
  );
}

function WorkflowsSection({ d }: { d: D }) {
  if (!d.wfs.length) return null;
  return (
    <Section title="Workflows in motion" href="/workflows">
      <div className="space-y-3">
        {d.wfs.map(({ w, done, total, delayed }) => (
          <Link key={w.id} href={`/workflows/${w.id}`} className="lift block rounded-2xl border border-line bg-surface p-3.5 shadow-card">
            <p className="flex items-center gap-1.5 text-sm font-semibold"><GitBranch size={14} className="text-primary" />{w.name}</p>
            <Progress value={total ? (done / total) * 100 : 0} className="mt-2" label="Workflow progress" />
            <p className="mt-1.5 flex items-center justify-between text-xs text-ink-2"><span>{done} of {total} steps done</span>{delayed > 0 && <span className="font-semibold text-warn">{delayed} handoff delayed</span>}</p>
          </Link>
        ))}
      </div>
    </Section>
  );
}

function WorkloadSection({ d }: { d: D }) {
  if (!d.workload.length) return null;
  return (
    <Section title="Workload" hint="Open tasks per person. For balancing, not ranking.">
      <Card className="space-y-3 rounded-2xl p-4">
        {d.workload.map(({ u, n }) => (
          <div key={u.id} className="flex items-center gap-3">
            <Avatar user={u} size={28} />
            <span className="w-20 truncate text-[13px] font-medium">{u.name.split(" ")[0]}</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/[0.06]"><div className="h-full rounded-full bg-primary/75" style={{ width: `${(n / d.maxLoad) * 100}%` }} /></div>
            <span className="w-5 text-right text-[13px] tabular-nums text-ink-2">{n}</span>
          </div>
        ))}
      </Card>
    </Section>
  );
}
