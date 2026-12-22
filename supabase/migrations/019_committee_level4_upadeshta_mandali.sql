-- ============================================================================
-- Migration 019: Rename Committee Level 4 heading to "উপদেষ্টা মন্ডলী"
-- Ensures no committee group is titled "প্রধান উপদেষ্টা".
-- ============================================================================

UPDATE committee_groups
SET
  name_bn = 'উপদেষ্টা মন্ডলী',
  subtitle_bn = 'সার্বিক দিক নির্দেশনা',
  layout_type = 'GRID_MEMBERS',
  updated_at = NOW()
WHERE code = 'LEVEL_4';
