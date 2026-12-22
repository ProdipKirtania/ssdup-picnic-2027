-- ============================================================================
-- SSDuP Picnic Management Platform - Phase 4: Transport, Check-in & Food Tokens
-- ============================================================================

-- 1. TRANSPORT BUSES
CREATE TABLE IF NOT EXISTS transport_buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  bus_number TEXT NOT NULL,
  bus_name_bn TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity >= 1 AND capacity <= 200),
  driver_name TEXT NOT NULL DEFAULT '',
  driver_phone TEXT NOT NULL DEFAULT '',
  captain_name TEXT NOT NULL DEFAULT '',
  captain_phone TEXT NOT NULL DEFAULT '',
  pickup_point_bn TEXT NOT NULL DEFAULT '',
  reporting_time_bn TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transport_buses_event_number
  ON transport_buses (event_id, LOWER(TRIM(bus_number)));

CREATE INDEX IF NOT EXISTS idx_transport_buses_order
  ON transport_buses (event_id, display_order);

-- 2. BUS SEAT ALLOCATIONS (One bus per participant; keep families together in app logic)
CREATE TABLE IF NOT EXISTS bus_seat_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  bus_id UUID NOT NULL REFERENCES transport_buses(id) ON DELETE CASCADE,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE,
  seat_label TEXT NOT NULL DEFAULT '',
  needs_special_assistance BOOLEAN NOT NULL DEFAULT FALSE,
  assistance_note TEXT NOT NULL DEFAULT '',
  allocated_by_user_id TEXT,
  allocated_by_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bus_allocations_bus ON bus_seat_allocations (bus_id);
CREATE INDEX IF NOT EXISTS idx_bus_allocations_family ON bus_seat_allocations (family_id);

-- 3. EVENT-DAY CHECK-INS, BUS ATTENDANCE & FOOD TOKEN REDEMPTIONS
CREATE TABLE IF NOT EXISTS event_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  check_type TEXT NOT NULL CHECK (
    check_type IN (
      'GATE_ARRIVAL',
      'BUS_GOING',
      'BUS_RETURN',
      'FOOD_BREAKFAST',
      'FOOD_LUNCH',
      'FOOD_SNACKS'
    )
  ),
  client_op_id TEXT NOT NULL UNIQUE,
  bus_id UUID REFERENCES transport_buses(id) ON DELETE SET NULL,
  food_preference_snapshot TEXT NOT NULL DEFAULT '',
  operator_user_id TEXT,
  operator_name TEXT NOT NULL,
  device_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_id, check_type)
);

CREATE INDEX IF NOT EXISTS idx_event_checkins_type ON event_checkins (event_id, check_type);
CREATE INDEX IF NOT EXISTS idx_event_checkins_participant ON event_checkins (participant_id);

-- Strict RLS: No anon/public policies (operational access via server-side RBAC APIs only)
ALTER TABLE transport_buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE bus_seat_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_checkins ENABLE ROW LEVEL SECURITY;
