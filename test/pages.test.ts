import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Row } from '../src/build/csv.ts';
import { RAIL_CORRIDORS, otpSeries } from '../src/build/pages.ts';

describe('otpSeries (issue #876)', () => {
  const row = (Month: number, values: number[]): Row => ({
    Year: 2026,
    Month,
    ...Object.fromEntries(RAIL_CORRIDORS.map((c, i) => [c, values[i]])),
  });
  const data = {
    ridership: [row(1, [100, 100, 100, 100]), row(2, [100, 100, 0, 100]), row(3, [0, 0, 0, 0])],
    otp: [],
  };

  test('gives a corridor its own value while it has riders', () => {
    assert.equal(otpSeries(data, ['Norfolk'])(row(1, [70, 80, 90, 60])), 80);
  });

  test('leaves out a corridor in a month with no riders', () => {
    assert.equal(otpSeries(data, ['Richmond'])(row(2, [70, 80, 0, 60])), undefined);
  });

  test('averages only the corridors that ran', () => {
    assert.equal(otpSeries(data, RAIL_CORRIDORS)(row(1, [70, 80, 90, 60])), 75);
    assert.equal(otpSeries(data, RAIL_CORRIDORS)(row(2, [70, 80, 0, 60])), 70);
    assert.equal(otpSeries(data, RAIL_CORRIDORS)(row(3, [0, 0, 0, 0])), undefined);
  });

  test('keeps a month that has no ridership row', () => {
    assert.equal(otpSeries(data, ['Roanoke'])(row(4, [0, 0, 0, 65])), 65);
  });
});
