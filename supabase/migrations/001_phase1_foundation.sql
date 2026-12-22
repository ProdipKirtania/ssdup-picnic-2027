-- ============================================================================
-- SSDuP Picnic Management Platform - Phase 1 Database Foundation
-- Event: সার্বজনীন আনন্দ ভ্রমণ ২০২৭
-- Security: RLS enabled on all tables; public access via SECURITY DEFINER RPCs
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. EVENTS & PUBLIC SETTINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title_bn TEXT NOT NULL,
  organizer_bn TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_date_bn TEXT NOT NULL,
  venue_bn TEXT NOT NULL,
  venue_facebook_url TEXT,
  venue_map_url TEXT,
  expected_min INTEGER NOT NULL DEFAULT 300,
  expected_max INTEGER NOT NULL DEFAULT 1000,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  registration_open BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  hero_subtitle_bn TEXT NOT NULL,
  hero_cover_url TEXT NOT NULL DEFAULT '/images/apon-bhubon/hero-cover.jpg',
  bkash_pra_number TEXT NOT NULL,
  nagad_number TEXT,
  rocket_number TEXT,
  age_boundaries_approved BOOLEAN NOT NULL DEFAULT FALSE,
  helpline_contacts JSONB NOT NULL DEFAULT '[]'::jsonb,
  schedule_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  food_activities JSONB NOT NULL DEFAULT '{}'::jsonb,
  notices JSONB NOT NULL DEFAULT '[]'::jsonb,
  faqs JSONB NOT NULL DEFAULT '[]'::jsonb,
  sponsors JSONB NOT NULL DEFAULT '[]'::jsonb,
  gallery_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fee_structures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label_bn TEXT NOT NULL,
  age_range_note_bn TEXT NOT NULL,
  min_age INTEGER,
  max_age INTEGER,
  fee_amount INTEGER NOT NULL CHECK (fee_amount >= 0),
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, code),
  CONSTRAINT chk_min_max_age CHECK (min_age IS NULL OR max_age IS NULL OR min_age <= max_age)
);

-- ----------------------------------------------------------------------------
-- 2. FAMILIES, REGISTRATIONS & PARTICIPANTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  tracking_code TEXT NOT NULL UNIQUE,
  primary_phone TEXT NOT NULL,
  primary_address TEXT NOT NULL,
  total_members INTEGER NOT NULL DEFAULT 1 CHECK (total_members >= 1),
  total_fee INTEGER NOT NULL DEFAULT 0 CHECK (total_fee >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_families_event_phone ON families (event_id, primary_phone);

CREATE TABLE IF NOT EXISTS registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE RESTRICT,
  channel TEXT NOT NULL CHECK (channel IN ('ONLINE_SELF', 'BOOTH_DIGITAL', 'WALK_IN', 'OFFLINE_BOOK')),
  registration_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (registration_status IN ('DRAFT', 'PENDING', 'CONFIRMED', 'REJECTED', 'VOID')),
  payment_status TEXT NOT NULL DEFAULT 'UNPAID'
    CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID', 'PENDING_VERIFICATION', 'REJECTED', 'FREE', 'REFUND_PENDING', 'REFUNDED', 'VOID')),
  total_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount INTEGER NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  client_request_id TEXT UNIQUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registrations_event_status ON registrations (event_id, registration_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_registrations_family ON registrations (family_id);

CREATE TABLE IF NOT EXISTS participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE RESTRICT,
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE RESTRICT,
  member_order INTEGER NOT NULL DEFAULT 1,
  name TEXT NOT NULL,
  age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 120)),
  age_category_code TEXT NOT NULL,
  age_category_label_bn TEXT NOT NULL,
  fee_snapshot INTEGER NOT NULL CHECK (fee_snapshot >= 0),
  food_preference TEXT NOT NULL CHECK (food_preference IN ('আমিষ', 'নিরামিষ')),
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  tshirt_size TEXT NOT NULL DEFAULT 'NONE' CHECK (tshirt_size IN ('S', 'M', 'L', 'XL', 'XXL', 'NONE')),
  special_needs TEXT,
  remarks TEXT,
  ticket_serial INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, ticket_serial)
);

CREATE INDEX IF NOT EXISTS idx_participants_event_phone ON participants (event_id, phone);
CREATE INDEX IF NOT EXISTS idx_participants_family ON participants (family_id);

-- ----------------------------------------------------------------------------
-- 3. SERIAL NUMBER POOL (ATOMIC ALLOCATION: 001-400, 401-500, 501-1000)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ticket_serials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  serial_number INTEGER NOT NULL CHECK (serial_number BETWEEN 1 AND 1000),
  channel_pool TEXT NOT NULL CHECK (channel_pool IN ('ONLINE_BOOTH', 'WALK_IN', 'PAPER_BOOK')),
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'ALLOCATED', 'VOID')),
  participant_id UUID REFERENCES participants(id) ON DELETE RESTRICT,
  allocated_at TIMESTAMPTZ,
  voided_at TIMESTAMPTZ,
  UNIQUE (event_id, serial_number)
);

CREATE INDEX IF NOT EXISTS idx_ticket_serials_pool_status ON ticket_serials (event_id, channel_pool, status, serial_number);

-- ----------------------------------------------------------------------------
-- 4. PAYMENTS (NO PERMANENT DELETE; AUDITABLE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  registration_id UUID NOT NULL REFERENCES registrations(id) ON DELETE RESTRICT,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE RESTRICT,
  method TEXT NOT NULL CHECK (method IN ('CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER', 'SPONSORED')),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  sender_phone TEXT,
  trx_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'VOID', 'REFUNDED')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_trx
  ON payments (event_id, lower(trx_id))
  WHERE trx_id IS NOT NULL AND status <> 'VOID';

CREATE INDEX IF NOT EXISTS idx_payments_registration ON payments (registration_id);

-- ----------------------------------------------------------------------------
-- 5. AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES events(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_created ON audit_logs (event_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
ALTER TABLE registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_serials ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read access ONLY for active event metadata and fee tiers
DROP POLICY IF EXISTS "Public read active events" ON events;
CREATE POLICY "Public read active events" ON events
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active event_settings" ON event_settings;
CREATE POLICY "Public read active event_settings" ON event_settings
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM events e WHERE e.id = event_settings.event_id AND e.is_active = TRUE));

DROP POLICY IF EXISTS "Public read active fee_structures" ON fee_structures;
CREATE POLICY "Public read active fee_structures" ON fee_structures
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- Sensitive tables have NO direct anon/public policies (blocked by default RLS)

-- ----------------------------------------------------------------------------
-- 7. ATOMIC SERIAL ALLOCATION & PUBLIC REGISTRATION RPCs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION seed_event_serials(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO ticket_serials (event_id, serial_number, channel_pool, status)
  SELECT
    p_event_id,
    s,
    CASE
      WHEN s BETWEEN 1 AND 400 THEN 'ONLINE_BOOTH'
      WHEN s BETWEEN 401 AND 500 THEN 'WALK_IN'
      ELSE 'PAPER_BOOK'
    END,
    'AVAILABLE'
  FROM generate_series(1, 1000) AS s
  ON CONFLICT (event_id, serial_number) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION allocate_next_serial(
  p_event_id UUID,
  p_pool TEXT,
  p_participant_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_serial_id UUID;
  v_serial_number INTEGER;
BEGIN
  SELECT id, serial_number
  INTO v_serial_id, v_serial_number
  FROM ticket_serials
  WHERE event_id = p_event_id
    AND channel_pool = p_pool
    AND status = 'AVAILABLE'
  ORDER BY serial_number ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_serial_id IS NULL THEN
    RAISE EXCEPTION 'SERIAL_POOL_EXHAUSTED: %', p_pool;
  END IF;

  UPDATE ticket_serials
  SET status = 'ALLOCATED',
      participant_id = p_participant_id,
      allocated_at = NOW()
  WHERE id = v_serial_id;

  UPDATE participants
  SET ticket_serial = v_serial_number
  WHERE id = p_participant_id;

  RETURN v_serial_number;
END;
$$;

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
  v_remaining_online INTEGER;
BEGIN
  SELECT * INTO v_event FROM events WHERE slug = p_event_slug AND is_active = TRUE LIMIT 1;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_settings FROM event_settings WHERE event_id = v_event.id LIMIT 1;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'code', code,
      'label_bn', label_bn,
      'age_range_note_bn', age_range_note_bn,
      'min_age', min_age,
      'max_age', max_age,
      'fee_amount', fee_amount,
      'is_free', is_free,
      'sort_order', sort_order
    ) ORDER BY sort_order ASC
  ), '[]'::jsonb)
  INTO v_fees
  FROM fee_structures
  WHERE event_id = v_event.id AND is_active = TRUE;

  SELECT COUNT(*) INTO v_total_families
  FROM registrations
  WHERE event_id = v_event.id AND registration_status NOT IN ('REJECTED', 'VOID');

  SELECT COUNT(*) INTO v_total_participants
  FROM participants p
  JOIN registrations r ON r.id = p.registration_id
  WHERE p.event_id = v_event.id AND r.registration_status NOT IN ('REJECTED', 'VOID');

  SELECT COUNT(*) INTO v_remaining_online
  FROM ticket_serials
  WHERE event_id = v_event.id AND channel_pool = 'ONLINE_BOOTH' AND status = 'AVAILABLE';

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event.id,
      'slug', v_event.slug,
      'title_bn', v_event.title_bn,
      'organizer_bn', v_event.organizer_bn,
      'event_date', v_event.event_date,
      'event_date_bn', v_event.event_date_bn,
      'venue_bn', v_event.venue_bn,
      'venue_facebook_url', v_event.venue_facebook_url,
      'venue_map_url', v_event.venue_map_url,
      'expected_min', v_event.expected_min,
      'expected_max', v_event.expected_max,
      'registration_open', v_event.registration_open
    ),
    'settings', jsonb_build_object(
      'hero_subtitle_bn', v_settings.hero_subtitle_bn,
      'hero_cover_url', v_settings.hero_cover_url,
      'bkash_pra_number', v_settings.bkash_pra_number,
      'nagad_number', v_settings.nagad_number,
      'rocket_number', v_settings.rocket_number,
      'age_boundaries_approved', v_settings.age_boundaries_approved,
      'helpline_contacts', v_settings.helpline_contacts,
      'schedule_items', v_settings.schedule_items,
      'food_activities', v_settings.food_activities,
      'notices', v_settings.notices,
      'faqs', v_settings.faqs,
      'sponsors', v_settings.sponsors,
      'gallery_items', v_settings.gallery_items
    ),
    'fee_structures', v_fees,
    'stats', jsonb_build_object(
      'total_families', v_total_families,
      'total_participants', v_total_participants,
      'remaining_online_serials', v_remaining_online
    )
  );
END;
$$;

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
  v_payment_method TEXT;
  v_payment_amount INTEGER;
  v_trx_id TEXT;
  v_sender_phone TEXT;
  v_payment_status TEXT;
  v_reg_status TEXT := 'PENDING';
  v_participant_id UUID;
  v_serial INTEGER;
  v_participants_out JSONB := '[]'::jsonb;
  v_idx INTEGER := 0;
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
        'id', id,
        'name', name,
        'age', age,
        'age_category_code', age_category_code,
        'age_category_label_bn', age_category_label_bn,
        'fee_snapshot', fee_snapshot,
        'food_preference', food_preference,
        'tshirt_size', tshirt_size,
        'ticket_serial', ticket_serial
      ) ORDER BY member_order ASC), '[]'::jsonb)
      INTO v_participants_out
      FROM participants
      WHERE registration_id = v_existing_reg.id;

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

  -- Generate unique tracking code e.g. ANV27-XXXXXX
  LOOP
    v_tracking_code := 'ANV27-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM families WHERE tracking_code = v_tracking_code);
  END LOOP;

  -- Pre-validate members and compute total server-side from fee_structures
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
  ELSIF v_payment_method IN ('BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_event.id AND lower(trx_id) = lower(v_trx_id) AND status <> 'VOID'
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
    v_payment_status := 'PENDING_VERIFICATION';
    v_reg_status := 'PENDING';
  ELSE
    v_payment_status := 'UNPAID';
    v_reg_status := 'PENDING';
  END IF;

  INSERT INTO families (event_id, tracking_code, primary_phone, primary_address, total_members, total_fee)
  VALUES (v_event.id, v_tracking_code, v_primary_phone, v_primary_address, v_member_count, v_total_amount)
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

    INSERT INTO participants (
      event_id, family_id, registration_id, member_order,
      name, age, age_category_code, age_category_label_bn, fee_snapshot,
      food_preference, phone, address, tshirt_size, special_needs, remarks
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
      NULLIF(TRIM(v_member->>'remarks'), '')
    )
    RETURNING id INTO v_participant_id;

    v_serial := allocate_next_serial(v_event.id, 'ONLINE_BOOTH', v_participant_id);

    v_participants_out := v_participants_out || jsonb_build_object(
      'id', v_participant_id,
      'name', TRIM(v_member->>'name'),
      'age', NULLIF(TRIM(v_member->>'age'), '')::INTEGER,
      'age_category_code', v_fee_row.code,
      'age_category_label_bn', v_fee_row.label_bn,
      'fee_snapshot', v_fee_row.fee_amount,
      'food_preference', v_member->>'food_preference',
      'tshirt_size', COALESCE(NULLIF(TRIM(v_member->>'tshirt_size'), ''), 'NONE'),
      'ticket_serial', v_serial
    );
  END LOOP;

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
    'id', id,
    'name', name,
    'age_category_label_bn', age_category_label_bn,
    'fee_snapshot', fee_snapshot,
    'food_preference', food_preference,
    'tshirt_size', tshirt_size,
    'ticket_serial', ticket_serial
  ) ORDER BY member_order ASC), '[]'::jsonb)
  INTO v_participants
  FROM participants
  WHERE registration_id = v_reg.id;

  RETURN jsonb_build_object(
    'tracking_code', v_family.tracking_code,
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

REVOKE ALL ON FUNCTION allocate_next_serial(UUID, TEXT, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION seed_event_serials(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_event_summary(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION register_family(JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION lookup_registration_status(TEXT, TEXT) TO anon, authenticated;
