import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CalendarDays,
  Camera,
  ExternalLink,
  HelpCircle,
  Leaf,
  MapPin,
  Navigation,
  Phone,
  Sparkles,
  Sun,
  Ticket,
  Users,
} from "lucide-react";
import { CommitteeShowcase } from "@/components/CommitteeShowcase";
import { CountdownTimer } from "@/components/CountdownTimer";
import { FaqAccordion } from "@/components/FaqAccordion";
import { FoodActivitiesShowcase } from "@/components/FoodActivitiesShowcase";
import { OrganizerLogo } from "@/components/OrganizerLogo";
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
        {/* 1, 2, 3, 4, 16: Minimal Nature Hero with Bus Illustration (1st Viewport) & Venue Strip */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#FFF8E9] via-[#FFF8E9] to-[#DFF0E3]/70 pb-14 pt-4 sm:pb-20 sm:pt-10">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#DFF0E3] blur-3xl" />
          <div className="pointer-events-none absolute -left-16 top-20 h-56 w-56 rounded-full bg-[#F5C65D]/25 blur-3xl" />

          <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-10">
              {/* Left Column: Text, Inspirational Quote, Date/Venue, Countdown, CTAs */}
              <div className="order-2 flex flex-col items-center text-center lg:order-1 lg:col-span-7 lg:items-start lg:text-left">
                <div className="inline-flex items-center gap-2.5 rounded-full border border-[#286B50]/15 bg-white px-3.5 py-1.5 shadow-sm">
                  <OrganizerLogo src={logoSrc} size={32} className="p-0" />
                  <span className="text-xs font-bold text-[#286B50] sm:text-sm">
                    {event.organizer_bn}
                  </span>
                </div>

                <div className="mt-4 w-full rounded-3xl border-2 border-[#F5C65D] bg-gradient-to-br from-[#286B50] via-[#215942] to-[#194533] px-4 py-4 text-white shadow-xl shadow-[#286B50]/25 sm:px-6 sm:py-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5C65D] px-3 py-0.5 text-xs font-bold text-[#1B4936]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>বার্ষিক পারিবারিক আনন্দ উৎসব</span>
                  </span>
                  <h1 className="mt-2.5 text-3xl font-bold leading-snug tracking-tight text-white sm:text-5xl">
                    {event.title_bn === "সার্বজনীন আনন্দ ভ্রমণ ২০২৭" ? (
                      <>
                        সার্বজনীন{" "}
                        <span className="text-[#F5C65D] underline decoration-[#F5C65D]/70 decoration-4 underline-offset-8">
                          আনন্দ ভ্রমণ
                        </span>{" "}
                        <span className="inline-block rounded-2xl bg-[#F5C65D] px-3 py-0.5 text-[#1B4936] shadow-sm">
                          ২০২৭
                        </span>
                      </>
                    ) : (
                      event.title_bn
                    )}
                  </h1>
                </div>

                {/* Bold Bengali Inspirational Quote */}
                <div className="mt-3 rounded-2xl border border-[#286B50]/15 bg-[#DFF0E3]/75 px-4 py-3 text-[#1B4936] shadow-sm">
                  <p className="text-base font-bold leading-snug sm:text-lg">
                    প্রকৃতির মাঝে, আনন্দের সাথে!
                  </p>
                  <p className="mt-0.5 text-sm font-bold leading-relaxed text-[#286B50] sm:text-base">
                    পরিবার, বন্ধু আর প্রিয়জনদের সঙ্গে কাটুক আনন্দময় একটি দিন।
                  </p>
                </div>

                {/* Date (Sunshine Yellow) & Venue (Soft Mint/White) */}
                <div className="mt-4 flex w-full flex-col gap-2 sm:flex-row lg:justify-start">
                  <div className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-[#F5C65D] px-4 py-2 text-sm font-bold text-[#1B4936] shadow-sm">
                    <CalendarDays className="h-4 w-4 shrink-0 text-[#286B50]" />
                    <span>{event.event_date_bn}</span>
                  </div>
                  <div className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[#286B50]/20 bg-white px-4 py-2 text-sm font-semibold text-[#286B50] shadow-sm">
                    <MapPin className="h-4 w-4 shrink-0 text-[#286B50]" />
                    <span>{event.venue_bn}</span>
                  </div>
                </div>

                {/* Countdown */}
                <div className="mt-5 w-full max-w-md">
                  <p className="mb-2 flex items-center justify-center gap-1.5 text-xs font-bold text-[#286B50] lg:justify-start">
                    <Sun className="h-3.5 w-3.5 text-[#D99B16]" />
                    <span>আনন্দ ভ্রমণের বাকি</span>
                  </p>
                  <CountdownTimer targetIsoDate="2027-02-05T06:30:00+06:00" />
                </div>

                {/* Prominent Registration & My Ticket Buttons */}
                <div className="mt-6 flex w-full max-w-md flex-col gap-3 sm:flex-row">
                  <Link
                    href="/register"
                    className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-6 text-base font-bold text-white shadow-md shadow-[#286B50]/20 transition-colors hover:bg-[#1E533E]"
                  >
                    <span>এখনই নিবন্ধন করুন</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[#F5C65D]" />
                  </Link>
                  <Link
                    href="/my-ticket"
                    className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border-2 border-[#286B50]/25 bg-white px-5 text-base font-bold text-[#286B50] shadow-sm transition-colors hover:bg-[#DFF0E3]"
                  >
                    <Ticket className="h-4 w-4 shrink-0" />
                    <span>আমার টিকিট দেখুন</span>
                  </Link>
                </div>
              </div>

              {/* Right Column: Featured SSDuP Picnic Bus Illustration (1st Viewport) + Live Venue Strip */}
              <div className="order-1 lg:order-2 lg:col-span-5">
                <div className="relative overflow-hidden rounded-3xl border-4 border-white bg-gradient-to-b from-[#DFF0E3]/70 via-[#FFF8E9] to-white shadow-xl shadow-[#286B50]/10">
                  <div className="flex items-center justify-between gap-2 border-b border-[#286B50]/10 bg-white/90 px-4 py-2.5 text-xs font-bold text-[#286B50]">
                    <span className="inline-flex items-center gap-1.5">
                      <Leaf className="h-4 w-4 text-[#286B50]" />
                      <span>আনন্দ যাত্রা শুরু সকাল ৭:৩০</span>
                    </span>
                    <span className="rounded-full bg-[#F5C65D]/45 px-2.5 py-0.5 text-[11px] font-bold text-[#1B4936]">
                      SSDuP পিকনিক ২০২৭
                    </span>
                  </div>

                  <div className="px-3 py-2 sm:p-4">
                    <Image
                      src="/images/illustrations/picnic-bus-2027.png"
                      alt="SSDuP সার্বজনীন আনন্দ ভ্রমণ ২০২৭ পিকনিক বাস"
                      width={800}
                      height={800}
                      priority
                      className="mx-auto h-44 w-full object-contain sm:h-64 lg:h-[310px]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#286B50]/10 bg-white/95 px-3.5 py-2.5 text-xs font-semibold text-[#286B50]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Image
                        src={settings.hero_cover_url || "/images/apon-bhubon/hero-cover.jpg"}
                        alt="আপন ভুবন পিকনিক স্পট"
                        width={96}
                        height={64}
                        className="h-10 w-14 shrink-0 rounded-lg border border-[#78A98B]/40 object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#286B50]">
                          আপন ভুবন, পুবাইল, গাজীপুর
                        </p>
                        <p className="truncate text-[11px] text-[#286B50]/75">
                          প্রকৃতি ও পারিবারিক মিলনমেলা
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#DFF0E3] px-2.5 py-1 text-[11px] font-bold text-[#286B50]">
                      দিনব্যাপী উৎসব
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-5xl space-y-10 px-4 pb-12 sm:px-6">
          {/* 6: Live Registration Counter Card */}
          <section
            aria-labelledby="counter-heading"
            className="relative z-10 -mt-7 sm:-mt-9"
          >
            <div className="rounded-3xl border border-[#286B50]/15 bg-white p-4 shadow-md shadow-[#286B50]/5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="counter-heading"
                  className="flex items-center gap-2 text-lg font-bold text-[#286B50]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                    <Users className="h-5 w-5" />
                  </span>
                  <span>লাইভ নিবন্ধন পরিসংখ্যান</span>
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                  <span className="h-2 w-2 rounded-full bg-[#286B50]" />
                  নিবন্ধন চলমান
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="rounded-2xl bg-[#DFF0E3]/65 p-3 text-center">
                  <p className="text-2xl font-bold text-[#286B50] sm:text-3xl">
                    {toBengaliDigits(stats.total_families)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#286B50]/85 sm:text-sm">
                    নিবন্ধিত পরিবার
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFF8E9] p-3 text-center ring-1 ring-[#F5C65D]/60">
                  <p className="text-2xl font-bold text-[#B27B12] sm:text-3xl">
                    {toBengaliDigits(stats.total_participants)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#78530E] sm:text-sm">
                    মোট অংশগ্রহণকারী
                  </p>
                </div>
                <div className="rounded-2xl bg-[#DFF0E3]/45 p-3 text-center ring-1 ring-[#286B50]/15">
                  <p className="text-2xl font-bold text-[#286B50] sm:text-3xl">
                    {toBengaliDigits(stats.remaining_online_serials)}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-[#286B50]/85 sm:text-sm">
                    অনলাইন আসন বাকি
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-[#286B50]/80">
                অনলাইন ও ডিজিটাল বুথের জন্য প্রথম ৪০০টি সিরিয়াল (০০১–৪০০) বরাদ্দ রয়েছে। প্রত্যাশিত মোট অংশগ্রহণকারী{" "}
                {toBengaliDigits(event.expected_min)}–
                {toBengaliDigits(event.expected_max)} জন।
              </p>
            </div>
          </section>

          {/* 8: Natural Picnic Photo Gallery */}
          <section id="gallery" aria-labelledby="gallery-heading">
            <h2
              id="gallery-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                <Camera className="h-5 w-5" />
              </span>
              <span>আনন্দ ভ্রমণের প্রাকৃতিক মুহূর্ত</span>
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {settings.gallery_items.map((item, idx) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-3xl border border-[#286B50]/15 bg-white shadow-sm transition-transform hover:-translate-y-0.5"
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
                  <div className="p-4">
                    <p className="text-sm font-bold text-[#286B50]">
                      {item.title_bn}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#286B50]/75">
                      {item.caption_bn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 10: Venue Map, Directions & Natural Picnic Spot */}
          <section id="venue" aria-labelledby="venue-heading">
            <h2
              id="venue-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                <Navigation className="h-5 w-5" />
              </span>
              <span>ভেন্যু ও যাতায়াত নির্দেশনা</span>
            </h2>
            <div className="rounded-3xl border border-[#286B50]/15 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="inline-block rounded-full bg-[#DFF0E3] px-3 py-0.5 text-xs font-bold text-[#286B50]">
                    প্রাকৃতিক পিকনিক স্পট
                  </span>
                  <p className="mt-2 text-lg font-bold text-[#286B50]">
                    {event.venue_bn}
                  </p>
                  <p className="mt-1 text-sm text-[#286B50]/80">
                    সবুজবাগ নির্ধারিত পয়েন্ট থেকে সকাল ৭:৩০ মিনিটে পিকনিক বাসে যাত্রা শুরু হবে।
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 sm:shrink-0 sm:flex-row">
                  {event.venue_map_url && (
                    <a
                      href={event.venue_map_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#286B50] px-4 text-sm font-bold text-white transition-colors hover:bg-[#1E533E]"
                    >
                      <MapPin className="h-4 w-4 shrink-0 text-[#F5C65D]" />
                      <span>গুগল ম্যাপ দেখুন</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}
                  {event.venue_facebook_url && (
                    <a
                      href={event.venue_facebook_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#286B50]/20 bg-[#DFF0E3]/60 px-4 text-sm font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                    >
                      <span>ভেন্যু ফেসবুক</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  )}
                </div>
              </div>

              {/* Real Apon Bhubon Venue Photo Strip */}
              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {VENUE_SHOWCASE.map((photo) => (
                  <div
                    key={photo.src}
                    className="overflow-hidden rounded-2xl border border-[#286B50]/15 bg-[#FFF8E9]"
                  >
                    <Image
                      src={photo.src}
                      alt={photo.label}
                      width={480}
                      height={320}
                      className="h-28 w-full object-cover sm:h-32"
                    />
                    <p className="px-2.5 py-1.5 text-center text-[11px] font-bold text-[#286B50]">
                      {photo.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 11: Notice Board */}
          <section id="notices" aria-labelledby="notices-heading">
            <h2
              id="notices-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                <Bell className="h-5 w-5" />
              </span>
              <span>নোটিশ বোর্ড</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {settings.notices.map((notice) => (
                <article
                  key={notice.id}
                  className="rounded-3xl border border-[#286B50]/15 border-l-4 border-l-[#286B50] bg-white p-4 shadow-sm"
                >
                  <span className="inline-block rounded-full bg-[#F5C65D]/40 px-2.5 py-0.5 text-xs font-bold text-[#1B4936]">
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

          {/* 7 & 9: Dynamic Food Menu, Sports & Games, Entertainment & Event Schedule */}
          <FoodActivitiesShowcase data={foodActivitiesData} />

          {/* 5: Ticket Fee Information */}
          <section id="fees" aria-labelledby="fees-heading">
            <h2
              id="fees-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C65D]/40 text-[#286B50]">
                <Ticket className="h-5 w-5" />
              </span>
              <span>টিকিট ফি বিবরণী</span>
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {fee_structures.map((tier, idx) => (
                <div
                  key={tier.code}
                  className="relative overflow-hidden rounded-3xl border border-[#286B50]/15 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-1.5 ${
                      idx === 0
                        ? "bg-[#DFF0E3]"
                        : idx === 1
                          ? "bg-[#F5C65D]"
                          : "bg-[#286B50]"
                    }`}
                  />
                  <span className="inline-block rounded-full bg-[#DFF0E3] px-3 py-1 text-xs font-bold text-[#286B50]">
                    {tier.label_bn}
                  </span>
                  <p className="mt-3 text-3xl font-bold text-[#286B50]">
                    {formatBdt(tier.fee_amount, true)}
                  </p>
                  <p className="mt-1.5 text-xs font-medium text-[#286B50]/80">
                    {tier.age_range_note_bn}
                  </p>
                </div>
              ))}
            </div>

            {!settings.age_boundaries_approved && (
              <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-[#F5C65D] bg-white p-3.5 text-xs text-[#286B50]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D99B16]" />
                <p>
                  <strong>বয়স সীমা নির্দেশনা:</strong> নিবন্ধনের সময় প্রদত্ত বয়স অনুযায়ী ফি নির্ধারিত হবে।
                </p>
              </div>
            )}
          </section>

          {/* 12: Dynamic Interactive Committee Showcase */}
          <CommitteeShowcase data={committeeData} />

          {/* 12b: FAQ */}
          <section id="faq" aria-labelledby="faq-heading">
            <h2
              id="faq-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5C65D]/40 text-[#286B50]">
                <HelpCircle className="h-5 w-5" />
              </span>
              <span>সাধারণ জিজ্ঞাসা (FAQ)</span>
            </h2>
            <FaqAccordion items={settings.faqs} />
          </section>

          {/* 13: Contact & Emergency Helpline */}
          <section id="helpline" aria-labelledby="helpline-heading">
            <h2
              id="helpline-heading"
              className="mb-4 flex items-center gap-2 text-xl font-bold text-[#286B50]"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                <Phone className="h-5 w-5" />
              </span>
              <span>যোগাযোগ ও জরুরি হেল্পলাইন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {settings.helpline_contacts.map((contact) => (
                <div
                  key={`${contact.name_bn}-${contact.phone}`}
                  className="flex flex-col justify-between rounded-3xl border border-[#286B50]/15 bg-white p-4 shadow-sm"
                >
                  <div>
                    <p className="text-xs font-bold text-[#286B50]/75">
                      {contact.role_bn}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-[#286B50]">
                      {contact.name_bn}
                    </h3>
                  </div>
                  <a
                    href={`tel:${contact.phone.replace(/[^0-9+]/g, "")}`}
                    className="mt-3 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#286B50]/20 bg-[#DFF0E3]/65 px-3 text-sm font-bold text-[#286B50] transition-colors hover:bg-[#286B50] hover:text-white"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span className="font-mono">{contact.phone}</span>
                  </a>
                </div>
              ))}
            </div>
          </section>

          {/* 14: Sponsor Section */}
          <section id="sponsors" aria-labelledby="sponsors-heading">
            <h2
              id="sponsors-heading"
              className="mb-4 text-xl font-bold text-[#286B50]"
            >
              আয়োজক ও পৃষ্ঠপোষকবৃন্দ
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {settings.sponsors.map((sponsor, idx) => (
                <div
                  key={`${sponsor.tier_bn}-${idx}`}
                  className="rounded-3xl border border-[#286B50]/15 bg-white p-4 shadow-sm"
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

          {/* 15: WhatsApp / Facebook Sharing & Bottom CTA */}
          <section className="relative overflow-hidden rounded-3xl bg-[#286B50] p-5 text-white shadow-lg sm:p-7">
            <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#F5C65D]/15 blur-2xl" />
            <div className="relative">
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

              <div className="mt-5 border-t border-white/15 pt-4">
                <Link
                  href="/register"
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F5C65D] px-6 text-base font-bold text-[#1B4936] shadow-md transition-colors hover:bg-[#F7D179]"
                >
                  <span>অনলাইন নিবন্ধন ফর্ম খুলুন</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </section>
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
