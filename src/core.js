  if (document.getElementById('xm-settings') || document.getElementById('xm-style')) return;

  const KEY = 'x-minimal-settings';
  const AUDIO_KEY = 'x-minimal-video-volume';
  const DOWNLOAD_KEY = 'x-minimal-download-history';
  const DOWNLOAD_DELETED_KEY = 'x-minimal-download-deleted';
  const SYNC_CONFIG_KEY = 'x-minimal-sync-config';
  const SYNC_META_KEY = 'x-minimal-sync-meta';
  const STAR_KEY = 'x-minimal-star-prompt';
  const MAX_BACKUP = 32 * 1024 * 1024;
  let downloadHistory=Object.create(null),downloadDeleted=Object.create(null),syncController=null;
  try{downloadDeleted=normalizeDownloadDeleted(GM_getValue(DOWNLOAD_DELETED_KEY,{}));}catch{}
  try{
    const stored=normalizeDownloadHistory(GM_getValue(DOWNLOAD_KEY,{}));
    downloadHistory=pruneDownloadHistory(stored,downloadDeleted);
    if(Object.keys(stored).length!==Object.keys(downloadHistory).length)GM_setValue(DOWNLOAD_KEY,downloadHistory);
  }catch{}
  const INTERFACE_GLASS = '[data-xm-composer],[data-xm-page-glass],[data-xm-header],[data-xm-home-tabs],[role="tablist"],[data-slot="xds-menu-content"],[data-slot="xds-popover-content"],[data-slot="xds-hover-card-content"],[data-slot="xds-hovercard-content"],[data-testid="HoverCard"],[data-base-ui-focusable][data-open][data-side],[data-rootownerid][data-open]:not(button):not([role="tab"]),[role="tooltip"],[role="menu"],[role="dialog"]';
  const MAX_IMAGE = 6 * 1024 * 1024;
  const BRAND_LOGO_PATHS = {
    x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
    twitter: 'M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995c-.376 0-.747-.022-1.112-.065a13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41z',
  };
  const NAV = [
    ['home', '首頁', ['/home']], ['explore', '探索', ['/explore']],
    ['notifications', '通知', ['/notifications']], ['messages', '訊息／Chat', ['/messages', '/i/chat']],
    ['calls', '通話', ['/i/calls']], ['grok', 'Grok', ['/i/grok', '/i/ai']],
    ['premium', 'Premium／訂閱', ['/i/premium', '/i/premium_sign_up', '/i/verified-choose']],
    ['history', '歷史紀錄', ['/i/history']], ['creator', '創作者工作室', ['/i/jf/creators', '/i/monetization']],
    ['lists', '列表', ['/i/lists']], ['bookmarks', '書籤', ['/i/bookmarks']],
    ['jobs', '工作', ['/jobs']], ['communities', '社群', ['/i/communities']],
    ['articles', '文章', ['/compose/articles', '/i/articles']], ['topics', '主題', ['/i/topics']],
    ['verified', '認證組織', ['/i/verified-orgs', '/i/verified-orgs-signup']],
    ['profile', '個人檔案', []], ['more', '更多', []]
  ];
  const ICONS = {
    home:'<path d="m3 10 9-7 9 7M5 9v11h14V9M9 20v-7h6v7"/>',
    explore:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    notifications:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zM10 21h4"/>',
    messages:'<path d="M21 11a9 9 0 0 1-9 9H4l-2 2v-10a9 9 0 1 1 19-1Z"/>',
    calls:'<path d="m7 3 3 5-3 3a15 15 0 0 0 6 6l3-3 5 3-1 4C10 23 1 14 3 4z"/>',
    grok:'<ellipse cx="12" cy="12" rx="9" ry="6" transform="rotate(-38 12 12)"/><path d="M3 22 21 2"/>',
    premium:'<path d="m12 2 3 2 4 1 1 4 2 3-2 3-1 4-4 1-3 2-3-2-4-1-1-4-2-3 2-3 1-4 4-1zM8 12l3 3 5-6"/>',
    history:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    creator:'<path d="M9 15 5 19M8 10l-4 1-2 5 6-1M14 16l-1 6 5-2 1-4M8 16C9 8 14 3 22 2c-1 8-6 13-14 14Z"/><circle cx="16" cy="8" r="2"/>',
    lists:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    bookmarks:'<path d="M5 3h14v19l-7-5-7 5z"/>',
    jobs:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18M10 12v3h4v-3"/>',
    communities:'<circle cx="9" cy="7" r="3"/><circle cx="18" cy="8" r="2"/><path d="M2 21v-4a7 7 0 0 1 14 0v4zM17 14c3 0 5 2 5 5v2h-3"/>',
    articles:'<path d="M13 3H4v18h16v-9M8 8h3M8 12h2m3 4-3 1 1-3L20 5l2 2z"/>',
    topics:'<path d="M20 11a8 8 0 0 1-8 8H8l-4 3v-6A8 8 0 1 1 20 11ZM8 8h8M8 12h5"/>',
    verified:'<path d="m12 2 9 4v6c0 5-5 8-9 10-4-2-9-5-9-10V6zM8 12l3 3 5-6"/>',
    profile:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3z"/>',
    more:'<circle cx="12" cy="12" r="9"/><circle cx="7.5" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="16.5" cy="12" r=".8"/>'
  };
  const SHOT_THEMES = {
    auto: null,
    transparent: {
      dark: null, transparent: true, canvasLight: true,
      canvas: 'transparent', card: null, text: null, muted: null, line: null,
      border: 'rgb(128 128 128 / .26)', shadow: '0 18px 46px rgb(0 0 0 / .26)',
    },
    light: {
      dark: false, canvasLight: true,
      canvas: '#eef2f6', card: '#ffffff', text: '#0f1419', muted: '#536471',
      line: '#dfe4ea', border: 'rgb(15 20 25 / .12)', shadow: '0 16px 40px rgb(15 20 25 / .14)',
    },
    paper: {
      dark: false, canvasLight: true,
      canvas: '#f1ebe1', card: '#fffdf8', text: '#1c1917', muted: '#6b655e',
      line: '#e6dfd3', border: 'rgb(28 25 23 / .11)', shadow: '0 18px 42px rgb(68 53 34 / .13)',
    },
    dark: {
      dark: true, canvasLight: false,
      canvas: '#0a0d12', card: '#15181c', text: '#e7e9ea', muted: '#8b98a5',
      line: '#2f3336', border: 'rgb(255 255 255 / .14)', shadow: '0 18px 46px rgb(0 0 0 / .52)',
    },
    amoled: {
      dark: true, canvasLight: false,
      canvas: '#000000', card: '#0b0d10', text: '#f3f4f6', muted: '#71767b',
      line: '#22262b', border: 'rgb(255 255 255 / .13)', shadow: '0 20px 50px rgb(0 0 0 / .72)',
    },
    gradient: {
      dark: false, canvasLight: false,
      canvas: 'linear-gradient(135deg,#4f46e5 0%,#7c3aed 48%,#ec4899 100%)',
      card: '#ffffff', text: '#0f1419', muted: '#536471',
      line: '#e5e7eb', border: 'rgb(255 255 255 / .45)', shadow: '0 22px 54px rgb(15 23 42 / .34)',
    },
    sunset: {
      dark: false, canvasLight: false,
      canvas: 'linear-gradient(135deg,#f97316 0%,#fb7185 52%,#8b5cf6 100%)',
      card: '#ffffff', text: '#0f1419', muted: '#536471',
      line: '#e5e7eb', border: 'rgb(255 255 255 / .45)', shadow: '0 22px 54px rgb(67 20 7 / .32)',
    },
    ocean: {
      dark: false, canvasLight: false,
      canvas: 'linear-gradient(135deg,#06b6d4 0%,#3b82f6 52%,#6366f1 100%)',
      card: '#ffffff', text: '#0f1419', muted: '#536471',
      line: '#e5e7eb', border: 'rgb(255 255 255 / .45)', shadow: '0 22px 54px rgb(14 42 71 / .32)',
    },
    forest: {
      dark: true, canvasLight: false,
      canvas: 'linear-gradient(135deg,#064e3b 0%,#0f766e 52%,#115e59 100%)',
      card: '#0f172a', text: '#f1f5f9', muted: '#94a3b8',
      line: '#334155', border: 'rgb(255 255 255 / .18)', shadow: '0 24px 56px rgb(0 0 0 / .48)',
    },
    midnight: {
      dark: true, canvasLight: false,
      canvas: 'linear-gradient(135deg,#0f172a 0%,#1e1b4b 52%,#0e7490 100%)',
      card: '#111827', text: '#f3f4f6', muted: '#9ca3af',
      line: '#374151', border: 'rgb(255 255 255 / .18)', shadow: '0 24px 56px rgb(0 0 0 / .55)',
    },
    custom: null,
  };
  const SHOT_THEME_KEYS = Object.keys(SHOT_THEMES);
  const SHOT_PRESETS = {
    native: {
      theme: 'auto', layout: 'stack', aspect: 'auto', pad: 0, gap: 0, innerPad: 16, radius: 0, width: 0,
      shadow: false, border: true, chrome: 'none',
      partHeader: true, partText: true, partMedia: true, partQuote: true, partMetrics: true,
    },
    card: {
      theme: 'auto', layout: 'stack', aspect: 'auto', pad: 28, gap: 14, innerPad: 6, radius: 16, width: 560,
      shadow: true, border: true, chrome: 'none',
      partHeader: true, partText: true, partMedia: true, partQuote: true, partMetrics: true,
    },
    vibrant: {
      theme: 'gradient', layout: 'stack', aspect: 'auto', pad: 40, gap: 16, innerPad: 8, radius: 18, width: 580,
      shadow: true, border: true, chrome: 'dots',
      partHeader: true, partText: true, partMedia: true, partQuote: true, partMetrics: false,
    },
    editorial: {
      theme: 'paper', layout: 'stack', aspect: 'auto', pad: 36, gap: 16, innerPad: 10, radius: 14, width: 540,
      shadow: true, border: true, chrome: 'none',
      partHeader: true, partText: true, partMedia: true, partQuote: true, partMetrics: false,
    },
    transparent: {
      theme: 'transparent', layout: 'stack', aspect: 'auto', pad: 24, gap: 14, innerPad: 4, radius: 16, width: 560,
      shadow: true, border: true, chrome: 'none',
      partHeader: true, partText: true, partMedia: true, partQuote: true, partMetrics: true,
    },
  };
  const DEFAULTS = {
    enabled: true, language: 'auto', width: 680, centerTimeline: false, hideSidebar: true, removeBorders: false, removePostBorders: false,
    stickyHeader: true, hideTopTabs: false, defaultFollowing: false, followingRecent: false, searchLatest: false, repliesLatest: false, hideComposer: false, zen: false,
    hideAds: true, hideSuggestions: true, hideViewCount: true, hideReplyCount: false,
    hideRepostCount: false, hideLikeCount: false, hideFollowCount: false,
    hideReposts: false, hideQuotes: false, hideReplies: false, hideTimelineModules: false,
    hidePaidPartnerships: false, hideAIGenerated: false, mutedKeywords: '', muteQuotes: false, mutedQuotes: [],
    linkHeadlines: false, linkPostCounts: false,
    navLabels: 'always', centerNav: false, hideLogo: false, restoreTwitterLogo: false, hideUnread: false,
    navHidden: ['calls', 'grok', 'premium', 'history', 'creator', 'jobs', 'verified'],
    hideGrok: true, hideChatDrawer: false, hideSearch: false, hidePremiumUpsell: false, transparentSearch: false,
    hidePostButton: false, hideTitleCount: false, systemFont: false,
    background: '', backgroundFit: 'cover', backgroundPosition: 'center', backgroundDim: 12,
    timelineMode: 'solid', liquidLite: false, liquidTier: 'auto', opacity: 78, blur: 20, customCSS: '',
    rememberVideoVolume: true, balanceVideoAudio: true, mediaDownloadEnabled: true,
    downloadFilenameTemplate: '{handle}_{id}_{index}.{ext}', rightClickSaveOrig: false,
    postActionOrder: ['reply', 'repost', 'like', 'views', 'bookmark', 'share', 'grok', 'screenshot', 'download'],
    postActionHidden: [],
    postScreenshot: true, screenshotAction: 'copy', screenshotThread: false, screenshotFullText: true, screenshotExcerpt: true, screenshotFooter: false, screenshotQrLogo: 'auto',
    screenshotTheme: 'auto', screenshotCustomBg1: '#4f46e5', screenshotCustomBg2: '#ec4899', screenshotCustomAngle: 135, screenshotCustomCard: 'auto',
    screenshotLayout: 'stack', screenshotAspect: 'auto', screenshotPad: 0, screenshotGap: 0, screenshotInnerPad: 16, screenshotRadius: 0, screenshotWidth: 0,
    screenshotShadow: false, screenshotBorder: true, screenshotChrome: 'none',
    screenshotPartHeader: true, screenshotPartText: true, screenshotPartMedia: true, screenshotPartQuote: true, screenshotPartMetrics: true,
    screenshotAnonymize: false, screenshotScale: 2, screenshotFormat: 'png', screenshotWatermark: '', screenshotWatermarkPos: 'br',
    fixupCopy: true, hideNativeCopyLink: false,
    postTimeMode: 'relative', imageGrid: false, skipTco: false,
    navAlignLeft: false, rightAlignSidebar: false, readingTextTone: 'auto',
    sidebarMode: 'liquid', sidebarOpacity: 42, sidebarBlur: 20, sidebarLite: false, sidebarTier: 'auto', magneticCursor: false, hideNativeCursor: false,
    ignoreReducedTransparency: false,
    showBackground: true, floatingSidebars: true, floatingTimeline: false, autoCollapseNav: true,
    navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12,
    expContentVisibility: false, expDisableAnimations: false, expDeferMedia: false, expContainOffscreen: false
  };

  function imageValue(value) {
    if (typeof value !== 'string' || value.length > MAX_IMAGE * 1.4) return '';
    if (!value) return '';
    if (/^data:image\/(png|jpeg|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function clipWatermark(value, max = 80) {
    if (typeof value !== 'string') return '';
    const well = typeof value.toWellFormed === 'function' ? value.toWellFormed() : value.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD');
    return Array.from(well).slice(0, max).join('');
  }
  function normalize(value) {
    const result = { ...DEFAULTS, navHidden: [...DEFAULTS.navHidden], postActionOrder: [...DEFAULTS.postActionOrder], postActionHidden: [...DEFAULTS.postActionHidden], mutedQuotes: [] };
    if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
    for (const [key, fallback] of Object.entries(DEFAULTS)) {
      if (typeof fallback === 'boolean' && typeof value[key] === 'boolean') result[key] = value[key];
    }
    for (const [key, min, max] of [['width', 480, 1100], ['blur', 0, 60], ['opacity', 15, 100], ['backgroundDim', 0, 80], ['sidebarBlur', 0, 60], ['sidebarOpacity', 15, 100], ['navRadius', 0, 32], ['sidebarRadius', 0, 32], ['timelineRadius', 0, 40], ['floatingRadius', 0, 32], ['itemRadius', 0, 24], ['screenshotPad', 0, 80], ['screenshotGap', 0, 40], ['screenshotInnerPad', 0, 24], ['screenshotRadius', 0, 32], ['screenshotCustomAngle', 0, 360]]) {
      if (typeof value[key] === 'number' && Number.isFinite(value[key])) result[key] = Math.min(max, Math.max(min, value[key]));
    }
    if (typeof value.screenshotWidth === 'number' && Number.isFinite(value.screenshotWidth)) {
      result.screenshotWidth = value.screenshotWidth <= 0 ? 0 : Math.min(760, Math.max(380, Math.round(value.screenshotWidth)));
    }
    if ([1, 2, 3].includes(value.screenshotScale)) result.screenshotScale = value.screenshotScale;
    for (const [key, allowed] of Object.entries({language:['auto','en','ja','ko','zh-Hant','zh-Hans'], navLabels:['always','hover','hidden'], timelineMode:['solid','glass','liquid'], sidebarMode:['solid','glass','liquid'], backgroundFit:['cover','contain','repeat'], backgroundPosition:['center','top','bottom'],readingTextTone:['auto','light','dark'],postTimeMode:['relative','absolute','mixed'],screenshotAction:['copy','download','both'],screenshotTheme:SHOT_THEME_KEYS,screenshotCustomCard:['auto','light','dark'],screenshotLayout:['stack','grid','row'],screenshotAspect:['auto','1:1','4:5','16:9','9:16'],screenshotChrome:['none','dots'],screenshotFormat:['png','webp','jpeg'],screenshotWatermarkPos:['off','bl','bc','br'],screenshotQrLogo:['auto','x','twitter','none']})) {
      if (allowed.includes(value[key])) result[key] = value[key];
    }
    for (const colorKey of ['screenshotCustomBg1', 'screenshotCustomBg2']) {
      if (typeof value[colorKey] === 'string' && /^#[0-9a-f]{6}$/i.test(value[colorKey])) result[colorKey] = value[colorKey].toLowerCase();
    }
    if (typeof value.screenshotWatermark === 'string') result.screenshotWatermark = clipWatermark(value.screenshotWatermark);
    if (Array.isArray(value.postActionOrder)) {
      const seen = new Set(), order = [];
      for (const item of value.postActionOrder) {
        if (DEFAULTS.postActionOrder.includes(item) && !seen.has(item)) { seen.add(item); order.push(item); }
      }
      for (const item of DEFAULTS.postActionOrder) {
        if (seen.has(item)) continue;
        if (item === 'grok') {
          const afterShare = order.indexOf('share');
          order.splice(afterShare >= 0 ? afterShare + 1 : order.length, 0, item);
        } else order.push(item);
      }
      result.postActionOrder = order;
    }
    if (Array.isArray(value.postActionHidden)) {
      result.postActionHidden = DEFAULTS.postActionOrder.filter(item => value.postActionHidden.includes(item));
    }
    if (typeof value.downloadFilenameTemplate === 'string') {
      const template = value.downloadFilenameTemplate.trim().slice(0, 200);
      if (template) result.downloadFilenameTemplate = template;
    }
    // 輕量模式 is the second tier; older versions only know the boolean, so a change there wins.
    for (const [tier, lite] of [['liquidTier', 'liquidLite'], ['sidebarTier', 'sidebarLite']]) {
      if (['auto','full','move','lite'].includes(value[tier])) result[tier] = value[tier];
      if (result[lite] !== (result[tier] === 'lite')) result[tier] = result[lite] ? 'lite' : result[tier] === 'lite' ? 'auto' : result[tier];
      result[lite] = result[tier] === 'lite';
    }
    if (Array.isArray(value.navHidden)) result.navHidden = NAV.map(n => n[0]).filter(key => key !== 'more' && value.navHidden.includes(key));
    result.background = imageValue(value.background);
    if (typeof value.customCSS === 'string') result.customCSS = value.customCSS.slice(0, 50000);
    if (typeof value.mutedKeywords === 'string') result.mutedKeywords = value.mutedKeywords.slice(0, 50000);
    if (Array.isArray(value.mutedQuotes)) {
      const seen = new Set();
      for (const post of value.mutedQuotes) {
        if (typeof post?.id !== 'string' || !/^\d{1,25}$/.test(post.id) || seen.has(post.id)) continue;
        seen.add(post.id);
        const author = typeof post.author === 'string' && /^[a-z0-9_]{1,15}$/i.test(post.author) ? post.author : '';
        const time = typeof post.time === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(post.time) ? post.time : '';
        result.mutedQuotes.push({id:post.id,author,time});
      }
      result.mutedQuotes = result.mutedQuotes.slice(-500);
    }
    return result;
  }

  // Only a first install shows the GitHub star prompt: anything already stored means an update.
  try {
    if (GM_getValue(STAR_KEY, null) === null) {
      const used = [KEY, AUDIO_KEY, DOWNLOAD_KEY, SYNC_CONFIG_KEY].some(key => GM_getValue(key, null) !== null);
      GM_setValue(STAR_KEY, used ? 'done' : 'pending');
    }
  } catch {}

  let settings;
  let storageError = '';
  try { settings = normalize(GM_getValue(KEY, DEFAULTS)); }
  catch { settings = normalize(DEFAULTS); storageError = '讀取 Tampermonkey storage 失敗，暫用預設值。'; }
  // Experimental options (keys starting with "exp") stay on this device and can break X's page.
  // The Tampermonkey menu turns them all off without opening the page's own settings, then reloads.
  const EXPERIMENTAL_KEYS=Object.keys(DEFAULTS).filter(key=>/^exp[A-Z]/.test(key));
  // Both menu entries are registered here, first thing, so they work even if the page fails later.
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand(typeof t==='function'?t('menuOpen'):'X 極簡設定',()=>openSettings());
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand(typeof t==='function'?t('menuResetExp'):'X 極簡：關閉所有實驗性功能',()=>{
    try{const stored=normalize(GM_getValue(KEY,DEFAULTS));for(const key of EXPERIMENTAL_KEYS)stored[key]=false;GM_setValue(KEY,stored);}catch{}
    location.reload();
  });
  const validVolume=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1;
  // The wallpaper in use: the saved image stays when it is switched off.
  const shownBackground=()=>settings.showBackground?settings.background:'';
  let videoVolume=null,audioBalance=null,mediaDownloader=null,postScreenshot=null,starPrompt=null;
  try { const value=GM_getValue(AUDIO_KEY,null);if(validVolume(value))videoVolume=value; }
  catch { storageError='讀取影片音量失敗，暫用播放器原始音量。'; }
  let syncMeta=loadSyncMeta(),syncConfig=loadSyncConfig(),syncMessage='';
  const knownVideos=new WeakSet(),videoWrites=new WeakMap();
  const root = document.documentElement;
  // The script starts at document-start: the stylesheet and wallpaper go in before X paints, the rest waits for <body>.
  let initialBackground = '', booted = false;
  let navImage=null,navImageSource='',wallpaperImage=null;
  const style = document.createElement('style');
  style.id = 'xm-style';
  const preStyle = document.createElement('style');
  preStyle.id = 'xm-pre-style';
  const customStyle = document.createElement('style');
  customStyle.id = 'xm-custom-style';
  const wallpaper = document.createElement('div');
  wallpaper.id = 'xm-wallpaper';
  wallpaper.setAttribute('aria-hidden', 'true');
  (document.head || root).append(style, preStyle, customStyle);
  if (document.body) document.body.prepend(wallpaper); else root.append(wallpaper);

