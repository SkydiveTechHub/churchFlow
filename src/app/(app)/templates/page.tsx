"use client";

import { useState } from "react";
import { LayoutTemplate, Play, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import type { WorkflowTemplate } from "@/lib/types";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/plans/DeleteButton";
import { TemplateForm } from "@/components/plans/TemplateForm";
import { StartWorkflowDialog } from "@/components/plans/StartWorkflowDialog";

export default function TemplatesPage() {
  const { templates, canAuthor, deleteTemplate } = useStore();
  const [editing, setEditing] = useState<WorkflowTemplate | "new">();
  const [starting, setStarting] = useState<WorkflowTemplate>();
  return (
    <>
      <PageHeader
        title="Templates"
        subtitle="Reusable plans: the steps, teams and timing. Start a workflow from one to create all its tasks. Editing a template never changes work that already started."
        actions={canAuthor && <Button variant="primary" onClick={() => setEditing("new")}><Plus size={16} />New template</Button>}
      />
      {editing && <TemplateForm template={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {starting && <StartWorkflowDialog template={starting} onClose={() => setStarting(undefined)} />}
      {!templates.length && <EmptyState icon={<LayoutTemplate size={22} />} title="No templates yet" body={canAuthor ? "Create one to reuse its stages in new workflows." : "Admins and team leads can create templates."} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {templates.map((t) => (
          <Card key={t.id} className="lift flex flex-col p-5">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={t.status === "published" ? "ok" : "neutral"}>{t.status} · v{t.version}</Badge>
              {t.createdByAdmin && <Badge tone="gold">Admin</Badge>}
            </div>
            <h2 className="mt-3 text-base font-semibold">{t.name}</h2>
            <p className="mt-1 text-sm text-ink-2">{t.description}</p>
            <p className="mt-2 text-xs text-ink-3">{t.parts.length ? `Combined plan · ${t.parts.length} departments · ${t.links.length} handoff${t.links.length === 1 ? "" : "s"}` : `${t.stages.join(" → ")} · ${t.steps.length} step${t.steps.length === 1 ? "" : "s"}`}</p>
            {(t.canEdit || (canAuthor && t.status === "published" && (t.steps.length > 0 || t.parts.length > 0))) && (
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {canAuthor && t.status === "published" && (t.steps.length > 0 || t.parts.length > 0) && <Button size="sm" variant="primary" onClick={() => setStarting(t)}><Play size={13} />Start workflow</Button>}
                {t.canEdit && <Button size="sm" onClick={() => setEditing(t)}>Edit</Button>}
                {t.canEdit && (
                <DeleteButton title="Delete template?" body={`“${t.name}” will be removed. Workflows already started from it are not affected.`} onDelete={() => deleteTemplate(t.id)} />)}
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
