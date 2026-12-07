import { defaultTargetLanguages, type TargetLanguage } from "quicktype-core";
import type { LanguageInfo, OptionDef } from "./types.ts";

const MAX_OPTION_STRING_LENGTH = 256;

export class OptionValidationError extends Error {
  readonly status: number;

  constructor(message: string) {
    super(message);
    this.name = "OptionValidationError";
    this.status = 400;
  }
}

export function extractLanguageInfo(lang: TargetLanguage): LanguageInfo {
  const options: OptionDef[] = lang.optionDefinitions
    .filter((o) => o.kind !== "cli")
    .map((o) => {
      const base: OptionDef = {
        name: o.name,
        description: o.description,
        optionType: o.optionType,
      };

      if (o.optionType === "boolean") {
        base.defaultValue = Boolean(o.defaultValue);
      } else if (o.optionType === "enum") {
        base.defaultValue =
          typeof o.defaultValue === "string" ? o.defaultValue : "";
        // Convert enum keys to string[] so keys mapped to `undefined` (e.g. C# "Object") survive JSON serialization.
        base.values = o.values ? Object.keys(o.values) : [];
      } else {
        base.defaultValue =
          typeof o.defaultValue === "string" ? o.defaultValue : "";
      }

      return base;
    });

  return {
    id: lang.names[0],
    displayName: lang.displayName,
    extension: lang.extension,
    options,
  };
}

export function getAllLanguagesInfo(): LanguageInfo[] {
  return defaultTargetLanguages
    .map((l) => extractLanguageInfo(l))
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" })
    );
}

export function findTargetLanguageById(id: string): TargetLanguage | undefined {
  return defaultTargetLanguages.find((l) => l.names[0] === id);
}

export function validateRendererOptions(
  targetLanguage: TargetLanguage,
  rawOptions: unknown
): Record<string, boolean | string> {
  if (rawOptions === undefined) {
    return {};
  }

  if (
    rawOptions === null ||
    typeof rawOptions !== "object" ||
    Array.isArray(rawOptions)
  ) {
    throw new OptionValidationError("Invalid options payload.");
  }

  const allowedMap = new Map(
    targetLanguage.optionDefinitions
      .filter((o) => o.kind !== "cli")
      .map((o) => [o.name, o])
  );

  const sanitized: Record<string, boolean | string> = {};

  for (const [key, rawValue] of Object.entries(
    rawOptions as Record<string, unknown>
  )) {
    const def = allowedMap.get(key);
    if (!def) {
      // Unknown option keys are ignored silently per spec.
      continue;
    }

    if (rawValue === undefined) {
      continue;
    }

    if (def.optionType === "boolean") {
      if (typeof rawValue !== "boolean") {
        throw new OptionValidationError(
          `Invalid value for option '${def.name}': expected a boolean.`
        );
      }
      sanitized[def.name] = rawValue;
    } else if (def.optionType === "enum") {
      if (
        typeof rawValue !== "string" ||
        def.values === undefined ||
        !Object.hasOwn(def.values, rawValue)
      ) {
        throw new OptionValidationError(
          `Invalid value for option '${def.name}': unsupported enum value.`
        );
      }
      sanitized[def.name] = rawValue;
    } else if (def.optionType === "string") {
      if (
        typeof rawValue !== "string" ||
        rawValue.length > MAX_OPTION_STRING_LENGTH
      ) {
        throw new OptionValidationError(
          `Invalid value for option '${def.name}': expected a string (max 256 chars).`
        );
      }
      sanitized[def.name] = rawValue;
    }
  }

  return sanitized;
}
