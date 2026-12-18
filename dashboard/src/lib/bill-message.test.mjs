import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWaMeShareUrl,
  buildWaMeUrl,
  computeBillAmountsForDay,
  formatWhatsAppBillMessage,
  normalizePhoneForWaMe,
} from "./bill-message.mjs";
import { computeCustomerMonthRow } from "./ledger-math.mjs";

test("computeBillAmountsForDay extracts yesterday balance, today amount, and closing total", () => {
  const row = computeCustomerMonthRow({
    customerId: "c1",
    name: "Ramesh Stores",
    prevMonthBalance: 1000,
    daysInMonth: 3,
    entries: [
      { day: 1, amount: 200, paid: 0 }, // bal = 1200
      { day: 2, amount: 500, paid: 0 }, // prev=1200, amt=500, total=1700
    ],
  });

  assert.deepEqual(computeBillAmountsForDay(row, 1), {
    prevBalance: 1000,
    todayAmount: 200,
    todayPaid: 0,
    totalBalance: 1200,
  });

  assert.deepEqual(computeBillAmountsForDay(row, 2), {
    prevBalance: 1200,
    todayAmount: 500,
    todayPaid: 0,
    totalBalance: 1700,
  });
});

test("formatWhatsAppBillMessage formats clean 3-line message without header or rupee symbol", () => {
  const msg = formatWhatsAppBillMessage({
    prevBalance: 1200,
    todayAmount: 500,
    todayPaid: 0,
    totalBalance: 1700,
  });
  assert.equal(msg, "Amount: 500\nBalance: 1,200\nTotal: 1,700");

  const withPaid = formatWhatsAppBillMessage({
    prevBalance: 1200,
    todayAmount: 500,
    todayPaid: 200,
    totalBalance: 1500,
  });
  assert.equal(
    withPaid,
    "Amount: 500\nBalance: 1,200\nPaid: 200\nTotal: 1,500"
  );
});

test("normalizePhoneForWaMe and buildWaMeUrl handle local 10-digit and E.164 numbers", () => {
  assert.equal(normalizePhoneForWaMe("98765 43210", "91"), "919876543210");
  assert.equal(normalizePhoneForWaMe("+91 98765-43210", "91"), "919876543210");
  assert.equal(normalizePhoneForWaMe("+1 (415) 555-0199", "91"), "14155550199");
  assert.throws(() => normalizePhoneForWaMe("12345"), /valid phone number/i);

  const url = buildWaMeUrl("9876543210", "Amount: 500\nBalance: 1,200\nTotal: 1,700");
  assert.equal(
    url,
    "https://wa.me/919876543210?text=Amount%3A%20500%0ABalance%3A%201%2C200%0ATotal%3A%201%2C700"
  );

  const shareUrl = buildWaMeShareUrl("Amount: 500\nBalance: 1,200\nTotal: 1,700");
  assert.equal(
    shareUrl,
    "https://wa.me/?text=Amount%3A%20500%0ABalance%3A%201%2C200%0ATotal%3A%201%2C700"
  );
});
