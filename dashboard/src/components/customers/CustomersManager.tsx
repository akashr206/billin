"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Table,
  Archive,
  ArrowCounterClockwise,
  SignOut,
} from "@phosphor-icons/react";
import { signOutClient } from "@/lib/auth-client";
import {
  formatIsoDate,
  formatMoneyDisplay,
  getCustomerBillTarget,
  type BillTargetType,
} from "@/lib/ledger-math.mjs";
import { SlidingTabs } from "@/components/ui/SlidingTabs";
import { BillTargetFields } from "./BillTargetFields";
import { BulkAddCustomersModal } from "./BulkAddCustomersModal";
import { DashboardInsights, type DashboardSummary } from "./DashboardInsights";
import { OpeningBalanceField } from "./OpeningBalanceField";

interface CustomerSummary {
  customerId: string;
  name: string;
  phone: string | null;
  whatsappGroup: string | null;
  billTargetType: BillTargetType;
  openingBalance: number;
  sortOrder: number;
  isActive: boolean;
  currentBalance: number;
  lastSentAt: string | null;
}

type CustomerFilterTab = "active" | "missing_phone" | "archived";

function getLocalTodayIso(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

class UnauthorizedError extends Error {
  constructor() {
    super("Session expired.");
    this.name = "UnauthorizedError";
  }
}

async function fetchDashboardAndCustomers(): Promise<{
  customers: CustomerSummary[];
  summary: DashboardSummary | null;
}> {
  const todayIso = getLocalTodayIso();
  const [customersRes, summaryRes] = await Promise.all([
    fetch("/api/customers?includeArchived=true", { cache: "no-store" }),
    fetch(`/api/dashboard/summary?date=${todayIso}`, { cache: "no-store" }),
  ]);

  if (customersRes.status === 401 || summaryRes.status === 401) {
    throw new UnauthorizedError();
  }

  const customersPayload = (await customersRes.json()) as {
    error?: string;
    customers?: CustomerSummary[];
  };
  if (!customersRes.ok || !customersPayload.customers) {
    throw new Error(customersPayload.error || "Failed to load customers.");
  }

  let summary: DashboardSummary | null = null;
  if (summaryRes.ok) {
    summary = (await summaryRes.json()) as DashboardSummary;
  }

  return {
    customers: customersPayload.customers,
    summary,
  };
}

export function CustomersManager() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<CustomerFilterTab>("active");

  const [editingCustomer, setEditingCustomer] =
    useState<CustomerSummary | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const directoryRef = useRef<HTMLElement | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardAndCustomers();
      setCustomers(data.customers);
      setSummary(data.summary);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        router.replace("/login");
        router.refresh();
        return;
      }
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    fetchDashboardAndCustomers()
      .then((data) => {
        if (!cancelled) {
          setCustomers(data.customers);
          setSummary(data.summary);
          setError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof UnauthorizedError) {
          router.replace("/login");
          router.refresh();
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load dashboard data."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const existingActiveNames = useMemo(
    () => customers.filter((c) => c.isActive).map((c) => c.name),
    [customers]
  );

  const counts = useMemo(() => {
    let active = 0;
    let missingPhone = 0;
    let archived = 0;
    for (const c of customers) {
      if (!c.isActive) {
        archived += 1;
      } else {
        active += 1;
        if (!getCustomerBillTarget(c).value) missingPhone += 1;
      }
    }
    return { active, missingPhone, archived };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (tab === "active" && !c.isActive) return false;
      if (
        tab === "missing_phone" &&
        (!c.isActive || Boolean(getCustomerBillTarget(c).value))
      ) {
        return false;
      }
      if (tab === "archived" && c.isActive) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        Boolean(c.phone?.toLowerCase().includes(q)) ||
        Boolean(c.whatsappGroup?.toLowerCase().includes(q))
      );
    });
  }, [customers, search, tab]);

  async function handleToggleArchive(customer: CustomerSummary) {
    setError(null);
    try {
      const response = await fetch(`/api/customers/${customer.customerId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !customer.isActive }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Failed to update customer status.");
      }
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update customer."
      );
    }
  }

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900">
      <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              <ArrowLeft size={16} weight="regular" aria-hidden="true" />
              <span>Billing Sheet</span>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 text-balance">
                Dashboard &amp; Customers
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await signOutClient();
                router.replace("/login");
                router.refresh();
              }}
              aria-label="Sign out"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              <SignOut size={16} weight="regular" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 sm:px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              <Plus size={16} weight="bold" aria-hidden="true" />
              <span>Add Customer</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 sm:px-8 py-6 sm:py-8 space-y-8">
        <DashboardInsights
          summary={summary}
          loading={loading}
          onShowMissingPhone={() => {
            setTab("missing_phone");
            directoryRef.current?.scrollIntoView({ behavior: "smooth" });
          }}
          onSelectCustomerById={(customerId) => {
            const match = customers.find((c) => c.customerId === customerId);
            if (match) setEditingCustomer(match);
          }}
        />

        <section
          ref={directoryRef}
          aria-labelledby="manage-customers-heading"
          className="scroll-mt-20 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="manage-customers-heading"
                className="text-lg sm:text-xl font-semibold tracking-tight text-zinc-900 text-balance"
              >
                Manage Customers
              </h2>
              <p className="mt-0.5 text-sm text-zinc-500">
                Update phone numbers, review closing balances, or onboard many customers at once.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              <Table size={18} weight="regular" className="text-emerald-700" aria-hidden="true" />
              <span>Bulk Add (30+)</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <SlidingTabs
              ariaLabel="Filter customers"
              value={tab}
              onChange={setTab}
              options={[
                { value: "active", label: "Active", badge: counts.active },
                {
                  value: "missing_phone",
                  label: "Missing Destination",
                  badge: counts.missingPhone,
                },
                {
                  value: "archived",
                  label: "Archived",
                  badge: counts.archived,
                },
              ]}
            />

            <div className="relative w-full sm:w-80">
              <MagnifyingGlass
                size={16}
                weight="regular"
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                name="customer-search"
                autoComplete="off"
                spellCheck={false}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone…"
                aria-label="Search customers by name or phone"
                className="w-full rounded-xl border border-zinc-300 bg-white pl-10 pr-4 py-2.5 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-500 transition focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
            {loading ? (
              <div className="px-6 py-14 text-center text-sm text-zinc-500">
                Loading customers…
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-zinc-500">
                No customers match this view.
              </div>
            ) : (
              <>
                {/* Mobile card layout */}
                <div className="divide-y divide-zinc-200 sm:hidden">
                  {filteredCustomers.map((customer) => {
                    const target = getCustomerBillTarget(customer);
                    return (
                    <div
                      key={customer.customerId}
                      className="p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-base font-semibold text-zinc-900">
                            {customer.name}
                          </div>
                          <div className="mt-1 text-sm">
                            {target.value ? (
                              target.type === "group" ? (
                                <span className="inline-flex items-center gap-1.5 text-zinc-700">
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 ring-1 ring-emerald-200">
                                    Group
                                  </span>
                                  <span className="truncate">
                                    {target.value}
                                  </span>
                                </span>
                              ) : (
                                <span className="font-mono text-zinc-600">
                                  {target.value}
                                </span>
                              )
                            ) : (
                              <span className="inline-block rounded-md bg-amber-50 px-2 py-0.5 font-sans text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                                Missing Destination
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs text-zinc-500">
                            Current Bal
                          </div>
                          <div
                            className={`font-mono text-base font-semibold tabular-nums ${
                              customer.currentBalance < 0
                                ? "text-emerald-700"
                                : "text-zinc-900"
                            }`}
                          >
                            {formatMoneyDisplay(customer.currentBalance)}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-zinc-500">
                        {customer.lastSentAt
                          ? `Sent ${new Date(customer.lastSentAt).toLocaleDateString([], { month: "short", day: "numeric" })}`
                          : "No bills sent"}
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setEditingCustomer(customer)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
                        >
                          <PencilSimple size={15} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleArchive(customer)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                            customer.isActive
                              ? "border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                              : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          }`}
                        >
                          {customer.isActive ? "Archive" : "Restore"}
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>

                {/* Desktop table layout */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 bg-zinc-50 text-left text-xs font-semibold uppercase tracking-wide text-zinc-500">
                        <th className="px-5 py-3.5">Customer</th>
                        <th className="px-5 py-3.5">WhatsApp Destination</th>
                        <th className="px-5 py-3.5 text-right">Current Bal</th>
                        <th className="px-5 py-3.5">Last Bill Sent</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {filteredCustomers.map((customer) => {
                        const target = getCustomerBillTarget(customer);
                        return (
                        <tr
                          key={customer.customerId}
                          className="transition-colors hover:bg-zinc-50/80"
                        >
                          <td className="px-5 py-3.5 font-medium text-zinc-900">
                            {customer.name}
                          </td>
                          <td className="px-5 py-3.5 text-sm">
                            {target.value ? (
                              target.type === "group" ? (
                                <span className="inline-flex items-center gap-1.5 text-zinc-700">
                                  <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-700 ring-1 ring-emerald-200">
                                    Group
                                  </span>
                                  <span>{target.value}</span>
                                </span>
                              ) : (
                                <span className="font-mono text-zinc-700">
                                  {target.value}
                                </span>
                              )
                            ) : (
                              <span className="inline-block rounded-md bg-amber-50 px-2.5 py-0.5 font-sans text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                                Missing
                              </span>
                            )}
                          </td>
                          <td
                            className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums ${
                              customer.currentBalance < 0
                                ? "text-emerald-700"
                                : "text-zinc-900"
                            }`}
                          >
                            {formatMoneyDisplay(customer.currentBalance)}
                          </td>
                          <td className="px-5 py-3.5 text-sm text-zinc-500">
                            {customer.lastSentAt
                              ? new Date(customer.lastSentAt).toLocaleString(
                                  [],
                                  {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                  }
                                )
                              : "—"}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingCustomer(customer)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
                              >
                                <PencilSimple size={14} aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleArchive(customer)
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                                  customer.isActive
                                    ? "border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                                    : "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                }`}
                              >
                                {customer.isActive ? (
                                  <>
                                    <Archive size={14} aria-hidden="true" />
                                    <span>Archive</span>
                                  </>
                                ) : (
                                  <>
                                    <ArrowCounterClockwise
                                      size={14}
                                      aria-hidden="true"
                                    />
                                    <span>Restore</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      </main>

      {(showAddForm || editingCustomer) && (
        <CustomerEditorModal
          key={editingCustomer?.customerId ?? "new"}
          customer={editingCustomer}
          onClose={() => {
            setShowAddForm(false);
            setEditingCustomer(null);
          }}
          onSaved={loadAll}
        />
      )}

      <BulkAddCustomersModal
        open={showBulkModal}
        existingNames={existingActiveNames}
        onClose={() => setShowBulkModal(false)}
        onSaved={loadAll}
      />
    </div>
  );
}

function CustomerEditorModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: CustomerSummary | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isEdit = Boolean(customer);
  const [name, setName] = useState(customer?.name ?? "");
  const [billTargetType, setBillTargetType] = useState<BillTargetType>(
    customer?.billTargetType === "group" ? "group" : "phone"
  );
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [whatsappGroup, setWhatsappGroup] = useState(
    customer?.whatsappGroup ?? ""
  );
  const [openingBalance, setOpeningBalance] = useState(
    customer ? String(customer.openingBalance) : "0"
  );
  const [unlockedInitial, setUnlockedInitial] = useState(!isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const balanceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [submitting, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Customer name is required.");
      nameInputRef.current?.focus();
      return;
    }

    const payloadBody: {
      name: string;
      phone: string | null;
      whatsappGroup: string | null;
      billTargetType: BillTargetType;
      openingBalance?: number;
    } = {
      name: trimmedName,
      phone: phone.trim() || null,
      whatsappGroup: whatsappGroup.trim() || null,
      billTargetType,
    };

    if (!isEdit || unlockedInitial) {
      const parsedOpening = Number(
        openingBalance.replace(/,/g, "").trim() || "0"
      );
      if (!Number.isFinite(parsedOpening)) {
        setError("Initial closing balance must be a valid number.");
        balanceInputRef.current?.focus();
        return;
      }
      payloadBody.openingBalance = parsedOpening;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit
        ? `/api/customers/${customer!.customerId}`
        : "/api/customers";
      const method = isEdit ? "PATCH" : "POST";
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Failed to save customer.");
      }
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save customer.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="t-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-0 sm:p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-editor-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="t-modal-panel w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-zinc-200 bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <h2
            id="customer-editor-title"
            className="text-lg font-semibold text-zinc-900"
          >
            {isEdit ? "Edit Customer" : "Add Customer"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
          >
            Esc
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="editor-customer-name"
              className="block text-sm font-medium text-zinc-800"
            >
              Customer Name *
            </label>
            <input
              ref={nameInputRef}
              id="editor-customer-name"
              name="name"
              type="text"
              autoComplete="off"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh General Store…"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30"
            />
          </div>

          <BillTargetFields
            idPrefix="editor-customer"
            targetType={billTargetType}
            phone={phone}
            whatsappGroup={whatsappGroup}
            onTargetTypeChange={setBillTargetType}
            onPhoneChange={setPhone}
            onWhatsappGroupChange={setWhatsappGroup}
          />

          <OpeningBalanceField
            id="editor-customer-opening"
            value={openingBalance}
            onChange={setOpeningBalance}
            isEdit={isEdit}
            unlocked={unlockedInitial}
            onUnlock={() => {
              setUnlockedInitial(true);
              window.setTimeout(() => balanceInputRef.current?.focus(), 0);
            }}
            inputRef={balanceInputRef}
          />

          {error && (
            <div
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
            >
              {submitting
                ? "Saving…"
                : isEdit
                ? "Save Changes"
                : "Add Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
