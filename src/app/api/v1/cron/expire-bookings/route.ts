import { NextRequest, NextResponse } from "next/server";
import { hasPermission, isSuperAdmin } from "@/lib/auth/rbac";
import { getAdminSession } from "@/lib/auth/session";
import { sweepExpiredBookings } from "@/lib/services/admin-service";

export const dynamic = "force-dynamic";

async function authorizeSweeper(req: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const session = await getAdminSession();
  if (
    session &&
    (isSuperAdmin(session) ||
      hasPermission(session, "PAYMENT_VERIFY") ||
      hasPermission(session, "FINANCE_DASHBOARD") ||
      hasPermission(session, "SYSTEM_SETTINGS"))
  ) {
    return true;
  }
  return false;
}

export async function GET(req: NextRequest) {
  if (!(await authorizeSweeper(req))) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message_bn: "অননুমোদিত অ্যাক্সেস।" },
      { status: 401 }
    );
  }
  try {
    const res = await sweepExpiredBookings();
    return NextResponse.json({ ok: true, ...res }, { status: 200 });
  } catch (err) {
    console.error("Booking expiry sweep failed:", err);
    return NextResponse.json(
      { error: "SWEEP_FAILED", message_bn: "মেয়াদোত্তীর্ণ বুকিং প্রসেস ব্যর্থ হয়েছে।" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
