"use client";

import { FormEvent } from "react";
import { useWhatsAppConfig, type DeliveryMode } from "@/lib/whatsapp-client";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface WhatsAppSettingsModalProps {
  open: boolean;
  notice?: string | null;
  onClose: () => void;
}

export function WhatsAppSettingsModal({
  open,
  notice,
  onClose,
}: WhatsAppSettingsModalProps) {
  const {
    extensionId,
    deliveryMode,
    countryCode,
    effectiveChannel,
    setExtensionId,
    setDeliveryMode,
    setCountryCode,
  } = useWhatsAppConfig();

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-settings-title"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="wa-settings-title"
              className="text-lg font-semibold text-zinc-900"
            >
              WhatsApp Delivery Settings
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Currently active:{" "}
              <span className="font-medium text-emerald-700">
                {effectiveChannel === "wa_me"
                  ? "Direct wa.me Link (Mobile / App)"
                  : "Chrome Extension (WhatsApp Web)"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100"
          >
            Done
          </button>
        </div>

        {notice && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="wa-delivery-mode"
              className="block text-sm font-medium text-zinc-800"
            >
              Delivery Mode
            </label>
            <div className="mt-1.5">
              <CustomSelect<DeliveryMode>
                id="wa-delivery-mode"
                ariaLabel="Delivery Mode"
                fullWidth
                size="md"
                value={deliveryMode}
                onChange={(nextMode) => setDeliveryMode(nextMode)}
                options={[
                  {
                    value: "auto",
                    label: "Auto",
                    description: "Chrome Extension on desktop, wa.me on phone",
                  },
                  {
                    value: "extension",
                    label: "Desktop Chrome Extension",
                    description: "Draft directly inside WhatsApp Web",
                  },
                  {
                    value: "wa_me",
                    label: "Direct wa.me Link",
                    description: "Open WhatsApp app directly on mobile/desktop",
                  },
                ]}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="wa-extension-id"
              className="block text-sm font-medium text-zinc-800"
            >
              Chrome Extension ID (for Desktop)
            </label>
            <input
              id="wa-extension-id"
              type="text"
              value={extensionId}
              onChange={(e) => setExtensionId(e.target.value)}
              placeholder="e.g. abcdefghijklmnopqrstuvwxyzabcdef"
              autoComplete="off"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base sm:text-sm font-mono text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
            <p className="mt-1 text-xs text-zinc-500">
              Copy from <span className="font-mono">chrome://extensions</span>{" "}
              (saved locally in this browser).
            </p>
          </div>

          <div>
            <label
              htmlFor="wa-country-code"
              className="block text-sm font-medium text-zinc-800"
            >
              Default Country Code (for 10-digit numbers on wa.me)
            </label>
            <input
              id="wa-country-code"
              type="text"
              inputMode="numeric"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              placeholder="91"
              className="mt-1.5 w-28 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base sm:text-sm font-mono text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
