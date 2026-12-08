import dns from "node:dns";
import http, { type IncomingHttpHeaders } from "node:http";
import https from "node:https";
import net from "node:net";
import { Transform, type Readable } from "node:stream";
import zlib from "node:zlib";
import type {
  HttpMethod,
  RemoteResponseMetadata,
  UrlHeaderEntry,
} from "./types.ts";

export const MAX_URL_LENGTH = 2048;
export const MAX_REMOTE_RESPONSE_BYTES = 2_000_000;
export const MAX_REQUEST_BODY_BYTES = 1_048_576;
export const REMOTE_TIMEOUT_MS = 10_000;
export const MAX_REDIRECTS = 3;
export const MAX_REMOTE_HEADERS = 10;
export const MAX_HEADER_NAME_LENGTH = 128;
export const MAX_HEADER_VALUE_LENGTH = 4_096;

export const ALLOWED_HTTP_METHODS: readonly HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

const ALLOWED_HTTP_METHOD_SET = new Set<string>(ALLOWED_HTTP_METHODS);
const REDIRECT_GET_SWITCH_METHODS = new Set<HttpMethod>(["POST", "PUT", "PATCH"]);

const HEADER_NAME_REGEX = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,128}$/;

const FORBIDDEN_HEADER_NAMES = new Set([
  "host",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "content-length",
  "upgrade",
  "te",
  "trailer",
  "accept-encoding",
  "cookie",
  "forwarded",
  "via",
]);

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export class RemoteError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "RemoteError";
    this.status = status;
  }
}

export type LookupRecord = {
  address: string;
  family: 4 | 6;
};

export type RemoteIncomingResponse = Readable & {
  statusCode?: number;
  statusMessage?: string;
  headers: IncomingHttpHeaders;
};

export type RemoteRequestArgs = {
  url: URL;
  cleanHost: string;
  pinned: LookupRecord;
  method: HttpMethod;
  headers: Record<string, string>;
  bodyBuffer?: Buffer;
  signal: AbortSignal;
};

export type RemoteFetchDeps = {
  lookup?: (hostname: string) => Promise<LookupRecord[]>;
  now?: () => number;
  customHeaders?: UrlHeaderEntry[];
  requestFn?: (args: RemoteRequestArgs) => Promise<RemoteIncomingResponse>;
};

export function validateHttpMethod(raw: unknown): HttpMethod {
  if (typeof raw !== "string") {
    throw new RemoteError("Unsupported HTTP method.", 400);
  }
  const normalized = raw.trim().toUpperCase();
  if (!ALLOWED_HTTP_METHOD_SET.has(normalized)) {
    throw new RemoteError("Unsupported HTTP method.", 400);
  }
  return normalized as HttpMethod;
}

export function validateRemoteHeaders(rawHeaders: unknown): UrlHeaderEntry[] {
  if (rawHeaders === undefined) {
    return [];
  }

  if (!Array.isArray(rawHeaders) || rawHeaders.length > MAX_REMOTE_HEADERS) {
    throw new RemoteError("Invalid headers payload (maximum 10 headers).", 400);
  }

  const validated: UrlHeaderEntry[] = [];

  for (const item of rawHeaders) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new RemoteError("Invalid header name.", 400);
    }

    const rec = item as Record<string, unknown>;
    const rawName = rec.name;
    const rawValue = rec.value;

    const name = typeof rawName === "string" ? rawName.trim() : "";
    const value = typeof rawValue === "string" ? rawValue : "";

    if (name === "" && value === "") {
      continue;
    }

    if (
      typeof rawName !== "string" ||
      name.length === 0 ||
      name.length > MAX_HEADER_NAME_LENGTH ||
      !HEADER_NAME_REGEX.test(name)
    ) {
      throw new RemoteError("Invalid header name.", 400);
    }

    const lower = name.toLowerCase();
    if (
      FORBIDDEN_HEADER_NAMES.has(lower) ||
      lower.startsWith("proxy-") ||
      lower.startsWith("sec-") ||
      lower.startsWith("x-forwarded-")
    ) {
      throw new RemoteError(`Header '${name}' is not allowed.`, 400);
    }

    if (
      typeof rawValue !== "string" ||
      rawValue.length > MAX_HEADER_VALUE_LENGTH ||
      /[\r\n\0]/.test(rawValue)
    ) {
      throw new RemoteError(`Invalid value for header '${name}'.`, 400);
    }

    validated.push({ name, value });
  }

  return validated;
}

export function normalizeHostname(hostname: string): string {
  let host = hostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  return host.replace(/\.+$/, "");
}

export function isBlockedHostname(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  if (!host || host.includes("%")) {
    return true;
  }
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  );
}

function parseIpv4ToUint32(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
}

function isPublicIpv4Uint32(n: number): boolean {
  const b0 = (n >>> 24) & 0xff;
  const b1 = (n >>> 16) & 0xff;
  const b2 = (n >>> 8) & 0xff;

  if (b0 === 0) return false; // 0.0.0.0/8
  if (b0 === 10) return false; // 10.0.0.0/8
  if (b0 === 100 && b1 >= 64 && b1 <= 127) return false; // 100.64.0.0/10 (CGNAT)
  if (b0 === 127) return false; // 127.0.0.0/8 (loopback)
  if (b0 === 169 && b1 === 254) return false; // 169.254.0.0/16 (link-local / IMDS)
  if (b0 === 172 && b1 >= 16 && b1 <= 31) return false; // 172.16.0.0/12
  if (b0 === 192 && b1 === 0 && b2 === 0) return false; // 192.0.0.0/24
  if (b0 === 192 && b1 === 0 && b2 === 2) return false; // 192.0.2.0/24 (TEST-NET-1)
  if (b0 === 192 && b1 === 168) return false; // 192.168.0.0/16
  if (b0 === 198 && (b1 === 18 || b1 === 19)) return false; // 198.18.0.0/15
  if (b0 === 198 && b1 === 51 && b2 === 100) return false; // 198.51.100.0/24 (TEST-NET-2)
  if (b0 === 203 && b1 === 0 && b2 === 113) return false; // 203.0.113.0/24 (TEST-NET-3)
  if (b0 >= 224) return false; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved/broadcast

  return true;
}

function parseIpv6ToBigInt(rawIp: string): bigint | null {
  if (rawIp.includes("%")) return null;
  const ip = rawIp.toLowerCase();
  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseGroups = (segment: string): number[] | null => {
    if (segment === "") return [];
    const parts = segment.split(":");
    const groups: number[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part.includes(".")) {
        if (i !== parts.length - 1) return null;
        const v4 = parseIpv4ToUint32(part);
        if (v4 === null) return null;
        groups.push((v4 >>> 16) & 0xffff, v4 & 0xffff);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
        groups.push(parseInt(part, 16));
      }
    }
    return groups;
  };

  let allGroups: number[];
  if (doubleColonParts.length === 2) {
    const left = parseGroups(doubleColonParts[0]);
    const right = parseGroups(doubleColonParts[1]);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    allGroups = [...left, ...new Array<number>(missing).fill(0), ...right];
  } else {
    const single = parseGroups(ip);
    if (!single || single.length !== 8) return null;
    allGroups = single;
  }

  let result = 0n;
  for (const g of allGroups) {
    result = (result << 16n) | BigInt(g);
  }
  return result;
}

function inIpv6Cidr(addr: bigint, prefix: bigint, maskBits: number): boolean {
  const shift = BigInt(128 - maskBits);
  return addr >> shift === prefix >> shift;
}

const V6_UNSPECIFIED = 0n;
const V6_LOOPBACK = 1n;
const V6_IPV4_MAPPED_PREFIX = 0x0000_0000_0000_0000_0000_ffff_0000_0000n;
const V6_NAT64_WELL_KNOWN = 0x0064_ff9b_0000_0000_0000_0000_0000_0000n;
const V6_NAT64_LOCAL = 0x0064_ff9b_0001_0000_0000_0000_0000_0000n;
const V6_DISCARD = 0x0100_0000_0000_0000_0000_0000_0000_0000n;
const V6_IETF_PROTO = 0x2001_0000_0000_0000_0000_0000_0000_0000n;
const V6_DOC = 0x2001_0db8_0000_0000_0000_0000_0000_0000n;
const V6_6TO4 = 0x2002_0000_0000_0000_0000_0000_0000_0000n;
const V6_ULA = 0xfc00_0000_0000_0000_0000_0000_0000_0000n;
const V6_LINK_LOCAL = 0xfe80_0000_0000_0000_0000_0000_0000_0000n;
const V6_SITE_LOCAL = 0xfec0_0000_0000_0000_0000_0000_0000_0000n;
const V6_MULTICAST = 0xff00_0000_0000_0000_0000_0000_0000_0000n;

export function isPublicIp(rawIp: string): boolean {
  const clean = normalizeHostname(rawIp);
  const kind = net.isIP(clean);
  if (kind === 4) {
    const v4 = parseIpv4ToUint32(clean);
    return v4 !== null && isPublicIpv4Uint32(v4);
  }
  if (kind === 6) {
    const v6 = parseIpv6ToBigInt(clean);
    if (v6 === null) return false;

    if (v6 === V6_UNSPECIFIED || v6 === V6_LOOPBACK) return false;

    // ::ffff:0:0/96 (IPv4-mapped IPv6) -> validate embedded IPv4
    if (inIpv6Cidr(v6, V6_IPV4_MAPPED_PREFIX, 96)) {
      const embeddedV4 = Number(v6 & 0xffff_ffffn);
      return isPublicIpv4Uint32(embeddedV4);
    }

    // ::/96 (deprecated IPv4-compatible IPv6)
    if (inIpv6Cidr(v6, 0n, 96)) return false;

    if (inIpv6Cidr(v6, V6_NAT64_WELL_KNOWN, 96)) return false;
    if (inIpv6Cidr(v6, V6_NAT64_LOCAL, 48)) return false;
    if (inIpv6Cidr(v6, V6_DISCARD, 64)) return false;
    if (inIpv6Cidr(v6, V6_IETF_PROTO, 23)) return false;
    if (inIpv6Cidr(v6, V6_DOC, 32)) return false;
    if (inIpv6Cidr(v6, V6_6TO4, 16)) return false;
    if (inIpv6Cidr(v6, V6_ULA, 7)) return false;
    if (inIpv6Cidr(v6, V6_LINK_LOCAL, 10)) return false;
    if (inIpv6Cidr(v6, V6_SITE_LOCAL, 10)) return false;
    if (inIpv6Cidr(v6, V6_MULTICAST, 8)) return false;

    return true;
  }
  return false;
}

export function parseAndValidateUrl(rawUrl: string): URL {
  if (!rawUrl || rawUrl.length > MAX_URL_LENGTH) {
    throw new RemoteError("Invalid URL.", 400);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new RemoteError("Invalid URL.", 400);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new RemoteError("Only http and https URLs are supported.", 400);
  }

  if (parsed.username !== "" || parsed.password !== "") {
    throw new RemoteError("URLs with embedded credentials are not allowed.", 400);
  }

  if (parsed.port !== "") {
    throw new RemoteError("Only standard ports 80 and 443 are supported.", 400);
  }

  const cleanHost = normalizeHostname(parsed.hostname);
  if (!cleanHost) {
    throw new RemoteError("Invalid URL.", 400);
  }

  if (isBlockedHostname(cleanHost)) {
    throw new RemoteError("Private or restricted address is blocked.", 400);
  }

  if (net.isIP(cleanHost) !== 0 && !isPublicIp(cleanHost)) {
    throw new RemoteError("Private or restricted address is blocked.", 400);
  }

  return parsed;
}

export async function readLimitedTextStream(
  stream: Readable,
  contentEncodingHeader: string | undefined,
  contentLengthHeader: string | undefined,
  signal?: AbortSignal
): Promise<{ bodyText: string; sizeBytes: number }> {
  if (contentLengthHeader) {
    const len = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(len) && len > MAX_REMOTE_RESPONSE_BYTES) {
      stream.destroy();
      throw new RemoteError("Response exceeds the 2 MB limit.", 413);
    }
  }

  const encoding = (contentEncodingHeader ?? "").trim().toLowerCase();
  let decompressor: Transform | null = null;

  if (encoding === "" || encoding === "identity") {
    decompressor = null;
  } else if (encoding === "gzip" || encoding === "x-gzip") {
    decompressor = zlib.createGunzip();
  } else if (encoding === "deflate") {
    decompressor = zlib.createInflate();
  } else if (encoding === "br") {
    decompressor = zlib.createBrotliDecompress();
  } else {
    stream.destroy();
    throw new RemoteError(
      "Endpoint returned an unsupported content encoding.",
      422
    );
  }

  let wireBytes = 0;
  let decodedBytes = 0;
  const chunks: Buffer[] = [];

  const wireCounter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      wireBytes += chunk.byteLength;
      if (wireBytes > MAX_REMOTE_RESPONSE_BYTES) {
        cb(new RemoteError("Response exceeds the 2 MB limit.", 413));
        return;
      }
      cb(null, chunk);
    },
  });

  const pipelineStream: Readable = decompressor
    ? stream.pipe(wireCounter).pipe(decompressor)
    : stream.pipe(wireCounter);

  const destroyAll = () => {
    stream.destroy();
    wireCounter.destroy();
    decompressor?.destroy();
  };

  const onAbort = () => {
    destroyAll();
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    await new Promise<void>((resolve, reject) => {
      const fail = (err: unknown) => {
        destroyAll();
        reject(err);
      };

      stream.on("error", fail);
      wireCounter.on("error", fail);
      decompressor?.on("error", () =>
        fail(
          new RemoteError(
            "Endpoint returned an unsupported content encoding.",
            422
          )
        )
      );

      pipelineStream.on("data", (chunk: Buffer) => {
        decodedBytes += chunk.byteLength;
        if (decodedBytes > MAX_REMOTE_RESPONSE_BYTES) {
          fail(new RemoteError("Response exceeds the 2 MB limit.", 413));
          return;
        }
        chunks.push(chunk);
      });

      pipelineStream.on("end", () => {
        if (signal?.aborted) {
          reject(
            new RemoteError("Endpoint request timed out after 10 seconds.", 504)
          );
          return;
        }
        resolve();
      });
    });
  } catch (err) {
    if (err instanceof RemoteError) throw err;
    if (signal?.aborted) {
      throw new RemoteError(
        "Endpoint request timed out after 10 seconds.",
        504
      );
    }
    throw new RemoteError("Could not connect to the endpoint.", 502);
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }

  const buffer = Buffer.concat(chunks);
  return {
    bodyText: buffer.toString("utf8"),
    sizeBytes: buffer.byteLength,
  };
}

export async function readLimitedJsonStream(
  stream: Readable,
  contentEncodingHeader: string | undefined,
  contentLengthHeader: string | undefined,
  signal?: AbortSignal
): Promise<string> {
  const { bodyText } = await readLimitedTextStream(
    stream,
    contentEncodingHeader,
    contentLengthHeader,
    signal
  );

  if (bodyText.trim().length === 0) {
    throw new RemoteError("Endpoint response is not valid JSON.", 422);
  }

  try {
    JSON.parse(bodyText);
  } catch {
    throw new RemoteError("Endpoint response is not valid JSON.", 422);
  }

  return bodyText;
}

async function defaultLookup(hostname: string): Promise<LookupRecord[]> {
  const results = await dns.promises.lookup(hostname, {
    all: true,
    verbatim: true,
  });
  return results.map((r) => ({
    address: r.address,
    family: r.family === 6 ? 6 : 4,
  }));
}

function performPinnedRequest(
  args: RemoteRequestArgs
): Promise<RemoteIncomingResponse> {
  const {
    url: parsedUrl,
    cleanHost,
    pinned,
    method,
    headers,
    bodyBuffer,
    signal,
  } = args;
  const isHttps = parsedUrl.protocol === "https:";
  const transport = isHttps ? https : http;

  const pinnedLookup: net.LookupFunction = (_hostname, options, callback) => {
    if (options && options.all) {
      callback(null, [{ address: pinned.address, family: pinned.family }]);
      return;
    }
    callback(null, pinned.address, pinned.family);
  };

  const finalHeaders: Record<string, string> = { ...headers };
  if (bodyBuffer !== undefined) {
    finalHeaders["content-length"] = String(bodyBuffer.byteLength);
  }

  const reqOptions: https.RequestOptions & { autoSelectFamily?: boolean } = {
    protocol: parsedUrl.protocol,
    hostname: cleanHost,
    port: isHttps ? 443 : 80,
    path: `${parsedUrl.pathname}${parsedUrl.search}`,
    method,
    agent: false,
    lookup: pinnedLookup,
    autoSelectFamily: false,
    signal,
    headers: finalHeaders,
    ...(isHttps
      ? {
          rejectUnauthorized: true,
          ...(net.isIP(cleanHost) === 0 ? { servername: cleanHost } : {}),
        }
      : {}),
  };

  return new Promise<RemoteIncomingResponse>((resolve, reject) => {
    const req = transport.request(reqOptions, (res) => {
      resolve(res);
    });

    req.on("error", (err) => {
      if (signal.aborted || (err as NodeJS.ErrnoException).name === "AbortError") {
        reject(
          new RemoteError(
            "Endpoint request timed out after 10 seconds.",
            504
          )
        );
        return;
      }
      reject(new RemoteError("Could not connect to the endpoint.", 502));
    });

    if (bodyBuffer !== undefined) {
      req.end(bodyBuffer);
    } else {
      req.end();
    }
  });
}

function normalizeResponseHeaders(
  rawHeaders: IncomingHttpHeaders
): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    const lowerKey = key.toLowerCase();
    if (lowerKey === "set-cookie") {
      normalized[lowerKey] = "[redacted]";
    } else if (Array.isArray(value)) {
      normalized[lowerKey] = value.join(", ");
    } else {
      normalized[lowerKey] = value;
    }
  }
  return normalized;
}

function tryParseJson(text: string): boolean {
  if (text.trim().length === 0) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

async function resolvePinnedRecord(
  cleanHost: string,
  lookupFn: (hostname: string) => Promise<LookupRecord[]>
): Promise<LookupRecord> {
  const ipFamily = net.isIP(cleanHost);
  if (ipFamily !== 0) {
    return { address: cleanHost, family: ipFamily === 6 ? 6 : 4 };
  }

  let records: LookupRecord[];
  try {
    records = await lookupFn(cleanHost);
  } catch {
    throw new RemoteError("Could not resolve endpoint hostname.", 422);
  }

  if (!records || records.length === 0) {
    throw new RemoteError("Could not resolve endpoint hostname.", 422);
  }

  for (const rec of records) {
    if (!isPublicIp(rec.address)) {
      throw new RemoteError("Private or restricted address is blocked.", 400);
    }
  }

  return records[0];
}

async function runPinnedRedirectLoop(options: {
  initialMethod: HttpMethod;
  rawUrl: string;
  initialBodyBuffer?: Buffer;
  customHeaders: UrlHeaderEntry[];
  lookupFn: (hostname: string) => Promise<LookupRecord[]>;
  nowFn: () => number;
  requestFn: (args: RemoteRequestArgs) => Promise<RemoteIncomingResponse>;
  signal: AbortSignal;
  deadline: number;
}): Promise<{ res: RemoteIncomingResponse; finalMethod: HttpMethod }> {
  const {
    customHeaders,
    lookupFn,
    nowFn,
    requestFn,
    signal,
    deadline,
  } = options;

  let currentMethod = options.initialMethod;
  let currentUrlStr = options.rawUrl;
  let currentBodyBuffer = options.initialBodyBuffer;
  let redirectCount = 0;
  let initialOrigin: string | null = null;
  let allowCustomHeaders = true;

  while (true) {
    if (nowFn() >= deadline || signal.aborted) {
      throw new RemoteError(
        "Endpoint request timed out after 10 seconds.",
        504
      );
    }

    const parsedUrl = parseAndValidateUrl(currentUrlStr);
    if (initialOrigin === null) {
      initialOrigin = parsedUrl.origin;
    } else if (parsedUrl.origin !== initialOrigin) {
      allowCustomHeaders = false;
    }

    const cleanHost = normalizeHostname(parsedUrl.hostname);
    const pinned = await resolvePinnedRecord(cleanHost, lookupFn);

    if (nowFn() >= deadline || signal.aborted) {
      throw new RemoteError(
        "Endpoint request timed out after 10 seconds.",
        504
      );
    }

    const outboundHeaders: Record<string, string> = {};
    if (allowCustomHeaders) {
      for (const h of customHeaders) {
        outboundHeaders[h.name] = h.value;
      }
    }
    if (!outboundHeaders["accept"] && !outboundHeaders["Accept"]) {
      outboundHeaders["accept"] =
        "application/json, text/plain;q=0.9, */*;q=0.5";
    }
    outboundHeaders["accept-encoding"] = "identity";
    outboundHeaders["user-agent"] = "yoapi/1.0";

    const res = await requestFn({
      url: parsedUrl,
      cleanHost,
      pinned,
      method: currentMethod,
      headers: outboundHeaders,
      bodyBuffer: currentBodyBuffer,
      signal,
    });

    const status = res.statusCode ?? 0;

    if (REDIRECT_STATUSES.has(status)) {
      res.resume();
      res.destroy();

      if (redirectCount >= MAX_REDIRECTS) {
        throw new RemoteError("Too many redirects (maximum 3).", 422);
      }

      const location = res.headers.location;
      if (typeof location !== "string" || location.trim().length === 0) {
        throw new RemoteError("Endpoint returned an invalid redirect.", 422);
      }

      let nextUrl: string;
      try {
        nextUrl = new URL(location, parsedUrl).toString();
      } catch {
        throw new RemoteError("Endpoint returned an invalid redirect.", 422);
      }

      if (
        (status === 301 || status === 302 || status === 303) &&
        REDIRECT_GET_SWITCH_METHODS.has(currentMethod)
      ) {
        currentMethod = "GET";
        currentBodyBuffer = undefined;
      }

      redirectCount += 1;
      currentUrlStr = nextUrl;
      continue;
    }

    return { res, finalMethod: currentMethod };
  }
}

export async function executeRemoteRequest(
  input: { method: HttpMethod; url: string; body?: string },
  deps?: RemoteFetchDeps
): Promise<RemoteResponseMetadata> {
  const method = validateHttpMethod(input.method);
  const customHeaders = validateRemoteHeaders(deps?.customHeaders);

  if (input.body !== undefined && typeof input.body !== "string") {
    throw new RemoteError("Invalid request body.", 400);
  }

  if (
    (method === "GET" || method === "HEAD") &&
    input.body !== undefined &&
    input.body.length > 0
  ) {
    throw new RemoteError(
      "Request body is not allowed for GET or HEAD requests.",
      400
    );
  }

  let bodyBuffer: Buffer | undefined;
  if (input.body !== undefined && input.body.length > 0) {
    const byteLength = Buffer.byteLength(input.body, "utf8");
    if (byteLength > MAX_REQUEST_BODY_BYTES) {
      throw new RemoteError("Request body exceeds the 1 MB limit.", 413);
    }
    bodyBuffer = Buffer.from(input.body, "utf8");
  }

  const lookupFn = deps?.lookup ?? defaultLookup;
  const nowFn = deps?.now ?? Date.now;
  const requestFn = deps?.requestFn ?? performPinnedRequest;

  const startTime = nowFn();
  const deadline = startTime + REMOTE_TIMEOUT_MS;
  const abortController = new AbortController();
  const timer = setTimeout(() => {
    abortController.abort();
  }, REMOTE_TIMEOUT_MS);

  try {
    const { res, finalMethod } = await runPinnedRedirectLoop({
      initialMethod: method,
      rawUrl: input.url,
      initialBodyBuffer: bodyBuffer,
      customHeaders,
      lookupFn,
      nowFn,
      requestFn,
      signal: abortController.signal,
      deadline,
    });

    const status = res.statusCode ?? 0;
    const statusText = res.statusMessage ?? "";
    const headers = normalizeResponseHeaders(res.headers);

    if (finalMethod === "HEAD" || status === 204 || status === 304) {
      res.resume();
      res.destroy();
      const durationMs = Math.max(0, Math.round(nowFn() - startTime));
      return {
        status,
        statusText,
        durationMs,
        sizeBytes: 0,
        headers,
        bodyText: "",
        isJson: false,
      };
    }

    const contentEncoding =
      typeof res.headers["content-encoding"] === "string"
        ? res.headers["content-encoding"]
        : undefined;
    const contentLength =
      typeof res.headers["content-length"] === "string"
        ? res.headers["content-length"]
        : undefined;

    const { bodyText, sizeBytes } = await readLimitedTextStream(
      res,
      contentEncoding,
      contentLength,
      abortController.signal
    );

    const durationMs = Math.max(0, Math.round(nowFn() - startTime));

    return {
      status,
      statusText,
      durationMs,
      sizeBytes,
      headers,
      bodyText,
      isJson: tryParseJson(bodyText),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJsonFromUrl(
  rawUrl: string,
  deps?: RemoteFetchDeps
): Promise<string> {
  const customHeaders = validateRemoteHeaders(deps?.customHeaders);
  const lookupFn = deps?.lookup ?? defaultLookup;
  const nowFn = deps?.now ?? Date.now;
  const requestFn = deps?.requestFn ?? performPinnedRequest;

  const startTime = nowFn();
  const deadline = startTime + REMOTE_TIMEOUT_MS;
  const abortController = new AbortController();
  const timer = setTimeout(() => {
    abortController.abort();
  }, REMOTE_TIMEOUT_MS);

  try {
    const { res } = await runPinnedRedirectLoop({
      initialMethod: "GET",
      rawUrl,
      customHeaders,
      lookupFn,
      nowFn,
      requestFn,
      signal: abortController.signal,
      deadline,
    });

    const status = res.statusCode ?? 0;
    if (status < 200 || status >= 300) {
      res.resume();
      res.destroy();
      throw new RemoteError(`Endpoint responded with HTTP ${status}.`, 422);
    }

    const contentEncoding =
      typeof res.headers["content-encoding"] === "string"
        ? res.headers["content-encoding"]
        : undefined;
    const contentLength =
      typeof res.headers["content-length"] === "string"
        ? res.headers["content-length"]
        : undefined;

    return await readLimitedJsonStream(
      res,
      contentEncoding,
      contentLength,
      abortController.signal
    );
  } finally {
    clearTimeout(timer);
  }
}
