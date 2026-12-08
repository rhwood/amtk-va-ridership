import type { Row } from './csv.ts';

/** Picks the value to plot from one CSV row. */
export type SeriesFn = (row: Row) => number;

export interface Point {
  name: number;
  x: number;
  y: number;
}

export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The year every colour slot is counted from, so a year has the same colour on every page. */
export const FIRST_COLOR_YEAR = 2019;
/** Number of colour slots defined in styles.css (`.c0` … `.c7`). */
export const COLOR_SLOTS = 8;

/** Distinct years in the source, in source order, from `startYear` on. */
export const getYears = (source: Row[], startYear: number): number[] =>
  source.reduce(
    (prev: number[], row) =>
      prev.some((x) => x === row.Year) ? prev : row.Year >= startYear ? [...prev, row.Year] : prev,
    [],
  );

/** One point per month of `year`. */
export const getMonthlyData = (source: Row[], year: number, yFn: SeriesFn): Point[] =>
  source.filter((row) => row.Year === year).map((row) => ({ name: row.Year, x: row.Month, y: yFn(row) }));

/**
 * Five evenly spaced y-axis ticks spanning every row of the source (not only the years shown),
 * rounded out to a multiple of `base`.
 */
export const getRange = (source: Row[], nFn: SeriesFn, base: number = 1000): number[] => {
  let max = 0;
  let min = Number.MAX_SAFE_INTEGER;
  for (const row of source) {
    const n = nFn(row);
    max = max < n ? n : max;
    min = min > n ? n : min;
  }
  max = Math.ceil(max / base) * base;
  min = Math.floor(min / base) * base;
  const segments = 4;
  return Array.from({ length: segments + 1 }, (_e, i) => min + ((max - min) / segments) * i);
};

export const colorSlot = (year: number): number =>
  (((year - FIRST_COLOR_YEAR) % COLOR_SLOTS) + COLOR_SLOTS) % COLOR_SLOTS;

export const formatValue = (y: number, isPercentage: boolean): string =>
  isPercentage
    ? `${y.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%`
    : y.toLocaleString('en-US');

export const formatTick = (t: number, isPercentage: boolean): string =>
  t.toLocaleString('en-US') + (isPercentage ? '%' : '');

export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

export interface ChartOptions {
  /** Short description used for the SVG label and table caption, e.g. "Norfolk ridership". */
  title: string;
  source: Row[];
  seriesFn: SeriesFn;
  /** Rounding base for the y-axis range. */
  base?: number;
  isPercentage?: boolean;
  startYear?: number;
}

// Chart geometry, in SVG viewBox units.
const WIDTH = 640;
const HEIGHT = 300;
const MARGIN = { top: 16, right: 16, bottom: 36, left: 72 };
const INSET = 12; // keeps the first and last month's points off the plot edges
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;

const round = (n: number): number => Math.round(n * 10) / 10;

/** Render one multi-year monthly line chart, with legend and data table, as static HTML. */
export function renderChart({
  title,
  source,
  seriesFn,
  base = 1000,
  isPercentage = false,
  startYear = 2019,
}: ChartOptions): string {
  const years = getYears(source, startYear);
  const ticks = getRange(source, seriesFn, base);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const span = hi - lo || 1;
  const xPos = (month: number): number =>
    round(MARGIN.left + INSET + ((month - 1) * (PLOT_W - 2 * INSET)) / (months.length - 1));
  const yPos = (value: number): number => round(MARGIN.top + (1 - (value - lo) / span) * PLOT_H);
  const series = years.map((year) => ({
    year,
    slot: colorSlot(year),
    points: getMonthlyData(source, year, seriesFn).sort((a, b) => a.x - b.x),
  }));

  const legend = series
    .map(({ year, slot }) => `<li class="c${slot}"><span class="swatch"></span>${year}</li>`)
    .join('');

  const grid = ticks
    .map((t) => {
      const y = yPos(t);
      return (
        `<line class="grid" x1="${MARGIN.left}" x2="${WIDTH - MARGIN.right}" y1="${y}" y2="${y}"/>` +
        `<text class="tick" x="${MARGIN.left - 8}" y="${y}" text-anchor="end" dominant-baseline="middle">` +
        `${formatTick(t, isPercentage)}</text>`
      );
    })
    .join('');

  const baseline = HEIGHT - MARGIN.bottom;
  const xAxis =
    `<line class="axis" x1="${MARGIN.left}" x2="${WIDTH - MARGIN.right}" y1="${baseline}" y2="${baseline}"/>` +
    months
      .map((m, i) => `<text class="tick" x="${xPos(i + 1)}" y="${baseline + 24}" text-anchor="middle">${m}</text>`)
      .join('');

  const lines = series
    .map(({ year, slot, points }) => {
      const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xPos(p.x)} ${yPos(p.y)}`).join('');
      const dots = points
        .map(
          (p) =>
            `<circle cx="${xPos(p.x)}" cy="${yPos(p.y)}" r="4" ` +
            `data-l="${months[p.x - 1]} ${year}" data-v="${formatValue(p.y, isPercentage)}"/>`,
        )
        .join('');
      return `<g class="series c${slot}"><path d="${d}"/>${dots}</g>`;
    })
    .join('');

  const rows = months
    .map((m, i) => {
      const cells = series
        .map(({ points }) => {
          const point = points.find((p) => p.x === i + 1);
          return `<td>${point ? formatValue(point.y, isPercentage) : ''}</td>`;
        })
        .join('');
      return `<tr><th scope="row">${m}</th>${cells}</tr>`;
    })
    .join('');
  const head = series.map(({ year }) => `<th scope="col">${year}</th>`).join('');
  const label = escapeHtml(title);

  return (
    `<figure class="chart">` +
    `<ul class="legend" aria-hidden="true">${legend}</ul>` +
    `<div class="plot">` +
    `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label} by month, ` +
    `${years.join(', ')}. The data table below lists every value.">` +
    `${grid}${xAxis}${lines}</svg>` +
    `<div class="tip" hidden></div>` +
    `</div>` +
    `<details class="data"><summary>Data table</summary>` +
    `<div class="table-wrap"><table><caption>${label}</caption>` +
    `<thead><tr><th scope="col">Month</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>` +
    `</details>` +
    `</figure>`
  );
}
