-- ============================================================================
-- Migration 024 (Accounting Phase 5): RBAC, RLS Hardening, Audit Indexes &
-- Permission Catalogue Alignment
-- ============================================================================

-- 1. Register FINANCE_SETTINGS permission and grant to SUPER_ADMIN by default
INSERT INTO permissions (code, label_bn) VALUES
  ('FINANCE_SETTINGS', 'আর্থিক সেটিংস ও খরচের খাত নিয়ন্ত্রণ')
ON CONFLICT (code) DO UPDATE
  SET label_bn = EXCLUDED.label_bn;

UPDATE role_permissions
SET permissions = (
  SELECT ARRAY(
    SELECT DISTINCT unnest(COALESCE(permissions, ARRAY[]::TEXT[]) || ARRAY['FINANCE_SETTINGS'])
  )
),
updated_at = NOW()
WHERE role_code = 'SUPER_ADMIN';

UPDATE role_permissions
SET permissions = (
  SELECT ARRAY(
    SELECT DISTINCT unnest(COALESCE(permissions, ARRAY[]::TEXT[]) || ARRAY['REPORTS'])
  )
),
updated_at = NOW()
WHERE role_code = 'HISHAB';

-- 2. Ensure RLS is enabled on all financial, operational, and RBAC tables
ALTER TABLE IF EXISTS payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS payment_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cash_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS cash_handovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS sponsorships ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS sponsorship_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS other_incomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS financial_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS role_permissions ENABLE ROW LEVEL SECURITY;

-- 3. Explicit service_role-only policies (no permissive anon/authenticated policies)
DO $$
DECLARE
  v_table TEXT;
  v_pol TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'payments',
    'payment_verifications',
    'cash_ledger',
    'cash_handovers',
    'donations',
    'sponsorships',
    'sponsorship_payments',
    'expense_categories',
    'expenses',
    'other_incomes',
    'financial_settings',
    'audit_logs',
    'users',
    'roles',
    'permissions',
    'role_permissions'
  ]
  LOOP
    IF to_regclass('public.' || v_table) IS NOT NULL THEN
      v_pol := 'service_role_full_' || v_table;
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = v_table AND policyname = v_pol
      ) THEN
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)',
          v_pol,
          v_table
        );
      END IF;
    END IF;
  END LOOP;
END;
$$;

-- 4. Lock down internal trigger/RPC helpers from public/anon/authenticated
DO $$
BEGIN
  IF to_regprocedure('public.fn_payments_before_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.fn_payments_before_insert() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.fn_cash_ledger_before_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.fn_cash_ledger_before_insert() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.fn_cash_handovers_before_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.fn_cash_handovers_before_insert() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.fn_donations_before_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.fn_donations_before_insert() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.fn_expenses_before_insert()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.fn_expenses_before_insert() FROM PUBLIC, anon, authenticated;
  END IF;
END;
$$;

-- 5. Performance & Audit Trail query indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_event_action_created
  ON audit_logs (event_id, action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_event_approval_status
  ON expenses (event_id, approval_status, status);

CREATE INDEX IF NOT EXISTS idx_donations_event_ver_status
  ON donations (event_id, verification_status, status);

CREATE INDEX IF NOT EXISTS idx_sponsorship_payments_ver_status
  ON sponsorship_payments (event_id, sponsorship_id, verification_status);
