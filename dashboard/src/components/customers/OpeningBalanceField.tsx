"use client";

import type { RefObject } from "react";
import { LockSimple, LockSimpleOpen } from "@phosphor-icons/react";

interface OpeningBalanceFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  isEdit: boolean;
  unlocked: boolean;
  onUnlock: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Editable Initial Closing Balance input with a Lock/Unlock guard on existing customers
 * so accidental edits cannot silently shift historical balances.
 */
export function OpeningBalanceField({
  id,
  value,
  onChange,
  isEdit,
  unlocked,
  onUnlock,
  inputRef,
}: OpeningBalanceFieldProps) {
  const locked = isEdit && !unlocked;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-zinc-800">
          Initial Closing Balance
        </label>

        {isEdit && (
          <button
            type="button"
            onClick={onUnlock}
            disabled={unlocked}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition ${
              unlocked
                ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 cursor-default"
                : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            {unlocked ? (
              <>
                <LockSimpleOpen size={13} aria-hidden="true" />
                <span>Unlocked</span>
              </>
            ) : (
              <>
                <LockSimple size={13} aria-hidden="true" />
                <span>Unlock to edit</span>
              </>
            )}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        name="openingBalance"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        disabled={locked}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-xl border px-3.5 py-2.5 font-mono text-base sm:text-sm focus-visible:outline-none focus-visible:ring-2 ${
          locked
            ? "border-zinc-200 bg-zinc-100 text-zinc-500 cursor-not-allowed"
            : "border-zinc-300 bg-white text-zinc-900 focus-visible:border-emerald-600 focus-visible:ring-emerald-600/30"
        }`}
      />

      <p
        className={`text-xs ${
          isEdit && unlocked ? "text-amber-700" : "text-zinc-500"
        }`}
      >
        {!isEdit
          ? "Existing balance when adding this customer."
          : unlocked
          ? "Warning: changing this recalculates all monthly closing balances for this customer."
          : "Locked to prevent accidental edits across past months."}
      </p>
    </div>
  );
}
