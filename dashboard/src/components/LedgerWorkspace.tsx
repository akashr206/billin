"use client";

import {
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  computeBillAmountsForDay,
  formatWhatsAppBillMessage,
} from "@/lib/bill-message.mjs";
import {
  computeSheetTotals,
  formatDayHeader,
  formatMonthKey,
  getMaxEditableDay,
  getMonthTitle,
  isFutureLedgerDate,
  parseCellNumericInput,
  serializeMonthCsv,
  type CustomerMonthRow,
} from "@/lib/ledger-math.mjs";
import {
  openWaMeGroupShareSync,
  openWaMeSync,
  resolveEffectiveChannel,
  useWhatsAppConfig,
} from "@/lib/whatsapp-client";
import { BackupRestoreModal } from "./BackupRestoreModal";
import { QuickAddCustomerModal } from "./QuickAddCustomerModal";
import { InlineCustomerModal } from "./ledger/InlineCustomerPopover";
import { LedgerBanners, LedgerLoadErrorCard } from "./ledger/LedgerAlerts";
import { LedgerMonthTabs } from "./ledger/LedgerMonthTabs";
import { LedgerSheetSkeleton } from "./ledger/LedgerSheetSkeleton";
import { LedgerTable } from "./ledger/LedgerTable";
import { LedgerToolbar } from "./ledger/LedgerToolbar";
import { MobileEditBar } from "./ledger/MobileEditBar";
import { WhatsAppSettingsModal } from "./ledger/WhatsAppSettingsModal";
import { ZeroBillConfirmModal } from "./ledger/ZeroBillConfirmModal";
import {
  getNextEditingTarget,
  type NavigationDirection,
} from "./ledger/navigation";
import type { EditableField, EditingTarget } from "./ledger/types";
import { useLedgerDispatches } from "./ledger/useLedgerDispatches";
import { useLedgerMutations } from "./ledger/useLedgerMutations";
import { useLedgerSheet } from "./ledger/useLedgerSheet";

export function LedgerWorkspace() {
  const {
    period,
    todayPeriod,
    year,
    month,
    daysInMonth,
    computedPrevLabel,
    prevMonthHasEntries,
    yearOptions,
    isAtMinMonth,
    isViewingCurrentMonth,
    requestKey,
    loading,
    rows,
    lastBackupAt,
    loadError,
    setLoadedState,
    switchPeriod,
    stepMonth,
    triggerReload,
  } = useLedgerSheet();

  const { deliveryMode, countryCode } = useWhatsAppConfig();

  const [searchQuery, setSearchQuery] = useState("");
  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [draftValue, setDraftValue] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [addCustomerOpen, setAddCustomerOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [waSettingsState, setWaSettingsState] = useState<{
    open: boolean;
    notice: string | null;
  }>({ open: false, notice: null });
  const [inlineEditState, setInlineEditState] = useState<{
    customer: CustomerMonthRow | null;
    sendAfterSave: boolean;
  }>({ customer: null, sendAfterSave: false });

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const todayHeaderRef = useRef<HTMLTableCellElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipNextBlurRef = useRef(false);
  const pendingScrollToTodayRef = useRef(true);

  const maxEditableDay = useMemo(
    () => getMaxEditableDay(year, month, todayPeriod),
    [year, month, todayPeriod]
  );

  const {
    pendingSaveCount,
    failedSaves,
    lastSavedAt,
    pendingCustomers,
    failedCustomerAdds,
    retryFailedSaves,
    applyCellValues,
    computeAndApplyPaidFull,
    handleAddCustomer,
    handleEditCustomer,
    retryFailedCustomerAdd,
    dismissFirstFailedCustomerAdd,
  } = useLedgerMutations({
    period,
    todayPeriod,
    daysInMonth,
    maxEditableDay,
    requestKey,
    rows,
    setLoadedState,
    scrollerRef,
  });

  const handleRequestPhone = useCallback((customer: CustomerMonthRow) => {
    setInlineEditState({ customer, sendAfterSave: true });
  }, []);

  const handleRequireExtensionSetup = useCallback((reason: string) => {
    setWaSettingsState({ open: true, notice: reason });
  }, []);

  const {
    billDay,
    setBillDay,
    dispatchesByCustomerId,
    draftingCustomerIds,
    billNotice,
    clearBillNotice,
    pendingMobileConfirm,
    dismissMobileConfirm,
    pendingZeroConfirm,
    dismissZeroConfirm,
    confirmSendZeroBill,
    sendBillForCustomer,
    markDispatchSent,
  } = useLedgerDispatches({
    period,
    todayPeriod,
    maxEditableDay,
    onRequestPhone: handleRequestPhone,
    onRequireExtensionSetup: handleRequireExtensionSetup,
  });

  // Focus & select active cell input whenever editing target changes
  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const scrollToTodayColumn = useCallback((behavior: ScrollBehavior = "smooth") => {
    const scroller = scrollerRef.current;
    const th = todayHeaderRef.current;
    if (!scroller || !th) return;

    const indexTh = scroller.querySelector<HTMLElement>(
      "thead tr:first-child th:nth-child(1)"
    );
    const customerTh = scroller.querySelector<HTMLElement>(
      "thead tr:first-child th:nth-child(2)"
    );
    // Sum widths rather than reading sticky customerTh.offsetLeft, which increases with scrollLeft
    const stickyLeftWidth =
      indexTh && customerTh
        ? indexTh.offsetWidth + customerTh.offsetWidth
        : 328;
    const availableWidth = Math.max(0, scroller.clientWidth - stickyLeftWidth);
    const targetLeft = Math.max(
      0,
      th.offsetLeft -
        stickyLeftWidth -
        Math.max(24, (availableWidth - th.offsetWidth) / 3)
    );
    scroller.scrollTo({ left: targetLeft, behavior });
  }, []);

  // Automatically scroll to today's column when opening the app on the current month
  useEffect(() => {
    if (
      loading ||
      loadError ||
      !period ||
      !todayPeriod ||
      period.year !== todayPeriod.year ||
      period.month !== todayPeriod.month ||
      !pendingScrollToTodayRef.current
    ) {
      return;
    }

    pendingScrollToTodayRef.current = false;
    const rafId = window.requestAnimationFrame(() => {
      scrollToTodayColumn("auto");
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loading, loadError, period, todayPeriod, scrollToTodayColumn]);

  const visibleRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        (r.phone && r.phone.toLowerCase().includes(query))
    );
  }, [rows, searchQuery]);

  const totals = useMemo(
    () => computeSheetTotals(visibleRows, daysInMonth),
    [visibleRows, daysInMonth]
  );

  const isPrevClosingYesterday = Boolean(
    todayPeriod &&
      todayPeriod.year === year &&
      todayPeriod.month === month &&
      todayPeriod.day === 1
  );

  const dayHeaders = useMemo(() => {
    let yesterdayPeriod: { year: number; month: number; day: number } | null =
      null;
    if (todayPeriod) {
      const yDate = new Date(
        Date.UTC(todayPeriod.year, todayPeriod.month - 1, todayPeriod.day - 1)
      );
      yesterdayPeriod = {
        year: yDate.getUTCFullYear(),
        month: yDate.getUTCMonth() + 1,
        day: yDate.getUTCDate(),
      };
    }

    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const meta = formatDayHeader(year, month, day);
      const isToday =
        todayPeriod !== null &&
        todayPeriod.year === year &&
        todayPeriod.month === month &&
        todayPeriod.day === day;
      const isYesterday =
        yesterdayPeriod !== null &&
        yesterdayPeriod.year === year &&
        yesterdayPeriod.month === month &&
        yesterdayPeriod.day === day;
      const isFuture = isFutureLedgerDate(year, month, day, todayPeriod);
      return { day, ...meta, isToday, isYesterday, isFuture };
    });
  }, [daysInMonth, year, month, todayPeriod]);

  const handleSwitchPeriod = useCallback(
    (next: { year: number; month: number }) => {
      setEditing(null);
      setValidationError(null);
      switchPeriod(next);
    },
    [switchPeriod]
  );

  const handleStepMonth = useCallback(
    (delta: number) => {
      setEditing(null);
      setValidationError(null);
      stepMonth(delta);
    },
    [stepMonth]
  );

  const handleReload = useCallback(() => {
    setEditing(null);
    setValidationError(null);
    triggerReload();
  }, [triggerReload]);

  function startEditingCell(
    customerId: string,
    day: number,
    field: EditableField,
    currentVal: number
  ) {
    if (day > maxEditableDay) return;
    skipNextBlurRef.current = false;
    setValidationError(null);
    setEditing({ customerId, day, field });
    setDraftValue(currentVal === 0 ? "" : String(currentVal));
  }

  function handleFillPaidFull(customerId: string, day: number) {
    if (!computeAndApplyPaidFull(customerId, day)) {
      skipNextBlurRef.current = false;
      return;
    }

    const nextTarget = getNextEditingTarget(
      { customerId, day, field: "paid" },
      "enter-down",
      visibleRows,
      maxEditableDay
    );
    setValidationError(null);
    if (nextTarget) {
      focusCellTarget(nextTarget);
    } else {
      setEditing(null);
    }
  }

  function commitActiveEdit(): boolean {
    if (!editing || !period) return true;

    const parsed = parseCellNumericInput(draftValue);
    if (!parsed.ok) {
      setValidationError(parsed.error);
      return false;
    }

    const { customerId, day, field } = editing;
    const targetRow = rows.find((r) => r.customerId === customerId);
    const targetDay = targetRow?.days[day - 1];
    if (!targetRow || !targetDay) {
      setEditing(null);
      return true;
    }

    const prevValue = targetDay[field];
    const nextValue = parsed.value;
    if (prevValue === nextValue) {
      setEditing(null);
      setValidationError(null);
      return true;
    }

    const nextAmount = field === "amount" ? nextValue : targetDay.amount;
    const nextPaid = field === "paid" ? nextValue : targetDay.paid;

    applyCellValues(customerId, day, nextAmount, nextPaid);
    setEditing(null);
    setValidationError(null);
    return true;
  }

  function focusCellTarget(nextTarget: EditingTarget) {
    const nextRow = visibleRows.find(
      (r) => r.customerId === nextTarget.customerId
    );
    const cellVal =
      nextRow?.days[nextTarget.day - 1]?.[nextTarget.field] ?? 0;
    startEditingCell(
      nextTarget.customerId,
      nextTarget.day,
      nextTarget.field,
      cellVal
    );
  }

  function handleEnterAmountForZeroBill(row: CustomerMonthRow, day: number) {
    dismissZeroConfirm();
    const targetDay = row.days[day - 1];
    startEditingCell(row.customerId, day, "amount", targetDay?.amount ?? 0);
    window.requestAnimationFrame(() => {
      inputRef.current?.scrollIntoView({
        block: "nearest",
        inline: "center",
        behavior: "smooth",
      });
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }

  function stepEditingCell(
    direction: NavigationDirection,
    keepOpenAtEdge: boolean
  ) {
    if (!editing) return;
    const nextTarget = getNextEditingTarget(
      editing,
      direction,
      visibleRows,
      maxEditableDay
    );

    if (keepOpenAtEdge && !nextTarget) {
      return;
    }

    skipNextBlurRef.current = true;
    if (commitActiveEdit()) {
      if (nextTarget) {
        focusCellTarget(nextTarget);
      }
    } else {
      skipNextBlurRef.current = false;
    }
  }

  function handleCellKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!editing) return;

    if (editing.field === "paid" && (event.key === "f" || event.key === "F")) {
      event.preventDefault();
      skipNextBlurRef.current = true;
      handleFillPaidFull(editing.customerId, editing.day);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      skipNextBlurRef.current = true;
      setValidationError(null);
      setEditing(null);
      return;
    }

    const keyDirectionMap: Record<string, NavigationDirection> = {
      Tab: event.shiftKey ? "prev-col" : "next-col",
      Enter: event.shiftKey ? "enter-up" : "enter-down",
      ArrowDown: "down",
      ArrowUp: "up",
      ArrowLeft: "left",
      ArrowRight: "right",
    };

    const direction = keyDirectionMap[event.key];
    if (!direction) return;

    event.preventDefault();
    stepEditingCell(direction, event.key.startsWith("Arrow"));
  }

  function jumpToToday() {
    if (!todayPeriod) return;
    if (!isViewingCurrentMonth) {
      pendingScrollToTodayRef.current = true;
      handleSwitchPeriod({ year: todayPeriod.year, month: todayPeriod.month });
    } else {
      scrollToTodayColumn("smooth");
    }
  }

  function handleExportCsv() {
    if (!period) return;
    const csv = serializeMonthCsv({
      year: period.year,
      month: period.month,
      daysInMonth,
      prevMonthLabel: computedPrevLabel,
      rows: visibleRows,
      totals,
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `billin-ledger-${formatMonthKey(period.year, period.month)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function handleDownloadJsonBackup() {
    const link = document.createElement("a");
    link.href = "/api/backup/export";
    link.download = "";
    document.body.appendChild(link);
    link.click();
    link.remove();
    const nowIso = new Date().toISOString();
    setLoadedState((prev) =>
      prev ? { ...prev, lastBackupAt: nowIso } : prev
    );
  }

  async function handleSaveInlineCustomer(
    customerId: string,
    updates: {
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: "phone" | "group";
      openingBalance?: number;
    },
    andSend: boolean
  ) {
    // Synchronously validate & open wa.me if mobile mode + sendAfterSave + today has activity
    const channel = resolveEffectiveChannel(deliveryMode);
    const activeTarget =
      updates.billTargetType === "group" ? updates.whatsappGroup : updates.phone;
    let openedMobileWindow = false;
    if (andSend && channel === "wa_me" && activeTarget && billDay) {
      const existingRow = rows.find((r) => r.customerId === customerId);
      if (existingRow) {
        const amounts = computeBillAmountsForDay(existingRow, billDay);
        if (amounts.todayAmount > 0 || amounts.todayPaid > 0) {
          const messageText = formatWhatsAppBillMessage(amounts);
          if (updates.billTargetType === "group") {
            openWaMeGroupShareSync(messageText);
          } else {
            openWaMeSync(activeTarget, messageText, countryCode);
          }
          openedMobileWindow = true;
        }
      }
    }

    const updatedRow = await handleEditCustomer(customerId, updates);
    if (andSend && updatedRow) {
      void sendBillForCustomer(updatedRow, {
        skipWindowOpen: openedMobileWindow,
      });
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-zinc-100 text-zinc-900">
      <LedgerToolbar
        period={period}
        year={year}
        month={month}
        yearOptions={yearOptions}
        isAtMinMonth={isAtMinMonth}
        isViewingCurrentMonth={isViewingCurrentMonth}
        billDay={billDay}
        maxEditableDay={maxEditableDay}
        onSelectBillDay={setBillDay}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onStepMonth={handleStepMonth}
        onSelectYear={(nextYear) =>
          handleSwitchPeriod({ year: nextYear, month: period?.month ?? 12 })
        }
        onJumpToToday={jumpToToday}
        onOpenAddCustomer={() => setAddCustomerOpen(true)}
        onOpenWhatsAppSettings={() =>
          setWaSettingsState({ open: true, notice: null })
        }
        onDownloadJsonBackup={handleDownloadJsonBackup}
        onExportCsv={handleExportCsv}
        onOpenRestore={() => setRestoreOpen(true)}
        lastBackupAt={lastBackupAt}
      />

      <LedgerBanners
        validationError={validationError}
        billNotice={billNotice}
        pendingMobileConfirm={pendingMobileConfirm}
        failedSaves={failedSaves}
        failedCustomerAdds={failedCustomerAdds}
        onClearBillNotice={clearBillNotice}
        onConfirmMobileSent={(dispatchId, customerId) =>
          void markDispatchSent(dispatchId, customerId)
        }
        onDismissMobileConfirm={dismissMobileConfirm}
        onRetryFailedSaves={retryFailedSaves}
        onRetryFailedCustomerAdd={retryFailedCustomerAdd}
        onDismissFailedCustomerAdd={dismissFirstFailedCustomerAdd}
      />

      <div className="relative flex flex-1 min-h-0 flex-col">
        <div
          ref={scrollerRef}
          className="relative flex-1 overflow-auto overscroll-contain bg-white"
        >
          {loading ? (
            <LedgerSheetSkeleton
              monthTitle={
                period ? getMonthTitle(period.year, period.month) : "sheet"
              }
              prevMonthLabel={computedPrevLabel}
              isPrevClosingYesterday={isPrevClosingYesterday}
              dayHeaders={dayHeaders}
            />
          ) : loadError ? (
            <LedgerLoadErrorCard error={loadError} onRetry={handleReload} />
          ) : (
            <LedgerTable
              prevMonthLabel={computedPrevLabel}
              isPrevClosingYesterday={isPrevClosingYesterday}
              hideFutureBalances={Boolean(
                todayPeriod &&
                  (year > todayPeriod.year ||
                    (year === todayPeriod.year && month > todayPeriod.month)) &&
                  !prevMonthHasEntries
              )}
              daysInMonth={daysInMonth}
              dayHeaders={dayHeaders}
              totalCustomerCount={rows.length}
              visibleRows={visibleRows}
              pendingCustomers={pendingCustomers}
              totals={totals}
              todayHeaderRef={todayHeaderRef}
              editing={editing}
              draftValue={draftValue}
              inputRef={inputRef}
              skipNextBlurRef={skipNextBlurRef}
              dispatchesByCustomerId={dispatchesByCustomerId}
              draftingCustomerIds={draftingCustomerIds}
              canSendBill={billDay !== null}
              onDraftChange={setDraftValue}
              onStartEdit={startEditingCell}
              onSendBill={(row) => void sendBillForCustomer(row)}
              onMarkDispatchSent={(dispatchId, customerId) =>
                void markDispatchSent(dispatchId, customerId)
              }
              onEditCustomer={(row) =>
                setInlineEditState({ customer: row, sendAfterSave: false })
              }
              onCommit={commitActiveEdit}
              onKeyDown={handleCellKeyDown}
            />
          )}
        </div>

        {loading && (
          <div className="pointer-events-none absolute bottom-5 inset-x-0 z-30 flex justify-center px-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/95 px-4 py-1.5 text-xs font-medium text-zinc-700 shadow-sm backdrop-blur-xs">
              <span
                className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>
                Loading{" "}
                {period ? getMonthTitle(period.year, period.month) : "sheet"}…
              </span>
            </div>
          </div>
        )}
      </div>

      <MobileEditBar
        editing={editing}
        year={year}
        month={month}
        visibleRows={visibleRows}
        onFillPaidFull={(customerId, day) => {
          skipNextBlurRef.current = true;
          handleFillPaidFull(customerId, day);
        }}
        onStepDirection={(direction) =>
          stepEditingCell(
            direction,
            direction === "left" || direction === "right"
          )
        }
        onDone={() => {
          skipNextBlurRef.current = true;
          if (!commitActiveEdit()) {
            skipNextBlurRef.current = false;
          }
        }}
      />

      <LedgerMonthTabs
        year={year}
        activeMonth={period?.month}
        onSelectMonth={(tabMonth) =>
          handleSwitchPeriod({ year: period?.year ?? year, month: tabMonth })
        }
        pendingSaveCount={pendingSaveCount}
        failedSaves={failedSaves}
        lastSavedAt={lastSavedAt}
        onRetryFailedSaves={retryFailedSaves}
      />

      <QuickAddCustomerModal
        open={addCustomerOpen}
        onClose={() => setAddCustomerOpen(false)}
        onSubmitCustomer={handleAddCustomer}
      />

      <InlineCustomerModal
        customer={inlineEditState.customer}
        sendAfterSave={inlineEditState.sendAfterSave}
        onClose={() =>
          setInlineEditState({ customer: null, sendAfterSave: false })
        }
        onSaveCustomer={handleSaveInlineCustomer}
      />

      <WhatsAppSettingsModal
        open={waSettingsState.open}
        notice={waSettingsState.notice}
        onClose={() => setWaSettingsState({ open: false, notice: null })}
      />

      <ZeroBillConfirmModal
        pending={pendingZeroConfirm}
        onCancel={dismissZeroConfirm}
        onEnterAmount={handleEnterAmountForZeroBill}
        onSendAnyway={confirmSendZeroBill}
      />

      <BackupRestoreModal
        open={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        onRestored={async () => {
          handleReload();
        }}
      />
    </div>
  );
}
