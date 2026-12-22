-- ============================================================================
-- SSDuP Picnic Management Platform - Building-Wise Family Registration & Search
-- + Adult Musical Chair Addition
-- ============================================================================

CREATE TABLE IF NOT EXISTS buildings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name_bn TEXT NOT NULL,
  is_other BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_buildings_unique_event_name
  ON buildings (event_id, LOWER(TRIM(name_bn)));

CREATE INDEX IF NOT EXISTS idx_buildings_order
  ON buildings (event_id, display_order);

-- Associate building at the FAMILY level (preserving all legacy records cleanly)
ALTER TABLE families
  ADD COLUMN IF NOT EXISTS building_id UUID REFERENCES buildings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS custom_building_name TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_families_building
  ON families (building_id);

-- RLS: Public can read active building names ONLY (never expose participant lists publicly)
ALTER TABLE buildings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active buildings" ON buildings;
CREATE POLICY "Public read active buildings" ON buildings
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

-- Seed initial 7 building options
WITH ev AS (
  SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1
)
INSERT INTO buildings (event_id, name_bn, is_other, is_active, display_order)
SELECT ev.id, v.name_bn, v.is_other, TRUE, v.ord
FROM ev
CROSS JOIN (
  VALUES
    ('শান্তিনিকেতন', FALSE, 1),
    ('গ্রীন হাউস', FALSE, 2),
    ('মাতৃছায়া', FALSE, 3),
    ('আনন্দ-ভবন', FALSE, 4),
    ('গীতা ভবন', FALSE, 5),
    ('শ্রুতি ভবন', FALSE, 6),
    ('অন্যান্য', TRUE, 99)
) AS v(name_bn, is_other, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM buildings existing
  WHERE existing.event_id = ev.id
    AND LOWER(TRIM(existing.name_bn)) = LOWER(TRIM(v.name_bn))
);

-- Add Musical Chair for Adults in picnic_games idempotently
WITH ev AS (
  SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1
)
INSERT INTO picnic_games (
  event_id, category, name_bn, icon_key, description_bn, age_category_bn, rules_bn, scheduled_time_bn, prize_info_bn, publication_status, display_order, is_active
)
SELECT
  ev.id,
  'ADULT',
  'Musical Chair',
  'music',
  'গানের তালে বড়দের আনন্দদায়ক চেয়ার দখল প্রতিযোগিতা',
  'প্রাপ্তবয়স্ক',
  'মিউজিক থামার সাথে সাথে খালি চেয়ারে বসতে হবে। প্রতি রাউন্ডে একটি করে চেয়ার কমবে।',
  'সকাল ১০:০০ – ১২:৩০',
  'বিজয়ীদের জন্য বিশেষ পুরস্কার',
  'PUBLISHED',
  7,
  TRUE
FROM ev
WHERE NOT EXISTS (
  SELECT 1 FROM picnic_games existing
  WHERE existing.event_id = ev.id
    AND existing.category = 'ADULT'
    AND existing.name_bn = 'Musical Chair'
);
