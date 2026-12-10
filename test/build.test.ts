import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { build, normalizeBase } from '../src/build/build.ts';

const titles: Record<string, string> = {
  'index.html': 'Amtrak Virginia Ridership | Overall',
  'corridors/newport-news.html': 'Amtrak Virginia Ridership | Newport News',
  'corridors/norfolk.html': 'Amtrak Virginia Ridership | Norfolk',
  'corridors/richmond.html': 'Amtrak Virginia Ridership | Richmond',
  'corridors/roanoke.html': 'Amtrak Virginia Ridership | Roanoke',
  'corridors/hampton-roads-bus.html': 'Amtrak Virginia Ridership | Hampton Roads Express Bus',
  'corridors/richmond-bus.html': 'Amtrak Virginia Ridership | Richmond Express Bus',
  'sources.html': 'Amtrak Virginia Ridership | Sources',
  'support.html': 'Amtrak Virginia Ridership | Support Page',
};

describe('build', () => {
  let outDir: string;
  let files: string[];
  const read = (file: string): Promise<string> => readFile(join(outDir, file), 'utf8');

  before(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'amtk-va-ridership-'));
    files = await build({ basePath: 'amtk-va-ridership', outDir });
  });

  after(() => rm(outDir, { recursive: true, force: true }));

  test('normalizes the base path', () => {
    assert.equal(normalizeBase(''), '/');
    assert.equal(normalizeBase('/'), '/');
    assert.equal(normalizeBase('x'), '/x/');
    assert.equal(normalizeBase('/x/'), '/x/');
  });

  test('writes every page, the assets and a 404 page', () => {
    for (const file of [...Object.keys(titles), '404.html', 'app.js', 'app.css', 'images/favicon.png']) {
      assert.ok(files.includes(file), file);
    }
  });

  test('uses the page titles from the old routes', async () => {
    for (const [file, title] of Object.entries(titles)) {
      assert.ok((await read(file)).includes(`<title>${title}</title>`), file);
    }
  });

  test('marks the current page in the navigation and opens Corridors only on corridor pages', async () => {
    const norfolk = await read('corridors/norfolk.html');
    assert.match(norfolk, /<a href="\/amtk-va-ridership\/corridors\/norfolk" aria-current="page">Norfolk<\/a>/);
    assert.match(norfolk, /<details open><summary>Corridors<\/summary>/);
    const home = await read('index.html');
    assert.match(home, /<a href="\/amtk-va-ridership\/" aria-current="page">Overall<\/a>/);
    assert.match(home, /<details><summary>Corridors<\/summary>/);
  });

  test('lists the same navigation on every page', async () => {
    const labels = [
      'Overall',
      'Newport News',
      'Norfolk',
      'Richmond',
      'Roanoke',
      'Hampton Roads Express Bus',
      'Richmond Express Bus',
      'Sources',
      'Support',
    ];
    const html = await read('support.html');
    const found = [...html.matchAll(/<li><a href="[^"]+"[^>]*>([^<]+)<\/a><\/li>/g)].map((m) => m[1]);
    assert.deepEqual(found, labels);
  });

  test('has monthly and annual charts for rail corridors and only ridership for bus corridors', async () => {
    const monthly = (html: string): number => html.split('<ul class="legend"').length - 1;
    const annual = (html: string): number => html.split('<div class="plot" data-nearest="x">').length - 1;
    for (const file of ['index.html', 'corridors/roanoke.html']) {
      const html = await read(file);
      assert.equal(monthly(html), 2, file);
      assert.equal(annual(html), 2, file);
    }
    const bus = await read('corridors/richmond-bus.html');
    assert.equal(monthly(bus), 1);
    assert.equal(annual(bus), 1);
    assert.doesNotMatch(bus, /2025<\/li>/);
  });

  test('leaves suspended service out of on time performance (issue #876)', async () => {
    const otpCharts = (html: string): string => html.slice(html.indexOf('<h2>On Time Performance</h2>'));
    const richmond = otpCharts(await read('corridors/richmond.html'));
    assert.match(richmond, /data-l="Jan 2026"/);
    assert.doesNotMatch(richmond, /data-l="Feb 2026"/);

    const otp = await readFile(join(import.meta.dirname, '..', 'src', 'monthly-otp.csv'), 'utf8');
    const feb = otp
      .split('\n')
      .find((line) => line.startsWith('2026,2,'))
      ?.split(',')
      .map(Number);
    assert.ok(feb);
    // Columns: Year, Month, Roanoke, NewportNews, Norfolk, Richmond (suspended), …
    const expected = (feb[2] + feb[3] + feb[4]) / 3;
    const overall = otpCharts(await read('index.html'));
    const value = /data-l="Feb 2026" data-v="([\d.]+)%"/.exec(overall)?.[1];
    assert.equal(value, expected.toFixed(2));
  });

  test('shows no ridership before a route starts but keeps suspensions (issue #877)', async () => {
    const bus = await read('corridors/richmond-bus.html');
    assert.doesNotMatch(bus, /data-l="(Jan|Feb) 2026"/);
    const points = [...bus.matchAll(/<circle [^>]*data-l="([A-Z][a-z]{2} 2026)"/g)].map((m) => m[1]);
    assert.equal(points[0], 'Mar 2026');
    assert.match(bus, /<tr><th scope="row">Jan<\/th><td><\/td>/);
    assert.match(bus, /<th scope="row">2026 \(Mar–[A-Z][a-z]{2}\)<\/th>/);
    assert.match(bus, /data-l="Mar 2026" data-v="[\d,]+" data-d=""/);

    const richmond = await read('corridors/richmond.html');
    assert.match(richmond, /data-l="Feb 2026" data-v="0"/);
  });

  test('gives every data table toggle a distinct accessible name', async () => {
    for (const file of Object.keys(titles)) {
      const names = [
        ...(await read(file)).matchAll(/<summary>Data table<span class="visually-hidden">([^<]+)<\/span>/g),
      ].map((m) => m[1]);
      assert.equal(new Set(names).size, names.length, file);
    }
  });

  test('gives each year the same colour in every monthly chart (issue #181)', async () => {
    const colours = new Map<string, string>();
    for (const file of Object.keys(titles)) {
      for (const [, slot, year] of (await read(file)).matchAll(
        /<li class="(c\d)"><span class="swatch"><\/span>(\d{4})<\/li>/g,
      )) {
        assert.equal(colours.get(year) ?? slot, slot, `${year} in ${file}`);
        colours.set(year, slot);
      }
    }
    assert.ok(colours.size > 1);
    assert.equal(new Set(colours.values()).size, colours.size);
  });

  test('links assets and the 404 home link under the base path', async () => {
    const page = await read('404.html');
    assert.ok(page.includes('href="/amtk-va-ridership/app.css?v='));
    assert.ok(page.includes('src="/amtk-va-ridership/app.js?v='));
    assert.ok(page.includes('<a class="button" href="/amtk-va-ridership/">Take me home</a>'));
  });

  test('offers a system, light and dark theme switcher on every page and applies a saved theme before paint', async () => {
    for (const file of [...Object.keys(titles), '404.html']) {
      const html = await read(file);
      assert.match(html, /<div class="theme" role="group" aria-label="Colour theme">/, file);
      const choices = [...html.matchAll(/data-theme-choice="(\w+)" aria-pressed="false"/g)].map((m) => m[1]);
      assert.deepEqual(choices, ['system', 'light', 'dark'], file);
      assert.ok(html.indexOf("localStorage.getItem('theme')") < html.indexOf('</head>'), file);
    }
  });
});
