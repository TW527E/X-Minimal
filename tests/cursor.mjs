import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const cursorSrc = readFileSync(new URL('../src/cursor.js', import.meta.url), 'utf8');
const stylesSrc = readFileSync(new URL('../src/styles.js', import.meta.url), 'utf8');

function loadCursorEnv({ hitEl = null, hasSnapped = true, compact = 'true', expanded = 'false' } = {}) {
  const listeners = new Map();
  const dispatched = [];
  const calls = [];
  const styleProps = new Map();
  let enabled = true;
  let capturedOpts = null;

  const add = (map, type, fn) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
  };
  const del = (map, type, fn) => map.get(type)?.delete(fn);

  const root = {
    dataset: { xmNavCompact: compact, xmNavExpanded: expanded, xmNavAlignLeft: 'true', xmFloatingSidebars: 'true' },
    style: { getPropertyValue: k => styleProps.get(k) || '' },
  };
  const docEl = { addEventListener: (t, f) => add(listeners, `docEl:${t}`, f), removeEventListener: (t, f) => del(listeners, `docEl:${t}`, f) };
  const doc = {
    documentElement: docEl,
    addEventListener: (t, f) => add(listeners, `doc:${t}`, f),
    removeEventListener: (t, f) => del(listeners, `doc:${t}`, f),
    elementFromPoint: () => hitEl,
    querySelector: sel => (sel === '.lg-cursor.is-snapped' && hasSnapped ? {} : null),
  };
  const win = {
    addEventListener: (t, f) => add(listeners, `win:${t}`, f),
    removeEventListener: (t, f) => del(listeners, `win:${t}`, f),
    dispatchEvent: ev => { dispatched.push(ev.type); return true; },
  };
  const handle = {
    get enabled() { return enabled; },
    setEnabled(on) { enabled = !!on; calls.push(`setEnabled:${enabled}`); },
    setHideNative() {},
    refresh() { calls.push('refresh'); },
    addRoot() {},
    removeRoot() {},
    destroy() { calls.push('destroy'); },
  };
  const sandbox = {
    root,
    shadow: {},
    launcherShadow: {},
    chatRoot: null,
    starPrompt: null,
    postScreenshot: null,
    document: doc,
    window: win,
    Element: class {},
    Event: class { constructor(type) { this.type = type; } },
    PointerEvent: class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ borderTopLeftRadius: '0px' }),
    LiquidGlass: {
      injectStyles() {},
      initCursor(opts) { capturedOpts = opts; return handle; },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(`${cursorSrc}\nthis.createMagneticCursor = createMagneticCursor;`, sandbox);
  const ctrl = sandbox.createMagneticCursor(() => true, () => false);
  const emit = (target, type, ev) => {
    for (const fn of listeners.get(`${target}:${type}`) || []) fn({ type, ...ev });
  };
  return {
    ctrl,
    root,
    calls,
    dispatched,
    listeners,
    emit,
    Element: sandbox.Element,
    resolve: el => capturedOpts.resolve(el),
    setHit(el) { doc.elementFromPoint = () => el; },
  };
}

test('cursor reset skips active press and non-nav hits, releases stuck nav snap on empty space', () => {
  const env = loadCursorEnv({ hitEl: null, hasSnapped: true, compact: 'true', expanded: 'true' });

  // 1. Pointer pressed on empty space: must NOT reset immediately, then resets on pointerup.
  env.calls.length = 0;
  env.dispatched.length = 0;
  env.emit('win', 'pointermove', { pointerType: 'mouse', clientX: 500, clientY: 300, buttons: 1, pointerId: 7 });
  env.root.dataset.xmNavExpanded = 'false';
  env.ctrl.update();
  assert.ok(!env.calls.includes('setEnabled:false'), 'must not toggle setEnabled while pointer button is pressed');
  env.emit('win', 'pointerup', { pointerType: 'mouse', clientX: 500, clientY: 300, buttons: 0, pointerId: 7 });
  assert.deepEqual(env.calls.slice(-2), ['setEnabled:false', 'setEnabled:true'], 'should flush deferred reset on pointerup');

  // 1b. Switching navAlignLeft over empty space also resets stale snap.
  env.calls.length = 0;
  env.dispatched.length = 0;
  env.root.dataset.xmNavAlignLeft = 'false';
  env.ctrl.update();
  assert.deepEqual(env.calls.slice(0, 3), ['setEnabled:true', 'setEnabled:false', 'setEnabled:true']);
  env.root.dataset.xmNavAlignLeft = 'true';

  // 2. Pointer released over a non-nav button: must re-sync via lg:shift instead of setEnabled reset.
  env.calls.length = 0;
  env.dispatched.length = 0;
  const nonNavBtn = { closest: sel => (sel.includes('[data-xm-nav-panel]') ? null : {}) };
  env.setHit(nonNavBtn);
  env.root.dataset.xmNavExpanded = 'true';
  env.ctrl.update();
  env.calls.length = 0;
  env.dispatched.length = 0;
  env.emit('win', 'pointerup', { pointerType: 'mouse', clientX: 500, clientY: 300, buttons: 0, pointerId: 7 });
  env.root.dataset.xmNavExpanded = 'false';
  env.ctrl.update();
  assert.ok(env.dispatched.includes('lg:shift'), 'should emit lg:shift for non-nav target');
  assert.ok(!env.calls.includes('setEnabled:false'), 'should not reset non-nav target');

  // 3. Pointer released over empty space after collapse: must reset stale snap and re-pick pointer.
  env.calls.length = 0;
  env.dispatched.length = 0;
  const emptyDiv = { closest: () => null };
  env.setHit(emptyDiv);
  env.root.dataset.xmNavCompact = 'false';
  env.ctrl.update();
  assert.deepEqual(env.calls.slice(0, 3), ['setEnabled:true', 'setEnabled:false', 'setEnabled:true']);
  assert.ok(env.dispatched.includes('pointermove'));

  // 4. dispose() removes all tracked listeners.
  env.ctrl.dispose();
  for (const [key, set] of env.listeners.entries()) {
    assert.equal(set.size, 0, `listener leak on ${key}`);
  }
});

test('cursor resolve falls back to hit when nav inner wrapper is zero-size while collapsed', () => {
  const env = loadCursorEnv({ compact: 'true', expanded: 'false' });
  const hiddenInner = { getBoundingClientRect: () => ({ width: 0, height: 0, left: 0, right: 0 }) };
  const panel = {
    getAttribute: k => (k === 'data-xm-panel-open' ? 'false' : null),
    getBoundingClientRect: () => ({ width: 72, height: 900, left: 0, right: 72 }),
  };
  const postBtn = Object.assign(new env.Element(), {
    matches: () => false,
    hasAttribute: () => false,
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 48, height: 48, left: 12, right: 60 }),
    querySelector: sel => (sel.includes('outline-focus') ? hiddenInner : null),
    closest(sel) {
      if (sel === '[data-xm-nav-panel]') return panel;
      if (sel === '[data-xm-nav]') return {};
      if (sel.includes('button') || sel.includes('a[href]')) return postBtn;
      return null;
    },
  });
  assert.equal(env.resolve(postBtn), postBtn);
  env.ctrl.dispose();
});

test('styles.js scopes nav hitbox shrink-wrap to top-level nav-hidden items excluding special buttons', () => {
  const expected = ':is(a,button,[role="button"])[data-xm-nav-hidden]:not([data-xm-logo],[data-xm-post-button],[data-xm-nav-account])';
  const matches = stylesSrc.split('\n').filter(line => line.includes(expected));
  assert.equal(matches.length, 2, 'both ENABLED and RAIL nav hitbox rules should use top-level nav-hidden selector');
});
