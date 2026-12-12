"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeSlash, LockSimple } from "@phosphor-icons/react";
import { sanitizeNextPath } from "@/lib/auth.mjs";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));

  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authConfigured, setAuthConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; authenticated?: boolean } | null) => {
        if (cancelled || !data) return;
        setAuthConfigured(Boolean(data.configured));
        if (data.authenticated) {
          router.replace(nextPath);
          router.refresh();
        }
      })
      .catch(() => {
        // Ignore transient check errors; login POST enforces server truth.
      });
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedId = id.trim();
    if (!trimmedId || !password) {
      setError("Enter both ID and password.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: trimmedId, password }),
      });
      const payload = (await response.json()) as {
        error?: string;
        authenticated?: boolean;
      };

      if (!response.ok || !payload.authenticated) {
        setError(payload.error || "Invalid ID or password.");
        setSubmitting(false);
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 px-4 py-10 text-zinc-900">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 sm:p-7 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-base font-semibold text-white">
            B
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-zinc-900">
              Sign in to Billin
            </h1>
            <p className="text-xs text-zinc-500">
              Enter your credentials to access the ledger
            </p>
          </div>
        </div>

        {authConfigured === false && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            Login is not configured yet. Add{" "}
            <code className="font-mono font-medium">AUTH_ID</code> and{" "}
            <code className="font-mono font-medium">AUTH_PASSWORD</code> to{" "}
            <code className="font-mono font-medium">dashboard/.env</code> and
            restart the server.
          </div>
        )}

        {error && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="login-id"
              className="mb-1.5 block text-sm font-medium text-zinc-700"
            >
              User ID
            </label>
            <input
              id="login-id"
              name="id"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="Enter ID"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-sm font-medium text-zinc-700"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-zinc-300 bg-white pl-3.5 pr-11 py-2.5 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 transition focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/25"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40"
              >
                {showPassword ? (
                  <EyeSlash size={18} aria-hidden="true" />
                ) : (
                  <Eye size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || authConfigured === false}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50"
          >
            <LockSimple size={16} weight="bold" aria-hidden="true" />
            <span>{submitting ? "Signing in…" : "Sign in"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
