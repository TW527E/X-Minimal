import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

function loadCoreAndSync() {
  const noopEl = () => ({
    id: '', style: { setProperty() {}, getPropertyValue: () => '' }, dataset: {},
    setAttribute() {}, getAttribute: () => null, append() {}, prepend() {},
    addEventListener() {}, querySelectorAll: () => [],
  });
  const scope = {
    document: {
      getElementById: () => null,
      documentElement: noopEl(),
      head: noopEl(),
      body: noopEl(),
      createElement: () => noopEl(),
    },
    location: { reload() {}, origin: 'https://x.com', href: 'https://x.com/home', pathname: '/home' },
    GM_getValue: (_k, d) => d,
    GM_setValue() {},
    GM_registerMenuCommand() {},
    normalizeDownloadHistory: v => v,
    normalizeDownloadDeleted: v => v,
    pruneDownloadHistory: v => v,
    loadSyncMeta: () => ({ device: 'local-dev-0123456789', fields: {} }),
    loadSyncConfig: () => ({ provider: 'drive', auto: false, drive: { url: '', key: '' }, webdav: { url: '', user: '', password: '' }, lastSuccess: 0 }),
    $: () => noopEl(),
    shadow: { querySelectorAll: () => [] },
    syncUI() {},
    t: k => k,
    URL,
    crypto: globalThis.crypto,
  };
  runInNewContext(
    `(function(){\n${source('core')}\n${source('sync')}\nthis.__exp={DEFAULTS,normalize,applicableSyncValue,applySynchronized,getSettings:()=>settings,setSettings:v=>{settings=v;},syncMeta};\n}).call(this);`,
    scope
  );
  return scope.__exp;
}

// Lightweight DOM tree mock supporting parent/children, attributes, matches, closest, querySelectorAll.
class MockNode {
  constructor(tag, attrs = {}, children = []) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.attrs = new Map();
    this.style = {
      _map: new Map(),
      setProperty(k, v) { this._map.set(k, v); },
      getPropertyValue(k) { return this._map.get(k) || ''; },
      removeProperty(k) { this._map.delete(k); },
      color: '',
    };
    this.dataset = new Proxy({}, {
      get: (_t, prop) => this.attrs.get('data-' + String(prop).replace(/[A-Z]/g, c => '-' + c.toLowerCase())),
      set: (_t, prop, val) => { this.attrs.set('data-' + String(prop).replace(/[A-Z]/g, c => '-' + c.toLowerCase()), String(val)); return true; },
      deleteProperty: (_t, prop) => { this.attrs.delete('data-' + String(prop).replace(/[A-Z]/g, c => '-' + c.toLowerCase())); return true; },
    });
    this.children = [];
    this.parentElement = null;
    this.disabled = false;
    this.title = '';
    this.textContent = '';
    this._currentSrc = '';
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') this.className = v;
      else if (k === 'currentSrc') this._currentSrc = v;
      else this.attrs.set(k, String(v));
    }
    for (const c of children) this.append(c);
  }
  get className() { return this.attrs.get('class') || ''; }
  set className(v) { this.attrs.set('class', String(v)); }
  get src() { return this.attrs.get('src') || ''; }
  set src(v) { this.attrs.set('src', String(v)); }
  get currentSrc() { return this._currentSrc || this.src; }
  set currentSrc(v) { this._currentSrc = String(v); }
  get href() { return this.attrs.get('href') || ''; }
  get firstElementChild() { return this.children[0] || null; }
  get isConnected() {
    let cur = this;
    while (cur.parentElement) cur = cur.parentElement;
    return cur.tagName === 'DOCUMENT' || cur.tagName === 'BODY';
  }
  set innerHTML(html) {
    this.children = [];
    if (html.includes('<svg')) this.append(new MockNode('svg', {}, [new MockNode('path', { d: '' })]));
    if (html.includes('xm-media-result')) this.append(new MockNode('span', { class: 'xm-media-result' }));
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n.parentElement) n.remove();
      n.parentElement = this;
      this.children.push(n);
    }
  }
  prepend(...nodes) {
    for (const n of [...nodes].reverse()) {
      if (n.parentElement) n.remove();
      n.parentElement = this;
      this.children.unshift(n);
    }
  }
  remove() {
    if (!this.parentElement) return;
    const i = this.parentElement.children.indexOf(this);
    if (i >= 0) this.parentElement.children.splice(i, 1);
    this.parentElement = null;
  }
  contains(node) {
    let cur = node;
    while (cur) { if (cur === this) return true; cur = cur.parentElement; }
    return false;
  }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  hasAttribute(k) { return this.attrs.has(k); }
  toggleAttribute(k, force) {
    const on = force === undefined ? !this.hasAttribute(k) : !!force;
    if (on) this.setAttribute(k, ''); else this.removeAttribute(k);
    return on;
  }
  addEventListener() {}
  matches(selector) {
    return splitTopLevel(selector, ',').some(sel => matchSingle(this, sel.trim()));
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.tagName !== 'DOCUMENT') {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = node => {
      for (const c of node.children) {
        if (c.matches(selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

function splitTopLevel(str, sep) {
  const parts = [];
  let depth = 0, inQuote = '', cur = '';
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inQuote) { cur += ch; if (ch === inQuote && str[i - 1] !== '\\') inQuote = ''; continue; }
    if (ch === '"' || ch === "'") { inQuote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') { depth++; cur += ch; continue; }
    if (ch === ')' || ch === ']') { depth--; cur += ch; continue; }
    if (ch === sep && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function matchSingle(el, sel) {
  if (!sel) return false;
  // Support descendant combinator (only last token when simple, or full ancestor check).
  const tokens = [];
  let depth = 0, inQuote = '', cur = '';
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (inQuote) { cur += ch; if (ch === inQuote && strPrev(sel, i) !== '\\') inQuote = ''; continue; }
    if (ch === '"' || ch === "'") { inQuote = ch; cur += ch; continue; }
    if (ch === '(' || ch === '[') { depth++; cur += ch; continue; }
    if (ch === ')' || ch === ']') { depth--; cur += ch; continue; }
    if (ch === ' ' && depth === 0) { if (cur) tokens.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur) tokens.push(cur);
  if (!matchCompound(el, tokens[tokens.length - 1])) return false;
  if (tokens.length === 1) return true;
  let anc = el.parentElement;
  let idx = tokens.length - 2;
  while (anc && anc.tagName !== 'DOCUMENT' && idx >= 0) {
    if (matchCompound(anc, tokens[idx])) idx--;
    anc = anc.parentElement;
  }
  return idx < 0;
}

function strPrev(s, i) { return i > 0 ? s[i - 1] : ''; }

function matchCompound(el, comp) {
  let i = 0;
  // Optional tag name at start
  const tagMatch = comp.match(/^[a-zA-Z][\w-]*/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    i = tagMatch[0].length;
  }
  while (i < comp.length) {
    const ch = comp[i];
    if (ch === '.') {
      const m = comp.slice(i + 1).match(/^[\w-]+/);
      if (!m) return false;
      if (!el.className.split(/\s+/).includes(m[0])) return false;
      i += 1 + m[0].length;
    } else if (ch === '[') {
      let end = i + 1, q = '';
      while (end < comp.length) {
        if (q) { if (comp[end] === q && comp[end - 1] !== '\\') q = ''; }
        else if (comp[end] === '"' || comp[end] === "'") q = comp[end];
        else if (comp[end] === ']') break;
        end++;
      }
      const expr = comp.slice(i + 1, end).trim();
      const m = expr.match(/^(?:\*\|)?([a-zA-Z0-9_:\\-]+)(?:\s*([*^$|~]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))(?:\s+(i))?)?$/);
      if (!m) return false;
      const attrName = m[1].replace(/\\/g, '');
      const op = m[2];
      const expected = m[3] ?? m[4] ?? m[5] ?? '';
      const ci = m[6] === 'i';
      const val = el.getAttribute(attrName);
      if (!op) { if (val === null) return false; }
      else {
        if (val === null) return false;
        const a = ci ? val.toLowerCase() : val;
        const b = ci ? expected.toLowerCase() : expected;
        if (op === '=' && a !== b) return false;
        if (op === '*=' && !a.includes(b)) return false;
        if (op === '^=' && !a.startsWith(b)) return false;
        if (op === '$=' && !a.endsWith(b)) return false;
      }
      i = end + 1;
    } else if (ch === ':') {
      const m = comp.slice(i + 1).match(/^(is|not)\(/);
      if (!m) return false;
      let end = i + 1 + m[0].length, depth = 1, q = '';
      while (end < comp.length && depth > 0) {
        if (q) { if (comp[end] === q && comp[end - 1] !== '\\') q = ''; }
        else if (comp[end] === '"' || comp[end] === "'") q = comp[end];
        else if (comp[end] === '(') depth++;
        else if (comp[end] === ')') depth--;
        end++;
      }
      const inner = comp.slice(i + 1 + m[0].length, end - 1);
      const matched = splitTopLevel(inner, ',').some(s => matchSingle(el, s.trim()));
      if (m[1] === 'is' && !matched) return false;
      if (m[1] === 'not' && matched) return false;
      i = end;
    } else {
      return false;
    }
  }
  return true;
}

test('normalize() migrates legacy 8-item postActionOrder with grok after share', () => {
  const { DEFAULTS, normalize } = loadCoreAndSync();
  assert.deepEqual([...DEFAULTS.postActionOrder], ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download']);

  // Old default 8-item order -> matches new default exactly
  const fromOldDefault = normalize({ postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'screenshot', 'download'] });
  assert.deepEqual([...fromOldDefault.postActionOrder], [...DEFAULTS.postActionOrder]);

  // Old custom 8-item order -> inserts grok right after share
  const fromCustom = normalize({ postActionOrder: ['download', 'screenshot', 'share', 'bookmark', 'like', 'repost', 'reply', 'views'] });
  assert.deepEqual([...fromCustom.postActionOrder], ['download', 'screenshot', 'share', 'grok', 'bookmark', 'like', 'repost', 'reply', 'views']);

  // Existing 9-item custom order keeps grok position
  const already9 = normalize({ postActionOrder: ['grok', 'reply', 'repost', 'like', 'views', 'bookmark', 'share', 'screenshot', 'download'] });
  assert.equal(already9.postActionOrder[0], 'grok');

  // Missing both share and grok -> appends share then inserts grok after share
  const missingBoth = normalize({ postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'screenshot', 'download'] });
  assert.deepEqual([...missingBoth.postActionOrder], ['reply', 'repost', 'like', 'views', 'bookmark', 'screenshot', 'download', 'share', 'grok']);
});

test('cross-device sync accepts and migrates legacy 8-item postActionOrder while rejecting invalid arrays', () => {
  const sync = loadCoreAndSync();
  const legacyCustom = ['download', 'screenshot', 'like', 'repost', 'reply', 'views', 'bookmark', 'share'];
  assert.equal(sync.applicableSyncValue('postActionOrder', legacyCustom), true);
  assert.equal(sync.applicableSyncValue('postActionOrder', [...sync.DEFAULTS.postActionOrder]), true);

  // Reject duplicates, unknown future action, or partial arrays
  assert.equal(sync.applicableSyncValue('postActionOrder', ['reply', 'reply', 'like', 'views', 'bookmark', 'share', 'screenshot', 'download']), false);
  assert.equal(sync.applicableSyncValue('postActionOrder', [...sync.DEFAULTS.postActionOrder, 'futureAction']), false);
  assert.equal(sync.applicableSyncValue('postActionOrder', ['reply', 'like']), false);

  // applySynchronized migrates remote 8-item order cleanly
  let committed = null;
  const scope = {
    DEFAULTS: sync.DEFAULTS,
    settings: sync.normalize(sync.DEFAULTS),
    EXPERIMENTAL_KEYS: [],
    syncMeta: { fields: {} },
    videoVolume: null,
    downloadHistory: {},
    downloadDeleted: {},
    $: () => ({ addEventListener() {} }),
    normalize: sync.normalize,
    normalizeDownloadHistory: v => v,
    normalizeDownloadDeleted: v => v,
    pruneDownloadHistory: v => v,
    GM_getValue: () => ({}),
    GM_setValue() {},
    syncUI() {},
    SYNC_META_KEY: 'meta',
    mediaDownloader: null,
    commit(next) { committed = next; scope.settings = next; return true; },
  };
  runInNewContext(source('sync'), scope);
  scope.applySynchronized({
    fields: { postActionOrder: { value: legacyCustom, at: 100, device: 'other-device' } },
    downloadHistory: {},
    downloadDeleted: {},
  });
  assert.deepEqual([...committed.postActionOrder], ['download', 'screenshot', 'like', 'repost', 'reply', 'views', 'bookmark', 'share', 'grok']);
});

test('Grok detection avoids Follow @grok false positives, non-action-bar groups, and bad /i/air links', () => {
  const doc = new MockNode('document');
  const body = new MockNode('body');
  doc.append(body);

  let currentLang = 'en';
  const i18nMap = {
    en: { dlNoMedia: 'No media in this post' },
    ja: { dlNoMedia: 'このポストにメディアはありません' },
  };
  const scope = {
    document: {
      documentElement: new MockNode('html'),
      body,
      createElement: tag => new MockNode(tag),
      querySelectorAll: sel => doc.querySelectorAll(sel),
      querySelector: sel => doc.querySelector(sel),
      addEventListener() {},
    },
    location: { origin: 'https://x.com', href: 'https://x.com/home', pathname: '/home' },
    URL,
    settings: {
      enabled: true, hideGrok: true, mediaDownloadEnabled: true,
      postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'],
    },
    DEFAULTS: {
      postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'],
    },
    downloadHistory: {},
    downloadDeleted: {},
    themeRGB: [255, 255, 255],
    root: new MockNode('html'),
    launcherBtn: { addEventListener() {} },
    updateLauncherState() {},
    $: () => ({ addEventListener() {} }),
    getComputedStyle: () => ({ color: 'rgb(83, 100, 113)' }),
    createMediaResolver: () => ({ photo: (m, i) => ({ url: m.media_url_https, index: i }) }),
    t: k => i18nMap[currentLang][k] || k,
    mark(el, name, val = '') { if (el) el.setAttribute(`data-xm-${name}`, val); },
    unmark(el, name) { if (el) el.removeAttribute(`data-xm-${name}`); },
    POST_TEXT: '[data-testid="tweetText"]',
    QUOTE_FRAME: '[data-slot="embedded-tweet-frame"],[data-slot="xds-embedded-tweet-frame"],[data-testid="quoteTweet"]',
    // Minimal stubs required by layout.js top-level bindings
    CSS: { supports: () => true },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    window: { addEventListener() {} },
    createHealthState: () => ({}),
    guard: (_n, fn, fb) => { try { return fn(); } catch { return fb; } },
    queueMicrotask: fn => fn(),
  };

  runInNewContext(
    `(function(){\n${source('layout')}\n${source('downloads')}\nthis.__exp={findPostActionBar,grokTarget,markGrok,isGrokAriaControl,isGrokLink,classifyPostAction,spreadPostActions,unspreadPostActions,postActionSlot,createMediaDownloader,GROK_ICON_SEL,GROK_DOC_QUERY};\n}).call(this);`,
    scope
  );
  const exp = scope.__exp;

  // 1. Follow @grok / Unfollow @grok / Follow @grokking must NOT match isGrokAriaControl
  assert.equal(exp.isGrokAriaControl(new MockNode('button', { 'aria-label': 'Follow @grok' })), false);
  assert.equal(exp.isGrokAriaControl(new MockNode('div', { role: 'button', 'aria-label': 'Unfollow @grok' })), false);
  assert.equal(exp.isGrokAriaControl(new MockNode('button', { 'aria-label': 'Follow @grokking' })), false);
  assert.equal(exp.isGrokAriaControl(new MockNode('button', { 'aria-label': '跟隨 @grok' })), false);
  assert.equal(exp.isGrokAriaControl(new MockNode('button', { 'aria-label': 'Grok 動作' })), true);
  assert.equal(exp.isGrokAriaControl(new MockNode('button', { 'aria-label': 'Ask Grok' })), true);

  // 2. Grok link verification via xPath
  assert.equal(exp.isGrokLink(new MockNode('a', { href: '/i/grok' })), true);
  assert.equal(exp.isGrokLink(new MockNode('a', { href: '/i/ai' })), true);
  assert.equal(exp.isGrokLink(new MockNode('a', { href: 'https://x.com/i/grok?foo=1' })), true);
  assert.equal(exp.isGrokLink(new MockNode('a', { href: 'https://x.com/i/air' })), false);
  assert.equal(exp.isGrokLink(new MockNode('a', { href: 'https://x.com/i/grok/share/11' })), false);

  // 3. XDS zero-engagement action bar (no role="group") IS found by findPostActionBar
  const xdsReplyWrap = new MockNode('div', {}, [new MockNode('button', { 'data-engagement-action': 'reply', 'aria-label': '0 Replies. Reply' })]);
  const xdsLikeWrap = new MockNode('div', {}, [new MockNode('button', { 'data-engagement-action': 'like', 'aria-label': '0 Likes. Like' })]);
  const xdsGrokBtn = new MockNode('button', { 'aria-label': 'Explain this post' }, [new MockNode('svg', { 'data-icon': 'icon-logo-grok' })]);
  const xdsShareBtn = new MockNode('button', {
    'data-engagement-action': 'share',
    'aria-label': 'Share',
    class: 'group x-engagement-button hover:text-brand text-secondary',
  }, [new MockNode('span', { class: 'x-engagement-pill h-9 before:bg-brand/10 w-9' })]);
  const xdsTail = new MockNode('div', { class: 'flex shrink-0 items-center' }, [xdsGrokBtn, xdsShareBtn]);
  const xdsNoGroupBar = new MockNode('div', { class: 'flex items-center justify-between' }, [xdsReplyWrap, xdsLikeWrap, xdsTail]);
  const xdsArticle = new MockNode('article', {}, [
    new MockNode('a', { href: '/user/status/101' }),
    xdsNoGroupBar,
  ]);
  body.append(xdsArticle);
  assert.equal(exp.findPostActionBar(xdsArticle), xdsNoGroupBar);

  // 4. Non-action-bar [role="group"] is NOT selected by findPostActionBar or promoted by grokTarget
  const cardBtn = new MockNode('button', { 'aria-label': 'Explain this post' });
  const cardSection = new MockNode('section', {}, [new MockNode('span'), cardBtn]);
  const cardGroup = new MockNode('div', { role: 'group' }, [cardSection]);
  const cardArticle = new MockNode('article', {}, [new MockNode('a', { href: '/user/status/102' }), cardGroup]);
  body.append(cardArticle);
  assert.equal(exp.findPostActionBar(cardArticle), null);
  assert.equal(exp.grokTarget(cardBtn), cardBtn);

  // 4b. Outer [role="group"] containing a quote tweet's retweet button MUST NOT beat the article's real action bar
  const quotedRetweet = new MockNode('button', { 'data-testid': 'retweet' });
  const outerQuoteGroup = new MockNode('div', { role: 'group' }, [
    new MockNode('div', { 'data-testid': 'quoteTweet' }, [quotedRetweet]),
  ]);
  const realOwnBar = new MockNode('div', { role: 'group' }, [
    new MockNode('button', { 'data-testid': 'reply' }),
    new MockNode('button', { 'data-testid': 'like' }),
  ]);
  const outerQuoteArticle = new MockNode('article', {}, [outerQuoteGroup, realOwnBar]);
  body.append(outerQuoteArticle);
  assert.equal(exp.findPostActionBar(outerQuoteArticle), realOwnBar);

  // 5. Multi-button Share+Grok cluster is unwrapped and classified separately
  const mixShare = new MockNode('div', {}, [new MockNode('button', { 'data-testid': 'share', 'aria-label': 'Share' })]);
  const mixGrok = new MockNode('div', {}, [new MockNode('button', { 'data-testid': 'GrokButton' })]);
  const mixCluster = new MockNode('div', { class: 'mix' }, [mixShare, mixGrok]);
  const mixBar = new MockNode('div', { role: 'group' }, [
    new MockNode('div', {}, [new MockNode('button', { 'data-testid': 'like' })]),
    mixCluster,
    new MockNode('div', {}, [new MockNode('button', { 'aria-label': 'More' })]),
  ]);
  exp.spreadPostActions(mixBar, mixBar.children[2].children[0]);
  assert.equal(mixCluster.hasAttribute('data-xm-actions-tail'), true);
  assert.equal(mixShare.getAttribute('data-xm-action-kind'), 'share');
  assert.equal(mixGrok.getAttribute('data-xm-action-kind'), 'grok');

  // 5b. Disabled buttons without data-testid/data-engagement-action are still classified by icon or aria-label
  const disRepostSvg = new MockNode('div', {}, [new MockNode('button', { disabled: '' }, [new MockNode('svg', {}, [new MockNode('path', { d: 'M4.5 3.88l4.432 4.14' })])])]);
  const disRepostAria = new MockNode('div', {}, [new MockNode('div', { 'aria-disabled': 'true' }, [new MockNode('span', { 'aria-label': 'Repost' })])]);
  const disRepostUse = new MockNode('div', {}, [new MockNode('svg', {}, [new MockNode('use', { href: '#icon-repost' })])]);
  const disRepostZh = new MockNode('div', { 'aria-label': '轉發' });
  const disRepostEmptyAria = new MockNode('div', {}, [new MockNode('button', { 'aria-label': '' }), new MockNode('span', { 'aria-label': 'Reposts disabled' })]);
  const disReply = new MockNode('div', {}, [new MockNode('svg', {}, [new MockNode('path', { d: 'M1.751 10c0-4.42' })])]);
  const disLike = new MockNode('div', {}, [new MockNode('span', { 'aria-label': '0 Likes' })]);
  const disViews = new MockNode('div', {}, [new MockNode('span', { 'aria-label': '12 Views' })]);
  assert.equal(exp.classifyPostAction(disRepostSvg), 'repost');
  assert.equal(exp.classifyPostAction(disRepostAria), 'repost');
  assert.equal(exp.classifyPostAction(disRepostUse), 'repost');
  assert.equal(exp.classifyPostAction(disRepostZh), 'repost');
  assert.equal(exp.classifyPostAction(disRepostEmptyAria), 'repost');
  assert.equal(exp.classifyPostAction(disReply), 'reply');
  assert.equal(exp.classifyPostAction(disLike), 'like');
  assert.equal(exp.classifyPostAction(disViews), 'views');

  // 5c. Truly unclassified items anchor next to their DOM neighbors via --xm-act-fallback instead of jumping to order:99
  const unkLeading = new MockNode('div', {}, [new MockNode('button', { 'aria-label': 'Unknown0' })]);
  const unkMid = new MockNode('div', {}, [new MockNode('button', { 'aria-label': 'Unknown1' })]);
  const unkBar = new MockNode('div', { role: 'group' }, [
    unkLeading,
    new MockNode('div', {}, [new MockNode('button', { 'data-testid': 'reply' })]),
    unkMid,
    new MockNode('div', {}, [new MockNode('button', { 'data-testid': 'like' })]),
    new MockNode('button', { 'data-xm-screenshot': '1' }),
    new MockNode('button', { 'data-xm-download': '1' }),
  ]);
  exp.spreadPostActions(unkBar, null);
  assert.equal(unkLeading.style.getPropertyValue('--xm-act-fallback'), 'calc(var(--xm-act-reply,0) * 10 - 1)');
  assert.equal(unkMid.style.getPropertyValue('--xm-act-fallback'), 'calc(var(--xm-act-reply,0) * 10 + 1)');
  exp.unspreadPostActions(unkBar);
  assert.equal(unkLeading.style.getPropertyValue('--xm-act-fallback'), '');
  assert.equal(unkMid.style.getPropertyValue('--xm-act-fallback'), '');

  // When a preceding neighbor was reordered after the following neighbor, anchor before the following neighbor instead
  scope.settings.postActionOrder = ['like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download', 'repost', 'reply'];
  exp.spreadPostActions(unkBar, null);
  assert.equal(unkMid.style.getPropertyValue('--xm-act-fallback'), 'calc(var(--xm-act-like,0) * 10 - 1)');
  scope.settings.postActionOrder = ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'];

  // 5d. Once an item becomes classified, --xm-act-fallback is cleared
  unkMid.children[0].setAttribute('data-testid', 'retweet');
  exp.spreadPostActions(unkBar, null);
  assert.equal(unkMid.getAttribute('data-xm-action-kind'), 'repost');
  assert.equal(unkMid.style.getPropertyValue('--xm-act-fallback'), '');

  // 6. Media downloader cache invalidation, XDS disabled hover stripping, and relocalize()
  const dl = exp.createMediaDownloader(() => true);
  dl.update(body);
  const emptyBtn = xdsNoGroupBar.querySelector('[data-xm-download-empty]');
  assert.ok(emptyBtn, 'XDS zero-engagement post gets disabled download button');
  assert.equal(emptyBtn.title, 'No media in this post');
  assert.equal(emptyBtn.className.includes('hover:text-brand'), false);
  assert.equal(emptyBtn.className.includes('group'), false);
  assert.equal(emptyBtn.querySelector('.x-engagement-pill').className.includes('before:bg-brand/10'), false);

  // Relocalize updates disabled button tooltip/aria-label
  currentLang = 'ja';
  dl.relocalize();
  assert.equal(emptyBtn.title, 'このポストにメディアはありません');
  assert.equal(emptyBtn.getAttribute('aria-label'), 'このポストにメディアはありません');

  // Quote-only video -> recycled to own video with same tag signature MUST recover to enabled button
  const quoteBox = new MockNode('div', { 'data-testid': 'quoteTweet' }, [new MockNode('video')]);
  const recycleBar = new MockNode('div', { role: 'group' }, [
    new MockNode('button', { 'data-testid': 'reply' }),
    new MockNode('button', { 'data-testid': 'like' }),
  ]);
  const statusLink = new MockNode('a', { href: '/alice/status/100' });
  const recycleArticle = new MockNode('article', {}, [statusLink, quoteBox, recycleBar]);
  body.append(recycleArticle);

  dl.update(body);
  assert.ok(recycleBar.querySelector('[data-xm-download-empty]'), 'quote-only video starts disabled');

  // Recycle article DOM into a new post with its own <video>
  quoteBox.remove();
  statusLink.setAttribute('href', '/bob/status/222');
  recycleArticle.append(new MockNode('video'));
  dl.update(body);
  const activeBtn = recycleBar.querySelector('[data-xm-download]');
  assert.ok(activeBtn && !activeBtn.hasAttribute('data-xm-download-empty'), 'recycled article with own video upgrades from disabled to active');
  assert.equal(activeBtn.dataset.xmDownload, '222');

  // Image with placeholder currentSrc -> loaded media currentSrc MUST upgrade to enabled button
  const lazyImg = new MockNode('img', { src: 'https://pbs.twimg.com/media/xyz.jpg', currentSrc: 'https://example.invalid/placeholder.png' });
  const lazyBar = new MockNode('div', { role: 'group' }, [
    new MockNode('button', { 'data-testid': 'reply' }),
    new MockNode('button', { 'data-testid': 'like' }),
  ]);
  const lazyArticle = new MockNode('article', {}, [new MockNode('a', { href: '/carol/status/333' }), lazyImg, lazyBar]);
  body.append(lazyArticle);
  dl.update(body);
  assert.ok(lazyBar.querySelector('[data-xm-download-empty]'), 'placeholder currentSrc starts disabled');
  lazyImg.currentSrc = 'https://pbs.twimg.com/media/xyz.jpg';
  dl.update(body);
  const loadedBtn = lazyBar.querySelector('[data-xm-download]');
  assert.ok(loadedBtn && !loadedBtn.hasAttribute('data-xm-download-empty'), 'loaded currentSrc upgrades to active');
  assert.equal(loadedBtn.dataset.xmDownload, '333');
});

test('styles, layout, and observe include namespace SVG selector, XDS pill suppression, and currentSrc mediaLoad', () => {
  const layoutSrc = source('layout');
  const stylesSrc = source('styles');
  const observeSrc = source('observe');
  const startupSrc = source('startup');
  assert.ok(layoutSrc.includes('use[*|href*="grok" i]'), 'layout.js uses namespace wildcard selector for SVG xlink:href');
  assert.ok(layoutSrc.includes(':is(article,[data-testid="tweet"]) :is(${GROK_LINKS})'), 'GROK_DOC_QUERY scopes all link variants inside article/tweet');
  assert.ok(stylesSrc.includes('.xm-media-download[data-xm-download-empty] .x-engagement-pill::before{display:none!important}'), 'styles.js suppresses XDS pill ::before hover circle on empty download buttons');
  assert.ok(observeSrc.includes('event.target.currentSrc||event.target.src'), 'observe.js checks currentSrc on mediaLoad');
  // Anti-flicker, auto-sort, XDS cell refresh, and Liquid Glass handoff invariants
  assert.ok(stylesSrc.includes('html[data-xm-auto-sort="true"]'), 'styles.js hides auto-sort popup menus invisibly');
  assert.ok(stylesSrc.includes('[data-xm-mode="liquid"]:is([data-xm-liquid="webgl"],[data-xm-liquid="blur"],[data-xm-liquid="solid"]) [data-xm-primary]'), 'timeline liquid mode keeps frosted fallback until .lg-surface renderer is active');
  assert.ok(stylesSrc.includes('[data-xm-nav-dual="true"][data-xm-nav-dual-ready="true"][data-xm-rail-renderer="webgl"]::before{display:none!important}'), 'dual-half nav glass keeps ::before frosted glass until both panes are ready');
  assert.ok(stylesSrc.includes(':not([data-xm-nav-dual-ready="true"]) :is(.xm-nav-glass-anchor,.xm-nav-glass-edge){opacity:0}'), 'dual-half nav glass hides both anchor and edge halves until ready');
  assert.ok(observeSrc.includes("const CELL='[data-testid=\"cellInnerDiv\"]';"), 'CELL stays single-selector safe for filters.js');
  assert.ok(observeSrc.includes("const TIMELINE_CELL='[data-testid=\"cellInnerDiv\"],li[data-index]:not(article *)';"), 'observe.js recognizes XDS li[data-index] timeline rows for fast cell refresh');
  assert.ok(observeSrc.includes("guard('observer:autoSort',()=>stepAutoSort())"), 'observe.js steps auto-sort in the MutationObserver microtask');
  assert.ok(startupSrc.includes("root.dataset.xmAutoSort==='true'"), 'updateInterfaceGlass skips throwaway auto-sort menus');
});

test('styles.js splitSelectors preserves commas inside :is()/:has() and produces valid CSS rules', () => {
  const stylesSrc = source('styles');
  const style = { textContent: '' };
  const preStyle = { textContent: '' };
  const customStyle = { textContent: '' };
  const wallpaper = { style: {} };
  const root = { dataset: {}, style: { setProperty() {} }, setAttribute() {}, getAttribute() { return ''; } };
  const launcherHost = { dataset: {} };
  const fn = new Function(
    'settings', 'root', 'style', 'preStyle', 'customStyle', 'wallpaper', 'launcherHost', 'NAV',
    'compileKeywords', 'shownBackground', 'navImageSource', 'navImage', 'wallpaperImage', 'schedule',
    `${stylesSrc}\nreturn { style, preStyle, apply, updatePreStyle };`
  );
  const res = fn(
    {
      enabled: true, width: 680, opacity: 78, blur: 20, sidebarBlur: 20, sidebarOpacity: 42,
      navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12,
      timelineMode: 'liquid', sidebarMode: 'liquid', navLabels: 'always', postTimeMode: 'relative',
      backgroundDim: 12, backgroundFit: 'cover', backgroundPosition: 'center', customCSS: '',
      navHidden: ['calls', 'grok', 'premium'], postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'],
    },
    root, style, preStyle, customStyle, wallpaper, launcherHost,
    [['calls', 'Calls', ['/i/calls']], ['grok', 'Grok', ['/i/grok', '/i/ai']], ['premium', 'Premium', ['/i/premium']]],
    () => {}, () => '', '', null, null, () => {}
  );
  // Check balanced parens/brackets across every selector block in style & preStyle
  for (const css of [res.style.textContent, res.preStyle.textContent]) {
    let paren = 0, bracket = 0, brace = 0;
    for (const ch of css) {
      if (ch === '(') paren++; else if (ch === ')') paren--;
      else if (ch === '[') bracket++; else if (ch === ']') bracket--;
      else if (ch === '{') brace++; else if (ch === '}') brace--;
      assert.ok(paren >= 0 && bracket >= 0 && brace >= 0, 'CSS delimiters must never underflow');
    }
    assert.equal(paren, 0, 'balanced parentheses in generated CSS');
    assert.equal(bracket, 0, 'balanced brackets in generated CSS');
    assert.equal(brace, 0, 'balanced braces in generated CSS');
  }
  assert.ok(res.preStyle.textContent.includes('a[href="/i/grok"]'), 'preStyle hides navHidden items before JS marks them');
  assert.ok(res.preStyle.textContent.includes('main + aside'), 'preStyle covers XDS sidebar hiding');
  assert.ok(!res.style.textContent.includes(':is([aria-label*="Grok" i],html['), 'splitSelectors does not corrupt commas inside :is()/:has()');
  assert.ok(res.style.textContent.includes('[data-xm-hide-act-bookmark] [data-xm-spread-actions] [data-xm-action-kind="bookmark"]{display:none!important}'), 'styles.js hides any post action kind listed in postActionHidden');
  assert.ok(res.style.textContent.includes('order:var(--xm-act-fallback,990)!important'), 'styles.js uses neighbor-anchored --xm-act-fallback instead of hardcoding order:99');
  assert.ok(res.style.textContent.includes('order:calc(var(--xm-act-repost,1) * 10)!important'), 'styles.js scales action order slots by 10 to leave room for neighbor-anchored fallbacks');
  assert.ok(res.style.textContent.includes('[data-xm-grok-dock]:not([data-open])'), 'hideGrok hides collapsed Grok dock while allowing post-triggered open state');
  assert.ok(res.style.textContent.includes('[data-testid="GrokDrawer"]:not(:has(textarea,[role="textbox"]))'), 'hideGrok hides collapsed legacy Grok drawer while allowing post-triggered open state');
});

test('postActionHidden normalizes, syncs cleanly, and decouples post Grok button from hideGrok', () => {
  const sync = loadCoreAndSync();
  const normalized = sync.normalize({ postActionHidden: ['share', 'bookmark', 'share', 'bogus'] });
  assert.deepEqual([...normalized.postActionHidden], ['bookmark', 'share']);
  assert.equal(sync.applicableSyncValue('postActionHidden', ['share', 'bookmark']), true);
  assert.equal(sync.applicableSyncValue('postActionHidden', ['bookmark', 'bookmark']), false);
  assert.equal(sync.applicableSyncValue('postActionHidden', ['unknown']), false);
  assert.equal(sync.applicableSyncValue('postActionHidden', []), true);
});
