"use client";

import Link from "next/link";
import { AlertTriangle, MapPin, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { EventStatusBadge, ReadinessBadge } from "../status";
import { Progress } from "../ui";
import { cn, eventReadiness, fmtTime, rsvpCounts } from "@/lib/utils";
import type { ChurchEvent } from "@/lib/types";

export function DateTile({ iso, muted }: { iso: string; muted?: boolean }) {
  const d = new Date(iso);
  const mon = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" }).format(d);
  return (
    <div className={cn("flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border", muted ? "border-line bg-surface-2" : "border-primary-100 bg-primary-50")}>
      <span className={cn("text-[11px] font-semibold uppercase tracking-wide", muted ? "text-ink-3" : "text-primary")}>{mon}</span>
      <span className="font-display text-xl font-semibold leading-none">{d.getUTCDate()}</span>
    </div>
  );
}

export function EventCard({ event, showReasons = true }: { event: ChurchEvent; showReasons?: boolean }) {
  const { tasks, users, units } = useStore();
  const r = eventReadiness(event, tasks, users, units);
  const rc = rsvpCounts(event);
  const draft = event.status === "draft";
  const topReason = r.reasons.find((x) => x.severity !== "ok");

  return (
    <Link href={`/events/${event.id}`} className="block rounded-xl border border-line bg-surface p-4 shadow-card transition-all hover:border-primary/40 hover:shadow-md">
      <div className="flex gap-3.5">
        <DateTile iso={event.start} muted={draft} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-semibold">{event.name}</h3>
            <EventStatusBadge status={event.status} />
            {!draft && event.status !== "completed" && event.status !== "cancelled" && <ReadinessBadge state={r.state} />}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-2">
            <span>{fmtTime(event.start)}–{fmtTime(event.end)}</span>
            <span className="inline-flex items-center gap-1"><MapPin size={12} />{event.venue}</span>
            {event.participants.length > 0 && <span className="inline-flex items-center gap-1"><Users size={12} />{rc.confirmed}/{event.participants.length} confirmed</span>}
          </p>
          {!draft && r.critical.total > 0 && (
            <div className="mt-2.5 flex items-center gap-2.5">
              <Progress value={(r.critical.done / r.critical.total) * 100} tone={r.state === "ready" ? "ok" : r.state === "not_ready" ? "danger" : r.state === "at_risk" ? "warn" : "primary"} className="max-w-[180px]" label="Critical tasks complete" />
              <span className="text-xs text-ink-3">{r.critical.done}/{r.critical.total} critical tasks</span>
            </div>
          )}
          {showReasons && topReason && event.status !== "completed" && !draft && (
            <p className="mt-2 flex items-start gap-1.5 text-[13px] text-ink-2"><AlertTriangle size={13} className={cn("mt-0.5 shrink-0", topReason.severity === "critical" ? "text-danger" : "text-warn")} /><span className="line-clamp-2">{topReason.text}</span></p>
          )}
        </div>
      </div>
    </Link>
  );
}
