import type { CustomerMonthRow } from "@/lib/ledger-math.mjs";
import type { NewCustomerInput } from "../QuickAddCustomerModal";

export type EditableField = "amount" | "paid";

export interface LedgerPeriod {
  year: number;
  month: number;
}

export interface TodayPeriod extends LedgerPeriod {
  day: number;
}

export interface EditingTarget {
  customerId: string;
  day: number;
  field: EditableField;
}

export interface DayHeaderMeta {
  day: number;
  dateLabel: string;
  weekday: string;
  isToday: boolean;
  isYesterday: boolean;
  isFuture: boolean;
}

export interface FailedSave {
  key: string;
  customerId: string;
  entryDate: string;
  amount: number;
  paid: number;
  message: string;
}

export interface PendingCustomerRow extends NewCustomerInput {
  tempId: string;
}

export interface FailedCustomerAdd extends NewCustomerInput {
  tempId: string;
  message: string;
}

export interface LoadedLedgerState {
  requestKey: string;
  rows: CustomerMonthRow[];
  prevMonthLabel: string;
  prevMonthHasEntries: boolean;
  lastBackupAt: string | null;
  loadError: { message: string; code?: string } | null;
}

export interface LedgerApiResponse {
  year: number;
  month: number;
  daysInMonth: number;
  prevMonthLabel: string;
  prevMonthHasEntries?: boolean;
  lastBackupAt: string | null;
  rows: CustomerMonthRow[];
  error?: string;
  code?: string;
}

export interface BillDispatchRecord {
  id: string;
  customerId: string;
  billDate: string;
  prevBalance: number;
  todayAmount: number;
  todayPaid: number;
  totalBalance: number;
  messageText: string;
  channel: "extension" | "wa_me";
  status: "drafted" | "sent";
  verifiedPhone: string | null;
  targetType?: "phone" | "group";
  targetLabel?: string | null;
  draftedAt: string;
  sentAt: string | null;
}

export interface BillNotice {
  kind: "success" | "error";
  text: string;
}
