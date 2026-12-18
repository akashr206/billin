import assert from "node:assert/strict";
import test from "node:test";
import {
  clampToMinLedgerMonth,
  computeCustomerMonthRow,
  computeFullPayAmount,
  computeSheetTotals,
  formatIsoDate,
  getCustomerBillTarget,
  getDaysInMonth,
  getMaxEditableDay,
  getPreviousMonthEndLabel,
  isBeforeMinLedgerMonth,
  isFutureLedgerDate,
  parseCellNumericInput,
  parseMonthParam,
  serializeMonthCsv,
} from "./ledger-math.mjs";

test("getDaysInMonth handles leap years and standard months", () => {
  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2025, 2), 28);
  assert.equal(getDaysInMonth(2026, 12), 31);
  assert.equal(getDaysInMonth(2026, 11), 30);
});

test("getPreviousMonthEndLabel returns last day of previous month", () => {
  assert.equal(getPreviousMonthEndLabel(2026, 12), "Nov 30");
  assert.equal(getPreviousMonthEndLabel(2026, 1), "Dec 31");
  assert.equal(getPreviousMonthEndLabel(2024, 3), "Feb 29");
  assert.equal(getPreviousMonthEndLabel(2025, 3), "Feb 28");
});

test("getCustomerBillTarget resolves phone or group destination cleanly", () => {
  assert.deepEqual(
    getCustomerBillTarget({
      phone: " +91 98765 43210 ",
      whatsappGroup: "Ramesh Group",
      billTargetType: "phone",
    }),
    { type: "phone", value: "+91 98765 43210" }
  );

  assert.deepEqual(
    getCustomerBillTarget({
      phone: "+91 98765 43210",
      whatsappGroup: "  Ramesh Daily Bills  ",
      billTargetType: "group",
    }),
    { type: "group", value: "Ramesh Daily Bills" }
  );

  assert.deepEqual(
    getCustomerBillTarget({
      phone: "+91 98765 43210",
      whatsappGroup: "   ",
      billTargetType: "group",
    }),
    { type: "group", value: null }
  );
});

test("computeCustomerMonthRow calculates daily running balances accurately", () => {
  const row = computeCustomerMonthRow({
    customerId: "c1",
    name: "Ramesh Stores",
    phone: "+91 9876543210",
    openingBalance: 1000,
    prevMonthBalance: 1500,
    daysInMonth: 5,
    entries: [
      { day: 1, amount: 500, paid: 200 }, // 1500 + 500 - 200 = 1800
      { day: 2, amount: 0, paid: 1000 },  // 1800 + 0 - 1000 = 800
      { day: 4, amount: 250.5, paid: 1200.75 }, // day3=800; day4 = 800 + 250.5 - 1200.75 = -150.25
    ],
  });

  assert.deepEqual(
    row.days.map((d) => ({ day: d.day, amt: d.amount, paid: d.paid, bal: d.balance })),
    [
      { day: 1, amt: 500, paid: 200, bal: 1800 },
      { day: 2, amt: 0, paid: 1000, bal: 800 },
      { day: 3, amt: 0, paid: 0, bal: 800 },
      { day: 4, amt: 250.5, paid: 1200.75, bal: -150.25 },
      { day: 5, amt: 0, paid: 0, bal: -150.25 },
    ]
  );
  assert.equal(row.totalAmount, 750.5);
  assert.equal(row.totalPaid, 2400.75);
  assert.equal(row.closingBalance, -150.25);
});

test("computeSheetTotals aggregates columns consistently", () => {
  const r1 = computeCustomerMonthRow({
    customerId: "c1",
    name: "Customer A",
    prevMonthBalance: 100,
    daysInMonth: 3,
    entries: [{ day: 1, amount: 200, paid: 50 }],
  });
  const r2 = computeCustomerMonthRow({
    customerId: "c2",
    name: "Customer B",
    prevMonthBalance: 300,
    daysInMonth: 3,
    entries: [{ day: 2, amount: 400, paid: 100 }],
  });

  const totals = computeSheetTotals([r1, r2], 3);
  assert.equal(totals.prevMonthBalance, 400);
  assert.equal(totals.days[0].amount, 200);
  assert.equal(totals.days[0].paid, 50);
  assert.equal(totals.days[0].balance, 550);
  assert.equal(totals.days[1].balance, 850);
  assert.equal(totals.closingBalance, 850);
});

test("parseCellNumericInput validates numeric strings and rejects negatives", () => {
  assert.deepEqual(parseCellNumericInput(""), { ok: true, value: 0 });
  assert.deepEqual(parseCellNumericInput("1,250.50"), { ok: true, value: 1250.5 });
  assert.equal(parseCellNumericInput("-50").ok, false);
  assert.equal(parseCellNumericInput("12.345").ok, false);
  assert.equal(parseCellNumericInput("abc").ok, false);
});

test("parseMonthParam and formatIsoDate handle valid and invalid inputs", () => {
  assert.deepEqual(parseMonthParam("2026-12"), { year: 2026, month: 12 });
  assert.equal(parseMonthParam("2026-13"), null);
  assert.equal(parseMonthParam("bad"), null);
  assert.equal(formatIsoDate(2026, 4, 7), "2026-04-07");
});

test("serializeMonthCsv generates expected headers and formula-safe cells", () => {
  const row = computeCustomerMonthRow({
    customerId: "c1",
    name: "=SUM(A1)",
    phone: "+91 90000",
    prevMonthBalance: 50,
    daysInMonth: 2,
    entries: [{ day: 1, amount: 100, paid: 25 }],
  });
  const totals = computeSheetTotals([row], 2);
  const csv = serializeMonthCsv({
    year: 2026,
    month: 12,
    daysInMonth: 2,
    prevMonthLabel: "Nov 30",
    rows: [row],
    totals,
  });

  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^Customer,Phone,Nov 30 Bal,01 Dec Amt,01 Dec Paid,01 Dec Bal/);
  assert.match(lines[1], /^'=SUM\(A1\),'?\+91 90000,50\.00,100\.00,25\.00,125\.00/);
});

test("isFutureLedgerDate and getMaxEditableDay allow past/today and lock future", () => {
  const today = { year: 2026, month: 12, day: 12 };
  assert.equal(isFutureLedgerDate(2026, 12, 11, today), false);
  assert.equal(isFutureLedgerDate(2026, 12, 12, today), false);
  assert.equal(isFutureLedgerDate(2026, 12, 13, today), true);
  assert.equal(isFutureLedgerDate(2027, 1, 1, today), true);
  assert.equal(isFutureLedgerDate(2026, 11, 30, today), false);

  assert.equal(getMaxEditableDay(2026, 11, today), 30);
  assert.equal(getMaxEditableDay(2026, 12, today), 12);
  assert.equal(getMaxEditableDay(2027, 1, today), 0);
});

test("computeFullPayAmount calculates exact settlement amount", () => {
  assert.equal(computeFullPayAmount(0, 500), 500);
  assert.equal(computeFullPayAmount(1000, 500), 1500);
  assert.equal(computeFullPayAmount(1000, 0), 1000);
  assert.equal(computeFullPayAmount(-200, 500), 300);
  assert.equal(computeFullPayAmount(-500, 200), 0);
});

test("min ledger month floor enforces December 2026 start", () => {
  assert.equal(isBeforeMinLedgerMonth(2026, 11), true);
  assert.equal(isBeforeMinLedgerMonth(2025, 12), true);
  assert.equal(isBeforeMinLedgerMonth(2026, 12), false);
  assert.equal(isBeforeMinLedgerMonth(2027, 1), false);
  assert.deepEqual(clampToMinLedgerMonth(2026, 10), { year: 2026, month: 12 });
  assert.deepEqual(clampToMinLedgerMonth(2027, 3), { year: 2027, month: 3 });
});
