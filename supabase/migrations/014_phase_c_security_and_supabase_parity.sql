-- ============================================================================
-- Migration 014 (Phase C): Security Hardening & Full Supabase Service Parity
-- 1. Updates constraints for unified 500-ticket inventory (OFFLINE_PREPRINTED)
-- 2. Prevents ticket_serial unique collision on expired reservation reuse
-- 3. Hardens RLS across all financial/admin/PII tables & SECURITY DEFINER RPCs
-- 4. Provides Supabase-native unified register_family, lookup, public ticket,
--    and atomic admin verification/status RPCs
-- ============================================================================

-- 1. Channel constraint alignment for OFFLINE_PREPRINTED
ALTER TABLE registrations DROP CONSTRAINT IF EXISTS registrations_channel_check;
ALTER TABLE registrations ADD CONSTRAINT registrations_channel_check
  CHECK (channel IN ('ONLINE_SELF', 'BOOTH_DIGITAL', 'WALK_IN', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED'));

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_channel_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_channel_check
  CHECK (channel IN ('ONLINE_SELF', 'BOOTH_DIGITAL', 'WALK_IN', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED'));

-- 2. Drop unconditional UNIQUE(event_id, ticket_serial) on participants so
--    re-allocated expired reservations do not conflict with REJECTED rows;
--    active assignments remain strictly unique via idx_participants_event_ticket_code
--    and ticket_inventory(event_id, ticket_seq) / (event_id, participant_id).
ALTER TABLE participants DROP CONSTRAINT IF EXISTS participants_event_id_ticket_serial_key;

-- 3. Ensure RLS is enabled on all Phase 2/3/4/5 tables (no anon/public policies)
ALTER TABLE IF EXISTS roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS payment_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cash_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS ticket_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS transport_buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS bus_seat_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS event_checkins ENABLE ROW LEVEL SECURITY;

-- 4. Patch sweep_expired_ticket_reservations so expired participant rows clear
--    active ticket_code / ticket_serial cleanly while leaving audit trail
CREATE OR REPLACE FUNCTION sweep_expired_ticket_reservations(p_event_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_released INTEGER := 0;
BEGIN
  FOR v_rec IN
    SELECT id, ticket_code, ticket_seq, participant_id, registration_id
    FROM ticket_inventory
    WHERE event_id = p_event_id
      AND inventory_status = 'RESERVED'
      AND reserved_until IS NOT NULL
      AND reserved_until <= NOW()
    FOR UPDATE SKIP LOCKED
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
      SET legacy_ticket_serial = COALESCE(legacy_ticket_serial, v_rec.ticket_seq),
          ticket_code = NULL,
          ticket_serial = NULL,
          updated_at = NOW()
      WHERE id = v_rec.participant_id;

      UPDATE tickets
      SET status = 'REVOKED', revoked_reason = 'RESERVATION_EXPIRED', revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;

      UPDATE qr_tokens
      SET status = 'REVOKED', revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;
    END IF;

    INSERT INTO ticket_lifecycle_logs (
      event_id, ticket_id, ticket_code, previous_status, new_status,
      actor_type, actor_name, reason, metadata
    ) VALUES (
      p_event_id, v_rec.id, v_rec.ticket_code, 'RESERVED', 'AVAILABLE',
      'SYSTEM', 'sweep_expired_ticket_reservations', 'RESERVATION_EXPIRED',
      jsonb_build_object('previous_participant_id', v_rec.participant_id, 'previous_registration_id', v_rec.registration_id)
    );

    v_released := v_released + 1;
  END LOOP;

  UPDATE registrations r
  SET registration_status = 'REJECTED',
      void_reason = 'RESERVATION_EXPIRED',
      updated_at = NOW()
  WHERE r.event_id = p_event_id
    AND r.registration_status = 'PENDING'
    AND r.paid_amount = 0
    AND NOT EXISTS (
      SELECT 1 FROM ticket_inventory ti
      WHERE ti.registration_id = r.id
        AND ti.inventory_status IN ('RESERVED', 'SOLD')
    );

  RETURN v_released;
END;
$$;

-- 5. Unified Online Registration RPC (Phase A+B+C Parity: buildings, photos, atomic 500-pool reservation, QR tokens)
CREATE OR REPLACE FUNCTION register_family(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_client_request_id TEXT;
  v_existing_reg registrations%ROWTYPE;
  v_existing_family families%ROWTYPE;
  v_family_id UUID;
  v_registration_id UUID;
  v_tracking_code TEXT;
  v_member JSONB;
  v_fee_row fee_structures%ROWTYPE;
  v_total_amount INTEGER := 0;
  v_member_count INTEGER := 0;
  v_primary_phone TEXT;
  v_primary_address TEXT;
  v_building_id UUID;
  v_custom_building TEXT;
  v_payment_method TEXT;
  v_payment_amount INTEGER;
  v_trx_id TEXT;
  v_sender_phone TEXT;
  v_payment_status TEXT;
  v_reg_status TEXT := 'PENDING';
  v_target_inv_status TEXT := 'RESERVED';
  v_participant_id UUID;
  v_participant_ids UUID[] := ARRAY[]::UUID[];
  v_participants_out JSONB := '[]'::jsonb;
  v_idx INTEGER := 0;
  v_photo_url TEXT;
BEGIN
  SELECT * INTO v_event
  FROM events
  WHERE slug = COALESCE(p_payload->>'event_slug', 'ananda-bhromon-2027')
    AND is_active = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  IF NOT v_event.registration_open THEN
    RAISE EXCEPTION 'REGISTRATION_CLOSED';
  END IF;

  v_client_request_id := NULLIF(TRIM(p_payload->>'client_request_id'), '');
  IF v_client_request_id IS NOT NULL THEN
    SELECT * INTO v_existing_reg
    FROM registrations
    WHERE client_request_id = v_client_request_id
    LIMIT 1;

    IF FOUND THEN
      SELECT * INTO v_existing_family FROM families WHERE id = v_existing_reg.family_id;
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'age', p.age,
        'age_category_code', p.age_category_code,
        'age_category_label_bn', p.age_category_label_bn,
        'fee_snapshot', p.fee_snapshot,
        'food_preference', p.food_preference,
        'tshirt_size', p.tshirt_size,
        'ticket_serial', p.ticket_serial,
        'ticket_code', p.ticket_code,
        'ticket_inventory_status', ti.inventory_status,
        'reserved_until', ti.reserved_until,
        'qr_token', qt.token_value,
        'photo_url', p.photo_url,
        'photo_status', COALESCE(p.photo_status, 'NONE')
      ) ORDER BY p.member_order ASC), '[]'::jsonb)
      INTO v_participants_out
      FROM participants p
      LEFT JOIN ticket_inventory ti ON ti.participant_id = p.id
      LEFT JOIN qr_tokens qt ON qt.participant_id = p.id AND qt.status = 'ACTIVE'
      WHERE p.registration_id = v_existing_reg.id;

      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'tracking_code', v_existing_family.tracking_code,
        'family_id', v_existing_family.id,
        'registration_id', v_existing_reg.id,
        'registration_status', v_existing_reg.registration_status,
        'payment_status', v_existing_reg.payment_status,
        'total_amount', v_existing_reg.total_amount,
        'participants', v_participants_out
      );
    END IF;
  END IF;

  IF jsonb_typeof(p_payload->'members') <> 'array' OR jsonb_array_length(p_payload->'members') = 0 THEN
    RAISE EXCEPTION 'MEMBERS_REQUIRED';
  END IF;

  v_primary_phone := TRIM(p_payload->'members'->0->>'phone');
  v_primary_address := TRIM(p_payload->'members'->0->>'address');
  v_building_id := NULLIF(TRIM(p_payload->>'building_id'), '')::UUID;
  v_custom_building := COALESCE(NULLIF(TRIM(p_payload->>'custom_building_name'), ''), '');

  LOOP
    v_tracking_code := 'ANV27-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM families WHERE tracking_code = v_tracking_code);
  END LOOP;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    SELECT * INTO v_fee_row
    FROM fee_structures
    WHERE event_id = v_event.id
      AND code = (v_member->>'age_category_code')
      AND is_active = TRUE
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVALID_AGE_CATEGORY: %', COALESCE(v_member->>'age_category_code', '');
    END IF;

    v_total_amount := v_total_amount + v_fee_row.fee_amount;
    v_member_count := v_member_count + 1;
  END LOOP;

  v_payment_method := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'method'), ''), 'CASH');
  v_trx_id := NULLIF(TRIM(p_payload->'payment'->>'trx_id'), '');
  v_sender_phone := NULLIF(TRIM(p_payload->'payment'->>'sender_phone'), '');
  v_payment_amount := COALESCE((p_payload->'payment'->>'amount')::INTEGER, 0);

  IF v_total_amount = 0 THEN
    v_payment_status := 'FREE';
    v_reg_status := 'CONFIRMED';
    v_target_inv_status := 'SOLD';
  ELSIF v_payment_method IN ('BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_event.id AND lower(trx_id) = lower(v_trx_id) AND status <> 'VOID'
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
    v_payment_status := 'PENDING_VERIFICATION';
    v_reg_status := 'PENDING';
    v_target_inv_status := 'RESERVED';
  ELSE
    v_payment_status := 'UNPAID';
    v_reg_status := 'PENDING';
    v_target_inv_status := 'RESERVED';
  END IF;

  INSERT INTO families (
    event_id, tracking_code, primary_phone, primary_address,
    building_id, custom_building_name, total_members, total_fee
  )
  VALUES (
    v_event.id, v_tracking_code, v_primary_phone, v_primary_address,
    v_building_id, v_custom_building, v_member_count, v_total_amount
  )
  RETURNING id INTO v_family_id;

  INSERT INTO registrations (
    event_id, family_id, channel, registration_status, payment_status,
    total_amount, paid_amount, due_amount, client_request_id
  )
  VALUES (
    v_event.id, v_family_id, 'ONLINE_SELF', v_reg_status, v_payment_status,
    v_total_amount, 0, v_total_amount, v_client_request_id
  )
  RETURNING id INTO v_registration_id;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    v_idx := v_idx + 1;
    SELECT * INTO v_fee_row
    FROM fee_structures
    WHERE event_id = v_event.id
      AND code = (v_member->>'age_category_code')
      AND is_active = TRUE
    LIMIT 1;

    v_photo_url := NULLIF(TRIM(v_member->>'photo_url'), '');

    INSERT INTO participants (
      event_id, family_id, registration_id, member_order,
      name, age, age_category_code, age_category_label_bn, fee_snapshot,
      food_preference, phone, address, tshirt_size, special_needs, remarks,
      photo_url, photo_status, photo_submitted_at
    )
    VALUES (
      v_event.id, v_family_id, v_registration_id, v_idx,
      TRIM(v_member->>'name'),
      NULLIF(TRIM(v_member->>'age'), '')::INTEGER,
      v_fee_row.code,
      v_fee_row.label_bn,
      v_fee_row.fee_amount,
      v_member->>'food_preference',
      TRIM(v_member->>'phone'),
      TRIM(v_member->>'address'),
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

  -- Atomically reserve/assign from unified 500-ticket inventory
  PERFORM reserve_or_assign_unified_tickets(
    v_event.id,
    v_registration_id,
    v_participant_ids,
    'ONLINE_SELF',
    v_target_inv_status,
    NULL,
    'PUBLIC',
    v_primary_phone
  );

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'age', p.age,
    'age_category_code', p.age_category_code,
    'age_category_label_bn', p.age_category_label_bn,
    'fee_snapshot', p.fee_snapshot,
    'food_preference', p.food_preference,
    'tshirt_size', p.tshirt_size,
    'ticket_serial', p.ticket_serial,
    'ticket_code', p.ticket_code,
    'ticket_inventory_status', ti.inventory_status,
    'reserved_until', ti.reserved_until,
    'qr_token', qt.token_value,
    'photo_url', p.photo_url,
    'photo_status', COALESCE(p.photo_status, 'NONE')
  ) ORDER BY p.member_order ASC), '[]'::jsonb)
  INTO v_participants_out
  FROM participants p
  LEFT JOIN ticket_inventory ti ON ti.participant_id = p.id
  LEFT JOIN qr_tokens qt ON qt.participant_id = p.id AND qt.status = 'ACTIVE'
  WHERE p.registration_id = v_registration_id;

  IF v_total_amount > 0 AND v_payment_method IN ('BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL THEN
    INSERT INTO payments (
      event_id, registration_id, family_id, method, amount, sender_phone, trx_id, status
    )
    VALUES (
      v_event.id, v_registration_id, v_family_id, v_payment_method,
      GREATEST(v_payment_amount, 0), v_sender_phone, v_trx_id, 'PENDING_VERIFICATION'
    );
  END IF;

  INSERT INTO audit_logs (event_id, actor_type, action, entity_type, entity_id, details)
  VALUES (
    v_event.id, 'PUBLIC', 'ONLINE_REGISTRATION_CREATED', 'registrations', v_registration_id,
    jsonb_build_object('tracking_code', v_tracking_code, 'member_count', v_member_count, 'total_amount', v_total_amount)
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'tracking_code', v_tracking_code,
    'family_id', v_family_id,
    'registration_id', v_registration_id,
    'registration_status', v_reg_status,
    'payment_status', v_payment_status,
    'total_amount', v_total_amount,
    'participants', v_participants_out
  );
END;
$$;

-- 6. Updated Lookup RPC returning canonical ticket_code + ticket_inventory_status + masked approved photo
CREATE OR REPLACE FUNCTION lookup_registration_status(
  p_tracking_code TEXT,
  p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_family families%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_participants JSONB;
BEGIN
  SELECT * INTO v_family
  FROM families
  WHERE upper(tracking_code) = upper(TRIM(p_tracking_code))
    AND primary_phone = TRIM(p_phone)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_reg FROM registrations WHERE family_id = v_family.id ORDER BY created_at DESC LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'age_category_label_bn', p.age_category_label_bn,
    'fee_snapshot', p.fee_snapshot,
    'food_preference', p.food_preference,
    'tshirt_size', p.tshirt_size,
    'ticket_serial', p.ticket_serial,
    'ticket_code', p.ticket_code,
    'ticket_inventory_status', ti.inventory_status,
    'reserved_until', ti.reserved_until,
    'qr_token', CASE WHEN qt.status = 'ACTIVE' AND t.status = 'ACTIVE' THEN qt.token_value ELSE NULL END,
    'ticket_status', COALESCE(t.status, 'ACTIVE'),
    'photo_url', CASE WHEN p.photo_status = 'APPROVED' THEN p.photo_url ELSE NULL END,
    'photo_status', COALESCE(p.photo_status, 'NONE')
  ) ORDER BY p.member_order ASC), '[]'::jsonb)
  INTO v_participants
  FROM participants p
  LEFT JOIN ticket_inventory ti ON ti.participant_id = p.id
  LEFT JOIN tickets t ON t.participant_id = p.id
  LEFT JOIN qr_tokens qt ON qt.participant_id = p.id
  WHERE p.registration_id = v_reg.id;

  RETURN jsonb_build_object(
    'tracking_code', v_family.tracking_code,
    'channel', v_reg.channel,
    'total_members', v_family.total_members,
    'total_amount', v_reg.total_amount,
    'paid_amount', v_reg.paid_amount,
    'due_amount', v_reg.due_amount,
    'registration_status', v_reg.registration_status,
    'payment_status', v_reg.payment_status,
    'created_at', v_reg.created_at,
    'participants', v_participants
  );
END;
$$;

-- 7. Hardened Public Digital Ticket RPC (exposes NO internal paid/total financial totals or extra token values)
CREATE OR REPLACE FUNCTION get_public_ticket_by_token_hash(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr qr_tokens%ROWTYPE;
  v_ticket tickets%ROWTYPE;
  v_participant participants%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_family families%ROWTYPE;
  v_inv ticket_inventory%ROWTYPE;
BEGIN
  SELECT * INTO v_qr
  FROM qr_tokens
  WHERE token_hash = p_token_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID');
  END IF;

  SELECT * INTO v_ticket FROM tickets WHERE id = v_qr.ticket_id LIMIT 1;
  SELECT * INTO v_participant FROM participants WHERE id = v_qr.participant_id LIMIT 1;
  IF NOT FOUND OR v_ticket.id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID');
  END IF;

  SELECT * INTO v_reg FROM registrations WHERE id = v_participant.registration_id LIMIT 1;
  SELECT * INTO v_family FROM families WHERE id = v_participant.family_id LIMIT 1;
  SELECT * INTO v_inv FROM ticket_inventory WHERE participant_id = v_participant.id LIMIT 1;

  -- Sweep if reservation already expired
  IF v_inv.id IS NOT NULL AND v_inv.inventory_status = 'RESERVED' AND v_inv.reserved_until IS NOT NULL AND v_inv.reserved_until <= NOW() THEN
    PERFORM sweep_expired_ticket_reservations(v_reg.event_id);
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'REVOKED',
      'ticket_serial', v_inv.ticket_seq,
      'ticket_code', v_inv.ticket_code,
      'tracking_code', COALESCE(v_family.tracking_code, '')
    );
  END IF;

  IF v_qr.status = 'REVOKED'
     OR v_ticket.status = 'REVOKED'
     OR v_reg.id IS NULL
     OR v_reg.registration_status IN ('VOID', 'REJECTED') THEN
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'REVOKED',
      'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
      'ticket_code', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
      'tracking_code', COALESCE(v_family.tracking_code, '')
    );
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'status', 'ACTIVE',
    'participant_id', v_participant.id,
    'public_ticket_id', COALESCE(v_inv.ticket_code, v_ticket.public_ticket_code, v_family.tracking_code || '-' || LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
    'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
    'ticket_code', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
    'ticket_inventory_status', COALESCE(v_inv.inventory_status, CASE WHEN v_reg.payment_status IN ('PAID', 'FREE') THEN 'SOLD' ELSE 'RESERVED' END),
    'reserved_until', v_inv.reserved_until,
    'tracking_code', COALESCE(v_family.tracking_code, ''),
    'name', v_participant.name,
    'age_category_label_bn', v_participant.age_category_label_bn,
    'fee_snapshot', v_participant.fee_snapshot,
    'food_preference', v_participant.food_preference,
    'tshirt_size', v_participant.tshirt_size,
    'channel', v_reg.channel,
    'registration_status', v_reg.registration_status,
    'payment_status', v_reg.payment_status,
    'due_amount', v_reg.due_amount,
    'ticket_status', v_ticket.status,
    'photo_url', CASE WHEN v_participant.photo_status = 'APPROVED' THEN v_participant.photo_url ELSE NULL END,
    'photo_status', COALESCE(v_participant.photo_status, 'NONE'),
    'photo_rejection_reason', CASE WHEN v_participant.photo_status = 'REJECTED' THEN COALESCE(v_participant.photo_rejection_reason, '') ELSE '' END
  );
END;
$$;

-- 8. Admin RPC: Promote RESERVED -> SOLD (or safely re-allocate if expired and stock exists)
CREATE OR REPLACE FUNCTION admin_confirm_tickets_on_sale(
  p_registration_id UUID,
  p_actor_type TEXT,
  p_actor_id TEXT,
  p_actor_name TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg registrations%ROWTYPE;
  v_part RECORD;
  v_slot ticket_inventory%ROWTYPE;
  v_avail ticket_inventory%ROWTYPE;
BEGIN
  SELECT * INTO v_reg FROM registrations WHERE id = p_registration_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REGISTRATION_NOT_FOUND';
  END IF;

  PERFORM sweep_expired_ticket_reservations(v_reg.event_id);

  FOR v_part IN
    SELECT * FROM participants
    WHERE registration_id = v_reg.id
    ORDER BY member_order ASC
  LOOP
    SELECT * INTO v_slot FROM ticket_inventory WHERE participant_id = v_part.id FOR UPDATE;
    IF FOUND THEN
      IF v_slot.inventory_status = 'SOLD' THEN
        CONTINUE;
      END IF;
      IF v_slot.inventory_status = 'RESERVED' THEN
        UPDATE ticket_inventory
        SET inventory_status = 'SOLD',
            reserved_at = NULL,
            reserved_until = NULL,
            sold_at = NOW(),
            updated_at = NOW()
        WHERE id = v_slot.id;

        UPDATE tickets SET status = 'ACTIVE', revoked_reason = NULL, revoked_at = NULL WHERE participant_id = v_part.id;
        UPDATE qr_tokens SET status = 'ACTIVE', revoked_at = NULL WHERE participant_id = v_part.id;

        INSERT INTO ticket_lifecycle_logs (
          event_id, ticket_id, ticket_code, previous_status, new_status,
          actor_type, actor_id, actor_name, reason, metadata
        ) VALUES (
          v_reg.event_id, v_slot.id, v_slot.ticket_code, 'RESERVED', 'SOLD',
          p_actor_type, p_actor_id, p_actor_name, 'PAYMENT_VERIFIED',
          jsonb_build_object('registration_id', v_reg.id, 'participant_id', v_part.id)
        );
        CONTINUE;
      END IF;
    END IF;

    -- Reservation previously expired: safely acquire next available slot or abort with 409 sentinel
    SELECT * INTO v_avail
    FROM ticket_inventory
    WHERE event_id = v_reg.event_id AND inventory_status = 'AVAILABLE'
    ORDER BY ticket_seq ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVENTORY_EXHAUSTED_MANUAL_REFUND';
    END IF;

    UPDATE ticket_inventory
    SET inventory_status = 'SOLD',
        sales_channel = v_reg.channel,
        registration_id = v_reg.id,
        participant_id = v_part.id,
        reserved_at = NULL,
        reserved_until = NULL,
        sold_at = NOW(),
        updated_at = NOW()
    WHERE id = v_avail.id;

    UPDATE participants
    SET ticket_serial = v_avail.ticket_seq,
        ticket_code = v_avail.ticket_code,
        updated_at = NOW()
    WHERE id = v_part.id;

    UPDATE tickets
    SET ticket_serial = v_avail.ticket_seq,
        public_ticket_code = v_avail.ticket_code,
        status = 'ACTIVE',
        revoked_reason = NULL,
        revoked_at = NULL
    WHERE participant_id = v_part.id;

    UPDATE qr_tokens SET status = 'ACTIVE', revoked_at = NULL WHERE participant_id = v_part.id;

    INSERT INTO ticket_lifecycle_logs (
      event_id, ticket_id, ticket_code, previous_status, new_status,
      actor_type, actor_id, actor_name, reason, metadata
    ) VALUES (
      v_reg.event_id, v_avail.id, v_avail.ticket_code, 'AVAILABLE', 'SOLD',
      p_actor_type, p_actor_id, p_actor_name, 'RESERVATION_EXPIRED_REALLOCATED',
      jsonb_build_object('registration_id', v_reg.id, 'participant_id', v_part.id)
    );
  END LOOP;
END;
$$;

-- 9. Strict Function Execution Privileges (Least Privilege Principle)
REVOKE ALL ON FUNCTION allocate_next_serial(UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION seed_event_serials(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sweep_expired_ticket_reservations(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION admin_confirm_tickets_on_sale(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION sweep_expired_ticket_reservations(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION admin_confirm_tickets_on_sale(UUID, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION get_public_event_summary(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_event_summary(TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION register_family(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION register_family(JSONB) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION lookup_registration_status(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION lookup_registration_status(TEXT, TEXT) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION get_public_ticket_by_token_hash(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_ticket_by_token_hash(TEXT) TO anon, authenticated, service_role;
