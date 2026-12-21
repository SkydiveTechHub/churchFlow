"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Field, Modal, Select, Segmented, TextArea, TextInput, Toggle } from "../ui";
import type { EvidencePolicy, Priority } from "@/lib/types";
import { unitPath } from "@/lib/utils";

export function CreateTaskModal({ open, onClose, defaultEventId }: { open: boolean; onClose: () => void; defaultEventId?: string }) {
  if (!open) return null;
  return <Form key={defaultEventId ?? "x"} onClose={onClose} />;
}

function Form({ onClose }: { onClose: () => void }) {
  const { users, units, createTask, me, role, managedUnitIds } = useStore();
  const people = users.filter((u) => u.id === me.id || role === "admin" || u.memberships.some((m) => managedUnitIds.includes(m.unitId)));
  const teamUnits = units.filter((u) => u.parentId && !u.archived && managedUnitIds.includes(u.id));
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [kind, setKind] = useState<"user" | "team">("user");
  const [person, setPerson] = useState(me.id);
  const [team, setTeam] = useState(teamUnits[0]?.id ?? "");
  const [due, setDue] = useState(() => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 11) + "17:00");
  const [priority, setPriority] = useState<Priority>("medium");
  const [evidence, setEvidence] = useState<EvidencePolicy>("none");
  const [verify, setVerify] = useState(false);
  const [critical, setCritical] = useState(false);
  const [checklist, setChecklist] = useState("");
  const [err, setErr] = useState<string | undefined>(); // problem with the title field
  const [formErr, setFormErr] = useState<string | undefined>(); // problem saving (server/session)
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!title.trim()) { setErr("Give the task a short title."); return; }
    if (kind === "team" && !team) { setErr("Add a team under Organization first, or assign a person."); return; }
    if (!due) { setErr("Pick a due date."); return; }
    setFormErr(undefined);
    setSaving(true);
    const result = await createTask({
      title: title.trim(),
      instructions: instructions.trim(),
      assignment: { kind, id: kind === "user" ? person : team },
      due: `${due}:00Z`,
      priority,
      evidencePolicy: evidence,
      requiresVerification: verify,
      critical,
      checklist: checklist.split("\n").map((s) => s.trim()).filter(Boolean),
    });
    setSaving(false);
    if (result.ok) onClose();
    else setFormErr(result.error);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New task"
      size="lg"
      footer={
        <>
          {formErr && <p role="alert" className="w-full rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{formErr}</p>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Create task"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="What needs to be done?" error={err}>
          {(id) => <TextInput id={id} data-autofocus value={title} onChange={(e) => { setTitle(e.target.value); setErr(undefined); }} placeholder="e.g. Set up stage lighting" />}
        </Field>
        <Field label="Instructions" hint="Optional. Say what “done” looks like.">
          {(id) => <TextArea id={id} value={instructions} onChange={(e) => setInstructions(e.target.value)} />}
        </Field>

        <div>
          <p className="mb-1.5 text-[13px] font-medium">Assign to</p>
          <div className="mb-2"><Segmented label="Assignee type" value={kind} onChange={setKind} options={[{ value: "user", label: "A person" }, { value: "team", label: "A team" }]} /></div>
          {kind === "user" ? (
            <Select aria-label="Person" value={person} onChange={(e) => setPerson(e.target.value)}>
              {people.map((u) => <option key={u.id} value={u.id}>{u.name}{u.id === me.id ? " (me)" : ""}</option>)}
            </Select>
          ) : (
            <>
              <Select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)}>
                {teamUnits.map((u) => <option key={u.id} value={u.id}>{unitPath(units, u.id)}</option>)}
              </Select>
              <p className="mt-1.5 text-xs text-ink-3">Team members can claim this task. Whoever claims it becomes accountable.</p>
            </>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Due">{(id) => <TextInput id={id} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
          <Field label="Priority">
            {(id) => (
              <Select id={id} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
              </Select>
            )}
          </Field>
        </div>

        <Field label="Checklist" hint="One item per line. Optional.">
          {(id) => <TextArea id={id} value={checklist} onChange={(e) => setChecklist(e.target.value)} placeholder={"Charge batteries\nPack tripods"} className="min-h-[72px]" />}
        </Field>

        <div className="rounded-xl border border-line bg-surface-2 p-3.5 space-y-3">
          <Field label="Evidence">
            {(id) => (
              <Select id={id} value={evidence} onChange={(e) => setEvidence(e.target.value as EvidencePolicy)}>
                <option value="none">Not needed</option><option value="optional">Optional</option><option value="required">Required before finishing</option>
              </Select>
            )}
          </Field>
          <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Needs review</p><p className="text-xs text-ink-3">A leader approves before it counts as complete.</p></div><Toggle checked={verify} onChange={setVerify} label="Needs review" /></div>
          <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Critical for the event</p><p className="text-xs text-ink-3">Unfinished critical tasks lower event readiness.</p></div><Toggle checked={critical} onChange={setCritical} label="Critical" /></div>
        </div>
      </div>
    </Modal>
  );
}
