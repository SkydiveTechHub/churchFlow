"use client";

/**
 * Client view of server data. The server renders a permission-filtered snapshot; every change goes
 * through the API, then router.refresh() pulls the new snapshot. No data is invented on the client.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Snapshot } from "@/server/snapshot";
import type { ChurchEvent, Evidence, Priority, EvidencePolicy, Role, RsvpResponse, Task, TemplateStep, User, WorkflowTemplate } from "./types";

export interface Toast {
  id: number;
  message: string;
  tone: "success" | "info" | "warning";
}

export type Result = { ok: true; data?: unknown } | { ok: false; error: string };

export interface NewTask {
  title: string;
  instructions: string;
  assignment: { kind: "user" | "team"; id: string };
  due: string;
  priority: Priority;
  evidencePolicy: EvidencePolicy;
  requiresVerification: boolean;
  critical: boolean;
  checklist: string[];
}

/** Without `id` the draft creates; with `id` and `version` it updates. */
export interface TemplateDraft {
  id?: string;
  version?: number;
  name: string;
  description: string;
  status: WorkflowTemplate["status"];
  stages: string[];
  steps: TemplateStep[];
  parts: string[];
  links: { from: string; to: string; deliverable: string }[];
}
export interface StartWorkflow {
  templateId: string;
  name: string;
  description: string;
  /** When the work happens (ISO). Each step's due date is counted from here. */
  date: string;
}
export interface WorkflowDraft {
  id?: string;
  version?: number;
  templateId?: string;
  name: string;
  description: string;
  stages: { name: string; taskIds: string[] }[];
}

interface Store extends Pick<Snapshot, "role" | "users" | "units" | "tasks" | "notifications" | "managedUnitIds" | "templates" | "workflows" | "canAuthor" | "invitations"> {
  me: User;
  /* Events have no API yet, so they are empty. */
  events: ChurchEvent[];
  /* templates and workflows */
  saveTemplate: (t: TemplateDraft) => Promise<Result>;
  deleteTemplate: (id: string) => Promise<Result>;
  /** Creates a workflow, and a task for every step of the template. Resolves with the new workflow's id. */
  startWorkflow: (w: StartWorkflow) => Promise<Result>;
  saveWorkflow: (w: WorkflowDraft) => Promise<Result>;
  deleteWorkflow: (id: string) => Promise<Result>;
  /** True while a change is being saved or the screen is refreshing from the server. */
  syncing: boolean;
  toasts: Toast[];
  toast: (message: string, tone?: Toast["tone"]) => void;
  dismissToast: (id: number) => void;
  /* tasks */
  createTask: (t: NewTask) => Promise<Result>;
  acceptTask: (id: string) => Promise<Result>;
  claimTask: (id: string) => Promise<Result>;
  startTask: (id: string) => Promise<Result>;
  completeOrSubmit: (id: string) => Promise<Result>;
  verifyTask: (id: string) => Promise<Result>;
  returnTask: (id: string, feedback: string) => Promise<Result>;
  toggleChecklist: (taskId: string, itemId: string) => Promise<Result>;
  addComment: (taskId: string, text: string) => Promise<Result>;
  addEvidence: (taskId: string, e: Pick<Evidence, "label" | "value"> & { kind: "link" | "note" }) => Promise<Result>;
  raiseBlocker: (taskId: string, reason: string, waitingOn?: string) => Promise<Result>;
  resolveBlocker: (taskId: string, resolution: string) => Promise<Result>;
  reassignTask: (taskId: string, userId: string, reason: string) => Promise<Result>;
  extendDue: (taskId: string, newDue: string, reason: string) => Promise<Result>;
  /* events: not available yet */
  respond: (eventId: string, userId: string, response: RsvpResponse, reason?: string) => Result;
  setResponsesClosed: (eventId: string, closed: boolean) => void;
  scheduleEvent: (id: string) => void;
  cancelEvent: (id: string, reason: string) => void;
  assignCoverage: (eventId: string, coverageId: string, userId: string) => void;
  remindUnanswered: (eventId: string) => number;
  /* notifications */
  markRead: (id: string) => void;
  markAllRead: () => void;
  /* organization (admin) */
  addUnit: (name: string, parentId: string) => Promise<Result>;
  renameUnit: (id: string, name: string) => Promise<Result>;
  archiveUnit: (id: string) => Promise<Result>;
  assignMember: (userId: string, unitId: string, role: Role) => Promise<Result>;
  /** Admin only. On success `data` is `{ path }`, the single-use invite link. */
  invite: (email: string | undefined, unitId: string, role: Role, reusable?: boolean) => Promise<Result>;
  cancelInvite: (invitationId: string, unitId: string) => Promise<Result>;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore outside provider");
  return c;
}

let seq = 0;
const EVENTS_UNAVAILABLE = "Events aren't connected to the database yet.";

export function StoreProvider({ snapshot, children }: { snapshot: Snapshot; children: ReactNode }) {
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [inflight, setInflight] = useState(0);
  const [refreshing, startRefresh] = useTransition();
  /** Changes shown immediately while the server confirms them; dropped when fresh server data arrives. */
  const [patches, setPatches] = useState<{ key: number; taskId: string; apply: (t: Task) => Task }[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  // Fresh server data replaces our guesses (adjusting state during render, not in an effect).
  const [seen, setSeen] = useState(snapshot);
  if (seen !== snapshot) { setSeen(snapshot); setPatches([]); setReadIds([]); }

  const toast = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = ++seq;
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  /** POST to the API; success or failure is always shown, and the screen is refreshed from the server. */
  async function send(url: string, body: unknown, success?: string): Promise<Result> {
    let result: Result;
    setInflight((n) => n + 1);
    try {
      return await sendInner(url, body, success);
    } finally {
      setInflight((n) => n - 1);
    }
  }

  async function sendInner(url: string, body: unknown, success?: string): Promise<Result> {
    let result: Result;
    if ((snapshot as { preview?: boolean }).preview) {
      // Design preview: pretend the server took a moment and succeeded.
      await new Promise((r) => setTimeout(r, 900));
      if (success) toast(success);
      return { ok: true };
    }
    try {
      // redirect: "manual" so a session that has expired (401, or a 307 to the sign-in page) is detected, not silently followed.
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), redirect: "manual" });
      if (res.status === 401 || res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
        const error = "Your session has ended. Signing you out…";
        toast(error, "warning");
        // End the session on the server too (clears the cookies), so sign-in doesn't bounce straight back here.
        void fetch("/auth/signout", { method: "POST" }).catch(() => {}).finally(() => window.location.assign("/sign-in"));
        return { ok: false, error };
      }
      const json = await res.json();
      result = json.ok ? { ok: true, data: json.data } : { ok: false, error: json.error };
    } catch {
      result = { ok: false, error: "Couldn't reach the server. Check your connection and try again." };
    }
    if (!result.ok) toast(result.error, "warning");
    else if (success) toast(success);
    startRefresh(() => router.refresh()); // also after errors: a conflict usually means our copy is stale
    return result;
  }

  const me0 = snapshot.users.find((u) => u.id === snapshot.meId)!;
  /** Run a task action. `optimistic` is applied at once and dropped when the server answers. */
  async function act(taskId: string, body: object, success?: string, optimistic?: (t: Task) => Task): Promise<Result> {
    const key = ++seq;
    if (optimistic) setPatches((p) => [...p, { key, taskId, apply: optimistic }]);
    const result = await send(`/api/tasks/${encodeURIComponent(taskId)}/actions`, body, success);
    if (!result.ok) setPatches((p) => p.filter((x) => x.key !== key));
    return result;
  }
  const now = () => new Date().toISOString();
  const tasks = useMemo(
    () => (patches.length ? snapshot.tasks.map((t) => patches.filter((p) => p.taskId === t.id).reduce((acc, p) => p.apply(acc), t)) : snapshot.tasks),
    [snapshot.tasks, patches],
  );
  const notifications = useMemo(
    () => (readIds.length ? snapshot.notifications.map((n) => (readIds.includes(n.id) ? { ...n, read: true } : n)) : snapshot.notifications),
    [snapshot.notifications, readIds],
  );
  const org = (body: object, success: string) => send("/api/org", body, success);
  const unavailable = () => toast(EVENTS_UNAVAILABLE, "info");

  const me = me0;
  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
  const read = async (ids: string[]) => {
    if (!ids.length) return;
    setReadIds((r) => [...r, ...ids]);
    await send("/api/notifications/read", { ids });
  };

  const value: Store = {
    ...snapshot,
    tasks,
    notifications,
    me,
    events: [],
    syncing: inflight > 0 || refreshing,
    toasts,
    toast,
    dismissToast,
    createTask: (t) => send("/api/tasks", t, "Task created"),
    acceptTask: (id) => act(id, { action: "accept" }, "Task accepted. You're on it.", (t) => ({ ...t, accepted: true })),
    claimTask: (id) => act(id, { action: "claim" }, "You're now accountable for this task", (t) => ({ ...t, accepted: true, assignment: { ...t.assignment, accountableId: me0.id } })),
    startTask: (id) => act(id, { action: "start" }, "Marked in progress", (t) => ({ ...t, status: "in_progress" })),
    completeOrSubmit: (id) => {
      const t = snapshot.tasks.find((x) => x.id === id);
      return act(id, { action: "finish" }, t?.requiresVerification ? "Submitted for review" : "Nice work. Task completed.", (x) =>
        x.requiresVerification ? { ...x, status: "submitted" } : { ...x, status: "completed", completedAt: now() });
    },
    verifyTask: (id) => act(id, { action: "verify" }, "Approved"),
    returnTask: (id, feedback) => act(id, { action: "return", feedback }, "Returned with feedback"),
    toggleChecklist: (id, itemId) => act(id, { action: "toggleChecklist", itemId }, undefined, (t) => ({ ...t, checklist: t.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)) })),
    addComment: (id, text) => act(id, { action: "comment", text }, undefined, (t) => ({ ...t, comments: [...t.comments, { id: `pending-${seq}`, by: me0.id, at: now(), text }] })),
    addEvidence: (id, e) => act(id, { action: "addEvidence", ...e }, "Evidence added", (t) => ({ ...t, evidence: [...t.evidence, { id: `pending-${seq}`, kind: e.kind, label: e.label, value: e.value, by: me0.id, at: now() }] })),
    raiseBlocker: (id, reason, waitingOn) => act(id, { action: "block", reason, waitingOn }, "Blocker reported. Leaders have been notified."),
    resolveBlocker: (id, resolution) => act(id, { action: "unblock", resolution }, "Blocker cleared"),
    reassignTask: (id, userId, reason) => act(id, { action: "reassign", userId, reason }, "Task reassigned"),
    extendDue: (id, due, reason) => act(id, { action: "setDue", due, reason }, "Deadline updated"),
    saveTemplate: ({ id, version, ...t }) => send("/api/templates", id ? { action: "update", id, version, ...t } : { action: "create", ...t }, "Template saved"),
    deleteTemplate: (id) => send("/api/templates", { action: "delete", id }, "Template deleted"),
    startWorkflow: (w) => send("/api/workflows", { action: "start", ...w }, "Workflow started"),
    saveWorkflow: ({ id, version, templateId, ...w }) => send("/api/workflows", id ? { action: "update", id, version, ...w } : { action: "create", templateId, ...w }, "Workflow saved"),
    deleteWorkflow: (id) => send("/api/workflows", { action: "delete", id }, "Workflow deleted. Its tasks were kept."),
    respond: () => ({ ok: false, error: EVENTS_UNAVAILABLE }),
    setResponsesClosed: unavailable,
    scheduleEvent: unavailable,
    cancelEvent: unavailable,
    assignCoverage: unavailable,
    remindUnanswered: () => (unavailable(), 0),
    markRead: (id) => void read(unreadIds.includes(id) ? [id] : []),
    markAllRead: () => void read(unreadIds),
    addUnit: (name, parentId) => org({ action: "addUnit", name, parentId }, `${name} added`),
    renameUnit: (unitId, name) => org({ action: "renameUnit", unitId, name }, "Renamed"),
    archiveUnit: (unitId) => org({ action: "archiveUnit", unitId }, "Archived. History is preserved."),
    assignMember: (userId, unitId, role) => org({ action: "assignMember", userId, unitId, role }, "Assigned"),
    invite: (email, unitId, role, reusable) => org({ action: "invite", email, unitId, role, reusable }, "Invitation link created"),
    cancelInvite: (invitationId, unitId) => org({ action: "cancelInvite", invitationId, unitId }, "Invitation cancelled"),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
