import crypto from "node:crypto";

export interface BackupCustomerRecord {
  id: string;
  name: string;
  phone: string | null;
  whatsapp_group?: string | null;
  bill_target_type?: string;
  opening_balance: string | number;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BackupEntryRecord {
  id: string;
  customer_id: string;
  entry_date: string;
  amount: string | number;
  paid: string | number;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface BackupAuditRecord {
  id?: string | number;
  customer_id: string;
  entry_date: string;
  old_amount: string | number;
  new_amount: string | number;
  old_paid: string | number;
  new_paid: string | number;
  action: string;
  changed_at: string;
}

export interface BackupDispatchRecord {
  id: string;
  customer_id: string;
  bill_date: string;
  prev_balance: string | number;
  today_amount: string | number;
  today_paid: string | number;
  total_balance: string | number;
  message_text: string;
  channel: string;
  status: string;
  verified_phone: string | null;
  target_type?: string;
  target_label?: string | null;
  drafted_at: string;
  sent_at: string | null;
}

export interface BackupPayloadData {
  customers: BackupCustomerRecord[];
  entries: BackupEntryRecord[];
  auditLogs: BackupAuditRecord[];
  billDispatches?: BackupDispatchRecord[];
}

export interface BackupSnapshot {
  schemaVersion: number;
  app: string;
  exportedAt: string;
  checksum: string;
  counts: {
    customers: number;
    entries: number;
    auditLogs: number;
    billDispatches?: number;
  };
  data: BackupPayloadData;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function computePayloadChecksum(data: BackupPayloadData): string {
  return crypto.createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

export function validateBackupSnapshot(
  input: unknown
):
  | { ok: true; snapshot: BackupSnapshot }
  | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Backup file must be a JSON object." };
  }

  const raw = input as Record<string, unknown>;
  const version = raw.schemaVersion;
  if ((version !== 1 && version !== 2) || raw.app !== "billin-ledger") {
    return { ok: false, error: "Unsupported or invalid Billin backup format." };
  }

  if (typeof raw.checksum !== "string" || !raw.checksum) {
    return { ok: false, error: "Backup file is missing integrity checksum." };
  }

  if (!raw.data || typeof raw.data !== "object") {
    return { ok: false, error: "Backup file is missing data payload." };
  }

  const data = raw.data as BackupPayloadData;
  if (!Array.isArray(data.customers) || !Array.isArray(data.entries)) {
    return {
      ok: false,
      error: "Backup payload must include customers and entries arrays.",
    };
  }

  const normalizedData: BackupPayloadData =
    version === 2
      ? {
          customers: data.customers,
          entries: data.entries,
          auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
          billDispatches: Array.isArray(data.billDispatches)
            ? data.billDispatches
            : [],
        }
      : {
          customers: data.customers,
          entries: data.entries,
          auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
        };

  const expectedChecksum = computePayloadChecksum(normalizedData);
  if (expectedChecksum !== raw.checksum) {
    return {
      ok: false,
      error:
        "Backup checksum mismatch. The file may be corrupted or modified.",
    };
  }

  const customerIds = new Set<string>();
  for (const c of normalizedData.customers) {
    if (!c || typeof c.id !== "string" || !UUID_REGEX.test(c.id)) {
      return { ok: false, error: "Invalid customer ID inside backup file." };
    }
    if (typeof c.name !== "string" || c.name.trim().length === 0) {
      return { ok: false, error: "Customer name cannot be empty in backup." };
    }
    const opening = Number(c.opening_balance ?? 0);
    if (!Number.isFinite(opening)) {
      return { ok: false, error: `Invalid opening balance for ${c.name}.` };
    }
    customerIds.add(c.id);
  }

  for (const e of normalizedData.entries) {
    if (!e || typeof e.customer_id !== "string" || !customerIds.has(e.customer_id)) {
      return {
        ok: false,
        error: "Backup contains ledger entry referencing an unknown customer.",
      };
    }
    if (typeof e.entry_date !== "string" || !DATE_REGEX.test(e.entry_date)) {
      return { ok: false, error: "Backup contains invalid entry_date." };
    }
    const amt = Number(e.amount ?? 0);
    const paid = Number(e.paid ?? 0);
    if (!Number.isFinite(amt) || amt < 0 || !Number.isFinite(paid) || paid < 0) {
      return {
        ok: false,
        error: "Backup contains negative or invalid amount/paid values.",
      };
    }
  }

  for (const d of normalizedData.billDispatches ?? []) {
    if (!d || typeof d.customer_id !== "string" || !customerIds.has(d.customer_id)) {
      return {
        ok: false,
        error: "Backup contains bill dispatch referencing an unknown customer.",
      };
    }
    if (typeof d.bill_date !== "string" || !DATE_REGEX.test(d.bill_date)) {
      return { ok: false, error: "Backup contains invalid bill_date." };
    }
  }

  return {
    ok: true,
    snapshot: {
      schemaVersion: version,
      app: "billin-ledger",
      exportedAt:
        typeof raw.exportedAt === "string" ? raw.exportedAt : new Date().toISOString(),
      checksum: raw.checksum,
      counts: {
        customers: normalizedData.customers.length,
        entries: normalizedData.entries.length,
        auditLogs: normalizedData.auditLogs.length,
        billDispatches: (normalizedData.billDispatches ?? []).length,
      },
      data: normalizedData,
    },
  };
}
