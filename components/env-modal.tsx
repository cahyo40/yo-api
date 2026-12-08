"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Environment, EnvironmentVariable } from "@/lib/types";

export type EnvModalProps = {
  open: boolean;
  environments: Environment[];
  activeEnvId: string | null;
  onSelectEnv: (id: string | null) => void;
  onCreateEnv: (name: string) => void;
  onRenameEnv: (id: string, name: string) => void;
  onDeleteEnv: (id: string) => void;
  onSaveVariables: (envId: string, variables: EnvironmentVariable[]) => void;
  onClearLocalData: () => void;
  onClose: () => void;
};

function makeVarId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `var-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function EnvModal(props: EnvModalProps) {
  if (!props.open) return null;
  return <EnvModalContent {...props} />;
}

function EnvModalContent({
  environments,
  activeEnvId,
  onSelectEnv,
  onCreateEnv,
  onRenameEnv,
  onDeleteEnv,
  onSaveVariables,
  onClearLocalData,
  onClose,
}: EnvModalProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(
    () => activeEnvId ?? environments[0]?.id ?? null
  );
  const [newEnvName, setNewEnvName] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const selectedEnv =
    environments.find((env) => env.id === selectedId) ??
    environments[0] ??
    null;

  useEffect(() => {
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
  }, [onClose]);

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newEnvName.trim();
    if (!trimmed) return;
    onCreateEnv(trimmed);
    setNewEnvName("");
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
        className="flex max-h-[85dvh] w-full max-w-2xl flex-col rounded border border-border bg-surface shadow-[0_24px_48px_-12px_rgba(0,0,0,0.75)]"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="inline-block size-2 rounded-full bg-accent"
            />
            <h2 id={titleId} className="text-sm font-medium text-fg">
              Environments
            </h2>
            <span className="rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted">
              {environments.length}
            </span>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close environments dialog"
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

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border overflow-hidden md:grid-cols-[210px_minmax(0,1fr)] md:divide-x md:divide-y-0">
          {/* Left column: environment list & creator */}
          <div className="flex min-h-0 flex-col bg-bg/40">
            <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-1">
              <button
                type="button"
                onClick={() => onSelectEnv(null)}
                className={`relative flex h-8 w-full items-center justify-between rounded px-2.5 text-left text-xs transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                  activeEnvId === null
                    ? "bg-surface-2 text-fg"
                    : "text-muted hover:bg-surface-2/60 hover:text-fg"
                }`}
              >
                {activeEnvId === null && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1 left-0 w-0.5 rounded-sm bg-accent"
                  />
                )}
                <span>No environment</span>
                {activeEnvId === null && (
                  <span className="font-mono text-[10px] text-accent">
                    active
                  </span>
                )}
              </button>

              {environments.map((env) => {
                const isEditing = selectedEnv?.id === env.id;
                const isActive = activeEnvId === env.id;

                return (
                  <button
                    key={env.id}
                    type="button"
                    onClick={() => setSelectedId(env.id)}
                    className={`relative flex h-8 w-full items-center justify-between gap-2 rounded px-2.5 text-left text-xs transition-[color,background-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                      isEditing
                        ? "bg-surface-2 text-fg"
                        : "text-muted hover:bg-surface-2/60 hover:text-fg"
                    }`}
                  >
                    {isEditing && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-1 left-0 w-0.5 rounded-sm bg-accent"
                      />
                    )}
                    <span className="truncate">{env.name}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {isActive && (
                        <span
                          title="Active environment"
                          className="inline-block size-1.5 rounded-full bg-accent"
                        />
                      )}
                      <span className="font-mono text-[10px] tabular-nums text-muted">
                        {env.variables.length}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="shrink-0 border-t border-border p-2.5 space-y-1.5"
            >
              <label
                htmlFor="new-env-name"
                className="block text-[11px] font-medium uppercase tracking-wider text-muted"
              >
                New environment
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="new-env-name"
                  type="text"
                  value={newEnvName}
                  onChange={(e) => setNewEnvName(e.target.value)}
                  placeholder="Production"
                  className="h-7 min-w-0 flex-1 rounded border border-border bg-bg px-2 text-xs text-fg placeholder:text-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                />
                <button
                  type="submit"
                  disabled={!newEnvName.trim()}
                  className="h-7 shrink-0 rounded bg-accent px-2.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  + Add
                </button>
              </div>
            </form>
          </div>

          {/* Right column: selected environment editor */}
          <div className="flex min-h-0 flex-col overflow-hidden">
            {selectedEnv ? (
              <SelectedEnvEditor
                key={selectedEnv.id}
                env={selectedEnv}
                isActive={activeEnvId === selectedEnv.id}
                onToggleActive={() =>
                  onSelectEnv(
                    activeEnvId === selectedEnv.id ? null : selectedEnv.id
                  )
                }
                onRenameEnv={(name) => onRenameEnv(selectedEnv.id, name)}
                onDeleteEnv={() => onDeleteEnv(selectedEnv.id)}
                onSaveVariables={(vars) => onSaveVariables(selectedEnv.id, vars)}
              />
            ) : (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted">
                Create an environment on the left to store reusable variables.
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-bg/40 px-4 py-3">
          <p className="text-[11px] text-muted">
            Variables stay in your browser localStorage and resolve{" "}
            <code className="font-mono text-fg">{"{{key}}"}</code> before
            sending.
          </p>
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearLocalData();
                    setConfirmClear(false);
                  }}
                  className="h-8 rounded bg-danger px-2.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  Confirm clear all?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-8 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-8 rounded border border-danger/40 bg-danger/10 px-3 text-xs font-medium text-danger transition-[opacity,background-color] duration-120 hover:bg-danger/20 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              >
                Clear local data
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded bg-accent px-3.5 text-xs font-medium text-bg transition-[opacity] duration-120 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SelectedEnvEditor({
  env,
  isActive,
  onToggleActive,
  onRenameEnv,
  onDeleteEnv,
  onSaveVariables,
}: {
  env: Environment;
  isActive: boolean;
  onToggleActive: () => void;
  onRenameEnv: (name: string) => void;
  onDeleteEnv: () => void;
  onSaveVariables: (variables: EnvironmentVariable[]) => void;
}) {
  const [renameDraft, setRenameDraft] = useState(env.name);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [varsLocal, setVarsLocal] = useState<EnvironmentVariable[]>(env.variables);

  function updateVar(varId: string, patch: Partial<EnvironmentVariable>) {
    setVarsLocal((prev) => {
      const next = prev.map((v) => (v.id === varId ? { ...v, ...patch } : v));
      queueMicrotask(() => onSaveVariables(next));
      return next;
    });
  }

  function addVariable() {
    const newVar: EnvironmentVariable = {
      id: makeVarId(),
      key: "",
      value: "",
      secret: false,
      enabled: true,
    };
    setVarsLocal((prev) => {
      const next = [...prev, newVar];
      queueMicrotask(() => onSaveVariables(next));
      return next;
    });
  }

  function removeVariable(varId: string) {
    setVarsLocal((prev) => {
      const next = prev.filter((v) => v.id !== varId);
      queueMicrotask(() => onSaveVariables(next));
      return next;
    });
  }

  function commitRename() {
    const trimmed = renameDraft.trim();
    if (trimmed && trimmed !== env.name) {
      onRenameEnv(trimmed);
    } else {
      setRenameDraft(env.name);
    }
  }

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitRename();
              }
            }}
            aria-label="Environment name"
            className="h-7 min-w-0 flex-1 rounded border border-border bg-bg px-2.5 text-xs font-medium text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          />
          <button
            type="button"
            onClick={onToggleActive}
            className={`h-7 shrink-0 rounded border px-2.5 text-xs font-medium transition-[color,background-color,border-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
              isActive
                ? "border-accent/40 bg-accent/15 text-accent"
                : "border-border bg-transparent text-fg hover:bg-surface-2"
            }`}
          >
            {isActive ? "Active" : "Set active"}
          </button>
          <button
            type="button"
            onClick={onDeleteEnv}
            aria-label={`Delete ${env.name}`}
            title="Delete environment"
            className="flex size-7 shrink-0 items-center justify-center rounded border border-border text-muted transition-[color,background-color,border-color] duration-120 hover:border-danger/40 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              className="size-3.5"
            >
              <path
                d="M3 4.5H13M6 4.5V3H10V4.5M5 4.5V12.5H11V4.5"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Variable rows */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {varsLocal.length === 0 ? (
          <div className="rounded border border-dashed border-border px-3 py-6 text-center text-xs text-muted">
            No variables yet. Add one below and reference it with{" "}
            <code className="font-mono text-fg">{"{{key}}"}</code>.
          </div>
        ) : (
          varsLocal.map((item) => {
            const isHidden = Boolean(item.secret) && !revealedIds[item.id];
            return (
              <div key={item.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={item.enabled}
                  onChange={(e) =>
                    updateVar(item.id, { enabled: e.target.checked })
                  }
                  aria-label={`Enable ${item.key || "variable"}`}
                  className="size-3.5 shrink-0 accent-[#C9F65A] focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                />
                <input
                  type="text"
                  value={item.key}
                  onChange={(e) => updateVar(item.id, { key: e.target.value })}
                  placeholder="BASE_URL"
                  aria-label="Variable key"
                  spellCheck={false}
                  className="h-7 w-32 shrink-0 rounded border border-border bg-bg px-2 font-mono text-xs text-fg placeholder:text-muted/50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                />
                <div className="relative flex min-w-0 flex-1 items-center">
                  <input
                    type={isHidden ? "password" : "text"}
                    value={item.value}
                    onChange={(e) =>
                      updateVar(item.id, { value: e.target.value })
                    }
                    placeholder="https://api.example.com"
                    aria-label="Variable value"
                    spellCheck={false}
                    className="h-7 w-full rounded border border-border bg-bg pr-7 pl-2 font-mono text-xs text-fg placeholder:text-muted/50 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  />
                  {item.secret && (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      aria-label={isHidden ? "Show value" : "Hide value"}
                      title={isHidden ? "Show value" : "Hide value"}
                      className="absolute right-1 flex size-5 items-center justify-center rounded-sm text-muted transition-[color] duration-120 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-1"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        fill="none"
                        className="size-3.5"
                      >
                        <path
                          d="M1.5 8C2.8 5.2 5.2 3.8 8 3.8C10.8 3.8 13.2 5.2 14.5 8C13.2 10.8 10.8 12.2 8 12.2C5.2 12.2 2.8 10.8 1.5 8Z"
                          stroke="currentColor"
                          strokeWidth="1.25"
                        />
                        <circle
                          cx="8"
                          cy="8"
                          r="1.75"
                          stroke="currentColor"
                          strokeWidth="1.25"
                        />
                      </svg>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateVar(item.id, { secret: !item.secret })
                  }
                  aria-pressed={Boolean(item.secret)}
                  aria-label="Toggle secret mask"
                  title={
                    item.secret
                      ? "Secret masked (click to unmark)"
                      : "Mark as secret"
                  }
                  className={`flex size-7 shrink-0 items-center justify-center rounded border transition-[color,background-color,border-color] duration-120 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
                    item.secret
                      ? "border-accent/40 bg-accent/10 text-accent"
                      : "border-border bg-transparent text-muted hover:bg-surface-2 hover:text-fg"
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="size-3.5"
                  >
                    <rect
                      x="3.5"
                      y="7.5"
                      width="9"
                      height="6"
                      rx="1"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    />
                    <path
                      d="M5.5 7.5V5.5C5.5 4.1 6.6 3 8 3C9.4 3 10.5 4.1 10.5 5.5V7.5"
                      stroke="currentColor"
                      strokeWidth="1.25"
                    />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={() => removeVariable(item.id)}
                  aria-label="Remove variable"
                  className="flex size-7 shrink-0 items-center justify-center rounded border border-transparent text-muted transition-[color,background-color] duration-120 hover:bg-danger/10 hover:text-danger focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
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
                      strokeWidth="1.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Add variable & save bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <button
          type="button"
          onClick={addVariable}
          className="h-7 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          + Add variable
        </button>
        <button
          type="button"
          onClick={() => onSaveVariables(varsLocal)}
          className="h-7 rounded border border-border bg-surface-2 px-2.5 text-xs font-medium text-fg transition-[color,background-color,border-color] duration-120 hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          Save variables
        </button>
      </div>
    </>
  );
}
