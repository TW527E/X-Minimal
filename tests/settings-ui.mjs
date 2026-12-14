import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

test('settings-ui is a docked 4-workspace visual editor without modal dialog', () => {
  const ui = source('settings-ui');
  assert.equal(/\bshowModal\b/.test(ui), false, 'must not use modal dialog.showModal');
  assert.equal(/<dialog\b/.test(ui), false, 'must not render a <dialog> element');
  assert.ok(ui.includes('id="studio"'), 'must render docked #studio aside');
  assert.ok(ui.includes('id="dock-left"') && ui.includes('id="dock-right"'), 'must support left and right docking');
  assert.ok(ui.includes('id="collapse-btn"') && ui.includes('id="expand-pill"'), 'must support collapse-to-preview');
  assert.ok(ui.includes('id="pick-btn"'), 'must support click-to-edit page element picker');
  assert.ok(ui.includes('id="compare-btn"'), 'must support safe original-X comparison');
  assert.ok(ui.includes("id: 'wireframe'"), 'must include interactive mini-wireframe zone selector');
  for (const tab of ['canvas', 'clean', 'tools', 'system']) {
    assert.ok(ui.includes(`data-tab="${tab}"`), `missing workspace tab: ${tab}`);
  }
});

test('all DEFAULTS keys and cross-module DOM anchors are wired in settings-ui', () => {
  const core = source('core');
  const ui = source('settings-ui');

  const noopEl = () => ({ setAttribute() {}, append() {}, prepend() {}, id: '', style: {} });
  const scope = {
    GM_getValue: (_k, def) => def,
    GM_setValue() {},
    GM_registerMenuCommand() {},
    loadSyncMeta: () => ({ fields: {} }),
    loadSyncConfig: () => ({}),
    document: { documentElement: noopEl(), head: noopEl(), body: noopEl(), createElement: noopEl, getElementById: () => null },
    location: { reload() {} },
    CSS: { supports: () => true },
    URL,
  };
  runInNewContext(`(function() {\n${core}\nthis.__DEFAULTS = DEFAULTS;\n}).call(this);`, scope);

  assert.equal(scope.__DEFAULTS.floatingTimeline, false, 'floatingTimeline must default to false');

  const nonDirectKeys = new Set(['enabled', 'background', 'navHidden', 'mutedQuotes', 'liquidLite', 'sidebarLite']);
  for (const key of Object.keys(scope.__DEFAULTS)) {
    if (nonDirectKeys.has(key)) continue;
    assert.ok(ui.includes(key), `missing UI binding for setting key: ${key}`);
  }

  const requiredIds = [
    'video-volume', 'audio-state',
    'apply-url', 'image-url', 'pick-image', 'clear-image', 'image-file', 'image-thumb', 'image-state',
    'liquid-options', 'liquid-state', 'sidebar-liquid-options', 'sidebar-liquid-state',
    'timeline-reduced-note', 'reduced-transparency-row',
    'keyword-error', 'muted-quotes', 'nav-options',
    'download-template-preview', 'history-open', 'history-count', 'history-page',
    'download-summary', 'download-history', 'history-more', 'history-clear',
    'sync-url-label', 'sync-url', 'sync-key', 'sync-user', 'sync-password',
    'sync-connection', 'sync-now', 'sync-test', 'sync-save', 'sync-discard', 'sync-state', 'sync-auto',
    'export', 'import', 'import-file', 'reset', 'star-prompt',
    'css-pending', 'css-pending-state', 'css-pending-text', 'css-accept', 'css-keep',
    'experimental-options', 'experimental-empty',
  ];
  for (const id of requiredIds) {
    assert.ok(ui.includes(`'${id}'`) || ui.includes(`"${id}"`), `missing required DOM anchor #${id}`);
  }
});
