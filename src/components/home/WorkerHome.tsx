"use client";

import Link from "next/link";
import { ArrowRight, Bell, CalendarClock, ListChecks, PartyPopper, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate, visibleNotifications } from "../shell/AppShell";
import { Button, Card, EmptyState, LinkButton } from "../ui";
import { PriorityMark, StatusBadge } from "../status";
import { TaskCard } from "../tasks/TaskCard";
import { Intro, Section, greeting } from "./parts";
import { cn, daysFromNow, dueLabel, fmtDateLong, isClosed, isMine, isOverdue, isWaiting, PRIORITY_ORDER, nowIso } from "@/lib/utils";

export function WorkerHome() {
  const { me, role, tasks, units, notifications } = useStore();
  const { openDetail } = useQuickCreate();

  const all = tasks.filter((t) => isMine(t, me, units) && t.status !== "cancelled" && t.status !== "skipped");
  const mine = all.filter((t) => !isClosed(t));
  const doneCount = all.length - mine.length;
  const pct = all.length ? (doneCount / all.length) * 100 : 0;

  const needsYou = mine.filter((t) => t.status === "returned" || (t.requiresAcceptance && !t.accepted) || isOverdue(t));
  const soon = mine.filter((t) => daysFromNow(t.due) <= 1 && !needsYou.includes(t) && !isWaiting(t, tasks));
  const claimable = mine.filter((t) => t.assignment.kind === "team" && !t.assignment.accountableId);

  // The single "next up": most urgent thing you can act on right now.
  const actionable = [...needsYou, ...soon, ...mine.filter((t) => !needsYou.includes(t) && !soon.includes(t) && !isWaiting(t, tasks))].filter((t) => !claimable.includes(t));
  const next = [...actionable].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || a.due.localeCompare(b.due))[0] ?? actionable[0];
  const nextIsUrgent = !!next && (needsYou.includes(next) || soon.includes(next));
  const rest = [...needsYou, ...soon].filter((t) => t !== next);

  const unread = visibleNotifications(notifications, role, me).filter((n) => !n.read).length;

  return (
    <>
      <Intro
        eyebrow={fmtDateLong(nowIso())}
        title={`${greeting()}, ${me.name.split(" ")[0]}`}
        subtitle={needsYou.length ? `${needsYou.length} ${needsYou.length === 1 ? "thing needs" : "things need"} your attention. Start with the highlighted task below.` : mine.length ? "Nothing is urgent. Pick up where you left off." : "You're all caught up. Thank you for serving."}
        actions={<><LinkButton href="/tasks"><ListChecks size={16} />All my tasks</LinkButton><LinkButton href="/notifications"><Bell size={16} />{unread ? `${unread} unread` : "Notifications"}</LinkButton></>}
        progress={{ value: pct, label: "Your progress", caption: `${doneCount} of ${all.length} done · ${mine.length} open` }}
      />

      <div className="grid gap-7 lg:grid-cols-[1fr_320px]">
        <div className="space-y-7">
          {next && (
            <section aria-label="Next up" className="overflow-hidden rounded-xl border border-primary/25 bg-surface shadow-card">
              <div className="border-l-4 border-primary p-5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary"><Sparkles size={13} />{nextIsUrgent ? "Start here" : "Next up"}</p>
                <h2 className="mt-1.5 text-xl font-semibold leading-snug tracking-tight">{next.title}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-2">
                  <span className={cn("inline-flex items-center gap-1.5", isOverdue(next) && "font-medium text-danger")}><CalendarClock size={14} />{dueLabel(next.due)}</span>
                  <StatusBadge status={next.status} /><PriorityMark priority={next.priority} />
                </div>
                <Button variant="primary" className="mt-4" onClick={() => openDetail(next.id)}>Open task <ArrowRight size={15} /></Button>
              </div>
            </section>
          )}

          {rest.length > 0 && (
            <Section title="Also needs you" hint="Due soon, returned, or waiting for your OK.">
              <div className="space-y-2.5">{rest.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} />)}</div>
            </Section>
          )}

          {!next && rest.length === 0 && <EmptyState icon={<PartyPopper size={22} />} title="All caught up" body="You have nothing due soon. Thank you for serving." />}

          {claimable.length > 0 && (
            <Section title="Up for grabs" hint="Your team hasn't picked these up yet. Claim one to make it yours.">
              <div className="space-y-2.5">{claimable.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee />)}</div>
            </Section>
          )}
        </div>

        <aside className="space-y-7">
          {mine.length > 0 && (
            <Section title="Coming up" href="/tasks" hrefLabel="All tasks">
              <Card className="divide-y divide-line overflow-hidden">
                {[...mine].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5).map((t) => (
                  <button key={t.id} onClick={() => openDetail(t.id)} className="block w-full px-4 py-2.5 text-left hover:bg-surface-2">
                    <span className="block truncate text-sm font-medium">{t.title}</span>
                    <span className={cn("block text-xs", isOverdue(t) ? "font-medium text-danger" : "text-ink-3")}>{dueLabel(t.due)}</span>
                  </button>
                ))}
              </Card>
            </Section>
          )}
          {next && (
            <Card className="bg-gold-50/60 p-4">
              <p className="text-[13px] font-semibold text-gold">Heads up</p>
              <p className="mt-1 text-sm text-ink-2">Next deadline: <span className="font-semibold text-ink">{next.title}</span>, {dueLabel(next.due).toLowerCase()}.</p>
            </Card>
          )}
          <Link href="/tasks" className="hidden" aria-hidden />
        </aside>
      </div>
    </>
  );
}
