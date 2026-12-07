"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { InputMode } from "@/lib/types";
import { MAX_JSON_INPUT_LENGTH } from "@/lib/languages";
import { TOKEN_CLASS_MAP, tokenizeCodeLine } from "@/lib/highlight";
import { deriveCsvFilename, jsonToCsv } from "@/lib/csv";

export type UrlHeaderDraft = {
  id: string;
  name: string;
  value: string;
  masked: boolean;
};

export type InputPanelProps = {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  jsonText: string;
  onJsonChange: (text: string) => void;
  url: string;
  onUrlChange: (url: string) => void;
  urlHeaders: UrlHeaderDraft[];
  onAddHeader: (preset?: "bearer") => void;
  onUpdateHeader: (
    id: string,
    patch: Partial<Pick<UrlHeaderDraft, "name" | "value" | "masked">>
  ) => void;
  onRemoveHeader: (id: string) => void;
  urlResponseJson: string | null;
  onUseResponseInJson: () => void;
  onUrlSubmit: () => void;
  typeName: string;
  onTypeNameChange: (name: string) => void;
  onFormat: () => void;
  onSample: () => void;
  loading: boolean;
  error: string | null;
};

export function InputPanel({
  mode,
  onModeChange,
  jsonText,
  onJsonChange,
  url,
  onUrlChange,
  urlHeaders,
  onAddHeader,
  onUpdateHeader,
  onRemoveHeader,
  urlResponseJson,
  onUseResponseInJson,
  onUrlSubmit,
  typeName,
  onTypeNameChange,
  onFormat,
  onSample,
  loading,
  error,
}: InputPanelProps) {
  const typeNameId = useId();
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const [urlSubTab, setUrlSubTab] = useState<"endpoint" | "headers">(
    "endpoint"
  );
  const [responseView, setResponseView] = useState<"json" | "csv">("json");
  const [respCopied, setRespCopied] = useState<boolean>(false);

  const isOverLimit = jsonText.length > MAX_JSON_INPUT_LENGTH;
  const lineCount = Math.max(1, jsonText.split("\n").length);
  const activeHeaderCount = urlHeaders.filter(
    (h) => h.name.trim().length > 0 || h.value.length > 0
  ).length;

  const formattedResponse = useMemo(() => {
    if (!urlResponseJson) return null;
    if (urlResponseJson.length > MAX_JSON_INPUT_LENGTH) {
      return urlResponseJson;
    }
    try {
      return JSON.stringify(JSON.parse(urlResponseJson), null, 2);
    } catch {
      return urlResponseJson;
    }
  }, [urlResponseJson]);

  const responseLines = useMemo(() => {
    if (!formattedResponse) return [];
    const lines = formattedResponse.split("\n");
    // Cap syntax tokenization at 1,500 lines to keep large 2 MB responses snappy
    return lines.slice(0, 1500).map((l) => tokenizeCodeLine(l));
  }, [formattedResponse]);

  const csvResult = useMemo(() => {
    if (!urlResponseJson) return null;
    return jsonToCsv(urlResponseJson);
  }, [urlResponseJson]);

  const csvLines = useMemo(() => {
    if (!csvResult || !csvResult.ok) return [];
    return csvResult.csv.split(/\r?\n/).slice(0, 1500);
  }, [csvResult]);

  async function handleCopyResponse() {
    const textToCopy =
      responseView === "csv"
        ? csvResult && csvResult.ok
          ? csvResult.csv
          : null
        : formattedResponse;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setRespCopied(true);
      setTimeout(() => setRespCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  }

  function handleDownloadCsv() {
    if (!csvResult || !csvResult.ok) return;
    const blob = new Blob(["\uFEFF" + csvResult.csv], {
      type: "text/csv;charset=utf-8",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = deriveCsvFilename(url, typeName || "endpoint-data");
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  function handleTextareaScroll(e: React.UIEvent<HTMLTextAreaElement>) {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  }

  return (
    <section
      aria-label="API response input"
      className="flex min-h-0 min-w-0 flex-col border-b border-border bg-bg lg:border-r lg:border-b-0"
    >
      {/* Panel header: JSON / URL segmented tabs + URL sub-tabs (Endpoint | Headers) */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3">
        <div
          role="tablist"
          aria-label="Input mode"
          className="inline-flex rounded border border-border bg-bg p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "json"}
            onClick={() => onModeChange("json")}
            className={`h-7 rounded-sm px-3 text-xs font-medium transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
              mode === "json"
                ? "bg-surface-2 text-fg"
                : "text-muted hover:text-fg"
            }`}
          >
            JSON
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "url"}
            onClick={() => onModeChange("url")}
            className={`h-7 rounded-sm px-3 text-xs font-medium transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
              mode === "url"
                ? "bg-surface-2 text-fg"
                : "text-muted hover:text-fg"
            }`}
          >
            URL
          </button>
        </div>

        {mode === "json" ? (
          <span className="inline-flex items-center gap-1.5 rounded border border-border/80 bg-bg/70 px-2 py-0.5 font-mono text-[11px] text-muted">
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-muted/70"
            />
            Raw payload
          </span>
        ) : (
          <div
            role="tablist"
            aria-label="URL request settings"
            className="inline-flex rounded border border-border bg-bg p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={urlSubTab === "endpoint"}
              onClick={() => setUrlSubTab("endpoint")}
              className={`h-6 rounded-sm px-2.5 text-[11px] font-medium transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                urlSubTab === "endpoint"
                  ? "bg-surface-2 text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              Endpoint
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={urlSubTab === "headers"}
              onClick={() => setUrlSubTab("headers")}
              className={`inline-flex h-6 items-center gap-1.5 rounded-sm px-2.5 text-[11px] font-medium transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                urlSubTab === "headers"
                  ? "bg-surface-2 text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              <span>
                {activeHeaderCount > 0
                  ? `Headers (${activeHeaderCount})`
                  : "Headers"}
              </span>
              {activeHeaderCount > 0 && (
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 rounded-full bg-accent"
                />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col bg-bg">
        {mode === "json" ? (
          <div className="flex min-h-[240px] flex-1 overflow-hidden lg:min-h-0">
            {/* Line number gutter */}
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-10 shrink-0 overflow-hidden border-r border-border/60 bg-surface/35 py-3 pr-2 text-right font-mono text-[11px] leading-6 text-muted/55 select-none"
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            <textarea
              value={jsonText}
              onChange={(e) => onJsonChange(e.target.value)}
              onScroll={handleTextareaScroll}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label="JSON input"
              placeholder="Paste an API JSON response here…"
              className="min-h-[240px] w-full flex-1 resize-none bg-bg p-3 font-mono text-[13px] leading-6 text-fg placeholder:text-muted [tab-size:2] focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 lg:min-h-0"
            />
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUrlSubmit();
            }}
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
          >
            {urlSubTab === "endpoint" ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3.5">
                <div className="flex flex-col gap-2.5 rounded border border-border bg-surface/50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
                      GET
                    </span>
                    <button
                      type="button"
                      onClick={() => setUrlSubTab("headers")}
                      className="text-xs text-muted transition-[color] duration-120 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                    >
                      {activeHeaderCount > 0
                        ? `${activeHeaderCount} auth/header active →`
                        : "Need a token? Add headers →"}
                    </button>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => onUrlChange(e.target.value)}
                      aria-label="Endpoint URL"
                      placeholder="https://api.example.com/v1/users"
                      className="h-10 min-w-0 flex-1 rounded border border-border bg-bg px-3 font-mono text-[13px] text-fg placeholder:text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded bg-accent px-4 text-[13px] font-medium text-bg transition-[color,background-color,opacity,border-color] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        className="size-4"
                      >
                        <path
                          d="M3 8h10M9.5 4.5L13 8l-3.5 3.5"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>{loading ? "Fetching…" : "Fetch & generate"}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-5 text-muted">
                  Public HTTP/HTTPS GET endpoints returning JSON (max 2 MB, 10s
                  timeout).
                </p>

                {/* Endpoint JSON Response viewer */}
                <div className="flex min-h-[220px] flex-1 flex-col overflow-hidden rounded border border-border bg-bg">
                  <div className="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-fg">
                        Response
                      </span>
                      {formattedResponse !== null && (
                        <>
                          <div
                            role="tablist"
                            aria-label="Response format"
                            className="inline-flex rounded border border-border bg-bg p-0.5"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={responseView === "json"}
                              onClick={() => setResponseView("json")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                responseView === "json"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={responseView === "csv"}
                              onClick={() => setResponseView("csv")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                responseView === "csv"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              CSV
                            </button>
                          </div>

                          {responseView === "csv" &&
                          csvResult &&
                          csvResult.ok ? (
                            <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                              {csvResult.rowCount} rows ·{" "}
                              {csvResult.columnCount} cols
                              {csvResult.sourcePath
                                ? ` · .${csvResult.sourcePath}`
                                : ""}
                            </span>
                          ) : (
                            <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-muted">
                              {(formattedResponse.length / 1024).toFixed(1)} KB
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    {formattedResponse !== null && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyResponse}
                          disabled={
                            responseView === "csv" &&
                            (!csvResult || !csvResult.ok)
                          }
                          className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color,opacity] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          {respCopied
                            ? "Copied"
                            : responseView === "csv"
                              ? "Copy CSV"
                              : "Copy"}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadCsv}
                          disabled={!csvResult || !csvResult.ok}
                          title={
                            csvResult && !csvResult.ok
                              ? csvResult.error
                              : "Download endpoint data as CSV"
                          }
                          className="inline-flex h-6 items-center gap-1 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color,opacity] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          <svg
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            className="h-3 w-3"
                            aria-hidden="true"
                          >
                            <path
                              d="M8 2.5v8m0 0L4.75 7.25M8 10.5l3.25-3.25M3 13.5h10"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span>Download CSV</span>
                        </button>
                        <button
                          type="button"
                          onClick={onUseResponseInJson}
                          className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          Edit in JSON
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto">
                    {loading ? (
                      <div className="space-y-2 p-3">
                        <div className="h-3.5 w-2/3 rounded bg-surface-2 animate-pulse motion-reduce:animate-none" />
                        <div className="h-3.5 w-1/2 rounded bg-surface-2 animate-pulse motion-reduce:animate-none" />
                        <div className="h-3.5 w-3/4 rounded bg-surface-2 animate-pulse motion-reduce:animate-none" />
                      </div>
                    ) : formattedResponse === null ? (
                      <p className="p-3 text-xs text-muted">
                        Click Fetch &amp; generate to inspect the endpoint JSON
                        response.
                      </p>
                    ) : responseView === "csv" ? (
                      csvResult && csvResult.ok ? (
                        <div className="flex min-h-full">
                          <div
                            aria-hidden="true"
                            className="w-9 shrink-0 border-r border-border/60 bg-surface/35 py-2.5 pr-2 text-right font-mono text-[11px] leading-5 text-muted/55 select-none"
                          >
                            {csvLines.map((_, idx) => (
                              <div key={idx}>{idx + 1}</div>
                            ))}
                          </div>
                          <pre className="min-w-0 flex-1 overflow-x-auto p-2.5 font-mono text-[12px] leading-5 text-fg">
                            <code>
                              {csvLines.map((line, lineIdx) => (
                                <div
                                  key={lineIdx}
                                  className={
                                    lineIdx === 0
                                      ? "min-h-5 font-semibold text-accent"
                                      : "min-h-5"
                                  }
                                >
                                  {line}
                                </div>
                              ))}
                            </code>
                          </pre>
                        </div>
                      ) : (
                        <p className="p-3 text-xs text-muted">
                          {csvResult?.error ?? "Unable to convert to CSV."}
                        </p>
                      )
                    ) : (
                      <div className="flex min-h-full">
                        <div
                          aria-hidden="true"
                          className="w-9 shrink-0 border-r border-border/60 bg-surface/35 py-2.5 pr-2 text-right font-mono text-[11px] leading-5 text-muted/55 select-none"
                        >
                          {responseLines.map((_, idx) => (
                            <div key={idx}>{idx + 1}</div>
                          ))}
                        </div>
                        <pre className="min-w-0 flex-1 overflow-x-auto p-2.5 font-mono text-[12px] leading-5 text-fg">
                          <code>
                            {responseLines.map((tokens, lineIdx) => (
                              <div key={lineIdx} className="min-h-5">
                                {tokens.length === 1 &&
                                tokens[0].text === "" ? (
                                  "\n"
                                ) : (
                                  tokens.map((tok, tokIdx) => (
                                    <span
                                      key={tokIdx}
                                      className={TOKEN_CLASS_MAP[tok.kind]}
                                    >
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
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-fg">
                    {activeHeaderCount > 0
                      ? `Headers (${activeHeaderCount})`
                      : "Headers (optional)"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={urlHeaders.length >= 10}
                      onClick={() => onAddHeader("bearer")}
                      className="h-7 rounded border border-border bg-surface px-2 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                    >
                      + Bearer token
                    </button>
                    <button
                      type="button"
                      disabled={urlHeaders.length >= 10}
                      onClick={() => onAddHeader()}
                      className="h-7 rounded border border-border bg-surface px-2 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                    >
                      + Add header
                    </button>
                  </div>
                </div>

                {urlHeaders.length === 0 ? (
                  <div className="rounded border border-dashed border-border bg-surface/35 p-4 text-center">
                    <p className="text-xs text-muted">
                      No custom headers added yet. Use{" "}
                      <span className="font-mono text-fg">+ Bearer token</span>{" "}
                      for authenticated APIs.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {urlHeaders.map((row) => (
                      <div
                        key={row.id}
                        className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
                      >
                        <input
                          type="text"
                          maxLength={128}
                          value={row.name}
                          onChange={(e) =>
                            onUpdateHeader(row.id, { name: e.target.value })
                          }
                          placeholder="Authorization"
                          aria-label="Header name"
                          className="h-9 min-w-0 rounded border border-border bg-surface px-3 font-mono text-[13px] text-fg placeholder:text-muted/70 transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        />
                        <input
                          type={row.masked ? "password" : "text"}
                          maxLength={4096}
                          value={row.value}
                          onChange={(e) =>
                            onUpdateHeader(row.id, { value: e.target.value })
                          }
                          placeholder="Bearer <token>"
                          aria-label="Header value"
                          autoComplete="off"
                          spellCheck={false}
                          className="h-9 min-w-0 rounded border border-border bg-surface px-3 font-mono text-[13px] text-fg placeholder:text-muted/70 transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateHeader(row.id, { masked: !row.masked })
                            }
                            aria-label={
                              row.masked ? "Show value" : "Hide value"
                            }
                            title={row.masked ? "Show value" : "Hide value"}
                            className="h-9 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            {row.masked ? "Show" : "Hide"}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveHeader(row.id)}
                            aria-label="Remove header"
                            title="Remove header"
                            className="flex size-9 items-center justify-center rounded border border-border bg-transparent text-sm text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] leading-4 text-muted">
                    Headers are sent only with this request and never saved.
                  </p>
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-7 rounded bg-accent px-3 text-xs font-medium text-bg transition-[color,background-color,opacity,border-color] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  >
                    {loading ? "Fetching…" : "Fetch & generate"}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {/* Input validation error */}
        {error !== null && (
          <div
            role="alert"
            className="border-t border-danger/30 bg-danger/10 px-3 py-2 text-xs leading-5 text-danger"
          >
            {error}
          </div>
        )}
      </div>

      {/* Footer: Type name + Format + Sample + character count */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-3 py-2">
        <div className="flex items-center gap-2">
          <label htmlFor={typeNameId} className="shrink-0 text-xs text-muted">
            Type name
          </label>
          <input
            id={typeNameId}
            type="text"
            maxLength={64}
            value={typeName}
            onChange={(e) => onTypeNameChange(e.target.value)}
            placeholder="Root"
            className="h-7 w-36 rounded border border-border bg-bg px-2 font-mono text-xs text-fg placeholder:text-muted/70 transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:w-40"
          />
        </div>

        {mode === "json" && (
          <div className="flex flex-1 items-center justify-between gap-2 sm:justify-end">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onFormat}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="size-3 text-muted"
                >
                  <path
                    d="M3 4h10M5 8h8M3 12h10"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
                <span>Format</span>
              </button>
              <button
                type="button"
                onClick={onSample}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="size-3 text-muted"
                >
                  <path
                    d="M5.5 4.5L2.5 8l3 3.5M10.5 4.5L13.5 8l-3 3.5"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>Sample</span>
              </button>
            </div>
            <span
              className={`shrink-0 font-mono text-[11px] ${
                isOverLimit ? "text-danger" : "text-muted"
              }`}
            >
              {jsonText.length.toLocaleString("en-US")} chars
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
