import { roundMoney } from "./ledger-math.mjs";

function splitCsvLine(line) {
  const fields = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function splitCustomerLine(line) {
  if (line.includes("\t")) {
    return line.split("\t").map((part) => part.trim());
  }
  if (line.includes("|")) {
    return line.split("|").map((part) => part.trim());
  }
  if (line.includes(",")) {
    return splitCsvLine(line);
  }

  // Fallback for space-separated lines ending in a phone number (contiguous/hyphenated or grouped like +91 98765 43210)
  const phoneTailMatch = line.match(
    /^(.*?)\s+(\+?\d{1,3}[\s-]\d{4,6}[\s-]\d{4,6}|\+?\d[\d-]{5,15}\d)(?:\s+([-+]?[\d,]+(?:\.\d+)?))?$/
  );
  if (phoneTailMatch) {
    const digitsCount = phoneTailMatch[2].replace(/\D+/g, "").length;
    if (digitsCount >= 7 && digitsCount <= 15 && phoneTailMatch[1].trim()) {
      return [
        phoneTailMatch[1].trim(),
        phoneTailMatch[2].trim(),
        (phoneTailMatch[3] ?? "").trim(),
      ];
    }
  }

  return [line.trim()];
}

function isHeaderRow(fields) {
  const col0 = (fields[0] ?? "").trim().toLowerCase();
  const col1 = (fields[1] ?? "").trim().toLowerCase();
  const col2 = (fields[2] ?? "").trim().toLowerCase();

  const looksLikeNameHeader =
    col0 === "name" ||
    col0 === "customer" ||
    col0 === "customer name" ||
    col0 === "party name";
  if (!looksLikeNameHeader) return false;

  if (fields.length === 1) return true;

  const looksLikePhoneOrBal =
    col1 === "" ||
    /(phone|mobile|whatsapp|group|contact|number|bal|balance)/i.test(col1) ||
    /(bal|balance|opening|closing|amount)/i.test(col2);
  return looksLikePhoneOrBal;
}

function parseBalanceValue(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[₹,\s]/g, "")
    .replace(/^rs\.?/i, "")
    .trim();

  if (!cleaned) {
    return { ok: true, value: 0 };
  }

  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { ok: false, error: `Invalid balance "${raw}"` };
  }
  return { ok: true, value: roundMoney(num) };
}

/**
 * Parse pasted text (Excel TSV, CSV, pipe-delimited, or line-by-line) into structured customer rows.
 */
export function parseBulkCustomersText(
  rawText,
  existingNames = [],
  targetType = "phone"
) {
  const billTargetType = targetType === "group" ? "group" : "phone";
  const existingSet = new Set(
    existingNames.map((n) => String(n).trim().toLowerCase()).filter(Boolean)
  );
  const seenBatchNames = new Set();
  const lines = String(rawText ?? "").split(/\r?\n/);
  const rows = [];
  let checkedHeader = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const trimmed = lines[idx].trim();
    if (!trimmed) continue;

    const fields = splitCustomerLine(trimmed);
    if (!checkedHeader) {
      checkedHeader = true;
      if (isHeaderRow(fields)) {
        continue;
      }
    }

    const name = (fields[0] ?? "").trim();
    const rawTarget = (fields[1] ?? "").trim();
    const rawBalance = fields[2] ?? "";

    let phone = null;
    let whatsappGroup = null;
    let balanceInput = rawBalance;

    if (billTargetType === "group") {
      whatsappGroup = rawTarget || null;
      if (fields.length === 2 && rawTarget) {
        const cleanedNum = rawTarget.replace(/[₹,\s]/g, "").replace(/^rs\.?/i, "");
        if (/^[-+]?\d+(?:\.\d+)?$/.test(cleanedNum)) {
          whatsappGroup = null;
          balanceInput = rawTarget;
        }
      }
    } else {
      // If 2 columns: treat as Phone only when it matches phone format (7-15 digits, no currency/decimal signs);
      // otherwise interpret column 2 as Closing Balance so "Alpha, 750" and "Beta, abc" behave predictably.
      phone = rawTarget || null;
      if (fields.length === 2 && rawTarget) {
        const digitCount = rawTarget.replace(/\D+/g, "").length;
        const looksLikePhone =
          /^\+?[\d\s()-]+$/.test(rawTarget) &&
          digitCount >= 7 &&
          digitCount <= 15 &&
          !rawTarget.includes(".");
        if (!looksLikePhone) {
          phone = null;
          balanceInput = rawTarget;
        }
      }
    }

    const parsedBal = parseBalanceValue(balanceInput);
    const phoneDigits = phone ? phone.replace(/\D+/g, "").length : 0;
    const phoneError =
      billTargetType === "phone" && phone && (phoneDigits < 7 || phoneDigits > 15)
        ? `Invalid phone "${phone}"`
        : null;

    const lowerName = name.toLowerCase();
    const isDuplicateExisting = lowerName ? existingSet.has(lowerName) : false;
    const isDuplicateInBatch = lowerName ? seenBatchNames.has(lowerName) : false;
    if (lowerName) seenBatchNames.add(lowerName);

    let error = null;
    if (!name) {
      error = "Customer name is required.";
    } else if (phoneError) {
      error = phoneError;
    } else if (!parsedBal.ok) {
      error = parsedBal.error;
    }

    rows.push({
      lineNumber: idx + 1,
      name,
      phone,
      whatsappGroup,
      billTargetType,
      openingBalance: parsedBal.ok ? parsedBal.value : 0,
      error,
      duplicateWarning: isDuplicateExisting
        ? "Already exists"
        : isDuplicateInBatch
        ? "Duplicate in list"
        : null,
    });
  }

  return rows;
}
