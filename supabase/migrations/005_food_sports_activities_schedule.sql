-- ============================================================================
-- SSDuP Picnic Management Platform - Food Menu, Sports & Games, Entertainment & Schedule
-- ============================================================================

-- 1. FOOD MENU SECTIONS (controls Breakfast, Lunch Amish, Lunch Vegetarian approval status, Snacks)
CREATE TABLE IF NOT EXISTS food_menu_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL
    CHECK (section_key IN ('BREAKFAST', 'LUNCH_AMISH', 'LUNCH_VEG', 'AFTERNOON_SNACKS')),
  title_bn TEXT NOT NULL,
  subtitle_bn TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT 'PUBLISHED'
    CHECK (approval_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED')),
  pending_note_bn TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, section_key)
);

CREATE INDEX IF NOT EXISTS idx_food_menu_sections_order
  ON food_menu_sections (event_id, display_order);

-- 2. FOOD MENU ITEMS
CREATE TABLE IF NOT EXISTS food_menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  section_key TEXT NOT NULL
    CHECK (section_key IN ('BREAKFAST', 'LUNCH_AMISH', 'LUNCH_VEG', 'AFTERNOON_SNACKS')),
  name_bn TEXT NOT NULL,
  description_bn TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  publication_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_food_menu_items_section_order
  ON food_menu_items (event_id, section_key, display_order);

-- 3. SPORTS & GAMES
CREATE TABLE IF NOT EXISTS picnic_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('CHILDREN', 'ADULT', 'FAMILY')),
  name_bn TEXT NOT NULL,
  icon_key TEXT NOT NULL DEFAULT 'trophy',
  image_url TEXT,
  description_bn TEXT NOT NULL DEFAULT '',
  age_category_bn TEXT NOT NULL DEFAULT '',
  rules_bn TEXT NOT NULL DEFAULT '',
  participant_limit INTEGER,
  scheduled_time_bn TEXT NOT NULL DEFAULT '',
  prize_info_bn TEXT NOT NULL DEFAULT '',
  publication_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_picnic_games_category_order
  ON picnic_games (event_id, category, display_order);

-- 4. ENTERTAINMENT & SPECIAL ACTIVITIES
CREATE TABLE IF NOT EXISTS entertainment_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  activity_type TEXT NOT NULL
    CHECK (activity_type IN ('CULTURAL', 'PHOTO_BOOTH', 'KIDS_CORNER', 'OPEN_MIC', 'LUCKY_DRAW', 'SPECIAL_AWARD')),
  title_bn TEXT NOT NULL,
  subtitle_bn TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  highlights_bn JSONB NOT NULL DEFAULT '[]'::jsonb,
  icon_key TEXT NOT NULL DEFAULT 'sparkles',
  image_url TEXT,
  scheduled_time_bn TEXT NOT NULL DEFAULT '',
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  publication_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_entertainment_activities_order
  ON entertainment_activities (event_id, display_order);

-- 5. EVENT SCHEDULE ITEMS
CREATE TABLE IF NOT EXISTS event_schedule_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  title_bn TEXT NOT NULL,
  start_time_label TEXT NOT NULL,
  end_time_label TEXT NOT NULL DEFAULT '',
  time_range_display TEXT NOT NULL,
  description_bn TEXT NOT NULL DEFAULT '',
  publication_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (publication_status IN ('DRAFT', 'PENDING_APPROVAL', 'PUBLISHED')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_schedule_order
  ON event_schedule_items (event_id, display_order);

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY (Public reads ONLY Published & Active content)
-- ----------------------------------------------------------------------------
ALTER TABLE food_menu_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE picnic_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE entertainment_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_schedule_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read food_menu_sections" ON food_menu_sections;
CREATE POLICY "Public read food_menu_sections" ON food_menu_sections
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Public read published food_menu_items" ON food_menu_items;
CREATE POLICY "Public read published food_menu_items" ON food_menu_items
  FOR SELECT TO anon, authenticated
  USING (
    publication_status = 'PUBLISHED'
    AND is_active = TRUE
    AND EXISTS (
      SELECT 1 FROM food_menu_sections s
      WHERE s.event_id = food_menu_items.event_id
        AND s.section_key = food_menu_items.section_key
        AND s.approval_status = 'PUBLISHED'
    )
  );

DROP POLICY IF EXISTS "Public read published picnic_games" ON picnic_games;
CREATE POLICY "Public read published picnic_games" ON picnic_games
  FOR SELECT TO anon, authenticated
  USING (publication_status = 'PUBLISHED' AND is_active = TRUE);

DROP POLICY IF EXISTS "Public read published entertainment_activities" ON entertainment_activities;
CREATE POLICY "Public read published entertainment_activities" ON entertainment_activities
  FOR SELECT TO anon, authenticated
  USING (publication_status = 'PUBLISHED' AND is_active = TRUE);

DROP POLICY IF EXISTS "Public read published event_schedule_items" ON event_schedule_items;
CREATE POLICY "Public read published event_schedule_items" ON event_schedule_items
  FOR SELECT TO anon, authenticated
  USING (publication_status = 'PUBLISHED' AND is_active = TRUE);

-- ----------------------------------------------------------------------------
-- INITIAL SEED DATA
-- ----------------------------------------------------------------------------
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1)
INSERT INTO food_menu_sections (event_id, section_key, title_bn, subtitle_bn, approval_status, pending_note_bn, display_order)
SELECT ev.id, v.section_key, v.title_bn, v.subtitle_bn, v.approval_status, v.pending_note_bn, v.display_order
FROM ev
CROSS JOIN (
  VALUES
    ('BREAKFAST', 'সকালের নাশতা', 'সকাল ৮:০০ – ৯:৩০', 'PUBLISHED', '', 1),
    ('LUNCH_AMISH', 'দুপুরের খাবার (আমিষ — অনুমোদিত)', 'নিশ্চিতকৃত আমিষ মেনু', 'PUBLISHED', '', 2),
    ('LUNCH_VEG', 'দুপুরের খাবার (নিরামিষ)', 'অনুমোদনের অপেক্ষায়', 'PENDING_APPROVAL', 'নিরামিষ মেনু এখনো ঘোষিত হয়নি / অনুমোদনের অপেক্ষায় রয়েছে। আয়োজক কমিটি চূড়ান্ত অনুমোদন দিলে এখানে প্রকাশিত হবে।', 3),
    ('AFTERNOON_SNACKS', 'বিকেলের নাশতা', 'বিকাল ৪:৩০ – ৫:০০', 'PUBLISHED', '', 4)
) AS v(section_key, title_bn, subtitle_bn, approval_status, pending_note_bn, display_order)
ON CONFLICT (event_id, section_key) DO NOTHING;

-- Seed Breakfast, Confirmed Amish Lunch (exact 8 names preserved), Afternoon Snacks
-- Note: Zero invented Vegetarian items!
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1)
INSERT INTO food_menu_items (event_id, section_key, name_bn, description_bn, publication_status, display_order, is_active)
SELECT ev.id, v.section_key, v.name_bn, v.description_bn, 'PUBLISHED', v.ord, TRUE
FROM ev
CROSS JOIN (
  VALUES
    ('BREAKFAST', 'লুচি / পরোটা', 'গরম পরিবেশন', 1),
    ('BREAKFAST', 'আলুর দম', 'প্রস্তাবিত সকালের আইটেম', 2),
    ('BREAKFAST', 'জিলাপি', 'মিষ্টিমুখ', 3),
    ('BREAKFAST', 'কলা', 'তাজা ফল', 4),
    ('BREAKFAST', 'চা', 'গরম চা', 5),
    ('BREAKFAST', 'পানি', 'বিশুদ্ধ খাবার পানি', 6),
    ('LUNCH_AMISH', 'Plain Polaw', 'নিশ্চিতকৃত আমিষ মেনু', 1),
    ('LUNCH_AMISH', 'Chicken Roast', 'নিশ্চিতকৃত আমিষ মেনু', 2),
    ('LUNCH_AMISH', 'Mutton Rezala', 'নিশ্চিতকৃত আমিষ মেনু', 3),
    ('LUNCH_AMISH', 'Chinese Vegetable', 'নিশ্চিতকৃত আমিষ মেনু', 4),
    ('LUNCH_AMISH', 'Salad', 'নিশ্চিতকৃত আমিষ মেনু', 5),
    ('LUNCH_AMISH', 'Dessert', 'নিশ্চিতকৃত আমিষ মেনু', 6),
    ('LUNCH_AMISH', 'Water', 'নিশ্চিতকৃত আমিষ মেনু', 7),
    ('LUNCH_AMISH', 'Cold Drinks', 'নিশ্চিতকৃত আমিষ মেনু', 8),
    ('AFTERNOON_SNACKS', 'সিঙ্গারা / সমুচা', 'বিকেলের হালকা নাশতা', 1),
    ('AFTERNOON_SNACKS', 'কেক / পেস্ট্রি', 'মিষ্টি নাশতা', 2),
    ('AFTERNOON_SNACKS', 'চা / কফি', 'গরম পানীয়', 3),
    ('AFTERNOON_SNACKS', 'পানি', 'বিশুদ্ধ খাবার পানি', 4)
) AS v(section_key, name_bn, description_bn, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM food_menu_items existing
  WHERE existing.event_id = ev.id AND existing.section_key = v.section_key AND existing.name_bn = v.name_bn
);

-- Seed Sports & Games (Children, Adult, Family)
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1)
INSERT INTO picnic_games (event_id, category, name_bn, icon_key, description_bn, age_category_bn, rules_bn, scheduled_time_bn, prize_info_bn, publication_status, display_order, is_active)
SELECT ev.id, v.category, v.name_bn, v.icon_key, v.description_bn, v.age_category_bn, v.rules_bn, v.scheduled_time_bn, v.prize_info_bn, 'PUBLISHED', v.ord, TRUE
FROM ev
CROSS JOIN (
  VALUES
    ('CHILDREN', 'Musical Chair', 'music', 'গানের তালে শিশুদের জনপ্রিয় চেয়ার খেলা', 'শিশু (৩–১২ বছর)', 'মিউজিক থামার সাথে সাথে খালি চেয়ারে বসতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য আকর্ষণীয় পুরস্কার', 1),
    ('CHILDREN', 'বিস্কুট দৌড়', 'trophy', 'দৌড়ে গিয়ে সুতায় ঝোলানো বিস্কুট খাওয়ার মজার খেলা', 'শিশু (৪–১০ বছর)', 'হাত ব্যবহার না করে শুধু মুখ দিয়ে বিস্কুট কামড়ে শেষ করতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'প্রথম, দ্বিতীয় ও তৃতীয় পুরস্কার', 2),
    ('CHILDREN', 'চকলেট দৌড়', 'gift', 'শিশুদের দ্রুত দৌড়ে চকলেট সংগ্রহের প্রতিযোগিতা', 'শিশু (৩–৮ বছর)', 'বাঁশি বাজার পর নির্ধারিত ঝুড়ি থেকে চকলেট নিয়ে ফিনিশ লাইনে ফিরতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'সকল অংশগ্রহণকারীর জন্য চকলেট ও বিজয়ী পুরস্কার', 3),
    ('CHILDREN', 'বস্তা দৌড়', 'zap', 'বস্তায় পা ঢুকিয়ে লাফিয়ে দৌড়ানোর আনন্দ', 'শিশু ও কিশোর (৭–১৪ বছর)', 'দুই পা বস্তার ভেতরে রেখে লাফিয়ে ফিনিশ লাইন অতিক্রম করতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য বিশেষ পুরস্কার', 4),
    ('CHILDREN', 'বেলুন ফোলানো', 'sparkles', 'নির্দিষ্ট সময়ে দ্রুত ও সুন্দর বেলুন ফোলানোর খেলা', 'শিশু ও কিশোর (৫–১২ বছর)', 'নির্ধারিত সময়ের মধ্যে না ফাটিয়ে সবচেয়ে বড় বেলুন ফোলাতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য পুরস্কার', 5),
    ('CHILDREN', 'বল নিক্ষেপ', 'target', 'নির্দিষ্ট ঝুড়ি বা লক্ষ্যে বল নিক্ষেপ প্রতিযোগিতা', 'শিশু ও কিশোর (৪–১২ বছর)', 'নির্ধারিত দূরত্ব থেকে সর্বোচ্চ বল লক্ষ্যে ফেলতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য পুরস্কার', 6),
    ('CHILDREN', 'চামচে মার্বেল দৌড়', 'award', 'মুখে চামচ নিয়ে ভারসাম্য রেখে দৌড়', 'শিশু ও কিশোর (৬–১৪ বছর)', 'হাত দিয়ে চামচ বা মার্বেল স্পর্শ করা যাবে না।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য পুরস্কার', 7),
    ('ADULT', 'দড়ি টানাটানি', 'dumbbell', 'দলগত শক্তি ও কৌশলের রোমাঞ্চকর প্রতিযোগিতা', 'প্রাপ্তবয়স্ক', 'রেফারির নির্দেশনায় দুই দলের মধ্যে সেরা তিন রাউন্ডে জয় নির্ধারিত হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী দলের জন্য বিশেষ পুরস্কার', 1),
    ('ADULT', 'বস্তা দৌড়', 'zap', 'বড়দের প্রাণবন্ত বস্তা দৌড় প্রতিযোগিতা', 'প্রাপ্তবয়স্ক', 'বস্তা থেকে পা বের না করে ফিনিশ লাইনে পৌঁছাতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ীদের জন্য পুরস্কার', 2),
    ('ADULT', 'রিলে রেস', 'flag', 'দলগত সমন্বয় ও গতির দৌড় প্রতিযোগিতা', 'প্রাপ্তবয়স্ক ও যুব', 'প্রতি দলের ৪ জন সদস্য পর্যায়ক্রমে ব্যাটন হস্তান্তর করে দৌড়াবেন।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী দল পুরস্কার', 3),
    ('ADULT', 'ব্যাডমিন্টন', 'trophy', 'খোলা মাঠে আনন্দময় ব্যাডমিন্টন খেলা', 'প্রাপ্তবয়স্ক', 'নকআউট বা সময়ভিত্তিক পয়েন্ট ম্যাচ।', 'সকাল ১০:০০ – ১২:৩০', 'চ্যাম্পিয়ন ও রানার্স-আপ পুরস্কার', 4),
    ('ADULT', 'হাঁড়ি ভাঙা', 'target', 'চোখ বেঁধে নির্ধারিত হাঁড়ি ভাঙার ঐতিহ্যবাহী খেলা', 'প্রাপ্তবয়স্ক', 'চোখ বাঁধা অবস্থায় নির্দিষ্ট দিকনির্দেশনা ছাড়াই লাঠি দিয়ে হাঁড়ি ভাঙতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী পুরস্কার', 5),
    ('ADULT', 'মজার কুইজ প্রতিযোগিতা', 'help', 'উপস্থিত বুদ্ধি ও পিকনিক সংক্রান্ত মজার প্রশ্নোত্তর', 'সবার জন্য উন্মুক্ত', 'দ্রুত ও সঠিক উত্তরদাতারা পয়েন্ট পাবেন।', 'সকাল ১০:০০ – ১২:৩০', 'সেরা উত্তরদাতাদের পুরস্কার', 6),
    ('FAMILY', 'Couple Challenge', 'heart', 'দম্পতিদের সমন্বয় ও বোঝাপড়ার আনন্দময় খেলা', 'দম্পতি', 'যুগল হিসেবে নির্ধারিত মজার টাস্ক সম্পন্ন করতে হবে।', 'সকাল ১০:০০ – ১২:৩০', 'সেরা জুটি পুরস্কার', 1),
    ('FAMILY', 'স্বামী-স্ত্রী জুটি প্রতিযোগিতা', 'users', 'পারিবারিক বন্ধন ও আনন্দ উদযাপনের বিশেষ জুটি খেলা', 'স্বামী-স্ত্রী', 'জুটিবদ্ধ অংশগ্রহণে দ্রুততম ও নিখুঁত সম্পন্নকারী জয়ী হবেন।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী জুটি পুরস্কার', 2),
    ('FAMILY', 'বাবা-মা ও সন্তানের খেলা', 'smile', 'অভিভাবক ও সন্তানদের যৌথ দলগত মজার খেলা', 'বাবা-মা ও সন্তান', 'বাবা-মা ও সন্তান মিলে রিলে বা টার্গেট টাস্ক সম্পন্ন করবেন।', 'সকাল ১০:০০ – ১২:৩০', 'পারিবারিক পুরস্কার', 3),
    ('FAMILY', 'Family Quiz', 'help', 'পরিবারের সবাই মিলে অংশগ্রহণযোগ্য আনন্দ কুইজ', 'সকল পরিবার', 'প্রতি পরিবার একসাথে উত্তর দেবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী পরিবার পুরস্কার', 4),
    ('FAMILY', 'Family Relay Race', 'flag', 'পরিবারের সদস্যদের নিয়ে রিলে দৌড় ও মজার টাস্ক', 'সকল পরিবার', 'বয়স অনুযায়ী সহজ ধাপ অতিক্রম করে পরিবার একসাথে ফিনিশ লাইনে পৌঁছাবে।', 'সকাল ১০:০০ – ১২:৩০', 'বিজয়ী পরিবার পুরস্কার', 5)
) AS v(category, name_bn, icon_key, description_bn, age_category_bn, rules_bn, scheduled_time_bn, prize_info_bn, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM picnic_games existing
  WHERE existing.event_id = ev.id AND existing.category = v.category AND existing.name_bn = v.name_bn
);

-- Seed Entertainment & Activities
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1)
INSERT INTO entertainment_activities (
  event_id, activity_type, title_bn, subtitle_bn, description_bn, highlights_bn, icon_key, scheduled_time_bn, config_json, is_optional, publication_status, display_order, is_active
)
SELECT ev.id, v.activity_type, v.title_bn, v.subtitle_bn, v.description_bn, v.highlights_bn::jsonb, v.icon_key, v.scheduled_time_bn, v.config_json::jsonb, v.is_optional, 'PUBLISHED', v.ord, TRUE
FROM ev
CROSS JOIN (
  VALUES
    (
      'CULTURAL',
      'সাংস্কৃতিক অনুষ্ঠান (Cultural Programme)',
      'সদস্য ও পরিবারের প্রতিভা ও মনোজ্ঞ সাংস্কৃতিক পরিবেশনা',
      'সবুজ প্রকৃতির মাঝে গান, নৃত্য, আবৃত্তি ও দলীয় পরিবেশনায় মুখর বিকেল।',
      '["সংগীত পরিবেশনা", "নৃত্য", "আবৃত্তি", "দলীয় পরিবেশনা", "সদস্য ও পরিবারের প্রতিভা প্রদর্শন"]',
      'music',
      'বিকাল ৩:০০ – ৪:৩০',
      '{}',
      FALSE,
      1
    ),
    (
      'PHOTO_BOOTH',
      'ফটো বুথ (Photo Booth)',
      'পরিবার ও বন্ধুদের স্মৃতি ধরে রাখার বিশেষ আয়োজন',
      'ইভেন্টের লোগো ও নামসহ সাজানো ব্র্যান্ডেড ব্যাকড্রপ ও মজার প্রপসসহ ফটোগ্রাফি কর্নার।',
      '["ইভেন্ট-ব্র্যান্ডেড ব্যাকড্রপ", "পরিষদের লোগো ও উৎসবের নাম", "পারিবারিক ও দলীয় ফটোগ্রাফি", "মজার ফটোগ্রাফি প্রপস"]',
      'camera',
      'দুপুর ২:০০ – ৩:০০ এবং সারাদিন',
      '{}',
      FALSE,
      2
    ),
    (
      'KIDS_CORNER',
      'কিডস কর্নার (Kids Corner)',
      'শিশুদের নিরাপদ ও সৃজনশীল আনন্দ জোন',
      'ছোট সোনামণিদের জন্য আঁকাআঁকি, বেলুন, খেলনা ও গল্প বলার নিরাপদ পরিবেশ।',
      '["ড্রয়িং ও রঙ করা", "বেলুন অ্যাক্টিভিটি", "খেলনা ও সহজ খেলা", "গল্প বলা (Storytelling)", "শিশুদের নিরাপদ কার্যক্রমের জায়গা"]',
      'palette',
      'দুপুর ২:০০ – ৩:০০ এবং সকাল থেকে বিকেল',
      '{}',
      FALSE,
      3
    ),
    (
      'OPEN_MIC',
      'ওপেন মাইক (Open Mic)',
      'সবার জন্য উন্মুক্ত প্রতিভা প্রদর্শনের মঞ্চ',
      'অংশগ্রহণকারীরা স্বতঃস্ফূর্তভাবে গান, কবিতা, কৌতুক, গল্প ও নিজস্ব প্রতিভা পরিবেশন করতে পারবেন।',
      '["গান পরিবেশনা", "কবিতা আবৃত্তি", "মজার কৌতুক", "গল্প ও অভিজ্ঞতা শেয়ার", "উন্মুক্ত প্রতিভা প্রদর্শন"]',
      'mic',
      'বিকাল ৩:০০ – ৪:৩০',
      '{}',
      FALSE,
      4
    ),
    (
      'LUCKY_DRAW',
      'র‍্যাফল ড্র ও পুরস্কার (Lucky Draw)',
      'উৎসবের আকর্ষণীয় মেগা লটারি পর্ব',
      'ডিজিটাল ও পেপার বুক — উভয় ধরনের বৈধ টিকিটধারীদের জন্য সমান সুযোগ।',
      '["ডিজিটাল ও পেপার টিকিট অন্তর্ভুক্ত", "র‍্যান্ডম বিজয়ী নির্বাচন", "তাৎক্ষণিক বিজয়ী ঘোষণা", "মূল মঞ্চে পুরস্কার বিতরণ"]',
      'ticket',
      'বিকাল ৫:০০ – ৬:০০',
      '{"prize_categories": ["প্রথম মেগা পুরস্কার", "দ্বিতীয় পুরস্কার", "তৃতীয় পুরস্কার", "বিশেষ সান্ত্বনা পুরস্কার"], "eligible_ticket_types_bn": "ভেরিফায়েড ডিজিটাল টিকিট ও পেপার বুক টিকিটধারী সকল অংশগ্রহণকারী", "prize_distribution_note_bn": "বিকাল ৫:০০ থেকে মূল মঞ্চে বিজয়ীদের হাতে সরাসরি পুরস্কার তুলে দেওয়া হবে।", "winners": []}',
      FALSE,
      5
    ),
    (
      'SPECIAL_AWARD',
      'বিশেষ সম্মাননা ও স্মৃতি কর্নার',
      'ঐচ্ছিক উৎসব সম্মাননা ও মেমোরি ওয়াল',
      'আনন্দ ভ্রমণের সেরা মুহূর্ত ও অংশগ্রহণকারীদের সম্মাননা জানানোর জন্য কনফিগারযোগ্য বিশেষ আয়োজন।',
      '["মেমোরি ওয়াল (Memory Wall)", "সেরা পরিবার পুরস্কার (Best Family Award)", "সেরা পরিবেশনাকারী (Best Performer Award)", "সেরা শিশু অংশগ্রহণকারী (Best Child Participant)", "সেরা জুটি পুরস্কার (Best Couple Award)", "বিশেষ সম্মাননা (Special Recognition)"]',
      'award',
      'বিকাল ৫:০০ – ৬:০০',
      '{}',
      TRUE,
      6
    )
) AS v(activity_type, title_bn, subtitle_bn, description_bn, highlights_bn, icon_key, scheduled_time_bn, config_json, is_optional, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM entertainment_activities existing
  WHERE existing.event_id = ev.id AND existing.activity_type = v.activity_type AND existing.title_bn = v.title_bn
);

-- Seed Event Schedule (Exact initial proposed timeline from specification)
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1)
INSERT INTO event_schedule_items (event_id, title_bn, start_time_label, end_time_label, time_range_display, description_bn, publication_status, display_order, is_active)
SELECT ev.id, v.title_bn, v.start_t, v.end_t, v.range_t, v.desc_bn, 'PUBLISHED', v.ord, TRUE
FROM ev
CROSS JOIN (
  VALUES
    ('ভেন্যুতে আগমন, সকালের নাশতা ও শুভেচ্ছা বিনিময়', '8:00 AM', '9:30 AM', '8:00–9:30 AM', 'Arrival, breakfast and welcome — আপন ভুবন পিকনিক স্পটে আগমন ও সকালের নাশতা পরিবেশন।', 1),
    ('উদ্বোধনী অনুষ্ঠান', '9:30 AM', '10:00 AM', '9:30–10:00 AM', 'Opening ceremony — আয়োজক কমিটির শুভেচ্ছা বক্তব্য ও দিনব্যাপী উৎসবের উদ্বোধন।', 2),
    ('শিশু, বড় ও পারিবারিক খেলাধুলা', '10:00 AM', '12:30 PM', '10:00 AM–12:30 PM', 'Children''s, adult and family games — বয়সভিত্তিক ও পারিবারিক ক্রীড়া প্রতিযোগিতা।', 3),
    ('দুপুরের প্রীতিভোজ', '12:30 PM', '2:00 PM', '12:30–2:00 PM', 'Lunch — আমিষ ও নিরামিষ আলাদা বুথে দুপুরের খাবার পরিবেশন।', 4),
    ('বিশ্রাম, ফটো বুথ ও কিডস কর্নার', '2:00 PM', '3:00 PM', '2:00–3:00 PM', 'Rest, Photo Booth and Kids Corner — প্রকৃতির সান্নিধ্যে বিশ্রাম, ছবি তোলা ও শিশুদের কর্নার।', 5),
    ('সাংস্কৃতিক অনুষ্ঠান ও ওপেন মাইক', '3:00 PM', '4:30 PM', '3:00–4:30 PM', 'Cultural programme and Open Mic — গান, নাচ, আবৃত্তি ও সবার উন্মুক্ত প্রতিভা পরিবেশনা।', 6),
    ('বিকেলের নাশতা', '4:30 PM', '5:00 PM', '4:30–5:00 PM', 'Afternoon snacks — বিকেলের হালকা নাশতা ও চা/কফি পরিবেশন।', 7),
    ('পুরস্কার বিতরণ ও র‍্যাফল ড্র', '5:00 PM', '6:00 PM', '5:00–6:00 PM', 'Prize distribution and Lucky Draw — বিজয়ীদের পুরস্কার প্রদান ও আকর্ষণীয় র‍্যাফল ড্র।', 8),
    ('সমাপনী ও ফিরতি যাত্রার প্রস্তুতি', 'After 6:00 PM', '', 'After 6:00 PM', 'Closing and return preparation — দিনশেষে সবার সাথে বিদায় ও ঢাকার উদ্দেশ্যে নিরাপদ প্রত্যাবর্তন।', 9)
) AS v(title_bn, start_t, end_t, range_t, desc_bn, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM event_schedule_items existing
  WHERE existing.event_id = ev.id AND existing.time_range_display = v.range_t AND existing.title_bn = v.title_bn
);
