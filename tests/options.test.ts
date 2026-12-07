import assert from "node:assert/strict";
import test from "node:test";
import {
  OptionValidationError,
  findTargetLanguageById,
  getAllLanguagesInfo,
  validateRendererOptions,
} from "../lib/options.ts";

test("OPT-01 & OPT-02: exports 27 sorted languages with Dart options", () => {
  const langs = getAllLanguagesInfo();
  assert.equal(langs.length, 27);

  const sortedNames = [...langs.map((l) => l.displayName)].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" })
  );
  assert.deepEqual(
    langs.map((l) => l.displayName),
    sortedNames
  );

  const dart = langs.find((l) => l.id === "dart");
  assert.ok(dart);
  assert.equal(dart.displayName, "Dart");
  assert.equal(dart.extension, "dart");
  assert.ok(dart.options.some((o) => o.name === "just-types"));
  assert.ok(dart.options.some((o) => o.name === "use-freezed"));
  assert.ok(dart.options.some((o) => o.name === "use-json-annotation"));
});

test("OPT-03: preserves C# base-class 'Object' enum key across JSON serialization", () => {
  const langs = getAllLanguagesInfo();
  const roundTripped = JSON.parse(JSON.stringify({ languages: langs })) as {
    languages: ReturnType<typeof getAllLanguagesInfo>;
  };

  const cs = roundTripped.languages.find((l) => l.id === "cs");
  assert.ok(cs);
  const baseClass = cs.options.find((o) => o.name === "base-class");
  assert.ok(baseClass);
  assert.equal(baseClass.optionType, "enum");
  assert.equal(baseClass.defaultValue, "Object");
  assert.deepEqual(baseClass.values, ["EntityData", "Object"]);
});

test("OPT-04..OPT-10: validates renderer options strictly", () => {
  const dart = findTargetLanguageById("dart");
  const cs = findTargetLanguageById("cs");
  const go = findTargetLanguageById("go");
  assert.ok(dart && cs && go);

  assert.deepEqual(
    validateRendererOptions(dart, {
      "just-types": true,
      "part-name": "user",
      "unknown-ignored-key": 123,
    }),
    { "just-types": true, "part-name": "user" }
  );

  assert.throws(
    () => validateRendererOptions(dart, { "just-types": "false" }),
    (err: unknown) =>
      err instanceof OptionValidationError &&
      err.status === 400 &&
      err.message === "Invalid value for option 'just-types': expected a boolean."
  );

  for (const badEnum of ["Bogus", "toString", "constructor"]) {
    assert.throws(
      () => validateRendererOptions(cs, { framework: badEnum }),
      (err: unknown) =>
        err instanceof OptionValidationError &&
        err.status === 400 &&
        err.message ===
          "Invalid value for option 'framework': unsupported enum value."
    );
  }

  assert.throws(
    () => validateRendererOptions(go, { package: "a".repeat(257) }),
    (err: unknown) =>
      err instanceof OptionValidationError &&
      err.status === 400 &&
      err.message ===
        "Invalid value for option 'package': expected a string (max 256 chars)."
  );

  for (const badShape of [[], "abc", null]) {
    assert.throws(
      () => validateRendererOptions(dart, badShape),
      (err: unknown) =>
        err instanceof OptionValidationError &&
        err.status === 400 &&
        err.message === "Invalid options payload."
    );
  }
});
