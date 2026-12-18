import { connection, NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import {
  computeCustomerMonthRow,
  formatIsoDate,
  getDaysInMonth,
  getPreviousMonthEndLabel,
  isBeforeMinLedgerMonth,
  parseMonthParam,
  type RawDayEntry,
} from "@/lib/ledger-math.mjs";

interface DbMonthLedgerRow {
  customer_id: string;
  name: string;
  phone: string | null;
  whatsapp_group: string | null;
  bill_target_type: string | null;
  opening_balance: string | number;
  sort_order: number;
  prev_month_balance: string | number;
  entries: RawDayEntry[] | null;
}

export async function GET(request: NextRequest) {
  await connection();
  const monthParam = request.nextUrl.searchParams.get("month");
  const now = new Date();
  const parsed = monthParam
    ? parseMonthParam(monthParam)
    : { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };

  if (!parsed) {
    return NextResponse.json(
      { error: "Invalid month parameter. Expected YYYY-MM." },
      { status: 400 }
    );
  }
  if (isBeforeMinLedgerMonth(parsed.year, parsed.month)) {
    return NextResponse.json(
      { error: "Ledger starts at December 2026 (2026-12)." },
      { status: 400 }
    );
  }

  const prevStartDt = new Date(Date.UTC(parsed.year, parsed.month - 2, 1));
  const prevEndDt = new Date(Date.UTC(parsed.year, parsed.month - 1, 0));
  const prevMonthStart = formatIsoDate(
    prevStartDt.getUTCFullYear(),
    prevStartDt.getUTCMonth() + 1,
    1
  );
  const prevMonthEnd = formatIsoDate(
    prevEndDt.getUTCFullYear(),
    prevEndDt.getUTCMonth() + 1,
    prevEndDt.getUTCDate()
  );

  try {
    const sql = getSql();
    const [rawDbRows, rawMetaRows, rawPrevCheckRows] = await Promise.all([
      sql`
        SELECT customer_id, name, phone, whatsapp_group, bill_target_type,
               opening_balance, sort_order, prev_month_balance, entries
        FROM get_month_ledger(${parsed.year}, ${parsed.month})
      `,
      sql`
        SELECT value
        FROM app_metadata
        WHERE key = 'last_backup_at'
        LIMIT 1
      `,
      sql`
        SELECT EXISTS (
          SELECT 1
          FROM ledger_entries le
          JOIN customers c ON c.id = le.customer_id
          WHERE c.is_active = TRUE
            AND le.entry_date >= ${prevMonthStart}::date
            AND le.entry_date <= ${prevMonthEnd}::date
            AND (le.amount > 0 OR le.paid > 0)
        ) AS has_entries
      `,
    ]);
    const dbRows = rawDbRows as DbMonthLedgerRow[];
    const metaRows = rawMetaRows as Array<{ value: string }>;
    const prevCheckRows = rawPrevCheckRows as Array<{ has_entries: boolean }>;

    const daysInMonth = getDaysInMonth(parsed.year, parsed.month);
    const prevMonthLabel = getPreviousMonthEndLabel(parsed.year, parsed.month);
    const rows = dbRows.map((row) =>
      computeCustomerMonthRow({
        customerId: row.customer_id,
        name: row.name,
        phone: row.phone,
        whatsappGroup: row.whatsapp_group,
        billTargetType: row.bill_target_type === "group" ? "group" : "phone",
        openingBalance: Number(row.opening_balance),
        prevMonthBalance: Number(row.prev_month_balance),
        daysInMonth,
        entries: Array.isArray(row.entries) ? row.entries : [],
      })
    );

    return NextResponse.json(
      {
        year: parsed.year,
        month: parsed.month,
        daysInMonth,
        prevMonthLabel,
        prevMonthHasEntries: Boolean(prevCheckRows[0]?.has_entries),
        lastBackupAt: metaRows[0]?.value ?? null,
        rows,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleDbError(error, "Failed to load monthly ledger");
  }
}
