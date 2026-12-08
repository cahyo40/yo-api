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

export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type BodyMode = "none" | "json" | "form" | "raw";

export type KeyValueEntry = {
  id: string;
  name: string;
  value: string;
  enabled: boolean;
  masked?: boolean;
};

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

export type RemoteRequestPayload = {
  method: HttpMethod;
  url: string;
  headers?: UrlHeaderEntry[];
  body?: string;
  lang?: string;
  typeName?: string;
  options?: Record<string, unknown>;
};

export type RemoteResponseMetadata = {
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  headers: Record<string, string>;
  bodyText: string;
  isJson: boolean;
  code?: string;
  extension?: string;
  generationError?: string;
};

export type SavedRequest = {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValueEntry[];
  headers: KeyValueEntry[];
  bodyMode: BodyMode;
  bodyText: string;
  formParams?: KeyValueEntry[];
  targetLang: string;
  typeName: string;
  options: Record<string, boolean | string>;
  updatedAt: number;
};

export type CollectionFolder = {
  id: string;
  name: string;
  createdAt: number;
  items: SavedRequest[];
};

export type RequestHistoryItem = {
  id: string;
  timestamp: number;
  method: HttpMethod;
  url: string;
  status: number;
  durationMs: number;
  sizeBytes: number;
  params: KeyValueEntry[];
  headers: KeyValueEntry[];
  bodyMode: BodyMode;
  bodyText: string;
  formParams?: KeyValueEntry[];
};

export type EnvironmentVariable = {
  id: string;
  key: string;
  value: string;
  secret?: boolean;
  enabled: boolean;
};

export type Environment = {
  id: string;
  name: string;
  variables: EnvironmentVariable[];
};

export type SchemaDiffKind = "added" | "removed" | "type_changed";

export type SchemaDiffEntry = {
  path: string;
  kind: SchemaDiffKind;
  oldType?: string;
  newType?: string;
  oldSample?: string;
  newSample?: string;
};
