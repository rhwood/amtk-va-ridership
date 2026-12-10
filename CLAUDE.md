# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static site that charts Amtrak Virginia ridership and on time performance (OTP) from VPRA monthly reports. The
data lives in two hand-maintained CSVs (`src/monthly-ridership.csv`, `src/monthly-otp.csv`). Deployed to GitHub Pages
under `/amtk-va-ridership/` on every push to `main`.

## Commands

Node ≥ 22.18 runs the TypeScript sources directly (type stripping); `tsc` is only used for type-checking.

```sh
npm run start:dev    # build + serve at http://localhost:8080/, restarts on changes in src/
npm run build        # type-check, then write dist/ (build:gh uses BASE_PATH=/amtk-va-ridership/)
npm test             # node:test with coverage (writes coverage/lcov.info)
npm run lint         # eslint src test
npm run format       # prettier (single quotes, 120 cols)
npm run ci-checks    # type-check + lint + test
```

Single test file / single test:

```sh
node --test test/chart.test.ts
node --test --test-name-pattern="normalizes the base path" test/build.test.ts
```

`BASE_PATH` and `PORT` env vars control the base path and preview port.

## Architecture

Everything is rendered at build time in Node; the browser gets plain HTML with inline SVG charts, one CSS file, and a
tiny ES module. There are no runtime dependencies. Build dependencies are esbuild (bundles/minifies `src/client/`) and
`lucide-static`, whose SVGs `layout.ts#lucideIcon` inlines into the HTML at build time.

Build flow (`src/build/build.ts`): `loadData()` parses both CSVs via `csv.ts` → bundles `src/client/main.ts` and
minifies `styles.css` with esbuild → for each `Page` in `pages.ts` (plus `notFound`), `layout.ts#renderPage` wraps
`page.body(data, base)` in the page shell → writes `<path>.html` into `dist/` (replaced wholesale each build). Asset
URLs get a content hash query string for cache busting. `serve.ts` mimics GitHub Pages (extensionless URLs →
`.html`, 404 fallback).

- **`pages.ts`** is where content lives: the `nav` tree (pages and groups) drives both routes and the sidebar, and
  `pages` is derived from it. Each corridor page composes `ridership()` / `otp()` sections and `notes()`. Adding a
  page = define a `Page` and add it to `nav`; in `test/build.test.ts`, also add it to the `titles` map of expected
  output files and the `labels` list of expected sidebar entries.
- **Series functions** (`SeriesFn: Row → number | undefined`) decide what is plotted; `undefined` means "no data
  this month". `ridershipSeries` drops a column's months before its first nonzero month (routes are listed as 0
  before they start, issue #877). `otpSeries` averages corridors and skips any corridor with zero riders that month,
  because suspended trains are reported as 0% OTP (issue #876). Preserve these rules when touching data handling.
- **`chart.ts`** renders SVG, legend and an accessible data table. `renderChart` is the monthly multi-year line chart
  (latest `MONTHLY_YEARS` = 7 years); `renderAnnualChart` is a line chart of every year with year-over-year change,
  where a partial (in-progress) year is compared against the same months of the prior year. Ridership is `'total'`,
  OTP is `'average'`.
- **Year colours are global**: `colorSlot(year)` counts from `FIRST_COLOR_YEAR` (2019) modulo `COLOR_SLOTS` (8), so
  a year has the same colour on every page. `MONTHLY_YEARS` must stay below `COLOR_SLOTS` (issue #181). Colours are
  CSS vars `--series-1..8` in `styles.css`; `test/styles.test.ts` enforces ≥ 3:1 contrast against `--surface` in
  both modes.
- **Theme**: every themed colour var in `:root` is a `light-dark(light, dark)` pair (no `prefers-color-scheme`
  blocks). `color-scheme` picks the side: `light dark` (system) by default, forced by `data-theme="light|dark"` on
  `<html>`. The masthead switcher (System/Light/Dark) saves the choice in `localStorage` key `theme` (absent =
  system); the `layout.ts` head script applies it before paint.
- **Client (`src/client/main.ts`)**: sidebar toggle, theme switcher and chart tooltips. Tooltips read
  `data-l`/`data-v`/`data-d` attributes emitted by `chart.ts` (`data-d` is newline-joined change lines) and pick the
  nearest point via `nearest.ts` (`data-nearest="x"`, used by annual charts, compares
  horizontal distance only).
- The narrow-screen breakpoint `(max-width: 767px)` is duplicated in `layout.ts` (`NARROW_QUERY`, also used by the
  pre-paint head script), `main.ts`, and `styles.css` — keep all three in sync.

## Conventions

- Imports use explicit `.ts` extensions; `tsconfig` has `erasableSyntaxOnly` and `verbatimModuleSyntax`, so no
  enums/namespaces/parameter properties and use `import type` for types.
- Icons are pulled from [Lucide](https://lucide.dev) (`lucide-static`) via `layout.ts#lucideIcon` whenever Lucide has
  a suitable icon; only hand-draw an SVG when it does not. Keep the Lucide ISC credit comment in the page.
- HTML is built with template strings; pass user-visible text through `escapeHtml` where it isn't a literal.
- Updating data needs no code changes: append rows to the CSVs (columns `Year,Month,` then one per corridor; empty
  cells parse as 0) and new months/years appear automatically.

## Git workflow

- Never work on or commit to `main`. Create a branch before making changes; changes reach `main` only through pull
  requests.
