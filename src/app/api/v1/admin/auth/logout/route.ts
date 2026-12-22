import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  clearSessionCookie(response, req);
  return response;
}
