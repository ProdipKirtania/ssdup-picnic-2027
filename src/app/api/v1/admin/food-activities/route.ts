import { NextRequest, NextResponse } from "next/server";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  createEntertainmentActivity,
  createFoodItem,
  createPicnicGame,
  createScheduleItem,
  deleteEntertainmentActivity,
  deleteFoodItem,
  deletePicnicGame,
  deleteScheduleItem,
  getAdminFoodActivitiesData,
  pickLuckyDrawWinner,
  updateEntertainmentActivity,
  updateFoodItem,
  updateFoodSection,
  updatePicnicGame,
  updateScheduleItem,
} from "@/lib/services/food-activities-service";
import {
  activityCreateSchema,
  activityUpdateSchema,
  foodItemCreateSchema,
  foodItemUpdateSchema,
  foodSectionUpdateSchema,
  gameCreateSchema,
  gameUpdateSchema,
  luckyDrawPickSchema,
  scheduleCreateSchema,
  scheduleUpdateSchema,
} from "@/lib/validation-food-activities";

export const dynamic = "force-dynamic";

export async function GET() {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FOOD_ACTIVITIES_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const data = await getAdminFoodActivitiesData();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FOOD_ACTIVITIES_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const entity = body?.entity;

    if (entity === "food_item") {
      const parsed = foodItemCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "খাবারের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const item = await createFoodItem(user, parsed.data);
      return NextResponse.json({ item }, { status: 201 });
    }

    if (entity === "game") {
      const parsed = gameCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "খেলার সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const game = await createPicnicGame(user, parsed.data);
      return NextResponse.json({ game }, { status: 201 });
    }

    if (entity === "activity") {
      const parsed = activityCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "আয়োজনের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const activity = await createEntertainmentActivity(user, parsed.data);
      return NextResponse.json({ activity }, { status: 201 });
    }

    if (entity === "schedule") {
      const parsed = scheduleCreateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "সময়সূচির সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const scheduleItem = await createScheduleItem(user, parsed.data);
      return NextResponse.json({ schedule_item: scheduleItem }, { status: 201 });
    }

    if (entity === "lucky_draw_pick") {
      const parsed = luckyDrawPickSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "পুরস্কারের নাম দিন।",
          },
          { status: 400 }
        );
      }
      const result = await pickLuckyDrawWinner(
        user,
        parsed.data.activity_id,
        parsed.data.prize_bn
      );
      return NextResponse.json(result, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ENTITY", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FOOD_ACTIVITIES_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const entity = body?.entity;

    if (entity === "food_section") {
      const parsed = foodSectionUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "মেনু সেকশনের তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const section = await updateFoodSection(user, id, patch);
      return NextResponse.json({ section }, { status: 200 });
    }

    if (entity === "food_item") {
      const parsed = foodItemUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "খাবারের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const item = await updateFoodItem(user, id, patch);
      return NextResponse.json({ item }, { status: 200 });
    }

    if (entity === "game") {
      const parsed = gameUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "খেলার সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const game = await updatePicnicGame(user, id, patch);
      return NextResponse.json({ game }, { status: 200 });
    }

    if (entity === "activity") {
      const parsed = activityUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "আয়োজনের সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const activity = await updateEntertainmentActivity(user, id, patch);
      return NextResponse.json({ activity }, { status: 200 });
    }

    if (entity === "schedule") {
      const parsed = scheduleUpdateSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "সময়সূচির সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const { id, ...patch } = parsed.data;
      const scheduleItem = await updateScheduleItem(user, id, patch);
      return NextResponse.json({ schedule_item: scheduleItem }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ENTITY", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["FOOD_ACTIVITIES_MANAGE", "COMMUNICATION", "SYSTEM_SETTINGS"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const entity = body?.entity;
    const id = typeof body?.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json(
        { error: "ID_REQUIRED", message_bn: "সঠিক আইডি প্রদান করুন।" },
        { status: 400 }
      );
    }

    if (entity === "food_item") {
      await deleteFoodItem(user, id);
      return NextResponse.json({ ok: true }, { status: 200 });
    }
    if (entity === "game") {
      await deletePicnicGame(user, id);
      return NextResponse.json({ ok: true }, { status: 200 });
    }
    if (entity === "activity") {
      await deleteEntertainmentActivity(user, id);
      return NextResponse.json({ ok: true }, { status: 200 });
    }
    if (entity === "schedule") {
      await deleteScheduleItem(user, id);
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ENTITY", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
