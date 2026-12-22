-- ============================================================================
-- Migration 018: Supabase `extensions` Search Path Fix & 500-Ticket Repair
-- On hosted Supabase PostgreSQL, pgcrypto (digest, gen_random_bytes) lives in
-- the `extensions` schema. SECURITY DEFINER functions with `SET search_path = public`
-- must include `extensions` so digest()/gen_random_bytes() resolve cleanly.
-- Also ensures 500 unified tickets (SSDUP-0001..0500) are seeded once seed.sql
-- has inserted the `ananda-bhromon-2027` event row.
-- ============================================================================

ALTER FUNCTION public.seed_event_serials(UUID) SET search_path = public, extensions;
ALTER FUNCTION public.allocate_next_serial(UUID, TEXT, UUID) SET search_path = public, extensions;
ALTER FUNCTION public.get_public_event_summary(TEXT) SET search_path = public, extensions;
ALTER FUNCTION public.register_family(JSONB) SET search_path = public, extensions;
ALTER FUNCTION public.lookup_registration_status(TEXT, TEXT) SET search_path = public, extensions;
ALTER FUNCTION public.get_public_ticket_by_token_hash(TEXT) SET search_path = public, extensions;
ALTER FUNCTION public.seed_and_reconcile_500_tickets(UUID) SET search_path = public, extensions;
ALTER FUNCTION public.sweep_expired_ticket_reservations(UUID) SET search_path = public, extensions;
ALTER FUNCTION public.reserve_or_assign_unified_tickets(
  UUID, UUID, UUID[], TEXT, TEXT, INTEGER[], TEXT, TEXT
) SET search_path = public, extensions;
ALTER FUNCTION public.admin_confirm_tickets_on_sale(
  UUID, TEXT, TEXT, TEXT
) SET search_path = public, extensions;
ALTER FUNCTION public.admin_increment_ticket_print_counts(
  UUID, INTEGER, INTEGER
) SET search_path = public, extensions;

-- Idempotently ensure the 500-ticket inventory (SSDUP-0001..0500) exists once event is seeded
DO $$
DECLARE
  v_event_id UUID;
BEGIN
  SELECT id INTO v_event_id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1;
  IF v_event_id IS NOT NULL THEN
    PERFORM seed_and_reconcile_500_tickets(v_event_id);
  END IF;
END;
$$;
