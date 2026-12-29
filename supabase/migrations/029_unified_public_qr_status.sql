-- ============================================================================
-- Migration 029: Unified Live QR & Ticket Inventory Status Resolution
-- Fixes bug where valid AVAILABLE / BOOKED / PAYMENT_PENDING / CANCELLED /
-- EXPIRED QR tokens returned "অবৈধ বা মেয়াদোত্তীর্ণ টিকিট লিংক" (INVALID).
-- Guarantees:
--   1. Runs sweep_expired_ticket_reservations() before status lookup.
--   2. Resolves central ticket_inventory.qr_token_hash FIRST (pre-printed & active).
--   3. Returns exact canonical state (AVAILABLE, BOOKED, PAYMENT_PENDING, SOLD,
--      CANCELLED, EXPIRED, INVALID) without leaking PII on non-SOLD scans.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_public_ticket_by_token_hash(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event_id UUID;
  v_inv ticket_inventory%ROWTYPE;
  v_qr qr_tokens%ROWTYPE;
  v_ticket tickets%ROWTYPE;
  v_participant participants%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_family families%ROWTYPE;
  v_is_expired BOOLEAN := FALSE;
  v_canonical TEXT := 'INVALID';
  v_checked_in_at TIMESTAMPTZ := NULL;
BEGIN
  IF p_token_hash IS NULL OR LENGTH(TRIM(p_token_hash)) < 16 THEN
    RETURN jsonb_build_object(
      'found', FALSE,
      'status', 'INVALID',
      'canonical_state', 'INVALID'
    );
  END IF;

  -- Pick active event and sweep expired unpaid reservations before checking live state
  SELECT id INTO v_event_id
  FROM events
  WHERE is_active = TRUE
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_event_id IS NOT NULL THEN
    PERFORM sweep_expired_ticket_reservations(v_event_id);
  END IF;

  -- 1. Check central ticket_inventory.qr_token_hash FIRST (single source of truth)
  SELECT * INTO v_inv
  FROM ticket_inventory
  WHERE qr_token_hash = p_token_hash
  LIMIT 1;

  IF FOUND THEN
    IF v_inv.event_id IS NOT NULL AND v_inv.event_id IS DISTINCT FROM v_event_id THEN
      PERFORM sweep_expired_ticket_reservations(v_inv.event_id);
      SELECT * INTO v_inv FROM ticket_inventory WHERE id = v_inv.id LIMIT 1;
    END IF;

    IF v_inv.inventory_status = 'AVAILABLE' THEN
      RETURN jsonb_build_object(
        'found', TRUE,
        'status', 'AVAILABLE',
        'canonical_state', 'AVAILABLE',
        'ticket_serial', v_inv.ticket_seq,
        'ticket_code', v_inv.ticket_code,
        'public_ticket_id', v_inv.ticket_code,
        'ticket_inventory_status', 'AVAILABLE'
      );
    END IF;

    IF v_inv.registration_id IS NOT NULL THEN
      SELECT * INTO v_reg FROM registrations WHERE id = v_inv.registration_id LIMIT 1;
    END IF;

    IF v_inv.inventory_status = 'CANCELLED' THEN
      v_is_expired := (COALESCE(v_reg.booking_status, '') = 'EXPIRED')
        OR (COALESCE(v_reg.expiry_reason, '') <> '');
      v_canonical := CASE WHEN v_is_expired THEN 'EXPIRED' ELSE 'CANCELLED' END;
      RETURN jsonb_build_object(
        'found', TRUE,
        'status', v_canonical,
        'canonical_state', v_canonical,
        'ticket_serial', v_inv.ticket_seq,
        'ticket_code', v_inv.ticket_code,
        'public_ticket_id', v_inv.ticket_code,
        'ticket_inventory_status', 'CANCELLED',
        'booking_status', v_reg.booking_status,
        'expired_at', v_reg.expired_at,
        'expiry_reason', COALESCE(v_reg.expiry_reason, '')
      );
    END IF;

    IF v_inv.inventory_status = 'RESERVED' THEN
      -- Classify PAYMENT_PENDING vs BOOKED strictly; omit participant PII
      IF v_reg.id IS NOT NULL AND (
        v_reg.payment_status IN ('PENDING_VERIFICATION', 'PARTIAL', 'REJECTED')
        OR v_reg.booking_status = 'PENDING_VERIFICATION'
        OR (
          v_reg.payment_status = 'UNPAID'
          AND v_reg.payment_deadline_at IS NOT NULL
          AND COALESCE(v_reg.channel, 'ONLINE') = 'ONLINE'
        )
      ) THEN
        v_canonical := 'PAYMENT_PENDING';
      ELSE
        v_canonical := 'BOOKED';
      END IF;

      RETURN jsonb_build_object(
        'found', TRUE,
        'status', v_canonical,
        'canonical_state', v_canonical,
        'ticket_serial', v_inv.ticket_seq,
        'ticket_code', v_inv.ticket_code,
        'public_ticket_id', v_inv.ticket_code,
        'ticket_inventory_status', 'RESERVED',
        'booking_status', COALESCE(v_reg.booking_status, 'BOOKED'),
        'payment_status', COALESCE(v_reg.payment_status, 'UNPAID'),
        'reserved_until', v_inv.reserved_until,
        'payment_deadline_at', COALESCE(v_reg.payment_deadline_at, v_inv.reserved_until),
        'channel', v_reg.channel
      );
    END IF;

    -- SOLD (or fallback active assigned ticket)
    IF v_inv.participant_id IS NOT NULL THEN
      SELECT * INTO v_participant FROM participants WHERE id = v_inv.participant_id LIMIT 1;
      SELECT * INTO v_ticket FROM tickets WHERE participant_id = v_participant.id LIMIT 1;
      IF v_reg.id IS NULL AND v_participant.registration_id IS NOT NULL THEN
        SELECT * INTO v_reg FROM registrations WHERE id = v_participant.registration_id LIMIT 1;
      END IF;
      IF v_participant.family_id IS NOT NULL THEN
        SELECT * INTO v_family FROM families WHERE id = v_participant.family_id LIMIT 1;
      END IF;
      IF v_participant.id IS NOT NULL THEN
        SELECT device_timestamp INTO v_checked_in_at
        FROM event_checkins
        WHERE participant_id = v_participant.id AND check_type = 'GATE_ARRIVAL'
        ORDER BY device_timestamp ASC
        LIMIT 1;
      END IF;
    END IF;

    IF v_reg.id IS NOT NULL AND v_reg.registration_status IN ('VOID', 'REJECTED') THEN
      v_is_expired := COALESCE(v_reg.booking_status, '') = 'EXPIRED';
      v_canonical := CASE WHEN v_is_expired THEN 'EXPIRED' ELSE 'CANCELLED' END;
      RETURN jsonb_build_object(
        'found', TRUE,
        'status', v_canonical,
        'canonical_state', v_canonical,
        'ticket_serial', v_inv.ticket_seq,
        'ticket_code', v_inv.ticket_code,
        'public_ticket_id', v_inv.ticket_code,
        'ticket_inventory_status', v_inv.inventory_status
      );
    END IF;

    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'ACTIVE',
      'canonical_state', 'SOLD',
      'participant_id', v_participant.id,
      'public_ticket_id', v_inv.ticket_code,
      'ticket_serial', v_inv.ticket_seq,
      'ticket_code', v_inv.ticket_code,
      'ticket_inventory_status', 'SOLD',
      'reserved_until', v_inv.reserved_until,
      'tracking_code', COALESCE(v_family.tracking_code, ''),
      'name', COALESCE(v_participant.name, ''),
      'age_category_label_bn', COALESCE(v_participant.age_category_label_bn, ''),
      'fee_snapshot', COALESCE(v_participant.fee_snapshot, 0),
      'food_preference', COALESCE(v_participant.food_preference, ''),
      'tshirt_size', COALESCE(v_participant.tshirt_size, 'NONE'),
      'channel', v_reg.channel,
      'booking_status', COALESCE(v_reg.booking_status, 'CONFIRMED'),
      'payment_deadline_at', v_reg.payment_deadline_at,
      'registration_status', COALESCE(v_reg.registration_status, 'CONFIRMED'),
      'payment_status', COALESCE(v_reg.payment_status, 'PAID'),
      'due_amount', COALESCE(v_reg.due_amount, 0),
      'ticket_status', COALESCE(v_ticket.status, 'VALID'),
      'already_checked_in', (v_checked_in_at IS NOT NULL),
      'checked_in_at', v_checked_in_at,
      'photo_url', CASE WHEN v_participant.photo_status = 'APPROVED' THEN v_participant.photo_url ELSE NULL END,
      'photo_status', COALESCE(v_participant.photo_status, 'NONE'),
      'photo_rejection_reason', CASE WHEN v_participant.photo_status = 'REJECTED' THEN COALESCE(v_participant.photo_rejection_reason, '') ELSE '' END
    );
  END IF;

  -- 2. Fallback to qr_tokens for legacy or regenerated participant tokens
  SELECT * INTO v_qr
  FROM qr_tokens
  WHERE token_hash = p_token_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'found', FALSE,
      'status', 'INVALID',
      'canonical_state', 'INVALID'
    );
  END IF;

  SELECT * INTO v_ticket FROM tickets WHERE id = v_qr.ticket_id LIMIT 1;
  SELECT * INTO v_participant FROM participants WHERE id = v_qr.participant_id LIMIT 1;
  IF NOT FOUND OR v_ticket.id IS NULL THEN
    RETURN jsonb_build_object(
      'found', FALSE,
      'status', 'INVALID',
      'canonical_state', 'INVALID'
    );
  END IF;

  SELECT * INTO v_reg FROM registrations WHERE id = v_participant.registration_id LIMIT 1;
  SELECT * INTO v_family FROM families WHERE id = v_participant.family_id LIMIT 1;
  SELECT * INTO v_inv FROM ticket_inventory WHERE participant_id = v_participant.id LIMIT 1;

  IF v_inv.id IS NOT NULL AND v_inv.qr_token_hash IS DISTINCT FROM p_token_hash THEN
    -- Old QR replaced by QR regeneration -> strictly INVALID
    RETURN jsonb_build_object(
      'found', FALSE,
      'status', 'INVALID',
      'canonical_state', 'INVALID'
    );
  END IF;

  IF v_inv.id IS NOT NULL
     AND v_inv.inventory_status = 'RESERVED'
     AND v_inv.reserved_until IS NOT NULL
     AND v_inv.reserved_until <= NOW() THEN
    PERFORM sweep_expired_ticket_reservations(v_reg.event_id);
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'EXPIRED',
      'canonical_state', 'EXPIRED',
      'ticket_serial', v_inv.ticket_seq,
      'ticket_code', v_inv.ticket_code,
      'public_ticket_id', v_inv.ticket_code
    );
  END IF;

  IF v_qr.status = 'REVOKED'
     OR v_ticket.status = 'REVOKED'
     OR v_reg.id IS NULL
     OR v_reg.registration_status IN ('VOID', 'REJECTED') THEN
    v_is_expired := (COALESCE(v_reg.booking_status, '') = 'EXPIRED')
      OR (COALESCE(v_ticket.revoked_reason, '') LIKE '%EXPIRED%');
    v_canonical := CASE WHEN v_is_expired THEN 'EXPIRED' ELSE 'CANCELLED' END;
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', v_canonical,
      'canonical_state', v_canonical,
      'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
      'ticket_code', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
      'public_ticket_id', COALESCE(v_participant.ticket_code, v_inv.ticket_code)
    );
  END IF;

  -- Non-SOLD active reservation via qr_tokens fallback -> protect PII
  IF v_reg.payment_status NOT IN ('PAID', 'FREE') AND COALESCE(v_inv.inventory_status, 'RESERVED') <> 'SOLD' THEN
    IF v_reg.payment_status IN ('PENDING_VERIFICATION', 'PARTIAL', 'REJECTED')
       OR v_reg.booking_status = 'PENDING_VERIFICATION'
       OR (v_reg.payment_status = 'UNPAID' AND v_reg.payment_deadline_at IS NOT NULL AND COALESCE(v_reg.channel, 'ONLINE') = 'ONLINE') THEN
      v_canonical := 'PAYMENT_PENDING';
    ELSE
      v_canonical := 'BOOKED';
    END IF;
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', v_canonical,
      'canonical_state', v_canonical,
      'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
      'ticket_code', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
      'public_ticket_id', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
      'ticket_inventory_status', COALESCE(v_inv.inventory_status, 'RESERVED'),
      'booking_status', COALESCE(v_reg.booking_status, 'BOOKED'),
      'payment_status', COALESCE(v_reg.payment_status, 'UNPAID'),
      'reserved_until', v_inv.reserved_until,
      'payment_deadline_at', COALESCE(v_reg.payment_deadline_at, v_inv.reserved_until),
      'channel', v_reg.channel
    );
  END IF;

  SELECT device_timestamp INTO v_checked_in_at
  FROM event_checkins
  WHERE participant_id = v_participant.id AND check_type = 'GATE_ARRIVAL'
  ORDER BY device_timestamp ASC
  LIMIT 1;

  RETURN jsonb_build_object(
    'found', TRUE,
    'status', 'ACTIVE',
    'canonical_state', 'SOLD',
    'participant_id', v_participant.id,
    'public_ticket_id', COALESCE(v_inv.ticket_code, v_ticket.public_ticket_code, v_family.tracking_code || '-' || LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
    'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
    'ticket_code', COALESCE(v_participant.ticket_code, v_inv.ticket_code),
    'ticket_inventory_status', COALESCE(v_inv.inventory_status, 'SOLD'),
    'reserved_until', v_inv.reserved_until,
    'tracking_code', COALESCE(v_family.tracking_code, ''),
    'name', v_participant.name,
    'age_category_label_bn', v_participant.age_category_label_bn,
    'fee_snapshot', v_participant.fee_snapshot,
    'food_preference', v_participant.food_preference,
    'tshirt_size', v_participant.tshirt_size,
    'channel', v_reg.channel,
    'booking_status', COALESCE(v_reg.booking_status, 'CONFIRMED'),
    'payment_deadline_at', v_reg.payment_deadline_at,
    'registration_status', v_reg.registration_status,
    'payment_status', v_reg.payment_status,
    'due_amount', v_reg.due_amount,
    'ticket_status', v_ticket.status,
    'already_checked_in', (v_checked_in_at IS NOT NULL),
    'checked_in_at', v_checked_in_at,
    'photo_url', CASE WHEN v_participant.photo_status = 'APPROVED' THEN v_participant.photo_url ELSE NULL END,
    'photo_status', COALESCE(v_participant.photo_status, 'NONE'),
    'photo_rejection_reason', CASE WHEN v_participant.photo_status = 'REJECTED' THEN COALESCE(v_participant.photo_rejection_reason, '') ELSE '' END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_ticket_by_token_hash(TEXT) TO anon, authenticated, service_role;
