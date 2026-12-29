import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  LogIn,
  MapPin,
  Phone,
  QrCode,
  UserPlus,
} from "lucide-react";
import { CommitteeShowcase } from "@/components/CommitteeShowcase";
import { CountdownTimer } from "@/components/CountdownTimer";
import { DualSignature } from "@/components/DualSignature";
import { FaqAccordion } from "@/components/FaqAccordion";
import { FoodActivitiesShowcase } from "@/components/FoodActivitiesShowcase";
import { OrganizerLogo } from "@/components/OrganizerLogo";
import { ParticipantUserGuide } from "@/components/ParticipantUserGuide";
import { ShareButtons } from "@/components/ShareButtons";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getOrganizerLogoSrc } from "@/lib/assets";
import { formatBdt, toBengaliDigits } from "@/lib/bengali";
import { getPublicCommitteeShowcase } from "@/lib/services/committee-service";
import { getPublicFoodActivitiesData } from "@/lib/services/food-activities-service";
import { getPublicEventSummary } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

const GALLERY_PHOTOS = [
  "/images/apon-bhubon/water-lily-lake.jpg",
  "/images/apon-bhubon/lake-gazebo-deck.jpg",
  "/images/apon-bhubon/garden-lawn.jpg",
];

const VENUE_SHOWCASE = [
  {
    src: "/images/apon-bhubon/lake-bridge.jpg",
    label: "রঙিন লেক ব্রিজ ও প্যাভিলিয়ন",
  },
  {
    src: "/images/apon-bhubon/bamboo-cottages.jpg",
    label: "বাঁশ ও ছনের প্রাকৃতিক কটেজ",
  },
  {
    src: "/images/apon-bhubon/kids-playground.jpg",
    label: "শিশুদের খেলার জোন",
  },
  {
    src: "/images/apon-bhubon/water-lily-lake.jpg",
    label: "শাপলা শোভিত শান্ত লেক",
  },
];

export default async function LandingPage() {
  const logoSrc = getOrganizerLogoSrc();
  const [data, committeeData, foodActivitiesData] = await Promise.all([
    getPublicEventSummary(),
    getPublicCommitteeShowcase(),
    getPublicFoodActivitiesData(),
  ]);
  const { event, settings, fee_structures, stats } = data;

  return (
    <div className="min-h-screen bg-[#FFF8E9] text-[#1B3A2B]">
      <SiteHeader
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        activePath="/"
      />

      <main>
        {/* Hero Section (1st Viewport): Clean Editorial Nature Layout + Bus Illustration */}
        <section className="border-b border-[#286B50]/10 bg-gradient-to-b from-[#FFF8E9] to-[#DFF0E3]/45 pb-12 pt-5 sm:pb-16 sm:pt-10">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
              {/* Left Column: Clean Title, Inspirational Quote, Date/Venue, Countdown, CTAs */}
              <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:col-span-7 lg:items-start lg:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#286B50]/15 bg-white px-3 py-1 text-xs font-bold text-[#286B50]">
                  <OrganizerLogo src={logoSrc} size={26} className="p-0" />
                  <span>{event.organizer_bn}</span>
                </div>

                <h1 className="mt-3.5 text-3xl font-bold leading-tight tracking-tight text-[#286B50] sm:text-5xl">
                  {event.title_bn === "সার্বজনীন আনন্দ ভ্রমণ ২০২৭" ? (
                    <>
                      সার্বজনীন{" "}
                      <span className="underline decoration-[#F5C65D] decoration-4 underline-offset-8">
                        আনন্দ ভ্রমণ
                      </span>{" "}
                      <span className="inline-block rounded-2xl bg-[#F5C65D] px-3 py-0.5 text-[#1B4936]">
                        ২০২৭
                      </span>
                    </>
                  ) : (
                    event.title_bn
                  )}
                </h1>

                <p className="mt-3.5 max-w-xl text-base font-bold leading-relaxed text-[#1B4936] sm:text-lg">
                  প্রকৃতির মাঝে, আনন্দের সাথে!{" "}
                  <span className="font-semibold text-[#286B50]">
                    পরিবার, বন্ধু আর প্রিয়জনদের সঙ্গে কাটুক আনন্দময় একটি দিন।
                  </span>
                </p>

                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-sm font-semibold text-[#286B50] lg:justify-start">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 shrink-0 text-[#B27B12]" />
                    <span>{event.event_date_bn}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0 text-[#286B50]" />
                    <span>{event.venue_bn}</span>
                  </span>
                </div>

                <div id="countdown" className="mt-5 w-full max-w-md scroll-mt-20">
                  <CountdownTimer targetIsoDate="2027-02-05T06:30:00+06:00" />
                </div>
              </div>

              {/* Right Column: Clean SSDuP Bus Illustration (1st Viewport) */}
              <div className="order-1 lg:order-2 lg:col-span-5">
                <div className="overflow-hidden rounded-3xl border border-[#286B50]/10 bg-white/85 p-3 shadow-sm sm:p-4">
                  <Image
                    src="/images/illustrations/picnic-bus-2027.png"
                    alt="SSDuP সার্বজনীন আনন্দ ভ্রমণ ২০২৭ পিকনিক বাস"
                    width={800}
                    height={800}
                    priority
                    className="mx-auto h-44 w-full object-contain sm:h-64 lg:h-[310px]"
                  />
                </div>
              </div>
            </div>

            {/* Three Distinct Primary Navigation Cards */}
            <div
              aria-label="প্রাথমিক সেবা কার্ডসমূহ"
              className="mt-7 grid grid-cols-1 gap-3.5 sm:grid-cols-3"
            >
              <Link
                href="/my-ticket"
                className="group flex flex-col justify-between rounded-2xl border-2 border-[#286B50]/20 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-[#286B50] hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                      <QrCode className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-[#286B50]">
                        টিকিট চেক
                      </h2>
                      <p className="text-[11px] font-semibold text-[#286B50]/75">
                        Ticket Check
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                    Ticket ID ও মোবাইল নম্বর অথবা সরাসরি QR Code স্ক্যান করে টিকিট ও পেমেন্ট স্ট্যাটাস যাচাই করুন।
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#286B50] group-hover:underline">
                  <span>টিকিট যাচাই করুন</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>

              <Link
                href="/register"
                className="group flex flex-col justify-between rounded-2xl border-2 border-[#286B50] bg-[#286B50] p-4 text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#1E533E] hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5C65D] text-[#1B4936]">
                      <UserPlus className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-white">
                        পিকনিক নিবন্ধন
                      </h2>
                      <p className="text-[11px] font-semibold text-[#F5C65D]">
                        Picnic Registration
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#DFF0E3]">
                    একক ও পারিবারিক নিবন্ধন, বিল্ডিং নির্বাচন, স্বয়ংক্রিয় ফি হিসাব এবং পেমেন্ট সাবমিশন করুন।
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#F5C65D] group-hover:underline">
                  <span>নিবন্ধন শুরু করুন</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>

              <Link
                href="/admin/login"
                className="group flex flex-col justify-between rounded-2xl border-2 border-[#F5C65D] bg-[#FFF8E9] p-4 shadow-xs transition hover:-translate-y-0.5 hover:bg-[#F5C65D]/35 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5C65D]/70 text-[#1B4936]">
                      <LogIn className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-[#1B4936]">
                        ইউজার লগইন
                      </h2>
                      <p className="text-[11px] font-semibold text-[#78530E]">
                        User Login
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                    হিসাব, টিকিট অ্যাসিস্ট্যান্ট, কমিটি, স্বেচ্ছাসেবক ও অ্যাডমিন প্যানেলে নিরাপদ প্রবেশ।
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#1B4936] group-hover:underline">
                  <span>লগইন করুন</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6 sm:py-12">
          {/* 1: Event Highlights (Live Registration Stats) */}
          <section aria-labelledby="counter-heading">
            <div className="rounded-2xl border border-[#286B50]/12 bg-white p-4 shadow-2xs sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2
                  id="counter-heading"
                  className="text-base font-bold text-[#286B50] sm:text-lg"
                >
                  লাইভ নিবন্ধন পরিসংখ্যান
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-2.5 py-0.5 text-xs font-bold text-[#286B50]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#286B50]" />
                  নিবন্ধন চলমান
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="rounded-xl bg-[#DFF0E3]/55 p-3 text-center">
                  <p className="text-2xl font-bold text-[#286B50] sm:text-3xl">
                    {toBengaliDigits(stats.total_families)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#286B50]/85 sm:text-sm">
                    নিবন্ধিত পরিবার
                  </p>
                </div>
                <div className="rounded-xl bg-[#FFF8E9] p-3 text-center">
                  <p className="text-2xl font-bold text-[#B27B12] sm:text-3xl">
                    {toBengaliDigits(stats.total_participants)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#78530E] sm:text-sm">
                    মোট অংশগ্রহণকারী
                  </p>
                </div>
                <div className="rounded-xl bg-[#DFF0E3]/40 p-3 text-center">
                  <p className="text-2xl font-bold text-[#286B50] sm:text-3xl">
                    {toBengaliDigits(stats.remaining_online_serials)}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#286B50]/85 sm:text-sm">
                    আসন বাকি (৫০০-এর মধ্যে)
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2: Participant User Guide (Immediately after Hero, Countdown & Highlights) */}
          <ParticipantUserGuide />

          {/* 3: অনুষ্ঠান পরিচিতি (Event Introduction) */}
          <section
            id="overview"
            aria-labelledby="overview-heading"
            className="scroll-mt-20 rounded-2xl border border-[#286B50]/12 bg-white p-5 shadow-2xs sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="overview-heading"
                className="text-xl font-bold text-[#286B50] sm:text-2xl"
              >
                অনুষ্ঠান পরিচিতি
              </h2>
              <span className="rounded-full bg-[#FFF8E9] px-3 py-1 text-xs font-bold text-[#78530E] ring-1 ring-[#F5C65D]">
                {event.event_date_bn}
              </span>
            </div>
            <p className="mt-2.5 text-sm leading-relaxed text-[#26352D]/90 sm:text-base">
              {settings.hero_subtitle_bn} —{" "}
              <strong>{event.organizer_bn}</strong>-এর উদ্যোগে{" "}
              <strong>{event.venue_bn}</strong>-এ আয়োজিত হচ্ছে দিনব্যাপী{" "}
              <strong>{event.title_bn}</strong>। শিশু, নারী, প্রবীণ ও সকল পরিবারের সদস্যদের নিয়ে আনন্দ, মিলনমেলা, খেলাধুলা, সাংস্কৃতিক অনুষ্ঠান এবং প্রীতিভোজের এক বর্ণাঢ্য আয়োজন।
            </p>
          </section>

          {/* 4: Natural Picnic Photo Gallery */}
          <section id="gallery" aria-labelledby="gallery-heading">
            <h2
              id="gallery-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              আনন্দ ভ্রমণের প্রাকৃতিক মুহূর্ত
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {settings.gallery_items.map((item, idx) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-[#286B50]/12 bg-white shadow-2xs"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-[#DFF0E3]">
                    <Image
                      src={
                        item.image_url ||
                        GALLERY_PHOTOS[idx % GALLERY_PHOTOS.length]
                      }
                      alt={item.title_bn}
                      width={640}
                      height={360}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-3.5">
                    <p className="text-sm font-bold text-[#286B50]">
                      {item.title_bn}
                    </p>
                    <p className="mt-0.5 text-xs text-[#286B50]/75">
                      {item.caption_bn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3 & 4: Venue Map, Directions & Natural Picnic Spot */}
          <section id="venue" aria-labelledby="venue-heading">
            <h2
              id="venue-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              ভেন্যু ও যাতায়াত নির্দেশনা
            </h2>
            <div className="rounded-2xl border border-[#286B50]/12 bg-white p-4 shadow-2xs sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-block rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
                    প্রাকৃতিক পিকনিক স্পট
                  </span>
                  <p className="mt-2 text-lg font-bold text-[#286B50]">
                    {event.venue_bn}
                  </p>
                  <p className="mt-0.5 text-sm text-[#286B50]/80">
                    সবুজবাগ নির্ধারিত পয়েন্ট থেকে সকাল ৭:৩০ মিনিটে পিকনিক বাসে যাত্রা শুরু হবে।
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 sm:shrink-0">
                  {event.venue_map_url && (
                    <a
                      href={event.venue_map_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-sm font-bold text-white transition-colors hover:bg-[#1E533E]"
                    >
                      <MapPin className="h-4 w-4 shrink-0 text-[#F5C65D]" />
                      <span>গুগল ম্যাপ</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}
                  {event.venue_facebook_url && (
                    <a
                      href={event.venue_facebook_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#286B50]/20 bg-[#FFF8E9] px-4 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]/60"
                    >
                      <span>ফেসবুক পেজ</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}
                </div>
              </div>

              {settings.hero_cover_url &&
                settings.hero_cover_url !== "/images/apon-bhubon/hero-cover.jpg" && (
                  <div className="mt-4 overflow-hidden rounded-xl border border-[#286B50]/12">
                    <Image
                      src={settings.hero_cover_url}
                      alt="আপন ভুবন পিকনিক স্পট কভার"
                      width={960}
                      height={360}
                      className="h-44 w-full object-cover sm:h-56"
                    />
                  </div>
                )}

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {VENUE_SHOWCASE.map((photo) => (
                  <div
                    key={photo.src}
                    className="overflow-hidden rounded-xl border border-[#286B50]/10 bg-[#FFF8E9]/60"
                  >
                    <Image
                      src={photo.src}
                      alt={photo.label}
                      width={480}
                      height={320}
                      className="h-28 w-full object-cover sm:h-32"
                    />
                    <p className="px-2 py-1.5 text-center text-[11px] font-semibold text-[#286B50]">
                      {photo.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 5: Notice Board */}
          <section id="notices" aria-labelledby="notices-heading">
            <h2
              id="notices-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              নোটিশ বোর্ড
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {settings.notices.map((notice) => (
                <article
                  key={notice.id}
                  className="rounded-2xl border border-[#286B50]/12 border-l-4 border-l-[#286B50] bg-white p-4 shadow-2xs"
                >
                  <span className="inline-block rounded-full bg-[#F5C65D]/35 px-2.5 py-0.5 text-xs font-bold text-[#1B4936]">
                    {notice.date_bn}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-[#286B50]">
                    {notice.title_bn}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#286B50]/85">
                    {notice.body_bn}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* 6: Dynamic Sports, Activities, Food Menu & Schedule */}
          <FoodActivitiesShowcase data={foodActivitiesData} />

          {/* 7: Ticket Fee Information */}
          <section id="fees" aria-labelledby="fees-heading">
            <h2
              id="fees-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              টিকিট ফি বিবরণী
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {fee_structures.map((tier, idx) => (
                <div
                  key={tier.code}
                  className="relative overflow-hidden rounded-2xl border border-[#286B50]/12 bg-white p-5 shadow-2xs"
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-1 ${
                      idx === 0
                        ? "bg-[#78A98B]"
                        : idx === 1
                          ? "bg-[#F5C65D]"
                          : "bg-[#286B50]"
                    }`}
                  />
                  <span className="inline-block rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
                    {tier.label_bn}
                  </span>
                  <p className="mt-3 text-3xl font-bold text-[#286B50]">
                    {formatBdt(tier.fee_amount, true)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#286B50]/80">
                    {tier.age_range_note_bn}
                  </p>
                </div>
              ))}
            </div>

            {!settings.age_boundaries_approved && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#F5C65D] bg-white p-3 text-xs text-[#286B50]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D99B16]" />
                <p>
                  <strong>বয়স সীমা নির্দেশনা:</strong> নিবন্ধনের সময় প্রদত্ত বয়স অনুযায়ী ফি নির্ধারিত হবে।
                </p>
              </div>
            )}
          </section>

          {/* 8: Dynamic Interactive Committee Showcase */}
          <CommitteeShowcase data={committeeData} />

          {/* 9: FAQ */}
          <section id="faq" aria-labelledby="faq-heading">
            <h2
              id="faq-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              সাধারণ জিজ্ঞাসা (FAQ)
            </h2>
            <FaqAccordion items={settings.faqs} />
          </section>

          {/* 10: Contact & Emergency Helpline */}
          <section id="helpline" aria-labelledby="helpline-heading">
            <h2
              id="helpline-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              যোগাযোগ ও জরুরি হেল্পলাইন
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {settings.helpline_contacts.map((contact) => (
                <div
                  key={`${contact.name_bn}-${contact.phone}`}
                  className="flex flex-col justify-between rounded-2xl border border-[#286B50]/12 bg-white p-4 shadow-2xs"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#286B50]/75">
                      {contact.role_bn}
                    </p>
                    <h3 className="mt-0.5 text-base font-bold text-[#286B50]">
                      {contact.name_bn}
                    </h3>
                  </div>
                  <a
                    href={`tel:${contact.phone.replace(/[^0-9+]/g, "")}`}
                    className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#DFF0E3]/70 px-3 text-sm font-bold text-[#286B50] transition-colors hover:bg-[#286B50] hover:text-white"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span className="font-mono">{contact.phone}</span>
                  </a>
                </div>
              ))}
            </div>
          </section>

          {/* 11: Sponsor Section */}
          <section id="sponsors" aria-labelledby="sponsors-heading">
            <h2
              id="sponsors-heading"
              className="mb-4 text-xl font-bold text-[#286B50] sm:text-2xl"
            >
              আয়োজক ও পৃষ্ঠপোষকবৃন্দ
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {settings.sponsors.map((sponsor, idx) => (
                <div
                  key={`${sponsor.tier_bn}-${idx}`}
                  className="rounded-2xl border border-[#286B50]/12 bg-white p-4 shadow-2xs"
                >
                  <p className="text-xs font-bold text-[#B27B12]">
                    {sponsor.tier_bn}
                  </p>
                  <p className="mt-1 text-base font-bold text-[#286B50]">
                    {sponsor.name_bn}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 12: Share & Bottom CTA */}
          <section className="rounded-2xl bg-[#286B50] p-5 text-white shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-[#F5C65D] sm:text-xl">
              পরিবার ও বন্ধুদের সাথে শেয়ার করুন
            </h2>
            <p className="mt-1 text-sm text-[#DFF0E3]">
              সবার সাথে আনন্দ ভ্রমণের তথ্য ও নিবন্ধন লিংক শেয়ার করুন।
            </p>
            <div className="mt-4">
              <ShareButtons
                eventTitle={event.title_bn}
                eventDate={event.event_date_bn}
                venue={event.venue_bn}
              />
            </div>
            <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/15 pt-4 sm:grid-cols-2">
              <Link
                href="/register"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#F5C65D] px-6 text-base font-bold text-[#1B4936] transition-colors hover:bg-[#F7D179]"
              >
                <span>অনলাইন নিবন্ধন ফর্ম খুলুন</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/my-ticket"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-base font-bold text-white transition-colors hover:bg-white/20"
              >
                <QrCode className="h-4 w-4 text-[#F5C65D]" />
                <span>টিকিট যাচাই করুন</span>
              </Link>
            </div>
          </section>

          {/* Dual Organizer Signature Above Footer */}
          <DualSignature variant="banner" />
        </div>
      </main>

      <SiteFooter
        logoSrc={logoSrc}
        organizerName={event.organizer_bn}
        eventTitle={event.title_bn}
        eventDate={event.event_date_bn}
        venue={event.venue_bn}
      />
    </div>
  );
}
