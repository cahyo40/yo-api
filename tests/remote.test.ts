import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import zlib from "node:zlib";
import {
  MAX_REMOTE_RESPONSE_BYTES,
  RemoteError,
  fetchJsonFromUrl,
  isBlockedHostname,
  isPublicIp,
  parseAndValidateUrl,
  readLimitedJsonStream,
  validateRemoteHeaders,
} from "../lib/remote.ts";

test("REM-01: rejects empty, invalid, or oversized URLs", () => {
  for (const bad of ["", "not-a-url", `https://example.com/${"a".repeat(2040)}`]) {
    assert.throws(
      () => parseAndValidateUrl(bad),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "Invalid URL."
    );
  }
});

test("REM-02: rejects non-http/https protocols", () => {
  for (const bad of [
    "file:///etc/passwd",
    "ftp://example.com/data.json",
    "gopher://1.2.3.4/",
    "javascript:alert(1)",
  ]) {
    assert.throws(
      () => parseAndValidateUrl(bad),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "Only http and https URLs are supported."
    );
  }
});

test("REM-03: rejects embedded credentials", () => {
  for (const bad of [
    "https://user:pass@api.example.com/data",
    "https://token@api.example.com/data",
  ]) {
    assert.throws(
      () => parseAndValidateUrl(bad),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "URLs with embedded credentials are not allowed."
    );
  }
});

test("REM-03b: rejects non-standard ports and cross-protocol ports", () => {
  for (const bad of [
    "http://example.com:8080/x",
    "https://example.com:8443/x",
    "http://example.com:443/x",
    "https://example.com:80/x",
    "http://example.com:6379/",
  ]) {
    assert.throws(
      () => parseAndValidateUrl(bad),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "Only standard ports 80 and 443 are supported."
    );
  }

  assert.equal(parseAndValidateUrl("http://example.com:80/x").port, "");
  assert.equal(parseAndValidateUrl("https://example.com:443/x").port, "");
});

test("REM-04: rejects blocked hostnames including trailing dots", () => {
  for (const host of [
    "localhost",
    "localhost.",
    "LOCALHOST",
    "a.localhost",
    "printer.local",
    "metadata.google.internal",
    "router.home.arpa",
  ]) {
    assert.equal(isBlockedHostname(host), true, `Expected blocked: ${host}`);
    assert.throws(
      () => parseAndValidateUrl(`http://${host}/x`),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "Private or restricted address is blocked."
    );
  }
});

test("REM-05 & REM-06: blocks private/reserved IPv4 and obfuscated IPv4", () => {
  for (const ip of [
    "0.0.0.0",
    "10.0.0.1",
    "100.64.0.1",
    "100.127.255.254",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.254",
    "192.0.2.1",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
  ]) {
    assert.equal(isPublicIp(ip), false, `Expected non-public IPv4: ${ip}`);
  }

  for (const obf of [
    "http://2130706433/",
    "http://0x7f000001/",
    "http://0177.0.0.1/",
  ]) {
    assert.throws(
      () => parseAndValidateUrl(obf),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === "Private or restricted address is blocked."
    );
  }
});

test("REM-07: allows valid public IPv4", () => {
  for (const ip of [
    "1.1.1.1",
    "8.8.8.8",
    "100.63.255.255",
    "100.128.0.1",
    "172.15.255.255",
    "172.32.0.1",
    "140.82.121.4",
  ]) {
    assert.equal(isPublicIp(ip), true, `Expected public IPv4: ${ip}`);
  }
});

test("REM-08 & REM-09: blocks private/mapped IPv6 and allows public IPv6", () => {
  for (const ip of [
    "::",
    "::1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:7f00:1",
    "64:ff9b::127.0.0.1",
    "2002:7f00:0001::1",
    "2001:db8::1",
    "fe80::1%eth0",
  ]) {
    assert.equal(isPublicIp(ip), false, `Expected non-public IPv6: ${ip}`);
  }

  for (const ip of [
    "2606:4700:4700::1111",
    "2001:4860:4860::8888",
    "::ffff:8.8.8.8",
  ]) {
    assert.equal(isPublicIp(ip), true, `Expected public IPv6: ${ip}`);
  }
});

test("REM-10 & REM-11 & REM-12: DNS mixed records, DNS failure, and single-lookup pinning", async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      fetchJsonFromUrl("https://mixed.example.com/api", {
        lookup: async () => {
          calls++;
          return [
            { address: "93.184.216.34", family: 4 },
            { address: "10.0.0.5", family: 4 },
          ];
        },
      }),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 400 &&
      err.message === "Private or restricted address is blocked."
  );
  assert.equal(calls, 1);

  await assert.rejects(
    () =>
      fetchJsonFromUrl("https://missing.example.com/api", {
        lookup: async () => [],
      }),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 422 &&
      err.message === "Could not resolve endpoint hostname."
  );

  let tick = 0;
  await assert.rejects(
    () =>
      fetchJsonFromUrl("https://timeout.example.com/api", {
        now: () => (tick++ === 0 ? 0 : 15_000),
        lookup: async () => [{ address: "93.184.216.34", family: 4 }],
      }),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 504 &&
      err.message === "Endpoint request timed out after 10 seconds."
  );
});

test("REM-14: stream limits, gzip bomb protection, and raw JSON preservation", async () => {
  // Preserves 1.0 float precision
  const rawPreserved = await readLimitedJsonStream(
    Readable.from([Buffer.from('{"price": 1.0, "ok": true}')]),
    undefined,
    undefined
  );
  assert.equal(rawPreserved, '{"price": 1.0, "ok": true}');

  // Rejects > 2 MB raw
  const bigBuf = Buffer.alloc(MAX_REMOTE_RESPONSE_BYTES + 10, 0x61);
  await assert.rejects(
    () => readLimitedJsonStream(Readable.from([bigBuf]), undefined, undefined),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 413 &&
      err.message === "Response exceeds the 2 MB limit."
  );

  // Rejects gzip bomb (<20 KB compressed, >2 MB decompressed)
  const bombPayload = Buffer.from(`{"s":"${"a".repeat(2_050_000)}"}`);
  const compressedBomb = zlib.gzipSync(bombPayload);
  assert.ok(compressedBomb.byteLength < 50_000);
  await assert.rejects(
    () =>
      readLimitedJsonStream(
        Readable.from([compressedBomb]),
        "gzip",
        String(compressedBomb.byteLength)
      ),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 413 &&
      err.message === "Response exceeds the 2 MB limit."
  );

  // Rejects invalid JSON
  await assert.rejects(
    () =>
      readLimitedJsonStream(
        Readable.from([Buffer.from("<html>not json</html>")]),
        undefined,
        undefined
      ),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 422 &&
      err.message === "Endpoint response is not valid JSON."
  );
});

test("REM-15: validates custom headers strictly", () => {
  const valid = validateRemoteHeaders([
    { name: " Authorization ", value: "Bearer secret" },
    { name: "", value: "" },
  ]);
  assert.deepEqual(valid, [{ name: "Authorization", value: "Bearer secret" }]);

  assert.throws(
    () =>
      validateRemoteHeaders(
        Array.from({ length: 11 }, (_, i) => ({
          name: `X-H-${i}`,
          value: "1",
        }))
      ),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 400 &&
      err.message === "Invalid headers payload (maximum 10 headers)."
  );

  for (const forbidden of [
    "Cookie",
    "Host",
    "Content-Length",
    "X-Forwarded-For",
    "Proxy-Authorization",
  ]) {
    assert.throws(
      () => validateRemoteHeaders([{ name: forbidden, value: "abc" }]),
      (err: unknown) =>
        err instanceof RemoteError &&
        err.status === 400 &&
        err.message === `Header '${forbidden}' is not allowed.`
    );
  }

  assert.throws(
    () =>
      validateRemoteHeaders([
        { name: "X-Test", value: "abc\r\nInjected: true" },
      ]),
    (err: unknown) =>
      err instanceof RemoteError &&
      err.status === 400 &&
      err.message === "Invalid value for header 'X-Test'."
  );
});
