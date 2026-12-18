import { connection, NextResponse } from "next/server";
import {
  computePayloadChecksum,
  type BackupAuditRecord,
  type BackupCustomerRecord,
  type BackupDispatchRecord,
  type BackupEntryRecord,
  type BackupSnapshot,
} from "@/lib/backup-schema";
import { getSql, handleDbError } from "@/lib/db";

export async function GET() {
  await connection();
  try {
    const sql = getSql();
    const [rawCustomers, rawEntries, rawAuditLogs, rawDispatches] =
      await Promise.all([
        sql`
          SELECT id, name, phone, whatsapp_group, bill_target_type,
                 opening_balance, sort_order, is_active, created_at, updated_at
          FROM customers
          ORDER BY sort_order ASC, created_at ASC
        `,
        sql`
          SELECT id, customer_id, to_char(entry_date, 'YYYY-MM-DD') AS entry_date,
                 amount, paid, note, created_at, updated_at
          FROM ledger_entries
          ORDER BY entry_date ASC, customer_id ASC
        `,
        sql`
          SELECT id, customer_id, to_char(entry_date, 'YYYY-MM-DD') AS entry_date,
                 old_amount, new_amount, old_paid, new_paid, action, changed_at
          FROM ledger_audit_log
          ORDER BY id ASC
        `,
        sql`
          SELECT id, customer_id, to_char(bill_date, 'YYYY-MM-DD') AS bill_date,
                 prev_balance, today_amount, today_paid, total_balance,
                 message_text, channel, status, verified_phone, target_type, target_label,
                 drafted_at, sent_at
          FROM bill_dispatches
          ORDER BY drafted_at ASC
        `,
      ]);

    const customers = rawCustomers as BackupCustomerRecord[];
    const entries = rawEntries as BackupEntryRecord[];
    const auditLogs = rawAuditLogs as BackupAuditRecord[];
    const billDispatches = rawDispatches as BackupDispatchRecord[];

    const exportedAt = new Date().toISOString();
    const data = { customers, entries, auditLogs, billDispatches };
    const checksum = computePayloadChecksum(data);

    const snapshot: BackupSnapshot = {
      schemaVersion: 2,
      app: "billin-ledger",
      exportedAt,
      checksum,
      counts: {
        customers: customers.length,
        entries: entries.length,
        auditLogs: auditLogs.length,
        billDispatches: billDispatches.length,
      },
      data,
    };

    await sql`
      INSERT INTO app_metadata (key, value, updated_at)
      VALUES ('last_backup_at', ${exportedAt}, NOW())
      ON CONFLICT (key) DO UPDATE
      SET value = EXCLUDED.value,
          updated_at = NOW()
    `;

    const filenameStamp = exportedAt.slice(0, 16).replace(/[:T]/g, "-");
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="billin-backup-${filenameStamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleDbError(error, "Failed to export backup");
  }
}
