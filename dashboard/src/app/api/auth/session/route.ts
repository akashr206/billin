import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getAuthConfig,
  verifySessionToken,
} from "@/lib/auth.mjs";

export async function GET(request: NextRequest) {
  const config = getAuthConfig();
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = verifySessionToken(token, config);

  return NextResponse.json({
    configured: config.configured,
    authenticated: session.valid,
  });
}
