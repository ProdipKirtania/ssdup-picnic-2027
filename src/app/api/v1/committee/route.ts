import { NextResponse } from "next/server";
import { getPublicCommitteeShowcase } from "@/lib/services/committee-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getPublicCommitteeShowcase();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("Committee showcase fetch error:", err);
    return NextResponse.json(
      {
        error: "COMMITTEE_FETCH_FAILED",
        message_bn: "কমিটির তথ্য লোড করা সম্ভব হয়নি।",
      },
      { status: 500 }
    );
  }
}
