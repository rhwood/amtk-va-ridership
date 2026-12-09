import { MONTHLY_YEARS, type SeriesFn, renderAnnualChart, renderChart } from './chart.ts';
import type { Row } from './csv.ts';

export interface SiteData {
  ridership: Row[];
  otp: Row[];
}

export interface Page {
  /** URL path below the base path, without extension; '' is the home page. */
  path: string;
  /** Navigation label. */
  label: string;
  /** Document title. */
  title: string;
  /** Main content HTML; `base` is the site's base path, e.g. '/' or '/amtk-va-ridership/'. */
  body: (data: SiteData, base: string) => string;
}

export interface NavGroup {
  label: string;
  pages: Page[];
}

export type NavEntry = Page | NavGroup;

export const isGroup = (entry: NavEntry): entry is NavGroup => 'pages' in entry;

const byMonth = `<h3>By month (last ${MONTHLY_YEARS} years)</h3>`;
const byYear = `<h3>By year</h3>`;

/**
 * Riders summed over `columns`, leaving out each column's months before its first month with
 * riders: routes are listed as 0 before they start (issue #877). Later zeros, such as a
 * suspension, are kept. Undefined when none of the columns has started yet.
 */
export function ridershipSeries(data: SiteData, columns: string[]): SeriesFn {
  const monthIndex = (row: Row): number => row.Year * 12 + row.Month;
  const starts = columns.map((column) => {
    const first = data.ridership
      .filter((row) => row[column] > 0)
      .reduce((min, row) => Math.min(min, monthIndex(row)), Infinity);
    return { column, first };
  });
  return (row) => {
    const started = starts.filter(({ first }) => monthIndex(row) >= first);
    return started.length === 0 ? undefined : started.reduce((sum, { column }) => sum + row[column], 0);
  };
}

const ridership = (data: SiteData, name: string, columns: string[]): string => {
  const title = `${name} ridership`;
  const source = data.ridership;
  const seriesFn = ridershipSeries(data, columns);
  const startYear = 2019;
  return (
    `<h2>Ridership</h2>` +
    byMonth +
    renderChart({ title, source, seriesFn, startYear, showChanges: true }) +
    byYear +
    renderAnnualChart({ title, source, seriesFn, kind: 'total', base: 10000, startYear })
  );
};

/** CSV columns of the rail corridors, which are the ones with on time performance. */
export const RAIL_CORRIDORS = ['NewportNews', 'Norfolk', 'Richmond', 'Roanoke'];

/**
 * On time performance averaged over `corridors` (one corridor gives its own value). A corridor
 * with no riders in a month is left out, because suspended trains are reported as 0% on time
 * (issue #876). Undefined when none of the corridors ran.
 */
export function otpSeries(data: SiteData, corridors: string[]): SeriesFn {
  const riders = new Map(data.ridership.map((row) => [`${row.Year}-${row.Month}`, row]));
  return (row) => {
    const ridersRow = riders.get(`${row.Year}-${row.Month}`);
    const values = corridors.filter((c) => ridersRow?.[c] !== 0).map((c) => row[c]);
    return values.length === 0 ? undefined : values.reduce((a, b) => a + b, 0) / values.length;
  };
}

const otp = (data: SiteData, name: string, corridors: string[], startYear = 2019): string => {
  const title = `${name} on time performance`;
  const source = data.otp;
  const seriesFn = otpSeries(data, corridors);
  return (
    `<h2>On Time Performance</h2>` +
    byMonth +
    renderChart({ title, source, seriesFn, base: 10, isPercentage: true, startYear }) +
    byYear +
    renderAnnualChart({ title, source, seriesFn, kind: 'average', base: 10, isPercentage: true, startYear })
  );
};

const notes = (...items: string[]): string =>
  `<h2>Notes</h2><ul class="notes">${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

const links = (primary: [string, string][], secondary: [string, string][]): string =>
  `<p class="actions">${primary.map(([href, text]) => `<a class="button" href="${href}">${text}</a>`).join('')}</p>` +
  `<p class="actions">${secondary.map(([href, text]) => `<a href="${href}">${text}</a>`).join('')}</p>`;

const overall: Page = {
  path: '',
  label: 'Overall',
  title: 'Amtrak Virginia Ridership | Overall',
  body: (data) =>
    `<h1>Overall</h1>` +
    `<p>The Virginia Passenger Rail Authority (VPRA) sponsors eight Amtrak trains on four corridors. ` +
    `This site visualizes the ridership data for those trains as provided monthly by the VPRA.</p>` +
    ridership(data, 'Overall', [...RAIL_CORRIDORS, 'HamptonRoadsBus', 'RichmondBus']) +
    otp(data, 'Overall', RAIL_CORRIDORS),
};

const newportNews: Page = {
  path: 'corridors/newport-news',
  label: 'Newport News',
  title: 'Amtrak Virginia Ridership | Newport News',
  body: (data) =>
    `<h1>Newport News Corridor</h1>` +
    ridership(data, 'Newport News', ['NewportNews']) +
    otp(data, 'Newport News', ['NewportNews']) +
    notes('A roundtrip cancelled due to the pandemic was resumed in July 2022.'),
};

const norfolk: Page = {
  path: 'corridors/norfolk',
  label: 'Norfolk',
  title: 'Amtrak Virginia Ridership | Norfolk',
  body: (data) =>
    `<h1>Norfolk Corridor</h1>` +
    ridership(data, 'Norfolk', ['Norfolk']) +
    otp(data, 'Norfolk', ['Norfolk']) +
    notes(
      'A second roundtrip was added in March 2019.',
      'A third roundtrip was added in July 2022.',
      'Starting in January 2026, one roundtrip was replaced with buses to accommodate the Long Bridge project.',
    ),
};

const richmond: Page = {
  path: 'corridors/richmond',
  label: 'Richmond',
  title: 'Amtrak Virginia Ridership | Richmond',
  body: (data) =>
    `<h1>Richmond Corridor</h1>` +
    `<p>The Richmond corridor consists of Northeast Regional services terminating at Richmond Main Street station. ` +
    `The entirety of the Richmond corridor is shared with the Newport News corridor, and all of the Richmond ` +
    `corridor except the Richmond Main Street station is shared with the Norfolk corridor.</p>` +
    ridership(data, 'Richmond', ['Richmond']) +
    otp(data, 'Richmond', ['Richmond']) +
    notes(
      'Service only on this corridor was suspended from April 2020 to September 2021 due to the pandemic.',
      'In September 2021, service was extended from Richmond Staple Mills station to Richmond Main Street station.',
      'Starting in January 2026, service was replaced with buses to accommodate the Long Bridge project.',
    ),
};

const roanoke: Page = {
  path: 'corridors/roanoke',
  label: 'Roanoke',
  title: 'Amtrak Virginia Ridership | Roanoke',
  body: (data) =>
    `<h1>Roanoke Corridor</h1>` +
    ridership(data, 'Roanoke', ['Roanoke']) +
    otp(data, 'Roanoke', ['Roanoke']) +
    notes('A second roundtrip was added in July 2022.'),
};

const hamptonRoadsBus: Page = {
  path: 'corridors/hampton-roads-bus',
  label: 'Hampton Roads Express Bus',
  title: 'Amtrak Virginia Ridership | Hampton Roads Express Bus',
  body: (data) =>
    `<h1>Hampton Roads Express Bus Corridor</h1>` +
    ridership(data, 'Hampton Roads Express Bus', ['HamptonRoadsBus']) +
    notes(
      'Supplemental bus service for Hampton Roads started in January 2026.',
      'On Time Performance is not provided for Express Bus routes.',
    ),
};

const richmondBus: Page = {
  path: 'corridors/richmond-bus',
  label: 'Richmond Express Bus',
  title: 'Amtrak Virginia Ridership | Richmond Express Bus',
  body: (data) =>
    `<h1>Richmond Express Bus Corridor</h1>` +
    ridership(data, 'Richmond Express Bus', ['RichmondBus']) +
    notes(
      'Supplemental bus service for Richmond started in March 2026.',
      'On Time Performance is not provided for Express Bus routes.',
    ),
};

const sources: Page = {
  path: 'sources',
  label: 'Sources',
  title: 'Amtrak Virginia Ridership | Sources',
  body: () =>
    `<h1>Sources</h1>` +
    `<p>The data for this visualizer is sourced from the Virginia Passenger Rail Authority, which periodically ` +
    `provides updated ridership and on time performance (OTP) statistics.</p>` +
    `<p>VPRA publishes this data monthly as PDF reports, one report per calendar year. The data from these PDF ` +
    `reports are copied by hand into a CSV file which is used to produce the graphs in this visualizer.</p>` +
    links(
      [
        ['https://github.com/rhwood/amtk-va-ridership/blob/main/src/monthly-ridership.csv', 'Ridership CSV Data'],
        ['https://github.com/rhwood/amtk-va-ridership/blob/main/src/monthly-otp.csv', 'OTP CSV Data'],
      ],
      [
        ['https://vapassengerrailauthority.org/resources/ridership-reports/', 'Ridership Reports'],
        ['https://vapassengerrailauthority.org/resources/resources-otp-reports/', 'OTP Reports'],
        ['https://vapassengerrailauthority.org/about/executive-directors-reports/', 'Executive Director&#39;s Reports'],
        ['https://vapassengerrailauthority.org', 'VPRA'],
      ],
    ),
};

const support: Page = {
  path: 'support',
  label: 'Support',
  title: 'Amtrak Virginia Ridership | Support Page',
  body: () =>
    `<h1>Support</h1>` +
    `<p>This site is not affiliated with Amtrak or the Virginia Passenger Rail Authority.</p>` +
    `<p>This site was built as much to learn and practice the underlying techniques as to provide a visualization ` +
    `for publicly provided data available elsewhere. Please report any issues on GitHub.</p>` +
    `<p>Made by 🤖 prompted by ✋ with ❤️ and ☕️ in Herndon, Virginia.</p>` +
    links(
      [['https://github.com/rhwood/amtk-va-ridership/issues', 'GitHub Issues']],
      [
        ['https://www.amtrak.com/virginia', 'Amtrak'],
        ['https://vapassengerrailauthority.org', 'VPRA'],
        ['https://en.wikipedia.org/wiki/Amtrak_Virginia', 'Wikipedia'],
      ],
    ),
};

/** Navigation, in display order. */
export const nav: NavEntry[] = [
  overall,
  { label: 'Corridors', pages: [newportNews, norfolk, richmond, roanoke, hamptonRoadsBus, richmondBus] },
  sources,
  support,
];

export const pages: Page[] = nav.flatMap((entry) => (isGroup(entry) ? entry.pages : [entry]));

export const notFound: Page = {
  path: '404',
  label: '',
  title: 'Amtrak Virginia Ridership | Page Not Found',
  body: (_data, base) =>
    `<h1>404 Page not found</h1>` +
    `<p>We didn&#39;t find a page that matches the address you navigated to.</p>` +
    `<p class="actions"><a class="button" href="${base}">Take me home</a></p>`,
};
