"use client";

import { useEffect, useState } from "react";
import { Toggle } from "@/components/ui";
import { currentSubscription, disablePush, enablePush, publicKey, pushSupported } from "@/lib/push-client";
import { useStore } from "@/lib/store";

type State = { status: "loading" } | { status: "unavailable"; reason: string } | { status: "ready"; key: string; on: boolean };

export function PushSetting() {
  const { me, toast } = useStore();
  const [state, setState] = useState<State>({ status: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async (): Promise<State> => {
      if (!pushSupported()) {
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
        return { status: "unavailable", reason: ios ? "On iPhone or iPad, first add ChurchFlow to your Home Screen (Share, then Add to Home Screen) and open it from there." : "This browser doesn't support push notifications." };
      }
      const key = await publicKey();
      if (!key) return { status: "unavailable", reason: "Push notifications aren't set up on this server yet." };
      return { status: "ready", key, on: Notification.permission === "granted" && !!(await currentSubscription()) };
    })()
      .catch((): State => ({ status: "unavailable", reason: "Couldn't check push notifications. Reload to try again." }))
      .then(setState);
  }, []);

  async function change(on: boolean) {
    if (state.status !== "ready" || busy) return;
    setBusy(true);
    try {
      if (on) await enablePush(me.id, state.key);
      else await disablePush();
      setState({ ...state, on });
      toast(on ? "Push notifications are on for this device" : "Push notifications are off for this device");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't change push notifications.", "warning");
    }
    setBusy(false);
  }

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div>
        <p className="text-sm font-medium">Push notifications</p>
        <p className="text-[13px] text-ink-3">{state.status === "unavailable" ? state.reason : "Get alerts on this device, even when ChurchFlow is closed."}</p>
      </div>
      {state.status === "ready" && <Toggle checked={state.on} onChange={change} label="Push notifications" />}
    </div>
  );
}
