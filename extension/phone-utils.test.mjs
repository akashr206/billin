import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  normalizeDigits,
  parseTargetPhone,
  doesPhoneMatch,
  extractPhoneCandidates
} = require("./phone-utils.js");

test("normalizeDigits strips formatting characters", () => {
  assert.equal(normalizeDigits("+91 98765-43210"), "919876543210");
  assert.equal(normalizeDigits("(555) 123-4567"), "5551234567");
});

test("parseTargetPhone validates length and builds tail10", () => {
  const parsed = parseTargetPhone("+91 98765 43210");
  assert.equal(parsed.digits, "919876543210");
  assert.equal(parsed.tail10, "9876543210");

  assert.throws(() => parseTargetPhone("12345"), /7 to 15 digits/);
});

test("doesPhoneMatch matches exact and country-code vs 10-digit local variants", () => {
  const withCountry = parseTargetPhone("+91 98765 43210");
  assert.equal(doesPhoneMatch("+91 98765 43210", withCountry), true);
  assert.equal(doesPhoneMatch("9876543210", withCountry), true);
  assert.equal(doesPhoneMatch("+1 9876543210", withCountry), false);
  assert.equal(doesPhoneMatch("+91 98765 43211", withCountry), false);

  const localOnly = parseTargetPhone("9876543210");
  assert.equal(doesPhoneMatch("+91 98765 43210", localOnly), true);
});

test("extractPhoneCandidates finds phone numbers in UI text", () => {
  const text = "Rahul Sharma\n+91 98765 43210\nHey there! I am using WhatsApp.";
  assert.deepEqual(extractPhoneCandidates(text), ["+91 98765 43210"]);
});
