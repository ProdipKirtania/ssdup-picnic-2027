/**
 * Idempotent Demo Dataset Seeder for SSDuP Picnic Management ("সার্বজনীন আনন্দ ভ্রমণ ২০২৭")
 * Seeds realistic families across Online, Walk-in, and Paper Book channels,
 * participant photos (Approved + Pending moderation), payments, donations,
 * expenses, cash handovers, transport buses, seat allocations, and check-ins.
 */

import zlib from "zlib";
import fs from "fs";
import path from "path";

const BASE_URL = process.env.SEED_BASE_URL || "http://localhost:3009";
const PUBLIC_BASE = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

const ADMIN_CREDS = {
  email: process.env.ADMIN_LOGIN_EMAIL || "admin@ssdup.local",
  password: process.env.ADMIN_LOGIN_PASSWORD || "SsdupAdmin@2027",
};
const COMMITTEE_CREDS = {
  email: process.env.COMMITTEE_LOGIN_EMAIL || "committee@ssdup.local",
  password: process.env.COMMITTEE_LOGIN_PASSWORD || "SsdupCommittee@2027",
};

/** Generate a crisp solid/ringed RGBA PNG buffer using pure Node zlib (no deps) */
function createPortraitPngBuffer(r, g, b) {
  const width = 160;
  const height = 160;
  const raw = Buffer.alloc(height * (1 + width * 4));
  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Draw a warm portrait silhouette inside colored background
      const headDist = Math.sqrt((x - cx) ** 2 + (y - 58) ** 2);
      const bodyDist = Math.sqrt((x - cx) ** 2 + (y - 142) ** 2);
      const isSilhouette = headDist < 26 || (bodyDist < 54 && y > 88);
      if (isSilhouette) {
        raw[idx] = 255;
        raw[idx + 1] = 248;
        raw[idx + 2] = 233;
        raw[idx + 3] = 255;
      } else if (dist > 70) {
        raw[idx] = 245;
        raw[idx + 1] = 198;
        raw[idx + 2] = 93;
        raw[idx + 3] = 255;
      } else {
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
        raw[idx + 3] = 255;
      }
    }
  }

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function loginCookie(creds) {
  const res = await fetch(`${BASE_URL}/api/v1/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(creds),
  });
  if (!res.ok) {
    throw new Error(`Login failed for ${creds.email}: ${res.status}`);
  }
  const setCookie = res.headers.get("set-cookie") || "";
  const cookiePair = setCookie.split(";")[0];
  if (!cookiePair) throw new Error(`Missing session cookie for ${creds.email}`);
  return cookiePair;
}

async function apiJson(url, options = {}, cookie = "") {
  const headers = { ...(options.headers || {}) };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE_URL}${url}`, { ...options, headers });
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, body: json };
}

async function uploadDraftPhoto(pngBuffer, filename, clientReqId) {
  const fd = new FormData();
  fd.set("mode", "draft");
  fd.set("client_request_id", clientReqId);
  fd.set("file", new Blob([pngBuffer], { type: "image/png" }), filename);
  const res = await fetch(`${BASE_URL}/api/v1/participants/photo`, {
    method: "POST",
    body: fd,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Photo upload failed: ${JSON.stringify(json)}`);
  return json.photo_url;
}

async function main() {
  const adminCookie = await loginCookie(ADMIN_CREDS);
  const committeeCookie = await loginCookie(COMMITTEE_CREDS);

  // Check if demo data already exists
  const existingRegs = await apiJson("/api/v1/admin/registrations", {}, adminCookie);
  const alreadySeeded = (existingRegs.body.registrations || []).some(
    (r) => r.primary_phone === "01711000001"
  );
  if (alreadySeeded) {
    console.log("Demo users & dataset already exist! Skipping duplicate creation.");
    const demoA = existingRegs.body.registrations.find(
      (r) => r.primary_phone === "01711000001"
    );
    const demoB = existingRegs.body.registrations.find(
      (r) => r.primary_phone === "01711000002"
    );
    const demoC = existingRegs.body.registrations.find(
      (r) => r.primary_phone === "01711000003"
    );
    const demoD = existingRegs.body.registrations.find(
      (r) => r.primary_phone === "01711000004"
    );
    console.log(
      JSON.stringify(
        {
          status: "ALREADY_SEEDED",
          familyA: demoA?.tracking_code,
          familyB: demoB?.tracking_code,
          familyC: demoC?.tracking_code,
          familyD: demoD?.tracking_code,
        },
        null,
        2
      )
    );
    return;
  }

  // Load event tiers & buildings
  const evRes = await apiJson("/api/v1/events/current");
  const bldRes = await apiJson("/api/v1/buildings");
  const tiers = evRes.body.fee_structures || [];
  const buildings = bldRes.body.buildings || [];

  const under3Tier = tiers.find((t) => Number(t.fee_amount) === 0) || tiers[0];
  const child48Tier =
    tiers.find((t) => Number(t.fee_amount) > 0 && Number(t.fee_amount) < 1000) ||
    tiers[1] ||
    tiers[0];
  const adultTier =
    tiers.find((t) => Number(t.fee_amount) >= 1000) ||
    tiers[tiers.length - 1];

  const bldShanti = buildings.find((b) => b.name_bn.includes("শান্তি")) || buildings[0];
  const bldGreen = buildings.find((b) => b.name_bn.includes("গ্রীন")) || buildings[1] || buildings[0];
  const bldMatri = buildings.find((b) => b.name_bn.includes("মাতৃ")) || buildings[2] || buildings[0];
  const bldOther = buildings.find((b) => b.is_other) || buildings[buildings.length - 1];

  // Upload two realistic portrait PNGs
  const greenPortrait = createPortraitPngBuffer(40, 107, 80); // Forest green backdrop
  const bluePortrait = createPortraitPngBuffer(30, 58, 138); // Deep blue backdrop
  const approvedPhotoUrl = await uploadDraftPhoto(
    greenPortrait,
    "demo-sumit.png",
    "demo-seed-photo-a-001"
  );
  const pendingPhotoUrl = await uploadDraftPhoto(
    bluePortrait,
    "demo-mahmud.png",
    "demo-seed-photo-b-001"
  );

  // 1. Demo Family A: Online Self, PAID & CONFIRMED, 4 members, Approved Photo
  const famAFee =
    Number(adultTier.fee_amount) * 2 +
    Number(child48Tier.fee_amount) +
    Number(under3Tier.fee_amount);

  const famARes = await apiJson("/api/v1/registrations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_request_id: `demo-family-a-${Date.now()}`,
      event_slug: "ananda-bhromon-2027",
      allow_duplicate_phone: true,
      building_id: bldShanti?.id || null,
      members: [
        {
          name: "সুমিত চক্রবর্তী (ডেমো)",
          age: 34,
          age_category_code: adultTier.code,
          food_preference: "আমিষ",
          phone: "01711000001",
          address: "শান্তিনিকেতন, সবুজবাগ, ঢাকা",
          tshirt_size: "L",
          photo_url: approvedPhotoUrl,
        },
        {
          name: "অনন্যা চক্রবর্তী (ডেমো)",
          age: 29,
          age_category_code: adultTier.code,
          food_preference: "নিরামিষ",
          phone: "01711000001",
          address: "শান্তিনিকেতন, সবুজবাগ, ঢাকা",
          tshirt_size: "M",
          special_needs: "শিশুসহ পরিবারের আসন",
        },
        {
          name: "আরিয়ান চক্রবর্তী (ডেমো)",
          age: 6,
          age_category_code: child48Tier.code,
          food_preference: "আমিষ",
          phone: "01711000001",
          address: "শান্তিনিকেতন, সবুজবাগ, ঢাকা",
          tshirt_size: "S",
        },
        {
          name: "তূর্য চক্রবর্তী (ডেমো)",
          age: 2,
          age_category_code: under3Tier.code,
          food_preference: "নিরামিষ",
          phone: "01711000001",
          address: "শান্তিনিকেতন, সবুজবাগ, ঢাকা",
          tshirt_size: "NONE",
        },
      ],
      payment: {
        method: "BKASH_PRA",
        amount: famAFee,
        sender_phone: "01711000001",
        trx_id: "DEMO8PAID01",
      },
    }),
  });
  if (!famARes.ok) throw new Error(`Demo A failed: ${JSON.stringify(famARes)}`);

  // Verify Family A payment, confirm registration, and approve Family A lead photo
  const regsAfterA = await apiJson("/api/v1/admin/registrations?q=01711000001", {}, adminCookie);
  const famAReg = regsAfterA.body.registrations?.[0];
  if (famAReg?.payments?.[0]?.id) {
    await apiJson(
      `/api/v1/admin/payments/${famAReg.payments[0].id}/verify`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "VERIFIED", reason: "ডেমো যাচাইকৃত পেমেন্ট" }),
      },
      adminCookie
    );
  }
  await apiJson(
    `/api/v1/admin/registrations/${famARes.body.registration_id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CONFIRMED" }),
    },
    adminCookie
  );
  await apiJson(
    `/api/v1/admin/participants/${famARes.body.participants[0].id}/photo`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "APPROVE" }),
    },
    adminCookie
  );

  // 2. Demo Family B: Online Self, PENDING_VERIFICATION bKash + PENDING Photo Moderation
  const famBFee = Number(adultTier.fee_amount) * 2;
  const famBRes = await apiJson("/api/v1/registrations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_request_id: `demo-family-b-${Date.now()}`,
      event_slug: "ananda-bhromon-2027",
      allow_duplicate_phone: true,
      building_id: bldGreen?.id || null,
      members: [
        {
          name: "মাহমুদুল হাসান (ডেমো)",
          age: 40,
          age_category_code: adultTier.code,
          food_preference: "আমিষ",
          phone: "01711000002",
          address: "গ্রীন হাউস, সবুজবাগ, ঢাকা",
          tshirt_size: "XL",
          photo_url: pendingPhotoUrl,
        },
        {
          name: "তাসনিম জাহান (ডেমো)",
          age: 35,
          age_category_code: adultTier.code,
          food_preference: "নিরামিষ",
          phone: "01711000002",
          address: "গ্রীন হাউস, সবুজবাগ, ঢাকা",
          tshirt_size: "M",
        },
      ],
      payment: {
        method: "BKASH_PRA",
        amount: famBFee,
        sender_phone: "01711000002",
        trx_id: "DEMO9PEND02",
      },
    }),
  });
  if (!famBRes.ok) throw new Error(`Demo B failed: ${JSON.stringify(famBRes)}`);

  // 3. Paper Book PB-01 (501-550) + Family C (OFFLINE_BOOK serial 501, 502) + Void 503
  await apiJson(
    "/api/v1/admin/paper-book",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        book_code: "PB-01",
        start_serial: 501,
        end_serial: 550,
        assigned_to_name: "আহ্বায়ক কমিটি সদস্য",
        assigned_to_phone: "01711000099",
        notes: "ডেমো অফলাইন পেপার বুক",
      }),
    },
    adminCookie
  );

  // Pick 2 free serials starting from 501
  const pbOverview = await apiJson("/api/v1/admin/paper-book", {}, adminCookie);
  const usedSerials = new Set(
    (pbOverview.body.usedOrVoidedSerials || []).map((s) => s.serial_number)
  );
  const freeSerials = [];
  for (let s = 501; s <= 550 && freeSerials.length < 3; s++) {
    if (!usedSerials.has(s)) freeSerials.push(s);
  }
  const pbSerial1 = freeSerials[0];
  const pbSerial2 = freeSerials[1];
  const pbVoidSerial = freeSerials[2];

  const famCRes = await apiJson(
    "/api/v1/admin/registrations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "OFFLINE_BOOK",
        building_id: bldMatri?.id || null,
        paper_serials: [pbSerial1, pbSerial2],
        members: [
          {
            name: "রতন বণিক (পেপার ডেমো)",
            age: 45,
            age_category_code: adultTier.code,
            food_preference: "আমিষ",
            phone: "01711000003",
            address: "মাতৃছায়া, সবুজবাগ, ঢাকা",
            tshirt_size: "XL",
          },
          {
            name: "মায়া বণিক (পেপার ডেমো)",
            age: 38,
            age_category_code: adultTier.code,
            food_preference: "নিরামিষ",
            phone: "01711000003",
            address: "মাতৃছায়া, সবুজবাগ, ঢাকা",
            tshirt_size: "L",
          },
        ],
        payment: {
          method: "CASH",
          amount: Number(adultTier.fee_amount) * 2,
          notes: "পেপার বুক নগদ সংগ্রহ",
        },
      }),
    },
    committeeCookie
  );
  if (!famCRes.ok) throw new Error(`Demo C failed: ${JSON.stringify(famCRes)}`);

  await apiJson(
    `/api/v1/admin/registrations/${famCRes.body.registration.id}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CONFIRMED" }),
    },
    adminCookie
  );

  if (pbVoidSerial) {
    await apiJson(
      "/api/v1/admin/paper-book",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "VOID_SERIAL",
          serial_number: pbVoidSerial,
          reason: "পাতা ছেঁড়া থাকার কারণে ডেমো ভয়েড",
        }),
      },
      adminCookie
    );
  }

  // 4. Demo Family D: Walk-in, Custom Building ("অন্যান্য"), UNPAID due balance
  const famDRes = await apiJson(
    "/api/v1/admin/registrations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "WALK_IN",
        building_id: bldOther?.id || null,
        custom_building_name: "রোজ গার্ডেন ভিলা, বাসা ১৪",
        members: [
          {
            name: "আশীষ কুমার পাল (ডেমো)",
            age: 52,
            age_category_code: adultTier.code,
            food_preference: "আমিষ",
            phone: "01711000004",
            address: "রোজ গার্ডেন ভিলা, বাসা ১৪, সবুজবাগ",
            tshirt_size: "XXL",
            special_needs: "হুইলচেয়ার সহায়তা",
          },
        ],
        payment: {
          method: "CASH",
          amount: 0,
          notes: "পরে বুথে পরিশোধ করবেন",
        },
      }),
    },
    adminCookie
  );
  if (!famDRes.ok) throw new Error(`Demo D failed: ${JSON.stringify(famDRes)}`);

  // 5. Donations, Expenses & Cash Handover
  await apiJson(
    "/api/v1/admin/donations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        donor_name: "সবুজবাগ ব্যবসায়ী কল্যাণ সমিতি",
        phone: "01711998877",
        category: "SPONSORSHIP",
        method: "BANK",
        amount: 25000,
        reference: "DEMO-SPON-01",
        notes: "টি-শার্ট ও স্টেজ স্পন্সরশিপ",
      }),
    },
    adminCookie
  );
  await apiJson(
    "/api/v1/admin/donations",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        donor_name: "প্রধান উপদেষ্টা মহোদয় (স্বেচ্ছাদান)",
        phone: "01711220033",
        category: "DONATION",
        method: "CASH",
        amount: 10000,
        notes: "র‍্যাফল ড্র পুরস্কার সহায়তা",
      }),
    },
    adminCookie
  );
  await apiJson(
    "/api/v1/admin/expenses",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "VENUE",
        title_bn: "আপন ভুবন পিকনিক স্পট বুকিং অগ্রিম",
        amount: 40000,
        paid_by: "কোষাধ্যক্ষ জনি পাল",
        voucher_no: "V-101",
        notes: "ভেন্যু রিজার্ভেশন",
      }),
    },
    adminCookie
  );
  await apiJson(
    "/api/v1/admin/expenses",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: "PRINTING",
        title_bn: "ব্যানার, টিকিট বই ও ব্যাজ প্রিন্টিং",
        amount: 6500,
        paid_by: "রতন রায়",
        voucher_no: "V-102",
      }),
    },
    adminCookie
  );
  await apiJson(
    "/api/v1/admin/cash-handovers",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to_name_bn: "কোষাধ্যক্ষ জনি পাল",
        amount: 1500,
        notes: "পেপার বুক সংগ্রহ আংশিক হ্যান্ডওভার (যাচাইয়ের অপেক্ষায়)",
      }),
    },
    committeeCookie
  );

  // 6. Transport Buses & Allocations
  const bus1Res = await apiJson(
    "/api/v1/admin/transport",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_bus",
        bus_number: "বাস-০১",
        bus_name_bn: "পদ্মা এক্সপ্রেস",
        capacity: 45,
        driver_name: "মো. কামাল হোসেন",
        driver_phone: "01712111122",
        captain_name: "রতন রায়",
        captain_phone: "01711333444",
        pickup_point_bn: "সবুজবাগ কালিবাড়ী মোড়",
        reporting_time_bn: "সকাল ৭:১৫",
        notes: "পরিবার ও শিশুদের অগ্রাধিকার বাস",
        display_order: 1,
        is_active: true,
      }),
    },
    adminCookie
  );
  const bus2Res = await apiJson(
    "/api/v1/admin/transport",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_bus",
        bus_number: "বাস-০২",
        bus_name_bn: "মেঘনা এক্সপ্রেস",
        capacity: 45,
        driver_name: "মো. জসিম উদ্দিন",
        driver_phone: "01812555666",
        captain_name: "সুবীর সেন",
        captain_phone: "01711777888",
        pickup_point_bn: "কমলাপুর টিটিপাড়া মোড়",
        reporting_time_bn: "সকাল ৭:৩০",
        display_order: 2,
        is_active: true,
      }),
    },
    adminCookie
  );

  const bus1Id = bus1Res.body.bus?.id;
  const bus2Id = bus2Res.body.bus?.id;

  if (bus1Id) {
    await apiJson(
      "/api/v1/admin/transport",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "allocate",
          bus_id: bus1Id,
          family_id: famARes.body.family_id,
          needs_special_assistance: true,
          assistance_note: "শিশুসহ আসন",
        }),
      },
      adminCookie
    );
  }
  if (bus2Id && famCRes.body.registration?.family_id) {
    await apiJson(
      "/api/v1/admin/transport",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "allocate",
          bus_id: bus2Id,
          family_id: famCRes.body.registration.family_id,
        }),
      },
      adminCookie
    );
  }

  // 7. Seed one sample event check-in + breakfast redemption for Family A lead member
  const leadParticipantId = famARes.body.participants[0].id;
  await apiJson(
    "/api/v1/admin/checkin/sync",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operations: [
          {
            client_op_id: `demo-seed-gate-${Date.now()}`,
            participant_id: leadParticipantId,
            check_type: "GATE_ARRIVAL",
            device_timestamp: new Date().toISOString(),
          },
          {
            client_op_id: `demo-seed-bfast-${Date.now()}`,
            participant_id: leadParticipantId,
            check_type: "FOOD_BREAKFAST",
            device_timestamp: new Date().toISOString(),
          },
        ],
      }),
    },
    adminCookie
  );

  const outputSummary = {
    status: "SEEDED_SUCCESSFULLY",
    families: {
      demoA_paid_confirmed_approved_photo: {
        tracking_code: famARes.body.tracking_code,
        phone: "01711000001",
        building: bldShanti?.name_bn,
        digital_ticket_url: `${PUBLIC_BASE}/ticket/${famARes.body.participants[0].qr_token}`,
        serials: famARes.body.participants.map((p) => p.ticket_serial),
      },
      demoB_pending_payment_pending_photo: {
        tracking_code: famBRes.body.tracking_code,
        phone: "01711000002",
        trx_id: "DEMO9PEND02",
        building: bldGreen?.name_bn,
        digital_ticket_url: `${PUBLIC_BASE}/ticket/${famBRes.body.participants[0].qr_token}`,
        serials: famBRes.body.participants.map((p) => p.ticket_serial),
      },
      demoC_paper_book: {
        tracking_code: famCRes.body.registration?.tracking_code,
        phone: "01711000003",
        building: bldMatri?.name_bn,
        paper_serials: [pbSerial1, pbSerial2],
        voided_serial: pbVoidSerial,
      },
      demoD_walkin_unpaid_other_building: {
        tracking_code: famDRes.body.registration?.tracking_code,
        phone: "01711000004",
        building: "অন্যান্য — রোজ গার্ডেন ভিলা, বাসা ১৪",
        serials: famDRes.body.registration?.participants?.map((p) => p.ticket_serial),
      },
    },
  };
  console.log(JSON.stringify(outputSummary, null, 2));
}

main().catch((err) => {
  console.error("DEMO SEED FAILED:", err);
  process.exit(1);
});
