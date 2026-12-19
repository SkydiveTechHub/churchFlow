"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn, nowIso } from "@/lib/utils";
import type { Tone } from "../ui";

export function greeting() {
  const h = new Date(nowIso()).getUTCHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* ---------------- Hero ---------------- */

export function Hero({ eyebrow, title, subtitle, actions, aside }: { eyebrow: string; title: string; subtitle: ReactNode; actions?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="hero mb-6 rounded-2xl p-5 sm:p-7">
      <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#f3cf8b]">{eyebrow}</p>
          <h1 className="mt-1.5 font-display text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">{title}</h1>
          <p className="mt-1.5 text-[15px] text-white/80">{subtitle}</p>
          {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
    </section>
  );
}

/** Buttons that sit on the hero. `solid` is the one primary action. */
export function HeroButton({ children, onClick, href, solid }: { children: ReactNode; onClick?: () => void; href?: string; solid?: boolean }) {
  const cls = cn(
    "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap transition-colors",
    solid ? "hero-btn-solid" : "hero-btn-ghost",
  );
  return href ? <Link href={href} className={cls}>{children}</Link> : <button onClick={onClick} className={cls}>{children}</button>;
}

/* ---------------- Progress ring ---------------- */

export function Ring({ value, size = 96, stroke = 9, label, children, onDark }: { value: number; size?: number; stroke?: number; label: string; children?: ReactNode; onDark?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(pct)}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke={onDark ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.07)"} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke={onDark ? "#f3cf8b" : "var(--primary)"} strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: "stroke-dashoffset .6s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/* ---------------- KPI tile ---------------- */

const KPI_TONE: Record<Tone, string> = {
  neutral: "bg-black/[0.05] text-ink-2",
  ok: "bg-ok-50 text-ok",
  warn: "bg-warn-50 text-warn",
  danger: "bg-danger-50 text-danger",
  info: "bg-info-50 text-info",
  primary: "bg-primary-50 text-primary",
  violet: "bg-violet-50 text-violet",
  gold: "bg-gold-50 text-gold",
};

export function Kpi({ label, value, sub, icon, tone = "primary", href, onClick }: { label: string; value: ReactNode; sub: string; icon: ReactNode; tone?: Tone; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      <div className="flex items-center gap-2.5">
        <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", KPI_TONE[tone])}>{icon}</span>
        <p className="text-[13px] font-medium text-ink-2">{label}</p>
      </div>
      <p className="mt-3 font-display text-[34px] font-semibold leading-none tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs text-ink-3">{sub}</p>
    </>
  );
  const cls = "lift block h-full w-full rounded-2xl border border-line bg-surface p-4 text-left shadow-card";
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/* ---------------- Section ---------------- */

export function Section({ title, hint, href, hrefLabel = "View all", children, className }: { title: string; hint?: string; href?: string; hrefLabel?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold leading-tight">{title}</h2>
          {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
        </div>
        {href && <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-primary hover:underline">{hrefLabel} <ArrowRight size={13} /></Link>}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Attention row ---------------- */

export function AttentionRow({ label, tone, title, meta, onClick }: { label: string; tone: Tone; title: string; meta: string; onClick: () => void }) {
  const bar: Partial<Record<Tone, string>> = { danger: "bg-danger", warn: "bg-warn", violet: "bg-violet", info: "bg-info", gold: "bg-gold" };
  const pill = KPI_TONE[tone];
  return (
    <button onClick={onClick} className="group relative flex w-full items-center gap-3 py-3 pl-5 pr-4 text-left hover:bg-surface-2">
      <span aria-hidden className={cn("absolute inset-y-2.5 left-0 w-1 rounded-r-full", bar[tone] ?? "bg-primary")} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs text-ink-3">{meta}</span>
      </span>
      <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", pill)}>{label}</span>
      <ArrowRight size={14} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/** Horizontally-scrolling quick links shown under the hero on small screens. */
export function QuickLinks({ items }: { items: { href: string; label: string; icon: ReactNode }[] }) {
  return (
    <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      {items.map((i) => (
        <Link key={i.href + i.label} href={i.href} className="lift inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink-2 shadow-card hover:text-primary">
          <span className="text-primary">{i.icon}</span>{i.label}
        </Link>
      ))}
    </div>
  );
}
