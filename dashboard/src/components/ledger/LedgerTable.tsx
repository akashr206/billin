"use client";

import { type KeyboardEvent, useLayoutEffect, useRef } from "react";
import type { CustomerMonthRow, SheetTotals } from "@/lib/ledger-math.mjs";
import {
  LedgerCustomerRow,
  LedgerTotalsFooter,
  PendingCustomerSkeletonRow,
} from "./LedgerCustomerRow";
import { LedgerTableHeader } from "./LedgerTableHeader";
import type {
  BillDispatchRecord,
  DayHeaderMeta,
  EditableField,
  EditingTarget,
  PendingCustomerRow,
} from "./types";

interface LedgerTableProps {
  prevMonthLabel: string;
  isPrevClosingYesterday: boolean;
  hideFutureBalances: boolean;
  daysInMonth: number;
  dayHeaders: DayHeaderMeta[];
  totalCustomerCount: number;
  visibleRows: CustomerMonthRow[];
  pendingCustomers: PendingCustomerRow[];
  totals: SheetTotals;
  todayHeaderRef: React.RefObject<HTMLTableCellElement | null>;
  editing: EditingTarget | null;
  draftValue: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  skipNextBlurRef: React.MutableRefObject<boolean>;
  dispatchesByCustomerId: Record<string, BillDispatchRecord>;
  draftingCustomerIds: Set<string>;
  canSendBill: boolean;
  onDraftChange: (value: string) => void;
  onStartEdit: (
    customerId: string,
    day: number,
    field: EditableField,
    currentVal: number
  ) => void;
  onSendBill: (row: CustomerMonthRow) => void;
  onMarkDispatchSent: (dispatchId: string, customerId: string) => void;
  onEditCustomer: (row: CustomerMonthRow) => void;
  onCommit: () => boolean;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function LedgerTable({
  prevMonthLabel,
  isPrevClosingYesterday,
  hideFutureBalances,
  daysInMonth,
  dayHeaders,
  totalCustomerCount,
  visibleRows,
  pendingCustomers,
  totals,
  todayHeaderRef,
  editing,
  draftValue,
  inputRef,
  skipNextBlurRef,
  dispatchesByCustomerId,
  draftingCustomerIds,
  canSendBill,
  onDraftChange,
  onStartEdit,
  onSendBill,
  onMarkDispatchSent,
  onEditCustomer,
  onCommit,
  onKeyDown,
}: LedgerTableProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const focusRingRef = useRef<HTMLDivElement | null>(null);
  const hadFocusRef = useRef(false);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const ring = focusRingRef.current;
    if (!wrapper || !ring) return;

    if (!editing) {
      hadFocusRef.current = false;
      ring.style.opacity = "0";
      return;
    }

    const cellKey = `${editing.customerId}:${editing.day}:${editing.field}`;
    const td = wrapper.querySelector<HTMLElement>(
      `[data-cell-key="${CSS.escape(cellKey)}"]`
    );
    if (!td) {
      hadFocusRef.current = false;
      ring.style.opacity = "0";
      return;
    }

    const wrapRect = wrapper.getBoundingClientRect();
    const tdRect = td.getBoundingClientRect();
    const x = tdRect.left - wrapRect.left;
    const y = tdRect.top - wrapRect.top;
    const width = tdRect.width;
    const height = tdRect.height;

    if (!hadFocusRef.current) {
      ring.style.transition = "none";
      ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ring.style.width = `${width}px`;
      ring.style.height = `${height}px`;
      void ring.offsetWidth;
      ring.style.transition = "";
      ring.style.opacity = "1";
      hadFocusRef.current = true;
    } else {
      ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      ring.style.width = `${width}px`;
      ring.style.height = `${height}px`;
      ring.style.opacity = "1";
    }
  }, [editing, visibleRows]);

  return (
    <div ref={wrapperRef} className="relative w-max min-w-full">
      <div
        ref={focusRingRef}
        aria-hidden="true"
        className="ledger-focus-ring pointer-events-none absolute left-0 top-0 z-[5] border-2 border-emerald-600 opacity-0"
      />

      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <LedgerTableHeader
          prevMonthLabel={prevMonthLabel}
          isPrevClosingYesterday={isPrevClosingYesterday}
          dayHeaders={dayHeaders}
          todayHeaderRef={todayHeaderRef}
        />

        <tbody>
          {visibleRows.length === 0 && pendingCustomers.length === 0 ? (
            <tr>
              <td
                colSpan={3 + daysInMonth * 3 + 3}
                className="border-b border-zinc-200 px-6 py-16 text-center text-base text-zinc-500"
              >
                {totalCustomerCount === 0
                  ? 'No customers yet. Click "+ Add Customer" in the top bar to start your sheet.'
                  : "No customers match your filter."}
              </td>
            </tr>
          ) : (
            <>
              {visibleRows.map((row, rowIndex) => (
                <LedgerCustomerRow
                  key={row.customerId}
                  row={row}
                  rowIndex={rowIndex}
                  isPrevClosingYesterday={isPrevClosingYesterday}
                  hideFutureBalances={hideFutureBalances}
                  dayHeaders={dayHeaders}
                  editing={editing}
                  draftValue={draftValue}
                  inputRef={inputRef}
                  skipNextBlurRef={skipNextBlurRef}
                  dispatch={dispatchesByCustomerId[row.customerId]}
                  isDraftingBill={draftingCustomerIds.has(row.customerId)}
                  canSendBill={canSendBill}
                  onDraftChange={onDraftChange}
                  onStartEdit={onStartEdit}
                  onSendBill={onSendBill}
                  onMarkDispatchSent={onMarkDispatchSent}
                  onEditCustomer={onEditCustomer}
                  onCommit={onCommit}
                  onKeyDown={onKeyDown}
                />
              ))}

              {pendingCustomers.map((pending) => (
                <PendingCustomerSkeletonRow
                  key={pending.tempId}
                  pending={pending}
                  dayHeaders={dayHeaders}
                />
              ))}
            </>
          )}
        </tbody>

        {visibleRows.length > 0 && (
          <LedgerTotalsFooter
            rowCount={visibleRows.length}
            totals={totals}
            hideFutureBalances={hideFutureBalances}
            dayHeaders={dayHeaders}
          />
        )}
      </table>
    </div>
  );
}
