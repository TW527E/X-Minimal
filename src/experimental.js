  // Experimental x.com page optimizations: off by default, isolated via guard(), reversible without reload.
  const deferredMediaSaved = new WeakMap();
  const deferredMediaNodes = new Set();
  const failedExperimental = new Set();

  function runExperimental(key, fn, undo) {
    if (failedExperimental.has(key)) return undefined;
    return guard(`exp:${key}`, () => {
      try { return fn(); }
      catch (error) {
        failedExperimental.add(key);
        if (undo) { try { undo(); } catch {} }
        throw error;
      }
    });
  }

  function resetExperimentalFailures() {
    failedExperimental.clear();
  }

  function isOffscreenRect(rect, viewportHeight, margin = 200) {
    if (!rect) return false;
    if (rect.top > viewportHeight + margin) return true;
    return rect.height > 0 && rect.bottom < -margin;
  }

  function shouldDeferImage(img, rect, viewportHeight) {
    if (!img || img.closest?.('[role="dialog"], #layers')) return null;
    const offscreen = !img.complete && isOffscreenRect(rect, viewportHeight);
    return { asyncDecode: true, lazy: offscreen };
  }

  function shouldDeferVideo(video, rect, viewportHeight) {
    if (!video || video.closest?.('[role="dialog"], #layers')) return false;
    return Boolean(video.paused && video.readyState === 0 && isOffscreenRect(rect, viewportHeight));
  }

  function deferImageElement(img, plan) {
    if (!plan) return false;
    let saved = deferredMediaSaved.get(img);
    if (!saved) {
      saved = {
        tag: 'IMG',
        hadDecoding: img.hasAttribute('decoding'),
        decoding: img.getAttribute('decoding'),
        hadLoading: img.hasAttribute('loading'),
        loading: img.getAttribute('loading'),
        hadPriority: img.hasAttribute('fetchpriority'),
        priority: img.getAttribute('fetchpriority'),
      };
      deferredMediaSaved.set(img, saved);
    }
    if (plan.asyncDecode && img.getAttribute('decoding') !== 'async') img.setAttribute('decoding', 'async');
    if (plan.lazy) {
      if (img.getAttribute('loading') !== 'lazy') img.setAttribute('loading', 'lazy');
      if (img.getAttribute('fetchpriority') !== 'low') img.setAttribute('fetchpriority', 'low');
    }
    deferredMediaNodes.add(img);
    return true;
  }

  function deferVideoElement(video) {
    let saved = deferredMediaSaved.get(video);
    if (!saved) {
      saved = {
        tag: 'VIDEO',
        hadPreload: video.hasAttribute('preload'),
        preload: video.getAttribute('preload'),
      };
      deferredMediaSaved.set(video, saved);
    }
    if (video.getAttribute('preload') !== 'none') video.setAttribute('preload', 'none');
    deferredMediaNodes.add(video);
    return true;
  }

  function restoreMediaElement(node) {
    const saved = deferredMediaSaved.get(node);
    if (!saved) return false;
    if (saved.tag === 'IMG') {
      if (saved.hadDecoding) node.setAttribute('decoding', saved.decoding);
      else node.removeAttribute('decoding');
      if (saved.hadLoading) node.setAttribute('loading', saved.loading);
      else node.removeAttribute('loading');
      if (saved.hadPriority) node.setAttribute('fetchpriority', saved.priority);
      else node.removeAttribute('fetchpriority');
    } else if (saved.tag === 'VIDEO') {
      if (saved.hadPreload) node.setAttribute('preload', saved.preload);
      else node.removeAttribute('preload');
    }
    deferredMediaSaved.delete(node);
    deferredMediaNodes.delete(node);
    return true;
  }

  function restoreAllDeferredMedia() {
    if (!deferredMediaNodes.size) return;
    for (const node of [...deferredMediaNodes]) restoreMediaElement(node);
  }

  function updateExperimentalMedia(scope = document) {
    if (!settings.enabled || !settings.expDeferMedia) {
      guard('exp:expDeferMedia:restore', () => restoreAllDeferredMedia());
      return;
    }
    runExperimental('expDeferMedia', () => {
      const roots = scope === document
        ? [markedPrimary, markedSidebar].filter(el => el?.isConnected)
        : [scope];
      if (!roots.length) return;
      const vh = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 900;
      const imgPlans = [];
      const videosToDefer = [];
      // Batch all geometry reads before mutating attributes.
      for (const rootEl of roots) {
        for (const img of rootEl.querySelectorAll('img')) {
          if (deferredMediaNodes.has(img)) continue;
          const rect = !img.complete ? img.getBoundingClientRect() : null;
          const plan = shouldDeferImage(img, rect, vh);
          if (plan) imgPlans.push([img, plan]);
        }
        for (const video of rootEl.querySelectorAll('video')) {
          if (deferredMediaNodes.has(video) || !video.paused || video.readyState > 0) continue;
          if (shouldDeferVideo(video, video.getBoundingClientRect(), vh)) videosToDefer.push(video);
        }
      }
      for (const [img, plan] of imgPlans) deferImageElement(img, plan);
      for (const video of videosToDefer) deferVideoElement(video);
    }, restoreAllDeferredMedia);
  }
