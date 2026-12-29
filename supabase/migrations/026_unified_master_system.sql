-- ============================================================================
-- Migration 026: SSDuP Unified Master System
-- - 48-hour (2880 min) central booking reservation TTL & expiry protection
-- - Canonical booking_status + payment_deadline_at + expired_at + expiry_reason
-- - Centralized payment_methods Master Data (CASH, BKASH 01728837907, NAGAD inactive)
-- - Immutable receiving account snapshots & provider+account TrxID uniqueness
-- - Safe channel compatibility ('ONLINE', 'COMMITTEE_BOOTH', 'PAPERBOOK' + legacy)
-- ============================================================================

-- 1. Extend reservation TTL check to support 48 hours (2880 minutes) up to 7 days
ALTER TABLE public.event_settings
  DROP CONSTRAINT IF EXISTS event_settings_reservation_ttl_minutes_check;

ALTER TABLE public.event_settings
  ALTER COLUMN reservation_ttl_minutes SET DEFAULT 2880,
  ADD CONSTRAINT event_settings_reservation_ttl_minutes_check
    CHECK (reservation_ttl_minutes BETWEEN 5 AND 10080);

UPDATE public.event_settings
SET
  reservation_ttl_minutes = 2880,
  bkash_pra_number = '01728837907',
  nagad_number = NULL,
  updated_at = NOW();

-- 2. Extend registrations with explicit Booking Lifecycle columns & canonical channels
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS booking_status TEXT NOT NULL DEFAULT 'BOOKED',
  ADD COLUMN IF NOT EXISTS payment_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expiry_reason TEXT NOT NULL DEFAULT '';

ALTER TABLE public.registrations
  DROP CONSTRAINT IF EXISTS registrations_booking_status_check;

ALTER TABLE public.registrations
  ADD CONSTRAINT registrations_booking_status_check
    CHECK (booking_status IN ('BOOKED', 'PENDING_VERIFICATION', 'CONFIRMED', 'EXPIRED', 'CANCELLED'));

ALTER TABLE public.registrations
  DROP CONSTRAINT IF EXISTS registrations_channel_check;

ALTER TABLE public.registrations
  ADD CONSTRAINT registrations_channel_check
    CHECK (
      channel IN (
        'ONLINE',
        'COMMITTEE_BOOTH',
        'PAPERBOOK',
        'ONLINE_SELF',
        'BOOTH_DIGITAL',
        'WALK_IN',
        'OFFLINE_BOOK',
        'OFFLINE_PREPRINTED'
      )
    );

ALTER TABLE public.ticket_inventory
  DROP CONSTRAINT IF EXISTS ticket_inventory_sales_channel_check;

ALTER TABLE public.ticket_inventory
  ADD CONSTRAINT ticket_inventory_sales_channel_check
    CHECK (
      sales_channel IS NULL OR sales_channel IN (
        'ONLINE',
        'COMMITTEE_BOOTH',
        'PAPERBOOK',
        'ONLINE_SELF',
        'BOOTH_DIGITAL',
        'WALK_IN',
        'OFFLINE_BOOK',
        'OFFLINE_PREPRINTED'
      )
    );

-- Backfill booking_status & deadline cleanly on existing rows without touching history
UPDATE public.registrations
SET booking_status = CASE
    WHEN registration_status = 'VOID' THEN 'CANCELLED'
    WHEN registration_status = 'REJECTED' AND COALESCE(void_reason, '') = 'RESERVATION_EXPIRED' THEN 'EXPIRED'
    WHEN registration_status = 'REJECTED' THEN 'CANCELLED'
    WHEN registration_status = 'CONFIRMED' OR payment_status IN ('PAID', 'FREE') THEN 'CONFIRMED'
    WHEN payment_status = 'PENDING_VERIFICATION' THEN 'PENDING_VERIFICATION'
    ELSE 'BOOKED'
  END,
  payment_deadline_at = COALESCE(
    payment_deadline_at,
    created_at + INTERVAL '48 hours'
  );

-- 3. Payment Method Master Data Table
CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('CASH', 'MFS', 'BANK', 'OTHER')),
  provider_name TEXT NOT NULL,
  receiving_account_number TEXT NOT NULL DEFAULT '',
  account_holder_name TEXT NOT NULL DEFAULT '',
  account_type TEXT NOT NULL DEFAULT '',
  instructions_bn TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_by_name TEXT NOT NULL DEFAULT 'System',
  updated_by_name TEXT NOT NULL DEFAULT 'System',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, code)
);

ALTER TABLE public.payment_methods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active payment_methods" ON public.payment_methods;
CREATE POLICY "Public read active payment_methods" ON public.payment_methods
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- Seed Initial Master Data: CASH (Active), BKASH (01728837907 Active), NAGAD (Inactive until configured)
WITH ev AS (
  SELECT id FROM public.events WHERE slug = 'ananda-bhromon-2027' LIMIT 1
)
INSERT INTO public.payment_methods (
  event_id, code, name_bn, payment_type, provider_name,
  receiving_account_number, account_holder_name, account_type,
  instructions_bn, is_active, display_order, created_by_name, updated_by_name
)
SELECT ev.id, v.code, v.name_bn, v.payment_type, v.provider_name,
       v.receiving_account_number, v.account_holder_name, v.account_type,
       v.instructions_bn, v.is_active, v.display_order, 'System', 'System'
FROM ev
CROSS JOIN (
  VALUES
    (
      'CASH',
      'ক্যাশ',
      'CASH',
      'Cash Collection',
      '',
      '',
      '',
      'অনুমোদিত কমিটি বুথ অথবা কোষাধ্যক্ষের কাছে নগদ পরিশোধ করুন।',
      TRUE,
      1
    ),
    (
      'BKASH',
      'বিকাশ',
      'MFS',
      'bKash',
      '01728837907',
      'জনি পাল, কোষাধ্যক্ষ',
      'Personal',
      'উপরের নম্বরে বিকাশের মাধ্যমে টাকা পাঠানোর পর Transaction ID (TrxID) অবশ্যই প্রদান করুন। TrxID ছাড়া বিকাশ পেমেন্ট জমা দেওয়া যাবে না।',
      TRUE,
      2
    ),
    (
      'NAGAD',
      'নগদ',
      'MFS',
      'Nagad',
      '',
      '',
      '',
      'সুপার অ্যাডমিন কর্তৃক প্রাপক নম্বর যুক্ত হলে সক্রিয় হবে।',
      FALSE,
      3
    )
) AS v(code, name_bn, payment_type, provider_name, receiving_account_number, account_holder_name, account_type, instructions_bn, is_active, display_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.payment_methods pm
  WHERE pm.event_id = ev.id AND pm.code = v.code
);

-- 4. Extend payments with Master Data snapshots, BKASH method compatibility & verification fields
ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_method_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_method_check
    CHECK (method IN ('CASH', 'BKASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER', 'SPONSORED'));

ALTER TABLE IF EXISTS public.donations
  DROP CONSTRAINT IF EXISTS donations_method_check;

ALTER TABLE IF EXISTS public.donations
  ADD CONSTRAINT donations_method_check
    CHECK (method IN ('CASH', 'BKASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER'));

ALTER TABLE IF EXISTS public.sponsorship_payments
  DROP CONSTRAINT IF EXISTS sponsorship_payments_method_check;

ALTER TABLE IF EXISTS public.sponsorship_payments
  ADD CONSTRAINT sponsorship_payments_method_check
    CHECK (method IN ('CASH', 'BKASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER'));

ALTER TABLE IF EXISTS public.other_incomes
  DROP CONSTRAINT IF EXISTS other_incomes_method_check;

ALTER TABLE IF EXISTS public.other_incomes
  ADD CONSTRAINT other_incomes_method_check
    CHECK (method IN ('CASH', 'BKASH', 'BKASH_PRA', 'NAGAD', 'ROCKET', 'BANK', 'OTHER'));

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS receiving_account_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS receiving_holder_snapshot TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS overdue_flagged BOOLEAN NOT NULL DEFAULT FALSE;

DROP INDEX IF EXISTS idx_payments_unique_trx;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_trx
  ON public.payments (
    event_id,
    (CASE WHEN method = 'BKASH_PRA' THEN 'BKASH' ELSE method END),
    (COALESCE(receiving_account_snapshot, '')),
    lower(trx_id)
  )
  WHERE trx_id IS NOT NULL AND status NOT IN ('VOID', 'REJECTED');

-- 5. Hardened 48-hour expiry sweeper:
--    NEVER expires bookings that have PENDING_VERIFICATION or PARTIAL verified payments!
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
      UPDATE tickets
      SET status = 'REVOKED', revoked_reason = 'RESERVATION_EXPIRED', revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;

      UPDATE qr_tokens
      SET status = 'REVOKED', revoked_at = NOW()
      WHERE participant_id = v_rec.participant_id;
    END IF;

    INSERT INTO ticket_lifecycle_logs (
      event_id, ticket_id, ticket_code, previous_status, new_status,
      actor_type, actor_name, reason, metadata
    ) VALUES (
      p_event_id, v_rec.id, v_rec.ticket_code, 'RESERVED', 'AVAILABLE',
      'SYSTEM', 'sweep_expired_ticket_reservations', '48H_PAYMENT_DEADLINE_EXPIRED',
      jsonb_build_object(
        'previous_participant_id', v_rec.participant_id,
        'previous_registration_id', v_rec.registration_id
      )
    );

    IF v_rec.registration_id IS NOT NULL THEN
      v_affected_reg_ids := array_append(v_affected_reg_ids, v_rec.registration_id);
    END IF;

    v_released := v_released + 1;
  END LOOP;

  FOR v_reg_rec IN
    SELECT DISTINCT r.id
    FROM registrations r
    WHERE r.event_id = p_event_id
      AND r.id = ANY(v_affected_reg_ids)
      AND r.booking_status = 'BOOKED'
      AND r.payment_status = 'UNPAID'
      AND COALESCE(r.paid_amount, 0) = 0
      AND NOT EXISTS (
        SELECT 1 FROM ticket_inventory ti
        WHERE ti.registration_id = r.id
          AND ti.inventory_status IN ('RESERVED', 'SOLD')
      )
  LOOP
    UPDATE registrations
    SET booking_status = 'EXPIRED',
        registration_status = 'REJECTED',
        expired_at = NOW(),
        expiry_reason = '48H_PAYMENT_DEADLINE_EXPIRED',
        void_reason = 'RESERVATION_EXPIRED',
        updated_at = NOW()
    WHERE id = v_reg_rec.id;

    INSERT INTO audit_logs (
      event_id, actor_type, actor_name, action, entity_type, entity_id,
      module, details
    ) VALUES (
      p_event_id, 'SYSTEM', 'ReservationSweeper', 'BOOKING_EXPIRED',
      'registrations', v_reg_rec.id, 'TICKET',
      jsonb_build_object('reason', '48H_PAYMENT_DEADLINE_EXPIRED')
    );
  END LOOP;

  RETURN v_released;
END;
$$;

-- Rollback Guidance (Non-destructive reference):
-- DROP POLICY IF EXISTS "Public read active payment_methods" ON public.payment_methods;
-- ALTER TABLE public.registrations DROP COLUMN IF EXISTS booking_status, DROP COLUMN IF EXISTS payment_deadline_at, DROP COLUMN IF EXISTS expired_at, DROP COLUMN IF EXISTS expiry_reason;
