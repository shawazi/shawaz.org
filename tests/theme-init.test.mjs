// FR-9: scripts/theme-init.js applies only a valid saved theme, and logs blocked storage.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(new URL("../scripts/theme-init.js", import.meta.url), "utf8");

function run(getItem) {
  const attrs = {};
  const warnings = [];
  vm.runInNewContext(SOURCE, {
    localStorage: { getItem },
    document: { documentElement: { setAttribute: (k, v) => (attrs[k] = v) } },
    console: { warn: (...a) => warnings.push(a.join(" ")) },
  });
  return { attrs, warnings };
}

test("FR-9: a saved light or dark theme is applied", () => {
  assert.deepEqual(run(() => "dark").attrs, { "data-theme": "dark" });
  assert.deepEqual(run(() => "light").attrs, { "data-theme": "light" });
});

test("FR-9: nothing saved, or an unknown value, leaves the system theme", () => {
  assert.deepEqual(run(() => null).attrs, {});
  assert.deepEqual(run(() => "bogus").attrs, {});
});

test("FR-9: blocked storage is logged, not thrown", () => {
  const { attrs, warnings } = run(() => {
    throw new Error("SecurityError");
  });
  assert.deepEqual(attrs, {});
  assert.ok(warnings.some((w) => /theme/.test(w) && /SecurityError/.test(w)), warnings.join());
});
