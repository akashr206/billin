"use client";

import {
  KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { CaretDown, Check } from "@phosphor-icons/react";

export interface CustomSelectOption<T extends string | number> {
  value: T;
  label: string;
  description?: string;
}

interface CustomSelectProps<T extends string | number> {
  id?: string;
  ariaLabel?: string;
  prefixLabel?: string;
  value: T;
  options: CustomSelectOption<T>[];
  onChange: (value: T) => void;
  size?: "sm" | "md";
  align?: "left" | "right";
  fullWidth?: boolean;
  className?: string;
  menuClassName?: string;
  placeholder?: string;
}

export function CustomSelect<T extends string | number>({
  id,
  ariaLabel,
  prefixLabel,
  value,
  options,
  onChange,
  size = "sm",
  align = "left",
  fullWidth = false,
  className = "",
  menuClassName = "",
  placeholder = "Select…",
}: CustomSelectProps<T>) {
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;
  const isOpen = phase === "open";

  const clearTimers = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const openMenu = useCallback(() => {
    clearTimers();
    setHighlightedIdx(selectedIndex >= 0 ? selectedIndex : 0);
    setMounted(true);
    setPhase("closed");
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setPhase("open");
      });
    });
  }, [clearTimers, selectedIndex]);

  const closeMenu = useCallback(() => {
    clearTimers();
    setPhase("closing");
    closeTimerRef.current = window.setTimeout(() => {
      setMounted(false);
      setPhase("closed");
    }, 150);
  }, [clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!mounted) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        closeMenu();
      }
    }
    function onWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, [mounted, closeMenu]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-option-index="${highlightedIdx}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, highlightedIdx]);

  function handleSelectOption(opt: CustomSelectOption<T>) {
    onChange(opt.value);
    closeMenu();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        setHighlightedIdx((prev) =>
          options.length > 0 ? (prev + 1) % options.length : 0
        );
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        openMenu();
      } else {
        setHighlightedIdx((prev) =>
          options.length > 0
            ? (prev - 1 + options.length) % options.length
            : 0
        );
      }
    } else if (event.key === "Home" && isOpen) {
      event.preventDefault();
      setHighlightedIdx(0);
    } else if (event.key === "End" && isOpen) {
      event.preventDefault();
      setHighlightedIdx(Math.max(0, options.length - 1));
    } else if ((event.key === "Enter" || event.key === " ") && isOpen) {
      event.preventDefault();
      const targetOpt = options[highlightedIdx];
      if (targetOpt) handleSelectOption(targetOpt);
    } else if (event.key === "Tab" && isOpen) {
      closeMenu();
    }
  }

  const sizeClass =
    size === "md"
      ? "px-3.5 py-2.5 text-sm rounded-lg"
      : "px-2.5 py-1.5 text-xs sm:text-sm rounded-md";

  const dropdownStateClass =
    phase === "open" ? "is-open" : phase === "closing" ? "is-closing" : "";

  return (
    <div
      ref={rootRef}
      className={`relative ${fullWidth ? "w-full" : "inline-block"} ${className}`}
    >
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex items-center justify-between gap-2 border border-zinc-300 bg-white text-left font-medium text-zinc-900 shadow-2xs transition hover:border-zinc-400 hover:bg-zinc-50/70 active:scale-[0.99] focus-visible:outline-none focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/30 ${
          fullWidth ? "w-full" : ""
        } ${sizeClass}`}
      >
        <span className="flex min-w-0 items-center gap-1.5 truncate">
          {prefixLabel && (
            <span className="shrink-0 font-normal text-zinc-500">
              {prefixLabel}
            </span>
          )}
          <span className="truncate font-semibold text-zinc-900">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <CaretDown
          size={size === "md" ? 15 : 13}
          weight="bold"
          aria-hidden="true"
          className={`shrink-0 text-zinc-500 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-emerald-700" : ""
          }`}
        />
      </button>

      {mounted && (
        <div
          id={listboxId}
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel || prefixLabel || "Options"}
          data-origin={align === "right" ? "top-right" : "top-left"}
          className={`t-dropdown ${dropdownStateClass} absolute ${
            align === "right" ? "right-0" : "left-0"
          } z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl ${
            fullWidth ? "w-full" : "min-w-[160px]"
          } ${menuClassName}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlightedIdx;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                data-option-index={idx}
                onMouseEnter={() => setHighlightedIdx(idx)}
                onClick={() => handleSelectOption(opt)}
                className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                  isSelected
                    ? "bg-emerald-50 font-semibold text-emerald-900"
                    : isHighlighted
                    ? "bg-zinc-100 text-zinc-900"
                    : "text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate">{opt.label}</div>
                  {opt.description && (
                    <div className="truncate text-xs font-normal text-zinc-500">
                      {opt.description}
                    </div>
                  )}
                </div>
                {isSelected && (
                  <Check
                    size={15}
                    weight="bold"
                    aria-hidden="true"
                    className="shrink-0 text-emerald-700"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
