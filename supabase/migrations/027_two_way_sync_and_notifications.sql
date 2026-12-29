-- ============================================================================
-- Migration 027: SSDuP Two-Way Synchronization, Scan & Sell, Visual Inventory &
-- Persistent Role-Scoped Notifications
-- ============================================================================

-- 1. Register new granular permissions & non-destructively update role templates
INSERT INTO public.permissions (code, label_bn) VALUES
  ('TICKET_INVENTORY_VIEW', '৫০০ টিকিট ভিজ্যুয়াল ইনভেন্টরি গ্রিড'),
  ('PAPERBOOK_SCAN_SELL', 'QR স্ক্যান করে পেপার বুক বিক্রয়'),
  ('NOTIFICATIONS_FINANCE', 'পেমেন্ট ও আর্থিক রিয়েল-টাইম নোটিফিকেশন'),
  ('NOTIFICATIONS_OPS', 'বুকিং ও অপারেশনস রিয়েল-টাইম নোটিফিকেশন')
ON CONFLICT (code) DO UPDATE
  SET label_bn = EXCLUDED.label_bn;

UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(SELECT DISTINCT unnest(permissions || ARRAY['TICKET_INVENTORY_VIEW', 'PAPERBOOK_SCAN_SELL', 'NOTIFICATIONS_FINANCE', 'NOTIFICATIONS_OPS']))
)
WHERE role_code = 'SUPER_ADMIN';

UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(SELECT DISTINCT unnest(permissions || ARRAY['TICKET_INVENTORY_VIEW', 'NOTIFICATIONS_FINANCE']))
)
WHERE role_code = 'HISHAB';

UPDATE public.role_permissions
SET permissions = (
  SELECT ARRAY(SELECT DISTINCT unnest(permissions || ARRAY['TICKET_INVENTORY_VIEW', 'PAPERBOOK_SCAN_SELL']))
)
WHERE role_code IN ('TICKET_ASSISTANT', 'COMMITTEE');

-- 2. Persistent Notification Table (Strict RLS + Per-Recipient Event Idempotency)
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  recipient_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'ONLINE_BOOKING_CREATED',
      'PAPERBOOK_SALE_CREATED',
      'BOOTH_BOOKING_CREATED',
      'PAYMENT_SUBMITTED',
      'PAYMENT_VERIFICATION_PENDING',
      'PAYMENT_APPROVED',
      'PAYMENT_REJECTED',
      'BOOKING_EXPIRED',
      'TICKET_CANCELLED'
    )
  ),
  title_bn TEXT NOT NULL,
  message_bn TEXT NOT NULL,
  related_ticket_code TEXT NULL,
  related_registration_id UUID NULL REFERENCES public.registrations(id) ON DELETE SET NULL,
  related_payment_id UUID NULL REFERENCES public.payments(id) ON DELETE SET NULL,
  target_url TEXT NOT NULL DEFAULT '/admin/inventory',
  event_key TEXT NOT NULL,
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (recipient_user_id, event_key)
);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_recipient_created
  ON public.admin_notifications (recipient_user_id, read_at, created_at DESC);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

-- 3. Server-side idempotent notification dispatcher helper
CREATE OR REPLACE FUNCTION public.dispatch_admin_notification(
  p_event_id UUID,
  p_event_type TEXT,
  p_title_bn TEXT,
  p_message_bn TEXT,
  p_related_ticket_code TEXT,
  p_related_registration_id UUID,
  p_related_payment_id UUID,
  p_target_url TEXT,
  p_event_key TEXT,
  p_audience TEXT -- 'FINANCE' | 'OPS' | 'BOTH'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user RECORD;
  v_perms TEXT[];
  v_eligible BOOLEAN;
BEGIN
  FOR v_user IN
    SELECT u.id, u.role_code
    FROM public.users u
    WHERE COALESCE(u.is_active, TRUE) = TRUE
  LOOP
    v_perms := public.resolve_user_effective_permissions(v_user.id);
    v_eligible := FALSE;

    IF v_user.role_code = 'SUPER_ADMIN' THEN
      v_eligible := TRUE;
    ELSIF p_audience = 'FINANCE' AND ('NOTIFICATIONS_FINANCE' = ANY(v_perms)) THEN
      v_eligible := TRUE;
    ELSIF p_audience = 'OPS' AND ('NOTIFICATIONS_OPS' = ANY(v_perms)) THEN
      v_eligible := TRUE;
    ELSIF p_audience = 'BOTH' AND (
      ('NOTIFICATIONS_FINANCE' = ANY(v_perms)) OR
      ('NOTIFICATIONS_OPS' = ANY(v_perms))
    ) THEN
      v_eligible := TRUE;
    END IF;

    IF v_eligible THEN
      INSERT INTO public.admin_notifications (
        event_id, recipient_user_id, event_type, title_bn, message_bn,
        related_ticket_code, related_registration_id, related_payment_id,
        target_url, event_key
      )
      VALUES (
        p_event_id, v_user.id, p_event_type, p_title_bn, p_message_bn,
        p_related_ticket_code, p_related_registration_id, p_related_payment_id,
        COALESCE(NULLIF(TRIM(p_target_url), ''), '/admin/inventory'),
        p_event_key
      )
      ON CONFLICT (recipient_user_id, event_key) DO NOTHING;
    END IF;
  END LOOP;
END;
$$;

-- 4. Update register_family RPC for full Unified Master System parity (BKASH, 48h BOOKED, snapshots & notifications)
CREATE OR REPLACE FUNCTION public.register_family(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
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
  v_building_id UUID;
  v_custom_building TEXT;
  v_payment_method TEXT;
  v_norm_method TEXT;
  v_pm_row payment_methods%ROWTYPE;
  v_payment_amount INTEGER;
  v_trx_id TEXT;
  v_sender_phone TEXT;
  v_payment_status TEXT;
  v_reg_status TEXT := 'PENDING';
  v_booking_status TEXT := 'BOOKED';
  v_target_inv_status TEXT := 'RESERVED';
  v_deadline TIMESTAMPTZ := NULL;
  v_ttl_minutes INTEGER := 2880;
  v_participant_id UUID;
  v_participant_ids UUID[] := ARRAY[]::UUID[];
  v_participants_out JSONB := '[]'::jsonb;
  v_payment_id UUID := NULL;
  v_first_ticket_code TEXT := NULL;
  v_idx INTEGER := 0;
  v_photo_url TEXT;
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
        'id', p.id,
        'name', p.name,
        'age', p.age,
        'age_category_code', p.age_category_code,
        'age_category_label_bn', p.age_category_label_bn,
        'fee_snapshot', p.fee_snapshot,
        'food_preference', p.food_preference,
        'tshirt_size', p.tshirt_size,
        'ticket_serial', p.ticket_serial,
        'ticket_code', p.ticket_code,
        'ticket_inventory_status', ti.inventory_status,
        'reserved_until', ti.reserved_until,
        'qr_token', qt.token_value,
        'photo_url', p.photo_url,
        'photo_status', COALESCE(p.photo_status, 'NONE')
      ) ORDER BY p.member_order ASC), '[]'::jsonb)
      INTO v_participants_out
      FROM participants p
      LEFT JOIN ticket_inventory ti ON ti.participant_id = p.id
      LEFT JOIN qr_tokens qt ON qt.participant_id = p.id AND qt.status = 'ACTIVE'
      WHERE p.registration_id = v_existing_reg.id;

      RETURN jsonb_build_object(
        'idempotent_replay', TRUE,
        'tracking_code', v_existing_family.tracking_code,
        'family_id', v_existing_family.id,
        'registration_id', v_existing_reg.id,
        'registration_status', v_existing_reg.registration_status,
        'booking_status', v_existing_reg.booking_status,
        'payment_status', v_existing_reg.payment_status,
        'payment_deadline_at', v_existing_reg.payment_deadline_at,
        'total_amount', v_existing_reg.total_amount,
        'participants', v_participants_out
      );
    END IF;
  END IF;

  IF jsonb_typeof(p_payload->'members') <> 'array' OR jsonb_array_length(p_payload->'members') = 0 THEN
    RAISE EXCEPTION 'MEMBERS_REQUIRED';
  END IF;

  SELECT COALESCE(reservation_ttl_minutes, 2880) INTO v_ttl_minutes
  FROM event_settings WHERE event_id = v_event.id LIMIT 1;

  v_primary_phone := TRIM(p_payload->'members'->0->>'phone');
  v_primary_address := TRIM(p_payload->'members'->0->>'address');
  v_building_id := NULLIF(TRIM(p_payload->>'building_id'), '')::UUID;
  v_custom_building := COALESCE(NULLIF(TRIM(p_payload->>'custom_building_name'), ''), '');

  LOOP
    v_tracking_code := 'ANV27-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM families WHERE tracking_code = v_tracking_code);
  END LOOP;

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
  v_norm_method := CASE WHEN v_payment_method = 'BKASH_PRA' THEN 'BKASH' ELSE v_payment_method END;
  v_trx_id := NULLIF(TRIM(p_payload->'payment'->>'trx_id'), '');
  v_sender_phone := NULLIF(TRIM(p_payload->'payment'->>'sender_phone'), '');
  v_payment_amount := COALESCE((p_payload->'payment'->>'amount')::INTEGER, 0);

  IF v_total_amount > 0 AND v_payment_amount > 0 THEN
    SELECT * INTO v_pm_row
    FROM payment_methods
    WHERE event_id = v_event.id AND code = v_norm_method
    LIMIT 1;

    IF FOUND AND NOT v_pm_row.is_active THEN
      RAISE EXCEPTION 'PAYMENT_METHOD_INACTIVE: %', v_norm_method;
    END IF;
  END IF;

  IF v_total_amount = 0 THEN
    v_payment_status := 'FREE';
    v_reg_status := 'CONFIRMED';
    v_booking_status := 'CONFIRMED';
    v_target_inv_status := 'SOLD';
    v_deadline := NULL;
  ELSIF v_norm_method IN ('BKASH', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL AND v_payment_amount > 0 THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_event.id
        AND (CASE WHEN method = 'BKASH_PRA' THEN 'BKASH' ELSE method END) = v_norm_method
        AND COALESCE(receiving_account_snapshot, '') = COALESCE(v_pm_row.receiving_account_number, '')
        AND lower(trx_id) = lower(v_trx_id)
        AND status NOT IN ('VOID', 'REJECTED')
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
    v_payment_status := 'PENDING_VERIFICATION';
    v_reg_status := 'PENDING';
    v_booking_status := 'PENDING_VERIFICATION';
    v_target_inv_status := 'RESERVED';
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  ELSE
    v_payment_status := 'UNPAID';
    v_reg_status := 'PENDING';
    v_booking_status := 'BOOKED';
    v_target_inv_status := 'RESERVED';
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  END IF;

  INSERT INTO families (
    event_id, tracking_code, primary_phone, primary_address,
    building_id, custom_building_name, total_members, total_fee
  )
  VALUES (
    v_event.id, v_tracking_code, v_primary_phone, v_primary_address,
    v_building_id, v_custom_building, v_member_count, v_total_amount
  )
  RETURNING id INTO v_family_id;

  INSERT INTO registrations (
    event_id, family_id, channel, registration_status, booking_status,
    payment_status, payment_deadline_at, total_amount, paid_amount, due_amount, client_request_id
  )
  VALUES (
    v_event.id, v_family_id, 'ONLINE', v_reg_status, v_booking_status,
    v_payment_status, v_deadline, v_total_amount, 0, v_total_amount, v_client_request_id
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

    v_photo_url := NULLIF(TRIM(v_member->>'photo_url'), '');

    INSERT INTO participants (
      event_id, family_id, registration_id, member_order,
      name, age, age_category_code, age_category_label_bn, fee_snapshot,
      food_preference, phone, address, tshirt_size, special_needs, remarks,
      photo_url, photo_status, photo_submitted_at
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
      NULLIF(TRIM(v_member->>'remarks'), ''),
      v_photo_url,
      CASE WHEN v_photo_url IS NOT NULL THEN 'PENDING' ELSE 'NONE' END,
      CASE WHEN v_photo_url IS NOT NULL THEN NOW() ELSE NULL END
    )
    RETURNING id INTO v_participant_id;

    v_participant_ids := array_append(v_participant_ids, v_participant_id);
  END LOOP;

  PERFORM public.reserve_or_assign_unified_tickets(
    v_event.id,
    v_registration_id,
    v_participant_ids,
    'ONLINE',
    v_target_inv_status,
    NULL,
    'PUBLIC',
    v_primary_phone
  );

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'age', p.age,
    'age_category_code', p.age_category_code,
    'age_category_label_bn', p.age_category_label_bn,
    'fee_snapshot', p.fee_snapshot,
    'food_preference', p.food_preference,
    'tshirt_size', p.tshirt_size,
    'ticket_serial', p.ticket_serial,
    'ticket_code', p.ticket_code,
    'ticket_inventory_status', ti.inventory_status,
    'reserved_until', ti.reserved_until,
    'qr_token', qt.token_value,
    'photo_url', p.photo_url,
    'photo_status', COALESCE(p.photo_status, 'NONE')
  ) ORDER BY p.member_order ASC), '[]'::jsonb)
  INTO v_participants_out
  FROM participants p
  LEFT JOIN ticket_inventory ti ON ti.participant_id = p.id
  LEFT JOIN qr_tokens qt ON qt.participant_id = p.id AND qt.status = 'ACTIVE'
  WHERE p.registration_id = v_registration_id;

  SELECT p.ticket_code INTO v_first_ticket_code
  FROM participants p
  WHERE p.registration_id = v_registration_id
  ORDER BY p.member_order ASC
  LIMIT 1;

  IF v_total_amount > 0 AND v_norm_method IN ('BKASH', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL AND v_payment_amount > 0 THEN
    INSERT INTO payments (
      event_id, registration_id, family_id, method, amount, sender_phone, trx_id, status,
      payment_method_id, receiving_account_snapshot, receiving_holder_snapshot
    )
    VALUES (
      v_event.id, v_registration_id, v_family_id, v_norm_method,
      GREATEST(v_payment_amount, 0), COALESCE(v_sender_phone, ''), upper(v_trx_id), 'PENDING_VERIFICATION',
      v_pm_row.id, COALESCE(v_pm_row.receiving_account_number, ''), COALESCE(v_pm_row.account_holder_name, '')
    )
    RETURNING id INTO v_payment_id;

    PERFORM public.dispatch_admin_notification(
      v_event.id,
      'PAYMENT_SUBMITTED',
      'নতুন অনলাইন পেমেন্ট জমা হয়েছে',
      COALESCE(v_first_ticket_code, v_tracking_code) || ' টিকিটের জন্য ' || v_norm_method || ' পেমেন্ট যাচাইয়ের অপেক্ষায়।',
      v_first_ticket_code,
      v_registration_id,
      v_payment_id,
      '/admin/finance?tab=verify',
      'pay-submit:' || v_payment_id::TEXT,
      'BOTH'
    );
  END IF;

  PERFORM public.dispatch_admin_notification(
    v_event.id,
    'ONLINE_BOOKING_CREATED',
    'নতুন অনলাইন বুকিং হয়েছে',
    COALESCE(v_first_ticket_code, v_tracking_code) || ' (' || v_member_count::TEXT || ' জন) — অনলাইন চ্যানেল।',
    v_first_ticket_code,
    v_registration_id,
    v_payment_id,
    '/admin/inventory?ticket=' || COALESCE(v_first_ticket_code, ''),
    'reg-online:' || v_registration_id::TEXT,
    'OPS'
  );

  INSERT INTO audit_logs (event_id, actor_type, action, entity_type, entity_id, module, details)
  VALUES (
    v_event.id, 'PUBLIC', 'ONLINE_REGISTRATION_CREATED', 'registrations', v_registration_id, 'TICKET',
    jsonb_build_object('tracking_code', v_tracking_code, 'member_count', v_member_count, 'total_amount', v_total_amount, 'booking_status', v_booking_status)
  );

  RETURN jsonb_build_object(
    'idempotent_replay', FALSE,
    'tracking_code', v_tracking_code,
    'family_id', v_family_id,
    'registration_id', v_registration_id,
    'registration_status', v_reg_status,
    'booking_status', v_booking_status,
    'payment_status', v_payment_status,
    'payment_deadline_at', v_deadline,
    'total_amount', v_total_amount,
    'participants', v_participants_out
  );
END;
$$;

-- 5. Atomic Committee Booth & Paperbook Registration RPC (Strict Lock + Role-Gated Cash Policy)
CREATE OR REPLACE FUNCTION public.rpc_register_committee_or_paperbook(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_event events%ROWTYPE;
  v_client_request_id TEXT;
  v_existing_reg registrations%ROWTYPE;
  v_actor_id UUID := NULLIF(TRIM(p_payload->>'actor_id'), '')::UUID;
  v_actor_role TEXT := COALESCE(NULLIF(TRIM(p_payload->>'actor_role'), ''), 'COMMITTEE');
  v_actor_name TEXT := COALESCE(NULLIF(TRIM(p_payload->>'actor_name'), ''), 'System');
  v_channel TEXT := COALESCE(NULLIF(TRIM(p_payload->>'channel'), ''), 'COMMITTEE_BOOTH');
  v_building_id UUID := NULLIF(TRIM(p_payload->>'building_id'), '')::UUID;
  v_custom_building TEXT := COALESCE(NULLIF(TRIM(p_payload->>'custom_building_name'), ''), '');
  v_member JSONB;
  v_fee_row fee_structures%ROWTYPE;
  v_total_amount INTEGER := 0;
  v_member_count INTEGER := 0;
  v_family_id UUID;
  v_registration_id UUID;
  v_tracking_code TEXT;
  v_participant_id UUID;
  v_participant_ids UUID[] := ARRAY[]::UUID[];
  v_pref_seqs INTEGER[] := NULL;
  v_ttl_minutes INTEGER := 2880;
  v_deadline TIMESTAMPTZ := NULL;
  v_payment_method TEXT;
  v_norm_method TEXT;
  v_pm_row payment_methods%ROWTYPE;
  v_pay_amount INTEGER := 0;
  v_trx_id TEXT;
  v_sender_phone TEXT;
  v_payment_date DATE;
  v_payment_ref TEXT;
  v_notes TEXT;
  v_is_cash_auto_verify BOOLEAN := FALSE;
  v_reg_status TEXT := 'PENDING';
  v_booking_status TEXT := 'BOOKED';
  v_pay_status TEXT := 'UNPAID';
  v_paid_amount INTEGER := 0;
  v_target_inv_status TEXT := 'RESERVED';
  v_pay_row_status TEXT := 'PENDING_VERIFICATION';
  v_payment_id UUID := NULL;
  v_first_ticket_code TEXT := NULL;
  v_idx INTEGER := 0;
  v_photo_url TEXT;
BEGIN
  SELECT * INTO v_event FROM events WHERE is_active = TRUE LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EVENT_NOT_FOUND';
  END IF;

  v_client_request_id := NULLIF(TRIM(p_payload->>'client_request_id'), '');
  IF v_client_request_id IS NOT NULL THEN
    SELECT * INTO v_existing_reg FROM registrations WHERE client_request_id = v_client_request_id LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('idempotent_replay', TRUE, 'registration_id', v_existing_reg.id);
    END IF;
  END IF;

  IF p_payload ? 'preferred_ticket_seqs' AND jsonb_typeof(p_payload->'preferred_ticket_seqs') = 'array'
     AND jsonb_array_length(p_payload->'preferred_ticket_seqs') > 0 THEN
    SELECT ARRAY(SELECT (val)::INTEGER FROM jsonb_array_elements_text(p_payload->'preferred_ticket_seqs') AS val)
    INTO v_pref_seqs;
  END IF;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    SELECT * INTO v_fee_row FROM fee_structures
    WHERE event_id = v_event.id AND code = (v_member->>'age_category_code') AND is_active = TRUE LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'INVALID_AGE_CATEGORY: %', COALESCE(v_member->>'age_category_code', '');
    END IF;
    v_total_amount := v_total_amount + v_fee_row.fee_amount;
    v_member_count := v_member_count + 1;
  END LOOP;

  SELECT COALESCE(reservation_ttl_minutes, 2880) INTO v_ttl_minutes
  FROM event_settings WHERE event_id = v_event.id LIMIT 1;

  v_payment_method := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'method'), ''), 'CASH');
  v_norm_method := CASE WHEN v_payment_method = 'BKASH_PRA' THEN 'BKASH' ELSE v_payment_method END;
  v_pay_amount := GREATEST(COALESCE((p_payload->'payment'->>'amount')::INTEGER, 0), 0);
  v_trx_id := NULLIF(TRIM(p_payload->'payment'->>'trx_id'), '');
  v_sender_phone := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'sender_phone'), ''), '');
  v_payment_date := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'payment_date'), '')::DATE, CURRENT_DATE);
  v_payment_ref := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'payment_reference'), ''), '');
  v_notes := COALESCE(NULLIF(TRIM(p_payload->'payment'->>'notes'), ''), '');

  IF v_total_amount > 0 AND v_pay_amount > 0 THEN
    SELECT * INTO v_pm_row FROM payment_methods WHERE event_id = v_event.id AND code = v_norm_method LIMIT 1;
    IF FOUND AND NOT v_pm_row.is_active THEN
      RAISE EXCEPTION 'PAYMENT_METHOD_INACTIVE: %', v_norm_method;
    END IF;
  END IF;

  IF v_total_amount > 0 AND v_pay_amount > 0 AND v_norm_method IN ('BKASH', 'NAGAD', 'ROCKET', 'BANK', 'OTHER') AND v_trx_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM payments
      WHERE event_id = v_event.id
        AND (CASE WHEN method = 'BKASH_PRA' THEN 'BKASH' ELSE method END) = v_norm_method
        AND COALESCE(receiving_account_snapshot, '') = COALESCE(v_pm_row.receiving_account_number, '')
        AND lower(trx_id) = lower(v_trx_id)
        AND status NOT IN ('VOID', 'REJECTED')
    ) THEN
      RAISE EXCEPTION 'DUPLICATE_TRX_ID';
    END IF;
  END IF;

  v_is_cash_auto_verify := (
    v_norm_method IN ('CASH', 'SPONSORED')
    AND v_actor_role IN ('HISHAB', 'SUPER_ADMIN')
  );

  IF v_total_amount = 0 THEN
    v_reg_status := 'CONFIRMED';
    v_booking_status := 'CONFIRMED';
    v_pay_status := 'FREE';
    v_target_inv_status := 'SOLD';
    v_paid_amount := 0;
    v_deadline := NULL;
  ELSIF v_pay_amount <= 0 THEN
    v_reg_status := 'PENDING';
    v_booking_status := 'BOOKED';
    v_pay_status := 'UNPAID';
    v_target_inv_status := 'RESERVED';
    v_paid_amount := 0;
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  ELSIF v_is_cash_auto_verify THEN
    v_pay_row_status := 'VERIFIED';
    v_paid_amount := v_pay_amount;
    IF v_paid_amount >= v_total_amount THEN
      v_reg_status := 'CONFIRMED';
      v_booking_status := 'CONFIRMED';
      v_pay_status := 'PAID';
      v_target_inv_status := 'SOLD';
      v_deadline := NULL;
    ELSE
      v_reg_status := 'PENDING';
      v_booking_status := 'PENDING_VERIFICATION';
      v_pay_status := 'PARTIAL';
      v_target_inv_status := 'RESERVED';
      v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
    END IF;
  ELSE
    -- Non-Hishab cash or MFS digital submission must pass HISHAB/Treasurer verification
    v_pay_row_status := 'PENDING_VERIFICATION';
    v_reg_status := 'PENDING';
    v_booking_status := 'PENDING_VERIFICATION';
    v_pay_status := 'PENDING_VERIFICATION';
    v_target_inv_status := 'RESERVED';
    v_paid_amount := 0;
    v_deadline := NOW() + make_interval(mins => v_ttl_minutes);
  END IF;

  LOOP
    v_tracking_code := 'ANV27-' || upper(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM families WHERE tracking_code = v_tracking_code);
  END LOOP;

  INSERT INTO families (
    event_id, tracking_code, primary_phone, primary_address,
    building_id, custom_building_name, total_members, total_fee
  ) VALUES (
    v_event.id, v_tracking_code, TRIM(p_payload->'members'->0->>'phone'), TRIM(p_payload->'members'->0->>'address'),
    v_building_id, v_custom_building, v_member_count, v_total_amount
  )
  RETURNING id INTO v_family_id;

  INSERT INTO registrations (
    event_id, family_id, channel, registration_status, booking_status,
    payment_status, payment_deadline_at, total_amount, paid_amount, due_amount,
    client_request_id, created_by_user_id, created_by_name
  ) VALUES (
    v_event.id, v_family_id, v_channel, v_reg_status, v_booking_status,
    v_pay_status, v_deadline, v_total_amount, v_paid_amount, GREATEST(0, v_total_amount - v_paid_amount),
    v_client_request_id, v_actor_id, v_actor_name
  )
  RETURNING id INTO v_registration_id;

  FOR v_member IN SELECT * FROM jsonb_array_elements(p_payload->'members')
  LOOP
    v_idx := v_idx + 1;
    SELECT * INTO v_fee_row FROM fee_structures
    WHERE event_id = v_event.id AND code = (v_member->>'age_category_code') AND is_active = TRUE LIMIT 1;
    v_photo_url := NULLIF(TRIM(v_member->>'photo_url'), '');

    INSERT INTO participants (
      event_id, family_id, registration_id, member_order,
      name, age, age_category_code, age_category_label_bn, fee_snapshot,
      food_preference, phone, address, tshirt_size, special_needs, remarks,
      photo_url, photo_status, photo_submitted_at
    ) VALUES (
      v_event.id, v_family_id, v_registration_id, v_idx,
      TRIM(v_member->>'name'),
      NULLIF(TRIM(v_member->>'age'), '')::INTEGER,
      v_fee_row.code, v_fee_row.label_bn, v_fee_row.fee_amount,
      v_member->>'food_preference',
      TRIM(v_member->>'phone'), TRIM(v_member->>'address'),
      COALESCE(NULLIF(TRIM(v_member->>'tshirt_size'), ''), 'NONE'),
      NULLIF(TRIM(v_member->>'special_needs'), ''),
      NULLIF(TRIM(v_member->>'remarks'), ''),
      v_photo_url,
      CASE WHEN v_photo_url IS NOT NULL THEN 'PENDING' ELSE 'NONE' END,
      CASE WHEN v_photo_url IS NOT NULL THEN NOW() ELSE NULL END
    )
    RETURNING id INTO v_participant_id;
    v_participant_ids := array_append(v_participant_ids, v_participant_id);
  END LOOP;

  PERFORM public.reserve_or_assign_unified_tickets(
    v_event.id, v_registration_id, v_participant_ids,
    v_channel, v_target_inv_status, v_pref_seqs,
    v_actor_role, v_actor_name
  );

  SELECT p.ticket_code INTO v_first_ticket_code
  FROM participants p WHERE p.registration_id = v_registration_id ORDER BY p.member_order ASC LIMIT 1;

  IF v_total_amount > 0 AND v_pay_amount > 0 THEN
    INSERT INTO payments (
      event_id, registration_id, family_id, method, amount, sender_phone,
      trx_id, payment_date, payment_reference, notes, status,
      verified_by_user_id, verified_by_name, verified_at,
      submitted_by_name, created_by_user_id,
      payment_method_id, receiving_account_snapshot, receiving_holder_snapshot
    ) VALUES (
      v_event.id, v_registration_id, v_family_id, v_norm_method, v_pay_amount, v_sender_phone,
      UPPER(COALESCE(v_trx_id, '')), v_payment_date, v_payment_ref, v_notes, v_pay_row_status,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN v_actor_id ELSE NULL END,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN v_actor_name ELSE NULL END,
      CASE WHEN v_pay_row_status = 'VERIFIED' THEN NOW() ELSE NULL END,
      v_actor_name, v_actor_id,
      v_pm_row.id, COALESCE(v_pm_row.receiving_account_number, ''), COALESCE(v_pm_row.account_holder_name, '')
    )
    RETURNING id INTO v_payment_id;

    IF v_norm_method = 'CASH' THEN
      INSERT INTO cash_ledger (
        event_id, entry_type, payment_id, collector_user_id, collector_name,
        amount, handover_status, notes
      ) VALUES (
        v_event.id, 'COLLECTION', v_payment_id, v_actor_id, v_actor_name,
        v_pay_amount, 'NOT_HANDED_OVER',
        'Auto cash collection (' || v_channel || ') — ' || COALESCE(v_first_ticket_code, v_tracking_code)
      );
    END IF;

    IF v_pay_row_status = 'PENDING_VERIFICATION' THEN
      PERFORM public.dispatch_admin_notification(
        v_event.id,
        'PAYMENT_VERIFICATION_PENDING',
        'পেমেন্ট অনুমোদনের অপেক্ষায়',
        COALESCE(v_first_ticket_code, v_tracking_code) || ' (' || v_channel || ') এর ৳' || v_pay_amount::TEXT || ' পেমেন্ট হিসাব অনুমোদনের অপেক্ষায়।',
        v_first_ticket_code, v_registration_id, v_payment_id,
        '/admin/finance?tab=verify', 'pay-pending:' || v_payment_id::TEXT, 'FINANCE'
      );
    END IF;
  END IF;

  PERFORM public.dispatch_admin_notification(
    v_event.id,
    CASE WHEN v_channel IN ('PAPERBOOK', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED') THEN 'PAPERBOOK_SALE_CREATED' ELSE 'BOOTH_BOOKING_CREATED' END,
    CASE WHEN v_channel IN ('PAPERBOOK', 'OFFLINE_BOOK', 'OFFLINE_PREPRINTED') THEN 'নতুন পেপারবুক বিক্রয়' ELSE 'নতুন কমিটি বুথ নিবন্ধন' END,
    COALESCE(v_first_ticket_code, v_tracking_code) || ' (' || v_member_count::TEXT || ' জন) — ' || v_actor_name || '।',
    v_first_ticket_code, v_registration_id, v_payment_id,
    '/admin/inventory?ticket=' || COALESCE(v_first_ticket_code, ''),
    'reg-admin:' || v_registration_id::TEXT, 'OPS'
  );

  INSERT INTO audit_logs (event_id, actor_type, actor_id, action, entity_type, entity_id, module, details)
  VALUES (
    v_event.id, v_actor_role, v_actor_id, 'ADMIN_REGISTRATION_CREATED', 'registrations', v_registration_id, 'TICKET',
    jsonb_build_object('channel', v_channel, 'tracking_code', v_tracking_code, 'booking_status', v_booking_status, 'ticket_code', v_first_ticket_code)
  );

  RETURN jsonb_build_object('idempotent_replay', FALSE, 'registration_id', v_registration_id, 'tracking_code', v_tracking_code);
END;
$$;

-- 6. Central Live Inventory QR / Ticket Resolver for Admin Scan & Sell
CREATE OR REPLACE FUNCTION public.admin_scan_ticket_inventory(
  p_event_id UUID,
  p_token_hash TEXT DEFAULT NULL,
  p_ticket_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot ticket_inventory%ROWTYPE;
  v_part participants%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_fam families%ROWTYPE;
  v_qr qr_tokens%ROWTYPE;
BEGIN
  PERFORM public.sweep_expired_ticket_reservations(p_event_id);

  IF p_token_hash IS NOT NULL AND TRIM(p_token_hash) <> '' THEN
    SELECT * INTO v_slot FROM public.ticket_inventory
    WHERE event_id = p_event_id AND qr_token_hash = TRIM(p_token_hash) LIMIT 1;

    IF NOT FOUND THEN
      SELECT * INTO v_qr FROM public.qr_tokens
      WHERE event_id = p_event_id AND token_hash = TRIM(p_token_hash) LIMIT 1;
      IF FOUND THEN
        IF v_qr.status = 'REVOKED' THEN
          RETURN jsonb_build_object('found', TRUE, 'scan_state', 'REVOKED');
        END IF;
        SELECT * INTO v_slot FROM public.ticket_inventory
        WHERE event_id = p_event_id AND participant_id = v_qr.participant_id LIMIT 1;
      END IF;
    END IF;
  ELSIF p_ticket_code IS NOT NULL AND TRIM(p_ticket_code) <> '' THEN
    SELECT * INTO v_slot FROM public.ticket_inventory
    WHERE event_id = p_event_id AND ticket_code = UPPER(TRIM(p_ticket_code)) LIMIT 1;
  END IF;

  IF NOT FOUND OR v_slot.id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE, 'scan_state', 'INVALID');
  END IF;

  IF v_slot.participant_id IS NOT NULL THEN
    SELECT * INTO v_part FROM public.participants WHERE id = v_slot.participant_id LIMIT 1;
  END IF;
  IF v_slot.registration_id IS NOT NULL THEN
    SELECT * INTO v_reg FROM public.registrations WHERE id = v_slot.registration_id LIMIT 1;
    IF FOUND THEN
      SELECT * INTO v_fam FROM public.families WHERE id = v_reg.family_id LIMIT 1;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'scan_state', CASE
      WHEN v_slot.inventory_status = 'AVAILABLE' THEN 'AVAILABLE'
      WHEN v_slot.inventory_status = 'SOLD' THEN 'SOLD'
      WHEN v_slot.inventory_status = 'CANCELLED' THEN 'CANCELLED'
      WHEN v_reg.id IS NOT NULL AND COALESCE(v_reg.booking_status, 'BOOKED') IN ('PENDING_VERIFICATION') THEN 'PAYMENT_PENDING'
      WHEN v_reg.id IS NOT NULL AND v_reg.payment_status IN ('PENDING_VERIFICATION', 'PARTIAL') THEN 'PAYMENT_PENDING'
      ELSE 'BOOKED'
    END,
    'ticket_id', v_slot.id,
    'ticket_seq', v_slot.ticket_seq,
    'ticket_code', v_slot.ticket_code,
    'inventory_status', v_slot.inventory_status,
    'qr_key_version', v_slot.qr_key_version,
    'sales_channel', v_slot.sales_channel,
    'reserved_at', v_slot.reserved_at,
    'reserved_until', COALESCE(v_reg.payment_deadline_at, v_slot.reserved_until),
    'sold_at', v_slot.sold_at,
    'registration_id', v_reg.id,
    'tracking_code', v_fam.tracking_code,
    'booking_status', v_reg.booking_status,
    'payment_status', v_reg.payment_status,
    'total_amount', v_reg.total_amount,
    'paid_amount', v_reg.paid_amount,
    'due_amount', v_reg.due_amount,
    'participant_id', v_part.id,
    'participant_name', v_part.name,
    'participant_phone', v_part.phone
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_admin_notification(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_register_committee_or_paperbook(JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_scan_ticket_inventory(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_scan_ticket_inventory(UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.rpc_register_committee_or_paperbook(JSONB) TO service_role;
