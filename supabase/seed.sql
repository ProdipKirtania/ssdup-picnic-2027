-- ============================================================================
-- Seed initial event: সার্বজনীন আনন্দ ভ্রমণ ২০২৭
-- ============================================================================

WITH inserted_event AS (
  INSERT INTO events (
    slug, title_bn, organizer_bn, event_date, event_date_bn,
    venue_bn, venue_facebook_url, venue_map_url,
    expected_min, expected_max, is_active, registration_open
  )
  VALUES (
    'ananda-bhromon-2027',
    'সার্বজনীন আনন্দ ভ্রমণ ২০২৭',
    'সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ',
    '2027-02-05',
    '৫ ফেব্রুয়ারি ২০২৭, শুক্রবার',
    'আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর',
    'https://www.facebook.com/aponbhubonpicnic',
    'https://maps.google.com/?q=Apon+Bhubon+Pubail+Gazipur',
    300,
    1000,
    TRUE,
    TRUE
  )
  ON CONFLICT (slug) DO UPDATE SET updated_at = NOW()
  RETURNING id
)
INSERT INTO event_settings (
  event_id, hero_subtitle_bn, bkash_pra_number, nagad_number, rocket_number,
  age_boundaries_approved, helpline_contacts, schedule_items, food_activities, notices, faqs, sponsors, gallery_items
)
SELECT
  id,
  'পরিবার ও প্রিয়জনদের সাথে আনন্দঘন এক দিনের মিলনমেলা',
  '01700-000000',
  '01800-000000',
  NULL,
  TRUE,
  '[
    {"name_bn":"নিবন্ধন ও সাধারণ সহায়তা","role_bn":"আহ্বায়ক কমিটি","phone":"01700-000001"},
    {"name_bn":"বিকাশ পেমেন্ট সহায়তা","role_bn":"অর্থ উপ-কমিটি","phone":"01700-000002"},
    {"name_bn":"জরুরি পরিবহন ও যাতায়াত","role_bn":"পরিবহন সমন্বয়ক","phone":"01700-000003"}
  ]'::jsonb,
  '[
    {"time_bn":"সকাল ৬:৩০","title_bn":"রিপোর্টিং ও বাসে আসন গ্রহণ","desc_bn":"সবুজবাগ নির্ধারিত পয়েন্ট থেকে যাত্রার প্রস্তুতি"},
    {"time_bn":"সকাল ৭:৩০","title_bn":"সকালের নাস্তা ও যাত্রা শুরু","desc_bn":"বাসে নাস্তা পরিবেশন ও গাজীপুরের উদ্দেশ্যে যাত্রা"},
    {"time_bn":"সকাল ৯:৩০","title_bn":"ভেন্যুতে পৌঁছানো ও শুভেচ্ছা বিনিময়","desc_bn":"আপন ভুবন পিকনিক স্পটে আগমন"},
    {"time_bn":"সকাল ১০:৩০","title_bn":"খেলাধুলা ও সাংস্কৃতিক আয়োজন","desc_bn":"শিশু, নারী ও সবার জন্য আনন্দদায়ক খেলা"},
    {"time_bn":"দুপুর ১:৩০","title_bn":"দুপুরের প্রীতিভোজ","desc_bn":"আমিষ ও নিরামিষ আলাদা ব্যবস্থাপনা"},
    {"time_bn":"বিকাল ৪:০০","title_bn":"বিকেলের নাস্তা ও র‍্যাফেল ড্র","desc_bn":"লটারির পুরস্কার বিতরণ ও সমাপনী"},
    {"time_bn":"বিকাল ৫:৩০","title_bn":"ফিরতি যাত্রা","desc_bn":"ঢাকার উদ্দেশ্যে নিরাপদ প্রত্যাবর্তন"}
  ]'::jsonb,
  '{
    "breakfast_bn":["গরম পরোটা / খিচুড়ি","ডিম ভাজি ও সবজি","চা ও বিশুদ্ধ পানি"],
    "lunch_nonveg_bn":["সাদা ভাত ও পোলাও","মুরগির রোস্ট / খাসির রেজালা","মাছ ভুনা, ডাল, সালাদ ও দই"],
    "lunch_veg_bn":["সাদা ভাত ও সবজি পোলাও","পনির / ছানার তরকারি ও মিক্সড সবজি","ডাল, সালাদ, চাটনি ও মিষ্টি"],
    "snacks_bn":["বিকেলের হালকা নাস্তা","গরম চা / কফি"],
    "activities_bn":["শিশু-কিশোর দৌড় ও চিত্রাঙ্কন","মহিলাদের হাঁড়িভাঙা ও বালিশ খেলা","বড়দের ক্রীড়া প্রতিযোগিতা","সাংস্কৃতিক অনুষ্ঠান ও র‍্যাফেল ড্র"]
  }'::jsonb,
  '[
    {"id":"n1","date_bn":"বিশেষ বিজ্ঞপ্তি","title_bn":"অনলাইন নিবন্ধন ও আসন সীমা","body_bn":"অনলাইন ও ডিজিটাল বুথের জন্য প্রথম ৪০০টি সিরিয়াল (০০১–৪০০) বরাদ্দ রয়েছে। দ্রুত নিবন্ধন সম্পন্ন করার অনুরোধ করা হলো।"},
    {"id":"n2","date_bn":"বয়স ও ফি নীতিমালা","title_bn":"অনুমোদিত বয়সভিত্তিক টিকিট ফি","body_bn":"নিবন্ধনের সময় প্রদত্ত বয়স অনুযায়ী ফি নির্ধারিত হবে: ০–৩ বছর (অনূর্ধ্ব ৩) ফ্রি, ৪–৮ বছর ৳১,০০০ এবং ৯ বছর ও তদূর্ধ্ব (৮+) ৳১,৫০০।"}
  ]'::jsonb,
  '[
    {"q_bn":"পরিবারের একাধিক সদস্যের নিবন্ধন কি একসাথে করা যাবে?","a_bn":"হ্যাঁ। প্রথম সদস্যের তথ্য দেওয়ার পর \"নতুন সদস্য যোগ করুন\" বাটনে ক্লিক করে পরিবারের সকল সদস্যকে একসাথে নিবন্ধন করা যাবে।"},
    {"q_bn":"টিকিট ফি কত এবং কীভাবে পরিশোধ করবো?","a_bn":"অনূর্ধ্ব ৩ বছর ফ্রি, ৪–৮ বছর ৳১,০০০ এবং ৮+ বছর ৳১,৫০০। বিকাশ PRA নম্বরে পেমেন্ট করে ট্রানজেকশন আইডি (TrxID) দিয়ে নিবন্ধন সম্পন্ন করা যাবে অথবা বুথে নগদ পরিশোধ করা যাবে।"},
    {"q_bn":"নিবন্ধনের পর টিকিট বা ট্র্যাকিং কোড কীভাবে পাবো?","a_bn":"সফল নিবন্ধনের সাথে সাথেই স্ক্রিনে ইউনিক ট্র্যাকিং কোড ও প্রতিটি সদস্যের টিকিট সিরিয়াল দেখা যাবে। ট্র্যাকিং কোডটি সংরক্ষণ করে রাখুন।"},
    {"q_bn":"আমিষ ও নিরামিষ খাবারের আলাদা ব্যবস্থা আছে কি?","a_bn":"হ্যাঁ, নিবন্ধনের সময়ই প্রতিটি সদস্যের জন্য আমিষ বা নিরামিষ পছন্দ নির্ধারণ করা যাবে।"}
  ]'::jsonb,
  '[
    {"tier_bn":"আয়োজক","name_bn":"সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ"},
    {"tier_bn":"সহযোগিতায়","name_bn":"এলাকার শুভানুধ্যায়ী ও পৃষ্ঠপোষকবৃন্দ (নাম শীঘ্রই যুক্ত হবে)"}
  ]'::jsonb,
  '[
    {"id":"g1","title_bn":"শাপলা লেক ও প্রকৃতির ছোঁয়া","caption_bn":"আপন ভুবনের শান্ত লেক ও সবুজ ঘেরা মনোরম পরিবেশ","image_url":"/images/apon-bhubon/water-lily-lake.jpg"},
    {"id":"g2","title_bn":"লেকভিউ কাঠের ছাউনি ও আড্ডা","caption_bn":"পরিবার ও বন্ধুদের সাথে গল্প-আড্ডার শান্তিময় স্থান","image_url":"/images/apon-bhubon/lake-gazebo-deck.jpg"},
    {"id":"g3","title_bn":"সবুজ বাগান ও খোলা মাঠ","caption_bn":"সকালের হাঁটাহাঁটি ও দিনব্যাপী আনন্দ আয়োজনের চত্বর","image_url":"/images/apon-bhubon/garden-lawn.jpg"}
  ]'::jsonb
FROM inserted_event
ON CONFLICT (event_id) DO NOTHING;

INSERT INTO fee_structures (event_id, code, label_bn, age_range_note_bn, min_age, max_age, fee_amount, is_free, sort_order, is_active)
SELECT e.id, v.code, v.label_bn, v.age_range_note_bn, v.min_age, v.max_age, v.fee_amount, v.is_free, v.sort_order, TRUE
FROM events e
CROSS JOIN (
  VALUES
    ('UNDER_3', '০–৩ বছর', 'অনূর্ধ্ব ৩ বছর (০–৩)', 0, 3, 0, TRUE, 1),
    ('AGE_4_8', '৪–৮ বছর', '৪ থেকে ৮ বছর পর্যন্ত', 4, 8, 1000, FALSE, 2),
    ('AGE_8_PLUS', '৯+ বছর', '৯ বছর ও তদূর্ধ্ব', 9, NULL::INTEGER, 1500, FALSE, 3)
) AS v(code, label_bn, age_range_note_bn, min_age, max_age, fee_amount, is_free, sort_order)
WHERE e.slug = 'ananda-bhromon-2027'
ON CONFLICT (event_id, code) DO NOTHING;

SELECT seed_event_serials(id) FROM events WHERE slug = 'ananda-bhromon-2027';
