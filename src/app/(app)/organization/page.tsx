"use client";

import { useState } from "react";
import { Archive, ChevronDown, ChevronRight, FolderPlus, Lock, Pencil, UserPlus, Users } from "lucide-react";
import { useStore } from "@/lib/store";
import { Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Segmented, Select, TextInput, Toggle } from "@/components/ui";
import { cn, unitChildren, unitScope } from "@/lib/utils";
import { ROLE_LABEL, type OrgUnit, type Role } from "@/lib/types";

const KIND_LABEL = { church: "Organization", department: "Department", team: "Sub-department", "sub-team": "Sub-department" } as const;

export default function OrganizationPage() {
  const s = useStore();
  const [sel, setSel] = useState(() => s.units.find((u) => !u.parentId)!.id);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [dlg, setDlg] = useState<null | "add" | "rename" | "invite" | "assign" | "archive">(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [person, setPerson] = useState("");
  const [link, setLink] = useState("");
  const [open, setOpen] = useState(false); // invite link not tied to an email
  const [reusable, setReusable] = useState(false);
  const [role, setRole] = useState<Role>("worker");
  const isAdmin = s.role === "admin";

  const unit = s.units.find((u) => u.id === sel)!;
  // The server enforces these too; this only hides what would be refused.
  const canEdit = s.managedUnitIds.includes(sel);
  const leadsDirectly = s.me.memberships.some((m) => m.unitId === sel && m.role !== "worker");
  const canChange = isAdmin || (canEdit && !leadsDirectly);
  const roles = (Object.keys(ROLE_LABEL) as Role[]).filter((r) =>
    isAdmin ? r !== "admin" || !unit.parentId : r === "worker" || (r === "team_lead" && !leadsDirectly),
  );
  const scope = unitScope(s.units, sel);
  const directMembers = s.users.filter((u) => u.memberships.some((m) => m.unitId === sel));
  const subMembers = s.users.filter((u) => !directMembers.includes(u) && u.memberships.some((m) => scope.includes(m.unitId)));
  const pending = s.invitations.filter((i) => i.unitId === sel);
  const leader = s.users.find((u) => u.id === unit.leaderId);

  const closeDlg = () => { setDlg(null); setName(""); setEmail(""); setPerson(""); setLink(""); setOpen(false); setReusable(false); setRole("worker"); };

  return (
    <>
      <PageHeader title="Organization" subtitle="Departments and sub-departments, as deep as you need them." actions={s.managedUnitIds.length ? (
        <div className="flex flex-wrap gap-2">
          {canEdit && !unit.archived && <Button onClick={() => setDlg("assign")}><Users size={16} />Assign member</Button>}
          {isAdmin && !unit.archived && <Button variant="primary" onClick={() => setDlg("invite")}><UserPlus size={16} />Invite person</Button>}
        </div>
      ) : <Badge tone="neutral" icon={<Lock size={12} />}>View only</Badge>} />

      {isAdmin && s.units.length === 1 && (
        <p className="mb-5 rounded-xl bg-primary-50 px-4 py-3 text-sm text-primary">Start by adding a department. Then select it to add sub-departments under it.</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <Card className="p-2">
          <Tree units={s.units} parentId={null} depth={0} sel={sel} setSel={setSel} collapsed={collapsed} toggle={(id) => setCollapsed((c) => ({ ...c, [id]: !c[id] }))} users={s.users} />
        </Card>

        <div>
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Badge tone="primary">{KIND_LABEL[unit.kind]}</Badge>
                {unit.archived && <Badge tone="neutral" className="ml-1.5">Archived</Badge>}
                <h2 className="mt-2 font-display text-2xl font-semibold">{unit.name}</h2>
                <p className="mt-1 flex items-center gap-2 text-sm text-ink-2">{leader ? <><Avatar user={leader} size={22} />Led by {leader.name}</> : "No leader assigned"}</p>
              </div>
              {canEdit && !unit.archived && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { setName(""); setDlg("add"); }}><FolderPlus size={14} />{unit.parentId ? "Add sub-department" : "Add department"}</Button>
                  {canChange && <Button size="sm" onClick={() => { setName(unit.name); setDlg("rename"); }}><Pencil size={14} />Rename</Button>}
                  {canChange && unit.parentId && <Button size="sm" onClick={() => setDlg("archive")}><Archive size={14} />Archive</Button>}
                </div>
              )}
            </div>
            {unit.archived && <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">Archived units keep their history. Past tasks and events still point here.</p>}
          </Card>

          <h3 className="mb-2 mt-6 text-[15px] font-semibold">Members <span className="font-normal text-ink-3">({directMembers.length})</span></h3>
          {directMembers.length ? (
            <Card className="divide-y divide-line">
              {directMembers.map((u) => {
                const m = u.memberships.find((x) => x.unitId === sel)!;
                const others = u.memberships.filter((x) => x.unitId !== sel);
                return (
                  <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar user={u} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{u.name}{u.status === "invited" && <Badge tone="gold" className="ml-2">Invited</Badge>}</p>
                      <p className="truncate text-xs text-ink-3">{u.email}{others.length > 0 && ` · also in ${others.map((o) => s.units.find((x) => x.id === o.unitId)?.name).join(", ")}`}</p>
                    </div>
                    <Badge tone={m.role === "worker" ? "neutral" : "primary"}>{ROLE_LABEL[m.role]}</Badge>
                  </div>
                );
              })}
            </Card>
          ) : <EmptyState icon={<Users size={22} />} title="No direct members" body={subMembers.length ? "People belong to the teams inside this unit. Select one to see them." : "Invite someone, or assign a member of your organization."} />}

          {pending.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-[15px] font-semibold">Pending invitations <span className="font-normal text-ink-3">({pending.length})</span></h3>
              <Card className="divide-y divide-line">
                {pending.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{i.email ?? (i.reusable ? "Group link" : "Single-use link")}</p>
                      <p className="text-xs text-ink-3">{ROLE_LABEL[i.role]} · expires {new Date(i.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => s.cancelInvite(i.id, sel)}>Cancel invite</Button>
                  </div>
                ))}
              </Card>
            </>
          )}

          {subMembers.length > 0 && (
            <p className="mt-3 text-[13px] text-ink-3">+ {subMembers.length} {subMembers.length === 1 ? "person" : "people"} in sub-teams. Removing someone from one team never removes their other memberships.</p>
          )}
        </div>
      </div>

      <Modal open={dlg === "add"} onClose={closeDlg} title={`Add under ${unit.name}`} size="sm" footer={<><Button onClick={closeDlg}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={async () => { const r = await s.addUnit(name.trim(), sel); if (r?.ok !== false) closeDlg(); }}>Add</Button></>}>
        <Field label="Name">{(id) => <TextInput id={id} data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Media" />}</Field>
      </Modal>
      <Modal open={dlg === "rename"} onClose={closeDlg} title="Rename" size="sm" footer={<><Button onClick={closeDlg}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={async () => { const r = await s.renameUnit(sel, name.trim()); if (r?.ok !== false) closeDlg(); }}>Save</Button></>}>
        <Field label="Name">{(id) => <TextInput id={id} data-autofocus value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      </Modal>
      <Modal open={dlg === "archive"} onClose={closeDlg} title={`Archive ${unit.name}?`} size="sm" footer={<><Button onClick={closeDlg}>Keep</Button><Button variant="danger" onClick={async () => { const r = await s.archiveUnit(sel); if (r?.ok !== false) closeDlg(); }}>Archive</Button></>}>
        <p className="text-sm text-ink-2">It will disappear from pickers and new assignments, but all history stays. There&apos;s no undo yet.</p>
      </Modal>
      <Modal open={dlg === "assign"} onClose={closeDlg} title={`Assign to ${unit.name}`} size="sm" footer={<><Button onClick={closeDlg}>Cancel</Button><Button variant="primary" disabled={!person} onClick={async () => { if ((await s.assignMember(person, sel, role)).ok) closeDlg(); }}>Assign</Button></>}>
        <div className="space-y-3">
          <Field label="Person" hint="People already in your organization.">{(id) => <Select id={id} value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Choose a person…</option>{s.users.filter((u) => isAdmin || u.id !== s.me.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field>
          <Field label="Role">{(id) => <Select id={id} value={role} onChange={(e) => setRole(e.target.value as Role)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}</Field>
        </div>
      </Modal>
      <Modal open={dlg === "invite"} onClose={closeDlg} title={`Invite to ${unit.name}`} size="sm" footer={link ? <Button variant="primary" onClick={closeDlg}>Done</Button> : <><Button onClick={closeDlg}>Cancel</Button><Button variant="primary" disabled={!open && !email.includes("@")} onClick={async () => { const r = await s.invite(open ? undefined : email.trim(), sel, open ? "worker" : role, open && reusable); if (r.ok) setLink(window.location.origin + (r.data as { path: string }).path); }}>Create invite link</Button></>}>
        {link ? (
          <div className="space-y-3">
            <p className="text-sm text-ink-2">{open && reusable ? "Share this link with your group. Anyone who has it can join until you cancel it," : open ? "Send this link to one person. It works once, for whoever registers with it first," : <>Send this link to <b>{email}</b>. It works once, for that email only,</>} and expires in 7 days. It won&apos;t be shown again.</p>
            <Field label="Invite link">{(id) => <TextInput id={id} readOnly value={link} onFocus={(e) => e.target.select()} />}</Field>
            <Button size="sm" onClick={() => navigator.clipboard.writeText(link).then(() => s.toast("Link copied"), () => s.toast("Select the link and copy it.", "info"))}>Copy link</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Segmented label="Invite type" value={open ? "link" : "email"} onChange={(v) => setOpen(v === "link")} options={[{ value: "email", label: "By email" }, { value: "link", label: "Link only" }]} />
            {open ? (
              <p className="text-sm text-ink-2">For someone without an account. They register and join {unit.name} as {ROLE_LABEL.worker}. Anyone who gets the link can use it, so share it privately.</p>
            ) : null}
            {open ? (
              <div className="flex items-center justify-between gap-3"><div><p className="text-sm font-medium">Many people can use it</p><p className="text-xs text-ink-3">For a group chat. Works until it expires or you cancel it.</p></div><Toggle checked={reusable} onChange={setReusable} label="Many people can use it" /></div>
            ) : (
              <>
                <Field label="Email">{(id) => <TextInput id={id} data-autofocus type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
                <Field label={`Joins ${unit.name} as`}>{(id) => <Select id={id} value={role} onChange={(e) => setRole(e.target.value as Role)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}</Field>
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function Tree({ units, parentId, depth, sel, setSel, collapsed, toggle, users }: { units: OrgUnit[]; parentId: string | null; depth: number; sel: string; setSel: (id: string) => void; collapsed: Record<string, boolean>; toggle: (id: string) => void; users: { memberships: { unitId: string }[] }[] }) {
  const list = units.filter((u) => u.parentId === parentId);
  return (
    <ul role={depth === 0 ? "tree" : "group"} className={cn(depth > 0 && "ml-[18px] border-l border-line pl-1")}>
      {list.map((u) => {
        const kids = unitChildren(units, u.id);
        const open = !collapsed[u.id];
        const count = users.filter((x) => x.memberships.some((m) => m.unitId === u.id)).length;
        return (
          <li key={u.id} role="treeitem" aria-expanded={kids.length ? open : undefined} aria-selected={sel === u.id}>
            <div className={cn("flex items-center rounded-lg", sel === u.id ? "bg-primary-50" : "hover:bg-black/[0.04]")}>
              <button onClick={() => toggle(u.id)} aria-label={open ? "Collapse" : "Expand"} className={cn("flex h-9 w-7 shrink-0 items-center justify-center text-ink-3", !kids.length && "invisible")}>{open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}</button>
              <button onClick={() => setSel(u.id)} className={cn("flex min-h-9 flex-1 items-center gap-2 py-1.5 pr-2.5 text-left text-sm", sel === u.id ? "font-semibold text-primary" : "text-ink", u.archived && "text-ink-3 line-through")}>
                <span className="flex-1 truncate">{u.name}</span>
                {count > 0 && <span className="text-xs tabular-nums text-ink-3">{count}</span>}
              </button>
            </div>
            {kids.length > 0 && open && <Tree units={units} parentId={u.id} depth={depth + 1} sel={sel} setSel={setSel} collapsed={collapsed} toggle={toggle} users={users} />}
          </li>
        );
      })}
    </ul>
  );
}
