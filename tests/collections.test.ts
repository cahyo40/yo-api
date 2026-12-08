import assert from "node:assert/strict";
import test from "node:test";
import {
  COLLECTIONS_STORAGE_KEY,
  ENVIRONMENTS_STORAGE_KEY,
  HISTORY_STORAGE_KEY,
  MAX_HISTORY_ITEMS,
  appendHistory,
  clearAllLocalData,
  clearHistory,
  exportPostmanCollection,
  exportWorkspaceJson,
  importPostmanCollection,
  importWorkspaceJson,
  isPostmanCollectionV21,
  loadCollections,
  loadEnvironments,
  loadHistory,
  saveCollections,
  saveEnvironments,
  type StorageLike,
} from "../lib/collections.ts";
import type { CollectionFolder, Environment, RequestHistoryItem } from "../lib/types.ts";

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test("COL-01: storage helpers gracefully handle SSR / missing window without throwing", () => {
  assert.deepEqual(loadCollections(), []);
  assert.deepEqual(loadHistory(), []);
  assert.deepEqual(loadEnvironments(), { activeEnvId: null, environments: [] });
  assert.doesNotThrow(() => saveCollections([]));
  assert.doesNotThrow(() => clearHistory());
  assert.doesNotThrow(() => clearAllLocalData());
});

test("COL-02: collections and environments round-trip through StorageLike with versioned keys", () => {
  const storage = createMemoryStorage();

  const folders: CollectionFolder[] = [
    {
      id: "col-1",
      name: "Core API",
      createdAt: 1000,
      items: [
        {
          id: "req-1",
          name: "List Users",
          method: "GET",
          url: "{{baseUrl}}/users?page=1",
          params: [{ id: "p-1", name: "page", value: "1", enabled: true }],
          headers: [{ id: "h-1", name: "Accept", value: "application/json", enabled: true }],
          bodyMode: "none",
          bodyText: "",
          targetLang: "typescript",
          typeName: "UsersResponse",
          options: { "just-types": true },
          updatedAt: 2000,
        },
      ],
    },
  ];

  const environments: Environment[] = [
    {
      id: "env-1",
      name: "Staging",
      variables: [
        { id: "v-1", key: "baseUrl", value: "https://staging.example.com", enabled: true },
      ],
    },
  ];

  saveCollections(folders, storage);
  saveEnvironments({ activeEnvId: "env-1", environments }, storage);

  assert.ok(storage.store.has(COLLECTIONS_STORAGE_KEY));
  assert.ok(storage.store.has(ENVIRONMENTS_STORAGE_KEY));
  assert.deepEqual(loadCollections(storage), folders);
  assert.deepEqual(loadEnvironments(storage), { activeEnvId: "env-1", environments });

  clearAllLocalData(storage);
  assert.equal(storage.store.size, 0);
});

test("COL-03: appendHistory keeps newest first and caps ring buffer at MAX_HISTORY_ITEMS", () => {
  const storage = createMemoryStorage();

  for (let i = 1; i <= MAX_HISTORY_ITEMS + 10; i++) {
    const item: RequestHistoryItem = {
      id: `h-${i}`,
      timestamp: i,
      method: "GET",
      url: `https://example.com/${i}`,
      status: 200,
      durationMs: 12,
      sizeBytes: 64,
      params: [],
      headers: [],
      bodyMode: "none",
      bodyText: "",
    };
    appendHistory(item, storage);
  }

  assert.ok(storage.store.has(HISTORY_STORAGE_KEY));
  const history = loadHistory(storage);
  assert.equal(history.length, MAX_HISTORY_ITEMS);
  assert.equal(history[0].id, `h-${MAX_HISTORY_ITEMS + 10}`);
  assert.equal(history[MAX_HISTORY_ITEMS - 1].id, "h-11");

  clearHistory(storage);
  assert.deepEqual(loadHistory(storage), []);
});

test("COL-04: workspace export/import validates shape and normalizes data", () => {
  const raw = exportWorkspaceJson({
    collections: [
      {
        id: "c1",
        name: "Auth",
        createdAt: 123,
        items: [],
      },
    ],
    environments: [
      {
        id: "e1",
        name: "Prod",
        variables: [{ id: "v1", key: "host", value: "https://prod.test", enabled: true }],
      },
    ],
    activeEnvId: "e1",
  });

  const imported = importWorkspaceJson(raw);
  assert.equal(imported.collections.length, 1);
  assert.equal(imported.collections[0].name, "Auth");
  assert.equal(imported.environments.length, 1);
  assert.equal(imported.activeEnvId, "e1");

  assert.throws(() => importWorkspaceJson("{bad json"), /Invalid workspace JSON/);
  assert.throws(() => importWorkspaceJson('{"foo":"bar"}'), /Unrecognized workspace/);
});

test("COL-05: isPostmanCollectionV21 detects v2.1 collections and rejects non-v2.1 payloads", () => {
  assert.equal(
    isPostmanCollectionV21({
      info: {
        name: "Demo",
        schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
      },
      item: [],
    }),
    true
  );

  assert.equal(
    isPostmanCollectionV21({
      info: {
        name: "Legacy",
        schema: "https://schema.getpostman.com/json/collection/v2.0.0/collection.json",
      },
      item: [],
    }),
    false
  );
  assert.equal(isPostmanCollectionV21({}), false);
});

test("COL-06: importPostmanCollection maps top-level requests, nested folders, headers, query, and body", () => {
  const postmanJson = JSON.stringify({
    info: {
      name: "Payments API",
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: [
      {
        name: "Healthcheck",
        request: {
          method: "GET",
          url: "https://api.pay.test/health?verbose=1",
        },
      },
      {
        name: "Charges",
        item: [
          {
            name: "Create Charge",
            request: {
              method: "POST",
              header: [
                { key: "Content-Type", value: "application/json" },
                { key: "X-Debug", value: "1", disabled: true },
              ],
              url: {
                raw: "{{baseUrl}}/charges",
                query: [
                  { key: "currency", value: "USD" },
                  { key: "dryRun", value: "true", disabled: true },
                ],
              },
              body: {
                mode: "raw",
                raw: '{"amount":1000}',
                options: { raw: { language: "json" } },
              },
            },
          },
          {
            name: "Nested",
            item: [
              {
                name: "Form Submit",
                request: {
                  method: "POST",
                  url: "https://api.pay.test/oauth/token",
                  body: {
                    mode: "urlencoded",
                    urlencoded: [
                      { key: "grant_type", value: "client_credentials" },
                      { key: "skip", value: "x", disabled: true },
                    ],
                  },
                },
              },
            ],
          },
        ],
      },
    ],
  });

  const folders = importPostmanCollection(postmanJson);
  assert.equal(folders.length, 3);
  assert.equal(folders[0].name, "Payments API");
  assert.equal(folders[0].items[0].name, "Healthcheck");
  assert.deepEqual(
    folders[0].items[0].params.map((p) => ({ name: p.name, value: p.value })),
    [{ name: "verbose", value: "1" }]
  );

  const charges = folders.find((f) => f.name === "Charges");
  assert.ok(charges);
  assert.equal(charges.items.length, 1);
  assert.equal(charges.items[0].bodyMode, "json");
  assert.equal(charges.items[0].bodyText, '{"amount":1000}');
  assert.equal(charges.items[0].url, "{{baseUrl}}/charges?currency=USD");
  assert.equal(charges.items[0].headers[1].enabled, false);

  const nested = folders.find((f) => f.name === "Charges / Nested");
  assert.ok(nested);
  assert.equal(nested.items[0].bodyMode, "form");
  assert.equal(nested.items[0].bodyText, "grant_type=client_credentials");
});

test("COL-07: exportPostmanCollection exports valid v2.1 JSON that round-trips cleanly", () => {
  const folder: CollectionFolder = {
    id: "col-export-1",
    name: "Users",
    createdAt: 1000,
    items: [
      {
        id: "r1",
        name: "Create User",
        method: "POST",
        url: "{{baseUrl}}/users?role=admin",
        params: [{ id: "p1", name: "role", value: "admin", enabled: true }],
        headers: [{ id: "h1", name: "Content-Type", value: "application/json", enabled: true }],
        bodyMode: "json",
        bodyText: '{"name":"Ada"}',
        targetLang: "dart",
        typeName: "User",
        options: {},
        updatedAt: 2000,
      },
    ],
  };

  const exported = exportPostmanCollection(folder);
  const parsed = JSON.parse(exported);
  assert.equal(isPostmanCollectionV21(parsed), true);

  const reimported = importPostmanCollection(exported);
  assert.equal(reimported.length, 1);
  assert.equal(reimported[0].name, "Users");
  assert.equal(reimported[0].items[0].method, "POST");
  assert.equal(reimported[0].items[0].url, "{{baseUrl}}/users?role=admin");
  assert.equal(reimported[0].items[0].bodyMode, "json");
  assert.equal(reimported[0].items[0].bodyText, '{"name":"Ada"}');
});
