import { NextResponse } from "next/server";
import { getActiveBuildings } from "@/lib/services/building-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const buildings = await getActiveBuildings();
    return NextResponse.json({ buildings }, { status: 200 });
  } catch (err) {
    console.error("Failed to load buildings:", err);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message_bn: "বিল্ডিং তালিকা লোড করা যায়নি।",
      },
      { status: 500 }
    );
  }
}
