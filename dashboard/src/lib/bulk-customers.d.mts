export interface ParsedBulkCustomerRow {
  lineNumber: number;
  name: string;
  phone: string | null;
  openingBalance: number;
  error: string | null;
  duplicateWarning: string | null;
}

export function parseBulkCustomersText(
  rawText: string,
  existingNames?: string[]
): ParsedBulkCustomerRow[];
