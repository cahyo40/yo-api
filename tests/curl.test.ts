import assert from "node:assert/strict";
import test from "node:test";
import { parseCurlCommand, toCurlCommand } from "../lib/curl.ts";

test("CURL-01: parses basic GET request with leading whitespace", () => {
  const parsed = parseCurlCommand("   curl https://api.example.com/v1/users  ");
  assert.deepEqual(parsed, {
    method: "GET",
    url: "https://api.example.com/v1/users",
    headers: [],
    bodyMode: "none",
    bodyText: "",
  });
});

test("CURL-02: parses multiline bash continuations, headers, and JSON body inferring POST", () => {
  const cmd = `curl --compressed -sSL \\
    --url 'https://api.example.com/v1/orders' \\
    -H 'Content-Type: application/json' \\
    -H "Authorization: Bearer tok_123" \\
    --data-raw '{"item":"book","qty":2}'`;

  const parsed = parseCurlCommand(cmd);
  assert.equal(parsed.method, "POST");
  assert.equal(parsed.url, "https://api.example.com/v1/orders");
  assert.deepEqual(parsed.headers, [
    { name: "Content-Type", value: "application/json" },
    { name: "Authorization", value: "Bearer tok_123" },
  ]);
  assert.equal(parsed.bodyMode, "json");
  assert.equal(parsed.bodyText, '{"item":"book","qty":2}');
});

test("CURL-03: handles double-quoted escapes and ANSI-C $'...' strings", () => {
  const cmd = `curl -X PUT https://example.com/items \\
    -H "X-Quote: \\"hello\\"\\\\world\\nnext" \\
    --data $'line1\\nline2\\t\\'ok\\''`;

  const parsed = parseCurlCommand(cmd);
  assert.equal(parsed.method, "PUT");
  assert.deepEqual(parsed.headers, [
    { name: "X-Quote", value: '"hello"\\world\nnext' },
  ]);
  assert.equal(parsed.bodyMode, "raw");
  assert.equal(parsed.bodyText, "line1\nline2\t'ok'");
});

test("CURL-04: encodes -u / --user into Basic Authorization header", () => {
  const parsed = parseCurlCommand("curl -u alice:s3cr3t https://example.com/me");
  assert.equal(parsed.method, "GET");
  assert.deepEqual(parsed.headers, [
    {
      name: "Authorization",
      value: `Basic ${Buffer.from("alice:s3cr3t", "utf8").toString("base64")}`,
    },
  ]);
});

test("CURL-05: handles form urlencoded data and multiple -d flags", () => {
  const parsed = parseCurlCommand(
    "curl -X PATCH https://example.com/form -d 'a=1' --data-urlencode 'b=hello world'"
  );
  assert.equal(parsed.method, "PATCH");
  assert.equal(parsed.bodyMode, "form");
  assert.equal(parsed.bodyText, "a=1&b=hello%20world");
});

test("CURL-06: detects json bodyMode from JSON body even without Content-Type header", () => {
  const parsed = parseCurlCommand(
    'curl https://example.com/rpc --data-binary \'[{"id":1}]\''
  );
  assert.equal(parsed.method, "POST");
  assert.equal(parsed.bodyMode, "json");
});

test("CURL-07: ignores -i/-s/-S/-k/-L/-v and skips value flags like -o and -A cleanly", () => {
  const parsed = parseCurlCommand(
    "curl -i -s -S -k -L -v -o out.json -A CustomAgent https://example.com/ping"
  );
  assert.equal(parsed.method, "GET");
  assert.equal(parsed.url, "https://example.com/ping");
});

test("CURL-08: supports template variable URLs like {{baseUrl}}/users", () => {
  const parsed = parseCurlCommand("curl -X DELETE '{{baseUrl}}/users/{{id}}'");
  assert.equal(parsed.method, "DELETE");
  assert.equal(parsed.url, "{{baseUrl}}/users/{{id}}");
});

test("CURL-09: throws descriptive errors on empty, non-curl, unterminated quotes, or missing URL", () => {
  assert.throws(() => parseCurlCommand("   "), /empty/i);
  assert.throws(() => parseCurlCommand("wget https://example.com"), /start with "curl"/i);
  assert.throws(() => parseCurlCommand("curl -X POST"), /No URL/i);
  assert.throws(() => parseCurlCommand("curl 'https://example.com"), /Unterminated/i);
  assert.throws(() => parseCurlCommand("curl ftp://example.com/file"), /Unsupported URL protocol/i);
});

test("CURL-10: toCurlCommand exports clean POSIX-escaped bash and round-trips", () => {
  const serialized = toCurlCommand({
    method: "POST",
    url: "https://api.example.com/v1/notes?q=it's",
    headers: [
      { name: "Content-Type", value: "application/json", enabled: true },
      { name: "X-Disabled", value: "skip", enabled: false },
    ],
    bodyMode: "json",
    bodyText: '{"note":"O\'Reilly"}',
  });

  assert.ok(!serialized.includes("X-Disabled"));
  assert.ok(serialized.includes("'\\''"));

  const roundTripped = parseCurlCommand(serialized);
  assert.equal(roundTripped.method, "POST");
  assert.equal(roundTripped.url, "https://api.example.com/v1/notes?q=it's");
  assert.deepEqual(roundTripped.headers, [
    { name: "Content-Type", value: "application/json" },
  ]);
  assert.equal(roundTripped.bodyMode, "json");
  assert.equal(roundTripped.bodyText, '{"note":"O\'Reilly"}');
});
