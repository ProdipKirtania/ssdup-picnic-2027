-- ============================================================================
-- Migration 028: Admin-Controlled Ticket Release & Payment Reconciliation Safety
-- - Super Admin atomic ticket release for eligible non-SOLD slots (BOOKED/RESERVED/PAYMENT_PENDING)
-- - Preserves all historical participant & payment rows; clears unique active slot bindings safely
-- - Prevents post-release payment verification from silently issuing/selling tickets; flags reconciliation
-- ============================================================================

-- 1. Payment reconciliation safety columns
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS needs_reconciliation BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reconciliation_note TEXT NOT NULL DEFAULT '';

-- 2. Harden sweep_expired_ticket_reservations so released/expired participants also clear unique active codes
CREATE OR REPLACE FUNCTION public.sweep_expired_ticket_reservations(p_event_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_reg_rec RECORD;
  v_released INTEGER := 0;
  v_affected_reg_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  FOR v_rec IN
    SELECT ti.id, ti.ticket_code, ti.participant_id, ti.registration_id
    FROM ticket_inventory ti
    JOIN registrations r ON r.id = ti.registration_id
    WHERE ti.event_id = p_event_id
      AND ti.inventory_status = 'RESERVED'
      AND COALESCE(r.booking_status, 'BOOKED') = 'BOOKED'
      AND r.payment_status = 'UNPAID'
      AND COALESCE(r.paid_amount, 0) = 0
      AND COALESCE(r.payment_deadline_at, ti.reserved_until) IS NOT NULL
      AND COALESCE(r.payment_deadline_at, ti.reserved_until) <= NOW()
      AND NOT EXISTS (
        SELECT 1 FROM payments pm
        WHERE pm.registration_id = r.id
          AND pm.status IN ('PENDING_VERIFICATION', 'VERIFIED')
      )
    FOR UPDATE OF ti SKIP LOCKED
  LOOP
    UPDATE ticket_inventory
    SET inventory_status = 'AVAILABLE',
        sales_channel = NULL,
        registration_id = NULL,
        participant_id = NULL,
        reserved_at = NULL,
        reserved_until = NULL,
        updated_at = NOW()
    WHERE id = v_rec.id;

    IF v_rec.participant_id IS NOT NULL THEN
      UPDATE participants
      SET ticket_code = NULL,
          legacy_ticket_serial = COALESCE(legacy_ticket_serial, ticket_serial)
      WHERE id = v_rec.participant_id;

      UPDATE tickets
      SET status = 'REVOKED',
          public_ticket_code = NULL,
          revoked_reason = 'RESERVATION_EXPIRED',
          revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;

      UPDATE qr_tokens
      SET status = 'REVOKED',
          token_hash = 'RETIRED:' || id::TEXT,
          token_value = NULL,
          revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;
    END IF;

    INSERT INTO ticket_lifecycle_logs (
      event_id, ticket_id, ticket_code, previous_status, new_status,
      actor_type, actor_name, reason, metadata
    ) VALUES (
      p_event_id, v_rec.id, v_rec.ticket_code, 'RESERVED', 'AVAILABLE',
      'SYSTEM', 'sweep_expired_ticket_reservations', '48H_PAYMENT_DEADLINE_EXPIRED',
      jsonb_build_object(
        'previous_participant_id', v_rec.participant_id,
        'previous_registration_id', v_rec.registration_id
      )
    );

    IF v_rec.registration_id IS NOT NULL THEN
      v_affected_reg_ids := array_append(v_affected_reg_ids, v_rec.registration_id);
    END IF;

    v_released := v_released + 1;
  END LOOP;

  FOR v_reg_rec IN
    SELECT DISTINCT r.id
    FROM registrations r
    WHERE r.event_id = p_event_id
      AND r.id = ANY(v_affected_reg_ids)
      AND r.booking_status = 'BOOKED'
      AND r.payment_status = 'UNPAID'
      AND COALESCE(r.paid_amount, 0) = 0
      AND NOT EXISTS (
        SELECT 1 FROM ticket_inventory ti
        WHERE ti.registration_id = r.id
          AND ti.inventory_status IN ('RESERVED', 'SOLD')
      )
  LOOP
    UPDATE registrations
    SET booking_status = 'EXPIRED',
        registration_status = 'REJECTED',
        expired_at = NOW(),
        expiry_reason = '48H_PAYMENT_DEADLINE_EXPIRED',
        void_reason = 'RESERVATION_EXPIRED',
        updated_at = NOW()
    WHERE id = v_reg_rec.id;

    INSERT INTO audit_logs (
      event_id, actor_type, actor_name, action, entity_type, entity_id,
      module, details
    ) VALUES (
      p_event_id, 'SYSTEM', 'ReservationSweeper', 'BOOKING_EXPIRED',
      'registrations', v_reg_rec.id, 'TICKET',
      jsonb_build_object('reason', '48H_PAYMENT_DEADLINE_EXPIRED')
    );
  END LOOP;

  RETURN v_released;
END;
$$;

-- 3. Super Admin Atomic Ticket Release RPC (RESERVED non-SOLD -> AVAILABLE, preserves payments/participants & QR identity)
CREATE OR REPLACE FUNCTION public.admin_release_ticket_slot(
  p_event_id UUID,
  p_ticket_code TEXT,
  p_reason TEXT,
  p_actor_id TEXT,
  p_actor_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := UPPER(TRIM(COALESCE(p_ticket_code, '')));
  v_clean_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_slot ticket_inventory%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_fam families%ROWTYPE;
  v_remaining_active INTEGER := 0;
  v_pay_ids UUID[] := ARRAY[]::UUID[];
  v_actor_uuid UUID := NULL;
BEGIN
  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'RELEASE_REASON_REQUIRED';
  END IF;

  SELECT * INTO v_slot
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND ticket_code = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TICKET_NOT_FOUND';
  END IF;

  IF v_slot.inventory_status = 'SOLD' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_SOLD';
  END IF;

  IF v_slot.inventory_status = 'AVAILABLE' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_AVAILABLE';
  END IF;

  IF v_slot.inventory_status <> 'RESERVED' THEN
    RAISE EXCEPTION 'TICKET_NOT_RELEASABLE: %', v_slot.inventory_status;
  END IF;

  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg
    FROM public.registrations
    WHERE id = v_slot.registration_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_reg.payment_status IN ('PAID', 'FREE') OR COALESCE(v_reg.paid_amount, 0) > 0 THEN
        RAISE EXCEPTION 'TICKET_ALREADY_PAID';
      END IF;

      SELECT * INTO v_fam FROM public.families WHERE id = v_reg.family_id LIMIT 1;

      SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[])
      INTO v_pay_ids
      FROM public.payments
      WHERE registration_id = v_reg.id;
    END IF;
  END IF;

  BEGIN
    v_actor_uuid := NULLIF(TRIM(p_actor_id), '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  -- Preserve historical participant row; clear active unique code so slot can be cleanly re-sold
  IF v_slot.participant_id IS NOT NULL THEN
    UPDATE public.participants
    SET ticket_code = NULL,
        legacy_ticket_serial = COALESCE(legacy_ticket_serial, ticket_serial)
    WHERE id = v_slot.participant_id;

    UPDATE public.tickets
    SET status = 'REVOKED',
        public_ticket_code = NULL,
        revoked_reason = 'ADMIN_RELEASED: ' || v_clean_reason,
        revoked_at = NOW()
    WHERE participant_id = v_slot.participant_id;

    UPDATE public.qr_tokens
    SET status = 'REVOKED',
        token_hash = 'RETIRED:' || id::TEXT,
        token_value = NULL,
        revoked_at = NOW()
    WHERE participant_id = v_slot.participant_id;
  END IF;

  -- Preserve original QR identity (qr_token_hash, qr_token_value, qr_key_version) while freeing slot
  UPDATE public.ticket_inventory
  SET inventory_status = 'AVAILABLE',
      sales_channel = NULL,
      registration_id = NULL,
      participant_id = NULL,
      reserved_at = NULL,
      reserved_until = NULL,
      sold_at = NULL,
      cancelled_at = NULL,
      cancel_reason = '',
      updated_at = NOW()
  WHERE id = v_slot.id;

  IF v_reg.id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_remaining_active
    FROM public.ticket_inventory
    WHERE registration_id = v_reg.id
      AND inventory_status IN ('RESERVED', 'SOLD');

    IF v_remaining_active = 0 THEN
      UPDATE public.registrations
      SET booking_status = 'CANCELLED',
          registration_status = 'REJECTED',
          void_reason = 'ADMIN_RELEASED: ' || v_clean_reason,
          updated_at = NOW()
      WHERE id = v_reg.id;
    END IF;
  END IF;

  -- Preserve pending payments untouched, only add non-destructive reconciliation context note if needed
  IF v_reg.id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.payments WHERE registration_id = v_reg.id AND status = 'PENDING_VERIFICATION'
  ) THEN
    UPDATE public.payments
    SET needs_reconciliation = TRUE,
        reconciliation_note = 'সম্পৃক্ত টিকিট (' || v_clean_code || ') অ্যাডমিন কর্তৃক রিলিজ করা হয়েছে: ' || v_clean_reason
    WHERE registration_id = v_reg.id
      AND status = 'PENDING_VERIFICATION';
  END IF;

  INSERT INTO public.ticket_lifecycle_logs (
    event_id, ticket_id, ticket_code, previous_status, new_status,
    actor_type, actor_id, actor_name, reason, metadata
  ) VALUES (
    p_event_id, v_slot.id, v_slot.ticket_code, v_slot.inventory_status, 'AVAILABLE',
    'SUPER_ADMIN', p_actor_id, p_actor_name, 'ADMIN_MANUAL_RELEASE: ' || v_clean_reason,
    jsonb_build_object(
      'previous_registration_id', v_slot.registration_id,
      'previous_participant_id', v_slot.participant_id,
      'tracking_code', v_fam.tracking_code,
      'previous_booking_status', v_reg.booking_status,
      'previous_payment_status', v_reg.payment_status,
      'related_payment_ids', v_pay_ids,
      'release_reason', v_clean_reason
    )
  );

  INSERT INTO public.audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, details
  ) VALUES (
    p_event_id, 'SUPER_ADMIN', v_actor_uuid, 'TICKET_RELEASED_BY_ADMIN',
    'ticket_inventory', v_slot.id, 'TICKET', v_slot.registration_id,
    ARRAY[v_slot.ticket_code],
    jsonb_build_object(
      'ticket_code', v_slot.ticket_code,
      'previous_status', v_slot.inventory_status,
      'new_status', 'AVAILABLE',
      'tracking_code', v_fam.tracking_code,
      'previous_registration_id', v_slot.registration_id,
      'previous_payment_status', v_reg.payment_status,
      'related_payment_ids', v_pay_ids,
      'reason', v_clean_reason,
      'actor_name', p_actor_name
    )
  );

  PERFORM public.dispatch_admin_notification(
    p_event_id,
    'TICKET_CANCELLED',
    'টিকিট রিলিজ করা হয়েছে (' || v_slot.ticket_code || ')',
    v_slot.ticket_code || ' পুনরায় AVAILABLE করা হয়েছে (' || p_actor_name || ' — ' || v_clean_reason || ')।',
    v_slot.ticket_code,
    v_slot.registration_id,
    CASE WHEN array_length(v_pay_ids, 1) > 0 THEN v_pay_ids[1] ELSE NULL END,
    '/admin/inventory?ticket=' || v_slot.ticket_code,
    'release:' || v_slot.ticket_code || ':' || extract(epoch from NOW())::TEXT,
    'BOTH'
  );

  RETURN jsonb_build_object(
    'released', TRUE,
    'ticket_code', v_slot.ticket_code,
    'previous_status', v_slot.inventory_status,
    'new_status', 'AVAILABLE',
    'tracking_code', v_fam.tracking_code,
    'preserved_payment_count', COALESCE(array_length(v_pay_ids, 1), 0)
  );
END;
$$;

-- 4. Upgrade admin_verify_payment_atomic so verifying payment on a RELEASED/CANCELLED booking flags reconciliation instead of silently selling tickets!
CREATE OR REPLACE FUNCTION public.admin_verify_payment_atomic(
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
  v_is_released_or_cancelled BOOLEAN := FALSE;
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
        AND (CASE WHEN method = 'BKASH_PRA' THEN 'BKASH' ELSE method END) = (CASE WHEN v_pay.method = 'BKASH_PRA' THEN 'BKASH' ELSE v_pay.method END)
        AND COALESCE(receiving_account_snapshot, '') = COALESCE(v_pay.receiving_account_snapshot, '')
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

  SELECT * INTO v_reg FROM registrations WHERE id = v_pay.registration_id FOR UPDATE;
  v_is_released_or_cancelled := FOUND AND (
    v_reg.booking_status IN ('CANCELLED', 'EXPIRED')
    OR v_reg.registration_status IN ('REJECTED', 'VOID')
  );

  UPDATE payments
  SET status = p_decision,
      verified_by_user_id = v_actor_uuid,
      verified_by_name = p_actor_name,
      verified_at = NOW(),
      rejection_reason = CASE WHEN p_decision = 'REJECTED' THEN p_reason ELSE NULL END,
      needs_reconciliation = CASE WHEN p_decision = 'VERIFIED' AND v_is_released_or_cancelled THEN TRUE ELSE COALESCE(needs_reconciliation, FALSE) END,
      reconciliation_note = CASE
        WHEN p_decision = 'VERIFIED' AND v_is_released_or_cancelled
          THEN 'রিলিজ/বাতিল বুকিংয়ে পেমেন্ট যাচাই হয়েছে — স্বয়ংক্রিয় টিকিট ইস্যু হয়নি; ম্যানুয়াল রিকনসিলিয়েশন প্রয়োজন।'
        ELSE COALESCE(reconciliation_note, '')
      END,
      updated_at = NOW()
  WHERE id = v_pay.id;

  INSERT INTO payment_verifications (
    event_id, payment_id, decision, reason, checklist_json, verified_by_user_id, verified_by_name
  ) VALUES (
    v_pay.event_id, v_pay.id, p_decision, NULLIF(trim(COALESCE(p_reason, '')), ''),
    COALESCE(p_checklist, '{}'::jsonb), v_actor_uuid, p_actor_name
  );

  v_reg := internal_recalc_registration_totals(v_pay.registration_id);

  -- NEVER silently issue/sell a ticket if the booking was released or cancelled!
  IF p_decision = 'VERIFIED' AND NOT v_is_released_or_cancelled
     AND (v_reg.registration_status = 'CONFIRMED' OR v_reg.payment_status IN ('PAID', 'FREE')) THEN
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
    v_pay.event_id, p_actor_type, p_actor_id,
    CASE WHEN p_decision = 'VERIFIED' AND v_is_released_or_cancelled THEN 'PAYMENT_VERIFIED_RECONCILIATION_REQUIRED' ELSE 'PAYMENT_' || p_decision END,
    'payments', v_pay.id,
    'FINANCE', v_pay.registration_id, v_ticket_codes,
    jsonb_build_object('status', v_pay.status),
    jsonb_build_object('status', p_decision, 'needs_reconciliation', (p_decision = 'VERIFIED' AND v_is_released_or_cancelled), 'reason', NULLIF(p_reason, ''), 'checklist', p_checklist),
    jsonb_build_object('trx_id', v_pay.trx_id, 'amount', v_pay.amount, 'decision', p_decision, 'reason', NULLIF(p_reason, ''), 'actor_name', p_actor_name)
  );

  IF p_decision = 'VERIFIED' AND v_is_released_or_cancelled THEN
    PERFORM public.dispatch_admin_notification(
      v_pay.event_id,
      'PAYMENT_APPROVED',
      'রিলিজ হওয়া বুকিংয়ে পেমেন্ট ভেরিফাই — রিকনসিলিয়েশন প্রয়োজন',
      '৳' || v_pay.amount::TEXT || ' পেমেন্ট ভেরিফাই হয়েছে, তবে টিকিট রিলিজ থাকায় নতুন টিকিট ইস্যু হয়নি।',
      NULL, v_pay.registration_id, v_pay.id,
      '/admin/finance?tab=verify', 'pay-recon:' || v_pay.id::TEXT, 'BOTH'
    );
  END IF;

  RETURN v_pay.id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_release_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_release_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;
