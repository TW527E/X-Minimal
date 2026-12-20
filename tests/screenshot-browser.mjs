import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

// Run the actual renderer and studio in Chromium. Only the timeline, clipboard
// and download targets are fixtures; no account or network access is needed.
async function exercise() {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const post = document.querySelector('article');
  const media = document.createElement('canvas');
  media.width = 400;
  media.height = 180;
  const ctx = media.getContext('2d');
  ctx.fillStyle = '#00dd33';
  ctx.fillRect(0, 0, 400, 180);
  ctx.fillStyle = '#ff0033';
  ctx.fillRect(198, 0, 4, 180);
  post.querySelector('[data-testid="tweetPhoto"] img').src = media.toDataURL();
  await post.querySelector('[data-testid="tweetPhoto"] img').decode();
  const pixel = (canvas, x, y) => [...canvas.getContext('2d').getImageData(x, y, 1, 1).data].join();
  const draw = image => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth || image.width;
    canvas.height = image.naturalHeight || image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas;
  };

  let copied, saved, filename;
  window.ClipboardItem = class { constructor(items) { this.items = items; } };
  Object.defineProperty(navigator, 'clipboard', {value: {
    async write([item]) { copied = await item.items['image/png']; },
  }});
  HTMLAnchorElement.prototype.click = async function() {
    filename = this.download;
    saved = await (await fetch(this.href)).blob();
  };

  const shot = createPostScreenshot(() => true);
  shot.update();
  post.querySelector('[data-xm-screenshot]').dispatchEvent(new MouseEvent('click', {altKey:true}));
  const q = selector => shot.studioRoot().querySelector(selector);
  const wait = async (predicate, message) => {
    for (let i = 0; i < 200; i++) {
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw Error(message + ': ' + (shot.studioRoot()?.querySelector('#studio-status').textContent || post.querySelector('button').title));
  };
  const ready = () => wait(() => !q('#act-both').disabled, 'preview failed');
  await ready();
  q('[data-layout="free"]').click();
  await ready();
  const card = q('.free-card img');
  const markup = decodeURIComponent(card.src.split(',').slice(1).join(','));
  const sample = pixel(draw(card), 100, 100);
  check(sample === '0,221,51,255', `missing media: ${sample} in ${card.naturalWidth}x${card.naturalHeight}`);
  check(markup.includes('User A') && !markup.includes('Real Name') && !markup.includes('@alice') && !markup.includes('Quoted Name') && !markup.includes('@bob'), 'author leaked');
  const anonColors = [...markup.matchAll(/fill%3D%22%23([0-9a-f]{6})%22/gi)].map(m => m[1]).filter(c => c !== 'cbd5e1');
  check(anonColors.length >= 2 && anonColors[0] !== anonColors[1], 'quote avatar shared main author color: ' + JSON.stringify(anonColors));
  // Synthetic pointer events have no active OS pointer to capture.
  const tile = card.parentElement;
  tile.setPointerCapture = () => {};
  for (const [type, clientX] of [['pointerdown',40],['pointermove',100],['pointerup',100]]) {
    tile.dispatchEvent(new PointerEvent(type, {pointerId:1, isPrimary:true, button:0, clientX, clientY:100}));
  }
  check(parseInt(q('.free-card').style.left) > 0, 'free card did not move');
  q('#tool-undo').click();
  check(q('.free-card').style.left === '0px', 'free move undo failed');
  // Resize tweet card via bottom-right corner handle, then undo back to 100%.
  const rHandle = q('.free-card .fc-resize');
  const origCardW = parseInt(q('.free-card').style.width);
  rHandle.setPointerCapture = () => {};
  for (const [type, clientX] of [['pointerdown', 200], ['pointermove', 280], ['pointerup', 280]]) {
    rHandle.dispatchEvent(new PointerEvent(type, {pointerId:1, isPrimary:true, button:0, clientX, clientY:200}));
  }
  check(parseInt(q('.free-card').style.width) > origCardW + 30, 'free card corner resize failed');
  q('#tool-undo').click();
  check(parseInt(q('.free-card').style.width) === origCardW, 'free card resize undo failed');
  q('[data-part="media"]').click();
  await ready();
  check(q('.free-card img').naturalHeight < card.naturalHeight - 150, 'hidden media retained its space');
  q('[data-part="media"]').click();
  await ready();
  q('[data-tool="mosaic"]').click();
  await ready();
  q('[data-format="webp"]').click();
  check(!q('#preview-img').hidden, 'format change exited free preview');
  q('[data-scale="1"]').click();
  await ready();
  check(!q('#preview-img').hidden, 'scale change exited free preview');
  q('[data-scale="2"]').click();
  await ready();
  q('[data-format="jpeg"]').click();
  const canvas = q('#preview-img');
  check(canvas.width === canvas.height && canvas.width === 800, `aspect or scale incorrect: ${canvas.width}x${canvas.height}`);
  canvas.setPointerCapture = () => {};
  const stroke = (x, y, endX, endY) => {
    const box = canvas.getBoundingClientRect();
    for (const [type, px, py] of [['pointerdown',x,y],['pointermove',endX,endY],['pointerup',endX,endY]]) {
      canvas.dispatchEvent(new PointerEvent(type, {
        pointerId:1, isPrimary:true, button:0,
        clientX:box.left + px * box.width / canvas.width,
        clientY:box.top + py * box.height / canvas.height,
      }));
    }
  };
  const original = pixel(canvas, 400, 300);
  check(original === '255,0,51,255', 'missing stripe in final preview: ' + original);
  stroke(300, 200, 500, 400);
  check(pixel(canvas, 400, 300) !== original, 'mosaic did not change pixels');
  check(q('.side').inert && q('#btn-free-mode').disabled, 'layout not locked');
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'z', ctrlKey:true}));
  check(pixel(canvas, 400, 300) === original && !q('.side').inert, 'undo failed');
  for (const kind of ['highlight', 'arrow', 'blur', 'rect', 'text']) {
    q(`[data-tool="${kind}"]`).click();
    q('#tool-text').value = 'Test';
    stroke(300, 200, 500, 400);
    check(q('.side').inert && !q('#tool-clear').disabled, kind + ' not applied');
    if (kind === 'rect') {
      check(!q('#tool-fill').hidden, 'fill toggle hidden for rect');
      q('#tool-fill').click();
      check(pixel(canvas, 400, 300) === '239,51,64,255', 'filled rect did not paint interior: ' + pixel(canvas, 400, 300));
      q('#tool-fill').click();
      check(pixel(canvas, 400, 300) === original, 'unfilled rect did not restore interior');
    }
    q('#tool-clear').click();
    check(!q('.side').inert && pixel(canvas, 400, 300) === original, kind + ' clear failed');
  }
  q('#zoom-100').click();
  q('[data-tool="pen"]').click();
  stroke(100, 300, 200, 300);
  check(pixel(canvas, 150, 300) === '239,51,64,255', 'pen failed');
  q('[data-tool="redact"]').click();
  stroke(500, 400, 300, 200);
  // Direct drag of the just-drawn blackout box without switching tools moves pixels cleanly.
  stroke(400, 300, 520, 300);
  check(pixel(canvas, 320, 300) === '0,221,51,255', 'dragging blackout did not restore old region: ' + pixel(canvas, 320, 300));
  check(pixel(canvas, 560, 300) === '0,0,0,255', 'dragging blackout did not move to new region: ' + pixel(canvas, 560, 300));
  // Drag back so existing export assertions check (400, 300), and test delete + undo + redo.
  stroke(520, 300, 400, 300);
  check(pixel(canvas, 400, 300) === '0,0,0,255', 'blackout drag back failed');
  q('#tool-delete').click();
  check(pixel(canvas, 400, 300) === original, 'delete selected mark failed');
  q('#tool-undo').click();
  check(pixel(canvas, 400, 300) === '0,0,0,255', 'undo delete failed');
  q('#tool-redo').click();
  check(pixel(canvas, 400, 300) === original, 'redo delete failed');
  q('#tool-undo').click();
  check(pixel(canvas, 400, 300) === '0,0,0,255', 'undo redo failed');
  // Pressing 'n' inside Studio inputs must NOT bubble to document/window shortcuts.
  let leakedN = 0;
  const onDocKey = ev => { if (ev.key === 'n') leakedN++; };
  document.addEventListener('keydown', onDocKey);
  const wmInp = q('#inp-watermark');
  wmInp.focus();
  wmInp.dispatchEvent(new KeyboardEvent('keydown', {key:'n', bubbles:true, composed:true}));
  document.removeEventListener('keydown', onDocKey);
  check(leakedN === 0, 'Studio keydown leaked n to document: ' + leakedN);
  post.querySelector('[data-testid="tweetPhoto"] img').remove();
  q('#act-both').click();
  await wait(() => saved && copied, 'export failed');
  check(filename === 'anonymous_screenshot.jpg', 'identifying or incorrect filename: ' + filename);
  check(copied.type === 'image/png' && saved.type === 'image/jpeg', 'wrong formats');
  for (const blob of [copied, saved]) {
    const output = new Image();
    output.src = URL.createObjectURL(blob);
    await wait(() => output.complete && output.naturalWidth, 'image decode failed');
    const image = draw(output);
    if (blob === copied) check(pixel(image, 0, 0).endsWith(',0'), 'clipboard lost transparency');
    check(pixel(image, 400, 300) === '0,0,0,255', 'redaction missing in ' + blob.type);
    // Selection handle border at (300, 200) must NOT leak #1d9bf0 blue into exported image.
    const cornerPx = image.getContext('2d').getImageData(300, 200, 1, 1).data;
    check(cornerPx[2] < 20 && (blob !== copied || pixel(image, 300, 200) === '0,0,0,255'), 'selection handle leaked into export: ' + [...cornerPx]);
    check(image.getContext('2d').getImageData(150, 300, 1, 1).data[0] > 180, 'pen missing from export');
  }

  // Escape guard: blur text input, warn once when marked, close on second Escape.
  post.querySelector('[data-xm-screenshot]').dispatchEvent(new MouseEvent('click', {altKey:true}));
  await wait(() => !q('#act-both').disabled, 'reopen studio failed');
  q('[data-tool="text"]').click();
  q('#tool-text').focus();
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  check(shot.studioRoot() !== null && shot.studioRoot().activeElement !== q('#tool-text'), 'Esc did not blur tool-text');
  q('#tool-text').value = 'Keep me';
  const c2 = q('#preview-img');
  const b2 = c2.getBoundingClientRect();
  c2.dispatchEvent(new PointerEvent('pointerdown', {pointerId:1, isPrimary:true, button:0, clientX:b2.left+20, clientY:b2.top+20}));
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  check(shot.studioRoot() !== null && q('#studio-status').textContent === 'shotEscConfirm', 'Esc did not guard annotations');
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', repeat:true}));
  check(shot.studioRoot() !== null, 'repeated Esc bypassed annotation guard');
  document.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape'}));
  check(shot.studioRoot() === null, 'second Esc did not close studio');

  // Split mentions (<a>@<span>alice</span><svg/></a>, div[role=link]) and [data-post-avatar] img/canvas anonymization.
  const anonProbe = document.createElement('article');
  anonProbe.style.cssText = 'width:400px;line-height:16px';
  const anonAva = document.createElement('div');
  anonAva.setAttribute('data-post-avatar', 'true');
  const anonAvaImg = document.createElement('img');
  anonAvaImg.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  anonAvaImg.style.cssText = 'display:block;width:24px;height:24px';
  const anonAvaCanvas = document.createElement('canvas');
  anonAvaCanvas.width = 24; anonAvaCanvas.height = 24;
  anonAva.append(anonAvaImg, anonAvaCanvas);
  const anonText = document.createElement('div');
  anonText.setAttribute('data-testid', 'tweetText');
  const splitLink = document.createElement('a');
  splitLink.href = '/alice';
  splitLink.append('@');
  const splitSpan = document.createElement('span');
  splitSpan.textContent = 'alice';
  const splitSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const splitSvgTitle = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  splitSvgTitle.textContent = 'Verified account';
  splitSvg.append(splitSvgTitle);
  splitLink.append(splitSpan, splitSvg);
  const roleLink = document.createElement('div');
  roleLink.setAttribute('role', 'link');
  const roleSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const roleTitle = document.createElementNS('http://www.w3.org/2000/svg', 'title');
  roleTitle.textContent = 'Verified';
  roleSvg.append(roleTitle);
  roleLink.append('@', Object.assign(document.createElement('span'), { textContent: 'bob' }), roleSvg);
  anonText.append('Hi ', splitLink, ' and ', roleLink);
  anonProbe.append(anonAva, anonText);
  document.body.append(anonProbe);
  const rProbe = createShotRenderer({assets:new Map()});
  const clonedProbe = rProbe.copyArticle(anonProbe, 400, {header:true,text:true,media:true,quote:true,metrics:true}, true);
  rProbe.dispose();
  anonProbe.remove();
  check(!clonedProbe.node.textContent.includes('@alice'), 'split mention with svg leaked @alice');
  check(!clonedProbe.node.textContent.includes('@bob'), 'div[role=link] split mention leaked @bob');
  const clonedAvas = [...clonedProbe.node.querySelectorAll('img')];
  check(clonedAvas.length === 2 && clonedAvas.every(img => img.src.startsWith('data:image/svg+xml')), 'data-post-avatar img/canvas was not anonymized');

  // Hiding media keeps an enclosing xds-link-card intact.
  const cardProbe = document.createElement('article');
  cardProbe.style.cssText = 'width:400px;line-height:16px';
  const linkCard = document.createElement('div');
  linkCard.setAttribute('data-slot', 'xds-link-card');
  const cardAnchor = document.createElement('a');
  cardAnchor.href = 'https://example.com';
  const cardImg = document.createElement('img');
  cardImg.src = 'https://pbs.twimg.com/media/card.jpg';
  const cardTitle = document.createElement('span');
  cardTitle.textContent = 'Card title stays';
  cardAnchor.append(cardImg, cardTitle);
  linkCard.append(cardAnchor);
  cardProbe.append(linkCard);
  document.body.append(cardProbe);
  const rCard = createShotRenderer({assets:new Map()});
  const clonedCard = rCard.copyArticle(cardProbe, 400, {header:true,text:true,media:false,quote:true,metrics:true}, false);
  rCard.dispose();
  cardProbe.remove();
  check(clonedCard.node.textContent.includes('Card title stays'), 'hiding media removed enclosing xds-link-card');

  // Dark-to-light remap preserves dark scrim badges, colored buttons, and remaps #536471 muted text.
  themeRGB[0] = themeRGB[1] = themeRGB[2] = 0;
  const sampleTree = document.createElement('div');
  const scrim = document.createElement('div');
  scrim.style.backgroundColor = 'rgba(0, 0, 0, 0.77)';
  const scrimText = document.createElement('span');
  scrimText.style.color = 'rgb(255, 255, 255)';
  scrim.append(scrimText);
  const btn = document.createElement('div');
  btn.style.backgroundColor = 'rgb(29, 155, 240)';
  const btnText = document.createElement('span');
  btnText.style.color = 'rgb(255, 255, 255)';
  btn.append(btnText);
  const darkText = document.createElement('span');
  darkText.style.color = 'rgb(231, 233, 234)';
  darkText.style.webkitTextFillColor = 'rgb(231, 233, 234)';
  sampleTree.append(scrim, btn, darkText);
  remapClonedTheme(sampleTree, {text:'#0f1419', muted:'#536471', line:'#dfe4ea'}, false);
  check(scrim.style.backgroundColor.includes('0.77') && scrimText.style.color === 'rgb(255, 255, 255)', 'scrim badge remapped incorrectly');
  check(btnText.style.color === 'rgb(255, 255, 255)', 'colored button text remapped incorrectly');
  check(darkText.style.color === 'rgb(15, 20, 25)' && darkText.style.webkitTextFillColor === 'rgb(15, 20, 25)', 'webkitTextFillColor not remapped');

  // Light-to-dark remap keeps light-page dark scrim badges and remaps #536471 muted gray-blue text.
  themeRGB[0] = themeRGB[1] = themeRGB[2] = 255;
  const lightTree = document.createElement('div');
  const lightScrim = document.createElement('div');
  lightScrim.style.backgroundColor = 'rgba(0, 0, 0, 0.45)';
  const lightScrimText = document.createElement('span');
  lightScrimText.style.color = 'rgb(255, 255, 255)';
  lightScrim.append(lightScrimText);
  const mutedGray = document.createElement('span');
  mutedGray.style.color = 'rgb(83, 100, 113)';
  lightTree.append(lightScrim, mutedGray);
  remapClonedTheme(lightTree, {text:'#e7e9ea', muted:'#71767b', line:'#2f3336'}, true);
  check(lightScrim.style.backgroundColor.includes('0.45') && lightScrimText.style.color === 'rgb(255, 255, 255)', 'light-page scrim badge lost contrast');
  check(mutedGray.style.color === 'rgb(113, 118, 123)', '#536471 muted text not remapped');

  // Transparent theme on light page with forced light reading tone samples native dark text.
  document.documentElement.setAttribute('data-xm-reading', 'light');
  const nativeStyle = document.createElement('style');
  nativeStyle.textContent = '[data-xm-reading="light"] #tone-probe { color: rgb(255, 255, 255); } #tone-probe { color: rgb(15, 20, 25); }';
  document.head.append(nativeStyle);
  const toneProbe = document.createElement('article');
  const toneText = document.createElement('div');
  toneText.id = 'tone-probe';
  toneText.setAttribute('data-testid', 'tweetText');
  toneText.textContent = 'Check contrast';
  toneProbe.append(toneText);
  document.body.append(toneProbe);
  const pal = shotPalette(toneProbe, 'transparent', {});
  toneProbe.remove();
  nativeStyle.remove();
  document.documentElement.removeAttribute('data-xm-reading');
  check(pal.text === 'rgb(15, 20, 25)', 'transparent palette leaked forced light reading color: ' + pal.text);

  // arrangeFreePositions preserves manual cards without overlap and respects leftOnly.
  const arrangedManual = arrangeFreePositions([
    { x: 48, y: 128, width: 596, height: 220, manual: true },
    { x: 656, y: 40, width: 596, height: 200, manual: false },
  ], { pad: 40, gap: 20, leftOnly: false });
  check(arrangedManual[0].x === 48 && arrangedManual[0].y === 128, 'manual card moved');
  check(arrangedManual[1].x >= 48 + 596 || arrangedManual[1].y >= 128 + 220, 'auto card overlapped manual card: ' + JSON.stringify(arrangedManual));
  const arrangedLeft = arrangeFreePositions([
    { x: null, y: null, width: 420, height: 200, manual: false },
    { x: null, y: null, width: 420, height: 200, manual: false },
  ], { pad: 40, gap: 20, leftOnly: true });
  check(arrangedLeft[0].x === 40 && arrangedLeft[1].x === 40 && arrangedLeft[1].y === 260, 'leftOnly arrangement failed: ' + JSON.stringify(arrangedLeft));

  // socialContext ("... reposted") and non-truncated User-Name release frozen subpixel widths so text never wraps/overlaps.
  const repostArt = document.createElement('article');
  repostArt.style.cssText = 'width:480px;font:15px/20px sans-serif';
  repostArt.innerHTML = `
    <div style="display:flex;width:480px;align-items:center">
      <div style="flex:0 0 40px;width:40px;height:16px"></div>
      <div style="flex:1 0 0px;display:flex">
        <div style="display:flex;flex:0 1 auto">
          <a href="/lutonie" style="display:block;white-space:pre-wrap">
            <span data-testid="socialContext" style="display:flow-root;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:pre-wrap;font-size:13px;font-weight:700;line-height:16px;-webkit-line-clamp:2"><span>Lutonie a5</span> reposted</span>
          </a>
        </div>
      </div>
    </div>
    <div data-slot="xds-user-name" style="display:flex;width:fit-content;gap:4px">
      <div style="display:flex"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">Author</span></div>
      <div style="display:flex"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">@author</span></div>
    </div>
    <div data-testid="tweetText">Body text</div>
    <footer></footer>
  `;
  document.body.append(repostArt);
  const repostRenderer = createShotRenderer();
  const copiedRepost = repostRenderer.copyArticle(repostArt, 480, DEFAULT_PARTS, false);
  repostRenderer.dispose();
  repostArt.remove();
  const clonedLink = copiedRepost.node.querySelector('a[href="/lutonie"]');
  const clonedSc = clonedLink?.querySelector('span');
  check(clonedLink && clonedLink.style.width === 'auto', 'socialContext parent link width stayed frozen: ' + clonedLink?.style.width);
  check(clonedSc && clonedSc.style.width === 'auto' && clonedSc.style.height === 'auto', 'socialContext width/height stayed frozen: ' + clonedSc?.getAttribute('style'));
  check(clonedSc && clonedSc.style.overflow !== 'visible', 'non-nowrap socialContext should not force overflow:visible: ' + clonedSc?.getAttribute('style'));

  // QR SVG center logo renders X, Twitter, or clean QR without logo.
  const qrX = buildQrSvg('https://x.com/alice/status/1234567890', 'x');
  const qrTw = buildQrSvg('https://x.com/alice/status/1234567890', 'twitter');
  const qrNone = buildQrSvg('https://x.com/alice/status/1234567890', 'none');
  check(qrX && qrX.querySelector('g path')?.getAttribute('fill') === '#0f1419', 'QR X logo missing');
  check(qrTw && qrTw.querySelector('g path')?.getAttribute('fill') === '#1d9bf0', 'QR Twitter logo missing');
  check(qrNone && !qrNone.querySelector('g'), 'QR none mode should not render center badge');
}

test('free layout media, drawing, anonymization, undo and clipboard/download pixels', t => {
  const dir = mkdtempSync(join(tmpdir(), 'xm-shot-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const source = name => readFileSync(new URL(`../src/${name}.js`, import.meta.url), 'utf8');
  writeFileSync(join(dir, 'studio.js'), `
    const root=document.documentElement, themeRGB=[255,255,255], magneticCursor=null;
    const settings={screenshotAnonymize:true,screenshotScale:2,screenshotTheme:'transparent',screenshotWidth:400,
      screenshotPartHeader:true,screenshotPartMedia:true,screenshotPartText:true,screenshotPartQuote:true,screenshotPartMetrics:true,
      screenshotFormat:'jpeg',screenshotAspect:'1:1',screenshotFooter:true,screenshotWatermark:'{handle}',screenshotWatermarkPos:'br'};
    const SHOT_THEMES={transparent:{transparent:true}}, OWN_POST_ACTIONS='[data-xm-screenshot]';
    const POST_NAME='[data-slot="xds-user-name"]', POST_TEXT='[data-testid="tweetText"]', QUOTE='[data-testid="quoteTweet"]';
    const t=key=>key, ownsPostContent=(a,el)=>!el.closest(QUOTE)&&el.closest('article')===a, postIdentity=()=>({author:'alice',id:'123'});
    const postActionSlot=article=>({actions:article.querySelector('footer')});
    const makePostAction=()=>{const b=document.createElement('button');b.innerHTML='<span class="xm-media-result"></span>';return b;};
    const placePostAction=(article,b,slot)=>slot.actions.append(b);
    ${source('qrcode')}
    ${source('shot-tools')}
    ${source('screenshot')}
    (${exercise})().then(()=>document.body.textContent='PASS',err=>document.body.textContent=err.stack||String(err));
  `);
  const file = join(dir, 'index.html');
  writeFileSync(file, `<!DOCTYPE html><meta charset="utf-8">
    <article style="width:400px;line-height:16px">
      <div style="display:flex;align-items:center"><div data-testid="Tweet-User-Avatar"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="display:block;width:16px;height:16px"></div><div data-slot="xds-user-name"><span><a>Real Name</a><span>@alice</span><time>12:00</time></span></div></div>
      <div data-testid="tweetText">Hello @alice</div>
      <div><div data-testid="tweetPhoto"><img style="display:block"></div></div>
      <div data-testid="quoteTweet" style="display:flex;align-items:center"><div data-testid="Tweet-User-Avatar"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" style="display:block;width:16px;height:16px"></div><div data-slot="xds-user-name"><span><a>Quoted Name</a><span>@bob</span><time>11:00</time></span></div></div>
      <footer></footer>
    </article><script src="studio.js"></script>`);
  const result = spawnSync(process.env.CHROMIUM || 'chromium', [
    '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    `--user-data-dir=${join(dir, 'profile')}`, '--window-size=1280,900',
    '--virtual-time-budget=15000', '--dump-dom', pathToFileURL(file).href,
  ], {encoding:'utf8', timeout:30000});
  if (result.error?.code === 'ENOENT') return t.skip('Chromium not installed');
  assert.equal(result.status, 0, result.error?.message || result.stderr);
  assert.match(result.stdout, />PASS<\/body>/);
});
