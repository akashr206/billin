"use client";

import type { KeyboardEvent } from "react";
import {
    formatMoneyDisplay,
    getCustomerBillTarget,
    type CustomerMonthRow,
    type SheetTotals,
} from "@/lib/ledger-math.mjs";
import { DayCells, SkeletonDayCells, TotalDayCells } from "./LedgerDayCells";
import type {
    BillDispatchRecord,
    DayHeaderMeta,
    EditableField,
    EditingTarget,
    PendingCustomerRow,
} from "./types";

interface LedgerCustomerRowProps {
    row: CustomerMonthRow;
    rowIndex: number;
    isPrevClosingYesterday: boolean;
    hideFutureBalances: boolean;
    dayHeaders: DayHeaderMeta[];
    editing: EditingTarget | null;
    draftValue: string;
    inputRef: React.RefObject<HTMLInputElement | null>;
    skipNextBlurRef: React.MutableRefObject<boolean>;
    dispatch?: BillDispatchRecord;
    isDraftingBill: boolean;
    canSendBill: boolean;
    onDraftChange: (value: string) => void;
    onStartEdit: (
        customerId: string,
        day: number,
        field: EditableField,
        currentVal: number,
    ) => void;
    onSendBill: (row: CustomerMonthRow) => void;
    onMarkDispatchSent: (dispatchId: string, customerId: string) => void;
    onEditCustomer: (row: CustomerMonthRow) => void;
    onCommit: () => boolean;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function LedgerCustomerRow({
    row,
    rowIndex,
    isPrevClosingYesterday,
    hideFutureBalances,
    dayHeaders,
    editing,
    draftValue,
    inputRef,
    skipNextBlurRef,
    dispatch,
    isDraftingBill,
    canSendBill,
    onDraftChange,
    onStartEdit,
    onSendBill,
    onMarkDispatchSent,
    onEditCustomer,
    onCommit,
    onKeyDown,
}: LedgerCustomerRowProps) {
    const isSent = dispatch?.status === "sent";
    const isDrafted = dispatch?.status === "drafted";
    const billTarget = getCustomerBillTarget(row);

    return (
        <tr className="group h-[46px] sm:h-[42px] hover:bg-zinc-50">
            {/* Frozen # */}
            <td className="sticky left-0 z-10 w-[30px] min-w-[30px] max-w-[30px] sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] border-b border-r border-zinc-200 bg-white group-hover:bg-zinc-50 px-1 sm:px-2 text-center font-mono text-[11px] sm:text-xs text-zinc-400">
                {rowIndex + 1}
            </td>

            {/* Frozen Customer Name + Inline Edit + 1-Click WhatsApp */}
            <td className="sticky left-[30px] sm:left-[52px] z-10 w-[162px] min-w-[162px] max-w-[162px] sm:w-[276px] sm:min-w-[276px] sm:max-w-[276px] border-b border-r-2 border-zinc-300 bg-white group-hover:bg-zinc-50 px-1.5 sm:px-3 shadow-[3px_0_6px_-3px_rgba(0,0,0,0.08)]">
                <div className="flex items-center justify-between gap-1">
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => onEditCustomer(row)}
                                title="Edit customer details"
                                className="truncate text-left text-[13px] sm:text-sm font-medium text-zinc-900 hover:text-emerald-700"
                            >
                                {row.name}
                            </button>
                            <button
                                type="button"
                                onClick={() => onEditCustomer(row)}
                                aria-label={`Edit ${row.name}`}
                                title="Edit customer"
                                className="hidden sm:inline-flex shrink-0 rounded p-0.5 text-zinc-400 opacity-0 transition hover:bg-zinc-200/60 hover:text-zinc-700 group-hover:opacity-100 focus:opacity-100"
                            >
                                <PencilIcon />
                            </button>
                        </div>
                        {billTarget.value && (
                            <div className="truncate text-[10px] sm:text-[11px] text-zinc-400">
                                {billTarget.type === "group" ? (
                                    <span className="inline-flex items-center gap-1 font-sans text-zinc-500">
                                        <span className="rounded bg-zinc-100 px-1 py-px text-[9px] font-medium uppercase tracking-wide text-zinc-600">
                                            Group
                                        </span>
                                        <span className="truncate">
                                            {billTarget.value}
                                        </span>
                                    </span>
                                ) : (
                                    <span className="font-mono">
                                        {billTarget.value}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {canSendBill && (
                        <div className="flex shrink-0 items-center gap-1">
                            {isSent && (
                                <span
                                    title={
                                        dispatch.sentAt
                                            ? `Sent at ${new Date(dispatch.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                                            : "Bill sent"
                                    }
                                    className="inline-flex items-center rounded bg-emerald-50 px-1 sm:px-1.5 py-0.5 text-[9px] sm:text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200"
                                >
                                    <span>✓</span>
                                </span>
                            )}

                            {isDrafted && dispatch && (
                                <div className="inline-flex items-center overflow-hidden rounded bg-amber-50 ring-1 ring-amber-200">
                                    <span className="hidden sm:inline px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                                        Drafted
                                    </span>
                                    <span className="sm:hidden px-1 py-0.5 text-[9px] font-medium text-amber-800">
                                        Draft
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onMarkDispatchSent(
                                                dispatch.id,
                                                row.customerId,
                                            )
                                        }
                                        title="Mark bill as Sent"
                                        aria-label={`Mark ${row.name} bill as sent`}
                                        className="border-l border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                    >
                                        ✓
                                    </button>
                                </div>
                            )}

                            <button
                                type="button"
                                disabled={isDraftingBill}
                                onClick={() => onSendBill(row)}
                                title={
                                    !billTarget.value
                                        ? `Add WhatsApp destination & send bill to ${row.name}`
                                        : isSent || isDrafted
                                          ? `Re-open WhatsApp bill for ${row.name}`
                                          : billTarget.type === "group"
                                            ? `Draft WhatsApp bill in group "${billTarget.value}"`
                                            : `Draft WhatsApp bill for ${row.name}`
                                }
                                aria-label={`Send WhatsApp bill to ${row.name}`}
                                className={`inline-flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-md transition ${
                                    isDraftingBill
                                        ? "bg-emerald-50 text-emerald-600"
                                        : !billTarget.value
                                          ? "text-zinc-400 hover:bg-amber-50 hover:text-amber-700"
                                          : isSent
                                            ? "text-emerald-600/70 hover:bg-emerald-50 hover:text-emerald-700"
                                            : "text-emerald-600 hover:bg-emerald-50"
                                }`}
                            >
                                {isDraftingBill ? (
                                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
                                ) : (
                                    <WhatsAppIcon />
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </td>

            {/* Scrollable Previous Month Balance (right before Day 1) */}
            <td
                className={`w-[92px] min-w-[92px] max-w-[92px] sm:w-[124px] sm:min-w-[124px] sm:max-w-[124px] border-b border-b-zinc-200 border-r-2 border-r-zinc-500 bg-zinc-50/95 group-hover:bg-zinc-100 px-2 sm:px-3 text-right font-mono tabular-nums text-xs sm:text-sm ${
                    isPrevClosingYesterday
                        ? "font-semibold text-zinc-950"
                        : "text-zinc-800"
                }`}
            >
                {hideFutureBalances
                    ? ""
                    : formatMoneyDisplay(row.prevMonthBalance)}
            </td>

            {/* Day 1..N (Amount | Paid | Balance) */}
            {row.days.map((dayCell, idx) => {
                const dh = dayHeaders[idx];
                const isEditingAmt =
                    editing?.customerId === row.customerId &&
                    editing?.day === dayCell.day &&
                    editing?.field === "amount";
                const isEditingPaid =
                    editing?.customerId === row.customerId &&
                    editing?.day === dayCell.day &&
                    editing?.field === "paid";
                const activeToday = dayCell.amount > 0 || dayCell.paid > 0;
                const todayBg = dh.isToday ? "bg-emerald-50/45" : "";

                return (
                    <DayCells
                        key={`${row.customerId}-${dayCell.day}`}
                        customerId={row.customerId}
                        dayCell={dayCell}
                        todayBg={todayBg}
                        isFuture={dh.isFuture}
                        isYesterday={dh.isYesterday}
                        activeToday={activeToday}
                        isEditingAmt={isEditingAmt}
                        isEditingPaid={isEditingPaid}
                        draftValue={draftValue}
                        inputRef={inputRef}
                        skipNextBlurRef={skipNextBlurRef}
                        onDraftChange={onDraftChange}
                        onStartEdit={onStartEdit}
                        onCommit={onCommit}
                        onKeyDown={onKeyDown}
                    />
                );
            })}

            {/* Month Summary Columns */}
            <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-zinc-800">
                {hideFutureBalances ? "" : formatMoneyDisplay(row.totalAmount)}
            </td>
            <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5 text-right font-mono tabular-nums text-xs sm:text-sm text-emerald-700">
                {hideFutureBalances ? "" : formatMoneyDisplay(row.totalPaid)}
            </td>
            <td
                className={`w-[98px] min-w-[98px] sm:w-[124px] sm:min-w-[124px] border-b border-zinc-200 bg-zinc-50/90 px-2 sm:px-2.5 text-right font-mono tabular-nums text-xs sm:text-sm ${
                    row.closingBalance < 0
                        ? "text-emerald-700"
                        : "text-zinc-900"
                }`}
            >
                {hideFutureBalances
                    ? ""
                    : formatMoneyDisplay(row.closingBalance)}
            </td>
        </tr>
    );
}

export function PendingCustomerSkeletonRow({
    pending,
    dayHeaders,
}: {
    pending: PendingCustomerRow;
    dayHeaders: DayHeaderMeta[];
}) {
    return (
        <tr
            className="h-[46px] sm:h-[42px] bg-white"
            aria-busy="true"
            aria-label={`Adding ${pending.name}`}
        >
            <td className="sticky left-0 z-10 w-[30px] min-w-[30px] max-w-[30px] sm:w-[52px] sm:min-w-[52px] sm:max-w-[52px] border-b border-r border-zinc-200 bg-white px-1 sm:px-2">
                <div className="mx-auto h-3 w-4 animate-pulse rounded bg-zinc-200" />
            </td>
            <td className="sticky left-[30px] sm:left-[52px] z-10 w-[162px] min-w-[162px] max-w-[162px] sm:w-[276px] sm:min-w-[276px] sm:max-w-[276px] border-b border-r-2 border-zinc-300 bg-white px-1.5 sm:px-3 shadow-[3px_0_6px_-3px_rgba(0,0,0,0.08)]">
                <div className="h-3.5 w-28 sm:w-36 animate-pulse rounded bg-zinc-200" />
                {pending.phone && (
                    <div className="mt-1.5 h-2.5 w-20 sm:w-24 animate-pulse rounded bg-zinc-200/70" />
                )}
            </td>
            <td className="w-[92px] min-w-[92px] max-w-[92px] sm:w-[124px] sm:min-w-[124px] sm:max-w-[124px] border-b border-b-zinc-200 border-r-2 border-r-zinc-500 bg-zinc-50/95 px-2 sm:px-3">
                <div className="ml-auto h-3.5 w-14 animate-pulse rounded bg-zinc-200" />
            </td>

            {dayHeaders.map((dh) => (
                <SkeletonDayCells
                    key={`${pending.tempId}-${dh.day}`}
                    isToday={dh.isToday}
                    isFuture={dh.isFuture}
                />
            ))}

            <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-12 animate-pulse rounded bg-zinc-200" />
            </td>
            <td className="w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] border-b border-r border-zinc-200 bg-zinc-50/60 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-12 animate-pulse rounded bg-zinc-200" />
            </td>
            <td className="w-[98px] min-w-[98px] sm:w-[124px] sm:min-w-[124px] border-b border-zinc-200 bg-zinc-50/90 px-2 sm:px-2.5">
                <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-zinc-200" />
            </td>
        </tr>
    );
}

export function LedgerTotalsFooter({
    rowCount,
    totals,
    hideFutureBalances,
    dayHeaders,
}: {
    rowCount: number;
    totals: SheetTotals;
    hideFutureBalances: boolean;
    dayHeaders: DayHeaderMeta[];
}) {
    return (
        <tfoot>
            <tr className="h-[44px] sm:h-[42px] font-semibold text-xs sm:text-sm">
                <td className="sticky bottom-0 left-0 z-30 border-t-2 border-r border-zinc-300 bg-zinc-100 px-1 sm:px-2 text-center text-xs text-zinc-500">
                    Σ
                </td>
                <td className="sticky bottom-0 left-[30px] sm:left-[52px] z-30 border-t-2 border-r-2 border-zinc-300 bg-zinc-100 px-1.5 sm:px-3 text-left text-xs sm:text-sm text-zinc-900 shadow-[3px_0_6px_-3px_rgba(0,0,0,0.12)]">
                    Totals ({rowCount})
                </td>
                <td className="sticky bottom-0 z-20 border-t-2 border-t-zinc-300 border-r-2 border-r-zinc-500 bg-zinc-100 px-2 sm:px-3 text-right font-mono tabular-nums text-zinc-900">
                    {hideFutureBalances
                        ? ""
                        : formatMoneyDisplay(totals.prevMonthBalance)}
                </td>

                {totals.days.map((dayTotal, idx) => (
                    <TotalDayCells
                        key={`total-${dayTotal.day}`}
                        amount={dayTotal.amount}
                        paid={dayTotal.paid}
                        balance={dayTotal.balance}
                        isFuture={dayHeaders[idx]?.isFuture ?? false}
                    />
                ))}

                <td className="sticky bottom-0 z-20 border-t-2 border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-zinc-900">
                    {hideFutureBalances
                        ? ""
                        : formatMoneyDisplay(totals.totalAmount)}
                </td>
                <td className="sticky bottom-0 z-20 border-t-2 border-r border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-emerald-700">
                    {hideFutureBalances
                        ? ""
                        : formatMoneyDisplay(totals.totalPaid)}
                </td>
                <td className="sticky bottom-0 z-20 border-t-2 border-zinc-300 bg-zinc-100 px-2 sm:px-2.5 text-right font-mono tabular-nums text-zinc-950">
                    {hideFutureBalances
                        ? ""
                        : formatMoneyDisplay(totals.closingBalance)}
                </td>
            </tr>
        </tfoot>
    );
}

function WhatsAppIcon() {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
            aria-hidden="true"
        >
            <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
            <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
        </svg>
    );
}

function PencilIcon() {
    return (
        <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-3.5 w-3.5"
            aria-hidden="true"
        >
            <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
        </svg>
    );
}
