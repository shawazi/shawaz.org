# shawaz.org — Specification

Inherits the default engineering standards in `~/.claude/lib/standards/ENGINEERING-STANDARDS.md`
(ES-1..ES-99); departures are listed under `## Standards exceptions`.

## Purpose and users

Shawaz Imam's personal portfolio and résumé site. Readers are recruiters, clients and anyone checking his work. It also hosts the privacy policy and terms that Google requires for his personal OAuth apps (Life Ops).

## Scope and non-goals

- In scope: static pages (`index.html`, `resume.html`, `privacy.html`, `terms.html`, `404.html`) and their styles, scripts and images, plus the checks in `tools/` and `tests/`.
- Not on `master`: some pages and the résumé PDF exist only in unshipped local work (see Open questions).
- Non-goals: no backend, no build step, no forms, no tracking beyond what is already on the pages.

## Domain glossary

- **Résumé PDF:** what printing `resume.html` produces (BR-3). No PDF is committed on `master`.
- **Legal pages:** `privacy.html` and `terms.html`, linked from the Google OAuth consent screen of the owner's personal apps.

## Business rules

- **BR-1:** The site names no business, client, vendor, production domain, host, phone number or deployed stack (owner, 2026-10-03: "stop revealing information about production in our public profiles"). It covers every file Pages serves, SPEC and tests included, and unshipped work. Test: `tests/site.test.mjs` scans every published text file against the `BR1_DENY_TERMS` CI secret.
- **BR-2:** Only roles and claims backed by real repos or the owner's confirmation appear. The pre-2026 résumé is not a source.
- **BR-3:** The résumé PDF is exactly one page.
- **BR-4:** The legal pages describe only the owner's personal tools, name no business or client, and are `noindex`.

## Functional requirements

- **FR-1:** `index.html` presents the portfolio. Acceptance: it loads at https://shawaz.org/ with no console errors.
- **FR-2:** `resume.html` prints to a one-page PDF. Acceptance: `pdfinfo` reports `Pages: 1`.
- **FR-3:** `privacy.html` states what Google data the owner's tools access, that it isn't shared or sold, that use complies with the Google API Services User Data Policy (Limited Use), and how to revoke access. Acceptance: it is served at https://shawaz.org/privacy.html.
- **FR-4:** `terms.html` states the tools are personal, provided as is, and links the privacy policy. Acceptance: it is served at https://shawaz.org/terms.html.
- FR-5 and FR-6 are reserved for another branch in flight.
- **FR-7:** Every page with a navbar offers Work, Experience and Résumé, and a link to the page itself carries `aria-current="page"`. `index.html` must have a navbar, and a run that finds no pages fails; the tool checks its own repo from any working directory. It exits 1 when a navbar is wrong and 2, with one line naming the directory and the error code, when the directory or a page in it cannot be read. Acceptance: `node tools/check-nav.mjs` exits 0; `tests/check-nav.test.mjs`.
- **FR-8:** Every local `href`/`src` on every page, and every manifest icon, resolves to a file in the repo; the sitemap lists exactly the indexable pages (BR-4). Acceptance: `tests/site.test.mjs`.
- **FR-9:** Every page applies the reader's saved light/dark choice before first paint, from the one shared `scripts/theme-init.js` in `<head>`. The dark tokens are declared twice in `styles/main.css` (system preference, and the toggle's `data-theme="dark"`) and the two blocks must stay identical. Acceptance: `tests/site.test.mjs`.
- **FR-10:** `scripts/main.js` degrades per feature: a missing 2D canvas, an old `MediaQueryList` without `addEventListener`, or blocked storage costs only that effect, never the rest of the script, and each is logged with `console.warn`. A colour token the hero field cannot parse (anything but `#` hex) falls back to the default colour and is logged, instead of painting black. A theme transition that fails is logged; one the browser skips (`AbortError`, or `InvalidStateError` on a hidden page) is expected and not logged; the theme is applied either way. Acceptance: `tests/main-js.test.mjs`.
- **FR-11:** Every page declares `color-scheme` (`light dark`; résumé `only light`); the résumé's back link meets WCAG AA in every theme combination; the legal pages link home and use the site fonts; the project grid leaves no empty column; the toolbox grid fills its last row at every width (a short last row widens its cards). Acceptance: `tests/site.test.mjs`, plus 375/1440 px screenshots in light and dark.

## Data model and sources of truth

Static files in this repo. The `master` branch of `shawazi/shawaz.org` is the source of truth.

## External integrations and failure behaviour

- **GitHub Pages** serves `master` at shawaz.org (`CNAME`). If Pages fails, the site is down, and nothing else depends on it except the OAuth consent screen links (FR-3, FR-4).
- **Google Fonts:** if unreachable, system fonts are used.
- **Browser features** (canvas, View Transitions, IntersectionObserver, ResizeObserver, storage): each is feature-checked; without it the page renders complete and still (FR-10).

## Edge cases and error handling

Unknown paths get `404.html` (absolute asset paths, since it is served at any URL).
Blocked `localStorage` (private mode): the system theme applies and the choice is not saved; logged with `console.warn` (FR-9, FR-10).

## Non-functional requirements

- Security and privacy: BR-1 and BR-4. No secrets in the repo.
- Performance: static assets only.
- Accessibility: readable at 375 px and 1440 px, in light and dark modes; WCAG 2.2 AA contrast; every focusable element shows a visible focus ring.
- Observability: there is no backend and no tracker, so failures in the page are reported to the browser console (`console.warn`), never swallowed.
- Style: the source is hand-formatted, not Prettier-formatted. A checkout opts out of the machine formatter for JS/CSS with a local `.claude/toolchain.json` (`{"js": {"fmt": ""}, "css": {"fmt": ""}}`), so a commit doesn't reflow whole files.
- Testing: `node tools/check-nav.mjs && node --test` (Node 24, no dependencies), run by `.github/workflows/checks.yml` on every push and pull request. The BR-1 test reads its deny-list from the `BR1_DENY_TERMS` environment variable (a CI secret), because the list itself would name what BR-1 protects. It is skipped when unset (local runs, forks' pull requests), and CI fails on a push when the secret is missing, so the guard cannot silently stop running.

## Deployment and environments

Push to `master` of `shawazi/shawaz.org` over the `github.com-personal` SSH host. Pages deploys automatically.

## Standards exceptions

- **ES-15 (security headers):** GitHub Pages sets no custom headers; HTTPS is enforced by Pages. There are no forms or user input to protect.
- **ES-76 (44 px touch targets):** navbar links are 35 px and inline text links are text height; they meet WCAG 2.2 AA 2.5.8 (24 px or inline), which ES-80 requires.
- **ES-82/83 (one set of tokens):** `resume.html` keeps its own print tokens because it must print as a single Letter page (BR-3).
- **ES-56/83 (one copy):** the dark token block appears twice in `styles/main.css`, because plain CSS cannot share a block between `@media (prefers-color-scheme: dark)` and `[data-theme="dark"]`, and `light-dark()` would give `main.js` an unresolved string from `getComputedStyle`. A test keeps the copies identical (FR-9). The `<head>` boilerplate of the legal pages repeats because the site has no build step (non-goals).
- **ES-91..ES-94 (structured logs, alerts, analytics):** a static page with no backend and a "no trackers" promise; the console is its only log.

## Open questions

- OPEN QUESTION: BR-1 forbids naming a business or client, yet the résumé and the Experience section name a company the owner contracts for (added by the owner's own commits). Are employers listed under BR-2 exempt from BR-1? Until answered the pages stay as the owner wrote them, and the BR-1 deny-list secret should leave that name out.

- OPEN QUESTION: a local checkout holds unshipped work ahead of `master` (seen 2026-11-12). It is unclear whether that work is meant to ship; anything from it must pass BR-1 first.

## Change log

- 2026-12-09: Upgrade cycle UPG-202612096508 (evidence: docs/upgrades/UPG-202612096508.md): FR-10 covers unparseable colour tokens and failed theme transitions; FR-7 tool exits 2 on an unreadable directory or page; FR-9 pins the two dark token blocks as identical; FR-11 toolbox grid leaves no empty cell.
- 2026-12-03: Review fixes: BR-1 covers every published file; the FR-7 gate fails on a missing navbar or no pages; CI fails closed on push without the BR-1 secret.
- 2026-12-02: Upgrade cycle UPG-202612023fe4: FR-7..FR-11, standards citation and exceptions; scope corrected to what is on `master`.
- 2026-11-12: SPEC written. Added the legal pages for the Life Ops OAuth consent screen (FR-3, FR-4, BR-4).
