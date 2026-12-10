import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { redirectDist } from './helpers/dist.ts';
import { type Preview, startPreview } from './helpers/serve.ts';

describe('serve with the default settings', () => {
  let preview: Preview;
  let dir: string;
  let remove: () => Promise<void>;

  before(async () => {
    ({ dir, remove } = await redirectDist());
    const files = { 'index.html': 'home', '404.html': 'missing', 'section/index.html': 'section', 'data.bin': 'bytes' };
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), text);
    }
    delete process.env.BASE_PATH;
    delete process.env.PORT;
    preview = await startPreview();
  });

  after(async () => {
    preview.close();
    await remove();
  });

  test('listens on port 8080 at the root path', () => {
    assert.equal(preview.requestedPort, 8080);
    assert.deepEqual(preview.logged, ['Serving dist/ at http://localhost:8080/']);
  });

  test('serves the existing dist/ without rebuilding it', async () => {
    assert.equal(await (await preview.get('/')).text(), 'home');
  });

  test('serves the index of a directory', async () => {
    assert.equal(await (await preview.get('/section')).text(), 'section');
  });

  test('serves unknown file types as binary', async () => {
    const res = await preview.get('/data.bin');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/octet-stream');
  });

  test('serves the home page for a request without a URL', async () => {
    const body = await new Promise((resolve) => {
      preview.server.emit('request', {}, { writeHead: () => {}, end: resolve });
    });
    assert.equal(String(body), 'home');
  });
});
