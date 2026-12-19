import "server-only";

/**
 * The one account allowed to create an organization, set with ADMIN_EMAIL.
 * Fails closed: if it isn't set, nobody can create one.
 */
export function isChurchAdminEmail(email: string) {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return !!admin && email.toLowerCase() === admin;
}
