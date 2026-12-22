-- ============================================================================
-- Migration 011: 5-Level Committee Hierarchy
-- - Level 4: "সার্বিক দিক নির্দেশনা" (Subtitle: "উপদেষ্টামণ্ডলী", uniform GRID_MEMBERS)
-- - Level 5: "পৃষ্ঠপোষক মণ্ডলী" (GRID_MEMBERS, display_order 5)
-- ============================================================================

UPDATE committee_groups
SET
  name_bn = 'সার্বিক দিক নির্দেশনা',
  subtitle_bn = 'উপদেষ্টামণ্ডলী',
  layout_type = 'GRID_MEMBERS',
  updated_at = NOW()
WHERE code = 'LEVEL_4';

WITH ev AS (
  SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1
)
INSERT INTO committee_groups (event_id, code, name_bn, subtitle_bn, layout_type, display_order, is_active)
SELECT ev.id, 'LEVEL_5', 'পৃষ্ঠপোষক মণ্ডলী', '', 'GRID_MEMBERS', 5, TRUE
FROM ev
ON CONFLICT (event_id, code) DO NOTHING;
