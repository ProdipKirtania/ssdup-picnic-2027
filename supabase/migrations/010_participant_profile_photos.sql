-- ============================================================================
-- Migration 010: Participant Profile / Digital Ticket Photos & Moderation
-- Allows verified participants to upload gallery photos or capture selfies
-- for their digital tickets, subject to admin approval before public display.
-- ============================================================================

ALTER TABLE participants
  ADD COLUMN IF NOT EXISTS photo_url TEXT NULL,
  ADD COLUMN IF NOT EXISTS photo_status TEXT NOT NULL DEFAULT 'NONE'
    CHECK (photo_status IN ('NONE', 'PENDING', 'APPROVED', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS photo_rejection_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS photo_submitted_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS photo_reviewed_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS photo_reviewed_by TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_participants_photo_status
  ON participants (event_id, photo_status);
