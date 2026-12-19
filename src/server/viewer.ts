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

/**
 * The signed-in user plus what they are allowed to touch. Always read fresh from the database.
 * `units` holds only the viewer's own organization: it is the tenant boundary for everything else.
 */
export async function getViewer(): Promise<Viewer> {
  const session = await getSession();
  if (!session) throw new HttpError(401, "Please sign in.");
  const mine = await db.select().from(schema.memberships).where(eq(schema.memberships.userId, session.user.id));
  const memberships = mine.map(({ unitId, role }) => ({ unitId, role }));
  // Tenant boundary: only the units of the church this person belongs to are ever read.
  const [home] = memberships.length
    ? await db.select({ organizationId: schema.orgUnits.organizationId }).from(schema.orgUnits).where(inArray(schema.orgUnits.id, memberships.map((m) => m.unitId))).limit(1)
    : [];
  const units = home ? await db.select().from(schema.orgUnits).where(eq(schema.orgUnits.organizationId, home.organizationId)) : [];
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    memberships,
    units,
    ...buildAccess(session.user.id, memberships, units),
  };
}
