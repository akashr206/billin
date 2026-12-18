import { NextRequest, NextResponse } from "next/server";
import { validateBackupSnapshot } from "@/lib/backup-schema";
import { createDbPool, getSql, handleDbError } from "@/lib/db";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const record = (body ?? {}) as Record<string, unknown>;
  const mode = record.mode === "apply" ? "apply" : "preview";
  const validation = validateBackupSnapshot(record.snapshot);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { snapshot } = validation;

  if (mode === "preview") {
    try {
      const sql = getSql();
      const [rawCustCounts, rawEntryCounts] = await Promise.all([
        sql`SELECT COUNT(*)::int AS count FROM customers`,
        sql`SELECT COUNT(*)::int AS count FROM ledger_entries`,
      ]);
      const custCountRows = rawCustCounts as Array<{ count: number }>;
      const entryCountRows = rawEntryCounts as Array<{ count: number }>;

      return NextResponse.json({
        valid: true,
        checksumVerified: true,
        exportedAt: snapshot.exportedAt,
        backupCounts: snapshot.counts,
        currentCounts: {
          customers: custCountRows[0]?.count ?? 0,
          entries: entryCountRows[0]?.count ?? 0,
        },
      });
    } catch (error) {
      return handleDbError(error, "Failed to inspect current database state");
    }
  }

  const pool = createDbPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query("DELETE FROM bill_dispatches");
    await client.query("DELETE FROM ledger_entries");
    await client.query("DELETE FROM customers");

    if (snapshot.data.customers.length > 0) {
      await client.query(
        `
        INSERT INTO customers (
          id, name, phone, whatsapp_group, bill_target_type,
          opening_balance, sort_order, is_active, created_at, updated_at
        )
        SELECT
          r.id,
          r.name,
          r.phone,
          r.whatsapp_group,
          CASE
            WHEN r.bill_target_type = 'group' THEN 'group'
            ELSE 'phone'
          END,
          COALESCE(r.opening_balance, 0),
          COALESCE(r.sort_order, 0),
          COALESCE(r.is_active, TRUE),
          COALESCE(r.created_at, NOW()),
          COALESCE(r.updated_at, NOW())
        FROM jsonb_to_recordset($1::jsonb) AS r(
          id UUID,
          name TEXT,
          phone TEXT,
          whatsapp_group TEXT,
          bill_target_type TEXT,
          opening_balance NUMERIC(12, 2),
          sort_order INTEGER,
          is_active BOOLEAN,
          created_at TIMESTAMPTZ,
          updated_at TIMESTAMPTZ
        )
        `,
        [JSON.stringify(snapshot.data.customers)]
      );
    }

    if (snapshot.data.entries.length > 0) {
      await client.query(
        `
        INSERT INTO ledger_entries (
          id, customer_id, entry_date, amount, paid, note, created_at, updated_at
        )
        SELECT
          COALESCE(r.id, gen_random_uuid()),
          r.customer_id,
          r.entry_date,
          COALESCE(r.amount, 0),
          COALESCE(r.paid, 0),
          r.note,
          COALESCE(r.created_at, NOW()),
          COALESCE(r.updated_at, NOW())
        FROM jsonb_to_recordset($1::jsonb) AS r(
          id UUID,
          customer_id UUID,
          entry_date DATE,
          amount NUMERIC(12, 2),
          paid NUMERIC(12, 2),
          note TEXT,
          created_at TIMESTAMPTZ,
          updated_at TIMESTAMPTZ
        )
        `,
        [JSON.stringify(snapshot.data.entries)]
      );

      await client.query(
        `
        INSERT INTO ledger_audit_log (
          customer_id, entry_date, old_amount, new_amount, old_paid, new_paid, action
        )
        SELECT
          r.customer_id,
          r.entry_date,
          0,
          COALESCE(r.amount, 0),
          0,
          COALESCE(r.paid, 0),
          'RESTORE'
        FROM jsonb_to_recordset($1::jsonb) AS r(
          customer_id UUID,
          entry_date DATE,
          amount NUMERIC(12, 2),
          paid NUMERIC(12, 2)
        )
        `,
        [JSON.stringify(snapshot.data.entries)]
      );
    }

    const dispatches = snapshot.data.billDispatches ?? [];
    if (dispatches.length > 0) {
      await client.query(
        `
        INSERT INTO bill_dispatches (
          id, customer_id, bill_date, prev_balance, today_amount, today_paid,
          total_balance, message_text, channel, status, verified_phone,
          target_type, target_label, drafted_at, sent_at
        )
        SELECT
          COALESCE(r.id, gen_random_uuid()),
          r.customer_id,
          r.bill_date,
          COALESCE(r.prev_balance, 0),
          COALESCE(r.today_amount, 0),
          COALESCE(r.today_paid, 0),
          COALESCE(r.total_balance, 0),
          r.message_text,
          COALESCE(r.channel, 'extension'),
          COALESCE(r.status, 'drafted'),
          r.verified_phone,
          CASE
            WHEN r.target_type = 'group' THEN 'group'
            ELSE 'phone'
          END,
          r.target_label,
          COALESCE(r.drafted_at, NOW()),
          r.sent_at
        FROM jsonb_to_recordset($1::jsonb) AS r(
          id UUID,
          customer_id UUID,
          bill_date DATE,
          prev_balance NUMERIC(12, 2),
          today_amount NUMERIC(12, 2),
          today_paid NUMERIC(12, 2),
          total_balance NUMERIC(12, 2),
          message_text TEXT,
          channel TEXT,
          status TEXT,
          verified_phone TEXT,
          target_type TEXT,
          target_label TEXT,
          drafted_at TIMESTAMPTZ,
          sent_at TIMESTAMPTZ
        )
        `,
        [JSON.stringify(dispatches)]
      );
    }

    await client.query(
      `
      INSERT INTO app_metadata (key, value, updated_at)
      VALUES ('last_restore_at', $1, NOW())
      ON CONFLICT (key) DO UPDATE
      SET value = EXCLUDED.value,
          updated_at = NOW()
      `,
      [new Date().toISOString()]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      ok: true,
      restored: {
        customers: snapshot.data.customers.length,
        entries: snapshot.data.entries.length,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    return handleDbError(error, "Failed to restore backup");
  } finally {
    client.release();
    await pool.end();
  }
}
