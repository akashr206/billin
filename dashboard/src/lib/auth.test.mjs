import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionToken,
  getAuthConfig,
  sanitizeNextPath,
  verifyCredentials,
  verifySessionToken,
} from "./auth.mjs";

test("getAuthConfig requires both AUTH_ID and AUTH_PASSWORD", () => {
  assert.equal(getAuthConfig({}).configured, false);
  assert.equal(getAuthConfig({ AUTH_ID: "owner" }).configured, false);
  assert.equal(getAuthConfig({ AUTH_PASSWORD: "secret" }).configured, false);

  const cfg = getAuthConfig({ AUTH_ID: " owner ", AUTH_PASSWORD: "secret" });
  assert.equal(cfg.configured, true);
  assert.equal(cfg.authId, "owner");
  assert.ok(cfg.sessionSecret.length >= 32);
});

test("verifyCredentials matches exact credentials and rejects mismatches", () => {
  const cfg = getAuthConfig({ AUTH_ID: "admin", AUTH_PASSWORD: "p@ssword123" });
  assert.equal(verifyCredentials("admin", "p@ssword123", cfg), true);
  assert.equal(verifyCredentials(" admin ", "p@ssword123", cfg), true);
  assert.equal(verifyCredentials("admin", "p@ssword123 ", cfg), false);
  assert.equal(verifyCredentials("wrong", "p@ssword123", cfg), false);
  assert.equal(verifyCredentials("admin", "wrong", cfg), false);
  assert.equal(
    verifyCredentials("admin", "p@ssword123", getAuthConfig({})),
    false
  );
});

test("session tokens verify when valid, and fail when tampered, expired, or credentials change", () => {
  const cfg = getAuthConfig({ AUTH_ID: "admin", AUTH_PASSWORD: "secret" });
  const now = 1_700_000_000_000;
  const token = createSessionToken(cfg.authId, cfg.sessionSecret, now, 60);

  const valid = verifySessionToken(token, cfg, now + 30_000);
  assert.equal(valid.valid, true);
  assert.equal(valid.authId, "admin");

  assert.equal(verifySessionToken(token, cfg, now + 60_000).valid, false);
  assert.equal(verifySessionToken(`${token}x`, cfg, now + 1000).valid, false);

  const rotatedCfg = getAuthConfig({
    AUTH_ID: "admin",
    AUTH_PASSWORD: "new-password",
  });
  assert.equal(verifySessionToken(token, rotatedCfg, now + 1000).valid, false);
});

test("sanitizeNextPath restricts redirects to safe relative paths", () => {
  assert.equal(sanitizeNextPath(null), "/");
  assert.equal(sanitizeNextPath("https://evil.example"), "/");
  assert.equal(sanitizeNextPath("//evil.example"), "/");
  assert.equal(sanitizeNextPath("/login"), "/");
  assert.equal(sanitizeNextPath("/login?next=/dashboard"), "/");
  assert.equal(sanitizeNextPath("/dashboard?tab=active"), "/dashboard?tab=active");
});
