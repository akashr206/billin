import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeBillAmountsForDay,
  formatWhatsAppBillMessage,
} from "@/lib/bill-message.mjs";
import {
  formatDayHeader,
  formatIsoDate,
  getCustomerBillTarget,
  type CustomerMonthRow,
} from "@/lib/ledger-math.mjs";
import type { PendingZeroBillConfirm } from "./ZeroBillConfirmModal";
import {
  connectExtensionEvents,
  openWaMeGroupShareSync,
  openWaMeSync,
  queryExtensionSentDispatches,
  resolveEffectiveChannel,
  sendBillToExtension,
  useWhatsAppConfig,
} from "@/lib/whatsapp-client";
import type {
  BillDispatchRecord,
  BillNotice,
  LedgerPeriod,
  TodayPeriod,
} from "./types";

interface UseLedgerDispatchesParams {
  period: LedgerPeriod | null;
  todayPeriod: TodayPeriod | null;
  maxEditableDay: number;
  onRequestPhone: (customer: CustomerMonthRow) => void;
  onRequireExtensionSetup: (reason: string) => void;
}

export function useLedgerDispatches({
  period,
  todayPeriod,
  maxEditableDay,
  onRequestPhone,
  onRequireExtensionSetup,
}: UseLedgerDispatchesParams) {
  const { extensionId, deliveryMode, countryCode } = useWhatsAppConfig();

  const [selectedBillDay, setSelectedBillDay] = useState<{
    monthKey: string;
    day: number;
  } | null>(null);

  const defaultBillDay = useMemo(() => {
    if (!period || maxEditableDay <= 0) return null;
    if (
      todayPeriod &&
      period.year === todayPeriod.year &&
      period.month === todayPeriod.month
    ) {
      return todayPeriod.day;
    }
    return maxEditableDay;
  }, [period, todayPeriod, maxEditableDay]);

  const activeMonthKey = period
    ? `${period.year}-${String(period.month).padStart(2, "0")}`
    : "";

  const billDay = useMemo(() => {
    if (maxEditableDay <= 0) return null;
    if (
      selectedBillDay &&
      selectedBillDay.monthKey === activeMonthKey &&
      selectedBillDay.day >= 1 &&
      selectedBillDay.day <= maxEditableDay
    ) {
      return selectedBillDay.day;
    }
    return defaultBillDay;
  }, [selectedBillDay, activeMonthKey, maxEditableDay, defaultBillDay]);

  const billDate = useMemo(() => {
    if (!period || !billDay) return null;
    return formatIsoDate(period.year, period.month, billDay);
  }, [period, billDay]);

  const setBillDay = useCallback(
    (day: number) => {
      if (!activeMonthKey) return;
      setSelectedBillDay({ monthKey: activeMonthKey, day });
    },
    [activeMonthKey]
  );

  const [dispatchesByCustomerId, setDispatchesByCustomerId] = useState<
    Record<string, BillDispatchRecord>
  >({});
  const [draftingCustomerIds, setDraftingCustomerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [billNotice, setBillNotice] = useState<BillNotice | null>(null);
  const [pendingMobileConfirm, setPendingMobileConfirm] = useState<{
    dispatchId: string;
    customerId: string;
    customerName: string;
  } | null>(null);
  const [pendingZeroConfirm, setPendingZeroConfirm] =
    useState<PendingZeroBillConfirm | null>(null);

  const hasLoadedDispatchesOnceRef = useRef(false);

  // Load latest dispatches for active billDate (debounced on rapid switches)
  useEffect(() => {
    if (!billDate) return;
    const delayMs = hasLoadedDispatchesOnceRef.current ? 200 : 0;
    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      fetch(`/api/bills/dispatches?date=${billDate}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) return;
          const data = (await response.json()) as {
            dispatches?: BillDispatchRecord[];
          };
          hasLoadedDispatchesOnceRef.current = true;
          const map: Record<string, BillDispatchRecord> = {};
          for (const item of data.dispatches ?? []) {
            map[item.customerId] = item;
          }
          setDispatchesByCustomerId(map);
        })
        .catch(() => undefined);
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [billDate]);

  const markDispatchSent = useCallback(
    async (
      dispatchId: string,
      customerId: string,
      verifiedPhone?: string | null
    ) => {
      const nowIso = new Date().toISOString();
      setDispatchesByCustomerId((prev) => {
        const existing = prev[customerId];
        if (!existing || existing.id !== dispatchId) return prev;
        return {
          ...prev,
          [customerId]: {
            ...existing,
            status: "sent",
            sentAt: existing.sentAt ?? nowIso,
            verifiedPhone: verifiedPhone ?? existing.verifiedPhone,
          },
        };
      });

      setPendingMobileConfirm((prev) =>
        prev && prev.dispatchId === dispatchId ? null : prev
      );

      try {
        const response = await fetch(`/api/bills/dispatches/${dispatchId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "sent",
            verifiedPhone: verifiedPhone ?? undefined,
          }),
        });
        if (response.ok) {
          const payload = (await response.json()) as {
            dispatch?: BillDispatchRecord;
          };
          if (payload.dispatch) {
            const updated = payload.dispatch;
            setDispatchesByCustomerId((prev) => ({
              ...prev,
              [updated.customerId]: updated,
            }));
          }
        }
      } catch {
        // Optimistic UI remains; user can also click Mark Sent if needed
      }
    },
    []
  );

  const activeDispatchesByCustomerId = useMemo(
    () => (billDate ? dispatchesByCustomerId : {}),
    [billDate, dispatchesByCustomerId]
  );

  const dispatchesRef = useRef(activeDispatchesByCustomerId);
  useEffect(() => {
    dispatchesRef.current = activeDispatchesByCustomerId;
  }, [activeDispatchesByCustomerId]);

  const hasDraftedExtensionDispatch = useMemo(
    () =>
      Object.values(activeDispatchesByCustomerId).some(
        (d) => d.status === "drafted" && d.channel === "extension"
      ),
    [activeDispatchesByCustomerId]
  );

  // Listen for real WhatsApp Web send events from Chrome extension
  useEffect(() => {
    const trimmedExtId = extensionId.trim();
    if (!trimmedExtId) return;

    const handleConfirmed = (event: {
      dispatchId: string;
      phone: string | null;
    }) => {
      const match = Object.values(dispatchesRef.current).find(
        (d) => d.id === event.dispatchId
      );
      if (match && match.status !== "sent") {
        void markDispatchSent(match.id, match.customerId, event.phone);
      }
    };

    return connectExtensionEvents(trimmedExtId, handleConfirmed);
  }, [extensionId, markDispatchSent]);

  // Catch up via session storage while any extension dispatch is still drafted
  useEffect(() => {
    const trimmedExtId = extensionId.trim();
    if (!trimmedExtId || !hasDraftedExtensionDispatch) return;

    let cancelled = false;

    const syncPendingDispatches = async () => {
      if (cancelled) return;
      const drafted = Object.values(dispatchesRef.current).filter(
        (d) => d.status === "drafted" && d.channel === "extension"
      );
      if (drafted.length === 0) return;
      const confirmed = await queryExtensionSentDispatches(
        trimmedExtId,
        drafted.map((d) => d.id)
      );
      if (cancelled) return;
      for (const item of confirmed) {
        const match = drafted.find((d) => d.id === item.dispatchId);
        if (match) {
          void markDispatchSent(match.id, match.customerId, item.phone);
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncPendingDispatches();
      }
    };

    void syncPendingDispatches();
    const intervalId = window.setInterval(() => {
      void syncPendingDispatches();
    }, 2500);
    window.addEventListener("focus", syncPendingDispatches);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncPendingDispatches);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [extensionId, hasDraftedExtensionDispatch, markDispatchSent]);

  const sendBillForCustomer = useCallback(
    async (
      row: CustomerMonthRow,
      options?: { skipWindowOpen?: boolean; bypassZeroCheck?: boolean }
    ) => {
      setBillNotice(null);

      if (!billDate || !billDay) {
        setBillNotice({
          kind: "error",
          text: "Future months cannot send bills.",
        });
        return;
      }

      const target = getCustomerBillTarget(row);
      if (!target.value) {
        onRequestPhone(row);
        return;
      }

      const amounts = computeBillAmountsForDay(row, billDay);
      const messageText = formatWhatsAppBillMessage(amounts);

      if (
        amounts.todayAmount === 0 &&
        amounts.todayPaid === 0 &&
        !options?.bypassZeroCheck
      ) {
        const billDateLabel = period
          ? formatDayHeader(period.year, period.month, billDay).dateLabel
          : billDate;
        setPendingZeroConfirm({
          row,
          monthKey: activeMonthKey,
          billDay,
          billDateLabel,
          messageText,
        });
        return;
      }

      const channel = resolveEffectiveChannel(deliveryMode);

      if (channel === "wa_me") {
        const dispatchId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : undefined;

        if (!options?.skipWindowOpen) {
          try {
            // Open wa.me synchronously inside click event so mobile browsers don't block it
            if (target.type === "group") {
              openWaMeGroupShareSync(messageText);
            } else {
              openWaMeSync(target.value, messageText, countryCode);
            }
          } catch (err) {
            setBillNotice({
              kind: "error",
              text:
                err instanceof Error
                  ? err.message
                  : "Enter a valid phone number for WhatsApp.",
            });
            return;
          }
        }

        if (target.type === "group") {
          setBillNotice({
            kind: "success",
            text: `Opened WhatsApp picker & copied bill for group "${target.value}". Select that group and tap Send.`,
          });
        }

        const nowIso = new Date().toISOString();
        if (dispatchId) {
          setDispatchesByCustomerId((prev) => ({
            ...prev,
            [row.customerId]: {
              id: dispatchId,
              customerId: row.customerId,
              billDate,
              ...amounts,
              messageText,
              channel: "wa_me",
              status: "drafted",
              verifiedPhone: target.type === "phone" ? target.value : null,
              targetType: target.type,
              targetLabel: target.value,
              draftedAt: nowIso,
              sentAt: null,
            },
          }));
          setPendingMobileConfirm({
            dispatchId,
            customerId: row.customerId,
            customerName:
              target.type === "group"
                ? `${row.name} (Group: ${target.value})`
                : row.name,
          });
        }

        fetch("/api/bills/dispatches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            id: dispatchId,
            customerId: row.customerId,
            billDate,
            ...amounts,
            messageText,
            channel: "wa_me",
            status: "drafted",
            verifiedPhone: target.type === "phone" ? target.value : null,
            targetType: target.type,
            targetLabel: target.value,
          }),
        })
          .then(async (response) => {
            if (!response.ok) return;
            const data = (await response.json()) as {
              dispatch?: BillDispatchRecord;
            };
            if (data.dispatch) {
              const saved = data.dispatch;
              setDispatchesByCustomerId((prev) => ({
                ...prev,
                [saved.customerId]: saved,
              }));
              setPendingMobileConfirm((prev) =>
                prev && prev.customerId === saved.customerId
                  ? { ...prev, dispatchId: saved.id }
                  : prev
              );
            }
          })
          .catch(() => undefined);
        return;
      }

      // Desktop Chrome Extension path
      const trimmedExtId = extensionId.trim();
      if (!trimmedExtId) {
        onRequireExtensionSetup(
          "Enter your Chrome Extension ID once to draft bills in WhatsApp Web, or switch to Direct wa.me mode."
        );
        return;
      }

      setDraftingCustomerIds((prev) => new Set(prev).add(row.customerId));
      try {
        const dispatchResp = await fetch("/api/bills/dispatches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: row.customerId,
            billDate,
            ...amounts,
            messageText,
            channel: "extension",
            status: "drafted",
            targetType: target.type,
            targetLabel: target.value,
          }),
        });
        const dispatchPayload = (await dispatchResp.json()) as {
          error?: string;
          dispatch?: BillDispatchRecord;
        };
        if (!dispatchResp.ok || !dispatchPayload.dispatch) {
          throw new Error(
            dispatchPayload.error || "Failed to log bill draft."
          );
        }

        const createdDispatch = dispatchPayload.dispatch;
        setDispatchesByCustomerId((prev) => ({
          ...prev,
          [row.customerId]: createdDispatch,
        }));

        const extResult = await sendBillToExtension({
          extensionId: trimmedExtId,
          targetType: target.type,
          phone: row.phone,
          groupName: row.whatsappGroup,
          message: messageText,
          dispatchId: createdDispatch.id,
        });

        setBillNotice({
          kind: "success",
          text:
            target.type === "group"
              ? `Bill drafted in WhatsApp Web group "${
                  extResult.verifiedGroup || extResult.contactName || target.value
                }". Verify and click Send in WhatsApp.`
              : `Bill drafted in WhatsApp Web for ${
                  extResult.contactName || row.name
                }. Verify and click Send in WhatsApp.`,
        });
      } catch (err) {
        setBillNotice({
          kind: "error",
          text:
            err instanceof Error
              ? err.message
              : "Failed to prepare bill in WhatsApp.",
        });
      } finally {
        setDraftingCustomerIds((prev) => {
          const next = new Set(prev);
          next.delete(row.customerId);
          return next;
        });
      }
    },
    [
      activeMonthKey,
      billDate,
      billDay,
      countryCode,
      deliveryMode,
      extensionId,
      onRequestPhone,
      onRequireExtensionSetup,
      period,
    ]
  );

  const visibleZeroConfirm = useMemo(() => {
    if (!pendingZeroConfirm || !billDay) return null;
    if (
      pendingZeroConfirm.monthKey !== activeMonthKey ||
      pendingZeroConfirm.billDay !== billDay
    ) {
      return null;
    }
    return pendingZeroConfirm;
  }, [pendingZeroConfirm, activeMonthKey, billDay]);

  const dismissZeroConfirm = useCallback(() => {
    setPendingZeroConfirm(null);
  }, []);

  const confirmSendZeroBill = useCallback(() => {
    if (!visibleZeroConfirm) return;
    const { row } = visibleZeroConfirm;
    setPendingZeroConfirm(null);
    void sendBillForCustomer(row, { bypassZeroCheck: true });
  }, [visibleZeroConfirm, sendBillForCustomer]);

  return {
    billDay,
    billDate,
    setBillDay,
    dispatchesByCustomerId: activeDispatchesByCustomerId,
    draftingCustomerIds,
    billNotice,
    clearBillNotice: () => setBillNotice(null),
    pendingMobileConfirm,
    dismissMobileConfirm: () => setPendingMobileConfirm(null),
    pendingZeroConfirm: visibleZeroConfirm,
    dismissZeroConfirm,
    confirmSendZeroBill,
    sendBillForCustomer,
    markDispatchSent,
  };
}
