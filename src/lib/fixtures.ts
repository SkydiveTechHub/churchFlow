/**
 * Sample data for UI development only (UI_PREVIEW=1 with `next dev`). Never used in production:
 * the (app) layout refuses to read this when NODE_ENV is "production".
 */
import type { Snapshot } from "@/server/snapshot";
import type { Role, Task } from "./types";

const day = 86400000;
const at = (days: number, hour = 17) => {
  const d = new Date(Date.now() + days * day);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

const units = [
  { id: "church", name: "Grace Chapel", parentId: null, kind: "church" as const, leaderId: "u1", archived: false },
  { id: "media", name: "Media", parentId: "church", kind: "department" as const, leaderId: "u2", archived: false },
  { id: "av", name: "Sound & Video", parentId: "media", kind: "team" as const, leaderId: "u3", archived: false },
  { id: "social", name: "Social Media", parentId: "media", kind: "team" as const, leaderId: "u3", archived: false },
  { id: "ushers", name: "Hospitality", parentId: "church", kind: "department" as const, leaderId: "u4", archived: false },
  { id: "welcome", name: "Welcome Team", parentId: "ushers", kind: "team" as const, leaderId: "u4", archived: false },
  { id: "kids", name: "Children", parentId: "church", kind: "department" as const, leaderId: "u5", archived: false },
];

const people: [string, string, number, { unitId: string; role: Role }[]][] = [
  ["u1", "Michael Adeyemi", 250, [{ unitId: "church", role: "admin" }]],
  ["u2", "Grace Okafor", 20, [{ unitId: "media", role: "dept_head" }]],
  ["u3", "Daniel Bello", 160, [{ unitId: "av", role: "team_lead" }, { unitId: "social", role: "team_lead" }]],
  ["u4", "Ruth Nwosu", 330, [{ unitId: "ushers", role: "dept_head" }]],
  ["u5", "Samuel Eze", 90, [{ unitId: "kids", role: "dept_head" }]],
  ["u6", "Esther Musa", 200, [{ unitId: "av", role: "worker" }]],
  ["u7", "Joshua Ade", 40, [{ unitId: "av", role: "worker" }, { unitId: "social", role: "worker" }]],
  ["u8", "Miriam Bassey", 290, [{ unitId: "welcome", role: "worker" }]],
];

const users = people.map(([id, name, hue, memberships]) => ({
  id, name, hue, email: `${name.split(" ")[0].toLowerCase()}@gracechapel.org`, phone: undefined, status: "active" as const, memberships,
}));

type T = Partial<Task> & Pick<Task, "id" | "title" | "unitId" | "assignment" | "due">;
const task = (t: T): Task => ({
  instructions: "", creatorId: "u2", priority: "medium", status: "not_started", dependsOn: [], checklist: [], evidencePolicy: "none",
  requiresVerification: false, requiresAcceptance: false, accepted: true, evidence: [], blockers: [], comments: [], activity: [
    { id: `${t.id}-a`, by: "u2", at: at(-3), action: "Created task" },
  ], ...t,
});
const items = (id: string, list: [string, boolean][]) => list.map(([text, done], i) => ({ id: `${id}-c${i}`, text, done }));

export function previewSnapshot(role: Role): Snapshot {
  const meId = role === "worker" ? "u6" : role === "team_lead" ? "u3" : role === "dept_head" ? "u2" : "u1";
  const tasks: Task[] = [
    task({ id: "t1", title: "Test livestream before Sunday service", unitId: "av", assignment: { kind: "user", id: "u6" }, due: at(-1), priority: "urgent", status: "in_progress", critical: true,
      checklist: items("t1", [["Check camera feeds", true], ["Test audio levels", true], ["Confirm stream key", false], ["Backup encoder ready", false]]), evidencePolicy: "required", requiresVerification: true,
      comments: [{ id: "c1", by: "u3", at: at(-1, 9), text: "Please use the new encoder this week." }] }),
    task({ id: "t2", title: "Design Sunday announcement slides", unitId: "social", assignment: { kind: "user", id: "u7" }, due: at(1), priority: "high", status: "returned", reviewFeedback: "The date on slide 2 is wrong.", requiresVerification: true }),
    task({ id: "t3", title: "Welcome team rota for December", unitId: "welcome", assignment: { kind: "user", id: "u8" }, due: at(2), status: "submitted", requiresVerification: true, checklist: items("t3", [["Draft rota", true], ["Confirm availability", true]]) }),
    task({ id: "t4", title: "Order communion supplies", unitId: "ushers", assignment: { kind: "team", id: "welcome" }, due: at(3), claimable: true, priority: "low" }),
    task({ id: "t5", title: "Update church website with Christmas service times", unitId: "media", assignment: { kind: "user", id: "u3" }, due: at(5), status: "in_progress", priority: "medium",
      blockers: [{ id: "b1", reason: "Waiting for the final schedule from the pastor", waitingOn: "Pastor", since: at(-2), by: "u3" }] }),
    task({ id: "t6", title: "Record testimony videos", unitId: "av", assignment: { kind: "user", id: "u6" }, due: at(7), requiresAcceptance: true, accepted: false, priority: "medium" }),
    task({ id: "t7", title: "Print children's workbooks", unitId: "kids", assignment: { kind: "user", id: "u5" }, due: at(9), priority: "low" }),
    task({ id: "t8", title: "Tidy the media control room", unitId: "av", assignment: { kind: "team", id: "av" }, due: at(12), claimable: true, priority: "low" }),
    task({ id: "t9", title: "Set up stage for carol service", unitId: "av", assignment: { kind: "user", id: "u7" }, due: at(14), dependsOn: ["t1"], priority: "high" }),
    task({ id: "t10", title: "Send thank-you notes to volunteers", unitId: "welcome", assignment: { kind: "user", id: "u8" }, due: at(-5), status: "completed", completedAt: at(-6), priority: "low" }),
    task({ id: "t11", title: "Renew streaming licence", unitId: "media", assignment: { kind: "user", id: "u2" }, due: at(-2), status: "completed", completedAt: at(-3), priority: "medium" }),
    task({ id: "t12", title: "Confirm guest speaker travel", unitId: "church", assignment: { kind: "user", id: "u4" }, due: at(-3), priority: "high" }),
  ].filter((t) => role !== "worker" || t.assignment.id === meId || (t.assignment.kind === "team" && ["av", "welcome"].includes(t.assignment.id)))
   .map((t) => ({ ...t, can: { work: t.assignment.id === meId, manage: role !== "worker" } }));

  return {
    meId, role, managedUnitIds: role === "worker" ? [] : units.map((u) => u.id), users, units, tasks,
    notifications: [
      { id: "n1", kind: "assignment", title: "New task: Test livestream before Sunday service", body: "Daniel Bello assigned this to you.", at: at(-1, 8), href: "/tasks?task=t1", read: false, forUserId: meId },
      { id: "n2", kind: "review", title: "Revision requested", body: "Grace Okafor returned “Design Sunday announcement slides”. The date on slide 2 is wrong.", at: at(-1, 12), href: "/tasks?task=t2", read: false, forUserId: meId },
      { id: "n3", kind: "blocker", title: "Blocker: Update church website", body: "Waiting for the final schedule from the pastor", at: at(-2), href: "/tasks?task=t5", read: true, forUserId: meId },
    ],
    templates: [
      { id: "tp1", name: "Sunday service", description: "Weekly checklist from preparation to follow-up.", version: 3, status: "published", stages: ["Plan", "Prepare", "Run", "Follow up"], steps: [], parts: [], links: [], updatedAt: at(-6), createdByAdmin: true, canEdit: role === "admin" },
      { id: "tp2", name: "Outreach event", description: "", version: 1, status: "draft", stages: ["Permissions", "Promotion", "Event day"], steps: [], parts: [], links: [], updatedAt: at(-2), createdByAdmin: false, canEdit: true },
    ],
    workflows: [
      { id: "w1", name: "Christmas carol service", description: "Everything needed for the carol service.", templateName: "Sunday service", templateVersion: 3, version: 1, createdByAdmin: true, canEdit: true,
        stages: [{ name: "Prepare", taskIds: ["t1", "t5"] }, { name: "Run", taskIds: ["t9"] }], handoffs: [], links: [] },
    ],
    canAuthor: role !== "worker",
    invitations: role === "admin" ? [{ id: "i1", unitId: "welcome", email: "new.volunteer@example.org", reusable: false, role: "worker", expiresAt: at(5) }] : [],
    preview: true,
  } as Snapshot;
}
