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

const MAX_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const BUCKET_NAME = "payment-screenshots";

export class ScreenshotUploadError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function savePaymentScreenshotFile(file: File): Promise<{
  url: string;
  filename: string;
  storage: "supabase" | "local";
}> {
  const ext = ALLOWED_MIME_EXT[file.type.toLowerCase()];
  if (!ext) {
    throw new ScreenshotUploadError(
      "INVALID_FILE_TYPE",
      "শুধুমাত্র JPG, PNG বা WebP স্ক্রিনশট আপলোড করা যাবে।",
      400
    );
  }

  if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
    throw new ScreenshotUploadError(
      "FILE_TOO_LARGE",
      "স্ক্রিনশটের সাইজ সর্বোচ্চ ৪ মেগাবাইটের মধ্যে হতে হবে।",
      400
    );
  }

  const filename = `pay-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const supabase = getSupabaseServerClient();
  if (supabase) {
    await supabase.storage
      .createBucket(BUCKET_NAME, { public: false })
      .catch(() => null);

    const { error: uploadErr } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filename, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      throw uploadErr;
    }

    return {
      url: `/api/v1/payments/screenshots/${filename}`,
      filename,
      storage: "supabase",
    };
  }

  const uploadDir = path.join(process.cwd(), ".data", "uploads", "payment-screenshots");
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, filename), buffer);

  return {
    url: `/api/v1/payments/screenshots/${filename}`,
    filename,
    storage: "local",
  };
}

export async function readPaymentScreenshotFile(filename: string): Promise<{
  buffer: Buffer;
  contentType: string;
} | null> {
  const ext = path.extname(filename).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };
  const contentType = mimeMap[ext];
  if (!contentType) return null;

  const supabase = getSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .download(filename);
    if (error || !data) return null;
    const arrayBuffer = await data.arrayBuffer();
    return { buffer: Buffer.from(arrayBuffer), contentType };
  }

  const filePath = path.join(
    process.cwd(),
    ".data",
    "uploads",
    "payment-screenshots",
    filename
  );
  try {
    const buffer = await fs.readFile(filePath);
    return { buffer, contentType };
  } catch {
    return null;
  }
}
