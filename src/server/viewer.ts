import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/session";
import type { Membership, Role } from "@/lib/types";
import { buildAccess, organizationOf, type Access } from "./access";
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
  // Units are a small tree; memberships grow with every member, so only this person's are read.
  const [allUnits, mine] = await Promise.all([
    db.select().from(schema.orgUnits),
    db.select().from(schema.memberships).where(eq(schema.memberships.userId, session.user.id)),
  ]);
  const memberships = mine.map(({ unitId, role }) => ({ unitId, role }));
  const units = organizationOf(allUnits, memberships.map((m) => m.unitId));
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    memberships,
    units,
    ...buildAccess(session.user.id, memberships, units),
  };
}
