import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { errorResponse, mutation } from "@/server/http";
import { vapid } from "@/server/push";
import { getViewer } from "@/server/viewer";

const { pushSubscriptions } = schema;

/* The server POSTs to whatever endpoint is stored, so only real browser push services are accepted. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
const endpoint = z
  .url({ protocol: /^https$/ })
  .max(1000)
  .refine((v) => {
    const url = new URL(v);
    return !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  }, "Unsupported push service.");
const key = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/);

const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("subscribe"), endpoint, p256dh: key.min(80).max(100), auth: key.min(16).max(40) }),
  z.strictObject({ action: z.literal("unsubscribe"), endpoint }),
]);

/** The public key browsers need to subscribe; null when push isn't configured. */
export async function GET() {
  try {
    await getViewer();
    return Response.json({ ok: true, data: { publicKey: vapid()?.publicKey ?? null } });
  } catch (e) {
    return errorResponse(e);
  }
}

export const POST = mutation(input, async (viewer, body) => {
  if (body.action === "unsubscribe") {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, body.endpoint), eq(pushSubscriptions.userId, viewer.id)));
    return;
  }
  const values = { userId: viewer.id, p256dh: body.p256dh, auth: body.auth };
  // The same browser may now be signed in as someone else: the latest subscriber owns the endpoint.
  await db
    .insert(pushSubscriptions)
    .values({ endpoint: body.endpoint, ...values })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
});
