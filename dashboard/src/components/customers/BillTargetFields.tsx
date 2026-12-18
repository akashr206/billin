"use client";

import type { BillTargetType } from "@/lib/ledger-math.mjs";
import { SlidingTabs } from "@/components/ui/SlidingTabs";

interface BillTargetFieldsProps {
  idPrefix: string;
  targetType: BillTargetType;
  phone: string;
  whatsappGroup: string;
  required?: boolean;
  autoFocusInput?: boolean;
  onTargetTypeChange: (next: BillTargetType) => void;
  onPhoneChange: (next: string) => void;
  onWhatsappGroupChange: (next: string) => void;
}

/**
 * Shared form section for choosing how a customer receives bills (Phone or WhatsApp Group)
 * and entering the corresponding destination.
 */
export function BillTargetFields({
  idPrefix,
  targetType,
  phone,
  whatsappGroup,
  required = false,
  autoFocusInput = false,
  onTargetTypeChange,
  onPhoneChange,
  onWhatsappGroupChange,
}: BillTargetFieldsProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-800">
          Send Bills To
        </span>
        <SlidingTabs<BillTargetType>
          ariaLabel="Bill delivery destination type"
          size="sm"
          value={targetType}
          onChange={onTargetTypeChange}
          options={[
            { value: "phone", label: "Mobile Number" },
            { value: "group", label: "WhatsApp Group" },
          ]}
        />
      </div>

      {targetType === "group" ? (
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-group`}
            className="block text-sm font-medium text-zinc-800"
          >
            WhatsApp Group Name {required ? "*" : "(optional)"}
          </label>
          <input
            id={`${idPrefix}-group`}
            name="whatsappGroup"
            type="text"
            autoComplete="off"
            autoFocus={autoFocusInput}
            required={required}
            value={whatsappGroup}
            onChange={(e) => onWhatsappGroupChange(e.target.value)}
            placeholder="e.g. Ramesh Daily Bills"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
          />
          <p className="text-xs text-zinc-500">
            Enter the exact WhatsApp group title. Desktop extension opens it automatically; mobile opens the WhatsApp picker.
          </p>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-phone`}
            className="block text-sm font-medium text-zinc-800"
          >
            WhatsApp Phone {required ? "*" : "(optional)"}
          </label>
          <input
            id={`${idPrefix}-phone`}
            name="phone"
            type="tel"
            autoComplete="tel"
            autoFocus={autoFocusInput}
            required={required}
            value={phone}
            onChange={(e) => onPhoneChange(e.target.value)}
            placeholder="+91 98765 43210"
            className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
          />
        </div>
      )}
    </div>
  );
}
