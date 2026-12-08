"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  BodyMode,
  CollectionFolder,
  Environment,
  EnvironmentVariable,
  GenerateRequest,
  GenerateResponse,
  HttpMethod,
  InputMode,
  KeyValueEntry,
  LanguageInfo,
  LanguagesResponse,
  RemoteRequestPayload,
  RemoteResponseMetadata,
  RequestHistoryItem,
  SavedRequest,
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
import { parseCurlCommand, toCurlCommand } from "@/lib/curl";
import {
  buildVarMap,
  findUnresolvedVars,
  interpolateString,
  parseFormUrlEncoded,
  parseUrlParams,
  serializeFormUrlEncoded,
  syncUrlWithParams,
} from "@/lib/env-vars";
import {
  appendHistory,
  clearAllLocalData,
  clearHistory,
  exportPostmanCollection,
  exportWorkspaceJson,
  importPostmanCollection,
  importWorkspaceJson,
  isPostmanCollectionV21,
  loadCollections,
  loadEnvironments,
  loadHistory,
  saveCollections,
  saveEnvironments,
} from "@/lib/collections";
import { BrandLogo } from "./brand-logo";
import { LanguageSidebar } from "./language-sidebar";
import { InputPanel } from "./input-panel";
import { OutputPanel } from "./output-panel";
import { ModalDialog } from "./modal-dialog";
import { OptionsModal } from "./options-modal";
import { CollectionsDrawer } from "./collections-drawer";
import { EnvModal } from "./env-modal";
import { CurlModal, type CurlPreview } from "./curl-modal";

const DRAFT_STORAGE_KEY = "yoapi.draft";
const MAX_ACTIVE_HEADERS = 10;
const MAX_DRAFT_HEADERS = 20;

export type WorkspaceProps = {
  languageCount?: number;
};

let clientIdCounter = 0;

function makeClientId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  clientIdCounter += 1;
  return `${prefix}-${Date.now()}-${clientIdCounter}`;
}

function isSensitiveHeaderName(name: string): boolean {
  return /^(authorization|x-api-key|api-key|x-auth-token|proxy-authorization)$/i.test(
    name.trim()
  );
}

function validateHeadersClient(rows: KeyValueEntry[]): string | null {
  let activeCount = 0;
  for (const h of rows) {
    if (!h.enabled) continue;
    if (h.value.length > 0 && h.name.trim().length === 0) {
      return "Each enabled header value requires a header name.";
    }
    if (h.name.trim().length > 0) {
      activeCount += 1;
    }
  }
  if (activeCount > MAX_ACTIVE_HEADERS) {
    return `Maximum ${MAX_ACTIVE_HEADERS} active headers allowed per request.`;
  }
  return null;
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

function cloneKeyValueEntries(entries: KeyValueEntry[]): KeyValueEntry[] {
  return entries.map((entry) => ({
    ...entry,
    id: entry.id || makeClientId("kv"),
  }));
}

function downloadJsonFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

function deriveDefaultRequestName(method: HttpMethod, rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return `${method} Request`;
  const withoutQuery = trimmed.split(/[?#]/)[0] ?? trimmed;
  const cleaned = withoutQuery.replace(/^https?:\/\//i, "");
  return `${method} ${cleaned.slice(0, 48)}`;
}

type SaveRequestModalProps = {
  open: boolean;
  collections: CollectionFolder[];
  defaultName: string;
  onSave: (payload: {
    name: string;
    folderId: string | null;
    newFolderName: string;
  }) => void;
  onClose: () => void;
};

function SaveRequestModal(props: SaveRequestModalProps) {
  if (!props.open) return null;
  return <SaveRequestModalContent {...props} />;
}

function SaveRequestModalContent({
  collections,
  defaultName,
  onSave,
  onClose,
}: SaveRequestModalProps) {
  const titleId = useId();
  const nameInputId = useId();
  const folderSelectId = useId();
  const newFolderInputId = useId();
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [requestName, setRequestName] = useState(defaultName);
  const [selectedFolderId, setSelectedFolderId] = useState<string>(
    collections[0]?.id ?? "__new__"
  );
  const [newFolderName, setNewFolderName] = useState(
    collections.length === 0 ? "My Collection" : ""
  );

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const timer = setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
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
  }, [onClose]);

  const isCreatingNew = selectedFolderId === "__new__";
  const canSubmit =
    requestName.trim().length > 0 &&
    (!isCreatingNew || newFolderName.trim().length > 0);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    onSave({
      name: requestName.trim(),
      folderId: isCreatingNew ? null : selectedFolderId,
      newFolderName: newFolderName.trim(),
    });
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
        className="w-full max-w-md rounded border border-border bg-surface shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-full bg-accent"
            />
            <h2 id={titleId} className="text-sm font-medium text-fg">
              Save request
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save request dialog"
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
                htmlFor={nameInputId}
                className="block text-xs font-medium text-fg"
              >
                Request name
              </label>
              <input
                id={nameInputId}
                ref={nameInputRef}
                type="text"
                value={requestName}
                onChange={(e) => setRequestName(e.target.value)}
                placeholder="Get users list"
                className="h-8 w-full rounded border border-border bg-bg px-2.5 text-xs text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={folderSelectId}
                className="block text-xs font-medium text-fg"
              >
                Collection folder
              </label>
              <select
                id={folderSelectId}
                value={selectedFolderId}
                onChange={(e) => setSelectedFolderId(e.target.value)}
                className="h-8 w-full rounded border border-border bg-bg px-2.5 text-xs text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              >
                {collections.map((folder) => (
                  <option
                    key={folder.id}
                    value={folder.id}
                    className="bg-surface text-fg"
                  >
                    {folder.name} ({folder.items.length})
                  </option>
                ))}
                <option value="__new__" className="bg-surface text-accent">
                  + Create new folder
                </option>
              </select>
            </div>

            {isCreatingNew && (
              <div className="space-y-1.5">
                <label
                  htmlFor={newFolderInputId}
                  className="block text-xs font-medium text-fg"
                >
                  New folder name
                </label>
                <input
                  id={newFolderInputId}
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="API Endpoints"
                  className="h-8 w-full rounded border border-border bg-bg px-2.5 text-xs text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                />
              </div>
            )}
          </div>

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
              disabled={!canSubmit}
              className="h-8 rounded bg-accent px-3.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Save request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function Workspace({ languageCount }: WorkspaceProps) {
  const mobileSelectId = useId();
  const envSelectId = useId();

  // Language catalog
  const [languages, setLanguages] = useState<LanguageInfo[]>([]);
  const [languagesLoading, setLanguagesLoading] = useState<boolean>(true);
  const [languagesError, setLanguagesError] = useState<string | null>(null);

  // Codegen & editor state
  const [lang, setLang] = useState<string>(DEFAULT_LANGUAGE_ID);
  const [typeName, setTypeName] = useState<string>(DEFAULT_TYPE_NAME);
  const [mode, setMode] = useState<InputMode>("json");
  const [jsonText, setJsonText] = useState<string>(DEFAULT_SAMPLE_JSON);
  const [options, setOptions] = useState<Record<string, boolean | string>>({});

  // REST client state
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [url, setUrl] = useState<string>("");
  const [params, setParams] = useState<KeyValueEntry[]>([]);
  const [headers, setHeaders] = useState<KeyValueEntry[]>([]);
  const [bodyMode, setBodyMode] = useState<BodyMode>("none");
  const [bodyText, setBodyText] = useState<string>("");
  const [formParams, setFormParams] = useState<KeyValueEntry[]>([]);
  const [response, setResponse] = useState<RemoteResponseMetadata | null>(null);
  const [baselineJson, setBaselineJson] = useState<string | null>(null);

  // Collections, history & environments
  const [collections, setCollections] = useState<CollectionFolder[]>([]);
  const [history, setHistory] = useState<RequestHistoryItem[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [activeEnvId, setActiveEnvId] = useState<string | null>(null);

  // Modals & drawers
  const [confirmSampleOpen, setConfirmSampleOpen] = useState<boolean>(false);
  const [optionsModalOpen, setOptionsModalOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [envModalOpen, setEnvModalOpen] = useState<boolean>(false);
  const [curlModalOpen, setCurlModalOpen] = useState<boolean>(false);
  const [saveModalOpen, setSaveModalOpen] = useState<boolean>(false);

  // Output & request state
  const [code, setCode] = useState<string>("");
  const [extension, setExtension] = useState<string>("dart");
  const [loading, setLoading] = useState<boolean>(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [outputError, setOutputError] = useState<string | null>(null);

  // Last valid JSON for quick regeneration
  const lastValidJsonRef = useRef<string>(DEFAULT_SAMPLE_JSON);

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

  const activeEnv = useMemo(
    () => environments.find((env) => env.id === activeEnvId) ?? null,
    [environments, activeEnvId]
  );

  const varMap = useMemo(
    () => buildVarMap(activeEnv?.variables ?? []),
    [activeEnv]
  );

  const unresolvedVars = useMemo(() => {
    const inputs: string[] = [url];
    for (const p of params) {
      if (p.enabled) {
        inputs.push(p.name, p.value);
      }
    }
    for (const h of headers) {
      if (h.enabled) {
        inputs.push(h.name, h.value);
      }
    }
    if (bodyMode !== "none" && method !== "GET" && method !== "HEAD") {
      if (bodyMode === "form") {
        for (const f of formParams) {
          if (f.enabled) {
            inputs.push(f.name, f.value);
          }
        }
      } else {
        inputs.push(bodyText);
      }
    }
    return findUnresolvedVars(inputs, varMap);
  }, [url, params, headers, bodyMode, method, bodyText, formParams, varMap]);

  const totalSavedRequests = useMemo(
    () => collections.reduce((sum, folder) => sum + folder.items.length, 0),
    [collections]
  );
  const workspaceBadgeCount = totalSavedRequests + history.length;
  const displayLanguageCount = languageCount ?? (languages.length || 27);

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

  const runRemoteRequest = useCallback(
    async (
      payload: RemoteRequestPayload,
      targetExtension: string,
      rawSnapshot: {
        method: HttpMethod;
        url: string;
        params: KeyValueEntry[];
        headers: KeyValueEntry[];
        bodyMode: BodyMode;
        bodyText: string;
        formParams?: KeyValueEntry[];
      }
    ) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const reqId = ++requestSeqRef.current;

      setLoading(true);
      setOutputError(null);

      try {
        const res = await fetch("/api/request", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const data = (await res.json().catch(() => null)) as
          | RemoteResponseMetadata
          | { error: string }
          | null;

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

        setResponse(data);

        const nextHistory = appendHistory({
          id: makeClientId("hist"),
          timestamp: Date.now(),
          method: rawSnapshot.method,
          url: rawSnapshot.url,
          status: data.status,
          durationMs: data.durationMs,
          sizeBytes: data.sizeBytes,
          params: cloneKeyValueEntries(rawSnapshot.params),
          headers: cloneKeyValueEntries(rawSnapshot.headers),
          bodyMode: rawSnapshot.bodyMode,
          bodyText: rawSnapshot.bodyText,
          ...(rawSnapshot.formParams
            ? { formParams: cloneKeyValueEntries(rawSnapshot.formParams) }
            : {}),
        });
        setHistory(nextHistory);

        if (data.isJson && typeof data.code === "string") {
          setCode(data.code);
          setExtension(data.extension || targetExtension);
          setOutputError(null);
        } else if (data.isJson && data.generationError) {
          setCode("");
          setOutputError(data.generationError);
        } else {
          setCode("");
          setOutputError(null);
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

  // Hydrate collections, history, environments, catalog, and draft on client mount
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setCollections(loadCollections());
      setHistory(loadHistory());
      const envState = loadEnvironments();
      setEnvironments(envState.environments);
      setActiveEnvId(envState.activeEnvId);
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
    } else if (response?.isJson && response.bodyText.trim().length > 0) {
      payload = {
        mode: "json",
        json: response.bodyText,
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
        validateTypeNameClient(typeName) ?? validateHeadersClient(headers)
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
      setInputError(validateHeadersClient(headers));
    }

    triggerForCurrentSource(lang, nextName, options, 250);
  }

  // 2-way URL <-> Params sync
  function handleUrlChange(nextUrl: string) {
    setUrl(nextUrl);
    const parsed = parseUrlParams(nextUrl);
    setParams((prev) => {
      const prevEnabled = prev.filter((p) => p.enabled);
      const prevDisabled = prev.filter((p) => !p.enabled);
      const nextEnabled: KeyValueEntry[] = parsed.map((entry, idx) => ({
        ...entry,
        id: prevEnabled[idx]?.id ?? makeClientId("param"),
      }));
      return [...nextEnabled, ...prevDisabled];
    });
    setInputError(
      validateTypeNameClient(typeName) ?? validateHeadersClient(headers)
    );
  }

  function handleAddParam() {
    setParams((prev) => [
      ...prev,
      { id: makeClientId("param"), name: "", value: "", enabled: true },
    ]);
  }

  function handleUpdateParam(
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled">>
  ) {
    const nextParams = params.map((p) =>
      p.id === id ? { ...p, ...patch } : p
    );
    setParams(nextParams);
    setUrl(syncUrlWithParams(url, nextParams));
  }

  function handleRemoveParam(id: string) {
    const nextParams = params.filter((p) => p.id !== id);
    setParams(nextParams);
    setUrl(syncUrlWithParams(url, nextParams));
  }

  // Body Form (x-www-form-urlencoded) CRUD
  function handleAddFormParam() {
    setFormParams((prev) => [
      ...prev,
      { id: makeClientId("form"), name: "", value: "", enabled: true },
    ]);
  }

  function handleUpdateFormParam(
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled">>
  ) {
    setFormParams((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...patch } : f))
    );
  }

  function handleRemoveFormParam(id: string) {
    setFormParams((prev) => prev.filter((f) => f.id !== id));
  }

  function handleReplaceFormParams(entries: KeyValueEntry[]) {
    setFormParams(
      entries.map((entry) => ({
        ...entry,
        id: makeClientId("form"),
      }))
    );
  }

  // Headers CRUD
  function handleAddHeader(preset?: "bearer" | "basic" | "apikey") {
    if (headers.length >= MAX_DRAFT_HEADERS) return;
    const id = makeClientId("hdr");
    let entry: KeyValueEntry;
    switch (preset) {
      case "bearer":
        entry = {
          id,
          name: "Authorization",
          value: "Bearer ",
          enabled: true,
          masked: true,
        };
        break;
      case "basic":
        entry = {
          id,
          name: "Authorization",
          value: "Basic ",
          enabled: true,
          masked: true,
        };
        break;
      case "apikey":
        entry = {
          id,
          name: "X-API-Key",
          value: "",
          enabled: true,
          masked: true,
        };
        break;
      default:
        entry = { id, name: "", value: "", enabled: true, masked: false };
    }
    setHeaders((prev) => [...prev, entry]);
  }

  function handleUpdateHeader(
    id: string,
    patch: Partial<Pick<KeyValueEntry, "name" | "value" | "enabled" | "masked">>
  ) {
    const nextHeaders = headers.map((h) =>
      h.id === id ? { ...h, ...patch } : h
    );
    setHeaders(nextHeaders);
    setInputError(
      validateTypeNameClient(typeName) ?? validateHeadersClient(nextHeaders)
    );
  }

  function handleRemoveHeader(id: string) {
    const nextHeaders = headers.filter((h) => h.id !== id);
    setHeaders(nextHeaders);
    setInputError(
      validateTypeNameClient(typeName) ?? validateHeadersClient(nextHeaders)
    );
  }

  function handleUseResponseInJson() {
    if (!response || !response.isJson) return;
    let nextText = response.bodyText;
    try {
      nextText = JSON.stringify(JSON.parse(response.bodyText), null, 2);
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

    const headerErr = validateHeadersClient(headers);
    if (headerErr) {
      setInputError(headerErr);
      return;
    }

    const rawUrl = url.trim();
    if (!rawUrl) {
      setInputError("Enter a public HTTP or HTTPS URL.");
      return;
    }

    const resolvedParams = params.map((p) =>
      p.enabled
        ? {
            ...p,
            name: interpolateString(p.name, varMap),
            value: interpolateString(p.value, varMap),
          }
        : p
    );

    const interpolatedUrlBase = interpolateString(rawUrl, varMap);
    const resolvedUrl =
      params.length > 0
        ? syncUrlWithParams(interpolatedUrlBase, resolvedParams)
        : interpolatedUrlBase;

    const unresolvedInUrl = findUnresolvedVars([rawUrl], varMap);
    if (unresolvedInUrl.length > 0) {
      setInputError(
        `Unresolved variable(s) in URL: ${unresolvedInUrl
          .map((v) => `{{${v}}}`)
          .join(", ")}.`
      );
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(resolvedUrl);
    } catch {
      setInputError("Invalid URL. Use an http:// or https:// endpoint.");
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      setInputError("Invalid URL. Use an http:// or https:// endpoint.");
      return;
    }

    const resolvedHeaders: UrlHeaderEntry[] = headers
      .filter((h) => h.enabled && h.name.trim().length > 0)
      .map((h) => ({
        name: interpolateString(h.name.trim(), varMap),
        value: interpolateString(h.value, varMap),
      }));

    const canHaveBody =
      bodyMode !== "none" && method !== "GET" && method !== "HEAD";
    let resolvedBody: string | undefined;

    if (canHaveBody) {
      if (bodyMode === "form") {
        resolvedBody = serializeFormUrlEncoded(formParams, varMap);
      } else {
        const interpolatedBody = interpolateString(bodyText, varMap);
        if (bodyMode === "json" && interpolatedBody.trim().length > 0) {
          try {
            JSON.parse(interpolatedBody);
          } catch (err) {
            const msg = err instanceof Error ? err.message : "Syntax error";
            setInputError(`Invalid request JSON body: ${msg}`);
            return;
          }
        }
        resolvedBody = interpolatedBody;
      }

      const hasContentType = resolvedHeaders.some(
        (h) => h.name.toLowerCase() === "content-type"
      );
      if (!hasContentType) {
        if (bodyMode === "json") {
          resolvedHeaders.push({
            name: "Content-Type",
            value: "application/json",
          });
        } else if (bodyMode === "form") {
          resolvedHeaders.push({
            name: "Content-Type",
            value: "application/x-www-form-urlencoded",
          });
        }
      }
    }

    if (resolvedHeaders.length > MAX_ACTIVE_HEADERS) {
      setInputError(
        `Maximum ${MAX_ACTIVE_HEADERS} active headers allowed (including auto Content-Type).`
      );
      return;
    }

    setInputError(null);
    const targetExt = activeLanguage?.extension ?? extension;
    const safeType = typeName.length > 0 ? typeName : DEFAULT_TYPE_NAME;
    const serializedFormSnapshot =
      bodyMode === "form" ? serializeFormUrlEncoded(formParams) : bodyText;

    void runRemoteRequest(
      {
        method,
        url: resolvedUrl,
        headers: resolvedHeaders.length > 0 ? resolvedHeaders : undefined,
        body: resolvedBody,
        lang,
        typeName: safeType,
        options,
      },
      targetExt,
      {
        method,
        url: rawUrl,
        params,
        headers,
        bodyMode,
        bodyText: serializedFormSnapshot,
        ...(bodyMode === "form" ? { formParams } : {}),
      }
    );
  }

  // cURL Import / Export & Smart Paste
  const handleParseCurlPreview = useCallback(
    (
      raw: string
    ): { ok: true; preview: CurlPreview } | { ok: false; error: string } => {
      try {
        const parsed = parseCurlCommand(raw);
        return {
          ok: true,
          preview: {
            method: parsed.method,
            url: parsed.url,
            headersCount: parsed.headers.length,
            hasBody: parsed.bodyMode !== "none" && parsed.bodyText.length > 0,
            bodyMode: parsed.bodyMode,
          },
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Invalid cURL command.",
        };
      }
    },
    []
  );

  function handlePasteCurl(raw: string) {
    try {
      const parsed = parseCurlCommand(raw);
      const parsedParams = parseUrlParams(parsed.url).map((entry) => ({
        ...entry,
        id: makeClientId("param"),
      }));
      const parsedHeaders: KeyValueEntry[] = parsed.headers.map((h) => ({
        id: makeClientId("hdr"),
        name: h.name,
        value: h.value,
        enabled: true,
        masked: isSensitiveHeaderName(h.name),
      }));

      setMode("url");
      setMethod(parsed.method);
      setUrl(parsed.url);
      setParams(parsedParams);
      setHeaders(parsedHeaders);
      setBodyMode(parsed.bodyMode);
      if (parsed.bodyMode === "form") {
        setFormParams(
          parseFormUrlEncoded(parsed.bodyText).map((entry) => ({
            ...entry,
            id: makeClientId("form"),
          }))
        );
        setBodyText("");
      } else {
        setBodyText(parsed.bodyText);
        setFormParams([]);
      }
      setResponse(null);
      setBaselineJson(null);
      setInputError(null);
      setOutputError(null);
    } catch (err) {
      setInputError(
        err instanceof Error ? err.message : "Failed to parse cURL command."
      );
    }
  }

  function handleCopyCurl(): boolean {
    if (!url.trim()) return false;
    const command = toCurlCommand({
      method,
      url: url.trim(),
      headers,
      bodyMode,
      bodyText:
        bodyMode === "form" ? serializeFormUrlEncoded(formParams) : bodyText,
    });

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.clipboard?.writeText === "function"
    ) {
      try {
        void navigator.clipboard.writeText(command).catch(() => {});
        return true;
      } catch {
        return false;
      }
    }

    if (typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = command;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand("copy");
        textarea.remove();
        return ok;
      } catch {
        return false;
      }
    }

    return false;
  }

  // Collections & History handlers
  function handleCreateFolder(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const next: CollectionFolder[] = [
      ...collections,
      {
        id: makeClientId("col"),
        name: trimmed,
        createdAt: Date.now(),
        items: [],
      },
    ];
    setCollections(next);
    saveCollections(next);
  }

  function handleDeleteFolder(folderId: string) {
    const next = collections.filter((folder) => folder.id !== folderId);
    setCollections(next);
    saveCollections(next);
  }

  function handleDeleteRequest(folderId: string, requestId: string) {
    const next = collections.map((folder) =>
      folder.id === folderId
        ? {
            ...folder,
            items: folder.items.filter((item) => item.id !== requestId),
          }
        : folder
    );
    setCollections(next);
    saveCollections(next);
  }

  function handleLoadRequest(req: SavedRequest) {
    setMode("url");
    setMethod(req.method);
    setUrl(req.url);
    setParams(
      req.params.length > 0
        ? cloneKeyValueEntries(req.params)
        : parseUrlParams(req.url).map((entry) => ({
            ...entry,
            id: makeClientId("param"),
          }))
    );
    setHeaders(cloneKeyValueEntries(req.headers));
    setBodyMode(req.bodyMode);
    if (req.bodyMode === "form") {
      const rows =
        req.formParams && req.formParams.length > 0
          ? cloneKeyValueEntries(req.formParams)
          : parseFormUrlEncoded(req.bodyText).map((entry) => ({
              ...entry,
              id: makeClientId("form"),
            }));
      setFormParams(rows);
      setBodyText("");
    } else {
      setBodyText(req.bodyText);
      setFormParams([]);
    }

    const matchedLang = languages.find((l) => l.id === req.targetLang);
    if (matchedLang) {
      setLang(matchedLang.id);
      setExtension(matchedLang.extension);
    }
    if (req.typeName) {
      setTypeName(req.typeName);
    }
    setOptions({ ...req.options });
    setResponse(null);
    setBaselineJson(null);
    setCode("");
    setInputError(null);
    setOutputError(null);
  }

  function handleLoadHistoryItem(item: RequestHistoryItem) {
    setMode("url");
    setMethod(item.method);
    setUrl(item.url);
    setParams(
      item.params.length > 0
        ? cloneKeyValueEntries(item.params)
        : parseUrlParams(item.url).map((entry) => ({
            ...entry,
            id: makeClientId("param"),
          }))
    );
    setHeaders(cloneKeyValueEntries(item.headers));
    setBodyMode(item.bodyMode);
    if (item.bodyMode === "form") {
      const rows =
        item.formParams && item.formParams.length > 0
          ? cloneKeyValueEntries(item.formParams)
          : parseFormUrlEncoded(item.bodyText).map((entry) => ({
              ...entry,
              id: makeClientId("form"),
            }));
      setFormParams(rows);
      setBodyText("");
    } else {
      setBodyText(item.bodyText);
      setFormParams([]);
    }
    setResponse(null);
    setBaselineJson(null);
    setCode("");
    setInputError(null);
    setOutputError(null);
  }

  function handleClearHistory() {
    clearHistory();
    setHistory([]);
  }

  function handleExportWorkspace() {
    const content = exportWorkspaceJson({
      collections,
      environments,
      activeEnvId,
    });
    downloadJsonFile("yoapi-workspace.json", content);
  }

  function handleExportPostman(folder: CollectionFolder) {
    const content = exportPostmanCollection(folder);
    const slug =
      folder.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "collection";
    downloadJsonFile(`${slug}.postman_collection.json`, content);
  }

  function handleImportFile(
    rawJson: string
  ): { ok: true; message: string } | { ok: false; error: string } {
    try {
      const parsed: unknown = JSON.parse(rawJson);

      if (isPostmanCollectionV21(parsed)) {
        const importedFolders = importPostmanCollection(rawJson);
        const nextCollections = [...collections, ...importedFolders];
        setCollections(nextCollections);
        saveCollections(nextCollections);
        const requestCount = importedFolders.reduce(
          (sum, f) => sum + f.items.length,
          0
        );
        return {
          ok: true,
          message: `Imported ${requestCount} request(s) across ${importedFolders.length} Postman folder(s).`,
        };
      }

      const imported = importWorkspaceJson(rawJson);
      const nextCollections = [...collections, ...imported.collections];
      const existingEnvIds = new Set(environments.map((e) => e.id));
      const mergedEnvironments = [
        ...environments,
        ...imported.environments.filter((e) => !existingEnvIds.has(e.id)),
      ];
      const nextActiveEnvId =
        activeEnvId ??
        imported.activeEnvId ??
        (mergedEnvironments.length > 0 ? activeEnvId : null);

      setCollections(nextCollections);
      saveCollections(nextCollections);
      setEnvironments(mergedEnvironments);
      setActiveEnvId(nextActiveEnvId);
      saveEnvironments({
        activeEnvId: nextActiveEnvId,
        environments: mergedEnvironments,
      });

      return {
        ok: true,
        message: `Imported ${imported.collections.length} folder(s) and ${imported.environments.length} environment(s).`,
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to import JSON file.",
      };
    }
  }

  function handleSaveRequestToCollection(payload: {
    name: string;
    folderId: string | null;
    newFolderName: string;
  }) {
    const savedItem: SavedRequest = {
      id: makeClientId("req"),
      name: payload.name,
      method,
      url: url.trim(),
      params: cloneKeyValueEntries(params),
      headers: cloneKeyValueEntries(headers),
      bodyMode,
      bodyText:
        bodyMode === "form" ? serializeFormUrlEncoded(formParams) : bodyText,
      ...(bodyMode === "form"
        ? { formParams: cloneKeyValueEntries(formParams) }
        : {}),
      targetLang: lang,
      typeName: effectiveTypeName,
      options: { ...options },
      updatedAt: Date.now(),
    };

    let nextCollections: CollectionFolder[];
    if (payload.folderId) {
      nextCollections = collections.map((folder) =>
        folder.id === payload.folderId
          ? { ...folder, items: [savedItem, ...folder.items] }
          : folder
      );
    } else {
      const newFolder: CollectionFolder = {
        id: makeClientId("col"),
        name: payload.newFolderName || "My Collection",
        createdAt: Date.now(),
        items: [savedItem],
      };
      nextCollections = [...collections, newFolder];
    }

    setCollections(nextCollections);
    saveCollections(nextCollections);
    setSaveModalOpen(false);
  }

  // Environment CRUD handlers
  function handleSelectEnv(id: string | null) {
    setActiveEnvId(id);
    saveEnvironments({ activeEnvId: id, environments });
  }

  function handleCreateEnv(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newEnv: Environment = {
      id: makeClientId("env"),
      name: trimmed,
      variables: [],
    };
    const nextEnvs = [...environments, newEnv];
    setEnvironments(nextEnvs);
    setActiveEnvId(newEnv.id);
    saveEnvironments({ activeEnvId: newEnv.id, environments: nextEnvs });
  }

  function handleRenameEnv(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const nextEnvs = environments.map((env) =>
      env.id === id ? { ...env, name: trimmed } : env
    );
    setEnvironments(nextEnvs);
    saveEnvironments({ activeEnvId, environments: nextEnvs });
  }

  function handleDeleteEnv(id: string) {
    const nextEnvs = environments.filter((env) => env.id !== id);
    const nextActiveId = activeEnvId === id ? null : activeEnvId;
    setEnvironments(nextEnvs);
    setActiveEnvId(nextActiveId);
    saveEnvironments({ activeEnvId: nextActiveId, environments: nextEnvs });
  }

  function handleSaveVariables(envId: string, variables: EnvironmentVariable[]) {
    const nextEnvs = environments.map((env) =>
      env.id === envId ? { ...env, variables } : env
    );
    setEnvironments(nextEnvs);
    saveEnvironments({ activeEnvId, environments: nextEnvs });
  }

  function handleClearLocalData() {
    clearAllLocalData();
    setCollections([]);
    setHistory([]);
    setEnvironments([]);
    setActiveEnvId(null);
  }

  // Baseline response diff handlers
  function handlePinBaseline() {
    if (response?.isJson) {
      setBaselineJson(response.bodyText);
    }
  }

  function handleClearBaseline() {
    setBaselineJson(null);
  }

  return (
    <div className="min-h-dvh bg-bg text-fg lg:h-dvh lg:overflow-clip">
      <header className="relative flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)] sm:px-4">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <BrandLogo />
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={`Collections and history (${workspaceBadgeCount})`}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded border border-border bg-bg/60 px-2 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:border-muted/60 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:px-2.5"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3.5 text-muted"
            >
              <path
                d="M2 4.5C2 3.95 2.45 3.5 3 3.5H6.2L7.5 5H13C13.55 5 14 5.45 14 6V12C14 12.55 13.55 13 13 13H3C2.45 13 2 12.55 2 12V4.5Z"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden md:inline">Collections</span>
            <span className="rounded-sm bg-surface-2 px-1 py-0.5 font-mono text-[10px] leading-none tabular-nums text-muted">
              {workspaceBadgeCount}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 text-xs sm:gap-2">
          <div className="flex items-center">
            <label htmlFor={envSelectId} className="sr-only">
              Active environment
            </label>
            <select
              id={envSelectId}
              value={activeEnvId ?? ""}
              onChange={(e) => handleSelectEnv(e.target.value || null)}
              aria-label="Active environment"
              className="h-7 max-w-[82px] rounded-l border border-r-0 border-border bg-bg px-1.5 text-xs text-fg transition-[border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:max-w-[136px] sm:px-2"
            >
              <option value="" className="bg-surface text-muted">
                No env
              </option>
              {environments.map((env) => (
                <option
                  key={env.id}
                  value={env.id}
                  className="bg-surface text-fg"
                >
                  {env.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setEnvModalOpen(true)}
              className="inline-flex h-7 items-center gap-1 rounded-r border border-border bg-surface-2/60 px-2 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              <span>Env</span>
              {activeEnv && (
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 rounded-full bg-accent"
                />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCurlModalOpen(true)}
            aria-label="Import cURL"
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded border border-border bg-transparent px-2 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 sm:px-2.5"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3.5 text-muted"
            >
              <path
                d="M5.5 4.5L2.5 8L5.5 11.5M10.5 4.5L13.5 8L10.5 11.5M8.8 3.5L7.2 12.5"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden md:inline">Import cURL</span>
          </button>

          <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded border border-border bg-surface-2/80 px-2 font-mono text-[11px] tabular-nums text-fg/90">
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-accent"
            />
            <span>{displayLanguageCount}</span>
            <span className="hidden sm:inline">languages</span>
          </span>
        </div>
      </header>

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

        {/* Middle pane: JSON / REST Client Input */}
        <InputPanel
          mode={mode}
          onModeChange={handleModeChange}
          jsonText={jsonText}
          onJsonChange={handleJsonChange}
          method={method}
          onMethodChange={setMethod}
          url={url}
          onUrlChange={handleUrlChange}
          params={params}
          onAddParam={handleAddParam}
          onUpdateParam={handleUpdateParam}
          onRemoveParam={handleRemoveParam}
          headers={headers}
          onAddHeader={handleAddHeader}
          onUpdateHeader={handleUpdateHeader}
          onRemoveHeader={handleRemoveHeader}
          bodyMode={bodyMode}
          onBodyModeChange={setBodyMode}
          bodyText={bodyText}
          onBodyTextChange={setBodyText}
          formParams={formParams}
          onAddFormParam={handleAddFormParam}
          onUpdateFormParam={handleUpdateFormParam}
          onRemoveFormParam={handleRemoveFormParam}
          onReplaceFormParams={handleReplaceFormParams}
          unresolvedVars={unresolvedVars}
          onOpenEnvModal={() => setEnvModalOpen(true)}
          onOpenCurlModal={() => setCurlModalOpen(true)}
          onPasteCurl={handlePasteCurl}
          onCopyCurl={handleCopyCurl}
          onOpenSaveModal={() => setSaveModalOpen(true)}
          response={response}
          baselineJson={baselineJson}
          onPinBaseline={handlePinBaseline}
          onClearBaseline={handleClearBaseline}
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
          emptyMessage={
            mode === "url" && response && !response.isJson
              ? "Response is not JSON — inspect status, headers, and raw body in the Response panel."
              : undefined
          }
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

        <CollectionsDrawer
          open={drawerOpen}
          collections={collections}
          history={history}
          onClose={() => setDrawerOpen(false)}
          onLoadRequest={handleLoadRequest}
          onLoadHistoryItem={handleLoadHistoryItem}
          onCreateFolder={handleCreateFolder}
          onDeleteFolder={handleDeleteFolder}
          onDeleteRequest={handleDeleteRequest}
          onClearHistory={handleClearHistory}
          onExportWorkspace={handleExportWorkspace}
          onExportPostman={handleExportPostman}
          onImportFile={handleImportFile}
        />

        <EnvModal
          open={envModalOpen}
          environments={environments}
          activeEnvId={activeEnvId}
          onSelectEnv={handleSelectEnv}
          onCreateEnv={handleCreateEnv}
          onRenameEnv={handleRenameEnv}
          onDeleteEnv={handleDeleteEnv}
          onSaveVariables={handleSaveVariables}
          onClearLocalData={handleClearLocalData}
          onClose={() => setEnvModalOpen(false)}
        />

        <CurlModal
          open={curlModalOpen}
          onClose={() => setCurlModalOpen(false)}
          onParsePreview={handleParseCurlPreview}
          onImport={handlePasteCurl}
        />

        <SaveRequestModal
          open={saveModalOpen}
          collections={collections}
          defaultName={deriveDefaultRequestName(method, url)}
          onSave={handleSaveRequestToCollection}
          onClose={() => setSaveModalOpen(false)}
        />
      </main>

      <footer className="flex h-8 shrink-0 items-center justify-between gap-2 border-t border-border bg-surface px-3 text-xs text-muted sm:px-4">
        <span>
          Built by <span className="font-medium text-fg">YoDev</span>
        </span>
        <span className="font-mono text-xs text-muted">
          REST · cURL · 27 targets
        </span>
      </footer>
    </div>
  );
}
