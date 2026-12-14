  // Loudness balancing built from the browser's own audio nodes. Nothing runs on the audio path in script:
  // no worklet (X's content policy can refuse one) and no ScriptProcessor (it crackles whenever the page is busy).
  // Each video plays through source → gain → limiter → speakers. A K-weighted copy of the source goes to an
  // analyser that is read ten times a second to estimate loudness and steer the gain towards one level.
  // The element's own volume is applied before the source (checked in Chromium: volume 0.5 halves the level),
  // so loudness is measured as if at full volume and the player's volume still works as usual on top.
  function createAudioBalance(getEnabled, onState = () => {}) {
    const TARGET = -16;            // LUFS-like level every video is steered to
    const MAX_BOOST = 12;          // dB, quiet videos are raised at most this much
    const MAX_CUT = -15;           // dB, loud videos are lowered at most this much
    const SILENCE = -60;           // blocks below this are silence and are not measured
    const RELATIVE_GATE = 15;      // blocks this far under the running level are pauses, not program
    const LIMIT = -1.5;            // dBFS ceiling of the limiter
    const RATIO = 20;
    // DynamicsCompressorNode adds a fixed make-up gain (Web Audio spec); take it back out of our gain.
    const MAKEUP = -0.6 * (LIMIT + (0 - LIMIT) / RATIO);
    // The analyser holds ~85 ms of audio, so right after the player volume changes it still contains the old
    // level while the correction below uses the new one. Hold the measurement (and so the gain) until it settles.
    const VOLUME_SETTLE_MS = 400;
    const events = ['loadeddata', 'play', 'playing', 'pause', 'volumechange', 'emptied'];
    const byVideo = new WeakMap();
    const entries = new Set();
    let context = null, backend = 'idle', initError = '', lastState = '', disposed = false, timer = 0, buffer = null;

    const db = power => 10 * Math.log10(power);
    const amplitude = decibels => 10 ** (decibels / 20);

    function report() {
      const attached = [...entries];
      const enabled = Boolean(getEnabled()) && !disposed;
      const state = {
        backend,
        enabled,
        active: attached.filter(entry => entry.routed && !entry.error && enabled).length,
        attached: attached.length,
        pending: 0,
        waitingGesture: enabled && Boolean(context) && context.state !== 'running' && context.state !== 'closed' && attached.some(eligible),
        unsafe: attached.filter(entry => entry.video.readyState >= 2 && !safeMedia(entry.video)).length,
        error: initError || attached.find(entry => entry.error)?.error || ''
      };
      const key = JSON.stringify(state);
      if (key !== lastState) { lastState = key; onState(state); }
    }

    // A cross-origin source without CORS plays as silence once routed through Web Audio, so it is left alone.
    function safeMedia(video) {
      if (!video.currentSrc || video.readyState < 2) return false;
      try {
        const url = new URL(video.currentSrc, location.href);
        return url.protocol === 'data:' || url.origin === location.origin || Boolean(video.crossOrigin);
      } catch { return false; }
    }

    function eligible(entry) {
      const video = entry.video;
      return video.isConnected && safeMedia(video) && (entry.source || (!video.paused && !video.muted && video.volume > 0));
    }

    function ensureContext() {
      if (context || backend === 'unsupported') return context;
      const Context = window.AudioContext || window.webkitAudioContext;
      try {
        if (!Context) throw new Error('瀏覽器不支援網頁音訊處理');
        context = new Context();
        if (!context.createDynamicsCompressor || !context.createAnalyser) throw new Error('瀏覽器沒有可用的音量處理節點');
      } catch (error) {
        backend = 'unsupported';
        initError = error.message || '目前無法啟用音量平衡';
        context?.close().catch(() => {});
        context = null;
        report();
        return null;
      }
      backend = 'native';
      context.addEventListener('statechange', () => { report(); if (!disposed && context.state === 'running') update(); });
      return context;
    }

    function resetLevel(entry) {
      entry.energy = null;
      entry.blocks = 0;
      entry.applied = 0;
      if (entry.gain) {
        entry.gain.gain.cancelScheduledValues(context.currentTime);
        entry.gain.gain.setValueAtTime(amplitude(-MAKEUP), context.currentTime);
      }
    }

    function build(entry) {
      const source = context.createMediaElementSource(entry.video);
      const gain = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = LIMIT;
      limiter.knee.value = 0;
      limiter.ratio.value = RATIO;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.15;
      // K-weighting (ITU-R BS.1770): a high-pass for the rumble and a +4 dB shelf for presence.
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass'; highpass.frequency.value = 60; highpass.Q.value = 0.5;
      const shelf = context.createBiquadFilter();
      shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4;
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      source.connect(highpass); highpass.connect(shelf); shelf.connect(analyser);
      gain.connect(limiter);
      Object.assign(entry, { source, gain, limiter, analyser });
      resetLevel(entry);
    }

    // Balanced: source → gain → limiter → speakers. Off: source → speakers, exactly the original sound.
    function route(entry, balanced) {
      if (!entry.source || entry.routed === balanced && entry.connected) return;
      try { entry.source.disconnect(entry.gain); } catch { /* not connected */ }
      try { entry.source.disconnect(context.destination); } catch { /* not connected */ }
      try { entry.limiter.disconnect(); } catch { /* not connected */ }
      if (balanced) {
        resetLevel(entry);
        entry.source.connect(entry.gain);
        entry.limiter.connect(context.destination);
      } else entry.source.connect(context.destination);
      entry.routed = balanced;
      entry.connected = true;
      schedulePoll();
    }

    function measure(entry) {
      const video = entry.video;
      if (!entry.routed || video.paused || video.muted || video.volume <= 0 || video.seeking) return;
      if (performance.now() - entry.volumeAt < VOLUME_SETTLE_MS) return;
      if (!buffer || buffer.length !== entry.analyser.fftSize) buffer = new Float32Array(entry.analyser.fftSize);
      entry.analyser.getFloatTimeDomainData(buffer);
      let power = 0;
      for (let i = 0; i < buffer.length; i++) power += buffer[i] * buffer[i];
      power /= buffer.length;
      if (!(power > 0)) return;
      // As if the player were at full volume: the user's volume is applied on top of the balanced level.
      const level = -0.691 + db(power) - 20 * Math.log10(video.volume);
      if (level < SILENCE) return;
      if (entry.energy !== null && level < db(entry.energy) - RELATIVE_GATE) return;
      // About 2 s to settle on a new video, then a slow 3 s average so speech and music do not pump.
      const weight = entry.blocks < 20 ? 0.25 : 0.035;
      const blockEnergy = 10 ** (level / 10);
      entry.energy = entry.energy === null ? blockEnergy : entry.energy + (blockEnergy - entry.energy) * weight;
      entry.blocks++;
      if (entry.blocks < 2) return;
      const wanted = Math.max(MAX_CUT, Math.min(MAX_BOOST, TARGET - db(entry.energy)));
      if (Math.abs(wanted - entry.applied) < 0.25) return;
      // Turning down is quicker than turning up, so a loud start does not blast and quiet parts do not swell.
      const timeConstant = wanted < entry.applied ? 0.15 : 1.2;
      entry.gain.gain.cancelScheduledValues(context.currentTime);
      entry.gain.gain.setTargetAtTime(amplitude(wanted - MAKEUP), context.currentTime, timeConstant);
      entry.applied = wanted;
    }

    function schedulePoll() {
      const needed = !disposed && [...entries].some(entry => entry.routed && !entry.video.paused);
      if (needed && !timer) timer = setInterval(() => {
        if (document.hidden) return;
        for (const entry of entries) {
          try { measure(entry); } catch { /* one video must not stop the others */ }
        }
        if (![...entries].some(entry => entry.routed && !entry.video.paused)) { clearInterval(timer); timer = 0; }
      }, 100);
      else if (!needed && timer) { clearInterval(timer); timer = 0; }
    }

    function sync(entry, event) {
      if (disposed) return;
      if (event?.type === 'emptied' && entry.routed) resetLevel(entry);
      if (event?.type === 'volumechange') entry.volumeAt = performance.now();
      const enabled = Boolean(getEnabled());
      if (!entry.source) {
        // Routing before the context runs would silence the video, so wait for a user gesture to start it.
        if (!enabled || entry.error || !eligible(entry) || !ensureContext() || context.state !== 'running') { report(); return; }
        try { build(entry); }
        catch (error) {
          entry.error = error.name === 'InvalidStateError' ? '影片已有其他音效處理，保留原音' : '目前無法處理這段影片，保留原音';
          report();
          return;
        }
      }
      if (context.state === 'suspended' && !entry.video.paused) context.resume().catch(() => {});
      route(entry, enabled && !entry.error);
      schedulePoll();
      report();
    }

    function attach(video) {
      if (disposed || !(video instanceof HTMLMediaElement)) return;
      let entry = byVideo.get(video);
      if (!entry) {
        entry = { video, source: null, gain: null, limiter: null, analyser: null, routed: false, connected: false, error: '', energy: null, blocks: 0, applied: 0, volumeAt: -Infinity, listening: false };
        entry.sync = event => sync(entry, event);
        byVideo.set(video, entry);
      }
      if (!entry.listening) {
        events.forEach(name => video.addEventListener(name, entry.sync));
        entry.listening = true;
      }
      entries.add(entry);
      sync(entry);
    }

    function update() {
      if (disposed) return;
      for (const entry of entries) {
        if (!entry.video.isConnected) {
          events.forEach(name => entry.video.removeEventListener(name, entry.sync));
          entry.listening = false;
          // A routed element keeps its direct path in case X moves it back into the page.
          if (entry.source) route(entry, false);
          entries.delete(entry);
        } else sync(entry);
      }
      schedulePoll();
      report();
    }

    // Called from a user gesture: the only moment a browser lets an AudioContext start.
    function resume() {
      if (disposed || !getEnabled() || ![...entries].some(eligible)) return;
      if (!ensureContext()) return;
      if (context.state !== 'running') context.resume().then(update).catch(() => {});
      else update();
    }

    function dispose() {
      disposed = true;
      if (timer) { clearInterval(timer); timer = 0; }
      for (const entry of entries) {
        events.forEach(name => entry.video.removeEventListener(name, entry.sync));
        if (entry.source) { entry.connected = false; route(entry, false); }
      }
      entries.clear();
      report();
    }

    return { attach, update, resume, dispose };
  }
