import { formatMoneyDisplay, roundMoney } from "./ledger-math.mjs";

/**
 * Extract yesterday's balance, today's amount, today's paid, and final closing balance
 * for a given 1-indexed day of the month.
 */
export function computeBillAmountsForDay(row, day) {
  const prevBalance =
    day === 1
      ? roundMoney(row.prevMonthBalance)
      : roundMoney(row.days[day - 2]?.balance ?? 0);
  const dayCell = row.days[day - 1];
  const todayAmount = roundMoney(dayCell?.amount ?? 0);
  const todayPaid = roundMoney(dayCell?.paid ?? 0);
  const totalBalance = roundMoney(dayCell?.balance ?? prevBalance);

  return {
    prevBalance,
    todayAmount,
    todayPaid,
    totalBalance,
  };
}

/**
 * Format the plain-text WhatsApp bill message without title lines or currency symbols.
 */
export function formatWhatsAppBillMessage({
  prevBalance,
  todayAmount,
  todayPaid = 0,
  totalBalance,
}) {
  const lines = [
    `Amount: ${formatMoneyDisplay(todayAmount)}`,
    `Balance: ${formatMoneyDisplay(prevBalance)}`,
  ];

  if (roundMoney(todayPaid) > 0) {
    lines.push(`Paid: ${formatMoneyDisplay(todayPaid)}`);
  }

  lines.push(`Total: ${formatMoneyDisplay(totalBalance)}`);
  return lines.join("\n");
}

/**
 * Normalize a customer phone number and build a wa.me deep-link URL.
 */
export function normalizePhoneForWaMe(rawPhone, defaultCountryCode = "91") {
  if (typeof rawPhone !== "string") {
    throw new Error("Customer phone number is required.");
  }

  let digits = rawPhone.replace(/\D+/g, "").replace(/^0+/, "");
  const cleanCode = String(defaultCountryCode ?? "").replace(/\D+/g, "");

  if (digits.length === 10 && cleanCode.length > 0) {
    digits = `${cleanCode}${digits}`;
  }

  if (digits.length < 7 || digits.length > 15) {
    throw new Error("Enter a valid phone number (7 to 15 digits).");
  }

  return digits;
}

export function buildWaMeUrl(rawPhone, message, defaultCountryCode = "91") {
  const digits = normalizePhoneForWaMe(rawPhone, defaultCountryCode);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Build a WhatsApp share-picker URL without a fixed phone number,
 * used on mobile when sending bills to a WhatsApp Group.
 */
export function buildWaMeShareUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
