import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');

function loadScreenshotEnv(themeRGBValue = [255, 255, 255]) {
  const noopEl = () => ({
    id: '',
    style: { setProperty() {}, getPropertyValue: () => '' },
    dataset: {},
    setAttribute() {},
    getAttribute: () => null,
    append() {},
    prepend() {},
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => null,
  });
  const scope = {
    document: {
      getElementById: () => null,
      documentElement: noopEl(),
      head: noopEl(),
      body: noopEl(),
      createElement: () => noopEl(),
    },
    navigator: { userAgent: 'Mozilla/5.0 Chrome/130.0.0.0' },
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
    OWN_POST_ACTIONS: '[data-xm-download],[data-xm-screenshot]',
    POST_TEXT: '[data-testid="tweetText"]',
    POST_NAME: '[data-testid="User-Name"],[data-slot="user-name"],[data-slot="xds-user-name"]',
    QUOTE: '[data-testid="quoteTweet"]',
    ownsPostContent: () => true,
    sanitizeFilenamePart: (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[^a-z0-9_-]/gi, '_') : fallback),
    getComputedStyle: () => ({
      color: themeRGBValue[0] < 128 ? 'rgb(231, 233, 234)' : 'rgb(15, 20, 25)',
      fontFamily: 'system-ui, sans-serif',
      getPropertyValue: () => '',
    }),
    themeRGB: themeRGBValue,
    URL,
    crypto: globalThis.crypto,
  };
  runInNewContext(
    `(function(){\n${source('core')}\n${source('sync')}\n${source('shot-tools')}\n${source('screenshot')}\nthis.__exp={DEFAULTS,SHOT_THEMES,SHOT_THEME_KEYS,SHOT_PRESETS,normalize,applicableSyncValue,hexLuminance,resolveAspectFrame,formatWatermarkText,screenshotFilename,quickShotOptions,resolveQrLogo,shotPalette,shotPoint,shotScale,encodeShot,setSettings:v=>{settings=v;},getSettings:()=>settings};\n}).call(this);`,
    scope
  );
  return scope.__exp;
}

test('normalize() validates and bounds all detailed quick screenshot settings', () => {
  const { DEFAULTS, SHOT_THEME_KEYS, normalize } = loadScreenshotEnv();

  assert.equal(DEFAULTS.screenshotTheme, 'auto');
  assert.equal(DEFAULTS.screenshotLayout, 'stack');
  assert.equal(DEFAULTS.screenshotAspect, 'auto');
  assert.equal(DEFAULTS.screenshotWidth, 0);
  assert.equal(DEFAULTS.screenshotScale, 2);
  assert.equal(DEFAULTS.screenshotFormat, 'png');
  assert.equal(DEFAULTS.screenshotChrome, 'none');
  assert.equal(DEFAULTS.screenshotAnonymize, false);
  assert.equal(SHOT_THEME_KEYS.length, 12);

  const normalized = normalize({
    screenshotTheme: 'paper',
    screenshotCustomBg1: '#AABBCC',
    screenshotCustomBg2: 'not-a-color',
    screenshotCustomAngle: 999,
    screenshotCustomCard: 'dark',
    screenshotLayout: 'row',
    screenshotAspect: '16:9',
    screenshotPad: 120,
    screenshotGap: -10,
    screenshotInnerPad: 40,
    screenshotRadius: 50,
    screenshotWidth: 200,
    screenshotShadow: true,
    screenshotBorder: true,
    screenshotChrome: 'dots',
    screenshotPartHeader: false,
    screenshotPartMetrics: false,
    screenshotAnonymize: true,
    screenshotScale: 3,
    screenshotFormat: 'webp',
    screenshotWatermark: 'a'.repeat(120),
    screenshotWatermarkPos: 'bc',
  });

  assert.equal(normalized.screenshotTheme, 'paper');
  assert.equal(normalized.screenshotCustomBg1, '#aabbcc');
  assert.equal(normalized.screenshotCustomBg2, DEFAULTS.screenshotCustomBg2);
  assert.equal(normalized.screenshotCustomAngle, 360);
  assert.equal(normalized.screenshotCustomCard, 'dark');
  assert.equal(normalized.screenshotLayout, 'row');
  assert.equal(normalized.screenshotAspect, '16:9');
  assert.equal(normalized.screenshotPad, 80);
  assert.equal(normalized.screenshotGap, 0);
  assert.equal(normalized.screenshotInnerPad, 24);
  assert.equal(normalized.screenshotRadius, 32);
  assert.equal(normalized.screenshotWidth, 380);
  assert.equal(normalized.screenshotShadow, true);
  assert.equal(normalized.screenshotBorder, true);
  assert.equal(normalized.screenshotChrome, 'dots');
  assert.equal(normalized.screenshotPartHeader, false);
  assert.equal(normalized.screenshotPartMetrics, false);
  assert.equal(normalized.screenshotAnonymize, true);
  assert.equal(normalized.screenshotScale, 3);
  assert.equal(normalized.screenshotFormat, 'webp');
  assert.equal(normalized.screenshotWatermark.length, 80);
  assert.equal(normalized.screenshotWatermarkPos, 'bc');

  // Width 0 means Auto, negative clamps to 0, >760 clamps to 760
  assert.equal(normalize({ screenshotWidth: 0 }).screenshotWidth, 0);
  assert.equal(normalize({ screenshotWidth: -5 }).screenshotWidth, 0);
  assert.equal(normalize({ screenshotWidth: 999 }).screenshotWidth, 760);
  // Invalid scale falls back to default 2
  assert.equal(normalize({ screenshotScale: 4 }).screenshotScale, 2);
  assert.equal(normalize({ screenshotScale: '2' }).screenshotScale, 2);
});

test('cross-device sync accepts valid screenshot settings and rejects invalid values', () => {
  const { applicableSyncValue } = loadScreenshotEnv();

  assert.equal(applicableSyncValue('screenshotTheme', 'transparent'), true);
  assert.equal(applicableSyncValue('screenshotTheme', 'custom'), true);
  assert.equal(applicableSyncValue('screenshotTheme', 'unknown-theme'), false);
  assert.equal(applicableSyncValue('screenshotLayout', 'row'), true);
  assert.equal(applicableSyncValue('screenshotLayout', 'free'), false);
  assert.equal(applicableSyncValue('screenshotAspect', '4:5'), true);
  assert.equal(applicableSyncValue('screenshotAspect', '21:9'), false);
  assert.equal(applicableSyncValue('screenshotWidth', 0), true);
  assert.equal(applicableSyncValue('screenshotWidth', 560), true);
  assert.equal(applicableSyncValue('screenshotWidth', 150), false);
  assert.equal(applicableSyncValue('screenshotScale', 3), true);
  assert.equal(applicableSyncValue('screenshotScale', 5), false);
  assert.equal(applicableSyncValue('screenshotFormat', 'jpeg'), true);
  assert.equal(applicableSyncValue('screenshotFormat', 'gif'), false);
  assert.equal(applicableSyncValue('screenshotCustomBg1', '#1d9bf0'), true);
  assert.equal(applicableSyncValue('screenshotCustomBg1', 'red'), false);
  assert.equal(applicableSyncValue('screenshotWatermark', '@handle · X'), true);
  assert.equal(applicableSyncValue('screenshotWatermarkPos', 'bl'), true);
});

test('all SHOT_PRESETS produce valid normalized settings', () => {
  const { SHOT_PRESETS, normalize } = loadScreenshotEnv();
  for (const [name, p] of Object.entries(SHOT_PRESETS)) {
    const out = normalize({
      screenshotTheme: p.theme,
      screenshotLayout: p.layout,
      screenshotAspect: p.aspect,
      screenshotPad: p.pad,
      screenshotGap: p.gap,
      screenshotInnerPad: p.innerPad,
      screenshotRadius: p.radius,
      screenshotWidth: p.width,
      screenshotShadow: p.shadow,
      screenshotBorder: p.border,
      screenshotChrome: p.chrome,
      screenshotPartHeader: p.partHeader,
      screenshotPartText: p.partText,
      screenshotPartMedia: p.partMedia,
      screenshotPartQuote: p.partQuote,
      screenshotPartMetrics: p.partMetrics,
    });
    assert.equal(out.screenshotTheme, p.theme, `preset ${name} theme mismatch`);
    assert.equal(out.screenshotLayout, p.layout, `preset ${name} layout mismatch`);
    assert.equal(out.screenshotChrome, p.chrome, `preset ${name} chrome mismatch`);
    assert.equal(out.screenshotWidth, p.width, `preset ${name} width mismatch`);
  }
});

test('resolveAspectFrame, formatWatermarkText, screenshotFilename, and quickShotOptions work accurately', () => {
  const { resolveAspectFrame, formatWatermarkText, screenshotFilename, quickShotOptions, setSettings, normalize } = loadScreenshotEnv();

  // Aspect ratio framing
  assert.deepEqual({ ...resolveAspectFrame(600, 400, 'auto') }, { width: 600, height: 400, offsetX: 0, offsetY: 0 });
  const sq = resolveAspectFrame(600, 400, '1:1');
  assert.equal(sq.width, 600);
  assert.equal(sq.height, 600);
  assert.equal(sq.offsetX, 0);
  assert.equal(sq.offsetY, 100);

  const wide = resolveAspectFrame(600, 500, '16:9');
  assert.equal(wide.height, 500);
  assert.ok(wide.width > 880 && wide.width <= 890);
  assert.equal(wide.offsetY, 0);
  assert.ok(wide.offsetX > 140);

  // Watermark formatting & anonymization
  const details = { author: 'alice', name: 'Alice', date: 'Dec 20, 2026' };
  assert.equal(formatWatermarkText('{handle} · {date}', details, false), '@alice · Dec 20, 2026');
  assert.equal(formatWatermarkText('{name} ({handle})', details, true), 'Anonymous (@anonymous)');
  assert.equal(formatWatermarkText('   ', details, false), '');

  // Filename extensions
  assert.equal(screenshotFilename({ author: 'alice', id: '123' }, 'png'), 'alice_123_screenshot.png');
  assert.equal(screenshotFilename({ author: 'alice', id: '123' }, 'webp'), 'alice_123_screenshot.webp');
  assert.equal(screenshotFilename({ author: 'alice', id: '123' }, 'jpeg'), 'alice_123_screenshot.jpg');
  assert.equal(screenshotFilename({ author: 'alice', id: '123' }, 'jpeg', true), 'anonymous_screenshot.jpg');

  // quickShotOptions reflects all detailed settings
  setSettings(normalize({
    screenshotTheme: 'ocean',
    screenshotLayout: 'grid',
    screenshotAspect: '4:5',
    screenshotPad: 32,
    screenshotInnerPad: 8,
    screenshotRadius: 16,
    screenshotWidth: 580,
    screenshotShadow: true,
    screenshotBorder: true,
    screenshotChrome: 'dots',
    screenshotPartMetrics: false,
    screenshotAnonymize: true,
    screenshotScale: 3,
    screenshotFormat: 'webp',
    screenshotWatermark: '{handle}',
    screenshotWatermarkPos: 'bc',
  }));
  const opts = quickShotOptions(null);
  assert.equal(opts.theme, 'ocean');
  assert.equal(opts.layout, 'grid');
  assert.equal(opts.aspect, '4:5');
  assert.equal(opts.pad, 32);
  assert.equal(opts.innerPad, 8);
  assert.equal(opts.radius, 16);
  assert.equal(opts.cardWidth, 580);
  assert.equal(opts.shadow, true);
  assert.equal(opts.border, true);
  assert.equal(opts.chrome, 'dots');
  assert.equal(opts.parts.metrics, false);
  assert.equal(opts.parts.text, true);
  assert.equal(opts.anonymize, true);
  assert.equal(opts.scale, 3);
  assert.equal(opts.format, 'webp');
  assert.equal(opts.watermark, '{handle}');
  assert.equal(opts.watermarkPos, 'bc');

  // Surrogate-pair safe truncation for watermark emoji
  const emojiWm = 'a'.repeat(79) + '😀';
  const normEmoji = normalize({ screenshotWatermark: emojiWm });
  assert.equal(Array.from(normEmoji.screenshotWatermark).length, 80, 'emoji should stay whole at 80 code points');
  assert.doesNotThrow(() => encodeURIComponent(normEmoji.screenshotWatermark));
  const overEmoji = normalize({ screenshotWatermark: 'a'.repeat(79) + '😀tail' });
  assert.equal(Array.from(overEmoji.screenshotWatermark).length, 80);
  assert.doesNotThrow(() => encodeURIComponent(overEmoji.screenshotWatermark));
});

test('large screenshots preserve the entire aspect frame within canvas limits', () => {
  const { shotScale, resolveAspectFrame } = loadScreenshotEnv();
  const frame = resolveAspectFrame(600, 25000, '1:1');
  assert.equal(frame.width, 25000);
  assert.equal(frame.height, 25000);
  assert.equal(shotScale(600, 400, 3), 3);
  for (const [w, h] of [[frame.width, frame.height], [300, 20000], [40000, 500]]) {
    const scale = shotScale(w, h, 3);
    assert.ok(Math.max(w, h) * scale <= 16000);
    assert.ok(Math.floor(w * scale) * Math.floor(h * scale) <= 16000000);
  }
});

test('annotation coordinates follow zoom, scroll and pointer capture outside the preview', () => {
  const { shotPoint } = loadScreenshotEnv();
  const canvas = { width: 1200, height: 900, getBoundingClientRect: () => ({left: -100, top: 30, width: 400, height: 300}) };
  assert.deepEqual({...shotPoint(canvas, {clientX: 100, clientY: 180})}, {x: 600, y: 450});
  assert.deepEqual({...shotPoint(canvas, {clientX: 900, clientY: -20})}, {x: 1200, y: 0});
});

test('WebP fallback honors the actual encoded MIME and extension', async () => {
  const { encodeShot, screenshotFilename } = loadScreenshotEnv();
  const result = await encodeShot({toBlob: cb => cb({type:'image/png'})}, {format:'webp'});
  assert.equal(result.pngBlob, result.blob);
  assert.equal(screenshotFilename({author:'a',id:'1'}, result.format), 'a_1_screenshot.png');
});

test('shotPalette resolves auto contrast, transparent, and custom gradients properly', () => {
  const { shotPalette } = loadScreenshotEnv([255, 255, 255]);
  const dummyArticle = { querySelectorAll: () => [] };

  const autoFlat = shotPalette(dummyArticle, 'auto', { pad: 0, shadow: false, border: false, aspect: 'auto' });
  assert.equal(autoFlat.canvas, 'rgb(255,255,255)');
  assert.equal(autoFlat.cardDark, null);

  const autoFramed = shotPalette(dummyArticle, 'auto', { pad: 24, shadow: true, border: true, aspect: 'auto' });
  assert.equal(autoFramed.canvas, '#eef2f6');
  assert.equal(autoFramed.background, 'rgb(255,255,255)');

  const cutout = shotPalette(dummyArticle, 'transparent', { pad: 24 });
  assert.equal(cutout.canvas, 'transparent');
  assert.equal(cutout.transparent, true);

  const customGrad = shotPalette(dummyArticle, 'custom', {
    customBg1: '#fef3c7',
    customBg2: '#fde68a',
    customAngle: 90,
    customCard: 'dark',
  });
  assert.equal(customGrad.canvas, 'linear-gradient(90deg,#fef3c7 0%,#fde68a 100%)');
  assert.equal(customGrad.cardDark, true);
  assert.equal(customGrad.canvasLight, true);

  const customSolid = shotPalette(dummyArticle, 'custom', {
    customBg1: '#111827',
    customBg2: '#111827',
    customCard: 'light',
  });
  assert.equal(customSolid.canvas, '#111827');
  assert.equal(customSolid.cardDark, false);
  assert.equal(customSolid.canvasLight, false);
});

test('settings-ui and screenshot studio expose parity controls and studio enhancements', () => {
  const ui = source('settings-ui');
  const shot = source('screenshot');

  for (const id of ['shot-mini-preview', 'shot-detail-acc', 'shot-theme-grid', 'shot-custom-box', 'shot-width-auto', 'shot-reset-defaults']) {
    assert.ok(ui.includes(id), `settings-ui missing #${id}`);
  }
  for (const id of ['btn-save-quick', 'btn-load-quick', 'preset-bar', 'custom-theme-box', 'aspect-seg', 'scale-seg', 'format-seg', 'inp-watermark', 'qrlogo-seg', 'btn-free-mode', 'btn-snap-grid', 'btn-align-left', 'load-more-posts', 'zoom-fit', 'zoom-100', 'dim-pill']) {
    assert.ok(shot.includes(id), `screenshot studio missing #${id}`);
  }
});

test('screenshotQrLogo and restoreTwitterLogo normalize, sync, and resolve auto mode', () => {
  const { DEFAULTS, normalize, applicableSyncValue, quickShotOptions, resolveQrLogo, setSettings } = loadScreenshotEnv();
  assert.equal(DEFAULTS.screenshotQrLogo, 'auto');
  assert.equal(DEFAULTS.restoreTwitterLogo, false);
  for (const v of ['auto', 'x', 'twitter', 'none']) {
    assert.equal(normalize({ screenshotQrLogo: v }).screenshotQrLogo, v);
    assert.equal(applicableSyncValue('screenshotQrLogo', v), true);
  }
  assert.equal(normalize({ screenshotQrLogo: 'bogus' }).screenshotQrLogo, 'auto');
  assert.equal(applicableSyncValue('screenshotQrLogo', 'bogus'), false);
  assert.equal(applicableSyncValue('restoreTwitterLogo', true), true);

  setSettings(normalize({ restoreTwitterLogo: false, screenshotQrLogo: 'auto' }));
  assert.equal(resolveQrLogo('auto'), 'x');
  assert.equal(resolveQrLogo('twitter'), 'twitter');
  assert.equal(resolveQrLogo('none'), 'none');
  assert.equal(quickShotOptions(null).qrLogo, 'auto');

  setSettings(normalize({ restoreTwitterLogo: true, screenshotQrLogo: 'auto' }));
  assert.equal(resolveQrLogo('auto'), 'twitter');
  assert.equal(resolveQrLogo('x'), 'x');
});
