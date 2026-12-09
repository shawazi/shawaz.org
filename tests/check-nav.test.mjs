// FR-7: every page with a navbar offers the same destinations and marks its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkNav,
  EXPECTED,
  readPages,
  REQUIRED,
  ROOT,
} from "../tools/check-nav.mjs";

const TOOL = fileURLToPath(new URL("../tools/check-nav.mjs", import.meta.url));

const nav = (items) => `<nav><ul class="nav-links">${items}</ul></nav>`;
const full = nav(
  '<li><a href="#work">Work</a></li><li><a href="#experience">Experience</a></li>' +
    '<li><a href="./resume.html">Résumé</a></li>',
);

test("FR-7: the expected destinations are the ones index.html offers", () => {
  assert.deepEqual(EXPECTED, ["Work", "Experience", "Résumé"]);
});

test("FR-7: a page whose navbar has every destination passes", () => {
  assert.deepEqual(checkNav({ "index.html": full }), []);
});

test("FR-7: a navbar missing a destination is reported", () => {
  const errors = checkNav({
    "index.html": nav(
      '<li><a href="#work">Work</a></li><li><a href="./resume.html">Résumé</a></li>',
    ),
  });
  assert.deepEqual(errors, ["index.html: navbar is missing Experience"]);
});

test("FR-7: a navbar link to the page itself needs aria-current=page", () => {
  const page = nav(
    '<li><a href="./index.html#work">Work</a></li><li><a href="#experience">Experience</a></li>' +
      '<li><a href="./resume.html">Résumé</a></li>',
  );
  assert.deepEqual(checkNav({ "index.html": page }), [
    'index.html: "Work" links to this page but lacks aria-current="page"',
  ]);
  const marked = page.replace(
    'href="./index.html#work"',
    'href="./index.html#work" aria-current="page"',
  );
  assert.deepEqual(checkNav({ "index.html": marked }), []);
});

test("FR-7: pages without a navbar (résumé, legal, 404) are skipped by design", () => {
  assert.deepEqual(
    checkNav({ "index.html": full, "terms.html": "<main>no nav</main>" }),
    [],
  );
});

test("FR-7: index.html must have a navbar; losing it is an error, not a skip", () => {
  assert.deepEqual(REQUIRED, ["index.html"]);
  assert.deepEqual(checkNav({ "index.html": "<main>no nav</main>" }), [
    'index.html: has no navbar (<ul class="nav-links">)',
  ]);
  const extraClass = full.replace(
    'class="nav-links"',
    'class="nav-links compact"',
  );
  assert.deepEqual(checkNav({ "index.html": extraClass }), []);
});

test("FR-7: a required page that is missing altogether is reported", () => {
  assert.deepEqual(checkNav({ "terms.html": "<main>no nav</main>" }), [
    "index.html: page is missing",
  ]);
});

test("FR-7: a run that finds no pages fails", () => {
  assert.deepEqual(checkNav({}), ["no .html pages found"]);
});

test("FR-7: the CLI checks the repo it lives in, from any working directory", () => {
  const out = execFileSync("node", [TOOL], {
    cwd: fileURLToPath(new URL(".", import.meta.url)),
  }).toString();
  const count = Object.keys(readPages(ROOT)).length;
  assert.ok(count > 0);
  assert.match(out, new RegExp(`nav ok: ${count} pages checked`));
});

test("FR-7: the CLI exits 1 when a directory has no pages", () => {
  const empty = mkdtempSync(join(tmpdir(), "nav-"));
  const r = spawnSync("node", [TOOL, empty]);
  rmSync(empty, { recursive: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr.toString(), /no \.html pages found/);
});

test("FR-7: an unreadable directory is a one-line error with exit 2, not a stack trace or a nav failure", () => {
  const missing = join(tmpdir(), "nav-missing-" + process.pid);
  const r = spawnSync("node", [TOOL, missing]);
  const err = r.stderr.toString();
  assert.equal(r.status, 2, err);
  assert.equal(
    err.trim(),
    `check-nav: cannot read ${missing}: ENOENT (no such file or directory)`,
  );
});

test(
  "FR-7: a page the tool cannot read is exit 2 naming the code, not a crash",
  { skip: process.getuid?.() === 0 && "root reads any file" },
  () => {
    const dir = mkdtempSync(join(tmpdir(), "nav-locked-"));
    const page = join(dir, "index.html");
    writeFileSync(page, full);
    chmodSync(page, 0o000);
    const r = spawnSync("node", [TOOL, dir]);
    chmodSync(page, 0o600);
    rmSync(dir, { recursive: true });
    const err = r.stderr.toString();
    assert.equal(r.status, 2, err);
    assert.match(
      err.trim(),
      /^check-nav: cannot read .+: EACCES \(permission denied\)$/,
    );
  },
);

test("FR-7: 'no pages' stays exit 1: checkNav reports it, it is not a read error", () => {
  // readPages on an empty directory returns {} without throwing, so the exit-2 path is not taken
  const empty = mkdtempSync(join(tmpdir(), "nav-empty-"));
  assert.deepEqual(readPages(empty), {});
  rmSync(empty, { recursive: true });
});
