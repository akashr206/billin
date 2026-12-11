"use client";

import { useMemo } from "react";
import { isBeforeMinLedgerMonth } from "@/lib/ledger-math.mjs";
import type { FailedSave } from "./types";

const MONTH_TABS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

interface LedgerMonthTabsProps {
  year: number;
  activeMonth: number | undefined;
  onSelectMonth: (month: number) => void;
  pendingSaveCount: number;
  failedSaves: FailedSave[];
  lastSavedAt: string | null;
  onRetryFailedSaves: () => void;
}

export function LedgerMonthTabs({
  year,
  activeMonth,
  onSelectMonth,
  pendingSaveCount,
  failedSaves,
  lastSavedAt,
  onRetryFailedSaves,
}: LedgerMonthTabsProps) {
  const visibleMonthTabs = useMemo(() => {
    return MONTH_TABS.map((label, idx) => ({ label, month: idx + 1 })).filter(
      (item) => !isBeforeMinLedgerMonth(year, item.month)
    );
  }, [year]);

  return (
    <footer className="flex items-center justify-between gap-2 sm:gap-3 border-t border-zinc-300 bg-zinc-200/80 px-2 sm:px-3 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <div
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        role="tablist"
        aria-label="Month sheets"
      >
        {visibleMonthTabs.map(({ label, month: tabMonth }) => {
          const isActive = activeMonth === tabMonth;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectMonth(tabMonth)}
              className={`shrink-0 whitespace-nowrap rounded-b-md px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm transition ${
                isActive
                  ? "border-t-2 border-t-emerald-600 bg-white font-semibold text-emerald-700 shadow-xs"
                  : "text-zinc-600 hover:bg-zinc-300/60"
              }`}
            >
              {label} {year}
            </button>
          );
        })}
      </div>

      <div className="shrink-0 whitespace-nowrap px-1.5 sm:px-2 text-xs text-zinc-500">
        {pendingSaveCount > 0 ? (
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-600">
            <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
            Saving ({pendingSaveCount})...
          </span>
        ) : failedSaves.length > 0 ? (
          <button
            type="button"
            onClick={onRetryFailedSaves}
            className="font-medium text-red-600 underline"
          >
            {failedSaves.length} save failed — Retry
          </button>
        ) : lastSavedAt ? (
          <span className="font-medium text-emerald-700">
            Saved {lastSavedAt}
          </span>
        ) : (
          <span>Synced</span>
        )}
      </div>
    </footer>
  );
}
