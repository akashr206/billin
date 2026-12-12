import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getAuthConfig,
  verifyCredentials,
} from "@/lib/auth.mjs";

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  return request.nextUrl.protocol === "https:";
}

export async function POST(request: NextRequest) {
  const config = getAuthConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        error:
          "Login is not configured on the server. Set AUTH_ID and AUTH_PASSWORD in .env.",
        code: "AUTH_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  let body: { id?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 }
    );
  }

  const inputId = typeof body.id === "string" ? body.id : "";
  const inputPassword = typeof body.password === "string" ? body.password : "";

  if (!inputId.trim() || !inputPassword) {
    return NextResponse.json(
      { error: "Enter both ID and password." },
      { status: 400 }
    );
  }

  if (!verifyCredentials(inputId, inputPassword, config)) {
    return NextResponse.json(
      { error: "Invalid ID or password." },
      { status: 401 }
    );
  }

  const token = createSessionToken(config.authId, config.sessionSecret);
  const response = NextResponse.json({
    authenticated: true,
    authId: config.authId,
  });

  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return response;
}
