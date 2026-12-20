"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, ListChecks, Plus, Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn, dueLabel } from "@/lib/utils";

interface Item { id: string; label: string; hint?: string; icon: React.ReactNode; group: string; run: () => void }

/** ⌘K / Ctrl+K: jump to a page, open a task, or start a new one without touching the mouse. */
export function CommandPalette(props: Props) {
  return props.open ? <Palette {...props} /> : null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  pages: { href: string; label: string; icon: React.ReactNode }[];
  onOpenTask: (id: string) => void;
  onNewTask?: () => void;
}

function Palette({ onClose, pages, onOpenTask, onNewTask }: Props) {
  const { tasks } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { input.current?.focus(); }, []);

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase();
    const list: Item[] = [];
    if (onNewTask && (!term || "new task create".includes(term))) list.push({ id: "new", label: "New task", hint: "Create", icon: <Plus size={16} />, group: "Actions", run: onNewTask });
    pages.filter((p) => !term || p.label.toLowerCase().includes(term)).forEach((p) => list.push({ id: p.href, label: p.label, hint: "Go to", icon: p.icon, group: "Pages", run: () => router.push(p.href) }));
    if (term) {
      tasks.filter((t) => t.title.toLowerCase().includes(term)).slice(0, 7).forEach((t) =>
        list.push({ id: t.id, label: t.title, hint: dueLabel(t.due), icon: <ListChecks size={16} />, group: "Tasks", run: () => onOpenTask(t.id) }));
    }
    return list;
  }, [q, tasks, pages, router, onNewTask, onOpenTask]);

  const choose = (i: Item | undefined) => { if (i) { onClose(); i.run(); } };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 bg-ink/40 anim-fade" onClick={onClose} aria-hidden />
      <div className="anim-pop relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={16} className="text-ink-3" />
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setIndex(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              else if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(items.length - 1, i + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(0, i - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); choose(items[index]); }
            }}
            placeholder="Search tasks and pages…"
            aria-label="Search tasks and pages"
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink-3">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-1.5" role="listbox">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink-3">Nothing found for “{q}”.</li>}
          {items.map((it, i) => (
            <li key={it.group + it.id} role="option" aria-selected={i === index}>
              {(i === 0 || items[i - 1].group !== it.group) && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{it.group}</p>}
              <button
                onMouseMove={() => setIndex(i)}
                onClick={() => choose(it)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm", i === index ? "bg-primary-50 text-primary" : "text-ink")}
              >
                <span className={cn("shrink-0", i === index ? "text-primary" : "text-ink-3")}>{it.icon}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                {it.hint && <span className="shrink-0 text-xs text-ink-3">{it.hint}</span>}
                {i === index && <CornerDownLeft size={13} className="shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
