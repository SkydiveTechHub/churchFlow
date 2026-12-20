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

/* ---------------- Progress ring ---------------- */

export function Ring({ value, size = 64, stroke = 6, label, children }: { value: number; size?: number; stroke?: number; label: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(pct)}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} stroke="rgba(17,24,39,0.08)" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke="var(--primary)" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} style={{ transition: "stroke-dashoffset .6s ease" }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/** Greeting header with a small completion ring on the right. */
export function Intro({ eyebrow, title, subtitle, actions, progress }: { eyebrow?: string; title: string; subtitle: ReactNode; actions?: ReactNode; progress?: { value: number; label: string; caption: string } }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-3">{eyebrow}</p>}
        <h1 className="text-[24px] font-semibold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
        <p className="mt-1 max-w-xl text-sm text-ink-2">{subtitle}</p>
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {progress && (
        <div className="flex shrink-0 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
          <Ring value={progress.value} label={progress.label}><span className="text-[15px] font-semibold tabular-nums leading-none">{Math.round(progress.value)}%</span></Ring>
          <div><p className="text-sm font-semibold">{progress.label}</p><p className="text-xs text-ink-3">{progress.caption}</p></div>
        </div>
      )}
    </header>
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
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink-2">{label}</p>
        <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", KPI_TONE[tone])}>{icon}</span>
      </div>
      <p className="mt-2 text-[28px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs text-ink-3">{sub}</p>
    </>
  );
  const cls = "lift block h-full w-full rounded-xl border border-line bg-surface p-4 text-left shadow-card";
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}

/* ---------------- Section ---------------- */

export function Section({ title, hint, href, hrefLabel = "View all", children, className }: { title: string; hint?: string; href?: string; hrefLabel?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-2.5 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold leading-tight tracking-tight">{title}</h2>
          {hint && <p className="text-[13px] text-ink-3">{hint}</p>}
        </div>
        {href && <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-primary hover:underline">{hrefLabel} <ArrowRight size={13} /></Link>}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Attention row ---------------- */

export function AttentionRow({ label, tone, title, meta, onClick }: { label: string; tone: Tone; title: string; meta: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2">
      <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold", KPI_TONE[tone])}>{label}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-ink-3">{meta}</span>
      </span>
      <ArrowRight size={14} className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
