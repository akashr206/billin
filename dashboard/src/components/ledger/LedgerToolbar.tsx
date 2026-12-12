"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatDayHeader, getMonthTitle } from "@/lib/ledger-math.mjs";
import { signOutClient } from "@/lib/auth-client";
import { useWhatsAppConfig } from "@/lib/whatsapp-client";
import { CustomSelect } from "@/components/ui/CustomSelect";
import type { LedgerPeriod } from "./types";

interface LedgerToolbarProps {
  period: LedgerPeriod | null;
  year: number;
  month: number;
  yearOptions: number[];
  isAtMinMonth: boolean;
  isViewingCurrentMonth: boolean;
  billDay: number | null;
  maxEditableDay: number;
  onSelectBillDay: (day: number) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onStepMonth: (delta: number) => void;
  onSelectYear: (year: number) => void;
  onJumpToToday: () => void;
  onOpenAddCustomer: () => void;
  onOpenWhatsAppSettings: () => void;
  onDownloadJsonBackup: () => void;
  onExportCsv: () => void;
  onOpenRestore: () => void;
  lastBackupAt: string | null;
}

export function LedgerToolbar({
  period,
  year,
  month,
  yearOptions,
  isAtMinMonth,
  isViewingCurrentMonth,
  billDay,
  maxEditableDay,
  onSelectBillDay,
  searchQuery,
  onSearchChange,
  onStepMonth,
  onSelectYear,
  onJumpToToday,
  onOpenAddCustomer,
  onOpenWhatsAppSettings,
  onDownloadJsonBackup,
  onExportCsv,
  onOpenRestore,
  lastBackupAt,
}: LedgerToolbarProps) {
  const [desktopMenuOpen, setDesktopMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const desktopMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const { extensionId, effectiveChannel } = useWhatsAppConfig();

  useEffect(() => {
    if (!desktopMenuOpen && !mobileMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        desktopMenuOpen &&
        desktopMenuRef.current &&
        !desktopMenuRef.current.contains(target)
      ) {
        setDesktopMenuOpen(false);
      }
      if (
        mobileMenuOpen &&
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(target)
      ) {
        setMobileMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDesktopMenuOpen(false);
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [desktopMenuOpen, mobileMenuOpen]);

  const billDayOptions = Array.from(
    { length: Math.max(0, maxEditableDay) },
    (_, i) => {
      const day = i + 1;
      const meta = formatDayHeader(year, month, day);
      return { day, label: meta.dateLabel };
    }
  );

  const waReady =
    effectiveChannel === "wa_me" || extensionId.trim().length > 0;

  const monthTitle = period
    ? getMonthTitle(period.year, period.month)
    : "Loading...";

  return (
    <header className="border-b border-zinc-200 bg-white px-2.5 sm:px-4 py-2 sm:py-2.5">
      {/* Mobile Header (< md): Compact 2-row layout */}
      <div className="flex flex-col gap-2 md:hidden">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-xs font-semibold text-white">
              B
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onStepMonth(-1)}
                disabled={isAtMinMonth}
                aria-label="Previous month"
                className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm font-medium text-zinc-700 active:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ‹
              </button>
              <span className="min-w-[104px] truncate text-center text-xs font-semibold text-zinc-900">
                {monthTitle}
              </span>
              <button
                type="button"
                onClick={() => onStepMonth(1)}
                aria-label="Next month"
                className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm font-medium text-zinc-700 active:bg-zinc-100"
              >
                ›
              </button>
            </div>
            <button
              type="button"
              onClick={onJumpToToday}
              className="shrink-0 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-700 active:bg-zinc-100"
            >
              Today
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative" ref={mobileMenuRef}>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-expanded={mobileMenuOpen}
                aria-label="Open menu"
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 active:bg-zinc-100"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    waReady ? "bg-emerald-600" : "bg-amber-500"
                  }`}
                />
                <span>Menu ▾</span>
              </button>

              {mobileMenuOpen && (
                <div className="absolute right-0 z-50 mt-1.5 w-72 max-w-[calc(100vw-1.25rem)] rounded-lg border border-zinc-200 bg-white p-2 shadow-xl">
                  <div className="flex items-center justify-between border-b border-zinc-100 px-2 pb-2 mb-1.5">
                    <label
                      htmlFor="mobile-year-select"
                      className="text-xs font-medium text-zinc-600"
                    >
                      Year
                    </label>
                    <CustomSelect
                      id="mobile-year-select"
                      ariaLabel="Select year"
                      align="right"
                      value={year}
                      options={yearOptions.map((y) => ({
                        value: y,
                        label: String(y),
                      }))}
                      onChange={(nextYear) => {
                        setMobileMenuOpen(false);
                        onSelectYear(nextYear);
                      }}
                    />
                  </div>

                  <HeaderMenuItems
                    monthTitle={monthTitle}
                    lastBackupAt={lastBackupAt}
                    waReady={waReady}
                    effectiveChannel={effectiveChannel}
                    onClose={() => setMobileMenuOpen(false)}
                    onOpenWhatsAppSettings={onOpenWhatsAppSettings}
                    onDownloadJsonBackup={onDownloadJsonBackup}
                    onExportCsv={onExportCsv}
                    onOpenRestore={onOpenRestore}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter customer..."
            aria-label="Filter customer"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />

          {billDayOptions.length > 0 && billDay !== null && (
            <CustomSelect
              id="mobile-bill-date-select"
              ariaLabel="Select bill date"
              prefixLabel="Bill:"
              align="right"
              value={billDay}
              options={billDayOptions.map((opt) => ({
                value: opt.day,
                label: opt.label,
              }))}
              onChange={(nextDay) => onSelectBillDay(nextDay)}
              className="shrink-0"
              menuClassName="w-44"
            />
          )}

          <button
            type="button"
            onClick={onOpenAddCustomer}
            className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white active:bg-emerald-700"
          >
            + Add
          </button>
        </div>
      </div>

      {/* Desktop Header (md+) */}
      <div className="hidden md:flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-emerald-600 text-sm font-semibold text-white">
              B
            </span>
            <h1 className="text-base font-semibold tracking-tight text-zinc-900">
              Billin Ledger
            </h1>
          </div>

          <div className="h-5 w-px bg-zinc-200" />

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStepMonth(-1)}
              disabled={isAtMinMonth}
              aria-label="Previous month"
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              ‹
            </button>
            <span className="min-w-[144px] text-center text-sm font-semibold text-zinc-900">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={() => onStepMonth(1)}
              aria-label="Next month"
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              ›
            </button>

            <CustomSelect
              ariaLabel="Select year"
              value={year}
              options={yearOptions.map((y) => ({
                value: y,
                label: String(y),
              }))}
              onChange={(nextYear) => onSelectYear(nextYear)}
              className="ml-0.5"
              menuClassName="min-w-[110px]"
            />

            <button
              type="button"
              onClick={onJumpToToday}
              className="ml-0.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              {isViewingCurrentMonth ? "Today" : "Go Today"}
            </button>
          </div>

          {billDayOptions.length > 0 && billDay !== null && (
            <CustomSelect
              id="bill-date-select"
              ariaLabel="Select bill date"
              prefixLabel="Bill Date:"
              value={billDay}
              options={billDayOptions.map((opt) => ({
                value: opt.day,
                label: opt.label,
              }))}
              onChange={(nextDay) => onSelectBillDay(nextDay)}
              menuClassName="w-48"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter customer..."
            aria-label="Filter customer"
            className="w-44 rounded-md border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
          />

          <button
            type="button"
            onClick={onOpenAddCustomer}
            className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
          >
            + Add Customer
          </button>

          <div className="relative" ref={desktopMenuRef}>
            <button
              type="button"
              onClick={() => setDesktopMenuOpen((v) => !v)}
              aria-expanded={desktopMenuOpen}
              aria-label="Open menu"
              className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-100"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  waReady ? "bg-emerald-600" : "bg-amber-500"
                }`}
              />
              <span>Menu ▾</span>
            </button>

            {desktopMenuOpen && (
              <div className="absolute right-0 z-50 mt-1.5 w-72 rounded-lg border border-zinc-200 bg-white p-2 shadow-xl">
                <HeaderMenuItems
                  monthTitle={monthTitle}
                  lastBackupAt={lastBackupAt}
                  waReady={waReady}
                  effectiveChannel={effectiveChannel}
                  onClose={() => setDesktopMenuOpen(false)}
                  onOpenWhatsAppSettings={onOpenWhatsAppSettings}
                  onDownloadJsonBackup={onDownloadJsonBackup}
                  onExportCsv={onExportCsv}
                  onOpenRestore={onOpenRestore}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function HeaderMenuItems({
  monthTitle,
  lastBackupAt,
  waReady,
  effectiveChannel,
  onClose,
  onOpenWhatsAppSettings,
  onDownloadJsonBackup,
  onExportCsv,
  onOpenRestore,
}: {
  monthTitle: string;
  lastBackupAt: string | null;
  waReady: boolean;
  effectiveChannel: "extension" | "wa_me";
  onClose: () => void;
  onOpenWhatsAppSettings: () => void;
  onDownloadJsonBackup: () => void;
  onExportCsv: () => void;
  onOpenRestore: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenWhatsAppSettings();
        }}
        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left hover:bg-zinc-100"
      >
        <div>
          <div className="text-sm font-medium text-zinc-900">
            WhatsApp / Extension
          </div>
          <div className="text-xs text-zinc-500">
            {effectiveChannel === "wa_me"
              ? "Active: Mobile wa.me"
              : waReady
              ? "Active: Chrome Extension"
              : "Extension ID needed"}
          </div>
        </div>
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            waReady ? "bg-emerald-600" : "bg-amber-500"
          }`}
        />
      </button>

      <Link
        href="/customers"
        onClick={onClose}
        className="flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100"
      >
        <span>Dashboard &amp; Customers</span>
        <span className="text-xs text-zinc-400">→</span>
      </Link>

      <div className="my-1.5 border-t border-zinc-200" />

      <BackupMenuActions
        monthTitle={monthTitle}
        lastBackupAt={lastBackupAt}
        onClose={onClose}
        onDownloadJsonBackup={onDownloadJsonBackup}
        onExportCsv={onExportCsv}
        onOpenRestore={onOpenRestore}
      />
    </>
  );
}

function BackupMenuActions({
  monthTitle,
  lastBackupAt,
  onClose,
  onDownloadJsonBackup,
  onExportCsv,
  onOpenRestore,
}: {
  monthTitle: string;
  lastBackupAt: string | null;
  onClose: () => void;
  onDownloadJsonBackup: () => void;
  onExportCsv: () => void;
  onOpenRestore: () => void;
}) {
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          onClose();
          onDownloadJsonBackup();
        }}
        className="flex w-full flex-col rounded-md px-3 py-2 text-left hover:bg-zinc-100"
      >
        <span className="text-sm font-medium text-zinc-900">
          Download Full Backup (.json)
        </span>
        <span className="text-xs text-zinc-500">
          All customers, months, dispatches & audit history
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          onClose();
          onExportCsv();
        }}
        className="flex w-full flex-col rounded-md px-3 py-2 text-left hover:bg-zinc-100"
      >
        <span className="text-sm font-medium text-zinc-900">
          Export This Month (.csv)
        </span>
        <span className="text-xs text-zinc-500">
          Open {monthTitle} in Excel
        </span>
      </button>
      <div className="my-1 border-t border-zinc-200" />
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenRestore();
        }}
        className="flex w-full flex-col rounded-md px-3 py-2 text-left hover:bg-amber-50"
      >
        <span className="text-sm font-medium text-amber-700">
          Restore From Backup (.json)...
        </span>
        <span className="text-xs text-zinc-500">
          Checksum-verified atomic restore
        </span>
      </button>
      <div className="mt-1 border-t border-zinc-200 px-3 py-1.5 text-xs text-zinc-500">
        Last backup:{" "}
        {lastBackupAt ? new Date(lastBackupAt).toLocaleString() : "Never"}
      </div>
      <div className="mt-1 border-t border-zinc-200 pt-1">
        <button
          type="button"
          onClick={async () => {
            onClose();
            await signOutClient();
            router.replace("/login");
            router.refresh();
          }}
          className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium text-red-700 hover:bg-red-50"
        >
          <span>Sign out</span>
          <span className="text-xs text-red-400">↗</span>
        </button>
      </div>
    </>
  );
}
