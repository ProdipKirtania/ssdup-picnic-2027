-- ============================================================================
-- Migration 030: System-Wide 3-Digit Ticket Number Standardization (001..500)
-- Converts user-facing ticket_code format from SSDUP-0001..SSDUP-0500 to
-- dedicated VARCHAR(3) 3-digit string format ('001'..'500').
-- Preserves:
--   - All internal UUID Primary Keys & Foreign Keys
--   - All 500 central inventory slots (1..500)
--   - All existing qr_token_hash / qr_token_value / qr_tokens records (100% backward QR compat)
--   - All payments, participants, registrations, and audit_logs history
-- ============================================================================

-- 1. Reliable Audit & Rollback Mapping Table
CREATE TABLE IF NOT EXISTS public.ticket_number_migration_audit (
  ticket_id UUID PRIMARY KEY REFERENCES public.ticket_inventory(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  ticket_seq INTEGER NOT NULL,
  old_ticket_code TEXT NOT NULL,
  new_ticket_number VARCHAR(3) NOT NULL,
  migrated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ticket_number_migration_audit ENABLE ROW LEVEL SECURITY;

-- 2. Add ticket_number VARCHAR(3) & legacy_ticket_code columns safely
ALTER TABLE public.ticket_inventory ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(3);
ALTER TABLE public.ticket_inventory ADD COLUMN IF NOT EXISTS legacy_ticket_code VARCHAR(20);

ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS ticket_number VARCHAR(3);
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS legacy_ticket_code VARCHAR(20);

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS legacy_public_ticket_code VARCHAR(20);

-- 3. Record 1-to-1 audit mapping before migrating codes
INSERT INTO public.ticket_number_migration_audit (
  ticket_id,
  event_id,
  ticket_seq,
  old_ticket_code,
  new_ticket_number
)
SELECT
  id,
  event_id,
  ticket_seq,
  ticket_code,
  LPAD(ticket_seq::TEXT, 3, '0')
FROM public.ticket_inventory
ON CONFLICT (ticket_id) DO NOTHING;

-- 4. Drop existing triggers & legacy format constraint BEFORE altering column types (idempotent)
DROP TRIGGER IF EXISTS trg_ticket_inventory_sync_3digit ON public.ticket_inventory;
DROP TRIGGER IF EXISTS trg_participants_sync_3digit ON public.participants;

ALTER TABLE public.ticket_inventory DROP CONSTRAINT IF EXISTS chk_ticket_code_format;
ALTER TABLE public.ticket_inventory DROP CONSTRAINT IF EXISTS chk_ticket_number_format;

UPDATE public.ticket_inventory
SET
  legacy_ticket_code = COALESCE(legacy_ticket_code, ticket_code),
  ticket_number = LPAD(ticket_seq::TEXT, 3, '0'),
  ticket_code = LPAD(ticket_seq::TEXT, 3, '0'),
  updated_at = NOW();

ALTER TABLE public.ticket_inventory ALTER COLUMN ticket_code TYPE VARCHAR(3);
ALTER TABLE public.ticket_inventory ALTER COLUMN ticket_number SET NOT NULL;

ALTER TABLE public.ticket_inventory ADD CONSTRAINT chk_ticket_code_format CHECK (ticket_code ~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$');
ALTER TABLE public.ticket_inventory ADD CONSTRAINT chk_ticket_number_format CHECK (ticket_number ~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$');

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_inventory_event_ticket_number
  ON public.ticket_inventory (event_id, ticket_number);

-- 5. Migrate active participant ticket_code & ticket_number (preserve NULL on released/unassigned)
UPDATE public.participants p
SET
  legacy_ticket_code = COALESCE(p.legacy_ticket_code, p.ticket_code),
  ticket_code = CASE
    WHEN ti.id IS NOT NULL THEN ti.ticket_number
    WHEN p.ticket_code ~ '^SSDUP-0[0-9]{3}$'
      AND (REGEXP_REPLACE(p.ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500)
      THEN LPAD(REGEXP_REPLACE(p.ticket_code, '^SSDUP-0*', ''), 3, '0')
    ELSE p.ticket_code
  END,
  ticket_number = CASE
    WHEN ti.id IS NOT NULL THEN ti.ticket_number
    WHEN p.ticket_code ~ '^SSDUP-0[0-9]{3}$'
      AND (REGEXP_REPLACE(p.ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500)
      THEN LPAD(REGEXP_REPLACE(p.ticket_code, '^SSDUP-0*', ''), 3, '0')
    ELSE p.ticket_number
  END
FROM (
  SELECT id, participant_id, ticket_number
  FROM public.ticket_inventory
) AS ti
WHERE ti.participant_id = p.id;

-- Catch any participant rows holding SSDUP-0xxx without direct inventory link
UPDATE public.participants
SET
  legacy_ticket_code = COALESCE(legacy_ticket_code, ticket_code),
  ticket_code = LPAD(REGEXP_REPLACE(ticket_code, '^SSDUP-0*', ''), 3, '0'),
  ticket_number = LPAD(REGEXP_REPLACE(ticket_code, '^SSDUP-0*', ''), 3, '0')
WHERE ticket_code ~ '^SSDUP-0[0-9]{3}$'
  AND (REGEXP_REPLACE(ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500);

ALTER TABLE public.participants
  ALTER COLUMN ticket_code TYPE VARCHAR(10);

-- (Re-)Create triggers AFTER column type alterations are complete
CREATE OR REPLACE FUNCTION public.fn_ticket_inventory_sync_3digit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.ticket_seq BETWEEN 1 AND 500 THEN
    NEW.ticket_number := LPAD(NEW.ticket_seq::TEXT, 3, '0');
    NEW.ticket_code := LPAD(NEW.ticket_seq::TEXT, 3, '0');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ticket_inventory_sync_3digit
  BEFORE INSERT OR UPDATE OF ticket_seq, ticket_code, ticket_number
  ON public.ticket_inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_ticket_inventory_sync_3digit();

CREATE OR REPLACE FUNCTION public.fn_participants_sync_3digit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.ticket_code IS NULL THEN
    NEW.ticket_number := NULL;
  ELSIF NEW.ticket_code ~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$' THEN
    NEW.ticket_number := NEW.ticket_code;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_participants_sync_3digit
  BEFORE INSERT OR UPDATE OF ticket_code, ticket_number
  ON public.participants
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_participants_sync_3digit();

-- 6. Migrate tickets.public_ticket_code, ticket_lifecycle_logs.ticket_code & raffle_winners.ticket_code
UPDATE public.tickets
SET
  legacy_public_ticket_code = COALESCE(legacy_public_ticket_code, public_ticket_code),
  public_ticket_code = CASE
    WHEN public_ticket_code ~ '^SSDUP-0[0-9]{3}$'
      AND (REGEXP_REPLACE(public_ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500)
      THEN LPAD(REGEXP_REPLACE(public_ticket_code, '^SSDUP-0*', ''), 3, '0')
    ELSE public_ticket_code
  END
WHERE public_ticket_code IS NOT NULL;

UPDATE public.ticket_lifecycle_logs
SET ticket_code = LPAD(REGEXP_REPLACE(ticket_code, '^SSDUP-0*', ''), 3, '0')
WHERE ticket_code ~ '^SSDUP-0[0-9]{3}$'
  AND (REGEXP_REPLACE(ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500);

UPDATE public.raffle_winners
SET ticket_code = LPAD(REGEXP_REPLACE(ticket_code, '^SSDUP-0*', ''), 3, '0')
WHERE ticket_code ~ '^SSDUP-0[0-9]{3}$'
  AND (REGEXP_REPLACE(ticket_code, '^SSDUP-0*', '')::INTEGER BETWEEN 1 AND 500);

-- 7. Update seed_and_reconcile_500_tickets to emit 3-digit '001'..'500'
CREATE OR REPLACE FUNCTION public.seed_and_reconcile_500_tickets(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_active_count INTEGER := 0;
  v_seeded_count INTEGER := 0;
  v_part RECORD;
  v_target_row ticket_inventory%ROWTYPE;
  v_qr_hash TEXT;
  v_target_status TEXT;
  v_reconciled_above_500 INTEGER := 0;
BEGIN
  SELECT COUNT(*) INTO v_active_count
  FROM participants p
  JOIN registrations r ON r.id = p.registration_id
  WHERE p.event_id = p_event_id
    AND r.registration_status NOT IN ('REJECTED', 'VOID');

  IF v_active_count > 500 THEN
    RAISE EXCEPTION 'INVENTORY_CAP_EXCEEDED: % active participants exceed 500 ticket cap', v_active_count;
  END IF;

  INSERT INTO ticket_inventory (
    event_id,
    ticket_seq,
    ticket_code,
    ticket_number,
    inventory_status,
    qr_token_hash
  )
  SELECT
    p_event_id,
    seq,
    LPAD(seq::TEXT, 3, '0'),
    LPAD(seq::TEXT, 3, '0'),
    'AVAILABLE',
    encode(digest('SSDUP-INV-' || p_event_id::TEXT || '-' || seq::TEXT || '-' || encode(gen_random_bytes(16), 'hex'), 'sha256'), 'hex')
  FROM generate_series(1, 500) AS seq
  ON CONFLICT (event_id, ticket_seq) DO NOTHING;

  GET DIAGNOSTICS v_seeded_count = ROW_COUNT;

  FOR v_part IN
    SELECT
      p.id AS participant_id,
      p.registration_id,
      p.ticket_serial,
      p.ticket_code,
      r.channel,
      r.registration_status,
      r.payment_status,
      q.token_hash AS existing_qr_hash
    FROM participants p
    JOIN registrations r ON r.id = p.registration_id
    LEFT JOIN qr_tokens q ON q.participant_id = p.id AND q.status = 'ACTIVE'
    WHERE p.event_id = p_event_id
      AND r.registration_status NOT IN ('REJECTED', 'VOID')
      AND p.ticket_code IS NULL
      AND p.ticket_serial BETWEEN 1 AND 500
    ORDER BY p.ticket_serial ASC
  LOOP
    SELECT * INTO v_target_row
    FROM ticket_inventory
    WHERE event_id = p_event_id
      AND ticket_seq = v_part.ticket_serial
      AND inventory_status = 'AVAILABLE'
    FOR UPDATE;

    IF NOT FOUND THEN
      SELECT * INTO v_target_row
      FROM ticket_inventory
      WHERE event_id = p_event_id AND inventory_status = 'AVAILABLE'
      ORDER BY ticket_seq ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED;
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'NO_AVAILABLE_SLOT_FOR_PARTICIPANT %', v_part.participant_id;
    END IF;

    v_target_status := CASE
      WHEN v_part.payment_status IN ('PAID', 'FREE') OR v_part.registration_status = 'CONFIRMED' THEN 'SOLD'
      ELSE 'RESERVED'
    END;
    v_qr_hash := COALESCE(v_part.existing_qr_hash, v_target_row.qr_token_hash);

    UPDATE ticket_inventory
    SET inventory_status = v_target_status,
        sales_channel = v_part.channel,
        registration_id = v_part.registration_id,
        participant_id = v_part.participant_id,
        qr_token_hash = v_qr_hash,
        sold_at = CASE WHEN v_target_status = 'SOLD' THEN NOW() ELSE NULL END,
        reserved_at = CASE WHEN v_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
        updated_at = NOW()
    WHERE id = v_target_row.id;

    UPDATE participants
    SET ticket_code = v_target_row.ticket_number,
        ticket_number = v_target_row.ticket_number,
        legacy_ticket_serial = COALESCE(legacy_ticket_serial, v_part.ticket_serial)
    WHERE id = v_part.participant_id;

    UPDATE tickets
    SET public_ticket_code = v_target_row.ticket_number
    WHERE participant_id = v_part.participant_id;
  END LOOP;

  RETURN jsonb_build_object(
    'seeded_count', v_seeded_count,
    'active_count', v_active_count,
    'reconciled_above_500', v_reconciled_above_500
  );
END;
$$;

-- 8. Update reserve_or_assign_unified_tickets to use 3-digit ticket_code & ticket_number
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
      ON CONFLICT (participant_id) DO UPDATE SET ticket_serial = EXCLUDED.ticket_serial, status = 'ACTIVE', public_ticket_code = EXCLUDED.public_ticket_code
      RETURNING id INTO v_ticket_row_id;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, token_value = EXCLUDED.token_value, status = 'ACTIVE';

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
      ON CONFLICT (participant_id) DO UPDATE SET ticket_serial = EXCLUDED.ticket_serial, status = 'ACTIVE', public_ticket_code = EXCLUDED.public_ticket_code
      RETURNING id INTO v_ticket_row_id;

      INSERT INTO qr_tokens (event_id, ticket_id, participant_id, token_hash, token_value, status)
      VALUES (p_event_id, v_ticket_row_id, v_pid, v_qr_hash, v_raw_qr, 'ACTIVE')
      ON CONFLICT (participant_id) DO UPDATE SET token_hash = EXCLUDED.token_hash, token_value = EXCLUDED.token_value, status = 'ACTIVE';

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

-- 9. Update sweep_expired_ticket_reservations to also clear ticket_number cleanly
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
          ticket_number = NULL,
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
      jsonb_build_object('previous_participant_id', v_rec.participant_id, 'previous_registration_id', v_rec.registration_id)
    );

    v_affected_reg_ids := array_append(v_affected_reg_ids, v_rec.registration_id);
    v_released := v_released + 1;
  END LOOP;

  FOR v_reg_rec IN
    SELECT DISTINCT r.id
    FROM registrations r
    WHERE r.id = ANY(v_affected_reg_ids)
      AND COALESCE(r.booking_status, 'BOOKED') = 'BOOKED'
      AND r.payment_status = 'UNPAID'
      AND COALESCE(r.paid_amount, 0) = 0
      AND NOT EXISTS (
        SELECT 1 FROM ticket_inventory ti2
        WHERE ti2.registration_id = r.id
          AND ti2.inventory_status IN ('RESERVED', 'SOLD')
      )
  LOOP
    UPDATE registrations
    SET booking_status = 'EXPIRED',
        registration_status = 'REJECTED',
        expired_at = NOW(),
        expiry_reason = '48H_PAYMENT_DEADLINE_EXPIRED',
        void_reason = '48H_PAYMENT_DEADLINE_EXPIRED'
    WHERE id = v_reg_rec.id;
  END LOOP;

  RETURN v_released;
END;
$$;

-- 10. Update admin_scan_ticket_inventory to accept strict 3-digit ticket_number (001..500) or QR hash
CREATE OR REPLACE FUNCTION public.admin_scan_ticket_inventory(
  p_event_id UUID,
  p_token_hash TEXT DEFAULT NULL,
  p_ticket_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot ticket_inventory%ROWTYPE;
  v_part participants%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_fam families%ROWTYPE;
  v_qr qr_tokens%ROWTYPE;
  v_clean_num TEXT := TRIM(COALESCE(p_ticket_code, ''));
BEGIN
  PERFORM public.sweep_expired_ticket_reservations(p_event_id);

  IF p_token_hash IS NOT NULL AND TRIM(p_token_hash) <> '' THEN
    SELECT * INTO v_slot FROM public.ticket_inventory
    WHERE event_id = p_event_id AND qr_token_hash = TRIM(p_token_hash) LIMIT 1;

    IF NOT FOUND THEN
      SELECT * INTO v_qr FROM public.qr_tokens
      WHERE event_id = p_event_id AND token_hash = TRIM(p_token_hash) LIMIT 1;
      IF FOUND THEN
        IF v_qr.status = 'REVOKED' THEN
          RETURN jsonb_build_object('found', TRUE, 'scan_state', 'REVOKED');
        END IF;
        SELECT * INTO v_slot FROM public.ticket_inventory
        WHERE event_id = p_event_id AND participant_id = v_qr.participant_id LIMIT 1;
      END IF;
    END IF;
  ELSIF v_clean_num ~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$' THEN
    SELECT * INTO v_slot FROM public.ticket_inventory
    WHERE event_id = p_event_id AND ticket_number = v_clean_num LIMIT 1;
  END IF;

  IF NOT FOUND OR v_slot.id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE, 'scan_state', 'INVALID');
  END IF;

  IF v_slot.participant_id IS NOT NULL THEN
    SELECT * INTO v_part FROM public.participants WHERE id = v_slot.participant_id LIMIT 1;
  END IF;
  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg FROM public.registrations WHERE id = v_slot.registration_id LIMIT 1;
    IF FOUND THEN
      SELECT * INTO v_fam FROM public.families WHERE id = v_reg.family_id LIMIT 1;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'scan_state', CASE
      WHEN v_slot.inventory_status = 'AVAILABLE' THEN 'AVAILABLE'
      WHEN v_slot.inventory_status = 'SOLD' THEN 'SOLD'
      WHEN v_slot.inventory_status = 'CANCELLED' THEN 'CANCELLED'
      WHEN v_reg.id IS NOT NULL AND COALESCE(v_reg.booking_status, 'BOOKED') IN ('PENDING_VERIFICATION') THEN 'PAYMENT_PENDING'
      WHEN v_reg.id IS NOT NULL AND v_reg.payment_status IN ('PENDING_VERIFICATION', 'PARTIAL') THEN 'PAYMENT_PENDING'
      ELSE 'BOOKED'
    END,
    'ticket_id', v_slot.id,
    'ticket_seq', v_slot.ticket_seq,
    'ticket_code', v_slot.ticket_number,
    'ticket_number', v_slot.ticket_number,
    'inventory_status', v_slot.inventory_status,
    'qr_key_version', v_slot.qr_key_version,
    'sales_channel', v_slot.sales_channel,
    'reserved_at', v_slot.reserved_at,
    'reserved_until', COALESCE(v_reg.payment_deadline_at, v_slot.reserved_until),
    'sold_at', v_slot.sold_at,
    'registration_id', v_reg.id,
    'tracking_code', v_fam.tracking_code,
    'booking_status', v_reg.booking_status,
    'payment_status', v_reg.payment_status,
    'total_amount', v_reg.total_amount,
    'paid_amount', v_reg.paid_amount,
    'due_amount', v_reg.due_amount,
    'participant_id', v_part.id,
    'participant_name', v_part.name,
    'participant_phone', v_part.phone
  );
END;
$$;

-- 11. Update get_public_ticket_by_token_hash to return 3-digit ticket_number without SSDUP- prefix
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

  SELECT id INTO v_event_id
  FROM events
  WHERE is_active = TRUE
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_event_id IS NOT NULL THEN
    PERFORM sweep_expired_ticket_reservations(v_event_id);
  END IF;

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
        'ticket_code', v_inv.ticket_number,
        'ticket_number', v_inv.ticket_number,
        'public_ticket_id', v_inv.ticket_number,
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
        'ticket_code', v_inv.ticket_number,
        'ticket_number', v_inv.ticket_number,
        'public_ticket_id', v_inv.ticket_number,
        'ticket_inventory_status', 'CANCELLED',
        'booking_status', v_reg.booking_status,
        'expired_at', v_reg.expired_at,
        'expiry_reason', COALESCE(v_reg.expiry_reason, '')
      );
    END IF;

    IF v_inv.inventory_status = 'RESERVED' THEN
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
        'ticket_code', v_inv.ticket_number,
        'ticket_number', v_inv.ticket_number,
        'public_ticket_id', v_inv.ticket_number,
        'ticket_inventory_status', 'RESERVED',
        'booking_status', COALESCE(v_reg.booking_status, 'BOOKED'),
        'payment_status', COALESCE(v_reg.payment_status, 'UNPAID'),
        'reserved_until', v_inv.reserved_until,
        'payment_deadline_at', COALESCE(v_reg.payment_deadline_at, v_inv.reserved_until),
        'channel', v_reg.channel
      );
    END IF;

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
        'ticket_code', v_inv.ticket_number,
        'ticket_number', v_inv.ticket_number,
        'public_ticket_id', v_inv.ticket_number,
        'ticket_inventory_status', v_inv.inventory_status
      );
    END IF;

    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'ACTIVE',
      'canonical_state', 'SOLD',
      'participant_id', v_participant.id,
      'public_ticket_id', v_inv.ticket_number,
      'ticket_serial', v_inv.ticket_seq,
      'ticket_code', v_inv.ticket_number,
      'ticket_number', v_inv.ticket_number,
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

  -- Fallback to qr_tokens for legacy/regenerated participant QR tokens
  SELECT * INTO v_qr FROM qr_tokens WHERE token_hash = p_token_hash LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID', 'canonical_state', 'INVALID');
  END IF;

  SELECT * INTO v_ticket FROM tickets WHERE id = v_qr.ticket_id LIMIT 1;
  SELECT * INTO v_participant FROM participants WHERE id = v_qr.participant_id LIMIT 1;
  IF NOT FOUND OR v_ticket.id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID', 'canonical_state', 'INVALID');
  END IF;

  SELECT * INTO v_reg FROM registrations WHERE id = v_participant.registration_id LIMIT 1;
  SELECT * INTO v_family FROM families WHERE id = v_participant.family_id LIMIT 1;
  SELECT * INTO v_inv FROM ticket_inventory WHERE participant_id = v_participant.id LIMIT 1;

  IF v_inv.id IS NOT NULL AND v_inv.qr_token_hash IS DISTINCT FROM p_token_hash THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID', 'canonical_state', 'INVALID');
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
      'ticket_code', v_inv.ticket_number,
      'ticket_number', v_inv.ticket_number,
      'public_ticket_id', v_inv.ticket_number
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
      'ticket_code', COALESCE(v_inv.ticket_number, v_participant.ticket_number, v_participant.ticket_code),
      'ticket_number', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
      'public_ticket_id', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0'))
    );
  END IF;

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
      'ticket_code', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
      'ticket_number', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
      'public_ticket_id', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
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
    'public_ticket_id', COALESCE(v_inv.ticket_number, v_participant.ticket_number, v_ticket.public_ticket_code, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
    'ticket_serial', COALESCE(v_participant.ticket_serial, v_inv.ticket_seq, 0),
    'ticket_code', COALESCE(v_inv.ticket_number, v_participant.ticket_number, v_participant.ticket_code),
    'ticket_number', COALESCE(v_inv.ticket_number, v_participant.ticket_number, LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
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
GRANT EXECUTE ON FUNCTION public.admin_scan_ticket_inventory(UUID, TEXT, TEXT) TO service_role;
