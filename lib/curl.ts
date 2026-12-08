import type { BodyMode, HttpMethod } from "./types.ts";

export type ParsedCurlRequest = {
  method: HttpMethod;
  url: string;
  headers: Array<{ name: string; value: string }>;
  bodyMode: BodyMode;
  bodyText: string;
};

const VALID_HTTP_METHODS = new Set<HttpMethod>([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

const FLAGS_WITH_VALUE = new Set([
  "-A",
  "--user-agent",
  "-b",
  "--cookie",
  "-c",
  "--cookie-jar",
  "--connect-timeout",
  "-D",
  "--dump-header",
  "-e",
  "--referer",
  "-F",
  "--form",
  "-m",
  "--max-time",
  "-o",
  "--output",
  "--proxy",
  "-x",
  "--resolve",
  "--retry",
  "-T",
  "--upload-file",
]);

const IGNORED_BOOLEAN_FLAGS = new Set([
  "--compressed",
  "-i",
  "--include",
  "-s",
  "--silent",
  "-S",
  "--show-error",
  "-k",
  "--insecure",
  "-L",
  "--location",
  "-v",
  "--verbose",
  "-f",
  "--fail",
  "-g",
  "--globoff",
  "--http1.1",
  "--http2",
  "-N",
  "--no-buffer",
  "-4",
  "--ipv4",
  "-6",
  "--ipv6",
  "-O",
  "--remote-name",
]);

const SHORT_BOOLEAN_CHARS = new Set([
  "i",
  "s",
  "S",
  "k",
  "L",
  "v",
  "f",
  "g",
  "N",
  "4",
  "6",
  "O",
  "I",
]);

function toBase64(text: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(text, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function unescapeAnsiC(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "\\" || i + 1 >= raw.length) {
      out += ch;
      continue;
    }
    const next = raw[++i];
    switch (next) {
      case "n":
        out += "\n";
        break;
      case "r":
        out += "\r";
        break;
      case "t":
        out += "\t";
        break;
      case "b":
        out += "\b";
        break;
      case "f":
        out += "\f";
        break;
      case "v":
        out += "\v";
        break;
      case "\\":
        out += "\\";
        break;
      case "'":
        out += "'";
        break;
      case '"':
        out += '"';
        break;
      case "x": {
        const hex = raw.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 2;
        } else {
          out += "\\x";
        }
        break;
      }
      case "u": {
        const hex = raw.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
        } else {
          out += "\\u";
        }
        break;
      }
      default:
        out += next;
    }
  }
  return out;
}

function tokenizeBash(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inToken = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    // Bash line continuation outside quotes: \<CR?><LF>
    if (ch === "\\" && (input[i + 1] === "\n" || (input[i + 1] === "\r" && input[i + 2] === "\n"))) {
      i += input[i + 1] === "\r" ? 3 : 2;
      continue;
    }

    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = "";
        inToken = false;
      }
      i++;
      continue;
    }

    inToken = true;

    // ANSI-C quoted string $'...'
    if (ch === "$" && input[i + 1] === "'") {
      i += 2;
      let raw = "";
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === "\\" && i + 1 < input.length) {
          raw += c + input[i + 1];
          i += 2;
          continue;
        }
        if (c === "'") {
          closed = true;
          i++;
          break;
        }
        raw += c;
        i++;
      }
      if (!closed) {
        throw new Error("Unterminated $'...' string in cURL command.");
      }
      current += unescapeAnsiC(raw);
      continue;
    }

    // Single-quoted string '...'
    if (ch === "'") {
      i++;
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === "'") {
          closed = true;
          i++;
          break;
        }
        current += c;
        i++;
      }
      if (!closed) {
        throw new Error("Unterminated single-quoted string in cURL command.");
      }
      continue;
    }

    // Double-quoted string "..."
    if (ch === '"') {
      i++;
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === '"') {
          closed = true;
          i++;
          break;
        }
        if (c === "\\" && i + 1 < input.length) {
          const next = input[i + 1];
          if (next === "\n" || (next === "\r" && input[i + 2] === "\n")) {
            i += next === "\r" ? 3 : 2;
            continue;
          }
          if (next === '"' || next === "\\" || next === "$") {
            current += next;
            i += 2;
            continue;
          }
          if (next === "n") {
            current += "\n";
            i += 2;
            continue;
          }
          if (next === "t") {
            current += "\t";
            i += 2;
            continue;
          }
          if (next === "r") {
            current += "\r";
            i += 2;
            continue;
          }
          current += c + next;
          i += 2;
          continue;
        }
        current += c;
        i++;
      }
      if (!closed) {
        throw new Error("Unterminated double-quoted string in cURL command.");
      }
      continue;
    }

    // Unquoted backslash escape
    if (ch === "\\" && i + 1 < input.length) {
      current += input[i + 1];
      i += 2;
      continue;
    }

    current += ch;
    i++;
  }

  if (inToken) {
    tokens.push(current);
  }

  return tokens;
}

function encodeDataUrlencode(raw: string): string {
  const eqIdx = raw.indexOf("=");
  if (eqIdx === -1) {
    return encodeURIComponent(raw);
  }
  const key = raw.slice(0, eqIdx);
  const val = raw.slice(eqIdx + 1);
  if (!key) {
    return encodeURIComponent(val);
  }
  return `${key}=${encodeURIComponent(val)}`;
}

function normalizeAndValidateUrl(candidate: string): string {
  const trimmed = candidate.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    throw new Error("Invalid URL in cURL command.");
  }

  // Allow template variables such as {{baseUrl}}/users by validating with placeholders replaced.
  const hasTemplate = /\{\{[A-Za-z0-9_.-]+\}\}/.test(trimmed);
  const forValidation = hasTemplate
    ? trimmed.replace(/\{\{[A-Za-z0-9_.-]+\}\}/g, "placeholder")
    : trimmed;

  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(forValidation)) {
    let parsed: URL;
    try {
      parsed = new URL(forValidation);
    } catch {
      throw new Error(`Invalid URL "${trimmed}" in cURL command.`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported URL protocol "${parsed.protocol}" in cURL command.`);
    }
    return trimmed;
  }

  if (hasTemplate && trimmed.startsWith("{{")) {
    return trimmed;
  }

  // Bare host/path such as example.com/api or localhost:3000/v1
  if (/^(localhost(:\d+)?|[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:\d+)?)(\/.*)?$/.test(forValidation)) {
    return `http://${trimmed}`;
  }

  throw new Error(`Invalid URL "${trimmed}" in cURL command.`);
}

function detectBodyMode(
  bodyText: string,
  hasBody: boolean,
  headers: Array<{ name: string; value: string }>,
  sawFormUrlencode: boolean
): BodyMode {
  if (!hasBody) {
    return "none";
  }

  const contentType = headers
    .find((h) => h.name.toLowerCase() === "content-type")
    ?.value.toLowerCase();

  if (contentType) {
    if (contentType.includes("json")) {
      return "json";
    }
    if (contentType.includes("x-www-form-urlencoded")) {
      return "form";
    }
  }

  if (sawFormUrlencode) {
    return "form";
  }

  const trimmed = bodyText.trim();
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed !== null && typeof parsed === "object") {
        return "json";
      }
    } catch {
      // Fall through to raw
    }
  }

  return "raw";
}

function parseHeaderLine(rawHeader: string): { name: string; value: string } | null {
  const colonIdx = rawHeader.indexOf(":");
  if (colonIdx !== -1) {
    const name = rawHeader.slice(0, colonIdx).trim();
    const value = rawHeader.slice(colonIdx + 1).trim();
    if (!name) return null;
    return { name, value };
  }
  const semiIdx = rawHeader.indexOf(";");
  if (semiIdx !== -1) {
    const name = rawHeader.slice(0, semiIdx).trim();
    if (!name) return null;
    return { name, value: "" };
  }
  return null;
}

/**
 * Parses a bash cURL command string into a structured request object.
 */
export function parseCurlCommand(input: string): ParsedCurlRequest {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error("cURL command cannot be empty.");
  }

  const tokens = tokenizeBash(trimmed);
  if (tokens.length === 0 || tokens[0] !== "curl") {
    throw new Error('Command must start with "curl".');
  }

  let explicitMethod: HttpMethod | null = null;
  let headFlag = false;
  let url = "";
  const headers: Array<{ name: string; value: string }> = [];
  const dataChunks: string[] = [];
  let sawFormUrlencode = false;

  const consumeValue = (flag: string, idx: number, inlineVal?: string): [string, number] => {
    if (inlineVal !== undefined) {
      return [inlineVal, idx];
    }
    if (idx + 1 >= tokens.length) {
      throw new Error(`Missing argument for flag "${flag}".`);
    }
    return [tokens[idx + 1], idx + 1];
  };

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];

    if (token === "--") {
      if (i + 1 < tokens.length && !url) {
        url = tokens[i + 1];
      }
      break;
    }

    // Handle --flag=value syntax
    let flag = token;
    let inlineVal: string | undefined;
    if (token.startsWith("--") && token.includes("=")) {
      const eqIdx = token.indexOf("=");
      flag = token.slice(0, eqIdx);
      inlineVal = token.slice(eqIdx + 1);
    }

    if (flag === "-X" || flag === "--request") {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      const upper = val.trim().toUpperCase() as HttpMethod;
      if (!VALID_HTTP_METHODS.has(upper)) {
        throw new Error(`Unsupported HTTP method "${val}" in cURL command.`);
      }
      explicitMethod = upper;
      continue;
    }

    if (token.startsWith("-X") && token.length > 2) {
      const rawMethod = token.slice(2).trim().toUpperCase() as HttpMethod;
      if (!VALID_HTTP_METHODS.has(rawMethod)) {
        throw new Error(`Unsupported HTTP method "${token.slice(2)}" in cURL command.`);
      }
      explicitMethod = rawMethod;
      continue;
    }

    if (flag === "-H" || flag === "--header") {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      const parsedHeader = parseHeaderLine(val);
      if (parsedHeader) {
        headers.push(parsedHeader);
      }
      continue;
    }

    if (
      flag === "-d" ||
      flag === "--data" ||
      flag === "--data-raw" ||
      flag === "--data-binary" ||
      flag === "--data-ascii"
    ) {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      dataChunks.push(val);
      continue;
    }

    if (flag === "--data-urlencode") {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      dataChunks.push(encodeDataUrlencode(val));
      sawFormUrlencode = true;
      continue;
    }

    if (flag === "-u" || flag === "--user") {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      headers.push({
        name: "Authorization",
        value: `Basic ${toBase64(val)}`,
      });
      continue;
    }

    if (flag === "--url") {
      const [val, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      url = val;
      continue;
    }

    if (flag === "-I" || flag === "--head") {
      headFlag = true;
      continue;
    }

    if (IGNORED_BOOLEAN_FLAGS.has(flag)) {
      continue;
    }

    // Combined short boolean flags like -sSL or -ikL
    if (
      flag.startsWith("-") &&
      !flag.startsWith("--") &&
      flag.length > 2 &&
      [...flag.slice(1)].every((c) => SHORT_BOOLEAN_CHARS.has(c))
    ) {
      if (flag.includes("I")) {
        headFlag = true;
      }
      continue;
    }

    if (FLAGS_WITH_VALUE.has(flag)) {
      const [, nextIdx] = consumeValue(flag, i, inlineVal);
      i = nextIdx;
      continue;
    }

    if (token.startsWith("-")) {
      // Unknown flag: skip safely
      continue;
    }

    if (!url) {
      url = token;
    }
  }

  if (!url) {
    throw new Error("No URL found in cURL command.");
  }

  const normalizedUrl = normalizeAndValidateUrl(url);
  const hasBody = dataChunks.length > 0;
  const bodyText = hasBody ? dataChunks.join("&") : "";
  const method: HttpMethod =
    explicitMethod ?? (headFlag ? "HEAD" : hasBody ? "POST" : "GET");
  const bodyMode = detectBodyMode(bodyText, hasBody, headers, sawFormUrlencode);

  return {
    method,
    url: normalizedUrl,
    headers,
    bodyMode,
    bodyText,
  };
}

function escapePosixSingleQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

/**
 * Serializes a request configuration into a clean multi-line bash cURL command.
 */
export function toCurlCommand(req: {
  method: HttpMethod;
  url: string;
  headers?: Array<{ name: string; value: string; enabled?: boolean }>;
  bodyMode?: BodyMode;
  bodyText?: string;
}): string {
  const parts: string[] = ["curl"];
  const bodyText = req.bodyText ?? "";
  const hasBody = req.bodyMode !== "none" && bodyText.length > 0;

  if (req.method !== "GET" || hasBody) {
    parts.push(`-X ${req.method}`);
  }

  parts.push(escapePosixSingleQuote(req.url));

  for (const header of req.headers ?? []) {
    if (header.enabled === false) continue;
    const name = header.name.trim();
    if (!name) continue;
    parts.push(`-H ${escapePosixSingleQuote(`${name}: ${header.value}`)}`);
  }

  if (hasBody) {
    parts.push(`--data-raw ${escapePosixSingleQuote(bodyText)}`);
  }

  if (parts.length <= 2 && parts.join(" ").length < 80) {
    return parts.join(" ");
  }

  return parts.join(" \\\n  ");
}
