"use client";

import { useState } from "react";
import { Check, CircleHelp, Lock, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button, TextInput } from "../ui";
import { cn } from "@/lib/utils";
import type { ChurchEvent, RsvpResponse } from "@/lib/types";

export function RsvpButtons({ event, userId }: { event: ChurchEvent; userId: string }) {
  const { respond } = useStore();
  const p = event.participants.find((x) => x.userId === userId);
  const [pending, setPending] = useState<RsvpResponse | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();
  if (!p) return null;

  if (event.responsesClosed) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
        <Lock size={14} />Responses are closed. You {p.response === "unanswered" ? "haven't replied" : `replied: ${p.response}`}. Contact the organizer to change it.
      </p>
    );
  }

  function pick(r: RsvpResponse) {
    if (r === "confirmed") { const res = respond(event.id, userId, r); if (!res.ok) setError(res.error); setPending(null); }
    else setPending(r);
  }
  function save() {
    const res = respond(event.id, userId, pending!, reason.trim() || undefined);
    if (!res.ok) setError(res.error);
    setPending(null); setReason("");
  }

  const opts: { r: RsvpResponse; label: string; icon: React.ReactNode; on: string }[] = [
    { r: "confirmed", label: "I'll be there", icon: <Check size={16} />, on: "border-ok bg-ok-50 text-ok" },
    { r: "unsure", label: "Not sure", icon: <CircleHelp size={16} />, on: "border-warn bg-warn-50 text-warn" },
    { r: "declined", label: "Can't make it", icon: <X size={16} />, on: "border-danger bg-danger-50 text-danger" },
  ];

  return (
    <div>
      <div role="radiogroup" aria-label={`Your response to ${event.name}`} className="grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <button
            key={o.r}
            role="radio"
            aria-checked={p.response === o.r}
            onClick={() => pick(o.r)}
            className={cn("flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border px-2 text-[13px] font-medium transition-colors sm:text-sm", p.response === o.r ? o.on : "border-line-strong bg-surface text-ink hover:bg-surface-2")}
          >
            {o.icon}<span>{o.label}</span>
          </button>
        ))}
      </div>
      {pending && (
        <div className="anim-pop mt-2.5 flex gap-2">
          <TextInput aria-label="Reason (optional)" data-autofocus autoFocus placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
          <Button variant="primary" onClick={save}>Save</Button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {p.response !== "unanswered" && !pending && <p className="mt-2 text-xs text-ink-3">You can change this anytime while responses are open.{p.reason ? ` Your note: “${p.reason}”` : ""}</p>}
    </div>
  );
}
