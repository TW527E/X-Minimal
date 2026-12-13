import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

test('keyword matches survive refresh, not edits or recycled posts', () => {
  const scope = {};
  runInNewContext(source('filters'), scope);
  const body = { textContent: 'Cat', matches: () => true };
  const article = { querySelectorAll: () => [body] };
  const rules = '/[/i\n/^cat$/gi\ndog';
  scope.compileKeywords(rules);
  const first = scope.keywordMatch(article, '/a/status/1');
  assert.equal(first.label, '/^cat$/gi');
  scope.compileKeywords(rules);
  assert.equal(scope.keywordMatch(article, '/a/status/1'), first);
  body.textContent = 'DOG';
  const edited = scope.keywordMatch(article, '/a/status/1');
  assert.equal(edited.label, 'dog');
  edited.revealed = true;
  assert.equal(scope.keywordMatch(article, '/a/status/1').revealed, true);
  body.textContent = 'Cat';
  const recycled = scope.keywordMatch(article, '/a/status/2');
  assert.equal(recycled.label, '/^cat$/gi');
  assert.ok(!recycled.revealed);
});

test('local rules stay out of both directions of cross-device sync', () => {
  const scope = {
    DEFAULTS: { mutedKeywords: '', hideQuotes: false }, settings: { mutedKeywords: 'private', hideQuotes: true },
    syncMeta: { fields: {} }, videoVolume: null, downloadHistory: {}, downloadDeleted: {},
    $: () => ({ addEventListener() {} }), normalize: value => value,
    normalizeDownloadHistory: value => value, normalizeDownloadDeleted: value => value, pruneDownloadHistory: value => value,
  };
  runInNewContext(source('sync'), scope);
  assert.deepEqual(Object.keys(scope.storageSnapshot().fields), ['hideQuotes']);
  assert.equal(scope.applicableSyncValue('mutedKeywords', 'other'), false);
});
