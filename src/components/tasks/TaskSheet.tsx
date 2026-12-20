"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, CalendarClock, Check, ClipboardCheck, ExternalLink, FileText, Flag, GitBranch, Link2, Lock, Paperclip, Plus, Send, ShieldAlert, StickyNote, Unlock, UserRoundPlus,
} from "lucide-react";
import { useStore } from "@/lib/store";
import type { Task } from "@/lib/types";
import { Avatar, Badge, Button, Checkbox, Field, Modal, Progress, Select, Sheet, SheetHeader, Tabs, TextArea, TextInput } from "../ui";
import { PriorityMark, StatusBadge, TaskFlags } from "../status";
import {
  activeBlocker, assigneeLabel, checklistProgress, cn, dayKey, downstream, dueLabel, fmtDateTime, isClosed, isOverdue, relativeTime, unitPath, waitingOn,
} from "@/lib/utils";

type Dlg = null | "blocker" | "resolve" | "return" | "evidence" | "reassign" | "due";

export function TaskSheet({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const s = useStore();
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [dlg, setDlg] = useState<Dlg>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | undefined>();

  const task = s.tasks.find((t) => t.id === taskId);
  if (!taskId || !task) return null;

  const isLeader = !!task.can?.manage;
  const mine = !!task.can?.work;
  const canWork = mine || isLeader;
  const blocker = activeBlocker(task);
  const waiting = waitingOn(task, s.tasks);
  const unlocks = downstream(task, s.tasks).filter((t) => t.dependsOn.includes(task.id));
  const cp = checklistProgress(task);
  const ev = task.eventId ? s.events.find((e) => e.id === task.eventId) : undefined;
  const wf = task.workflowId ? s.workflows.find((w) => w.id === task.workflowId) : undefined;
  const creator = s.users.find((u) => u.id === task.creatorId);
  const closed = isClosed(task);
  const overdue = isOverdue(task);
  const teamUnclaimed = task.assignment.kind === "team" && !task.assignment.accountableId;
  const needsAccept = task.requiresAcceptance && !task.accepted && mine;

  async function run(action: Promise<{ ok: boolean; error?: string }>) {
    const r = await action;
    setError(r.ok ? undefined : r.error);
  }

  /* ---- primary action ---- */
  let primary: React.ReactNode = null;
  if (!closed) {
    if (teamUnclaimed && (mine || isLeader)) primary = <Button variant="primary" size="lg" className="w-full" onClick={() => s.claimTask(task.id)}><UserRoundPlus size={18} />Claim this task</Button>;
    else if (needsAccept) primary = <Button variant="primary" size="lg" className="w-full" onClick={() => s.acceptTask(task.id)}><ClipboardCheck size={18} />Accept task</Button>;
    else if (task.status === "submitted") primary = isLeader
      ? <div className="flex gap-2"><Button size="lg" className="flex-1" onClick={() => setDlg("return")}>Return with feedback</Button><Button variant="primary" size="lg" className="flex-1" onClick={() => s.verifyTask(task.id)}>Approve</Button></div>
      : <p className="text-center text-sm text-ink-2">Submitted. Waiting for a leader to review.</p>;
    else if (canWork && task.status === "not_started") primary = <Button variant="primary" size="lg" className="w-full" disabled={waiting.length > 0} onClick={() => run(s.startTask(task.id))}>{waiting.length ? <><Lock size={16} />Waiting on earlier task</> : "Start work"}</Button>;
    else if (canWork && (task.status === "in_progress" || task.status === "returned")) {
      primary = (
        <div className="flex gap-2">
          {task.status === "returned" && <Button size="lg" onClick={() => run(s.startTask(task.id))}>Start revising</Button>}
          <Button variant="primary" size="lg" className="flex-1" disabled={task.status === "returned"} onClick={() => run(s.completeOrSubmit(task.id))}>
            {task.requiresVerification ? "Submit for review" : "Mark complete"}
          </Button>
        </div>
      );
    }
  }

  const nextHint =
    teamUnclaimed ? "Claim this task so your team knows it's covered."
    : needsAccept ? "Accept to confirm you can take this on."
    : task.status === "submitted" ? (isLeader ? "Review the work, then approve or return it with feedback." : "A leader is reviewing your work. Nothing to do.")
    : waiting.length ? "Waiting on an earlier task. You'll be able to start once it's done."
    : task.status === "not_started" ? "Start work when you're ready."
    : task.status === "returned" ? "Read the feedback below, then start revising."
    : task.status === "in_progress" ? (cp.total && cp.done < cp.total ? "Work through the checklist, then " + (task.requiresVerification ? "submit for review." : "mark it complete.") : task.requiresVerification ? "Submit for review when it's ready." : "Mark it complete when it's done.")
    : null;

  return (
    <>
      <Sheet open onClose={onClose} title={task.title} wide footer={primary ? <div className="space-y-2">{error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}{primary}</div> : undefined}>
        <SheetHeader onClose={onClose}>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <StatusBadge status={task.status} />
            <TaskFlags task={task} all={s.tasks} />
          </div>
          <h2 className="text-[22px] font-semibold leading-snug tracking-tight">{task.title}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
            <span className={cn("inline-flex items-center gap-1.5", overdue && "font-semibold text-danger")}><CalendarClock size={14} />{dueLabel(task.due)}</span>
            <PriorityMark priority={task.priority} />
            {ev && <Link href={`/events/${ev.id}`} className="inline-flex items-center gap-1 text-primary hover:underline"><Link2 size={13} />{ev.name}</Link>}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-5 px-5 py-4">
            <Stepper task={task} />
            {nextHint && !closed && <p className="-mt-2 rounded-xl bg-primary-50 px-3.5 py-2.5 text-sm text-primary"><b className="font-semibold">Next:</b> {nextHint}</p>}

            {/* Banners */}
            {task.status === "returned" && task.reviewFeedback && (
              <div className="rounded-xl border border-warn/30 bg-warn-50 p-3.5">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-warn"><Flag size={14} />Changes requested</p>
                <p className="mt-1 text-sm text-ink">{task.reviewFeedback}</p>
              </div>
            )}
            {blocker && (
              <div className="rounded-xl border border-warn/30 bg-warn-50 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-warn"><ShieldAlert size={14} />Blocked since {fmtDateTime(blocker.since)}</p>
                    <p className="mt-1 text-sm text-ink">{blocker.reason}</p>
                    {blocker.waitingOn && <p className="mt-1 text-[13px] text-ink-2">Waiting on: <b className="font-medium">{blocker.waitingOn}</b></p>}
                  </div>
                  {canWork && <Button size="sm" onClick={() => setDlg("resolve")}>Unblock</Button>}
                </div>
                {unlocks.length > 0 && <p className="mt-2 border-t border-warn/20 pt-2 text-[13px] text-ink-2">This is holding up <b className="font-medium">{downstream(task, s.tasks).length}</b> downstream {downstream(task, s.tasks).length === 1 ? "task" : "tasks"}.</p>}
              </div>
            )}
            {waiting.length > 0 && (
              <div className="rounded-xl border border-line bg-surface-2 p-3.5">
                <p className="flex items-center gap-1.5 text-sm font-semibold"><Lock size={14} />Not ready to start</p>
                <p className="mt-1 text-sm text-ink-2">This unlocks when <b className="font-medium text-ink">“{waiting[0].title}”</b> is {waiting[0].requiresVerification ? "verified" : "completed"}. That&apos;s normal sequencing, not a delay.</p>
              </div>
            )}
            {needsAccept && (
              <div className="rounded-xl border border-gold/30 bg-gold-50 p-3.5 text-sm"><b className="font-medium">{creator?.name}</b> assigned this to you. Accept to confirm you can take it on.</div>
            )}

            {/* Instructions */}
            <section>
              <h3 className="mb-1.5 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Instructions</h3>
              <p className="text-[15px] leading-relaxed text-ink">{task.instructions || <span className="text-ink-3">No instructions added.</span>}</p>
            </section>

            {/* Key facts */}
            <section className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl border border-line bg-surface-2 p-3.5 text-sm">
              <Fact label="Assigned to">
                <span className="flex items-center gap-1.5">{task.assignment.kind === "user" && <Avatar user={s.users.find((u) => u.id === task.assignment.id)} size={20} />}<span className="truncate">{assigneeLabel(task, s.users, s.units)}</span></span>
              </Fact>
              <Fact label="Due"><span className={cn(overdue && "font-medium text-danger")}>{dueLabel(task.due)}</span></Fact>
              <Fact label="Priority"><PriorityMark priority={task.priority} /></Fact>
              <Fact label="Team">{unitPath(s.units, task.unitId) || "Church"}</Fact>
              {ev && <Fact label="Event"><Link href={`/events/${ev.id}`} className="inline-flex items-center gap-1 text-primary hover:underline">{ev.name}<ArrowRight size={12} /></Link></Fact>}
              {wf && <Fact label="Workflow"><Link href={`/workflows/${wf.id}`} className="inline-flex items-center gap-1 text-primary hover:underline"><GitBranch size={12} />{wf.name}</Link></Fact>}
              <Fact label="Evidence">{{ none: "Not needed", optional: "Optional", required: "Required" }[task.evidencePolicy]}</Fact>
              <Fact label="Review">{task.requiresVerification ? "Leader approves" : "Not needed"}</Fact>
            </section>

            {/* Checklist */}
            {task.checklist.length > 0 && (
              <section>
                <div className="mb-2 flex items-center justify-between"><h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Checklist</h3><span className="text-[13px] tabular-nums text-ink-2">{cp.done} of {cp.total}</span></div>
                <Progress value={(cp.done / cp.total) * 100} tone={cp.done === cp.total ? "ok" : "primary"} className="mb-2" label="Checklist progress" />
                <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                  {task.checklist.map((c) => (
                    <li key={c.id}>
                      <label className={cn("flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2.5", !canWork && "cursor-default")}>
                        <Checkbox checked={c.done} label={c.text} disabled={!canWork || closed} onChange={() => s.toggleChecklist(task.id, c.id)} />
                        <span className={cn("text-[15px]", c.done && "text-ink-3 line-through decoration-ink-3/40")}>{c.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Evidence */}
            {(task.evidencePolicy !== "none" || task.evidence.length > 0) && (
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-3">Evidence {task.evidencePolicy === "required" && <span className="ml-1 normal-case tracking-normal text-warn">· required</span>}</h3>
                  {canWork && !closed && <Button size="sm" onClick={() => setDlg("evidence")}><Plus size={14} />Add</Button>}
                </div>
                {task.evidence.length ? (
                  <ul className="space-y-2">
                    {task.evidence.map((e) => (
                      <li key={e.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">{e.kind === "file" ? <FileText size={16} /> : e.kind === "link" ? <ExternalLink size={16} /> : <StickyNote size={16} />}</span>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{e.label}</p><p className="truncate text-xs text-ink-3">{e.kind === "note" ? e.value : e.kind === "link" ? e.value : "File"} · {s.users.find((u) => u.id === e.by)?.name} · {relativeTime(e.at)}</p></div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button disabled={!canWork || closed} onClick={() => setDlg("evidence")} className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line-strong p-4 text-left text-sm text-ink-2 hover:bg-surface-2 disabled:pointer-events-none"><Paperclip size={18} className="text-ink-3" /><span>No evidence yet. Add a link or note.</span></button>
                )}
              </section>
            )}

            {/* Dependencies */}
            {(task.dependsOn.length > 0 || unlocks.length > 0) && (
              <section>
                <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Dependencies</h3>
                <div className="space-y-2 text-sm">
                  {task.dependsOn.map((id) => { const d = s.tasks.find((t) => t.id === id); return d && <DepRow key={id} label="Needs first" title={d.title} done={d.status === "completed"} />; })}
                  {unlocks.map((d) => <DepRow key={d.id} label="Unlocks" title={d.title} done={false} icon={<Unlock size={13} />} />)}
                </div>
              </section>
            )}

            {/* Comments / Activity */}
            <section>
              <Tabs label="Task conversation" value={tab} onChange={setTab} options={[{ value: "comments", label: "Comments", count: task.comments.length }, { value: "activity", label: "History", count: task.activity.length }]} />
              {tab === "comments" ? (
                <div className="pt-3">
                  {task.comments.length === 0 && <p className="py-4 text-center text-sm text-ink-3">No comments yet. Use @ to mention someone.</p>}
                  <ul className="space-y-3">
                    {task.comments.map((c) => {
                      const u = s.users.find((x) => x.id === c.by);
                      return (
                        <li key={c.id} className="flex gap-2.5">
                          <Avatar user={u} size={30} />
                          <div className="min-w-0 flex-1 rounded-xl bg-surface-2 px-3 py-2">
                            <p className="text-[13px]"><b className="font-semibold">{u?.name}</b> <span className="text-ink-3">· {relativeTime(c.at)}</span></p>
                            <p className="mt-0.5 text-sm text-ink">{renderMentions(c.text)}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const text = comment.trim(); if (text) { setComment(""); void s.addComment(task.id, text); } }}>
                    <Avatar user={s.me} size={30} />
                    <TextInput aria-label="Add a comment" placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
                    <Button type="submit" variant="primary" aria-label="Send comment" disabled={!comment.trim()} className="w-10 shrink-0 px-0"><Send size={16} /></Button>
                  </form>
                </div>
              ) : (
                <ol className="mt-4 space-y-4 border-l-2 border-line pl-4">
                  {[...task.activity].reverse().map((a) => (
                    <li key={a.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-line-strong" />
                      <p className="text-sm"><b className="font-medium">{s.users.find((u) => u.id === a.by)?.name}</b> {a.action.toLowerCase()}</p>
                      {a.detail && <p className="text-[13px] text-ink-2">{a.detail}</p>}
                      <p className="text-xs text-ink-3">{fmtDateTime(a.at)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Secondary actions */}
            {!closed && (canWork || isLeader) && (
              <section className="flex flex-wrap gap-2 border-t border-line pt-4">
                {canWork && !blocker && task.status !== "submitted" && <Button size="sm" onClick={() => setDlg("blocker")}><ShieldAlert size={14} />Report a blocker</Button>}
                {isLeader && <Button size="sm" onClick={() => setDlg("due")}><CalendarClock size={14} />Change deadline</Button>}
                {isLeader && <Button size="sm" onClick={() => setDlg("reassign")}><UserRoundPlus size={14} />Reassign</Button>}
              </section>
            )}
          </div>
        </div>
      </Sheet>

      <TaskDialogs dlg={dlg} close={() => setDlg(null)} taskId={task.id} />
    </>
  );
}

function renderMentions(text: string) {
  return text.split(/(@[A-Z][a-z]+ [A-Z][a-z]+)/g).map((p, i) => p.startsWith("@") ? <span key={i} className="rounded bg-primary-50 px-1 font-medium text-primary">{p}</span> : p);
}

function Stepper({ task }: { task: Task }) {
  const steps = task.requiresVerification ? ["To do", "In progress", "In review", "Done"] : ["To do", "In progress", "Done"];
  const last = steps.length - 1;
  const cur = task.status === "completed" ? last : task.status === "submitted" ? 2 : task.status === "in_progress" || task.status === "returned" ? 1 : 0;
  return (
    <ol aria-label="Task progress" className="flex items-center">
      {steps.map((s, i) => {
        const done = i < cur || task.status === "completed";
        const active = i === cur && task.status !== "completed";
        return (
          <li key={s} aria-current={active ? "step" : undefined} className={cn("flex items-center", i < last && "flex-1")}>
            <span className="flex flex-col items-center gap-1">
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold", done ? "border-ok bg-ok text-white" : active ? (task.status === "returned" ? "border-warn bg-warn-50 text-warn" : "border-primary bg-primary text-white") : "border-line-strong bg-surface text-ink-3")}>
                {done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn("whitespace-nowrap text-[11px] font-medium", active ? "text-ink" : "text-ink-3")}>{task.status === "returned" && active ? "Revising" : s}</span>
            </span>
            {i < last && <span aria-hidden className={cn("mx-1.5 -mt-4 h-0.5 flex-1 rounded-full", i < cur || task.status === "completed" ? "bg-ok" : "bg-line-strong")} />}
          </li>
        );
      })}
    </ol>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0"><p className="text-xs text-ink-3">{label}</p><div className="mt-0.5 truncate font-medium">{children}</div></div>;
}

function DepRow({ label, title, done, icon }: { label: string; title: string; done: boolean; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line px-3 py-2">
      <span className="flex items-center gap-1 text-xs text-ink-3 w-[84px] shrink-0">{icon ?? <Link2 size={13} />}{label}</span>
      <span className="flex-1 truncate">{title}</span>
      {done && <Badge tone="ok">Done</Badge>}
    </div>
  );
}

/* ---------------- Dialogs ---------------- */

function TaskDialogs({ dlg, close, taskId }: { dlg: Dlg; close: () => void; taskId: string }) {
  const s = useStore();
  const task = s.tasks.find((t) => t.id === taskId)!;
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState("");
  const [kind, setKind] = useState<"link" | "note">("link");
  const [label, setLabel] = useState("");
  const [person, setPerson] = useState("");
  const [due, setDue] = useState(dayKey(task.due) + "T" + task.due.slice(11, 16));
  const done = () => { setText(""); setWaiting(""); setLabel(""); close(); };

  return (
    <>
      <Modal open={dlg === "blocker"} onClose={close} title="Report a blocker" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!text.trim()} onClick={async () => { const r = await s.raiseBlocker(task.id, text.trim(), waiting.trim() || undefined); if (r?.ok !== false) done(); }}>Report blocker</Button></>}>
        <p className="mb-3 text-sm text-ink-2">Blockers aren&apos;t a mark against you. They help leaders clear the way. Your status stays the same.</p>
        <div className="space-y-3">
          <Field label="What's in the way?">{(id) => <TextArea id={id} data-autofocus value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Waiting for the sermon title" />}</Field>
          <Field label="Waiting on (optional)">{(id) => <TextInput id={id} value={waiting} onChange={(e) => setWaiting(e.target.value)} placeholder="Person or item" />}</Field>
        </div>
      </Modal>

      <Modal open={dlg === "resolve"} onClose={close} title="Clear the blocker" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" onClick={async () => { const r = await s.resolveBlocker(task.id, text.trim() || "Resolved"); if (r?.ok !== false) done(); }}>Mark unblocked</Button></>}>
        <Field label="How was it resolved?" hint="Optional. Saved to the task history.">{(id) => <TextArea id={id} data-autofocus value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      </Modal>

      <Modal open={dlg === "return"} onClose={close} title="Return for revision" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!text.trim()} onClick={async () => { const r = await s.returnTask(task.id, text.trim()); if (r?.ok !== false) done(); }}>Return to worker</Button></>}>
        <Field label="What needs to change?" hint="Be specific. The worker sees this at the top of the task.">{(id) => <TextArea id={id} data-autofocus value={text} onChange={(e) => setText(e.target.value)} />}</Field>
      </Modal>

      <Modal open={dlg === "evidence"} onClose={close} title="Add evidence" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!text.trim()} onClick={async () => { const r = await s.addEvidence(task.id, { kind, label: label.trim() || (kind === "link" ? "Link" : "Note"), value: text.trim() }); if (r?.ok !== false) done(); }}>Add</Button></>}>
        <div className="space-y-3">
          <div role="radiogroup" aria-label="Evidence type" className="grid grid-cols-2 gap-2">
            {([["link", "Link", <ExternalLink key="l" size={16} />], ["note", "Note", <StickyNote key="n" size={16} />]] as const).map(([k, name, icon]) => (
              <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={cn("flex flex-col items-center gap-1 rounded-xl border p-3 text-[13px] font-medium", kind === k ? "border-primary bg-primary-50 text-primary" : "border-line text-ink-2 hover:bg-surface-2")}>{icon}{name}</button>
            ))}
          </div>
          <Field label="Label">{(id) => <TextInput id={id} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={kind === "link" ? "e.g. Sunday raw footage" : "e.g. Camera check result"} />}</Field>
          {kind === "link" && <Field label="Link">{(id) => <TextInput id={id} type="url" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://" />}</Field>}
          {kind === "note" && <Field label="Note">{(id) => <TextArea id={id} value={text} onChange={(e) => setText(e.target.value)} />}</Field>}
        </div>
      </Modal>

      <Modal open={dlg === "reassign"} onClose={close} title="Reassign task" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!person} onClick={async () => { const r = await s.reassignTask(task.id, person, text.trim() || "No reason given"); if (r?.ok !== false) done(); }}>Reassign</Button></>}>
        <div className="space-y-3">
          <Field label="New owner">{(id) => <Select id={id} value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Choose a person…</option>{s.users.filter((u) => s.role === "admin" || u.memberships.some((m) => s.managedUnitIds.includes(m.unitId))).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field>
          <Field label="Reason (optional)" hint="Saved in history. History of previous owners is kept.">{(id) => <TextInput id={id} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        </div>
      </Modal>

      <Modal open={dlg === "due"} onClose={close} title="Change deadline" size="sm"
        footer={<><Button onClick={close}>Cancel</Button><Button variant="primary" disabled={!due} onClick={async () => { const r = await s.extendDue(task.id, `${due}:00Z`, text.trim() || "Deadline adjusted"); if (r?.ok !== false) done(); }}>Save deadline</Button></>}>
        <div className="space-y-3">
          <Field label="New deadline">{(id) => <TextInput id={id} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
          <Field label="Reason (optional)">{(id) => <TextInput id={id} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        </div>
      </Modal>
    </>
  );
}
