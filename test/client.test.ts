import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { loadData } from '../src/build/build.ts';
import { NARROW_QUERY, renderPage } from '../src/build/layout.ts';
import { pages } from '../src/build/pages.ts';
import { click, find, installDom, pointAt, press } from './helpers/dom.ts';

// A real page, plus small plots for cases the real charts do not have.
const page = pages.find(({ path }) => path === 'corridors/norfolk');
assert.ok(page);
const dots =
  '<circle cx="10" cy="10" r="0" data-v="left"/><circle cx="20" cy="90" r="0" data-v="low"/>' +
  '<circle cx="50" cy="10" r="0" data-v="middle"/><circle cx="90" cy="10" r="0" data-v="right"/>';
const plot = (id: string, attributes: string, contents: string): string =>
  `<div class="plot" id="${id}" ${attributes}><svg viewBox="0 0 100 100">${contents}</svg>` +
  '<div class="tip" hidden></div></div>';
const html = renderPage(page, await loadData(), { base: '/', cssVersion: 'c', jsVersion: 'j' }).replace(
  '</main>',
  plot('both', '', dots) +
    plot('x-only', 'data-nearest="x"', dots) +
    plot('empty', '', '') +
    '<div class="plot" id="no-svg"><div class="tip" hidden></div></div>' +
    '<div class="plot" id="no-tip"><svg viewBox="0 0 100 100"></svg></div></main>',
);

// Compare elements with assert.ok(a === b): when assert.equal fails on DOM nodes, printing them hangs.
const { media, session, local } = installDom(html);
const root = document.documentElement;
// What the head script does before main.ts runs.
root.dataset.sidebar = 'open';
root.dataset.theme = 'dark';
await import('../src/client/main.ts');

const toggle = find('#nav-toggle');
const main = find('#main');
const link = find('#sidebar a');
const themeButton = (choice: string): HTMLElement => find(`[data-theme-choice="${choice}"]`);
const pressed = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('[data-theme-choice][aria-pressed="true"]')].map(
    (button) => button.dataset.themeChoice ?? '',
  );

// Runs first: later tests change the state it checks.
test('starts from the state the head script left', () => {
  assert.equal(media.query, NARROW_QUERY);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(main.inert, false);
  assert.equal(root.dataset.theme, 'dark');
  assert.deepEqual(pressed(), ['dark']);
});

describe('sidebar', () => {
  beforeEach(() => {
    session.blocked = false;
    session.items.clear();
    root.dataset.sidebar = 'open';
    media.set(false);
    (document.activeElement as HTMLElement | null)?.blur();
  });

  test('the toggle closes and reopens it, remembering the state', () => {
    click(toggle);
    assert.equal(root.dataset.sidebar, 'closed');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(session.items.get('sidebar'), 'closed');
    click(toggle);
    assert.equal(root.dataset.sidebar, 'open');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(session.items.get('sidebar'), 'open');
    assert.equal(main.inert, false);
    assert.ok(document.activeElement !== link);
  });

  test('opening it on a narrow screen makes the page inert and focuses the first link', () => {
    media.set(true);
    click(toggle);
    assert.equal(main.inert, false);
    click(toggle);
    assert.equal(main.inert, true);
    assert.ok(document.activeElement === link);
  });

  test('crossing the narrow breakpoint updates whether the page is inert', () => {
    media.set(true);
    assert.equal(main.inert, true);
    media.set(false);
    assert.equal(main.inert, false);
  });

  test('picking a page closes it on narrow screens only', () => {
    click(link);
    assert.equal(root.dataset.sidebar, 'open');
    media.set(true);
    click(find('#sidebar summary'));
    assert.equal(root.dataset.sidebar, 'open');
    click(link);
    assert.equal(root.dataset.sidebar, 'closed');
  });

  test('Escape closes it and returns focus to the toggle on narrow screens only', () => {
    press('Escape');
    assert.equal(root.dataset.sidebar, 'open');
    media.set(true);
    press('a');
    assert.equal(root.dataset.sidebar, 'open');
    press('Escape');
    assert.equal(root.dataset.sidebar, 'closed');
    assert.ok(document.activeElement === toggle);
  });

  test('Escape leaves a closed sidebar alone', () => {
    media.set(true);
    click(toggle);
    session.items.clear();
    press('Escape');
    assert.equal(session.items.size, 0);
  });

  test('the toggle works when storage is blocked', () => {
    session.blocked = true;
    click(toggle);
    assert.equal(root.dataset.sidebar, 'closed');
    assert.equal(session.items.size, 0);
  });
});

describe('theme switcher', () => {
  beforeEach(() => {
    local.blocked = false;
    local.items.clear();
    click(themeButton('system'));
  });

  test('choosing a theme applies and saves it', () => {
    for (const theme of ['light', 'dark']) {
      click(themeButton(theme));
      assert.equal(root.dataset.theme, theme);
      assert.equal(local.items.get('theme'), theme);
      assert.deepEqual(pressed(), [theme]);
    }
  });

  test('choosing system clears the theme and the saved choice', () => {
    click(themeButton('light'));
    click(themeButton('system'));
    assert.equal(root.dataset.theme, undefined);
    assert.equal(local.items.has('theme'), false);
    assert.deepEqual(pressed(), ['system']);
  });

  test('works when storage is blocked', () => {
    local.blocked = true;
    click(themeButton('dark'));
    assert.equal(root.dataset.theme, 'dark');
    assert.equal(local.items.size, 0);
  });

  test('follows a change made in another tab and ignores other keys', () => {
    const changed = (key: string | null, newValue: string | null): void => {
      dispatchEvent(new StorageEvent('storage', { key, newValue }));
    };
    changed('theme', 'dark');
    assert.equal(root.dataset.theme, 'dark');
    changed('other', 'light');
    assert.equal(root.dataset.theme, 'dark');
    changed('theme', 'nonsense');
    assert.equal(root.dataset.theme, undefined);
    changed('theme', 'light');
    assert.equal(root.dataset.theme, 'light');
    // Clearing all storage is reported with a null key.
    changed(null, null);
    assert.equal(root.dataset.theme, undefined);
    assert.deepEqual(pressed(), ['system']);
  });
});

describe('chart tooltips', () => {
  const tipOf = (id: string): HTMLElement => find(`#${id} .tip`);
  const svgOf = (id: string): SVGSVGElement => find(`#${id} svg`);
  const shown = (id: string): string | null | undefined => tipOf(id).querySelector('b')?.textContent;

  beforeEach(() => {
    media.set(false);
    root.dataset.sidebar = 'open';
    for (const svg of document.querySelectorAll('.plot svg')) {
      svg.dispatchEvent(new PointerEvent('pointerleave'));
    }
  });

  test('show the label, value and changes of a point on a real chart, in its series colour', () => {
    const dot = [...document.querySelectorAll<SVGElement>('.plot circle')].find(
      ({ dataset }) => dataset.d?.split('\n').length === 2,
    );
    const svg = dot?.closest('svg');
    const tip = svg?.parentElement?.querySelector<HTMLElement>('.tip');
    assert.ok(dot && svg && tip);
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((name) => Number(dot.getAttribute(name)));
    pointAt(svg, cx, cy - r);

    assert.equal(tip.hidden, false);
    assert.ok(dot.classList.contains('active'));
    assert.deepEqual(
      [...tip.children].map((el) => [el.tagName, el.textContent]),
      [
        ['SPAN', dot.dataset.l],
        ['B', dot.dataset.v],
        ...(dot.dataset.d ?? '').split('\n').map((line) => ['SMALL', line]),
      ],
    );
    assert.equal(tip.className, `tip ${dot.parentElement?.classList[1]}`);
    assert.match(tip.className, /^tip c\d$/);
    assert.ok(Math.abs(parseFloat(tip.style.left) - (cx / 640) * 100) < 0.01);
    assert.ok(Math.abs(parseFloat(tip.style.top) - ((cy - r) / 300) * 100) < 0.01);
  });

  test('show only the value for a point with no label, changes or series colour', () => {
    pointAt(svgOf('both'), 50, 10);
    assert.equal(tipOf('both').textContent, 'middle');
    assert.ok(!tipOf('both').querySelector('small'));
    assert.equal(tipOf('both').className.trim(), 'tip');
  });

  test('open away from the nearer edge of the chart', () => {
    for (const [x, side] of [
      [10, 'right'],
      [50, ''],
      [90, 'left'],
    ] as const) {
      pointAt(svgOf('both'), x, 10);
      assert.equal(tipOf('both').dataset.side, side, String(x));
    }
  });

  test('pick the nearest point, or the nearest column where only x counts', () => {
    for (const id of ['both', 'x-only']) {
      pointAt(svgOf(id), 14, 90);
    }
    assert.equal(shown('both'), 'low');
    assert.equal(shown('x-only'), 'left');
  });

  test('keep one active point as the pointer moves', () => {
    const active = (): (string | undefined)[] =>
      [...document.querySelectorAll<SVGElement>('#both .active')].map((el) => el.dataset.v);
    pointAt(svgOf('both'), 10, 10);
    const before = tipOf('both').firstChild;
    pointAt(svgOf('both'), 11, 10);
    assert.ok(tipOf('both').firstChild === before, 'the tooltip is not rebuilt for the same point');
    assert.deepEqual(active(), ['left']);
    pointAt(svgOf('both'), 90, 10);
    assert.deepEqual(active(), ['right']);
  });

  test('stay hidden on a chart with no points', () => {
    pointAt(svgOf('empty'), 50, 50);
    assert.equal(tipOf('empty').hidden, true);
  });

  test('skip a plot missing its chart or tooltip', () => {
    pointAt(svgOf('no-tip'), 50, 50);
    assert.equal(tipOf('no-svg').hidden, true);
  });

  test('hide when the pointer leaves', () => {
    pointAt(svgOf('both'), 10, 10);
    svgOf('both').dispatchEvent(new PointerEvent('pointerleave'));
    assert.equal(tipOf('both').hidden, true);
    assert.ok(!document.querySelector('#both .active'));
  });

  test('Escape dismisses them before closing a sidebar that covers the page', () => {
    media.set(true);
    pointAt(svgOf('both'), 10, 10);
    press('Escape');
    assert.equal(tipOf('both').hidden, true);
    assert.equal(root.dataset.sidebar, 'open');
    press('Escape');
    assert.equal(root.dataset.sidebar, 'closed');
  });
});
