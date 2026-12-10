import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  MONTHLY_YEARS,
  colorSlot,
  escapeHtml,
  formatChange,
  formatTick,
  formatValue,
  getAnnual,
  getMonthlyData,
  getRange,
  getYears,
  monthList,
  monthSpan,
  monthlyChanges,
  renderAnnualChart,
  renderChart,
} from '../src/build/chart.ts';
import type { Row } from '../src/build/csv.ts';

const rows: Row[] = [
  { Year: 2019, Month: 1, A: 1234, B: 50 },
  { Year: 2019, Month: 2, A: 2345, B: 60 },
  { Year: 2020, Month: 1, A: 5678, B: 70 },
  { Year: 2021, Month: 1, A: 120, B: 80 },
];

describe('data helpers (same behaviour as the old MultiYearChart.tsx)', () => {
  test('getYears lists distinct years from startYear on, in source order', () => {
    assert.deepEqual(getYears(rows, 2019), [2019, 2020, 2021]);
    assert.deepEqual(getYears(rows, 2020), [2020, 2021]);
    assert.deepEqual(getYears(rows, 2030), []);
  });

  test('getMonthlyData returns one point per month of the year', () => {
    assert.deepEqual(
      getMonthlyData(rows, 2019, (r) => r.A),
      [
        { name: 2019, x: 1, y: 1234 },
        { name: 2019, x: 2, y: 2345 },
      ],
    );
  });

  test('months without data are skipped', () => {
    const fn = (r: Row): number | undefined => (r.Month === 2 ? undefined : r.A);
    assert.deepEqual(
      getMonthlyData(rows, 2019, fn).map((p) => p.x),
      [1],
    );
    assert.deepEqual(
      getRange(rows, (r) => (r.A > 2000 ? undefined : r.A)),
      [0, 500, 1000, 1500, 2000],
    );
    assert.deepEqual(
      getRange(rows, () => undefined),
      [0, 250, 500, 750, 1000],
    );
  });

  test('years without any data are left out of the monthly chart', () => {
    const html = renderChart({ title: 'T', source: rows, seriesFn: (r) => (r.Year < 2021 ? undefined : r.A) });
    assert.doesNotMatch(html, /<\/span>2019<\/li>|<\/span>2020<\/li>/);
    assert.match(html, /<\/span>2021<\/li>/);
  });

  test('a gap breaks the monthly line', () => {
    const source: Row[] = [1, 2, 3, 4].map((m) => ({ Year: 2024, Month: m, A: m === 3 ? 0 : 100 * m }));
    const html = renderChart({ title: 'T', source, seriesFn: (r) => (r.A === 0 ? undefined : r.A), startYear: 2024 });
    const d = /<path d="([^"]+)"/.exec(html)?.[1] ?? '';
    assert.equal(d.split('M').length - 1, 2);
    assert.equal(html.split('<circle').length - 1, 3);
    assert.doesNotMatch(html, /data-l="Mar 2024"/);
    assert.match(html, /<th scope="row">Mar<\/th><td><\/td>/);
  });

  test('getRange gives five ticks rounded out to the base, across every row', () => {
    assert.deepEqual(
      getRange(rows, (r) => r.A),
      [0, 1500, 3000, 4500, 6000],
    );
    assert.deepEqual(
      getRange(rows, (r) => r.B, 10),
      [50, 57.5, 65, 72.5, 80],
    );
  });
});

describe('formatting', () => {
  test('values match the old tooltip text', () => {
    assert.equal(formatValue(21436, false), '21,436');
    assert.equal(formatValue(85, true), '85.00%');
    assert.equal(formatValue(66.6666, true), '66.67%');
  });

  test('ticks match the old axis labels', () => {
    assert.equal(formatTick(15000, false), '15,000');
    assert.equal(formatTick(47.5, true), '47.5%');
  });

  test('a year keeps the same colour slot everywhere', () => {
    assert.equal(colorSlot(2019), 0);
    assert.equal(colorSlot(2026), 7);
    assert.equal(colorSlot(2027), 0);
  });

  test('the years in one monthly chart never share a colour (issue #181)', () => {
    for (let first = 2019; first < 2060; first++) {
      const slots = Array.from({ length: MONTHLY_YEARS }, (_e, i) => colorSlot(first + i));
      assert.equal(new Set(slots).size, MONTHLY_YEARS, `${first}`);
    }
  });

  test('changes', () => {
    assert.equal(formatChange(12.44, 'total'), '+12.4%');
    assert.equal(formatChange(-3.06, 'total'), '−3.1%');
    assert.equal(formatChange(2.3, 'average'), '+2.3 pts');
    assert.equal(formatChange(0.01, 'average'), '±0.0 pts');
  });

  test('month spans', () => {
    assert.equal(monthSpan([1, 2, 3, 10]), 'Jan–Oct');
    assert.equal(monthSpan([1]), 'Jan');
    assert.equal(monthList([3, 1, 2]), 'Jan–Mar');
    assert.equal(monthList([1, 3]), 'Jan, Mar');
  });
});

describe('renderChart', () => {
  const html = renderChart({ title: 'Test <ridership>', source: rows, seriesFn: (r) => r.A, startYear: 2020 });

  test('shows only the years from startYear on, coloured by year', () => {
    assert.match(html, /<li class="c1"><span class="swatch"><\/span>2020<\/li><li class="c2">/);
    assert.doesNotMatch(html, />2019</);
  });

  test('fits the y ticks to the years shown', () => {
    for (const tick of ['>0<', '>1,500<', '>3,000<', '>4,500<', '>6,000<']) {
      assert.ok(html.includes(tick), tick);
    }
    const latest = renderChart({ title: 'T', source: rows, seriesFn: (r) => r.A, startYear: 2021 });
    for (const tick of ['>0<', '>250<', '>500<', '>750<', '>1,000<']) {
      assert.ok(latest.includes(tick), tick);
    }
  });

  test(`shows at most the latest ${MONTHLY_YEARS} years`, () => {
    const many: Row[] = Array.from({ length: 10 }, (_e, i) => ({ Year: 2019 + i, Month: 1, A: 100 + i }));
    const chart = renderChart({ title: 'T', source: many, seriesFn: (r) => r.A });
    const legend = [...chart.matchAll(/<\/span>(\d{4})<\/li>/g)].map((m) => Number(m[1]));
    assert.deepEqual(legend, [2022, 2023, 2024, 2025, 2026, 2027, 2028]);
  });

  test('labels every point for the tooltip and the data table', () => {
    assert.match(html, /data-l="Jan 2020" data-v="5,678"/);
    assert.match(html, /<th scope="row">Jan<\/th><td>5,678<\/td><td>120<\/td>/);
  });

  test('escapes the title', () => {
    assert.ok(html.includes('Test &lt;ridership&gt;'));
  });

  test('formats percentages', () => {
    const otp = renderChart({ title: 'OTP', source: rows, seriesFn: (r) => r.B, base: 10, isPercentage: true });
    assert.match(otp, /data-v="50.00%"/);
    assert.ok(otp.includes('>57.5%<'));
  });
});

describe('getAnnual', () => {
  const full = (year: number, value: number): Row[] =>
    Array.from({ length: 12 }, (_e, i) => ({ Year: year, Month: i + 1, V: value }));

  test('totals each year and gives the percent change', () => {
    const annual = getAnnual([...full(2019, 10), ...full(2020, 15)], 2019, (r) => r.V, 'total');
    assert.deepEqual(
      annual.map(({ year, value, partial, change }) => ({ year, value, partial, change })),
      [
        { year: 2019, value: 120, partial: false, change: undefined },
        { year: 2020, value: 180, partial: false, change: 50 },
      ],
    );
  });

  test('compares a partial year with the same months of the year before', () => {
    const partial: Row[] = [
      { Year: 2021, Month: 1, V: 20 },
      { Year: 2021, Month: 2, V: 20 },
    ];
    const rows2020 = full(2020, 10).map((r) => (r.Month > 2 ? { ...r, V: 1000 } : r));
    const [, current] = getAnnual([...rows2020, ...partial], 2020, (r) => r.V, 'total');
    assert.equal(current.partial, true);
    assert.deepEqual(current.months, [1, 2]);
    assert.equal(current.value, 40);
    assert.equal(current.change, 100);
  });

  const noService = (r: Row): number | undefined => (r.V === 0 ? undefined : r.V);

  test('averages skip months without data and give the change in points', () => {
    const rows2023 = full(2023, 70);
    const rows2024 = full(2024, 80).map((r) => (r.Month === 12 ? { ...r, V: 0 } : r));
    const annual = getAnnual([...rows2023, ...rows2024, ...full(2025, 0)], 2019, noService, 'average');
    assert.deepEqual(
      annual.map(({ year, value, change }) => ({ year, value, change })),
      [
        { year: 2023, value: 70, change: undefined },
        { year: 2024, value: 80, change: 10 },
      ],
    );
  });

  test('compares an average only over the months with data', () => {
    const rows2025 = full(2025, 70).map((r) => (r.Month === 1 ? { ...r, V: 90 } : r));
    const rows2026: Row[] = [
      { Year: 2026, Month: 1, V: 80 },
      { Year: 2026, Month: 2, V: 0 },
    ];
    const [, current] = getAnnual([...rows2025, ...rows2026], 2025, noService, 'average');
    assert.deepEqual(current.months, [1]);
    assert.equal(current.change, -10);
    const html = renderAnnualChart({
      title: 'T',
      source: [...rows2025, ...rows2026],
      seriesFn: noService,
      kind: 'average',
      base: 10,
      isPercentage: true,
    });
    assert.match(html, /data-l="2026 \(Jan\)" data-v="80.00%" data-d="−10.0 pts vs Jan 2025"/);
  });

  test('does not compare with years before startYear or a zero total', () => {
    const annual = getAnnual([...full(2019, 0), ...full(2020, 5), ...full(2021, 5)], 2020, (r) => r.V, 'total');
    assert.equal(annual[0].change, undefined);
    assert.equal(annual[1].change, 0);
    assert.equal(getAnnual([...full(2019, 0), ...full(2020, 5)], 2019, (r) => r.V, 'total')[1].change, undefined);
  });
});

describe('renderAnnualChart', () => {
  const source: Row[] = [
    ...Array.from({ length: 12 }, (_e, i) => ({ Year: 2023, Month: i + 1, V: 900 })),
    ...Array.from({ length: 12 }, (_e, i) => ({ Year: 2024, Month: i + 1, V: 1000 })),
    ...Array.from({ length: 10 }, (_e, i) => ({ Year: 2025, Month: i + 1, V: 1100 })),
  ];
  const html = renderAnnualChart({ title: 'Test', source, seriesFn: (r) => r.V, kind: 'total' });

  test('draws a line through the full years and a dashed segment to the partial year', () => {
    const paths = [...html.matchAll(/<path( class="partial")? d="([^"]+)"\/>/g)];
    assert.equal(paths.length, 2);
    assert.equal(paths[0][1], undefined);
    assert.equal(paths[0][2].split('L').length, 2);
    assert.equal(paths[1][1], ' class="partial"');
  });

  test('gives each year a point with its value and change for the tooltip', () => {
    assert.match(
      html,
      /<circle cx="[\d.]+" cy="[\d.]+" r="4" data-l="2024" data-v="12,000" data-d="\+11.1% vs 2023"\/>/,
    );
    assert.match(
      html,
      /<circle class="partial" [^>]*data-l="2025 \(Jan–Oct\)" data-v="11,000" data-d="\+10.0% vs Jan–Oct 2024"/,
    );
    assert.doesNotMatch(html, /class="change"/);
  });

  test('fits the axis to the values, rounded out to the base', () => {
    for (const tick of ['>10,000<', '>10,500<', '>12,000<']) {
      assert.ok(html.includes(tick), tick);
    }
  });

  test('lists every year in the data table', () => {
    assert.match(html, /<tr><th scope="row">2023<\/th><td>10,800<\/td><td><\/td><\/tr>/);
    assert.match(html, /<tr><th scope="row">2025 \(Jan–Oct\)<\/th><td>11,000<\/td><td>\+10.0% vs Jan–Oct 2024<\/td>/);
  });

  test('formats averages as percentages', () => {
    const otp = renderAnnualChart({
      title: 'OTP',
      source,
      seriesFn: (r) => r.V / 20,
      kind: 'average',
      base: 10,
      isPercentage: true,
    });
    assert.match(otp, /data-l="2024" data-v="50.00%"/);
    assert.match(otp, /data-d="\+5.0 pts vs Jan–Oct 2024"/);
  });

  test("labels a route's first year by its months but marks only the latest year as in progress", () => {
    const rows: Row[] = [
      ...Array.from({ length: 8 }, (_e, i) => ({ Year: 2024, Month: i + 5, V: 10 })),
      ...Array.from({ length: 12 }, (_e, i) => ({ Year: 2025, Month: i + 1, V: 10 })),
      ...Array.from({ length: 3 }, (_e, i) => ({ Year: 2026, Month: i + 1, V: 10 })),
    ];
    const chart = renderAnnualChart({ title: 'T', source: rows, seriesFn: (r) => r.V, kind: 'total', base: 10 });
    assert.match(chart, /<circle cx="[\d.]+" cy="[\d.]+" r="4" data-l="2024 \(May–Dec\)"/);
    assert.match(chart, /<circle class="partial" [^>]*data-l="2026 \(Jan–Mar\)"/);
    assert.equal(chart.split('class="partial"').length - 1, 2); // the dashed segment and the 2026 point
  });

  test('handles no data', () => {
    assert.ok(renderAnnualChart({ title: 'None', source: [], seriesFn: (r) => r.V, kind: 'total' }).includes('>0<'));
  });
});

describe('monthly change tooltips', () => {
  const source: Row[] = [
    { Year: 2024, Month: 1, V: 100 },
    { Year: 2024, Month: 12, V: 200 },
    { Year: 2025, Month: 1, V: 150 },
    { Year: 2025, Month: 2, V: 300 },
    { Year: 2025, Month: 3, V: 30 },
  ];
  const fn = (r: Row): number => r.V;

  test('give the change from the same month last year and from the previous month', () => {
    assert.deepEqual(monthlyChanges(source, fn, 2025, 1), ['+50.0% vs Jan 2024', '−25.0% vs Dec 2024']);
    assert.deepEqual(monthlyChanges(source, fn, 2025, 2), ['+100.0% vs Jan 2025']);
  });

  test('leave out comparisons with missing or zero months', () => {
    assert.deepEqual(monthlyChanges(source, fn, 2024, 1), []);
    assert.deepEqual(
      monthlyChanges([...source, { Year: 2025, Month: 4, V: 5 }], (r) => (r.Month === 3 ? 0 : r.V), 2025, 4),
      [],
    );
    assert.deepEqual(monthlyChanges(source, fn, 2030, 1), []);
  });

  test('are also listed in the data table for keyboard and screen reader users', () => {
    const html = renderChart({ title: 'T', source, seriesFn: fn, showChanges: true, startYear: 2025 });
    assert.match(html, /<td>150<small>\+50.0% vs Jan 2024<\/small><small>−25.0% vs Dec 2024<\/small><\/td>/);
  });

  test('appear on ridership points only when asked for', () => {
    const withChanges = renderChart({ title: 'T', source, seriesFn: fn, showChanges: true, startYear: 2025 });
    assert.match(withChanges, /data-l="Jan 2025" data-v="150" data-d="\+50.0% vs Jan 2024&#10;−25.0% vs Dec 2024"/);
    assert.doesNotMatch(renderChart({ title: 'T', source, seriesFn: fn }), /data-d=/);
  });
});

describe('chart accessibility', () => {
  const rows: Row[] = [
    { Year: 2025, Month: 11, V: 5 },
    { Year: 2026, Month: 9, V: 7 },
  ];
  const monthly = renderChart({ title: 'Norfolk ridership', source: rows, seriesFn: (r) => r.V, startYear: 2025 });
  const annual = renderAnnualChart({ title: 'Norfolk ridership', source: rows, seriesFn: (r) => r.V, kind: 'total' });

  test('names each data table after its chart', () => {
    assert.ok(monthly.includes('<summary>Data table<span class="visually-hidden">: Norfolk ridership by month</span>'));
    assert.ok(annual.includes('<summary>Data table<span class="visually-hidden">: Norfolk ridership by year</span>'));
  });

  test('labels the latest year at the end of its line', () => {
    assert.match(monthly, /<text class="end-label" [^>]*>2026<\/text>/);
    assert.equal(monthly.split('class="end-label"').length, 2);
  });
});

describe('charts without a range of values', () => {
  const a = (row: Row): number => row.A;

  test('renderChart draws axes but no line or end label with no data', () => {
    const html = renderChart({ title: 'Empty', source: [], seriesFn: a });
    assert.match(html, /<line class="axis"/);
    assert.doesNotMatch(html, /<circle|<path|class="end-label"|NaN/);
  });

  test('renderChart draws a flat line at the bottom when every value is the same multiple of base', () => {
    const source: Row[] = [1, 2].map((Month) => ({ Year: 2024, Month, A: 2000 }));
    const html = renderChart({ title: 'Flat', source, seriesFn: a });
    assert.deepEqual(
      [...html.matchAll(/<circle [^>]*cy="([^"]+)"/g)].map((m) => m[1]),
      ['264', '264'],
    );
    assert.doesNotMatch(html, /NaN|Infinity/);
  });

  test('renderAnnualChart runs the axis from 0 to base with no data', () => {
    const html = renderAnnualChart({ title: 'Empty', source: [], seriesFn: a, kind: 'total', base: 100 });
    const ticks = [...html.matchAll(/text-anchor="end"[^>]*>([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(ticks, ['0', '25', '50', '75', '100']);
    assert.doesNotMatch(html, /<circle|NaN/);
  });

  test('renderAnnualChart keeps a range when the only value is a multiple of base', () => {
    const source: Row[] = [{ Year: 2024, Month: 1, A: 2000 }];
    const html = renderAnnualChart({ title: 'Flat', source, seriesFn: a, kind: 'total' });
    const ticks = [...html.matchAll(/text-anchor="end"[^>]*>([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(ticks, ['2,000', '2,250', '2,500', '2,750', '3,000']);
    assert.doesNotMatch(html, /NaN|Infinity/);
  });
});

test('escapeHtml escapes every special character and leaves the rest', () => {
  assert.equal(escapeHtml(`<a href="x">'R&D'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;R&amp;D&#39;&lt;/a&gt;');
});
