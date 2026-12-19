"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus, TriangleAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, Card, EmptyState, LinkButton, PageHeader, Segmented, Select } from "@/components/ui";
import { EventCard } from "@/components/events/EventCard";
import { cn, dayKey, eventReadiness, eventsOverlap, fmtMonthYear, fmtTime, nowIso } from "@/lib/utils";
import type { ChurchEvent } from "@/lib/types";

export default function EventsPage() {
  const { role, events } = useStore();
  const [view, setView] = useState<"agenda" | "calendar">("agenda");
  const [status, setStatus] = useState("");
  const [vis, setVis] = useState("");
  const [month, setMonth] = useState(0); // offset from Nov 2026
  const [selected, setSelected] = useState(dayKey(nowIso()));
  const canCreate = role !== "worker";

  const filtered = useMemo(
    () => events.filter((e) => (!status || e.status === status) && (!vis || e.visibility === vis)).sort((a, b) => a.start.localeCompare(b.start)),
    [events, status, vis],
  );
  const upcoming = filtered.filter((e) => e.end >= nowIso() && e.status !== "completed");
  const past = filtered.filter((e) => e.end < nowIso() || e.status === "completed");

  return (
    <>
      <PageHeader
        title="Events"
        subtitle="Every service, meeting and program, with the work behind it."
        actions={canCreate ? <LinkButton href="/events/new" variant="primary"><Plus size={16} />New event</LinkButton> : undefined}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented label="View" value={view} onChange={setView} options={[{ value: "agenda", label: "Agenda", icon: <List size={14} /> }, { value: "calendar", label: "Calendar", icon: <CalendarDays size={14} /> }]} />
        <div className="ml-auto flex gap-2">
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-36"><option value="">All statuses</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></Select>
          <Select aria-label="Filter by visibility" value={vis} onChange={(e) => setVis(e.target.value)} className="w-36"><option value="">All visibility</option><option value="church">Church-wide</option><option value="department">Department</option><option value="team">Team</option><option value="restricted">Restricted</option></Select>
        </div>
      </div>

      {view === "agenda" ? (
        <div className="space-y-8">
          <AgendaGroup title="Upcoming" events={upcoming} all={events} />
          {past.length > 0 && <AgendaGroup title="Past" events={past} all={events} muted />}
          {!filtered.length && <EmptyState icon={<CalendarDays size={22} />} title="No events match" body="Try removing a filter, or create a new event." />}
        </div>
      ) : (
        <CalendarView events={filtered} month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} />
      )}
    </>
  );
}

function AgendaGroup({ title, events, all, muted }: { title: string; events: ChurchEvent[]; all: ChurchEvent[]; muted?: boolean }) {
  if (!events.length) return null;
  // group by week-ish heading: day
  const byDay = events.reduce<Record<string, ChurchEvent[]>>((acc, e) => { (acc[dayKey(e.start)] ||= []).push(e); return acc; }, {});
  return (
    <section className={cn(muted && "opacity-80")}>
      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-ink-3">{title}</h2>
      <div className="space-y-3">
        {Object.entries(byDay).map(([day, list]) => (
          <div key={day} className="space-y-3">
            {list.map((e) => {
              const clash = all.filter((o) => o.id !== e.id && o.status !== "cancelled" && o.status !== "draft" && eventsOverlap(e, o));
              return (
                <div key={e.id}>
                  <EventCard event={e} />
                  {(e.conflicts?.length || clash.length > 0) && e.status !== "completed" && (
                    <p className="mt-1.5 flex items-start gap-1.5 px-1 text-[13px] text-warn"><TriangleAlert size={14} className="mt-0.5 shrink-0" />Possible clash: {clash.map((c) => c.name).join(", ") || "venue overlap"}. Check before going ahead.</p>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

function CalendarView({ events, month, setMonth, selected, setSelected }: { events: ChurchEvent[]; month: number; setMonth: (n: number) => void; selected: string; setSelected: (s: string) => void }) {
  const { tasks, users, units } = useStore();
  const first = new Date(Date.UTC(2026, 10 + month, 1));
  const label = fmtMonthYear(first.toISOString());
  const startOffset = (first.getUTCDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(Date.UTC(2026, 11 + month, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(startOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(Date.UTC(2026, 10 + month, i + 1)).toISOString().slice(0, 10))];
  while (cells.length % 7) cells.push(null);
  const byDay = events.reduce<Record<string, ChurchEvent[]>>((acc, e) => { (acc[dayKey(e.start)] ||= []).push(e); return acc; }, {});
  const today = dayKey(nowIso());
  const dot = (e: ChurchEvent) => {
    if (e.status === "draft") return "bg-ink-3";
    if (e.status === "completed" || e.status === "cancelled") return "bg-line-strong";
    const s = eventReadiness(e, tasks, users, units).state;
    return s === "ready" ? "bg-ok" : s === "not_ready" ? "bg-danger" : s === "at_risk" ? "bg-warn" : "bg-primary";
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-display text-lg font-semibold">{label}</h2>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => setMonth(month - 1)} disabled={month <= -1}><ChevronLeft size={16} /></Button>
            <Button variant="ghost" size="sm" onClick={() => { setMonth(0); setSelected(today); }}>Today</Button>
            <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => setMonth(month + 1)} disabled={month >= 2}><ChevronRight size={16} /></Button>
          </div>
        </div>
        <div className="grid grid-cols-7 border-b border-line bg-surface-2 text-center text-[11px] font-semibold uppercase tracking-wide text-ink-3">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const list = d ? byDay[d] ?? [] : [];
            const isSel = d === selected;
            return (
              <button
                key={i}
                disabled={!d}
                onClick={() => d && setSelected(d)}
                aria-label={d ? `${d}, ${list.length} events` : undefined}
                aria-pressed={isSel}
                className={cn("min-h-[64px] border-b border-r border-line p-1.5 text-left align-top transition-colors sm:min-h-[92px]", !d && "bg-surface-2/60", d && "hover:bg-primary-50/50", isSel && "bg-primary-50")}
              >
                {d && (
                  <>
                    <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full text-[13px]", d === today ? "bg-primary font-semibold text-white" : "text-ink-2")}>{+d.slice(8)}</span>
                    <div className="mt-1 hidden space-y-0.5 sm:block">
                      {list.slice(0, 2).map((e) => (
                        <div key={e.id} className="flex items-center gap-1 truncate rounded bg-black/[0.04] px-1 py-0.5 text-[11px] font-medium"><span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dot(e))} /><span className="truncate">{e.name}</span></div>
                      ))}
                      {list.length > 2 && <p className="px-1 text-[11px] text-ink-3">+{list.length - 2} more</p>}
                    </div>
                    <div className="mt-1 flex gap-0.5 sm:hidden">{list.slice(0, 3).map((e) => <span key={e.id} className={cn("h-1.5 w-1.5 rounded-full", dot(e))} />)}</div>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-ink-3">
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-ok" />Ready</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-warn" />At risk</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-danger" />Not ready</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-primary" />In progress</span>
          <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-ink-3" />Draft</span>
        </p>
      </Card>

      <aside>
        <h3 className="mb-3 text-[15px] font-semibold">{new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(selected))}</h3>
        {(byDay[selected] ?? []).length ? (
          <div className="space-y-3">{byDay[selected].map((e) => <Link key={e.id} href={`/events/${e.id}`} className="block rounded-xl border border-line bg-surface p-3.5 shadow-card hover:border-primary/40"><div className="flex items-center gap-2"><span className={cn("h-2.5 w-2.5 rounded-full", dot(e))} /><p className="font-semibold">{e.name}</p></div><p className="mt-0.5 text-[13px] text-ink-2">{fmtTime(e.start)}–{fmtTime(e.end)} · {e.venue}</p></Link>)}</div>
        ) : <p className="rounded-xl border border-dashed border-line-strong p-5 text-center text-sm text-ink-3">No events on this day.</p>}
      </aside>
    </div>
  );
}
