"use client";

import type { RefObject } from "react";

interface OpeningBalanceFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  isEdit: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Editable Initial Closing Balance input for creating or updating a customer.
 */
export function OpeningBalanceField({
  id,
  value,
  onChange,
  isEdit,
  inputRef,
}: OpeningBalanceFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-zinc-800">
        Initial Closing Balance
      </label>

      <input
        ref={inputRef}
        id={id}
        name="openingBalance"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-zinc-900 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
      />

      <p className="text-xs text-zinc-500">
        {isEdit
          ? "Changing this recalculates all monthly closing balances for this customer."
          : "Existing balance when adding this customer."}
      </p>
    </div>
  );
}
