import { NextResponse } from "next/server";
import { getPublicPaymentMethods } from "@/lib/services/picnic-service";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const methods = await getPublicPaymentMethods();
    return NextResponse.json({ payment_methods: methods }, { status: 200 });
  } catch (err) {
    console.error("Failed to fetch public payment methods:", err);
    return NextResponse.json(
      {
        error: "PAYMENT_METHODS_FAILED",
        message_bn: "পেমেন্ট মাধ্যম লোড করা যায়নি।",
      },
      { status: 500 }
    );
  }
}
