import assert from "node:assert/strict";
import test from "node:test";
import { generateCode } from "../lib/generate.ts";
import { findTargetLanguageById } from "../lib/options.ts";

const SAMPLE = JSON.stringify({
  id: 1,
  name: "Ada",
  profile: { city: "Jakarta" },
});

test("GEN-01 & GEN-02: generates Dart default and json_serializable options", async () => {
  const dart = findTargetLanguageById("dart");
  assert.ok(dart);

  const defaultCode = await generateCode({
    targetLanguage: dart,
    typeName: "User",
    jsonText: SAMPLE,
    options: {},
  });
  assert.match(defaultCode, /class User/);
  assert.match(defaultCode, /fromJson/);
  assert.match(defaultCode, /class Profile/);

  const plainTypesCode = await generateCode({
    targetLanguage: dart,
    typeName: "User",
    jsonText: SAMPLE,
    options: { "just-types": true },
  });
  assert.match(plainTypesCode, /class User/);
  assert.doesNotMatch(plainTypesCode, /fromJson/);

  const jsonAnnotationCode = await generateCode({
    targetLanguage: dart,
    typeName: "User",
    jsonText: SAMPLE,
    options: { "just-types": true, "use-json-annotation": true },
  });
  assert.match(jsonAnnotationCode, /@JsonSerializable/);
  assert.match(jsonAnnotationCode, /_\$UserFromJson/);
  assert.doesNotMatch(jsonAnnotationCode, /dart:convert/);
});

test("GEN-03..GEN-07: generates Go, Python, TypeScript, C#, and Go multi-file as single string", async () => {
  const go = findTargetLanguageById("go");
  const python = findTargetLanguageById("python");
  const ts = findTargetLanguageById("typescript");
  const cs = findTargetLanguageById("cs");
  assert.ok(go && python && ts && cs);

  const goCode = await generateCode({
    targetLanguage: go,
    typeName: "User",
    jsonText: SAMPLE,
    options: {},
  });
  assert.match(goCode, /type User struct/);
  assert.match(goCode, /`json:"id"`/);

  const pyCode = await generateCode({
    targetLanguage: python,
    typeName: "User",
    jsonText: SAMPLE,
    options: {},
  });
  assert.match(pyCode, /class User/);

  const tsCode = await generateCode({
    targetLanguage: ts,
    typeName: "User",
    jsonText: SAMPLE,
    options: { "just-types": true },
  });
  assert.match(tsCode, /export interface User/);

  const csCode = await generateCode({
    targetLanguage: cs,
    typeName: "User",
    jsonText: SAMPLE,
    options: { "base-class": "Object" },
  });
  assert.match(csCode, /class User/);

  const goMulti = await generateCode({
    targetLanguage: go,
    typeName: "User",
    jsonText: SAMPLE,
    options: { "multi-file-output": true },
  });
  assert.equal(typeof goMulti, "string");
  assert.match(goMulti, /type User struct/);
});
