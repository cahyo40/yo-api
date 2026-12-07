"use client";

import { useMemo, useState } from "react";
import type { LanguageInfo } from "@/lib/types";
import { groupLanguages } from "@/lib/languages";

export type LanguageSidebarProps = {
  languages: LanguageInfo[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedLangId: string;
  onSelectLang: (langId: string) => void;
  activeLanguage: LanguageInfo | undefined;
  modifiedOptionsCount: number;
  onOpenOptions: () => void;
};

export function LanguageSidebar({
  languages,
  loading,
  error,
  onRetry,
  selectedLangId,
  onSelectLang,
  activeLanguage,
  modifiedOptionsCount,
  onOpenOptions,
}: LanguageSidebarProps) {
  const [query, setQuery] = useState("");

  const { popular, rest } = useMemo(
    () => groupLanguages(languages, query),
    [languages, query]
  );

  const hasResults = popular.length > 0 || rest.length > 0;

  return (
    <aside
      aria-label="Target languages and options"
      className="hidden min-h-0 border-r border-border bg-surface lg:flex lg:flex-col"
    >
      {/* Search bar (aligned h-11 with input/output panel headers) */}
      <div className="flex h-11 shrink-0 items-center border-b border-border px-2.5">
        <div className="relative w-full">
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted"
          >
            <circle
              cx="7"
              cy="7"
              r="4.75"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M10.75 10.75L14 14"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search languages"
            aria-label="Search languages"
            className="h-8 w-full rounded border border-border bg-bg pr-2.5 pl-8 text-xs text-fg placeholder:text-muted transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
        </div>
      </div>

      {/* Scrollable language catalog */}
      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        {loading ? (
          <p className="px-3 py-2 text-xs text-muted">Loading languages…</p>
        ) : error ? (
          <div className="flex flex-col items-start gap-2 px-3 py-2">
            <p role="alert" className="text-xs text-danger">
              Failed to load languages.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="h-7 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Retry
            </button>
          </div>
        ) : !hasResults ? (
          <p className="px-3 py-2 text-xs text-muted">No matching languages.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {popular.length > 0 && (
              <div>
                <h2 className="px-3 pb-1 text-[11px] font-medium tracking-wider text-muted uppercase">
                  Popular
                </h2>
                <ul className="flex flex-col">
                  {popular.map((item) => {
                    const isSelected = item.id === selectedLangId;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectLang(item.id)}
                          aria-current={isSelected ? "true" : undefined}
                          className={`relative flex h-9 w-full items-center justify-between px-3 text-left text-sm transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                            isSelected
                              ? "bg-surface-2 font-medium text-fg"
                              : "text-muted hover:bg-surface-2/60 hover:text-fg"
                          }`}
                        >
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 left-0 w-0.5 bg-accent"
                            />
                          )}
                          <span className="truncate">{item.displayName}</span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] text-muted">
                            {item.extension}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {rest.length > 0 && (
              <div>
                <h2 className="px-3 pb-1 text-[11px] font-medium tracking-wider text-muted uppercase">
                  All
                </h2>
                <ul className="flex flex-col">
                  {rest.map((item) => {
                    const isSelected = item.id === selectedLangId;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onSelectLang(item.id)}
                          aria-current={isSelected ? "true" : undefined}
                          className={`relative flex h-9 w-full items-center justify-between px-3 text-left text-sm transition-[color,background-color,opacity] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2 ${
                            isSelected
                              ? "bg-surface-2 font-medium text-fg"
                              : "text-muted hover:bg-surface-2/60 hover:text-fg"
                          }`}
                        >
                          {isSelected && (
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-0 left-0 w-0.5 bg-accent"
                            />
                          )}
                          <span className="truncate">{item.displayName}</span>
                          <span className="ml-2 shrink-0 font-mono text-[11px] text-muted">
                            {item.extension}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop options dialog trigger */}
      {activeLanguage && (
        <div className="shrink-0 border-t border-border bg-surface p-2.5">
          <button
            type="button"
            onClick={onOpenOptions}
            className="flex h-9 w-full items-center justify-between gap-2 rounded border border-border bg-bg px-3 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <span className="truncate">
              Options: {activeLanguage.displayName} (
              {activeLanguage.options.length})
            </span>
            {modifiedOptionsCount > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-accent/15 px-1.5 py-0.5 font-mono text-[10px] text-accent">
                {modifiedOptionsCount}
              </span>
            ) : (
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                fill="none"
                className="size-3.5 shrink-0 text-muted"
              >
                <path
                  d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <circle cx="5.5" cy="4.5" r="1.2" fill="currentColor" />
                <circle cx="10.5" cy="8" r="1.2" fill="currentColor" />
                <circle cx="6.5" cy="11.5" r="1.2" fill="currentColor" />
              </svg>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
