import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import type { Membership, Role } from "@/lib/types";
import { buildAccess, type Access } from "./access";
import { HttpError } from "./errors";

export interface Viewer extends Access {
  id: string;
  name: string;
  email: string;
  role: Role;
  memberships: Membership[];
  units: (typeof schema.orgUnits.$inferSelect)[];
}

const { users, memberships: membershipTable, orgUnits } = schema;

/**
 * The signed-in user plus what they are allowed to touch. Always read fresh from the database,
 * in one round trip. `units` holds only the viewer's own organization: it is the tenant boundary.
 */
export async function getViewer(): Promise<Viewer> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Please sign in.");
  const { id } = session.user;

  const [mine, units, [profile]] = await Promise.all([
    db.select({ unitId: membershipTable.unitId, role: membershipTable.role }).from(membershipTable).where(eq(membershipTable.userId, id)),
    // Every unit of the church(es) this person belongs to, found in a single statement.
    db
      .select()
      .from(orgUnits)
      .where(
        inArray(
          orgUnits.organizationId,
          db.select({ o: orgUnits.organizationId }).from(orgUnits).innerJoin(membershipTable, eq(membershipTable.unitId, orgUnits.id)).where(eq(membershipTable.userId, id)),
        ),
      ),
    db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, id)),
  ]);

  // First sign-in (or the email changed): keep the app profile in step with the Supabase account.
  const name = profile?.name ?? session.user.name;
  if (!profile) {
    await db.insert(users).values({ id, name, email: session.user.email, status: "active" }).onConflictDoNothing({ target: users.id });
  } else if (profile.email.toLowerCase() !== session.user.email) {
    await db.update(users).set({ email: session.user.email, updatedAt: new Date() }).where(eq(users.id, id));
  }

  return {
    id,
    name,
    email: session.user.email,
    memberships: mine,
    units,
    ...buildAccess(id, mine, units),
  };
}
