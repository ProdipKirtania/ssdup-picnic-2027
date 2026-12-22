-- ============================================================================
-- SSDuP Picnic Management Platform - Unique QR Digital Ticket & Verification
-- ============================================================================

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS public_ticket_code TEXT UNIQUE;

ALTER TABLE qr_tokens
  ADD COLUMN IF NOT EXISTS token_value TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS regenerated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS regenerated_by_user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_qr_tokens_token_value ON qr_tokens (token_value)
  WHERE token_value IS NOT NULL;

-- Secure server/RPC lookup by SHA-256 token hash returning ONLY authorized single-ticket public data.
-- Direct SELECT on tickets and qr_tokens remains blocked for anon/public roles by RLS.
CREATE OR REPLACE FUNCTION get_public_ticket_by_token_hash(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_qr qr_tokens%ROWTYPE;
  v_ticket tickets%ROWTYPE;
  v_participant participants%ROWTYPE;
  v_reg registrations%ROWTYPE;
  v_family families%ROWTYPE;
BEGIN
  SELECT * INTO v_qr
  FROM qr_tokens
  WHERE token_hash = p_token_hash
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID');
  END IF;

  SELECT * INTO v_ticket FROM tickets WHERE id = v_qr.ticket_id LIMIT 1;
  SELECT * INTO v_participant FROM participants WHERE id = v_qr.participant_id LIMIT 1;
  IF NOT FOUND OR v_ticket.id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE, 'status', 'INVALID');
  END IF;

  SELECT * INTO v_reg FROM registrations WHERE id = v_participant.registration_id LIMIT 1;
  SELECT * INTO v_family FROM families WHERE id = v_participant.family_id LIMIT 1;

  IF v_qr.status = 'REVOKED'
     OR v_ticket.status = 'REVOKED'
     OR v_reg.id IS NULL
     OR v_reg.registration_status IN ('VOID', 'REJECTED') THEN
    RETURN jsonb_build_object(
      'found', TRUE,
      'status', 'REVOKED',
      'ticket_serial', v_participant.ticket_serial,
      'tracking_code', COALESCE(v_family.tracking_code, '')
    );
  END IF;

  RETURN jsonb_build_object(
    'found', TRUE,
    'status', 'ACTIVE',
    'participant_id', v_participant.id,
    'public_ticket_id', COALESCE(v_ticket.public_ticket_code, v_family.tracking_code || '-' || LPAD(v_participant.ticket_serial::TEXT, 3, '0')),
    'ticket_serial', v_participant.ticket_serial,
    'tracking_code', COALESCE(v_family.tracking_code, ''),
    'name', v_participant.name,
    'age_category_label_bn', v_participant.age_category_label_bn,
    'fee_snapshot', v_participant.fee_snapshot,
    'food_preference', v_participant.food_preference,
    'tshirt_size', v_participant.tshirt_size,
    'channel', v_reg.channel,
    'registration_status', v_reg.registration_status,
    'payment_status', v_reg.payment_status,
    'due_amount', v_reg.due_amount,
    'paid_amount', v_reg.paid_amount,
    'total_amount', v_reg.total_amount,
    'ticket_status', v_ticket.status,
    'qr_token', COALESCE(v_qr.token_value, '')
  );
END;
$$;
