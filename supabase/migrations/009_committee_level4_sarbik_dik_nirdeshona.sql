-- ============================================================================
-- Migration 009: Rename Committee Level 4 heading to "সার্বিক দিক নির্দেশনা"
-- so multiple advisors / chief advisor can be managed dynamically under it.
-- ============================================================================

UPDATE committee_groups
SET
  name_bn = 'সার্বিক দিক নির্দেশনা',
  subtitle_bn = 'প্রধান উপদেষ্টা ও উপদেষ্টামণ্ডলী',
  updated_at = NOW()
WHERE code = 'LEVEL_4'
  AND name_bn = 'প্রধান উপদেষ্টা';
