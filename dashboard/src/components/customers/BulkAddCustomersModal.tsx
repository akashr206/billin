"use client";

import {
  ChangeEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Plus, UploadSimple } from "@phosphor-icons/react";
import { parseBulkCustomersText } from "@/lib/bulk-customers.mjs";
import {
  formatMoneyDisplay,
  type BillTargetType,
} from "@/lib/ledger-math.mjs";
import { SlidingTabs } from "@/components/ui/SlidingTabs";

interface BulkAddCustomersModalProps {
  open: boolean;
  existingNames: string[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface GridDraftRow {
  id: number;
  name: string;
  destination: string;
  openingBalance: string;
}

function makeEmptyGridRows(startId: number, count: number): GridDraftRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: startId + idx,
    name: "",
    destination: "",
    openingBalance: "",
  }));
}

export function BulkAddCustomersModal({
  open,
  existingNames,
  onClose,
  onSaved,
}: BulkAddCustomersModalProps) {
  const [mode, setMode] = useState<"paste" | "grid">("paste");
  const [targetType, setTargetType] = useState<BillTargetType>("phone");
  const [pasteText, setPasteText] = useState("");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [gridRows, setGridRows] = useState<GridDraftRow[]>(() =>
    makeEmptyGridRows(1, 10)
  );
  const nextRowIdRef = useRef(11);
  const gridInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedPasteRows = useMemo(
    () => parseBulkCustomersText(pasteText, existingNames, targetType),
    [pasteText, existingNames, targetType]
  );

  const existingNameSet = useMemo(
    () =>
      new Set(
        existingNames.map((n) => n.trim().toLowerCase()).filter(Boolean)
      ),
    [existingNames]
  );

  const readyPasteRows = useMemo(() => {
    return parsedPasteRows.filter((row) => {
      if (row.error) return false;
      if (skipDuplicates && row.duplicateWarning) return false;
      return true;
    });
  }, [parsedPasteRows, skipDuplicates]);

  const parsedGridSummary = useMemo(() => {
    const valid: Array<{
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance: number;
    }> = [];
    const errors: string[] = [];

    gridRows.forEach((row, idx) => {
      const trimmedName = row.name.trim();
      const trimmedDestination = row.destination.trim();
      const trimmedBal = row.openingBalance.trim();

      if (!trimmedName && !trimmedDestination && !trimmedBal) return;

      if (!trimmedName) {
        errors.push(`Row ${idx + 1}: Customer name is required.`);
        return;
      }

      const parsedBal = Number(trimmedBal.replace(/[₹,\s]/g, "") || "0");
      if (!Number.isFinite(parsedBal)) {
        errors.push(`Row ${idx + 1} (${trimmedName}): Invalid balance.`);
        return;
      }

      valid.push({
        name: trimmedName,
        phone: targetType === "phone" ? trimmedDestination || null : null,
        whatsappGroup:
          targetType === "group" ? trimmedDestination || null : null,
        billTargetType: targetType,
        openingBalance: parsedBal,
      });
    });

    return { valid, errors };
  }, [gridRows, targetType]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  function handleFileImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    void file.text().then((content) => {
      setPasteText(content);
      setMode("paste");
    });
    event.target.value = "";
  }

  function handleAppendGridRows(count = 5) {
    const start = nextRowIdRef.current;
    nextRowIdRef.current += count;
    setGridRows((prev) => [...prev, ...makeEmptyGridRows(start, count)]);
  }

  function focusGridCell(rowIdx: number, colIdx: number) {
    const el = gridInputRefs.current[`${rowIdx}:${colIdx}`];
    if (el) {
      el.focus();
      el.select();
    }
  }

  function handleGridCellKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: 0 | 1 | 2
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();

    if (event.shiftKey) {
      if (colIdx > 0) {
        focusGridCell(rowIdx, colIdx - 1);
      } else if (rowIdx > 0) {
        focusGridCell(rowIdx - 1, 2);
      }
      return;
    }

    if (colIdx < 2) {
      focusGridCell(rowIdx, colIdx + 1);
      return;
    }

    const nextRowIdx = rowIdx + 1;
    if (nextRowIdx < gridRows.length) {
      focusGridCell(nextRowIdx, 0);
      return;
    }

    handleAppendGridRows(5);
    window.requestAnimationFrame(() => {
      focusGridCell(nextRowIdx, 0);
    });
  }

  async function handleSubmit() {
    setError(null);

    let payloadCustomers: Array<{
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance: number;
    }> = [];

    if (mode === "paste") {
      if (readyPasteRows.length === 0) {
        setError("Paste at least one valid customer row to add.");
        return;
      }
      payloadCustomers = readyPasteRows.map((r) => ({
        name: r.name,
        phone: r.phone,
        whatsappGroup: r.whatsappGroup,
        billTargetType: r.billTargetType,
        openingBalance: r.openingBalance,
      }));
    } else {
      if (parsedGridSummary.errors.length > 0) {
        setError(parsedGridSummary.errors[0]);
        return;
      }
      if (parsedGridSummary.valid.length === 0) {
        setError("Enter at least one customer name in the grid.");
        return;
      }
      payloadCustomers = parsedGridSummary.valid;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/customers/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customers: payloadCustomers }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Failed to add customers.");
      }

      setPasteText("");
      setGridRows(makeEmptyGridRows(nextRowIdRef.current, 10));
      nextRowIdRef.current += 10;
      await onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save customers."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const readyCount =
    mode === "paste" ? readyPasteRows.length : parsedGridSummary.valid.length;

  return (
    <div
      className="t-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-add-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="t-modal-panel flex w-full max-w-3xl max-h-[92dvh] flex-col rounded-t-2xl sm:rounded-2xl border border-zinc-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 sm:px-6 py-4">
          <div>
            <h2
              id="bulk-add-title"
              className="text-lg font-semibold text-zinc-900"
            >
              Bulk Add Customers
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Add 30+ customers at once by pasting from Excel or using the quick grid.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
          >
            Esc
          </button>
        </div>

        {/* Mode & Destination Type Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/70 px-5 sm:px-6 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <SlidingTabs
              ariaLabel="Bulk customer entry mode"
              size="sm"
              value={mode}
              onChange={(val) => {
                setMode(val);
                setError(null);
              }}
              options={[
                { value: "paste", label: "Paste List / CSV" },
                { value: "grid", label: "Quick Grid" },
              ]}
            />
            <SlidingTabs<BillTargetType>
              ariaLabel="Bulk destination type"
              size="sm"
              value={targetType}
              onChange={(val) => {
                setTargetType(val);
                setError(null);
              }}
              options={[
                { value: "phone", label: "Phones" },
                { value: "group", label: "Groups" },
              ]}
            />
          </div>

          {mode === "paste" ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 focus-within:ring-2 focus-within:ring-emerald-600/40">
              <UploadSimple size={15} aria-hidden="true" />
              <span>Upload .csv / .txt</span>
              <input
                type="file"
                accept=".csv,.tsv,.txt"
                onChange={handleFileImport}
                className="sr-only"
              />
            </label>
          ) : (
            <button
              type="button"
              onClick={() => handleAppendGridRows(5)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              <Plus size={14} weight="bold" aria-hidden="true" />
              <span>Add 5 Rows</span>
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
          {mode === "paste" ? (
            <>
              <div className="space-y-2">
                <label
                  htmlFor="bulk-paste-input"
                  className="block text-sm font-medium text-zinc-800"
                >
                  Paste customer rows
                </label>
                <textarea
                  id="bulk-paste-input"
                  name="bulkPasteText"
                  rows={6}
                  spellCheck={false}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={
                    targetType === "group"
                      ? "Ramesh General Store, Ramesh Daily Bills, 1200\nShree Mart, Shree Mart Bills\nKiran Traders…"
                      : "Ramesh General Store, 9876543210, 1200\nShree Mart, 9988776655\nKiran Traders…"
                  }
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-base sm:text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                  <span>
                    Format:{" "}
                    <strong className="text-zinc-700">
                      {targetType === "group"
                        ? "Name, WhatsApp Group, Balance"
                        : "Name, Phone, Balance"}
                    </strong>{" "}
                    (supports tabs from Excel, commas, or name-only lines).
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-zinc-700">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="rounded border-zinc-300 text-emerald-600 focus-visible:ring-emerald-600"
                    />
                    <span>Skip duplicate names</span>
                  </label>
                </div>
              </div>

              {parsedPasteRows.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-zinc-200">
                  <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-medium text-zinc-700">
                    <span>
                      Preview ({readyPasteRows.length} will be added)
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      {parsedPasteRows.length} lines detected
                    </span>
                  </div>
                  <div className="max-h-56 overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-zinc-200 bg-zinc-50/70 text-left text-zinc-500">
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">
                            {targetType === "group" ? "WhatsApp Group" : "Phone"}
                          </th>
                          <th className="px-3 py-2 text-right">
                            Initial Bal
                          </th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {parsedPasteRows.map((row) => {
                          const willSkip =
                            !row.error &&
                            skipDuplicates &&
                            Boolean(row.duplicateWarning);
                          return (
                            <tr
                              key={`${row.lineNumber}-${row.name}`}
                              className={willSkip ? "opacity-55" : undefined}
                            >
                              <td className="px-3 py-2 font-mono text-zinc-400 tabular-nums">
                                {row.lineNumber}
                              </td>
                              <td className="px-3 py-2 font-medium text-zinc-900">
                                {row.name || "—"}
                              </td>
                              <td className="px-3 py-2 font-mono text-zinc-600">
                                {(row.billTargetType === "group"
                                  ? row.whatsappGroup
                                  : row.phone) ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums text-zinc-800">
                                {formatMoneyDisplay(row.openingBalance)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {row.error ? (
                                  <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700">
                                    {row.error}
                                  </span>
                                ) : row.duplicateWarning ? (
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-800">
                                    {willSkip
                                      ? "Skipped (duplicate)"
                                      : row.duplicateWarning}
                                  </span>
                                ) : (
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                                    Ready
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-zinc-200">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-zinc-600">
                    <th className="w-10 px-2.5 py-2.5 text-center">#</th>
                    <th className="px-2.5 py-2.5">Customer Name *</th>
                    <th className="px-2.5 py-2.5">
                      {targetType === "group"
                        ? "WhatsApp Group"
                        : "WhatsApp Phone"}
                    </th>
                    <th className="w-36 px-2.5 py-2.5 text-right">
                      Initial Bal
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {gridRows.map((row, idx) => {
                    const isExisting =
                      row.name.trim().length > 0 &&
                      existingNameSet.has(row.name.trim().toLowerCase());
                    return (
                      <tr key={row.id}>
                        <td className="px-2.5 py-1.5 text-center font-mono text-zinc-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            ref={(el) => {
                              gridInputRefs.current[`${idx}:0`] = el;
                            }}
                            type="text"
                            name={`grid-name-${idx}`}
                            autoComplete="off"
                            aria-label={`Row ${idx + 1} customer name`}
                            value={row.name}
                            onChange={(e) =>
                              setGridRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id
                                    ? { ...item, name: e.target.value }
                                    : item
                                )
                              )
                            }
                            onKeyDown={(e) => handleGridCellKeyDown(e, idx, 0)}
                            placeholder="Customer name…"
                            className={`w-full rounded-lg border px-2.5 py-2 text-base sm:text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30 ${
                              isExisting
                                ? "border-amber-300 bg-amber-50/40"
                                : "border-zinc-200 bg-white"
                            }`}
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            ref={(el) => {
                              gridInputRefs.current[`${idx}:1`] = el;
                            }}
                            type={targetType === "group" ? "text" : "tel"}
                            name={`grid-destination-${idx}`}
                            autoComplete="off"
                            aria-label={`Row ${idx + 1} ${
                              targetType === "group"
                                ? "WhatsApp group"
                                : "WhatsApp phone"
                            }`}
                            value={row.destination}
                            onChange={(e) =>
                              setGridRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id
                                    ? { ...item, destination: e.target.value }
                                    : item
                                )
                              )
                            }
                            onKeyDown={(e) => handleGridCellKeyDown(e, idx, 1)}
                            placeholder={
                              targetType === "group"
                                ? "Exact group title…"
                                : "+91 98765 43210…"
                            }
                            className={`w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-base sm:text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30 ${
                              targetType === "phone" ? "font-mono" : ""
                            }`}
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            ref={(el) => {
                              gridInputRefs.current[`${idx}:2`] = el;
                            }}
                            type="text"
                            name={`grid-balance-${idx}`}
                            inputMode="decimal"
                            autoComplete="off"
                            aria-label={`Row ${idx + 1} closing balance`}
                            value={row.openingBalance}
                            onChange={(e) =>
                              setGridRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id
                                    ? { ...item, openingBalance: e.target.value }
                                    : item
                                )
                              )
                            }
                            onKeyDown={(e) => handleGridCellKeyDown(e, idx, 2)}
                            placeholder="0"
                            className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-right font-mono text-base sm:text-xs text-zinc-900 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-5 sm:px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">
          <span
            aria-live="polite"
            className="text-sm text-zinc-500 tabular-nums"
          >
            {readyCount > 0
              ? `${readyCount} customer${readyCount === 1 ? "" : "s"} ready`
              : "No rows ready yet"}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || readyCount === 0}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              {submitting
                ? "Adding…"
                : `Add ${readyCount || ""} Customer${readyCount === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
