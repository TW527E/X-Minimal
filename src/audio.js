  // Audio balancing adapted from TW527E/bilibili-youtube-volume (MIT, Copyright 2026 TW527E).
  function createAudioBalance(getEnabled, onState = () => {}) {
    class BalanceDSP {
      constructor() {
        this.power = 0;
        this.gain = 1;
        this.compression = 1;
        this.mix = 0;
      }
      process(input, output, volume, enabled, rate) {
        if (!input.length || !output.length) return;
        const frames = output[0].length;
        if (volume === 0) {
          output.forEach(channel => channel.fill(0));
          this.power = 0;
          this.gain = this.compression = 1;
          return;
        }
        const dt = frames / rate;
        let power = 0;
        for (const channel of input) for (const sample of channel) power += (sample / volume) ** 2;
        power /= frames * input.length;
        this.power += (power - this.power) * (1 - Math.exp(-dt / 0.3));
        const rms = Math.sqrt(this.power);
        const target = Math.sqrt(power) < 0.01 || rms < 0.01 ? 1 : Math.max(0.125, Math.min(4, 0.126 / rms));
        this.gain += (target - this.gain) * (1 - Math.exp(-dt / (target < this.gain ? 0.15 : 2)));
        const attack = 1 - Math.exp(-1 / rate / 0.003);
        const release = 1 - Math.exp(-1 / rate / 0.25);
        const fade = 1 - Math.exp(-1 / rate / 0.015);
        for (let i = 0; i < frames; i++) {
          let peak = 0;
          for (const channel of input) peak = Math.max(peak, Math.abs(channel[i] / volume * this.gain));
          const reduction = peak > 0.251 ? (0.251 / peak) ** 0.75 : 1;
          this.compression += (reduction - this.compression) *
            (reduction < this.compression ? attack : release);
          this.mix += ((enabled ? 1 : 0) - this.mix) * fade;
          if (!enabled && this.mix < 0.00001) this.mix = 0;
          for (let ch = 0; ch < output.length; ch++) {
            const original = input[Math.min(ch, input.length - 1)][i];
            const processed = Math.max(-0.49, Math.min(0.49,
              original / volume * this.gain * this.compression)) * volume;
            output[ch][i] = original + (processed - original) * this.mix;
          }
        }
      }
    }

    function registerBalanceWorklet(DSP) {
      class BalanceProcessor extends AudioWorkletProcessor {
        static get parameterDescriptors() {
          return [
            { name: 'enabled', defaultValue: 0, automationRate: 'k-rate' },
            { name: 'volume', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' }
          ];
        }
        constructor() {
          super();
          this.dsp = new DSP();
          this.stopped = false;
          this.port.onmessage = event => { if (event.data === 'stop') this.stopped = true; };
        }
        process(inputs, outputs, parameters) {
          if (this.stopped) return false;
          this.dsp.process(inputs[0], outputs[0], parameters.volume[0], parameters.enabled[0] > 0.5, sampleRate);
          return true;
        }
      }
      registerProcessor('x-minimal-volume-balance', BalanceProcessor);
    }

    const byVideo = new WeakMap();
    const entries = new Set();
    const events = ['loadeddata', 'play', 'playing', 'volumechange', 'emptied'];
    let context = null, initialising = null, backend = 'idle', initError = '', lastState = '';
    let disposed = false, captured = false;

    function report() {
      const attached = [...entries];
      const enabled = Boolean(getEnabled()) && !disposed;
      const state = {
        backend,
        enabled,
        active: attached.filter(entry => entry.processor && entry.routed && !entry.error && enabled).length,
        attached: attached.length,
        pending: attached.filter(entry => entry.pending).length,
        waitingGesture: enabled && Boolean(context) && context.state !== 'running' && context.state !== 'closed',
        unsafe: attached.filter(entry => entry.video.readyState >= 2 && !safeMedia(entry.video)).length,
        error: initError || attached.find(entry => entry.error)?.error || ''
      };
      const key = JSON.stringify(state);
      if (key !== lastState) {
        lastState = key;
        onState(state);
      }
    }

    function safeMedia(video) {
      if (!video.currentSrc || video.readyState < 2) return false;
      try {
        const url = new URL(video.currentSrc, location.href);
        return url.protocol === 'data:' || url.origin === location.origin || Boolean(video.crossOrigin);
      } catch { return false; }
    }

    function eligible(entry) {
      const video = entry.video;
      return video.isConnected && safeMedia(video) &&
        (entry.source || (!video.paused && !video.muted && video.volume > 0));
    }

    function initialise() {
      if (initialising) return initialising;
      initialising = (async () => {
        let url;
        try {
          const Context = window.AudioContext || window.webkitAudioContext;
          if (!Context) throw new Error('瀏覽器不支援網頁音訊處理');
          context = new Context();
          context.addEventListener('statechange', () => {
            report();
            if (!disposed && context.state === 'running') update();
          });
          backend = 'pending';
          report();
          if (context.audioWorklet && window.AudioWorkletNode) {
            try {
              url = URL.createObjectURL(new Blob([
                `(${registerBalanceWorklet.toString()})(${BalanceDSP.toString()});`
              ], { type: 'text/javascript' }));
              await context.audioWorklet.addModule(url);
              backend = 'worklet';
            } catch {
              // X's script-src can reject blob worklets; keep its CSP and use the same DSP locally.
            } finally {
              if (url) URL.revokeObjectURL(url);
            }
          }
          if (backend !== 'worklet') {
            if (!context.createScriptProcessor) throw new Error('瀏覽器沒有可用的相容音量處理器');
            backend = 'compat';
          }
        } catch (error) {
          backend = 'unsupported';
          initError = error.message || '目前無法啟用音量平衡';
          if (context && !captured) context.close().catch(() => {});
        }
        report();
        return backend === 'worklet' || backend === 'compat';
      })();
      return initialising;
    }

    function direct(entry) {
      if (entry.source) {
        try { entry.source.disconnect(); } catch { /* It may already be disconnected. */ }
        entry.source.connect(context.destination);
      }
      if (entry.processor) {
        try { entry.processor.disconnect(); } catch { /* Restore the direct route regardless. */ }
        entry.processor.onaudioprocess = null;
        entry.processor.port?.postMessage('stop');
        entry.processor.port?.close();
        entry.processor = null;
      }
      entry.routed = false;
    }

    function fail(entry, message) {
      entry.error = message;
      direct(entry);
      report();
    }

    function parameters(entry) {
      if (backend === 'worklet' && entry.processor) {
        entry.processor.parameters.get('volume').value = entry.video.muted ? 0 : entry.video.volume;
        entry.processor.parameters.get('enabled').value = getEnabled() && !disposed ? 1 : 0;
      }
    }

    function makeProcessor(entry) {
      if (backend === 'worklet') {
        const node = new AudioWorkletNode(context, 'x-minimal-volume-balance', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
          parameterData: { enabled: 0, volume: entry.video.muted ? 0 : entry.video.volume }
        });
        node.addEventListener('processorerror', () => fail(entry, '音量平衡已停止，已恢復原音'));
        return node;
      }
      const dsp = new BalanceDSP();
      const node = context.createScriptProcessor(2048, 2, 2);
      node.onaudioprocess = event => {
        try {
          const input = [], output = [];
          for (let ch = 0; ch < event.inputBuffer.numberOfChannels; ch++) input.push(event.inputBuffer.getChannelData(ch));
          for (let ch = 0; ch < event.outputBuffer.numberOfChannels; ch++) output.push(event.outputBuffer.getChannelData(ch));
          dsp.process(input, output, entry.video.muted ? 0 : entry.video.volume,
            getEnabled() && !disposed, context.sampleRate);
        } catch {
          fail(entry, '音量平衡已停止，已恢復原音');
        }
      };
      return node;
    }

    async function prepare(entry) {
      if (entry.pending || entry.error || disposed) return;
      entry.pending = true;
      try {
        if (!await initialise() || disposed || !getEnabled() || !eligible(entry)) return;
        if (context.state !== 'running') await context.resume();
        if (context.state !== 'running' || disposed || !getEnabled() || !eligible(entry)) return;
        if (!entry.processor) entry.processor = makeProcessor(entry);
        entry.processor.connect(context.destination);
        // Finish setup and unlock audio before routing the original media into our graph.
        if (!entry.source) {
          entry.source = context.createMediaElementSource(entry.video);
          captured = true;
          entry.source.connect(context.destination);
        }
        entry.source.disconnect();
        entry.source.connect(entry.processor);
        entry.routed = true;
        parameters(entry);
      } catch (error) {
        fail(entry, error.name === 'InvalidStateError'
          ? '影片已有其他音效處理，保留原音'
          : '目前無法處理這段影片，保留原音');
      } finally {
        entry.pending = false;
        report();
      }
    }

    function sync(entry) {
      if (disposed) return;
      if (entry.source && entry.video.isConnected && !entry.video.paused && context.state === 'suspended') {
        context.resume().catch(() => {});
      }
      if (!getEnabled()) {
        if (entry.routed) direct(entry);
        report();
        return;
      }
      if (entry.processor) parameters(entry);
      if (!entry.routed && !entry.error && eligible(entry)) prepare(entry);
      report();
    }

    function attach(video) {
      if (disposed || !(video instanceof HTMLMediaElement)) return;
      let entry = byVideo.get(video);
      if (!entry) {
        entry = { video, source: null, processor: null, pending: false, routed: false, error: '', listening: false };
        entry.sync = () => sync(entry);
        byVideo.set(video, entry);
      }
      if (!entry.listening) {
        events.forEach(event => video.addEventListener(event, entry.sync));
        entry.listening = true;
      }
      if (entry.source && !entries.has(entry)) entry.source.connect(context.destination);
      entries.add(entry);
      sync(entry);
    }

    function update() {
      if (disposed) return;
      for (const entry of entries) {
        if (!entry.video.isConnected) {
          events.forEach(event => entry.video.removeEventListener(event, entry.sync));
          entry.listening = false;
          direct(entry);
          entry.source?.disconnect();
          entries.delete(entry);
        } else sync(entry);
      }
      report();
    }

    function resume() {
      if (disposed) return;
      if (!context) {
        if (!getEnabled() || ![...entries].some(eligible)) return;
        initialise();
      }
      // Called directly from a user gesture, before waiting for an asynchronous worklet load.
      if (context?.state === 'suspended') context.resume().then(update).catch(() => {});
      update();
    }

    function dispose() {
      disposed = true;
      for (const entry of entries) {
        events.forEach(event => entry.video.removeEventListener(event, entry.sync));
        direct(entry);
      }
      entries.clear();
      // Captured media still need this running context for their restored direct route.
      if (context && !captured) context.close().catch(() => {});
      report();
    }

    return { attach, update, resume, dispose };
  }
