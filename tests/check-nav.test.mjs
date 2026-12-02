// FR-7: every page with a navbar offers the same destinations and marks its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkNav, EXPECTED } from "../tools/check-nav.mjs";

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
  assert.deepEqual(checkNav({ "terms.html": "<main>no nav</main>" }), []);
});

test("FR-7: the site as committed passes", async () => {
  const { readPages } = await import("../tools/check-nav.mjs");
  assert.deepEqual(checkNav(readPages(".")), []);
});
