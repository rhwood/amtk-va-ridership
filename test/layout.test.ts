import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inlineSvg, lucideIcon } from '../src/build/layout.ts';

test('inlines a Lucide icon at the requested size, hidden from assistive technology', () => {
  const svg = lucideIcon('sun', 16);
  assert.match(svg, /^<svg class="lucide lucide-sun" width="16" height="16" aria-hidden="true" focusable="false" /);
  assert.ok(svg.endsWith('</svg>'));
  assert.doesNotMatch(svg, /<!--|xmlns|\n| >/);
});

test('fails the build for an unknown icon', () => {
  assert.throws(() => lucideIcon('no-such-icon'));
});

test('keeps only the svg element, dropping comments around it', () => {
  assert.equal(
    inlineSvg('<!-- licence -->\n<svg\n  width="24"\n  height="24"\n>\n  <path d="M1 1" />\n</svg>\n<!-- end -->', 12),
    '<svg width="12" height="12" aria-hidden="true" focusable="false"><path d="M1 1"/></svg>',
  );
});

test('fails the build for a file with no svg element', () => {
  assert.throws(() => inlineSvg('<!-- licence only -->', 20), /no <svg> element/);
  assert.throws(() => inlineSvg('</svg><svg>', 20), /no <svg> element/);
});
