-- ============================================================================
-- Migration 021 (Accounting Phase 1): Payment, Auto Ticket ID Integration,
-- 6-Checklist Verification, Duplicate TrxID Protection & Pre-Printed QR Sync
-- ============================================================================

-- 1. Extend payments table with receipt, payment date, reference, screenshot & submitter
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS receipt_no TEXT,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS screenshot_url TEXT,
  ADD COLUMN IF NOT EXISTS submitted_by_name TEXT,
  ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

-- Replace trx unique index: per provider (event_id, method, lower(trx_id)), allowing resubmission after REJECTED while preserving history
DROP INDEX IF EXISTS idx_payments_unique_trx;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_trx
  ON payments (event_id, method, lower(trx_id))
  WHERE trx_id IS NOT NULL AND status NOT IN ('VOID', 'REJECTED');

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_receipt
  ON payments (event_id, receipt_no)
  WHERE receipt_no IS NOT NULL;

-- Backfill receipt_no cleanly for any existing payments without one
DO $$
DECLARE
  v_pay RECORD;
  v_seq INTEGER := 0;
BEGIN
  FOR v_pay IN
    SELECT id, created_at FROM payments WHERE receipt_no IS NULL ORDER BY created_at ASC
  LOOP
    v_seq := v_seq + 1;
    UPDATE payments
    SET receipt_no = 'RCP-' || to_char(COALESCE(v_pay.created_at, NOW()), 'YYMMDD') || '-' || LPAD(v_seq::TEXT, 4, '0'),
        payment_date = COALESCE(payment_date, (COALESCE(v_pay.created_at, NOW()) AT TIME ZONE 'Asia/Dhaka')::DATE)
    WHERE id = v_pay.id;
  END LOOP;
END;
$$;

-- Trigger to auto-assign receipt_no and normalize trx_id on every payments insert
CREATE OR REPLACE FUNCTION fn_payments_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_candidate TEXT;
BEGIN
  IF NEW.trx_id IS NOT NULL THEN
    NEW.trx_id := NULLIF(upper(trim(NEW.trx_id)), '');
  END IF;
  IF NEW.payment_date IS NULL THEN
    NEW.payment_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
  END IF;
  IF NEW.receipt_no IS NULL OR trim(NEW.receipt_no) = '' THEN
    LOOP
      v_candidate := 'RCP-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM payments WHERE event_id = NEW.event_id AND receipt_no = v_candidate
      );
    END LOOP;
    NEW.receipt_no := v_candidate;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_before_insert ON payments;
CREATE TRIGGER trg_payments_before_insert
  BEFORE INSERT ON payments
  FOR EACH ROW
  EXECUTE FUNCTION fn_payments_before_insert();

-- 2. Extend payment_verifications with 6-point checklist audit snapshot
ALTER TABLE payment_verifications
  ADD COLUMN IF NOT EXISTS checklist_json JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3. Extend audit_logs with structured accounting/entity fields
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS module TEXT,
  ADD COLUMN IF NOT EXISTS previous_value JSONB,
  ADD COLUMN IF NOT EXISTS new_value JSONB,
  ADD COLUMN IF NOT EXISTS related_order_id UUID,
  ADD COLUMN IF NOT EXISTS related_ticket_codes TEXT[];

CREATE INDEX IF NOT EXISTS idx_audit_logs_module_created
  ON audit_logs (event_id, module, created_at DESC)
  WHERE module IS NOT NULL;

-- 4. Store canonical pre-printed QR token value on ticket_inventory so online/paperbook
--    sales preserve pre-printed A4 QR sticker identity on Supabase
ALTER TABLE ticket_inventory
  ADD COLUMN IF NOT EXISTS qr_token_value TEXT;

CREATE OR REPLACE FUNCTION reserve_or_assign_unified_tickets(
  p_event_id UUID,
  p_registration_id UUID,
  p_participant_ids UUID[],
  p_channel TEXT,
  p_target_status TEXT,
  p_preferred_seqs INTEGER[] DEFAULT NULL,
  p_actor_type TEXT DEFAULT 'PUBLIC',
  p_actor_name TEXT DEFAULT 'System'
)
RETURNS TABLE (
  ticket_id UUID,
  ticket_seq INTEGER,
  ticket_code TEXT,
  inventory_status TEXT,
  reserved_until TIMESTAMPTZ,
  qr_token TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_needed INTEGER := COALESCE(array_length(p_participant_ids, 1), 0);
  v_ttl_minutes INTEGER := 15;
  v_reserved_until TIMESTAMPTZ := NULL;
  v_slot RECORD;
  v_idx INTEGER := 0;
  v_pid UUID;
  v_raw_qr TEXT;
  v_qr_hash TEXT;
  v_ticket_row_id UUID;
BEGIN
  IF v_needed <= 0 THEN
    RAISE EXCEPTION 'PARTICIPANTS_REQUIRED';
  END IF;

  PERFORM sweep_expired_ticket_reservations(p_event_id);

  SELECT COALESCE(reservation_ttl_minutes, 15) INTO v_ttl_minutes
  FROM event_settings WHERE event_id = p_event_id LIMIT 1;

  IF p_target_status = 'RESERVED' THEN
    v_reserved_until := NOW() + make_interval(mins => v_ttl_minutes);
  END IF;

  IF p_preferred_seqs IS NOT NULL AND array_length(p_preferred_seqs, 1) > 0 THEN
    IF array_length(p_preferred_seqs, 1) <> v_needed THEN
      RAISE EXCEPTION 'INVALID_TICKET_SELECTION';
    END IF;
    FOR v_idx IN 1..v_needed LOOP
      v_pid := p_participant_ids[v_idx];
      SELECT ti.* INTO v_slot
      FROM ticket_inventory ti
      WHERE ti.event_id = p_event_id
        AND ti.ticket_seq = p_preferred_seqs[v_idx]
        AND ti.inventory_status = 'AVAILABLE'
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'TICKET_UNAVAILABLE: SSDUP-%', LPAD(p_preferred_seqs[v_idx]::TEXT, 4, '0');
      END IF;

      IF v_slot.qr_token_value IS NOT NULL AND length(v_slot.qr_token_value) >= 16 THEN
        v_raw_qr := v_slot.qr_token_value;
        v_qr_hash := COALESCE(v_slot.qr_token_hash, encode(digest(v_raw_qr, 'sha256'), 'hex'));
      ELSE
        v_raw_qr := 'SSDP27.' || encode(gen_random_bytes(24), 'base64');
        v_raw_qr := replace(replace(replace(v_raw_qr, '+', '-'), '/', '_'), '=', '');
        v_qr_hash := encode(digest(v_raw_qr, 'sha256'), 'hex');
      END IF;

      UPDATE ticket_inventory
      SET inventory_status = p_target_status,
          sales_channel = p_channel,
          registration_id = p_registration_id,
          participant_id = v_pid,
          reserved_at = CASE WHEN p_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
          reserved_until = v_reserved_until,
          sold_at = CASE WHEN p_target_status = 'SOLD' THEN NOW() ELSE NULL END,
          qr_token_value = v_raw_qr,
          qr_token_hash = v_qr_hash,
          updated_at = NOW()
      WHERE id = v_slot.id;

      UPDATE participants
      SET ticket_serial = v_slot.ticket_seq,
          ticket_code = v_slot.ticket_code
      WHERE id = v_pid;

      INSERT INTO tickets (event_id, participant_id, ticket_serial, channel, status, public_ticket_code)
      VALUES (p_event_id, v_pid, v_slot.ticket_seq, p_channel, 'ACTIVE', v_slot.ticket_code)
      ON CONFLICT (participant_id) DO UPDATE SET ticket_serial = EXCLUDED.ticket_serial, status = 'ACTIVE', public_ticket_code = EXCLUDED.public_ticket_code
      RETURNING id INTO v_ticket_row_id;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, token_value = EXCLUDED.token_value, status = 'ACTIVE';

      INSERT INTO ticket_lifecycle_logs (
        event_id, ticket_id, ticket_code, previous_status, new_status,
        actor_type, actor_name, reason, metadata
      ) VALUES (
        p_event_id, v_slot.id, v_slot.ticket_code, 'AVAILABLE', p_target_status,
        p_actor_type, p_actor_name,
        CASE WHEN p_target_status = 'SOLD' THEN 'DIRECT_SALE_ASSIGNMENT' ELSE 'RESERVATION_CREATED' END,
        jsonb_build_object('channel', p_channel, 'registration_id', p_registration_id, 'participant_id', v_pid)
      );

      ticket_id := v_slot.id;
      ticket_seq := v_slot.ticket_seq;
      ticket_code := v_slot.ticket_code;
      inventory_status := p_target_status;
      reserved_until := v_reserved_until;
      qr_token := v_raw_qr;
      RETURN NEXT;
    END LOOP;
  ELSE
    FOR v_slot IN
      SELECT ti.*
      FROM ticket_inventory ti
      WHERE ti.event_id = p_event_id
        AND ti.inventory_status = 'AVAILABLE'
      ORDER BY ti.ticket_seq ASC
      LIMIT v_needed
      FOR UPDATE SKIP LOCKED
    LOOP
      v_idx := v_idx + 1;
      v_pid := p_participant_ids[v_idx];

      IF v_slot.qr_token_value IS NOT NULL AND length(v_slot.qr_token_value) >= 16 THEN
        v_raw_qr := v_slot.qr_token_value;
        v_qr_hash := COALESCE(v_slot.qr_token_hash, encode(digest(v_raw_qr, 'sha256'), 'hex'));
      ELSE
        v_raw_qr := 'SSDP27.' || encode(gen_random_bytes(24), 'base64');
        v_raw_qr := replace(replace(replace(v_raw_qr, '+', '-'), '/', '_'), '=', '');
        v_qr_hash := encode(digest(v_raw_qr, 'sha256'), 'hex');
      END IF;

      UPDATE ticket_inventory
      SET inventory_status = p_target_status,
          sales_channel = p_channel,
          registration_id = p_registration_id,
          participant_id = v_pid,
          reserved_at = CASE WHEN p_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
          reserved_until = v_reserved_until,
          sold_at = CASE WHEN p_target_status = 'SOLD' THEN NOW() ELSE NULL END,
          qr_token_value = v_raw_qr,
          qr_token_hash = v_qr_hash,
          updated_at = NOW()
      WHERE id = v_slot.id;

      UPDATE participants
      SET ticket_serial = v_slot.ticket_seq,
          ticket_code = v_slot.ticket_code
      WHERE id = v_pid;

      INSERT INTO tickets (event_id, participant_id, ticket_serial, channel, status, public_ticket_code)
      VALUES (p_event_id, v_pid, v_slot.ticket_seq, p_channel, 'ACTIVE', v_slot.ticket_code)
      ON CONFLICT (participant_id) DO UPDATE SET ticket_serial = EXCLUDED.ticket_serial, status = 'ACTIVE', public_ticket_code = EXCLUDED.public_ticket_code
      RETURNING id INTO v_ticket_row_id;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, token_value = EXCLUDED.token_value, status = 'ACTIVE';

      INSERT INTO ticket_lifecycle_logs (
        event_id, ticket_id, ticket_code, previous_status, new_status,
        actor_type, actor_name, reason, metadata
      ) VALUES (
        p_event_id, v_slot.id, v_slot.ticket_code, 'AVAILABLE', p_target_status,
        p_actor_type, p_actor_name,
        CASE WHEN p_target_status = 'SOLD' THEN 'DIRECT_SALE_ASSIGNMENT' ELSE 'RESERVATION_CREATED' END,
        jsonb_build_object('channel', p_channel, 'registration_id', p_registration_id, 'participant_id', v_pid)
      );

      ticket_id := v_slot.id;
      ticket_seq := v_slot.ticket_seq;
      ticket_code := v_slot.ticket_code;
      inventory_status := p_target_status;
      reserved_until := v_reserved_until;
      qr_token := v_raw_qr;
      RETURN NEXT;
    END LOOP;

    IF v_idx < v_needed THEN
      RAISE EXCEPTION 'INVENTORY_EXHAUSTED: only % available', v_idx;
    END IF;
  END IF;
END;
$$;

-- 5. Helper to recalculate registration payment totals inside a DB transaction
CREATE OR REPLACE FUNCTION internal_recalc_registration_totals(p_reg_id UUID)
RETURNS registrations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_reg registrations%ROWTYPE;
  v_paid INTEGER := 0;
  v_has_pending BOOLEAN := FALSE;
  v_has_refunded BOOLEAN := FALSE;
  v_all_rejected_or_void BOOLEAN := FALSE;
  v_next_pay_status TEXT;
  v_next_reg_status TEXT;
  v_due INTEGER := 0;
BEGIN
  SELECT * INTO v_reg FROM registrations WHERE id = p_reg_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND';
  END IF;

  IF v_reg.registration_status = 'VOID' THEN
    UPDATE registrations SET payment_status = 'VOID', updated_at = NOW() WHERE id = p_reg_id
    RETURNING * INTO v_reg;
    RETURN v_reg;
  END IF;

  SELECT
    COALESCE(SUM(CASE WHEN status = 'VERIFIED' THEN amount ELSE 0 END), 0),
    COALESCE(BOOL_OR(status = 'PENDING_VERIFICATION'), FALSE),
    COALESCE(BOOL_OR(status = 'REFUNDED'), FALSE),
    CASE WHEN COUNT(*) > 0 THEN BOOL_AND(status IN ('REJECTED', 'VOID')) ELSE FALSE END
  INTO v_paid, v_has_pending, v_has_refunded, v_all_rejected_or_void
  FROM payments
  WHERE registration_id = p_reg_id;

  v_due := GREATEST(0, COALESCE(v_reg.total_amount, 0) - v_paid);
  v_next_reg_status := v_reg.registration_status;

  IF COALESCE(v_reg.total_amount, 0) = 0 THEN
    v_next_pay_status := 'FREE';
    IF v_reg.registration_status <> 'REJECTED' THEN
      v_next_reg_status := 'CONFIRMED';
    END IF;
  ELSIF v_paid >= v_reg.total_amount THEN
    v_next_pay_status := 'PAID';
    IF v_reg.registration_status <> 'REJECTED' THEN
      v_next_reg_status := 'CONFIRMED';
    END IF;
  ELSIF v_paid > 0 THEN
    v_next_pay_status := 'PARTIAL';
  ELSIF v_has_pending THEN
    v_next_pay_status := 'PENDING_VERIFICATION';
  ELSIF v_has_refunded THEN
    v_next_pay_status := 'REFUNDED';
  ELSIF v_all_rejected_or_void THEN
    v_next_pay_status := 'REJECTED';
  ELSE
    v_next_pay_status := 'UNPAID';
  END IF;

  UPDATE registrations
  SET paid_amount = v_paid,
      due_amount = v_due,
      payment_status = v_next_pay_status,
      registration_status = v_next_reg_status,
      updated_at = NOW()
  WHERE id = p_reg_id
  RETURNING * INTO v_reg;

  RETURN v_reg;
END;
$$;

-- 6. Atomic Admin Record Payment RPC (with automatic ticket code audit & unique receipt)
CREATE OR REPLACE FUNCTION admin_record_payment_atomic(
  p_registration_id UUID,
  p_method TEXT,
  p_amount INTEGER,
  p_sender_phone TEXT,
  p_trx_id TEXT,
  p_payment_date DATE,
  p_payment_reference TEXT,
  p_screenshot_url TEXT,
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
  v_reg registrations%ROWTYPE;
  v_fam families%ROWTYPE;
  v_norm_trx TEXT;
  v_is_instant BOOLEAN;
  v_pay_status TEXT;
  v_pay_id UUID;
  v_receipt_no TEXT;
  v_actor_uuid UUID;
  v_ticket_codes TEXT[];
BEGIN
  SELECT * INTO v_reg FROM registrations WHERE id = p_registration_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND';
  END IF;
  IF v_reg.registration_status IN ('VOID', 'REJECTED') THEN
    RAISE EXCEPTION 'INVALID_REGISTRATION_STATE';
  END IF;

  SELECT * INTO v_fam FROM families WHERE id = v_reg.family_id;
  v_norm_trx := NULLIF(upper(trim(COALESCE(p_trx_id, ''))), '');
  v_is_instant := p_method IN ('CASH', 'SPONSORED');
  v_pay_status := CASE WHEN v_is_instant THEN 'VERIFIED' ELSE 'PENDING_VERIFICATION' END;

  IF p_method NOT IN ('CASH', 'SPONSORED') AND v_norm_trx IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_reg.event_id
        AND method = p_method
        AND lower(trx_id) = lower(v_norm_trx)
        AND status NOT IN ('VOID', 'REJECTED')
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
  END IF;

  LOOP
    v_receipt_no := 'RCP-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM payments WHERE event_id = v_reg.event_id AND receipt_no = v_receipt_no);
  END LOOP;

  BEGIN
    v_actor_uuid := NULLIF(p_actor_id, '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  INSERT INTO payments (
    event_id, registration_id, family_id, method, amount, sender_phone, trx_id,
    status, collected_by_user_id, collected_by_name, created_by_user_id, submitted_by_name,
    verified_by_user_id, verified_by_name, verified_at,
    payment_date, receipt_no, payment_reference, screenshot_url, notes
  )
  VALUES (
    v_reg.event_id, v_reg.id, v_reg.family_id, p_method, p_amount,
    COALESCE(p_sender_phone, ''), v_norm_trx, v_pay_status,
    v_actor_uuid, p_actor_name, v_actor_uuid, p_actor_name,
    CASE WHEN v_is_instant THEN v_actor_uuid ELSE NULL END,
    CASE WHEN v_is_instant THEN p_actor_name ELSE NULL END,
    CASE WHEN v_is_instant THEN NOW() ELSE NULL END,
    COALESCE(p_payment_date, CURRENT_DATE), v_receipt_no,
    COALESCE(p_payment_reference, ''), NULLIF(trim(COALESCE(p_screenshot_url, '')), ''),
    COALESCE(p_notes, '')
  )
  RETURNING id INTO v_pay_id;

  IF p_method = 'CASH' THEN
    INSERT INTO cash_ledger (
      event_id, collector_user_id, collector_name_bn, payment_id, entry_type, amount, notes
    ) VALUES (
      v_reg.event_id, p_actor_id, p_actor_name, v_pay_id, 'COLLECTION', p_amount,
      'নগদ সংগ্রহ (' || COALESCE(v_fam.tracking_code, '') || ' • ' || v_receipt_no || ')'
    );
  END IF;

  v_reg := internal_recalc_registration_totals(v_reg.id);

  IF v_is_instant AND (v_reg.registration_status = 'CONFIRMED' OR v_reg.payment_status IN ('PAID', 'FREE')) THEN
    PERFORM admin_confirm_tickets_on_sale(v_reg.id, p_actor_type, p_actor_id, p_actor_name);
  END IF;

  SELECT ARRAY_AGG(ticket_code ORDER BY member_order)
  INTO v_ticket_codes
  FROM participants
  WHERE registration_id = v_reg.id AND ticket_code IS NOT NULL;

  INSERT INTO audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, new_value, details
  ) VALUES (
    v_reg.event_id, p_actor_type, p_actor_id, 'PAYMENT_RECORDED', 'payments', v_pay_id,
    'FINANCE', v_reg.id, v_ticket_codes,
    jsonb_build_object('receipt_no', v_receipt_no, 'method', p_method, 'amount', p_amount, 'status', v_pay_status, 'trx_id', v_norm_trx),
    jsonb_build_object('tracking_code', v_fam.tracking_code, 'receipt_no', v_receipt_no, 'method', p_method, 'amount', p_amount, 'actor_name', p_actor_name)
  );

  RETURN v_pay_id;
END;
$$;

-- 7. Atomic Manual Payment Verification RPC (6-point checklist + concurrent lock)
CREATE OR REPLACE FUNCTION admin_verify_payment_atomic(
  p_payment_id UUID,
  p_decision TEXT,
  p_reason TEXT,
  p_checklist JSONB,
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
  v_pay payments%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_actor_uuid UUID;
  v_ticket_codes TEXT[];
BEGIN
  IF p_decision NOT IN ('VERIFIED', 'REJECTED') THEN
    RAISE EXCEPTION 'INVALID_DECISION';
  END IF;

  SELECT * INTO v_pay FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PAYMENT_NOT_FOUND';
  END IF;

  IF v_pay.status <> 'PENDING_VERIFICATION' THEN
    RAISE EXCEPTION 'ALREADY_PROCESSED';
  END IF;

  IF p_decision = 'VERIFIED' AND v_pay.trx_id IS NOT NULL AND v_pay.method NOT IN ('CASH', 'SPONSORED') THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_pay.event_id
        AND method = v_pay.method
        AND lower(trx_id) = lower(v_pay.trx_id)
        AND status = 'VERIFIED'
        AND id <> v_pay.id
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
  END IF;

  BEGIN
    v_actor_uuid := NULLIF(p_actor_id, '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  UPDATE payments
  SET status = p_decision,
      verified_by_user_id = v_actor_uuid,
      verified_by_name = p_actor_name,
      verified_at = NOW(),
      rejection_reason = CASE WHEN p_decision = 'REJECTED' THEN p_reason ELSE NULL END,
      updated_at = NOW()
  WHERE id = v_pay.id;

  INSERT INTO payment_verifications (
    event_id, payment_id, decision, reason, checklist_json, verified_by_user_id, verified_by_name
  ) VALUES (
    v_pay.event_id, v_pay.id, p_decision, NULLIF(trim(COALESCE(p_reason, '')), ''),
    COALESCE(p_checklist, '{}'::jsonb), v_actor_uuid, p_actor_name
  );

  v_reg := internal_recalc_registration_totals(v_pay.registration_id);

  IF p_decision = 'VERIFIED' AND (v_reg.registration_status = 'CONFIRMED' OR v_reg.payment_status IN ('PAID', 'FREE')) THEN
    PERFORM admin_confirm_tickets_on_sale(v_pay.registration_id, p_actor_type, p_actor_id, p_actor_name);
  END IF;

  SELECT ARRAY_AGG(ticket_code ORDER BY member_order)
  INTO v_ticket_codes
  FROM participants
  WHERE registration_id = v_pay.registration_id AND ticket_code IS NOT NULL;

  INSERT INTO audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, previous_value, new_value, details
  ) VALUES (
    v_pay.event_id, p_actor_type, p_actor_id, 'PAYMENT_' || p_decision, 'payments', v_pay.id,
    'FINANCE', v_pay.registration_id, v_ticket_codes,
    jsonb_build_object('status', v_pay.status),
    jsonb_build_object('status', p_decision, 'reason', NULLIF(p_reason, ''), 'checklist', p_checklist),
    jsonb_build_object('trx_id', v_pay.trx_id, 'amount', v_pay.amount, 'decision', p_decision, 'reason', NULLIF(p_reason, ''), 'actor_name', p_actor_name)
  );

  RETURN v_pay.id;
END;
$$;

-- 8. Privileges
REVOKE ALL ON FUNCTION internal_recalc_registration_totals(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION admin_record_payment_atomic(UUID, TEXT, INTEGER, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION admin_verify_payment_atomic(UUID, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION admin_record_payment_atomic(UUID, TEXT, INTEGER, TEXT, TEXT, DATE, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION admin_verify_payment_atomic(UUID, TEXT, TEXT, JSONB, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) TO service_role;
