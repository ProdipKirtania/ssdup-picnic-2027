import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApiAccess } from "@/lib/auth/session";
import { moderateMockParticipantPhoto } from "@/lib/mock/store";
import { handleAdminApiError } from "@/lib/services/admin-service";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const moderateSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "REMOVE"]),
  reason: z.string().trim().max(250).optional().default(""),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireAdminApiAccess({
    anyPermission: ["REGISTRATION"],
  });
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => null);
    const parsed = moderateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION_ERROR",
          message_bn: "সঠিক অনুমোদন অ্যাকশন নির্বাচন করুন।",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      const result = moderateMockParticipantPhoto(user, {
        participantId: id,
        action: parsed.data.action,
        reason: parsed.data.reason,
      });
      return NextResponse.json(result, { status: 200 });
    }

    const { data: partRow, error: fetchErr } = await supabase
      .from("participants")
      .select("id, event_id, ticket_serial, photo_url")
      .eq("id", id)
      .single();

    if (fetchErr || !partRow) {
      return NextResponse.json(
        { error: "NOT_FOUND", message_bn: "অংশগ্রহণকারী পাওয়া যায়নি।" },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();
    const reviewer = user.name_bn || user.email;
    let updatePayload: Record<string, unknown>;

    if (parsed.data.action === "APPROVE") {
      if (!partRow.photo_url) {
        return NextResponse.json(
          {
            error: "NO_PHOTO",
            message_bn: "অনুমোদনের জন্য কোনো ছবি জমা দেওয়া হয়নি।",
          },
          { status: 400 }
        );
      }
      updatePayload = {
        photo_status: "APPROVED",
        photo_rejection_reason: "",
        photo_reviewed_at: now,
        photo_reviewed_by: reviewer,
      };
    } else if (parsed.data.action === "REJECT") {
      updatePayload = {
        photo_status: "REJECTED",
        photo_rejection_reason:
          parsed.data.reason || "স্পষ্ট মুখাবয়বসহ ছবি পুনরায় আপলোড করুন।",
        photo_reviewed_at: now,
        photo_reviewed_by: reviewer,
      };
    } else {
      updatePayload = {
        photo_url: null,
        photo_status: "NONE",
        photo_rejection_reason: "",
        photo_submitted_at: null,
        photo_reviewed_at: now,
        photo_reviewed_by: reviewer,
      };
    }

    const { data: updated, error: updateErr } = await supabase
      .from("participants")
      .update(updatePayload)
      .eq("id", id)
      .select("id, photo_url, photo_status, photo_rejection_reason, photo_reviewed_at, photo_reviewed_by")
      .single();

    if (updateErr || !updated) throw updateErr;

    await supabase.from("audit_logs").insert({
      event_id: partRow.event_id,
      actor_type: user.role,
      actor_id: user.id,
      action: `PARTICIPANT_PHOTO_${parsed.data.action}ED`,
      entity_type: "participants",
      entity_id: id,
      details: {
        ticket_serial: partRow.ticket_serial,
        reason: updated.photo_rejection_reason || undefined,
      },
    });

    return NextResponse.json(
      {
        participant_id: updated.id,
        photo_url: updated.photo_url,
        photo_status: updated.photo_status,
        photo_rejection_reason: updated.photo_rejection_reason,
        photo_reviewed_at: updated.photo_reviewed_at,
        photo_reviewed_by: updated.photo_reviewed_by,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleAdminApiError(err);
  }
}
