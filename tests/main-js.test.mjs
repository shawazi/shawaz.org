// scripts/main.js must degrade, not die: one missing browser feature may cost its own
// effect, never the rest of the page's behaviour (SPEC FR-10). Runs the real script in a
// vm against a permissive fake DOM, so no browser or dependency is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SOURCE = readFileSync(
  new URL("../scripts/main.js", import.meta.url),
  "utf8",
);

// A stub that is every object at once: any property is another stub, calling it returns a
// stub, and it coerces to 0. Overrides pin the parts a test cares about.
function stub(overrides = {}) {
  const cache = {};
  const target = function () {};
  return new Proxy(target, {
    get(_, key) {
      if (key in overrides) return overrides[key];
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === "then") return undefined; // never look like a promise
      return (cache[key] ??= stub());
    },
    set(_, key, value) {
      overrides[key] = value;
      return true;
    },
    apply: () => stub(),
    construct: () => stub(),
  });
}

function run({
  getContext = () => stub(),
  mqlHasAddEventListener = true,
  setItem,
} = {}) {
  const appended = [];
  const warnings = [];
  const themes = [];
  const mql = () => {
    const m = { matches: false, addListener() {} };
    if (mqlHasAddEventListener) m.addEventListener = () => {};
    return m;
  };
  const nav = stub({
    appendChild: (el) => appended.push(el),
    classList: stub(),
  });
  const canvas = stub({ getContext, setAttribute() {}, className: "" });
  const hero = stub({ insertBefore() {}, addEventListener() {} });
  const toggle = stub({
    addEventListener: (type, fn) => (toggle.onclick = fn),
  });
  const root = stub({
    getAttribute: () => "dark",
    setAttribute: (k, v) => k === "data-theme" && themes.push(v),
  });
  const document = stub({
    documentElement: root,
    getElementById: (id) => (id === "theme-toggle" ? toggle : null),
    querySelector: (sel) =>
      sel === ".hero" ? hero : sel === ".nav" ? nav : null,
    querySelectorAll: () => [],
    createElement: (tag) =>
      tag === "canvas" ? canvas : stub({ setAttribute() {} }),
    addEventListener() {},
    hidden: false,
    fonts: undefined,
    startViewTransition: undefined,
  });
  const window = {
    matchMedia: mql,
    addEventListener() {},
    HTMLCanvasElement: function () {},
    ResizeObserver: undefined,
    IntersectionObserver: undefined,
    devicePixelRatio: 1,
    innerWidth: 1440,
    innerHeight: 900,
    scrollY: 0,
  };
  const context = {
    window,
    document,
    localStorage: { setItem: setItem || (() => {}), getItem: () => null },
    performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
    getComputedStyle: () => stub({ getPropertyValue: () => "" }),
    MutationObserver: function () {
      return { observe() {} };
    },
    NodeFilter: { SHOW_TEXT: 4 },
    console: {
      warn: (...a) => warnings.push(a.join(" ")),
      log() {},
      error() {},
    },
    Math,
    String,
    Object,
    Array,
    parseInt,
    parseFloat,
    setTimeout: () => 0,
  };
  vm.runInNewContext(SOURCE, context);
  return { appended, warnings, toggle, themes };
}

test("FR-10: baseline - with every feature present the script runs and adds the scroll bar", () => {
  const { appended } = run();
  assert.equal(appended.length, 1);
});

test("FR-10: no 2D canvas (blocked or unsupported) skips the hero field and keeps the rest", () => {
  let result;
  assert.doesNotThrow(() => (result = run({ getContext: () => null })));
  assert.equal(result.appended.length, 1, "scroll progress bar still added");
  assert.ok(
    result.warnings.some((w) => /canvas/i.test(w)),
    "the skip is logged",
  );
});

test("FR-10: MediaQueryList without addEventListener (Safari < 14) does not abort the script", () => {
  let result;
  assert.doesNotThrow(() => (result = run({ mqlHasAddEventListener: false })));
  assert.equal(result.appended.length, 1);
});

test("FR-10: a blocked localStorage write is logged, and the theme still switches", () => {
  const { toggle, warnings, themes } = run({
    setItem() {
      throw new Error("QuotaExceededError");
    },
  });
  assert.doesNotThrow(() => toggle.onclick());
  assert.deepEqual(themes, ["light"], "dark -> light applied despite the failed save");
  assert.ok(
    warnings.some((w) => /theme/i.test(w) && /QuotaExceededError/.test(w)),
  );
});
