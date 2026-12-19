"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { TaskSheet } from "../tasks/TaskSheet";
import {
  BarChart3, Bell, CheckCircle2, GitBranch, Home, Info, LayoutTemplate, ListChecks, Menu, Network, Plus, TriangleAlert, X,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { ROLE_LABEL, type AppNotification, type Role, type User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "../ui";
import { CreateTaskModal } from "../tasks/CreateTaskModal";
import { SignedInAs } from "../auth/AuthForm";
import { PushSync } from "../push/PushSync";

/* ---- quick-create context ---- */
const QuickCreate = createContext<{ openTask: (defaults?: { eventId?: string }) => void; openDetail: (id: string | null) => void }>({ openTask: () => {}, openDetail: () => {} });
export const useQuickCreate = () => useContext(QuickCreate);

/** Opens the task sheet when a notification or link points to /…?task=ID. */
function TaskParamWatcher({ open }: { open: (id: string | null) => void }) {
  const sp = useSearchParams();
  const id = sp.get("task");
  useEffect(() => { if (id) open(id); }, [id, open]);
  return null;
}

export function visibleNotifications(all: AppNotification[], role: Role, me: User) {
  return all.filter((n) => (n.forUserId ? n.forUserId === me.id : n.forRoles ? n.forRoles.includes(role) : true));
}

interface NavItem { href: string; label: string; icon: ReactNode; roles?: Role[]; badge?: number }

export function AppShell({ children, account }: { children: ReactNode; account: { name: string; email: string } }) {
  const { role, me, units, managedUnitIds, notifications, toasts, dismissToast } = useStore();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [create, setCreate] = useState<{ open: boolean; eventId?: string }>({ open: false });
  const [detail, setDetail] = useState<string | null>(null);
  const router = useRouter();
  const openDetail = useCallback((id: string | null) => setDetail(id), []);
  const closeDetail = () => {
    setDetail(null);
    if (typeof window !== "undefined" && window.location.search.includes("task=")) router.replace(pathname, { scroll: false });
  };

  const unread = visibleNotifications(notifications, role, me).filter((n) => !n.read).length;
  const isLeader = managedUnitIds.length > 0;

  const nav: NavItem[] = [
    { href: "/", label: "Home", icon: <Home size={18} /> },
    { href: "/tasks", label: "My tasks", icon: <ListChecks size={18} /> },
    { href: "/workflows", label: "Workflows", icon: <GitBranch size={18} />, roles: ["admin", "dept_head", "team_lead"] },
    { href: "/organization", label: "Organization", icon: <Network size={18} />, roles: ["admin", "dept_head", "team_lead"] },
    { href: "/templates", label: "Templates", icon: <LayoutTemplate size={18} />, roles: ["admin", "dept_head", "team_lead"] },
    { href: "/analytics", label: "Insights", icon: <BarChart3 size={18} />, roles: ["admin", "dept_head", "team_lead"] },
    { href: "/notifications", label: "Notifications", icon: <Bell size={18} />, badge: unread },
  ];
  const items = nav.filter((n) => !n.roles || n.roles.includes(role));
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const mobileTabs = [
    items.find((i) => i.href === "/")!,
    items.find((i) => i.href === "/tasks")!,
    items.find((i) => i.href === "/notifications")!,
  ];

  return (
    <QuickCreate.Provider value={{ openTask: (d) => setCreate({ open: true, eventId: d?.eventId }), openDetail }}>
      <Suspense fallback={null}><TaskParamWatcher open={openDetail} /></Suspense>
      <PushSync userId={me.id} />
      <TaskSheet taskId={detail} onClose={closeDetail} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface lg:flex">
        <Brand />
        <nav aria-label="Primary" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
          {items.map((i) => <NavLink key={i.href} item={i} active={active(i.href)} />)}
        </nav>
        <div className="border-t border-line p-3">
          <SignedInAs {...account} />
        </div>
      </aside>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <Brand compact />
        <div className="flex items-center gap-1">
          {isLeader && (
            <Button size="sm" variant="primary" onClick={() => setCreate({ open: true })} aria-label="New task"><Plus size={16} />Task</Button>
          )}
          <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5">
            <Bell size={20} />
            {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
          </Link>
          <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5"><Menu size={20} /></button>
        </div>
      </header>

      {/* Desktop top actions */}
      <div className="hidden lg:block lg:pl-[248px]">
        <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-8 backdrop-blur">
          <p className="text-[13px] text-ink-3">{units.find((u) => !u.parentId)?.name} <span className="mx-1.5">·</span> <span className="text-ink-2">{ROLE_LABEL[role]}</span></p>
          <div className="flex items-center gap-2">
            {isLeader && <Button variant="primary" size="sm" onClick={() => setCreate({ open: true })}><Plus size={15} />New task</Button>}
            <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5">
              <Bell size={19} />
              {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
          </div>
        </div>
      </div>

      <main id="main" className="min-h-screen px-4 pb-28 pt-5 sm:px-6 lg:pl-[calc(248px+2rem)] lg:pr-8 lg:pb-12 lg:pt-8 lg:min-h-[calc(100vh-3.5rem)]">
        <div className="mx-auto w-full max-w-[1120px]">
          {children}
        </div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden">
        <ul className="mx-auto flex max-w-xl items-stretch justify-around">
          {mobileTabs.map((i) => (
            <li key={i.href} className="flex-1">
              <Link href={i.href} aria-current={active(i.href) ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active(i.href) ? "text-primary" : "text-ink-3")}>
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active(i.href) && "bg-primary-50")}>{i.icon}</span>
                {i.label.replace("My tasks", "Tasks")}
                {!!i.badge && <span className="absolute left-1/2 top-1.5 ml-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{i.badge}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/40 anim-fade" onClick={() => setMenuOpen(false)} />
          <div className="anim-sheet-up absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-surface p-4 safe-bottom">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-display text-lg font-semibold">Menu</p>
              <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5"><X size={18} /></button>
            </div>
            <div className="space-y-0.5">
              {items.map((i) => <NavLink key={i.href} item={i} active={active(i.href)} onClick={() => setMenuOpen(false)} />)}
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <SignedInAs {...account} />
            </div>
          </div>
        </div>
      )}

      <CreateTaskModal open={create.open} defaultEventId={create.eventId} onClose={() => setCreate({ open: false })} />

      {/* Toasts */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex flex-col items-center gap-2 px-4 lg:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className="anim-pop pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl bg-ink px-4 py-3 text-sm text-white shadow-pop">
            {t.tone === "success" ? <CheckCircle2 size={18} className="shrink-0 text-[#6ee7a5]" /> : t.tone === "warning" ? <TriangleAlert size={18} className="shrink-0 text-[#fbbf24]" /> : <Info size={18} className="shrink-0 text-[#93c5fd]" />}
            <span>{t.message}</span>
            <button onClick={() => dismissToast(t.id)} aria-label="Dismiss" className="-mr-1 ml-1 rounded p-1 text-white/60 hover:text-white"><X size={14} /></button>
          </div>
        ))}
      </div>
    </QuickCreate.Provider>
  );
}

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", !compact && "h-16 px-5")}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white">
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v5M9.5 5.5h5" /><path d="M5 21V11l7-3 7 3v10" /><path d="M10 21v-5a2 2 0 014 0v5" /></svg>
      </span>
      <span className="font-display text-xl font-semibold tracking-tight">ChurchFlow</span>
    </Link>
  );
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors", active ? "bg-primary-50 text-primary" : "text-ink-2 hover:bg-black/5 hover:text-ink")}
    >
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {!!item.badge && <span className="rounded-full bg-danger px-1.5 text-[11px] font-bold leading-5 text-white">{item.badge}</span>}
    </Link>
  );
}
