import "server-only";
import { eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import { sendNotification, WebPushError } from "web-push";
import { db, schema } from "@/db";

const { pushSubscriptions } = schema;

export interface PushMessage {
  userIds: string[];
  title: string;
  body: string;
  href: string;
}

/** VAPID settings, or null when push isn't configured (the app then works without it). */
export function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Delivers to every subscribed device of each recipient (devices unsubscribe when their user signs out). Best effort: failures are logged, not retried. */
async function deliver(message: PushMessage) {
  const keys = vapid();
  if (!keys) return;
  const rows = await db
    .select({ endpoint: pushSubscriptions.endpoint, p256dh: pushSubscriptions.p256dh, auth: pushSubscriptions.auth })
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, message.userIds));

  // Push payloads are limited to about 4 KB.
  const payload = JSON.stringify({ title: clip(message.title, 120), body: clip(message.body, 300), href: message.href });

  await Promise.all(
    rows.map(async ({ endpoint, p256dh, auth }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, { vapidDetails: keys, TTL: 60 * 60 * 24, timeout: 10_000 });
      } catch (e) {
        const status = e instanceof WebPushError ? e.statusCode : undefined;
        // 404/410: the browser dropped this subscription for good.
        if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
        // The endpoint is a secret capability URL, so only its host is logged.
        else console.error("[push] send failed", { host: new URL(endpoint).host, status, error: e instanceof Error ? e.message : String(e) });
      }
    }),
  );
}

/** Call only after the transaction that created the notifications has committed. */
export function sendPushAfterResponse(messages: PushMessage[]) {
  if (!messages.length) return;
  after(async () => {
    for (const message of messages) {
      await deliver(message).catch((e) => console.error("[push] delivery failed", e));
    }
  });
}
