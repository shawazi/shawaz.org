# shawaz.org

Personal portfolio and resume site for Shawaz Imam.

## Current State

- **Status:** Working
- **Last real activity:** 2026-12-02
- **Deployed:** [shawaz.org](https://shawaz.org) via GitHub Pages
- **Spec:** [SPEC.md](SPEC.md)

## Setup

Plain HTML/CSS/JS with no build step and no dependencies. Open `index.html` in a browser or push to GitHub Pages.

## Checks

```sh
node tools/check-nav.mjs && node --test   # Node 24
```

CI (`.github/workflows/checks.yml`) runs the same on every push and pull request.

### Files

- `index.html` -- portfolio
- `resume.html` -- printable resume (one Letter page)
- `privacy.html`, `terms.html` -- legal pages for personal OAuth apps (noindex)
- `styles/main.css`, `scripts/main.js`, `scripts/theme-init.js`
- `tools/check-nav.mjs`, `tests/` -- checks
