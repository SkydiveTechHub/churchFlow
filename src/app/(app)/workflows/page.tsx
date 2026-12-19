"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, GitBranch, Layers, Plus, TriangleAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, EmptyState, PageHeader, Progress } from "@/components/ui";
import { WorkflowForm } from "@/components/plans/WorkflowForm";
import { isBlocked, isOverdue, isWaiting } from "@/lib/utils";

export default function WorkflowsPage() {
  const { workflows, tasks, canAuthor } = useStore();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="Workflows" subtitle="Multi-step work that moves between teams, from one handoff to the next." actions={canAuthor && <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} />New workflow</Button>} />
      {creating && <WorkflowForm onClose={() => setCreating(false)} />}
      {!workflows.length && <EmptyState icon={<GitBranch size={22} />} title="No workflows yet" body={canAuthor ? "Create one to group tasks into stages." : "Admins and team leads can create workflows."} />}
      <div className="grid gap-4 md:grid-cols-2">
        {workflows.map((w) => {
          const ts = w.stages.flatMap((s) => s.taskIds).map((id) => tasks.find((t) => t.id === id)!).filter(Boolean);
          const done = ts.filter((t) => t.status === "completed").length;
          const blocked = ts.filter(isBlocked).length;
          const overdue = ts.filter(isOverdue).length;
          const waiting = ts.filter((t) => isWaiting(t, tasks)).length;
          const delayed = w.handoffs.filter((h) => h.status === "delayed").length;
          const parallel = w.stages.some((s) => s.taskIds.length > 1);
          return (
            <Link key={w.id} href={`/workflows/${w.id}`}>
              <Card className="h-full p-5 transition-shadow hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">{parallel ? <Layers size={20} /> : <GitBranch size={20} />}</span>
                  <Badge tone="neutral">{parallel ? "Parallel" : "Sequential"}{w.createdByAdmin ? " · Admin" : ""}</Badge>
                </div>
                <h2 className="mt-3 text-base font-semibold">{w.name}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-ink-2">{w.description}</p>
                <Progress value={ts.length ? (done / ts.length) * 100 : 0} className="mt-4" label="Workflow progress" />
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-ink-2">{done} of {ts.length} done</span>
                  {waiting > 0 && <span className="text-ink-2">{waiting} waiting their turn</span>}
                  {overdue > 0 && <span className="font-medium text-danger">{overdue} overdue</span>}
                  {blocked > 0 && <span className="font-medium text-warn">{blocked} blocked</span>}
                  {delayed > 0 && <span className="inline-flex items-center gap-1 font-medium text-warn"><TriangleAlert size={12} />{delayed} handoff delayed</span>}
                </div>
                <p className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-primary">View flow <ArrowRight size={13} /></p>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
