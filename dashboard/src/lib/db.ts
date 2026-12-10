import { neon, Pool } from "@neondatabase/serverless";
import { NextResponse } from "next/server";

export class DatabaseConfigError extends Error {
  constructor(message = "DATABASE_URL is not configured.") {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

function getConnectionString(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new DatabaseConfigError(
      "DATABASE_URL is missing. Add your Neon Postgres connection string to .env.local or your host environment variables."
    );
  }
  return url;
}

export function getSql() {
  return neon(getConnectionString());
}

export function createDbPool() {
  return new Pool({ connectionString: getConnectionString() });
}

export function handleDbError(error: unknown, fallbackMessage: string) {
  if (error instanceof DatabaseConfigError) {
    return NextResponse.json(
      { error: error.message, code: "DB_NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  const pgCode =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  if (pgCode === "42P01" || pgCode === "42883") {
    return NextResponse.json(
      {
        error:
          "Neon database schema is not initialized yet. Run `npm run db:migrate` or execute `dashboard/db/schema.sql` in Neon SQL Editor.",
        code: "SCHEMA_NOT_INITIALIZED",
      },
      { status: 503 }
    );
  }

  console.error(fallbackMessage, error);
  const message =
    error instanceof Error && error.message ? error.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: 500 });
}
