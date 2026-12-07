export type CsvConversionResult =
  | {
      ok: true;
      csv: string;
      headers: string[];
      rowCount: number;
      columnCount: number;
      sourcePath: string | null;
    }
  | {
      ok: false;
      error: string;
    };

const PREFERRED_ARRAY_KEYS = [
  "data",
  "items",
  "results",
  "records",
  "rows",
  "entries",
  "list",
  "users",
  "posts",
  "products",
  "orders",
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str: string;
  if (typeof value === "string") {
    str = value;
  } else if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    str = String(value);
  } else {
    str = JSON.stringify(value);
  }

  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function flattenRecord(
  obj: Record<string, unknown>,
  prefix = "",
  depth = 0,
  out: Record<string, unknown> = {}
): Record<string, unknown> {
  for (const [key, val] of Object.entries(obj)) {
    const colKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(val) && depth < 6) {
      const entries = Object.entries(val);
      if (entries.length === 0) {
        out[colKey] = "";
      } else {
        flattenRecord(val, colKey, depth + 1, out);
      }
    } else if (Array.isArray(val)) {
      const allPrimitive = val.every(
        (item) =>
          item === null ||
          item === undefined ||
          typeof item === "string" ||
          typeof item === "number" ||
          typeof item === "boolean"
      );
      out[colKey] = allPrimitive
        ? val.map((item) => (item == null ? "" : String(item))).join("; ")
        : JSON.stringify(val);
    } else {
      out[colKey] = val;
    }
  }
  return out;
}

function pickDataset(parsed: unknown): {
  rows: Record<string, unknown>[];
  sourcePath: string | null;
} | null {
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { rows: [], sourcePath: null };
    }
    if (parsed.every(isPlainObject)) {
      return { rows: parsed, sourcePath: null };
    }
    return {
      rows: parsed.map((item) =>
        isPlainObject(item) ? item : { value: item }
      ),
      sourcePath: null,
    };
  }

  if (isPlainObject(parsed)) {
    // Check preferred wrapper keys first (e.g., { data: [...], meta: {...} })
    for (const key of PREFERRED_ARRAY_KEYS) {
      const candidate = parsed[key];
      if (
        Array.isArray(candidate) &&
        candidate.length > 0 &&
        candidate.some(isPlainObject)
      ) {
        return {
          rows: candidate.map((item) =>
            isPlainObject(item) ? item : { value: item }
          ),
          sourcePath: key,
        };
      }
    }

    // Fallback: pick the largest array-of-objects property if present
    let bestKey: string | null = null;
    let bestArr: unknown[] | null = null;
    for (const [key, val] of Object.entries(parsed)) {
      if (
        Array.isArray(val) &&
        val.length > 0 &&
        val.some(isPlainObject) &&
        (!bestArr || val.length > bestArr.length)
      ) {
        bestKey = key;
        bestArr = val;
      }
    }
    if (bestKey && bestArr) {
      return {
        rows: bestArr.map((item) =>
          isPlainObject(item) ? item : { value: item }
        ),
        sourcePath: bestKey,
      };
    }

    return { rows: [parsed], sourcePath: null };
  }

  return { rows: [{ value: parsed }], sourcePath: null };
}

export function jsonToCsv(rawJson: string): CsvConversionResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Response is not valid JSON." };
  }

  const dataset = pickDataset(parsed);
  if (!dataset || dataset.rows.length === 0) {
    return { ok: false, error: "No rows available to convert to CSV." };
  }

  const flattenedRows = dataset.rows.map((row) => flattenRecord(row));
  const headerSet = new Set<string>();
  for (const row of flattenedRows) {
    for (const key of Object.keys(row)) {
      headerSet.add(key);
    }
  }

  const headers = Array.from(headerSet);
  if (headers.length === 0) {
    return { ok: false, error: "No columns found in JSON data." };
  }

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];
  for (const row of flattenedRows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(","));
  }

  return {
    ok: true,
    csv: lines.join("\r\n"),
    headers,
    rowCount: flattenedRows.length,
    columnCount: headers.length,
    sourcePath: dataset.sourcePath,
  };
}

export function deriveCsvFilename(url: string, fallbackName = "endpoint-data"): string {
  try {
    const parsed = new URL(url.trim());
    const segments = parsed.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    const last = segments[segments.length - 1];
    if (last) {
      const cleaned = last
        .replace(/\.(json|xml|txt)$/i, "")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (cleaned) return `${cleaned}.csv`;
    }
  } catch {
    // Ignore invalid URL and use fallback
  }
  const safeFallback = fallbackName
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${safeFallback || "endpoint-data"}.csv`;
}
