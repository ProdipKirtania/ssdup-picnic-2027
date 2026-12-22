-- ============================================================================
-- Migration 012 (Phase A): Unified 500-Ticket Inventory & Reconciliation
-- Canonical Ticket Codes: SSDUP-0001 through SSDUP-0500 (strictly 500)
-- Strict separation of Ticket Lifecycle (AVAILABLE/RESERVED/SOLD/CANCELLED)
-- from Payment Lifecycle (PAID/PENDING/FAILED/REFUNDED).
-- Legacy ticket_serials retained read-only for backup & rollback audit.
-- ============================================================================

-- 1. Configurable reservation expiry (default 15 minutes)
ALTER TABLE event_settings
  ADD COLUMN IF NOT EXISTS reservation_ttl_minutes INTEGER NOT NULL DEFAULT 15
  CHECK (reservation_ttl_minutes BETWEEN 5 AND 1440);

-- 2. Traceability columns on participants without breaking legacy ticket_serial
ALTER TABLE participants
  ADD COLUMN IF NOT EXISTS ticket_code TEXT,
  ADD COLUMN IF NOT EXISTS legacy_ticket_serial INTEGER;

CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_event_ticket_code
  ON participants (event_id, ticket_code)
  WHERE ticket_code IS NOT NULL;

-- 3. Unified 500-ticket inventory table
CREATE TABLE IF NOT EXISTS ticket_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_seq INTEGER NOT NULL CHECK (ticket_seq BETWEEN 1 AND 500),
  ticket_code TEXT NOT NULL,
  inventory_status TEXT NOT NULL DEFAULT 'AVAILABLE'
    CHECK (inventory_status IN ('AVAILABLE', 'RESERVED', 'SOLD', 'CANCELLED')),
  sales_channel TEXT NULL
    CHECK (sales_channel IN ('ONLINE_SELF', 'BOOTH_DIGITAL', 'WALK_IN', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED')),
  registration_id UUID NULL REFERENCES registrations(id) ON DELETE SET NULL,
  participant_id UUID NULL UNIQUE REFERENCES participants(id) ON DELETE SET NULL,
  reserved_at TIMESTAMPTZ NULL,
  reserved_until TIMESTAMPTZ NULL,
  sold_at TIMESTAMPTZ NULL,
  cancelled_at TIMESTAMPTZ NULL,
  cancel_reason TEXT NOT NULL DEFAULT '',
  qr_token_hash TEXT NOT NULL UNIQUE,
  qr_key_version INTEGER NOT NULL DEFAULT 1,
  print_count INTEGER NOT NULL DEFAULT 0 CHECK (print_count >= 0),
  last_printed_at TIMESTAMPTZ NULL,
  legacy_serial INTEGER NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, ticket_seq),
  UNIQUE (event_id, ticket_code),
  CONSTRAINT chk_ticket_code_format CHECK (ticket_code ~ '^SSDUP-0[0-9]{3}$')
);

CREATE INDEX IF NOT EXISTS idx_ticket_inventory_status_seq
  ON ticket_inventory (event_id, inventory_status, ticket_seq);

CREATE INDEX IF NOT EXISTS idx_ticket_inventory_reserved_until
  ON ticket_inventory (event_id, reserved_until)
  WHERE inventory_status = 'RESERVED';

-- 4. Immutable ticket lifecycle & assignment history table
CREATE TABLE IF NOT EXISTS ticket_lifecycle_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_id UUID NOT NULL REFERENCES ticket_inventory(id) ON DELETE CASCADE,
  ticket_code TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  actor_name TEXT,
  reason TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_lifecycle_ticket_created
  ON ticket_lifecycle_logs (ticket_id, created_at DESC);

-- 5. Strict RLS (zero direct anon policies; server-side RBAC & SECURITY DEFINER RPCs only)
ALTER TABLE ticket_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_lifecycle_logs ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE ticket_serials IS 'DEPRECATED in Phase A (500 unified inventory); retained read-only for legacy audit & rollback safety.';

-- 6. Idempotent 500-ticket seeder & non-destructive legacy reconciler
CREATE OR REPLACE FUNCTION seed_and_reconcile_500_tickets(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  -- Conflict guard: abort cleanly if active/paid participants exceed 500
  SELECT COUNT(*) INTO v_active_count
  FROM participants p
  JOIN registrations r ON r.id = p.registration_id
  WHERE p.event_id = p_event_id
    AND r.registration_status NOT IN ('REJECTED', 'VOID');

  IF v_active_count > 500 THEN
    RAISE EXCEPTION 'INVENTORY_CAP_EXCEEDED: % active participants exceed 500 ticket cap', v_active_count;
  END IF;

  -- Step A: Pre-seed canonical 500 tickets (SSDUP-0001 to SSDUP-0500) idempotently
  INSERT INTO ticket_inventory (
    event_id,
    ticket_seq,
    ticket_code,
    inventory_status,
    qr_token_hash
  )
  SELECT
    p_event_id,
    seq,
    'SSDUP-' || LPAD(seq::TEXT, 4, '0'),
    'AVAILABLE',
    encode(digest('SSDUP-INV-' || p_event_id::TEXT || '-' || seq::TEXT || '-' || encode(gen_random_bytes(16), 'hex'), 'sha256'), 'hex')
  FROM generate_series(1, 500) AS seq
  ON CONFLICT (event_id, ticket_seq) DO NOTHING;

  GET DIAGNOSTICS v_seeded_count = ROW_COUNT;

  -- Step B: Reconcile existing 1..500 participants first to preserve exact serial numbers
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

    IF FOUND THEN
      v_target_status := CASE
        WHEN v_part.registration_status = 'CONFIRMED' OR v_part.payment_status IN ('PAID', 'FREE') THEN 'SOLD'
        ELSE 'RESERVED'
      END;
      v_qr_hash := COALESCE(v_part.existing_qr_hash, v_target_row.qr_token_hash);

      UPDATE ticket_inventory
      SET inventory_status = v_target_status,
          sales_channel = v_part.channel,
          registration_id = v_part.registration_id,
          participant_id = v_part.participant_id,
          reserved_at = CASE WHEN v_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
          reserved_until = CASE WHEN v_target_status = 'RESERVED' THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
          sold_at = CASE WHEN v_target_status = 'SOLD' THEN NOW() ELSE NULL END,
          qr_token_hash = v_qr_hash,
          legacy_serial = v_part.ticket_serial,
          updated_at = NOW()
      WHERE id = v_target_row.id;

      UPDATE participants
      SET ticket_code = v_target_row.ticket_code,
          legacy_ticket_serial = v_part.ticket_serial
      WHERE id = v_part.participant_id;

      INSERT INTO ticket_lifecycle_logs (
        event_id, ticket_id, ticket_code, previous_status, new_status,
        actor_type, actor_name, reason, metadata
      ) VALUES (
        p_event_id, v_target_row.id, v_target_row.ticket_code, 'AVAILABLE', v_target_status,
        'MIGRATION', '012_unified_500_ticket_inventory', 'Legacy serial reconciled cleanly',
        jsonb_build_object('legacy_serial', v_part.ticket_serial, 'participant_id', v_part.participant_id)
      );
    END IF;
  END LOOP;

  -- Step C: Reconcile any legacy participants with ticket_serial > 500 into lowest free slots
  FOR v_part IN
    SELECT
      p.id AS participant_id,
      p.registration_id,
      p.ticket_serial,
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
      AND (p.ticket_serial IS NULL OR p.ticket_serial > 500)
    ORDER BY p.created_at ASC, p.ticket_serial ASC
  LOOP
    SELECT * INTO v_target_row
    FROM ticket_inventory
    WHERE event_id = p_event_id
      AND inventory_status = 'AVAILABLE'
    ORDER BY ticket_seq ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVENTORY_CAP_EXCEEDED: No available slots left for legacy reconciliation';
    END IF;

    v_target_status := CASE
      WHEN v_part.registration_status = 'CONFIRMED' OR v_part.payment_status IN ('PAID', 'FREE') THEN 'SOLD'
      ELSE 'RESERVED'
    END;
    v_qr_hash := COALESCE(v_part.existing_qr_hash, v_target_row.qr_token_hash);

    UPDATE ticket_inventory
    SET inventory_status = v_target_status,
        sales_channel = v_part.channel,
        registration_id = v_part.registration_id,
        participant_id = v_part.participant_id,
        reserved_at = CASE WHEN v_target_status = 'RESERVED' THEN NOW() ELSE NULL END,
        reserved_until = CASE WHEN v_target_status = 'RESERVED' THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
        sold_at = CASE WHEN v_target_status = 'SOLD' THEN NOW() ELSE NULL END,
        qr_token_hash = v_qr_hash,
        legacy_serial = v_part.ticket_serial,
        updated_at = NOW()
    WHERE id = v_target_row.id;

    UPDATE participants
    SET ticket_code = v_target_row.ticket_code,
        legacy_ticket_serial = v_part.ticket_serial
    WHERE id = v_part.participant_id;

    INSERT INTO ticket_lifecycle_logs (
      event_id, ticket_id, ticket_code, previous_status, new_status,
      actor_type, actor_name, reason, metadata
    ) VALUES (
      p_event_id, v_target_row.id, v_target_row.ticket_code, 'AVAILABLE', v_target_status,
      'MIGRATION', '012_unified_500_ticket_inventory', 'Legacy >500 serial mapped preserving legacy_serial',
      jsonb_build_object('legacy_serial', v_part.ticket_serial, 'participant_id', v_part.participant_id)
    );

    v_reconciled_above_500 := v_reconciled_above_500 + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'active_participants', v_active_count,
    'newly_seeded_tickets', v_seeded_count,
    'reconciled_above_500', v_reconciled_above_500
  );
END;
$$;

REVOKE ALL ON FUNCTION seed_and_reconcile_500_tickets(UUID) FROM PUBLIC;

-- Execute idempotent seeding for active event if already seeded
DO $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT id INTO v_event_id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1;
  IF v_event_id IS NOT NULL THEN
    PERFORM seed_and_reconcile_500_tickets(v_event_id);
  END IF;
END;
$$;
