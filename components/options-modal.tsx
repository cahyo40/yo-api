"use client";

import { useEffect, useId, useRef } from "react";
import type { LanguageInfo } from "@/lib/types";
import { OptionsPanel } from "./options-panel";

export type OptionsModalProps = {
  open: boolean;
  activeLanguage: LanguageInfo | undefined;
  options: Record<string, boolean | string>;
  onOptionChange: (
    name: string,
    value: boolean | string | undefined,
    immediate: boolean
  ) => void;
  onResetOptions: () => void;
  onClose: () => void;
};

export function OptionsModal({
  open,
  activeLanguage,
  options,
  onOptionChange,
  onResetOptions,
  onClose,
}: OptionsModalProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const timer = setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open || !activeLanguage) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[82dvh] w-full max-w-lg flex-col rounded border border-border bg-surface shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 shrink-0 rounded-full bg-accent"
            />
            <h2 id={titleId} className="truncate text-sm font-medium text-fg">
              Options: {activeLanguage.displayName} (
              {activeLanguage.options.length})
            </h2>
            <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted">
              {activeLanguage.extension}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close options dialog"
            className="flex size-7 shrink-0 items-center justify-center rounded border border-transparent text-sm text-muted transition-[color,background-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            ×
          </button>
        </div>

        {/* Scrollable options body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <OptionsPanel
            optionsDef={activeLanguage.options}
            values={options}
            onChange={onOptionChange}
            onReset={onResetOptions}
          />
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-bg/40 px-4 py-3">
          <span className="text-[11px] text-muted">
            Changes apply automatically to generated code.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded bg-accent px-3.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
