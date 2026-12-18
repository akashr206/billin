import type { BillTargetType } from "./ledger-math.mjs";

export interface ParsedBulkCustomerRow {
  lineNumber: number;
  name: string;
  phone: string | null;
  whatsappGroup: string | null;
  billTargetType: BillTargetType;
  openingBalance: number;
  error: string | null;
  duplicateWarning: string | null;
}

export function parseBulkCustomersText(
  rawText: string,
  existingNames?: string[],
  targetType?: BillTargetType
): ParsedBulkCustomerRow[];
