"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export interface SlidingTabOption<T extends string> {
  value: T;
  label: string;
  badge?: number | string;
}

interface SlidingTabsProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: SlidingTabOption<T>[];
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}

export function SlidingTabs<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  size = "md",
  className = "",
}: SlidingTabsProps<T>) {
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasPositionedRef = useRef(false);

  const syncPillPosition = useCallback(
    (animate: boolean) => {
      const pill = pillRef.current;
      const activeTab = tabRefs.current[value];
      if (!pill || !activeTab) return;

      if (!animate) {
        const prevTransition = pill.style.transition;
        pill.style.transition = "none";
        pill.style.transform = `translateX(${activeTab.offsetLeft}px)`;
        pill.style.width = `${activeTab.offsetWidth}px`;
        void pill.offsetWidth;
        pill.style.transition = prevTransition;
      } else {
        pill.style.transform = `translateX(${activeTab.offsetLeft}px)`;
        pill.style.width = `${activeTab.offsetWidth}px`;
      }
    },
    [value]
  );

  useLayoutEffect(() => {
    const animate = hasPositionedRef.current;
    hasPositionedRef.current = true;
    syncPillPosition(animate);
  }, [syncPillPosition, options]);

  useEffect(() => {
    const onResize = () => syncPillPosition(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [syncPillPosition]);

  const tabPaddingClass =
    size === "sm"
      ? "px-3 py-1.5 text-xs sm:text-sm"
      : "px-3.5 py-2 text-sm";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`t-tabs max-w-full overflow-x-auto border border-zinc-200/80 ${className}`}
    >
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      {options.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              tabRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={`t-tab shrink-0 whitespace-nowrap font-medium active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${tabPaddingClass} ${
              isActive ? "font-semibold" : ""
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`ml-1.5 rounded-md px-1.5 py-0.5 font-mono text-xs tabular-nums ${
                  isActive
                    ? "bg-zinc-100 text-zinc-800"
                    : "bg-zinc-200/70 text-zinc-600"
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
