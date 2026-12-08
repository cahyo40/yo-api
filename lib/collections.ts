import { parseFormUrlEncoded, parseUrlParams, serializeFormUrlEncoded, syncUrlWithParams } from "./env-vars.ts";
import { DEFAULT_LANGUAGE_ID, DEFAULT_TYPE_NAME } from "./languages.ts";
import type {
  BodyMode,
  CollectionFolder,
  Environment,
  EnvironmentVariable,
  HttpMethod,
  KeyValueEntry,
  RequestHistoryItem,
  SavedRequest,
} from "./types.ts";

export const COLLECTIONS_STORAGE_KEY = "yoapi:v1:collections";
export const HISTORY_STORAGE_KEY = "yoapi:v1:history";
export const ENVIRONMENTS_STORAGE_KEY = "yoapi:v1:environments";
export const MAX_HISTORY_ITEMS = 50;

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type EnvironmentState = {
  activeEnvId: string | null;
  environments: Environment[];
};

export type WorkspacePayload = {
  version: number;
  exportedAt: string;
  collections: CollectionFolder[];
  activeEnvId: string | null;
  environments: Environment[];
};

const VALID_METHODS = new Set<HttpMethod>([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

const VALID_BODY_MODES = new Set<BodyMode>(["none", "json", "form", "raw"]);

let idCounter = 0;

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

function resolveStorage(storage?: StorageLike): StorageLike | null {
  if (storage) {
    return storage;
  }
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeMethod(raw: unknown): HttpMethod {
  if (typeof raw === "string") {
    const upper = raw.trim().toUpperCase() as HttpMethod;
    if (VALID_METHODS.has(upper)) {
      return upper;
    }
  }
  return "GET";
}

function normalizeBodyMode(raw: unknown): BodyMode {
  if (typeof raw === "string" && VALID_BODY_MODES.has(raw as BodyMode)) {
    return raw as BodyMode;
  }
  return "none";
}

function normalizeKeyValueEntries(raw: unknown, prefix: string): KeyValueEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: KeyValueEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    entries.push({
      id: typeof item.id === "string" && item.id ? item.id : makeId(prefix),
      name: typeof item.name === "string" ? item.name : "",
      value: typeof item.value === "string" ? item.value : "",
      enabled: typeof item.enabled === "boolean" ? item.enabled : true,
      ...(typeof item.masked === "boolean" ? { masked: item.masked } : {}),
    });
  }
  return entries;
}

function normalizeOptions(raw: unknown): Record<string, boolean | string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, boolean | string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val === "boolean" || typeof val === "string") {
      out[key] = val;
    }
  }
  return out;
}

function normalizeSavedRequest(raw: unknown): SavedRequest | null {
  if (!isRecord(raw)) return null;
  const url = typeof raw.url === "string" ? raw.url : "";
  const bodyMode = normalizeBodyMode(raw.bodyMode);
  const bodyText = typeof raw.bodyText === "string" ? raw.bodyText : "";
  const formParams = Array.isArray(raw.formParams)
    ? normalizeKeyValueEntries(raw.formParams, "form")
    : bodyMode === "form" && bodyText
      ? parseFormUrlEncoded(bodyText)
      : undefined;

  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId("req"),
    name: typeof raw.name === "string" && raw.name ? raw.name : url || "Untitled Request",
    method: normalizeMethod(raw.method),
    url,
    params: normalizeKeyValueEntries(raw.params, "param"),
    headers: normalizeKeyValueEntries(raw.headers, "hdr"),
    bodyMode,
    bodyText,
    ...(formParams ? { formParams } : {}),
    targetLang:
      typeof raw.targetLang === "string" && raw.targetLang
        ? raw.targetLang
        : DEFAULT_LANGUAGE_ID,
    typeName:
      typeof raw.typeName === "string" && raw.typeName
        ? raw.typeName
        : DEFAULT_TYPE_NAME,
    options: normalizeOptions(raw.options),
    updatedAt: typeof raw.updatedAt === "number" ? raw.updatedAt : Date.now(),
  };
}

function normalizeCollectionFolder(raw: unknown): CollectionFolder | null {
  if (!isRecord(raw)) return null;
  const items: SavedRequest[] = [];
  if (Array.isArray(raw.items)) {
    for (const item of raw.items) {
      const normalized = normalizeSavedRequest(item);
      if (normalized) items.push(normalized);
    }
  }
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId("col"),
    name: typeof raw.name === "string" && raw.name ? raw.name : "Untitled Folder",
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
    items,
  };
}

function normalizeHistoryItem(raw: unknown): RequestHistoryItem | null {
  if (!isRecord(raw)) return null;
  const bodyMode = normalizeBodyMode(raw.bodyMode);
  const bodyText = typeof raw.bodyText === "string" ? raw.bodyText : "";
  const formParams = Array.isArray(raw.formParams)
    ? normalizeKeyValueEntries(raw.formParams, "form")
    : bodyMode === "form" && bodyText
      ? parseFormUrlEncoded(bodyText)
      : undefined;

  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId("hist"),
    timestamp: typeof raw.timestamp === "number" ? raw.timestamp : Date.now(),
    method: normalizeMethod(raw.method),
    url: typeof raw.url === "string" ? raw.url : "",
    status: typeof raw.status === "number" ? raw.status : 0,
    durationMs: typeof raw.durationMs === "number" ? raw.durationMs : 0,
    sizeBytes: typeof raw.sizeBytes === "number" ? raw.sizeBytes : 0,
    params: normalizeKeyValueEntries(raw.params, "param"),
    headers: normalizeKeyValueEntries(raw.headers, "hdr"),
    bodyMode,
    bodyText,
    ...(formParams ? { formParams } : {}),
  };
}

function normalizeEnvironmentVariable(raw: unknown): EnvironmentVariable | null {
  if (!isRecord(raw)) return null;
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId("var"),
    key: typeof raw.key === "string" ? raw.key : "",
    value: typeof raw.value === "string" ? raw.value : "",
    ...(typeof raw.secret === "boolean" ? { secret: raw.secret } : {}),
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
  };
}

function normalizeEnvironment(raw: unknown): Environment | null {
  if (!isRecord(raw)) return null;
  const variables: EnvironmentVariable[] = [];
  if (Array.isArray(raw.variables)) {
    for (const v of raw.variables) {
      const norm = normalizeEnvironmentVariable(v);
      if (norm) variables.push(norm);
    }
  }
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : makeId("env"),
    name: typeof raw.name === "string" && raw.name ? raw.name : "Environment",
    variables,
  };
}

function safeReadJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function safeWriteJson(storage: StorageLike | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or security errors
  }
}

export function loadCollections(storage?: StorageLike): CollectionFolder[] {
  const store = resolveStorage(storage);
  const parsed = safeReadJson(store, COLLECTIONS_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [];
  const folders: CollectionFolder[] = [];
  for (const item of parsed) {
    const folder = normalizeCollectionFolder(item);
    if (folder) folders.push(folder);
  }
  return folders;
}

export function saveCollections(folders: CollectionFolder[], storage?: StorageLike): void {
  const store = resolveStorage(storage);
  safeWriteJson(store, COLLECTIONS_STORAGE_KEY, folders);
}

export function loadHistory(storage?: StorageLike): RequestHistoryItem[] {
  const store = resolveStorage(storage);
  const parsed = safeReadJson(store, HISTORY_STORAGE_KEY);
  if (!Array.isArray(parsed)) return [];
  const items: RequestHistoryItem[] = [];
  for (const item of parsed) {
    const norm = normalizeHistoryItem(item);
    if (norm) items.push(norm);
  }
  return items.slice(0, MAX_HISTORY_ITEMS);
}

export function appendHistory(
  item: RequestHistoryItem,
  storage?: StorageLike
): RequestHistoryItem[] {
  const store = resolveStorage(storage);
  const existing = loadHistory(store ?? undefined);
  const next = [item, ...existing.filter((entry) => entry.id !== item.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  safeWriteJson(store, HISTORY_STORAGE_KEY, next);
  return next;
}

export function clearHistory(storage?: StorageLike): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadEnvironments(storage?: StorageLike): EnvironmentState {
  const store = resolveStorage(storage);
  const parsed = safeReadJson(store, ENVIRONMENTS_STORAGE_KEY);
  if (!isRecord(parsed)) {
    return { activeEnvId: null, environments: [] };
  }
  const environments: Environment[] = [];
  if (Array.isArray(parsed.environments)) {
    for (const env of parsed.environments) {
      const norm = normalizeEnvironment(env);
      if (norm) environments.push(norm);
    }
  }
  const rawActiveId = typeof parsed.activeEnvId === "string" ? parsed.activeEnvId : null;
  const activeEnvId =
    rawActiveId && environments.some((e) => e.id === rawActiveId) ? rawActiveId : null;
  return { activeEnvId, environments };
}

export function saveEnvironments(state: EnvironmentState, storage?: StorageLike): void {
  const store = resolveStorage(storage);
  safeWriteJson(store, ENVIRONMENTS_STORAGE_KEY, state);
}

export function clearAllLocalData(storage?: StorageLike): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(COLLECTIONS_STORAGE_KEY);
    store.removeItem(HISTORY_STORAGE_KEY);
    store.removeItem(ENVIRONMENTS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Serializes collections and environments into a native yoapi workspace JSON string.
 */
export function exportWorkspaceJson(data: {
  collections: CollectionFolder[];
  environments: Environment[];
  activeEnvId: string | null;
}): string {
  const payload: WorkspacePayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: data.collections,
    activeEnvId: data.activeEnvId,
    environments: data.environments,
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Validates and normalizes a native yoapi workspace JSON string.
 */
export function importWorkspaceJson(rawJson: string): {
  collections: CollectionFolder[];
  environments: Environment[];
  activeEnvId: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid workspace JSON.");
  }

  if (!isRecord(parsed)) {
    throw new Error("Workspace JSON must be an object.");
  }

  if (!Array.isArray(parsed.collections) && !Array.isArray(parsed.environments)) {
    throw new Error("Unrecognized workspace format: missing collections or environments.");
  }

  const collections: CollectionFolder[] = [];
  if (Array.isArray(parsed.collections)) {
    for (const folder of parsed.collections) {
      const norm = normalizeCollectionFolder(folder);
      if (norm) collections.push(norm);
    }
  }

  const environments: Environment[] = [];
  if (Array.isArray(parsed.environments)) {
    for (const env of parsed.environments) {
      const norm = normalizeEnvironment(env);
      if (norm) environments.push(norm);
    }
  }

  const rawActiveId = typeof parsed.activeEnvId === "string" ? parsed.activeEnvId : null;
  const activeEnvId =
    rawActiveId && environments.some((e) => e.id === rawActiveId) ? rawActiveId : null;

  return { collections, environments, activeEnvId };
}

/**
 * Checks whether a parsed JSON value matches Postman Collection v2.1 structure.
 */
export function isPostmanCollectionV21(parsed: unknown): boolean {
  if (!isRecord(parsed)) return false;
  if (!isRecord(parsed.info)) return false;
  if (!Array.isArray(parsed.item)) return false;
  const schema = parsed.info.schema;
  return typeof schema === "string" && schema.includes("v2.1");
}

function parsePostmanUrl(rawUrl: unknown): { url: string; params: KeyValueEntry[] } {
  if (typeof rawUrl === "string") {
    return {
      url: rawUrl,
      params: parseUrlParams(rawUrl),
    };
  }

  if (!isRecord(rawUrl)) {
    return { url: "", params: [] };
  }

  let baseUrl = typeof rawUrl.raw === "string" ? rawUrl.raw : "";
  if (!baseUrl) {
    const protocol =
      typeof rawUrl.protocol === "string" && rawUrl.protocol ? rawUrl.protocol : "https";
    const host = Array.isArray(rawUrl.host)
      ? rawUrl.host.filter((h): h is string => typeof h === "string").join(".")
      : typeof rawUrl.host === "string"
        ? rawUrl.host
        : "";
    const port =
      typeof rawUrl.port === "string" && rawUrl.port ? `:${rawUrl.port}` : "";
    const path = Array.isArray(rawUrl.path)
      ? rawUrl.path.filter((p): p is string => typeof p === "string").join("/")
      : typeof rawUrl.path === "string"
        ? rawUrl.path
        : "";
    if (host) {
      const normalizedPath = path ? (path.startsWith("/") ? path : `/${path}`) : "";
      baseUrl = `${protocol}://${host}${port}${normalizedPath}`;
    }
  }

  if (Array.isArray(rawUrl.query) && rawUrl.query.length > 0) {
    const params: KeyValueEntry[] = [];
    for (const q of rawUrl.query) {
      if (!isRecord(q)) continue;
      params.push({
        id: makeId("param"),
        name: typeof q.key === "string" ? q.key : "",
        value: typeof q.value === "string" ? q.value : "",
        enabled: q.disabled !== true,
      });
    }
    const syncedUrl = baseUrl ? syncUrlWithParams(baseUrl, params) : "";
    return { url: syncedUrl, params };
  }

  return {
    url: baseUrl,
    params: parseUrlParams(baseUrl),
  };
}

function parsePostmanBody(
  rawBody: unknown,
  headers: KeyValueEntry[]
): { bodyMode: BodyMode; bodyText: string; formParams?: KeyValueEntry[] } {
  if (!isRecord(rawBody)) {
    return { bodyMode: "none", bodyText: "" };
  }

  const mode = typeof rawBody.mode === "string" ? rawBody.mode : "";

  if (mode === "raw") {
    const bodyText = typeof rawBody.raw === "string" ? rawBody.raw : "";
    if (!bodyText) {
      return { bodyMode: "none", bodyText: "" };
    }
    const rawLang =
      isRecord(rawBody.options) &&
      isRecord(rawBody.options.raw) &&
      typeof rawBody.options.raw.language === "string"
        ? rawBody.options.raw.language.toLowerCase()
        : "";
    const contentType = headers
      .find((h) => h.enabled && h.name.toLowerCase() === "content-type")
      ?.value.toLowerCase();

    if (rawLang === "json" || contentType?.includes("json")) {
      return { bodyMode: "json", bodyText };
    }

    const trimmed = bodyText.trim();
    if (
      (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
      (trimmed.startsWith("[") && trimmed.endsWith("]"))
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed !== null && typeof parsed === "object") {
          return { bodyMode: "json", bodyText };
        }
      } catch {
        // Treat as raw
      }
    }
    return { bodyMode: "raw", bodyText };
  }

  if (mode === "urlencoded" && Array.isArray(rawBody.urlencoded)) {
    const formParams: KeyValueEntry[] = [];
    for (const entry of rawBody.urlencoded) {
      if (!isRecord(entry)) continue;
      const key = typeof entry.key === "string" ? entry.key : "";
      const val = typeof entry.value === "string" ? entry.value : "";
      formParams.push({
        id: makeId("form"),
        name: key,
        value: val,
        enabled: entry.disabled !== true,
      });
    }
    return {
      bodyMode: "form",
      bodyText: serializeFormUrlEncoded(formParams),
      formParams,
    };
  }

  return { bodyMode: "none", bodyText: "" };
}

function mapPostmanRequestItem(item: Record<string, unknown>, now: number): SavedRequest {
  const reqObj = isRecord(item.request) ? item.request : {};
  const name =
    typeof item.name === "string" && item.name.trim()
      ? item.name.trim()
      : "Imported Request";

  const headers: KeyValueEntry[] = [];
  if (Array.isArray(reqObj.header)) {
    for (const h of reqObj.header) {
      if (!isRecord(h)) continue;
      headers.push({
        id: makeId("hdr"),
        name: typeof h.key === "string" ? h.key : "",
        value: typeof h.value === "string" ? h.value : "",
        enabled: h.disabled !== true,
      });
    }
  }

  const { url, params } = parsePostmanUrl(reqObj.url);
  const { bodyMode, bodyText, formParams } = parsePostmanBody(reqObj.body, headers);

  return {
    id: makeId("req"),
    name,
    method: normalizeMethod(reqObj.method),
    url,
    params,
    headers,
    bodyMode,
    bodyText,
    ...(formParams ? { formParams } : {}),
    targetLang: DEFAULT_LANGUAGE_ID,
    typeName: DEFAULT_TYPE_NAME,
    options: {},
    updatedAt: now,
  };
}

/**
 * Imports a Postman Collection v2.1 JSON string into yoapi `CollectionFolder[]`.
 */
export function importPostmanCollection(rawJson: string): CollectionFolder[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid Postman collection JSON.");
  }

  if (!isPostmanCollectionV21(parsed)) {
    throw new Error("Not a valid Postman Collection v2.1 document.");
  }

  const doc = parsed as { info: { name?: unknown }; item: unknown[] };
  const rootName =
    typeof doc.info.name === "string" && doc.info.name.trim()
      ? doc.info.name.trim()
      : "Imported Collection";

  const now = Date.now();
  const folders: CollectionFolder[] = [];
  const rootItems: SavedRequest[] = [];

  function walkItems(items: unknown[], folderPrefix: string, isRoot: boolean): void {
    const currentFolderItems: SavedRequest[] = [];

    for (const rawItem of items) {
      if (!isRecord(rawItem)) continue;

      if (Array.isArray(rawItem.item) && !isRecord(rawItem.request)) {
        const subName =
          typeof rawItem.name === "string" && rawItem.name.trim()
            ? rawItem.name.trim()
            : "Folder";
        const fullName = folderPrefix ? `${folderPrefix} / ${subName}` : subName;
        walkItems(rawItem.item, fullName, false);
        continue;
      }

      if (isRecord(rawItem.request)) {
        const req = mapPostmanRequestItem(rawItem, now);
        if (isRoot) {
          rootItems.push(req);
        } else {
          currentFolderItems.push(req);
        }
      }
    }

    if (!isRoot) {
      folders.push({
        id: makeId("col"),
        name: folderPrefix,
        createdAt: now,
        items: currentFolderItems,
      });
    }
  }

  walkItems(doc.item, "", true);

  if (rootItems.length > 0 || folders.length === 0) {
    folders.unshift({
      id: makeId("col"),
      name: rootName,
      createdAt: now,
      items: rootItems,
    });
  }

  return folders;
}

/**
 * Exports a `CollectionFolder` as a Postman Collection v2.1 JSON string.
 */
export function exportPostmanCollection(folder: CollectionFolder): string {
  const items = folder.items.map((req) => {
    const headers = req.headers.map((h) => ({
      key: h.name,
      value: h.value,
      ...(h.enabled ? {} : { disabled: true }),
    }));

    const query = req.params.map((p) => ({
      key: p.name,
      value: p.value,
      ...(p.enabled ? {} : { disabled: true }),
    }));

    let body: Record<string, unknown> | undefined;
    if (req.bodyMode === "json") {
      body = {
        mode: "raw",
        raw: req.bodyText,
        options: { raw: { language: "json" } },
      };
    } else if (req.bodyMode === "raw" && req.bodyText) {
      body = {
        mode: "raw",
        raw: req.bodyText,
      };
    } else if (req.bodyMode === "form") {
      const formRows =
        req.formParams && req.formParams.length > 0
          ? req.formParams
          : parseFormUrlEncoded(req.bodyText);
      const urlencoded = formRows.map((row) => ({
        key: row.name,
        value: row.value,
        ...(row.enabled ? {} : { disabled: true }),
      }));
      body = {
        mode: "urlencoded",
        urlencoded,
      };
    }

    return {
      name: req.name,
      request: {
        method: req.method,
        header: headers,
        url: {
          raw: req.url,
          ...(query.length > 0 ? { query } : {}),
        },
        ...(body ? { body } : {}),
      },
    };
  });

  return JSON.stringify(
    {
      info: {
        _postman_id: folder.id,
        name: folder.name,
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
      },
      item: items,
    },
    null,
    2
  );
}
