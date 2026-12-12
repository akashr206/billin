(function (root) {
  "use strict";

  /**
   * Strip all non-digit characters from a phone string.
   * @param {string} raw
   * @returns {string}
   */
  function normalizeDigits(raw) {
    if (typeof raw !== "string") return "";
    return raw.replace(/\D+/g, "");
  }

  /**
   * Parse and validate a target customer phone number.
   * Returns canonical digits and a 10-digit local tail when available.
   * @param {string} raw
   */
  function parseTargetPhone(raw) {
    const digits = normalizeDigits(raw).replace(/^0+/, "");
    if (digits.length < 7 || digits.length > 15) {
      throw new Error("Enter a valid phone number (7 to 15 digits)");
    }
    return {
      raw: raw.trim(),
      digits,
      tail10: digits.length >= 10 ? digits.slice(-10) : digits
    };
  }

  /**
   * Check whether a candidate phone string observed in WhatsApp Web
   * matches the target phone (exact digits or trailing 10-digit match).
   * @param {string} candidateRaw
   * @param {{ digits: string, tail10: string }} target
   * @returns {boolean}
   */
  function doesPhoneMatch(candidateRaw, target) {
    const candidate = normalizeDigits(candidateRaw).replace(/^0+/, "");
    if (!candidate || candidate.length < 7) return false;

    if (candidate === target.digits) return true;

    // Allow country-code vs local-10-digit match only when one side has no country code (10 digits)
    // and both share the exact trailing 10 digits. If both include country codes (>10 digits),
    // require exact full-digit equality above.
    if (
      candidate.length >= 10 &&
      target.digits.length >= 10 &&
      (candidate.length === 10 || target.digits.length === 10)
    ) {
      return candidate.slice(-10) === target.tail10;
    }

    return false;
  }

  /**
   * Extract phone-like substrings from arbitrary UI text (headers, drawers, list items).
   * @param {string} text
   * @returns {string[]}
   */
  function extractPhoneCandidates(text) {
    if (typeof text !== "string" || !text) return [];
    const matches = text.match(/\+?\d[\d\s\-().]{5,20}\d/g);
    return matches ? matches.map((m) => m.trim()) : [];
  }

  const api = {
    normalizeDigits,
    parseTargetPhone,
    doesPhoneMatch,
    extractPhoneCandidates
  };

  root.BillinPhoneUtils = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
