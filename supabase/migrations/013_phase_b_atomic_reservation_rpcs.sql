-- ============================================================================
-- Migration 013 (Phase B): Atomic Reservation, 15-Min Expiry Sweeper & Unified RPCs
-- Strictly enforces single 500-ticket inventory (SSDUP-0001..0500) across all channels.
-- ============================================================================

-- 1. Release any expired unpaid reservations back to AVAILABLE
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
    SELECT id, ticket_code, participant_id, registration_id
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

  -- Mark abandoned unpaid registrations whose tickets all expired as REJECTED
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

-- 2. Atomic unified ticket reservation/assignment for Online & Offline sales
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
SET search_path = public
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

      v_raw_qr := 'SSDP27.' || encode(gen_random_bytes(24), 'base64');
      v_raw_qr := replace(replace(replace(v_raw_qr, '+', '-'), '/', '_'), '=', '');
      v_qr_hash := encode(digest(v_raw_qr, 'sha256'), 'hex');

      UPDATE ticket_inventory
      SET inventory_status = p_target_status,
          sales_channel = p_channel,
          registration_id = p_registration_id,
          participant_id = v_pid,
          reserved_at = CASE WHEN p_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
          reserved_until = v_reserved_until,
          sold_at = CASE WHEN p_target_status = 'SOLD' THEN NOW() ELSE NULL END,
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
    -- Lock N lowest available slots atomically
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

      v_raw_qr := 'SSDP27.' || encode(gen_random_bytes(24), 'base64');
      v_raw_qr := replace(replace(replace(v_raw_qr, '+', '-'), '/', '_'), '=', '');
      v_qr_hash := encode(digest(v_raw_qr, 'sha256'), 'hex');

      UPDATE ticket_inventory
      SET inventory_status = p_target_status,
          sales_channel = p_channel,
          registration_id = p_registration_id,
          participant_id = v_pid,
          reserved_at = CASE WHEN p_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
          reserved_until = v_reserved_until,
          sold_at = CASE WHEN p_target_status = 'SOLD' THEN NOW() ELSE NULL END,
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

-- 3. Updated get_public_event_summary reading unified 500 inventory + live sweep
CREATE OR REPLACE FUNCTION get_public_event_summary(p_event_slug TEXT DEFAULT 'ananda-bhromon-2027')
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_settings event_settings%ROWTYPE;
  v_fees JSONB;
  v_total_families INTEGER;
  v_total_participants INTEGER;
  v_available_tickets INTEGER;
BEGIN
  SELECT * INTO v_event FROM events WHERE slug = p_event_slug AND is_active = TRUE LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  PERFORM sweep_expired_ticket_reservations(v_event.id);
  SELECT * INTO v_settings FROM event_settings WHERE event_id = v_event.id LIMIT 1;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'code', code, 'label_bn', label_bn, 'age_range_note_bn', age_range_note_bn,
      'min_age', min_age, 'max_age', max_age, 'fee_amount', fee_amount,
      'is_free', is_free, 'sort_order', sort_order
    ) ORDER BY sort_order ASC
  ), '[]'::jsonb)
  INTO v_fees
  FROM fee_structures WHERE event_id = v_event.id AND is_active = TRUE;

  SELECT COUNT(*) INTO v_total_families
  FROM registrations WHERE event_id = v_event.id AND registration_status NOT IN ('REJECTED', 'VOID');

  SELECT COUNT(*) INTO v_total_participants
  FROM participants p JOIN registrations r ON r.id = p.registration_id
  WHERE p.event_id = v_event.id AND r.registration_status NOT IN ('REJECTED', 'VOID');

  SELECT COUNT(*) INTO v_available_tickets
  FROM ticket_inventory WHERE event_id = v_event.id AND inventory_status = 'AVAILABLE';

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event.id, 'slug', v_event.slug, 'title_bn', v_event.title_bn,
      'organizer_bn', v_event.organizer_bn, 'event_date', v_event.event_date,
      'event_date_bn', v_event.event_date_bn, 'venue_bn', v_event.venue_bn,
      'venue_facebook_url', v_event.venue_facebook_url, 'venue_map_url', v_event.venue_map_url,
      'expected_min', v_event.expected_min, 'expected_max', v_event.expected_max,
      'registration_open', v_event.registration_open
    ),
    'settings', jsonb_build_object(
      'hero_subtitle_bn', v_settings.hero_subtitle_bn, 'hero_cover_url', v_settings.hero_cover_url,
      'bkash_pra_number', v_settings.bkash_pra_number, 'nagad_number', v_settings.nagad_number,
      'rocket_number', v_settings.rocket_number, 'age_boundaries_approved', v_settings.age_boundaries_approved,
      'reservation_ttl_minutes', COALESCE(v_settings.reservation_ttl_minutes, 15),
      'helpline_contacts', v_settings.helpline_contacts, 'schedule_items', v_settings.schedule_items,
      'food_activities', v_settings.food_activities, 'notices', v_settings.notices,
      'faqs', v_settings.faqs, 'sponsors', v_settings.sponsors, 'gallery_items', v_settings.gallery_items
    ),
    'fee_structures', v_fees,
    'stats', jsonb_build_object(
      'total_families', v_total_families,
      'total_participants', v_total_participants,
      'remaining_online_serials', v_available_tickets
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION sweep_expired_ticket_reservations(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION reserve_or_assign_unified_tickets(UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_event_summary(TEXT) TO anon, authenticated;
