-- ============================================================================
-- Migration 023 (Accounting Phase 3): Donations, Sponsorships (Committed vs Received),
-- Dynamic Expense Categories & Approval Workflow, Other Income & Financial Settings
-- ============================================================================

-- 1. Extend donations (receipt_no, address, date, supporting doc, verification)
ALTER TABLE donations
  ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS donation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS receipt_no TEXT,
  ADD COLUMN IF NOT EXISTS supporting_doc_url TEXT,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'VERIFIED'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS verified_by_name TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_donations_unique_receipt
  ON donations (event_id, receipt_no)
  WHERE receipt_no IS NOT NULL;

CREATE OR REPLACE FUNCTION fn_donations_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NEW.donation_date IS NULL THEN
    NEW.donation_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
  END IF;
  IF NEW.receipt_no IS NULL OR trim(NEW.receipt_no) = '' THEN
    LOOP
      v_code := 'DON-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM donations WHERE event_id = NEW.event_id AND receipt_no = v_code);
    END LOOP;
    NEW.receipt_no := v_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_donations_before_insert ON donations;
CREATE TRIGGER trg_donations_before_insert
  BEFORE INSERT ON donations
  FOR EACH ROW
  EXECUTE FUNCTION fn_donations_before_insert();

-- 2. Dedicated Sponsorships & Sponsorship Payments (Committed vs Received)
CREATE TABLE IF NOT EXISTS sponsorships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sponsorship_code TEXT NOT NULL,
  sponsor_name TEXT NOT NULL,
  contact_person TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  sponsorship_category TEXT NOT NULL DEFAULT 'OTHER',
  committed_amount INTEGER NOT NULL CHECK (committed_amount > 0),
  sponsorship_date DATE NOT NULL DEFAULT CURRENT_DATE,
  agreement_doc_url TEXT,
  remarks TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
  void_reason TEXT,
  created_by_user_id TEXT,
  recorded_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, sponsorship_code)
);

CREATE TABLE IF NOT EXISTS sponsorship_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sponsorship_id UUID NOT NULL REFERENCES sponsorships(id) ON DELETE RESTRICT,
  receipt_no TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER')),
  trx_reference TEXT NOT NULL DEFAULT '',
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  supporting_doc_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  received_by_name TEXT NOT NULL,
  verified_by_name TEXT,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, receipt_no)
);

ALTER TABLE sponsorships ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsorship_payments ENABLE ROW LEVEL SECURITY;

-- 3. Dynamic Expense Categories & Sub-categories
CREATE TABLE IF NOT EXISTS expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  parent_id UUID REFERENCES expense_categories(id) ON DELETE CASCADE,
  name_bn TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, code)
);

ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;

-- Seed default categories for active event
DO $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT id INTO v_event_id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1;
  IF v_event_id IS NOT NULL THEN
    INSERT INTO expense_categories (event_id, code, name_bn, sort_order) VALUES
      (v_event_id, 'FOOD', 'খাবার ও ক্যাটারিং', 1),
      (v_event_id, 'TRANSPORT', 'বাস ও পরিবহন', 2),
      (v_event_id, 'VENUE', 'ভেন্যু ও ব্যবস্থাপনা', 3),
      (v_event_id, 'DECORATION', 'সাজসজ্জা (Decoration)', 4),
      (v_event_id, 'CULTURAL', 'সাংস্কৃতিক অনুষ্ঠান', 5),
      (v_event_id, 'SOUND_STAGE', 'সাউন্ড ও মঞ্চ', 6),
      (v_event_id, 'RAFFLE', 'খেলাধুলা ও পুরস্কার', 7),
      (v_event_id, 'PRINTING', 'প্রিন্টিং ও স্টেশনারি', 8),
      (v_event_id, 'MARKETING', 'প্রচার ও যোগাযোগ', 9),
      (v_event_id, 'VOLUNTEER', 'স্বেচ্ছাসেবক ব্যবস্থাপনা', 10),
      (v_event_id, 'PHOTOGRAPHY', 'ফটোগ্রাফি ও ভিডিও', 11),
      (v_event_id, 'MEDICAL', 'চিকিৎসা ও জরুরি', 12),
      (v_event_id, 'MISC', 'অন্যান্য খরচ', 13)
    ON CONFLICT (event_id, code) DO NOTHING;
  END IF;
END;
$$;

-- 4. Extend expenses with Approval Workflow, Subcategory, Vendor & Attachments
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_category_check;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS expense_code TEXT,
  ADD COLUMN IF NOT EXISTS expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES expense_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subcategory_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'CASH',
  ADD COLUMN IF NOT EXISTS paid_to_vendor TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS reference_no TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bill_attachment_url TEXT,
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'APPROVED'
    CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED', 'PAID')),
  ADD COLUMN IF NOT EXISTS created_by_user_id TEXT,
  ADD COLUMN IF NOT EXISTS updated_by_name TEXT,
  ADD COLUMN IF NOT EXISTS approved_by_user_id TEXT,
  ADD COLUMN IF NOT EXISTS approved_by_name TEXT,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- New expenses default to PENDING until approved
ALTER TABLE expenses ALTER COLUMN approval_status SET DEFAULT 'PENDING';

CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_unique_code
  ON expenses (event_id, expense_code)
  WHERE expense_code IS NOT NULL;

CREATE OR REPLACE FUNCTION fn_expenses_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_code TEXT;
BEGIN
  IF NEW.expense_date IS NULL THEN
    NEW.expense_date := (NOW() AT TIME ZONE 'Asia/Dhaka')::DATE;
  END IF;
  IF NEW.expense_code IS NULL OR trim(NEW.expense_code) = '' THEN
    LOOP
      v_code := 'EXP-' || to_char(CURRENT_DATE, 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3), 'hex'), 1, 5));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM expenses WHERE event_id = NEW.event_id AND expense_code = v_code);
    END LOOP;
    NEW.expense_code := v_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_before_insert ON expenses;
CREATE TRIGGER trg_expenses_before_insert
  BEFORE INSERT ON expenses
  FOR EACH ROW
  EXECUTE FUNCTION fn_expenses_before_insert();

-- 5. Other Approved Incomes
CREATE TABLE IF NOT EXISTS other_incomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  income_code TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  source_reference TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER')),
  trx_reference TEXT NOT NULL DEFAULT '',
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  verification_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'VOID')),
  void_reason TEXT,
  created_by_name TEXT NOT NULL,
  verified_by_name TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, income_code)
);

ALTER TABLE other_incomes ENABLE ROW LEVEL SECURITY;

-- 6. Financial Settings (Super Admin controlled)
CREATE TABLE IF NOT EXISTS financial_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  enabled_methods TEXT[] NOT NULL DEFAULT ARRAY['CASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK'],
  bkash_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  nagad_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  bank_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  receipt_prefix TEXT NOT NULL DEFAULT 'RCP',
  voucher_prefix TEXT NOT NULL DEFAULT 'VCH',
  allow_self_expense_approval BOOLEAN NOT NULL DEFAULT FALSE,
  allow_self_handover_confirm BOOLEAN NOT NULL DEFAULT FALSE,
  reporting_start_date DATE,
  reporting_end_date DATE,
  updated_by_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE financial_settings ENABLE ROW LEVEL SECURITY;
