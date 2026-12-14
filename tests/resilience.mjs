import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

function loadResilience(consoleMock = { error() {} }) {
  const scope = { console: consoleMock };
  runInNewContext(readFileSync(new URL('../src/resilience.js', import.meta.url), 'utf8'), scope);
  return scope;
}

// Tiny mock DOM element supporting parent/children, attributes, querySelector/All, closest and contains.
function el(tag, attrs = {}, children = []) {
  const node = {
    tagName: tag.toUpperCase(),
    attrs: { ...attrs },
    children: [],
    parentElement: null,
    hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); },
    getAttribute(name) { return this.hasAttribute(name) ? String(this.attrs[name]) : null; },
    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) if (cur === this) return true;
      return false;
    },
    matches(selector) {
      return selector.split(',').map(s => s.trim()).some(part => matchSingle(this, part));
    },
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(selector)) return cur;
      return null;
    },
    querySelectorAll(selector) {
      const out = [];
      const parts = selector.split(',').map(s => s.trim());
      const walk = (n, isDirect) => {
        for (const child of n.children) {
          if (parts.some(p => p.startsWith(':scope > ') ? (isDirect && matchSingle(child, p.slice(9).trim())) : matchDescendant(child, p, this))) {
            out.push(child);
          }
          walk(child, false);
        }
      };
      walk(this, true);
      return out;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
  };
  for (const child of children) {
    child.parentElement = node;
    node.children.push(child);
  }
  return node;
}

function matchSimple(node, sel) {
  let rest = sel.trim();
  if (!rest) return false;
  const tagMatch = rest.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch) {
    if (node.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const attrRe = /\[([a-zA-Z0-9_-]+)(?:([\^$*]?)=["']?([^"'\]]*)["']?)?\]/g;
  let m, consumed = 0;
  while ((m = attrRe.exec(rest))) {
    consumed += m[0].length;
    const [, name, op, val] = m;
    if (!node.hasAttribute(name)) return false;
    if (op !== undefined) {
      const actual = node.getAttribute(name);
      if (op === '' && actual !== val) return false;
      if (op === '^' && !actual.startsWith(val)) return false;
      if (op === '$' && !actual.endsWith(val)) return false;
      if (op === '*' && !actual.includes(val)) return false;
    }
  }
  return consumed === rest.length;
}

function matchSingle(node, sel) {
  if (sel.includes(' + ')) {
    const [prevSel, curSel] = sel.split(' + ');
    if (!matchSimple(node, curSel)) return false;
    const sibs = node.parentElement?.children || [];
    const idx = sibs.indexOf(node);
    return idx > 0 && matchSimple(sibs[idx - 1], prevSel);
  }
  if (sel.includes(' ')) {
    const parts = sel.split(/\s+/);
    if (!matchSimple(node, parts[parts.length - 1])) return false;
    let cur = node.parentElement;
    for (let i = parts.length - 2; i >= 0; i--) {
      while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
      if (!cur) return false;
      cur = cur.parentElement;
    }
    return true;
  }
  return matchSimple(node, sel);
}

function matchDescendant(node, sel, root) {
  if (!matchSingle(node, sel)) return false;
  return root.contains(node);
}

test('guard isolates throwing features and reports each feature error once', () => {
  const logged = [];
  const scope = loadResilience({ error: (...args) => logged.push(args) });

  let ranAfter = false;
  const r1 = scope.guard('brokenFeature', () => { throw new Error('boom 1'); }, 'fallback');
  const r2 = scope.guard('brokenFeature', () => { throw new Error('boom 2'); }, 'fallback');
  const r3 = scope.guard('healthyFeature', () => { ranAfter = true; return 42; }, 0);
  const r4 = scope.guard('otherBroken', () => { throw new Error('other'); }, null);

  assert.equal(r1, 'fallback');
  assert.equal(r2, 'fallback');
  assert.equal(r3, 42);
  assert.equal(ranAfter, true);
  assert.equal(r4, null);
  assert.equal(logged.length, 2);
  assert.match(logged[0][0], /brokenFeature/);
  assert.match(logged[1][0], /otherBroken/);
});

test('findPrimaryAnchor handles legacy, renamed-testid fallback, new XDS, and fail-open', () => {
  const scope = loadResilience();

  // 1. Standard legacy layout
  const legacyPrimary = el('div', { 'data-testid': 'primaryColumn' }, [el('article')]);
  const legacySidebar = el('div', { 'data-testid': 'sidebarColumn' }, [el('form', { role: 'search' })]);
  const legacyDoc = el('div', {}, [el('main', {}, [el('div', {}, [legacyPrimary, legacySidebar])])]);
  assert.equal(scope.findPrimaryAnchor(legacyDoc, false), legacyPrimary);
  assert.equal(scope.findPrimaryAnchor(legacyDoc, true), null);

  // 2. Legacy layout with data-testid="primaryColumn" stripped: recovers sibling column, NOT <main>
  const renamedPrimary = el('div', {}, [el('article')]);
  const renamedSidebar = el('div', { 'data-testid': 'sidebarColumn' }, [el('form', { role: 'search' })]);
  const renamedDoc = el('div', {}, [el('main', {}, [el('div', {}, [renamedPrimary, renamedSidebar])])]);
  assert.equal(scope.findPrimaryAnchor(renamedDoc, false), renamedPrimary);

  // 3. Legacy layout with both column testids stripped and complementary sidebar still inside <main>: fails open
  const brokenMain = el('main', {}, [
    el('div', {}, [el('article')]),
    el('aside', { role: 'complementary' }),
  ]);
  const brokenDoc = el('div', {}, [brokenMain]);
  assert.equal(scope.findPrimaryAnchor(brokenDoc, false), null);

  // 4. New XDS layout: <main> with sibling <aside>
  const xdsMain = el('main', {}, [el('article')]);
  const xdsAside = el('aside', {}, [el('form', { role: 'search' })]);
  const xdsDoc = el('div', {}, [el('div', {}, [xdsMain, xdsAside])]);
  assert.equal(scope.findPrimaryAnchor(xdsDoc, false), xdsMain);
  assert.equal(scope.findSidebarAnchor(xdsDoc, xdsMain), xdsAside);
});

test('findNavAnchor and findSidebarAnchor follow fallback chains and ignore invalid targets', () => {
  const scope = loadResilience();

  // Nav inside article or dialog is ignored; fallback finds role="navigation" containing /home link
  const host = el('div', { id: 'xm-settings' }, [el('nav', { 'aria-label': 'Primary' })]);
  const articleNav = el('article', {}, [el('nav', { 'aria-label': 'Primary' })]);
  const realNav = el('div', { role: 'navigation' }, [el('a', { href: '/home' })]);
  const doc = el('div', {}, [host, articleNav, realNav]);
  assert.equal(scope.findNavAnchor(doc, host), realNav);

  // findAnchor safely skips selectors that throw SyntaxError
  const throwingDoc = {
    querySelector(sel) {
      if (sel === '::bad') throw new SyntaxError('invalid');
      return sel === 'main' ? { ok: true } : null;
    },
  };
  assert.deepEqual(scope.findAnchor(throwingDoc, ['::bad', 'main']), { ok: true });
});

test('evaluateLayoutHealth tracks anchors and fails open after 3 consecutive missing-primary passes', () => {
  const scope = loadResilience();
  const state = scope.createHealthState();

  const ok = scope.evaluateLayoutHealth(state, {
    enabled: true, excluded: false, route: '/home',
    anchors: { primary: true, nav: true, sidebar: true, article: true, 'action-bar': true },
  });
  assert.equal(ok.status, 'ok');
  assert.equal(ok.failOpen, false);
  assert.equal(ok.attribute, 'ok:primary,nav,sidebar,article,action-bar');

  // Missing nav alone degrades health without triggering full fail-open
  const noNav = scope.evaluateLayoutHealth(state, {
    enabled: true, excluded: false, route: '/home',
    anchors: { primary: true, nav: false, sidebar: true, article: true, 'action-bar': false },
  });
  assert.equal(noNav.status, 'degraded');
  assert.equal(noNav.failOpen, false);
  assert.equal(noNav.attribute, 'degraded:primary,sidebar,article');

  // Missing primary for 3 passes transitions degraded -> degraded -> fail-open
  const m1 = scope.evaluateLayoutHealth(state, { enabled: true, excluded: false, route: '/home', anchors: { primary: false, nav: true } });
  const m2 = scope.evaluateLayoutHealth(state, { enabled: true, excluded: false, route: '/home', anchors: { primary: false, nav: true } });
  const m3 = scope.evaluateLayoutHealth(state, { enabled: true, excluded: false, route: '/home', anchors: { primary: false, nav: true } });
  assert.equal(m1.failOpen, false);
  assert.equal(m2.failOpen, false);
  assert.equal(m3.failOpen, true);
  assert.equal(m3.status, 'fail-open');
  assert.equal(m3.attribute, 'fail-open:nav');

  // Route change resets the counter so SPA loading does not stay stuck in fail-open
  const nextRoute = scope.evaluateLayoutHealth(state, { enabled: true, excluded: false, route: '/explore', anchors: { primary: false, nav: true } });
  assert.equal(nextRoute.failOpen, false);
  assert.equal(nextRoute.missingPrimaryPasses, 1);

  // Excluded routes never fail open
  const excl = scope.evaluateLayoutHealth(state, { enabled: true, excluded: true, route: '/settings', anchors: { primary: false, nav: true } });
  assert.equal(excl.status, 'excluded');
  assert.equal(excl.failOpen, false);
  assert.equal(excl.attribute, 'excluded:nav');

  // Disabled reports off
  const off = scope.evaluateLayoutHealth(state, { enabled: false, excluded: false, route: '/home', anchors: {} });
  assert.equal(off.status, 'off');
  assert.equal(off.attribute, 'off');
});
