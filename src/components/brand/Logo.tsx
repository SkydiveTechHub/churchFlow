import { useId } from "react";
import { cn } from "@/lib/utils";

/** The KYNETX mark: a K whose arms read as one handoff moving forward. Also used for the app icons. */
export function Mark({ size = 32, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d4aff" />
          <stop offset="1" stopColor="#3b2bb8" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${id})`} />
      <path d="M10 8.5v15" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" fill="none" />
      <path d="M21.5 8.5 13 16l8.5 7.5" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="23" cy="16" r="2.6" fill="#34e0d0" />
    </svg>
  );
}

export function Logo({ size = 30, inverse, className }: { size?: number; inverse?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Mark size={size} />
      <span className={cn("font-brand font-bold leading-none tracking-[0.08em]", inverse ? "text-white" : "text-ink")} style={{ fontSize: size * 0.58 }}>KYNETX</span>
    </span>
  );
}
