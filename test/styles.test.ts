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

test('every chart colour has at least 3:1 contrast with the page in light and dark mode (WCAG 1.4.11)', async () => {
  const css = await readFile(join(import.meta.dirname, '..', 'src', 'client', 'styles.css'), 'utf8');
  const darkStart = css.indexOf('@media (prefers-color-scheme: dark)');
  for (const block of [css.slice(0, darkStart), css.slice(darkStart)]) {
    const value = (name: string): string => {
      const match = new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(block);
      assert.ok(match, name);
      return match[1];
    };
    const surface = value('surface');
    for (const name of ['bar', ...Array.from({ length: 8 }, (_e, i) => `series-${i + 1}`)]) {
      const ratio = contrast(value(name), surface);
      assert.ok(ratio >= 3, `${name} ${value(name)} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  }
});
