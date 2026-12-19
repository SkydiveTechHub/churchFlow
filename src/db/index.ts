import "server-only";
import { createConnection, type Db } from "./client";
import * as schema from "./schema";

// Survive dev hot-reloads without opening a second connection / PGlite instance.
const g = globalThis as unknown as { __conn?: ReturnType<typeof createConnection> };
const conn = (g.__conn ??= createConnection());

export const db: Db = conn.db;
export { schema };
export type { Db };
