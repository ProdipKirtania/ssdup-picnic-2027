import { NextResponse } from "next/server";
import { getPublicFoodActivitiesData } from "@/lib/services/food-activities-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getPublicFoodActivitiesData();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    console.error("Failed to fetch public food & activities:", err);
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message_bn: "খাবার ও আয়োজনের তথ্য লোড করা যায়নি।",
      },
      { status: 500 }
    );
  }
}
