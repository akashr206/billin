import { NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { isValidUuid } from "@/lib/validation";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid dispatch id." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const status = record.status === "sent" ? "sent" : "drafted";
  const verifiedPhone =
    typeof record.verifiedPhone === "string" && record.verifiedPhone.trim()
      ? record.verifiedPhone.trim()
      : null;
  const targetLabel =
    typeof record.targetLabel === "string" && record.targetLabel.trim()
      ? record.targetLabel.trim()
      : null;

  try {
    const sql = getSql();
    const rawRows = await sql`
      UPDATE bill_dispatches
      SET status = CASE
            WHEN bill_dispatches.status = 'sent' THEN 'sent'
            ELSE ${status}
          END,
          verified_phone = COALESCE(${verifiedPhone}, bill_dispatches.verified_phone),
          target_label = COALESCE(${targetLabel}, bill_dispatches.target_label),
          sent_at = CASE
            WHEN ${status} = 'sent' THEN COALESCE(bill_dispatches.sent_at, NOW())
            ELSE bill_dispatches.sent_at
          END
      WHERE id = ${id}::uuid
      RETURNING
        id, customer_id, to_char(bill_date, 'YYYY-MM-DD') AS bill_date,
        prev_balance, today_amount, today_paid, total_balance,
        message_text, channel, status, verified_phone, target_type, target_label,
        drafted_at, sent_at
    `;

    const updated = (
      rawRows as Array<{
        id: string;
        customer_id: string;
        bill_date: string;
        prev_balance: string | number;
        today_amount: string | number;
        today_paid: string | number;
        total_balance: string | number;
        message_text: string;
        channel: "extension" | "wa_me";
        status: "drafted" | "sent";
        verified_phone: string | null;
        target_type: "phone" | "group";
        target_label: string | null;
        drafted_at: string;
        sent_at: string | null;
      }>
    )[0];

    if (!updated) {
      return NextResponse.json(
        { error: "Bill dispatch not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      dispatch: {
        id: updated.id,
        customerId: updated.customer_id,
        billDate: updated.bill_date,
        prevBalance: Number(updated.prev_balance),
        todayAmount: Number(updated.today_amount),
        todayPaid: Number(updated.today_paid),
        totalBalance: Number(updated.total_balance),
        messageText: updated.message_text,
        channel: updated.channel,
        status: updated.status,
        verifiedPhone: updated.verified_phone,
        targetType: updated.target_type === "group" ? "group" : "phone",
        targetLabel: updated.target_label,
        draftedAt: updated.drafted_at,
        sentAt: updated.sent_at,
      },
    });
  } catch (error) {
    return handleDbError(error, "Failed to update bill dispatch");
  }
}
