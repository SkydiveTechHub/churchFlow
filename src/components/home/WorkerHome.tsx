"use client";

import Link from "next/link";
import { ArrowRight, Bell, CheckCircle2, ListChecks, PartyPopper } from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate, visibleNotifications } from "../shell/AppShell";
import { Card, EmptyState } from "../ui";
import { TaskCard } from "../tasks/TaskCard";
import { Hero, HeroButton, QuickLinks, Ring, Section, greeting } from "./parts";
import { daysFromNow, dueLabel, fmtDateLong, isClosed, isMine, isOverdue, isWaiting, PRIORITY_ORDER, nowIso } from "@/lib/utils";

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
  const attention = needsYou.length;
  const firstName = me.name.split(" ")[0];

  return (
    <>
      <Hero
        eyebrow={fmtDateLong(nowIso())}
        title={`${greeting()}, ${firstName}`}
        subtitle={
          attention
            ? `${attention} ${attention === 1 ? "thing needs" : "things need"} your attention. Start with the highlighted task below.`
            : mine.length
              ? "Nothing is urgent. Pick up where you left off."
              : "You're all caught up. Thank you for serving."
        }
        actions={next ? <HeroButton solid onClick={() => openDetail(next.id)}>{nextIsUrgent ? "Start with the urgent one" : "Open next task"}<ArrowRight size={16} /></HeroButton> : <HeroButton solid href="/notifications">Notifications</HeroButton>}
        aside={
          <div className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur-sm">
            <Ring value={pct} size={84} stroke={8} onDark label="Tasks completed">
              <span className="font-display text-2xl font-semibold leading-none">{doneCount}</span>
              <span className="text-[10px] uppercase tracking-wide text-white/70">of {all.length}</span>
            </Ring>
            <div>
              <p className="text-sm font-semibold">Your progress</p>
              <p className="text-[13px] text-white/75">{mine.length} open across {me.memberships.length} {me.memberships.length === 1 ? "team" : "teams"}</p>
            </div>
          </div>
        }
      />

      <QuickLinks items={[
        { href: "/tasks", label: "All my tasks", icon: <ListChecks size={16} /> },
        { href: "/notifications", label: unread ? `${unread} unread` : "Notifications", icon: <Bell size={16} /> },
      ]} />

      <div className="grid gap-7 lg:grid-cols-[1fr_340px]">
        <div className="space-y-7">
          {next && (
            <Section title="Next up" hint={nextIsUrgent ? "This one needs you first." : "Your most important open task."}>
              <div className="rounded-2xl ring-2 ring-primary/25 ring-offset-2 ring-offset-bg"><TaskCard task={next} onOpen={openDetail} /></div>
            </Section>
          )}

          {rest.length > 0 && (
            <Section title="Also needs you" hint="Due soon, returned, or waiting for your OK.">
              <div className="space-y-3">{rest.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} />)}</div>
            </Section>
          )}

          {!next && rest.length === 0 && (
            <EmptyState icon={<PartyPopper size={22} />} title="All caught up" body="You have nothing due soon. Thank you for serving." />
          )}

          {claimable.length > 0 && (
            <Section title="Up for grabs" hint="Your team hasn't picked these up yet. Claim one to make it yours.">
              <div className="space-y-3">{claimable.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee />)}</div>
            </Section>
          )}

          {next && (
            <Link href="/tasks" className="lift flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3.5 text-sm font-semibold text-primary shadow-card">
              <span className="inline-flex items-center gap-2"><CheckCircle2 size={18} />See all {mine.length} open tasks</span><ArrowRight size={15} />
            </Link>
          )}
        </div>

        <aside className="space-y-7">
          {next && (
            <Card className="rounded-2xl bg-gold-50/60 p-4">
              <p className="text-[13px] font-semibold text-gold">Heads up</p>
              <p className="mt-1 text-sm text-ink-2">Next deadline: <span className="font-semibold text-ink">{next.title}</span>, {dueLabel(next.due).toLowerCase()}.</p>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
