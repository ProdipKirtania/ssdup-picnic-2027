-- ============================================================================
-- Migration 022 (Accounting Phase 2): Cash Collection, Collector Ledger &
-- Handover Reconciliation (Zero Double-Counting, Variance & Ticket Tracing)
-- ============================================================================

-- 1. Extend cash_handovers with reconciliation & period tracking fields
ALTER TABLE cash_handovers
  ADD COLUMN IF NOT EXISTS handover_code TEXT,
  ADD COLUMN IF NOT EXISTS expected_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS variance_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS variance_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS period_start DATE,
  ADD COLUMN IF NOT EXISTS period_end DATE,
  ADD COLUMN IF NOT EXISTS supporting_doc_url TEXT,
  ADD COLUMN IF NOT EXISTS confirmed_by_user_id TEXT,
  ADD COLUMN IF NOT EXISTS linked_collection_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_handovers_unique_code
  ON cash_handovers (event_id, handover_code)
  WHERE handover_code IS NOT NULL;

-- 2. Extend cash_ledger with receipt, date, creator & handover reconciliation link
ALTER TABLE cash_ledger
  ADD COLUMN IF NOT EXISTS receipt_no TEXT,
  ADD COLUMN IF NOT EXISTS collection_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS handover_id UUID REFERENCES cash_handovers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_user_id TEXT,
  ADD COLUMN IF NOT EXISTS created_by_name TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_ledger_unique_receipt
  ON cash_ledger (event_id, receipt_no)
  WHERE receipt_no IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_ledger_unique_collection_payment
  ON cash_ledger (event_id, payment_id)
  WHERE payment_id IS NOT NULL AND entry_type = 'COLLECTION';

CREATE INDEX IF NOT EXISTS idx_cash_ledger_handover
  ON cash_ledger (handover_id)
  WHERE handover_id IS NOT NULL;

-- Backfill existing records cleanly
DO $$
DECLARE
  v_row RECORD;
  v_seq INTEGER := 0;
BEGIN
  FOR v_row IN SELECT id, created_at FROM cash_ledger WHERE receipt_no IS NULL ORDER BY created_at ASC LOOP
    v_seq := v_seq + 1;
    UPDATE cash_ledger
    SET receipt_no = 'CSH-' || to_char(COALESCE(v_row.created_at, NOW()), 'YYMMDD') || '-' || LPAD(v_seq::TEXT, 4, '0'),
        collection_date = COALESCE(collection_date, (COALESCE(v_row.created_at, NOW()) AT TIME ZONE 'Asia/Dhaka')::DATE)
    WHERE id = v_row.id;
  END LOOP;

  v_seq := 0;
  FOR v_row IN SELECT id, amount, created_at FROM cash_handovers WHERE handover_code IS NULL ORDER BY created_at ASC LOOP
    v_seq := v_seq + 1;
    UPDATE cash_handovers
    SET handover_code = 'HND-' || to_char(COALESCE(v_row.created_at, NOW()), 'YYMMDD') || '-' || LPAD(v_seq::TEXT, 4, '0'),
        expected_amount = CASE WHEN expected_amount = 0 THEN amount ELSE expected_amount END
    WHERE id = v_row.id;
  END LOOP;
END;
$$;

-- 3. Auto receipt_no / handover_code triggers
CREATE OR REPLACE FUNCTION fn_cash_ledger_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NEW.collection_date IS NULL THEN
    NEW.collection_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
  END IF;
  IF NEW.receipt_no IS NULL OR trim(NEW.receipt_no) = '' THEN
    LOOP
      v_code := 'CSH-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM cash_ledger WHERE event_id = NEW.event_id AND receipt_no = v_code);
    END LOOP;
    NEW.receipt_no := v_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cash_ledger_before_insert ON cash_ledger;
CREATE TRIGGER trg_cash_ledger_before_insert
  BEFORE INSERT ON cash_ledger
  FOR EACH ROW
  EXECUTE FUNCTION fn_cash_ledger_before_insert();

CREATE OR REPLACE FUNCTION fn_cash_handovers_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NEW.handover_code IS NULL OR trim(NEW.handover_code) = '' THEN
    LOOP
      v_code := 'HND-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM cash_handovers WHERE event_id = NEW.event_id AND handover_code = v_code);
    END LOOP;
    NEW.handover_code := v_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cash_handovers_before_insert ON cash_handovers;
CREATE TRIGGER trg_cash_handovers_before_insert
  BEFORE INSERT ON cash_handovers
  FOR EACH ROW
  EXECUTE FUNCTION fn_cash_handovers_before_insert();

-- 4. Atomic Cash Handover Submission RPC (calculates expected from unreconciled collections)
CREATE OR REPLACE FUNCTION admin_create_cash_handover_atomic(
  p_event_id UUID,
  p_from_user_id TEXT,
  p_from_name_bn TEXT,
  p_to_name_bn TEXT,
  p_actual_amount INTEGER,
  p_variance_reason TEXT,
  p_period_start DATE,
  p_period_end DATE,
  p_supporting_doc_url TEXT,
  p_notes TEXT,
  p_actor_type TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_expected INTEGER := 0;
  v_variance INTEGER := 0;
  v_entry_ids UUID[];
  v_ticket_codes TEXT[];
  v_pending_exists BOOLEAN := FALSE;
  v_handover_id UUID;
BEGIN
  IF p_actual_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM cash_handovers
    WHERE event_id = p_event_id
      AND from_user_id = p_from_user_id
      AND status = 'PENDING'
  ) INTO v_pending_exists;

  IF v_pending_exists THEN
    RAISE EXCEPTION 'PENDING_HANDOVER_EXISTS';
  END IF;

  SELECT
    COALESCE(SUM(cl.amount), 0),
    COALESCE(ARRAY_AGG(cl.id ORDER BY cl.created_at ASC), ARRAY[]::UUID[])
  INTO v_expected, v_entry_ids
  FROM cash_ledger cl
  WHERE cl.event_id = p_event_id
    AND cl.collector_user_id = p_from_user_id
    AND cl.handover_id IS NULL;

  IF COALESCE(array_length(v_entry_ids, 1), 0) = 0 OR v_expected <= 0 THEN
    RAISE EXCEPTION 'NO_UNRECONCILED_CASH';
  END IF;

  v_variance := p_actual_amount - v_expected;
  IF v_variance <> 0 AND length(trim(COALESCE(p_variance_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'VARIANCE_REASON_REQUIRED';
  END IF;

  INSERT INTO cash_handovers (
    event_id, from_user_id, from_name_bn, to_name_bn,
    expected_amount, amount, variance_amount, variance_reason,
    period_start, period_end, supporting_doc_url,
    status, notes, linked_collection_ids
  )
  VALUES (
    p_event_id, p_from_user_id, p_from_name_bn, p_to_name_bn,
    v_expected, p_actual_amount, v_variance, COALESCE(trim(p_variance_reason), ''),
    p_period_start, p_period_end, NULLIF(trim(COALESCE(p_supporting_doc_url, '')), ''),
    'PENDING', COALESCE(p_notes, ''), v_entry_ids
  )
  RETURNING id INTO v_handover_id;

  SELECT ARRAY_AGG(DISTINCT pt.ticket_code)
  INTO v_ticket_codes
  FROM cash_ledger cl
  JOIN payments py ON py.id = cl.payment_id
  JOIN participants pt ON pt.registration_id = py.registration_id
  WHERE cl.id = ANY(v_entry_ids)
    AND pt.ticket_code IS NOT NULL;

  INSERT INTO audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_ticket_codes, new_value, details
  ) VALUES (
    p_event_id, p_actor_type, p_from_user_id, 'CASH_HANDOVER_SUBMITTED', 'cash_handovers', v_handover_id,
    'FINANCE', v_ticket_codes,
    jsonb_build_object('expected_amount', v_expected, 'actual_amount', p_actual_amount, 'variance_amount', v_variance),
    jsonb_build_object('from', p_from_name_bn, 'to', p_to_name_bn, 'expected_amount', v_expected, 'actual_amount', p_actual_amount, 'variance_amount', v_variance, 'actor_name', p_from_name_bn)
  );

  RETURN v_handover_id;
END;
$$;

-- 5. Atomic Cash Handover Confirmation/Rejection RPC (links cash_ledger rows cleanly)
CREATE OR REPLACE FUNCTION admin_decide_cash_handover_atomic(
  p_handover_id UUID,
  p_decision TEXT,
  p_notes TEXT,
  p_actor_type TEXT,
  p_actor_id TEXT,
  p_actor_name TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_h cash_handovers%ROWTYPE;
  v_ticket_codes TEXT[];
BEGIN
  IF p_decision NOT IN ('CONFIRMED', 'REJECTED') THEN
    RAISE EXCEPTION 'INVALID_DECISION';
  END IF;

  SELECT * INTO v_h FROM cash_handovers WHERE id = p_handover_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'HANDOVER_NOT_FOUND';
  END IF;
  IF v_h.status <> 'PENDING' THEN
    RAISE EXCEPTION 'ALREADY_DECIDED';
  END IF;

  IF p_actor_type <> 'SUPER_ADMIN' AND v_h.from_user_id = p_actor_id THEN
    RAISE EXCEPTION 'SELF_CONFIRMATION_FORBIDDEN';
  END IF;

  UPDATE cash_handovers
  SET status = p_decision,
      confirmed_by_user_id = p_actor_id,
      confirmed_by_name = p_actor_name,
      confirmed_at = NOW(),
      notes = CASE WHEN COALESCE(trim(p_notes), '') <> '' THEN trim(COALESCE(notes, '') || ' | ' || p_notes) ELSE notes END
  WHERE id = v_h.id;

  IF p_decision = 'CONFIRMED' THEN
    IF COALESCE(array_length(v_h.linked_collection_ids, 1), 0) > 0 THEN
      UPDATE cash_ledger
      SET handover_id = v_h.id
      WHERE id = ANY(v_h.linked_collection_ids)
        AND handover_id IS NULL;
    ELSE
      UPDATE cash_ledger
      SET handover_id = v_h.id
      WHERE event_id = v_h.event_id
        AND collector_user_id = v_h.from_user_id
        AND handover_id IS NULL;
    END IF;
  END IF;

  SELECT ARRAY_AGG(DISTINCT pt.ticket_code)
  INTO v_ticket_codes
  FROM cash_ledger cl
  JOIN payments py ON py.id = cl.payment_id
  JOIN participants pt ON pt.registration_id = py.registration_id
  WHERE cl.handover_id = v_h.id
    AND pt.ticket_code IS NOT NULL;

  INSERT INTO audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_ticket_codes, previous_value, new_value, details
  ) VALUES (
    v_h.event_id, p_actor_type, p_actor_id, 'CASH_HANDOVER_' || p_decision, 'cash_handovers', v_h.id,
    'FINANCE', v_ticket_codes,
    jsonb_build_object('status', v_h.status),
    jsonb_build_object('status', p_decision, 'actual_amount', v_h.amount, 'expected_amount', v_h.expected_amount, 'variance_amount', v_h.variance_amount),
    jsonb_build_object('from', v_h.from_name_bn, 'amount', v_h.amount, 'expected_amount', v_h.expected_amount, 'variance_amount', v_h.variance_amount, 'actor_name', p_actor_name)
  );

  RETURN v_h.id;
END;
$$;

REVOKE ALL ON FUNCTION admin_create_cash_handover_atomic(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, DATE, DATE, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION admin_decide_cash_handover_atomic(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_create_cash_handover_atomic(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, DATE, DATE, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION admin_decide_cash_handover_atomic(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
