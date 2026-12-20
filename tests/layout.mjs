import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

function makeElement(tag = 'DIV', attrs = {}) {
  const props = new Map();
  const attrMap = new Map(Object.entries(attrs));
  const dataset = new Proxy({}, {
    get: (_t, p) => (typeof p === 'string' ? attrMap.get(`data-${p.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`) : undefined),
    set: (_t, p, v) => (attrMap.set(`data-${String(p).replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`, String(v)), true),
    deleteProperty: (_t, p) => (attrMap.delete(`data-${String(p).replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`), true),
  });
  return {
    tagName: tag.toUpperCase(),
    dataset,
    style: {
      setProperty: (k, v) => props.set(k, String(v)),
      getPropertyValue: k => props.get(k) || '',
      removeProperty: k => props.delete(k),
    },
    getAttribute: k => (attrMap.has(k) ? attrMap.get(k) : null),
    setAttribute: (k, v) => attrMap.set(k, String(v)),
    removeAttribute: k => attrMap.delete(k),
    hasAttribute: k => attrMap.has(k),
    toggleAttribute: (k, f) => {
      const on = f === undefined ? !attrMap.has(k) : !!f;
      if (on) attrMap.set(k, ''); else attrMap.delete(k);
      return on;
    },
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => null,
    getClientRects: () => [{}],
    getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }),
  };
}

function loadLayoutEnv(overrides = {}) {
  const root = makeElement('HTML');
  root.clientWidth = overrides.viewportWidth ?? 1600;
  const style = { textContent: '' };
  const preStyle = { textContent: '', isConnected: false, remove() { this.isConnected = false; } };
  const rafQueue = [];
  let nextRaf = 1;
  const scope = {
    root,
    style,
    preStyle,
    customStyle: { textContent: '' },
    wallpaper: makeElement('DIV'),
    launcherHost: makeElement('DIV'),
    launcherBtn: makeElement('BUTTON'),
    launcherShadow: { activeElement: null },
    settings: {
      enabled: true, width: 600, opacity: 100, blur: 12, sidebarBlur: 12, sidebarOpacity: 85,
      navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12,
      backgroundDim: 0, backgroundFit: 'cover', backgroundPosition: 'center',
      timelineMode: 'solid', sidebarMode: 'glass', postTimeMode: 'relative', navLabels: 'hover',
      floatingSidebars: true, centerTimeline: true, hideSidebar: false, hideSearch: false,
      navAlignLeft: false, rightAlignSidebar: false, customCSS: '', mutedKeywords: [],
      ...overrides.settings,
    },
    navImageSource: '', navImage: null, wallpaperImage: null,
    compileKeywords() {}, shownBackground: () => '', schedule() {}, refresh() {},
    createHealthState: () => ({}),
    findSidebarAnchor: () => overrides.sidebar || null,
    editorInsets: () => ({ leftInset: 0, rightInset: 0, ...(overrides.insets || {}) }),
    guard: (_n, fn, fallback) => { try { return fn(); } catch { return fallback; } },
    liquid: null, sidebarLiquids: [],
    innerWidth: overrides.viewportWidth ?? 1600,
    location: { pathname: '/home', origin: 'https://x.com' },
    CSS: { supports: () => true },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: overrides.getComputedStyle || (() => ({
      direction: 'ltr', position: 'static', display: 'block',
      marginInlineStart: '0px', marginInlineEnd: '0px', columnGap: '0px',
    })),
    requestAnimationFrame(fn) { const id = nextRaf++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame(id) { const i = rafQueue.findIndex(x => x.id === id); if (i >= 0) rafQueue.splice(i, 1); },
    document: {
      documentElement: root, body: makeElement('BODY'), addEventListener() {},
      querySelector: overrides.querySelector || (() => null),
      querySelectorAll: overrides.querySelectorAll || (() => []),
    },
    flushRaf() { for (const item of rafQueue.splice(0)) item.fn(); },
  };
  runInNewContext(
    `(function(){\n${source('styles')}\n${source('layout')}\nthis.__exp={apply,clearLayoutMarkers,updateNavExpansion,measureCentering,syncNativePreviewFit,syncTwitterFavicon};\n}).call(this);`,
    scope
  );
  return scope;
}

test('updateNavExpansion opens outward when the full width fits, else over the timeline, in LTR and RTL', () => {
  let dir = 'ltr';
  const scope = loadLayoutEnv({ viewportWidth: 1280, getComputedStyle: () => ({ direction: dir }) });
  scope.root.dataset.xmNavCompact = 'true';
  const { updateNavExpansion } = scope.__exp;
  const inward = () => scope.root.hasAttribute('data-xm-nav-inward');

  const box = (left, right) => ({ getClientRects: () => [{}], getBoundingClientRect: () => ({ left, right, width: right - left }) });
  // 200px of room left of a collapsed rail at 200..272: the full 184px growth fits outside
  updateNavExpansion(box(200, 272));
  assert.equal(scope.root.style.getPropertyValue('--xm-nav-expand-w'), '256px');
  assert.equal(inward(), false);

  // Open outward: the timeline-facing right edge stays at 272, so the decision holds
  updateNavExpansion(box(16, 272));
  assert.equal(inward(), false);

  // Only 114px of room: the panel opens over the timeline at its full width
  updateNavExpansion(box(114, 186));
  assert.equal(scope.root.style.getPropertyValue('--xm-nav-expand-w'), '256px');
  assert.equal(inward(), true);

  // Open inward: the outer left edge stays at 114 while the right edge grows, so it stays inward
  updateNavExpansion(box(114, 370));
  assert.equal(inward(), true);

  // No room at all left of the rail
  updateNavExpansion(box(0, 72));
  assert.equal(inward(), true);

  // RTL: the outer right edge sits 300px from the viewport's right edge
  dir = 'rtl';
  updateNavExpansion(box(908, 980));
  assert.equal(inward(), false);
  updateNavExpansion(box(1094, 1166));
  assert.equal(inward(), true);
  // Open inward in RTL: the right edge stays at 1166 while the left edge grows
  updateNavExpansion(box(910, 1166));
  assert.equal(inward(), true);
});

test('leaving floating sidebars snaps the native nav rail across compare/float-off and cleans up after 2 frames', () => {
  const rail = makeElement('DIV', { 'data-xm-nav-rail': '' });
  const scope = loadLayoutEnv({ querySelector: s => (s === '[data-xm-nav-rail]' ? rail : null) });
  const { apply, clearLayoutMarkers } = scope.__exp;

  apply();
  assert.equal(scope.root.hasAttribute('data-xm-nav-instant'), false);

  scope.settings.enabled = false;
  apply();
  assert.equal(scope.root.dataset.xmNavInstant, 'true');
  assert.equal(rail.hasAttribute('data-xm-nav-snap'), true);

  // fail-open clearLayoutMarkers in the same turn must keep the 2-frame snap alive
  clearLayoutMarkers();
  assert.equal(scope.root.dataset.xmNavInstant, 'true');
  assert.equal(rail.hasAttribute('data-xm-nav-snap'), true);

  scope.flushRaf();
  assert.equal(scope.root.dataset.xmNavInstant, 'true');
  scope.flushRaf();
  assert.equal(scope.root.hasAttribute('data-xm-nav-instant'), false);
  assert.equal(rail.hasAttribute('data-xm-nav-snap'), false);
});

test('measureCentering preserves centered 600px timeline and >=240px XDS native search at 1152px and 1200px', () => {
  for (const [vw, expectedSide] of [[1152, 276], [1200, 300]]) {
    const sidebar = makeElement('ASIDE');
    const navBox = makeElement('DIV', { 'data-app-frame-nav': '' });
    navBox.getBoundingClientRect = () => ({ width: 72 });
    const nav = makeElement('NAV');
    const grid = makeElement('DIV');
    const shell = makeElement('DIV');
    shell.firstElementChild = navBox;
    grid.parentElement = shell;
    const primary = makeElement('MAIN');
    primary.parentElement = grid;
    const scope = loadLayoutEnv({
      viewportWidth: vw,
      sidebar,
      settings: { width: 600, centerTimeline: true, floatingSidebars: false, hideSidebar: false },
    });
    scope.__exp.measureCentering(primary, nav);
    assert.equal(scope.root.style.getPropertyValue('--xm-side-width'), `${expectedSide}px`);
    assert.equal(scope.root.style.getPropertyValue('--xm-center-max'), `${vw}px`);
    assert.ok(expectedSide - 36 >= 240);
  }
});

test('syncNativePreviewFit activates only when editor pushes a cramped disabled/compared native layout and cleans up cleanly', () => {
  const rail = makeElement('DIV');
  rail.getBoundingClientRect = () => ({ width: 275 });
  rail.contains = () => true;
  const header = makeElement('HEADER');
  header.children = [rail];
  const primary = makeElement('DIV');
  const sidebar = makeElement('DIV');
  const nav = makeElement('NAV');
  let push = true, leftInset = 480, vw = 1680;
  const scope = loadLayoutEnv({
    viewportWidth: vw,
    settings: { enabled: false },
    querySelector: s => (s === 'header[role="banner"]' ? header : null),
  });
  scope.editorInsets = () => ({ push, leftInset, rightInset: 0 });
  const { syncNativePreviewFit } = scope.__exp;

  // 1680 - 480 = 1200 < 1385 -> cramped legacy preview fits side to 305px
  syncNativePreviewFit(primary, nav, sidebar);
  assert.equal(scope.root.dataset.xmNativeFit, 'true');
  assert.equal(scope.root.style.getPropertyValue('--xm-native-preview-side'), '305px');

  // Wide enough (1920 - 480 = 1440 >= 1385) -> clears without altering native layout
  scope.root.clientWidth = scope.innerWidth = 1920;
  syncNativePreviewFit(primary, nav, sidebar);
  assert.equal(scope.root.hasAttribute('data-xm-native-fit'), false);
  assert.equal(scope.root.style.getPropertyValue('--xm-native-preview-side'), '');

  // Re-enter cramped state, then close editor -> clears cleanly
  scope.root.clientWidth = scope.innerWidth = 1680;
  syncNativePreviewFit(primary, nav, sidebar);
  assert.equal(scope.root.dataset.xmNativeFit, 'true');
  push = false; leftInset = 0;
  syncNativePreviewFit(primary, nav, sidebar);
  assert.equal(scope.root.hasAttribute('data-xm-native-fit'), false);
  assert.equal(scope.root.style.getPropertyValue('--xm-native-preview-side'), '');

  // Enabled mode never sets native fit
  push = true; leftInset = 480; scope.settings.enabled = true;
  syncNativePreviewFit(primary, nav, sidebar);
  assert.equal(scope.root.hasAttribute('data-xm-native-fit'), false);
});

test('nav dual-half glass controllers sync feOffset dx in CSS px, support fallback, and clean up without ResizeObserver leaks', () => {
  const startup = source('startup');
  const listeners = new Map();
  const observed = new Set();
  let roCallback = null;
  class MockResizeObserver {
    constructor(cb) { roCallback = cb; }
    observe(el) { observed.add(el); }
    unobserve(el) { observed.delete(el); }
  }
  const makePaneBox = () => {
    const fe1 = makeElement('FEOFFSET', { in: 'SourceGraphic', result: 'map', dx: '-240' });
    const fe2 = makeElement('FEOFFSET', { in: 'SourceGraphic', result: 'map', dx: '-240' });
    const box = makeElement('DIV');
    box.isConnected = true;
    box.style.width = '240px';
    box.style.visibility = 'visible';
    box.querySelector = s => (s === ':scope > svg.lg-defs' ? {} : null);
    box.querySelectorAll = s => (s.includes('feOffset') ? [fe1, fe2] : []);
    return { box, fe1, fe2 };
  };
  const anchorPane = makePaneBox();
  const edgePane = makePaneBox();
  const anchorHost = makeElement('DIV');
  anchorHost.isConnected = true;
  anchorHost.querySelector = s => (s === ':scope > .lg-surface' ? { children: [anchorPane.box] } : null);
  const edgeHost = makeElement('DIV');
  edgeHost.isConnected = true;
  edgeHost.querySelector = s => (s === ':scope > .lg-surface' ? { children: [edgePane.box] } : null);
  const navPanel = makeElement('DIV', { 'data-xm-nav-panel': '', 'data-xm-nav-dual': 'true' });
  navPanel.isConnected = true;
  navPanel.querySelector = s => (s === '.xm-nav-glass-anchor' ? anchorHost : s === '.xm-nav-glass-edge' ? edgeHost : null);
  const controllers = [];
  const settings = {
    enabled: true, floatingSidebars: true, sidebarMode: 'liquid',
    sidebarTier: 'auto', sidebarLite: false, sidebarOpacity: 42, sidebarBlur: 20,
    navRadius: 24, sidebarRadius: 24,
  };
  const scope = {
    root: makeElement('HTML'),
    booted: true,
    ResizeObserver: MockResizeObserver,
    devicePixelRatio: 2,
    audioBalance: null, mediaDownloader: null, postScreenshot: null, starPrompt: null, syncController: null,
    host: { isConnected: true },
    style: { isConnected: true },
    customStyle: { isConnected: true },
    settings,
    markedNavPanel: navPanel,
    navImage: {},
    themeRGB: [255, 255, 255],
    shownBackground: () => 'bg',
    schedule() {},
    apply() {},
    refresh() {},
    syncUI() {},
    syncNavDualHosts: el => (el ? { anchor: anchorHost, edge: edgeHost } : null),
    syncNavEdgeRestTrack() {},
    installReadingFeatures() {},
    observePage() {},
    isSettingsOpen: () => false,
    t: k => k,
    $: () => ({ textContent: '' }),
    mark(el, name, val = '') { el?.setAttribute(`data-xm-${name}`, val); },
    unmark(el, name) { el?.removeAttribute(`data-xm-${name}`); },
    syncMarks: (_p, n) => n,
    guard: (_n, fn) => fn(),
    createLiquidGlass(getSettings, _getImg, _getRgb, onState, opts) {
      const rec = { getSettings, onState, opts, lastTarget: undefined, updates: 0 };
      controllers.push(rec);
      return {
        update(el) { rec.lastTarget = el; rec.updates++; },
        resetPerformance() {},
        dispose() {},
      };
    },
    createAudioBalance: () => ({}),
    createMagneticCursor: () => ({}),
    createMediaDownloader: () => ({}),
    createPostScreenshot: () => ({}),
    createStarPrompt: () => ({ start() {} }),
    createStorageSync: () => ({}),
    document: {
      body: { style: { backgroundColor: '' }, append() {} },
      head: { append() {} },
      querySelector: () => navPanel,
      querySelectorAll: () => [],
      addEventListener(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); },
    },
    getComputedStyle: () => ({ backgroundColor: '', getPropertyValue: () => '' }),
    matchMedia: undefined,
  };
  runInNewContext(`(function(){\n${startup}\nthis.__sidebarLiquids=sidebarLiquids;\n}).call(this);`, scope);
  const navControllers = controllers.filter(c => c.opts.inset === 8);
  assert.equal(navControllers.length, 2, 'nav should create primary anchor + companion edge controllers');
  const [navGlass, navEdge] = navControllers;
  assert.equal(navGlass.getSettings().timelineMode, 'liquid');
  assert.equal(listeners.has('transitionrun'), false, 'startup must not intercept nav width transitionrun to detach glass');

  // Updating nav controller routes anchor + edge hosts cleanly
  scope.__sidebarLiquids.find(e => e.kind === 'nav').controller.update(navPanel);
  assert.equal(navGlass.lastTarget, anchorHost);
  assert.equal(navEdge.lastTarget, edgeHost);

  // Entering composite webgl observes BOTH pane boxes, marks nav-dual-ready, and syncs feOffset dx in CSS px (ignoring DPR=2)
  navGlass.onState({ renderer: 'webgl', engine: 'composite', reason: '', fade: false });
  assert.equal(observed.has(anchorPane.box), true);
  assert.equal(observed.has(edgePane.box), true);
  assert.equal(navPanel.getAttribute('data-xm-nav-dual-ready'), 'true');
  anchorPane.box.style.width = '170px';
  edgePane.box.style.width = '170px';
  roCallback([{ target: anchorPane.box }, { target: edgePane.box }]);
  assert.equal(anchorPane.fe1.getAttribute('dx'), '-170');
  assert.equal(edgePane.fe2.getAttribute('dx'), '-170');

  // Switching off cleans up ResizeObserver and nav-dual-ready
  navGlass.onState({ renderer: 'off', engine: '', reason: '', fade: false });
  assert.equal(observed.size, 0);
  assert.equal(navPanel.hasAttribute('data-xm-nav-dual-ready'), false);

  // Respects floatingSidebars off and user-selected sidebarMode
  settings.sidebarMode = 'glass';
  assert.equal(navGlass.getSettings().timelineMode, 'glass');
  settings.sidebarMode = 'liquid';
  settings.floatingSidebars = false;
  assert.equal(navGlass.getSettings().timelineMode, 'solid');

  // expDisableAnimations is scoped to native X controls and must not suppress the sidebar hover animation
  const layoutSrc = source('layout');
  assert.equal(layoutSrc.includes('settings.expDisableAnimations'), false, 'nav hover animation must stay active when expDisableAnimations is enabled');
});

test('finiteRadius preserves explicit 0px radii for navRadius and itemRadius', () => {
  const scope = loadLayoutEnv({ settings: { navRadius: 0, itemRadius: 0, navAlignLeft: false } });
  const layoutSrc = source('layout');
  assert.equal(layoutSrc.includes('Number(settings.itemRadius)||12'), false, 'must not coerce itemRadius=0 to 12');
  assert.ok(scope.style.textContent.includes('xm-nav-viewport'), 'dual-half GPU viewport CSS should be present');
  assert.ok(scope.style.textContent.includes('input::placeholder'), 'sidebar search placeholder contrast rule should be present');
});

test('syncTwitterFavicon swaps and restores native favicon with unread pip awareness', () => {
  const link = makeElement('LINK');
  link.setAttribute('rel', 'shortcut icon');
  link.setAttribute('href', 'https://abs.twimg.com/favicons/twitter.3.ico');
  const scope = loadLayoutEnv({
    querySelectorAll: sel => sel.includes('icon') ? [link] : [],
  });
  const { syncTwitterFavicon } = scope.__exp;

  scope.settings.enabled = true;
  scope.settings.restoreTwitterLogo = true;
  scope.settings.hideUnread = false;
  syncTwitterFavicon();
  assert.ok(link.getAttribute('href').startsWith('data:image/svg+xml,'), 'replaces favicon with Twitter bird SVG');
  assert.ok(!link.getAttribute('href').includes('circle'), 'no unread pip on regular favicon');

  // Native page switches to pip favicon -> restore picks pip bird when hideUnread is false
  link.setAttribute('href', 'https://abs.twimg.com/favicons/twitter-pip.3.ico');
  syncTwitterFavicon();
  assert.ok(link.getAttribute('href').includes('circle'), 'shows unread pip bird when native href has pip');

  // Turning off restores exact latest native favicon
  scope.settings.restoreTwitterLogo = false;
  syncTwitterFavicon();
  assert.equal(link.getAttribute('href'), 'https://abs.twimg.com/favicons/twitter-pip.3.ico');

  const stylesSrc = source('styles');
  assert.ok(stylesSrc.includes('[data-xm-restore-twitter-logo="true"]:not([data-xm-hide-logo="true"]) [data-xm-logo]'), 'styles.js replaces nav logo cleanly without overriding hideLogo');
});
