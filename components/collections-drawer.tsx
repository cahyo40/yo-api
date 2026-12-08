"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  CollectionFolder,
  HttpMethod,
  RequestHistoryItem,
  SavedRequest,
} from "@/lib/types";

export type CollectionsDrawerProps = {
  open: boolean;
  collections: CollectionFolder[];
  history: RequestHistoryItem[];
  onClose: () => void;
  onLoadRequest: (req: SavedRequest) => void;
  onLoadHistoryItem: (item: RequestHistoryItem) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onDeleteRequest: (folderId: string, requestId: string) => void;
  onClearHistory: () => void;
  onExportWorkspace: () => void;
  onExportPostman: (folder: CollectionFolder) => void;
  onImportFile: (
    rawJson: string
  ) => { ok: true; message: string } | { ok: false; error: string };
};

type DrawerTab = "collections" | "history";

function methodBadgeClasses(method: HttpMethod): string {
  switch (method) {
    case "GET":
      return "border-accent/40 bg-accent/10 text-accent";
    case "POST":
      return "border-amber-400/40 bg-amber-400/10 text-amber-300";
    case "PUT":
    case "PATCH":
      return "border-sky-400/40 bg-sky-400/10 text-sky-300";
    case "DELETE":
      return "border-danger/40 bg-danger/10 text-danger";
    default:
      return "border-border bg-surface-2 text-muted";
  }
}

function statusBadgeClasses(status: number): string {
  if (status >= 200 && status < 300) {
    return "border-accent/40 bg-accent/10 text-accent";
  }
  if (status >= 400 && status < 500) {
    return "border-amber-400/40 bg-amber-400/10 text-amber-300";
  }
  if (status >= 500 || status === 0) {
    return "border-danger/40 bg-danger/10 text-danger";
  }
  return "border-border bg-surface-2 text-muted";
}

function formatClockTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function CollectionsDrawer({
  open,
  collections,
  history,
  onClose,
  onLoadRequest,
  onLoadHistoryItem,
  onCreateFolder,
  onDeleteFolder,
  onDeleteRequest,
  onClearHistory,
  onExportWorkspace,
  onExportPostman,
  onImportFile,
}: CollectionsDrawerProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [activeTab, setActiveTab] = useState<DrawerTab>("collections");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [importNotice, setImportNotice] = useState<
    { kind: "ok"; text: string } | { kind: "error"; text: string } | null
  >(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const timer = setTimeout(() => {
      closeBtnRef.current?.focus();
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
  }, [open, onClose]);

  const filteredCollections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return collections;
    return collections
      .map((folder) => {
        const folderMatches = folder.name.toLowerCase().includes(q);
        const items = folderMatches
          ? folder.items
          : folder.items.filter(
              (item) =>
                item.name.toLowerCase().includes(q) ||
                item.url.toLowerCase().includes(q) ||
                item.method.toLowerCase().includes(q)
            );
        if (!folderMatches && items.length === 0) return null;
        return { ...folder, items };
      })
      .filter((f): f is CollectionFolder => f !== null);
  }, [collections, searchQuery]);

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => b.timestamp - a.timestamp),
    [history]
  );

  if (!open) return null;

  function handleCreateFolderSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setNewFolderName("");
    setShowFolderForm(false);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const result = onImportFile(text);
      if (result.ok) {
        setImportNotice({ kind: "ok", text: result.message });
      } else {
        setImportNotice({ kind: "error", text: result.error });
      }
    } catch {
      setImportNotice({ kind: "error", text: "Could not read selected file." });
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-bg/75 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-y-0 left-0 z-40 flex w-full max-w-sm flex-col border-r border-border bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-full bg-accent"
            />
            <h2 id={titleId} className="text-sm font-medium text-fg">
              Workspace
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close workspace drawer"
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

        {/* Tabs */}
        <div className="shrink-0 border-b border-border px-3 py-2">
          <div
            role="tablist"
            aria-label="Workspace sections"
            className="inline-flex w-full rounded border border-border bg-bg p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "collections"}
              onClick={() => setActiveTab("collections")}
              className={`h-7 flex-1 rounded-sm px-2.5 text-xs font-medium transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                activeTab === "collections"
                  ? "bg-surface-2 text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              Collections
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => setActiveTab("history")}
              className={`h-7 flex-1 rounded-sm px-2.5 text-xs font-medium tabular-nums transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                activeTab === "history"
                  ? "bg-surface-2 text-fg"
                  : "text-muted hover:text-fg"
              }`}
            >
              History ({history.length})
            </button>
          </div>
        </div>

        {activeTab === "collections" ? (
          <>
            {/* Search & + Folder */}
            <div className="shrink-0 space-y-2 border-b border-border px-3 py-2.5">
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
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
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search saved requests"
                    aria-label="Search saved requests"
                    className="h-7 w-full rounded border border-border bg-bg pr-2.5 pl-8 text-xs text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFolderForm((v) => !v)}
                  className="h-7 shrink-0 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  + Folder
                </button>
              </div>

              {showFolderForm && (
                <form
                  onSubmit={handleCreateFolderSubmit}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Folder name"
                    aria-label="New folder name"
                    autoFocus
                    className="h-7 min-w-0 flex-1 rounded border border-border bg-bg px-2.5 text-xs text-fg placeholder:text-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  />
                  <button
                    type="submit"
                    disabled={!newFolderName.trim()}
                    className="h-7 shrink-0 rounded bg-accent px-2.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFolderForm(false);
                      setNewFolderName("");
                    }}
                    className="h-7 shrink-0 rounded border border-border bg-transparent px-2 text-xs text-muted transition-[color,background-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            {/* Folders list */}
            <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1.5">
              {filteredCollections.length === 0 ? (
                <div className="px-3 py-8 text-center text-xs text-muted">
                  {collections.length === 0
                    ? "No collections yet. Save a request or create a folder."
                    : "No saved requests match your search."}
                </div>
              ) : (
                filteredCollections.map((folder) => (
                  <details
                    key={folder.id}
                    open
                    className="group rounded border border-border bg-bg/50"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium text-fg transition-[background-color] duration-120 hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 12 12"
                          fill="none"
                          className="size-3 shrink-0 text-muted transition-transform duration-120 group-open:rotate-90"
                        >
                          <path
                            d="M4.5 2.5L8 6L4.5 9.5"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="truncate">{folder.name}</span>
                        <span className="font-mono text-[10px] tabular-nums text-muted">
                          ({folder.items.length})
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onExportPostman(folder);
                          }}
                          aria-label={`Export ${folder.name} as Postman JSON`}
                          title="Export Postman collection"
                          className="flex size-6 items-center justify-center rounded-sm text-muted transition-[color,background-color] duration-120 hover:bg-surface-2 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            fill="none"
                            className="size-3.5"
                          >
                            <path
                              d="M8 2.5V9.5M8 9.5L5.25 6.75M8 9.5L10.75 6.75M3 11.5V13H13V11.5"
                              stroke="currentColor"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onDeleteFolder(folder.id);
                          }}
                          aria-label={`Delete folder ${folder.name}`}
                          title="Delete folder"
                          className="flex size-6 items-center justify-center rounded-sm text-muted transition-[color,background-color] duration-120 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            fill="none"
                            className="size-3.5"
                          >
                            <path
                              d="M3.5 4.5H12.5M6 4.5V3H10V4.5M5 4.5V12.5H11V4.5"
                              stroke="currentColor"
                              strokeWidth="1.3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      </div>
                    </summary>

                    <div className="divide-y divide-border/50 border-t border-border/70">
                      {folder.items.length === 0 ? (
                        <p className="px-3 py-2 text-[11px] text-muted">
                          Empty folder
                        </p>
                      ) : (
                        folder.items.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center gap-1.5 px-2 py-1.5 transition-[background-color] duration-120 hover:bg-surface-2/60"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onLoadRequest(req);
                                onClose();
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                            >
                              <span
                                className={`inline-flex h-4.5 w-11 shrink-0 items-center justify-center rounded-sm border font-mono text-[10px] font-medium ${methodBadgeClasses(
                                  req.method
                                )}`}
                              >
                                {req.method}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-medium text-fg">
                                  {req.name}
                                </p>
                                <p className="truncate font-mono text-[11px] text-muted">
                                  {req.url}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDeleteRequest(folder.id, req.id)
                              }
                              aria-label={`Delete request ${req.name}`}
                              className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted transition-[color,background-color] duration-120 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                            >
                              <svg
                                aria-hidden="true"
                                viewBox="0 0 16 16"
                                fill="none"
                                className="size-3"
                              >
                                <path
                                  d="M4 4L12 12M12 4L4 12"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </details>
                ))
              )}
            </div>

            {/* Footer actions */}
            <div className="shrink-0 space-y-2 border-t border-border bg-bg/40 p-3">
              {importNotice && (
                <div
                  role={importNotice.kind === "error" ? "alert" : "status"}
                  className={`rounded border px-2.5 py-1.5 text-[11px] ${
                    importNotice.kind === "error"
                      ? "border-danger/40 bg-danger/10 text-danger"
                      : "border-accent/40 bg-accent/10 text-accent"
                  }`}
                >
                  {importNotice.text}
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Import JSON or Postman file"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 flex-1 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  Import JSON / Postman
                </button>
                <button
                  type="button"
                  onClick={onExportWorkspace}
                  className="h-8 shrink-0 rounded border border-border bg-surface-2 px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  Export Workspace
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* History list */}
            <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-border/60">
              {sortedHistory.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted">
                  No request history yet. Send a request to record it here.
                </div>
              ) : (
                sortedHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onLoadHistoryItem(item);
                      onClose();
                    }}
                    className="flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-[background-color] duration-120 hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-4.5 w-11 items-center justify-center rounded-sm border font-mono text-[10px] font-medium ${methodBadgeClasses(
                            item.method
                          )}`}
                        >
                          {item.method}
                        </span>
                        <span
                          className={`inline-flex h-4.5 items-center rounded-sm border px-1.5 font-mono text-[10px] tabular-nums ${statusBadgeClasses(
                            item.status
                          )}`}
                        >
                          {item.status || "ERR"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[10px] tabular-nums text-muted">
                        <span>{item.durationMs} ms</span>
                        <span>{formatClockTime(item.timestamp)}</span>
                      </div>
                    </div>
                    <p
                      className="truncate font-mono text-[11px] text-fg"
                      title={item.url}
                    >
                      {item.url}
                    </p>
                  </button>
                ))
              )}
            </div>

            {sortedHistory.length > 0 && (
              <div className="shrink-0 border-t border-border bg-bg/40 p-3">
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="h-8 w-full rounded border border-danger/40 bg-danger/10 px-3 text-xs font-medium text-danger transition-[opacity,background-color] duration-120 hover:bg-danger/20 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  Clear history
                </button>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
