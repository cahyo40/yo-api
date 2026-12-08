"use client";

import { useMemo, useState } from "react";

export type CsvTableProps = {
  csv: string;
  headers: string[];
};

type SortDirection = "none" | "asc" | "desc";

type SortState = {
  columnIndex: number | null;
  direction: SortDirection;
};

/**
 * Parses an RFC-4180 CSV string into records, handling quoted fields,
 * escaped `""` quotes, and embedded commas or newlines.
 */
function parseCsvRecords(csv: string): string[][] {
  if (!csv) return [];

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i];

    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (csv[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    records.push(row);
  }

  return records;
}

function isNumericValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !Number.isNaN(Number(trimmed));
}

function headersMatch(row: string[], headers: string[]): boolean {
  if (row.length !== headers.length) return false;
  for (let i = 0; i < headers.length; i += 1) {
    if (row[i] !== headers[i]) return false;
  }
  return true;
}

export function CsvTable({ csv, headers }: CsvTableProps) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState>({
    columnIndex: null,
    direction: "none",
  });

  const rows = useMemo(() => {
    const parsed = parseCsvRecords(csv);
    if (parsed.length === 0) return [];
    const dataRows =
      headers.length > 0 && headersMatch(parsed[0], headers)
        ? parsed.slice(1)
        : parsed;

    return dataRows.map((cells) =>
      headers.map((_, colIdx) => cells[colIdx] ?? "")
    );
  }, [csv, headers]);

  const numericColumns = useMemo(() => {
    return headers.map((_, colIdx) => {
      let hasValue = false;
      for (const row of rows) {
        const val = row[colIdx] ?? "";
        if (!val.trim()) continue;
        hasValue = true;
        if (!isNumericValue(val)) return false;
      }
      return hasValue;
    });
  }, [headers, rows]);

  const filteredRows = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return rows;
    return rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(trimmed))
    );
  }, [rows, query]);

  const sortedRows = useMemo(() => {
    if (sort.columnIndex === null || sort.direction === "none") {
      return filteredRows;
    }
    const colIdx = sort.columnIndex;
    const isNum = numericColumns[colIdx] ?? false;
    const multiplier = sort.direction === "asc" ? 1 : -1;

    return [...filteredRows].sort((a, b) => {
      const valA = a[colIdx] ?? "";
      const valB = b[colIdx] ?? "";
      const emptyA = valA.trim() === "";
      const emptyB = valB.trim() === "";

      if (emptyA && emptyB) return 0;
      if (emptyA) return 1;
      if (emptyB) return -1;

      if (isNum) {
        return (Number(valA) - Number(valB)) * multiplier;
      }
      return (
        valA.localeCompare(valB, undefined, {
          numeric: true,
          sensitivity: "base",
        }) * multiplier
      );
    });
  }, [filteredRows, numericColumns, sort]);

  function handleHeaderClick(colIdx: number) {
    setSort((prev) => {
      if (prev.columnIndex !== colIdx) {
        return { columnIndex: colIdx, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { columnIndex: colIdx, direction: "desc" };
      }
      if (prev.direction === "desc") {
        return { columnIndex: null, direction: "none" };
      }
      return { columnIndex: colIdx, direction: "asc" };
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      {/* Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 py-2">
        <div className="relative flex-1 max-w-xs">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted"
          >
            <circle
              cx="7"
              cy="7"
              r="4.5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M10.5 10.5L13.5 13.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter rows…"
            aria-label="Filter CSV rows"
            className="h-7 w-full rounded border border-border bg-bg pr-2.5 pl-8 text-xs text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted">
          {filteredRows.length} / {rows.length} rows
        </span>
      </div>

      {/* Table or empty filter state */}
      {sortedRows.length === 0 && query.trim() !== "" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5 px-4 py-8 text-center">
          <p className="text-xs text-muted">No rows match your filter.</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="h-7 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-left font-mono text-xs">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr className="border-b border-border">
                {headers.map((header, colIdx) => {
                  const isSorted =
                    sort.columnIndex === colIdx && sort.direction !== "none";
                  const ariaSort = isSorted
                    ? sort.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none";
                  const isNum = numericColumns[colIdx] ?? false;

                  return (
                    <th
                      key={`${colIdx}-${header}`}
                      scope="col"
                      aria-sort={ariaSort}
                      className="border-r border-border/60 p-0 last:border-r-0"
                    >
                      <button
                        type="button"
                        onClick={() => handleHeaderClick(colIdx)}
                        className={`flex h-8 w-full items-center gap-1.5 px-3 text-left text-[11px] font-medium whitespace-nowrap transition-[color,background-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                          isSorted ? "text-accent" : "text-fg"
                        } ${isNum ? "justify-end" : "justify-between"}`}
                      >
                        <span className="truncate">{header}</span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 12 12"
                          fill="none"
                          className={`size-3 shrink-0 transition-[opacity] duration-120 ${
                            isSorted
                              ? "text-accent opacity-100"
                              : "text-muted opacity-40"
                          }`}
                        >
                          {isSorted && sort.direction === "asc" ? (
                            <path
                              d="M3 7.5L6 4.5L9 7.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : isSorted && sort.direction === "desc" ? (
                            <path
                              d="M3 4.5L6 7.5L9 4.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          ) : (
                            <>
                              <path
                                d="M3.5 4.75L6 2.25L8.5 4.75"
                                stroke="currentColor"
                                strokeWidth="1.25"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M3.5 7.25L6 9.75L8.5 7.25"
                                stroke="currentColor"
                                strokeWidth="1.25"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </>
                          )}
                        </svg>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {sortedRows.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className="transition-[background-color] duration-120 hover:bg-surface-2/50"
                >
                  {headers.map((_, colIdx) => {
                    const cell = row[colIdx] ?? "";
                    const isEmpty = cell.trim() === "";
                    const isNum = numericColumns[colIdx] ?? false;

                    return (
                      <td
                        key={colIdx}
                        className={`max-w-[320px] truncate border-r border-border/40 px-3 py-1.5 align-top last:border-r-0 ${
                          isNum ? "text-right tabular-nums" : "text-left"
                        } ${isEmpty ? "text-muted/50" : "text-fg"}`}
                        title={isEmpty ? undefined : cell}
                      >
                        {isEmpty ? "—" : cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
