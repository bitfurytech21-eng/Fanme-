import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// A placeholder URL allows Next.js to compile during CI builds where secrets are not injected.
// Runtime requests fail clearly until DATABASE_URL is configured in the deployment environment.
const connectionString = process.env.DATABASE_URL || "postgresql://build:build@localhost:5432/fanme";
const sql = neon(connectionString);
export const db = drizzle(sql, { schema });
export * from "./schema";
