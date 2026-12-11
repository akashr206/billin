"use client";

import type { BillNotice, FailedCustomerAdd, FailedSave } from "./types";

interface LedgerBannersProps {
  validationError: string | null;
  billNotice: BillNotice | null;
  pendingMobileConfirm: {
    dispatchId: string;
    customerId: string;
    customerName: string;
  } | null;
  failedSaves: FailedSave[];
  failedCustomerAdds: FailedCustomerAdd[];
  onClearBillNotice: () => void;
  onConfirmMobileSent: (dispatchId: string, customerId: string) => void;
  onDismissMobileConfirm: () => void;
  onRetryFailedSaves: () => void;
  onRetryFailedCustomerAdd: (target: FailedCustomerAdd) => void;
  onDismissFailedCustomerAdd: () => void;
}

export function LedgerBanners({
  validationError,
  billNotice,
  pendingMobileConfirm,
  failedSaves,
  failedCustomerAdds,
  onClearBillNotice,
  onConfirmMobileSent,
  onDismissMobileConfirm,
  onRetryFailedSaves,
  onRetryFailedCustomerAdd,
  onDismissFailedCustomerAdd,
}: LedgerBannersProps) {
  return (
    <>
      {validationError && (
        <div className="border-b border-red-200 bg-red-50 px-3 sm:px-4 py-2 text-xs sm:text-sm text-red-700">
          {validationError}
        </div>
      )}

      {billNotice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b px-3 sm:px-4 py-2 text-xs sm:text-sm ${
            billNotice.kind === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <span className="min-w-0 flex-1">{billNotice.text}</span>
          <button
            type="button"
            onClick={onClearBillNotice}
            className="shrink-0 text-xs font-medium opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingMobileConfirm && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 sm:px-4 py-2 text-xs sm:text-sm text-amber-900">
          <span>
            Opened WhatsApp for{" "}
            <strong className="font-semibold">
              {pendingMobileConfirm.customerName}
            </strong>
            . Confirm after sending?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onConfirmMobileSent(
                  pendingMobileConfirm.dispatchId,
                  pendingMobileConfirm.customerId
                )
              }
              className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              Mark Sent ✓
            </button>
            <button
              type="button"
              onClick={onDismissMobileConfirm}
              className="rounded-md border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {failedSaves.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3 sm:px-4 py-2 text-xs sm:text-sm text-red-800">
          <span className="min-w-0 flex-1">
            Failed to save {failedSaves.length} cell change(s):{" "}
            {failedSaves[0]?.message}
          </span>
          <button
            type="button"
            onClick={onRetryFailedSaves}
            className="shrink-0 rounded bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
          >
            Retry All
          </button>
        </div>
      )}

      {failedCustomerAdds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3 sm:px-4 py-2 text-xs sm:text-sm text-red-800">
          <span className="min-w-0 flex-1">
            Could not add &ldquo;{failedCustomerAdds[0].name}&rdquo;:{" "}
            {failedCustomerAdds[0].message}
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onRetryFailedCustomerAdd(failedCustomerAdds[0])}
              className="rounded bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onDismissFailedCustomerAdd}
              className="rounded border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );
}

interface LedgerLoadErrorCardProps {
  error: { message: string; code?: string };
  onRetry: () => void;
}

export function LedgerLoadErrorCard({
  error,
  onRetry,
}: LedgerLoadErrorCardProps) {
  const isSetupIssue =
    error.code === "DB_NOT_CONFIGURED" ||
    error.code === "SCHEMA_NOT_INITIALIZED";

  return (
    <div className="mx-auto mt-12 max-w-xl rounded-xl border border-amber-200 bg-amber-50/80 p-6">
      <h2 className="text-base font-semibold text-amber-900">
        {isSetupIssue ? "Neon Database Setup Required" : "Could Not Load Ledger"}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-amber-800">
        {error.message}
      </p>
      <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-amber-900/90">
        <li>
          Add your Neon pooled <code className="font-mono">DATABASE_URL</code>{" "}
          to <code className="font-mono">.env.local</code> (or your hosting
          dashboard environment variables).
        </li>
        <li>
          Run <code className="font-mono">npm run db:migrate</code> (or run{" "}
          <code className="font-mono">dashboard/db/schema.sql</code> in the Neon
          SQL Editor).
        </li>
      </ol>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-md bg-amber-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-amber-800"
      >
        Retry Connection
      </button>
    </div>
  );
}
