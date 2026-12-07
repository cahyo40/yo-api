export type TokenKind =
  | "plain"
  | "comment"
  | "string"
  | "keyword"
  | "type"
  | "annotation"
  | "number"
  | "tag";

export type CodeToken = {
  kind: TokenKind;
  text: string;
};

const KEYWORDS = new Set([
  "import",
  "from",
  "package",
  "using",
  "namespace",
  "use",
  "class",
  "struct",
  "interface",
  "type",
  "enum",
  "record",
  "data",
  "public",
  "private",
  "protected",
  "internal",
  "export",
  "const",
  "let",
  "var",
  "final",
  "val",
  "static",
  "partial",
  "virtual",
  "required",
  "factory",
  "func",
  "fn",
  "def",
  "pub",
  "crate",
  "return",
  "assert",
  "isinstance",
  "if",
  "else",
  "new",
  "this",
  "with",
  "extends",
  "implements",
  "get",
  "set",
  "required",
  "true",
  "false",
  "null",
  "nil",
  "None",
  "void",
  "int",
  "int64",
  "int32",
  "float64",
  "double",
  "bool",
  "boolean",
  "long",
  "string",
  "str",
  "number",
  "object",
  "dynamic",
  "any",
  "unknown",
  "byte",
  "i64",
  "f64",
]);

const TOKEN_RE =
  /(\/\/[^\n]*|#\[[^\]]*\]|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`|@[A-Za-z_][A-Za-z0-9_]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function tokenizeCodeLine(line: string): CodeToken[] {
  if (line.length === 0) return [{ kind: "plain", text: "" }];

  const tokens: CodeToken[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ kind: "plain", text: line.slice(lastIndex, idx) });
    }

    const raw = match[0];
    let kind: TokenKind = "plain";

    if (raw.startsWith("//") || (raw.startsWith("#") && !raw.startsWith("#["))) {
      kind = "comment";
    } else if (raw.startsWith("@") || raw.startsWith("#[")) {
      kind = "annotation";
    } else if (raw.startsWith("`")) {
      kind = "tag";
    } else if (raw.startsWith('"') || raw.startsWith("'")) {
      kind = "string";
    } else if (/^\d/.test(raw)) {
      kind = "number";
    } else if (KEYWORDS.has(raw)) {
      kind = "keyword";
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(raw)) {
      kind = "type";
    }

    tokens.push({ kind, text: raw });
    lastIndex = idx + raw.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ kind: "plain", text: line.slice(lastIndex) });
  }

  return tokens;
}

export const TOKEN_CLASS_MAP: Record<TokenKind, string> = {
  plain: "text-fg",
  comment: "text-muted/75 italic",
  string: "text-amber-300",
  keyword: "text-violet-300",
  type: "text-sky-300",
  annotation: "text-accent",
  number: "text-emerald-300",
  tag: "text-teal-300",
};
