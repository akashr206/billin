"use client";

import { FormEvent, useState } from "react";
import type { BillTargetType } from "@/lib/ledger-math.mjs";
import { BillTargetFields } from "@/components/customers/BillTargetFields";

export interface NewCustomerInput {
  name: string;
  phone: string | null;
  whatsappGroup: string | null;
  billTargetType: BillTargetType;
  openingBalance: number;
}

interface QuickAddCustomerModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitCustomer: (input: NewCustomerInput) => void;
}

export function QuickAddCustomerModal({
  open,
  onClose,
  onSubmitCustomer,
}: QuickAddCustomerModalProps) {
  const [name, setName] = useState("");
  const [billTargetType, setBillTargetType] =
    useState<BillTargetType>("phone");
  const [phone, setPhone] = useState("");
  const [whatsappGroup, setWhatsappGroup] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Customer name is required.");
      return;
    }

    const parsedOpening = Number(openingBalance.replace(/,/g, "").trim() || "0");
    if (!Number.isFinite(parsedOpening)) {
      setError("Closing balance must be a valid number.");
      return;
    }

    onSubmitCustomer({
      name: trimmedName,
      phone: phone.trim() || null,
      whatsappGroup: whatsappGroup.trim() || null,
      billTargetType,
      openingBalance: parsedOpening,
    });

    setName("");
    setBillTargetType("phone");
    setPhone("");
    setWhatsappGroup("");
    setOpeningBalance("0");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-customer-title"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="quick-add-customer-title"
              className="text-lg font-semibold text-zinc-900"
            >
              Add Customer Row
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Quickly add a customer to the sheet. Full edit/delete management
              will be added later.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100"
          >
            Esc
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="customer-name"
              className="block text-sm font-medium text-zinc-800"
            >
              Customer Name *
            </label>
            <input
              id="customer-name"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh General Store"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <BillTargetFields
            idPrefix="quick-add-customer"
            targetType={billTargetType}
            phone={phone}
            whatsappGroup={whatsappGroup}
            onTargetTypeChange={setBillTargetType}
            onPhoneChange={setPhone}
            onWhatsappGroupChange={setWhatsappGroup}
          />

          <div>
            <label
              htmlFor="customer-opening"
              className="block text-sm font-medium text-zinc-800"
            >
              Initial Closing Balance
            </label>
            <input
              id="customer-opening"
              type="text"
              inputMode="decimal"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              placeholder="0"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm font-mono text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Add Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
