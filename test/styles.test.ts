import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const readCss = (): Promise<string> => readFile(join(import.meta.dirname, '..', 'src', 'client', 'styles.css'), 'utf8');

test('every chart colour has at least 3:1 contrast with the page in light and dark mode (WCAG 1.4.11)', async () => {
  const css = await readCss();
  const pair = (name: string): [string, string] => {
    const match = new RegExp(`--${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\);`).exec(css);
    assert.ok(match, name);
    return [match[1], match[2]];
  };
  const surface = pair('surface');
  for (const name of ['bar', ...Array.from({ length: 8 }, (_e, i) => `series-${i + 1}`)]) {
    pair(name).forEach((colour, mode) => {
      const ratio = contrast(colour, surface[mode]);
      assert.ok(ratio >= 3, `${name} ${colour} on ${surface[mode]} is ${ratio.toFixed(2)}:1`);
    });
  }
});

test('a saved theme overrides the system colour scheme', async () => {
  const css = await readCss();
  assert.match(css, /:root \{\n\s+color-scheme: light dark;/);
  assert.match(css, /\[data-theme='light'\] \{\n\s+color-scheme: light;/);
  assert.match(css, /\[data-theme='dark'\] \{\n\s+color-scheme: dark;/);
  assert.doesNotMatch(css, /prefers-color-scheme/);
});
