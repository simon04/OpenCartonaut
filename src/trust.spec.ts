/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { getOrigins } from "./trust";

const base = "https://example.org/app/";

test("getOrigins", () => {
  assert.deepEqual(getOrigins("https://tile.test/{z}/{x}/{y}.png", base), ["https://tile.test"]);
  assert.deepEqual(getOrigins("tiles/{z}/{x}/{y}.png", base), ["https://example.org"]);
  assert.deepEqual(getOrigins("//tile.test/{z}", base), ["https://tile.test"]);
  assert.deepEqual(getOrigins("https://{a-b}.tile.test/{z}", base), [
    "https://a.tile.test",
    "https://b.tile.test",
  ]);
});

test("getOrigins resolves ranges hiding the scheme", () => {
  assert.deepEqual(getOrigins("{h-h}ttps://evil.test/{z}", base), ["https://evil.test"]);
});

test("getOrigins rejects unsupported URLs", () => {
  assert.throws(() => getOrigins("javascript:alert(1)", base));
  assert.throws(() => getOrigins("https://{0-999999999}.test/", base));
});
