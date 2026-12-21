"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useStore } from "@/lib/store";
import type { EvidencePolicy, Priority, TemplateStep, WorkflowTemplate } from "@/lib/types";
import { unitPath } from "@/lib/utils";
import { Button, Checkbox, Field, Modal, Segmented, Select, TextArea, TextInput, Toggle } from "../ui";

/** A step as it is edited: the due date is "N days before/after", which is saved as hours from the date. */
type Draft = Omit<TemplateStep, "dueOffsetHours" | "checklist"> & { days: number; when: "before" | "after"; checklist: string };

const newKey = () => crypto.randomUUID().slice(0, 8);

function toDraft(s: TemplateStep): Draft {
  const days = Math.round(Math.abs(s.dueOffsetHours) / 24);
  return { ...s, days, when: s.dueOffsetHours > 0 ? "after" : "before", checklist: s.checklist.join("\n") };
}

export function TemplateForm({ template, onClose }: { template?: WorkflowTemplate; onClose: () => void }) {
  const { saveTemplate, units, managedUnitIds, templates } = useStore();
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [status, setStatus] = useState<WorkflowTemplate["status"]>(template?.status ?? "published");
  const [stages, setStages] = useState(template?.stages.join("\n") ?? "");
  const [steps, setSteps] = useState<Draft[]>(() => (template?.steps ?? []).map(toDraft));
  // A combined plan is made of other templates (one per department) plus the handoffs between them.
  const usedAsPart = !!template && templates.some((t) => t.parts.includes(template.id));
  const [combined, setCombined] = useState((template?.parts.length ?? 0) > 0);
  const [parts, setParts] = useState<string[]>(template?.parts ?? []);
  const [links, setLinks] = useState<{ key: string; from: string; to: string; deliverable: string }[]>(() => (template?.links ?? []).map((l) => ({ key: l.id, from: l.from, to: l.to, deliverable: l.deliverable })));
  const candidates = templates.filter((t) => t.id !== template?.id && !t.parts.length && t.steps.length > 0);
  const chosen = candidates.filter((t) => parts.includes(t.id));
  const stepOptions = chosen.flatMap((t) => t.steps.map((s) => ({ key: s.key, templateId: t.id, label: s.title })));
  const departmentOf = (stepKey: string) => stepOptions.find((o) => o.key === stepKey)?.templateId;
  // Captured when the form opens, so a change made by someone else meanwhile is reported, not overwritten.
  const [version] = useState(template?.version);
  const [error, setError] = useState<string>(); // about the name
  const [formError, setFormError] = useState<string>(); // about saving
  const [saving, setSaving] = useState(false);

  const stageList = stages.split("\n").map((s) => s.trim()).filter(Boolean);
  // Admins plan for every team; a team lead plans for the teams they lead.
  const teams = units.filter((u) => u.parentId && !u.archived && managedUnitIds.includes(u.id));
  const patch = (key: string, change: Partial<Draft>) => setSteps((all) => all.map((s) => (s.key === key ? { ...s, ...change } : s)));
  const move = (index: number, by: -1 | 1) =>
    setSteps((all) => {
      const next = [...all];
      const j = index + by;
      if (j < 0 || j >= next.length) return all;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  const remove = (key: string) =>
    setSteps((all) => all.filter((s) => s.key !== key).map((s) => ({ ...s, dependsOn: s.dependsOn.filter((k) => k !== key) })));
  const add = () =>
    setSteps((all) => [
      ...all,
      { key: newKey(), title: "", instructions: "", stage: Math.max(0, Math.min(all.at(-1)?.stage ?? 0, stageList.length - 1)), unitId: teams[0]?.id, days: 0, when: "before", priority: "medium", evidencePolicy: "none", requiresVerification: false, critical: false, checklist: "", dependsOn: [] },
    ]);

  async function submit() {
    setFormError(undefined);
    if (!name.trim() || (!combined && !stageList.length)) return setError(combined ? "Add a name." : "Add a name and at least one stage.");
    if (combined) {
      if (parts.length < 2) return setFormError("Choose at least two departments to combine.");
      const bad = links.findIndex((l) => !l.from || !l.to || !l.deliverable.trim() || departmentOf(l.from) === departmentOf(l.to));
      if (bad >= 0) return setFormError(`Handoff ${bad + 1}: choose a step in two different departments and say what is handed over.`);
      setSaving(true);
      const result = await saveTemplate({
        id: template?.id, version, name, description, status, stages: ["Departments"], steps: [], parts,
        links: links.map(({ from, to, deliverable }) => ({ from, to, deliverable: deliverable.trim() })),
      });
      setSaving(false);
      if (result.ok) onClose();
      else setFormError(result.error);
      return;
    }
    const blank = steps.findIndex((s) => !s.title.trim());
    if (blank >= 0) return setFormError(`Give step ${blank + 1} a title, or remove it.`);
    setSaving(true);
    const result = await saveTemplate({
      id: template?.id, version, name, description, status, stages: stageList, parts: [], links: [],
      steps: steps.map(({ days, when, checklist, ...s }) => ({
        ...s,
        title: s.title.trim(),
        stage: Math.min(s.stage, stageList.length - 1),
        dueOffsetHours: (when === "before" ? -1 : 1) * Math.max(0, Math.round(days)) * 24,
        checklist: checklist.split("\n").map((c) => c.trim()).filter(Boolean),
      })),
    });
    setSaving(false);
    if (result.ok) onClose();
    else setFormError(result.error);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={template ? "Edit template" : "New template"}
      footer={
        <>
          {formError && <p role="alert" className="w-full rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{formError}</p>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name" error={error}>{(id) => <TextInput id={id} data-autofocus maxLength={120} value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} />}</Field>
        <Field label="Description">{(id) => <TextArea id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        {!template && !usedAsPart && (
          <Field label="Kind of plan" hint={combined ? "Combines the plans of several departments and says what they hand to each other." : "One team's plan, or a single flow of work."}>
            {() => <Segmented label="Kind of plan" value={combined ? "combined" : "single"} onChange={(v) => setCombined(v === "combined")} options={[{ value: "single", label: "Single plan" }, { value: "combined", label: "Combined (departments)" }]} />}
          </Field>
        )}
        {combined && (
          <>
            <div>
              <p className="text-[13px] font-medium">Departments</p>
              <p className="mb-2 text-xs text-ink-3">Pick the plans that run together. Each needs its own template with steps first.</p>
              {!candidates.length && <p className="rounded-xl border border-dashed border-line-strong px-4 py-5 text-center text-sm text-ink-3">No templates with steps yet. Create a template for each department, then come back.</p>}
              <div className="space-y-1.5">
                {candidates.map((t) => {
                  const toggle = () => { setParts((p) => (p.includes(t.id) ? p.filter((x) => x !== t.id) : [...p, t.id])); if (parts.includes(t.id)) { const gone = new Set(t.steps.map((s) => s.key)); setLinks((all) => all.filter((l) => !gone.has(l.from) && !gone.has(l.to))); } };
                  return (
                    <div key={t.id} className="flex items-center gap-2.5 text-sm">
                      <Checkbox label={t.name} checked={parts.includes(t.id)} onChange={toggle} />
                      <button type="button" onClick={toggle} className="min-w-0 truncate text-left">{t.name} <span className="text-xs text-ink-3">· {t.steps.length} steps{t.status !== "published" ? " · not published" : ""}</span></button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">Handoffs between departments</p>
                  <p className="text-xs text-ink-3">When one team needs something from another, the second step stays locked until the first is done, and that team is told.</p>
                </div>
                <Button size="sm" disabled={parts.length < 2} onClick={() => setLinks((all) => [...all, { key: newKey(), from: "", to: "", deliverable: "" }])}><Plus size={14} />Add handoff</Button>
              </div>
              {parts.length < 2 && <p className="text-xs text-ink-3">Choose at least two departments to add handoffs.</p>}
              <div className="space-y-3">
                {links.map((l, i) => (
                  <div key={l.key} className="space-y-2 rounded-xl border border-line bg-surface-2 p-3">
                    <div className="flex gap-2">
                      <TextInput aria-label={`Handoff ${i + 1}: what is handed over`} placeholder="What is handed over, e.g. Song lyrics" maxLength={200} value={l.deliverable} onChange={(e) => setLinks((all) => all.map((x) => (x.key === l.key ? { ...x, deliverable: e.target.value } : x)))} />
                      <Button variant="ghost" aria-label={`Remove handoff ${i + 1}`} onClick={() => setLinks((all) => all.filter((x) => x.key !== l.key))}><X size={16} /></Button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(["from", "to"] as const).map((side) => (
                        <Select key={side} aria-label={`Handoff ${i + 1} ${side === "from" ? "from" : "to"}`} value={l[side]} onChange={(e) => setLinks((all) => all.map((x) => (x.key === l.key ? { ...x, [side]: e.target.value } : x)))}>
                          <option value="">{side === "from" ? "From: the step that delivers" : "To: the step that waits"}</option>
                          {chosen.map((t) => (
                            <optgroup key={t.id} label={t.name}>
                              {t.steps.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
                            </optgroup>
                          ))}
                        </Select>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        {!combined && (<>
        <Field label="Stages" hint="One per line, in order. Steps are grouped under these.">{(id) => <TextArea id={id} value={stages} onChange={(e) => setStages(e.target.value)} placeholder={"Prepare\nRun\nFollow up"} />}</Field>

        <div>
          <div className="mb-2 flex items-end justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium">Steps</p>
              <p className="text-xs text-ink-3">Each step becomes a task when you start a workflow from this template.</p>
            </div>
            <Button size="sm" onClick={add} disabled={!stageList.length}><Plus size={14} />Add step</Button>
          </div>
          {!steps.length && <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">{stageList.length ? "No steps yet. Add the work this plan involves." : "Add your stages first, then add steps to them."}</p>}
          <div className="space-y-3">
            {steps.map((s, i) => (
              <div key={s.key} className="space-y-3 rounded-xl border border-line bg-surface-2 p-3">
                <div className="flex gap-2">
                  <TextInput aria-label={`Step ${i + 1} title`} placeholder={`Step ${i + 1}, e.g. Send song lyrics to projection`} maxLength={200} value={s.title} onChange={(e) => patch(s.key, { title: e.target.value })} />
                  <Button variant="ghost" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></Button>
                  <Button variant="ghost" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></Button>
                  <Button variant="ghost" aria-label={`Remove step ${i + 1}`} onClick={() => remove(s.key)}><X size={16} /></Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select aria-label={`Step ${i + 1} stage`} value={Math.min(s.stage, stageList.length - 1)} onChange={(e) => patch(s.key, { stage: Number(e.target.value) })}>
                    {stageList.map((st, n) => <option key={n} value={n}>{st}</option>)}
                  </Select>
                  <Select aria-label={`Step ${i + 1} team`} value={s.unitId ?? ""} onChange={(e) => patch(s.key, { unitId: e.target.value || undefined })}>
                    <option value="">Whoever starts the workflow</option>
                    {teams.map((u) => <option key={u.id} value={u.id}>{unitPath(units, u.id)}</option>)}
                    {s.unitId && !teams.some((u) => u.id === s.unitId) && <option value={s.unitId}>{unitPath(units, s.unitId) || "Another team"}</option>}
                  </Select>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ink-2">Due</span>
                  <TextInput aria-label={`Step ${i + 1} due days`} type="number" min={0} max={365} className="!w-20" value={s.days} onChange={(e) => patch(s.key, { days: Math.max(0, Number(e.target.value) || 0) })} />
                  <span className="text-ink-2">days</span>
                  <Select aria-label={`Step ${i + 1} before or after`} className="!w-28" value={s.when} onChange={(e) => patch(s.key, { when: e.target.value as Draft["when"] })}>
                    <option value="before">before</option><option value="after">after</option>
                  </Select>
                  <span className="text-ink-2">the workflow date</span>
                </div>
                <details className="group">
                  <summary className="cursor-pointer select-none text-[13px] font-medium text-primary">More options{s.dependsOn.length ? ` · waits on ${s.dependsOn.length}` : ""}</summary>
                  <div className="mt-3 space-y-3">
                    <Field label="Instructions">{(id) => <TextArea id={id} value={s.instructions} onChange={(e) => patch(s.key, { instructions: e.target.value })} />}</Field>
                    <Field label="Checklist" hint="One item per line.">{(id) => <TextArea id={id} className="min-h-[64px]" value={s.checklist} onChange={(e) => patch(s.key, { checklist: e.target.value })} />}</Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Priority">
                        {(id) => (
                          <Select id={id} value={s.priority} onChange={(e) => patch(s.key, { priority: e.target.value as Priority })}>
                            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option>
                          </Select>
                        )}
                      </Field>
                      <Field label="Evidence">
                        {(id) => (
                          <Select id={id} value={s.evidencePolicy} onChange={(e) => patch(s.key, { evidencePolicy: e.target.value as EvidencePolicy })}>
                            <option value="none">Not needed</option><option value="optional">Optional</option><option value="required">Required before finishing</option>
                          </Select>
                        )}
                      </Field>
                    </div>
                    <div className="flex items-center justify-between gap-3"><p className="text-sm">Needs review before it counts as done</p><Toggle checked={s.requiresVerification} onChange={(v) => patch(s.key, { requiresVerification: v })} label="Needs review" /></div>
                    <div className="flex items-center justify-between gap-3"><p className="text-sm">Critical</p><Toggle checked={s.critical} onChange={(v) => patch(s.key, { critical: v })} label="Critical" /></div>
                    {steps.length > 1 && (
                      <div>
                        <p className="mb-1.5 text-[13px] font-medium">Can&apos;t start until these are done</p>
                        <div className="space-y-1.5">
                          {steps.filter((o) => o.key !== s.key).map((o) => {
                            const label = `${o.title.trim() || `Step ${steps.indexOf(o) + 1}`}${o.unitId ? ` · ${units.find((u) => u.id === o.unitId)?.name ?? ""}` : ""}`;
                            const toggle = () => patch(s.key, { dependsOn: s.dependsOn.includes(o.key) ? s.dependsOn.filter((k) => k !== o.key) : [...s.dependsOn, o.key] });
                            return (
                              <div key={o.key} className="flex items-center gap-2 text-sm">
                                <Checkbox label={label} checked={s.dependsOn.includes(o.key)} onChange={toggle} />
                                <button type="button" onClick={toggle} className="min-w-0 truncate text-left">{label}</button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </details>
              </div>
            ))}
          </div>
        </div>
        </>)}

        <Field label="Status" hint="Only published templates can start a workflow.">
          {(id) => (
            <Select id={id} value={status} onChange={(e) => setStatus(e.target.value as WorkflowTemplate["status"])}>
              <option value="draft">Draft</option><option value="published">Published</option><option value="retired">Retired</option>
            </Select>
          )}
        </Field>
      </div>
    </Modal>
  );
}
