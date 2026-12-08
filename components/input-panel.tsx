"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  BodyMode,
  HttpMethod,
  InputMode,
  KeyValueEntry,
  RemoteResponseMetadata,
} from "@/lib/types";
import { MAX_JSON_INPUT_LENGTH } from "@/lib/languages";
import { TOKEN_CLASS_MAP, tokenizeCodeLine } from "@/lib/highlight";
import { deriveCsvFilename, jsonToCsv } from "@/lib/csv";
import { formatFormBulkText, parseFormUrlEncoded } from "@/lib/env-vars";
import { computeJsonDiff } from "@/lib/schema-diff";
import { CsvTable } from "@/components/csv-table";

export type InputPanelProps = {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  jsonText: string;
  onJsonChange: (text: string) => void;
  // REST request state
  method: HttpMethod;
  onMethodChange: (method: HttpMethod) => void;
  url: string;
  onUrlChange: (url: string) => void;
  params: KeyValueEntry[];
  onAddParam: () => void;
  onUpdateParam: (
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled">>
  ) => void;
  onRemoveParam: (id: string) => void;
  headers: KeyValueEntry[];
  onAddHeader: (preset?: "bearer" | "basic" | "apikey") => void;
  onUpdateHeader: (
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled" | "masked">>
  ) => void;
  onRemoveHeader: (id: string) => void;
  bodyMode: BodyMode;
  onBodyModeChange: (bodyMode: BodyMode) => void;
  bodyText: string;
  onBodyTextChange: (text: string) => void;
  formParams: KeyValueEntry[];
  onAddFormParam: () => void;
  onUpdateFormParam: (
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled">>
  ) => void;
  onRemoveFormParam: (id: string) => void;
  onReplaceFormParams: (entries: KeyValueEntry[]) => void;
  // Variables & cURL & Save
  unresolvedVars: string[];
  onOpenEnvModal: () => void;
  onOpenCurlModal: () => void;
  onPasteCurl: (raw: string) => void;
  onCopyCurl: () => boolean;
  onOpenSaveModal: () => void;
  // Response state
  response: RemoteResponseMetadata | null;
  baselineJson: string | null;
  onPinBaseline: () => void;
  onClearBaseline: () => void;
  onUseResponseInJson: () => void;
  onUrlSubmit: () => void;
  // Codegen controls
  typeName: string;
  onTypeNameChange: (name: string) => void;
  onFormat: () => void;
  onSample: () => void;
  loading: boolean;
  error: string | null;
};

const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

const METHOD_COLOR_MAP: Record<HttpMethod, string> = {
  GET: "text-accent",
  POST: "text-amber-300",
  PUT: "text-sky-300",
  PATCH: "text-sky-300",
  DELETE: "text-danger",
  HEAD: "text-muted",
  OPTIONS: "text-muted",
};

const BODY_MODES: { value: BodyMode; label: string }[] = [
  { value: "none", label: "None" },
  { value: "json", label: "JSON" },
  { value: "form", label: "Form" },
  { value: "raw", label: "Raw" },
];

const RESPONSE_SKELETON_WIDTHS = [
  "w-2/3",
  "w-1/2",
  "w-5/6",
  "w-3/4",
  "w-2/5",
  "w-4/5",
] as const;

type ConfigTab = "params" | "headers" | "body";
type ResponseTab = "json" | "csv" | "raw" | "headers" | "diff";

function getStatusPillClass(status: number): string {
  if (status >= 200 && status < 300) {
    return "border-accent/40 bg-accent/10 text-accent";
  }
  if (status >= 400 && status < 500) {
    return "border-amber-400/40 bg-amber-400/10 text-amber-300";
  }
  if (status >= 500) {
    return "border-danger/40 bg-danger/10 text-danger";
  }
  return "border-border bg-bg text-muted";
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatVarToken(name: string): string {
  const trimmed = name.trim();
  if (trimmed.startsWith("{{") && trimmed.endsWith("}}")) {
    return trimmed;
  }
  return `{{${trimmed}}}`;
}

export function InputPanel({
  mode,
  onModeChange,
  jsonText,
  onJsonChange,
  method,
  onMethodChange,
  url,
  onUrlChange,
  params,
  onAddParam,
  onUpdateParam,
  onRemoveParam,
  headers,
  onAddHeader,
  onUpdateHeader,
  onRemoveHeader,
  bodyMode,
  onBodyModeChange,
  bodyText,
  onBodyTextChange,
  formParams,
  onAddFormParam,
  onUpdateFormParam,
  onRemoveFormParam,
  onReplaceFormParams,
  unresolvedVars,
  onOpenEnvModal,
  onOpenCurlModal,
  onPasteCurl,
  onCopyCurl,
  onOpenSaveModal,
  response,
  baselineJson,
  onPinBaseline,
  onClearBaseline,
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

  const [configTab, setConfigTab] = useState<ConfigTab>("params");
  const [configOpen, setConfigOpen] = useState<boolean>(false);
  const [bodyFormatError, setBodyFormatError] = useState<string | null>(null);
  const [formBulkMode, setFormBulkMode] = useState<boolean>(false);
  const [formBulkDraft, setFormBulkDraft] = useState<string>("");

  const [responseView, setResponseView] = useState<ResponseTab>("json");
  const [csvSubView, setCsvSubView] = useState<"table" | "raw">("table");
  const [respCopied, setRespCopied] = useState<boolean>(false);
  const [curlCopied, setCurlCopied] = useState<boolean>(false);

  const respTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const curlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (respTimerRef.current) clearTimeout(respTimerRef.current);
      if (curlTimerRef.current) clearTimeout(curlTimerRef.current);
    };
  }, []);

  const isOverLimit = jsonText.length > MAX_JSON_INPUT_LENGTH;
  const lineCount = Math.max(1, jsonText.split("\n").length);

  const activeParamCount = params.filter(
    (p) => p.enabled && (p.name.trim().length > 0 || p.value.length > 0)
  ).length;
  const activeHeaderCount = headers.filter(
    (h) => h.enabled && (h.name.trim().length > 0 || h.value.length > 0)
  ).length;
  const activeFormCount = formParams.filter(
    (f) => f.enabled && (f.name.trim().length > 0 || f.value.length > 0)
  ).length;

  const isBodyDisabled = method === "GET" || method === "HEAD";
  const hasActiveBody =
    !isBodyDisabled &&
    ((bodyMode === "form" && activeFormCount > 0) ||
      ((bodyMode === "json" || bodyMode === "raw") &&
        bodyText.trim().length > 0));
  const hasCustomContentType = headers.some(
    (h) => h.enabled && h.name.trim().toLowerCase() === "content-type"
  );

  const effectiveResponseView: ResponseTab = useMemo(() => {
    if (!response) return "raw";
    if (responseView === "diff") {
      if (response.isJson && baselineJson !== null) return "diff";
      return response.isJson ? "json" : "raw";
    }
    if ((responseView === "json" || responseView === "csv") && !response.isJson) {
      return "raw";
    }
    return responseView;
  }, [response, responseView, baselineJson]);

  const formattedResponse = useMemo(() => {
    if (!response || !response.isJson) return null;
    if (response.bodyText.length > MAX_JSON_INPUT_LENGTH) {
      return response.bodyText;
    }
    try {
      return JSON.stringify(JSON.parse(response.bodyText), null, 2);
    } catch {
      return response.bodyText;
    }
  }, [response]);

  const responseLines = useMemo(() => {
    if (!formattedResponse) return [];
    const lines = formattedResponse.split("\n");
    return lines.slice(0, 1500).map((l) => tokenizeCodeLine(l));
  }, [formattedResponse]);

  const csvResult = useMemo(() => {
    if (!response || !response.isJson) return null;
    return jsonToCsv(response.bodyText);
  }, [response]);

  const csvLines = useMemo(() => {
    if (!csvResult || !csvResult.ok) return [];
    return csvResult.csv.split(/\r?\n/).slice(0, 1500);
  }, [csvResult]);

  const diffResult = useMemo(() => {
    if (!response || !response.isJson || baselineJson === null) return null;
    return computeJsonDiff(baselineJson, response.bodyText);
  }, [response, baselineJson]);

  const responseHeaderEntries = useMemo(() => {
    if (!response) return [];
    return Object.entries(response.headers);
  }, [response]);

  const isExactBaselinePinned =
    Boolean(response?.isJson) &&
    baselineJson !== null &&
    response?.bodyText === baselineJson;

  function handleConfigTabClick(tab: ConfigTab) {
    if (configOpen && configTab === tab) {
      setConfigOpen(false);
    } else {
      setConfigTab(tab);
      setConfigOpen(true);
    }
  }

  function handleFormatBodyJson() {
    setBodyFormatError(null);
    if (!bodyText.trim()) return;
    try {
      const formatted = JSON.stringify(JSON.parse(bodyText), null, 2);
      onBodyTextChange(formatted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Invalid JSON";
      setBodyFormatError(`Invalid JSON: ${msg}`);
    }
  }

  function handleCopyCurlClick() {
    const ok = onCopyCurl();
    if (!ok) return;
    setCurlCopied(true);
    if (curlTimerRef.current) clearTimeout(curlTimerRef.current);
    curlTimerRef.current = setTimeout(() => setCurlCopied(false), 1500);
  }

  async function handleCopyResponse() {
    let textToCopy: string | null = null;
    if (effectiveResponseView === "csv") {
      textToCopy = csvResult && csvResult.ok ? csvResult.csv : null;
    } else if (effectiveResponseView === "json") {
      textToCopy = formattedResponse;
    } else if (effectiveResponseView === "raw") {
      textToCopy = response?.bodyText ?? null;
    }
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setRespCopied(true);
      if (respTimerRef.current) clearTimeout(respTimerRef.current);
      respTimerRef.current = setTimeout(() => setRespCopied(false), 1500);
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

  function handleUrlInputPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text");
    if (pasted.trim().toLowerCase().startsWith("curl ")) {
      e.preventDefault();
      onPasteCurl(pasted);
    }
  }

  return (
    <section
      aria-label="API response input"
      className="flex min-h-0 min-w-0 flex-col border-b border-border bg-bg lg:border-r lg:border-b-0"
    >
      {/* Panel header: JSON / URL segmented tabs + REST actions */}
      <div className="flex min-h-11 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-1.5">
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
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenCurlModal}
              className="h-7 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:px-2.5 sm:text-xs"
            >
              Import cURL
            </button>
            <button
              type="button"
              onClick={handleCopyCurlClick}
              className="h-7 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:px-2.5 sm:text-xs"
            >
              {curlCopied ? "Copied" : "Copy cURL"}
            </button>
            <button
              type="button"
              onClick={onOpenSaveModal}
              className="h-7 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:px-2.5 sm:text-xs"
            >
              Save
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
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4">
            {/* Request bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUrlSubmit();
              }}
              className="flex shrink-0 flex-col gap-2"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                <div className="flex min-w-0 flex-1 items-stretch gap-1.5">
                  <select
                    aria-label="HTTP method"
                    value={method}
                    onChange={(e) =>
                      onMethodChange(e.target.value as HttpMethod)
                    }
                    className={`h-9 shrink-0 rounded border border-border bg-surface px-2 font-mono text-xs font-semibold transition-[color,background-color,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${METHOD_COLOR_MAP[method]}`}
                  >
                    {HTTP_METHODS.map((m) => (
                      <option
                        key={m}
                        value={m}
                        className="bg-surface text-fg"
                      >
                        {m}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    inputMode="url"
                    value={url}
                    onChange={(e) => onUrlChange(e.target.value)}
                    onPaste={handleUrlInputPaste}
                    aria-label="Endpoint URL"
                    placeholder="https://api.example.com/v1/users"
                    spellCheck={false}
                    autoCapitalize="off"
                    autoCorrect="off"
                    className="h-9 min-w-0 flex-1 rounded border border-border bg-surface px-3 font-mono text-[13px] text-fg placeholder:text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded bg-accent px-4 text-xs font-medium text-bg transition-[color,background-color,opacity,border-color] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="size-3.5"
                  >
                    <path
                      d="M3 8h10M9.5 4.5L13 8l-3.5 3.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>{loading ? "Sending…" : "Send"}</span>
                </button>
              </div>

              {/* Unresolved environment variables warning */}
              {unresolvedVars.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-xs text-amber-300">
                  <span className="min-w-0 truncate font-mono text-[11px]">
                    Unresolved variables:{" "}
                    {unresolvedVars.map(formatVarToken).join(", ")}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenEnvModal}
                    className="shrink-0 rounded border border-amber-400/40 bg-bg/60 px-2 py-0.5 text-[11px] font-medium text-amber-200 transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  >
                    Configure
                  </button>
                </div>
              )}
            </form>

            {/* Request Config Card: Params | Headers | Body */}
            <div className="shrink-0 overflow-hidden rounded border border-border bg-surface/40">
              <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-surface px-2.5">
                <div
                  role="tablist"
                  aria-label="Request configuration"
                  className="flex items-center gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={configOpen && configTab === "params"}
                    onClick={() => handleConfigTabClick("params")}
                    className={`relative h-9 px-2.5 text-xs font-medium transition-[color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                      configOpen && configTab === "params"
                        ? "text-fg"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    Params
                    {activeParamCount > 0 ? ` (${activeParamCount})` : ""}
                    {configOpen && configTab === "params" && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-1 bottom-0 h-0.5 bg-accent"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={configOpen && configTab === "headers"}
                    onClick={() => handleConfigTabClick("headers")}
                    className={`relative h-9 px-2.5 text-xs font-medium transition-[color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                      configOpen && configTab === "headers"
                        ? "text-fg"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    Headers
                    {activeHeaderCount > 0 ? ` (${activeHeaderCount})` : ""}
                    {configOpen && configTab === "headers" && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-1 bottom-0 h-0.5 bg-accent"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={configOpen && configTab === "body"}
                    onClick={() => handleConfigTabClick("body")}
                    className={`relative inline-flex h-9 items-center gap-1.5 px-2.5 text-xs font-medium transition-[color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                      configOpen && configTab === "body"
                        ? "text-fg"
                        : "text-muted hover:text-fg"
                    }`}
                  >
                    <span>Body</span>
                    {hasActiveBody && (
                      <span className="rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[11px] leading-none text-accent">
                        {bodyMode === "form"
                          ? `FORM (${activeFormCount})`
                          : bodyMode.toUpperCase()}
                      </span>
                    )}
                    {configOpen && configTab === "body" && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-1 bottom-0 h-0.5 bg-accent"
                      />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  aria-expanded={configOpen}
                  onClick={() => setConfigOpen((prev) => !prev)}
                  className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-muted transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  {configOpen ? "Hide" : "Show"}
                </button>
              </div>

              {configOpen && (
                <div className="max-h-72 overflow-y-auto p-3">
                  {configTab === "params" && (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted">
                          URL query parameters{" "}
                          <span className="font-mono text-fg/80">(?key=value)</span>
                        </span>
                        <button
                          type="button"
                          onClick={onAddParam}
                          className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          + Add param
                        </button>
                      </div>

                      {params.length === 0 ? (
                        <p className="rounded border border-dashed border-border bg-bg/60 px-3 py-2.5 text-center text-xs text-muted">
                          No query parameters yet. Parameters stay synced with
                          the URL bar (?a=b). Use Body → Form for POST payloads.
                        </p>
                      ) : (
                        <KeyValueRows
                          rows={params}
                          namePlaceholder="param key"
                          valuePlaceholder="param value"
                          enableAriaLabel="Enable parameter"
                          nameAriaLabel="Parameter name"
                          valueAriaLabel="Parameter value"
                          removeAriaLabel="Remove parameter"
                          onAddRow={onAddParam}
                          onUpdateRow={onUpdateParam}
                          onRemoveRow={onRemoveParam}
                        />
                      )}
                    </div>
                  )}

                  {configTab === "headers" && (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-medium text-muted">
                          {activeHeaderCount > 0
                            ? `Headers (${activeHeaderCount})`
                            : "Headers (optional)"}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={headers.length >= 10}
                            onClick={() => onAddHeader("bearer")}
                            className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            + Bearer token
                          </button>
                          <button
                            type="button"
                            disabled={headers.length >= 10}
                            onClick={() => onAddHeader("basic")}
                            className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            + Basic Auth
                          </button>
                          <button
                            type="button"
                            disabled={headers.length >= 10}
                            onClick={() => onAddHeader("apikey")}
                            className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            + API Key
                          </button>
                          <button
                            type="button"
                            disabled={headers.length >= 10}
                            onClick={() => onAddHeader()}
                            className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            + Add header
                          </button>
                        </div>
                      </div>

                      {headers.length === 0 ? (
                        <p className="rounded border border-dashed border-border bg-bg/60 px-3 py-2.5 text-center text-xs text-muted">
                          No custom headers added yet. Use quick presets above
                          for authenticated APIs.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-1.5">
                          {headers.map((row) => (
                            <div
                              key={row.id}
                              className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap"
                            >
                              <input
                                type="checkbox"
                                checked={row.enabled}
                                onChange={(e) =>
                                  onUpdateHeader(row.id, {
                                    enabled: e.target.checked,
                                  })
                                }
                                aria-label="Enable header"
                                className="size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              />
                              <input
                                type="text"
                                maxLength={128}
                                value={row.name}
                                onChange={(e) =>
                                  onUpdateHeader(row.id, {
                                    name: e.target.value,
                                  })
                                }
                                placeholder="Authorization"
                                aria-label="Header name"
                                spellCheck={false}
                                className="h-8 min-w-0 flex-1 rounded border border-border bg-bg px-2.5 font-mono text-xs text-fg placeholder:text-muted transition-[color,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              />
                              <input
                                type={row.masked ? "password" : "text"}
                                maxLength={4096}
                                value={row.value}
                                onChange={(e) =>
                                  onUpdateHeader(row.id, {
                                    value: e.target.value,
                                  })
                                }
                                placeholder="Bearer <token>"
                                aria-label="Header value"
                                autoComplete="off"
                                spellCheck={false}
                                className="h-8 min-w-0 flex-[1.3] rounded border border-border bg-bg px-2.5 font-mono text-xs text-fg placeholder:text-muted transition-[color,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateHeader(row.id, {
                                    masked: !row.masked,
                                  })
                                }
                                aria-label={
                                  row.masked ? "Show value" : "Hide value"
                                }
                                title={row.masked ? "Show value" : "Hide value"}
                                className="h-8 shrink-0 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-muted transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              >
                                {row.masked ? "Show" : "Hide"}
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveHeader(row.id)}
                                aria-label="Remove header"
                                title="Remove header"
                                className="flex size-8 shrink-0 items-center justify-center rounded border border-border bg-transparent text-sm text-muted transition-[color,background-color,border-color] duration-120 hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <p className="text-xs leading-4 text-muted">
                        Headers are sent only with this request and never saved
                        to server.
                      </p>
                    </div>
                  )}

                  {configTab === "body" && (
                    <div className="flex flex-col gap-2.5">
                      {isBodyDisabled ? (
                        <div className="flex flex-col items-center gap-2.5 rounded border border-dashed border-border bg-bg/60 px-3 py-3 text-center">
                          <p className="text-xs text-muted">
                            Request body is disabled for {method}. Switch to{" "}
                            <span className="font-mono text-fg">POST</span> to
                            send a form/JSON payload, or use{" "}
                            <span className="font-medium text-fg">Params</span>{" "}
                            for URL query parameters.
                          </p>
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onMethodChange("POST")}
                              className="h-6 rounded border border-border bg-surface px-2.5 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                            >
                              Switch to POST
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfigTab("params")}
                              className="h-6 rounded border border-border bg-transparent px-2.5 text-[11px] font-medium text-muted transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                            >
                              Go to Params
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div
                              role="tablist"
                              aria-label="Request body mode"
                              className="inline-flex rounded border border-border bg-bg p-0.5"
                            >
                              {BODY_MODES.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  role="tab"
                                  aria-selected={bodyMode === opt.value}
                                  onClick={() => {
                                    setBodyFormatError(null);
                                    onBodyModeChange(opt.value);
                                  }}
                                  className={`h-6 rounded-sm px-2.5 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                    bodyMode === opt.value
                                      ? "bg-surface-2 text-fg"
                                      : "text-muted hover:text-fg"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>

                            {bodyMode === "json" && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-muted">
                                  {hasCustomContentType
                                    ? "Content-Type from Headers"
                                    : "application/json (auto)"}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleFormatBodyJson}
                                  className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                                >
                                  Format JSON
                                </button>
                              </div>
                            )}

                            {bodyMode === "form" && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <div
                                  role="tablist"
                                  aria-label="Form editor mode"
                                  className="inline-flex rounded border border-border bg-bg p-0.5"
                                >
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={!formBulkMode}
                                    onClick={() => {
                                      if (formBulkMode) {
                                        onReplaceFormParams(
                                          parseFormUrlEncoded(formBulkDraft)
                                        );
                                        setFormBulkMode(false);
                                      }
                                    }}
                                    className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                      !formBulkMode
                                        ? "bg-surface-2 text-fg"
                                        : "text-muted hover:text-fg"
                                    }`}
                                  >
                                    Key-Value
                                  </button>
                                  <button
                                    type="button"
                                    role="tab"
                                    aria-selected={formBulkMode}
                                    onClick={() => {
                                      if (!formBulkMode) {
                                        setFormBulkDraft(
                                          formatFormBulkText(formParams)
                                        );
                                        setFormBulkMode(true);
                                      }
                                    }}
                                    className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                      formBulkMode
                                        ? "bg-surface-2 text-fg"
                                        : "text-muted hover:text-fg"
                                    }`}
                                  >
                                    Bulk edit
                                  </button>
                                </div>
                                {!formBulkMode && (
                                  <button
                                    type="button"
                                    onClick={onAddFormParam}
                                    className="h-6 rounded border border-border bg-surface px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                                  >
                                    + Add field
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {bodyMode === "none" ? (
                            <p className="rounded border border-dashed border-border bg-bg/60 px-3 py-2.5 text-center text-xs text-muted">
                              No request body will be sent.
                            </p>
                          ) : bodyMode === "form" ? (
                            <div className="flex flex-col gap-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs text-muted">
                                  Sent in HTTP body as URL-encoded form fields
                                  (auto-encoded on send).
                                </p>
                                <span className="rounded border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-muted">
                                  {hasCustomContentType
                                    ? "Content-Type from Headers"
                                    : "x-www-form-urlencoded (auto)"}
                                </span>
                              </div>

                              {formBulkMode ? (
                                <div className="flex flex-col gap-1.5">
                                  <textarea
                                    value={formBulkDraft}
                                    onChange={(e) => {
                                      const nextDraft = e.target.value;
                                      setFormBulkDraft(nextDraft);
                                      onReplaceFormParams(
                                        parseFormUrlEncoded(nextDraft)
                                      );
                                    }}
                                    rows={4}
                                    spellCheck={false}
                                    autoCapitalize="off"
                                    autoCorrect="off"
                                    aria-label="Bulk edit form fields"
                                    placeholder={
                                      "grant_type=client_credentials\nscope=read write"
                                    }
                                    className="w-full resize-y rounded border border-border bg-bg p-2.5 font-mono text-xs leading-5 text-fg placeholder:text-muted [tab-size:2] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                                  />
                                  <p className="text-xs text-muted">
                                    One <span className="font-mono text-fg">key=value</span>{" "}
                                    per line or <span className="font-mono text-fg">&amp;</span>-separated.
                                    Values are URL-encoded automatically.
                                  </p>
                                </div>
                              ) : formParams.length === 0 ? (
                                <p className="rounded border border-dashed border-border bg-bg/60 px-3 py-2.5 text-center text-xs text-muted">
                                  No form fields yet. Add fields here for{" "}
                                  <span className="font-mono text-fg">
                                    x-www-form-urlencoded
                                  </span>{" "}
                                  POST bodies (use Params for URL query string).
                                </p>
                              ) : (
                                <KeyValueRows
                                  rows={formParams}
                                  namePlaceholder="field key"
                                  valuePlaceholder="field value"
                                  enableAriaLabel="Enable form field"
                                  nameAriaLabel="Form field name"
                                  valueAriaLabel="Form field value"
                                  removeAriaLabel="Remove form field"
                                  onAddRow={onAddFormParam}
                                  onUpdateRow={onUpdateFormParam}
                                  onRemoveRow={onRemoveFormParam}
                                />
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1.5">
                              <textarea
                                value={bodyText}
                                onChange={(e) => {
                                  if (bodyFormatError) setBodyFormatError(null);
                                  onBodyTextChange(e.target.value);
                                }}
                                rows={5}
                                spellCheck={false}
                                autoCapitalize="off"
                                autoCorrect="off"
                                aria-label={
                                  bodyMode === "json"
                                    ? "JSON request body"
                                    : "Raw request body"
                                }
                                placeholder={
                                  bodyMode === "json"
                                    ? '{\n  "name": "Ada"\n}'
                                    : "Enter raw request body…"
                                }
                                className="w-full resize-y rounded border border-border bg-bg p-2.5 font-mono text-xs leading-5 text-fg placeholder:text-muted [tab-size:2] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              />
                              {bodyFormatError && (
                                <p
                                  role="alert"
                                  className="text-xs text-danger"
                                >
                                  {bodyFormatError}
                                </p>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Response Viewer */}
            <div className="flex min-h-[240px] flex-1 flex-col overflow-hidden rounded border border-border bg-bg">
              {/* Response header */}
              <div className="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-fg">Response</span>

                  {response !== null && (
                    <>
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums ${getStatusPillClass(
                          response.status
                        )}`}
                      >
                        {response.status} {response.statusText}
                      </span>

                      <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted">
                        {response.durationMs} ms
                      </span>

                      <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted">
                        {formatByteSize(response.sizeBytes)}
                      </span>

                      <div
                        role="tablist"
                        aria-label="Response format"
                        className="inline-flex flex-wrap rounded border border-border bg-bg p-0.5"
                      >
                        {response.isJson && (
                          <>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={effectiveResponseView === "json"}
                              onClick={() => setResponseView("json")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                effectiveResponseView === "json"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              JSON
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={effectiveResponseView === "csv"}
                              onClick={() => setResponseView("csv")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                effectiveResponseView === "csv"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              CSV
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectiveResponseView === "raw"}
                          onClick={() => setResponseView("raw")}
                          className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                            effectiveResponseView === "raw"
                              ? "bg-surface-2 text-fg"
                              : "text-muted hover:text-fg"
                          }`}
                        >
                          Raw
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectiveResponseView === "headers"}
                          onClick={() => setResponseView("headers")}
                          className={`h-5 rounded-sm px-2 font-mono text-[11px] font-medium tabular-nums transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                            effectiveResponseView === "headers"
                              ? "bg-surface-2 text-fg"
                              : "text-muted hover:text-fg"
                          }`}
                        >
                          Headers ({responseHeaderEntries.length})
                        </button>
                        {response.isJson && baselineJson !== null && (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={effectiveResponseView === "diff"}
                            onClick={() => setResponseView("diff")}
                            className={`inline-flex h-5 items-center gap-1 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                              effectiveResponseView === "diff"
                                ? "bg-surface-2 text-fg"
                                : "text-muted hover:text-fg"
                            }`}
                          >
                            <span>Diff</span>
                            {diffResult && diffResult.ok && (
                              <span
                                className={`rounded-sm px-1 font-mono text-[10px] tabular-nums ${
                                  diffResult.diffs.length > 0
                                    ? "bg-amber-400/20 text-amber-300"
                                    : "bg-accent/15 text-accent"
                                }`}
                              >
                                {diffResult.diffs.length}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {response !== null && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {effectiveResponseView === "csv" &&
                      csvResult &&
                      csvResult.ok && (
                        <>
                          <div
                            role="tablist"
                            aria-label="CSV view mode"
                            className="inline-flex rounded border border-border bg-bg p-0.5"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={csvSubView === "table"}
                              onClick={() => setCsvSubView("table")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                csvSubView === "table"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              Table
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={csvSubView === "raw"}
                              onClick={() => setCsvSubView("raw")}
                              className={`h-5 rounded-sm px-2 text-[11px] font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                                csvSubView === "raw"
                                  ? "bg-surface-2 text-fg"
                                  : "text-muted hover:text-fg"
                              }`}
                            >
                              Raw CSV
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={handleCopyResponse}
                            className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            {respCopied ? "Copied" : "Copy CSV"}
                          </button>

                          <button
                            type="button"
                            onClick={handleDownloadCsv}
                            title="Download endpoint data as CSV"
                            className="inline-flex h-6 items-center gap-1 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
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
                        </>
                      )}

                    {(effectiveResponseView === "json" ||
                      effectiveResponseView === "raw") && (
                      <button
                        type="button"
                        onClick={handleCopyResponse}
                        disabled={!response.bodyText}
                        className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color,opacity] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                      >
                        {respCopied ? "Copied" : "Copy"}
                      </button>
                    )}

                    {response.isJson && (
                      <>
                        {isExactBaselinePinned ? (
                          <button
                            type="button"
                            onClick={onClearBaseline}
                            title="Clear pinned baseline"
                            className="inline-flex h-6 items-center gap-1.5 rounded border border-accent/40 bg-accent/10 px-2 text-[11px] font-medium text-accent transition-[color,background-color,border-color] duration-120 hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            <span
                              aria-hidden="true"
                              className="inline-block size-1.5 rounded-full bg-accent"
                            />
                            <span>Pinned</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={onPinBaseline}
                              className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                            >
                              Pin baseline
                            </button>
                            {baselineJson !== null && (
                              <button
                                type="button"
                                onClick={onClearBaseline}
                                className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-muted transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                              >
                                Clear baseline
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={onUseResponseInJson}
                          className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          Edit in JSON
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Response body */}
              <div
                aria-busy={loading || undefined}
                className="flex min-h-0 flex-1 flex-col overflow-auto"
              >
                {loading ? (
                  <div className="space-y-2 p-3">
                    <span className="sr-only">Loading response…</span>
                    {RESPONSE_SKELETON_WIDTHS.map((widthClass, idx) => (
                      <div
                        key={idx}
                        className={`h-3.5 ${widthClass} rounded bg-surface-2 animate-pulse motion-reduce:animate-none`}
                      />
                    ))}
                  </div>
                ) : response === null ? (
                  <p className="p-3 text-xs text-muted">
                    Enter a URL and click Send to inspect the response.
                  </p>
                ) : effectiveResponseView === "csv" ? (
                  csvResult && csvResult.ok ? (
                    csvSubView === "table" ? (
                      <CsvTable
                        csv={csvResult.csv}
                        headers={csvResult.headers}
                      />
                    ) : (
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
                    )
                  ) : (
                    <p className="p-3 text-xs text-muted">
                      {csvResult?.error ?? "Unable to convert to CSV."}
                    </p>
                  )
                ) : effectiveResponseView === "raw" ? (
                  response.bodyText === "" ? (
                    <p className="p-3 font-mono text-xs text-muted">
                      No response body (HTTP {response.status}).
                    </p>
                  ) : (
                    <pre className="min-w-0 flex-1 overflow-auto p-3 font-mono text-[12px] leading-5 whitespace-pre-wrap break-words text-fg">
                      <code>{response.bodyText}</code>
                    </pre>
                  )
                ) : effectiveResponseView === "headers" ? (
                  responseHeaderEntries.length === 0 ? (
                    <p className="p-3 text-xs text-muted">
                      No response headers returned.
                    </p>
                  ) : (
                    <div className="min-h-0 flex-1 overflow-auto">
                      <table className="w-full border-collapse text-left font-mono text-xs">
                        <thead className="sticky top-0 z-10 bg-surface">
                          <tr className="border-b border-border text-[11px] text-muted">
                            <th
                              scope="col"
                              className="w-1/3 border-r border-border/60 px-3 py-2 font-medium"
                            >
                              Header
                            </th>
                            <th scope="col" className="px-3 py-2 font-medium">
                              Value
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {responseHeaderEntries.map(([name, val]) => (
                            <tr
                              key={name}
                              className="transition-[background-color] duration-120 hover:bg-surface-2/50"
                            >
                              <td className="border-r border-border/40 px-3 py-1.5 align-top font-medium break-all text-fg">
                                {name}
                              </td>
                              <td className="px-3 py-1.5 align-top break-all tabular-nums text-muted">
                                {val}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : effectiveResponseView === "diff" ? (
                  <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
                    {!diffResult ? (
                      <p className="text-xs text-muted">
                        Pin a JSON baseline response to compare schemas.
                      </p>
                    ) : !diffResult.ok ? (
                      <p role="alert" className="text-xs text-danger">
                        {diffResult.error}
                      </p>
                    ) : diffResult.identical ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-accent/30 bg-accent/10 px-3 py-2.5">
                        <span className="text-xs font-medium text-accent">
                          Schemas are identical.
                        </span>
                        <button
                          type="button"
                          onClick={onClearBaseline}
                          className="h-6 rounded border border-border bg-bg px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                        >
                          Clear baseline
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                            <span className="text-accent">
                              +
                              {
                                diffResult.diffs.filter(
                                  (d) => d.kind === "added"
                                ).length
                              }{" "}
                              added
                            </span>
                            <span className="text-danger">
                              -
                              {
                                diffResult.diffs.filter(
                                  (d) => d.kind === "removed"
                                ).length
                              }{" "}
                              removed
                            </span>
                            <span className="text-amber-300">
                              ~
                              {
                                diffResult.diffs.filter(
                                  (d) => d.kind === "type_changed"
                                ).length
                              }{" "}
                              type changed
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={onClearBaseline}
                            className="h-6 rounded border border-border bg-transparent px-2 text-[11px] font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                          >
                            Clear baseline
                          </button>
                        </div>

                        <div className="overflow-hidden rounded border border-border">
                          <table className="w-full border-collapse text-left font-mono text-xs">
                            <thead className="bg-surface text-[11px] text-muted">
                              <tr className="border-b border-border">
                                <th className="px-3 py-1.5 font-medium">
                                  Change
                                </th>
                                <th className="px-3 py-1.5 font-medium">
                                  Path
                                </th>
                                <th className="px-3 py-1.5 font-medium">
                                  Types &amp; Sample
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {diffResult.diffs.map((entry, idx) => (
                                <tr
                                  key={`${entry.path}-${entry.kind}-${idx}`}
                                  className="hover:bg-surface-2/40"
                                >
                                  <td className="px-3 py-1.5 align-top whitespace-nowrap">
                                    {entry.kind === "added" ? (
                                      <span className="rounded border border-accent/40 bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                                        ADDED
                                      </span>
                                    ) : entry.kind === "removed" ? (
                                      <span className="rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-[10px] font-semibold text-danger">
                                        REMOVED
                                      </span>
                                    ) : (
                                      <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                        CHANGED
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-1.5 align-top break-all text-fg">
                                    {entry.path}
                                  </td>
                                  <td className="px-3 py-1.5 align-top text-[11px] text-muted">
                                    {entry.kind === "added" && (
                                      <div>
                                        <span className="text-accent">
                                          {entry.newType}
                                        </span>
                                        {entry.newSample !== undefined && (
                                          <div className="mt-0.5 truncate text-muted/80">
                                            sample: {entry.newSample}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                    {entry.kind === "removed" && (
                                      <div>
                                        <span className="text-danger">
                                          {entry.oldType}
                                        </span>
                                        {entry.oldSample !== undefined && (
                                          <div className="mt-0.5 truncate text-muted/80">
                                            was: {entry.oldSample}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                    {entry.kind === "type_changed" && (
                                      <div>
                                        <span className="text-danger">
                                          {entry.oldType}
                                        </span>
                                        <span className="mx-1 text-muted">
                                          -&gt;
                                        </span>
                                        <span className="text-amber-300">
                                          {entry.newType}
                                        </span>
                                        {(entry.oldSample !== undefined ||
                                          entry.newSample !== undefined) && (
                                          <div className="mt-0.5 truncate text-muted/80">
                                            {entry.oldSample ?? "—"} -&gt;{" "}
                                            {entry.newSample ?? "—"}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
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
                            {tokens.length === 1 && tokens[0].text === "" ? (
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
            className="h-7 w-36 rounded border border-border bg-bg px-2 font-mono text-xs text-fg placeholder:text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:w-40"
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
              className={`shrink-0 font-mono text-[11px] tabular-nums ${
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

type KeyValueRowsProps = {
  rows: KeyValueEntry[];
  namePlaceholder: string;
  valuePlaceholder: string;
  enableAriaLabel: string;
  nameAriaLabel: string;
  valueAriaLabel: string;
  removeAriaLabel: string;
  onAddRow: () => void;
  onUpdateRow: (
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled">>
  ) => void;
  onRemoveRow: (id: string) => void;
};

function KeyValueRows({
  rows,
  namePlaceholder,
  valuePlaceholder,
  enableAriaLabel,
  nameAriaLabel,
  valueAriaLabel,
  removeAriaLabel,
  onAddRow,
  onUpdateRow,
  onRemoveRow,
}: KeyValueRowsProps) {
  const keyInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const prevLengthRef = useRef<number>(rows.length);
  const focusNextAddedRef = useRef<boolean>(false);

  useEffect(() => {
    if (focusNextAddedRef.current && rows.length > prevLengthRef.current) {
      const lastRow = rows[rows.length - 1];
      if (lastRow) {
        keyInputRefs.current.get(lastRow.id)?.focus();
      }
      focusNextAddedRef.current = false;
    }
    prevLengthRef.current = rows.length;
  }, [rows]);

  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((row, idx) => (
        <div
          key={row.id}
          className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap"
        >
          <input
            type="checkbox"
            checked={row.enabled}
            onChange={(e) =>
              onUpdateRow(row.id, { enabled: e.target.checked })
            }
            aria-label={enableAriaLabel}
            className="size-4 shrink-0 accent-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
          <input
            ref={(el) => {
              if (el) keyInputRefs.current.set(row.id, el);
              else keyInputRefs.current.delete(row.id);
            }}
            type="text"
            value={row.name}
            onChange={(e) => onUpdateRow(row.id, { name: e.target.value })}
            placeholder={namePlaceholder}
            aria-label={nameAriaLabel}
            spellCheck={false}
            className="h-8 min-w-0 flex-1 rounded border border-border bg-bg px-2.5 font-mono text-xs text-fg placeholder:text-muted transition-[color,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
          <input
            type="text"
            value={row.value}
            onChange={(e) => onUpdateRow(row.id, { value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && idx === rows.length - 1) {
                e.preventDefault();
                focusNextAddedRef.current = true;
                onAddRow();
              }
            }}
            placeholder={valuePlaceholder}
            aria-label={valueAriaLabel}
            spellCheck={false}
            className="h-8 min-w-0 flex-[1.3] rounded border border-border bg-bg px-2.5 font-mono text-xs text-fg placeholder:text-muted transition-[color,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
          <button
            type="button"
            onClick={() => onRemoveRow(row.id)}
            aria-label={removeAriaLabel}
            title={removeAriaLabel}
            className="flex size-8 shrink-0 items-center justify-center rounded border border-border bg-transparent text-sm text-muted transition-[color,background-color,border-color] duration-120 hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
