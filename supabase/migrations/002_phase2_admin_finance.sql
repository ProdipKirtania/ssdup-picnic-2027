-- ============================================================================
-- SSDuP Picnic Management Platform - Phase 2 Admin, RBAC & Finance Schema
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ROLES, PERMISSIONS & ADMIN USERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY CHECK (code IN ('SUPER_ADMIN', 'COMMITTEE', 'VOLUNTEER')),
  label_bn TEXT NOT NULL,
  description_bn TEXT NOT NULL
);

INSERT INTO roles (code, label_bn, description_bn) VALUES
  ('SUPER_ADMIN', 'সুপার অ্যাডমিন', 'সকল মডিউল, অর্থ ও সিস্টেম কনফিগারেশনের পূর্ণ নিয়ন্ত্রণ'),
  ('COMMITTEE', 'কমিটি সদস্য', 'নির্ধারিত অনুমতি অনুযায়ী নিবন্ধন, পেমেন্ট যাচাই ও পরিচালনা'),
  ('VOLUNTEER', 'স্বেচ্ছাসেবক', 'শুধুমাত্র ইভেন্ট-ডে পরিচালনা (আর্থিক তথ্য ব্যতীত)')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY,
  label_bn TEXT NOT NULL
);

INSERT INTO permissions (code, label_bn) VALUES
  ('REGISTRATION', 'নিবন্ধন ও অ্যাসিস্টেড নিবন্ধন'),
  ('PAYMENT_ENTRY', 'পেমেন্ট এন্ট্রি ও নগদ সংগ্রহ'),
  ('PAYMENT_VERIFY', 'ডিজিটাল পেমেন্ট যাচাই'),
  ('PAPER_BOOK', 'পেপার বুক (৫০১–১০০০) ডিজিটাইজেশন'),
  ('TICKET_PRINT', 'টিকিট প্রিন্ট ও রিপ্রিন্ট'),
  ('TRANSPORT', 'বাস ও পরিবহন ব্যবস্থাপনা'),
  ('REPORTS', 'আর্থিক ও সার্বিক রিপোর্ট'),
  ('COMMUNICATION', 'যোগাযোগ ও নোটিশ')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name_bn TEXT NOT NULL,
  phone TEXT,
  role_code TEXT NOT NULL REFERENCES roles(code),
  permissions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. EXTEND REGISTRATIONS & PAYMENTS FOR COLLECTOR / AUDIT TRACEABILITY
-- ----------------------------------------------------------------------------
ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_name TEXT,
  ADD COLUMN IF NOT EXISTS void_reason TEXT;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS collected_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS collected_by_name TEXT,
  ADD COLUMN IF NOT EXISTS verified_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_by_name TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS parent_payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT;

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_check;
ALTER TABLE payments ADD CONSTRAINT payments_method_check
  CHECK (method IN ('CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER', 'SPONSORED'));

-- ----------------------------------------------------------------------------
-- 3. PAYMENT VERIFICATIONS, CASH LEDGER & TREASURER HANDOVERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payment_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  payment_id UUID NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('VERIFIED', 'REJECTED')),
  reason TEXT,
  verified_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cash_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  collector_user_id TEXT NOT NULL,
  collector_name_bn TEXT NOT NULL,
  payment_id UUID REFERENCES payments(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('COLLECTION', 'ADJUSTMENT', 'REVERSAL')),
  amount INTEGER NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_ledger_collector ON cash_ledger (event_id, collector_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS cash_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL,
  from_name_bn TEXT NOT NULL,
  to_user_id TEXT,
  to_name_bn TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  notes TEXT,
  confirmed_by_name TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cash_handovers_event ON cash_handovers (event_id, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. DONATIONS / SPONSORSHIPS & EXPENSES (SEPARATE FROM TICKET REVENUE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  donor_name TEXT NOT NULL,
  phone TEXT,
  category TEXT NOT NULL CHECK (category IN ('DONATION', 'SPONSORSHIP')),
  method TEXT NOT NULL CHECK (method IN ('CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  reference TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
  void_reason TEXT,
  recorded_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('TRANSPORT', 'FOOD', 'PRINTING', 'VENUE', 'SOUND_STAGE', 'RAFFLE', 'MISC')),
  title_bn TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  paid_by TEXT NOT NULL,
  voucher_no TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
  void_reason TEXT,
  recorded_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 5. PAPER BOOK MANAGEMENT (501-1000)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ticket_books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  book_code TEXT NOT NULL,
  start_serial INTEGER NOT NULL CHECK (start_serial BETWEEN 501 AND 1000),
  end_serial INTEGER NOT NULL CHECK (end_serial BETWEEN 501 AND 1000 AND end_serial >= start_serial),
  assigned_to_name TEXT NOT NULL,
  assigned_to_phone TEXT,
  status TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'RETURNED', 'RECONCILED')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, book_code)
);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY ON PHASE 2 TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_books ENABLE ROW LEVEL SECURITY;

-- No direct public policies; all access goes via server-side RBAC + service role / authenticated checks.

-- ----------------------------------------------------------------------------
-- 7. SPECIFIC SERIAL ALLOCATION FOR PAPER BOOK (501-1000)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION allocate_specific_serial(
  p_event_id UUID,
  p_serial_number INTEGER,
  p_participant_id UUID
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_serial_id UUID;
  v_status TEXT;
BEGIN
  IF p_serial_number < 501 OR p_serial_number > 1000 THEN
    RAISE EXCEPTION 'INVALID_PAPER_SERIAL: %', p_serial_number;
  END IF;

  SELECT id, status INTO v_serial_id, v_status
  FROM ticket_serials
  WHERE event_id = p_event_id
    AND serial_number = p_serial_number
    AND channel_pool = 'PAPER_BOOK'
  FOR UPDATE;

  IF v_serial_id IS NULL THEN
    RAISE EXCEPTION 'SERIAL_NOT_FOUND: %', p_serial_number;
  END IF;

  IF v_status <> 'AVAILABLE' THEN
    RAISE EXCEPTION 'SERIAL_ALREADY_USED: %', p_serial_number;
  END IF;

  UPDATE ticket_serials
  SET status = 'ALLOCATED',
      participant_id = p_participant_id,
      allocated_at = NOW()
  WHERE id = v_serial_id;

  UPDATE participants
  SET ticket_serial = p_serial_number
  WHERE id = p_participant_id;

  RETURN p_serial_number;
END;
$$;

REVOKE ALL ON FUNCTION allocate_specific_serial(UUID, INTEGER, UUID) FROM PUBLIC;
