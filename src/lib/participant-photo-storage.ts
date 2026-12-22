import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const BUCKET_NAME = "participant-photos";

export class PhotoUploadValidationError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function saveParticipantPhotoFile(file: File): Promise<{
  url: string;
  storage: "supabase" | "local";
}> {
  const ext = ALLOWED_MIME_EXT[file.type.toLowerCase()];
  if (!ext) {
    throw new PhotoUploadValidationError(
      "INVALID_FILE_TYPE",
      "শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।",
      400
    );
  }

  if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
    throw new PhotoUploadValidationError(
      "FILE_TOO_LARGE",
      "ছবির সাইজ সর্বোচ্চ ৫ মেগাবাইটের মধ্যে হতে হবে।",
      400
    );
  }

  const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const supabase = getSupabaseServerClient();
  if (supabase) {
    await supabase.storage
      .createBucket(BUCKET_NAME, { public: true })
      .catch(() => null);

    const storagePath = `profiles/${filename}`;
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      throw uploadErr;
    }

    const { data: publicUrlData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(storagePath);

    return {
      url: publicUrlData.publicUrl,
      storage: "supabase",
    };
  }

  const uploadDir = path.join(process.cwd(), "public", "uploads", "participants");
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, filename), buffer);

  return {
    url: `/api/v1/participants/photos/${filename}`,
    storage: "local",
  };
}
