import assert from "node:assert/strict";
import test from "node:test";
import {
  VAR_TOKEN_REGEX,
  buildVarMap,
  findUnresolvedVars,
  interpolateString,
  parseUrlParams,
  syncUrlWithParams,
} from "../lib/env-vars.ts";
import type { EnvironmentVariable, KeyValueEntry } from "../lib/types.ts";

test("ENV-01: buildVarMap includes only enabled variables with non-empty trimmed keys", () => {
  const vars: EnvironmentVariable[] = [
    { id: "1", key: " baseUrl ", value: "https://api.test", enabled: true },
    { id: "2", key: "disabledVar", value: "nope", enabled: false },
    { id: "3", key: "   ", value: "emptyKey", enabled: true },
    { id: "4", key: "api.key_1-dev", value: "secret", enabled: true, secret: true },
  ];

  assert.deepEqual(buildVarMap(vars), {
    baseUrl: "https://api.test",
    "api.key_1-dev": "secret",
  });
});

test("ENV-02: interpolateString replaces known variables and preserves missing ones", () => {
  const map = { baseUrl: "https://api.example.com", version: "v2" };
  const result = interpolateString("{{baseUrl}}/{{version}}/users/{{userId}}", map);
  assert.equal(result, "https://api.example.com/v2/users/{{userId}}");
});

test("ENV-03: VAR_TOKEN_REGEX matches expected identifier characters", () => {
  const matches = [..."{{a_1.b-2}} {{bad space}} {{ok}}".matchAll(VAR_TOKEN_REGEX)].map(
    (m) => m[1]
  );
  assert.deepEqual(matches, ["a_1.b-2", "ok"]);
});

test("ENV-04: findUnresolvedVars returns deduplicated missing variable names in order", () => {
  const map = { baseUrl: "https://example.com" };
  const unresolved = findUnresolvedVars(
    [
      "{{baseUrl}}/orgs/{{orgId}}/members/{{userId}}",
      "Bearer {{apiToken}}",
      "{{orgId}} {{apiToken}}",
    ],
    map
  );
  assert.deepEqual(unresolved, ["orgId", "userId", "apiToken"]);
});

test("ENV-05: parseUrlParams extracts query pairs and preserves {{var}} tokens", () => {
  const params = parseUrlParams("{{baseUrl}}/users?page={{page}}&filter=active%20only&empty=#top");
  assert.deepEqual(
    params.map(({ name, value, enabled }) => ({ name, value, enabled })),
    [
      { name: "page", value: "{{page}}", enabled: true },
      { name: "filter", value: "active only", enabled: true },
      { name: "empty", value: "", enabled: true },
    ]
  );
});

test("ENV-06: syncUrlWithParams updates query string while preserving {{var}} tokens and hash", () => {
  const entries: KeyValueEntry[] = [
    { id: "1", name: "page", value: "{{page}}", enabled: true },
    { id: "2", name: "q", value: "hello world", enabled: true },
    { id: "3", name: "ignored", value: "1", enabled: false },
    { id: "4", name: "", value: "blank", enabled: true },
  ];

  const synced = syncUrlWithParams("{{baseUrl}}/users?old=1#section", entries);
  assert.equal(synced, "{{baseUrl}}/users?page={{page}}&q=hello%20world#section");

  const cleared = syncUrlWithParams("https://api.test/users?a=1", [
    { id: "1", name: "a", value: "1", enabled: false },
  ]);
  assert.equal(cleared, "https://api.test/users");
});
