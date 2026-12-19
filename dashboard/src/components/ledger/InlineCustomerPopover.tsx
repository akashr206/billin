"use client";

import { FormEvent, useRef, useState } from "react";
import type { BillTargetType, CustomerMonthRow } from "@/lib/ledger-math.mjs";
import { BillTargetFields } from "@/components/customers/BillTargetFields";
import { OpeningBalanceField } from "@/components/customers/OpeningBalanceField";

interface InlineCustomerModalProps {
  customer: CustomerMonthRow | null;
  sendAfterSave: boolean;
  onClose: () => void;
  onSaveCustomer: (
    customerId: string,
    updates: {
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance?: number;
    },
    andSend: boolean
  ) => Promise<void>;
}

export function InlineCustomerModal({
  customer,
  sendAfterSave,
  onClose,
  onSaveCustomer,
}: InlineCustomerModalProps) {
  if (!customer) return null;

  return (
    <InlineCustomerForm
      key={`${customer.customerId}-${sendAfterSave ? "send" : "edit"}`}
      customer={customer}
      sendAfterSave={sendAfterSave}
      onClose={onClose}
      onSaveCustomer={onSaveCustomer}
    />
  );
}

function InlineCustomerForm({
  customer,
  sendAfterSave,
  onClose,
  onSaveCustomer,
}: {
  customer: CustomerMonthRow;
  sendAfterSave: boolean;
  onClose: () => void;
  onSaveCustomer: (
    customerId: string,
    updates: {
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance?: number;
    },
    andSend: boolean
  ) => Promise<void>;
}) {
  const [name, setName] = useState(customer.name);
  const [billTargetType, setBillTargetType] = useState<BillTargetType>(
    customer.billTargetType === "group" ? "group" : "phone"
  );
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [whatsappGroup, setWhatsappGroup] = useState(
    customer.whatsappGroup ?? ""
  );
  const [openingBalance, setOpeningBalance] = useState(
    String(customer.openingBalance)
  );
  const [unlockedInitial, setUnlockedInitial] = useState(false);
  const balanceInputRef = useRef<HTMLInputElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Customer name is required.");
      return;
    }

    const trimmedPhone = phone.trim();
    const trimmedGroup = whatsappGroup.trim();
    if (sendAfterSave) {
      if (billTargetType === "group") {
        if (!trimmedGroup) {
          setError("Enter the WhatsApp group name.");
          return;
        }
      } else if (trimmedPhone.replace(/\D+/g, "").length < 7) {
        setError("Enter a valid WhatsApp phone number (7 to 15 digits).");
        return;
      }
    }

    const updates: {
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance?: number;
    } = {
      name: trimmedName,
      phone: trimmedPhone || null,
      whatsappGroup: trimmedGroup || null,
      billTargetType,
    };

    if (!sendAfterSave && unlockedInitial) {
      const parsedOpening = Number(
        openingBalance.replace(/,/g, "").trim() || "0"
      );
      if (!Number.isFinite(parsedOpening)) {
        setError("Initial closing balance must be a valid number.");
        balanceInputRef.current?.focus();
        return;
      }
      updates.openingBalance = parsedOpening;
    }

    setSubmitting(true);
    try {
      await onSaveCustomer(customer.customerId, updates, sendAfterSave);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save customer."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inline-edit-customer-title"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="inline-edit-customer-title"
              className="text-lg font-semibold text-zinc-900"
            >
              {sendAfterSave ? "Add WhatsApp Destination" : "Edit Customer"}
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              {sendAfterSave
                ? `Choose a phone number or WhatsApp group for ${customer.name}.`
                : "Update customer name, WhatsApp destination, and initial balance."}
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
              htmlFor="inline-customer-name"
              className="block text-sm font-medium text-zinc-800"
            >
              Customer Name *
            </label>
            <input
              id="inline-customer-name"
              type="text"
              required
              autoFocus={!sendAfterSave}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <BillTargetFields
            idPrefix="inline-customer"
            targetType={billTargetType}
            phone={phone}
            whatsappGroup={whatsappGroup}
            required={sendAfterSave}
            autoFocusInput={sendAfterSave}
            onTargetTypeChange={setBillTargetType}
            onPhoneChange={setPhone}
            onWhatsappGroupChange={setWhatsappGroup}
          />

          {!sendAfterSave && (
            <OpeningBalanceField
              id="inline-customer-opening"
              value={openingBalance}
              onChange={setOpeningBalance}
              isEdit
              unlocked={unlockedInitial}
              onUnlock={() => {
                setUnlockedInitial(true);
                window.setTimeout(() => balanceInputRef.current?.focus(), 0);
              }}
              inputRef={balanceInputRef}
            />
          )}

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
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting
                ? "Saving…"
                : sendAfterSave
                ? "Save & Open WhatsApp"
                : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
