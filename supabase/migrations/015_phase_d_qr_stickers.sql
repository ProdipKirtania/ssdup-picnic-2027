-- ============================================================================
-- Migration 015 (Phase D): A4 QR Sticker Sheet & Unified Print Tracking
-- Allows batch_type = 'QR_STICKER_SHEET' in print_batches while keeping
-- full physical 3-ticket bulk prints and QR sticker prints separated.
-- ============================================================================

ALTER TABLE print_batches DROP CONSTRAINT IF EXISTS print_batches_batch_type_check;
ALTER TABLE print_batches ADD CONSTRAINT print_batches_batch_type_check
  CHECK (batch_type IN ('DIGITAL_BULK', 'PAPER_BOOK_BLANK', 'QR_STICKER_SHEET'));

CREATE OR REPLACE FUNCTION admin_increment_ticket_print_counts(
  p_event_id UUID,
  p_seq_start INTEGER,
  p_seq_end INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE ticket_inventory
  SET print_count = COALESCE(print_count, 0) + 1,
      last_printed_at = NOW(),
      updated_at = NOW()
  WHERE event_id = p_event_id
    AND ticket_seq BETWEEN p_seq_start AND p_seq_end;
END;
$$;

REVOKE ALL ON FUNCTION admin_increment_ticket_print_counts(UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION admin_increment_ticket_print_counts(UUID, INTEGER, INTEGER) TO service_role;
