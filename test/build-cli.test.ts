import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { mock, test } from 'node:test';
import { redirectDist } from './helpers/dist.ts';

test('running build.ts as a script builds dist/ for the root path and reports the file count', async (t) => {
  const { dir, remove } = await redirectDist();
  t.after(remove);
  delete process.env.BASE_PATH;
  process.argv[1] = resolve(import.meta.dirname, '..', 'src', 'build', 'build.ts');
  const log = mock.method(console, 'log', () => {});

  await import('../src/build/build.ts');

  log.mock.restore();
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [['Built 13 files into dist/']],
  );
  assert.ok((await readFile(join(dir, 'index.html'), 'utf8')).includes('href="/app.css?v='));
});
