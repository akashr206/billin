import { NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { roundMoney } from "@/lib/ledger-math.mjs";
import { isValidUuid } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid customer id." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const hasName = "name" in record;
  const hasPhone = "phone" in record;
  const hasWhatsappGroup = "whatsappGroup" in record;
  const hasBillTargetType = "billTargetType" in record;
  const hasOpeningBalance = "openingBalance" in record;
  const hasIsActive = "isActive" in record;
  const hasSortOrder = "sortOrder" in record;

  let nextName: string | null = null;
  if (hasName) {
    nextName = typeof record.name === "string" ? record.name.trim() : "";
    if (!nextName) {
      return NextResponse.json(
        { error: "Customer name cannot be empty." },
        { status: 400 }
      );
    }
  }

  let nextPhone: string | null = null;
  if (hasPhone) {
    nextPhone =
      typeof record.phone === "string" && record.phone.trim().length > 0
        ? record.phone.trim()
        : null;
  }

  let nextWhatsappGroup: string | null = null;
  if (hasWhatsappGroup) {
    nextWhatsappGroup =
      typeof record.whatsappGroup === "string" &&
      record.whatsappGroup.trim().length > 0
        ? record.whatsappGroup.trim()
        : null;
  }

  let nextBillTargetType: "phone" | "group" | null = null;
  if (hasBillTargetType) {
    if (record.billTargetType !== "phone" && record.billTargetType !== "group") {
      return NextResponse.json(
        { error: "billTargetType must be 'phone' or 'group'." },
        { status: 400 }
      );
    }
    nextBillTargetType = record.billTargetType;
  }

  const nextIsActive =
    hasIsActive && typeof record.isActive === "boolean"
      ? record.isActive
      : null;

  let nextOpeningBalance: number | null = null;
  if (hasOpeningBalance) {
    const parsedOpening = Number(record.openingBalance);
    if (!Number.isFinite(parsedOpening)) {
      return NextResponse.json(
        { error: "Initial closing balance must be a valid number." },
        { status: 400 }
      );
    }
    nextOpeningBalance = roundMoney(parsedOpening);
  }

  let nextSortOrder: number | null = null;
  if (hasSortOrder) {
    const parsedSort = Number(record.sortOrder);
    if (!Number.isInteger(parsedSort)) {
      return NextResponse.json(
        { error: "sortOrder must be an integer." },
        { status: 400 }
      );
    }
    nextSortOrder = parsedSort;
  }

  try {
    const sql = getSql();
    const rows = (await sql`
      UPDATE customers
      SET name = COALESCE(${nextName}, name),
          phone = CASE
            WHEN ${hasPhone}::boolean THEN ${nextPhone}
            ELSE phone
          END,
          whatsapp_group = CASE
            WHEN ${hasWhatsappGroup}::boolean THEN ${nextWhatsappGroup}
            ELSE whatsapp_group
          END,
          bill_target_type = COALESCE(${nextBillTargetType}, bill_target_type),
          opening_balance = COALESCE(${nextOpeningBalance}::numeric(12, 2), opening_balance),
          is_active = COALESCE(${nextIsActive}::boolean, is_active),
          sort_order = COALESCE(${nextSortOrder}::integer, sort_order),
          updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING id, name, phone, whatsapp_group, bill_target_type,
                opening_balance, sort_order, is_active, updated_at
    `) as Array<{
      id: string;
      name: string;
      phone: string | null;
      whatsapp_group: string | null;
      bill_target_type: string;
      opening_balance: string | number;
      sort_order: number;
      is_active: boolean;
      updated_at: string;
    }>;

    const updated = rows[0];
    if (!updated) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      customer: {
        customerId: updated.id,
        name: updated.name,
        phone: updated.phone,
        whatsappGroup: updated.whatsapp_group,
        billTargetType:
          updated.bill_target_type === "group" ? "group" : "phone",
        openingBalance: Number(updated.opening_balance),
        sortOrder: updated.sort_order,
        isActive: updated.is_active,
        updatedAt: updated.updated_at,
      },
    });
  } catch (error) {
    return handleDbError(error, "Failed to update customer");
  }
}
