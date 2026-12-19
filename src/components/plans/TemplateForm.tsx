"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { WorkflowTemplate } from "@/lib/types";
import { Button, Field, Modal, Select, TextArea, TextInput } from "../ui";

export function TemplateForm({ template, onClose }: { template?: WorkflowTemplate; onClose: () => void }) {
  const { saveTemplate } = useStore();
  const [name, setName] = useState(template?.name ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [status, setStatus] = useState<WorkflowTemplate["status"]>(template?.status ?? "published");
  const [stages, setStages] = useState(template?.stages.join("\n") ?? "");
  // Captured when the form opens, so a change made by someone else meanwhile is reported, not overwritten.
  const [version] = useState(template?.version);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  async function submit() {
    const list = stages.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!name.trim() || !list.length) return setError("Add a name and at least one stage.");
    setSaving(true);
    const result = await saveTemplate({ id: template?.id, version, name, description, status, stages: list });
    setSaving(false);
    if (result.ok) onClose();
    else setError(result.error);
  }

  return (
    <Modal open onClose={onClose} title={template ? "Edit template" : "New template"} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={submit} disabled={saving}>{saving ? "Saving…" : "Save"}</Button></>}>
      <div className="space-y-4">
        <Field label="Name" error={error}>{(id) => <TextInput id={id} data-autofocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Description">{(id) => <TextArea id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
        <Field label="Stages" hint="One per line, in order.">{(id) => <TextArea id={id} value={stages} onChange={(e) => setStages(e.target.value)} />}</Field>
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
