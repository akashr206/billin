import crypto from "node:crypto";

export const AUTH_COOKIE_NAME = "billin_session";
export const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60;

function sha256Buffer(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest();
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
}

function signPayload(payloadB64, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(payloadB64, "utf8")
    .digest("base64url");
}

export function getAuthConfig(env = process.env) {
  const authId = typeof env.AUTH_ID === "string" ? env.AUTH_ID.trim() : "";
  const authPassword =
    typeof env.AUTH_PASSWORD === "string" ? env.AUTH_PASSWORD : "";
  const explicitSecret =
    typeof env.AUTH_SECRET === "string" ? env.AUTH_SECRET.trim() : "";

  const configured = authId.length > 0 && authPassword.length > 0;
  const sessionSecret =
    explicitSecret ||
    (configured
      ? sha256Hex(`billin-session-v1:${authId}\0${authPassword}`)
      : "");

  return {
    configured,
    authId,
    authPassword,
    sessionSecret,
  };
}

export function verifyCredentials(inputId, inputPassword, config) {
  if (!config || !config.configured) return false;
  if (typeof inputId !== "string" || typeof inputPassword !== "string") {
    return false;
  }

  const normalizedInputId = inputId.trim();
  if (!normalizedInputId || !inputPassword) return false;

  const idMatch = crypto.timingSafeEqual(
    sha256Buffer(normalizedInputId),
    sha256Buffer(config.authId)
  );
  const passwordMatch = crypto.timingSafeEqual(
    sha256Buffer(inputPassword),
    sha256Buffer(config.authPassword)
  );

  return idMatch && passwordMatch;
}

export function createSessionToken(
  authId,
  secret,
  nowMs = Date.now(),
  ttlSeconds = SESSION_TTL_SECONDS
) {
  if (!authId || !secret) {
    throw new Error("Cannot create session token without authId and secret.");
  }

  const payload = {
    v: 1,
    sub: authId,
    iat: nowMs,
    exp: nowMs + ttlSeconds * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token, config, nowMs = Date.now()) {
  if (!config || !config.configured || !config.sessionSecret) {
    return { valid: false };
  }
  if (typeof token !== "string" || !token) {
    return { valid: false };
  }

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx === token.length - 1) {
    return { valid: false };
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig || sig.includes(".")) {
    return { valid: false };
  }

  const expectedSig = signPayload(payloadB64, config.sessionSecret);
  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return { valid: false };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    );
    if (
      !payload ||
      payload.v !== 1 ||
      typeof payload.sub !== "string" ||
      payload.sub !== config.authId ||
      typeof payload.exp !== "number" ||
      payload.exp <= nowMs
    ) {
      return { valid: false };
    }

    return {
      valid: true,
      authId: payload.sub,
      expiresAt: payload.exp,
    };
  } catch {
    return { valid: false };
  }
}

export function sanitizeNextPath(nextParam) {
  if (typeof nextParam !== "string") return "/";
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed === "/login" || trimmed.startsWith("/login?")) return "/";
  return trimmed;
}
