import { useCallback, useEffect, useRef, useState } from "react";
import {
  computeCustomerMonthRow,
  computeFullPayAmount,
  formatIsoDate,
  getDaysInMonth,
  parseMonthParam,
  type CustomerMonthRow,
} from "@/lib/ledger-math.mjs";
import type { NewCustomerInput } from "../QuickAddCustomerModal";
import type {
  FailedCustomerAdd,
  FailedSave,
  LedgerPeriod,
  LoadedLedgerState,
  PendingCustomerRow,
  TodayPeriod,
} from "./types";

interface UseLedgerMutationsParams {
  period: LedgerPeriod | null;
  todayPeriod: TodayPeriod | null;
  daysInMonth: number;
  maxEditableDay: number;
  requestKey: string | null;
  rows: CustomerMonthRow[];
  setLoadedState: React.Dispatch<React.SetStateAction<LoadedLedgerState | null>>;
  scrollerRef: React.RefObject<HTMLDivElement | null>;
}

export function useLedgerMutations({
  period,
  todayPeriod,
  daysInMonth,
  maxEditableDay,
  requestKey,
  rows,
  setLoadedState,
  scrollerRef,
}: UseLedgerMutationsParams) {
  const [pendingSaveCount, setPendingSaveCount] = useState(0);
  const [failedSaves, setFailedSaves] = useState<FailedSave[]>([]);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [pendingCustomers, setPendingCustomers] = useState<
    PendingCustomerRow[]
  >([]);
  const [failedCustomerAdds, setFailedCustomerAdds] = useState<
    FailedCustomerAdd[]
  >([]);

  const saveQueuesRef = useRef<Map<string, Promise<void>>>(new Map());

  // Warn before closing tab if cell saves or customer inserts are still in flight
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (
        pendingSaveCount > 0 ||
        failedSaves.length > 0 ||
        pendingCustomers.length > 0
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [pendingSaveCount, failedSaves.length, pendingCustomers.length]);

  const enqueueEntrySave = useCallback(
    (customerId: string, entryDate: string, amount: number, paid: number) => {
      const key = `${customerId}:${entryDate}`;
      setPendingSaveCount((c) => c + 1);

      const previousTask = saveQueuesRef.current.get(key) ?? Promise.resolve();
      const nextTask = previousTask
        .catch(() => undefined)
        .then(async () => {
          const clientToday = todayPeriod
            ? formatIsoDate(todayPeriod.year, todayPeriod.month, todayPeriod.day)
            : undefined;
          const response = await fetch("/api/ledger/entry", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerId,
              entryDate,
              amount,
              paid,
              clientToday,
            }),
          });
          const payload = (await response.json()) as { error?: string };
          if (!response.ok) {
            throw new Error(payload.error || "Failed to save cell");
          }

          setFailedSaves((prev) => prev.filter((item) => item.key !== key));
          setLastSavedAt(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          );
        })
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : "Failed to save cell";
          setFailedSaves((prev) => [
            ...prev.filter((item) => item.key !== key),
            { key, customerId, entryDate, amount, paid, message },
          ]);
        })
        .finally(() => {
          setPendingSaveCount((c) => Math.max(0, c - 1));
        });

      saveQueuesRef.current.set(key, nextTask);
    },
    [todayPeriod]
  );

  const retryFailedSaves = useCallback(() => {
    const pendingRetries = [...failedSaves];
    for (const item of pendingRetries) {
      enqueueEntrySave(
        item.customerId,
        item.entryDate,
        item.amount,
        item.paid
      );
    }
  }, [failedSaves, enqueueEntrySave]);

  const applyCellValues = useCallback(
    (
      customerId: string,
      day: number,
      nextAmount: number,
      nextPaid: number
    ) => {
      if (!period) return;
      setLoadedState((prev) => {
        if (!prev || prev.requestKey !== requestKey) return prev;
        return {
          ...prev,
          rows: prev.rows.map((row) => {
            if (row.customerId !== customerId) return row;
            const updatedEntries = row.days.map((d) => ({
              day: d.day,
              amount: d.day === day ? nextAmount : d.amount,
              paid: d.day === day ? nextPaid : d.paid,
            }));
            return computeCustomerMonthRow({
              customerId: row.customerId,
              name: row.name,
              phone: row.phone,
              whatsappGroup: row.whatsappGroup,
              billTargetType: row.billTargetType,
              openingBalance: row.openingBalance,
              prevMonthBalance: row.prevMonthBalance,
              daysInMonth,
              entries: updatedEntries,
            });
          }),
        };
      });

      const entryDate = formatIsoDate(period.year, period.month, day);
      enqueueEntrySave(customerId, entryDate, nextAmount, nextPaid);
    },
    [period, requestKey, daysInMonth, setLoadedState, enqueueEntrySave]
  );

  const computeAndApplyPaidFull = useCallback(
    (customerId: string, day: number): boolean => {
      if (!period || day > maxEditableDay) return false;
      const targetRow = rows.find((r) => r.customerId === customerId);
      const targetDay = targetRow?.days[day - 1];
      if (!targetRow || !targetDay) return false;

      const prevDayBalance =
        day === 1
          ? targetRow.prevMonthBalance
          : (targetRow.days[day - 2]?.balance ?? 0);
      const fullPaid = computeFullPayAmount(prevDayBalance, targetDay.amount);

      if (fullPaid === targetDay.paid) {
        return true;
      }

      applyCellValues(customerId, day, targetDay.amount, fullPaid);
      return true;
    },
    [period, maxEditableDay, rows, applyCellValues]
  );

  const handleAddCustomer = useCallback(
    (input: NewCustomerInput) => {
      const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      setFailedCustomerAdds((prev) =>
        prev.filter((item) => item.name !== input.name)
      );
      setPendingCustomers((prev) => [...prev, { tempId, ...input }]);

      window.requestAnimationFrame(() => {
        const scroller = scrollerRef.current;
        if (scroller) {
          scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
        }
      });

      fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      })
        .then(async (response) => {
          const payload = (await response.json()) as {
            error?: string;
            customer?: {
              customerId: string;
              name: string;
              phone: string | null;
              whatsappGroup?: string | null;
              billTargetType?: "phone" | "group";
              openingBalance: number;
            };
          };
          if (!response.ok || !payload.customer) {
            throw new Error(payload.error || "Failed to add customer.");
          }

          const created = payload.customer;
          setLoadedState((prev) => {
            if (!prev) return prev;
            if (prev.rows.some((r) => r.customerId === created.customerId)) {
              return prev;
            }
            const parsedPrev = parseMonthParam(prev.requestKey.split("#")[0]);
            const prevDays = parsedPrev
              ? getDaysInMonth(parsedPrev.year, parsedPrev.month)
              : 31;
            const newRow = computeCustomerMonthRow({
              customerId: created.customerId,
              name: created.name,
              phone: created.phone,
              whatsappGroup: created.whatsappGroup ?? null,
              billTargetType:
                created.billTargetType === "group" ? "group" : "phone",
              openingBalance: created.openingBalance,
              prevMonthBalance: created.openingBalance,
              daysInMonth: prevDays,
              entries: [],
            });
            return {
              ...prev,
              rows: [...prev.rows, newRow],
            };
          });
          setLastSavedAt(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })
          );
        })
        .catch((err) => {
          const message =
            err instanceof Error ? err.message : "Failed to add customer.";
          setFailedCustomerAdds((prev) => [
            ...prev,
            { tempId, ...input, message },
          ]);
        })
        .finally(() => {
          setPendingCustomers((prev) =>
            prev.filter((item) => item.tempId !== tempId)
          );
        });
    },
    [scrollerRef, setLoadedState]
  );

  const retryFailedCustomerAdd = useCallback(
    (target: FailedCustomerAdd) => {
      setFailedCustomerAdds((prev) =>
        prev.filter((item) => item.tempId !== target.tempId)
      );
      handleAddCustomer({
        name: target.name,
        phone: target.phone,
        whatsappGroup: target.whatsappGroup,
        billTargetType: target.billTargetType,
        openingBalance: target.openingBalance,
      });
    },
    [handleAddCustomer]
  );

  const dismissFirstFailedCustomerAdd = useCallback(() => {
    setFailedCustomerAdds((prev) => prev.slice(1));
  }, []);

  const handleEditCustomer = useCallback(
    async (
      customerId: string,
      updates: {
        name: string;
        phone: string | null;
        whatsappGroup?: string | null;
        billTargetType?: "phone" | "group";
        openingBalance?: number;
      }
    ): Promise<CustomerMonthRow | null> => {
      const response = await fetch(`/api/customers/${customerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      const payload = (await response.json()) as {
        error?: string;
        customer?: {
          customerId: string;
          name: string;
          phone: string | null;
          whatsappGroup?: string | null;
          billTargetType?: "phone" | "group";
          openingBalance: number;
        };
      };
      if (!response.ok || !payload.customer) {
        throw new Error(payload.error || "Failed to update customer.");
      }

      const updated = payload.customer;
      let updatedRowResult: CustomerMonthRow | null = null;

      setLoadedState((prev) => {
        if (!prev) return prev;
        const parsedPrev = parseMonthParam(prev.requestKey.split("#")[0]);
        const prevDays = parsedPrev
          ? getDaysInMonth(parsedPrev.year, parsedPrev.month)
          : 31;

        return {
          ...prev,
          rows: prev.rows.map((row) => {
            if (row.customerId !== customerId) return row;
            const openingDelta = updated.openingBalance - row.openingBalance;
            const nextPrevBal = row.prevMonthBalance + openingDelta;
            const nextRow = computeCustomerMonthRow({
              customerId: row.customerId,
              name: updated.name,
              phone: updated.phone,
              whatsappGroup: updated.whatsappGroup ?? null,
              billTargetType:
                updated.billTargetType === "group" ? "group" : "phone",
              openingBalance: updated.openingBalance,
              prevMonthBalance: nextPrevBal,
              daysInMonth: prevDays,
              entries: row.days.map((d) => ({
                day: d.day,
                amount: d.amount,
                paid: d.paid,
              })),
            });
            updatedRowResult = nextRow;
            return nextRow;
          }),
        };
      });

      setLastSavedAt(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );

      return updatedRowResult;
    },
    [setLoadedState]
  );

  return {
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
  };
}
