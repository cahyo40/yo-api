import assert from "node:assert/strict";
import test from "node:test";
import { computeJsonDiff } from "../lib/schema-diff.ts";

test("DIFF-01: reports identical=true when schemas match despite different scalar values", () => {
  const baseline = JSON.stringify({
    id: 1,
    name: "Ada",
    active: true,
    tags: ["a", "b"],
    meta: { page: 1, cursor: null },
  });
  const current = JSON.stringify({
    id: 42,
    name: "Grace",
    active: false,
    tags: ["c"],
    meta: { page: 2, cursor: null },
  });

  const res = computeJsonDiff(baseline, current);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.identical, true);
  assert.deepEqual(res.diffs, []);
});

test("DIFF-02: detects added, removed, and type_changed fields sorted deterministically", () => {
  const baseline = JSON.stringify({
    id: 1,
    legacyCode: "abc",
    profile: { city: "Jakarta", zip: 12345 },
  });
  const current = JSON.stringify({
    id: "usr_1",
    role: "admin",
    profile: { city: "Bandung", country: "ID" },
  });

  const res = computeJsonDiff(baseline, current);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.identical, false);
  assert.deepEqual(
    res.diffs.map((d) => ({ path: d.path, kind: d.kind, oldType: d.oldType, newType: d.newType })),
    [
      { path: "$.id", kind: "type_changed", oldType: "number", newType: "string" },
      { path: "$.legacyCode", kind: "removed", oldType: "string", newType: undefined },
      { path: "$.profile.country", kind: "added", oldType: undefined, newType: "string" },
      { path: "$.profile.zip", kind: "removed", oldType: "number", newType: undefined },
      { path: "$.role", kind: "added", oldType: undefined, newType: "string" },
    ]
  );
});

test("DIFF-03: merges array object shapes and diffs items[] fields recursively", () => {
  const baseline = JSON.stringify({
    items: [
      { sku: "A1", qty: 1 },
      { sku: "A2", qty: 3, discount: 0.1 },
    ],
  });
  const current = JSON.stringify({
    items: [{ sku: "A1", price: 19.5 }],
  });

  const res = computeJsonDiff(baseline, current);
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(
    res.diffs.map((d) => ({ path: d.path, kind: d.kind, oldType: d.oldType, newType: d.newType })),
    [
      { path: "$.items[].discount", kind: "removed", oldType: "number", newType: undefined },
      { path: "$.items[].price", kind: "added", oldType: undefined, newType: "number" },
      { path: "$.items[].qty", kind: "removed", oldType: "number", newType: undefined },
    ]
  );
});

test("DIFF-04: detects primitive array type changes and empty vs populated arrays", () => {
  const res1 = computeJsonDiff('{"ids":[1,2]}', '{"ids":["1","2"]}');
  assert.equal(res1.ok, true);
  if (res1.ok) {
    assert.deepEqual(res1.diffs.map((d) => [d.path, d.kind, d.oldType, d.newType]), [
      ["$.ids", "type_changed", "array<number>", "array<string>"],
    ]);
  }

  const res2 = computeJsonDiff('{"items":[]}', '{"items":[{"id":1}]}');
  assert.equal(res2.ok, true);
  if (res2.ok) {
    assert.deepEqual(res2.diffs.map((d) => [d.path, d.kind, d.oldType, d.newType]), [
      ["$.items", "type_changed", "array<unknown>", "array<object>"],
    ]);
  }
});

test("DIFF-05: handles root-level type changes and invalid JSON errors", () => {
  const rootChange = computeJsonDiff('{"a":1}', '[{"a":1}]');
  assert.equal(rootChange.ok, true);
  if (rootChange.ok) {
    assert.equal(rootChange.diffs[0].path, "$");
    assert.equal(rootChange.diffs[0].kind, "type_changed");
    assert.equal(rootChange.diffs[0].oldType, "object");
    assert.equal(rootChange.diffs[0].newType, "array<object>");
  }

  const badBase = computeJsonDiff("{bad", "{}");
  assert.equal(badBase.ok, false);
  if (!badBase.ok) {
    assert.match(badBase.error, /Invalid baseline JSON/);
  }

  const badCurr = computeJsonDiff("{}", "[bad");
  assert.equal(badCurr.ok, false);
  if (!badCurr.ok) {
    assert.match(badCurr.error, /Invalid current JSON/);
  }
});
