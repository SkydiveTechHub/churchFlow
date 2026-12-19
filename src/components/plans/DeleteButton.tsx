"use client";

import { useState } from "react";
import { Button, Modal } from "../ui";
import type { Result } from "@/lib/store";

export function DeleteButton({ title, body, onDelete }: { title: string; body: string; onDelete: () => Promise<Result> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    const result = await onDelete();
    setBusy(false);
    if (result.ok) setOpen(false);
  }
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Delete</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} size="sm" footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="danger" onClick={confirm} disabled={busy}>Delete</Button></>}>
        <p className="text-sm text-ink-2">{body}</p>
      </Modal>
    </>
  );
}
