import type { LanguageInfo } from "./types";

export const POPULAR = [
  "dart",
  "go",
  "python",
  "typescript",
  "javascript",
  "java",
  "cs",
  "kotlin",
  "swift",
  "rust",
] as const;

export const DEFAULT_LANGUAGE_ID = "dart";

export const DEFAULT_TYPE_NAME = "Root";

export const TYPE_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export const MAX_JSON_INPUT_LENGTH = 262_144;

export const DEFAULT_SAMPLE_JSON = JSON.stringify(
  {
    id: 1,
    name: "Ada",
    email: "ada@example.com",
    active: true,
    roles: ["admin"],
    profile: {
      city: "Jakarta",
      joined: "2024-01-05T10:00:00Z",
    },
  },
  null,
  2
);

export function groupLanguages(
  languages: LanguageInfo[],
  query = ""
): { popular: LanguageInfo[]; rest: LanguageInfo[] } {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? languages.filter(
        (l) =>
          l.displayName.toLowerCase().includes(q) ||
          l.id.toLowerCase().includes(q)
      )
    : languages;

  const byId = new Map(filtered.map((l) => [l.id, l]));
  const popular: LanguageInfo[] = [];
  const popularSet = new Set<string>();

  for (const id of POPULAR) {
    const match = byId.get(id);
    if (match) {
      popular.push(match);
      popularSet.add(id);
    }
  }

  const rest = filtered
    .filter((l) => !popularSet.has(l.id))
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" })
    );

  return { popular, rest };
}
