"use client";

import { useRef } from "react";
import { SkeletonDayCells } from "./LedgerDayCells";
import { LedgerTableHeader } from "./LedgerTableHeader";
import type { DayHeaderMeta } from "./types";

const SKELETON_NAME_WIDTHS = [
  "w-28 sm:w-44",
  "w-24 sm:w-36",
  "w-32 sm:w-48",
  "w-24 sm:w-40",
  "w-28 sm:w-32",
  "w-32 sm:w-44",
  "w-24 sm:w-36",
  "w-28 sm:w-48",
  "w-24 sm:w-36",
  "w-28 sm:w-40",
];

const ROW_OPACITIES = [
  "opacity-100",
  "opacity-95",
  "opacity-90",
  "opacity-85",
  "opacity-75",
  "opacity-65",
  "opacity-55",
  "opacity-45",
  "opacity-35",
  "opacity-25",
];

interface LedgerSheetSkeletonProps {
  monthTitle: string;
  prevMonthLabel: string;
  isPrevClosingYesterday: boolean;
  dayHeaders: DayHeaderMeta[];
}

export function LedgerSheetSkeleton({
  monthTitle,
  prevMonthLabel,
  isPrevClosingYesterday,
  dayHeaders,
}: LedgerSheetSkeletonProps) {
  const noopTodayRef = useRef<HTMLTableCellElement | null>(null);

  return (
    <div
      className="relative min-h-full"
      role="status"
      aria-busy="true"
      aria-label={`Loading ${monthTitle} sheet`}
    >
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <LedgerTableHeader
          prevMonthLabel={prevMonthLabel}
          isPrevClosingYesterday={isPrevClosingYesterday}
          dayHeaders={dayHeaders}
          todayHeaderRef={noopTodayRef}
        />

        <tbody>
          {SKELETON_NAME_WIDTHS.map((nameWidth, rowIndex) => (
            <tr
              key={rowIndex}
              className={`h-[46px] sm:h-[42px] bg-white ${ROW_OPACITIES[rowIndex]}`}
            >
              {/* # */}
              <td className="sticky left-0 z-10 w-[30px] min-w-[30px] max-w-[30px] sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] border-b border-r border-zinc-200 bg-white px-1 sm:px-2 text-center font-mono text-[11px] sm:text-xs text-zinc-300 tabular-nums">
                {rowIndex + 1}
              </td>

              {/* Customer Name */}
              <td className="sticky left-[30px] sm:left-[52px] z-10 w-[162px] min-w-[162px] max-w-[162px] sm:w-[276px] sm:min-w-[276px] sm:max-w-[276px] border-b border-r-2 border-zinc-300 bg-white px-1.5 sm:px-3 shadow-[3px_0_6px_-3px_rgba(0,0,0,0.08)]">
                <div
                  className={`h-3.5 ${nameWidth} rounded bg-zinc-200 animate-pulse motion-reduce:animate-none`}
                  style={{ animationDelay: `${rowIndex * 45}ms` }}
                />
                {rowIndex % 2 === 0 && (
                  <div
                    className="mt-1.5 h-2.5 w-20 sm:w-24 rounded bg-zinc-100 animate-pulse motion-reduce:animate-none"
                    style={{ animationDelay: `${rowIndex * 45 + 60}ms` }}
                  />
                )}
              </td>

              {/* Prev Closing */}
              <td className="w-[92px] min-w-[92px] max-w-[92px] sm:w-[124px] sm:min-w-[124px] sm:max-w-[124px] border-b border-b-zinc-200 border-r-2 border-r-zinc-500 bg-zinc-50/95 px-2 sm:px-3">
                <div
                  className="ml-auto h-3.5 w-14 rounded bg-zinc-200 animate-pulse motion-reduce:animate-none"
                  style={{ animationDelay: `${rowIndex * 45}ms` }}
                />
              </td>

              {/* Daily Columns */}
              {dayHeaders.map((dh) => (
                <SkeletonDayCells
                  key={`skel-${rowIndex}-${dh.day}`}
                  isToday={dh.isToday}
                  isFuture={dh.isFuture}
                />
              ))}

              {/* Month Summary */}
              <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-12 rounded bg-zinc-200 animate-pulse motion-reduce:animate-none" />
              </td>
              <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-12 rounded bg-zinc-200 animate-pulse motion-reduce:animate-none" />
              </td>
              <td className="w-[98px] min-w-[98px] sm:w-[124px] sm:min-w-[124px] border-b border-zinc-200 bg-zinc-50/90 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-16 rounded bg-zinc-200 animate-pulse motion-reduce:animate-none" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
