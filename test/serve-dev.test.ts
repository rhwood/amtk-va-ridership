import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { redirectDist } from './helpers/dist.ts';
import { type Preview, startPreview } from './helpers/serve.ts';

describe('serve --dev with a base path and port', () => {
  let preview: Preview;
  let remove: () => Promise<void>;

  before(async () => {
    ({ remove } = await redirectDist());
    process.env.BASE_PATH = 'preview';
    process.env.PORT = '9123';
    process.argv.push('--dev');
    preview = await startPreview();
  });

  after(async () => {
    preview.close();
    await remove();
  });

  test('uses PORT and BASE_PATH', () => {
    assert.equal(preview.requestedPort, 9123);
    assert.deepEqual(preview.logged, ['Serving dist/ at http://localhost:9123/preview/']);
  });

  test('builds the site for the base path first', async () => {
    const res = await preview.get('/preview/');
    assert.equal(res.status, 200);
    assert.ok((await res.text()).includes('href="/preview/app.css?v='));
  });

  test('serves extensionless page URLs and assets with their types', async () => {
    for (const [path, type] of [
      ['corridors/norfolk', 'text/html; charset=utf-8'],
      ['app.css', 'text/css; charset=utf-8'],
      ['app.js', 'text/javascript; charset=utf-8'],
      ['images/favicon.png', 'image/png'],
    ]) {
      const res = await preview.get(`/preview/${path}`);
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get('content-type'), type, path);
    }
  });

  test('serves the 404 page for missing files, other base paths and paths outside dist/', async () => {
    for (const path of ['/preview/nowhere', '/another/app.css', '/preview/..%2fpackage.json']) {
      const res = await preview.get(path);
      assert.equal(res.status, 404, path);
      assert.match(await res.text(), /404 Page not found/, path);
    }
  });
});
