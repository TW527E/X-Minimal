import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

function mockMediaElement(tag, opts = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const ops = opts.ops || null;
  return {
    tagName: tag.toUpperCase(),
    complete: Boolean(opts.complete),
    paused: opts.paused !== undefined ? opts.paused : true,
    readyState: opts.readyState ?? 0,
    isConnected: opts.isConnected !== undefined ? opts.isConnected : true,
    inDialog: Boolean(opts.inDialog),
    closest(selector) {
      return this.inDialog && selector.includes('[role="dialog"]') ? {} : null;
    },
    getBoundingClientRect() {
      if (ops) ops.push(`read:${tag}`);
      return opts.rect || { top: 0, bottom: 100, width: 200, height: 100 };
    },
    hasAttribute(name) { return attrs.has(name); },
    getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
    setAttribute(name, value) {
      if (ops) ops.push(`write:${tag}:${name}`);
      attrs.set(name, String(value));
    },
    removeAttribute(name) {
      if (ops) ops.push(`remove:${tag}:${name}`);
      attrs.delete(name);
    },
  };
}

function loadExperimental(overrides = {}) {
  const logged = [];
  const scope = {
    console: { error: (...args) => logged.push(args) },
    settings: { enabled: true, expDeferMedia: true },
    markedPrimary: null,
    markedSidebar: null,
    document: { querySelectorAll: () => [] },
    innerHeight: 900,
    ...overrides,
  };
  runInNewContext(source('resilience') + '\n' + source('experimental'), scope);
  return { scope, logged };
}

test('experimental keys default to false, appear in #experimental-options, and are reset by the escape hatch', () => {
  const expected = ['expContentVisibility', 'expDisableAnimations', 'expDeferMedia', 'expContainOffscreen'];
  const coreText = source('core');
  const uiText = source('settings-ui');

  // Verify every experimental option has a row inside #experimental-options.
  const optionsBlock = uiText.match(/id="experimental-options">([\s\S]*?)<\/div>/)?.[1] || '';
  for (const key of expected) {
    assert.ok(optionsBlock.includes(`data-key="${key}"`), `missing UI checkbox for ${key}`);
  }

  // Run core.js in a minimal sandbox to inspect DEFAULTS, EXPERIMENTAL_KEYS, and the GM escape hatch.
  const store = new Map([['x-minimal-settings', {
    enabled: true,
    hideAds: false,
    expContentVisibility: true,
    expDisableAnimations: true,
    expDeferMedia: true,
    expContainOffscreen: true,
  }]]);
  let menuLabel = '';
  let menuFn = null;
  let reloaded = 0;
  const noopEl = () => ({ setAttribute() {}, append() {}, prepend() {}, id: '', style: {} });
  const scope = {
    GM_getValue: (k, def) => (store.has(k) ? store.get(k) : def),
    GM_setValue: (k, v) => { store.set(k, v); },
    GM_registerMenuCommand: (label, fn) => { menuLabel = label; menuFn = fn; },
    loadSyncMeta: () => ({ fields: {} }),
    loadSyncConfig: () => ({}),
    document: { documentElement: noopEl(), head: noopEl(), body: noopEl(), createElement: noopEl, getElementById: () => null },
    location: { reload: () => { reloaded++; } },
    CSS: { supports: () => true },
    URL,
  };
  runInNewContext(`(function() {\n${coreText}\nthis.__out = { DEFAULTS, EXPERIMENTAL_KEYS };\n}).call(this);`, scope);
  const { DEFAULTS, EXPERIMENTAL_KEYS } = scope.__out;

  for (const key of expected) {
    assert.equal(DEFAULTS[key], false, `${key} must default to false`);
    assert.ok(EXPERIMENTAL_KEYS.includes(key), `${key} must be in EXPERIMENTAL_KEYS`);
  }
  assert.equal(menuLabel, 'X 極簡：關閉所有實驗性功能');
  assert.equal(typeof menuFn, 'function');

  menuFn();
  const saved = store.get('x-minimal-settings');
  assert.equal(reloaded, 1);
  for (const key of expected) assert.equal(saved[key], false, `escape hatch must disable ${key}`);
  assert.equal(saved.hideAds, false, 'escape hatch must preserve non-experimental settings');
});

test('isOffscreenRect, shouldDeferImage, and shouldDeferVideo respect viewport, dialog, and playback state', () => {
  const { scope } = loadExperimental();

  assert.equal(scope.isOffscreenRect({ top: 1500, bottom: 1500, height: 0 }, 900), true);
  assert.equal(scope.isOffscreenRect({ top: 1050, bottom: 1200, height: 150 }, 900), false);
  assert.equal(scope.isOffscreenRect({ top: -400, bottom: -250, height: 150 }, 900), true);
  assert.equal(scope.isOffscreenRect({ top: -300, bottom: -300, height: 0 }, 900), false);
  assert.equal(scope.isOffscreenRect({ top: 100, bottom: 400, height: 300 }, 900), false);

  const dialogImg = mockMediaElement('img', { inDialog: true, complete: false });
  assert.equal(scope.shouldDeferImage(dialogImg, { top: 1500, bottom: 1600, height: 100 }, 900), null);

  const offscreenImg = mockMediaElement('img', { complete: false });
  assert.deepEqual({ ...scope.shouldDeferImage(offscreenImg, { top: 1500, bottom: 1600, height: 100 }, 900) }, { asyncDecode: true, lazy: true });

  const completeImg = mockMediaElement('img', { complete: true });
  assert.deepEqual({ ...scope.shouldDeferImage(completeImg, { top: 1500, bottom: 1600, height: 100 }, 900) }, { asyncDecode: true, lazy: false });

  const pausedOffscreenVideo = mockMediaElement('video', { paused: true, readyState: 0 });
  assert.equal(scope.shouldDeferVideo(pausedOffscreenVideo, { top: 1500, bottom: 1800, height: 300 }, 900), true);

  const playingVideo = mockMediaElement('video', { paused: false, readyState: 0 });
  assert.equal(scope.shouldDeferVideo(playingVideo, { top: 1500, bottom: 1800, height: 300 }, 900), false);

  const bufferedVideo = mockMediaElement('video', { paused: true, readyState: 2 });
  assert.equal(scope.shouldDeferVideo(bufferedVideo, { top: 1500, bottom: 1800, height: 300 }, 900), false);

  const dialogVideo = mockMediaElement('video', { inDialog: true, paused: true, readyState: 0 });
  assert.equal(scope.shouldDeferVideo(dialogVideo, { top: 1500, bottom: 1800, height: 300 }, 900), false);
});

test('updateExperimentalMedia batches reads before writes and restores original attributes on undo', () => {
  const ops = [];
  const imgOff = mockMediaElement('img', { complete: false, rect: { top: 1600, bottom: 1800, height: 200 }, ops });
  const imgPreset = mockMediaElement('img', { complete: false, attrs: { decoding: 'sync', loading: 'eager' }, rect: { top: 1700, bottom: 1900, height: 200 }, ops });
  const imgDialog = mockMediaElement('img', { inDialog: true, complete: false, rect: { top: 1700, bottom: 1900, height: 200 }, ops });
  const vidOff = mockMediaElement('video', { paused: true, readyState: 0, attrs: { preload: 'metadata' }, rect: { top: 1800, bottom: 2000, height: 200 }, ops });
  const vidPlaying = mockMediaElement('video', { paused: false, readyState: 3, attrs: { preload: 'auto' }, rect: { top: 1800, bottom: 2000, height: 200 }, ops });

  const container = {
    isConnected: true,
    querySelectorAll(sel) {
      if (sel === 'img') return [imgOff, imgPreset, imgDialog];
      if (sel === 'video') return [vidOff, vidPlaying];
      return [];
    },
  };
  const { scope } = loadExperimental({ markedPrimary: container });

  scope.updateExperimentalMedia(scope.document);

  // Verify all reads happened before any writes.
  const firstWrite = ops.findIndex(op => op.startsWith('write:'));
  const lastRead = ops.map((op, i) => (op.startsWith('read:') ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  assert.ok(firstWrite > lastRead, `expected reads before writes, got ${ops.join(', ')}`);

  assert.equal(imgOff.getAttribute('decoding'), 'async');
  assert.equal(imgOff.getAttribute('loading'), 'lazy');
  assert.equal(imgOff.getAttribute('fetchpriority'), 'low');
  assert.equal(imgPreset.getAttribute('decoding'), 'async');
  assert.equal(imgPreset.getAttribute('loading'), 'lazy');
  assert.equal(imgDialog.hasAttribute('decoding'), false);
  assert.equal(vidOff.getAttribute('preload'), 'none');
  assert.equal(vidPlaying.getAttribute('preload'), 'auto');

  // Disabling the experimental option restores exact prior attributes without reload.
  scope.settings.expDeferMedia = false;
  scope.updateExperimentalMedia(scope.document);

  assert.equal(imgOff.hasAttribute('decoding'), false);
  assert.equal(imgOff.hasAttribute('loading'), false);
  assert.equal(imgOff.hasAttribute('fetchpriority'), false);
  assert.equal(imgPreset.getAttribute('decoding'), 'sync');
  assert.equal(imgPreset.getAttribute('loading'), 'eager');
  assert.equal(imgPreset.hasAttribute('fetchpriority'), false);
  assert.equal(vidOff.getAttribute('preload'), 'metadata');
  assert.equal(vidPlaying.getAttribute('preload'), 'auto');
});

test('runExperimental isolates failures with guard, runs undo, logs once, and stops retrying', () => {
  const { scope, logged } = loadExperimental();
  let calls = 0;
  let undos = 0;

  scope.runExperimental('expBroken', () => {
    calls++;
    throw new Error('simulated DOM break');
  }, () => { undos++; });

  // Second invocation must be skipped completely.
  scope.runExperimental('expBroken', () => { calls++; }, () => { undos++; });

  assert.equal(calls, 1);
  assert.equal(undos, 1);
  assert.equal(logged.length, 1);
  assert.match(String(logged[0][0]), /exp:expBroken/);

  // Another experimental option keeps working normally.
  let otherRan = false;
  scope.runExperimental('expHealthy', () => { otherRan = true; });
  assert.equal(otherRan, true);
});
