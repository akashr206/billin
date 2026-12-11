"use client";

import type { KeyboardEvent } from "react";
import { formatMoneyDisplay } from "@/lib/ledger-math.mjs";
import type { EditableField } from "./types";

function getBalanceToneClass(
    value: number,
    activeToday: boolean,
    isYesterday: boolean,
): string {
    const weight = isYesterday ? " font-semibold" : "";
    if (value < 0) {
        return `${activeToday || isYesterday ? "text-emerald-700" : "text-emerald-700/80"}${weight}`;
    }
    if (value === 0) {
        return `${activeToday || isYesterday ? "text-zinc-600" : "text-zinc-400"}${weight}`;
    }
    return `${isYesterday ? "text-zinc-950" : activeToday ? "text-zinc-900" : "text-zinc-600"}${weight}`;
}

interface DayCellsProps {
    customerId: string;
    dayCell: { day: number; amount: number; paid: number; balance: number };
    todayBg: string;
    isFuture: boolean;
    isYesterday: boolean;
    activeToday: boolean;
    isEditingAmt: boolean;
    isEditingPaid: boolean;
    draftValue: string;
    inputRef: React.RefObject<HTMLInputElement | null>;
    skipNextBlurRef: React.MutableRefObject<boolean>;
    onDraftChange: (value: string) => void;
    onStartEdit: (
        customerId: string,
        day: number,
        field: EditableField,
        currentVal: number,
    ) => void;
    onCommit: () => boolean;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function DayCells({
    customerId,
    dayCell,
    todayBg,
    isFuture,
    isYesterday,
    activeToday,
    isEditingAmt,
    isEditingPaid,
    draftValue,
    inputRef,
    skipNextBlurRef,
    onDraftChange,
    onStartEdit,
    onCommit,
    onKeyDown,
}: DayCellsProps) {
    const cellBg = isFuture ? "bg-zinc-100/75" : todayBg;
    const cursorClass = isFuture ? "cursor-not-allowed" : "cursor-cell";
    const futureTitle = isFuture ? "Future dates cannot be edited" : undefined;

    return (
        <>
            {/* Amount Cell */}
            <td
                data-cell-key={`${customerId}:${dayCell.day}:amount`}
                title={futureTitle}
                onClick={() => {
                    if (!isFuture && !isEditingAmt) {
                        onStartEdit(
                            customerId,
                            dayCell.day,
                            "amount",
                            dayCell.amount,
                        );
                    }
                }}
                className={`w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] ${cursorClass} border-b border-r border-zinc-200 p-0 text-right font-mono tabular-nums ${cellBg}`}
            >
                {isEditingAmt && !isFuture ? (
                    <input
                        ref={inputRef}
                        type="text"
                        inputMode="decimal"
                        aria-label={`Day ${dayCell.day} amount`}
                        value={draftValue}
                        onChange={(e) => onDraftChange(e.target.value)}
                        onKeyDown={onKeyDown}
                        onBlur={() => {
                            if (skipNextBlurRef.current) {
                                skipNextBlurRef.current = false;
                                return;
                            }
                            onCommit();
                        }}
                        className="h-[45px] sm:h-[41px] w-full scroll-mt-[76px] scroll-mb-[56px] scroll-ml-[198px] sm:scroll-ml-[334px] bg-white px-2 sm:px-2.5 text-right font-mono text-base sm:text-sm text-zinc-950 outline-none"
                    />
                ) : (
                    <div
                        className={`flex h-[45px] sm:h-[41px] items-center justify-end px-2 sm:px-2.5 text-xs sm:text-sm ${
                            isFuture ? "text-zinc-400" : "text-zinc-900"
                        }`}
                    >
                        {formatMoneyDisplay(dayCell.amount, {
                            blankIfZero: true,
                        })}
                    </div>
                )}
            </td>

            {/* Paid Cell */}
            <td
                data-cell-key={`${customerId}:${dayCell.day}:paid`}
                title={futureTitle}
                onClick={() => {
                    if (!isFuture && !isEditingPaid) {
                        onStartEdit(
                            customerId,
                            dayCell.day,
                            "paid",
                            dayCell.paid,
                        );
                    }
                }}
                className={`relative w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] ${cursorClass} border-b border-r border-zinc-200 p-0 text-right font-mono tabular-nums ${cellBg}`}
            >
                {isEditingPaid && !isFuture ? (
                    <>
                        <input
                            ref={inputRef}
                            type="text"
                            inputMode="decimal"
                            aria-label={`Day ${dayCell.day} paid`}
                            value={draftValue}
                            onChange={(e) => onDraftChange(e.target.value)}
                            onKeyDown={onKeyDown}
                            onBlur={() => {
                                if (skipNextBlurRef.current) {
                                    skipNextBlurRef.current = false;
                                    return;
                                }
                                onCommit();
                            }}
                            className="h-[45px] sm:h-[41px] w-full scroll-mt-[76px] scroll-mb-[56px] scroll-ml-[198px] sm:scroll-ml-[334px] bg-white px-2 sm:px-2.5 text-right font-mono text-base sm:text-sm text-emerald-700 outline-none"
                        />
                    </>
                ) : (
                    <div
                        className={`flex h-[45px] sm:h-[41px] items-center justify-end px-2 sm:px-2.5 text-xs sm:text-sm ${
                            isFuture ? "text-zinc-400" : "text-emerald-700"
                        }`}
                    >
                        {formatMoneyDisplay(dayCell.paid, {
                            blankIfZero: true,
                        })}
                    </div>
                )}
            </td>

            {/* Auto-calculated Running Balance Cell */}
            <td
                className={`w-[88px] min-w-[88px] sm:w-[104px] sm:min-w-[104px] border-b border-b-zinc-200 border-r-2 border-r-zinc-500 ${
                    isFuture ? "bg-zinc-100/75 text-zinc-400" : "bg-zinc-50/75"
                } px-2 sm:px-2.5 text-right font-mono tabular-nums text-xs sm:text-sm ${
                    isFuture
                        ? "text-zinc-400"
                        : getBalanceToneClass(
                              dayCell.balance,
                              activeToday,
                              isYesterday,
                          )
                }`}
            >
                {isFuture ? "" : formatMoneyDisplay(dayCell.balance)}
            </td>
        </>
    );
}

export function SkeletonDayCells({
    isToday,
    isFuture,
}: {
    isToday: boolean;
    isFuture: boolean;
}) {
    const cellBg = isFuture
        ? "bg-zinc-100/75"
        : isToday
          ? "bg-emerald-50/45"
          : "bg-white";
    const balBg = isFuture ? "bg-zinc-100/75" : "bg-zinc-50/75";

    return (
        <>
            <td
                className={`w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] border-b border-r border-zinc-200 px-2 sm:px-2.5 ${cellBg}`}
            >
                {!isFuture && (
                    <div className="ml-auto h-3 w-10 animate-pulse rounded bg-zinc-200/75" />
                )}
            </td>
            <td
                className={`w-[78px] min-w-[78px] sm:w-[92px] sm:min-w-[92px] border-b border-r border-zinc-200 px-2 sm:px-2.5 ${cellBg}`}
            >
                {!isFuture && (
                    <div className="ml-auto h-3 w-10 animate-pulse rounded bg-zinc-200/75" />
                )}
            </td>
            <td
                className={`w-[88px] min-w-[88px] sm:w-[104px] sm:min-w-[104px] border-b border-b-zinc-200 border-r-2 border-r-zinc-500 px-2 sm:px-2.5 ${balBg}`}
            >
                {!isFuture && (
                    <div className="ml-auto h-3 w-12 animate-pulse rounded bg-zinc-200" />
                )}
            </td>
        </>
    );
}

export function TotalDayCells({
    amount,
    paid,
    balance,
    isFuture,
}: {
    amount: number;
    paid: number;
    balance: number;
    isFuture: boolean;
}) {
    return (
        <>
            <td className="sticky bottom-0 z-20 border-t-2 border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-zinc-800">
                {isFuture
                    ? ""
                    : formatMoneyDisplay(amount, { blankIfZero: true })}
            </td>
            <td className="sticky bottom-0 z-20 border-t-2 border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-emerald-700">
                {isFuture
                    ? ""
                    : formatMoneyDisplay(paid, { blankIfZero: true })}
            </td>
            <td className="sticky bottom-0 z-20 border-t-2 border-t-zinc-300 border-r-2 border-r-zinc-500 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-zinc-950">
                {isFuture ? "" : formatMoneyDisplay(balance)}
            </td>
        </>
    );
}
