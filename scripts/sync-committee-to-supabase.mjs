/**
 * One-shot idempotent sync script:
 * Uploads local committee member photos (public/uploads/committee/*) from .data/mock-db.json
 * into Supabase Storage (`committee-photos` public bucket) and syncs committee_groups,
 * committee_members (including phone, bio, designation, photo_url), committee_departments,
 * and committee_department_assignments into live Supabase PostgreSQL.
 *
 * Usage (PowerShell):
 *   $env:NEXT_PUBLIC_SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
 *   $env:SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
 *   node scripts/sync-committee-to-supabase.mjs
 */

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const BUCKET_NAME = "committee-photos";
const EVENT_SLUG = "ananda-bhromon-2027";
const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function resolveLocalPhotoFile(photoUrl) {
  if (!photoUrl || typeof photoUrl !== "string") return null;
  const match = photoUrl.match(/\/api\/v1\/committee\/photos\/([^/?#]+)/i);
  if (!match || !match[1]) return null;
  const filename = path.basename(decodeURIComponent(match[1]));
  const fullPath = path.join(process.cwd(), "public", "uploads", "committee", filename);
  return fs.existsSync(fullPath) ? { filename, fullPath } : null;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables."
    );
    process.exit(1);
  }

  const mockPath = path.join(process.cwd(), ".data", "mock-db.json");
  if (!fs.existsSync(mockPath)) {
    console.error(`Local mock DB not found at ${mockPath}`);
    process.exit(1);
  }

  const db = JSON.parse(fs.readFileSync(mockPath, "utf8"));
  const committee = db.committee;
  if (!committee || !Array.isArray(committee.members)) {
    console.error("No committee data found in .data/mock-db.json");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: eventRow, error: eventErr } = await supabase
    .from("events")
    .select("id")
    .eq("slug", EVENT_SLUG)
    .single();

  if (eventErr || !eventRow) {
    console.error(`Event '${EVENT_SLUG}' not found in Supabase:`, eventErr?.message);
    process.exit(1);
  }
  const eventId = eventRow.id;

  // Ensure public bucket exists
  await supabase.storage
    .createBucket(BUCKET_NAME, { public: true })
    .catch(() => null);

  // 1. Load & map groups by code
  const { data: dbGroups, error: gErr } = await supabase
    .from("committee_groups")
    .select("*")
    .eq("event_id", eventId);
  if (gErr) throw gErr;

  const groupCodeToLiveId = new Map((dbGroups || []).map((g) => [g.code, g.id]));
  const localGroupIdToCode = new Map(
    (committee.groups || []).map((g) => [g.id, g.code])
  );

  for (const lg of committee.groups || []) {
    const existingGroupId = groupCodeToLiveId.get(lg.code);
    if (!existingGroupId) {
      const { data: inserted, error } = await supabase
        .from("committee_groups")
        .insert({
          event_id: eventId,
          code: lg.code,
          name_bn: lg.name_bn,
          subtitle_bn: lg.subtitle_bn || "",
          layout_type: lg.layout_type,
          display_order: lg.display_order,
          is_active: lg.is_active ?? true,
        })
        .select("*")
        .single();
      if (error) throw error;
      groupCodeToLiveId.set(inserted.code, inserted.id);
    } else if (lg.code === "LEVEL_4") {
      const { error } = await supabase
        .from("committee_groups")
        .update({
          name_bn: lg.name_bn,
          subtitle_bn: lg.subtitle_bn || "",
          layout_type: lg.layout_type,
          display_order: lg.display_order,
        })
        .eq("id", existingGroupId);
      if (error) throw error;
    }
  }

  // 2. Sync members & upload local photos
  const { data: existingMembers, error: mErr } = await supabase
    .from("committee_members")
    .select("*")
    .eq("event_id", eventId);
  if (mErr) throw mErr;

  const existingByName = new Map(
    (existingMembers || []).map((m) => [m.name_bn.trim(), m])
  );
  const localMemberIdToLiveId = new Map();

  let uploadedCount = 0;
  let updatedCount = 0;
  let insertedCount = 0;

  for (const lm of committee.members) {
    const groupCode = lm.group_id ? localGroupIdToCode.get(lm.group_id) : null;
    const liveGroupId = groupCode ? groupCodeToLiveId.get(groupCode) ?? null : null;

    let livePhotoUrl = null;
    const photoFile = resolveLocalPhotoFile(lm.photo_url);
    if (photoFile) {
      const ext = path.extname(photoFile.filename).toLowerCase();
      const contentType = MIME_BY_EXT[ext] || "image/jpeg";
      const storagePath = `members/${photoFile.filename}`;
      const buffer = fs.readFileSync(photoFile.fullPath);

      const { error: upErr } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, buffer, { contentType, upsert: true });
      if (upErr) throw upErr;

      const { data: pubData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(storagePath);
      livePhotoUrl = pubData.publicUrl;
      uploadedCount++;
    } else if (lm.photo_url && lm.photo_url.startsWith("http")) {
      livePhotoUrl = lm.photo_url;
    }

    const existing = existingByName.get(lm.name_bn.trim());
    const payload = {
      group_id: liveGroupId,
      designation_bn: lm.designation_bn,
      biography_bn: lm.biography_bn || "",
      responsibilities_bn: lm.responsibilities_bn || "",
      phone: lm.phone || "",
      display_order: lm.display_order ?? 1,
      is_active: lm.is_active ?? true,
      ...(livePhotoUrl ? { photo_url: livePhotoUrl } : {}),
    };

    if (existing) {
      const { error: updErr } = await supabase
        .from("committee_members")
        .update(payload)
        .eq("id", existing.id);
      if (updErr) throw updErr;
      localMemberIdToLiveId.set(lm.id, existing.id);
      updatedCount++;
    } else {
      const { data: ins, error: insErr } = await supabase
        .from("committee_members")
        .insert({
          event_id: eventId,
          name_bn: lm.name_bn.trim(),
          photo_url: livePhotoUrl,
          ...payload,
        })
        .select("*")
        .single();
      if (insErr) throw insErr;
      localMemberIdToLiveId.set(lm.id, ins.id);
      insertedCount++;
    }
  }

  // 3. Sync department assignments
  const { data: liveDepts, error: dErr } = await supabase
    .from("committee_departments")
    .select("*")
    .eq("event_id", eventId);
  if (dErr) throw dErr;

  const deptByName = new Map((liveDepts || []).map((d) => [d.name_bn.trim(), d.id]));
  const localDeptIdToName = new Map(
    (committee.departments || []).map((d) => [d.id, d.name_bn.trim()])
  );

  let assignmentCount = 0;
  for (const la of committee.assignments || []) {
    const deptName = localDeptIdToName.get(la.department_id);
    const liveDeptId = deptName ? deptByName.get(deptName) : null;
    const liveMemberId = localMemberIdToLiveId.get(la.member_id);
    if (!liveDeptId || !liveMemberId) continue;

    const { error: aErr } = await supabase
      .from("committee_department_assignments")
      .upsert(
        {
          event_id: eventId,
          department_id: liveDeptId,
          member_id: liveMemberId,
          member_role: la.member_role || "MEMBER",
          role_label_bn: la.role_label_bn || "",
          display_order: la.display_order ?? 1,
        },
        { onConflict: "department_id,member_id" }
      );
    if (aErr) throw aErr;
    assignmentCount++;
  }

  console.log(
    JSON.stringify(
      {
        status: "SUCCESS",
        photos_uploaded: uploadedCount,
        members_updated: updatedCount,
        members_inserted: insertedCount,
        department_assignments_synced: assignmentCount,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Sync failed:", err);
  process.exit(1);
});
