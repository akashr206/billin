import { NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { roundMoney } from "@/lib/ledger-math.mjs";

interface BulkInputItem {
  name: string;
  phone: string | null;
  whatsappGroup: string | null;
  billTargetType: "phone" | "group";
  openingBalance: number;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const rawList = Array.isArray(record.customers) ? record.customers : null;

  if (!rawList || rawList.length === 0) {
    return NextResponse.json(
      { error: "Provide at least one customer to add." },
      { status: 400 }
    );
  }

  if (rawList.length > 500) {
    return NextResponse.json(
      { error: "You can add at most 500 customers in a single batch." },
      { status: 400 }
    );
  }

  const normalized: BulkInputItem[] = [];
  for (let i = 0; i < rawList.length; i += 1) {
    const item = (rawList[i] ?? {}) as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const phone =
      typeof item.phone === "string" && item.phone.trim().length > 0
        ? item.phone.trim()
        : null;
    const whatsappGroup =
      typeof item.whatsappGroup === "string" &&
      item.whatsappGroup.trim().length > 0
        ? item.whatsappGroup.trim()
        : null;
    const billTargetType =
      item.billTargetType === "group" ? "group" : "phone";
    const rawOpening = Number(item.openingBalance ?? 0);

    if (!name) {
      return NextResponse.json(
        { error: `Row ${i + 1}: Customer name is required.` },
        { status: 400 }
      );
    }
    if (!Number.isFinite(rawOpening)) {
      return NextResponse.json(
        { error: `Row ${i + 1} (${name}): Closing balance must be a number.` },
        { status: 400 }
      );
    }

    normalized.push({
      name,
      phone,
      whatsappGroup,
      billTargetType,
      openingBalance: roundMoney(rawOpening),
    });
  }

  const jsonPayload = JSON.stringify(
    normalized.map((item, idx) => ({
      name: item.name,
      phone: item.phone,
      whatsapp_group: item.whatsappGroup,
      bill_target_type: item.billTargetType,
      opening_balance: item.openingBalance,
      ord: idx + 1,
    }))
  );

  try {
    const sql = getSql();
    const rawInserted = await sql`
      WITH next_base AS (
        SELECT COALESCE(MAX(sort_order), 0) AS base_order
        FROM customers
      ),
      inserted AS (
        INSERT INTO customers (
          name, phone, whatsapp_group, bill_target_type, opening_balance, sort_order
        )
        SELECT
          r.name,
          r.phone,
          r.whatsapp_group,
          r.bill_target_type,
          r.opening_balance,
          next_base.base_order + r.ord
        FROM next_base
        CROSS JOIN jsonb_to_recordset(${jsonPayload}::jsonb) AS r(
          name TEXT,
          phone TEXT,
          whatsapp_group TEXT,
          bill_target_type TEXT,
          opening_balance NUMERIC(12, 2),
          ord INTEGER
        )
        RETURNING id, name, phone, whatsapp_group, bill_target_type, opening_balance, sort_order, is_active
      )
      SELECT id, name, phone, whatsapp_group, bill_target_type, opening_balance, sort_order, is_active
      FROM inserted
      ORDER BY sort_order ASC
    `;

    const rows = (
      rawInserted as Array<{
        id: string;
        name: string;
        phone: string | null;
        whatsapp_group: string | null;
        bill_target_type: string;
        opening_balance: string | number;
        sort_order: number;
        is_active: boolean;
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
    }));

    return NextResponse.json(
      { count: rows.length, customers: rows },
      { status: 201 }
    );
  } catch (error) {
    return handleDbError(error, "Failed to bulk create customers");
  }
}
