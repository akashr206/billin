export interface RawDayEntry {
  day: number;
  entryDate?: string;
  amount: number;
  paid: number;
}

export interface ComputedDayCell {
  day: number;
  amount: number;
  paid: number;
  balance: number;
}

export type BillTargetType = "phone" | "group";

export interface CustomerMonthRow {
  customerId: string;
  name: string;
  phone: string | null;
  whatsappGroup: string | null;
  billTargetType: BillTargetType;
  openingBalance: number;
  prevMonthBalance: number;
  days: ComputedDayCell[];
  totalAmount: number;
  totalPaid: number;
  closingBalance: number;
}

export interface SheetTotals {
  prevMonthBalance: number;
  days: ComputedDayCell[];
  totalAmount: number;
  totalPaid: number;
  closingBalance: number;
}

export const MIN_LEDGER_YEAR: number;
export const MIN_LEDGER_MONTH: number;
export function isBeforeMinLedgerMonth(year: number, month: number): boolean;
export function clampToMinLedgerMonth(
  year: number,
  month: number
): { year: number; month: number };

export function roundMoney(value: number | string): number;
export function computeFullPayAmount(
  prevDayBalance: number,
  todayAmount: number
): number;
export function getDaysInMonth(year: number, month: number): number;
export function isFutureLedgerDate(
  year: number,
  month: number,
  day: number,
  today: { year: number; month: number; day: number } | null
): boolean;
export function getMaxEditableDay(
  year: number,
  month: number,
  today: { year: number; month: number; day: number } | null
): number;
export function formatIsoDate(year: number, month: number, day: number): string;
export function formatMonthKey(year: number, month: number): string;
export function parseMonthParam(raw: string | null): { year: number; month: number } | null;
export function getMonthTitle(year: number, month: number): string;
export function getPreviousMonthEndLabel(year: number, month: number): string;
export function formatDayHeader(
  year: number,
  month: number,
  day: number
): { dateLabel: string; weekday: string };

export function computeCustomerMonthRow(input: {
  customerId: string;
  name: string;
  phone?: string | null;
  whatsappGroup?: string | null;
  billTargetType?: BillTargetType;
  openingBalance?: number;
  prevMonthBalance: number;
  daysInMonth: number;
  entries?: RawDayEntry[];
}): CustomerMonthRow;

export function getCustomerBillTarget(row: {
  phone?: string | null;
  whatsappGroup?: string | null;
  billTargetType?: BillTargetType;
}): { type: BillTargetType; value: string | null };

export function computeSheetTotals(
  rows: CustomerMonthRow[],
  daysInMonth: number
): SheetTotals;

export function parseCellNumericInput(
  raw: string
): { ok: true; value: number } | { ok: false; error: string };

export function formatMoneyDisplay(
  value: number,
  options?: { blankIfZero?: boolean }
): string;

export function serializeMonthCsv(input: {
  year: number;
  month: number;
  daysInMonth: number;
  prevMonthLabel: string;
  rows: CustomerMonthRow[];
  totals: SheetTotals;
}): string;
