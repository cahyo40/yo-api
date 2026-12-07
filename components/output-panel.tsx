"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LanguageInfo } from "@/lib/types";
import { DEFAULT_TYPE_NAME, TYPE_NAME_REGEX } from "@/lib/languages";
import { TOKEN_CLASS_MAP, tokenizeCodeLine } from "@/lib/highlight";
import { OptionsPanel } from "./options-panel";

export type OutputPanelProps = {
  code: string;
  extension: string;
  typeName: string;
  loading: boolean;
  error: string | null;
  activeLanguage: LanguageInfo | undefined;
  options: Record<string, boolean | string>;
  onOptionChange: (
    name: string,
    value: boolean | string | undefined,
    immediate: boolean
  ) => void;
  onResetOptions: () => void;
};

const SKELETON_WIDTHS = [
  "w-2/5",
  "w-3/4",
  "w-1/2",
  "w-5/6",
  "w-2/3",
  "w-3/5",
  "w-4/5",
  "w-1/3",
  "w-3/4",
  "w-2/5",
  "w-5/6",
  "w-1/2",
] as const;

export function OutputPanel({
  code,
  extension,
  typeName,
  loading,
  error,
  activeLanguage,
  options,
  onOptionChange,
  onResetOptions,
}: OutputPanelProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle"
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const canExport = !loading && code.length > 0;

  const tokenizedLines = useMemo(() => {
    if (!code) return [];
    return code.split("\n").map((line) => tokenizeCodeLine(line));
  }, [code]);

  async function handleCopy() {
    if (!canExport) return;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);

    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
      copyTimerRef.current = setTimeout(() => setCopyState("idle"), 1500);
    } catch {
      setCopyState("failed");
      copyTimerRef.current = setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  function handleDownload() {
    if (!canExport) return;
    const baseName = (
      TYPE_NAME_REGEX.test(typeName) ? typeName : DEFAULT_TYPE_NAME
    ).toLowerCase();
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${baseName}.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  const copyLabel =
    copyState === "copied"
      ? "Copied"
      : copyState === "failed"
        ? "Copy failed"
        : "Copy";

  const statusBadge = loading
    ? { label: "Generating…", dot: "bg-accent animate-pulse motion-reduce:animate-none", text: "text-muted" }
    : error !== null
      ? { label: "Error", dot: "bg-danger", text: "text-danger" }
      : code.length > 0
        ? { label: "Ready", dot: "bg-accent", text: "text-muted" }
        : { label: "Idle", dot: "bg-muted/60", text: "text-muted" };

  return (
    <section
      aria-label="Generated model code"
      className="flex min-h-0 min-w-0 flex-col bg-bg"
    >
      {/* Panel header */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-sm font-medium text-fg">Code</h2>
          <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted">
            {extension}
          </span>
          <span
            className={`hidden items-center gap-1.5 rounded border border-border/70 bg-bg/60 px-2 py-0.5 font-mono text-[11px] sm:inline-flex ${statusBadge.text}`}
          >
            <span
              aria-hidden="true"
              className={`inline-block size-1.5 rounded-full ${statusBadge.dot}`}
            />
            {statusBadge.label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!canExport}
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 text-xs font-medium transition-[color,background-color,opacity,border-color] duration-120 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
              copyState === "copied"
                ? "border-accent/50 bg-accent/10 text-accent"
                : copyState === "failed"
                  ? "border-danger/50 bg-danger/10 text-danger"
                  : "border-border bg-transparent text-fg hover:bg-surface-2"
            }`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3"
            >
              {copyState === "copied" ? (
                <path
                  d="M3.5 8.5L6.5 11.5L12.5 4.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : (
                <>
                  <rect
                    x="5.5"
                    y="5.5"
                    width="7.5"
                    height="7.5"
                    rx="1"
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                  <path
                    d="M3.5 10.5H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h6.5a1 1 0 0 1 1 1v.5"
                    stroke="currentColor"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </>
              )}
            </svg>
            <span>{copyLabel}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!canExport}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3"
            >
              <path
                d="M8 2.5v7.5m0 0L5 7m3 3l3-3M3 13h10"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Download</span>
          </button>
        </div>
      </div>

      {/* Preview body: 4 exclusive states */}
      <div className="min-h-[200px] max-h-[60vh] flex-1 overflow-auto bg-bg lg:min-h-0 lg:max-h-none">
        {loading ? (
          <div aria-busy="true" className="space-y-2.5 p-4">
            <span className="sr-only">Generating code…</span>
            {SKELETON_WIDTHS.map((widthClass, idx) => (
              <div
                key={idx}
                className={`h-4 rounded bg-surface-2 animate-pulse motion-reduce:animate-none ${widthClass}`}
              />
            ))}
          </div>
        ) : error !== null ? (
          <div className="p-3">
            <div
              role="alert"
              className="rounded border border-danger/40 bg-danger/10 px-3 py-2.5 text-xs leading-5 text-danger"
            >
              {error}
            </div>
          </div>
        ) : code.length === 0 ? (
          <p className="p-4 text-xs text-muted">
            Paste JSON or enter an endpoint URL to generate models.
          </p>
        ) : (
          <div className="flex min-h-full">
            <div
              aria-hidden="true"
              className="w-10 shrink-0 border-r border-border/60 bg-surface/35 py-3 pr-2 text-right font-mono text-[11px] leading-6 text-muted/55 select-none"
            >
              {tokenizedLines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <pre className="min-w-0 flex-1 overflow-x-auto p-3 font-mono text-[13px] leading-6 text-fg">
              <code>
                {tokenizedLines.map((tokens, lineIdx) => (
                  <div key={lineIdx} className="min-h-6">
                    {tokens.length === 1 && tokens[0].text === "" ? (
                      "\n"
                    ) : (
                      tokens.map((tok, tokIdx) => (
                        <span key={tokIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                          {tok.text}
                        </span>
                      ))
                    )}
                  </div>
                ))}
              </code>
            </pre>
          </div>
        )}
      </div>

      {/* Mobile options collapsible */}
      {activeLanguage && (
        <details className="group border-t border-border bg-surface lg:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-medium text-fg select-none transition-[color,background-color,opacity] duration-120 hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
            <span className="truncate">
              Options: {activeLanguage.displayName} (
              {activeLanguage.options.length})
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="ml-2 size-3.5 shrink-0 text-muted group-open:rotate-180"
            >
              <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </summary>
          <div className="border-t border-border/70 px-3 pb-3">
            <OptionsPanel
              optionsDef={activeLanguage.options}
              values={options}
              onChange={onOptionChange}
              onReset={onResetOptions}
            />
          </div>
        </details>
      )}
    </section>
  );
}
