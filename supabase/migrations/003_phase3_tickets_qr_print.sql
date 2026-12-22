-- ============================================================================
-- SSDuP Picnic Management Platform - Phase 3 Tickets, QR Tokens & A4 Print
-- ============================================================================

CREATE TABLE IF NOT EXISTS tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE,
  ticket_serial INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('ONLINE_SELF', 'BOOTH_DIGITAL', 'WALK_IN', 'OFFLINE_BOOK')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  revoked_reason TEXT,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS qr_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  ticket_id UUID NOT NULL UNIQUE REFERENCES tickets(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL UNIQUE REFERENCES participants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qr_tokens_hash ON qr_tokens (token_hash, status);

CREATE TABLE IF NOT EXISTS print_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  batch_type TEXT NOT NULL CHECK (batch_type IN ('DIGITAL_BULK', 'PAPER_BOOK_BLANK')),
  serial_start INTEGER,
  serial_end INTEGER,
  filter_channel TEXT,
  filter_payment_status TEXT,
  ticket_count INTEGER NOT NULL CHECK (ticket_count >= 1),
  printed_by_user_id TEXT,
  printed_by_name TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ticket_reprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  ticket_serial INTEGER NOT NULL,
  reason TEXT NOT NULL,
  reprinted_by_user_id TEXT,
  reprinted_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE qr_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE print_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_reprints ENABLE ROW LEVEL SECURITY;
