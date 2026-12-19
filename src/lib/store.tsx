"use client";

/**
 * Client view of server data. The server renders a permission-filtered snapshot; every change goes
 * through the API, then router.refresh() pulls the new snapshot. No data is invented on the client.
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Snapshot } from "@/server/snapshot";
import type { ChurchEvent, Evidence, Priority, EvidencePolicy, Role, RsvpResponse, User, WorkflowTemplate } from "./types";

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
  saveWorkflow: (w: WorkflowDraft) => Promise<Result>;
  deleteWorkflow: (id: string) => Promise<Result>;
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

  const toast = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = ++seq;
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  /** POST to the API; success or failure is always shown, and the screen is refreshed from the server. */
  async function send(url: string, body: unknown, success?: string): Promise<Result> {
    let result: Result;
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 401) {
        window.location.assign("/sign-in");
        return { ok: false, error: "Please sign in." };
      }
      const json = await res.json();
      result = json.ok ? { ok: true, data: json.data } : { ok: false, error: json.error };
    } catch {
      result = { ok: false, error: "Couldn't reach the server. Check your connection and try again." };
    }
    if (!result.ok) toast(result.error, "warning");
    else if (success) toast(success);
    router.refresh(); // also after errors: a conflict usually means our copy is stale
    return result;
  }

  const act = (taskId: string, body: object, success?: string) => send(`/api/tasks/${encodeURIComponent(taskId)}/actions`, body, success);
  const org = (body: object, success: string) => send("/api/org", body, success);
  const unavailable = () => toast(EVENTS_UNAVAILABLE, "info");

  const me = snapshot.users.find((u) => u.id === snapshot.meId)!;
  const unreadIds = snapshot.notifications.filter((n) => !n.read).map((n) => n.id);
  const read = async (ids: string[]) => {
    if (!ids.length) return;
    await send("/api/notifications/read", { ids });
  };

  const value: Store = {
    ...snapshot,
    me,
    events: [],
    toasts,
    toast,
    dismissToast,
    createTask: (t) => send("/api/tasks", t, "Task created"),
    acceptTask: (id) => act(id, { action: "accept" }, "Task accepted. You're on it."),
    claimTask: (id) => act(id, { action: "claim" }, "You're now accountable for this task"),
    startTask: (id) => act(id, { action: "start" }, "Marked in progress"),
    completeOrSubmit: (id) =>
      act(id, { action: "finish" }, snapshot.tasks.find((t) => t.id === id)?.requiresVerification ? "Submitted for review" : "Nice work. Task completed."),
    verifyTask: (id) => act(id, { action: "verify" }, "Approved"),
    returnTask: (id, feedback) => act(id, { action: "return", feedback }, "Returned with feedback"),
    toggleChecklist: (id, itemId) => act(id, { action: "toggleChecklist", itemId }),
    addComment: (id, text) => act(id, { action: "comment", text }),
    addEvidence: (id, e) => act(id, { action: "addEvidence", ...e }, "Evidence added"),
    raiseBlocker: (id, reason, waitingOn) => act(id, { action: "block", reason, waitingOn }, "Blocker reported. Leaders have been notified."),
    resolveBlocker: (id, resolution) => act(id, { action: "unblock", resolution }, "Blocker cleared"),
    reassignTask: (id, userId, reason) => act(id, { action: "reassign", userId, reason }, "Task reassigned"),
    extendDue: (id, due, reason) => act(id, { action: "setDue", due, reason }, "Deadline updated"),
    saveTemplate: ({ id, version, ...t }) => send("/api/templates", id ? { action: "update", id, version, ...t } : { action: "create", ...t }, "Template saved"),
    deleteTemplate: (id) => send("/api/templates", { action: "delete", id }, "Template deleted"),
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
