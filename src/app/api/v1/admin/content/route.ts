import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAccess } from "@/lib/auth/session";
import {
  addGalleryItem,
  getLandingMedia,
  handleAdminApiError,
  removeGalleryItem,
  updateHeroCover,
} from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

const safeImageUrlSchema = z
  .string()
  .trim()
  .min(1, "ছবির লিংক বা ফাইল দিন")
  .max(500)
  .refine(
    (val) => val.startsWith("/") || /^https?:\/\//i.test(val),
    "ছবির URL অবশ্যই '/' অথবা 'https://' দিয়ে শুরু হতে হবে"
  );

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SET_HERO_COVER"),
    hero_cover_url: safeImageUrlSchema,
  }),
  z.object({
    action: z.literal("RESET_HERO_COVER"),
  }),
  z.object({
    action: z.literal("ADD_GALLERY_ITEM"),
    image_url: safeImageUrlSchema,
    title_bn: z
      .string()
      .trim()
      .min(2, "ছবির শিরোনাম লিখুন")
      .max(100),
    caption_bn: z
      .string()
      .trim()
      .min(2, "ছবির ক্যাপশন লিখুন")
      .max(200),
  }),
  z.object({
    action: z.literal("REMOVE_GALLERY_ITEM"),
    id: z.string().trim().min(1),
  }),
]);

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  return NextResponse.json(await getLandingMedia(), { status: 200 });
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn:
            parsed.error.issues[0]?.message || "সঠিক তথ্য দিয়ে চেষ্টা করুন।",
        },
        { status: 400 }
      );
    }

    if (parsed.data.action === "SET_HERO_COVER") {
      const updated = await updateHeroCover(user, parsed.data.hero_cover_url);
      return NextResponse.json(updated, { status: 200 });
    }
    if (parsed.data.action === "RESET_HERO_COVER") {
      const updated = await updateHeroCover(user, null);
      return NextResponse.json(updated, { status: 200 });
    }
    if (parsed.data.action === "ADD_GALLERY_ITEM") {
      const updated = await addGalleryItem(user, {
        image_url: parsed.data.image_url,
        title_bn: parsed.data.title_bn,
        caption_bn: parsed.data.caption_bn,
      });
      return NextResponse.json(updated, { status: 200 });
    }

    const updated = await removeGalleryItem(user, parsed.data.id);
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}
