import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error: "FILE_REQUIRED",
          message_bn: "অনুগ্রহ করে একটি ছবি ফাইল নির্বাচন করুন।",
        },
        { status: 400 }
      );
    }

    const ext = ALLOWED_MIME_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        {
          error: "INVALID_FILE_TYPE",
          message_bn: "শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।",
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: "FILE_TOO_LARGE",
          message_bn: "ছবির সাইজ সর্বোচ্চ ৫ মেগাবাইটের মধ্যে হতে হবে।",
        },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    const targetPath = path.join(uploadDir, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(targetPath, buffer);

    return NextResponse.json(
      { url: `/uploads/${filename}` },
      { status: 201 }
    );
  } catch (err) {
    console.error("Image upload error:", err);
    return NextResponse.json(
      {
        error: "UPLOAD_FAILED",
        message_bn: "ছবি আপলোড করতে সমস্যা হয়েছে।",
      },
      { status: 500 }
    );
  }
}
