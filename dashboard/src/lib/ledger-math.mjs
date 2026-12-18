const MONTH_SHORT_NAMES = [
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

const WEEKDAY_SHORT_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const IN_NUMBER_FORMAT = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Round currency amounts to 2 decimal places and normalize -0 to 0.
 */
export function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Full payment required on a day to bring the running balance to 0.
 */
export function computeFullPayAmount(prevDayBalance, todayAmount) {
  return Math.max(0, roundMoney(Number(prevDayBalance) + Number(todayAmount)));
}

/**
 * Return the number of calendar days in a 1-indexed month (1 = Jan .. 12 = Dec).
 */
export const MIN_LEDGER_YEAR = 2026;
export const MIN_LEDGER_MONTH = 12;

export function isBeforeMinLedgerMonth(year, month) {
  return year < MIN_LEDGER_YEAR || (year === MIN_LEDGER_YEAR && month < MIN_LEDGER_MONTH);
}

export function clampToMinLedgerMonth(year, month) {
  if (isBeforeMinLedgerMonth(year, month)) {
    return { year: MIN_LEDGER_YEAR, month: MIN_LEDGER_MONTH };
  }
  return { year, month };
}

export function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isFutureLedgerDate(year, month, day, today) {
  if (!today) return false;
  if (year !== today.year) return year > today.year;
  if (month !== today.month) return month > today.month;
  return day > today.day;
}

export function getMaxEditableDay(year, month, today) {
  const daysInMonth = getDaysInMonth(year, month);
  if (!today) return daysInMonth;
  if (year > today.year || (year === today.year && month > today.month)) {
    return 0;
  }
  if (year === today.year && month === today.month) {
    return Math.max(0, Math.min(daysInMonth, today.day));
  }
  return daysInMonth;
}

export function formatIsoDate(year, month, day) {
  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatMonthKey(year, month) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

export function parseMonthParam(raw) {
  if (typeof raw !== "string") return null;
  const match = /^(\d{4})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) {
    return null;
  }
  return { year, month };
}

export function getMonthTitle(year, month) {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return date.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Label for the last day of the previous month (e.g. "Nov 30" when viewing December).
 */
export function getPreviousMonthEndLabel(year, month) {
  const prevMonthEnd = new Date(Date.UTC(year, month - 1, 0));
  const mName = MONTH_SHORT_NAMES[prevMonthEnd.getUTCMonth()];
  const day = prevMonthEnd.getUTCDate();
  return `${mName} ${day}`;
}

export function formatDayHeader(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const dd = String(day).padStart(2, "0");
  const mName = MONTH_SHORT_NAMES[month - 1];
  const weekday = WEEKDAY_SHORT_NAMES[date.getUTCDay()];
  return {
    dateLabel: `${dd} ${mName}`,
    weekday,
  };
}

/**
 * Compute daily running balances for one customer over a month.
 * Formula: dayBalance = previousDayBalance + amount - paid
 */
export function computeCustomerMonthRow({
  customerId,
  name,
  phone = null,
  whatsappGroup = null,
  billTargetType = "phone",
  openingBalance = 0,
  prevMonthBalance = 0,
  daysInMonth,
  entries = [],
}) {
  const entryMap = new Map();
  for (const entry of entries) {
    const day = Number(entry.day);
    if (day >= 1 && day <= daysInMonth) {
      entryMap.set(day, {
        amount: roundMoney(entry.amount),
        paid: roundMoney(entry.paid),
      });
    }
  }

  let runningBalance = roundMoney(prevMonthBalance);
  let totalAmount = 0;
  let totalPaid = 0;
  const days = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const found = entryMap.get(day);
    const amount = found ? found.amount : 0;
    const paid = found ? found.paid : 0;
    runningBalance = roundMoney(runningBalance + amount - paid);
    totalAmount = roundMoney(totalAmount + amount);
    totalPaid = roundMoney(totalPaid + paid);

    days.push({
      day,
      amount,
      paid,
      balance: runningBalance,
    });
  }

  return {
    customerId,
    name,
    phone,
    whatsappGroup:
      typeof whatsappGroup === "string" && whatsappGroup.trim()
        ? whatsappGroup.trim()
        : null,
    billTargetType: billTargetType === "group" ? "group" : "phone",
    openingBalance: roundMoney(openingBalance),
    prevMonthBalance: roundMoney(prevMonthBalance),
    days,
    totalAmount,
    totalPaid,
    closingBalance: runningBalance,
  };
}

/**
 * Aggregate column totals across visible customer rows.
 */
export function computeSheetTotals(rows, daysInMonth) {
  let prevMonthBalance = 0;
  let totalAmount = 0;
  let totalPaid = 0;
  let closingBalance = 0;

  const days = Array.from({ length: daysInMonth }, (_, index) => ({
    day: index + 1,
    amount: 0,
    paid: 0,
    balance: 0,
  }));

  for (const row of rows) {
    prevMonthBalance = roundMoney(prevMonthBalance + row.prevMonthBalance);
    totalAmount = roundMoney(totalAmount + row.totalAmount);
    totalPaid = roundMoney(totalPaid + row.totalPaid);
    closingBalance = roundMoney(closingBalance + row.closingBalance);

    for (let i = 0; i < daysInMonth; i += 1) {
      const cell = row.days[i];
      if (!cell) continue;
      days[i].amount = roundMoney(days[i].amount + cell.amount);
      days[i].paid = roundMoney(days[i].paid + cell.paid);
      days[i].balance = roundMoney(days[i].balance + cell.balance);
    }
  }

  return {
    prevMonthBalance,
    days,
    totalAmount,
    totalPaid,
    closingBalance,
  };
}

export function parseCellNumericInput(raw) {
  const cleaned = String(raw ?? "").replace(/,/g, "").trim();
  if (cleaned === "") {
    return { ok: true, value: 0 };
  }
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return { ok: false, error: "Enter a non-negative number (up to 2 decimals)." };
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 999999999.99) {
    return { ok: false, error: "Amount is out of valid range." };
  }
  return { ok: true, value: roundMoney(value) };
}

export function formatMoneyDisplay(value, options = {}) {
  const { blankIfZero = false } = options;
  const rounded = roundMoney(value);
  if (blankIfZero && rounded === 0) return "";
  return IN_NUMBER_FORMAT.format(rounded);
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  // Prevent spreadsheet formula injection on text cells starting with =, +, -, @
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function serializeMonthCsv({
  year,
  month,
  daysInMonth,
  prevMonthLabel,
  rows,
  totals,
}) {
  const headers = ["Customer", "Phone", `${prevMonthLabel} Bal`];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const { dateLabel } = formatDayHeader(year, month, d);
    headers.push(`${dateLabel} Amt`, `${dateLabel} Paid`, `${dateLabel} Bal`);
  }
  headers.push("Total Amt", "Total Paid", "Closing Bal");

  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const row of rows) {
    const cols = [
      escapeCsvCell(row.name),
      escapeCsvCell(row.phone ?? ""),
      row.prevMonthBalance.toFixed(2),
    ];
    for (const dayCell of row.days) {
      cols.push(
        dayCell.amount.toFixed(2),
        dayCell.paid.toFixed(2),
        dayCell.balance.toFixed(2)
      );
    }
    cols.push(
      row.totalAmount.toFixed(2),
      row.totalPaid.toFixed(2),
      row.closingBalance.toFixed(2)
    );
    lines.push(cols.join(","));
  }

  const totalCols = [
    escapeCsvCell("TOTAL"),
    "",
    totals.prevMonthBalance.toFixed(2),
  ];
  for (const dayCell of totals.days) {
    totalCols.push(
      dayCell.amount.toFixed(2),
      dayCell.paid.toFixed(2),
      dayCell.balance.toFixed(2)
    );
  }
  totalCols.push(
    totals.totalAmount.toFixed(2),
    totals.totalPaid.toFixed(2),
    totals.closingBalance.toFixed(2)
  );
  lines.push(totalCols.join(","));

  return lines.join("\r\n");
}

/**
 * Resolve the active WhatsApp billing target (phone number or group name) for a customer.
 */
export function getCustomerBillTarget(row) {
  const type = row?.billTargetType === "group" ? "group" : "phone";
  const raw = type === "group" ? row?.whatsappGroup : row?.phone;
  const value = typeof raw === "string" && raw.trim().length > 0 ? raw.trim() : null;
  return { type, value };
}
