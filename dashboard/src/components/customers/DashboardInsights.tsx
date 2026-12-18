"use client";

import { useMemo, useState } from "react";
import {
  CalendarCheck,
  TrendUp,
  UsersThree,
  Wallet,
  WarningCircle,
} from "@phosphor-icons/react";
import { formatMoneyDisplay } from "@/lib/ledger-math.mjs";
import { SlidingTabs } from "@/components/ui/SlidingTabs";

export interface DashboardSeriesPoint {
  date: string;
  label: string;
  billed: number;
  collected: number;
}

export interface DashboardSummary {
  asOfDate: string;
  monthLabel: string;
  totals: {
    totalOutstanding: number;
    totalReceivable: number;
    totalAdvanceCredit: number;
    dueCustomersCount: number;
    creditCustomersCount: number;
    settledCustomersCount: number;
    activeCount: number;
    archivedCount: number;
    missingPhoneCount: number;
  };
  today: {
    billed: number;
    collected: number;
    customersWithActivity: number;
    billsSent: number;
    billsDrafted: number;
  };
  month: {
    billed: number;
    collected: number;
    collectionRatePct: number;
  };
  series14Days: DashboardSeriesPoint[];
  seriesMonth: DashboardSeriesPoint[];
  topDueCustomers: Array<{
    customerId: string;
    name: string;
    phone: string | null;
    balance: number;
  }>;
  topPayersThisMonth: Array<{
    customerId: string;
    name: string;
    monthPaid: number;
    monthBilled: number;
  }>;
}

interface DashboardInsightsProps {
  summary: DashboardSummary | null;
  loading: boolean;
  onShowMissingPhone: () => void;
  onSelectCustomerById: (customerId: string) => void;
}

export function DashboardInsights({
  summary,
  loading,
  onShowMissingPhone,
  onSelectCustomerById,
}: DashboardInsightsProps) {
  const [chartRange, setChartRange] = useState<"14d" | "month">("14d");
  const [leaderboardTab, setLeaderboardTab] = useState<"due" | "paid">("due");
  const [selectedBarDate, setSelectedBarDate] = useState<string | null>(null);

  const activeSeries = useMemo(() => {
    if (!summary) return [];
    return chartRange === "14d" ? summary.series14Days : summary.seriesMonth;
  }, [summary, chartRange]);

  const seriesStats = useMemo(() => {
    let maxVal = 0;
    let totalBilled = 0;
    let totalCollected = 0;
    for (const pt of activeSeries) {
      if (pt.billed > maxVal) maxVal = pt.billed;
      if (pt.collected > maxVal) maxVal = pt.collected;
      totalBilled += pt.billed;
      totalCollected += pt.collected;
    }
    return { maxVal, totalBilled, totalCollected };
  }, [activeSeries]);

  const inspectedPoint = useMemo(() => {
    if (activeSeries.length === 0) return null;
    if (selectedBarDate) {
      const match = activeSeries.find((p) => p.date === selectedBarDate);
      if (match) return match;
    }
    return activeSeries[activeSeries.length - 1];
  }, [activeSeries, selectedBarDate]);

  if (loading && !summary) {
    return (
      <section aria-label="Loading business insights" className="space-y-6">
        <div className="t-skel">
          <div className="t-skel-skeleton is-pulsing grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="p-6 space-y-3">
                <div className="h-4 w-32 rounded bg-zinc-200" />
                <div className="h-9 w-36 rounded bg-zinc-200" />
                <div className="h-4 w-44 rounded bg-zinc-100" />
              </div>
            ))}
          </div>
        </div>
        <div className="t-skel grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="t-skel-skeleton is-pulsing lg:col-span-8 h-[380px] rounded-2xl border border-zinc-200 bg-white p-6">
            <div className="h-5 w-48 rounded bg-zinc-200" />
            <div className="mt-8 h-64 rounded-xl bg-zinc-100" />
          </div>
          <div className="t-skel-skeleton is-pulsing lg:col-span-4 h-[380px] rounded-2xl border border-zinc-200 bg-white p-6 space-y-4">
            <div className="h-5 w-36 rounded bg-zinc-200" />
            <div className="h-10 rounded-lg bg-zinc-100" />
            <div className="h-10 rounded-lg bg-zinc-100" />
            <div className="h-10 rounded-lg bg-zinc-100" />
          </div>
        </div>
      </section>
    );
  }

  if (!summary) return null;

  const chartScaleMax = seriesStats.maxVal > 0 ? seriesStats.maxVal : 100;
  const maxDueBalance =
    summary.topDueCustomers[0]?.balance && summary.topDueCustomers[0].balance > 0
      ? summary.topDueCustomers[0].balance
      : 1;
  const maxMonthPaid =
    summary.topPayersThisMonth[0]?.monthPaid &&
    summary.topPayersThisMonth[0].monthPaid > 0
      ? summary.topPayersThisMonth[0].monthPaid
      : 1;

  return (
    <section
      aria-label="Business insights"
      className="t-skel is-revealed space-y-6"
    >
      {/* Unified 4-Stat KPI Strip */}
      <div className="t-skel-content grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200 rounded-2xl border border-zinc-200 bg-white shadow-xs">
        {/* KPI 1: Net Outstanding */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-600">
            <Wallet size={18} weight="regular" className="text-zinc-500" aria-hidden="true" />
            <span>Net Outstanding</span>
          </div>
          <div
            className={`mt-2.5 font-mono text-3xl sm:text-[32px] font-semibold tracking-tight tabular-nums ${
              summary.totals.totalOutstanding < 0
                ? "text-emerald-700"
                : "text-zinc-900"
            }`}
          >
            {formatMoneyDisplay(summary.totals.totalOutstanding)}
          </div>
          <p className="mt-2 text-sm text-zinc-500 tabular-nums">
            {summary.totals.dueCustomersCount} due ·{" "}
            {summary.totals.settledCustomersCount} settled
            {summary.totals.creditCustomersCount > 0
              ? ` · ${summary.totals.creditCustomersCount} advance`
              : ""}
          </p>
        </div>

        {/* KPI 2: Today's Activity */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-zinc-600">
            <span className="inline-flex items-center gap-2">
              <CalendarCheck size={18} weight="regular" className="text-zinc-500" aria-hidden="true" />
              <span>Today&apos;s Billing</span>
            </span>
            <span className="font-mono text-xs text-zinc-400">
              {summary.asOfDate}
            </span>
          </div>
          <div className="mt-2.5 font-mono text-3xl sm:text-[32px] font-semibold tracking-tight tabular-nums text-zinc-900">
            {formatMoneyDisplay(summary.today.billed)}
          </div>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm tabular-nums">
            <span className="font-medium text-emerald-700">
              Paid {formatMoneyDisplay(summary.today.collected)}
            </span>
            <span className="text-zinc-500">
              {summary.today.billsSent} WA sent
            </span>
          </p>
        </div>

        {/* KPI 3: Monthly Collection */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-zinc-600">
            <span className="inline-flex items-center gap-2">
              <TrendUp size={18} weight="regular" className="text-emerald-600" aria-hidden="true" />
              <span>{summary.monthLabel} Collected</span>
            </span>
            <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
              {summary.month.collectionRatePct}%
            </span>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="font-mono text-3xl sm:text-[32px] font-semibold tracking-tight tabular-nums text-emerald-700">
              {formatMoneyDisplay(summary.month.collected)}
            </span>
            <span className="truncate font-mono text-sm text-zinc-400 tabular-nums">
              / {formatMoneyDisplay(summary.month.billed)}
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(0, summary.month.collectionRatePct))}%`,
              }}
            />
          </div>
        </div>

        {/* KPI 4: Customer Health */}
        <div className="p-5 sm:p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-zinc-600">
            <UsersThree size={18} weight="regular" className="text-zinc-500" aria-hidden="true" />
            <span>Active Customers</span>
          </div>
          <div className="mt-2.5 font-mono text-3xl sm:text-[32px] font-semibold tracking-tight tabular-nums text-zinc-900">
            {summary.totals.activeCount}
          </div>
          <div className="mt-2 text-sm">
            {summary.totals.missingPhoneCount > 0 ? (
              <button
                type="button"
                onClick={onShowMissingPhone}
                className="inline-flex items-center gap-1.5 font-medium text-amber-700 hover:text-amber-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 rounded"
              >
                <WarningCircle size={16} weight="fill" aria-hidden="true" />
                <span>
                  {summary.totals.missingPhoneCount} missing WhatsApp destination
                </span>
              </button>
            ) : (
              <span className="text-zinc-500">
                All active destinations ready
                {summary.totals.archivedCount > 0
                  ? ` · ${summary.totals.archivedCount} archived`
                  : ""}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Analytics Row: Chart (8 cols) + Unified Top Accounts (4 cols) */}
      <div className="t-skel-content grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily Billing vs Collection Chart */}
        <div className="lg:col-span-8 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-900 text-balance">
                Billing vs. Collection
              </h2>
              <p className="mt-0.5 text-sm text-zinc-500 tabular-nums">
                Billed{" "}
                <span className="font-mono font-semibold text-zinc-800">
                  {formatMoneyDisplay(seriesStats.totalBilled)}
                </span>{" "}
                · Collected{" "}
                <span className="font-mono font-semibold text-emerald-700">
                  {formatMoneyDisplay(seriesStats.totalCollected)}
                </span>
              </p>
            </div>

            <SlidingTabs
              ariaLabel="Chart date range"
              size="sm"
              value={chartRange}
              onChange={(val) => {
                setChartRange(val);
                setSelectedBarDate(null);
              }}
              options={[
                { value: "14d", label: "Last 14 Days" },
                { value: "month", label: "This Month" },
              ]}
            />
          </div>

          {inspectedPoint && (
            <div
              aria-live="polite"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50 px-4 py-2.5 text-sm"
            >
              <span className="font-medium text-zinc-800">
                {inspectedPoint.date}
              </span>
              <div className="flex items-center gap-5 font-mono tabular-nums">
                <span className="inline-flex items-center gap-2 text-zinc-800">
                  <span className="h-2.5 w-2.5 rounded-xs bg-zinc-700" aria-hidden="true" />
                  Billed: {formatMoneyDisplay(inspectedPoint.billed)}
                </span>
                <span className="inline-flex items-center gap-2 text-emerald-700 font-medium">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                  Paid: {formatMoneyDisplay(inspectedPoint.collected)}
                </span>
              </div>
            </div>
          )}

          <div className="mt-5 flex gap-3">
            {/* Y-Axis Scale Labels */}
            <div
              aria-hidden="true"
              className="hidden sm:flex h-60 w-14 shrink-0 flex-col justify-between pb-6 text-right font-mono text-xs text-zinc-400 tabular-nums"
            >
              <span>{formatMoneyDisplay(seriesStats.maxVal)}</span>
              <span>
                {formatMoneyDisplay(Math.round(seriesStats.maxVal / 2))}
              </span>
              <span>0</span>
            </div>

            {/* Plot Area */}
            <div className="relative min-w-0 flex-1 overflow-x-auto">
              {/* Dashed Horizontal Reference Guides */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 bottom-7 flex flex-col justify-between"
              >
                <div className="border-t border-dashed border-zinc-200" />
                <div className="border-t border-dashed border-zinc-200" />
                <div className="border-t border-zinc-200" />
              </div>

              <div
                className="relative flex h-60 items-end gap-1.5 sm:gap-2"
                style={{
                  minWidth:
                    chartRange === "month" && activeSeries.length > 16
                      ? `${activeSeries.length * 28}px`
                      : undefined,
                }}
              >
                {activeSeries.map((pt) => {
                  const billedPct =
                    pt.billed > 0
                      ? Math.max(4, Math.round((pt.billed / chartScaleMax) * 100))
                      : 0;
                  const paidPct =
                    pt.collected > 0
                      ? Math.max(
                          4,
                          Math.round((pt.collected / chartScaleMax) * 100)
                        )
                      : 0;
                  const isSelected = inspectedPoint?.date === pt.date;

                  return (
                    <button
                      key={pt.date}
                      type="button"
                      onClick={() => setSelectedBarDate(pt.date)}
                      onMouseEnter={() => setSelectedBarDate(pt.date)}
                      aria-label={`${pt.date}: Billed ${formatMoneyDisplay(pt.billed)}, Paid ${formatMoneyDisplay(pt.collected)}`}
                      className={`group flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-lg px-0.5 pt-2 pb-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                        isSelected ? "bg-zinc-100/80" : "hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex h-48 w-full items-end justify-center gap-0.5 sm:gap-1">
                        <div
                          className="w-1/2 max-w-[12px] rounded-t-sm bg-zinc-700/85 transition-all group-hover:bg-zinc-900"
                          style={{ height: `${billedPct}%` }}
                        />
                        <div
                          className="w-1/2 max-w-[12px] rounded-t-sm bg-emerald-600 transition-all group-hover:bg-emerald-700"
                          style={{ height: `${paidPct}%` }}
                        />
                      </div>
                      <span
                        className={`mt-2 truncate text-[11px] sm:text-xs ${
                          isSelected
                            ? "font-semibold text-zinc-900"
                            : "text-zinc-500"
                        }`}
                      >
                        {pt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Unified Top Accounts Card */}
        <div className="lg:col-span-4 rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-zinc-900 text-balance">
              Top Accounts
            </h2>
            <SlidingTabs
              ariaLabel="Top accounts view"
              size="sm"
              value={leaderboardTab}
              onChange={setLeaderboardTab}
              options={[
                { value: "due", label: "Top Due" },
                { value: "paid", label: "Top Paid" },
              ]}
            />
          </div>

          <p className="mt-1 text-sm text-zinc-500">
            {leaderboardTab === "due"
              ? "Highest open customer balances"
              : `Largest payments in ${summary.monthLabel}`}
          </p>

          <div className="mt-5 flex-1">
            {leaderboardTab === "due" ? (
              summary.topDueCustomers.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-500">
                  No positive due balances right now.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {summary.topDueCustomers.map((item) => {
                    const widthPct = Math.max(
                      6,
                      Math.round((item.balance / maxDueBalance) * 100)
                    );
                    return (
                      <button
                        key={item.customerId}
                        type="button"
                        onClick={() => onSelectCustomerById(item.customerId)}
                        className="group block w-full rounded-lg px-2.5 py-1.5 -mx-2.5 text-left transition hover:bg-zinc-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-medium text-zinc-800 group-hover:text-emerald-700">
                            {item.name}
                          </span>
                          <span className="shrink-0 font-mono font-semibold text-zinc-900 tabular-nums">
                            {formatMoneyDisplay(item.balance)}
                          </span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                          <div
                            className="h-full rounded-full bg-zinc-700 transition-all group-hover:bg-zinc-900"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            ) : summary.topPayersThisMonth.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">
                No payments recorded yet this month.
              </p>
            ) : (
              <div className="space-y-3.5">
                {summary.topPayersThisMonth.map((item) => {
                  const widthPct = Math.max(
                    6,
                    Math.round((item.monthPaid / maxMonthPaid) * 100)
                  );
                  return (
                    <button
                      key={item.customerId}
                      type="button"
                      onClick={() => onSelectCustomerById(item.customerId)}
                      className="group block w-full rounded-lg px-2.5 py-1.5 -mx-2.5 text-left transition hover:bg-zinc-50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
                    >
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-zinc-800 group-hover:text-emerald-700">
                          {item.name}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-emerald-700 tabular-nums">
                          {formatMoneyDisplay(item.monthPaid)}
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100">
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all group-hover:bg-emerald-700"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
