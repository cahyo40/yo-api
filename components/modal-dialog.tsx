"use client";

import { useEffect, useId, useRef } from "react";

export type ModalDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string | null;
  tone?: "accent" | "danger";
  onConfirm: () => void;
  onClose: () => void;
};

export function ModalDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "accent",
  onConfirm,
  onClose,
}: ModalDialogProps) {
  const titleId = useId();
  const descId = useId();
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const focusTimer = setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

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
        aria-describedby={descId}
        className="w-full max-w-md rounded border border-border bg-surface shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`inline-block size-2 rounded-full ${
                tone === "danger" ? "bg-danger" : "bg-accent"
              }`}
            />
            <h2 id={titleId} className="text-sm font-medium text-fg">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex size-7 items-center justify-center rounded border border-transparent text-sm text-muted transition-[color,background-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            ×
          </button>
        </div>

        <div className="px-4 py-4">
          <p id={descId} className="text-xs leading-5 text-muted">
            {description}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border bg-bg/40 px-4 py-3">
          {cancelLabel !== null && (
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded border border-border bg-transparent px-3 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              {cancelLabel}
            </button>
          )}
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={onConfirm}
            className={`h-8 rounded px-3 text-xs font-medium transition-[opacity] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
              tone === "danger"
                ? "bg-danger text-bg"
                : "bg-accent text-bg"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
