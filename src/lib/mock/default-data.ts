import type {
  FeeTier,
  PublicEventInfo,
  PublicEventSettings,
} from "@/types/picnic";

export const DEFAULT_EVENT_ID = "00000000-0000-4000-8000-202702050001";

export const DEFAULT_EVENT: PublicEventInfo = {
  id: DEFAULT_EVENT_ID,
  slug: "ananda-bhromon-2027",
  title_bn: "সার্বজনীন আনন্দ ভ্রমণ ২০২৭",
  organizer_bn: "সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ",
  event_date: "2027-02-05",
  event_date_bn: "৫ ফেব্রুয়ারি ২০২৭, শুক্রবার",
  venue_bn: "আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর",
  venue_facebook_url: "https://www.facebook.com/aponbhubonpicnic",
  venue_map_url: "https://maps.google.com/?q=Apon+Bhubon+Pubail+Gazipur",
  expected_min: 300,
  expected_max: 1000,
  registration_open: true,
};

export const DEFAULT_SETTINGS: PublicEventSettings = {
  hero_subtitle_bn: "পরিবার ও প্রিয়জনদের সাথে আনন্দঘন এক দিনের মিলনমেলা",
  hero_cover_url: "/images/apon-bhubon/hero-cover.jpg",
  bkash_pra_number: process.env.NEXT_PUBLIC_BKASH_PRA_NUMBER || "01700-000000",
  nagad_number: "01800-000000",
  rocket_number: null,
  age_boundaries_approved: true,
  helpline_contacts: [
    {
      name_bn: "নিবন্ধন ও সাধারণ সহায়তা",
      role_bn: "আহ্বায়ক কমিটি",
      phone: "01700-000001",
    },
    {
      name_bn: "বিকাশ পেমেন্ট সহায়তা",
      role_bn: "অর্থ উপ-কমিটি",
      phone: "01700-000002",
    },
    {
      name_bn: "জরুরি পরিবহন ও যাতায়াত",
      role_bn: "পরিবহন সমন্বয়ক",
      phone: "01700-000003",
    },
  ],
  schedule_items: [
    {
      time_bn: "সকাল ৬:৩০",
      title_bn: "রিপোর্টিং ও বাসে আসন গ্রহণ",
      desc_bn: "সবুজবাগ নির্ধারিত পয়েন্ট থেকে যাত্রার প্রস্তুতি",
    },
    {
      time_bn: "সকাল ৭:৩০",
      title_bn: "সকালের নাস্তা ও যাত্রা শুরু",
      desc_bn: "বাসে নাস্তা পরিবেশন ও গাজীপুরের উদ্দেশ্যে যাত্রা",
    },
    {
      time_bn: "সকাল ৯:৩০",
      title_bn: "ভেন্যুতে পৌঁছানো ও শুভেচ্ছা বিনিময়",
      desc_bn: "আপন ভুবন পিকনিক স্পটে আগমন",
    },
    {
      time_bn: "সকাল ১০:৩০",
      title_bn: "খেলাধুলা ও সাংস্কৃতিক আয়োজন",
      desc_bn: "শিশু, নারী ও সবার জন্য আনন্দদায়ক খেলা",
    },
    {
      time_bn: "দুপুর ১:৩০",
      title_bn: "দুপুরের প্রীতিভোজ",
      desc_bn: "আমিষ ও নিরামিষ আলাদা ব্যবস্থাপনা",
    },
    {
      time_bn: "বিকাল ৪:০০",
      title_bn: "বিকেলের নাস্তা ও র‍্যাফেল ড্র",
      desc_bn: "লটারির পুরস্কার বিতরণ ও সমাপনী",
    },
    {
      time_bn: "বিকাল ৫:৩০",
      title_bn: "ফিরতি যাত্রা",
      desc_bn: "ঢাকার উদ্দেশ্যে নিরাপদ প্রত্যাবর্তন",
    },
  ],
  food_activities: {
    breakfast_bn: [
      "গরম পরোটা / ভুনা খিচুড়ি",
      "ডিম ভাজি ও সবজি",
      "চা ও বিশুদ্ধ পানি",
    ],
    lunch_nonveg_bn: [
      "সাদা ভাত ও পোলাও",
      "মুরগির রোস্ট / খাসির রেজালা",
      "মাছ ভুনা, ডাল, সালাদ ও দই",
    ],
    lunch_veg_bn: [
      "সাদা ভাত ও সবজি পোলাও",
      "পনির / ছানার তরকারি ও মিক্সড সবজি",
      "ডাল, সালাদ, চাটনি ও মিষ্টি",
    ],
    snacks_bn: ["বিকেলের হালকা নাস্তা", "গরম চা / কফি"],
    activities_bn: [
      "শিশু-কিশোর দৌড় ও চিত্রাঙ্কন",
      "মহিলাদের হাঁড়িভাঙা ও বালিশ খেলা",
      "বড়দের ক্রীড়া প্রতিযোগিতা",
      "সাংস্কৃতিক অনুষ্ঠান ও র‍্যাফেল ড্র",
    ],
  },
  notices: [
    {
      id: "n1",
      date_bn: "বিশেষ বিজ্ঞপ্তি",
      title_bn: "অনলাইন নিবন্ধন ও আসন সীমা",
      body_bn:
        "অনলাইন ও ডিজিটাল বুথের জন্য প্রথম ৪০০টি সিরিয়াল (০০১–৪০০) বরাদ্দ রয়েছে। দ্রুত নিবন্ধন সম্পন্ন করার অনুরোধ করা হলো।",
    },
    {
      id: "n2",
      date_bn: "বয়স ও ফি নীতিমালা",
      title_bn: "অনুমোদিত বয়সভিত্তিক টিকিট ফি",
      body_bn:
        "নিবন্ধনের সময় প্রদত্ত বয়স অনুযায়ী ফি নির্ধারিত হবে: ০–৩ বছর (অনূর্ধ্ব ৩) ফ্রি, ৪–৮ বছর ৳১,০০০ এবং ৯ বছর ও তদূর্ধ্ব (৮+) ৳১,৫০০।",
    },
  ],
  faqs: [
    {
      q_bn: "পরিবারের একাধিক সদস্যের নিবন্ধন কি একসাথে করা যাবে?",
      a_bn: 'হ্যাঁ। প্রথম সদস্যের তথ্য দেওয়ার পর "নতুন সদস্য যোগ করুন" বাটনে ক্লিক করে পরিবারের সকল সদস্যকে একসাথে নিবন্ধন করা যাবে।',
    },
    {
      q_bn: "টিকিট ফি কত এবং কীভাবে পরিশোধ করবো?",
      a_bn: "অনূর্ধ্ব ৩ বছর ফ্রি, ৪–৮ বছর ৳১,০০০ এবং ৮+ বছর ৳১,৫০০। বিকাশ PRA নম্বরে পেমেন্ট করে ট্রানজেকশন আইডি (TrxID) দিয়ে নিবন্ধন সম্পন্ন করা যাবে অথবা বুথে নগদ পরিশোধ করা যাবে।",
    },
    {
      q_bn: "নিবন্ধনের পর টিকিট বা ট্র্যাকিং কোড কীভাবে পাবো?",
      a_bn: "সফল নিবন্ধনের সাথে সাথেই স্ক্রিনে ইউনিক ট্র্যাকিং কোড ও প্রতিটি সদস্যের টিকিট সিরিয়াল দেখা যাবে। ট্র্যাকিং কোডটি সংরক্ষণ করে রাখুন।",
    },
    {
      q_bn: "আমিষ ও নিরামিষ খাবারের আলাদা ব্যবস্থা আছে কি?",
      a_bn: "হ্যাঁ, নিবন্ধনের সময়ই প্রতিটি সদস্যের জন্য আমিষ বা নিরামিষ পছন্দ নির্ধারণ করা যাবে।",
    },
  ],
  sponsors: [
    {
      tier_bn: "আয়োজক",
      name_bn: "সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ",
    },
    {
      tier_bn: "সহযোগিতায়",
      name_bn: "এলাকার শুভানুধ্যায়ী ও পৃষ্ঠপোষকবৃন্দ (নাম শীঘ্রই যুক্ত হবে)",
    },
  ],
  gallery_items: [
    {
      id: "g1",
      title_bn: "শাপলা লেক ও প্রকৃতির ছোঁয়া",
      caption_bn: "আপন ভুবনের শান্ত লেক ও সবুজ ঘেরা মনোরম পরিবেশ",
      image_url: "/images/apon-bhubon/water-lily-lake.jpg",
    },
    {
      id: "g2",
      title_bn: "লেকভিউ কাঠের ছাউনি ও আড্ডা",
      caption_bn: "পরিবার ও বন্ধুদের সাথে গল্প-আড্ডার শান্তিময় স্থান",
      image_url: "/images/apon-bhubon/lake-gazebo-deck.jpg",
    },
    {
      id: "g3",
      title_bn: "সবুজ বাগান ও খোলা মাঠ",
      caption_bn: "সকালের হাঁটাহাঁটি ও দিনব্যাপী আনন্দ আয়োজনের চত্বর",
      image_url: "/images/apon-bhubon/garden-lawn.jpg",
    },
  ],
};

export const DEFAULT_FEE_TIERS: FeeTier[] = [
  {
    code: "UNDER_3",
    label_bn: "অনূর্ধ্ব ৩",
    age_range_note_bn: "০ থেকে ৩ বছর পর্যন্ত",
    min_age: 0,
    max_age: 3,
    fee_amount: 0,
    is_free: true,
    sort_order: 1,
  },
  {
    code: "AGE_4_8",
    label_bn: "৪–৮ বছর",
    age_range_note_bn: "৪ থেকে ৮ বছর পর্যন্ত",
    min_age: 4,
    max_age: 8,
    fee_amount: 1000,
    is_free: false,
    sort_order: 2,
  },
  {
    code: "AGE_8_PLUS",
    label_bn: "৮+",
    age_range_note_bn: "৯ বছর ও তদূর্ধ্ব",
    min_age: 9,
    max_age: null,
    fee_amount: 1500,
    is_free: false,
    sort_order: 3,
  },
];
