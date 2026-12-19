"use client";

import { useState } from "react";
import { LayoutTemplate, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import type { WorkflowTemplate } from "@/lib/types";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { DeleteButton } from "@/components/plans/DeleteButton";
import { TemplateForm } from "@/components/plans/TemplateForm";

export default function TemplatesPage() {
  const { templates, canAuthor, deleteTemplate } = useStore();
  const [editing, setEditing] = useState<WorkflowTemplate | "new">();
  return (
    <>
      <PageHeader
        title="Templates"
        subtitle="Reusable plans. Editing a template never changes work that already started."
        actions={canAuthor && <Button variant="primary" onClick={() => setEditing("new")}><Plus size={16} />New template</Button>}
      />
      {editing && <TemplateForm template={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
      {!templates.length && <EmptyState icon={<LayoutTemplate size={22} />} title="No templates yet" body={canAuthor ? "Create one to reuse its stages in new workflows." : "Admins and team leads can create templates."} />}
      <div className="grid gap-4 md:grid-cols-2">
        {templates.map((t) => (
          <Card key={t.id} className="p-5">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={t.status === "published" ? "ok" : "neutral"}>{t.status} · v{t.version}</Badge>
              {t.createdByAdmin && <Badge tone="gold">Admin</Badge>}
            </div>
            <h2 className="mt-3 text-base font-semibold">{t.name}</h2>
            <p className="mt-1 text-sm text-ink-2">{t.description}</p>
            <p className="mt-2 text-xs text-ink-3">{t.stages.join(" → ")}</p>
            {t.canEdit && (
              <div className="mt-4 flex gap-2">
                <Button size="sm" onClick={() => setEditing(t)}>Edit</Button>
                <DeleteButton title="Delete template?" body={`“${t.name}” will be removed. Workflows already started from it are not affected.`} onDelete={() => deleteTemplate(t.id)} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
