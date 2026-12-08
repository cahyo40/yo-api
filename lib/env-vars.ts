import type { EnvironmentVariable, KeyValueEntry } from "./types.ts";

export const VAR_TOKEN_REGEX = /\{\{([A-Za-z0-9_.-]+)\}\}/g;

const VAR_SEGMENT_SPLIT_REGEX = /(\{\{[A-Za-z0-9_.-]+\}\})/;

/**
 * Builds a lookup map from enabled environment variables with non-empty keys.
 */
export function buildVarMap(variables: EnvironmentVariable[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const variable of variables) {
    if (!variable.enabled) continue;
    const key = variable.key.trim();
    if (!key) continue;
    map[key] = variable.value;
  }
  return map;
}

/**
 * Replaces `{{key}}` tokens present in `vars`; leaves unresolved tokens intact.
 */
export function interpolateString(input: string, vars: Record<string, string>): string {
  if (!input || !input.includes("{{")) {
    return input;
  }
  return input.replace(VAR_TOKEN_REGEX, (match, key: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, key)) {
      return vars[key];
    }
    return match;
  });
}

/**
 * Returns a deduplicated list of `{{name}}` variable names not defined in `vars`.
 */
export function findUnresolvedVars(inputs: string[], vars: Record<string, string>): string[] {
  const seen = new Set<string>();
  const unresolved: string[] = [];

  for (const input of inputs) {
    if (!input || !input.includes("{{")) continue;
    const regex = new RegExp(VAR_TOKEN_REGEX.source, "g");
    let match: RegExpExecArray | null;
    while ((match = regex.exec(input)) !== null) {
      const name = match[1];
      if (!Object.prototype.hasOwnProperty.call(vars, name) && !seen.has(name)) {
        seen.add(name);
        unresolved.push(name);
      }
    }
  }

  return unresolved;
}

function safeDecodeQueryComponent(raw: string): string {
  const withSpaces = raw.replace(/\+/g, " ");
  try {
    return decodeURIComponent(withSpaces);
  } catch {
    return withSpaces;
  }
}

function encodeQueryPreservingVars(raw: string): string {
  if (!raw) return "";
  const parts = raw.split(VAR_SEGMENT_SPLIT_REGEX);
  return parts
    .map((part) => {
      if (/^\{\{[A-Za-z0-9_.-]+\}\}$/.test(part)) {
        return part;
      }
      return encodeURIComponent(part);
    })
    .join("");
}

function splitUrlParts(rawUrl: string): { base: string; query: string; hash: string } {
  const hashIdx = rawUrl.indexOf("#");
  const withoutHash = hashIdx === -1 ? rawUrl : rawUrl.slice(0, hashIdx);
  const hash = hashIdx === -1 ? "" : rawUrl.slice(hashIdx);

  const queryIdx = withoutHash.indexOf("?");
  if (queryIdx === -1) {
    return { base: withoutHash, query: "", hash };
  }
  return {
    base: withoutHash.slice(0, queryIdx),
    query: withoutHash.slice(queryIdx + 1),
    hash,
  };
}

/**
 * Extracts query parameters from a URL string while preserving `{{var}}` tokens.
 */
export function parseUrlParams(rawUrl: string): KeyValueEntry[] {
  const { query } = splitUrlParts(rawUrl);
  if (!query) {
    return [];
  }

  const segments = query.split("&");
  const entries: KeyValueEntry[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;

    const eqIdx = seg.indexOf("=");
    const rawName = eqIdx === -1 ? seg : seg.slice(0, eqIdx);
    const rawValue = eqIdx === -1 ? "" : seg.slice(eqIdx + 1);
    const name = safeDecodeQueryComponent(rawName);
    const value = safeDecodeQueryComponent(rawValue);

    entries.push({
      id: `param-${i}`,
      name,
      value,
      enabled: true,
    });
  }

  return entries;
}

/**
 * Rebuilds the URL query string from enabled `KeyValueEntry` items without percent-encoding `{{var}}` tokens.
 */
export function syncUrlWithParams(rawUrl: string, params: KeyValueEntry[]): string {
  const { base, hash } = splitUrlParts(rawUrl);
  const queryPairs: string[] = [];

  for (const param of params) {
    if (!param.enabled) continue;
    const trimmedName = param.name.trim();
    if (!trimmedName) continue;
    const encodedName = encodeQueryPreservingVars(trimmedName);
    const encodedValue = encodeQueryPreservingVars(param.value);
    queryPairs.push(`${encodedName}=${encodedValue}`);
  }

  if (queryPairs.length === 0) {
    return `${base}${hash}`;
  }

  return `${base}?${queryPairs.join("&")}${hash}`;
}
