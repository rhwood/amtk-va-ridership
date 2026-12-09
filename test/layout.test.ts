import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lucideIcon } from '../src/build/layout.ts';

test('inlines a Lucide icon at the requested size, hidden from assistive technology', () => {
  const svg = lucideIcon('sun', 16);
  assert.match(svg, /^<svg class="lucide lucide-sun" width="16" height="16" aria-hidden="true" focusable="false" /);
  assert.ok(svg.endsWith('</svg>'));
  assert.doesNotMatch(svg, /<!--|xmlns|\n| >/);
});

test('fails the build for an unknown icon', () => {
  assert.throws(() => lucideIcon('no-such-icon'));
});
