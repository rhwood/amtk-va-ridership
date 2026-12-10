import type { Row } from './csv.ts';

/** Picks the value to plot from one CSV row; `undefined` means there is no data for that month. */
export type SeriesFn = (row: Row) => number | undefined;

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
/**
 * Most years a monthly chart shows (the latest ones). Kept below COLOR_SLOTS so the years in
 * one chart never share a colour while every year keeps one colour on every page (issue #181).
 */
export const MONTHLY_YEARS = 7;

/** Distinct years in the source, in source order, from `startYear` on. */
export const getYears = (source: Row[], startYear: number): number[] =>
  source.reduce(
    (prev: number[], row) =>
      prev.some((x) => x === row.Year) ? prev : row.Year >= startYear ? [...prev, row.Year] : prev,
    [],
  );

/** One point per month of `year` that has data. */
export const getMonthlyData = (source: Row[], year: number, yFn: SeriesFn): Point[] =>
  source.flatMap((row) => {
    const y = row.Year === year ? yFn(row) : undefined;
    return y === undefined ? [] : [{ name: row.Year, x: row.Month, y }];
  });

/**
 * Five evenly spaced y-axis ticks spanning every value in the source, rounded out to a multiple
 * of `base`. Months without data are ignored; with no data at all the ticks run from 0 to `base`.
 */
export const getRange = (source: Row[], nFn: SeriesFn, base: number = 1000): number[] => {
  let max = 0;
  let min = Number.MAX_SAFE_INTEGER;
  for (const row of source) {
    const n = nFn(row);
    if (n === undefined) {
      continue;
    }
    max = max < n ? n : max;
    min = min > n ? n : min;
  }
  if (min > max) {
    min = 0;
    max = base;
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

const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => htmlEntities[c]);

export interface ChartOptions {
  /** Short description used for the SVG label and table caption, e.g. "Norfolk ridership". */
  title: string;
  source: Row[];
  seriesFn: SeriesFn;
  /** Rounding base for the y-axis range. */
  base?: number;
  isPercentage?: boolean;
  startYear?: number;
  /** Add the change from the same month last year and from the previous month to tooltips. */
  showChanges?: boolean;
}

// Chart geometry, in SVG viewBox units.
const WIDTH = 640;
const HEIGHT = 300;
const MARGIN = { top: 16, right: 48, bottom: 36, left: 72 }; // right: room for the latest year's label
const ANNUAL_MARGIN = { top: 16, right: 16, bottom: 56, left: 72 };
const INSET = 12; // keeps the first and last month's points off the plot edges
const PLOT_W = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = HEIGHT - MARGIN.top - MARGIN.bottom;

const round = (n: number): number => Math.round(n * 10) / 10;

const percentChange = (value: number, previous: number | undefined): number | undefined =>
  previous === undefined || previous === 0 ? undefined : ((value - previous) / previous) * 100;

/**
 * Tooltip lines for one month: the percent change from the same month a year earlier and from
 * the month before (December of the previous year for January). A comparison is left out when
 * the earlier month has no data or is 0.
 */
export function monthlyChanges(source: Row[], seriesFn: SeriesFn, year: number, month: number): string[] {
  const valueAt = (y: number, m: number): number | undefined => {
    const row = source.find((r) => r.Year === y && r.Month === m);
    return row ? seriesFn(row) : undefined;
  };
  const value = valueAt(year, month);
  if (value === undefined) {
    return [];
  }
  const [prevYear, prevMonth] = month === 1 ? [year - 1, 12] : [year, month - 1];
  const lines: string[] = [];
  const yoy = percentChange(value, valueAt(year - 1, month));
  if (yoy !== undefined) {
    lines.push(`${formatChange(yoy, 'total')} vs ${months[month - 1]} ${year - 1}`);
  }
  const mom = percentChange(value, valueAt(prevYear, prevMonth));
  if (mom !== undefined) {
    lines.push(`${formatChange(mom, 'total')} vs ${months[prevMonth - 1]} ${prevYear}`);
  }
  return lines;
}

/** Joins tooltip lines for a data attribute; main.ts splits them on newlines. */
const tooltipLines = (lines: string[]): string => lines.join('&#10;');

/** Render one multi-year monthly line chart, with legend and data table, as static HTML. */
export function renderChart({
  title,
  source,
  seriesFn,
  base = 1000,
  isPercentage = false,
  startYear = 2019,
  showChanges = false,
}: ChartOptions): string {
  const years = getYears(source, startYear)
    .filter((year) => getMonthlyData(source, year, seriesFn).length > 0)
    .slice(-MONTHLY_YEARS);
  const ticks = getRange(
    source.filter((row) => years.includes(row.Year)),
    seriesFn,
    base,
  );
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
      // Start a new segment after a gap so no line is drawn across months without data.
      const d = points
        .map((p, i) => `${i === 0 || p.x !== points[i - 1].x + 1 ? 'M' : 'L'}${xPos(p.x)} ${yPos(p.y)}`)
        .join('');
      const dots = points
        .map(
          (p) =>
            `<circle cx="${xPos(p.x)}" cy="${yPos(p.y)}" r="4" ` +
            `data-l="${months[p.x - 1]} ${year}" data-v="${formatValue(p.y, isPercentage)}"` +
            (showChanges ? ` data-d="${tooltipLines(monthlyChanges(source, seriesFn, year, p.x))}"` : '') +
            `/>`,
        )
        .join('');
      return `<g class="series c${slot}"><path d="${d}"/>${dots}</g>`;
    })
    .join('');

  // Name the latest year at the end of its line, so it can be found without relying on colour.
  const latest = series[series.length - 1];
  const lastPoint = latest?.points[latest.points.length - 1];
  const endLabel = lastPoint
    ? `<text class="end-label" x="${xPos(lastPoint.x) + 9}" y="${yPos(lastPoint.y)}" dominant-baseline="middle">` +
      `${latest.year}</text>`
    : '';

  const rows = months
    .map((m, i) => {
      const cells = series
        .map(({ points }) => {
          const point = points.find((p) => p.x === i + 1);
          if (!point) {
            return '<td></td>';
          }
          const changes = showChanges ? monthlyChanges(source, seriesFn, point.name, point.x) : [];
          return `<td>${formatValue(point.y, isPercentage)}${changes.map((c) => `<small>${c}</small>`).join('')}</td>`;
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
    `${grid}${xAxis}${lines}${endLabel}</svg>` +
    `<div class="tip" hidden></div>` +
    `</div>` +
    `<details class="data"><summary>Data table<span class="visually-hidden">: ${label} by month</span></summary>` +
    `<div class="table-wrap"><table><caption>${label}</caption>` +
    `<thead><tr><th scope="col">Month</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>` +
    `</details>` +
    `</figure>`
  );
}

/** How a year's monthly values combine: summed (ridership) or averaged (on time performance). */
export type AnnualKind = 'total' | 'average';

export interface AnnualPoint {
  year: number;
  value: number;
  /** Months with a value, which are the months compared with the previous year. */
  months: number[];
  /** True when the year has fewer than 12 months with a value. */
  partial: boolean;
  /**
   * Change from the same months of the previous year: percent for totals, percentage points for
   * averages. Undefined for the first year or when the previous year has nothing to compare.
   */
  change?: number;
}

const combine = (values: number[], kind: AnnualKind): number | undefined => {
  if (values.length === 0) {
    return undefined;
  }
  const sum = values.reduce((a, b) => a + b, 0);
  return kind === 'total' ? sum : sum / values.length;
};

/**
 * One value per year from `startYear` on, over the months that have a value; a year with no
 * values is left out.
 */
export function getAnnual(source: Row[], startYear: number, seriesFn: SeriesFn, kind: AnnualKind): AnnualPoint[] {
  const valuesIn = (year: number, monthSet?: number[]): number[] =>
    source
      .filter((row) => row.Year === year && (!monthSet || monthSet.includes(row.Month)))
      .map(seriesFn)
      .filter((v) => v !== undefined);
  const result: AnnualPoint[] = [];
  for (const year of getYears(source, startYear)) {
    const value = combine(valuesIn(year), kind);
    if (value === undefined) {
      continue;
    }
    const yearMonths = source.filter((row) => row.Year === year && seriesFn(row) !== undefined).map((row) => row.Month);
    const previous = combine(valuesIn(year - 1, yearMonths), kind);
    let change: number | undefined;
    if (previous !== undefined && year - 1 >= startYear) {
      if (kind === 'average') {
        change = value - previous;
      } else if (previous !== 0) {
        change = ((value - previous) / previous) * 100;
      }
    }
    result.push({ year, value, months: yearMonths, partial: yearMonths.length < 12, change });
  }
  return result;
}

/** Month span of a partial year, e.g. "Jan–Oct". */
export const monthSpan = (monthList: number[]): string => {
  const first = months[Math.min(...monthList) - 1];
  const last = months[Math.max(...monthList) - 1];
  return first === last ? first : `${first}–${last}`;
};

/** Months named for a comparison: a span when consecutive ("Jan–Oct"), otherwise listed ("Jan, Mar"). */
export const monthList = (monthNumbers: number[]): string => {
  const sorted = [...monthNumbers].sort((a, b) => a - b);
  const consecutive = sorted.every((m, i) => i === 0 || m === sorted[i - 1] + 1);
  return consecutive ? monthSpan(sorted) : sorted.map((m) => months[m - 1]).join(', ');
};

/** "+12.4%" / "−3.1%" for totals, "+2.3 pts" for averages; uses a true minus sign. */
export const formatChange = (change: number, kind: AnnualKind): string => {
  const fixed = Math.abs(change).toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const sign = fixed === '0.0' ? '±' : change > 0 ? '+' : '−';
  return `${sign}${fixed}${kind === 'total' ? '%' : ' pts'}`;
};

export interface AnnualChartOptions {
  title: string;
  source: Row[];
  seriesFn: SeriesFn;
  kind: AnnualKind;
  /** Rounding base for the y-axis maximum. */
  base?: number;
  isPercentage?: boolean;
  startYear?: number;
}

/**
 * Render a line chart of yearly totals or averages; each point's tooltip gives the change from
 * the year before. A year without all 12 months is labelled with the months it covers, and when
 * it is the latest year (still in progress) it gets a hollow point and a dashed segment.
 */
export function renderAnnualChart({
  title,
  source,
  seriesFn,
  kind,
  base = 1000,
  isPercentage = false,
  startYear = 2019,
}: AnnualChartOptions): string {
  const items = getAnnual(source, startYear, seriesFn, kind);
  const formatAnnual = (v: number): string =>
    kind === 'total' ? Math.round(v).toLocaleString('en-US') : formatValue(v, isPercentage);
  const plotW = WIDTH - ANNUAL_MARGIN.left - ANNUAL_MARGIN.right;
  const plotH = HEIGHT - ANNUAL_MARGIN.top - ANNUAL_MARGIN.bottom;
  const values = items.map((item) => item.value);
  const lo = values.length > 0 ? Math.floor(Math.min(...values) / base) * base : 0;
  const top = values.length > 0 ? Math.ceil(Math.max(...values) / base) * base : base;
  const hi = top > lo ? top : lo + base;
  const ticks = Array.from({ length: 5 }, (_e, i) => lo + ((hi - lo) / 4) * i);
  const span = hi - lo; // never 0: hi is above lo
  const yPos = (value: number): number => round(ANNUAL_MARGIN.top + (1 - (value - lo) / span) * plotH);
  const band = plotW / Math.max(items.length, 1);
  const xPos = (i: number): number => round(ANNUAL_MARGIN.left + band * (i + 0.5));
  const baseline = HEIGHT - ANNUAL_MARGIN.bottom;
  const compareText = (item: AnnualPoint): string =>
    item.change === undefined
      ? ''
      : `${formatChange(item.change, kind)} vs ${item.partial ? `${monthList(item.months)} ` : ''}${item.year - 1}`;

  const grid = ticks
    .map((t) => {
      const y = yPos(t);
      return (
        `<line class="grid" x1="${ANNUAL_MARGIN.left}" x2="${WIDTH - ANNUAL_MARGIN.right}" y1="${y}" y2="${y}"/>` +
        `<text class="tick" x="${ANNUAL_MARGIN.left - 8}" y="${y}" text-anchor="end" dominant-baseline="middle">` +
        `${formatTick(t, isPercentage)}</text>`
      );
    })
    .join('');

  const segment = (from: number, to: number): string =>
    items
      .slice(from, to)
      .map((item, i) => `${i === 0 ? 'M' : 'L'}${xPos(from + i)} ${yPos(item.value)}`)
      .join('');
  const lastFull = items.length > 0 && items[items.length - 1].partial ? items.length - 1 : items.length;
  const line =
    `<path d="${segment(0, lastFull)}"/>` +
    (lastFull < items.length && lastFull > 0
      ? `<path class="partial" d="${segment(lastFull - 1, items.length)}"/>`
      : '');

  const points = items
    .map((item, i) => {
      const x = xPos(i);
      const y = yPos(item.value);
      const label = item.partial ? `${item.year} (${monthList(item.months)})` : `${item.year}`;
      return (
        `<circle${i >= lastFull ? ' class="partial"' : ''} cx="${x}" cy="${y}" r="4" data-l="${label}" ` +
        `data-v="${formatAnnual(item.value)}" data-d="${compareText(item)}"/>`
      );
    })
    .join('');

  const labels = items
    .map((item, i) => {
      const x = xPos(i);
      return (
        `<text class="tick" x="${x}" y="${baseline + 24}" text-anchor="middle">${item.year}</text>` +
        (item.partial
          ? `<text class="tick" x="${x}" y="${baseline + 46}" text-anchor="middle">${monthList(item.months)}</text>`
          : '')
      );
    })
    .join('');

  const rows = items
    .map(
      (item) =>
        `<tr><th scope="row">${item.year}${item.partial ? ` (${monthList(item.months)})` : ''}</th>` +
        `<td>${formatAnnual(item.value)}</td><td>${compareText(item)}</td></tr>`,
    )
    .join('');
  const label = escapeHtml(title);
  const what = kind === 'total' ? 'Total' : 'Average';

  return (
    `<figure class="chart">` +
    `<div class="plot" data-nearest="x">` +
    `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${label} by year, ` +
    `${items.map((item) => item.year).join(', ')}. The data table below lists every value.">` +
    `${grid}<line class="axis" x1="${ANNUAL_MARGIN.left}" x2="${WIDTH - ANNUAL_MARGIN.right}" ` +
    `y1="${baseline}" y2="${baseline}"/>${labels}<g class="series cbar">${line}${points}</g></svg>` +
    `<div class="tip" hidden></div>` +
    `</div>` +
    `<details class="data"><summary>Data table<span class="visually-hidden">: ${label} by year</span></summary>` +
    `<div class="table-wrap"><table><caption>${label}</caption>` +
    `<thead><tr><th scope="col">Year</th><th scope="col">${what}</th>` +
    `<th scope="col">Change from previous year</th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `</details>` +
    `</figure>`
  );
}
