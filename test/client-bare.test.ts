import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installDom, press } from './helpers/dom.ts';

test('the client script tolerates a page with no masthead, sidebar, main or charts', async () => {
  const { media, session } = installDom('<!DOCTYPE html><html><body><p>Bare</p></body></html>');
  media.matches = true;
  await import('../src/client/main.ts');
  assert.equal(document.documentElement.dataset.theme, undefined);
  press('Escape');
  assert.equal(document.documentElement.dataset.sidebar, 'closed');
  assert.equal(session.items.get('sidebar'), 'closed');
});
