"use client";

import type { CustomerMonthRow } from "@/lib/ledger-math.mjs";
import { formatDayHeader } from "@/lib/ledger-math.mjs";
import type { NavigationDirection } from "./navigation";
import type { EditingTarget } from "./types";

interface MobileEditBarProps {
  editing: EditingTarget | null;
  year: number;
  month: number;
  visibleRows: CustomerMonthRow[];
  onFillPaidFull: (customerId: string, day: number) => void;
  onStepDirection: (direction: NavigationDirection) => void;
  onDone: () => void;
}

export function MobileEditBar({
  editing,
  year,
  month,
  visibleRows,
  onFillPaidFull,
  onStepDirection,
  onDone,
}: MobileEditBarProps) {
  if (!editing) return null;

  const activeRow = visibleRows.find(
    (r) => r.customerId === editing.customerId
  );
  const dayLabel = formatDayHeader(year, month, editing.day).dateLabel;

  return (
    <div className="sm:hidden flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-2.5 py-2">
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-semibold text-zinc-900">
          {activeRow?.name ?? "Editing"}
        </div>
        <div className="text-[11px] text-zinc-500">
          {dayLabel} · {editing.field === "amount" ? "Amount" : "Paid"}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {editing.field === "paid" && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onFillPaidFull(editing.customerId, editing.day)}
            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 active:bg-emerald-100"
          >
            Paid Full
          </button>
        )}

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onStepDirection("left")}
          aria-label="Previous cell"
          className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 active:bg-zinc-100"
        >
          ←
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onStepDirection("right")}
          aria-label="Next cell right"
          className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 active:bg-zinc-100"
        >
          →
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onStepDirection("enter-down")}
          className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 active:bg-zinc-100"
        >
          Next ↓
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onDone}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white active:bg-emerald-700"
        >
          Done
        </button>
      </div>
    </div>
  );
}
