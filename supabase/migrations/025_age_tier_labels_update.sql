-- ============================================================================
-- Migration 025: Clarify approved fee tier labels (0-3, 4-8, 9+ years)
-- Preserves existing tier codes (UNDER_3, AGE_4_8, AGE_8_PLUS) & boundaries
-- ============================================================================

UPDATE public.fee_structures
SET
  label_bn = '০–৩ বছর',
  age_range_note_bn = 'অনূর্ধ্ব ৩ বছর (০–৩)',
  min_age = 0,
  max_age = 3,
  updated_at = NOW()
WHERE code = 'UNDER_3';

UPDATE public.fee_structures
SET
  label_bn = '৪–৮ বছর',
  age_range_note_bn = '৪ থেকে ৮ বছর পর্যন্ত',
  min_age = 4,
  max_age = 8,
  updated_at = NOW()
WHERE code = 'AGE_4_8';

UPDATE public.fee_structures
SET
  label_bn = '৯+ বছর',
  age_range_note_bn = '৯ বছর ও তদূর্ধ্ব',
  min_age = 9,
  max_age = NULL,
  updated_at = NOW()
WHERE code = 'AGE_8_PLUS';

UPDATE public.event_settings
SET
  age_boundaries_approved = TRUE,
  updated_at = NOW();
