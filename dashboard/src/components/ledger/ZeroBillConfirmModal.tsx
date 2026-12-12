"use client";

import { useEffect } from "react";
import type { CustomerMonthRow } from "@/lib/ledger-math.mjs";

export interface PendingZeroBillConfirm {
  row: CustomerMonthRow;
  monthKey: string;
  billDay: number;
  billDateLabel: string;
  messageText: string;
}

interface ZeroBillConfirmModalProps {
  pending: PendingZeroBillConfirm | null;
  onCancel: () => void;
  onEnterAmount: (row: CustomerMonthRow, billDay: number) => void;
  onSendAnyway: () => void;
}

export function ZeroBillConfirmModal({
  pending,
  onCancel,
  onEnterAmount,
  onSendAnyway,
}: ZeroBillConfirmModalProps) {
  useEffect(() => {
    if (!pending) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pending, onCancel]);

  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zero-bill-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
              Amount: 0
            </span>
            <h2
              id="zero-bill-confirm-title"
              className="mt-2 text-lg font-semibold text-zinc-900"
            >
              No amount entered for {pending.billDateLabel}
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              <span className="font-medium text-zinc-900">
                {pending.row.name}
              </span>{" "}
              has no bill amount or payment entered for {pending.billDateLabel}.
              Do you want to enter today&apos;s amount first or send a balance
              reminder?
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100"
          >
            Esc
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
          <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            WhatsApp Message Preview
          </div>
          <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-zinc-800">
            {pending.messageText}
          </pre>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSendAnyway}
            className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-100"
          >
            Send Anyway
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => onEnterAmount(pending.row, pending.billDay)}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Enter Amount
          </button>
        </div>
      </div>
    </div>
  );
}
