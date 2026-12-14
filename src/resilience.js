  // Resilience helpers: feature error isolation, stable anchor fallback chains, and fail-open health checks.
  const reportedFeatureErrors = new Set();
  function reportFeatureError(feature, error) {
    if (reportedFeatureErrors.has(feature)) return false;
    reportedFeatureErrors.add(feature);
    try { console.error(`[X-Minimal] ${feature} failed:`, error); } catch {}
    return true;
  }
  function guard(feature, fn, fallback) {
    try { return fn(); }
    catch (error) { reportFeatureError(feature, error); return fallback; }
  }
  function resetFeatureErrors() { reportedFeatureErrors.clear(); }

  function safeQuery(rootNode, selector) {
    if (!rootNode?.querySelector) return null;
    try { return rootNode.querySelector(selector); }
    catch { return null; }
  }
  function safeQueryAll(rootNode, selector) {
    if (!rootNode?.querySelectorAll) return [];
    try { return rootNode.querySelectorAll(selector); }
    catch { return []; }
  }
  function findAnchor(rootNode, selectors, accept = Boolean) {
    for (const selector of selectors) {
      if (typeof selector === 'function') {
        const hit = selector(rootNode);
        if (hit && accept(hit)) return hit;
        continue;
      }
      const hit = safeQuery(rootNode, selector);
      if (hit && accept(hit)) return hit;
    }
    return null;
  }

  function looksLikePrimaryColumn(element, doc) {
    if (!element) return false;
    if (element.hasAttribute?.('data-testid') && element.getAttribute('data-testid') === 'primaryColumn') return true;
    // Legacy <main> wraps both the timeline column and sidebarColumn; never treat that two-column wrapper as primary.
    const sidebar = safeQuery(element, '[data-testid="sidebarColumn"]');
    if (sidebar && sidebar !== element) return false;
    if (element.tagName === 'MAIN') {
      // New XDS layout places <aside> next to <main>; avoid matching a legacy <main> whose column testids disappeared.
      if (element.parentElement?.querySelector?.(':scope > aside')) return true;
      if (safeQuery(element, 'aside[role="complementary"], [data-testid="SearchBox_Search_Input"]')) return false;
    }
    return Boolean(
      safeQuery(element, 'article, [data-testid="cellInnerDiv"], [id^="urt:"], [role="tablist"], [data-page-header], section[role="region"], [data-testid="tweetTextarea_0"], textarea[aria-multiline="true"]')
      || element.tagName === 'MAIN' && !safeQuery(doc, '[data-testid="sidebarColumn"]')
    );
  }

  function findPrimaryAnchor(doc, excluded) {
    if (excluded || !doc) return null;
    return findAnchor(doc, [
      '[data-testid="primaryColumn"]',
      // If X renames primaryColumn in the legacy two-column layout, recover the sibling column next to sidebarColumn.
      d => {
        const sidebar = safeQuery(d, '[data-testid="sidebarColumn"]');
        const row = sidebar?.parentElement;
        if (!row?.children) return null;
        for (const child of row.children) {
          if (child !== sidebar && safeQuery(child, 'article, [data-testid="cellInnerDiv"], [role="tablist"], section[role="region"], [data-testid="tweetTextarea_0"]')) return child;
        }
        return null;
      },
      'main',
    ], el => looksLikePrimaryColumn(el, doc));
  }

  function findNavAnchor(doc, ignoreRoot) {
    if (!doc) return null;
    const valid = el => el && el !== ignoreRoot && !el.closest?.('article, [role="dialog"]') && (!ignoreRoot || !ignoreRoot.contains?.(el));
    return findAnchor(doc, [
      'nav[aria-label="Primary"]',
      'header[role="banner"] nav[role="navigation"]',
      d => {
        for (const nav of safeQueryAll(d, 'nav, [role="navigation"]')) {
          if (valid(nav) && (safeQuery(nav, 'a[href="/home"], [data-testid="AppTabBar_Home_Link"]'))) return nav;
        }
        return null;
      },
    ], valid);
  }

  function findSidebarAnchor(doc, primary) {
    if (!doc) return null;
    const valid = el => el && el !== primary && (!primary || (!primary.contains?.(el) && !el.contains?.(primary)));
    return findAnchor(doc, [
      '[data-testid="sidebarColumn"]',
      'main + aside',
      () => primary?.parentElement?.querySelector?.(':scope > aside') || null,
      () => {
        const row = primary?.parentElement;
        if (!row?.children) return null;
        for (const child of row.children) {
          if (valid(child) && safeQuery(child, 'form[role="search"], [data-testid="SearchBox_Search_Input"], aside[role="complementary"]')) return child;
        }
        return null;
      },
    ], valid);
  }

  const FAIL_OPEN_PASSES = 3;
  function createHealthState() {
    return { missingPrimaryPasses: 0, failOpen: false, lastRoute: '' };
  }
  function evaluateLayoutHealth(state, { enabled, excluded, route = '', anchors = {} }) {
    const found = [];
    for (const key of ['primary', 'nav', 'sidebar', 'article', 'action-bar']) {
      if (anchors[key]) found.push(key);
    }
    if (!enabled) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      state.lastRoute = route;
      return { status: 'off', failOpen: false, missingPrimaryPasses: 0, found, attribute: 'off' };
    }
    if (route !== state.lastRoute) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      state.lastRoute = route;
    }
    if (excluded) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      return { status: 'excluded', failOpen: false, missingPrimaryPasses: 0, found, attribute: `excluded:${found.join(',') || 'none'}` };
    }
    if (anchors.primary) {
      state.missingPrimaryPasses = 0;
      state.failOpen = false;
      const status = anchors.nav ? 'ok' : 'degraded';
      return { status, failOpen: false, missingPrimaryPasses: 0, found, attribute: `${status}:${found.join(',')}` };
    }
    state.missingPrimaryPasses++;
    state.failOpen = state.missingPrimaryPasses >= FAIL_OPEN_PASSES;
    const status = state.failOpen ? 'fail-open' : 'degraded';
    return {
      status,
      failOpen: state.failOpen,
      missingPrimaryPasses: state.missingPrimaryPasses,
      found,
      attribute: `${status}:${found.join(',') || 'none'}`,
    };
  }
