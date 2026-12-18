import assert from "node:assert/strict";
import test from "node:test";
import { parseBulkCustomersText } from "./bulk-customers.mjs";

test("parseBulkCustomersText parses Excel TSV, CSV, and space-separated lines", () => {
  const input = [
    "Customer Name\tPhone\tBalance",
    "Ramesh General Store\t9876543210\t1200",
    '"Shree Mart, East", "+91 99887 76655", "2,450.50"',
    "Kiran Traders | | 500",
    "Suresh Agencies 9123456789 300",
    "Sector 5 Mart",
  ].join("\n");

  const rows = parseBulkCustomersText(input, ["Suresh Agencies"]);
  assert.equal(rows.length, 5);

  assert.deepEqual(rows[0], {
    lineNumber: 2,
    name: "Ramesh General Store",
    phone: "9876543210",
    whatsappGroup: null,
    billTargetType: "phone",
    openingBalance: 1200,
    error: null,
    duplicateWarning: null,
  });

  assert.deepEqual(rows[1], {
    lineNumber: 3,
    name: "Shree Mart, East",
    phone: "+91 99887 76655",
    whatsappGroup: null,
    billTargetType: "phone",
    openingBalance: 2450.5,
    error: null,
    duplicateWarning: null,
  });

  assert.deepEqual(rows[2], {
    lineNumber: 4,
    name: "Kiran Traders",
    phone: null,
    whatsappGroup: null,
    billTargetType: "phone",
    openingBalance: 500,
    error: null,
    duplicateWarning: null,
  });

  assert.equal(rows[3].name, "Suresh Agencies");
  assert.equal(rows[3].phone, "9123456789");
  assert.equal(rows[3].openingBalance, 300);
  assert.equal(rows[3].duplicateWarning, "Already exists");

  assert.equal(rows[4].name, "Sector 5 Mart");
  assert.equal(rows[4].phone, null);
  assert.equal(rows[4].openingBalance, 0);
});

test("parseBulkCustomersText handles 2-column name+balance and invalid balance errors", () => {
  const input = ["Alpha Shop, 750", "Beta Shop, abc"].join("\n");

  const rows = parseBulkCustomersText(input);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].phone, null);
  assert.equal(rows[0].openingBalance, 750);
  assert.equal(rows[0].error, null);

  assert.equal(rows[1].error, 'Invalid balance "abc"');
});

test("parseBulkCustomersText parses WhatsApp Group names when targetType is group", () => {
  const input = [
    "Name\tWhatsApp Group\tBalance",
    "Ramesh General Store\tRamesh Daily Bills\t1200",
    "Alpha Shop, 750",
  ].join("\n");

  const rows = parseBulkCustomersText(input, [], "group");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    lineNumber: 2,
    name: "Ramesh General Store",
    phone: null,
    whatsappGroup: "Ramesh Daily Bills",
    billTargetType: "group",
    openingBalance: 1200,
    error: null,
    duplicateWarning: null,
  });
  assert.equal(rows[1].whatsappGroup, null);
  assert.equal(rows[1].billTargetType, "group");
  assert.equal(rows[1].openingBalance, 750);
  assert.equal(rows[1].error, null);
});
