/** Browser side of Web Push. Import from client components only. */

/* Who turned push on in this browser, so it is never silently enabled for the next person to sign in. */
const OWNER = "churchflow.push.user";

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function api<T>(body?: object): Promise<T> {
  const res = await fetch("/api/push", body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const json = await res.json();
  if (!json.ok) throw new Error(json.error);
  return json.data;
}

export const publicKey = async () => (await api<{ publicKey: string | null }>()).publicKey;

const register = () => navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });

export async function currentSubscription() {
  return (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;
}

const save = (sub: PushSubscription) => {
  const { endpoint, keys } = sub.toJSON();
  return api({ action: "subscribe", endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
};

function decodeKey(base64: string) {
  const raw = atob(base64.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Must be called from a click: asks for permission, subscribes and saves. */
export async function enablePush(userId: string, key: string) {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked. Allow them in your browser settings.");
  await register();
  const { pushManager } = await navigator.serviceWorker.ready;
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(key) });
  try {
    await save(sub);
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
  localStorage.setItem(OWNER, userId);
}

export async function disablePush() {
  if (!pushSupported()) return;
  localStorage.removeItem(OWNER);
  const sub = await currentSubscription();
  if (!sub) return;
  const { endpoint } = sub;
  await sub.unsubscribe();
  await api({ action: "unsubscribe", endpoint });
}

/** On app load: re-link this browser's subscription to the current session (e.g. after signing in again). */
export async function syncPush(userId: string) {
  if (!pushSupported()) return;
  const sub = await currentSubscription();
  if (!sub) return;
  if (localStorage.getItem(OWNER) !== userId) {
    await sub.unsubscribe();
    return;
  }
  await register(); // picks up a changed service worker
  await save(sub);
}
