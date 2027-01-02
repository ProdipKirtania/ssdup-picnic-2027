"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  PhoneCall,
  QrCode,
  Ticket,
  UserPlus,
  Users,
  Wallet,
  X,
  ZoomIn,
} from "lucide-react";
import { toBengaliDigits } from "@/lib/bengali";
import type { FeeTier, HelplineContact } from "@/types/picnic";

interface GuideImage {
  src: string;
  caption: string;
}

interface GuideStep {
  id: string;
  numberBn: string;
  shortLabel: string;
  title: string;
  summary: string;
  actions: string[];
  warning?: string;
  images: GuideImage[];
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: "step-1",
    numberBn: "১",
    shortLabel: "১. শুরু",
    title: "হোমপেজ থেকে পিকনিক নিবন্ধন শুরু করুন",
    summary: "ওয়েবসাইটের মূল পাতা থেকে নিবন্ধন ফর্ম খুলুন।",
    actions: [
      "হোমপেজের মধ্যভাগে গাঢ় সবুজ রঙের «পিকনিক নিবন্ধন» কার্ডে থাকা «নিবন্ধন শুরু করুন →» বাটনে (অথবা ওপরের মেনু বারের «নিবন্ধন» বাটনে) ট্যাপ করুন।",
      "আপনাকে সরাসরি ৪-ধাপের পিকনিক নিবন্ধন পাতায় নিয়ে যাওয়া হবে।",
    ],
    warning:
      "টিকিট কেনার জন্য «টিকিট চেক» বা «ইউজার লগইন» বাটনে ট্যাপ করবেন না — লগইন শুধুমাত্র কমিটি ও অনুমোদিত স্টাফদের জন্য।",
    images: [
      {
        src: "/images/guide/m01-homepage-mobile.png",
        caption: "চিহ্ন ১: নিবন্ধন শুরু করুন | ২: টিকিট চেক | ৩: ইউজার লগইন",
      },
    ],
  },
  {
    id: "step-2",
    numberBn: "২",
    shortLabel: "২. ধরন",
    title: "ব্যক্তিগত নাকি পারিবারিক নিবন্ধন তা বেছে নিন",
    summary: "আপনি একা যাবেন নাকি পরিবারের সবাইকে নিয়ে যাবেন তা নির্বাচন করুন।",
    actions: [
      "শুধু নিজের জন্য হলে «ব্যক্তিগত নিবন্ধন (১ জন)» কার্ডে ট্যাপ করুন।",
      "পরিবারের ২ বা ততোধিক সদস্য একসাথে নিবন্ধন করতে চাইলে «পারিবারিক নিবন্ধন (একাধিক সদস্য)» কার্ডে ট্যাপ করুন।",
      "নিচে «পরবর্তী ধাপ: বাসা ও যোগাযোগ →» বাটনে ট্যাপ করে ধাপ ২-এ যান।",
    ],
    warning:
      "পারিবারিক নিবন্ধন থেকে পরে ব্যক্তিগত নিবন্ধনে ফিরে এলে অতিরিক্ত সদস্যদের তালিকা মুছে ফেলার আগে সতর্কবার্তা দেখাবে।",
    images: [
      {
        src: "/images/guide/m02-type-individual-mobile.png",
        caption: "ব্যক্তিগত নিবন্ধন (১ জন) নির্বাচন",
      },
      {
        src: "/images/guide/m03-type-family-mobile.png",
        caption: "পারিবারিক নিবন্ধন (একাধিক সদস্য) নির্বাচন",
      },
    ],
  },
  {
    id: "step-3",
    numberBn: "৩",
    shortLabel: "৩. ঠিকানা",
    title: "আবাসিক অবস্থান ও যোগাযোগের তথ্য দিন",
    summary:
      "পারিবারিক নিবন্ধনেও পরিবারের জন্য মোবাইল নম্বর ও ঠিকানা একবার দিলেই সবার জন্য ব্যবহৃত হবে।",
    actions: [
      "আবাসিক অবস্থান থেকে «তালিকাভুক্ত ভবনের বাসিন্দা» অথবা «বাইরের / অনাবাসিক অতিথি» নির্বাচন করুন।",
      "ভবনের বাসিন্দা হলে ড্রপডাউন থেকে আপনার ভবনের নাম সার্চ করে বেছে নিন।",
      "সচল ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন: 01711000201) এবং ফ্ল্যাট/বাসার ঠিকানা লিখুন।",
      "সব ঠিক থাকলে «পরবর্তী ধাপ: অংশগ্রহণকারীর তথ্য →» বাটনে ট্যাপ করুন।",
    ],
    warning:
      "ভবন সিলেক্ট না করে বা ১১ সংখ্যার কম ভুল মোবাইল নম্বর দিয়ে পরবর্তী ধাপে যাওয়া যাবে না।",
    images: [
      {
        src: "/images/guide/m04-address-contact-mobile.png",
        caption: "আবাসিক অবস্থান, ভবন নির্বাচন, মোবাইল নম্বর ও ঠিকানা",
      },
    ],
  },
  {
    id: "step-4",
    numberBn: "৪",
    shortLabel: "৪. সদস্য ও ফি",
    title: "অংশগ্রহণকারীর তথ্য দিন ও স্বয়ংক্রিয় ফি দেখুন",
    summary:
      "প্রতিটি সদস্যের নাম, বয়স ও খাবারের পছন্দ দিলে বয়স অনুযায়ী মোট ফি স্বয়ংক্রিয়ভাবে হিসাব হবে।",
    actions: [
      "সদস্যের পূর্ণ নাম এবং পূর্ণ বছরের বয়স লিখুন — বয়স লেখার সাথে সাথেই ডানপাশের ফি ক্যাটাগরি স্বয়ংক্রিয়ভাবে সিলেক্ট হয়ে ওপরে মোট টাকা দেখাবে।",
      "খাবারের পছন্দ «আমিষ» অথবা «নিরামিষ» বেছে নিন। চাইলে টি-শার্ট সাইজ ও ছবি/সেলফি যুক্ত করতে পারবেন (ঐচ্ছিক)।",
      "পারিবারিক নিবন্ধনে সদস্য ২-এর পাশে «সম্পাদনা» চেপে তথ্য দিন; আরও সদস্য যোগ করতে «+ নতুন পরিবারের সদস্য যোগ করুন» বাটনে ট্যাপ করুন।",
      "সবাইকে যুক্ত করা হয়ে গেলে «পরবর্তী ধাপ: পর্যালোচনা ও পেমেন্ট →» বাটনে ট্যাপ করুন।",
    ],
    images: [
      {
        src: "/images/guide/m05-participant-single-mobile.png",
        caption: "নাম, বয়স লেখার সাথে সাথে স্বয়ংক্রিয় ফি হিসাব",
      },
      {
        src: "/images/guide/m06-family-members-mobile.png",
        caption: "পারিবারিক নিবন্ধনে একাধিক সদস্য যোগ ও সম্পাদনা",
      },
    ],
  },
  {
    id: "step-5",
    numberBn: "৫",
    shortLabel: "৫. পেমেন্ট",
    title: "তথ্য যাচাই করুন ও পেমেন্ট মাধ্যম বেছে নিন",
    summary:
      "ফর্ম জমা দেওয়ার আগে সব তথ্য মিলিয়ে নিন, তারপর বিকাশ/নগদ বা ৪৮ ঘণ্টার «পরে পরিশোধ» বেছে নিন।",
    actions: [
      "ওপরের পর্যালোচনা কার্ডে নাম, বয়স, ফি, খাবার ও মোবাইল নম্বর যাচাই করুন। ভুল থাকলে পেন্সিল/«সম্পাদনা» আইকনে চেপে ঠিক করতে পারবেন।",
      "এখনই পরিশোধ করতে «বিকাশ» (বা সক্রিয় মেনু) বেছে নিয়ে প্রাপকের নম্বরে «নম্বর কপি করুন» চেপে Send Money করুন, তারপর প্রেরকের নম্বর ও TrxID লিখে দিন।",
      "পরে টাকা দিতে চাইলে «পরে পরিশোধ / বুথে ক্যাশ (৪৮ ঘণ্টা)» বেছে নিন — টাকা না দিয়েও আসন ৪৮ ঘণ্টার জন্য সংরক্ষিত থাকবে।",
      "শেষে «নিশ্চিত করে নিবন্ধন জমা দিন» বাটনে একবার ট্যাপ করুন।",
    ],
    warning:
      "ভুল বা আগে ব্যবহৃত TrxID দেবেন না এবং একই ফর্ম পরপর দুইবার সাবমিট করবেন না।",
    images: [
      {
        src: "/images/guide/m07-review-summary-mobile.png",
        caption: "জমা দেওয়ার আগে তথ্য পর্যালোচনা ও সম্পাদনার সুযোগ",
      },
      {
        src: "/images/guide/m08-bkash-payment-mobile.png",
        caption: "বিকাশ নম্বর কপি করে TrxID ও প্রেরকের নম্বর জমা দেওয়া",
      },
      {
        src: "/images/guide/m09-pay-later-mobile.png",
        caption: "টাকা না দিয়ে ৪৮ ঘণ্টার জন্য আসন বুক করার বিকল্প",
      },
    ],
  },
  {
    id: "step-6",
    numberBn: "৬",
    shortLabel: "৬. টিকিট ও QR",
    title: "নিবন্ধন নিশ্চিতকরণ ও ডিজিটাল টিকিট সংগ্রহ",
    summary:
      "ফ্রি বা পেমেন্ট নিশ্চিত হলে সাথে সাথে ৩-ডিজিটের Ticket ID (001–500) ও QR Code পাবেন; পেমেন্ট যাচাই বাকি থাকলে রেফারেন্স নম্বর পাবেন।",
    actions: [
      "বিকাশ TrxID জমা বা «পরে পরিশোধ» করলে রেজিস্ট্রেশন রেফারেন্স (ANV27-XXXXXX) দেখাবে। কোষাধ্যক্ষ যাচাই করলে চূড়ান্ত ৩-ডিজিট টিকিট ও QR সক্রিয় হবে।",
      "০–৩ বছরের ফ্রি টিকিট বা নিশ্চিতকৃত পেমেন্টে সরাসরি সবুজ ব্যাজে ৩-ডিজিটের Ticket ID এবং প্রতিটি সদস্যের «View Ticket» ও «Download PDF» বাটন দেখাবে।",
      "পিকনিকের দিন গেট চেক-ইন, খাবার ও র‍্যাফল ড্র কুপনের জন্য QR Code-টি স্ক্রিনশট নিয়ে বা সেভ করে রাখুন।",
    ],
    images: [
      {
        src: "/images/guide/m10-confirmation-pending-mobile.png",
        caption: "পেমেন্ট যাচাই অপেক্ষমাণ অবস্থার নিশ্চিতকরণ পর্দা",
      },
      {
        src: "/images/guide/m11-confirmation-confirmed-mobile.png",
        caption: "নিশ্চিতকৃত ৩-ডিজিট Ticket ID ও ডাউনলোড বাটন",
      },
      {
        src: "/images/guide/m12-digital-ticket-qr-mobile.png",
        caption: "ডিজিটাল টিকিট কার্ড ও ইউনিক QR Code",
      },
    ],
  },
  {
    id: "step-7",
    numberBn: "৭",
    shortLabel: "৭. টিকিট চেক",
    title: "যেভাবে টিকিটের অবস্থা যাচাই ও ফিরে পাবেন (/my-ticket)",
    summary: "কোনো লগইন বা OTP ছাড়াই যেকোনো সময় আপনার টিকিট ও QR যাচাই করুন।",
    actions: [
      "হোমপেজ বা ওপরের মেনু থেকে «টিকিট চেক» বাটনে ট্যাপ করুন।",
      "বিকল্প ১: ৩-ডিজিটের Ticket ID (যেমন: 001) এবং নিবন্ধিত ১১-ডিজিট মোবাইল নম্বর — দুটোই দিয়ে «Search Ticket» চাপুন।",
      "বিকল্প ২: «Scan Ticket QR Code» চেপে ক্যামেরায় টিকিটের QR স্ক্যান করুন অথবা সেভ করা ছবি আপলোড করুন।",
      "এখান থেকে আবার ডিজিটাল টিকিট কার্ড ও PDF ডাউনলোড করতে পারবেন; বকেয়া পেমেন্ট বাকি থাকলে মোবাইল নম্বর যাচাই করে পেমেন্ট জমাও দিতে পারবেন।",
    ],
    images: [
      {
        src: "/images/guide/m13-ticket-check-mobile.png",
        caption: "Ticket ID + মোবাইল নম্বর অথবা সরাসরি QR স্ক্যান করে খোঁজা",
      },
      {
        src: "/images/guide/m14-ticket-check-result-mobile.png",
        caption: "টিকিটের বর্তমান অবস্থা ও ডিজিটাল কার্ড ফলাফল",
      },
    ],
  },
];

interface SelfRegistrationGuideClientProps {
  feeTiers: FeeTier[];
  helplineContacts: HelplineContact[];
}

export function SelfRegistrationGuideClient({
  feeTiers,
  helplineContacts,
}: SelfRegistrationGuideClientProps) {
  const [zoomedImage, setZoomedImage] = useState<GuideImage | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  useEffect(() => {
    if (!zoomedImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setZoomedImage(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomedImage]);

  const primaryHelpline = helplineContacts[0]?.phone || "আয়োজক কমিটির হেল্পলাইন";
  const financeHelpline = helplineContacts[1]?.phone || primaryHelpline;

  const faqs = [
    {
      q: "এক পরিবারের সবাইকে কি একসঙ্গে নিবন্ধন করা যাবে?",
      a: "হ্যাঁ। ধাপ ১-এ «পারিবারিক নিবন্ধন (একাধিক সদস্য)» বেছে নিয়ে «+ নতুন পরিবারের সদস্য যোগ করুন» বাটনের মাধ্যমে একই অর্ডারে পরিবারের সকল সদস্যকে যুক্ত করে একসাথে ফি পরিশোধ করা যায়।",
    },
    {
      q: "পরিবারের প্রতিটি সদস্যের জন্য কি আলাদা টিকিট লাগবে?",
      a: "হ্যাঁ। ০–৩ বছর বয়সী ফ্রি শিশুসহ পরিবারের প্রতিটি সদস্যের জন্য আলাদা ৩-ডিজিটের Ticket ID (001–500) ও আলাদা QR Code ইস্যু হয়।",
    },
    {
      q: "নিবন্ধনের পর Ticket Number কোথায় পাব?",
      a: `ফ্রি (০–৩ বছর) বা পেমেন্ট নিশ্চিত নিবন্ধনের ক্ষেত্রে সফল নিশ্চিতকরণ পর্দাতেই সরাসরি ৩-ডিজিট নম্বর দেখাবে। বিকাশ TrxID জমা দিলে বা Pay Later করলে প্রথমে ANV27-XXXXXX রেফারেন্স দেখায় — পেমেন্ট যাচাইয়ের পর টিকিটটি নিশ্চিত হয়। প্রয়োজনে (${primaryHelpline}) হেল্পলাইনে যোগাযোগ করুন।`,
    },
    {
      q: "ভুল মোবাইল নম্বর বা ভুল TrxID দিয়ে ফেললে কী করব?",
      a: `জমা দেওয়ার আগেই ধাপ ৪-এর পর্যালোচনা কার্ড থেকে «সম্পাদনা» চেপে ঠিক করে নেওয়া যায়। একবার সাবমিট করার পর নিজে এডিট করা যায় না — অনুগ্রহ করে সঠিক তথ্য ও স্ক্রিনশট নিয়ে হেল্পলাইনে (${financeHelpline}) যোগাযোগ করুন।`,
    },
    {
      q: "বিকাশে পেমেন্ট করার পরেও কেন Pending দেখায়?",
      a: `কোষাধ্যক্ষ ম্যানুয়ালি TrxID মিলিয়ে যাচাই করেন, তাই কিছু সময় «পেমেন্ট যাচাই অপেক্ষমাণ» দেখাতে পারে। দীর্ঘ সময় পেন্ডিং থাকলে আপনার রেফারেন্স নম্বর ও TrxID নিয়ে (${financeHelpline}) নম্বরে যোগাযোগ করুন।`,
    },
    {
      q: "QR Code বা টিকিট হারিয়ে গেলে কী করব?",
      a: "হোমপেজ থেকে «টিকিট চেক (/my-ticket)» পাতায় গিয়ে আপনার ৩-ডিজিট Ticket ID ও নিবন্ধিত মোবাইল নম্বর দিয়ে Search Ticket করলে সাথে সাথেই ডিজিটাল টিকিট ও QR ফিরে পাবেন।",
    },
    {
      q: "৪৮ ঘণ্টার «পরে পরিশোধ» মেয়াদ শেষ হলে কী হবে?",
      a: "নির্ধারিত ৪৮ ঘণ্টার মধ্যে পেমেন্ট জমা না দিলে বুকিংটির মেয়াদ উত্তীর্ণ (EXPIRED) হয়ে যাবে এবং টিকিটটি স্বয়ংক্রিয়ভাবে সবার জন্য AVAILABLE হয়ে যাবে। তখন নতুন করে নিবন্ধন করতে হবে।",
    },
  ];

  const sortedFees = [...feeTiers].sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div className="space-y-8">
      {/* Checklist Before Starting */}
      <section
        aria-labelledby="checklist-heading"
        className="rounded-3xl border border-[#286B50]/18 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2 text-[#286B50]">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <h2 id="checklist-heading" className="text-lg font-bold sm:text-xl">
            ১. নিবন্ধনের আগে যা হাতের কাছে রাখবেন
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#286B50]/12 bg-[#FFF8E9]/65 p-3.5">
            <p className="text-sm font-bold text-[#286B50]">
              সচল ১১-ডিজিটের মোবাইল নম্বর
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              যেমন 017XXXXXXXX — পরবর্তীতে টিকিট খুঁজতে এই নম্বরটিই লাগবে।
            </p>
          </div>
          <div className="rounded-2xl border border-[#286B50]/12 bg-[#FFF8E9]/65 p-3.5">
            <p className="text-sm font-bold text-[#286B50]">
              প্রতিটি সদস্যের নাম, বয়স ও খাবার
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              পূর্ণ বছরের বয়স লিখলেই ফি স্বয়ংক্রিয়ভাবে হিসাব হবে; খাবারে আমিষ বা নিরামিষ বেছে নিন।
            </p>
          </div>
          <div className="rounded-2xl border border-[#286B50]/12 bg-[#FFF8E9]/65 p-3.5">
            <p className="text-sm font-bold text-[#286B50]">
              ভবনের নাম বা বাসার ঠিকানা
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              তালিকাভুক্ত ভবনের নাম অথবা অনাবাসিক অতিথি হলে বাড়ির পূর্ণ ঠিকানা (চাইলে প্রোফাইল ছবি/সেলফিও)।
            </p>
          </div>
          <div className="rounded-2xl border border-[#286B50]/12 bg-[#FFF8E9]/65 p-3.5">
            <p className="text-sm font-bold text-[#286B50]">
              পেমেন্ট তথ্য অথবা ৪৮ ঘণ্টার বুকিং
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              এখনই বিকাশ/নগদে পরিশোধ করলে TrxID ও প্রেরকের নম্বর রাখুন; অথবা টাকা না দিয়েই ৪৮ ঘণ্টার বুকিং করুন।
            </p>
          </div>
        </div>
      </section>

      {/* Quick Jump Navigation */}
      <nav
        aria-label="ধাপ অনুযায়ী দ্রুত যান"
        className="sticky top-[62px] z-30 -mx-1 overflow-x-auto rounded-2xl border border-[#286B50]/15 bg-[#FFF8E9]/95 px-2.5 py-2 shadow-xs backdrop-blur-md"
      >
        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="px-1.5 text-xs font-bold text-[#286B50]">ধাপসমূহ:</span>
          {GUIDE_STEPS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="inline-flex min-h-[34px] items-center rounded-xl border border-[#286B50]/20 bg-white px-2.5 text-xs font-semibold text-[#286B50] transition hover:bg-[#DFF0E3]"
            >
              {s.shortLabel}
            </a>
          ))}
          <a
            href="#fee-table"
            className="inline-flex min-h-[34px] items-center rounded-xl border border-[#286B50]/20 bg-white px-2.5 text-xs font-semibold text-[#286B50] transition hover:bg-[#DFF0E3]"
          >
            ফি তালিকা
          </a>
          <a
            href="#guide-faq"
            className="inline-flex min-h-[34px] items-center rounded-xl border border-[#286B50]/20 bg-white px-2.5 text-xs font-semibold text-[#286B50] transition hover:bg-[#DFF0E3]"
          >
            জিজ্ঞাসা
          </a>
        </div>
      </nav>

      {/* Step-by-step Visual Sections */}
      <section aria-labelledby="steps-heading" className="space-y-6">
        <div className="flex items-center gap-2 text-[#286B50]">
          <BookOpen className="h-5 w-5 shrink-0" />
          <h2 id="steps-heading" className="text-lg font-bold sm:text-xl">
            ২. ধাপে ধাপে অনলাইন নিবন্ধন ও টিকিট যাচাই
          </h2>
        </div>

        {GUIDE_STEPS.map((step) => (
          <article
            key={step.id}
            id={step.id}
            className="scroll-mt-32 rounded-3xl border border-[#286B50]/18 bg-white p-5 shadow-xs sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DFF0E3] pb-3">
              <div>
                <span className="inline-flex items-center rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
                  ধাপ {step.numberBn}
                </span>
                <h3 className="mt-1.5 text-lg font-bold text-[#1B3A2B] sm:text-xl">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{step.summary}</p>
              </div>
            </div>

            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#26352D]">
              {step.actions.map((action, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#286B50] text-xs font-bold text-white">
                    {toBengaliDigits(idx + 1)}
                  </span>
                  <span>{action}</span>
                </li>
              ))}
            </ol>

            {step.warning && (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 text-xs leading-relaxed text-amber-950 sm:text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <span className="font-bold">সতর্কতা: </span>
                  {step.warning}
                </div>
              </div>
            )}

            <div
              className={`mt-5 grid grid-cols-1 gap-4 ${
                step.images.length >= 3
                  ? "md:grid-cols-3"
                  : step.images.length === 2
                    ? "sm:grid-cols-2"
                    : ""
              }`}
            >
              {step.images.map((img) => (
                <figure
                  key={img.src}
                  className="group overflow-hidden rounded-2xl border border-[#286B50]/18 bg-[#FFF8E9]/55"
                >
                  <button
                    type="button"
                    onClick={() => setZoomedImage(img)}
                    className="relative block w-full cursor-zoom-in bg-slate-50 text-left focus:outline-none focus:ring-2 focus:ring-[#286B50]"
                    aria-label={`${img.caption} — বড় করে দেখুন`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.src}
                      alt={img.caption}
                      loading="lazy"
                      className="mx-auto max-h-[520px] w-full object-contain transition duration-200 group-hover:scale-[1.01]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#1B4936]/85 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
                      <ZoomIn className="h-3.5 w-3.5 text-[#F5C65D]" />
                      <span>বড় করে দেখুন</span>
                    </span>
                  </button>
                  <figcaption className="border-t border-[#286B50]/10 px-3 py-2 text-center text-xs font-semibold text-[#286B50]">
                    {img.caption}
                  </figcaption>
                </figure>
              ))}
            </div>
          </article>
        ))}
      </section>

      {/* Age-Based Fee Table + Registration Mode Summary */}
      <section
        id="fee-table"
        aria-labelledby="fee-table-heading"
        className="scroll-mt-32 grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <div className="rounded-3xl border border-[#286B50]/18 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center gap-2 text-[#286B50]">
            <Wallet className="h-5 w-5 shrink-0" />
            <h2 id="fee-table-heading" className="text-lg font-bold">
              ৩. বয়সভিত্তিক নিবন্ধন ফি
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            ধাপ ৪-এ বয়স লিখলেই সিস্টেম স্বয়ংক্রিয়ভাবে সঠিক ক্যাটাগরি নির্বাচন করে।
          </p>

          <div className="mt-4 overflow-hidden rounded-2xl border border-[#286B50]/15">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#DFF0E3] text-[#1B4936]">
                <tr>
                  <th className="px-4 py-2.5 font-bold">বয়স সীমা</th>
                  <th className="px-4 py-2.5 text-right font-bold">টিকিট ফি</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#286B50]/10 bg-white">
                {sortedFees.length > 0 ? (
                  sortedFees.map((tier) => (
                    <tr key={tier.code}>
                      <td className="px-4 py-2.5 font-medium text-[#26352D]">
                        {tier.label_bn}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#286B50]">
                        {tier.fee_amount === 0
                          ? "ফ্রি (৳০)"
                          : `৳${toBengaliDigits(tier.fee_amount.toLocaleString("en-US"))}`}
                      </td>
                    </tr>
                  ))
                ) : (
                  <>
                    <tr>
                      <td className="px-4 py-2.5">০–৩ বছর</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#286B50]">
                        ফ্রি (৳০)
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5">৪–৮ বছর</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#286B50]">
                        ৳১,০০০
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5">৯ বছর ও তদূর্ধ্ব</td>
                      <td className="px-4 py-2.5 text-right font-bold text-[#286B50]">
                        ৳১,৫০০
                      </td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-3xl border border-[#286B50]/18 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center gap-2 text-[#286B50]">
            <Users className="h-5 w-5 shrink-0" />
            <h2 className="text-lg font-bold">৪. ব্যক্তিগত বনাম পারিবারিক ও স্ট্যাটাস</h2>
          </div>

          <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#26352D] sm:text-sm">
            <div className="rounded-2xl bg-[#FFF8E9] p-3">
              <p className="font-bold text-[#286B50]">পারিবারিক নিবন্ধনের সুবিধা:</p>
              <p className="mt-0.5 text-slate-700">
                সবার জন্য একটি মোবাইল নম্বর দিলেই চলে; ০–৩ বছরের ফ্রি শিশুসহ প্রত্যেক সদস্যের জন্য আলাদা ৩-ডিজিট Ticket ID ও QR তৈরি হয়।
              </p>
            </div>
            <div className="rounded-2xl bg-[#DFF0E3]/65 p-3">
              <p className="font-bold text-[#1B4936]">টিকিটের মূল অবস্থাসমূহ:</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                <li>
                  <strong>BOOKED (পরে পরিশোধ):</strong> ৪৮ ঘণ্টার জন্য আসন সংরক্ষিত।
                </li>
                <li>
                  <strong>PENDING VERIFICATION:</strong> TrxID জমা হয়েছে, কোষাধ্যক্ষ যাচাই করছেন।
                </li>
                <li>
                  <strong>SOLD (নিশ্চিতকৃত):</strong> ডিজিটাল টিকিট ও QR ডাউনলোডের জন্য সম্পূর্ণ প্রস্তুত।
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section
        id="guide-faq"
        aria-labelledby="guide-faq-heading"
        className="scroll-mt-32 rounded-3xl border border-[#286B50]/18 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2 text-[#286B50]">
          <HelpCircle className="h-5 w-5 shrink-0" />
          <h2 id="guide-faq-heading" className="text-lg font-bold sm:text-xl">
            ৫. সাধারণ জিজ্ঞাসা (FAQ)
          </h2>
        </div>

        <div className="mt-4 divide-y divide-[#DFF0E3] rounded-2xl border border-[#286B50]/15">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div key={idx} className="p-3.5 sm:px-4">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-3 text-left text-sm font-bold text-[#1B3A2B] sm:text-base"
                >
                  <span>
                    {toBengaliDigits(idx + 1)}. {faq.q}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#286B50]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#286B50]" />
                  )}
                </button>
                {isOpen && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {faq.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {helplineContacts.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FFF8E9] p-3.5 text-xs text-[#26352D] sm:text-sm">
            <PhoneCall className="h-4 w-4 shrink-0 text-[#286B50]" />
            <span className="font-bold">সাহায্য প্রয়োজন? হেল্পলাইনে কল করুন:</span>
            {helplineContacts.slice(0, 3).map((c) => (
              <a
                key={`${c.name_bn}-${c.phone}`}
                href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-bold text-[#286B50] ring-1 ring-[#286B50]/20 hover:bg-[#DFF0E3]"
              >
                <span>{c.name_bn}:</span>
                <span dir="ltr">{c.phone}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Action CTA */}
      <section className="rounded-3xl bg-[#286B50] p-6 text-center text-white shadow-sm sm:p-8">
        <h2 className="text-xl font-bold sm:text-2xl">
          নিয়ম দেখা শেষ? এখনই নিবন্ধন সম্পন্ন করুন!
        </h2>
        <p className="mx-auto mt-1.5 max-w-xl text-xs text-[#DFF0E3] sm:text-sm">
          মাত্র ২–৩ মিনিটেই আপনার ও পরিবারের সবার আসন নিশ্চিত করতে পারবেন অথবা ৪৮ ঘণ্টার জন্য বুক করে রাখতে পারবেন।
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/register"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F5C65D] px-6 text-sm font-bold text-[#1B4936] transition hover:bg-[#F7D179] sm:text-base"
          >
            <UserPlus className="h-4 w-4" />
            <span>এখনই নিবন্ধন শুরু করুন</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/my-ticket"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/35 bg-white/10 px-5 text-sm font-bold text-white transition hover:bg-white/20"
          >
            <QrCode className="h-4 w-4 text-[#F5C65D]" />
            <span>টিকিট ও QR যাচাই করুন</span>
          </Link>
        </div>
      </section>

      {/* Fullscreen Screenshot Lightbox Modal */}
      {zoomedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedImage.caption}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-6"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#286B50] sm:text-sm">
                <Ticket className="h-4 w-4 shrink-0" />
                <span>{zoomedImage.caption}</span>
              </p>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
                aria-label="বন্ধ করুন"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[80vh] overflow-y-auto bg-slate-50 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedImage.src}
                alt={zoomedImage.caption}
                className="mx-auto h-auto w-full rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
