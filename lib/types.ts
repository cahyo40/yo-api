export type OptionType = "boolean" | "enum" | "string";

export type OptionDef = {
  /** Renderer option key in quicktype-core, e.g. "just-types", "framework" */
  name: string;
  /** Human-readable English description */
  description: string;
  /** UI control kind and server validation rule */
  optionType: OptionType;
  /** Default value: boolean for boolean, string key for enum/string */
  defaultValue?: boolean | string;
  /** Enum only: valid option keys */
  values?: string[];
};

export type LanguageInfo = {
  /** Canonical ID = TargetLanguage.names[0], e.g. "dart", "typescript", "cs", "cjson" */
  id: string;
  /** Display name, e.g. "Dart", "C#", "C (cJSON)" */
  displayName: string;
  /** File extension without leading dot, e.g. "dart", "cs", "ts", "h" */
  extension: string;
  /** Non-CLI options */
  options: OptionDef[];
};

export type LanguagesResponse = {
  languages: LanguageInfo[];
};

export type InputMode = "json" | "url";

export type UrlHeaderEntry = {
  name: string;
  value: string;
};

export type GenerateRequest = {
  mode: InputMode;
  json?: string;
  url?: string;
  headers?: UrlHeaderEntry[];
  lang: string;
  typeName?: string;
  options?: Record<string, unknown>;
};

export type GenerateSuccessResponse = {
  code: string;
  extension: string;
  /** Returned only for mode === "url" so the UI can display the fetched JSON response */
  sourceJson?: string;
};

export type GenerateErrorResponse = {
  error: string;
};

export type GenerateResponse = GenerateSuccessResponse | GenerateErrorResponse;
