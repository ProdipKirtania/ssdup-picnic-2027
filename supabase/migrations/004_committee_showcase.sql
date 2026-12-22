-- ============================================================================
-- SSDuP Picnic Management Platform - Dynamic Committee Showcase Schema
-- Normalized hierarchy: committee_groups -> committee_members / departments -> assignments
-- ============================================================================

CREATE TABLE IF NOT EXISTS committee_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  subtitle_bn TEXT NOT NULL DEFAULT '',
  layout_type TEXT NOT NULL DEFAULT 'GRID_MEMBERS'
    CHECK (layout_type IN ('GRID_MEMBERS', 'DEPARTMENTS', 'FEATURED_ADVISOR')),
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, code)
);

CREATE INDEX IF NOT EXISTS idx_committee_groups_order ON committee_groups (event_id, display_order);

CREATE TABLE IF NOT EXISTS committee_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  group_id UUID REFERENCES committee_groups(id) ON DELETE SET NULL,
  name_bn TEXT NOT NULL,
  designation_bn TEXT NOT NULL,
  biography_bn TEXT NOT NULL DEFAULT '',
  responsibilities_bn TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_committee_members_group_order ON committee_members (event_id, group_id, display_order);

CREATE TABLE IF NOT EXISTS committee_departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES committee_groups(id) ON DELETE CASCADE,
  name_bn TEXT NOT NULL,
  icon_key TEXT NOT NULL DEFAULT 'users',
  description_bn TEXT NOT NULL DEFAULT '',
  responsibilities_bn TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_committee_departments_order ON committee_departments (event_id, display_order);

CREATE TABLE IF NOT EXISTS committee_department_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES committee_departments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES committee_members(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL DEFAULT 'MEMBER'
    CHECK (member_role IN ('HEAD', 'ASSISTANT_HEAD', 'MEMBER')),
  role_label_bn TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (department_id, member_id)
);

CREATE INDEX IF NOT EXISTS idx_committee_assignments_dept ON committee_department_assignments (department_id, display_order);
CREATE INDEX IF NOT EXISTS idx_committee_assignments_member ON committee_department_assignments (member_id);

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------
ALTER TABLE committee_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE committee_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE committee_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE committee_department_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active committee_groups" ON committee_groups;
CREATE POLICY "Public read active committee_groups" ON committee_groups
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active committee_members" ON committee_members;
CREATE POLICY "Public read active committee_members" ON committee_members
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active committee_departments" ON committee_departments;
CREATE POLICY "Public read active committee_departments" ON committee_departments
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE);

DROP POLICY IF EXISTS "Public read active committee_assignments" ON committee_department_assignments;
CREATE POLICY "Public read active committee_assignments" ON committee_department_assignments
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (SELECT 1 FROM committee_departments d WHERE d.id = department_id AND d.is_active = TRUE)
    AND EXISTS (SELECT 1 FROM committee_members m WHERE m.id = member_id AND m.is_active = TRUE)
  );

-- ----------------------------------------------------------------------------
-- SEED INITIAL COMMITTEE HIERARCHY (Exact Level 1 -> Level 4 Order)
-- ----------------------------------------------------------------------------
WITH ev AS (
  SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1
)
INSERT INTO committee_groups (event_id, code, name_bn, subtitle_bn, layout_type, display_order, is_active)
SELECT ev.id, v.code, v.name_bn, v.subtitle_bn, v.layout_type, v.display_order, TRUE
FROM ev
CROSS JOIN (
  VALUES
    ('LEVEL_1', 'সার্বিক ব্যবস্থাপনা', 'উৎসব আয়োজনের মূল সমন্বয় ও নির্বাহী নেতৃত্ব', 'GRID_MEMBERS', 1),
    ('LEVEL_2', 'বিভাগীয় ব্যবস্থাপনা', '১০টি বিশেষায়িত বিভাগ ও দায়িত্ব বণ্টন', 'DEPARTMENTS', 2),
    ('LEVEL_3', 'সার্বিক তত্ত্বাবধান', 'পরিষদের কেন্দ্রীয় নেতৃবৃন্দ ও তত্ত্বাবধায়ক পর্ষদ', 'GRID_MEMBERS', 3),
    ('LEVEL_4', 'প্রধান উপদেষ্টা', 'সর্বোচ্চ দিকনির্দেশনা ও উপদেষ্টামণ্ডলী', 'FEATURED_ADVISOR', 4)
) AS v(code, name_bn, subtitle_bn, layout_type, display_order)
ON CONFLICT (event_id, code) DO NOTHING;

-- Seed Level 1, Level 3, Level 4 Initial Members (No fictional members; photo_url NULL until uploaded)
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1),
g1 AS (SELECT id FROM committee_groups WHERE code = 'LEVEL_1' LIMIT 1),
g3 AS (SELECT id FROM committee_groups WHERE code = 'LEVEL_3' LIMIT 1),
g4 AS (SELECT id FROM committee_groups WHERE code = 'LEVEL_4' LIMIT 1)
INSERT INTO committee_members (event_id, group_id, name_bn, designation_bn, biography_bn, responsibilities_bn, photo_url, display_order, is_active)
SELECT ev.id, grp_id, name_bn, designation_bn, '', responsibilities_bn, NULL, ord, TRUE
FROM ev,
(
  SELECT (SELECT id FROM g1) AS grp_id, 'প্রদীপ কির্ত্তনীয়া' AS name_bn, 'আহ্বায়ক' AS designation_bn, 'সার্বিক আয়োজন সমন্বয় ও সকল বিভাগের নেতৃত্ব প্রদান।' AS responsibilities_bn, 1 AS ord
  UNION ALL SELECT (SELECT id FROM g1), 'অরবিন্দু দেবনাথ', 'যুগ্ম-আহ্বায়ক', 'আহ্বায়কের সাথে সার্বিক সমন্বয় ও মাঠ পর্যায়ের তদারকি।', 2
  UNION ALL SELECT (SELECT id FROM g1), 'রতন রায়', 'সদস্য-সচিব', 'দাপ্তরিক সমন্বয়, নিবন্ধন ও কর্মসূচি বাস্তবায়ন।', 3
  UNION ALL SELECT (SELECT id FROM g1), 'সুবীর সেন', 'সদস্য-সচিব', 'সাংগঠনিক যোগাযোগ, বিভাগীয় সমন্বয় ও ব্যবস্থাপনা।', 4
  UNION ALL SELECT (SELECT id FROM g1), 'জনি পাল', 'কোষাধ্যক্ষ', 'আর্থিক হিসাব, ক্যাশ হ্যান্ডওভার ও ব্যয় তদারকি।', 5
  UNION ALL SELECT (SELECT id FROM g3), 'গোপাল চন্দ্র সাহা', 'সভাপতি, সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ', 'পরিষদের পক্ষ থেকে সার্বিক তত্ত্বাবধান ও অনুমোদন।', 1
  UNION ALL SELECT (SELECT id FROM g3), 'সুজন দাস', 'সাধারণ সম্পাদক, সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ', 'পরিষদের সাংগঠনিক সহায়তা ও সার্বিক তদারকি।', 2
  UNION ALL SELECT (SELECT id FROM g3), 'নিবিড় চৌধুরী', 'কার্যকরী সদস্য, সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ', 'উৎসব পরিচালনায় কার্যকরী পরিষদের তত্ত্বাবধান।', 3
  UNION ALL SELECT (SELECT id FROM g4), 'চিন্ময় সরকার সেতু', 'প্রধান উপদেষ্টা', 'সার্বজনীন আনন্দ ভ্রমণ ২০২৭ আয়োজনে অভিভাবকসুলভ দিকনির্দেশনা ও পরামর্শ।', 1
) AS m
WHERE NOT EXISTS (
  SELECT 1 FROM committee_members existing
  WHERE existing.event_id = ev.id AND existing.name_bn = m.name_bn
);

-- Seed Level 2: 10 Departments
WITH ev AS (SELECT id FROM events WHERE slug = 'ananda-bhromon-2027' LIMIT 1),
g2 AS (SELECT id FROM committee_groups WHERE code = 'LEVEL_2' LIMIT 1)
INSERT INTO committee_departments (event_id, group_id, name_bn, icon_key, description_bn, responsibilities_bn, display_order, is_active)
SELECT ev.id, g2.id, d.name_bn, d.icon_key, d.description_bn, d.responsibilities_bn, d.ord, TRUE
FROM ev, g2,
(
  VALUES
    ('টিকেট ও রেজিস্ট্রেশন ব্যবস্থাপনা', 'ticket', 'অনলাইন, বুথ ও পেপার বুক টিকিট নিবন্ধন পরিচালনা', 'অংশগ্রহণকারী নিবন্ধন, সিরিয়াল যাচাই, পেপার বুক বিতরণ ও টিকিট ইস্যু সমন্বয়।', 1),
    ('খাদ্য ও আপ্যায়ন ব্যবস্থাপনা', 'utensils', 'সকালের নাস্তা, দুপুরের প্রীতিভোজ ও বিকেলের নাস্তা', 'আমিষ ও নিরামিষ খাবারের মান নিয়ন্ত্রণ, টোকেন ভিত্তিক পরিবেশন ও বিশুদ্ধ পানির ব্যবস্থা।', 2),
    ('খেলাধুলা ও বিনোদন ব্যবস্থাপনা', 'trophy', 'শিশু-কিশোর, নারী ও সবার জন্য ক্রীড়া আয়োজন', 'মাঠের খেলাধুলা পরিচালনা, সরঞ্জাম সংগ্রহ ও আনন্দদায়ক প্রতিযোগিতা আয়োজন।', 3),
    ('ভেন্যু ও সাজসজ্জা ব্যবস্থাপনা', 'trees', 'ভেন্যু প্রস্তুতি, আসন বিন্যাস ও উৎসবের সাজসজ্জা', 'আপন ভুবন পিকনিক স্পটে মঞ্চ, ব্যানার, ছাউনি ও পরিচ্ছন্নতা তদারকি।', 4),
    ('সাংস্কৃতিক অনুষ্ঠান ব্যবস্থাপনা', 'music', 'গান, নাচ, আবৃত্তি ও সাউন্ড সিস্টেম পরিচালনা', 'সাংস্কৃতিক পর্বের সূচি প্রণয়ন, শিল্পী সমন্বয় ও মঞ্চ সাউন্ড ব্যবস্থা পরিচালনা।', 5),
    ('পরিবহন ব্যবস্থাপনা', 'bus', 'বাস বুকিং, আসন বণ্টন ও যাওয়া-আসা তদারকি', 'রুট ও পিকআপ পয়েন্ট অনুযায়ী বাস নির্ধারণ, পরিবারভিত্তিক আসন বণ্টন ও নিরাপদ যাতায়াত।', 6),
    ('র‍্যাফল ড্র ও পুরস্কার ব্যবস্থাপনা', 'gift', 'র‍্যাফেল ড্র কুপন ও আকর্ষণীয় পুরস্কার বিতরণ', 'পুরস্কার সংগ্রহ, কুপন পুল যাচাই, লটারি পরিচালনা ও বিজয়ীদের হাতে পুরস্কার হস্তান্তর।', 7),
    ('প্রচার, যোগাযোগ ও মিডিয়া ব্যবস্থাপনা', 'megaphone', 'আমন্ত্রণ, ফটোগ্রাফি, ডিজিটাল আপডেট ও প্রচারণা', 'সবার কাছে তথ্য পৌঁছানো, ইভেন্ট ফটোগ্রাফি/ভিডিও ও সামাজিক মাধ্যমে আপডেট প্রকাশ।', 8),
    ('চিকিৎসা, নিরাপত্তা ও স্বেচ্ছাসেবক ব্যবস্থাপনা', 'shield', 'প্রাথমিক চিকিৎসা, শৃঙ্খলা, নিরাপত্তা ও ভলান্টিয়ার টিম', 'প্রাথমিক চিকিৎসা কিট, শিশু ও প্রবীণদের সহায়তা, শৃঙ্খলা রক্ষা ও স্বেচ্ছাসেবক সমন্বয়।', 9),
    ('অর্থ ও হিসাব ব্যবস্থাপনা', 'wallet', 'টিকিট ফি সংগ্রহ, পেমেন্ট যাচাই ও আয়-ব্যয় হিসাব', 'বিকাশ/নগদ যাচাই, ক্যাশ সংগ্রহ রিকনসিলিয়েশন, অনুদান ও খরচের স্বচ্ছ হিসাব সংরক্ষণ।', 10)
) AS d(name_bn, icon_key, description_bn, responsibilities_bn, ord)
WHERE NOT EXISTS (
  SELECT 1 FROM committee_departments existing
  WHERE existing.event_id = ev.id AND existing.name_bn = d.name_bn
);
