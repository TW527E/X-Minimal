  // Liquid Glass and the magnetic cursor come from @tw527e/liquid-glass (MIT, Copyright (c) 2026 TW527E), inlined before this script's body.
  /*
   * MIT License
   *
   * Copyright (c) 2026 X Minimal contributors
   * Copyright (c) 2026 TW527E
   * Copyright (c) 2026 Shohei Ohtaki
   * Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc
   *
   * Permission is hereby granted, free of charge, to any person obtaining a copy
   * of this software and associated documentation files (the "Software"), to deal
   * in the Software without restriction, including without limitation the rights
   * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   * copies of the Software, and to permit persons to whom the Software is
   * furnished to do so, subject to the following conditions:
   *
   * The above copyright notice and this permission notice shall be included in all
   * copies or substantial portions of the Software.
   *
   * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   * SOFTWARE.
   */
  // Deterministic component-to-cursor mapping for X and X-Minimal's own shadow-DOM studios.
  // Explicitly annotated elements ([data-lg-cursor]) are honored verbatim; X's own DOM is
  // filtered cleanly so photos, cards, text fields, range sliders and large wrappers never false-snap.
  function createMagneticCursor(getEnabled, getHideNative) {
    const TEXT_EDITABLE = 'input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="password"],[type="tel"],[type="number"],:not([type])):not(:disabled),textarea:not(:disabled),[contenteditable=""],[contenteditable="true"]';
    const NATIVE_ONLY = 'select,input[type="range"],input[type="color"],iframe,object,embed,[data-lg-cursor="native"]';
    const SELECTOR = [
      '[data-lg-cursor]:not([data-lg-cursor="off"]):not([data-lg-cursor="native"])',
      'a[href]',
      'button',
      '[role="button"]',
      '[role="link"]',
      '[role="slider"]',
      '[role="menuitem"]',
      '[role="menuitemcheckbox"]',
      '[role="menuitemradio"]',
      '[role="option"]',
      '[role="tab"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="switch"]',
      'summary',
      'label:has(input:is([type="checkbox"],[type="radio"]))',
    ].join(',');
    const IGNORE = '[data-lg-cursor="off"],:disabled,[aria-disabled="true"],[data-disabled]';
    const VIDEO = '[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]';
    const SLIDER = '[role="slider"]';
    const NON_SNAP_CARD = '[data-testid="quoteTweet"],[data-slot="embedded-tweet-frame"],[data-slot="xds-embedded-tweet-frame"],[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-testid="tweetPhoto"]';
    const AVATAR_LINK = '[data-testid^="UserAvatar"],[data-testid="Tweet-User-Avatar"]';

    let handle = null, chat = null, star = null, shot = null, shown = false, hidden = false, disposed = false;
    let navState = '', movingPanel = null, navFrame = 0, settleFrame = 0;
    let pointerX = -100, pointerY = -100, pointerActive = false, pointerButtons = 0, lastPointerId = 1, pendingReset = false;
    const movingProperties = new Set();
    const navEvents = ['transitionrun', 'transitionend', 'transitioncancel'];

    function onTrackPointer(event) {
      if (event.pointerType !== 'mouse') { pointerActive = false; pointerButtons = 0; return; }
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerButtons = event.buttons || 0;
      if (event.pointerId) lastPointerId = event.pointerId;
      pointerActive = true;
      if (pendingReset && pointerButtons === 0 && (event.type === 'pointerup' || event.type === 'pointercancel')) {
        pendingReset = false;
        resetStaleTarget();
      }
    }

    function onTrackLeave() {
      pointerActive = false;
      pointerButtons = 0;
    }

    function stopTracking() {
      cancelAnimationFrame(navFrame);
      navFrame = 0;
      movingPanel = null;
      movingProperties.clear();
    }

    function resetStaleTarget() {
      if (!handle?.enabled) return;
      if (pointerButtons !== 0) { pendingReset = true; return; }
      pendingReset = false;
      const hit = pointerActive ? document.elementFromPoint(pointerX, pointerY) : null;
      // Avoid resetting an active non-nav target; re-sync its box via lg:shift instead.
      if (hit && hit.closest?.(SELECTOR) && !hit.closest?.('[data-xm-nav-panel]')) {
        window.dispatchEvent(new Event('lg:shift'));
        return;
      }
      // @tw527e/liquid-glass refresh() clears `hovered` without releasing `target`,
      // so moving onto empty space hits `null === null` and leaves the old snap stuck.
      handle.setEnabled(false);
      handle.setEnabled(true);
      if (pointerActive && hit) {
        window.dispatchEvent(new PointerEvent('pointermove', {
          pointerId: lastPointerId, clientX: pointerX, clientY: pointerY,
          pointerType: 'mouse', buttons: 0, isPrimary: true, bubbles: true,
        }));
      }
    }

    function settleNav(immediate = false, forceReset = false) {
      if (!handle?.enabled) return;
      cancelAnimationFrame(settleFrame);
      settleFrame = 0;
      const run = () => {
        settleFrame = 0;
        if (forceReset && document.querySelector('.lg-cursor.is-snapped')) resetStaleTarget();
        else handle?.refresh();
      };
      if (immediate) run();
      else settleFrame = requestAnimationFrame(run);
    }

    function trackPanel() {
      if (!handle?.enabled || !movingPanel?.isConnected || !movingPanel.hasAttribute('data-xm-nav-panel')) {
        stopTracking();
        settleNav();
        return;
      }
      // Invalidate the cached target rect without releasing the magnet on every frame.
      window.dispatchEvent(new Event('lg:shift'));
      navFrame = requestAnimationFrame(trackPanel);
    }

    function onNavTransition(event) {
      const { target, propertyName } = event;
      if (event.pseudoElement || (propertyName !== 'width' && propertyName !== 'translate')) return;
      if (event.type === 'transitionrun') {
        if (!handle?.enabled || !target.matches?.('[data-xm-nav-panel]')) return;
        if (target !== movingPanel) stopTracking();
        movingPanel = target;
        movingProperties.add(propertyName);
        if (!navFrame) navFrame = requestAnimationFrame(trackPanel);
      } else if (target === movingPanel && movingProperties.delete(propertyName) && !movingProperties.size) {
        stopTracking();
        settleNav(false, root.dataset.xmNavExpanded === 'false');
      }
    }

    function sliderRail(slider) {
      const box = slider.getBoundingClientRect(), parent = slider.parentElement?.getBoundingClientRect();
      if (box.width <= 64 && box.height <= 64 && parent && parent.width > 0 && parent.height > 0) {
        if (parent.height <= 12 && parent.width > box.width * 1.5) return { rect: parent, vertical: false };
        if (parent.width <= 12 && parent.height > box.height * 1.5) return { rect: parent, vertical: true };
      }
      const vertical = slider.getAttribute('aria-orientation') === 'vertical' || box.height > box.width;
      const rect = [...slider.children].map(e => e.getBoundingClientRect()).find(
        r => r.width > 0 && r.height > 0 && (vertical ? r.width <= 12 && r.height >= box.height * .7 : r.height <= 12 && r.width >= box.width * .7)
      ) || box;
      return { rect, vertical };
    }

    // Only used for compact X icon buttons (like/repost/reply/more/close) to align with X's inner hover circle.
    function roundIconLayer(target) {
      if (!(target instanceof Element)) return null;
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height || box.width > 64 || box.height > 64) return null;
      const isRound = element => {
        const r = element.getBoundingClientRect();
        if (r.width < 18 || r.height < 18 || r.width > 56 || r.height > 56) return false;
        if (Math.abs(r.width - r.height) > 6) return false;
        const corner = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
        return corner >= Math.min(r.width, r.height) / 2 - 1;
      };
      if (isRound(target)) return target;
      let checked = 0;
      for (const el of target.querySelectorAll('div,span')) {
        if (++checked > 10) break;
        if (isRound(el)) return el;
      }
      return null;
    }

    function resolve(el) {
      if (!(el instanceof Element)) return null;
      // Release stale magnetic snap while nav items are sliding; re-snap cleanly once settled.
      if (root.dataset.xmNavAnimating === 'true' && el.closest('[data-xm-nav-panel]')) return null;

      // Never steal focus from editable inputs/textareas or native sliders/selects.
      if (el.closest(TEXT_EDITABLE) || el.closest(NATIVE_ONLY)) return null;

      const hit = el.closest(SELECTOR);
      if (!hit || hit.closest(IGNORE)) return null;

      // Never snap a label that wraps a text field, range slider, or select.
      if (hit.tagName === 'LABEL' && hit.querySelector(`${TEXT_EDITABLE},${NATIVE_ONLY}`)) return null;

      // Explicitly mapped X-Minimal studio / star / launcher controls: trust exact element.
      if (hit.hasAttribute('data-lg-cursor')) return hit;

      // Skip whole posts or links containing an article.
      if (hit.matches('article') || hit.querySelector('article')) return null;

      // Video player: allow only bottom control bar buttons & custom ARIA sliders; never cover the video frame.
      const isSlider = hit.matches(SLIDER);
      const frame = el.closest(VIDEO);
      if (frame) {
        const r = hit.getBoundingClientRect(), box = frame.getBoundingClientRect();
        const edge = box.bottom - Math.min(84, box.height / 3);
        const isControl = hit.matches('button,[role="button"]') || isSlider;
        const rail = isSlider ? sliderRail(hit) : null;
        const inBottom = !!hit.closest('[class~="group/controls"],[data-testid="videoControls"],[data-testid="videoPlayerControls"]')
          || r.top >= edge
          || (rail?.vertical && rail.rect.bottom >= edge && rail.rect.top >= box.top);
        if (!isControl || !inBottom || (!isSlider && r.height > 64) || (r.width >= box.width * .85 && r.height >= box.height * .75)) return null;
      }
      if (isSlider) return { getBoundingClientRect: () => sliderRail(hit).rect };

      // Do not snap over tweet photos or large quote/link preview containers (independent controls inside them still snap).
      if (hit.matches(NON_SNAP_CARD)) return null;
      const hitPhoto = el.closest('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="videoComponent"]');
      if (hitPhoto && (hit === hitPhoto || hit.contains(hitPhoto))) return null;
      if (hit.matches('a[href]') && (/\/photo\/\d+(?:[/?#]|$)/.test(hit.getAttribute('href') || '') || hit.closest('[data-testid="tweetPhoto"]'))) return null;
      if (hit.matches('a[href],[role="link"]') && hit.querySelector('img,video') && !hit.closest(AVATAR_LINK)) {
        const r = hit.getBoundingClientRect();
        if (r.width > 120 && r.height > 80) return null;
      }

      // X left navigation items: snap onto the visible inner pill.
      const navPanel = hit.closest('[data-xm-nav-panel]');
      const inNav = !!hit.closest('[data-xm-nav]');
      const rawInner = inNav ? hit.querySelector(':scope > .outline-focus,:scope > div,:scope > span') : null;
      const rawRect = rawInner?.getBoundingClientRect();
      // Fall back to `hit` when the inner label/wrapper is hidden (zero-size) while collapsed.
      const navInner = inNav ? ((rawInner && rawRect && rawRect.width > 0 && rawRect.height > 0) ? rawInner : hit) : null;
      if (navPanel && root.dataset.xmNavCompact === 'true' && navPanel.getAttribute('data-xm-panel-open') === 'false') {
        const pr = navPanel.getBoundingClientRect();
        const ir = (navInner || hit).getBoundingClientRect();
        // Never snap onto stale expanded-width controls overflowing a collapsed rail.
        if (ir.width > pr.width + 2 || ir.right > pr.right + 4 || ir.left < pr.left - 4) return null;
      }
      if (navInner) {
        const nr = navInner.getBoundingClientRect();
        return nr.width > 0 && nr.height > 0 ? navInner : null;
      }

      // Post action bar & small icon buttons: snap onto X's inner hover circle when present.
      const box = hit.getBoundingClientRect();
      if (!box.width || !box.height) return null;
      // Avoid snapping giant unannotated containers / banners.
      if ((box.width > 520 && box.height > 92) || box.height > 140) return null;

      if (hit.matches('button,[role="button"]') && (hit.closest('[role="group"]') || (box.width <= 56 && box.height <= 56))) {
        return roundIconLayer(hit) || hit;
      }
      if (hit.closest(AVATAR_LINK) && box.width <= 80 && box.height <= 80) return hit;

      return hit;
    }

    function radius(target) {
      if (!(target instanceof Element)) return undefined;
      if (target.dataset.lgCursorRadius !== undefined) return Number(target.dataset.lgCursorRadius);
      if (target.closest(AVATAR_LINK)) return 999;
      if (target.matches('[role="tab"]')) return 12;
      if (target.matches('[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"]')) return 10;
      const box = target.getBoundingClientRect();
      if (box.width > 0 && box.height > 0 && box.width <= 56 && box.height <= 56 && Math.abs(box.width - box.height) <= 6) {
        const r = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
        if (r >= Math.min(box.width, box.height) / 2 - 1) return 999;
      }
      return undefined;
    }

    function variant(target) {
      if (!(target instanceof Element)) return undefined;
      if (target.closest('[data-xm-nav]') || target.id === 'launcher') return 'nav';
      if (target.matches(SLIDER)) return 'slider';
      return undefined;
    }

    function syncRoot(prev, next) {
      if (prev === next) return { root: prev, changed: false };
      if (prev) handle.removeRoot(prev);
      if (next) handle.addRoot(next);
      return { root: next, changed: true };
    }

    function update() {
      if (disposed) return;
      const on = !!getEnabled();
      if (!handle) {
        if (!on || typeof LiquidGlass === 'undefined') return;
        LiquidGlass.injectStyles(document, { components: false });
        hidden = !!getHideNative();
        handle = LiquidGlass.initCursor({
          hideNative: hidden,
          selector: SELECTOR,
          ignore: IGNORE,
          resolve,
          variant,
          radius,
          roots: [shadow, launcherShadow],
        });
        for (const type of navEvents) document.addEventListener(type, onNavTransition, true);
        window.addEventListener('pointermove', onTrackPointer, { passive: true, capture: true });
        window.addEventListener('pointerdown', onTrackPointer, { passive: true, capture: true });
        window.addEventListener('pointerup', onTrackPointer, { passive: true, capture: true });
        window.addEventListener('pointercancel', onTrackPointer, { passive: true, capture: true });
        window.addEventListener('blur', onTrackLeave);
        document.documentElement.addEventListener('pointerleave', onTrackLeave);
      }
      if (hidden !== !!getHideNative()) { hidden = !hidden; handle.setHideNative(hidden); }
      let changed = shown !== on;
      shown = on;
      handle.setEnabled(on);
      if (!handle.enabled) {
        if (navFrame) stopTracking();
        if (settleFrame) { cancelAnimationFrame(settleFrame); settleFrame = 0; }
      }
      // Pinning, mode changes, animation start and settle re-pick the hovered target without per-frame lg:shift churn.
      const { xmNavExpanded, xmNavCompact, xmNavAlignLeft, xmFloatingSidebars, xmNavAnimating } = root.dataset;
      const state = [xmNavExpanded, xmNavCompact, xmNavAlignLeft, xmFloatingSidebars, xmNavAnimating, root.style.getPropertyValue('--xm-nav-expand-w')].join('|');
      if (state !== navState && !changed) {
        const prev = navState.split('|');
        const prevExpanded = prev[0];
        const prevCompact = prev[1];
        const prevAlignLeft = prev[2];
        const wasAnimating = prev[4] === 'true';
        const collapsingNow = prevExpanded === 'true' && xmNavExpanded === 'false';
        const collapsedAfterAnim = wasAnimating && xmNavExpanded === 'false';
        const compactChanged = prevCompact !== '' && prevCompact !== xmNavCompact;
        const alignChanged = prevAlignLeft !== '' && prevAlignLeft !== xmNavAlignLeft;
        const needsReset = collapsingNow || collapsedAfterAnim || compactChanged || alignChanged;
        settleNav(needsReset, needsReset);
      }
      navState = state;
      const r1 = syncRoot(chat, chatRoot); chat = r1.root; changed ||= r1.changed;
      const r2 = syncRoot(star, starPrompt?.root?.() || null); star = r2.root; changed ||= r2.changed;
      const r3 = syncRoot(shot, postScreenshot?.studioRoot?.() || null); shot = r3.root; changed ||= r3.changed;
      if (changed) handle.refresh();
    }

    update();
    return { update, dispose() {
      disposed = true;
      for (const type of navEvents) document.removeEventListener(type, onNavTransition, true);
      window.removeEventListener('pointermove', onTrackPointer, { capture: true });
      window.removeEventListener('pointerdown', onTrackPointer, { capture: true });
      window.removeEventListener('pointerup', onTrackPointer, { capture: true });
      window.removeEventListener('pointercancel', onTrackPointer, { capture: true });
      window.removeEventListener('blur', onTrackLeave);
      document.documentElement.removeEventListener('pointerleave', onTrackLeave);
      stopTracking();
      cancelAnimationFrame(settleFrame);
      settleFrame = 0;
      handle?.destroy();
      handle = null;
    } };
  }
