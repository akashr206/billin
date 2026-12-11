import type { CustomerMonthRow } from "@/lib/ledger-math.mjs";
import type { EditableField, EditingTarget } from "./types";

export type NavigationDirection =
  | "next-col"
  | "prev-col"
  | "down"
  | "up"
  | "left"
  | "right"
  | "enter-down"
  | "enter-up";

/**
 * Resolve the next editable cell for spreadsheet keyboard navigation,
 * returning null at sheet boundaries.
 */
export function getNextEditingTarget(
  current: EditingTarget,
  direction: NavigationDirection,
  visibleRows: CustomerMonthRow[],
  maxEditableDay: number
): EditingTarget | null {
  const rowIdx = visibleRows.findIndex(
    (r) => r.customerId === current.customerId
  );
  if (rowIdx === -1) return null;

  let nextRowIdx = rowIdx;
  let nextDay = current.day;
  let nextField: EditableField = current.field;
  let moved = false;

  if (direction === "down") {
    if (rowIdx + 1 < visibleRows.length) {
      nextRowIdx = rowIdx + 1;
      moved = true;
    }
  } else if (direction === "up") {
    if (rowIdx > 0) {
      nextRowIdx = rowIdx - 1;
      moved = true;
    }
  } else if (direction === "right") {
    if (current.field === "amount") {
      nextField = "paid";
      moved = true;
    } else if (current.day < maxEditableDay) {
      nextField = "amount";
      nextDay = current.day + 1;
      moved = true;
    }
  } else if (direction === "left") {
    if (current.field === "paid") {
      nextField = "amount";
      moved = true;
    } else if (current.day > 1) {
      nextField = "paid";
      nextDay = current.day - 1;
      moved = true;
    }
  } else if (direction === "enter-down") {
    if (rowIdx + 1 < visibleRows.length) {
      nextRowIdx = rowIdx + 1;
      moved = true;
    } else if (current.field === "amount") {
      nextRowIdx = 0;
      nextField = "paid";
      moved = true;
    } else if (current.day < maxEditableDay) {
      nextRowIdx = 0;
      nextDay = current.day + 1;
      nextField = "amount";
      moved = true;
    }
  } else if (direction === "enter-up") {
    if (rowIdx > 0) {
      nextRowIdx = rowIdx - 1;
      moved = true;
    } else if (current.field === "paid") {
      nextRowIdx = visibleRows.length - 1;
      nextField = "amount";
      moved = true;
    } else if (current.day > 1) {
      nextRowIdx = visibleRows.length - 1;
      nextDay = current.day - 1;
      nextField = "paid";
      moved = true;
    }
  } else if (direction === "next-col") {
    if (current.field === "amount") {
      nextField = "paid";
      moved = true;
    } else if (current.day < maxEditableDay) {
      nextField = "amount";
      nextDay = current.day + 1;
      moved = true;
    } else if (rowIdx + 1 < visibleRows.length && maxEditableDay >= 1) {
      nextRowIdx = rowIdx + 1;
      nextDay = 1;
      nextField = "amount";
      moved = true;
    }
  } else if (direction === "prev-col") {
    if (current.field === "paid") {
      nextField = "amount";
      moved = true;
    } else if (current.day > 1) {
      nextField = "paid";
      nextDay = current.day - 1;
      moved = true;
    } else if (rowIdx > 0 && maxEditableDay >= 1) {
      nextRowIdx = rowIdx - 1;
      nextDay = maxEditableDay;
      nextField = "paid";
      moved = true;
    }
  }

  if (!moved) return null;

  const nextRow = visibleRows[nextRowIdx];
  if (!nextRow) return null;

  return {
    customerId: nextRow.customerId,
    day: nextDay,
    field: nextField,
  };
}
