-- Billin Excel-Style Monthly Billing Ledger Schema (Neon Postgres)
-- Idempotent migration: safe to re-run via `npm run db:migrate` or Neon SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  phone TEXT,
  whatsapp_group TEXT,
  bill_target_type TEXT NOT NULL DEFAULT 'phone' CHECK (bill_target_type IN ('phone', 'group')),
  opening_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS whatsapp_group TEXT,
  ADD COLUMN IF NOT EXISTS bill_target_type TEXT NOT NULL DEFAULT 'phone'
    CHECK (bill_target_type IN ('phone', 'group'));

CREATE INDEX IF NOT EXISTS idx_customers_active_order
  ON customers (is_active, sort_order, name);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (paid >= 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (customer_id, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_date_customer
  ON ledger_entries (entry_date, customer_id);

CREATE INDEX IF NOT EXISTS idx_ledger_entries_customer_date
  ON ledger_entries (customer_id, entry_date);

-- Append-only audit trail: every cell write or clear is permanently recorded.
CREATE TABLE IF NOT EXISTS ledger_audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id UUID NOT NULL,
  entry_date DATE NOT NULL,
  old_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  new_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  old_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  new_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'CLEAR', 'RESTORE')),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_audit_customer_date
  ON ledger_audit_log (customer_id, entry_date, changed_at DESC);

CREATE TABLE IF NOT EXISTS app_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tracks WhatsApp bill drafts and confirmed sends per customer & bill date.
CREATE TABLE IF NOT EXISTS bill_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  bill_date DATE NOT NULL,
  prev_balance NUMERIC(12, 2) NOT NULL,
  today_amount NUMERIC(12, 2) NOT NULL,
  today_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_balance NUMERIC(12, 2) NOT NULL,
  message_text TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'extension' CHECK (channel IN ('extension', 'wa_me')),
  status TEXT NOT NULL CHECK (status IN ('drafted', 'sent')),
  verified_phone TEXT,
  target_type TEXT NOT NULL DEFAULT 'phone' CHECK (target_type IN ('phone', 'group')),
  target_label TEXT,
  drafted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ
);

ALTER TABLE bill_dispatches
  ADD COLUMN IF NOT EXISTS target_type TEXT NOT NULL DEFAULT 'phone'
    CHECK (target_type IN ('phone', 'group')),
  ADD COLUMN IF NOT EXISTS target_label TEXT;

CREATE INDEX IF NOT EXISTS idx_bill_dispatches_date_customer
  ON bill_dispatches (bill_date, customer_id, drafted_at DESC);

-- Fetch all active customers, their closing balance from the last day of the previous month,
-- and all daily entries within the requested month.
DROP FUNCTION IF EXISTS get_month_ledger(INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION get_month_ledger(p_year INTEGER, p_month INTEGER)
RETURNS TABLE (
  customer_id UUID,
  name TEXT,
  phone TEXT,
  whatsapp_group TEXT,
  bill_target_type TEXT,
  opening_balance NUMERIC(12, 2),
  sort_order INTEGER,
  prev_month_balance NUMERIC(12, 2),
  entries JSONB
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_month_start DATE := make_date(p_year, p_month, 1);
  v_month_end   DATE := (make_date(p_year, p_month, 1) + INTERVAL '1 month - 1 day')::DATE;
BEGIN
  RETURN QUERY
  SELECT
    c.id AS customer_id,
    c.name,
    c.phone,
    c.whatsapp_group,
    c.bill_target_type,
    c.opening_balance,
    c.sort_order,
    (
      c.opening_balance + COALESCE((
        SELECT SUM(le_prev.amount - le_prev.paid)
        FROM ledger_entries le_prev
        WHERE le_prev.customer_id = c.id
          AND le_prev.entry_date < v_month_start
      ), 0)
    )::NUMERIC(12, 2) AS prev_month_balance,
    COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'day', EXTRACT(DAY FROM le_cur.entry_date)::INTEGER,
          'entryDate', to_char(le_cur.entry_date, 'YYYY-MM-DD'),
          'amount', le_cur.amount,
          'paid', le_cur.paid
        )
        ORDER BY le_cur.entry_date ASC
      )
      FROM ledger_entries le_cur
      WHERE le_cur.customer_id = c.id
        AND le_cur.entry_date >= v_month_start
        AND le_cur.entry_date <= v_month_end
    ), '[]'::JSONB) AS entries
  FROM customers c
  WHERE c.is_active = TRUE
  ORDER BY c.sort_order ASC, c.created_at ASC, c.name ASC;
END;
$$;

-- Atomically upsert/clear a single day's entry while writing an immutable audit log entry.
CREATE OR REPLACE FUNCTION upsert_ledger_entry(
  p_customer_id UUID,
  p_entry_date DATE,
  p_amount NUMERIC(12, 2),
  p_paid NUMERIC(12, 2)
)
RETURNS TABLE (
  customer_id UUID,
  entry_date DATE,
  amount NUMERIC(12, 2),
  paid NUMERIC(12, 2)
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_old_amount NUMERIC(12, 2);
  v_old_paid   NUMERIC(12, 2);
  v_exists     BOOLEAN := FALSE;
BEGIN
  IF p_amount < 0 OR p_paid < 0 THEN
    RAISE EXCEPTION 'Amount and paid must be non-negative';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(p_customer_id::TEXT || ':' || p_entry_date::TEXT));

  SELECT le.amount, le.paid
  INTO v_old_amount, v_old_paid
  FROM ledger_entries le
  WHERE le.customer_id = p_customer_id
    AND le.entry_date = p_entry_date
  FOR UPDATE;

  v_exists := FOUND;

  IF p_amount = 0 AND p_paid = 0 THEN
    IF v_exists THEN
      DELETE FROM ledger_entries le
      WHERE le.customer_id = p_customer_id
        AND le.entry_date = p_entry_date;

      INSERT INTO ledger_audit_log (
        customer_id, entry_date, old_amount, new_amount, old_paid, new_paid, action
      ) VALUES (
        p_customer_id, p_entry_date, v_old_amount, 0, v_old_paid, 0, 'CLEAR'
      );
    END IF;

    RETURN QUERY SELECT p_customer_id, p_entry_date, 0::NUMERIC(12, 2), 0::NUMERIC(12, 2);
    RETURN;
  END IF;

  IF v_exists THEN
    IF v_old_amount IS DISTINCT FROM p_amount OR v_old_paid IS DISTINCT FROM p_paid THEN
      UPDATE ledger_entries le
      SET amount = p_amount,
          paid = p_paid,
          updated_at = NOW()
      WHERE le.customer_id = p_customer_id
        AND le.entry_date = p_entry_date;

      INSERT INTO ledger_audit_log (
        customer_id, entry_date, old_amount, new_amount, old_paid, new_paid, action
      ) VALUES (
        p_customer_id, p_entry_date, v_old_amount, p_amount, v_old_paid, p_paid, 'UPDATE'
      );
    END IF;
  ELSE
    INSERT INTO ledger_entries (customer_id, entry_date, amount, paid)
    VALUES (p_customer_id, p_entry_date, p_amount, p_paid);

    INSERT INTO ledger_audit_log (
      customer_id, entry_date, old_amount, new_amount, old_paid, new_paid, action
    ) VALUES (
      p_customer_id, p_entry_date, 0, p_amount, 0, p_paid, 'INSERT'
    );
  END IF;

  RETURN QUERY SELECT p_customer_id, p_entry_date, p_amount, p_paid;
END;
$$;
