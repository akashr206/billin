"use client";

import { ChangeEvent, useState } from "react";

interface PreviewResult {
  valid: boolean;
  checksumVerified: boolean;
  exportedAt: string;
  backupCounts: {
    customers: number;
    entries: number;
    auditLogs: number;
  };
  currentCounts: {
    customers: number;
    entries: number;
  };
}

interface BackupRestoreModalProps {
  open: boolean;
  onClose: () => void;
  onRestored: () => Promise<void>;
}

export function BackupRestoreModal({
  open,
  onClose,
  onRestored,
}: BackupRestoreModalProps) {
  const [snapshot, setSnapshot] = useState<unknown>(null);
  const [fileName, setFileName] = useState<string>("");
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function resetState() {
    setSnapshot(null);
    setFileName("");
    setPreview(null);
    setError(null);
  }

  function handleClose() {
    if (loading) return;
    resetState();
    onClose();
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);
    setPreview(null);
    setFileName(file.name);
    setLoading(true);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;

      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview", snapshot: parsed }),
      });
      const result = (await response.json()) as PreviewResult & { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Invalid backup file.");
      }

      setSnapshot(parsed);
      setPreview(result);
    } catch (err) {
      setSnapshot(null);
      setError(err instanceof Error ? err.message : "Failed to inspect backup.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmRestore() {
    if (!snapshot || !preview) return;
    setError(null);
    setLoading(true);

    try {
      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "apply", snapshot }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Failed to restore backup.");
      }

      await onRestored();
      resetState();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to restore backup.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restore-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="restore-modal-title"
              className="text-lg font-semibold text-zinc-900"
            >
              Restore From JSON Backup
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              Verifies SHA-256 checksum and previews counts before replacing live
              rows inside a single atomic transaction.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100"
          >
            Close
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-4 py-6 text-center hover:border-emerald-500">
            <span className="text-sm font-medium text-zinc-800">
              {fileName || "Choose a billin-backup-*.json file"}
            </span>
            <span className="mt-1 text-xs text-zinc-500">
              Download a fresh backup first if you want to keep your current state.
            </span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelect}
              disabled={loading}
              className="sr-only"
            />
          </label>

          {preview && (
            <div className="space-y-2.5 rounded-lg border border-emerald-200 bg-emerald-50/80 p-4 text-sm">
              <div className="flex items-center justify-between font-medium text-emerald-900">
                <span>Checksum Verified</span>
                <span className="font-mono text-xs">
                  {new Date(preview.exportedAt).toLocaleString()}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-zinc-700">
                <div className="rounded bg-white p-2.5">
                  <div className="text-xs text-zinc-500">In Backup File</div>
                  <div className="mt-0.5 font-mono text-sm font-medium">
                    {preview.backupCounts.customers} customers ·{" "}
                    {preview.backupCounts.entries} entries
                  </div>
                </div>
                <div className="rounded bg-white p-2.5">
                  <div className="text-xs text-zinc-500">Current Database</div>
                  <div className="mt-0.5 font-mono text-sm font-medium">
                    {preview.currentCounts.customers} customers ·{" "}
                    {preview.currentCounts.entries} entries
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmRestore}
              disabled={!preview || loading}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Processing..." : "Confirm Atomic Restore"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
