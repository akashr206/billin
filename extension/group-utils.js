(function (root) {
  "use strict";

  /**
   * Normalize a WhatsApp group title for case-insensitive, whitespace-tolerant comparisons.
   * @param {string} raw
   * @returns {string}
   */
  function normalizeGroupName(raw) {
    if (typeof raw !== "string") return "";
    return raw.trim().replace(/\s+/g, " ").toLowerCase();
  }

  /**
   * Parse and validate a target WhatsApp Group name.
   * @param {string} raw
   */
  function parseTargetGroup(raw) {
    const trimmed = typeof raw === "string" ? raw.trim() : "";
    const normalized = normalizeGroupName(trimmed);
    if (!normalized) {
      throw new Error("WhatsApp group name is required.");
    }
    if (trimmed.length > 128) {
      throw new Error("WhatsApp group name must be 128 characters or fewer.");
    }
    return {
      raw: trimmed,
      normalized
    };
  }

  /**
   * Check whether a candidate chat row or header title matches the target group name.
   * Checks the full string as well as individual non-empty lines (e.g. header innerText).
   * @param {string} candidateTitle
   * @param {{ raw: string, normalized: string }} target
   * @returns {boolean}
   */
  function doesGroupTitleMatch(candidateTitle, target) {
    if (typeof candidateTitle !== "string" || !candidateTitle || !target?.normalized) {
      return false;
    }
    if (normalizeGroupName(candidateTitle) === target.normalized) {
      return true;
    }
    const lines = candidateTitle.split(/\r?\n/);
    for (const line of lines) {
      if (normalizeGroupName(line) === target.normalized) {
        return true;
      }
    }
    return false;
  }

  const api = {
    normalizeGroupName,
    parseTargetGroup,
    doesGroupTitleMatch
  };

  root.BillinGroupUtils = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
