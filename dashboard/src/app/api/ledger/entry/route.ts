import { NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { roundMoney } from "@/lib/ledger-math.mjs";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidIsoDate(value: string): boolean {
  const match = DATE_REGEX.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() + 1 === month &&
    dt.getUTCDate() === day
  );
}

export async function PUT(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const customerId =
    typeof record.customerId === "string" ? record.customerId.trim() : "";
  const entryDate =
    typeof record.entryDate === "string" ? record.entryDate.trim() : "";
  const clientToday =
    typeof record.clientToday === "string" ? record.clientToday.trim() : "";
  const rawAmount = Number(record.amount ?? 0);
  const rawPaid = Number(record.paid ?? 0);

  if (!UUID_REGEX.test(customerId)) {
    return NextResponse.json({ error: "Invalid customerId." }, { status: 400 });
  }
  if (!isValidIsoDate(entryDate)) {
    return NextResponse.json(
      { error: "Invalid entryDate. Expected YYYY-MM-DD." },
      { status: 400 }
    );
  }
  if (entryDate < "2026-12-01") {
    return NextResponse.json(
      { error: "Ledger starts on December 1, 2026." },
      { status: 400 }
    );
  }

  // Max calendar date anywhere on Earth (UTC+14), plus optional client local date guard
  const maxEarthToday = new Date(Date.now() + 14 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const effectiveToday =
    clientToday && isValidIsoDate(clientToday) && clientToday <= maxEarthToday
      ? clientToday
      : maxEarthToday;

  if (entryDate > effectiveToday) {
    return NextResponse.json(
      { error: "Future dates cannot be edited. Only past and today's entries are editable." },
      { status: 400 }
    );
  }
  if (
    !Number.isFinite(rawAmount) ||
    rawAmount < 0 ||
    !Number.isFinite(rawPaid) ||
    rawPaid < 0
  ) {
    return NextResponse.json(
      { error: "Amount and paid must be non-negative numbers." },
      { status: 400 }
    );
  }

  const amount = roundMoney(rawAmount);
  const paid = roundMoney(rawPaid);

  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT customer_id, to_char(entry_date, 'YYYY-MM-DD') AS entry_date, amount, paid
      FROM upsert_ledger_entry(
        ${customerId}::uuid,
        ${entryDate}::date,
        ${amount}::numeric(12, 2),
        ${paid}::numeric(12, 2)
      )
    `) as Array<{
      customer_id: string;
      entry_date: string;
      amount: string | number;
      paid: string | number;
    }>;

    const saved = rows[0];
    return NextResponse.json({
      ok: true,
      entry: {
        customerId: saved.customer_id,
        entryDate: saved.entry_date,
        amount: Number(saved.amount),
        paid: Number(saved.paid),
      },
    });
  } catch (error) {
    return handleDbError(error, "Failed to save ledger entry");
  }
}
