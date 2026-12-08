"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { BodyMode, HttpMethod } from "@/lib/types";

export type CurlPreview = {
  method: HttpMethod;
  url: string;
  headersCount: number;
  hasBody: boolean;
  bodyMode: BodyMode;
};

export type CurlModalProps = {
  open: boolean;
  onClose: () => void;
  onParsePreview: (
    raw: string
  ) => { ok: true; preview: CurlPreview } | { ok: false; error: string };
  onImport: (raw: string) => void;
};

function methodBadgeClasses(method: HttpMethod): string {
  switch (method) {
    case "GET":
      return "border-accent/40 bg-accent/10 text-accent";
    case "POST":
      return "border-amber-400/40 bg-amber-400/10 text-amber-300";
    case "PUT":
    case "PATCH":
      return "border-sky-400/40 bg-sky-400/10 text-sky-300";
    case "DELETE":
      return "border-danger/40 bg-danger/10 text-danger";
    default:
      return "border-border bg-surface-2 text-muted";
  }
}

export function CurlModal({
  open,
  onClose,
  onParsePreview,
  onImport,
}: CurlModalProps) {
  const titleId = useId();
  const inputId = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [raw, setRaw] = useState("");

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const timer = setTimeout(() => {
      textareaRef.current?.focus();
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

  const trimmed = raw.trim();

  const parsed = useMemo(() => {
    if (!trimmed) return null;
    return onParsePreview(raw);
  }, [raw, trimmed, onParsePreview]);

  if (!open) return null;

  const canImport = Boolean(trimmed && parsed && parsed.ok);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canImport) return;
    onImport(raw);
    setRaw("");
    onClose();
  }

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
        className="flex w-full max-w-xl flex-col rounded border border-border bg-surface shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-full bg-accent"
            />
            <h2 id={titleId} className="text-sm font-medium text-fg">
              Import cURL
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import cURL dialog"
            className="flex size-7 items-center justify-center rounded border border-transparent text-muted transition-[color,background-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3.5"
            >
              <path
                d="M4 4L12 12M12 4L4 12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-3 px-4 py-4">
            <div className="space-y-1.5">
              <label
                htmlFor={inputId}
                className="block text-xs font-medium text-fg"
              >
                Paste a cURL command
              </label>
              <textarea
                id={inputId}
                ref={textareaRef}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                rows={7}
                spellCheck={false}
                placeholder={`curl -X POST https://api.example.com/v1/users -H "Authorization: Bearer token" -d '{"name":"Ada"}'`}
                className="w-full resize-y rounded border border-border bg-bg p-3 font-mono text-[13px] leading-6 text-fg placeholder:text-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              />
            </div>

            {parsed && parsed.ok ? (
              <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-bg/70 px-3 py-2">
                <span
                  className={`inline-flex h-5 items-center rounded-sm border px-1.5 font-mono text-[11px] font-medium ${methodBadgeClasses(
                    parsed.preview.method
                  )}`}
                >
                  {parsed.preview.method}
                </span>
                <span
                  className="min-w-0 flex-1 truncate font-mono text-xs text-fg"
                  title={parsed.preview.url}
                >
                  {parsed.preview.url}
                </span>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
                  {parsed.preview.headersCount}{" "}
                  {parsed.preview.headersCount === 1 ? "header" : "headers"}
                </span>
                <span className="shrink-0 rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">
                  {parsed.preview.hasBody
                    ? `body: ${parsed.preview.bodyMode}`
                    : "no body"}
                </span>
              </div>
            ) : parsed && !parsed.ok ? (
              <div
                role="alert"
                className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
              >
                {parsed.error}
              </div>
            ) : (
              <p className="text-[11px] text-muted">
                Supports <code className="font-mono text-fg">-X</code>,{" "}
                <code className="font-mono text-fg">-H</code>,{" "}
                <code className="font-mono text-fg">-d</code> /{" "}
                <code className="font-mono text-fg">--data-raw</code>,{" "}
                <code className="font-mono text-fg">-u</code>,{" "}
                <code className="font-mono text-fg">-A</code>, and multiline
                continuations.
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-border bg-bg/40 px-4 py-3">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded border border-border bg-transparent px-3 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canImport}
              className="h-8 rounded bg-accent px-3.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Import cURL
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
