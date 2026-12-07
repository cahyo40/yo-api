"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  GenerateRequest,
  GenerateResponse,
  InputMode,
  LanguageInfo,
  LanguagesResponse,
  UrlHeaderEntry,
} from "@/lib/types";
import {
  DEFAULT_LANGUAGE_ID,
  DEFAULT_SAMPLE_JSON,
  DEFAULT_TYPE_NAME,
  MAX_JSON_INPUT_LENGTH,
  TYPE_NAME_REGEX,
  groupLanguages,
} from "@/lib/languages";
import { LanguageSidebar } from "./language-sidebar";
import { InputPanel, type UrlHeaderDraft } from "./input-panel";
import { OutputPanel } from "./output-panel";
import { ModalDialog } from "./modal-dialog";
import { OptionsModal } from "./options-modal";

const DRAFT_STORAGE_KEY = "yoapi.draft";

function serializeHeaders(rows: UrlHeaderDraft[]): UrlHeaderEntry[] {
  return rows
    .filter((h) => h.name.trim().length > 0 || h.value.length > 0)
    .map((h) => ({ name: h.name.trim(), value: h.value }));
}

function validateHeadersClient(rows: UrlHeaderDraft[]): string | null {
  for (const h of rows) {
    if (h.value.length > 0 && h.name.trim().length === 0) {
      return "Each header value requires a header name.";
    }
  }
  return null;
}

function headersEqual(a: UrlHeaderEntry[], b: UrlHeaderEntry[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (entry, idx) => entry.name === b[idx].name && entry.value === b[idx].value
  );
}

function validateTypeNameClient(raw: string): string | null {
  if (raw === "") return null;
  if (!TYPE_NAME_REGEX.test(raw)) {
    return "Invalid type name. Start with a letter or underscore; use letters, digits, or underscores (max 64 chars).";
  }
  return null;
}

function validateJsonClient(raw: string): { valid: boolean; error: string | null } {
  if (raw.trim().length === 0) {
    return { valid: false, error: null };
  }
  if (raw.length > MAX_JSON_INPUT_LENGTH) {
    return { valid: false, error: "JSON exceeds the 256 KB limit." };
  }
  try {
    JSON.parse(raw);
    return { valid: true, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Syntax error";
    return { valid: false, error: `Invalid JSON: ${message}` };
  }
}

export function Workspace() {
  const mobileSelectId = useId();

  // Language catalog (UI preview catalog — ready to swap to GET /api/languages)
  const [languages, setLanguages] = useState<LanguageInfo[]>([]);
  const [languagesLoading, setLanguagesLoading] = useState<boolean>(true);
  const [languagesError, setLanguagesError] = useState<string | null>(null);

  // User state
  const [lang, setLang] = useState<string>(DEFAULT_LANGUAGE_ID);
  const [typeName, setTypeName] = useState<string>(DEFAULT_TYPE_NAME);
  const [mode, setMode] = useState<InputMode>("json");
  const [jsonText, setJsonText] = useState<string>(DEFAULT_SAMPLE_JSON);
  const [url, setUrl] = useState<string>("");
  const [urlHeaders, setUrlHeaders] = useState<UrlHeaderDraft[]>([]);
  const [options, setOptions] = useState<Record<string, boolean | string>>({});

  // Last valid inputs for quick regeneration
  const lastValidJsonRef = useRef<string>(DEFAULT_SAMPLE_JSON);
  const lastFetchedUrlRef = useRef<{
    url: string;
    headers: UrlHeaderEntry[];
  } | null>(null);
  const headerIdCounterRef = useRef<number>(0);

  // Output & request state
  const [code, setCode] = useState<string>("");
  const [extension, setExtension] = useState<string>("dart");
  const [loading, setLoading] = useState<boolean>(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [outputError, setOutputError] = useState<string | null>(null);
  const [urlResponseJson, setUrlResponseJson] = useState<string | null>(null);
  const [confirmSampleOpen, setConfirmSampleOpen] = useState<boolean>(false);
  const [optionsModalOpen, setOptionsModalOpen] = useState<boolean>(false);

  // Concurrency & timers
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const jsonDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const controlDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftHydratedRef = useRef<boolean>(false);

  const activeLanguage = useMemo(
    () => languages.find((l) => l.id === lang),
    [languages, lang]
  );

  const mobileGroups = useMemo(() => groupLanguages(languages), [languages]);

  const effectiveTypeName =
    typeName.length > 0 && TYPE_NAME_REGEX.test(typeName)
      ? typeName
      : DEFAULT_TYPE_NAME;

  const runGenerate = useCallback(
    async (payload: GenerateRequest, targetExtension: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const reqId = ++requestSeqRef.current;

      setLoading(true);
      setOutputError(null);

      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const data = (await res
          .json()
          .catch(() => null)) as GenerateResponse | null;

        if (reqId !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }

        if (!res.ok || !data || "error" in data) {
          const msg =
            data && "error" in data && typeof data.error === "string"
              ? data.error
              : "Network error while contacting the server. Please try again.";
          setOutputError(msg);
          return;
        }

        setCode(data.code);
        setExtension(data.extension || targetExtension);
        setOutputError(null);
        if (payload.mode === "url" && payload.url) {
          lastFetchedUrlRef.current = {
            url: payload.url,
            headers: payload.headers ?? [],
          };
          if (typeof data.sourceJson === "string") {
            setUrlResponseJson(data.sourceJson);
          }
        }
      } catch (err) {
        if (reqId !== requestSeqRef.current || controller.signal.aborted) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setOutputError(
          "Network error while contacting the server. Please try again."
        );
      } finally {
        if (reqId === requestSeqRef.current && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    []
  );

  const applyCatalogAndBootstrap = useCallback(
    async (isCancelled?: () => boolean) => {
      if (isCancelled?.()) return;

      setLanguagesLoading(true);
      setLanguagesError(null);

      let initialLang = DEFAULT_LANGUAGE_ID;
      let initialTypeName = DEFAULT_TYPE_NAME;
      let initialJson = DEFAULT_SAMPLE_JSON;

      if (!draftHydratedRef.current) {
        try {
          const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              const rec = parsed as Record<string, unknown>;
              if (typeof rec.lang === "string" && rec.lang.trim().length > 0) {
                initialLang = rec.lang.trim();
              }
              if (typeof rec.typeName === "string") {
                initialTypeName = rec.typeName;
              }
              if (typeof rec.jsonText === "string") {
                initialJson = rec.jsonText;
              }
            }
          }
        } catch {
          // Ignore unavailable/corrupt localStorage
        }
        draftHydratedRef.current = true;
      }

      let catalog: LanguageInfo[];
      try {
        const res = await fetch("/api/languages");
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as LanguagesResponse;
        if (!Array.isArray(data.languages) || data.languages.length === 0) {
          throw new Error("Empty catalog");
        }
        catalog = data.languages;
      } catch {
        if (isCancelled?.()) return;
        setLanguagesLoading(false);
        setLanguagesError("Failed to load languages.");
        return;
      }

      if (isCancelled?.()) return;

      const resolvedLang =
        catalog.find((l) => l.id === initialLang) ??
        catalog.find((l) => l.id === DEFAULT_LANGUAGE_ID) ??
        catalog[0];

      setLanguages(catalog);
      setLanguagesLoading(false);

      if (resolvedLang) {
        setLang(resolvedLang.id);
        setExtension(resolvedLang.extension);
      }
      setTypeName(initialTypeName);
      setJsonText(initialJson);

      const typeErr = validateTypeNameClient(initialTypeName);
      const jsonCheck = validateJsonClient(initialJson);

      if (typeErr) {
        setInputError(typeErr);
        return;
      }
      if (jsonCheck.error) {
        setInputError(jsonCheck.error);
        return;
      }
      if (jsonCheck.valid && resolvedLang) {
        lastValidJsonRef.current = initialJson;
        const safeType =
          initialTypeName.length > 0 ? initialTypeName : DEFAULT_TYPE_NAME;
        void runGenerate(
          {
            mode: "json",
            json: initialJson,
            lang: resolvedLang.id,
            typeName: safeType,
            options: {},
          },
          resolvedLang.extension
        );
      }
    },
    [runGenerate]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      applyCatalogAndBootstrap(() => cancelled);
    });

    return () => {
      cancelled = true;
      abortControllerRef.current?.abort();
      if (jsonDebounceRef.current) clearTimeout(jsonDebounceRef.current);
      if (controlDebounceRef.current) clearTimeout(controlDebounceRef.current);
      if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
    };
  }, [applyCatalogAndBootstrap]);

  // Persist { lang, typeName, jsonText } to localStorage (500ms debounce)
  useEffect(() => {
    if (!draftHydratedRef.current) return;
    if (draftDebounceRef.current) clearTimeout(draftDebounceRef.current);
    draftDebounceRef.current = setTimeout(() => {
      try {
        window.localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ lang, typeName, jsonText })
        );
      } catch {
        // Ignore storage quota or private mode errors
      }
    }, 500);
  }, [lang, typeName, jsonText]);

  function triggerForCurrentSource(
    nextLangId: string,
    nextTypeName: string,
    nextOptions: Record<string, boolean | string>,
    delayMs: number
  ) {
    if (controlDebounceRef.current) clearTimeout(controlDebounceRef.current);
    if (validateTypeNameClient(nextTypeName)) return;

    const targetLang = languages.find((l) => l.id === nextLangId);
    const targetExt = targetLang?.extension ?? extension;
    const safeType =
      nextTypeName.length > 0 ? nextTypeName : DEFAULT_TYPE_NAME;

    let payload: GenerateRequest | null = null;
    if (mode === "json") {
      if (lastValidJsonRef.current.trim().length > 0) {
        payload = {
          mode: "json",
          json: lastValidJsonRef.current,
          lang: nextLangId,
          typeName: safeType,
          options: nextOptions,
        };
      }
    } else if (
      lastFetchedUrlRef.current !== null &&
      url.trim() === lastFetchedUrlRef.current.url &&
      headersEqual(serializeHeaders(urlHeaders), lastFetchedUrlRef.current.headers)
    ) {
      payload = {
        mode: "url",
        url: lastFetchedUrlRef.current.url,
        headers: lastFetchedUrlRef.current.headers,
        lang: nextLangId,
        typeName: safeType,
        options: nextOptions,
      };
    }

    if (!payload) return;
    const reqPayload = payload;

    if (delayMs === 0) {
      void runGenerate(reqPayload, targetExt);
    } else {
      controlDebounceRef.current = setTimeout(() => {
        void runGenerate(reqPayload, targetExt);
      }, delayMs);
    }
  }

  function handleSelectLang(nextLangId: string) {
    if (nextLangId === lang) return;
    const targetLang = languages.find((l) => l.id === nextLangId);
    setLang(nextLangId);
    if (targetLang) setExtension(targetLang.extension);
    const clearedOptions: Record<string, boolean | string> = {};
    setOptions(clearedOptions);
    triggerForCurrentSource(nextLangId, typeName, clearedOptions, 0);
  }

  function handleOptionChange(
    name: string,
    value: boolean | string | undefined,
    immediate: boolean
  ) {
    const nextOptions = { ...options };
    if (value === undefined) {
      delete nextOptions[name];
    } else {
      nextOptions[name] = value;
    }
    setOptions(nextOptions);
    triggerForCurrentSource(lang, typeName, nextOptions, immediate ? 0 : 250);
  }

  function handleResetOptions() {
    const cleared: Record<string, boolean | string> = {};
    setOptions(cleared);
    triggerForCurrentSource(lang, typeName, cleared, 0);
  }

  function handleModeChange(nextMode: InputMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === "json") {
      const typeErr = validateTypeNameClient(typeName);
      if (typeErr) {
        setInputError(typeErr);
      } else {
        const check = validateJsonClient(jsonText);
        setInputError(check.error);
      }
    } else {
      setInputError(
        validateTypeNameClient(typeName) ?? validateHeadersClient(urlHeaders)
      );
    }
  }

  function handleJsonChange(nextText: string) {
    setJsonText(nextText);
    if (jsonDebounceRef.current) clearTimeout(jsonDebounceRef.current);

    const typeErr = validateTypeNameClient(typeName);
    const check = validateJsonClient(nextText);

    if (check.error) {
      setInputError(check.error);
      return;
    }
    if (typeErr) {
      setInputError(typeErr);
      return;
    }

    setInputError(null);

    if (!check.valid) {
      // Empty editor
      return;
    }

    lastValidJsonRef.current = nextText;
    const targetExt = activeLanguage?.extension ?? extension;
    const safeType = typeName.length > 0 ? typeName : DEFAULT_TYPE_NAME;

    jsonDebounceRef.current = setTimeout(() => {
      void runGenerate(
        {
          mode: "json",
          json: nextText,
          lang,
          typeName: safeType,
          options,
        },
        targetExt
      );
    }, 400);
  }

  function handleFormat() {
    if (jsonText.trim().length === 0) return;
    try {
      const parsed: unknown = JSON.parse(jsonText);
      const formatted = JSON.stringify(parsed, null, 2);
      setJsonText(formatted);
      lastValidJsonRef.current = formatted;
      setInputError(validateTypeNameClient(typeName));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Syntax error";
      setInputError(`Invalid JSON: ${msg}`);
    }
  }

  function applySampleJson() {
    if (jsonDebounceRef.current) clearTimeout(jsonDebounceRef.current);
    setJsonText(DEFAULT_SAMPLE_JSON);
    lastValidJsonRef.current = DEFAULT_SAMPLE_JSON;

    const typeErr = validateTypeNameClient(typeName);
    setInputError(typeErr);
    if (typeErr) return;

    const targetExt = activeLanguage?.extension ?? extension;
    const safeType = typeName.length > 0 ? typeName : DEFAULT_TYPE_NAME;
    void runGenerate(
      {
        mode: "json",
        json: DEFAULT_SAMPLE_JSON,
        lang,
        typeName: safeType,
        options,
      },
      targetExt
    );
  }

  function handleSample() {
    if (
      jsonText.trim().length > 0 &&
      jsonText.trim() !== DEFAULT_SAMPLE_JSON.trim()
    ) {
      setConfirmSampleOpen(true);
      return;
    }
    applySampleJson();
  }

  function handleTypeNameChange(nextName: string) {
    setTypeName(nextName);
    const typeErr = validateTypeNameClient(nextName);
    if (typeErr) {
      setInputError(typeErr);
      if (controlDebounceRef.current) clearTimeout(controlDebounceRef.current);
      return;
    }

    if (mode === "json") {
      const jsonCheck = validateJsonClient(jsonText);
      setInputError(jsonCheck.error);
      if (jsonCheck.error) return;
    } else {
      setInputError(null);
    }

    triggerForCurrentSource(lang, nextName, options, 250);
  }

  function handleUrlChange(nextUrl: string) {
    setUrl(nextUrl);
    setInputError(
      validateTypeNameClient(typeName) ?? validateHeadersClient(urlHeaders)
    );
  }

  function handleAddHeader(preset?: "bearer") {
    if (urlHeaders.length >= 10) return;
    const id = `hdr-${++headerIdCounterRef.current}`;
    const entry: UrlHeaderDraft =
      preset === "bearer"
        ? { id, name: "Authorization", value: "Bearer ", masked: true }
        : { id, name: "", value: "", masked: false };
    setUrlHeaders((prev) => [...prev, entry]);
  }

  function handleUpdateHeader(
    id: string,
    patch: Partial<Pick<UrlHeaderDraft, "name" | "value" | "masked">>
  ) {
    setUrlHeaders((prev) =>
      prev.map((h) => (h.id === id ? { ...h, ...patch } : h))
    );
    setInputError(validateTypeNameClient(typeName));
  }

  function handleRemoveHeader(id: string) {
    setUrlHeaders((prev) => prev.filter((h) => h.id !== id));
    setInputError(validateTypeNameClient(typeName));
  }

  function handleUseResponseInJson() {
    if (!urlResponseJson) return;
    let nextText = urlResponseJson;
    try {
      nextText = JSON.stringify(JSON.parse(urlResponseJson), null, 2);
    } catch {
      // Keep raw text if formatting fails
    }
    setMode("json");
    handleJsonChange(nextText);
  }

  function handleUrlSubmit() {
    const typeErr = validateTypeNameClient(typeName);
    if (typeErr) {
      setInputError(typeErr);
      return;
    }

    const headerErr = validateHeadersClient(urlHeaders);
    if (headerErr) {
      setInputError(headerErr);
      return;
    }

    const trimmed = url.trim();
    if (!trimmed) {
      setInputError("Enter a public HTTP or HTTPS URL.");
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setInputError("Invalid URL. Use an http:// or https:// endpoint.");
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      setInputError("Invalid URL. Use an http:// or https:// endpoint.");
      return;
    }

    setInputError(null);
    const targetExt = activeLanguage?.extension ?? extension;
    const safeType = typeName.length > 0 ? typeName : DEFAULT_TYPE_NAME;
    const activeHeaders = serializeHeaders(urlHeaders);

    void runGenerate(
      {
        mode: "url",
        url: trimmed,
        headers: activeHeaders.length > 0 ? activeHeaders : undefined,
        lang,
        typeName: safeType,
        options,
      },
      targetExt
    );
  }

  return (
    <main className="flex min-h-[calc(100dvh-5.5rem)] flex-col overflow-x-hidden lg:grid lg:h-[calc(100dvh-5.5rem)] lg:grid-cols-[268px_minmax(0,1fr)_minmax(0,1fr)] lg:overflow-clip">
      {/* Mobile target language selector (< lg) */}
      <div className="border-b border-border bg-surface px-3 py-2.5 lg:hidden">
        <label htmlFor={mobileSelectId} className="sr-only">
          Target language
        </label>
        <select
          id={mobileSelectId}
          value={lang}
          disabled={languagesLoading || languages.length === 0}
          onChange={(e) => handleSelectLang(e.target.value)}
          className="h-10 w-full rounded border border-border bg-bg px-3 text-sm text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          {languagesLoading ? (
            <option value={lang}>Loading languages…</option>
          ) : (
            <>
              <optgroup label="Popular">
                {mobileGroups.popular.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    className="bg-surface text-fg"
                  >
                    {item.displayName} (.{item.extension})
                  </option>
                ))}
              </optgroup>
              <optgroup label="All">
                {mobileGroups.rest.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    className="bg-surface text-fg"
                  >
                    {item.displayName} (.{item.extension})
                  </option>
                ))}
              </optgroup>
            </>
          )}
        </select>
      </div>

      {/* Left pane (desktop): Language sidebar */}
      <LanguageSidebar
        languages={languages}
        loading={languagesLoading}
        error={languagesError}
        onRetry={() => void applyCatalogAndBootstrap()}
        selectedLangId={lang}
        onSelectLang={handleSelectLang}
        activeLanguage={activeLanguage}
        modifiedOptionsCount={Object.keys(options).length}
        onOpenOptions={() => setOptionsModalOpen(true)}
      />

      {/* Middle pane: JSON / URL Input */}
      <InputPanel
        mode={mode}
        onModeChange={handleModeChange}
        jsonText={jsonText}
        onJsonChange={handleJsonChange}
        url={url}
        onUrlChange={handleUrlChange}
        urlHeaders={urlHeaders}
        onAddHeader={handleAddHeader}
        onUpdateHeader={handleUpdateHeader}
        onRemoveHeader={handleRemoveHeader}
        urlResponseJson={urlResponseJson}
        onUseResponseInJson={handleUseResponseInJson}
        onUrlSubmit={handleUrlSubmit}
        typeName={typeName}
        onTypeNameChange={handleTypeNameChange}
        onFormat={handleFormat}
        onSample={handleSample}
        loading={loading}
        error={inputError}
      />

      {/* Right pane: Generated Code Output */}
      <OutputPanel
        code={code}
        extension={extension}
        typeName={effectiveTypeName}
        loading={loading}
        error={outputError}
        activeLanguage={activeLanguage}
        modifiedOptionsCount={Object.keys(options).length}
        onOpenOptions={() => setOptionsModalOpen(true)}
      />

      <OptionsModal
        open={optionsModalOpen}
        activeLanguage={activeLanguage}
        options={options}
        onOptionChange={handleOptionChange}
        onResetOptions={handleResetOptions}
        onClose={() => setOptionsModalOpen(false)}
      />

      <ModalDialog
        open={confirmSampleOpen}
        title="Load sample JSON?"
        description="This will replace your current JSON editor contents with the built-in sample payload."
        confirmLabel="Load sample"
        cancelLabel="Cancel"
        tone="accent"
        onConfirm={() => {
          setConfirmSampleOpen(false);
          applySampleJson();
        }}
        onClose={() => setConfirmSampleOpen(false)}
      />
    </main>
  );
}
