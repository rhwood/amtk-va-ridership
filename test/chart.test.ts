import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  colorSlot,
  formatTick,
  formatValue,
  getMonthlyData,
  getRange,
  getYears,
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
});

describe('renderChart', () => {
  const html = renderChart({ title: 'Test <ridership>', source: rows, seriesFn: (r) => r.A, startYear: 2020 });

  test('shows only the years from startYear on, coloured by year', () => {
    assert.match(html, /<li class="c1"><span class="swatch"><\/span>2020<\/li><li class="c2">/);
    assert.doesNotMatch(html, />2019</);
  });

  test('uses the full-source y ticks', () => {
    for (const tick of ['>0<', '>1,500<', '>3,000<', '>4,500<', '>6,000<']) {
      assert.ok(html.includes(tick), tick);
    }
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
