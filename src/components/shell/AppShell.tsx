"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BarChart3, Bell, CheckCircle2, ChevronsUpDown, GitBranch, Home, Info, LayoutTemplate, ListChecks, LogOut, Menu, Network, Plus, Search, TriangleAlert, X,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { ROLE_LABEL, type AppNotification, type Role, type User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Avatar, Button } from "../ui";
import { TaskSheet } from "../tasks/TaskSheet";
import { CreateTaskModal } from "../tasks/CreateTaskModal";
import { SignedInAs, signOut } from "../auth/AuthForm";
import { PushSync } from "../push/PushSync";
import { CommandPalette } from "./CommandPalette";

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

interface NavItem { href: string; label: string; icon: ReactNode; badge?: number }
interface NavGroup { label?: string; items: NavItem[] }

export function AppShell({ children, account }: { children: ReactNode; account: { name: string; email: string } }) {
  const { role, me, units, managedUnitIds, notifications, toasts, dismissToast, syncing } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [create, setCreate] = useState<{ open: boolean; eventId?: string }>({ open: false });
  const [detail, setDetail] = useState<string | null>(null);
  const openDetail = useCallback((id: string | null) => setDetail(id), []);
  const closeDetail = () => {
    setDetail(null);
    if (typeof window !== "undefined" && window.location.search.includes("task=")) router.replace(pathname, { scroll: false });
  };

  const unread = visibleNotifications(notifications, role, me).filter((n) => !n.read).length;
  const isLeader = managedUnitIds.length > 0;
  const churchName = units.find((u) => !u.parentId)?.name ?? "";

  const groups: NavGroup[] = [
    { items: [
      { href: "/", label: "Home", icon: <Home size={17} /> },
      { href: "/tasks", label: "My tasks", icon: <ListChecks size={17} /> },
      { href: "/notifications", label: "Notifications", icon: <Bell size={17} />, badge: unread },
    ] },
    ...(isLeader ? [
      { label: "Plan", items: [
        { href: "/workflows", label: "Workflows", icon: <GitBranch size={17} /> },
        { href: "/templates", label: "Templates", icon: <LayoutTemplate size={17} /> },
      ] },
      { label: "Manage", items: [
        { href: "/organization", label: "Organization", icon: <Network size={17} /> },
        { href: "/analytics", label: "Insights", icon: <BarChart3 size={17} /> },
      ] },
    ] : []),
  ];
  const all = groups.flatMap((g) => g.items);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // ⌘K / Ctrl+K opens search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((s) => !s); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const startTask = () => setCreate({ open: true });

  return (
    <QuickCreate.Provider value={{ openTask: (d) => setCreate({ open: true, eventId: d?.eventId }), openDetail }}>
      <Suspense fallback={null}><TaskParamWatcher open={openDetail} /></Suspense>
      <PushSync userId={me.id} />
      <TaskSheet taskId={detail} onClose={closeDetail} />
      <CommandPalette open={search} onClose={() => setSearch(false)} pages={all.map((i) => ({ href: i.href, label: i.label, icon: i.icon }))} onOpenTask={openDetail} onNewTask={isLeader ? startTask : undefined} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-white">Skip to content</a>

      {/* Saving / syncing indicator */}
      <div aria-hidden className={cn("pointer-events-none fixed inset-x-0 top-0 z-[90] h-0.5 overflow-hidden transition-opacity duration-200", syncing ? "opacity-100" : "opacity-0")}>
        <div className="anim-sync h-full w-full bg-primary" />
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-line bg-surface lg:flex">
        <Brand />
        <div className="mx-3 mb-3 flex items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-2.5 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-white">{churchName.charAt(0).toUpperCase()}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-tight">{churchName}</span><span className="block truncate text-xs text-ink-3">{ROLE_LABEL[role]}</span></span>
        </div>
        <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 pb-3">
          {groups.map((g, i) => (
            <div key={i} className={cn(i > 0 && "mt-4")}>
              {g.label && <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{g.label}</p>}
              <div className="space-y-0.5">{g.items.map((it) => <NavLink key={it.href} item={it} active={active(it.href)} />)}</div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Desktop top bar */}
      <div className="hidden lg:block lg:pl-[236px]">
        <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-8 backdrop-blur">
          <button onClick={() => setSearch(true)} className="flex h-9 w-full max-w-sm items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink-3 hover:border-ink-3/50">
            <Search size={15} /><span className="flex-1 text-left">Search tasks and pages</span><kbd className="rounded border border-line px-1.5 text-[11px]">⌘K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-2">
            {isLeader && <Button variant="primary" size="sm" onClick={startTask}><Plus size={15} />New task</Button>}
            <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5">
              <Bell size={18} />
              {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{unread}</span>}
            </Link>
            <UserMenu account={account} me={me} open={userMenu} setOpen={setUserMenu} />
          </div>
        </div>
      </div>

      {/* Mobile / tablet top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface/95 px-4 backdrop-blur lg:hidden">
        <Brand compact />
        <div className="flex items-center gap-1">
          <button onClick={() => setSearch(true)} aria-label="Search" className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5"><Search size={19} /></button>
          <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-2 hover:bg-black/5"><Menu size={20} /></button>
        </div>
      </header>

      <main id="main" className="min-h-screen px-4 pb-28 pt-5 sm:px-6 lg:min-h-[calc(100vh-3.5rem)] lg:pl-[calc(236px+2rem)] lg:pr-8 lg:pb-12 lg:pt-7">
        <div className="mx-auto w-full max-w-[1120px]">{children}</div>
      </main>

      {/* Mobile bottom tab bar */}
      <nav aria-label="Primary" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden">
        <ul className="mx-auto flex max-w-xl items-stretch justify-around">
          {[all[0], all[1]].map((i) => <TabLink key={i.href} item={i} active={active(i.href)} />)}
          {isLeader && (
            <li className="flex flex-1 items-center justify-center">
              <button onClick={startTask} aria-label="New task" className="-mt-5 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-pop"><Plus size={22} /></button>
            </li>
          )}
          <TabLink item={all[2]} active={active(all[2].href)} />
          <li className="flex-1"><button onClick={() => setMenuOpen(true)} className="flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-ink-3"><span className="flex h-7 w-12 items-center justify-center"><Menu size={18} /></span>More</button></li>
        </ul>
      </nav>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/40 anim-fade" onClick={() => setMenuOpen(false)} />
          <div className="anim-sheet-up safe-bottom absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="min-w-0"><p className="truncate font-semibold">{churchName}</p><p className="text-xs text-ink-3">{ROLE_LABEL[role]}</p></div>
              <button onClick={() => setMenuOpen(false)} aria-label="Close menu" className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/5"><X size={18} /></button>
            </div>
            {groups.map((g, i) => (
              <div key={i} className="mb-2">
                {g.label && <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{g.label}</p>}
                {g.items.map((it) => <NavLink key={it.href} item={it} active={active(it.href)} onClick={() => setMenuOpen(false)} />)}
              </div>
            ))}
            <div className="mt-3 border-t border-line pt-4"><SignedInAs {...account} /></div>
          </div>
        </div>
      )}

      <CreateTaskModal open={create.open} defaultEventId={create.eventId} onClose={() => setCreate({ open: false })} />

      {/* Toasts */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex flex-col items-center gap-2 px-4">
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

function UserMenu({ account, me, open, setOpen }: { account: { name: string; email: string }; me: User; open: boolean; setOpen: (v: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open, setOpen]);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" className="flex items-center gap-1.5 rounded-lg p-1 hover:bg-black/5">
        <Avatar user={me} size={30} /><ChevronsUpDown size={14} className="text-ink-3" />
      </button>
      {open && (
        <div role="menu" className="anim-pop absolute right-0 top-11 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-pop">
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar user={me} size={34} />
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{account.name}</span><span className="block truncate text-xs text-ink-3">{account.email}</span></span>
          </div>
          <div className="my-1 border-t border-line" />
          <button role="menuitem" onClick={() => void signOut()} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-2 hover:bg-black/5"><LogOut size={15} />Sign out</button>
        </div>
      )}
    </div>
  );
}

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", !compact && "h-14 px-5")}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-white">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v5M9.5 5.5h5" /><path d="M5 21V11l7-3 7 3v10" /><path d="M10 21v-5a2 2 0 014 0v5" /></svg>
      </span>
      <span className="font-brand text-[19px] font-semibold tracking-tight">ChurchFlow</span>
    </Link>
  );
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn("relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors", active ? "bg-primary-50 text-primary" : "text-ink-2 hover:bg-black/5 hover:text-ink")}
    >
      {active && <span aria-hidden className="absolute -left-3 top-2 h-5 w-[3px] rounded-r-full bg-primary" />}
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {!!item.badge && <span className="rounded-full bg-danger px-1.5 text-[11px] font-bold leading-[18px] text-white">{item.badge}</span>}
    </Link>
  );
}

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <li className="flex-1">
      <Link href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-medium", active ? "text-primary" : "text-ink-3")}>
        <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-primary-50")}>{item.icon}</span>
        {item.label.replace("My tasks", "Tasks")}
        {!!item.badge && <span className="absolute left-1/2 top-1.5 ml-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">{item.badge}</span>}
      </Link>
    </li>
  );
}
