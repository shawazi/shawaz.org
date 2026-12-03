// Every page with a navbar must offer the same destinations, and must mark the
// one you're on with aria-current="page" instead of dropping it (SPEC FR-7).
// Run: node tools/check-nav.mjs [dir]   (dir defaults to this repo; exit 1 on any mismatch)
// Prior-art: html-validate / Playwright a11y snapshots (https://html-validate.org/,
// https://playwright.dev/docs/aria-snapshots) check markup generically but cannot say
// "these three destinations on every navbar"; the repo takes no dependencies (SPEC
// non-goals), so this is the owner's existing nav-parity check ported from local master.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const EXPECTED = ["Work", "Experience", "Résumé"];
// pages that must have a navbar, so deleting or renaming it fails instead of skipping
export const REQUIRED = ["index.html"];
export const ROOT = fileURLToPath(new URL("..", import.meta.url));

export function readPages(dir) {
  const pages = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".html"))) {
    pages[f] = readFileSync(join(dir, f), "utf8");
  }
  return pages;
}

export function checkNav(pages) {
  const errors = [];
  if (!Object.keys(pages).length) return ["no .html pages found"];
  for (const page of REQUIRED)
    if (!(page in pages)) errors.push(`${page}: page is missing`);
  for (const [page, html] of Object.entries(pages)) {
    const nav = html.match(/<ul class="nav-links(?: [^"]*)?">([\s\S]*?)<\/ul>/);
    if (!nav) {
      // résumé, legal pages and 404 have no navbar by design
      if (REQUIRED.includes(page))
        errors.push(`${page}: has no navbar (<ul class="nav-links">)`);
      continue;
    }
    const links = [...nav[1].matchAll(/<a ([^>]*)>([^<]+)<\/a>/g)].map((m) => ({
      attrs: m[1],
      label: m[2].trim(),
    }));
    const labels = links.map((l) => l.label);
    const missing = EXPECTED.filter((x) => !labels.includes(x));
    if (missing.length)
      errors.push(`${page}: navbar is missing ${missing.join(", ")}`);
    for (const l of links) {
      const href = (l.attrs.match(/href="([^"]*)"/) || [])[1] || "";
      const self = href.replace(/^\.\//, "").split("#")[0] === page;
      if (self && !/aria-current="page"/.test(l.attrs)) {
        errors.push(
          `${page}: "${l.label}" links to this page but lacks aria-current="page"`,
        );
      }
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pages = readPages(process.argv[2] || ROOT);
  const errors = checkNav(pages);
  for (const e of errors) console.error(e);
  if (errors.length) process.exit(1);
  console.log(`nav ok: ${Object.keys(pages).length} pages checked`);
}
