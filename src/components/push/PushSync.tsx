"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { pushSupported, syncPush } from "@/lib/push-client";

/** Keeps the subscription current, and refreshes the open app when a push arrives. */
export function PushSync({ userId }: { userId: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!pushSupported()) return;
    syncPush(userId).catch((e) => console.warn("[push] sync failed", e));
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "push") router.refresh();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [userId, router]);
  return null;
}
