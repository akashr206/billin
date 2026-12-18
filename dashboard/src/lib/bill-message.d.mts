import type { CustomerMonthRow } from "./ledger-math.mjs";

export interface DayBillAmounts {
  prevBalance: number;
  todayAmount: number;
  todayPaid: number;
  totalBalance: number;
}

export function computeBillAmountsForDay(
  row: CustomerMonthRow,
  day: number
): DayBillAmounts;

export function formatWhatsAppBillMessage(input: DayBillAmounts): string;

export function normalizePhoneForWaMe(
  rawPhone: string,
  defaultCountryCode?: string
): string;

export function buildWaMeUrl(
  rawPhone: string,
  message: string,
  defaultCountryCode?: string
): string;

export function buildWaMeShareUrl(message: string): string;
