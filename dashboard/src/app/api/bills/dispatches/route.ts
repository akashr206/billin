import { connection, NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import { roundMoney } from "@/lib/ledger-math.mjs";
import { isValidIsoDate, isValidUuid } from "@/lib/validation";

interface DbDispatchRow {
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
}

function serializeDispatch(row: DbDispatchRow) {
  return {
    id: row.id,
    customerId: row.customer_id,
    billDate: row.bill_date,
    prevBalance: Number(row.prev_balance),
    todayAmount: Number(row.today_amount),
    todayPaid: Number(row.today_paid),
    totalBalance: Number(row.total_balance),
    messageText: row.message_text,
    channel: row.channel,
    status: row.status,
    verifiedPhone: row.verified_phone,
    targetType: row.target_type === "group" ? "group" : "phone",
    targetLabel: row.target_label,
    draftedAt: row.drafted_at,
    sentAt: row.sent_at,
  };
}

export async function GET(request: NextRequest) {
  await connection();
  const dateParam = request.nextUrl.searchParams.get("date")?.trim() ?? "";

  if (!isValidIsoDate(dateParam)) {
    return NextResponse.json(
      { error: "Invalid date parameter. Expected YYYY-MM-DD." },
      { status: 400 }
    );
  }

  try {
    const sql = getSql();
    const rawRows = await sql`
      SELECT DISTINCT ON (customer_id)
        id,
        customer_id,
        to_char(bill_date, 'YYYY-MM-DD') AS bill_date,
        prev_balance,
        today_amount,
        today_paid,
        total_balance,
        message_text,
        channel,
        status,
        verified_phone,
        target_type,
        target_label,
        drafted_at,
        sent_at
      FROM bill_dispatches
      WHERE bill_date = ${dateParam}::date
      ORDER BY customer_id, drafted_at DESC
    `;

    const rows = (rawRows as DbDispatchRow[]).map(serializeDispatch);
    return NextResponse.json(
      { date: dateParam, dispatches: rows },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleDbError(error, "Failed to load bill dispatches");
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
  const providedId =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id.trim()
      : null;
  const customerId =
    typeof record.customerId === "string" ? record.customerId.trim() : "";
  const billDate =
    typeof record.billDate === "string" ? record.billDate.trim() : "";
  const messageText =
    typeof record.messageText === "string" ? record.messageText : "";
  const channel = record.channel === "wa_me" ? "wa_me" : "extension";
  const status = record.status === "sent" ? "sent" : "drafted";
  const verifiedPhone =
    typeof record.verifiedPhone === "string" && record.verifiedPhone.trim()
      ? record.verifiedPhone.trim()
      : null;
  const targetType = record.targetType === "group" ? "group" : "phone";
  const targetLabel =
    typeof record.targetLabel === "string" && record.targetLabel.trim()
      ? record.targetLabel.trim()
      : null;

  const prevBalance = Number(record.prevBalance ?? 0);
  const todayAmount = Number(record.todayAmount ?? 0);
  const todayPaid = Number(record.todayPaid ?? 0);
  const totalBalance = Number(record.totalBalance ?? 0);

  if (providedId && !isValidUuid(providedId)) {
    return NextResponse.json({ error: "Invalid dispatch id." }, { status: 400 });
  }
  if (!isValidUuid(customerId)) {
    return NextResponse.json({ error: "Invalid customerId." }, { status: 400 });
  }
  if (!isValidIsoDate(billDate)) {
    return NextResponse.json(
      { error: "Invalid billDate. Expected YYYY-MM-DD." },
      { status: 400 }
    );
  }
  if (!messageText.trim()) {
    return NextResponse.json(
      { error: "Bill message text is required." },
      { status: 400 }
    );
  }
  if (
    !Number.isFinite(prevBalance) ||
    !Number.isFinite(todayAmount) ||
    !Number.isFinite(todayPaid) ||
    !Number.isFinite(totalBalance)
  ) {
    return NextResponse.json(
      { error: "Invalid numeric amounts on bill dispatch." },
      { status: 400 }
    );
  }

  try {
    const sql = getSql();
    const rawRows = providedId
      ? await sql`
          INSERT INTO bill_dispatches (
            id, customer_id, bill_date, prev_balance, today_amount, today_paid,
            total_balance, message_text, channel, status, verified_phone,
            target_type, target_label, sent_at
          )
          VALUES (
            ${providedId}::uuid,
            ${customerId}::uuid,
            ${billDate}::date,
            ${roundMoney(prevBalance)}::numeric(12, 2),
            ${roundMoney(todayAmount)}::numeric(12, 2),
            ${roundMoney(todayPaid)}::numeric(12, 2),
            ${roundMoney(totalBalance)}::numeric(12, 2),
            ${messageText},
            ${channel},
            ${status},
            ${verifiedPhone},
            ${targetType},
            ${targetLabel},
            ${status === "sent" ? new Date().toISOString() : null}
          )
          ON CONFLICT (id) DO UPDATE
          SET status = CASE
                WHEN bill_dispatches.status = 'sent' THEN 'sent'
                ELSE EXCLUDED.status
              END,
              verified_phone = COALESCE(EXCLUDED.verified_phone, bill_dispatches.verified_phone),
              target_label = COALESCE(EXCLUDED.target_label, bill_dispatches.target_label),
              sent_at = COALESCE(bill_dispatches.sent_at, EXCLUDED.sent_at)
          RETURNING
            id, customer_id, to_char(bill_date, 'YYYY-MM-DD') AS bill_date,
            prev_balance, today_amount, today_paid, total_balance,
            message_text, channel, status, verified_phone, target_type, target_label,
            drafted_at, sent_at
        `
      : await sql`
          INSERT INTO bill_dispatches (
            customer_id, bill_date, prev_balance, today_amount, today_paid,
            total_balance, message_text, channel, status, verified_phone,
            target_type, target_label, sent_at
          )
          VALUES (
            ${customerId}::uuid,
            ${billDate}::date,
            ${roundMoney(prevBalance)}::numeric(12, 2),
            ${roundMoney(todayAmount)}::numeric(12, 2),
            ${roundMoney(todayPaid)}::numeric(12, 2),
            ${roundMoney(totalBalance)}::numeric(12, 2),
            ${messageText},
            ${channel},
            ${status},
            ${verifiedPhone},
            ${targetType},
            ${targetLabel},
            ${status === "sent" ? new Date().toISOString() : null}
          )
          RETURNING
            id, customer_id, to_char(bill_date, 'YYYY-MM-DD') AS bill_date,
            prev_balance, today_amount, today_paid, total_balance,
            message_text, channel, status, verified_phone, target_type, target_label,
            drafted_at, sent_at
        `;

    const saved = (rawRows as DbDispatchRow[])[0];
    return NextResponse.json(
      { dispatch: serializeDispatch(saved) },
      { status: 201 }
    );
  } catch (error) {
    return handleDbError(error, "Failed to record bill dispatch");
  }
}
