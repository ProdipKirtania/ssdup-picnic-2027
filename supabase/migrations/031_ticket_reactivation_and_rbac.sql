-- ============================================================================
-- Migration 031: Ticket Reactivation (CANCELLED -> AVAILABLE) & Granular RBAC
-- Hardening
--
-- Requirements implemented:
--   1. New granular permissions:
--      TICKET_CANCEL, TICKET_REACTIVATE, TICKET_INVENTORY_MANAGE,
--      FINANCE_EXPENSE_APPROVE, USER_MANAGE, ROLE_PERMISSION_MANAGE
--   2. HISHAB hard restrictions: HISHAB can NEVER hold or be granted
--      ticket cancellation, reactivation, inventory management, or user/role admin
--      permissions (enforced in DB trigger + permission resolver + RPCs).
--   3. Idempotency column on ticket_lifecycle_logs for safe replay protection.
--   4. SECURITY DEFINER RPCs:
--      - assert_user_has_permission(UUID, TEXT)
--      - admin_reactivate_ticket_slot(...)
--      - admin_cancel_ticket_slot(...)
-- ============================================================================

-- 1. Register new granular permissions
INSERT INTO public.permissions (code, label_bn) VALUES
  ('TICKET_CANCEL', 'টিকিট ও নিবন্ধন বাতিল করা'),
  ('TICKET_REACTIVATE', 'বাতিল টিকিট পুনরায় সক্রিয় (Reactivate) করা'),
  ('TICKET_INVENTORY_MANAGE', '৫০০ টিকিট ইনভেন্টরি ও স্লট ব্যবস্থাপনা'),
  ('FINANCE_EXPENSE_APPROVE', 'খরচ অনুমোদন ও রিভিউ'),
  ('USER_MANAGE', 'অ্যাডমিন ও স্টাফ ইউজার অ্যাকাউন্ট পরিচালনা'),
  ('ROLE_PERMISSION_MANAGE', 'রোল ও স্ক্রিনভিত্তিক পারমিশন নিয়ন্ত্রণ')
ON CONFLICT (code) DO UPDATE
  SET label_bn = EXCLUDED.label_bn;

-- 2. Assign role defaults cleanly
-- SUPER_ADMIN gets all permissions
UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(
    SELECT DISTINCT unnest(
      COALESCE(permissions, ARRAY[]::TEXT[]) || ARRAY[
        'TICKET_CANCEL',
        'TICKET_REACTIVATE',
        'TICKET_INVENTORY_MANAGE',
        'FINANCE_EXPENSE_APPROVE',
        'USER_MANAGE',
        'ROLE_PERMISSION_MANAGE'
      ]
    )
  )
),
updated_at = NOW()
WHERE role_code = 'SUPER_ADMIN';

-- COMMITTEE gets TICKET_CANCEL by default, NEVER TICKET_REACTIVATE by default
UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(
    SELECT DISTINCT elem
    FROM unnest(COALESCE(permissions, ARRAY[]::TEXT[]) || ARRAY['TICKET_CANCEL']) AS elem
    WHERE elem <> 'TICKET_REACTIVATE'
  )
),
updated_at = NOW()
WHERE role_code = 'COMMITTEE';

-- HISHAB gets FINANCE_EXPENSE_APPROVE, and explicitly strips any ticket cancel/reactivate/inventory or user/role admin permissions
UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(
    SELECT DISTINCT elem
    FROM unnest(COALESCE(permissions, ARRAY[]::TEXT[]) || ARRAY['FINANCE_EXPENSE_APPROVE']) AS elem
    WHERE elem NOT IN (
      'TICKET_CANCEL',
      'TICKET_REACTIVATE',
      'TICKET_INVENTORY_MANAGE',
      'USER_MANAGE',
      'ROLE_PERMISSION_MANAGE'
    )
  )
),
updated_at = NOW()
WHERE role_code = 'HISHAB';

-- 3. DB-level guard preventing HISHAB from ever holding forbidden ticket/role admin permissions
CREATE OR REPLACE FUNCTION public.fn_enforce_role_permission_safety()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_forbidden TEXT[] := ARRAY[
    'TICKET_CANCEL',
    'TICKET_REACTIVATE',
    'TICKET_INVENTORY_MANAGE',
    'USER_MANAGE',
    'ROLE_PERMISSION_MANAGE'
  ];
BEGIN
  IF NEW.role_code = 'HISHAB' AND NEW.permissions IS NOT NULL THEN
    IF NEW.permissions && v_forbidden THEN
      RAISE EXCEPTION 'HISHAB_FORBIDDEN_PERMISSIONS';
    END IF;
  END IF;

  IF NEW.role_code = 'SUPER_ADMIN' THEN
    NEW.permissions := ARRAY(SELECT code FROM public.permissions ORDER BY code);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_role_permissions_safety ON public.role_permissions;
CREATE TRIGGER trg_role_permissions_safety
BEFORE INSERT OR UPDATE ON public.role_permissions
FOR EACH ROW
EXECUTE FUNCTION public.fn_enforce_role_permission_safety();

CREATE OR REPLACE FUNCTION public.fn_enforce_user_permission_safety()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_forbidden TEXT[] := ARRAY[
    'TICKET_CANCEL',
    'TICKET_REACTIVATE',
    'TICKET_INVENTORY_MANAGE',
    'USER_MANAGE',
    'ROLE_PERMISSION_MANAGE'
  ];
BEGIN
  IF NEW.role_code = 'HISHAB' AND NEW.permissions IS NOT NULL THEN
    IF NEW.permissions && v_forbidden THEN
      RAISE EXCEPTION 'HISHAB_FORBIDDEN_PERMISSIONS';
    END IF;
  END IF;

  IF NEW.role_code = 'SUPER_ADMIN' THEN
    NEW.permission_mode := 'ROLE_DEFAULT';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_permission_safety ON public.users;
CREATE TRIGGER trg_users_permission_safety
BEFORE INSERT OR UPDATE ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.fn_enforce_user_permission_safety();

-- 4. Update resolve_user_effective_permissions(UUID) & add assert_user_has_permission
CREATE OR REPLACE FUNCTION public.resolve_user_effective_permissions(p_user_id UUID)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_role_perms TEXT[];
  v_forbidden TEXT[] := ARRAY[
    'TICKET_CANCEL',
    'TICKET_REACTIVATE',
    'TICKET_INVENTORY_MANAGE',
    'USER_MANAGE',
    'ROLE_PERMISSION_MANAGE'
  ];
BEGIN
  SELECT * INTO v_user FROM public.users WHERE id = p_user_id;
  IF NOT FOUND OR NOT v_user.is_active THEN
    RETURN ARRAY[]::TEXT[];
  END IF;

  IF v_user.role_code = 'SUPER_ADMIN' THEN
    RETURN ARRAY(SELECT code FROM public.permissions ORDER BY code);
  END IF;

  IF v_user.permission_mode = 'CUSTOM' THEN
    v_role_perms := COALESCE(v_user.permissions, ARRAY[]::TEXT[]);
  ELSE
    SELECT permissions INTO v_role_perms
    FROM public.role_permissions
    WHERE role_code = v_user.role_code;
    v_role_perms := COALESCE(v_role_perms, ARRAY[]::TEXT[]);
  END IF;

  IF v_user.role_code = 'HISHAB' THEN
    v_role_perms := ARRAY(
      SELECT elem FROM unnest(v_role_perms) AS elem
      WHERE elem <> ALL(v_forbidden)
    );
  END IF;

  RETURN v_role_perms;
END;
$$;

CREATE OR REPLACE FUNCTION public.assert_user_has_permission(
  p_user_id UUID,
  p_permission_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_perms TEXT[];
BEGIN
  SELECT * INTO v_user FROM public.users WHERE id = p_user_id;
  IF NOT FOUND OR NOT v_user.is_active THEN
    RETURN FALSE;
  END IF;

  IF v_user.role_code = 'SUPER_ADMIN' THEN
    RETURN TRUE;
  END IF;

  IF v_user.role_code = 'HISHAB' AND p_permission_code IN (
    'TICKET_CANCEL',
    'TICKET_REACTIVATE',
    'TICKET_INVENTORY_MANAGE',
    'USER_MANAGE',
    'ROLE_PERMISSION_MANAGE'
  ) THEN
    RETURN FALSE;
  END IF;

  v_perms := public.resolve_user_effective_permissions(p_user_id);
  RETURN p_permission_code = ANY(v_perms);
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_user_effective_permissions(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_user_effective_permissions(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.assert_user_has_permission(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_user_has_permission(UUID, TEXT) TO service_role;

-- 5. Idempotency column on ticket_lifecycle_logs + notification check update
ALTER TABLE public.ticket_lifecycle_logs
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_lifecycle_idempotency
  ON public.ticket_lifecycle_logs (event_id, ticket_code, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

ALTER TABLE public.admin_notifications
  DROP CONSTRAINT IF EXISTS admin_notifications_event_type_check;
ALTER TABLE public.admin_notifications
  ADD CONSTRAINT admin_notifications_event_type_check CHECK (
    event_type IN (
      'ONLINE_BOOKING_CREATED',
      'PAPERBOOK_SALE_CREATED',
      'BOOTH_BOOKING_CREATED',
      'PAYMENT_SUBMITTED',
      'PAYMENT_VERIFICATION_PENDING',
      'PAYMENT_APPROVED',
      'PAYMENT_REJECTED',
      'BOOKING_EXPIRED',
      'TICKET_CANCELLED',
      'TICKET_REACTIVATED'
    )
  );

-- 6. Atomic Ticket Reactivation RPC (ONLY CANCELLED -> AVAILABLE; preserves UUID, 3-digit number, QR identity, and all history)
CREATE OR REPLACE FUNCTION public.admin_reactivate_ticket_slot(
  p_event_id UUID,
  p_ticket_code TEXT,
  p_reason TEXT,
  p_actor_id TEXT,
  p_actor_role TEXT,
  p_actor_name TEXT,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := LPAD(REGEXP_REPLACE(TRIM(COALESCE(p_ticket_code, '')), '^SSDUP-0*', ''), 3, '0');
  v_clean_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_idem TEXT := NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '');
  v_actor_uuid UUID := NULL;
  v_actor_role TEXT := UPPER(TRIM(COALESCE(p_actor_role, '')));
  v_db_user public.users%ROWTYPE;
  v_slot public.ticket_inventory%ROWTYPE;
  v_reg public.registrations%ROWTYPE;
  v_tracking_code TEXT := NULL;
  v_pay_ids UUID[] := ARRAY[]::UUID[];
  v_conflict_count INTEGER := 0;
  v_existing_idem RECORD;
BEGIN
  IF v_clean_code !~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$' THEN
    RAISE EXCEPTION 'INVALID_TICKET_NUMBER';
  END IF;

  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'REACTIVATION_REASON_REQUIRED';
  END IF;

  BEGIN
    v_actor_uuid := NULLIF(TRIM(p_actor_id), '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  IF v_actor_uuid IS NOT NULL THEN
    SELECT * INTO v_db_user FROM public.users WHERE id = v_actor_uuid;
    IF FOUND THEN
      v_actor_role := v_db_user.role_code;
      IF NOT v_db_user.is_active THEN
        RAISE EXCEPTION 'FORBIDDEN_TICKET_REACTIVATE';
      END IF;
    END IF;
  END IF;

  IF v_actor_role = 'HISHAB' THEN
    RAISE EXCEPTION 'HISHAB_FORBIDDEN_REACTIVATE';
  END IF;

  IF v_actor_role <> 'SUPER_ADMIN' THEN
    IF v_actor_uuid IS NULL OR NOT public.assert_user_has_permission(v_actor_uuid, 'TICKET_REACTIVATE') THEN
      RAISE EXCEPTION 'FORBIDDEN_TICKET_REACTIVATE';
    END IF;
  END IF;

  -- Idempotency replay check before state lock mutation
  IF v_idem IS NOT NULL THEN
    SELECT l.id, l.ticket_id, l.ticket_code, l.previous_status, l.new_status, l.created_at
    INTO v_existing_idem
    FROM public.ticket_lifecycle_logs l
    WHERE l.event_id = p_event_id
      AND l.ticket_code = v_clean_code
      AND l.idempotency_key = v_idem
      AND COALESCE(l.metadata->>'action_type', '') = 'TICKET_REACTIVATED'
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'reactivated', TRUE,
        'idempotent_replay', TRUE,
        'ticket_uuid', v_existing_idem.ticket_id,
        'ticket_number', v_existing_idem.ticket_code,
        'ticket_code', v_existing_idem.ticket_code,
        'previous_status', v_existing_idem.previous_status,
        'new_status', v_existing_idem.new_status,
        'reactivated_at', v_existing_idem.created_at
      );
    END IF;
  END IF;

  SELECT * INTO v_slot
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND ticket_code = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TICKET_NOT_FOUND';
  END IF;

  IF v_slot.inventory_status = 'AVAILABLE' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_AVAILABLE';
  END IF;

  IF v_slot.inventory_status = 'SOLD' THEN
    RAISE EXCEPTION 'TICKET_SOLD_CANNOT_REACTIVATE';
  END IF;

  IF v_slot.inventory_status <> 'CANCELLED' THEN
    RAISE EXCEPTION 'TICKET_NOT_CANCELLED';
  END IF;

  -- Check inventory duplicate conflict
  SELECT COUNT(*) INTO v_conflict_count
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND id <> v_slot.id
    AND (ticket_code = v_slot.ticket_code OR ticket_seq = v_slot.ticket_seq);

  IF v_conflict_count > 0 THEN
    RAISE EXCEPTION 'INVENTORY_SLOT_CONFLICT';
  END IF;

  -- Check active registration or payment reconciliation conflicts
  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg
    FROM public.registrations
    WHERE id = v_slot.registration_id
    FOR UPDATE;

    IF FOUND THEN
      IF v_reg.registration_status NOT IN ('REJECTED', 'VOID') THEN
        RAISE EXCEPTION 'ACTIVE_REGISTRATION_CONFLICT';
      END IF;

      SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[])
      INTO v_pay_ids
      FROM public.payments
      WHERE registration_id = v_reg.id;

      IF COALESCE(v_reg.paid_amount, 0) > 0
         OR v_reg.payment_status IN ('PAID', 'PARTIAL', 'REFUND_PENDING')
         OR EXISTS (
           SELECT 1 FROM public.payments pm
           WHERE pm.registration_id = v_reg.id
             AND (
               pm.status IN ('VERIFIED', 'PENDING_VERIFICATION', 'REFUNDED')
               OR COALESCE(pm.needs_reconciliation, FALSE) = TRUE
             )
         ) THEN
        RAISE EXCEPTION 'PAYMENT_RECONCILIATION_REQUIRED';
      END IF;

      SELECT tracking_code INTO v_tracking_code
      FROM public.families
      WHERE id = v_reg.family_id
      LIMIT 1;
    END IF;
  END IF;

  -- Check any lingering active participant or active digital ticket still bound to this code
  IF EXISTS (
    SELECT 1 FROM public.participants p
    JOIN public.registrations r ON r.id = p.registration_id
    WHERE p.event_id = p_event_id
      AND p.ticket_code = v_slot.ticket_code
      AND (
        r.registration_status NOT IN ('REJECTED', 'VOID')
        OR COALESCE(r.paid_amount, 0) > 0
        OR r.payment_status IN ('PAID', 'PARTIAL', 'REFUND_PENDING')
      )
  ) THEN
    RAISE EXCEPTION 'ACTIVE_REGISTRATION_CONFLICT';
  END IF;

  -- Clear historical link on cancelled registration participant ONLY after reconciliation check passed,
  -- preserving participant, registration, and audit history intact
  IF v_slot.participant_id IS NOT NULL THEN
    UPDATE public.participants
    SET ticket_code = NULL,
        legacy_ticket_serial = COALESCE(legacy_ticket_serial, ticket_serial)
    WHERE id = v_slot.participant_id;
  END IF;

  -- Reactivate existing ticket slot row without changing id, ticket_code/ticket_number, or QR identity
  UPDATE public.ticket_inventory
  SET inventory_status = 'AVAILABLE',
      sales_channel = NULL,
      registration_id = NULL,
      participant_id = NULL,
      reserved_at = NULL,
      reserved_until = NULL,
      sold_at = NULL,
      cancelled_at = NULL,
      cancel_reason = '',
      updated_at = NOW()
  WHERE id = v_slot.id;

  INSERT INTO public.ticket_lifecycle_logs (
    event_id, ticket_id, ticket_code, previous_status, new_status,
    actor_type, actor_id, actor_name, reason, idempotency_key, metadata
  ) VALUES (
    p_event_id, v_slot.id, v_slot.ticket_code, 'CANCELLED', 'AVAILABLE',
    v_actor_role, p_actor_id, p_actor_name, 'TICKET_REACTIVATED: ' || v_clean_reason, v_idem,
    jsonb_build_object(
      'action_type', 'TICKET_REACTIVATED',
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'reason', v_clean_reason,
      'previous_registration_id', v_slot.registration_id,
      'previous_participant_id', v_slot.participant_id,
      'previous_cancel_reason', v_slot.cancel_reason,
      'tracking_code', v_tracking_code,
      'related_payment_ids', v_pay_ids
    )
  );

  INSERT INTO public.audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, details
  ) VALUES (
    p_event_id, v_actor_role, v_actor_uuid, 'TICKET_REACTIVATED',
    'ticket_inventory', v_slot.id, 'TICKET', v_slot.registration_id,
    ARRAY[v_slot.ticket_code],
    jsonb_build_object(
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'ticket_code', v_slot.ticket_code,
      'previous_status', 'CANCELLED',
      'new_status', 'AVAILABLE',
      'action_type', 'TICKET_REACTIVATED',
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'actor_name', p_actor_name,
      'reason', v_clean_reason,
      'tracking_code', v_tracking_code,
      'previous_registration_id', v_slot.registration_id,
      'related_payment_ids', v_pay_ids
    )
  );

  PERFORM public.dispatch_admin_notification(
    p_event_id,
    'TICKET_REACTIVATED',
    'টিকিট পুনরায় সক্রিয় হয়েছে (' || v_slot.ticket_code || ')',
    'বাতিল থাকা টিকিট ' || v_slot.ticket_code || ' পুনরায় AVAILABLE করা হয়েছে (' || p_actor_name || ' — ' || v_clean_reason || ')।',
    v_slot.ticket_code,
    v_slot.registration_id,
    CASE WHEN array_length(v_pay_ids, 1) > 0 THEN v_pay_ids[1] ELSE NULL END,
    '/admin/inventory?ticket=' || v_slot.ticket_code,
    'reactivate:' || v_slot.ticket_code || ':' || extract(epoch from NOW())::TEXT,
    'BOTH'
  );

  RETURN jsonb_build_object(
    'reactivated', TRUE,
    'idempotent_replay', FALSE,
    'ticket_uuid', v_slot.id,
    'ticket_number', v_slot.ticket_code,
    'ticket_code', v_slot.ticket_code,
    'previous_status', 'CANCELLED',
    'new_status', 'AVAILABLE',
    'tracking_code', v_tracking_code,
    'preserved_payment_count', COALESCE(array_length(v_pay_ids, 1), 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_reactivate_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reactivate_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

-- 7. Atomic Ticket Cancellation RPC (RESERVED/SOLD -> CANCELLED; strictly forbids HISHAB)
CREATE OR REPLACE FUNCTION public.admin_cancel_ticket_slot(
  p_event_id UUID,
  p_ticket_code TEXT,
  p_reason TEXT,
  p_actor_id TEXT,
  p_actor_role TEXT,
  p_actor_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_code TEXT := LPAD(REGEXP_REPLACE(TRIM(COALESCE(p_ticket_code, '')), '^SSDUP-0*', ''), 3, '0');
  v_clean_reason TEXT := TRIM(COALESCE(p_reason, ''));
  v_actor_uuid UUID := NULL;
  v_actor_role TEXT := UPPER(TRIM(COALESCE(p_actor_role, '')));
  v_db_user public.users%ROWTYPE;
  v_slot public.ticket_inventory%ROWTYPE;
  v_reg public.registrations%ROWTYPE;
  v_tracking_code TEXT := NULL;
  v_remaining_active INTEGER := 0;
  v_pay_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  IF v_clean_code !~ '^(00[1-9]|0[1-9][0-9]|[1-4][0-9]{2}|500)$' THEN
    RAISE EXCEPTION 'INVALID_TICKET_NUMBER';
  END IF;

  IF length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'CANCEL_REASON_REQUIRED';
  END IF;

  BEGIN
    v_actor_uuid := NULLIF(TRIM(p_actor_id), '')::UUID;
  EXCEPTION WHEN OTHERS THEN
    v_actor_uuid := NULL;
  END;

  IF v_actor_uuid IS NOT NULL THEN
    SELECT * INTO v_db_user FROM public.users WHERE id = v_actor_uuid;
    IF FOUND THEN
      v_actor_role := v_db_user.role_code;
      IF NOT v_db_user.is_active THEN
        RAISE EXCEPTION 'FORBIDDEN_TICKET_CANCEL';
      END IF;
    END IF;
  END IF;

  IF v_actor_role = 'HISHAB' THEN
    RAISE EXCEPTION 'HISHAB_FORBIDDEN_CANCEL';
  END IF;

  IF v_actor_role <> 'SUPER_ADMIN' THEN
    IF v_actor_uuid IS NULL OR NOT public.assert_user_has_permission(v_actor_uuid, 'TICKET_CANCEL') THEN
      RAISE EXCEPTION 'FORBIDDEN_TICKET_CANCEL';
    END IF;
  END IF;

  SELECT * INTO v_slot
  FROM public.ticket_inventory
  WHERE event_id = p_event_id
    AND ticket_code = v_clean_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'TICKET_NOT_FOUND';
  END IF;

  IF v_slot.inventory_status = 'CANCELLED' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_CANCELLED';
  END IF;

  IF v_slot.inventory_status = 'AVAILABLE' THEN
    RAISE EXCEPTION 'TICKET_ALREADY_AVAILABLE';
  END IF;

  IF v_slot.participant_id IS NOT NULL THEN
    UPDATE public.participants
    SET ticket_code = NULL,
        legacy_ticket_serial = COALESCE(legacy_ticket_serial, ticket_serial)
    WHERE id = v_slot.participant_id;

    UPDATE public.tickets
    SET status = 'REVOKED',
        public_ticket_code = NULL,
        revoked_reason = 'TICKET_CANCELLED: ' || v_clean_reason,
        revoked_at = NOW()
    WHERE participant_id = v_slot.participant_id;

    UPDATE public.qr_tokens
    SET status = 'REVOKED',
        token_hash = 'RETIRED:' || id::TEXT,
        token_value = NULL,
        revoked_at = NOW()
    WHERE participant_id = v_slot.participant_id;
  END IF;

  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg FROM public.registrations WHERE id = v_slot.registration_id FOR UPDATE;
    IF FOUND THEN
      SELECT tracking_code INTO v_tracking_code
      FROM public.families
      WHERE id = v_reg.family_id
      LIMIT 1;
      SELECT COALESCE(ARRAY_AGG(id), ARRAY[]::UUID[])
      INTO v_pay_ids
      FROM public.payments
      WHERE registration_id = v_reg.id;
    END IF;
  END IF;

  UPDATE public.ticket_inventory
  SET inventory_status = 'CANCELLED',
      cancelled_at = NOW(),
      cancel_reason = v_clean_reason,
      reserved_until = NULL,
      updated_at = NOW()
  WHERE id = v_slot.id;

  IF v_reg.id IS NOT NULL THEN
    SELECT COUNT(*) INTO v_remaining_active
    FROM public.ticket_inventory
    WHERE registration_id = v_reg.id
      AND inventory_status IN ('RESERVED', 'SOLD');

    IF v_remaining_active = 0 THEN
      UPDATE public.registrations
      SET booking_status = 'CANCELLED',
          registration_status = 'REJECTED',
          void_reason = 'TICKET_CANCELLED: ' || v_clean_reason,
          updated_at = NOW()
      WHERE id = v_reg.id;
    END IF;
  END IF;

  INSERT INTO public.ticket_lifecycle_logs (
    event_id, ticket_id, ticket_code, previous_status, new_status,
    actor_type, actor_id, actor_name, reason, metadata
  ) VALUES (
    p_event_id, v_slot.id, v_slot.ticket_code, v_slot.inventory_status, 'CANCELLED',
    v_actor_role, p_actor_id, p_actor_name, 'TICKET_CANCELLED: ' || v_clean_reason,
    jsonb_build_object(
      'action_type', 'TICKET_CANCELLED',
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'reason', v_clean_reason,
      'previous_registration_id', v_slot.registration_id,
      'previous_participant_id', v_slot.participant_id,
      'tracking_code', v_tracking_code,
      'related_payment_ids', v_pay_ids
    )
  );

  INSERT INTO public.audit_logs (
    event_id, actor_type, actor_id, action, entity_type, entity_id,
    module, related_order_id, related_ticket_codes, details
  ) VALUES (
    p_event_id, v_actor_role, v_actor_uuid, 'TICKET_CANCELLED',
    'ticket_inventory', v_slot.id, 'TICKET', v_slot.registration_id,
    ARRAY[v_slot.ticket_code],
    jsonb_build_object(
      'ticket_uuid', v_slot.id,
      'ticket_number', v_slot.ticket_code,
      'ticket_code', v_slot.ticket_code,
      'previous_status', v_slot.inventory_status,
      'new_status', 'CANCELLED',
      'action_type', 'TICKET_CANCELLED',
      'actor_user_id', p_actor_id,
      'actor_role', v_actor_role,
      'actor_name', p_actor_name,
      'reason', v_clean_reason,
      'tracking_code', v_tracking_code,
      'previous_registration_id', v_slot.registration_id,
      'related_payment_ids', v_pay_ids
    )
  );

  PERFORM public.dispatch_admin_notification(
    p_event_id,
    'TICKET_CANCELLED',
    'টিকিট বাতিল করা হয়েছে (' || v_slot.ticket_code || ')',
    v_slot.ticket_code || ' বাতিল (CANCELLED) করা হয়েছে (' || p_actor_name || ' — ' || v_clean_reason || ')।',
    v_slot.ticket_code,
    v_slot.registration_id,
    CASE WHEN array_length(v_pay_ids, 1) > 0 THEN v_pay_ids[1] ELSE NULL END,
    '/admin/inventory?ticket=' || v_slot.ticket_code,
    'cancel:' || v_slot.ticket_code || ':' || extract(epoch from NOW())::TEXT,
    'BOTH'
  );

  RETURN jsonb_build_object(
    'cancelled', TRUE,
    'ticket_uuid', v_slot.id,
    'ticket_number', v_slot.ticket_code,
    'ticket_code', v_slot.ticket_code,
    'previous_status', v_slot.inventory_status,
    'new_status', 'CANCELLED',
    'tracking_code', v_tracking_code,
    'preserved_payment_count', COALESCE(array_length(v_pay_ids, 1), 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_cancel_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_cancel_ticket_slot(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
