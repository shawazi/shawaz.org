// Static invariants of the published pages. Each test names the SPEC rule it pins.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readPages, ROOT } from "../tools/check-nav.mjs";

// every path below is repo-relative; node --test gives each file its own process
process.chdir(ROOT);
const pages = readPages(ROOT);
const names = Object.keys(pages);
const head = (html) => html.slice(0, html.indexOf("</head>"));
const isNoindex = (html) => /<meta name="robots" content="noindex"/.test(html);

test("FR-8: every local href and src resolves to a file in the repo", () => {
  const broken = [];
  for (const [page, html] of Object.entries(pages)) {
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:|#|data:)/.test(url)) continue;
      const path = url.split(/[?#]/)[0].replace(/^\.?\//, "") || "index.html";
      const file = path.endsWith("/") ? path + "index.html" : path;
      if (!existsSync(file)) broken.push(`${page}: ${url}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("FR-8: the manifest's icons exist", () => {
  const manifest = JSON.parse(readFileSync("site.webmanifest", "utf8"));
  for (const icon of manifest.icons)
    assert.ok(existsSync(icon.src.replace(/^\//, "")), icon.src);
});

test("FR-9: every page applies the saved theme from the shared script, in <head>", () => {
  const missing = names.filter(
    (p) =>
      !/<script src="[./]*\/?scripts\/theme-init\.js"><\/script>/.test(
        head(pages[p]),
      ),
  );
  assert.deepEqual(missing, []);
});

test("FR-9 / ES: no page carries its own copy of the theme snippet or legal styles", () => {
  const copies = names.filter((p) =>
    /localStorage\.getItem\("shawaz-theme"\)/.test(pages[p]),
  );
  assert.deepEqual(copies, [], "inline theme snippets");
  const styled = names.filter(
    (p) => /main class="legal"/.test(pages[p]) && /<style>/.test(pages[p]),
  );
  assert.deepEqual(styled, [], "legal pages with inline <style>");
});

test("BR-4: the legal pages and the 404 page are noindex", () => {
  for (const p of ["privacy.html", "terms.html", "404.html"])
    assert.ok(isNoindex(pages[p]), p);
});

test("BR-4: the sitemap lists exactly the indexable pages", () => {
  const xml = readFileSync("sitemap.xml", "utf8");
  const listed = [
    ...xml.matchAll(/<loc>https:\/\/shawaz\.org\/([^<]*)<\/loc>/g),
  ]
    .map((m) => m[1] || "index.html")
    .sort();
  const indexable = names.filter((p) => !isNoindex(pages[p])).sort();
  assert.deepEqual(listed, indexable);
});

test("every page has a language, a viewport and a title", () => {
  for (const [p, html] of Object.entries(pages)) {
    assert.match(html, /<html lang="en">/, p);
    assert.match(
      html,
      /<meta name="viewport" content="width=device-width, initial-scale=1.0" \/>/,
      p,
    );
    assert.match(html, /<title>[^<]+<\/title>/, p);
  }
});

test("attribute values escape & (no ambiguous ampersands)", () => {
  const bad = [];
  for (const [p, html] of Object.entries(pages)) {
    for (const [, v] of html.matchAll(/="([^"]*)"/g)) {
      if (/&(?!(amp|lt|gt|quot|#\d+);)/.test(v))
        bad.push(`${p}: ${v.slice(0, 60)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("the manifest names the same role as the home page title", () => {
  const manifest = JSON.parse(readFileSync("site.webmanifest", "utf8"));
  const title = pages["index.html"].match(/<title>([^<]+)<\/title>/)[1];
  assert.equal(manifest.name, title);
});

// Everything GitHub Pages can serve: every regular text file outside .git and the
// git-ignored local folders (lstat skips the sandbox's character-device mount targets).
const BINARY = /\.(png|ico|jpe?g|gif|webp|pdf|woff2?)$/i;
const LOCAL = new Set([
  ".git",
  ".supervisor",
  ".claude",
  ".playwright-mcp",
  "node_modules",
]);
function publishedTextFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (LOCAL.has(name)) continue;
    const path = join(dir, name);
    const st = lstatSync(path);
    if (st.isDirectory()) out.push(...publishedTextFiles(path));
    else if (st.isFile() && !BINARY.test(name)) out.push(relative(ROOT, path));
  }
  return out.sort();
}

test("BR-1: the leak scan covers docs, tests and tools as well as the pages", () => {
  const files = publishedTextFiles(ROOT);
  for (const f of [
    "SPEC.md",
    "README.md",
    "index.html",
    "tools/check-nav.mjs",
    "tests/site.test.mjs",
    ".github/workflows/checks.yml",
  ]) {
    assert.ok(files.includes(f), f);
  }
  assert.ok(
    !files.some((f) => f.startsWith(".git/") || f.startsWith(".supervisor/")),
  );
});

// BR-1: the terms themselves would leak what BR-1 protects, so they come from the
// environment (a CI secret), never from this public repo.
const deny = (process.env.BR1_DENY_TERMS || "")
  .split(",")
  .map((t) => t.trim().toLowerCase())
  .filter(Boolean);

test(
  "BR-1: no published file names a denied business, vendor, host or unshipped work",
  { skip: deny.length ? false : "BR1_DENY_TERMS is not set" },
  () => {
    const files = publishedTextFiles(ROOT);
    const hits = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8").toLowerCase();
      for (const t of deny)
        if (text.includes(t)) hits.push(`${f}: term #${deny.indexOf(t) + 1}`);
    }
    assert.deepEqual(hits, []);
  },
);

test("FR-11: every page declares its color schemes, so browsers don't force-darken it", () => {
  const want = { "resume.html": "only light" };
  for (const [p, html] of Object.entries(pages)) {
    const m = head(html).match(
      /<meta name="color-scheme" content="([^"]+)" \/>/,
    );
    assert.equal(m && m[1], want[p] || "light dark", p);
  }
});

test("FR-11: the résumé's back link follows the chosen theme, not only the system one", () => {
  const css = pages["resume.html"];
  assert.doesNotMatch(
    css,
    /@media \(prefers-color-scheme: dark\) \{\s*\.bar a/,
    "system-only override",
  );
  assert.match(css, /\.bar a \{[^}]*color: var\(--bar-link\)/);
  assert.match(css, /:root\[data-theme="dark"\] \{[^}]*--bar-link:/);
});

test("FR-11: the legal pages link back home and load the site's fonts", () => {
  for (const p of ["privacy.html", "terms.html"]) {
    assert.match(pages[p], /<a class="back" href="\.\/">/, p);
    assert.match(
      head(pages[p]),
      /fonts\.googleapis\.com\/css2\?family=Inter/,
      p,
    );
  }
});

test("FR-11: the project grid collapses empty tracks instead of leaving a blank column", () => {
  const css = readFileSync("styles/main.css", "utf8");
  assert.match(css, /\.work \{[^}]*grid-template-columns: repeat\(auto-fit,/);
});

test("FR-11: the toolbox grid widens a short last row instead of leaving an empty cell", () => {
  const css = readFileSync("styles/main.css", "utf8");
  // wide: three per row on six tracks; two left over span 3 each, one left over spans the row
  assert.match(css, /\.skills \{[^}]*grid-template-columns: repeat\(6,/);
  assert.match(
    css,
    /\.skill-group:nth-child\(3n \+ 1\):nth-last-child\(2\),\s*\.skill-group:nth-child\(3n \+ 2\):last-child \{\s*grid-column: span 3;/,
  );
  assert.match(
    css,
    /\.skill-group:nth-child\(3n \+ 1\):last-child \{\s*grid-column: 1 \/ -1;/,
  );
  // two columns: an odd one out spans both
  assert.match(
    css,
    /@media \(max-width: 900px\) \{[^@]*\.skills \.skill-group:nth-child\(odd\):last-child \{\s*grid-column: 1 \/ -1;/,
  );
  // the two-column reset ties the six-track spans on specificity, so it must come after them
  const spans = css.indexOf(".skill-group:nth-child(3n + 1):last-child");
  const reset = css.indexOf(".skills .skill-group:nth-child(n)");
  assert.ok(
    spans > 0 && reset > spans,
    `reset at ${reset} must follow spans at ${spans}`,
  );
});

// Dark mode is declared twice in main.css: once for the system preference (no saved choice)
// and once for the toggle's data-theme="dark". Plain CSS cannot share one block between a
// media query and a selector, and light-dark() would hand main.js an unresolved string from
// getComputedStyle, so the two copies stay and this test keeps them identical (FR-9).
function darkTokens(css) {
  const decls = (body) =>
    Object.fromEntries(
      [...body.matchAll(/([\w-]+)\s*:\s*([^;]+);/g)].map((m) => [
        m[1],
        m[2].trim(),
      ]),
    );
  const system = css.match(
    /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{([^}]*)\}/,
  );
  const chosen = css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
  return {
    system: system ? decls(system[1]) : null,
    chosen: chosen ? decls(chosen[1]) : null,
  };
}

test("FR-9: the system-dark and chosen-dark token blocks are identical", () => {
  const { system, chosen } = darkTokens(
    readFileSync("styles/main.css", "utf8"),
  );
  assert.ok(system && chosen, "both dark blocks found");
  assert.ok(
    Object.keys(system).length >= 10,
    "the blocks hold the colour tokens",
  );
  assert.deepEqual(chosen, system);
});

test("FR-9: the parity check catches a token changed in only one dark block", () => {
  const css = readFileSync("styles/main.css", "utf8");
  const drifted = css.replace(
    /(:root\[data-theme="dark"\]\s*\{[^}]*--accent:\s*)#[0-9a-f]+/i,
    "$1#ff0000",
  );
  assert.notEqual(drifted, css, "the fixture changed the chosen-dark block");
  const { system, chosen } = darkTokens(drifted);
  assert.notDeepEqual(chosen, system);
});
