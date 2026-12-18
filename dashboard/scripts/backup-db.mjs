import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { loadLocalEnv } from "./load-env.mjs";

loadLocalEnv();

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("Missing DATABASE_URL. Set it in .env.local or your environment.");
  process.exit(1);
}

const backupDir = path.resolve(
  process.cwd(),
  process.env.BACKUP_DIR?.trim() || "backups"
);
const KEEP_LIMIT = 30;

const sql = neon(databaseUrl);

const [customers, entries, auditLogs, billDispatches] = await Promise.all([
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

const exportedAt = new Date().toISOString();
const payload = { customers, entries, auditLogs, billDispatches };
const checksum = crypto
  .createHash("sha256")
  .update(JSON.stringify(payload))
  .digest("hex");

const snapshot = {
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
  data: payload,
};

fs.mkdirSync(backupDir, { recursive: true });
const stamp = exportedAt.replace(/[:.]/g, "-");
const filePath = path.join(backupDir, `billin-backup-${stamp}.json`);
fs.writeFileSync(filePath, JSON.stringify(snapshot, null, 2), "utf8");

await sql`
  INSERT INTO app_metadata (key, value, updated_at)
  VALUES ('last_backup_at', ${exportedAt}, NOW())
  ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      updated_at = NOW()
`;

// Retain only the newest KEEP_LIMIT snapshots in backupDir.
const existingFiles = fs
  .readdirSync(backupDir)
  .filter((name) => name.startsWith("billin-backup-") && name.endsWith(".json"))
  .sort()
  .reverse();

for (const stale of existingFiles.slice(KEEP_LIMIT)) {
  fs.unlinkSync(path.join(backupDir, stale));
}

console.log(
  `Backup saved to ${filePath} (${customers.length} customers, ${entries.length} entries, ${auditLogs.length} audit rows, ${billDispatches.length} dispatches).`
);
