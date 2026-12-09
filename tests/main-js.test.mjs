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
  observers = false,
  tokens = {},
  reduceMotion = false,
  startViewTransition,
} = {}) {
  const appended = [];
  const warnings = [];
  const themes = [];
  const listeners = { addEventListener: 0, addListener: 0 };
  const observed = { IntersectionObserver: [], ResizeObserver: [] };
  const rail = {};
  const mql = (query) => {
    const m = {
      matches: reduceMotion && /reduced-motion/.test(query),
      addListener: () => listeners.addListener++,
    };
    if (mqlHasAddEventListener)
      m.addEventListener = () => listeners.addEventListener++;
    return m;
  };
  // with observers on: a timeline of two roles, a nav link to #work, and two mono labels
  const roles = [0, 1].map((i) =>
    stub({
      getBoundingClientRect: () => ({ top: i * 200 }),
      classList: stub(),
    }),
  );
  const line = stub({
    querySelectorAll: () => roles,
    getBoundingClientRect: () => ({ top: 0 }),
    classList: stub(),
    style: { setProperty: (k, v) => (rail[k] = v) },
  });
  const link = stub({
    getAttribute: () => "#work",
    classList: stub(),
    removeAttribute() {},
    setAttribute() {},
  });
  const section = stub({ id: "work" });
  const labels = [stub(), stub()];
  const Observer = (kind) =>
    function () {
      return { observe: (el) => observed[kind].push(el), unobserve() {} };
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
    getElementById: (id) =>
      id === "theme-toggle"
        ? toggle
        : observers && id === "work"
          ? section
          : null,
    querySelector: (sel) =>
      sel === ".hero"
        ? hero
        : sel === ".nav"
          ? nav
          : observers && sel === ".timeline"
            ? line
            : null,
    querySelectorAll: (sel) =>
      !observers
        ? []
        : sel.startsWith(".nav-links")
          ? [link]
          : sel.includes(".eyebrow")
            ? labels
            : [],
    createElement: (tag) =>
      tag === "canvas" ? canvas : stub({ setAttribute() {} }),
    addEventListener() {},
    hidden: false,
    fonts: undefined,
    startViewTransition,
  });
  const window = {
    matchMedia: mql,
    addEventListener() {},
    HTMLCanvasElement: function () {},
    ResizeObserver: observers ? Observer("ResizeObserver") : undefined,
    IntersectionObserver: observers
      ? Observer("IntersectionObserver")
      : undefined,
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
    // the timeline dot's ::before before fonts settle: not yet in px
    getComputedStyle: (el, pseudo) =>
      pseudo === "::before"
        ? { top: "auto", height: "auto" }
        : stub({ getPropertyValue: (name) => tokens[name] || "" }),
    // in a browser window is the global object, so the bare names resolve too
    ResizeObserver: window.ResizeObserver,
    IntersectionObserver: window.IntersectionObserver,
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
  return { appended, warnings, toggle, themes, listeners, observed, rail };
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
  assert.deepEqual(
    themes,
    ["light"],
    "dark -> light applied despite the failed save",
  );
  assert.ok(
    warnings.some((w) => /theme/i.test(w) && /QuotaExceededError/.test(w)),
  );
});

test("FR-10: with the observers and a timeline present, every section runs and the rail is never NaN", () => {
  let r;
  assert.doesNotThrow(() => (r = run({ observers: true })));
  assert.equal(r.appended.length, 1, "scroll progress bar added");
  assert.ok(
    r.observed.IntersectionObserver.length >= 2,
    "hero and the #work section observed",
  );
  assert.ok(
    r.observed.ResizeObserver.length >= 2,
    "hero and timeline observed",
  );
  for (const k of ["--rail-top", "--rail-height", "--fill"]) {
    assert.ok(k in r.rail, k);
    assert.doesNotMatch(String(r.rail[k]), /NaN/, k + " = " + r.rail[k]);
  }
});

test("FR-10: every MediaQueryList change listener goes through onChange (Safari < 14 path)", () => {
  const modern = run({ observers: true });
  const legacy = run({ observers: true, mqlHasAddEventListener: false });
  assert.equal(modern.listeners.addEventListener, 1);
  assert.equal(legacy.listeners.addListener, modern.listeners.addEventListener);
  assert.equal(legacy.listeners.addEventListener, 0);
});

// a canvas context that records every fillStyle the hero field paints with
function recordingCanvas() {
  const fills = [];
  const ctx = stub({
    set fillStyle(v) {
      fills.push(String(v));
    },
  });
  return { fills, getContext: () => ctx };
}

test("FR-10: an accent token the field can't parse falls back to the default colour and is logged", () => {
  const { fills, getContext } = recordingCanvas();
  const { warnings } = run({
    getContext,
    reduceMotion: true, // one still frame, painted synchronously
    tokens: { "--accent": "oklch(70% 0.15 160)", "--bg": "#0c0e12" },
  });
  assert.ok(fills.length > 0, "the still frame painted");
  for (const f of fills) assert.doesNotMatch(f, /NaN/, f);
  assert.ok(
    fills.some((f) => f.startsWith("rgba(62,207,155,")),
    "default accent #3ecf9b used: " + fills[0],
  );
  assert.ok(
    warnings.some((w) => /--accent/.test(w) && /oklch/.test(w)),
    "the bad token is logged: " + warnings.join(" | "),
  );
});

test("FR-10: well-formed hex tokens (#rgb and #rrggbb) paint without a warning", () => {
  const { fills, getContext } = recordingCanvas();
  const { warnings } = run({
    getContext,
    reduceMotion: true,
    tokens: { "--accent": "#0f7a5c", "--accent-2": "#18f", "--bg": "#fbfaf7" },
  });
  assert.ok(
    fills.some((f) => f.startsWith("rgba(15,122,92,")),
    fills[0],
  );
  assert.deepEqual(warnings, []);
});

async function clickWithTransition(ready) {
  const r = run({
    startViewTransition: (apply) => {
      apply();
      return { ready };
    },
  });
  r.toggle.onclick();
  await new Promise((done) => setImmediate(done));
  return r;
}

test("FR-10: a theme transition that fails is logged, and the theme is still applied", async () => {
  const { warnings, themes } = await clickWithTransition(
    Promise.reject(new TypeError("pseudoElement unsupported")),
  );
  assert.deepEqual(themes, ["light"]);
  assert.ok(
    warnings.some((w) => /transition/i.test(w) && /pseudoElement/.test(w)),
    warnings.join(" | "),
  );
});

// the View Transitions spec skips with AbortError when another transition starts and with
// InvalidStateError when the page is hidden; both are expected, not faults
for (const name of ["AbortError", "InvalidStateError"]) {
  test(`FR-10: a theme transition skipped by the browser (${name}) is expected, not logged`, async () => {
    const skip = Object.assign(new Error("Transition was skipped"), { name });
    const { warnings, themes } = await clickWithTransition(
      Promise.reject(skip),
    );
    assert.deepEqual(themes, ["light"]);
    assert.deepEqual(warnings, []);
  });
}

test("FR-10: a token that is hex digits without the # is not a colour, so it falls back and is logged", () => {
  const { fills, getContext } = recordingCanvas();
  const { warnings } = run({
    getContext,
    reduceMotion: true,
    tokens: { "--accent": "cafe", "--bg": "#0c0e12" },
  });
  assert.ok(
    fills.some((f) => f.startsWith("rgba(62,207,155,")),
    "default accent used: " + fills[0],
  );
  assert.ok(
    warnings.some((w) => /--accent/.test(w) && /cafe/.test(w)),
    warnings.join(" | "),
  );
});
