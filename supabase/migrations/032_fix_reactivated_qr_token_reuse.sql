-- ============================================================================
-- Migration 032: Fix Reactivated / Reused Ticket Registration Failures
-- Fixes root causes of 500 error when registering a reactivated or Paperbook/Booth ticket:
--   1. Align tickets_channel_check to allow 'ONLINE', 'COMMITTEE_BOOTH', 'PAPERBOOK'
--      (Migration 026 updated registrations & ticket_inventory, but omitted tickets).
--   2. Retire stale REVOKED/orphaned qr_tokens.token_hash -> 'RETIRED:<id>' & clear
--      revoked tickets.public_ticket_code / unlinked participants.ticket_code so
--      unique constraint qr_tokens_token_hash_key never collides on re-assignment.
--   3. Update reserve_or_assign_unified_tickets() to retire any stale qr_tokens row
--      holding v_qr_hash for a previous participant before inserting new qr_tokens.
--   4. Update admin_reactivate_ticket_slot() to retire lingering qr_tokens/tickets
--      on the previous cancelled participant during reactivation.
--   5. Fix rpc_register_committee_or_paperbook() cash_ledger INSERT to use actual
--      schema columns (collector_name_bn, created_by_user_id, created_by_name).
-- ============================================================================

-- 1. Align tickets.channel CHECK constraint with Unified Master System channels
ALTER TABLE public.tickets
  DROP CONSTRAINT IF EXISTS tickets_channel_check;

ALTER TABLE public.tickets
  ADD CONSTRAINT tickets_channel_check
    CHECK (
      channel IN (
        'ONLINE',
        'COMMITTEE_BOOTH',
        'PAPERBOOK',
        'ONLINE_SELF',
        'BOOTH_DIGITAL',
        'WALK_IN',
        'OFFLINE_BOOK',
        'OFFLINE_PREPRINTED'
      )
    );

-- 2. Repair existing stale/revoked qr_tokens, tickets & unlinked participants
--    (e.g. Ticket 001 previously cancelled before token_hash retirement was added)
UPDATE public.qr_tokens qt
SET status = 'REVOKED',
    revoked_at = COALESCE(qt.revoked_at, NOW()),
    token_hash = 'RETIRED:' || qt.id::TEXT,
    token_value = NULL
WHERE qt.token_hash NOT LIKE 'RETIRED:%'
  AND (
    qt.status = 'REVOKED'
    OR NOT EXISTS (
      SELECT 1
      FROM public.ticket_inventory ti
      WHERE ti.participant_id = qt.participant_id
        AND ti.inventory_status IN ('RESERVED', 'SOLD')
    )
  );

UPDATE public.tickets t
SET public_ticket_code = NULL
WHERE t.status = 'REVOKED'
  AND t.public_ticket_code IS NOT NULL;

UPDATE public.participants p
SET legacy_ticket_serial = COALESCE(p.legacy_ticket_serial, p.ticket_serial),
    ticket_code = NULL
WHERE p.ticket_code IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.ticket_inventory ti
    WHERE ti.participant_id = p.id
      AND ti.inventory_status IN ('RESERVED', 'SOLD')
  );

-- 3. Update reserve_or_assign_unified_tickets to safely retire prior qr_tokens on reuse
CREATE OR REPLACE FUNCTION public.reserve_or_assign_unified_tickets(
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
        RAISE EXCEPTION 'TICKET_UNAVAILABLE: %', LPAD(p_preferred_seqs[v_idx]::TEXT, 3, '0');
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
          ticket_code = LPAD(v_slot.ticket_seq::TEXT, 3, '0'),
          ticket_number = LPAD(v_slot.ticket_seq::TEXT, 3, '0')
      WHERE id = v_pid;

      INSERT INTO tickets (event_id, participant_id, ticket_serial, channel, status, public_ticket_code)
      VALUES (p_event_id, v_pid, v_slot.ticket_seq, p_channel, 'ACTIVE', LPAD(v_slot.ticket_seq::TEXT, 3, '0'))
      ON CONFLICT (participant_id) DO UPDATE SET
        ticket_serial = EXCLUDED.ticket_serial,
        channel = EXCLUDED.channel,
        status = 'ACTIVE',
        public_ticket_code = EXCLUDED.public_ticket_code,
        revoked_reason = NULL,
        revoked_at = NULL
      RETURNING id INTO v_ticket_row_id;

      -- Retire any older participant's qr_tokens row still holding this slot's token_hash
      UPDATE qr_tokens
      SET token_hash = 'RETIRED:' || id::TEXT,
          token_value = NULL,
          status = 'REVOKED',
          revoked_at = COALESCE(revoked_at, NOW())
      WHERE token_hash = v_qr_hash
        AND participant_id <> v_pid;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET
        ticket_id = EXCLUDED.ticket_id,
        token_hash = EXCLUDED.token_hash,
        token_value = EXCLUDED.token_value,
        status = 'ACTIVE',
        revoked_at = NULL;

      INSERT INTO ticket_lifecycle_logs (
        event_id, ticket_id, ticket_code, previous_status, new_status,
        actor_type, actor_name, reason, metadata
      ) VALUES (
        p_event_id, v_slot.id, LPAD(v_slot.ticket_seq::TEXT, 3, '0'), 'AVAILABLE', p_target_status,
        p_actor_type, p_actor_name,
        CASE WHEN p_target_status = 'SOLD' THEN 'DIRECT_SALE_ASSIGNMENT' ELSE 'RESERVATION_CREATED' END,
        jsonb_build_object('channel', p_channel, 'registration_id', p_registration_id, 'participant_id', v_pid)
      );

      ticket_id := v_slot.id;
      ticket_seq := v_slot.ticket_seq;
      ticket_code := LPAD(v_slot.ticket_seq::TEXT, 3, '0');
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
          ticket_code = LPAD(v_slot.ticket_seq::TEXT, 3, '0'),
          ticket_number = LPAD(v_slot.ticket_seq::TEXT, 3, '0')
      WHERE id = v_pid;

      INSERT INTO tickets (event_id, participant_id, ticket_serial, channel, status, public_ticket_code)
      VALUES (p_event_id, v_pid, v_slot.ticket_seq, p_channel, 'ACTIVE', LPAD(v_slot.ticket_seq::TEXT, 3, '0'))
      ON CONFLICT (participant_id) DO UPDATE SET
        ticket_serial = EXCLUDED.ticket_serial,
        channel = EXCLUDED.channel,
        status = 'ACTIVE',
        public_ticket_code = EXCLUDED.public_ticket_code,
        revoked_reason = NULL,
        revoked_at = NULL
      RETURNING id INTO v_ticket_row_id;

      -- Retire any older participant's qr_tokens row still holding this slot's token_hash
      UPDATE qr_tokens
      SET token_hash = 'RETIRED:' || id::TEXT,
          token_value = NULL,
          status = 'REVOKED',
          revoked_at = COALESCE(revoked_at, NOW())
      WHERE token_hash = v_qr_hash
        AND participant_id <> v_pid;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET
        ticket_id = EXCLUDED.ticket_id,
        token_hash = EXCLUDED.token_hash,
        token_value = EXCLUDED.token_value,
        status = 'ACTIVE',
        revoked_at = NULL;

      INSERT INTO ticket_lifecycle_logs (
        event_id, ticket_id, ticket_code, previous_status, new_status,
        actor_type, actor_name, reason, metadata
      ) VALUES (
        p_event_id, v_slot.id, LPAD(v_slot.ticket_seq::TEXT, 3, '0'), 'AVAILABLE', p_target_status,
        p_actor_type, p_actor_name,
        CASE WHEN p_target_status = 'SOLD' THEN 'DIRECT_SALE_ASSIGNMENT' ELSE 'RESERVATION_CREATED' END,
        jsonb_build_object('channel', p_channel, 'registration_id', p_registration_id, 'participant_id', v_pid)
      );

      ticket_id := v_slot.id;
      ticket_seq := v_slot.ticket_seq;
      ticket_code := LPAD(v_slot.ticket_seq::TEXT, 3, '0');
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

REVOKE ALL ON FUNCTION public.reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) TO service_role;

-- 4. Update admin_reactivate_ticket_slot to also retire old qr_tokens/tickets cleanly
CREATE OR REPLACE FUNCTION public.admin_reactivate_ticket_slot(
  p_event_id UUID,
  p_ticket_code TEXT,
  p_reason TEXT,
  p_actor_id TEXT,
  p_actor_role TEXT,
  p_actor_name TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := LPAD(REGEXP_REPLACE(TRIM(COALESCE(p_ticket_code, '')), '^SSDUP-0*', ''), 3, '0');
  v_clean_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  v_actor_uuid UUID := NULL;
  v_actor_role TEXT := UPPER(TRIM(COALESCE(p_actor_role, '')));
  v_db_user public.users%ROWTYPE;
  v_slot public.ticket_inventory%ROWTYPE;
  v_reg public.registrations%ROWTYPE;
  v_tracking_code TEXT := NULL;
  v_pay_ids UUID[] := ARRAY[]::UUID[];
  v_conflict_count INTEGER := 0;
  v_existing_idem RECORD;
BEGIN
  IF v_clean_code !~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$' THEN
    RAISE EXCEPTION 'INVALID_TICKET_NUMBER';
  END IF;

  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'REACTIVATION_REASON_REQUIRED';
  END IF;

  BEGIN
    v_actor_uuid := NULLIF(TRIM(p_actor_id), '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  IF v_actor_uuid IS NOT NULL THEN
    SELECT * INTO v_db_user FROM public.users WHERE id = v_actor_uuid;
    IF FOUND THEN
      v_actor_role := v_db_user.role_code;
      IF NOT v_db_user.is_active THEN
        RAISE EXCEPTION 'FORBIDDEN_TICKET_REACTIVATE';
      END IF;
    END IF;
  END IF;

  IF v_actor_role = 'HISHAB' THEN
    RAISE EXCEPTION 'HISHAB_FORBIDDEN_REACTIVATE';
  END IF;

  IF v_actor_role <> 'SUPER_ADMIN' THEN
    IF v_actor_uuid IS NULL OR NOT public.assert_user_has_permission(v_actor_uuid, 'TICKET_REACTIVATE') THEN
      RAISE EXCEPTION 'FORBIDDEN_TICKET_REACTIVATE';
    END IF;
  END IF;

  IF v_idem IS NOT NULL THEN
    SELECT l.id, l.ticket_id, l.ticket_code, l.previous_status, l.new_status, l.created_at
    INTO v_existing_idem
    FROM public.ticket_lifecycle_logs l
    WHERE l.event_id = p_event_id
      AND l.ticket_code = v_clean_code
      AND l.idempotency_key = v_idem
      AND COALESCE(l.metadata->>'action_type', '') = 'TICKET_REACTIVATED'
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'reactivated', TRUE,
        'idempotent_replay', TRUE,
        'ticket_uuid', v_existing_idem.ticket_id,
        'ticket_number', v_existing_idem.ticket_code,
        'ticket_code', v_existing_idem.ticket_code,
        'previous_status', v_existing_idem.previous_status,
        'new_status', v_existing_idem.new_status,
        'reactivated_at', v_existing_idem.created_at
      );
    END IF;
  END IF;

  SELECT * INTO v_slot
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND ticket_code = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TICKET_NOT_FOUND';
  END IF;

  IF v_slot.inventory_status = 'AVAILABLE' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_AVAILABLE';
  END IF;

  IF v_slot.inventory_status = 'SOLD' THEN
    RAISE EXCEPTION 'TICKET_SOLD_CANNOT_REACTIVATE';
  END IF;

  IF v_slot.inventory_status <> 'CANCELLED' THEN
    RAISE EXCEPTION 'TICKET_NOT_CANCELLED';
  END IF;

  SELECT COUNT(*) INTO v_conflict_count
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND id <> v_slot.id
    AND (ticket_code = v_slot.ticket_code OR ticket_seq = v_slot.ticket_seq);

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'INVENTORY_SLOT_CONFLICT';
  END IF;

  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg
    FROM public.registrations
    WHERE id = v_slot.registration_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_reg.registration_status NOT IN ('REJECTED', 'VOID') THEN
        RAISE EXCEPTION 'ACTIVE_REGISTRATION_CONFLICT';
      END IF;

      SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[])
      INTO v_pay_ids
      FROM public.payments
      WHERE registration_id = v_reg.id;

      IF COALESCE(v_reg.paid_amount, 0) > 0
         OR v_reg.payment_status IN ('PAID', 'PARTIAL', 'REFUND_PENDING')
         OR EXISTS (
           SELECT 1 FROM public.payments pm
           WHERE pm.registration_id = v_reg.id
             AND (
               pm.status IN ('VERIFIED', 'PENDING_VERIFICATION', 'REFUNDED')
               OR COALESCE(pm.needs_reconciliation, FALSE) = TRUE
             )
         ) THEN
        RAISE EXCEPTION 'PAYMENT_RECONCILIATION_REQUIRED';
      END IF;

      SELECT tracking_code INTO v_tracking_code
      FROM public.families
      WHERE id = v_reg.family_id
      LIMIT 1;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.participants p
    JOIN public.registrations r ON r.id = p.registration_id
    WHERE p.event_id = p_event_id
      AND p.ticket_code = v_slot.ticket_code
      AND (
        r.registration_status NOT IN ('REJECTED', 'VOID')
        OR COALESCE(r.paid_amount, 0) > 0
        OR r.payment_status IN ('PAID', 'PARTIAL', 'REFUND_PENDING')
      )
  ) THEN
    RAISE EXCEPTION 'ACTIVE_REGISTRATION_CONFLICT';
  END IF;

  IF v_slot.participant_id IS NOT NULL THEN
    UPDATE public.participants
    SET ticket_code = NULL,
        legacy_ticket_serial = COALESCE(legacy_ticket_serial, ticket_serial)
    WHERE id = v_slot.participant_id;

    UPDATE public.tickets
    SET status = 'REVOKED',
        public_ticket_code = NULL,
        revoked_reason = COALESCE(revoked_reason, 'TICKET_REACTIVATED: ' || v_clean_reason),
        revoked_at = COALESCE(revoked_at, NOW())
    WHERE participant_id = v_slot.participant_id;

    UPDATE public.qr_tokens
    SET status = 'REVOKED',
        token_hash = CASE
          WHEN token_hash LIKE 'RETIRED:%' THEN token_hash
          ELSE 'RETIRED:' || id::TEXT
        END,
        token_value = NULL,
        revoked_at = COALESCE(revoked_at, NOW())
    WHERE participant_id = v_slot.participant_id;
  END IF;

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

  INSERT INTO public.ticket_lifecycle_logs (
    event_id, ticket_id, ticket_code, previous_status, new_status,
    actor_type, actor_id, actor_name, reason, idempotency_key, metadata
  ) VALUES (
    p_event_id, v_slot.id, v_slot.ticket_code, 'CANCELLED', 'AVAILABLE',
    v_actor_role, p_actor_id, p_actor_name, 'TICKET_REACTIVATED: ' || v_clean_reason, v_idem,
    jsonb_build_object(
      'action_type', 'TICKET_REACTIVATED',
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'reason', v_clean_reason,
      'previous_registration_id', v_slot.registration_id,
      'previous_participant_id', v_slot.participant_id,
      'previous_cancel_reason', v_slot.cancel_reason,
      'tracking_code', v_tracking_code,
      'related_payment_ids', v_pay_ids
    )
  );

  INSERT INTO public.audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, details
  ) VALUES (
    p_event_id, v_actor_role, v_actor_uuid, 'TICKET_REACTIVATED',
    'ticket_inventory', v_slot.id, 'TICKET', v_slot.registration_id,
    ARRAY[v_slot.ticket_code],
    jsonb_build_object(
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'ticket_code', v_slot.ticket_code,
      'previous_status', 'CANCELLED',
      'new_status', 'AVAILABLE',
      'action_type', 'TICKET_REACTIVATED',
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'actor_name', p_actor_name,
      'reason', v_clean_reason,
      'tracking_code', v_tracking_code,
      'previous_registration_id', v_slot.registration_id,
      'related_payment_ids', v_pay_ids
    )
  );

  PERFORM public.dispatch_admin_notification(
    p_event_id,
    'TICKET_REACTIVATED',
    'টিকিট পুনরায় সক্রিয় হয়েছে (' || v_slot.ticket_code || ')',
    'বাতিল থাকা টিকিট ' || v_slot.ticket_code || ' পুনরায় AVAILABLE করা হয়েছে (' || p_actor_name || ' — ' || v_clean_reason || ')।',
    v_slot.ticket_code,
    v_slot.registration_id,
    CASE WHEN array_length(v_pay_ids, 1) > 0 THEN v_pay_ids[1] ELSE NULL END,
    '/admin/inventory?ticket=' || v_slot.ticket_code,
    'reactivate:' || v_slot.ticket_code || ':' || extract(epoch from NOW())::TEXT,
    'BOTH'
  );

  RETURN jsonb_build_object(
    'reactivated', TRUE,
    'idempotent_replay', FALSE,
    'ticket_uuid', v_slot.id,
    'ticket_number', v_slot.ticket_code,
    'ticket_code', v_slot.ticket_code,
    'previous_status', 'CANCELLED',
    'new_status', 'AVAILABLE',
    'tracking_code', v_tracking_code,
    'preserved_payment_count', COALESCE(array_length(v_pay_ids, 1), 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reactivate_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reactivate_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- 5. Fix cash_ledger INSERT column names inside rpc_register_committee_or_paperbook
CREATE OR REPLACE FUNCTION public.rpc_register_committee_or_paperbook(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_client_request_id TEXT;
  v_existing_reg registrations%ROWTYPE;
  v_actor_id UUID := NULLIF(TRIM(p_payload->>'actor_id'), '')::UUID;
  v_actor_role TEXT := COALESCE(NULLIF(TRIM(p_payload->>'actor_role'), ''), 'COMMITTEE');
  v_actor_name TEXT := COALESCE(NULLIF(TRIM(p_payload->>'actor_name'), ''), 'System');
  v_channel TEXT := COALESCE(NULLIF(TRIM(p_payload->>'channel'), ''), 'COMMITTEE_BOOTH');
  v_building_id UUID := NULLIF(TRIM(p_payload->>'building_id'), '')::UUID;
  v_custom_building TEXT := COALESCE(NULLIF(TRIM(p_payload->>'custom_building_name'), ''), '');
  v_member JSONB;
  v_fee_row fee_structures%ROWTYPE;
  v_total_amount INTEGER := 0;
  v_member_count INTEGER := 0;
  v_family_id UUID;
  v_registration_id UUID;
  v_tracking_code TEXT;
  v_participant_id UUID;
  v_participant_ids UUID[] := ARRAY[]::UUID[];
  v_pref_seqs INTEGER[] := NULL;
  v_ttl_minutes INTEGER := 2880;
  v_deadline TIMESTAMPTZ := NULL;
  v_payment_method TEXT;
  v_norm_method TEXT;
  v_pm_row payment_methods%ROWTYPE;
  v_pay_amount INTEGER := 0;
  v_trx_id TEXT;
  v_sender_phone TEXT;
  v_payment_date DATE;
  v_payment_ref TEXT;
  v_notes TEXT;
  v_is_cash_auto_verify BOOLEAN := FALSE;
  v_reg_status TEXT := 'PENDING';
  v_booking_status TEXT := 'BOOKED';
  v_pay_status TEXT := 'UNPAID';
  v_paid_amount INTEGER := 0;
  v_target_inv_status TEXT := 'RESERVED';
  v_pay_row_status TEXT := 'PENDING_VERIFICATION';
  v_payment_id UUID := NULL;
  v_first_ticket_code TEXT := NULL;
  v_idx INTEGER := 0;
  v_photo_url TEXT;
BEGIN
  SELECT * INTO v_event FROM events WHERE is_active = TRUE LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  v_client_request_id := NULLIF(TRIM(p_payload->>'client_request_id'), '');
  IF v_client_request_id IS NOT NULL THEN
    SELECT * INTO v_existing_reg FROM registrations WHERE client_request_id = v_client_request_id LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('idempotent_replay', TRUE, 'registration_id', v_existing_reg.id);
    END IF;
  END IF;

  IF p_payload ? 'preferred_ticket_seqs' AND jsonb_typeof(p_payload->'preferred_ticket_seqs') = 'array'
     AND jsonb_array_length(p_payload->'preferred_ticket_seqs') > 0 THEN
    SELECT ARRAY(SELECT (val)::INTEGER FROM jsonb_array_elements_text(p_payload->'preferred_ticket_seqs') AS val)
    INTO v_pref_seqs;
  END IF;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    SELECT * INTO v_fee_row FROM fee_structures
    WHERE event_id = v_event.id AND code = (v_member->>'age_category_code') AND is_active = TRUE LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVALID_AGE_CATEGORY: %', COALESCE(v_member->>'age_category_code', '');
    END IF;
    v_total_amount := v_total_amount + v_fee_row.fee_amount;
    v_member_count := v_member_count + 1;
  END LOOP;

  SELECT COALESCE(reservation_ttl_minutes, 2880) INTO v_ttl_minutes
  FROM event_settings WHERE event_id = v_event.id LIMIT 1;

  v_payment_method := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'method'), ''), 'CASH');
  v_norm_method := CASE WHEN v_payment_method = 'BKASH_PRA' THEN 'BKASH' ELSE v_payment_method END;
  v_pay_amount := GREATEST(COALESCE((p_payload->'payment'->>'amount')::INTEGER, 0), 0);
  v_trx_id := NULLIF(TRIM(p_payload->'payment'->>'trx_id'), '');
  v_sender_phone := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'sender_phone'), ''), '');
  v_payment_date := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'payment_date'), '')::DATE, CURRENT_DATE);
  v_payment_ref := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'payment_reference'), ''), '');
  v_notes := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'notes'), ''), '');

  IF v_total_amount > 0 AND v_pay_amount > 0 THEN
    SELECT * INTO v_pm_row FROM payment_methods WHERE event_id = v_event.id AND code = v_norm_method LIMIT 1;
    IF FOUND AND NOT v_pm_row.is_active THEN
      RAISE EXCEPTION 'PAYMENT_METHOD_INACTIVE: %', v_norm_method;
    END IF;
  END IF;

  IF v_total_amount > 0 AND v_pay_amount > 0 AND v_norm_method IN ('BKASH', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_event.id
        AND (CASE WHEN method = 'BKASH_PRA' THEN 'BKASH' ELSE method END) = v_norm_method
        AND COALESCE(receiving_account_snapshot, '') = COALESCE(v_pm_row.receiving_account_number, '')
        AND lower(trx_id) = lower(v_trx_id)
        AND status NOT IN ('VOID', 'REJECTED')
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
  END IF;

  v_is_cash_auto_verify := (
    v_norm_method IN ('CASH', 'SPONSORED')
    AND v_actor_role IN ('HISHAB', 'SUPER_ADMIN')
  );

  IF v_total_amount = 0 THEN
    v_reg_status := 'CONFIRMED';
    v_booking_status := 'CONFIRMED';
    v_pay_status := 'FREE';
    v_target_inv_status := 'SOLD';
    v_paid_amount := 0;
    v_deadline := NULL;
  ELSIF v_pay_amount <= 0 THEN
    v_reg_status := 'PENDING';
    v_booking_status := 'BOOKED';
    v_pay_status := 'UNPAID';
    v_target_inv_status := 'RESERVED';
    v_paid_amount := 0;
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  ELSIF v_is_cash_auto_verify THEN
    v_pay_row_status := 'VERIFIED';
    v_paid_amount := v_pay_amount;
    IF v_paid_amount >= v_total_amount THEN
      v_reg_status := 'CONFIRMED';
      v_booking_status := 'CONFIRMED';
      v_pay_status := 'PAID';
      v_target_inv_status := 'SOLD';
      v_deadline := NULL;
    ELSE
      v_reg_status := 'PENDING';
      v_booking_status := 'PENDING_VERIFICATION';
      v_pay_status := 'PARTIAL';
      v_target_inv_status := 'RESERVED';
      v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
    END IF;
  ELSE
    v_pay_row_status := 'PENDING_VERIFICATION';
    v_reg_status := 'PENDING';
    v_booking_status := 'PENDING_VERIFICATION';
    v_pay_status := 'PENDING_VERIFICATION';
    v_target_inv_status := 'RESERVED';
    v_paid_amount := 0;
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  END IF;

  LOOP
    v_tracking_code := 'ANV27-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM families WHERE tracking_code = v_tracking_code);
  END LOOP;

  INSERT INTO families (
    event_id, tracking_code, primary_phone, primary_address,
    building_id, custom_building_name, total_members, total_fee
  ) VALUES (
    v_event.id, v_tracking_code, TRIM(p_payload->'members'->0->>'phone'), TRIM(p_payload->'members'->0->>'address'),
    v_building_id, v_custom_building, v_member_count, v_total_amount
  )
  RETURNING id INTO v_family_id;

  INSERT INTO registrations (
    event_id, family_id, channel, registration_status, booking_status,
    payment_status, payment_deadline_at, total_amount, paid_amount, due_amount,
    client_request_id, created_by_user_id, created_by_name
  ) VALUES (
    v_event.id, v_family_id, v_channel, v_reg_status, v_booking_status,
    v_pay_status, v_deadline, v_total_amount, v_paid_amount, GREATEST(0, v_total_amount - v_paid_amount),
    v_client_request_id, v_actor_id, v_actor_name
  )
  RETURNING id INTO v_registration_id;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    v_idx := v_idx + 1;
    SELECT * INTO v_fee_row FROM fee_structures
    WHERE event_id = v_event.id AND code = (v_member->>'age_category_code') AND is_active = TRUE LIMIT 1;
    v_photo_url := NULLIF(TRIM(v_member->>'photo_url'), '');

    INSERT INTO participants (
      event_id, family_id, registration_id, member_order,
      name, age, age_category_code, age_category_label_bn, fee_snapshot,
      food_preference, phone, address, tshirt_size, special_needs, remarks,
      photo_url, photo_status, photo_submitted_at
    ) VALUES (
      v_event.id, v_family_id, v_registration_id, v_idx,
      TRIM(v_member->>'name'),
      NULLIF(TRIM(v_member->>'age'), '')::INTEGER,
      v_fee_row.code, v_fee_row.label_bn, v_fee_row.fee_amount,
      v_member->>'food_preference',
      TRIM(v_member->>'phone'), TRIM(v_member->>'address'),
      COALESCE(NULLIF(TRIM(v_member->>'tshirt_size'), ''), 'NONE'),
      NULLIF(TRIM(v_member->>'special_needs'), ''),
      NULLIF(TRIM(v_member->>'remarks'), ''),
      v_photo_url,
      CASE WHEN v_photo_url IS NOT NULL THEN 'PENDING' ELSE 'NONE' END,
      CASE WHEN v_photo_url IS NOT NULL THEN NOW() ELSE NULL END
    )
    RETURNING id INTO v_participant_id;
    v_participant_ids := array_append(v_participant_ids, v_participant_id);
  END LOOP;

  PERFORM public.reserve_or_assign_unified_tickets(
    v_event.id, v_registration_id, v_participant_ids,
    v_channel, v_target_inv_status, v_pref_seqs,
    v_actor_role, v_actor_name
  );

  SELECT p.ticket_code INTO v_first_ticket_code
  FROM participants p WHERE p.registration_id = v_registration_id ORDER BY p.member_order ASC LIMIT 1;

  IF v_total_amount > 0 AND v_pay_amount > 0 THEN
    INSERT INTO payments (
      event_id, registration_id, family_id, method, amount, sender_phone,
      trx_id, payment_date, payment_reference, notes, status,
      verified_by_user_id, verified_by_name, verified_at,
      submitted_by_name, created_by_user_id,
      payment_method_id, receiving_account_snapshot, receiving_holder_snapshot
    ) VALUES (
      v_event.id, v_registration_id, v_family_id, v_norm_method, v_pay_amount, v_sender_phone,
      UPPER(COALESCE(v_trx_id, '')), v_payment_date, v_payment_ref, v_notes, v_pay_row_status,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN v_actor_id ELSE NULL END,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN v_actor_name ELSE NULL END,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN NOW() ELSE NULL END,
      v_actor_name, v_actor_id,
      v_pm_row.id, COALESCE(v_pm_row.receiving_account_number, ''), COALESCE(v_pm_row.account_holder_name, '')
    )
    RETURNING id INTO v_payment_id;

    IF v_norm_method = 'CASH' THEN
      INSERT INTO cash_ledger (
        event_id, entry_type, payment_id, collector_user_id, collector_name_bn,
        amount, created_by_user_id, created_by_name, notes
      ) VALUES (
        v_event.id, 'COLLECTION', v_payment_id,
        COALESCE(v_actor_id::TEXT, 'SYSTEM'), v_actor_name,
        v_pay_amount, v_actor_id::TEXT, v_actor_name,
        'Auto cash collection (' || v_channel || ') — ' || COALESCE(v_first_ticket_code, v_tracking_code)
      );
    END IF;

    IF v_pay_row_status = 'PENDING_VERIFICATION' THEN
      PERFORM public.dispatch_admin_notification(
        v_event.id,
        'PAYMENT_VERIFICATION_PENDING',
        'পেমেন্ট অনুমোদনের অপেক্ষায়',
        COALESCE(v_first_ticket_code, v_tracking_code) || ' (' || v_channel || ') এর ৳' || v_pay_amount::TEXT || ' পেমেন্ট হিসাব অনুমোদনের অপেক্ষায়।',
        v_first_ticket_code, v_registration_id, v_payment_id,
        '/admin/finance?tab=verify', 'pay-pending:' || v_payment_id::TEXT, 'FINANCE'
      );
    END IF;
  END IF;

  PERFORM public.dispatch_admin_notification(
    v_event.id,
    CASE WHEN v_channel IN ('PAPERBOOK', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED') THEN 'PAPERBOOK_SALE_CREATED' ELSE 'BOOTH_BOOKING_CREATED' END,
    CASE WHEN v_channel IN ('PAPERBOOK', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED') THEN 'নতুন পেপারবুক বিক্রয়' ELSE 'নতুন কমিটি বুথ নিবন্ধন' END,
    COALESCE(v_first_ticket_code, v_tracking_code) || ' (' || v_member_count::TEXT || ' জন) — ' || v_actor_name || '।',
    v_first_ticket_code, v_registration_id, v_payment_id,
    '/admin/inventory?ticket=' || COALESCE(v_first_ticket_code, ''),
    'reg-admin:' || v_registration_id::TEXT, 'OPS'
  );

  INSERT INTO audit_logs (event_id, actor_type, actor_id, action, entity_type, entity_id, module, details)
  VALUES (
    v_event.id, v_actor_role, v_actor_id, 'ADMIN_REGISTRATION_CREATED', 'registrations', v_registration_id, 'TICKET',
    jsonb_build_object('channel', v_channel, 'tracking_code', v_tracking_code, 'booking_status', v_booking_status, 'ticket_code', v_first_ticket_code)
  );

  RETURN jsonb_build_object('idempotent_replay', FALSE, 'registration_id', v_registration_id, 'tracking_code', v_tracking_code);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_register_committee_or_paperbook(JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_register_committee_or_paperbook(JSONB) TO service_role;
