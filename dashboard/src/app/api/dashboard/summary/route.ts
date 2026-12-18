import { connection, NextRequest, NextResponse } from "next/server";
import { getSql, handleDbError } from "@/lib/db";
import {
  formatIsoDate,
  getCustomerBillTarget,
  roundMoney,
} from "@/lib/ledger-math.mjs";
import { isValidIsoDate } from "@/lib/validation";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function parseIsoParts(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const { year, month, day } = parseIsoParts(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatIsoDate(
    dt.getUTCFullYear(),
    dt.getUTCMonth() + 1,
    dt.getUTCDate()
  );
}

function shortDateLabel(isoDate: string): string {
  const { month, day } = parseIsoParts(isoDate);
  return `${SHORT_MONTHS[month - 1]} ${day}`;
}

export async function GET(request: NextRequest) {
  await connection();
  const dateParam = request.nextUrl.searchParams.get("date")?.trim() ?? "";
  const now = new Date();
  const fallbackToday = formatIsoDate(
    now.getUTCFullYear(),
    now.getUTCMonth() + 1,
    now.getUTCDate()
  );

  const targetDate = dateParam || fallbackToday;
  if (!isValidIsoDate(targetDate)) {
    return NextResponse.json(
      { error: "Invalid date parameter. Expected YYYY-MM-DD." },
      { status: 400 }
    );
  }

  const { year, month, day } = parseIsoParts(targetDate);
  const monthStart = formatIsoDate(year, month, 1);
  const range14Start = addDaysIso(targetDate, -13);
  const queryStart = range14Start < monthStart ? range14Start : monthStart;

  try {
    const sql = getSql();

    const [rawBalances, rawDailySeries, rawTopPayers, rawTodayDispatches] =
      await Promise.all([
        sql`
          SELECT
            c.id,
            c.name,
            c.phone,
            c.whatsapp_group,
            c.bill_target_type,
            c.is_active,
            (
              c.opening_balance + COALESCE((
                SELECT SUM(le.amount - le.paid)
                FROM ledger_entries le
                WHERE le.customer_id = c.id
                  AND le.entry_date <= ${targetDate}::date
              ), 0)
            )::NUMERIC(12, 2) AS current_balance
          FROM customers c
        `,
        sql`
          SELECT
            to_char(le.entry_date, 'YYYY-MM-DD') AS entry_date,
            COALESCE(SUM(le.amount), 0)::NUMERIC(12, 2) AS billed,
            COALESCE(SUM(le.paid), 0)::NUMERIC(12, 2) AS collected,
            COUNT(*) FILTER (WHERE le.amount > 0 OR le.paid > 0)::int AS active_rows
          FROM ledger_entries le
          JOIN customers c ON c.id = le.customer_id
          WHERE c.is_active = TRUE
            AND le.entry_date >= ${queryStart}::date
            AND le.entry_date <= ${targetDate}::date
          GROUP BY le.entry_date
          ORDER BY le.entry_date ASC
        `,
        sql`
          SELECT
            c.id,
            c.name,
            COALESCE(SUM(le.paid), 0)::NUMERIC(12, 2) AS month_paid,
            COALESCE(SUM(le.amount), 0)::NUMERIC(12, 2) AS month_billed
          FROM customers c
          JOIN ledger_entries le ON le.customer_id = c.id
          WHERE c.is_active = TRUE
            AND le.entry_date >= ${monthStart}::date
            AND le.entry_date <= ${targetDate}::date
          GROUP BY c.id, c.name
          HAVING COALESCE(SUM(le.paid), 0) > 0
          ORDER BY month_paid DESC, c.name ASC
          LIMIT 5
        `,
        sql`
          SELECT DISTINCT ON (bd.customer_id)
            bd.customer_id,
            bd.status
          FROM bill_dispatches bd
          JOIN customers c ON c.id = bd.customer_id
          WHERE c.is_active = TRUE
            AND bd.bill_date = ${targetDate}::date
          ORDER BY bd.customer_id, bd.drafted_at DESC
        `,
      ]);

    const balances = rawBalances as Array<{
      id: string;
      name: string;
      phone: string | null;
      whatsapp_group: string | null;
      bill_target_type: string;
      is_active: boolean;
      current_balance: string | number;
    }>;

    let activeCount = 0;
    let archivedCount = 0;
    let missingPhoneCount = 0;
    let totalOutstanding = 0;
    let totalReceivable = 0;
    let totalAdvanceCredit = 0;
    let dueCustomersCount = 0;
    let creditCustomersCount = 0;
    let settledCustomersCount = 0;

    const dueList: Array<{
      customerId: string;
      name: string;
      phone: string | null;
      balance: number;
    }> = [];

    for (const row of balances) {
      if (!row.is_active) {
        archivedCount += 1;
        continue;
      }

      activeCount += 1;
      const target = getCustomerBillTarget({
        phone: row.phone,
        whatsappGroup: row.whatsapp_group,
        billTargetType: row.bill_target_type === "group" ? "group" : "phone",
      });
      if (!target.value) {
        missingPhoneCount += 1;
      }

      const bal = roundMoney(Number(row.current_balance));
      totalOutstanding = roundMoney(totalOutstanding + bal);

      if (bal > 0) {
        totalReceivable = roundMoney(totalReceivable + bal);
        dueCustomersCount += 1;
        dueList.push({
          customerId: row.id,
          name: row.name,
          phone: row.phone,
          balance: bal,
        });
      } else if (bal < 0) {
        totalAdvanceCredit = roundMoney(totalAdvanceCredit + Math.abs(bal));
        creditCustomersCount += 1;
      } else {
        settledCustomersCount += 1;
      }
    }

    dueList.sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    const topDueCustomers = dueList.slice(0, 5);

    const dailyMap = new Map<
      string,
      { billed: number; collected: number; activeRows: number }
    >();
    for (const row of rawDailySeries as Array<{
      entry_date: string;
      billed: string | number;
      collected: string | number;
      active_rows: number;
    }>) {
      dailyMap.set(row.entry_date, {
        billed: roundMoney(Number(row.billed)),
        collected: roundMoney(Number(row.collected)),
        activeRows: Number(row.active_rows ?? 0),
      });
    }

    const series14Days = Array.from({ length: 14 }, (_, idx) => {
      const iso = addDaysIso(range14Start, idx);
      const item = dailyMap.get(iso);
      return {
        date: iso,
        label: shortDateLabel(iso),
        billed: item?.billed ?? 0,
        collected: item?.collected ?? 0,
      };
    });

    let monthBilled = 0;
    let monthPaid = 0;
    const seriesMonth = Array.from({ length: day }, (_, idx) => {
      const iso = formatIsoDate(year, month, idx + 1);
      const item = dailyMap.get(iso);
      const billed = item?.billed ?? 0;
      const collected = item?.collected ?? 0;
      monthBilled = roundMoney(monthBilled + billed);
      monthPaid = roundMoney(monthPaid + collected);
      return {
        date: iso,
        label: String(idx + 1),
        billed,
        collected,
      };
    });

    const todayMetrics = dailyMap.get(targetDate) ?? {
      billed: 0,
      collected: 0,
      activeRows: 0,
    };

    const collectionRatePct =
      monthBilled > 0
        ? Math.min(999, Math.round((monthPaid / monthBilled) * 100))
        : monthPaid > 0
        ? 100
        : 0;

    let todayBillsSent = 0;
    let todayBillsDrafted = 0;
    for (const d of rawTodayDispatches as Array<{ status: string }>) {
      if (d.status === "sent") todayBillsSent += 1;
      else if (d.status === "drafted") todayBillsDrafted += 1;
    }

    const topPayersThisMonth = (
      rawTopPayers as Array<{
        id: string;
        name: string;
        month_paid: string | number;
        month_billed: string | number;
      }>
    ).map((row) => ({
      customerId: row.id,
      name: row.name,
      monthPaid: roundMoney(Number(row.month_paid)),
      monthBilled: roundMoney(Number(row.month_billed)),
    }));

    return NextResponse.json(
      {
        asOfDate: targetDate,
        monthLabel: `${SHORT_MONTHS[month - 1]} ${year}`,
        totals: {
          totalOutstanding,
          totalReceivable,
          totalAdvanceCredit,
          dueCustomersCount,
          creditCustomersCount,
          settledCustomersCount,
          activeCount,
          archivedCount,
          missingPhoneCount,
        },
        today: {
          billed: todayMetrics.billed,
          collected: todayMetrics.collected,
          customersWithActivity: todayMetrics.activeRows,
          billsSent: todayBillsSent,
          billsDrafted: todayBillsDrafted,
        },
        month: {
          billed: monthBilled,
          collected: monthPaid,
          collectionRatePct,
        },
        series14Days,
        seriesMonth,
        topDueCustomers,
        topPayersThisMonth,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleDbError(error, "Failed to load dashboard insights");
  }
}
