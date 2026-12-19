import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { mutation } from "@/server/http";

const input = z.strictObject({ ids: z.array(z.string().max(64)).max(200) });

export const POST = mutation(input, async (viewer, { ids }) => {
  if (!ids.length) return;
  // Only the viewer's own notifications can be marked, whatever ids are sent.
  const own = await db
    .select({ id: schema.notifications.id })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.forUserId, viewer.id), inArray(schema.notifications.id, ids)));
  if (!own.length) return;
  await db
    .insert(schema.notificationReads)
    .values(own.map((n) => ({ notificationId: n.id, userId: viewer.id })))
    .onConflictDoNothing();
});
