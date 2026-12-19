import { createConnection } from "../src/db/client";

const conn = createConnection({ migrations: true });
await conn.migrate("./drizzle");
await conn.close();
console.log("migrations applied");
