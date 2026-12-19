"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlarmClock, AlertTriangle, AtSign, BellOff, CalendarDays, CheckCheck, ClipboardList, Clock, GitPullRequestArrow, Inbox, MailQuestion, RotateCcw, SearchCheck, ShieldAlert, Unlock, UserPlus,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { visibleNotifications } from "@/components/shell/AppShell";
import { PushSetting } from "@/components/push/PushSetting";
import { Button, Card, EmptyState, PageHeader, Segmented, Toggle } from "@/components/ui";
import { cn, relativeTime } from "@/lib/utils";
import type { NotificationKind } from "@/lib/types";

const ICON: Record<NotificationKind, { icon: React.ReactNode; tone: string }> = {
  assignment: { icon: <ClipboardList size={16} />, tone: "bg-primary-50 text-primary" },
  reminder: { icon: <AlarmClock size={16} />, tone: "bg-info-50 text-info" },
  overdue: { icon: <Clock size={16} />, tone: "bg-danger-50 text-danger" },
  submission: { icon: <SearchCheck size={16} />, tone: "bg-violet-50 text-violet" },
  review: { icon: <RotateCcw size={16} />, tone: "bg-warn-50 text-warn" },
  blocker: { icon: <ShieldAlert size={16} />, tone: "bg-warn-50 text-warn" },
  unlock: { icon: <Unlock size={16} />, tone: "bg-ok-50 text-ok" },
  handoff: { icon: <GitPullRequestArrow size={16} />, tone: "bg-warn-50 text-warn" },
  event: { icon: <CalendarDays size={16} />, tone: "bg-primary-50 text-primary" },
  invitation: { icon: <MailQuestion size={16} />, tone: "bg-gold-50 text-gold" },
  coverage: { icon: <UserPlus size={16} />, tone: "bg-danger-50 text-danger" },
  readiness: { icon: <AlertTriangle size={16} />, tone: "bg-warn-50 text-warn" },
  mention: { icon: <AtSign size={16} />, tone: "bg-primary-50 text-primary" },
};

export default function NotificationsPage() {
  const { notifications, role, me, markRead, markAllRead } = useStore();
  const [tab, setTab] = useState<"all" | "unread" | "prefs">("all");
  const list = visibleNotifications(notifications, role, me).sort((a, b) => b.at.localeCompare(a.at));
  const unread = list.filter((n) => !n.read);
  const shown = tab === "unread" ? unread : list;
  const [prefs, setPrefs] = useState({ assignments: true, reminders: true, mentions: true, events: true, digest: false });

  return (
    <>
      <PageHeader title="Notifications" subtitle="Only what you need to act on." actions={unread.length > 0 && tab !== "prefs" ? <Button onClick={markAllRead}><CheckCheck size={16} />Mark all read</Button> : undefined} />
      <div className="mb-5"><Segmented label="Notifications view" value={tab} onChange={setTab} options={[{ value: "all", label: "All", count: list.length }, { value: "unread", label: "Unread", count: unread.length }, { value: "prefs", label: "Preferences" }]} /></div>

      {tab === "prefs" ? (
        <Card className="max-w-xl divide-y divide-line">
          <PushSetting />
          {([
            ["assignments", "New assignments", "When a task or role is assigned to you."],
            ["reminders", "Deadline reminders", "A gentle nudge before things are due. Never more than one a day per task."],
            ["mentions", "Mentions and replies", "When someone @mentions you in a task."],
            ["events", "Event invitations and changes", "Invitations, reschedules and cancellations."],
            ["digest", "Daily summary instead of individual alerts", "One short summary each morning."],
          ] as const).map(([k, label, hint]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-4 py-3.5">
              <div><p className="text-sm font-medium">{label}</p><p className="text-[13px] text-ink-3">{hint}</p></div>
              <Toggle checked={prefs[k]} onChange={(v) => setPrefs({ ...prefs, [k]: v })} label={label} />
            </div>
          ))}
        </Card>
      ) : shown.length ? (
        <Card className="divide-y divide-line overflow-hidden">
          {shown.map((n) => (
            <Link key={n.id} href={n.href} onClick={() => markRead(n.id)} className={cn("flex items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-surface-2", !n.read && "bg-primary-50/40")}>
              <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full", ICON[n.kind].tone)}>{ICON[n.kind].icon}</span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", n.read ? "font-medium" : "font-semibold")}>{n.title}</p>
                <p className="mt-0.5 text-[13px] text-ink-2">{n.body}</p>
                <p className="mt-1 text-xs text-ink-3">{relativeTime(n.at)}</p>
              </div>
              {!n.read && <span className="mt-2 flex items-center gap-1 text-[11px] font-medium text-primary"><span className="h-2 w-2 rounded-full bg-primary" />New</span>}
            </Link>
          ))}
        </Card>
      ) : (
        <EmptyState icon={tab === "unread" ? <Inbox size={22} /> : <BellOff size={22} />} title={tab === "unread" ? "You're all caught up" : "No notifications"} body="New assignments, reviews and event updates will show up here." />
      )}
    </>
  );
}
