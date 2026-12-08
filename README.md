# Amtrak Virginia Ridership Visualizer

Amtrak Virginia Ridership Visualizer is an open source visualizer for ridership data provided by the Virginia Passenger Rail Authority.

[![CI](https://github.com/rhwood/amtk-va-ridership/actions/workflows/ci.yaml/badge.svg)](https://github.com/rhwood/amtk-va-ridership/actions/workflows/ci.yaml)
[![Deploy Site](https://github.com/rhwood/amtk-va-ridership/actions/workflows/deploy.yaml/badge.svg)](https://github.com/rhwood/amtk-va-ridership/actions/workflows/deploy.yaml)
[![codecov](https://codecov.io/gh/rhwood/amtk-va-ridership/graph/badge.svg?token=nvlk4tlg8M)](https://codecov.io/gh/rhwood/amtk-va-ridership)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/rhwood/amtk-va-ridership/badge)](https://securityscorecards.dev/viewer/?uri=github.com/rhwood/amtk-va-ridership)

## Updating the data

1. Add the new month's figures from the VPRA reports to
   [`src/monthly-ridership.csv`](src/monthly-ridership.csv) and [`src/monthly-otp.csv`](src/monthly-otp.csv).
2. Open a pull request with just the CSV changes. CI builds the site and runs the tests.
3. Merge it. The [Deploy Site](.github/workflows/deploy.yaml) workflow rebuilds and publishes the site.

No code changes are needed: charts pick up new months and new years automatically.
Each page shows a monthly chart of the latest seven years (a year has the same colour on every
page) and an annual chart of every year with its change from the year before; a year that is
still in progress is compared with the same months of the previous year.

## How the site is built

The site is plain static HTML. `src/build/build.ts` runs in Node at build time, reads the CSVs,
and writes one HTML page per route into `dist/` with each chart drawn as inline SVG. The browser
only downloads that HTML, a small stylesheet, and about 1 KB of JavaScript for the menu button
and the chart tooltips. There are no runtime dependencies.

| Path | Purpose |
| --- | --- |
| `src/monthly-*.csv` | The data |
| `src/build/pages.ts` | Navigation, page titles, and page text |
| `src/build/chart.ts` | Chart rendering (SVG, legend, data table) |
| `src/build/layout.ts` | Page shell: header, sidebar, `<head>` |
| `src/build/build.ts` | Writes `dist/` |
| `src/build/serve.ts` | Local preview server |
| `src/client/` | Browser script and stylesheet |
| `test/` | Tests (Node's built-in test runner) |

Requires Node 22.18 or later, which runs the TypeScript sources directly.

## Development scripts

```sh
npm install          # install build/test tools
npm run start:dev    # build and serve at http://localhost:8080/, restarting on changes in src/
npm run build        # production build into dist/
npm run build:gh     # build for GitHub Pages (served from /amtk-va-ridership/)
npm start            # serve an existing dist/
npm test             # run the tests with coverage (coverage/lcov.info)
npm run lint         # eslint
npm run format       # prettier
npm run ci-checks    # type-check, lint and test
```

Set `BASE_PATH` (and `PORT` for the server) to preview a build under another path, for example
`BASE_PATH=/amtk-va-ridership/ npm run start:dev`.
