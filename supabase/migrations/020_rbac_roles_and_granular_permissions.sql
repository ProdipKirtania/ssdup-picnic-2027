-- ============================================================================
-- Migration 020: New User Roles (HISHAB, TICKET_ASSISTANT) & Granular RBAC
-- - Adds HISHAB and TICKET_ASSISTANT roles
-- - Introduces role_permissions table for configurable per-role checkbox permissions
-- - Adds phone + auth_email + permission_mode ('ROLE_DEFAULT' | 'CUSTOM') on users
-- - Allows mobile-number or email login and per-user permission overrides
-- ============================================================================

-- 1. Expand roles CHECK constraint safely and seed new roles
ALTER TABLE roles DROP CONSTRAINT IF EXISTS roles_code_check;
ALTER TABLE roles
  ADD CONSTRAINT roles_code_check
  CHECK (code IN ('SUPER_ADMIN', 'COMMITTEE', 'VOLUNTEER', 'HISHAB', 'TICKET_ASSISTANT'));

INSERT INTO roles (code, label_bn, description_bn) VALUES
  ('HISHAB', 'হিসাব (Accounts)', 'শুধুমাত্র অর্থ, পেমেন্ট যাচাই, ক্যাশ সংগ্রহ, হ্যান্ডওভার, খরচ ও অনুদান পরিচালনা'),
  ('TICKET_ASSISTANT', 'টিকিট অ্যাসিস্ট্যান্ট', 'পরিবার ও অংশগ্রহণকারী নিবন্ধন, সহায়তাকারী নিবন্ধন ও টিকিট অনুসন্ধান')
ON CONFLICT (code) DO UPDATE
  SET label_bn = EXCLUDED.label_bn,
      description_bn = EXCLUDED.description_bn;

-- 2. Register granular permission catalogue in permissions table
INSERT INTO permissions (code, label_bn) VALUES
  ('DASHBOARD', 'ড্যাশবোর্ড প্রবেশাধিকার'),
  ('DASHBOARD_OPS', 'ড্যাশবোর্ড নিবন্ধন ও কার্যক্রম তথ্য'),
  ('DASHBOARD_FINANCE', 'ড্যাশবোর্ড আর্থিক সারসংক্ষেপ'),
  ('FINANCE_DASHBOARD', 'ফিন্যান্স ড্যাশবোর্ড'),
  ('PAYMENT_VERIFY', 'ডিজিটাল পেমেন্ট যাচাই'),
  ('PAYMENT_ENTRY', 'নগদ সংগ্রহ ও পেমেন্ট এন্ট্রি'),
  ('CASH_HANDOVER', 'ক্যাশ হ্যান্ডওভার'),
  ('FINANCE_EXPENSES', 'খরচ ব্যবস্থাপনা'),
  ('FINANCE_DONATIONS', 'অনুদান ও স্পন্সরশিপ'),
  ('REPORTS', 'রিপোর্ট ও আর্থিক এক্সপোর্ট'),
  ('REGISTRATION', 'নিবন্ধন ও অংশগ্রহণকারী ব্যবস্থাপনা'),
  ('ASSISTED_REGISTRATION', 'বুথ / ওয়াক-ইন সহায়তাকারী নিবন্ধন'),
  ('TICKET_SEARCH', 'টিকিট অনুসন্ধান'),
  ('TICKET_PRINT', 'টিকিট ও A4 প্রিন্ট'),
  ('PAPER_BOOK', 'পেপার বুক ডিজিটাইজেশন'),
  ('CHECKIN', 'ইভেন্ট-ডে চেক-ইন ও ফুড কুপন'),
  ('TRANSPORT', 'বাস ও পরিবহন ব্যবস্থাপনা'),
  ('RAFFLE', 'র‍্যাফল ড্র ও পুরস্কার'),
  ('COMMITTEE_MANAGE', 'কমিটি পরিচালনা'),
  ('FOOD_ACTIVITIES_MANAGE', 'খাবার ও কার্যক্রম পরিচালনা'),
  ('COMMUNICATION', 'যোগাযোগ ও নোটিশ'),
  ('AUDIT_LOGS', 'অডিট লগ'),
  ('SYSTEM_SETTINGS', 'সিস্টেম সেটিংস ও ল্যান্ডিং ছবি')
ON CONFLICT (code) DO UPDATE
  SET label_bn = EXCLUDED.label_bn;

-- 3. Configurable role_permissions matrix (editable by Super Admin without redeploy)
CREATE TABLE IF NOT EXISTS role_permissions (
  role_code TEXT PRIMARY KEY REFERENCES roles(code) ON DELETE CASCADE,
  permissions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  updated_by_id UUID NULL,
  updated_by_name TEXT NOT NULL DEFAULT 'System',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;

INSERT INTO role_permissions (role_code, permissions, updated_by_name) VALUES
  (
    'SUPER_ADMIN',
    ARRAY[
      'DASHBOARD','DASHBOARD_OPS','DASHBOARD_FINANCE',
      'FINANCE_DASHBOARD','PAYMENT_VERIFY','PAYMENT_ENTRY','CASH_HANDOVER','FINANCE_EXPENSES','FINANCE_DONATIONS','REPORTS',
      'REGISTRATION','ASSISTED_REGISTRATION','TICKET_SEARCH','TICKET_PRINT','PAPER_BOOK',
      'CHECKIN','TRANSPORT','RAFFLE',
      'COMMITTEE_MANAGE','FOOD_ACTIVITIES_MANAGE','COMMUNICATION','AUDIT_LOGS','SYSTEM_SETTINGS'
    ],
    'Migration 020'
  ),
  (
    'COMMITTEE',
    ARRAY[
      'DASHBOARD','DASHBOARD_OPS','DASHBOARD_FINANCE',
      'FINANCE_DASHBOARD','PAYMENT_VERIFY','PAYMENT_ENTRY','CASH_HANDOVER','FINANCE_EXPENSES','FINANCE_DONATIONS','REPORTS',
      'REGISTRATION','ASSISTED_REGISTRATION','TICKET_SEARCH','TICKET_PRINT','PAPER_BOOK',
      'CHECKIN','TRANSPORT','RAFFLE',
      'COMMITTEE_MANAGE','FOOD_ACTIVITIES_MANAGE','COMMUNICATION','AUDIT_LOGS'
    ],
    'Migration 020'
  ),
  (
    'VOLUNTEER',
    ARRAY['DASHBOARD','DASHBOARD_OPS','CHECKIN'],
    'Migration 020'
  ),
  (
    'HISHAB',
    ARRAY[
      'DASHBOARD','DASHBOARD_FINANCE',
      'FINANCE_DASHBOARD','PAYMENT_VERIFY','PAYMENT_ENTRY','CASH_HANDOVER','FINANCE_EXPENSES','FINANCE_DONATIONS'
    ],
    'Migration 020'
  ),
  (
    'TICKET_ASSISTANT',
    ARRAY[
      'DASHBOARD','DASHBOARD_OPS',
      'REGISTRATION','ASSISTED_REGISTRATION','TICKET_SEARCH'
    ],
    'Migration 020'
  )
ON CONFLICT (role_code) DO NOTHING;

-- 4. Extend public.users for mobile-number login, custom overrides, and password audit
ALTER TABLE users
  ALTER COLUMN email DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_email TEXT,
  ADD COLUMN IF NOT EXISTS permission_mode TEXT NOT NULL DEFAULT 'ROLE_DEFAULT'
    CHECK (permission_mode IN ('ROLE_DEFAULT', 'CUSTOM')),
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_phone
  ON users (phone)
  WHERE phone IS NOT NULL AND TRIM(phone) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_auth_email
  ON users (LOWER(auth_email))
  WHERE auth_email IS NOT NULL AND TRIM(auth_email) <> '';

-- Existing COMMITTEE/SUPER_ADMIN rows keep CUSTOM or inherit cleanly; preserve explicit existing permissions
UPDATE users
SET auth_email = COALESCE(auth_email, email),
    permission_mode = CASE
      WHEN role_code = 'COMMITTEE' AND COALESCE(array_length(permissions, 1), 0) > 0 THEN 'CUSTOM'
      ELSE 'ROLE_DEFAULT'
    END
WHERE auth_email IS NULL;

-- 5. Server/RPC helper: resolves live effective permissions for a user
CREATE OR REPLACE FUNCTION resolve_user_effective_permissions(p_user_id UUID)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_role_perms TEXT[];
BEGIN
  SELECT * INTO v_user FROM users WHERE id = p_user_id LIMIT 1;
  IF NOT FOUND OR NOT v_user.is_active THEN
    RETURN ARRAY[]::TEXT[];
  END IF;

  IF v_user.role_code = 'SUPER_ADMIN' THEN
    SELECT permissions INTO v_role_perms FROM role_permissions WHERE role_code = 'SUPER_ADMIN';
    RETURN COALESCE(v_role_perms, ARRAY[]::TEXT[]);
  END IF;

  IF v_user.permission_mode = 'CUSTOM' THEN
    RETURN COALESCE(v_user.permissions, ARRAY[]::TEXT[]);
  END IF;

  SELECT permissions INTO v_role_perms FROM role_permissions WHERE role_code = v_user.role_code;
  RETURN COALESCE(v_role_perms, ARRAY[]::TEXT[]);
END;
$$;

REVOKE ALL ON FUNCTION resolve_user_effective_permissions(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION resolve_user_effective_permissions(UUID) TO service_role;
