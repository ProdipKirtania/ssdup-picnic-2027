-- ============================================================================
-- Migration 017: Committee Member Mobile Number for 1-Click Call on Landing Page
-- ============================================================================

ALTER TABLE committee_members
  ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
