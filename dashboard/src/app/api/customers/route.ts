import { connection, NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { roundMoney } from "@/lib/ledger-math.mjs";

export async function GET(request: NextRequest) {
  await connection();
  const includeArchived =
    request.nextUrl.searchParams.get("includeArchived") === "true";

  try {
    const sql = getSql();
    const rawRows = await sql`
      SELECT
        c.id,
        c.name,
        c.phone,
        c.whatsapp_group,
        c.bill_target_type,
        c.opening_balance,
        c.sort_order,
        c.is_active,
        c.created_at,
        c.updated_at,
        (
          c.opening_balance + COALESCE((
            SELECT SUM(le.amount - le.paid)
            FROM ledger_entries le
            WHERE le.customer_id = c.id
          ), 0)
        )::NUMERIC(12, 2) AS current_balance,
        (
          SELECT MAX(bd.sent_at)
          FROM bill_dispatches bd
          WHERE bd.customer_id = c.id
            AND bd.status = 'sent'
        ) AS last_sent_at,
        EXISTS (
          SELECT 1
          FROM ledger_entries le_any
          WHERE le_any.customer_id = c.id
        ) AS has_ledger_entries
      FROM customers c
      WHERE (${includeArchived}::boolean = TRUE OR c.is_active = TRUE)
      ORDER BY c.is_active DESC, c.sort_order ASC, c.created_at ASC, c.name ASC
    `;

    const customers = (
      rawRows as Array<{
        id: string;
        name: string;
        phone: string | null;
        whatsapp_group: string | null;
        bill_target_type: string;
        opening_balance: string | number;
        sort_order: number;
        is_active: boolean;
        created_at: string;
        updated_at: string;
        current_balance: string | number;
        last_sent_at: string | null;
        has_ledger_entries: boolean;
      }>
    ).map((row) => ({
      customerId: row.id,
      name: row.name,
      phone: row.phone,
      whatsappGroup: row.whatsapp_group,
      billTargetType: row.bill_target_type === "group" ? "group" : "phone",
      openingBalance: Number(row.opening_balance),
      sortOrder: row.sort_order,
      isActive: row.is_active,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      currentBalance: Number(row.current_balance),
      lastSentAt: row.last_sent_at,
      hasLedgerEntries: Boolean(row.has_ledger_entries),
    }));

    return NextResponse.json(
      { customers },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleDbError(error, "Failed to load customers");
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const phone =
    typeof record.phone === "string" && record.phone.trim().length > 0
      ? record.phone.trim()
      : null;
  const whatsappGroup =
    typeof record.whatsappGroup === "string" &&
    record.whatsappGroup.trim().length > 0
      ? record.whatsappGroup.trim()
      : null;
  const billTargetType =
    record.billTargetType === "group" ? "group" : "phone";
  const rawOpening = Number(record.openingBalance ?? 0);

  if (!name) {
    return NextResponse.json(
      { error: "Customer name is required." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(rawOpening)) {
    return NextResponse.json(
      { error: "Closing balance must be a valid number." },
      { status: 400 }
    );
  }

  const openingBalance = roundMoney(rawOpening);

  try {
    const sql = getSql();
    const rows = (await sql`
      INSERT INTO customers (
        name, phone, whatsapp_group, bill_target_type, opening_balance, sort_order
      )
      VALUES (
        ${name},
        ${phone},
        ${whatsappGroup},
        ${billTargetType},
        ${openingBalance}::numeric(12, 2),
        COALESCE((SELECT MAX(sort_order) + 1 FROM customers), 1)
      )
      RETURNING id, name, phone, whatsapp_group, bill_target_type, opening_balance, sort_order, is_active
    `) as Array<{
      id: string;
      name: string;
      phone: string | null;
      whatsapp_group: string | null;
      bill_target_type: string;
      opening_balance: string | number;
      sort_order: number;
      is_active: boolean;
    }>;

    const created = rows[0];
    return NextResponse.json(
      {
        customer: {
          customerId: created.id,
          name: created.name,
          phone: created.phone,
          whatsappGroup: created.whatsapp_group,
          billTargetType:
            created.bill_target_type === "group" ? "group" : "phone",
          openingBalance: Number(created.opening_balance),
          sortOrder: created.sort_order,
          isActive: created.is_active,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return handleDbError(error, "Failed to create customer");
  }
}
