import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSuperAdmin } from "@/lib/auth/rbac";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { handleAdminApiError } from "@/lib/services/admin-service";
import {
  getRaffleOverview,
  lockRafflePool,
  redrawRaffleWinner,
  resetRaffleSession,
  runRaffleDraw,
} from "@/lib/services/raffle-service";

export const dynamic = "force-dynamic";

const lockSchema = z.object({
  action: z.literal("LOCK_POOL"),
  draw_mode: z.enum(["SINGLE_STAGE", "BATCH_CATEGORY", "TIER_ALL"]),
  config: z.object({
    include_under_3: z.boolean(),
    include_committee: z.boolean(),
    include_unpaid: z.boolean(),
  }),
});

const drawSchema = z.object({
  action: z.literal("RUN_DRAW"),
  prize_title_bn: z.string().trim().max(120).optional(),
  count: z.number().int().min(1).max(25).optional(),
  draw_mode: z.enum(["SINGLE_STAGE", "BATCH_CATEGORY", "TIER_ALL"]).optional(),
});

const redrawSchema = z.object({
  action: z.literal("REDRAW"),
  winner_id: z.string().trim().min(1),
  reason: z.string().trim().min(3, "পুনঃড্রয়ের কারণ কমপক্ষে ৩ অক্ষরে লিখুন").max(250),
});

const resetSchema = z.object({
  action: z.literal("RESET_SESSION"),
  reason: z.string().trim().min(3, "রিসেট করার কারণ লিখুন").max(250),
});

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminApiAccess({
    anyPermission: ["REGISTRATION", "REPORTS", "COMMUNICATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const u3 = req.nextUrl.searchParams.get("include_under_3");
    const com = req.nextUrl.searchParams.get("include_committee");
    const unp = req.nextUrl.searchParams.get("include_unpaid");
    const override =
      u3 !== null || com !== null || unp !== null
        ? {
            include_under_3: u3 === "true",
            include_committee: com !== "false",
            include_unpaid: unp === "true",
          }
        : undefined;

    const overview = await getRaffleOverview(override);
    return NextResponse.json(overview, { status: 200 });
  } catch (err) {
    return handleAdminApiError(err);
  }
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["REGISTRATION", "REPORTS", "COMMUNICATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === "LOCK_POOL") {
      const parsed = lockSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message_bn: "পুল লকের তথ্য সঠিক নয়।" },
          { status: 400 }
        );
      }
      const overview = await lockRafflePool(
        user,
        parsed.data.draw_mode,
        parsed.data.config
      );
      return NextResponse.json({ overview }, { status: 201 });
    }

    if (action === "RUN_DRAW") {
      const parsed = drawSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message_bn: "ড্রয়ের তথ্য সঠিক নয়।" },
          { status: 400 }
        );
      }
      const res = await runRaffleDraw(user, {
        prize_title_bn: parsed.data.prize_title_bn,
        count: parsed.data.count,
        draw_mode: parsed.data.draw_mode,
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (action === "REDRAW") {
      const parsed = redrawSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "VALIDATION_ERROR",
            message_bn: parsed.error.issues[0]?.message || "সঠিক তথ্য দিন।",
          },
          { status: 400 }
        );
      }
      const res = await redrawRaffleWinner(
        user,
        parsed.data.winner_id,
        parsed.data.reason
      );
      return NextResponse.json(res, { status: 200 });
    }

    if (action === "RESET_SESSION") {
      if (!isSuperAdmin(user)) {
        return NextResponse.json(
          {
            error: "FORBIDDEN",
            message_bn: "ড্র সেশন রিসেট করতে সুপার অ্যাডমিনের অনুমতি প্রয়োজন।",
          },
          { status: 403 }
        );
      }
      const parsed = resetSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "VALIDATION_ERROR", message_bn: "রিসেটের কারণ লিখুন।" },
          { status: 400 }
        );
      }
      const overview = await resetRaffleSession(user, parsed.data.reason);
      return NextResponse.json({ overview }, { status: 200 });
    }

    return NextResponse.json(
      { error: "INVALID_ACTION", message_bn: "অবৈধ অনুরোধ।" },
      { status: 400 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
