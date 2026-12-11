"use client";

import type { DayHeaderMeta } from "./types";

interface LedgerTableHeaderProps {
  prevMonthLabel: string;
  isPrevClosingYesterday: boolean;
  dayHeaders: DayHeaderMeta[];
  todayHeaderRef: React.RefObject<HTMLTableCellElement | null>;
}

export function LedgerTableHeader({
  prevMonthLabel,
  isPrevClosingYesterday,
  dayHeaders,
  todayHeaderRef,
}: LedgerTableHeaderProps) {
  return (
    <thead>
      {/* Header Tier 1: Frozen Left Headers + Date Group Headers + Month Summary */}
      <tr className="h-[38px]">
        <th
          rowSpan={2}
          className="sticky left-0 top-0 z-30 w-[30px] min-w-[30px] max-w-[30px] sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] border-b border-r border-zinc-300 bg-zinc-100 px-1 sm:px-2 text-center text-xs font-medium text-zinc-500"
        >
          #
        </th>
        <th
          rowSpan={2}
          className="sticky left-[30px] sm:left-[52px] top-0 z-30 w-[162px] min-w-[162px] max-w-[162px] sm:w-[276px] sm:min-w-[276px] sm:max-w-[276px] border-b border-r-2 border-zinc-300 bg-zinc-100 px-2 sm:px-3 text-left text-xs sm:text-sm font-semibold text-zinc-900 shadow-[3px_0_6px_-3px_rgba(0,0,0,0.12)]"
        >
          Customer Name
        </th>
        <th
          rowSpan={2}
          title="Closing balance from the last day of the previous month"
          className={`sticky top-0 z-20 w-[92px] min-w-[92px] max-w-[92px] sm:w-[124px] sm:min-w-[124px] sm:max-w-[124px] border-b border-b-zinc-300 border-r-2 border-r-zinc-500 bg-zinc-100 px-2 sm:px-3 text-right text-xs sm:text-sm text-zinc-800 ${
            isPrevClosingYesterday ? "font-semibold text-zinc-950" : "font-medium"
          }`}
        >
          <div>{prevMonthLabel} Bal</div>
          <div className="text-[11px] font-normal text-zinc-500">
            Prev Closing
          </div>
        </th>

        {dayHeaders.map((dh) => (
          <th
            key={dh.day}
            ref={dh.isToday ? todayHeaderRef : undefined}
            colSpan={3}
            title={
              dh.isFuture
                ? "Future date — editing locked"
                : dh.isToday
                ? "Today"
                : undefined
            }
            className={`sticky top-0 z-20 border-b border-b-zinc-300 border-r-2 border-r-zinc-500 px-3 text-center text-sm font-semibold ${
              dh.isToday
                ? "bg-emerald-100 text-emerald-900"
                : dh.isFuture
                ? "bg-zinc-100/70 text-zinc-400"
                : "bg-zinc-100 text-zinc-800"
            }`}
          >
            <span>{dh.dateLabel}</span>{" "}
            <span className="text-xs font-normal opacity-75">
              ({dh.weekday})
            </span>
            {dh.isToday && (
              <span className="ml-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Today
              </span>
            )}
          </th>
        ))}

        <th
          colSpan={3}
          className="sticky top-0 z-20 border-b border-zinc-300 bg-zinc-200/80 px-3 text-center text-sm font-semibold text-zinc-900"
        >
          Month Summary
        </th>
      </tr>

      {/* Header Tier 2: Sub-columns (Amt | Paid | Bal) per Date */}
      <tr className="h-[32px]">
        {dayHeaders.map((dh) => (
          <DaySubHeaders
            key={`sub-${dh.day}`}
            isToday={dh.isToday}
            isYesterday={dh.isYesterday}
            isFuture={dh.isFuture}
          />
        ))}
        <th className="sticky top-[38px] z-20 w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right text-xs font-medium text-zinc-700">
          Total Amt
        </th>
        <th className="sticky top-[38px] z-20 w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right text-xs font-medium text-zinc-700">
          Total Paid
        </th>
        <th className="sticky top-[38px] z-20 w-[98px] min-w-[98px] sm:w-[124px] sm:min-w-[124px] border-b border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right text-xs font-medium text-zinc-700">
          Closing Bal
        </th>
      </tr>
    </thead>
  );
}

function DaySubHeaders({
  isToday,
  isYesterday,
  isFuture,
}: {
  isToday: boolean;
  isYesterday: boolean;
  isFuture: boolean;
}) {
  const bg = isToday
    ? "bg-emerald-50 text-emerald-800"
    : isFuture
    ? "bg-zinc-50/70 text-zinc-400"
    : "bg-zinc-50 text-zinc-600";
  return (
    <>
      <th
        className={`sticky top-[38px] z-20 w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] border-b border-r border-zinc-200 px-2 sm:px-2.5 text-right text-xs font-medium ${bg}`}
      >
        Amt
      </th>
      <th
        className={`sticky top-[38px] z-20 w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] border-b border-r border-zinc-200 px-2 sm:px-2.5 text-right text-xs font-medium ${bg}`}
      >
        Paid
      </th>
      <th
        className={`sticky top-[38px] z-20 w-[88px] min-w-[88px] sm:w-[104px] sm:min-w-[104px] border-b border-b-zinc-300 border-r-2 border-r-zinc-500 px-2 sm:px-2.5 text-right text-xs ${
          isYesterday ? "font-semibold text-zinc-950" : "font-medium"
        } ${bg}`}
      >
        Bal
      </th>
    </>
  );
}
