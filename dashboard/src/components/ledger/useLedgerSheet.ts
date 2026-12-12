import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import {
  MIN_LEDGER_MONTH,
  MIN_LEDGER_YEAR,
  clampToMinLedgerMonth,
  formatIsoDate,
  formatMonthKey,
  getDaysInMonth,
  getPreviousMonthEndLabel,
  isBeforeMinLedgerMonth,
  parseMonthParam,
} from "@/lib/ledger-math.mjs";
import type {
  LedgerApiResponse,
  LedgerPeriod,
  LoadedLedgerState,
  TodayPeriod,
} from "./types";

let cachedClientInitKey: string | null = null;

function subscribeNoop() {
  return () => {};
}

function getClientInitKey(): string {
  if (cachedClientInitKey === null) {
    const now = new Date();
    const todayStr = formatIsoDate(
      now.getFullYear(),
      now.getMonth() + 1,
      now.getDate()
    );
    const urlParams = new URLSearchParams(window.location.search);
    const parsed = parseMonthParam(urlParams.get("month"));
    const base = parsed ?? {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
    };
    const clamped = clampToMinLedgerMonth(base.year, base.month);
    const initialMonth = formatMonthKey(clamped.year, clamped.month);
    cachedClientInitKey = `${initialMonth}|${todayStr}`;
  }
  return cachedClientInitKey;
}

function getServerInitKey(): string | null {
  return null;
}

const MAX_CACHED_MONTHS = 6;
const MONTH_FETCH_DEBOUNCE_MS = 200;

type CachedMonthPayload = Omit<LoadedLedgerState, "requestKey">;

function getLruCachedMonth(
  cache: Map<string, CachedMonthPayload>,
  monthKey: string
): CachedMonthPayload | null {
  const hit = cache.get(monthKey);
  if (!hit) return null;
  cache.delete(monthKey);
  cache.set(monthKey, hit);
  return hit;
}

function setLruCachedMonth(
  cache: Map<string, CachedMonthPayload>,
  monthKey: string,
  payload: CachedMonthPayload
) {
  cache.delete(monthKey);
  cache.set(monthKey, payload);
  while (cache.size > MAX_CACHED_MONTHS) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }
}

export function useLedgerSheet() {
  const router = useRouter();
  const clientInitKey = useSyncExternalStore(
    subscribeNoop,
    getClientInitKey,
    getServerInitKey
  );

  const { defaultPeriod, todayPeriod } = useMemo<{
    defaultPeriod: LedgerPeriod | null;
    todayPeriod: TodayPeriod | null;
  }>(() => {
    if (!clientInitKey) {
      return { defaultPeriod: null, todayPeriod: null };
    }
    const [monthPart, todayPart] = clientInitKey.split("|");
    const parsedMonth = parseMonthParam(monthPart);
    const [ty, tm, td] = todayPart.split("-").map(Number);
    return {
      defaultPeriod: parsedMonth,
      todayPeriod: { year: ty, month: tm, day: td },
    };
  }, [clientInitKey]);

  const [selectedPeriod, setSelectedPeriod] = useState<LedgerPeriod | null>(
    null
  );
  const period = selectedPeriod ?? defaultPeriod;

  const [reloadToken, setReloadToken] = useState(0);
  const [loadedState, setLoadedState] = useState<LoadedLedgerState | null>(
    null
  );
  const monthCacheRef = useRef<Map<string, CachedMonthPayload>>(new Map());
  const hasCompletedInitialLoadRef = useRef(false);
  const lastFetchedReloadTokenRef = useRef(0);

  const requestKey = period
    ? `${formatMonthKey(period.year, period.month)}#${reloadToken}`
    : null;
  const loading =
    requestKey === null || loadedState?.requestKey !== requestKey;
  const rows = useMemo(
    () => (loadedState?.requestKey === requestKey ? loadedState.rows : []),
    [loadedState, requestKey]
  );
  const prevMonthLabel =
    loadedState?.requestKey === requestKey ? loadedState.prevMonthLabel : "Prev";
  const prevMonthHasEntries =
    loadedState?.requestKey === requestKey
      ? loadedState.prevMonthHasEntries
      : false;
  const lastBackupAt =
    loadedState?.requestKey === requestKey ? loadedState.lastBackupAt : null;
  const loadError =
    loadedState?.requestKey === requestKey ? loadedState.loadError : null;

  const switchPeriod = useCallback(
    (next: LedgerPeriod) => {
      const clamped = clampToMinLedgerMonth(next.year, next.month);
      const nextMonthKey = formatMonthKey(clamped.year, clamped.month);
      const cached = getLruCachedMonth(monthCacheRef.current, nextMonthKey);
      if (cached) {
        setLoadedState({
          requestKey: `${nextMonthKey}#${reloadToken}`,
          ...cached,
        });
      }
      setSelectedPeriod(clamped);
    },
    [reloadToken]
  );

  const stepMonth = useCallback(
    (delta: number) => {
      if (!period) return;
      let nextMonth = period.month + delta;
      let nextYear = period.year;
      if (nextMonth < 1) {
        nextMonth = 12;
        nextYear -= 1;
      } else if (nextMonth > 12) {
        nextMonth = 1;
        nextYear += 1;
      }
      if (isBeforeMinLedgerMonth(nextYear, nextMonth)) return;
      switchPeriod({ year: nextYear, month: nextMonth });
    },
    [period, switchPeriod]
  );

  const triggerReload = useCallback(() => {
    monthCacheRef.current.clear();
    setReloadToken((t) => t + 1);
  }, []);

  const updateLoadedState: typeof setLoadedState = useCallback((updater) => {
    setLoadedState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next && !next.loadError) {
        const activeMonthKey = next.requestKey.split("#")[0];
        // Local edits can change downstream months, so clear other months while keeping active month fresh
        monthCacheRef.current.clear();
        setLruCachedMonth(monthCacheRef.current, activeMonthKey, {
          rows: next.rows,
          prevMonthLabel: next.prevMonthLabel,
          prevMonthHasEntries: next.prevMonthHasEntries,
          lastBackupAt: next.lastBackupAt,
          loadError: null,
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!period || !requestKey) return;
    const monthKey = formatMonthKey(period.year, period.month);
    const url = new URL(window.location.href);
    url.searchParams.set("month", monthKey);
    window.history.replaceState(null, "", url.toString());

    const isManualReload = reloadToken !== lastFetchedReloadTokenRef.current;
    const delayMs =
      !hasCompletedInitialLoadRef.current || isManualReload
        ? 0
        : MONTH_FETCH_DEBOUNCE_MS;

    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      lastFetchedReloadTokenRef.current = reloadToken;
      fetch(`/api/ledger?month=${monthKey}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (response.status === 401) {
            router.replace("/login");
            router.refresh();
            return;
          }
          const data = (await response.json()) as LedgerApiResponse;
          if (!response.ok) {
            setLoadedState({
              requestKey,
              rows: [],
              prevMonthLabel: getPreviousMonthEndLabel(
                period.year,
                period.month
              ),
              prevMonthHasEntries: false,
              lastBackupAt: null,
              loadError: {
                message: data.error || "Failed to load ledger data.",
                code: data.code,
              },
            });
            return;
          }
          hasCompletedInitialLoadRef.current = true;
          const payload: CachedMonthPayload = {
            rows: data.rows,
            prevMonthLabel: data.prevMonthLabel,
            prevMonthHasEntries: Boolean(data.prevMonthHasEntries),
            lastBackupAt: data.lastBackupAt,
            loadError: null,
          };
          setLruCachedMonth(monthCacheRef.current, monthKey, payload);
          setLoadedState({
            requestKey,
            ...payload,
          });
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          setLoadedState({
            requestKey,
            rows: [],
            prevMonthLabel: getPreviousMonthEndLabel(
              period.year,
              period.month
            ),
            prevMonthHasEntries: false,
            lastBackupAt: null,
            loadError: {
              message:
                err instanceof Error
                  ? err.message
                  : "Network error while loading ledger.",
            },
          });
        });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [period, requestKey, reloadToken, router]);

  const year = period?.year ?? MIN_LEDGER_YEAR;
  const month = period?.month ?? MIN_LEDGER_MONTH;
  const daysInMonth = useMemo(() => getDaysInMonth(year, month), [year, month]);
  const computedPrevLabel = useMemo(
    () =>
      period ? prevMonthLabel || getPreviousMonthEndLabel(year, month) : "Prev",
    [period, prevMonthLabel, year, month]
  );

  const yearOptions = useMemo(() => {
    const maxYear = Math.max(
      MIN_LEDGER_YEAR + 4,
      (todayPeriod?.year ?? MIN_LEDGER_YEAR) + 3
    );
    return Array.from(
      { length: maxYear - MIN_LEDGER_YEAR + 1 },
      (_, idx) => MIN_LEDGER_YEAR + idx
    );
  }, [todayPeriod]);

  const isAtMinMonth =
    period !== null &&
    period.year === MIN_LEDGER_YEAR &&
    period.month === MIN_LEDGER_MONTH;

  const isViewingCurrentMonth =
    period !== null &&
    todayPeriod !== null &&
    period.year === todayPeriod.year &&
    period.month === todayPeriod.month;

  return {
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
    setLoadedState: updateLoadedState,
    switchPeriod,
    stepMonth,
    triggerReload,
  };
}
