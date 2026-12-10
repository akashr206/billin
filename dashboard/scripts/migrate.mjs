import fs from "node:fs";
import path from "node:path";
import { Pool } from "@neondatabase/serverless";
import { loadLocalEnv } from "./load-env.mjs";

loadLocalEnv();

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("Missing DATABASE_URL. Set it in .env.local or your environment.");
  process.exit(1);
}

const schemaPath = path.join(process.cwd(), "db", "schema.sql");
const schemaSql = fs.readFileSync(schemaPath, "utf8");

const pool = new Pool({ connectionString: databaseUrl });

try {
  await pool.query(schemaSql);
  console.log("Neon database schema migrated successfully.");
} catch (error) {
  console.error("Schema migration failed:", error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
