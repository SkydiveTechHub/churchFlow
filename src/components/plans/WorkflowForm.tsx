"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Workflow } from "@/lib/types";
import { Button, Field, Modal, Select, TextArea, TextInput } from "../ui";
import { DeleteButton } from "./DeleteButton";

export function WorkflowForm({ workflow, onClose }: { workflow?: Workflow; onClose: () => void }) {
  const { saveWorkflow, templates, tasks } = useStore();
  const [name, setName] = useState(workflow?.name ?? "");
  const [description, setDescription] = useState(workflow?.description ?? "");
  const [templateId, setTemplateId] = useState("");
  const [stages, setStages] = useState(() => (workflow?.stages ?? [{ name: "", taskIds: [] as string[] }]).map((s, key) => ({ ...s, key })));
  const [version] = useState(workflow?.version);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const used = new Set(stages.flatMap((s) => s.taskIds));
  const free = tasks.filter((t) => t.can?.manage && !used.has(t.id) && (!t.workflowId || t.workflowId === workflow?.id));
  const patch = (key: number, change: Partial<Workflow["stages"][number]>) => setStages((all) => all.map((s) => (s.key === key ? { ...s, ...change } : s)));

  function pickTemplate(id: string) {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    setStages(t.stages.map((stage, key) => ({ key, name: stage, taskIds: [] })));
    if (!name) setName(t.name);
    if (!description) setDescription(t.description);
  }

  async function submit() {
    if (!name.trim() || stages.some((s) => !s.name.trim())) return setError("Add a name, and name every stage.");
    setSaving(true);
    const result = await saveWorkflow({
      id: workflow?.id, version, templateId: templateId || undefined, name, description,
      stages: stages.map(({ name, taskIds }) => ({ name, taskIds })),
    });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal open onClose={onClose} title={workflow ? "Edit workflow" : "New workflow"} size="lg" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save"}</Button></>}>
      <div className="space-y-4">
        {!workflow && (
          <Field label="Start from" hint="Choosing a template replaces the stages below.">
            {(id) => (
              <Select id={id} value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
                <option value="">Blank workflow</option>
                {templates.filter((t) => t.status === "published").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            )}
          </Field>
        )}
        <Field label="Name" error={error}>{(id) => <TextInput id={id} data-autofocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Description">{(id) => <TextArea id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>

        {stages.map((s, i) => (
          <div key={s.key} className="space-y-2 rounded-xl border border-line bg-surface-2 p-3">
            <div className="flex gap-2">
              <TextInput aria-label={`Stage ${i + 1} name`} placeholder={`Stage ${i + 1}`} maxLength={120} value={s.name} onChange={(e) => patch(s.key, { name: e.target.value })} />
              <Button variant="ghost" aria-label={`Remove stage ${i + 1}`} disabled={stages.length === 1} onClick={() => setStages((all) => all.filter((x) => x.key !== s.key))}><X size={16} /></Button>
            </div>
            {s.taskIds.map((taskId) => {
              const title = tasks.find((t) => t.id === taskId)?.title ?? "Task";
              return (
                <div key={taskId} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{title}</span>
                  <Button size="sm" variant="ghost" aria-label={`Remove ${title}`} onClick={() => patch(s.key, { taskIds: s.taskIds.filter((x) => x !== taskId) })}><X size={14} /></Button>
                </div>
              );
            })}
            <Select aria-label={`Add a task to stage ${i + 1}`} value="" disabled={!free.length} onChange={(e) => patch(s.key, { taskIds: [...s.taskIds, e.target.value] })}>
              <option value="">{free.length ? "Add a task…" : "No tasks available to add"}</option>
              {free.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </Select>
          </div>
        ))}
        <Button size="sm" onClick={() => setStages((all) => [...all, { key: Math.max(-1, ...all.map((s) => s.key)) + 1, name: "", taskIds: [] }])}><Plus size={14} />Add stage</Button>
      </div>
    </Modal>
  );
}

/** A master workflow only has a delete action: its departments are edited on their own pages. */
export function MasterActions({ workflow }: { workflow: Workflow }) {
  const { deleteWorkflow } = useStore();
  const router = useRouter();
  return (
    <DeleteButton
      title="Delete this workflow and its departments?"
      body={`“${workflow.name}” and the workflows of all its departments will be removed. Their tasks are kept.`}
      onDelete={async () => {
        const result = await deleteWorkflow(workflow.id);
        if (result.ok) router.push("/workflows");
        return result;
      }}
    />
  );
}

export function WorkflowActions({ workflow }: { workflow: Workflow }) {
  const { deleteWorkflow } = useStore();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  return (
    <div className="flex gap-2">
      <Button size="sm" onClick={() => setEditing(true)}>Edit</Button>
      <DeleteButton
        title="Delete workflow?"
        body={`“${workflow.name}” and its stages will be removed. The tasks in it are kept.`}
        onDelete={async () => {
          const result = await deleteWorkflow(workflow.id);
          if (result.ok) router.push("/workflows");
          return result;
        }}
      />
      {editing && <WorkflowForm workflow={workflow} onClose={() => setEditing(false)} />}
    </div>
  );
}
