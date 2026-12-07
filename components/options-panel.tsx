"use client";

import { useId } from "react";
import type { OptionDef } from "@/lib/types";

export type OptionsPanelProps = {
  optionsDef: OptionDef[];
  values: Record<string, boolean | string>;
  onChange: (
    name: string,
    value: boolean | string | undefined,
    immediate: boolean
  ) => void;
  onReset: () => void;
};

export function OptionsPanel({
  optionsDef,
  values,
  onChange,
  onReset,
}: OptionsPanelProps) {
  const idPrefix = useId();

  if (optionsDef.length === 0) {
    return (
      <p className="py-2 text-xs text-muted">No options available.</p>
    );
  }

  const modifiedCount = Object.keys(values).length;

  return (
    <div className="flex flex-col gap-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono text-muted">
          {modifiedCount > 0 ? `${modifiedCount} modified` : ""}
        </span>
        <button
          type="button"
          onClick={onReset}
          disabled={modifiedCount === 0}
          className="h-7 rounded border border-border bg-transparent px-2.5 text-xs font-medium text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          Reset options
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        {optionsDef.map((def) => {
          const controlId = `${idPrefix}-${def.name}`;
          const hasOverride = Object.hasOwn(values, def.name);
          const currentValue = hasOverride ? values[def.name] : def.defaultValue;

          if (def.optionType === "boolean") {
            const defaultBool = Boolean(def.defaultValue);
            const checked = Boolean(currentValue);
            return (
              <label
                key={def.name}
                htmlFor={controlId}
                className="flex min-h-8 cursor-pointer items-start gap-2.5 py-1 text-xs leading-5 text-fg select-none"
              >
                <span className="relative mt-0.5 inline-flex size-4 shrink-0 items-center justify-center">
                  <input
                    id={controlId}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked;
                      onChange(
                        def.name,
                        next === defaultBool ? undefined : next,
                        true
                      );
                    }}
                    className="peer size-4 appearance-none rounded-sm border border-border bg-bg transition-[background-color,border-color] duration-120 hover:border-muted/70 checked:border-accent checked:bg-accent focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                  />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 12 12"
                    fill="none"
                    className="pointer-events-none absolute size-2.5 text-bg opacity-0 peer-checked:opacity-100"
                  >
                    <path
                      d="M2.25 6.25L4.75 8.75L9.75 3.25"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className={hasOverride ? "text-fg" : "text-fg/90"}>
                  {def.description}
                </span>
              </label>
            );
          }

          if (def.optionType === "enum") {
            const defaultStr =
              typeof def.defaultValue === "string" ? def.defaultValue : "";
            const selectedStr =
              typeof currentValue === "string" ? currentValue : defaultStr;
            const choices = def.values ?? [];

            return (
              <div key={def.name} className="flex flex-col gap-1">
                <label
                  htmlFor={controlId}
                  className="text-xs leading-4 text-muted"
                >
                  {def.description}
                </label>
                <select
                  id={controlId}
                  value={selectedStr}
                  onChange={(e) => {
                    const next = e.target.value;
                    onChange(
                      def.name,
                      next === defaultStr ? undefined : next,
                      true
                    );
                  }}
                  className="h-8 w-full rounded border border-border bg-bg px-2 font-mono text-xs text-fg transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
                >
                  {choices.map((choice) => (
                    <option key={choice} value={choice} className="bg-surface text-fg">
                      {choice}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          const defaultStr =
            typeof def.defaultValue === "string" ? def.defaultValue : "";
          const textValue =
            typeof currentValue === "string" ? currentValue : "";

          return (
            <div key={def.name} className="flex flex-col gap-1">
              <label
                htmlFor={controlId}
                className="text-xs leading-4 text-muted"
              >
                {def.description}
              </label>
              <input
                id={controlId}
                type="text"
                maxLength={256}
                value={textValue}
                placeholder={defaultStr}
                onChange={(e) => {
                  const next = e.target.value;
                  onChange(
                    def.name,
                    next === defaultStr ? undefined : next,
                    false
                  );
                }}
                className="h-8 w-full rounded border border-border bg-bg px-2 font-mono text-xs text-fg placeholder:text-muted/70 transition-[color,background-color,opacity,border-color] duration-120 hover:border-muted/60 focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
