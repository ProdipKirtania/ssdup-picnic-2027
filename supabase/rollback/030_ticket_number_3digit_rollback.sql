-- ============================================================================
-- Rollback Script for Migration 030 (3-Digit -> SSDUP-0001..0500)
-- Restores SSDUP-0001..SSDUP-0500 from ticket_number_migration_audit / legacy_ticket_code
-- while preserving UUID keys, payments, participants, and QR token hashes.
-- ============================================================================

BEGIN;

DROP TRIGGER IF EXISTS trg_ticket_inventory_sync_3digit ON public.ticket_inventory;
DROP TRIGGER IF EXISTS trg_participants_sync_3digit ON public.participants;
ALTER TABLE public.ticket_inventory DROP CONSTRAINT IF EXISTS chk_ticket_code_format;
ALTER TABLE public.ticket_inventory DROP CONSTRAINT IF EXISTS chk_ticket_number_format;

ALTER TABLE public.ticket_inventory ALTER COLUMN ticket_code TYPE TEXT;

UPDATE public.ticket_inventory ti
SET
  ticket_code = COALESCE(m.old_ticket_code, ti.legacy_ticket_code, 'SSDUP-' || LPAD(ti.ticket_seq::TEXT, 4, '0')),
  updated_at = NOW()
FROM public.ticket_number_migration_audit m
WHERE m.ticket_id = ti.id;

ALTER TABLE public.ticket_inventory
  ADD CONSTRAINT chk_ticket_code_format CHECK (ticket_code ~ '^SSDUP-0[0-9]{3}$');

ALTER TABLE public.participants ALTER COLUMN ticket_code TYPE TEXT;
UPDATE public.participants
SET ticket_code = COALESCE(legacy_ticket_code, 'SSDUP-' || LPAD(ticket_serial::TEXT, 4, '0'))
WHERE ticket_code IS NOT NULL AND ticket_serial BETWEEN 1 AND 500;

UPDATE public.tickets
SET public_ticket_code = COALESCE(legacy_public_ticket_code, 'SSDUP-' || LPAD(ticket_serial::TEXT, 4, '0'))
WHERE public_ticket_code IS NOT NULL AND ticket_serial BETWEEN 1 AND 500;

UPDATE public.ticket_lifecycle_logs
SET ticket_code = 'SSDUP-0' || ticket_code
WHERE ticket_code ~ '^[0-9]{3}$';

UPDATE public.raffle_winners
SET ticket_code = 'SSDUP-0' || ticket_code
WHERE ticket_code ~ '^[0-9]{3}$';

COMMIT;
