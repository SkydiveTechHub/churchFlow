"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, GitBranch, Layers, Play, Plus, TriangleAlert } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, EmptyState, PageHeader, Progress } from "@/components/ui";
import { WorkflowForm } from "@/components/plans/WorkflowForm";
import { StartWorkflowDialog } from "@/components/plans/StartWorkflowDialog";
import { handoffState, isBlocked, isOverdue, isWaiting } from "@/lib/utils";

export default function WorkflowsPage() {
  const { workflows, tasks, canAuthor, templates } = useStore();
  const [creating, setCreating] = useState(false);
  const [starting, setStarting] = useState(false);
  const canStart = canAuthor && templates.some((t) => t.status === "published" && (t.steps.length > 0 || t.parts.length > 0));
  return (
    <>
      <PageHeader title="Workflows" subtitle="Multi-step work that moves between teams, from one handoff to the next." actions={canAuthor && <div className="flex gap-2">{canStart && <Button variant="primary" onClick={() => setStarting(true)}><Play size={15} />From template</Button>}<Button variant={canStart ? "secondary" : "primary"} onClick={() => setCreating(true)}><Plus size={16} />New workflow</Button></div>} />
      {starting && <StartWorkflowDialog onClose={() => setStarting(false)} />}
      {creating && <WorkflowForm onClose={() => setCreating(false)} />}
      {!workflows.length && <EmptyState icon={<GitBranch size={22} />} title="No workflows yet" body={canAuthor ? "Create one to group tasks into stages." : "Admins and team leads can create workflows."} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {workflows.filter((w) => !w.parentId).map((w) => {
          const departments = workflows.filter((c) => c.parentId === w.id);
          const master = departments.length > 0;
          const ts = [w, ...departments].flatMap((x) => x.stages.flatMap((s) => s.taskIds)).map((id) => tasks.find((t) => t.id === id)!).filter(Boolean);
          const lateHandoffs = w.links.filter((l) => handoffState(l) === "late").length;
          const done = ts.filter((t) => t.status === "completed").length;
          const blocked = ts.filter(isBlocked).length;
          const overdue = ts.filter(isOverdue).length;
          const waiting = ts.filter((t) => isWaiting(t, tasks)).length;
          const delayed = w.handoffs.filter((h) => h.status === "delayed").length;
          const parallel = master || w.stages.some((s) => s.taskIds.length > 1);
          return (
            <Link key={w.id} href={`/workflows/${w.id}`}>
              <Card className="lift flex h-full flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">{parallel ? <Layers size={20} /> : <GitBranch size={20} />}</span>
                  <Badge tone={master ? "primary" : "neutral"}>{master ? `${departments.length} departments` : parallel ? "Parallel" : "Sequential"}{w.createdByAdmin ? " · Admin" : ""}</Badge>
                </div>
                <h2 className="mt-4 text-base font-semibold">{w.name}</h2>
                <p className="mt-1 line-clamp-2 text-sm text-ink-2">{w.description}</p>
                <div className="mt-auto flex items-center gap-3 pt-5">
                  <Progress value={ts.length ? (done / ts.length) * 100 : 0} label="Workflow progress" />
                  <span className="text-xs font-semibold tabular-nums text-ink-2">{ts.length ? Math.round((done / ts.length) * 100) : 0}%</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-ink-2">{done} of {ts.length} done</span>
                  {waiting > 0 && <span className="text-ink-2">{waiting} waiting their turn</span>}
                  {overdue > 0 && <span className="font-medium text-danger">{overdue} overdue</span>}
                  {blocked > 0 && <span className="font-medium text-warn">{blocked} blocked</span>}
                  {lateHandoffs > 0 && <span className="inline-flex items-center gap-1 font-medium text-danger"><TriangleAlert size={12} />{lateHandoffs} handoff{lateHandoffs === 1 ? "" : "s"} late</span>}
                  {delayed > 0 && <span className="inline-flex items-center gap-1 font-medium text-warn"><TriangleAlert size={12} />{delayed} handoff delayed</span>}
                </div>
                <p className="mt-4 flex items-center gap-1 border-t border-line pt-3 text-[13px] font-semibold text-primary">View flow <ArrowRight size={13} /></p>
              </Card>
            </Link>
          );
        })}
      </div>
    </>
  );
}
