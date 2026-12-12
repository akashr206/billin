"use client";

export async function signOutClient(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}
