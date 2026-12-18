import assert from "node:assert/strict";
import test from "node:test";
import groupUtils from "./group-utils.js";

const { normalizeGroupName, parseTargetGroup, doesGroupTitleMatch } = groupUtils;

test("normalizeGroupName trims and collapses extra whitespace", () => {
  assert.equal(normalizeGroupName("  Ramesh   Daily  Bills "), "ramesh daily bills");
  assert.equal(normalizeGroupName(""), "");
});

test("parseTargetGroup validates non-empty names", () => {
  assert.deepEqual(parseTargetGroup("  Ramesh Store Group  "), {
    raw: "Ramesh Store Group",
    normalized: "ramesh store group",
  });
  assert.throws(() => parseTargetGroup("   "), /group name is required/i);
});

test("doesGroupTitleMatch matches exact titles across single or multi-line text", () => {
  const target = parseTargetGroup("Ramesh Store Bills");
  assert.equal(doesGroupTitleMatch("ramesh store bills", target), true);
  assert.equal(doesGroupTitleMatch("Ramesh  Store   Bills", target), true);
  assert.equal(doesGroupTitleMatch("Ramesh Store Bills\nYou, Ramesh", target), true);
  assert.equal(doesGroupTitleMatch("Ramesh Store Bills 2", target), false);
});
