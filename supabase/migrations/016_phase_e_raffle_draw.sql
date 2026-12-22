-- ============================================================================
-- Migration 016 (Phase E): Cryptographic Raffle / Lucky Draw Engine
-- Audit-logged pool locking (SHA-256 hash), no double-win constraint,
-- redraw tracking, and strict RLS (server/service_role only).
-- ============================================================================

CREATE TABLE IF NOT EXISTS raffle_draws (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  draw_mode TEXT NOT NULL DEFAULT 'SINGLE_STAGE'
    CHECK (draw_mode IN ('SINGLE_STAGE', 'BATCH_CATEGORY', 'TIER_ALL')),
  include_under_3 BOOLEAN NOT NULL DEFAULT FALSE,
  include_committee BOOLEAN NOT NULL DEFAULT TRUE,
  include_unpaid BOOLEAN NOT NULL DEFAULT FALSE,
  pool_hash_sha256 TEXT NOT NULL,
  eligible_count INTEGER NOT NULL CHECK (eligible_count >= 0),
  status TEXT NOT NULL DEFAULT 'LOCKED'
    CHECK (status IN ('LOCKED', 'COMPLETED', 'CANCELLED')),
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_raffle_draws_event_created
  ON raffle_draws (event_id, created_at DESC);

CREATE TABLE IF NOT EXISTS raffle_winners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  draw_id UUID NOT NULL REFERENCES raffle_draws(id) ON DELETE CASCADE,
  prize_rank INTEGER NOT NULL CHECK (prize_rank >= 1),
  prize_title_bn TEXT NOT NULL,
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE RESTRICT,
  ticket_inventory_id UUID NULL REFERENCES ticket_inventory(id) ON DELETE SET NULL,
  ticket_code TEXT NOT NULL,
  ticket_serial INTEGER NOT NULL,
  winner_name_bn TEXT NOT NULL,
  tracking_code TEXT NOT NULL,
  ticket_type_bn TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'REDRAWN_VOID')),
  redraw_reason TEXT NOT NULL DEFAULT '',
  drawn_by_name TEXT NOT NULL,
  drawn_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_raffle_unique_active_winner
  ON raffle_winners (event_id, participant_id)
  WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_raffle_winners_draw
  ON raffle_winners (draw_id, prize_rank ASC);

ALTER TABLE raffle_draws ENABLE ROW LEVEL SECURITY;
ALTER TABLE raffle_winners ENABLE ROW LEVEL SECURITY;
