"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useStore } from "@/lib/store";
import type { WorkflowTemplate } from "@/lib/types";
import { Button, Field, Modal, Select, TextArea, TextInput } from "../ui";

/** The coming Sunday at 09:00, as a datetime-local value: a sensible default for a church. */
function nextSunday() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7));
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const dayLabel = (hours: number) => {
  const days = Math.round(Math.abs(hours) / 24);
  return days === 0 ? "On the day" : `${days} day${days === 1 ? "" : "s"} ${hours < 0 ? "before" : "after"}`;
};

export function StartWorkflowDialog({ template, onClose }: { template?: WorkflowTemplate; onClose: () => void }) {
  const { templates, units, startWorkflow } = useStore();
  const options = templates.filter((t) => t.status === "published" && (t.steps.length || t.parts.length));
  const [templateId, setTemplateId] = useState(template?.id ?? options[0]?.id ?? "");
  const chosen = templates.find((t) => t.id === templateId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(nextSunday);
  const [error, setError] = useState<string>();
  const router = useRouter();

  const dateLabel = date ? new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";
  // What starting creates: one list of tasks, or (for a combined plan) a list per department.
  const groups = !chosen ? [] : chosen.parts.length
    ? chosen.parts.map((id) => templates.find((t) => t.id === id)).filter((t): t is WorkflowTemplate => !!t).map((t) => ({ name: t.name, template: t }))
    : [{ name: "", template: chosen }];
  const total = groups.reduce((n, g) => n + g.template.steps.length, 0);
  const shownName = name || (chosen ? `${chosen.name}${dateLabel ? ` · ${dateLabel}` : ""}` : "");

  async function submit() {
    setError(undefined);
    if (!chosen) return setError("Choose a template with steps.");
    if (!date) return setError("Pick the date this happens.");
    const result = await startWorkflow({ templateId: chosen.id, name: shownName, description, date: new Date(date).toISOString() });
    if (result.ok) {
      onClose();
      const id = (result.data as { id?: string } | undefined)?.id;
      if (id) router.push(`/workflows/${id}`);
    } else setError(result.error);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Start a workflow"
      footer={
        <>
          {error && <p role="alert" className="w-full rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!chosen}>Start workflow</Button>
        </>
      }
    >
      <div className="space-y-4">
        {!options.length ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">No published template has steps yet. Add steps to a template first.</p>
        ) : (
          <>
            <Field label="Template">
              {(id) => (
                <Select id={id} value={templateId} onChange={(e) => { setTemplateId(e.target.value); setName(""); }}>
                  {options.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">{(id) => <TextInput id={id} maxLength={120} value={shownName} onChange={(e) => setName(e.target.value)} />}</Field>
              <Field label="When does it happen?" hint="Each step's due date is counted from here.">
                {(id) => <TextInput id={id} type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />}
              </Field>
            </div>
            <Field label="Description">{(id) => <TextArea id={id} className="min-h-[56px]" value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>

            {chosen && (
              <div>
                <p className="mb-2 text-[13px] font-medium">
                  {total} task{total === 1 ? "" : "s"} will be created{chosen.parts.length > 0 ? ` across ${groups.length} departments, with ${chosen.links.length} handoff${chosen.links.length === 1 ? "" : "s"} between them` : ""}
                </p>
                <div className="space-y-3">
                  {groups.map(({ name: dept, template: t }) => (
                    <div key={t.id}>
                      {dept && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-3">{dept}</p>}
                      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                        {t.steps.map((s) => {
                          const waits = s.dependsOn.map((k) => t.steps.find((o) => o.key === k)?.title).filter(Boolean);
                          const incoming = chosen.links.filter((l) => l.to === s.key);
                          return (
                            <li key={s.key} className="flex items-start justify-between gap-3 bg-surface px-3 py-2.5 text-sm">
                              <span className="min-w-0">
                                <span className="block truncate font-medium">{s.title}</span>
                                <span className="block truncate text-xs text-ink-3">
                                  {(s.unitId && units.find((u) => u.id === s.unitId)?.name) || "You"} · {t.stages[s.stage]}
                                </span>
                                {waits.length > 0 && <span className="mt-0.5 flex items-center gap-1 text-xs text-ink-3"><Lock size={11} />After {waits.join(", ")}</span>}
                                {incoming.map((l) => {
                                  const src = templates.flatMap((x) => x.steps.map((st) => ({ st, owner: x }))).find((x) => x.st.key === l.from);
                                  return <span key={l.id} className="mt-0.5 flex items-center gap-1 text-xs text-primary"><Lock size={11} />Needs {l.deliverable} from {src?.owner.name}</span>;
                                })}
                              </span>
                              <span className="shrink-0 text-xs text-ink-2">{dayLabel(s.dueOffsetHours)}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
