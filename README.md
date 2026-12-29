# সার্বজনীন আনন্দ ভ্রমণ ২০২৭ — SSDuP Picnic Management Platform

**সবুজবাগ সার্বজনীন দুর্গাপূজা উদযাপন পরিষদ** কর্তৃক আয়োজিত **"সার্বজনীন আনন্দ ভ্রমণ ২০২৭"** (তারিখ: ৫ ফেব্রুয়ারি ২০২৭, ভেন্যু: আপন ভুবন, খিলগাঁও, পুবাইল, গাজীপুর)-এর পূর্ণাঙ্গ ডিজিটাল নিবন্ধন, একীভূত ৫০০-টিকিট ইনভেন্টরি (`SSDUP-0001` – `SSDUP-0500`), পেমেন্ট, A4 QR স্টিকার প্রিন্ট, বাস ও পরিবহন, অফলাইন-ফার্স্ট PWA চেক-ইন এবং র‍্যাফল ড্র ম্যানেজমেন্ট সিস্টেম।

---

## ১. প্রযুক্তি ও আর্কিটেকচার

- **ফ্রন্টএন্ড ও সার্ভার:** Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 3.4, Zod
- **ডাটাবেজ ও অথ:** Supabase PostgreSQL (RLS + `SECURITY DEFINER` RPCs) + Supabase Storage (এবং লোকাল ডেভেলপমেন্টের জন্য `.data/mock-db.json` লোকাল মক মোড)
- **টিকিট ইনভেন্টরি ও QR:**
  - একক কেন্দ্রীয় ৫০০ টিকিট পুল (`SSDUP-0001` থেকে `SSDUP-0500`) — অনলাইন, ডিজিটাল বুথ, ওয়াক-ইন ও প্রি-প্রিন্টেড অফলাইন সব চ্যানেলের জন্য অভিন্ন।
  - ১৫ মিনিটের (কনফিগারযোগ্য) রিজার্ভেশন মেয়াদ + স্বয়ংক্রিয় এক্সপায়ারি রিলিজ (`AVAILABLE -> RESERVED -> SOLD / CANCELLED`)।
  - HMAC-SHA256 অপরিবর্তনীয় QR আইডেন্টিটি (`qr_tokens` হ্যাশ ও `ticket_inventory.qr_token_hash`), মোবাইল PDF (`Ticket-SSDUP-XXXX.pdf`) এবং **২৪ স্টিকার/পেজ A4 QR স্টিকার শিট**।
- **PWA অফলাইন চেক-ইন:** Service Worker (`public/sw.js`) + IndexedDB (`ssdup_checkin_pwa_v1`), জিরো-PII ও জিরো-আর্থিক তথ্য স্বেচ্ছাসেবক ডিভাইসে ক্যাশ।
- **র‍্যাফল ড্র ইঞ্জিন:** `crypto.randomInt` CSPRNG Fisher–Yates শাফল + SHA-256 পুল হ্যাশ অডিট, ৩টি ড্র মোড, পুনঃড্র ও WhatsApp ঘোষণা।

---

## ২. লোকাল ডেভেলপমেন্ট সেটআপ

1. ডিপেন্ডেন্সি ইনস্টল করুন:
   ```bash
   npm install
   ```
2. `.env.local` কনফিগার করুন (লোকাল মক মোডের জন্য `USE_LOCAL_MOCK=true` আগে থেকেই সক্রিয়):
   ```env
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   USE_LOCAL_MOCK=true
   ADMIN_SESSION_SECRET=your-long-random-secret
   TICKET_QR_HMAC_SECRET=your-qr-hmac-secret
   ```
3. ডেভ সার্ভার বা প্রোডাকশন বিল্ড চালান:
   ```bash
   npm run dev
   # অথবা প্রোডাকশন বিল্ড যাচাই:
   npm run lint
   npm run build
   npm start
   ```

---

## ৩. লাইভ Supabase PostgreSQL ও Vercel ডিপ্লয়মেন্ট গাইড

1. **Supabase প্রোজেক্ট তৈরি ও SQL মাইগ্রেশন রান করুন (সঠিক ক্রম):**
   Supabase SQL Editor অথবা CLI দিয়ে প্রথমে `001`, তারপর `supabase/seed.sql`, এবং এরপর `002` থেকে `020` পর্যন্ত ফাইলগুলো পরপর রান করুন:
   - `001_phase1_foundation.sql`
   - **`supabase/seed.sql`** *(অবশ্যই `004`–`020`-এর আগে রান করতে হবে, যাতে `events` রো ও ফি-স্ট্রাকচার তৈরি হয়)*
   - `002_phase2_admin_finance.sql`
   - `003_phase3_tickets_qr_print.sql`
   - `004_committee_showcase.sql`
   - `005_food_sports_activities_schedule.sql`
   - `006_digital_ticket_qr_enhancements.sql`
   - `007_buildings_family_search_and_adult_musical_chair.sql`
   - `008_phase4_transport_checkin_food_redemption.sql`
   - `009_committee_level4_sarbik_dik_nirdeshona.sql`
   - `010_participant_profile_photos.sql`
   - `011_committee_level5_patrons_and_uniform_levels.sql`
   - `012_unified_500_ticket_inventory.sql`
   - `013_phase_b_atomic_reservation_rpcs.sql`
   - `014_phase_c_security_and_supabase_parity.sql`
   - `015_phase_d_qr_stickers.sql`
   - `016_phase_e_raffle_draw.sql`
   - `017_committee_member_phone.sql`
   - `018_supabase_repair_and_extensions_path.sql`
   - `019_committee_level4_upadeshta_mandali.sql`
   - `020_rbac_roles_and_granular_permissions.sql`
   - `021_phase1_payment_ticket_integration.sql`
   - `022_phase2_cash_collection_handover.sql`
   - `023_phase3_donations_sponsorships_expenses_income_settings.sql`
   - `024_phase5_rls_audit_rbac_hardening.sql`

2. **অ্যাডমিন / কমিটি / হিসাব / টিকেট অ্যাসিস্ট্যান্ট / স্বেচ্ছাসেবক ইউজার তৈরি:**
   Supabase Authentication-এ ইউজার তৈরি করে `public.users` টেবিলে সংশ্লিষ্ট `role_code` (`SUPER_ADMIN`, `COMMITTEE`, `HISHAB`, `TICKET_ASSISTANT`, `VOLUNTEER`) যুক্ত করুন, অথবা সুপার অ্যাডমিন হিসেবে `/admin/roles` থেকে সরাসরি ইউজার ও পারমিশন তৈরি/কনফিগার করুন।

3. **এনভায়রনমেন্ট ভ্যারিয়েবল (`USE_LOCAL_MOCK=false`):**
   Vercel / প্রোডাকশন পরিবেশে নিচের ভ্যারিয়েবলগুলো সেট করুন:
   - `NEXT_PUBLIC_SITE_URL` (যেমন `https://picnic.ssdup.org`)
   - `USE_LOCAL_MOCK=false`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` *(গোপন রাখুন; কেবল সার্ভারে ব্যবহৃত)*
   - `ADMIN_SESSION_SECRET` *(নিরাপদ ৬৪+ হেক্স স্ট্রিং)*
   - `TICKET_QR_HMAC_SECRET` *(নিরাপদ ৬৪+ হেক্স স্ট্রিং — ডিপ্লয়ের পর পরিবর্তন করলে পূর্বের আন-অ্যাসাইনড QR-এর সাথে মিলবে না)*

---

## ৪. ব্যাকআপ, রিকনসিলিয়েশন ও রোলব্যাক রানবুক

### লোকাল মক ডাটাবেজ ব্যাকআপ ও ৫০০-টিকিট রিকনসিলিয়েশন
```bash
# স্বয়ংক্রিয় ব্যাকআপ (.data/backups/) তৈরি ও ৫০০ টিকিট যাচাই:
node scripts/backup-and-reconcile.mjs

# কোনো ব্যাকআপ থেকে হুবহু রোলব্যাক:
node scripts/backup-and-reconcile.mjs --rollback .data/backups/pre-500-migration-<timestamp>.json
```

### প্রোডাকশন PostgreSQL (Supabase) ব্যাকআপ ও রিস্টোর
```bash
# মাইগ্রেশনের পূর্বে পূর্ণ SQL ডাম্প ব্যাকআপ:
pg_dump "$SUPABASE_DB_URL" --format=custom --file=backup_ssdup_$(date +%F).dump

# জরুরি রিস্টোর:
pg_restore --clean --if-exists --dbname="$SUPABASE_DB_URL" backup_ssdup_YYYY-MM-DD.dump
```

---

## ৫. প্রিন্ট ও ইভেন্ট-ডে পরিচালনা চেকলিস্ট

1. **A4 QR স্টিকার শিট (`/admin/print?mode=qr-stickers`):** প্রতি A4 পাতায় ২৪টি স্টিকার (`৩×৮`), প্রিন্ট ডায়ালগে মার্জিন `Default/Minimum` ও `Background graphics` চালু রাখুন।
2. **পূর্ণাঙ্গ ৩-টিকিট বাল্ক প্রিন্ট (`/admin/print`):** QR স্টিকার থেকে আলাদা ট্যাবে প্রতি A4 পাতায় ৩টি পূর্ণাঙ্গ টিকিট।
3. **অফলাইন চেক-ইন (`/admin/checkin`):** ইভেন্টের সকালে স্বেচ্ছাসেবকদের ডিভাইসে একবার **সিঙ্ক / বুটস্ট্র্যাপ** করে নিলে ইন্টারনেট ছাড়াই QR স্ক্যান, গেট উপস্থিতি ও খাবার কুপন রেডেম্পশন চলবে।
4. **র‍্যাফল ড্র (`/admin/raffle`):** যোগ্য পুল লক করুন (SHA-256 হ্যাশ সংরক্ষিত হবে) -> স্টেজ মোডে ড্র চালান -> অনুপস্থিত থাকলে কারণসহ `পুনঃড্র (Redraw)` ও WhatsApp ঘোষণা শেয়ার করুন।
