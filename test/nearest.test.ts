import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nearest } from '../src/client/nearest.ts';

test('nearest picks the closest point in two dimensions', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];
  assert.equal(nearest(points, 1, 1), 0);
  assert.equal(nearest(points, 9, 2), 1);
  assert.equal(nearest(points, 9, 8), 2);
});

test('nearest returns -1 for no points', () => {
  assert.equal(nearest([], 0, 0), -1);
});

test('nearest can ignore the vertical distance', () => {
  const points = [
    { x: 0, y: 100 },
    { x: 10, y: 0 },
  ];
  assert.equal(nearest(points, 2, 0), 1);
  assert.equal(nearest(points, 2, 0, true), 0);
});
