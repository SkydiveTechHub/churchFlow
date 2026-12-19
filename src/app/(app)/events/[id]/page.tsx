"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle, ArrowLeft, Bell, CalendarClock, CheckCircle2, ChevronRight, Lock, LockOpen, MapPin, Plus, ShieldCheck, TriangleAlert, UserPlus, Users, XCircle,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useQuickCreate } from "@/components/shell/AppShell";
import { Avatar, AvatarStack, Badge, Button, Card, EmptyState, Modal, Progress, SectionTitle, Select, Tabs, TextArea, Field } from "@/components/ui";
import { CoverageBadge, EventStatusBadge, ReadinessBadge, RsvpBadge } from "@/components/status";
import { TaskCard } from "@/components/tasks/TaskCard";
import { RsvpButtons } from "@/components/events/RsvpButtons";
import { cn, eventReadiness, eventsOverlap, fmtDateLong, fmtDateTime, fmtTime, isMine, relativeTime, rsvpCounts, VISIBILITY_LABEL } from "@/lib/utils";
import type { EventPhase } from "@/lib/types";

type Tab = "overview" | "work" | "people" | "coverage" | "history";

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const { openDetail, openTask } = useQuickCreate();
  const [tab, setTab] = useState<Tab>("overview");
  const [cancel, setCancel] = useState(false);
  const [reason, setReason] = useState("");
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [pick, setPick] = useState("");

  const event = s.events.find((e) => e.id === id);
  if (!event) return <EmptyState icon={<AlertTriangle size={22} />} title="Event not found" body="It may have been removed, or you may not have access." action={<Link href="/events"><Button>Back to events</Button></Link>} />;

  const isLeader = s.role !== "worker";
  const r = eventReadiness(event, s.tasks, s.users, s.units);
  const rc = rsvpCounts(event);
  const organizer = s.users.find((u) => u.id === event.organizerId);
  const myPart = event.participants.find((p) => p.userId === s.me.id);
  const work = s.tasks.filter((t) => t.eventId === event.id);
  const visibleWork = isLeader ? work : work.filter((t) => isMine(t, s.me, s.units));
  const clashes = s.events.filter((o) => o.id !== event.id && o.status !== "cancelled" && o.status !== "draft" && eventsOverlap(event, o));
  const live = event.status === "scheduled" || event.status === "in_progress";
  const unanswered = rc.unanswered;
  const visibleParticipants = isLeader ? event.participants : event.participants.filter((p) => p.userId === s.me.id);

  const phases: { key: EventPhase; label: string; hint: string }[] = [
    { key: "before", label: "Before", hint: "Preparation" },
    { key: "during", label: "During", hint: "Live operations" },
    { key: "after", label: "After", hint: "Follow-through" },
  ];

  return (
    <>
      <Link href="/events" className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink-2 hover:text-ink"><ArrowLeft size={14} />Events</Link>

      {/* Header */}
      <header className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <EventStatusBadge status={event.status} />
          {live && <ReadinessBadge state={r.state} />}
          <Badge tone="neutral">{VISIBILITY_LABEL[event.visibility]}</Badge>
          {event.templateName && <Badge tone="primary">{event.templateName}</Badge>}
        </div>
        <h1 className="mt-2 font-display text-[30px] font-semibold leading-tight tracking-tight sm:text-[36px]">{event.name}</h1>
        <p className="mt-1 text-ink-2">{fmtDateLong(event.start)} · {fmtTime(event.start)}–{fmtTime(event.end)}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-2">
          <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{event.venue}</span>
          <span className="inline-flex items-center gap-1.5">Organizer <Avatar user={organizer} size={20} /> {organizer?.name}</span>
        </p>

        {isLeader && event.status !== "cancelled" && event.status !== "completed" && (
          <div className="mt-4 flex flex-wrap gap-2">
            {event.status === "draft" && <Button variant="primary" onClick={() => s.scheduleEvent(event.id)}><CalendarClock size={16} />Schedule event</Button>}
            {live && <Button onClick={() => openTask({ eventId: event.id })}><Plus size={16} />Add task</Button>}
            {live && <Button onClick={() => s.remindUnanswered(event.id)} disabled={!unanswered}><Bell size={16} />Remind {unanswered || ""} unanswered</Button>}
            {live && (event.responsesClosed
              ? <Button onClick={() => s.setResponsesClosed(event.id, false)}><LockOpen size={16} />Reopen responses</Button>
              : <Button onClick={() => s.setResponsesClosed(event.id, true)}><Lock size={16} />Close responses</Button>)}
            <Button variant="ghost" onClick={() => setCancel(true)} className="text-danger hover:bg-danger-50"><XCircle size={16} />Cancel event</Button>
          </div>
        )}
      </header>

      {event.status === "cancelled" && <div className="mb-5 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-50 p-3.5 text-sm text-danger"><XCircle size={16} className="mt-0.5" />This event was cancelled. Its history is kept for reference.</div>}

      {/* Conflicts: warn, never block */}
      {(event.conflicts?.length || clashes.length > 0) && live && (
        <div className="mb-5 rounded-xl border border-warn/30 bg-warn-50 p-3.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-warn"><TriangleAlert size={15} />Scheduling overlap</p>
          <ul className="mt-1 space-y-1 text-sm text-ink">
            {event.conflicts?.map((c) => <li key={c}>{c}</li>)}
            {clashes.filter((c) => !event.conflicts?.length).map((c) => <li key={c.id}>Overlaps with <b className="font-medium">{c.name}</b> ({fmtTime(c.start)}–{fmtTime(c.end)}{c.venue === event.venue ? `, same venue: ${c.venue}` : ""}).</li>)}
          </ul>
          <p className="mt-1.5 text-xs text-ink-2">Overlaps aren&apos;t blocked. This warning is kept in the event history.</p>
        </div>
      )}

      {/* Worker RSVP card */}
      {myPart && live && (
        <Card className="mb-5 p-4">
          <p className="mb-2.5 text-sm font-semibold">Can you make it?{event.responseDeadline && !event.responsesClosed && <span className="ml-2 text-[13px] font-normal text-ink-3">Reply by {fmtDateTime(event.responseDeadline)}</span>}</p>
          <RsvpButtons event={event} userId={s.me.id} />
        </Card>
      )}

      <Tabs label="Event sections" value={tab} onChange={setTab} options={[
        { value: "overview", label: "Overview" },
        { value: "work", label: "Work", count: visibleWork.length },
        { value: "people", label: "People", count: isLeader ? event.participants.length : undefined },
        { value: "coverage", label: "Coverage", count: event.coverage.length || undefined },
        { value: "history", label: "History", count: event.changes.length || undefined },
      ]} />

      <div className="pt-5">
        {/* ---------- Overview ---------- */}
        {tab === "overview" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
            <div className="space-y-5">
              <p className="text-[15px] leading-relaxed text-ink-2">{event.description}</p>

              {live && isLeader && (
                <section>
                  <SectionTitle title="Why this readiness?" hint="Percent complete never hides an unresolved critical task." />
                  <Card className={cn("overflow-hidden", r.state === "not_ready" && "border-danger/30", r.state === "at_risk" && "border-warn/30")}>
                    <div className="flex items-center gap-4 border-b border-line bg-surface-2 px-4 py-3">
                      <ReadinessBadge state={r.state} />
                      <div className="min-w-0 flex-1">
                        <Progress value={r.critical.total ? (r.critical.done / r.critical.total) * 100 : 0} tone={r.state === "ready" ? "ok" : r.state === "not_ready" ? "danger" : "warn"} label="Critical tasks done" />
                      </div>
                      <span className="shrink-0 text-xs text-ink-2">{r.critical.done}/{r.critical.total} critical · {r.pct}% of all work</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {r.reasons.map((x, i) => (
                        <li key={i} className="flex items-start gap-3 px-4 py-3">
                          {x.severity === "ok" ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <AlertTriangle size={17} className={cn("mt-0.5 shrink-0", x.severity === "critical" ? "text-danger" : "text-warn")} />}
                          <div className="min-w-0 flex-1 text-sm">
                            <p>{x.text}</p>
                            {(x.owner || x.next) && <p className="mt-0.5 text-[13px] text-ink-2">{x.owner && <>Owner: <b className="font-medium">{x.owner}</b>. </>}{x.next && <>Next: {x.next}.</>}</p>}
                          </div>
                          {x.taskId && <button onClick={() => openDetail(x.taskId!)} className="flex shrink-0 items-center gap-0.5 text-[13px] font-medium text-primary hover:underline">Open<ChevronRight size={14} /></button>}
                        </li>
                      ))}
                    </ul>
                  </Card>
                </section>
              )}

              {!isLeader && live && (
                <Card className="p-4 text-sm text-ink-2"><ShieldCheck size={16} className="mb-1 text-primary" />You can see this event and the tasks assigned to you. Other work and the full guest list are visible to leaders.</Card>
              )}
            </div>

            <aside className="space-y-5">
              <Card className="p-4">
                <p className="text-[13px] font-medium text-ink-2">Responses</p>
                <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-black/[0.06]" role="img" aria-label={`${rc.confirmed} confirmed, ${rc.unsure} unsure, ${rc.declined} declined, ${rc.unanswered} no reply`}>
                  {event.participants.length > 0 && <>
                    <span className="bg-ok" style={{ width: `${(rc.confirmed / event.participants.length) * 100}%` }} />
                    <span className="bg-warn" style={{ width: `${(rc.unsure / event.participants.length) * 100}%` }} />
                    <span className="bg-danger" style={{ width: `${(rc.declined / event.participants.length) * 100}%` }} />
                  </>}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-[13px]">
                  <dt className="text-ink-2">Confirmed</dt><dd className="text-right font-medium tabular-nums">{rc.confirmed}</dd>
                  <dt className="text-ink-2">Not sure</dt><dd className="text-right font-medium tabular-nums">{rc.unsure}</dd>
                  <dt className="text-ink-2">Declined</dt><dd className="text-right font-medium tabular-nums">{rc.declined}</dd>
                  <dt className="text-ink-2">No reply yet</dt><dd className="text-right font-medium tabular-nums">{rc.unanswered}</dd>
                </dl>
                <p className="mt-3 border-t border-line pt-2.5 text-xs text-ink-3">{event.responsesClosed ? "Responses are closed." : event.responseDeadline ? `Reply by ${fmtDateTime(event.responseDeadline)}. No reply is never treated as a decline.` : "No response deadline set."}</p>
              </Card>
              <Card className="p-4">
                <p className="mb-2 text-[13px] font-medium text-ink-2">Invited groups</p>
                <div className="flex flex-wrap gap-1.5">{event.invitedUnits.length ? event.invitedUnits.map((u) => <Badge key={u} tone="neutral">{s.units.find((x) => x.id === u)?.name}</Badge>) : <span className="text-sm text-ink-3">No one invited yet.</span>}</div>
              </Card>
            </aside>
          </div>
        )}

        {/* ---------- Work ---------- */}
        {tab === "work" && (
          <div className="space-y-7">
            {!isLeader && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">Showing tasks assigned to you. Seeing an event doesn&apos;t open up everyone else&apos;s work.</p>}
            {phases.map((ph) => {
              const list = visibleWork.filter((t) => t.phase === ph.key);
              return (
                <section key={ph.key}>
                  <SectionTitle title={`${ph.label} · ${ph.hint}`} hint={`${list.filter((t) => t.status === "completed").length} of ${list.length} done`} />
                  {list.length ? <div className="grid gap-3 lg:grid-cols-2">{list.map((t) => <TaskCard key={t.id} task={t} onOpen={openDetail} showAssignee={isLeader} />)}</div> : <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-ink-3">No tasks in this phase.</p>}
                </section>
              );
            })}
          </div>
        )}

        {/* ---------- People ---------- */}
        {tab === "people" && (
          visibleParticipants.length ? (
            <Card className="divide-y divide-line">
              {visibleParticipants.map((p) => {
                const u = s.users.find((x) => x.id === p.userId)!;
                return (
                  <div key={p.userId} className="flex items-center gap-3 px-4 py-3">
                    <Avatar user={u} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.name}{p.userId === s.me.id && <span className="ml-1.5 text-ink-3">(you)</span>}</p>
                      <p className="truncate text-xs text-ink-3">Invited via {p.via.join(" + ")}{p.via.length > 1 && " · one record"}{p.reason ? ` · “${p.reason}”` : ""}</p>
                    </div>
                    <div className="text-right"><RsvpBadge response={p.response} />{p.respondedAt && <p className="mt-0.5 text-[11px] text-ink-3">{relativeTime(p.respondedAt)}{p.history.length > 1 ? ` · changed ${p.history.length - 1}×` : ""}</p>}</div>
                  </div>
                );
              })}
            </Card>
          ) : <EmptyState icon={<Users size={22} />} title="No participants yet" body="Invite individuals, teams or whole departments. Team invitations become one record per person." />
        )}

        {/* ---------- Coverage ---------- */}
        {tab === "coverage" && (
          event.coverage.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {event.coverage.map((c) => {
                const people = c.assigned.map((id) => s.users.find((u) => u.id === id)!).filter(Boolean);
                return (
                  <Card key={c.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="font-semibold">{c.role}</p><p className="text-[13px] text-ink-2">{c.assigned.length} of {c.headcount} assigned</p></div>
                      <CoverageBadge c={c} />
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      {people.length ? <AvatarStack users={people} /> : <span className="text-sm text-ink-3">Nobody yet</span>}
                      {isLeader && c.assigned.length < c.headcount && <Button size="sm" onClick={() => { setAssignFor(c.id); setPick(""); }}><UserPlus size={14} />Assign</Button>}
                    </div>
                    {people.length > 0 && <p className="mt-2 text-xs text-ink-3">{people.map((p) => p.name.split(" ")[0]).join(", ")}</p>}
                  </Card>
                );
              })}
            </div>
          ) : <EmptyState icon={<Users size={22} />} title="No coverage roles defined" body="Add roles like Sound Operator or Camera Operator to see who's still needed." />
        )}

        {/* ---------- History ---------- */}
        {tab === "history" && (
          event.changes.length ? (
            <ol className="space-y-4">
              {[...event.changes].reverse().map((c) => (
                <li key={c.id}>
                  <Card className="p-4">
                    <p className="text-sm font-semibold">{c.summary}</p>
                    <p className="text-xs text-ink-3">{s.users.find((u) => u.id === c.by)?.name} · {fmtDateTime(c.at)}</p>
                    {c.fields?.map((f) => <p key={f.label} className="mt-2 text-sm"><span className="text-ink-2">{f.label}:</span> <span className="text-ink-3 line-through">{f.from}</span> <ChevronRight size={12} className="inline text-ink-3" /> <b className="font-medium">{f.to}</b></p>)}
                    {c.impacts && <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[13px] text-ink-2">{c.impacts.map((i) => <li key={i} className="flex gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-warn" />{i}</li>)}</ul>}
                  </Card>
                </li>
              ))}
            </ol>
          ) : <EmptyState icon={<CalendarClock size={22} />} title="No changes yet" body="Reschedules, venue changes and cancellations will be recorded here with who was notified." />
        )}
      </div>

      <Modal open={cancel} onClose={() => setCancel(false)} title="Cancel this event?" size="sm"
        footer={<><Button onClick={() => setCancel(false)}>Keep event</Button><Button variant="danger" disabled={!reason.trim()} onClick={() => { s.cancelEvent(event.id, reason.trim()); setCancel(false); }}>Cancel event</Button></>}>
        <p className="mb-3 text-sm text-ink-2">Everyone invited will be notified. Linked tasks stay as they are for you to review. They won&apos;t be deleted.</p>
        <Field label="Reason">{(id) => <TextArea id={id} data-autofocus value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </Modal>

      <Modal open={!!assignFor} onClose={() => setAssignFor(null)} title="Assign to role" size="sm"
        footer={<><Button onClick={() => setAssignFor(null)}>Cancel</Button><Button variant="primary" disabled={!pick} onClick={() => { s.assignCoverage(event.id, assignFor!, pick); setAssignFor(null); }}>Assign</Button></>}>
        <Field label="Who will cover it?" hint="Coverage is separate from tasks. You can link them later.">
          {(id) => <Select id={id} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose a person…</option>{s.users.filter((u) => u.status === "active").map((u) => {
            const conflict = s.events.some((o) => o.id !== event.id && eventsOverlap(o, event) && o.participants.some((p) => p.userId === u.id && p.response === "confirmed"));
            return <option key={u.id} value={u.id}>{u.name}{conflict ? " · has an overlapping event" : ""}</option>;
          })}</Select>}
        </Field>
      </Modal>
    </>
  );
}
