  const EDITOR_UI_KEY = 'x-minimal-editor-ui';
  const SYNC_URL_LABEL_MAP = {
    en: { drive: 'Apps Script /exec URL', webdav: 'Full WebDAV JSON file URL (folder must exist)' },
    ja: { drive: 'Apps Script の /exec URL', webdav: '同期 JSON ファイルの完全な URL（フォルダは事前に作成）' },
    ko: { drive: 'Apps Script /exec URL', webdav: '동기화 JSON 파일 전체 URL (폴더가 미리 존재해야 함)' },
    'zh-Hant': { drive: 'Apps Script 的 /exec 網址', webdav: '同步 JSON 檔案的完整網址（資料夾需已存在）' },
    'zh-Hans': { drive: 'Apps Script 的 /exec 网址', webdav: '同步 JSON 文件的完整网址（文件夹需已存在）' },
  };
  const SYNC_URL_LABEL = new Proxy({}, {
    get(_, prop) {
      const lang = typeof activeLang === 'function' ? activeLang() : 'en';
      return (SYNC_URL_LABEL_MAP[lang] || SYNC_URL_LABEL_MAP.en)[prop] || '';
    },
  });

  // Dedicated launcher host so X's nav/tabbar re-renders never detach the docked workspace.
  const launcherHost = document.createElement('div');
  launcherHost.id = 'xm-launcher';
  launcherHost.dataset.placement = 'menu';
  const launcherShadow = launcherHost.attachShadow({ mode: 'closed' });
  launcherShadow.innerHTML = `<style>
    :host{font:14px/1.5 system-ui,sans-serif;color:var(--xm-text,#0f1419);color-scheme:var(--xm-scheme,light)}
    *{box-sizing:border-box}
    #launcher{display:flex;align-items:center;gap:14px;border:0;border-radius:24px;background:transparent;color:inherit;min-height:44px;padding:10px 12px;max-width:100%;white-space:nowrap;cursor:pointer;font:inherit}
    #launcher:hover{background:var(--xm-hover,#f1f3f4)}
    #launcher:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}
    #launcher svg{width:24px;height:24px;flex:none}
    #launcher span{font-size:20px;line-height:24px}
    :host([data-placement=nav]){display:block;width:100%;align-self:stretch;flex-shrink:0}
    :host([data-placement=nav]) #launcher{color:var(--xm-nav-text,var(--xm-text));border-radius:var(--xm-item-radius,12px);height:48px;min-height:48px;padding:12px 24px;gap:20px}
    :host([data-placement=nav]) #launcher:hover{background:var(--xm-nav-hover,var(--xm-hover))}
    :host([data-placement=nav][data-labels=hidden]) #launcher-label,
    :host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher-label{display:none}
    :host([data-placement=nav][data-labels=hidden]) #launcher,
    :host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher{width:48px;max-width:48px;margin-inline:12px;justify-content:center;padding:12px}
    :host([data-placement=tabbar]){display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:center}
    :host([data-placement=tabbar]) #launcher{width:48px;height:48px;min-height:48px;padding:12px;justify-content:center;border-radius:999px}
    :host([data-placement=tabbar]) #launcher-label{display:none}
    :host([data-placement=menu]) #launcher{display:none}
  </style><button id="launcher" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="12" data-i18n-aria="menuOpen" data-i18n-title="menuOpen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/></svg><span id="launcher-label" data-i18n="launcherLabel"></span></button>`;
  const launcherBtn = launcherShadow.querySelector('#launcher');

  // Docked live-preview visual editor host (closed ShadowRoot protects sync secrets from page scripts).
  const host = document.createElement('div');
  host.id = 'xm-settings';
  const shadow = host.attachShadow({ mode: 'closed' });
  const $ = selector => shadow.querySelector(selector);
  if (document.body) document.body.append(host);

  function loadEditorPrefs() {
    try {
      const raw = GM_getValue(EDITOR_UI_KEY, null);
      if (raw && typeof raw === 'object') {
        const side = raw.side === 'right' ? 'right' : 'left';
        const width = typeof raw.width === 'number' && Number.isFinite(raw.width)
          ? Math.min(480, Math.max(310, Math.round(raw.width))) : 368;
        return { side, width };
      }
    } catch {}
    return { side: 'left', width: 368 };
  }
  function saveEditorPrefs() {
    try { GM_setValue(EDITOR_UI_KEY, { side: ui.side, width: ui.width }); } catch {}
  }

  const ui = {
    ...loadEditorPrefs(),
    open: false,
    collapsed: false,
    tab: 'canvas',     // 'canvas' | 'clean' | 'tools' | 'system'
    zone: 'timeline',  // 'wallpaper' | 'timeline' | 'nav' | 'sidebar' | 'corners'
    picking: false,
    comparing: false,
    savedEnabled: true,
    searchOpen: false,
  };

  const isSettingsOpen = () => ui.open;
  function editorInsets() {
    const vw = document.documentElement.clientWidth || innerWidth || 0;
    const active = ui.open && !ui.collapsed;
    const push = active && vw >= 768;
    const width = push ? Math.min(ui.width, Math.max(310, vw - 420)) : 0;
    return {
      open: ui.open,
      collapsed: ui.collapsed,
      side: ui.side,
      width,
      push,
      leftInset: push && ui.side === 'left' ? width : 0,
      rightInset: push && ui.side === 'right' ? width : 0,
    };
  }

  const SVG = {
    canvas: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5Zm5-2v18M9 11h11',
    clean: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
    tools: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a5 5 0 0 1-6.9 6.9l-6.6 6.6a2.1 2.1 0 0 1-3-3l6.6-6.6a5 5 0 0 1 6.9-6.9l-3.1 3.1Z',
    system: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.1a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V19a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H5a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V5a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H19a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
    pick: 'M4 4l7 16 2.5-6.5L20 11 4 4Z',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.5 4.5',
    close: 'M6 6l12 12M18 6 6 18',
    dockLeft: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm5 0v14',
    dockRight: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm11 0v14',
    collapse: 'M14 6l-6 6 6 6M6 5v14',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Zm9.5-2.75a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5Z',
    eyeOff: 'M3 3l18 18M10.6 10.6a2.75 2.75 0 0 0 3.8 3.8M9.9 5.3A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.3 4.2M6.2 6.8C4 8.5 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9.4 9.4 0 0 0 3.7-.7',
    power: 'M12 3v9m5.6-6.6a8 8 0 1 1-11.2 0',
    chevron: 'M9 6l6 6-6 6',
    sliders: 'M4 7h16M4 17h16M9 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm6 10a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    up: 'M12 19V5m-6 6 6-6 6 6',
    down: 'M12 5v14m6-6-6 6-6-6',
    grip: 'M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01',
  };

  function icon(path, cls = '') {
    return `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'attrs') { for (const [ak, av] of Object.entries(v)) if (av !== undefined && av !== null) node.setAttribute(ak, String(av)); }
      else if (k === 'hidden') node.hidden = Boolean(v);
      else node[k] = v;
    }
    for (const c of children) if (c !== undefined && c !== null && c !== false) node.append(c);
    return node;
  }

  const CSS_TEXT = `
    :host{
      all:initial;
      --bg:var(--xm-panel,#ffffff);
      --fg:var(--xm-text,#0f1419);
      --muted:var(--xm-muted,#536471);
      --accent:#1d9bf0;
      --accent-soft:rgb(29 155 240 / .13);
      --accent-mid:rgb(29 155 240 / .24);
      --live:#00ba7c;
      --warn:#f59e0b;
      --danger:var(--xm-error,#e0245e);
      --line:color-mix(in srgb,var(--fg) 10%,transparent);
      --line-strong:color-mix(in srgb,var(--fg) 18%,transparent);
      --surface:color-mix(in srgb,var(--fg) 3.5%,var(--bg));
      --surface-2:color-mix(in srgb,var(--fg) 6.5%,var(--bg));
      --chrome:color-mix(in srgb,var(--fg) 2%,var(--bg));
      --hover:color-mix(in srgb,var(--fg) 7%,transparent);
      --w:368px;
      font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans JP","Noto Sans KR","PingFang TC",sans-serif;
      color:var(--fg);
      color-scheme:var(--xm-scheme,light);
      -webkit-font-smoothing:antialiased;
    }
    *,*::before,*::after{box-sizing:border-box}
    button,input,textarea{font:inherit;color:inherit}
    button,input[type=checkbox],input[type=radio],input[type=range],summary{cursor:pointer}
    button:focus-visible,input:focus-visible,textarea:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    [hidden]{display:none!important}

    /* Docked WordPress-style full-height inspector */
    #studio{
      position:fixed;top:0;bottom:0;left:0;z-index:2147483050;
      width:var(--w);max-width:min(100vw,480px);
      display:flex;flex-direction:column;
      background:var(--bg);color:var(--fg);
      border-right:1px solid var(--line);
      box-shadow:8px 0 32px rgb(0 0 0 / .11);
      transform:translateX(-100%);opacity:0;pointer-events:none;visibility:hidden;
      transition:transform 240ms cubic-bezier(.22,1,.36,1),opacity 170ms ease,visibility 0s linear 240ms;
      overscroll-behavior:contain;
    }
    #studio[data-side=right]{
      left:auto;right:0;border-right:0;border-left:1px solid var(--line);
      box-shadow:-8px 0 32px rgb(0 0 0 / .11);
      transform:translateX(100%);
    }
    #studio[data-open=true]:not([data-collapsed=true]){
      transform:translateX(0);opacity:1;pointer-events:auto;visibility:visible;
      transition:transform 240ms cubic-bezier(.22,1,.36,1),opacity 160ms ease,visibility 0s;
    }
    #studio[data-resizing=true]{transition:none!important;user-select:none}
    @media(max-width:767px){#studio{width:min(100vw,390px)}}

    /* Resize edge */
    #resizer{position:absolute;top:0;bottom:0;right:-4px;width:8px;cursor:col-resize;z-index:6}
    #studio[data-side=right] #resizer{right:auto;left:-4px}
    #resizer::after{content:"";position:absolute;inset:0 auto 0 3px;width:2px;background:transparent;transition:background-color 140ms}
    #resizer:hover::after,#studio[data-resizing=true] #resizer::after{background:var(--accent)}
    @media(max-width:767px){#resizer{display:none}}

    /* Collapsed floating restore pill (offsets above corner star prompt on right) */
    #expand-pill{
      position:fixed;bottom:16px;left:16px;z-index:2147483050;
      display:none;align-items:center;gap:2px;padding:4px 6px 4px 10px;
      border:1px solid var(--line-strong);border-radius:999px;
      background:var(--bg);color:var(--fg);box-shadow:0 8px 26px rgb(0 0 0 / .18);
      font-size:12.5px;font-weight:700;
    }
    #expand-pill[data-side=right]{left:auto;right:16px;bottom:72px}
    #expand-pill[data-visible=true]{display:inline-flex}
    #expand-btn{display:inline-flex;align-items:center;gap:6px;padding:5px 8px;border:0;border-radius:999px;background:transparent}
    #expand-btn:hover{background:var(--hover)}
    #expand-btn svg{width:15px;height:15px;color:var(--accent)}
    #expand-close{width:26px;height:26px;display:grid;place-items:center;padding:0;border:0;border-radius:999px;background:transparent;color:var(--muted)}
    #expand-close:hover{background:var(--hover);color:var(--fg)}
    #expand-close svg{width:13px;height:13px}

    /* Top utility bar */
    #header{
      flex:none;height:48px;display:flex;align-items:center;gap:6px;
      padding:0 10px;background:var(--chrome);border-bottom:1px solid var(--line);
    }
    .brand{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding-left:2px}
    .brand-dot{width:8px;height:8px;border-radius:50%;background:var(--live);flex:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--live) 20%,transparent)}
    .brand-dot[data-off=true]{background:var(--muted);box-shadow:none}
    .brand h1{margin:0;font-size:14.5px;font-weight:800;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;outline:0}
    .hbtn{
      width:30px;height:30px;flex:none;display:grid;place-items:center;padding:0;
      border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);
      transition:background-color 110ms,color 110ms,border-color 110ms;
    }
    .hbtn:hover{background:var(--hover);color:var(--fg)}
    .hbtn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent-mid);color:var(--accent)}
    .hbtn svg{width:16px;height:16px}

    /* Compare-original / inspect-mode live banners */
    .live-banner{
      flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;
      padding:7px 12px;font-size:12px;font-weight:600;
      border-bottom:1px solid var(--line);
    }
    #compare-banner{background:color-mix(in srgb,var(--warn) 14%,var(--bg));color:var(--fg)}
    #pick-banner{background:var(--accent-soft);color:var(--fg)}
    .live-banner button{
      flex:none;height:24px;padding:0 9px;border:1px solid var(--line-strong);border-radius:6px;
      background:var(--bg);font-size:11.5px;font-weight:700;
    }
    .live-banner button:hover{background:var(--hover)}

    /* Expandable quick search bar */
    #search-bar{
      flex:none;padding:8px 10px;background:var(--chrome);border-bottom:1px solid var(--line);
    }
    #search-box{
      display:flex;align-items:center;gap:7px;height:32px;padding:0 9px;
      border:1px solid var(--line-strong);border-radius:8px;background:var(--bg);color:var(--muted);
    }
    #search-box:focus-within{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)}
    #search-box svg{width:14px;height:14px;flex:none}
    #search{flex:1;min-width:0;border:0;padding:0;background:transparent;color:var(--fg);font-size:12.5px}
    #search:focus-visible{outline:0}
    #search-clear{width:20px;height:20px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:transparent;color:var(--muted)}
    #search-clear:hover{background:var(--hover);color:var(--fg)}
    #search-clear svg{width:12px;height:12px}

    /* 4-Workspace top tabs */
    #tabs{
      flex:none;display:grid;grid-template-columns:repeat(4,1fr);
      background:var(--chrome);border-bottom:1px solid var(--line);
    }
    .tab-btn{
      position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
      height:52px;padding:4px 2px;border:0;background:transparent;color:var(--muted);
      font-size:11.5px;font-weight:600;transition:color 120ms,background-color 120ms;
    }
    .tab-btn:hover{background:var(--hover);color:var(--fg)}
    .tab-btn svg{width:17px;height:17px}
    .tab-btn[aria-selected=true]{color:var(--accent);font-weight:700}
    .tab-btn[aria-selected=true]::after{
      content:"";position:absolute;left:12px;right:12px;bottom:0;height:2.5px;
      border-radius:2px 2px 0 0;background:var(--accent);
    }

    /* Scrollable workspace body */
    #scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:thin}
    form{margin:0;padding:0}
    .ws{display:none;padding:12px 12px 24px}
    .ws[data-active=true]{display:block;animation:ws-in 110ms ease-out both}
    @keyframes ws-in{from{opacity:.78;transform:translateY(2px)}to{opacity:1;transform:translateY(0)}}

    /* Search results overlay */
    #search-results-wrap{padding:8px 10px 20px}
    #search-empty{margin:0;padding:28px 12px;text-align:center;color:var(--muted)}
    .s-hit{
      width:100%;display:flex;align-items:center;gap:8px;padding:8px 10px;
      border:0;border-radius:8px;background:transparent;text-align:left;
    }
    .s-hit:hover{background:var(--hover)}
    .s-hit>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .s-hit strong{font-size:13px;font-weight:600}
    .s-hit small{font-size:11px;color:var(--muted)}
    .s-hit svg{width:14px;height:14px;color:var(--muted);flex:none}

    /* Section block headers */
    .block{margin-bottom:16px}
    .block:last-child{margin-bottom:0}
    .block-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 2px 7px}
    .block-title{margin:0;font-size:11.5px;font-weight:800;letter-spacing:.04em;color:var(--muted)}
    .mini-actions{display:inline-flex;gap:4px}
    .mini-btn{
      height:22px;padding:0 7px;border:1px solid var(--line);border-radius:6px;
      background:var(--surface);color:var(--muted);font-size:11px;font-weight:600;
    }
    .mini-btn:hover{background:var(--hover);color:var(--fg);border-color:var(--line-strong)}

    /* Surface panels */
    .panel{background:var(--surface);border:1px solid var(--line);border-radius:10px;overflow:hidden}
    .panel>*+*{border-top:1px solid var(--line)}
    .pad{padding:10px 12px}
    .note{margin:6px 2px 0;font-size:11.5px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}
    .note:empty{display:none}
    .inote{margin:0;padding:8px 12px;font-size:11.5px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}
    .inote:empty{display:none}
    .danger{color:var(--danger)}

    /* Visual Style Variation Cards */
    .style-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .style-card{
      display:flex;flex-direction:column;gap:6px;padding:8px;
      border:1px solid var(--line);border-radius:10px;
      background:var(--surface);text-align:left;
      transition:border-color 120ms,transform 120ms,background-color 120ms;
    }
    .style-card:hover{border-color:var(--accent);background:var(--accent-soft);transform:translateY(-1px)}
    .style-thumb{
      height:46px;border-radius:7px;border:1px solid var(--line-strong);
      background:var(--bg);padding:5px;display:flex;gap:4px;overflow:hidden;position:relative;
    }
    .st-bar{border-radius:4px;background:var(--surface-2);display:flex;flex-direction:column;gap:3px;padding:4px 3px}
    .st-bar i{display:block;height:3px;border-radius:2px;background:var(--line-strong)}
    .st-main{flex:1;border-radius:4px;background:var(--surface);border:1px solid var(--line);display:flex;flex-direction:column;gap:4px;padding:5px}
    .st-main i{display:block;height:3px;border-radius:2px;background:var(--line-strong)}
    .st-main i.hi{width:60%;background:var(--accent)}
    .style-card[data-preset=glass] .style-thumb{background:linear-gradient(135deg,#1d9bf0 0%,#7856ff 55%,#f91880 100%)}
    .style-card[data-preset=glass] .st-bar,
    .style-card[data-preset=glass] .st-main{background:rgb(255 255 255 / .34);border-color:rgb(255 255 255 / .55);border-radius:6px;backdrop-filter:blur(4px)}
    .style-card[data-preset=glass] i{background:rgb(255 255 255 / .75)}
    @media(prefers-reduced-transparency:reduce){
      .style-card[data-preset=glass] .st-bar,
      .style-card[data-preset=glass] .st-main{backdrop-filter:none;background:rgb(255 255 255 / .78)}
    }
    .style-card[data-preset=native] .style-thumb{padding:0 5px;gap:0;background:var(--bg)}
    .style-card[data-preset=native] .st-bar{border-radius:0;background:transparent;padding:6px 4px}
    .style-card[data-preset=native] .st-main{border-radius:0;border-top:0;border-bottom:0;background:transparent}
    .style-card strong{font-size:12.5px;font-weight:700;line-height:16px}
    .style-card small{font-size:11px;line-height:14px;color:var(--muted)}

    /* Interactive Mini-Wireframe Zone Selector */
    #wireframe{
      padding:10px;border:1px solid var(--line);border-radius:12px;
      background:var(--surface);display:flex;flex-direction:column;gap:8px;
    }
    #wf-stage{
      position:relative;height:94px;border-radius:8px;overflow:hidden;
      border:1px solid var(--line-strong);
      background:var(--bg) center/cover no-repeat;
      display:grid;grid-template-columns:56px 1fr 66px;gap:6px;padding:8px;
    }
    #wf-stage::before{
      content:"";position:absolute;inset:0;pointer-events:none;
      background:rgb(0 0 0 / var(--wf-dim,0));
    }
    .wf-zone{
      position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
      border:1.5px solid var(--line-strong);border-radius:7px;
      background:color-mix(in srgb,var(--bg) 84%,transparent);
      backdrop-filter:blur(6px);padding:4px;text-align:center;
      transition:border-color 120ms,background-color 120ms,opacity 120ms,transform 120ms;
    }
    .wf-zone:hover{border-color:var(--accent)}
    .wf-zone[aria-pressed=true]{
      border-color:var(--accent);
      background:color-mix(in srgb,var(--accent) 18%,var(--bg));
      box-shadow:0 0 0 2px var(--accent-soft);
    }
    .wf-zone[data-hidden-zone=true]{border-style:dashed;opacity:.55}
    .wf-zone strong{font-size:11.5px;font-weight:700;line-height:14px}
    .wf-zone small{font-size:10px;color:var(--muted);line-height:12px}
    #wf-pills{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
    .wf-pill{
      height:27px;padding:0 4px;border:1px solid var(--line);border-radius:7px;
      background:var(--bg);color:var(--muted);font-size:11.5px;font-weight:600;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    }
    .wf-pill:hover{color:var(--fg);background:var(--hover)}
    .wf-pill[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:700}

    .zone-pane{display:none}
    .zone-pane[data-active=true]{display:block;animation:ws-in 140ms ease-out}

    /* Wallpaper Dropzone */
    #dropzone{
      display:flex;align-items:center;gap:10px;padding:10px 12px;
      border:1.5px dashed transparent;transition:border-color 120ms,background-color 120ms;
    }
    #dropzone[data-drag=true]{border-color:var(--accent);background:var(--accent-soft)}
    #image-thumb{
      width:74px;height:50px;flex:none;border:1px solid var(--line-strong);border-radius:8px;
      background:var(--bg) center/cover no-repeat;
    }
    #wp-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
    #image-state{font-size:12.5px;font-weight:700}
    #wp-info small{font-size:11px;color:var(--muted)}

    /* Segmented Pills */
    .seg{margin:0;padding:10px 12px;border:0}
    .seg>legend{float:left;width:100%;padding:0 0 7px;margin:0;font-size:12px;font-weight:700;color:var(--fg)}
    .seg-bar{clear:both;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:8px;background:var(--surface-2)}
    .seg-bar.wrap-grid{grid-auto-flow:row;grid-template-columns:repeat(3,1fr)}
    .seg-opt{
      position:relative;display:flex;align-items:center;justify-content:center;min-height:28px;padding:4px 6px;
      border-radius:6px;font-size:12px;font-weight:600;color:var(--muted);text-align:center;cursor:pointer;
    }
    .seg-opt input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .seg-opt:hover{color:var(--fg)}
    .seg-opt:has(input:checked){background:var(--bg);color:var(--fg);font-weight:700;box-shadow:0 1px 3px rgb(0 0 0 / .14),0 0 0 1px var(--line)}
    .seg-opt:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:1px}
    .seg-hint{margin:6px 0 0;font-size:11px;line-height:15px;color:var(--muted)}

    /* Compact Radio List */
    .rlist{margin:0;padding:0;border:0}
    .rlist>legend{float:left;width:100%;padding:8px 12px 4px;margin:0;font-size:11.5px;font-weight:700;color:var(--muted)}
    .rlist-body{clear:both;display:flex;flex-direction:column}
    .rrow{display:flex;align-items:center;gap:10px;padding:7px 12px;cursor:pointer}
    .rrow:hover{background:var(--hover)}
    .rrow>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .rrow strong{font-size:12.5px;font-weight:600}
    .rrow small{font-size:11px;color:var(--muted)}
    .rrow input{
      appearance:none;width:16px;height:16px;flex:none;margin:0;
      display:grid;place-items:center;border:1.8px solid var(--muted);border-radius:50%;
    }
    .rrow input::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--accent);transform:scale(0);transition:transform 120ms}
    .rrow input:checked{border-color:var(--accent)}
    .rrow input:checked::before{transform:scale(1)}

    /* Filter / Feature Toggle Chips Wall */
    .chip-wall{display:flex;flex-wrap:wrap;gap:6px;padding:10px}
    .chip{
      position:relative;display:inline-flex;align-items:center;gap:5px;
      min-height:30px;padding:5px 10px;
      border:1px solid var(--line-strong);border-radius:999px;
      background:var(--bg);color:var(--muted);font-size:12px;font-weight:600;
      cursor:pointer;transition:background-color 110ms,border-color 110ms,color 110ms;
    }
    .chip input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .chip:hover{border-color:var(--accent);color:var(--fg)}
    .chip .dot{width:6px;height:6px;border-radius:50%;background:var(--line-strong);transition:background-color 110ms}
    .chip:has(input:checked){background:var(--accent-soft);border-color:var(--accent);color:var(--fg)}
    .chip:has(input:checked) .dot{background:var(--accent)}
    .chip[data-mode=hide]:has(input:checked){background:color-mix(in srgb,var(--danger) 12%,var(--bg));border-color:color-mix(in srgb,var(--danger) 55%,transparent);color:var(--fg)}
    .chip[data-mode=hide]:has(input:checked) .dot{background:var(--danger)}
    .chip:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:1px}
    .chip:has(input:disabled){opacity:.45;cursor:default}

    /* Post Action Bar Order List */
    #action-order-list{list-style:none;margin:0;padding:6px;display:flex;flex-direction:column;gap:4px}
    .act-item{
      display:flex;align-items:center;gap:8px;padding:6px 8px;
      border:1px solid var(--line);border-radius:8px;background:var(--bg);
      cursor:grab;user-select:none;transition:border-color 110ms,background-color 110ms;
    }
    .act-item:active{cursor:grabbing}
    .act-item[data-dragging=true]{opacity:.45}
    .act-item[data-over=true]{border-color:var(--accent);background:var(--accent-soft)}
    .act-item[data-hidden=true]{border-style:dashed;background:color-mix(in srgb,var(--surface) 60%,transparent)}
    .act-item[data-hidden=true] .act-name{color:var(--muted);text-decoration:line-through}
    .act-grip{display:grid;place-items:center;color:var(--muted);width:16px;height:16px;flex:none}
    .act-grip svg{width:14px;height:14px}
    .act-name{flex:1;min-width:0;font-size:12.5px;font-weight:600}
    .act-idx{font-size:11px;color:var(--muted);font-variant-numeric:tabular-nums;min-width:16px;text-align:center}
    .act-move,.act-vis{
      width:24px;height:24px;display:grid;place-items:center;padding:0;
      border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--muted);
    }
    .act-move:hover:not(:disabled),.act-vis:hover{border-color:var(--accent);color:var(--fg);background:var(--hover)}
    .act-vis[aria-pressed=true]{border-color:color-mix(in srgb,var(--accent) 45%,var(--line));color:var(--accent);background:var(--accent-soft)}
    .act-move:disabled{opacity:.35;cursor:default}
    .act-move svg,.act-vis svg{width:13px;height:13px}

    /* Switch rows */
    .sw-row{display:flex;align-items:center;gap:10px;min-height:40px;padding:8px 12px;cursor:pointer}
    .sw-row:hover{background:var(--hover)}
    .sw-row:has(input:disabled){opacity:.45;cursor:default}
    .sw-copy{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
    .sw-title{font-size:13px;font-weight:600;line-height:17px}
    .sw-desc{font-size:11px;line-height:15px;color:var(--muted)}
    input.sw{
      appearance:none;position:relative;flex:0 0 32px;width:32px;height:18px;margin:0;
      border:0;border-radius:999px;background:color-mix(in srgb,var(--fg) 24%,transparent);
      transition:background-color 150ms;
    }
    input.sw::before{
      content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;
      border-radius:50%;background:#fff;box-shadow:0 1px 2px rgb(0 0 0 / .28);
      transition:transform 150ms cubic-bezier(.22,1,.36,1);
    }
    input.sw:checked{background:var(--accent)}
    input.sw:checked::before{transform:translateX(14px)}

    /* Sliders */
    .sl-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:6px 8px;padding:9px 12px}
    .sl-row:has(input:disabled){opacity:.45}
    .sl-label{grid-column:1;grid-row:1;font-size:12.5px;font-weight:600}
    .sl-row input[type=range]{grid-column:1/-1;grid-row:2;width:100%;margin:0;height:18px;accent-color:var(--accent)}
    .sl-row output{
      grid-column:2;grid-row:1;padding:2px 7px;border-radius:6px;
      background:var(--bg);border:1px solid var(--line);
      font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;cursor:pointer;
    }
    .sl-row output:hover{border-color:var(--accent);color:var(--accent)}
    .quick-pills{display:flex;gap:5px;flex-wrap:wrap;padding:0 12px 10px}
    .qpill{
      height:24px;padding:0 8px;border:1px solid var(--line);border-radius:6px;
      background:var(--bg);color:var(--muted);font-size:11px;font-weight:600;
    }
    .qpill:hover{border-color:var(--accent);color:var(--fg)}
    .qpill[data-active=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}

    /* Nav items compact 3-col matrix */
    #nav-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:10px}
    .nav-tile{
      position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;
      padding:8px 4px;border:1px solid var(--line);border-radius:8px;
      background:var(--bg);color:var(--muted);text-align:center;cursor:pointer;
    }
    .nav-tile input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .nav-tile svg{width:18px;height:18px}
    .nav-tile span{font-size:11px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .nav-tile:hover{background:var(--hover)}
    .nav-tile:has(input:checked){border-color:var(--accent);background:var(--accent-soft);color:var(--fg)}
    .nav-tile:has(input:checked) svg{color:var(--accent)}
    .nav-tile:has(input:disabled){opacity:.55;cursor:default}

    /* Inputs, textareas, token pills */
    .field{display:flex;flex-direction:column;gap:6px;padding:10px 12px}
    .field>.field-label{font-size:12px;font-weight:700}
    .field small{font-size:11px;line-height:15px;color:var(--muted)}
    input[type=url],input[type=text],input[type=password],textarea{
      width:100%;height:34px;padding:0 10px;border:1px solid var(--line-strong);border-radius:8px;
      background:var(--bg);color:var(--fg);font-size:12.5px;
    }
    input[type=url]:focus-visible,input[type=text]:focus-visible,input[type=password]:focus-visible,textarea:focus-visible{
      outline:0;border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft);
    }
    textarea{height:auto;min-height:104px;padding:8px 10px;resize:vertical;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
    .row-inline,.url-row{display:flex;gap:6px;align-items:center}
    .row-inline input,.url-row input{flex:1;min-width:0}
    .token-bar{display:flex;flex-wrap:wrap;gap:4px}
    .token-btn{
      height:22px;padding:0 6px;border:1px solid var(--line);border-radius:5px;
      background:var(--bg);color:var(--accent);font:600 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
    }
    .token-btn:hover{background:var(--accent-soft);border-color:var(--accent)}

    /* Buttons & collapsible accordion */
    .btn-row{display:flex;gap:6px;flex-wrap:wrap;padding:9px 12px}
    .btn-row:not(:has(button:not([hidden]))){display:none}
    .action{
      height:30px;padding:0 11px;border:1px solid var(--line-strong);border-radius:7px;
      background:var(--bg);color:var(--fg);font-size:12px;font-weight:700;white-space:nowrap;
    }
    .action:hover{background:var(--hover)}
    .action:disabled{opacity:.45;cursor:default}
    .action.primary{background:var(--accent);border-color:var(--accent);color:#fff}
    .action.danger{color:var(--danger);border-color:color-mix(in srgb,var(--danger) 40%,transparent)}
    .action.danger:hover{background:color-mix(in srgb,var(--danger) 10%,transparent)}

    details.acc{border:1px solid var(--line);border-radius:10px;background:var(--surface);overflow:hidden}
    details.acc>summary{
      list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;
      padding:10px 12px;font-size:12.5px;font-weight:700;
    }
    details.acc>summary::-webkit-details-marker{display:none}
    details.acc>summary:hover{background:var(--hover)}
    details.acc>summary .badge{
      margin-left:auto;padding:1px 7px;border-radius:999px;background:var(--bg);border:1px solid var(--line);
      font-size:11px;font-weight:600;color:var(--muted);
    }
    details.acc>summary .badge:empty{display:none}
    details.acc>summary svg{width:14px;height:14px;color:var(--muted);transition:transform 140ms}
    details.acc[open]>summary svg{transform:rotate(90deg)}
    details.acc>.acc-body{border-top:1px solid var(--line)}
    details.acc>.acc-body>*+*{border-top:1px solid var(--line)}

    /* Quick Screenshot Live Preview & Detailed Style Controls */
    .shot-section-group{display:flex;flex-direction:column;gap:12px;margin-bottom:16px}
    .shot-section-group>.block{margin-bottom:0}
    .shot-sticky-preview{
      position:sticky;top:6px;z-index:6;
      border-radius:10px;border:1px solid var(--line-strong);
      background:color-mix(in srgb,var(--surface) 94%,var(--bg));
      backdrop-filter:blur(10px);box-shadow:0 6px 18px rgb(0 0 0 / .12);
    }
    .shot-preview-box{padding:9px 11px;display:flex;flex-direction:column;gap:6px}
    .shot-preview-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:700;color:var(--muted)}
    .shot-preview-meta{padding:1px 6px;border-radius:999px;background:var(--bg);border:1px solid var(--line);font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--fg)}
    .shot-preview-stage{
      border-radius:8px;border:1px solid var(--line-strong);overflow:hidden;
      background:repeating-conic-gradient(color-mix(in srgb,var(--fg) 7%,transparent) 0% 25%,transparent 0% 50%) 50%/12px 12px;
      display:flex;align-items:center;justify-content:center;min-height:108px;padding:4px;
    }
    .shot-mini-canvas{
      width:100%;max-height:178px;box-sizing:border-box;border-radius:6px;
      display:flex;flex-direction:column;align-items:center;justify-content:center;
      transition:background 140ms,padding 120ms;position:relative;overflow:hidden;
    }
    .shot-mini-cards{
      width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;
    }
    .shot-mini-cards[data-layout=grid],.shot-mini-cards[data-layout=row]{
      flex-direction:row;align-items:stretch;
    }
    .shot-mini-card{
      width:100%;max-width:250px;min-width:0;flex:1;overflow:hidden;box-sizing:border-box;
      transition:border-radius 120ms,box-shadow 120ms,border-color 120ms,background-color 120ms;
    }
    .shot-mini-dots{height:14px;padding:0 7px;display:flex;align-items:center;gap:4px;border-bottom:1px solid rgb(128 128 128 / .2)}
    .shot-mini-dots i{display:block;width:5px;height:5px;border-radius:50%}
    .shot-mini-body{display:flex;flex-direction:column;gap:4.5px;box-sizing:border-box}
    .shot-mini-head{display:flex;align-items:center;gap:5px}
    .shot-mini-ava{width:16px;height:16px;border-radius:50%;flex:none;background:linear-gradient(135deg,#1d9bf0,#7856ff)}
    .shot-mini-ava[data-anon=a]{background:#3b82f6}
    .shot-mini-ava[data-anon=b]{background:#8b5cf6}
    .shot-mini-names{display:flex;align-items:baseline;gap:4px;min-width:0;font-size:10px;line-height:1.2;overflow:hidden}
    .shot-mini-names strong{font-weight:700;white-space:nowrap}
    .shot-mini-names span{opacity:.65;font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .shot-mini-text{display:flex;flex-direction:column;gap:3px}
    .shot-mini-text i{display:block;height:3.5px;border-radius:2px;background:currentColor;opacity:.22}
    .shot-mini-text i:last-child{width:68%}
    .shot-mini-media{height:24px;border-radius:4px;background:linear-gradient(135deg,rgb(29 155 240 / .28),rgb(120 86 255 / .28));border:1px solid rgb(128 128 128 / .18)}
    .shot-mini-quote{padding:3.5px 5px;border-radius:4px;border:1px solid rgb(128 128 128 / .24);display:flex;flex-direction:column;gap:2px}
    .shot-mini-quote i{display:block;height:3px;width:55%;border-radius:2px;background:currentColor;opacity:.25}
    .shot-mini-metrics{display:flex;justify-content:space-between;padding-top:1px;opacity:.45}
    .shot-mini-metrics i{display:block;width:12px;height:3px;border-radius:2px;background:currentColor}
    .shot-mini-footer{width:100%;box-sizing:border-box;margin-top:4px;padding:4px 7px;display:flex;align-items:center;justify-content:space-between;gap:6px;border-top:1px solid rgb(128 128 128 / .2);font-size:9px;opacity:.88;border-radius:4px}
    .shot-mini-qr{position:relative;width:16px;height:16px;border-radius:2px;background:#fff;padding:1.5px;box-sizing:border-box;display:grid;grid-template-columns:repeat(3,1fr);gap:1px}
    .shot-mini-qr i{display:block;background:#000}
    .shot-mini-qr-logo{position:absolute;inset:3px;border-radius:2px;background:#fff;display:grid;place-items:center}
    .shot-mini-qr-logo svg{width:8px;height:8px;display:block}
    .shot-mini-wm{width:100%;box-sizing:border-box;padding:3px 6px 0;font-size:9px;font-weight:700;display:flex;opacity:.84;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .shot-mini-note{margin:0;font-size:10.5px;line-height:14px;color:var(--muted)}
    .shot-mini-note:empty{display:none}

    .shot-presets-row{padding:8px 12px 10px;display:flex;flex-direction:column;gap:6px}
    .shot-subhead{font-size:11.5px;font-weight:700;color:var(--fg)}
    .shot-preset-pills{display:flex;flex-wrap:wrap;gap:5px}
    .shot-swatch-sec{padding:10px 12px;display:flex;flex-direction:column;gap:7px}
    .shot-swatches{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
    .shot-swatch{
      position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 4px;
      border:1.5px solid var(--line-strong);border-radius:8px;background:var(--bg);
      font-size:10.5px;font-weight:600;color:var(--muted);cursor:pointer;min-width:0;
    }
    .shot-swatch input{position:absolute;opacity:0;width:1px;height:1px;margin:0}
    .shot-swatch>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .shot-swatch:hover{border-color:var(--accent);color:var(--fg)}
    .shot-swatch:has(input:checked){border-color:var(--accent);background:var(--accent-soft);color:var(--fg);font-weight:700}
    .shot-swatch:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:1px}
    .shot-sw-chip{width:100%;height:19px;border-radius:4px;border:1px solid rgb(128 128 128 / .25)}
    .shot-sw-chip.checker{background:repeating-conic-gradient(rgb(128 128 128 / .25) 0% 25%,transparent 0% 50%) 50%/8px 8px}
    .shot-custom-box{border-top:1px solid var(--line);background:color-mix(in srgb,var(--fg) 2%,transparent)}
    .shot-color-row{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 12px}
    .shot-color-field{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;font-weight:600}
    .shot-color-field input[type=color]{width:36px;height:24px;padding:1px;border:1px solid var(--line-strong);border-radius:6px;background:var(--bg);cursor:pointer}
    .sl-row-head{grid-column:1/-1;grid-row:1;display:flex;align-items:center;justify-content:space-between;gap:6px}
    .sl-row-right{display:inline-flex;align-items:center;gap:5px}
    .shot-width-auto{
      height:20px;padding:0 6px;border:1px solid var(--line);border-radius:5px;
      background:var(--bg);color:var(--muted);font-size:10.5px;font-weight:700;
    }
    .shot-width-auto[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}

    /* Muted quotes & download history */
    #muted-quotes:empty,#download-history:empty{display:none}
    #muted-quotes .url-row{padding:8px 12px;justify-content:space-between}
    #muted-quotes a{color:inherit;font-size:12px;overflow-wrap:anywhere;text-decoration:none}
    #muted-quotes a:hover{text-decoration:underline}
    #download-history{list-style:none;margin:0;padding:0}
    #download-history>li{display:flex;flex-direction:column;gap:4px;padding:9px 12px;overflow-wrap:anywhere}
    #download-history>li+li{border-top:1px solid var(--line)}
    #download-history a{color:inherit;font-size:12.5px;font-weight:700;text-decoration:none}
    #download-history>li>span,#download-history details{font-size:11.5px;color:var(--muted)}
    #download-history details ul{margin:4px 0 0;padding-left:16px}
    #download-history .history-remove{align-self:flex-start;padding:2px 0;border:0;background:none;font-size:11.5px;color:var(--danger);text-decoration:underline}

    /* Cloud CSS review box */
    #css-pending{margin:10px 12px;padding:10px;border:1px solid var(--danger);border-radius:8px;background:color-mix(in srgb,var(--danger) 6%,var(--bg))}
    #css-pending pre{max-height:150px;overflow:auto;margin:6px 0 0;padding:8px;border-radius:6px;background:var(--bg);border:1px solid var(--line);font:11px/1.45 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}

    /* Search jump highlight */
    @keyframes flash{0%{box-shadow:inset 0 0 0 2px var(--accent);background:var(--accent-soft)}100%{box-shadow:inset 0 0 0 2px transparent;background:transparent}}
    .flash{animation:flash 1.1s ease-out}

    /* Status & Bottom Toolbar */
    #status{flex:none;padding:6px 12px;border-top:1px solid var(--line);background:var(--surface);font-size:11.5px;color:var(--muted);overflow-wrap:anywhere}
    #status:empty{display:none}
    #footer{
      flex:none;height:44px;display:flex;align-items:center;gap:6px;
      padding:0 8px calc(env(safe-area-inset-bottom,0px));
      background:var(--chrome);border-top:1px solid var(--line);
    }
    .fbtn{
      display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;
      border:1px solid transparent;border-radius:7px;background:transparent;color:var(--muted);
      font-size:11.5px;font-weight:700;white-space:nowrap;
    }
    .fbtn:hover{background:var(--hover);color:var(--fg)}
    .fbtn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent-mid);color:var(--accent)}
    .fbtn.power[aria-pressed=true]{background:color-mix(in srgb,var(--live) 15%,transparent);border-color:color-mix(in srgb,var(--live) 35%,transparent);color:var(--live)}
    .fbtn svg{width:14px;height:14px}
    #studio[data-side=right] #collapse-btn svg{transform:scaleX(-1)}
    .fspacer{flex:1}
    #dock-group{display:inline-flex;gap:2px;padding:2px;border-radius:7px;background:var(--surface-2)}
    #dock-group button{
      display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;
      border:0;border-radius:5px;background:transparent;color:var(--muted);font-size:11px;font-weight:700;
    }
    #dock-group button svg{width:13px;height:13px}
    #dock-group button[aria-pressed=true]{background:var(--bg);color:var(--fg);box-shadow:0 1px 2px rgb(0 0 0 / .14),0 0 0 1px var(--line)}

    @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}
  `;

  shadow.innerHTML = `<style>${CSS_TEXT}</style>
    <aside id="studio" role="region" data-i18n-aria="studioTitle" data-open="false" data-collapsed="false" data-side="${ui.side}">
      <div id="resizer" data-lg-cursor="off" aria-hidden="true"></div>
      <header id="header">
        <div class="brand">
          <span class="brand-dot" id="brand-dot"></span>
          <h1 id="studio-title" tabindex="-1" data-i18n="studioTitle"></h1>
        </div>
        <button id="pick-btn" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="pickTooltip" data-i18n-aria="pickTooltip">${icon(SVG.pick)}</button>
        <button id="compare-btn" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="compareTooltip" data-i18n-aria="compareTooltip">${icon(SVG.eye)}</button>
        <button id="search-toggle" class="hbtn" type="button" aria-pressed="false" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-title="searchTooltip" data-i18n-aria="searchTooltip">${icon(SVG.search)}</button>
        <button id="close" class="hbtn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="7" data-i18n-aria="closeTooltip" data-i18n-title="closeTooltip">${icon(SVG.close)}</button>
      </header>
      <div id="compare-banner" class="live-banner" hidden>
        <span data-i18n="compareBanner"></span>
        <button id="compare-exit" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="6" data-i18n="compareExit"></button>
      </div>
      <div id="pick-banner" class="live-banner" hidden>
        <span data-i18n="pickBanner"></span>
        <button id="pick-exit" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="6" data-i18n="pickExit"></button>
      </div>
      <div id="search-bar" hidden>
        <label id="search-box" data-lg-cursor="off">
          ${icon(SVG.search)}
          <input id="search" type="search" data-i18n-placeholder="searchPlaceholder" data-i18n-aria="searchTooltip" autocomplete="off" spellcheck="false">
          <button id="search-clear" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999" hidden>${icon(SVG.close)}</button>
        </label>
      </div>
      <nav id="tabs" role="tablist">
        <button id="tab-canvas" class="tab-btn" role="tab" type="button" data-tab="canvas" aria-controls="ws-canvas" aria-selected="true" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.canvas)}<span data-i18n="tabCanvas"></span></button>
        <button id="tab-clean" class="tab-btn" role="tab" type="button" data-tab="clean" aria-controls="ws-clean" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.clean)}<span data-i18n="tabClean"></span></button>
        <button id="tab-tools" class="tab-btn" role="tab" type="button" data-tab="tools" aria-controls="ws-tools" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.tools)}<span data-i18n="tabTools"></span></button>
        <button id="tab-system" class="tab-btn" role="tab" type="button" data-tab="system" aria-controls="ws-system" aria-selected="false" data-lg-cursor="highlight" data-lg-cursor-radius="8">${icon(SVG.system)}<span data-i18n="tabSystem"></span></button>
      </nav>
      <div id="scroll">
        <div id="search-results-wrap" hidden>
          <div id="search-results"></div>
          <p id="search-empty" hidden></p>
        </div>
        <form id="editor-form">
          <div id="ws-canvas" class="ws" role="tabpanel" aria-labelledby="tab-canvas" data-ws="canvas" data-active="true"></div>
          <div id="ws-clean" class="ws" role="tabpanel" aria-labelledby="tab-clean" data-ws="clean" data-active="false"></div>
          <div id="ws-tools" class="ws" role="tabpanel" aria-labelledby="tab-tools" data-ws="tools" data-active="false"></div>
          <div id="ws-system" class="ws" role="tabpanel" aria-labelledby="tab-system" data-ws="system" data-active="false"></div>
        </form>
      </div>
      <div id="status" role="status" aria-live="polite"></div>
      <footer id="footer">
        <button id="collapse-btn" class="fbtn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="7">${icon(SVG.collapse)}<span data-i18n="collapse"></span></button>
        <button id="power-btn" class="fbtn power" type="button" aria-pressed="true" data-lg-cursor="highlight" data-lg-cursor-radius="7">${icon(SVG.power)}<span id="power-label"></span></button>
        <span class="fspacer"></span>
        <div id="dock-group" role="group">
          <button id="dock-left" type="button" aria-pressed="${ui.side === 'left'}" data-lg-cursor="highlight" data-lg-cursor-radius="5">${icon(SVG.dockLeft)}<span data-i18n="dockLeft"></span></button>
          <button id="dock-right" type="button" aria-pressed="${ui.side === 'right'}" data-lg-cursor="highlight" data-lg-cursor-radius="5">${icon(SVG.dockRight)}<span data-i18n="dockRight"></span></button>
        </div>
      </footer>
    </aside>
    <div id="expand-pill" data-visible="false" data-side="${ui.side}">
      <button id="expand-btn" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999">${icon(SVG.sliders)}<span data-i18n="expand"></span></button>
      <button id="expand-close" type="button" data-lg-cursor="highlight" data-lg-cursor-radius="999" data-i18n-aria="closeTooltip" data-i18n-title="closeTooltip">${icon(SVG.close)}</button>
    </div>`;

  const studio = $('#studio');
  const expandPill = $('#expand-pill');
  const scrollEl = $('#scroll');
  const searchInput = $('#search');
  const searchBar = $('#search-bar');
  const searchClear = $('#search-clear');
  const searchWrap = $('#search-results-wrap');
  const searchResults = $('#search-results');
  const searchEmpty = $('#search-empty');
  const editorForm = $('#editor-form');
  const wsCanvas = $('[data-ws="canvas"]');
  const wsClean = $('[data-ws="clean"]');
  const wsTools = $('[data-ws="tools"]');
  const wsSystem = $('[data-ws="system"]');

  // Prevent dropping files outside #dropzone from navigating the tab away (Claude Opus L2).
  for (const type of ['dragover', 'drop']) {
    studio.addEventListener(type, ev => {
      if (!ev.target.closest?.('#dropzone')) ev.preventDefault();
    });
  }

  // --- Reusable Localized Builders ---
  function chip(key, labelKey, opts = {}) {
    const input = el('input', { type: 'checkbox', dataset: { key }, id: opts.id });
    return el('label', {
      className: 'chip',
      dataset: {
        mode: opts.mode || 'on',
        lgCursor: 'highlight',
        lgCursorRadius: '999',
        searchKey: labelKey,
        searchExtra: `${opts.keywords || ''} ${key}`,
      },
    }, input, el('span', { className: 'dot' }), el('span', { className: 'chip-text', dataset: { i18n: labelKey } }));
  }

  function sw(key, titleKey, descKey = '', extra = {}) {
    const input = el('input', {
      type: 'checkbox',
      className: 'sw',
      id: extra.id,
      dataset: key ? { key } : undefined,
      attrs: extra.describedby ? { 'aria-describedby': extra.describedby } : undefined,
    });
    return el('label', {
      className: 'sw-row',
      id: extra.rowId,
      hidden: extra.hidden,
      dataset: {
        lgCursor: 'off',
        searchKey: titleKey,
        searchExtra: `${descKey} ${key || extra.id || ''}`,
      },
    }, el('span', { className: 'sw-copy' },
      el('span', { className: 'sw-title', dataset: { i18n: titleKey } }),
      descKey ? el('small', { className: 'sw-desc', dataset: { i18n: descKey } }) : null
    ), input);
  }

  function slider(key, labelKey, min, max, step = 1, extra = {}) {
    const input = el('input', {
      type: 'range',
      id: extra.id,
      min: String(min),
      max: String(max),
      step: String(step),
      dataset: key ? { key, lgCursor: 'off' } : { lgCursor: 'off' },
    });
    const out = el('output', {
      dataset: key ? { i18nTitle: 'dblReset', lgCursor: 'highlight', lgCursorRadius: '6' } : { lgCursor: 'off' },
    });
    if (key) {
      out.addEventListener('dblclick', ev => {
        if (!ev.isTrusted || input.disabled) return;
        ev.preventDefault();
        commit({ ...settings, [key]: DEFAULTS[key] });
      });
    }
    return el('label', {
      className: 'sl-row',
      id: extra.rowId,
      hidden: extra.hidden,
      dataset: {
        ...(extra.rowDataset || {}),
        lgCursor: 'off',
        searchKey: labelKey,
        searchExtra: key || extra.id || '',
      },
    }, el('span', { className: 'sl-label', dataset: { i18n: labelKey } }), input, out);
  }

  function seg(name, legendKey, options, opts = {}) {
    const bar = el('div', { className: `seg-bar${opts.wrapGrid ? ' wrap-grid' : ''}` });
    for (const [value, textOrKey, rawText] of options) {
      const spanProps = rawText ? { text: textOrKey } : { dataset: { i18n: textOrKey } };
      bar.append(el('label', { className: 'seg-opt', dataset: { lgCursor: 'highlight', lgCursorRadius: '6' } },
        el('input', { type: 'radio', name, value, dataset: opts.dataKey ? { key: opts.dataKey } : opts.combo ? { combo: opts.combo } : undefined }),
        el('span', spanProps)
      ));
    }
    return el('fieldset', {
      className: 'seg',
      dataset: {
        searchKey: legendKey,
        searchExtra: `${options.map(o => o[0]).join(' ')} ${opts.dataKey || opts.combo || name}`,
      },
    }, el('legend', { dataset: { i18n: legendKey } }), bar, opts.hintKey ? el('p', { className: 'seg-hint', dataset: { i18n: opts.hintKey } }) : null);
  }

  function radioList(name, legendKey, options, opts = {}) {
    const body = el('div', { className: 'rlist-body' });
    for (const [value, titleKey, descKey] of options) {
      body.append(el('label', { className: 'rrow', dataset: { lgCursor: 'off' } },
        el('span', {},
          el('strong', { dataset: { i18n: titleKey } }),
          descKey ? el('small', { dataset: { i18n: descKey } }) : null
        ),
        el('input', { type: 'radio', name, value, dataset: opts.dataKey ? { key: opts.dataKey } : undefined })
      ));
    }
    return el('fieldset', {
      className: 'rlist',
      attrs: opts.describedby ? { 'aria-describedby': opts.describedby } : undefined,
      dataset: {
        searchKey: legendKey,
        searchExtra: opts.dataKey || name,
      },
    }, el('legend', { dataset: { i18n: legendKey } }), body);
  }

  function block(titleKey, children, opts = {}) {
    const head = titleKey
      ? el('div', { className: 'block-head' }, el('h2', { className: 'block-title', dataset: { i18n: titleKey } }), opts.actions || null)
      : null;
    const body = opts.raw ? children : [el('div', { className: 'panel', id: opts.panelId }, ...children)];
    return el('section', { className: 'block', id: opts.id, hidden: opts.hidden },
      head, ...body, opts.noteKey ? el('p', { className: 'note', dataset: { i18n: opts.noteKey } }) : null
    );
  }

  const TIERS = [
    ['auto', 'tierAuto', 'tierAutoDesc'],
    ['full', 'tierFull', 'tierFullDesc'],
    ['move', 'tierMove', 'tierMoveDesc'],
    ['lite', 'tierLite', 'tierLiteDesc'],
  ];

  // =========================================================================
  // WORKSPACE 1: Canvas — Style Cards + Interactive Mini-Wireframe + Zone Inspector
  // =========================================================================
  const NATIVE_LOOK = {
    showBackground: false, floatingSidebars: false, floatingTimeline: false, autoCollapseNav: false, navLabels: 'always',
    timelineMode: 'solid', sidebarMode: 'solid', magneticCursor: false, hideNativeCursor: false,
    width: 600, centerTimeline: false, hideSidebar: false, hideSearch: false, transparentSearch: false,
    navAlignLeft: false, rightAlignSidebar: false, centerNav: false, hideLogo: false, restoreTwitterLogo: false, hidePostButton: false,
    hideTopTabs: false, hideComposer: false, zen: false,
    removeBorders: false, removePostBorders: false, systemFont: false,
  };
  const STYLE_VARIATIONS = [
    {
      id: 'preset-reading', key: 'reading', titleKey: 'presetReading', descKey: 'presetReadingDesc',
      patch: { centerTimeline: true, hideSidebar: true },
      thumb: '<span class="st-bar" style="width:14px"><i></i><i></i><i></i></span><span class="st-main" style="margin-inline:10px"><i class="hi"></i><i></i><i></i></span>',
    },
    {
      id: 'preset-glass', key: 'glass', titleKey: 'presetGlass', descKey: 'presetGlassDesc',
      patch: { showBackground: true, floatingSidebars: true, floatingTimeline: false, timelineMode: 'liquid', sidebarMode: 'liquid', centerTimeline: true },
      thumb: '<span class="st-bar" style="width:18px"><i></i><i></i></span><span class="st-main"><i></i><i></i></span><span class="st-bar" style="width:18px"><i></i></span>',
    },
    {
      id: 'preset-low', key: 'low', titleKey: 'presetLow', descKey: 'presetLowDesc',
      patch: { timelineMode: 'solid', sidebarMode: 'solid', magneticCursor: false, hideNativeCursor: false },
      thumb: '<span class="st-bar" style="width:16px"><i></i><i></i></span><span class="st-main"><i></i><i></i><i></i></span>',
    },
    {
      id: 'preset-native', key: 'native', titleKey: 'presetNative', descKey: 'presetNativeDesc',
      patch: NATIVE_LOOK,
      thumb: '<span class="st-bar" style="width:18px"><i></i><i></i><i></i></span><span class="st-main"><i></i><i></i><i></i></span><span class="st-bar" style="width:22px"><i></i><i></i></span>',
    },
  ];

  const styleGrid = el('div', { className: 'style-grid' });
  const undoPresetBtn = el('button', { type: 'button', className: 'mini-btn', id: 'preset-undo', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '6' } });
  let lastPresetKeys = null;
  function clearPresetUndo() {
    lastPresetKeys = null;
    undoPresetBtn.hidden = true;
    undoPresetBtn.onclick = null;
  }
  for (const preset of STYLE_VARIATIONS) {
    const card = el('button', {
      type: 'button', className: 'style-card', id: preset.id,
      dataset: { preset: preset.key, lgCursor: 'highlight', lgCursorRadius: '10', searchKey: preset.titleKey, searchExtra: `preset style ${preset.key}` },
    },
      el('div', { className: 'style-thumb', html: preset.thumb }),
      el('strong', { dataset: { i18n: preset.titleKey } }),
      el('small', { dataset: { i18n: preset.descKey } })
    );
    card.addEventListener('click', ev => {
      if (!ev.isTrusted) return;
      const name = t(preset.titleKey);
      const changed = Object.keys(preset.patch).filter(k => settings[k] !== preset.patch[k]);
      if (!changed.length) { status(t('presetAlready', { name })); return; }
      const prev = Object.fromEntries(changed.map(k => [k, settings[k]]));
      if (!commit({ ...settings, ...preset.patch })) return;
      status(t('presetApplied', { name }));
      lastPresetKeys = new Set(changed);
      undoPresetBtn.hidden = false;
      undoPresetBtn.textContent = t('presetUndo', { name });
      undoPresetBtn.onclick = e => {
        if (!e.isTrusted) return;
        const next = { ...settings };
        for (const k of changed) if (settings[k] === preset.patch[k]) next[k] = prev[k];
        if (!commit(next)) return;
        clearPresetUndo();
        status(t('presetUndone', { name: t(preset.titleKey) }));
      };
    });
    styleGrid.append(card);
  }

  // Interactive Mini-Wireframe
  const wfStage = el('div', { id: 'wf-stage' },
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-nav', dataset: { zone: 'nav', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'false' } },
      el('strong', { dataset: { i18n: 'wfNav' } }), el('small', { id: 'wf-nav-meta' })
    ),
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-timeline', dataset: { zone: 'timeline', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'true' } },
      el('strong', { dataset: { i18n: 'wfTimeline' } }), el('small', { id: 'wf-tl-meta' })
    ),
    el('button', { type: 'button', className: 'wf-zone', id: 'wf-sidebar', dataset: { zone: 'sidebar', lgCursor: 'highlight', lgCursorRadius: '7' }, attrs: { 'aria-pressed': 'false' } },
      el('strong', { dataset: { i18n: 'wfSidebar' } }), el('small', { id: 'wf-side-meta' })
    )
  );
  const ZONE_TABS = [
    ['timeline', 'zoneTimeline'],
    ['wallpaper', 'zoneWallpaper'],
    ['nav', 'zoneNav'],
    ['sidebar', 'zoneSidebar'],
    ['corners', 'zoneCorners'],
  ];
  const wfPills = el('div', { id: 'wf-pills', attrs: { role: 'group' } },
    ...ZONE_TABS.map(([z, labelKey]) => el('button', {
      type: 'button', className: 'wf-pill', dataset: { zone: z, lgCursor: 'highlight', lgCursorRadius: '7', i18n: labelKey },
      attrs: { 'aria-pressed': String(z === ui.zone) },
    }))
  );
  const wireframe = el('div', { id: 'wireframe' }, wfStage, wfPills);

  // Zone Panes
  const widthPresets = el('div', { className: 'quick-pills' },
    ...[560, 680, 820, 960].map(px => {
      const b = el('button', { type: 'button', className: 'qpill', dataset: { widthPreset: String(px), lgCursor: 'highlight', lgCursorRadius: '6' }, text: `${px} px` });
      b.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, width: px }); });
      return b;
    })
  );

  const zoneTimeline = el('div', { className: 'zone-pane', dataset: { zonePane: 'timeline', active: 'true' } },
    block('secTimelineLayout', [
      slider('width', 'width', 480, 1100, 10),
      widthPresets,
      el('div', { className: 'chip-wall' },
        chip('floatingTimeline', 'floatingTimeline'),
        chip('centerTimeline', 'centerTimeline'),
        chip('stickyHeader', 'stickyHeader'),
        chip('removeBorders', 'removeBorders', { mode: 'hide' }),
        chip('removePostBorders', 'removePostBorders', { mode: 'hide' })
      ),
    ]),
    block('secTimelineMaterial', [
      seg('timelineMode', 'timelineMode', [['solid', 'modeSolid'], ['glass', 'modeGlass'], ['liquid', 'modeLiquid']], { dataKey: 'timelineMode' }),
      el('div', { id: 'liquid-options', hidden: true },
        radioList('liquidTier', 'liquidTier', TIERS, { dataKey: 'liquidTier', describedby: 'liquid-state' }),
        el('p', { className: 'inote', id: 'liquid-state', attrs: { role: 'status' } })
      ),
      slider('opacity', 'opacity', 15, 100, 1, { rowDataset: { glass: '' } }),
      slider('blur', 'blur', 0, 60, 1, { rowDataset: { glass: '' } }),
      el('p', { className: 'inote', id: 'timeline-reduced-note', hidden: true, attrs: { role: 'status' }, dataset: { i18n: 'reducedNote' } }),
    ])
  );

  const dropzone = el('div', { id: 'dropzone', dataset: { lgCursor: 'off' } },
    el('span', { id: 'image-thumb', attrs: { 'aria-hidden': 'true' } }),
    el('div', { id: 'wp-info' },
      el('span', { id: 'image-state' }),
      el('small', { dataset: { i18n: 'dropHint' } })
    )
  );
  // Drag & drop wallpaper with depth counter (Claude Opus L2) + URI drop support.
  let dropDepth = 0;
  dropzone.addEventListener('dragenter', ev => {
    ev.preventDefault();
    dropDepth++;
    dropzone.dataset.drag = 'true';
  });
  dropzone.addEventListener('dragover', ev => { ev.preventDefault(); });
  dropzone.addEventListener('dragleave', () => {
    dropDepth = Math.max(0, dropDepth - 1);
    if (!dropDepth) delete dropzone.dataset.drag;
  });
  dropzone.addEventListener('drop', ev => {
    ev.preventDefault();
    dropDepth = 0;
    delete dropzone.dataset.drag;
    if (!ev.isTrusted) return;
    const file = ev.dataTransfer?.files?.[0];
    if (file) {
      if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type) || file.size > MAX_IMAGE) {
        status(t('dropBadImg'), true);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => setImage(String(reader.result || ''));
      reader.onerror = () => status(t('dropReadErr'), true);
      reader.readAsDataURL(file);
      return;
    }
    const uri = (ev.dataTransfer?.getData('text/uri-list') || '').split(/\r?\n/).find(l => l && !l.startsWith('#')) || '';
    if (uri.startsWith('https:')) setImage(uri);
  });

  const zoneWallpaper = el('div', { className: 'zone-pane', dataset: { zonePane: 'wallpaper', active: 'false' } },
    block('secWallpaper', [
      sw('showBackground', 'showBackground', 'showBackgroundDesc'),
      dropzone,
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'pick-image', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'pickImage' } }),
        el('button', { type: 'button', className: 'action danger', id: 'clear-image', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'clearImage' } }),
        el('input', { type: 'file', id: 'image-file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif', hidden: true })
      ),
      el('label', { className: 'field', dataset: { searchKey: 'imageUrlLabel', searchExtra: 'background url wallpaper' } },
        el('span', { className: 'field-label', dataset: { i18n: 'imageUrlLabel' } }),
        el('span', { className: 'row-inline' },
          el('input', { type: 'url', id: 'image-url', placeholder: 'https://…', autocomplete: 'off', dataset: { lgCursor: 'off' } }),
          el('button', { type: 'button', className: 'action', id: 'apply-url', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'apply' } })
        )
      ),
      seg('backgroundFit', 'bgFit', [['cover', 'fitCover'], ['contain', 'fitContain'], ['repeat', 'fitRepeat']], { dataKey: 'backgroundFit' }),
      seg('backgroundPosition', 'bgPos', [['top', 'posTop'], ['center', 'posCenter'], ['bottom', 'posBottom']], { dataKey: 'backgroundPosition' }),
      slider('backgroundDim', 'bgDim', 0, 80, 1),
    ])
  );

  // Left Nav Zone
  const navGrid = el('div', { id: 'nav-options', attrs: { role: 'group' } });
  for (const [key] of NAV) {
    const input = el('input', { type: 'checkbox', dataset: { nav: key }, disabled: key === 'more' });
    navGrid.append(el('label', {
      className: 'nav-tile',
      dataset: { lgCursor: 'highlight', lgCursorRadius: '8', navTile: key, searchNav: key },
    },
      input,
      el('span', { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>` }).firstChild,
      el('span', { className: 'nav-tile-text', dataset: { i18nNav: key } })
    ));
  }
  const navAllBtn = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'navAll' } });
  const navMinBtn = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'navDefault' } });
  navAllBtn.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, navHidden: [] }); });
  navMinBtn.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, navHidden: [...DEFAULTS.navHidden] }); });

  const zoneNav = el('div', { className: 'zone-pane', dataset: { zonePane: 'nav', active: 'false' } },
    block('secNavBehavior', [
      el('div', { className: 'chip-wall' },
        chip('navAlignLeft', 'navAlignLeft'),
        chip('centerNav', 'centerNav'),
        chip('autoCollapseNav', 'autoCollapseNav'),
        chip('hideLogo', 'hideLogo', { mode: 'hide' }),
        chip('restoreTwitterLogo', 'restoreTwitterLogo'),
        chip('hideUnread', 'hideUnread', { mode: 'hide' }),
        chip('hidePostButton', 'hidePostButton', { mode: 'hide' })
      ),
      seg('navLabels', 'navLabels', [['always', 'lblAlways'], ['hover', 'lblHover'], ['hidden', 'lblHidden']], { dataKey: 'navLabels' }),
    ]),
    block('secNavItems', [navGrid], { actions: el('span', { className: 'mini-actions' }, navAllBtn, navMinBtn) })
  );

  // Right Sidebar & Floating Panels Zone
  const zoneSidebar = el('div', { className: 'zone-pane', dataset: { zonePane: 'sidebar', active: 'false' } },
    block('secSidebar', [
      sw('hideSidebar', 'hideSidebar', 'hideSidebarDesc'),
      el('div', { className: 'chip-wall' },
        chip('rightAlignSidebar', 'rightAlignSidebar'),
        chip('hidePremiumUpsell', 'hidePremiumUpsell', { mode: 'hide' }),
        chip('hideGrok', 'hideGrok', { mode: 'hide' }),
        chip('hideChatDrawer', 'hideChatDrawer', { mode: 'hide' }),
        chip('hideTitleCount', 'hideTitleCount', { mode: 'hide' })
      ),
      seg('combo-search', 'searchBar', [['default', 'searchDefault'], ['transparent', 'searchTransparent'], ['hidden', 'searchHidden']], { combo: 'searchBar' }),
    ]),
    block('secSidebarMat', [
      sw('floatingSidebars', 'floatingSidebars', 'floatingSidebarsDesc'),
      seg('sidebarMode', 'sidebarMode', [['liquid', 'modeLiquid'], ['glass', 'modeGlass'], ['solid', 'modeSolid']], { dataKey: 'sidebarMode' }),
      el('div', { id: 'sidebar-liquid-options' },
        radioList('sidebarTier', 'sidebarTier', TIERS, { dataKey: 'sidebarTier', describedby: 'sidebar-liquid-state' }),
        el('p', { className: 'inote', id: 'sidebar-liquid-state', attrs: { role: 'status' } })
      ),
      slider('sidebarOpacity', 'sidebarOpacity', 15, 100, 1, { rowDataset: { sidebarGlass: '' } }),
      slider('sidebarBlur', 'sidebarBlur', 0, 60, 1, { rowDataset: { sidebarGlass: '' } }),
    ])
  );

  // Corners, Typography & Cursor Zone
  const radiusPresets = el('span', { className: 'mini-actions' },
    ...[
      ['cornerSquare', { navRadius: 0, sidebarRadius: 0, timelineRadius: 0, floatingRadius: 0, itemRadius: 0 }],
      ['cornerStd', { navRadius: 24, sidebarRadius: 24, timelineRadius: 28, floatingRadius: 16, itemRadius: 12 }],
      ['cornerRound', { navRadius: 32, sidebarRadius: 32, timelineRadius: 36, floatingRadius: 24, itemRadius: 20 }],
    ].map(([labelKey, patch]) => {
      const b = el('button', { type: 'button', className: 'mini-btn', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: labelKey } });
      b.addEventListener('click', ev => { if (ev.isTrusted) commit({ ...settings, ...patch }); });
      return b;
    })
  );

  const zoneCorners = el('div', { className: 'zone-pane', dataset: { zonePane: 'corners', active: 'false' } },
    block('secCorners', [
      slider('timelineRadius', 'rTimeline', 0, 40, 1, { rowId: 'timeline-radius-row' }),
      slider('navRadius', 'rNav', 0, 32, 1),
      slider('sidebarRadius', 'rSidebar', 0, 32, 1),
      slider('floatingRadius', 'rFloating', 0, 32, 1),
      slider('itemRadius', 'rItem', 0, 24, 1),
    ], { actions: radiusPresets, noteKey: 'cornersNote' }),
    block('secText', [
      seg('readingTextTone', 'readingTextTone', [['auto', 'toneAuto'], ['light', 'toneLight'], ['dark', 'toneDark']], { dataKey: 'readingTextTone' }),
      sw('systemFont', 'systemFont', 'systemFontDesc'),
      sw('ignoreReducedTransparency', 'ignoreReduced', 'ignoreReducedDesc', { rowId: 'reduced-transparency-row', hidden: true }),
    ]),
    block('secCursor', [
      seg('combo-cursor', 'cursorMode', [['off', 'cursorOff'], ['glass', 'cursorGlass'], ['only', 'cursorOnly']], {
        combo: 'cursorMode',
        hintKey: 'cursorHint',
      }),
    ])
  );

  wsCanvas.append(
    block('secPresets', [styleGrid], { raw: true, actions: el('span', { className: 'mini-actions' }, undoPresetBtn) }),
    block('secWireframe', [wireframe], { raw: true }),
    zoneTimeline, zoneWallpaper, zoneNav, zoneSidebar, zoneCorners
  );

  // =========================================================================
  // WORKSPACE 2: Clean — Filter Chips + Reading Rules + Keyword / Quote Blocker
  // =========================================================================
  wsClean.append(
    block('secHideContent', [
      el('div', { className: 'chip-wall' },
        chip('hideAds', 'hideAds', { mode: 'hide' }),
        chip('hideSuggestions', 'hideSuggestions', { mode: 'hide' }),
        chip('hideTimelineModules', 'hideTimelineModules', { mode: 'hide' }),
        chip('hidePaidPartnerships', 'hidePaidPartnerships', { mode: 'hide' }),
        chip('hideAIGenerated', 'hideAIGenerated', { mode: 'hide' }),
        chip('hideReposts', 'hideReposts', { mode: 'hide' }),
        chip('hideQuotes', 'hideQuotes', { mode: 'hide' }),
        chip('hideReplies', 'hideReplies', { mode: 'hide' })
      ),
    ], { noteKey: 'hideContentNote' }),
    block('secHideMetrics', [
      el('div', { className: 'chip-wall' },
        chip('hideViewCount', 'hideViewCount', { mode: 'hide' }),
        chip('hideReplyCount', 'hideReplyCount', { mode: 'hide' }),
        chip('hideRepostCount', 'hideRepostCount', { mode: 'hide' }),
        chip('hideLikeCount', 'hideLikeCount', { mode: 'hide' }),
        chip('hideFollowCount', 'hideFollowCount', { mode: 'hide' }),
        chip('hideTopTabs', 'hideTopTabs', { mode: 'hide' }),
        chip('hideComposer', 'hideComposer', { mode: 'hide' }),
        chip('zen', 'zen')
      ),
    ], { noteKey: 'hideMetricsNote' }),
    block('secSorting', [
      el('div', { className: 'chip-wall' },
        chip('defaultFollowing', 'defaultFollowing'),
        chip('followingRecent', 'followingRecent'),
        chip('searchLatest', 'searchLatest'),
        chip('repliesLatest', 'repliesLatest')
      ),
    ], { noteKey: 'sortingNote' }),
    block('secPostDisplay', [
      seg('postTimeMode', 'postTimeMode', [['relative', 'timeRel'], ['absolute', 'timeAbs'], ['mixed', 'timeMix']], { dataKey: 'postTimeMode' }),
      el('div', { className: 'chip-wall' },
        chip('imageGrid', 'imageGrid'),
        chip('linkHeadlines', 'linkHeadlines'),
        chip('skipTco', 'skipTco'),
        chip('linkPostCounts', 'linkPostCounts')
      ),
      seg('combo-share', 'shareCopy', [['native', 'shareNative'], ['both', 'shareBoth'], ['replace', 'shareReplace']], { combo: 'shareCopy' }),
    ]),
    block('secKeywords', [
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'keywordsTitle', searchExtra: 'mutedKeywords regex mute filter' } },
        el('span', { className: 'field-label', dataset: { i18n: 'keywordsTitle' } }),
        el('small', { dataset: { i18n: 'keywordsDesc' } }),
        el('textarea', { dataset: { key: 'mutedKeywords', lgCursor: 'off' }, maxLength: 50000, spellcheck: false, attrs: { 'aria-describedby': 'keyword-error' } }),
        el('small', { id: 'keyword-error', className: 'danger', attrs: { role: 'status' } })
      ),
      sw('muteQuotes', 'muteQuotes', 'muteQuotesDesc'),
      el('div', { id: 'muted-quotes' }),
    ])
  );

  // =========================================================================
  // WORKSPACE 3: Tools — Action Bar Order + Downloads + Screenshots + Audio
  // =========================================================================
  const ACTION_LABEL_KEY = {
    reply: 'actReply', repost: 'actRepost', like: 'actLike', views: 'actViews',
    bookmark: 'actBookmark', share: 'actShare', grok: 'actGrok', screenshot: 'actScreenshot', download: 'actDownload',
  };
  const actionOrderList = el('ol', { id: 'action-order-list', dataset: { searchKey: 'secActionOrder', searchExtra: 'postActionOrder postActionHidden reorder hide buttons' } });
  const actionOrderResetBtn = el('button', { type: 'button', className: 'mini-btn', id: 'action-order-reset', dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'actionOrderReset' } });
  actionOrderResetBtn.addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    commit({ ...settings, postActionOrder: [...DEFAULTS.postActionOrder], postActionHidden: [] });
  });
  function isActionHidden(state, kind) {
    const hidden = Array.isArray(state.postActionHidden) && state.postActionHidden.includes(kind);
    if (kind === 'views') return !!state.hideViewCount || hidden;
    if (kind === 'screenshot') return !state.postScreenshot || hidden;
    if (kind === 'download') return !state.mediaDownloadEnabled || hidden;
    return hidden;
  }
  function toggleActionHidden(kind) {
    const nextHidden = !isActionHidden(settings, kind);
    const hiddenSet = new Set(Array.isArray(settings.postActionHidden) ? settings.postActionHidden : []);
    const next = { ...settings };
    if (kind === 'views') {
      next.hideViewCount = nextHidden;
      hiddenSet.delete('views');
    } else if (kind === 'screenshot') {
      next.postScreenshot = !nextHidden;
      hiddenSet.delete('screenshot');
    } else if (kind === 'download') {
      next.mediaDownloadEnabled = !nextHidden;
      hiddenSet.delete('download');
    } else {
      if (nextHidden) hiddenSet.add(kind);
      else hiddenSet.delete(kind);
    }
    next.postActionHidden = DEFAULTS.postActionOrder.filter(k => hiddenSet.has(k));
    commit(next);
  }
  let draggedActionKind = '';
  function moveActionOrder(kind, dir) {
    const order = [...(settings.postActionOrder || DEFAULTS.postActionOrder)];
    const i = order.indexOf(kind), j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    commit({ ...settings, postActionOrder: order });
  }
  function renderActionOrderUI(order, state = settings) {
    const list = Array.isArray(order) && order.length ? order : DEFAULTS.postActionOrder;
    const frag = document.createDocumentFragment();
    list.forEach((kind, idx) => {
      const label = t(ACTION_LABEL_KEY[kind] || kind);
      const hidden = isActionHidden(state, kind);
      const visLabel = t(hidden ? 'actionShow' : 'actionHide', { name: label });
      const visBtn = el('button', {
        type: 'button', className: 'act-vis',
        attrs: { 'aria-pressed': String(hidden), 'aria-label': visLabel, title: visLabel },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6', actionToggle: kind },
        html: icon(hidden ? SVG.eyeOff : SVG.eye),
      });
      const upBtn = el('button', {
        type: 'button', className: 'act-move', disabled: idx === 0,
        attrs: { 'aria-label': `${t('moveUp')} ${label}` },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6' },
        html: icon(SVG.up),
      });
      const downBtn = el('button', {
        type: 'button', className: 'act-move', disabled: idx === list.length - 1,
        attrs: { 'aria-label': `${t('moveDown')} ${label}` },
        dataset: { lgCursor: 'highlight', lgCursorRadius: '6' },
        html: icon(SVG.down),
      });
      visBtn.addEventListener('click', ev => { if (ev.isTrusted) toggleActionHidden(kind); });
      upBtn.addEventListener('click', ev => { if (ev.isTrusted) moveActionOrder(kind, -1); });
      downBtn.addEventListener('click', ev => { if (ev.isTrusted) moveActionOrder(kind, 1); });
      const li = el('li', { className: 'act-item', draggable: true, dataset: { actionKind: kind, hidden: String(hidden) } },
        el('span', { className: 'act-grip', dataset: { lgCursor: 'off' }, html: icon(SVG.grip) }),
        el('span', { className: 'act-idx', text: String(idx + 1) }),
        el('span', { className: 'act-name', text: label }),
        visBtn,
        upBtn,
        downBtn
      );
      li.addEventListener('dragstart', ev => {
        draggedActionKind = kind;
        li.dataset.dragging = 'true';
        ev.dataTransfer?.setData('text/plain', kind);
      });
      li.addEventListener('dragend', () => {
        draggedActionKind = '';
        delete li.dataset.dragging;
        for (const item of actionOrderList.children) delete item.dataset.over;
      });
      li.addEventListener('dragover', ev => {
        if (!draggedActionKind || draggedActionKind === kind) return;
        ev.preventDefault();
        li.dataset.over = 'true';
      });
      li.addEventListener('dragleave', () => { delete li.dataset.over; });
      li.addEventListener('drop', ev => {
        ev.preventDefault();
        delete li.dataset.over;
        if (!ev.isTrusted || !draggedActionKind || draggedActionKind === kind) return;
        const cur = [...(settings.postActionOrder || DEFAULTS.postActionOrder)];
        const from = cur.indexOf(draggedActionKind), to = cur.indexOf(kind);
        if (from < 0 || to < 0) return;
        const [moved] = cur.splice(from, 1);
        cur.splice(to, 0, moved);
        commit({ ...settings, postActionOrder: cur });
      });
      frag.append(li);
    });
    actionOrderList.replaceChildren(frag);
  }

  const tplInput = el('input', { type: 'text', dataset: { key: 'downloadFilenameTemplate', lgCursor: 'off' }, spellcheck: false, autocomplete: 'off' });
  const tplPreview = el('p', { className: 'inote', id: 'download-template-preview', attrs: { role: 'status' } });
  tplInput.addEventListener('input', () => {
    tplPreview.textContent = t('tplPreview', { name: downloadFilenamePreview(tplInput.value) });
  });
  const tokenBar = el('div', { className: 'token-bar' },
    ...['{handle}', '{name}', '{id}', '{date}', '{time}', '{index}', '{ext}'].map(tok => {
      const b = el('button', { type: 'button', className: 'token-btn', text: tok, title: tok, dataset: { lgCursor: 'highlight', lgCursorRadius: '5' } });
      b.addEventListener('click', ev => {
        if (!ev.isTrusted) return;
        const start = tplInput.selectionStart ?? tplInput.value.length;
        const end = tplInput.selectionEnd ?? start;
        const next = tplInput.value.slice(0, start) + tok + tplInput.value.slice(end);
        tplInput.value = next;
        tplPreview.textContent = t('tplPreview', { name: downloadFilenamePreview(next) });
        commit({ ...settings, downloadFilenameTemplate: next });
        tplInput.focus();
        tplInput.setSelectionRange(start + tok.length, start + tok.length);
      });
      return b;
    })
  );

  const historyAcc = el('details', { className: 'acc', id: 'history-page' },
    el('summary', { id: 'history-open', dataset: { lgCursor: 'highlight', lgCursorRadius: '8', searchKey: 'historyTitle' } },
      el('span', { dataset: { i18n: 'historyTitle' } }),
      el('span', { className: 'badge', id: 'history-count' }),
      el('span', { html: icon(SVG.chevron) }).firstChild
    ),
    el('div', { className: 'acc-body' },
      el('p', { className: 'inote', id: 'download-summary', attrs: { role: 'status' } }),
      el('ol', { id: 'download-history' }),
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action', id: 'history-more', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'historyMore' } }),
        el('button', { type: 'button', className: 'action danger', id: 'history-clear', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'historyClear' } })
      )
    )
  );

  const SHOT_THEME_META = [
    ['auto', 'styleAuto', 'var(--bg)'],
    ['transparent', 'styleTransparent', ''],
    ['light', 'styleLight', '#eef2f6'],
    ['paper', 'stylePaper', '#f1ebe1'],
    ['dark', 'styleDark', '#15181c'],
    ['amoled', 'styleAmoled', '#000000'],
    ['gradient', 'styleGradient', 'linear-gradient(135deg,#4f46e5,#7c3aed,#ec4899)'],
    ['sunset', 'styleSunset', 'linear-gradient(135deg,#f97316,#fb7185,#8b5cf6)'],
    ['ocean', 'styleOcean', 'linear-gradient(135deg,#06b6d4,#3b82f6,#6366f1)'],
    ['forest', 'styleForest', 'linear-gradient(135deg,#064e3b,#0f766e,#115e59)'],
    ['midnight', 'styleMidnight', 'linear-gradient(135deg,#0f172a,#1e1b4b,#0e7490)'],
    ['custom', 'styleCustom', 'linear-gradient(135deg,#4f46e5,#ec4899)'],
  ];

  const shotResetBtn = el('button', {
    type: 'button', className: 'mini-btn', id: 'shot-reset-defaults',
    dataset: { lgCursor: 'highlight', lgCursorRadius: '6', i18n: 'shotResetDefaults' },
  });
  // Reset visual style only (preserves privacy/anonymization, parts, and watermark text).
  const SHOT_STYLE_KEYS = [
    'screenshotTheme', 'screenshotCustomBg1', 'screenshotCustomBg2', 'screenshotCustomAngle', 'screenshotCustomCard',
    'screenshotLayout', 'screenshotAspect', 'screenshotPad', 'screenshotGap', 'screenshotInnerPad', 'screenshotRadius',
    'screenshotWidth', 'screenshotShadow', 'screenshotBorder', 'screenshotChrome', 'screenshotQrLogo',
    'screenshotScale', 'screenshotFormat',
  ];
  shotResetBtn.addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    const resetPatch = {};
    for (const k of SHOT_STYLE_KEYS) resetPatch[k] = DEFAULTS[k];
    commit({ ...settings, ...resetPatch });
  });

  function makeMiniCardSkeleton(idSuffix, defaultName, defaultHandle, includeQuote) {
    const dots = el('div', { className: 'shot-mini-dots', hidden: true },
      el('i', { attrs: { style: 'background:#ff5f56' } }),
      el('i', { attrs: { style: 'background:#ffbd2e' } }),
      el('i', { attrs: { style: 'background:#27c93f' } })
    );
    const ava = el('span', { className: 'shot-mini-ava' });
    const nameEl = el('strong', { text: defaultName });
    const handleEl = el('span', { text: defaultHandle });
    const head = el('div', { className: 'shot-mini-head' },
      ava,
      el('span', { className: 'shot-mini-names' }, nameEl, handleEl)
    );
    const text = el('div', { className: 'shot-mini-text' }, el('i'), el('i'));
    const media = includeQuote ? el('div', { className: 'shot-mini-media' }) : null;
    const quote = includeQuote ? el('div', { className: 'shot-mini-quote' }, el('i'), el('i')) : null;
    const metrics = el('div', { className: 'shot-mini-metrics' }, el('i'), el('i'), el('i'), el('i'));
    const body = el('div', { className: 'shot-mini-body' }, head, text, media, quote, metrics);
    const card = el('div', { className: 'shot-mini-card', id: `shot-mini-card${idSuffix}` }, dots, body);
    return { card, dots, body, head, ava, nameEl, handleEl, text, media, quote, metrics };
  }

  const miniCard1 = makeMiniCardSkeleton('', 'X Minimal', '@xminimal', true);
  const miniCard2 = makeMiniCardSkeleton('-2', 'Reply Author', '@reply_dev', false);
  miniCard2.card.hidden = true;
  const shotMiniCardsWrap = el('div', { className: 'shot-mini-cards', id: 'shot-mini-cards' }, miniCard1.card, miniCard2.card);
  const shotMiniCanvas = el('div', { className: 'shot-mini-canvas', id: 'shot-mini-canvas' });
  const shotMiniWm = el('div', { className: 'shot-mini-wm', id: 'shot-mini-wm', hidden: true });
  const shotMiniQrLogo = el('span', { className: 'shot-mini-qr-logo', id: 'shot-mini-qr-logo' });
  const shotMiniQrBox = el('span', { className: 'shot-mini-qr', id: 'shot-mini-qr' }, el('i'), el('i'), el('i'), el('i'), el('i'), el('i'), el('i'), el('i'), el('i'), shotMiniQrLogo);
  const shotMiniFooterLabel = el('span', { id: 'shot-mini-footer-lbl', text: 'QR · x.com' });
  const shotMiniFooter = el('div', { className: 'shot-mini-footer', id: 'shot-mini-footer', hidden: true },
    shotMiniFooterLabel,
    shotMiniQrBox
  );
  shotMiniCanvas.append(shotMiniCardsWrap, shotMiniWm, shotMiniFooter);
  const shotMiniMeta = el('span', { className: 'shot-preview-meta', id: 'shot-mini-meta', text: '2x · PNG' });
  const shotMiniNote = el('p', { className: 'shot-mini-note', id: 'shot-mini-note', attrs: { role: 'status' } });
  const shotMiniPreview = el('div', { className: 'shot-sticky-preview' },
    el('div', { className: 'shot-preview-box', id: 'shot-mini-preview' },
      el('div', { className: 'shot-preview-head' },
        el('span', { dataset: { i18n: 'shotMiniPreviewLabel' } }),
        shotMiniMeta
      ),
      el('div', { className: 'shot-preview-stage' }, shotMiniCanvas),
      shotMiniNote
    )
  );

  // Presets update visual framing & parts without wiping user's privacy (anonymize) or watermark preferences.
  function applyQuickShotPreset(presetKey) {
    const p = SHOT_PRESETS[presetKey];
    if (!p) return;
    commit({
      ...settings,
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
  }

  const shotPresetRow = el('div', { className: 'shot-presets-row', dataset: { searchKey: 'shotPresets', searchExtra: 'screenshot preset native card gradient paper transparent' } },
    el('span', { className: 'shot-subhead', dataset: { i18n: 'shotPresets' } }),
    el('div', { className: 'shot-preset-pills' },
      ...[
        ['native', 'shotPresetNative'],
        ['card', 'shotPresetCard'],
        ['vibrant', 'shotPresetVibrant'],
        ['editorial', 'shotPresetEditorial'],
        ['transparent', 'shotPresetTransparent'],
      ].map(([pk, lk]) => {
        const b = el('button', {
          type: 'button', className: 'qpill',
          dataset: { shotPreset: pk, lgCursor: 'highlight', lgCursorRadius: '6', i18n: lk },
        });
        b.addEventListener('click', ev => { if (ev.isTrusted) applyQuickShotPreset(pk); });
        return b;
      })
    )
  );

  const shotSwatchGrid = el('div', { className: 'shot-swatches', id: 'shot-theme-grid' },
    ...SHOT_THEME_META.map(([val, lblKey, bg]) =>
      el('label', {
        className: 'shot-swatch',
        dataset: {
          lgCursor: 'highlight',
          lgCursorRadius: '8',
          shotSwatch: val,
          searchKey: lblKey,
          searchExtra: `screenshotTheme ${val}${val === 'custom' ? ' custom gradient color angle screenshotCustomBg1 screenshotCustomBg2 screenshotCustomAngle' : ''}`,
        },
      },
        el('input', { type: 'radio', name: 'screenshotTheme', value: val, dataset: { key: 'screenshotTheme' } }),
        el('span', { className: `shot-sw-chip${val === 'transparent' ? ' checker' : ''}`, attrs: bg ? { style: `background:${bg}` } : undefined }),
        el('span', { dataset: { i18n: lblKey } })
      )
    )
  );

  const shotCustomBg1Input = el('input', { type: 'color', id: 'shot-custom-bg1', dataset: { key: 'screenshotCustomBg1', lgCursor: 'off' } });
  const shotCustomBg2Input = el('input', { type: 'color', id: 'shot-custom-bg2', dataset: { key: 'screenshotCustomBg2', lgCursor: 'off' } });
  for (const cInp of [shotCustomBg1Input, shotCustomBg2Input]) {
    cInp.addEventListener('input', () => {
      syncScreenshotPreviewUI({
        ...settings,
        screenshotCustomBg1: shotCustomBg1Input.value,
        screenshotCustomBg2: shotCustomBg2Input.value,
      });
    });
  }
  const shotCustomBox = el('div', { className: 'shot-custom-box', id: 'shot-custom-box', hidden: true },
    el('div', { className: 'shot-color-row' },
      el('label', { className: 'shot-color-field', dataset: { searchKey: 'shotCustomBg1', searchExtra: 'screenshotCustomBg1' } },
        el('span', { dataset: { i18n: 'shotCustomBg1' } }),
        shotCustomBg1Input
      ),
      el('label', { className: 'shot-color-field', dataset: { searchKey: 'shotCustomBg2', searchExtra: 'screenshotCustomBg2' } },
        el('span', { dataset: { i18n: 'shotCustomBg2' } }),
        shotCustomBg2Input
      )
    ),
    slider('screenshotCustomAngle', 'shotCustomAngle', 0, 360, 15),
    seg('screenshotCustomCard', 'shotCustomCard', [['auto', 'toneAuto'], ['light', 'cardToneLight'], ['dark', 'cardToneDark']], { dataKey: 'screenshotCustomCard' })
  );

  const shotWidthInput = el('input', { type: 'range', id: 'shot-width-range', min: '380', max: '760', step: '10', dataset: { key: 'screenshotWidth', lgCursor: 'off' } });
  const shotWidthOut = el('output', { id: 'shot-width-out', dataset: { i18nTitle: 'dblReset', lgCursor: 'highlight', lgCursorRadius: '6' } });
  shotWidthOut.addEventListener('dblclick', ev => {
    if (!ev.isTrusted) return;
    ev.preventDefault();
    commit({ ...settings, screenshotWidth: DEFAULTS.screenshotWidth });
  });
  const shotWidthAutoBtn = el('button', {
    type: 'button', className: 'shot-width-auto', id: 'shot-width-auto',
    attrs: { 'aria-pressed': 'true' },
    dataset: { lgCursor: 'highlight', lgCursorRadius: '5', i18n: 'shotWidthAuto' },
  });
  shotWidthAutoBtn.addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    ev.preventDefault();
    commit({ ...settings, screenshotWidth: settings.screenshotWidth === 0 ? 560 : 0 });
  });
  // Use a div wrapper with explicit <label for="shot-width-range"> so clicking the label never toggles #shot-width-auto.
  const shotWidthRow = el('div', {
    className: 'sl-row',
    dataset: { lgCursor: 'off', searchKey: 'shotWidth', searchExtra: 'screenshotWidth' },
  },
    el('span', { className: 'sl-row-head' },
      el('label', { className: 'sl-label', attrs: { for: 'shot-width-range' }, dataset: { i18n: 'shotWidth' } }),
      el('span', { className: 'sl-row-right' }, shotWidthAutoBtn, shotWidthOut)
    ),
    shotWidthInput
  );

  const shotWatermarkInput = el('input', {
    type: 'text', id: 'shot-watermark-input',
    dataset: { key: 'screenshotWatermark', lgCursor: 'off', i18nPlaceholder: 'shotWatermarkHint' },
    spellcheck: false, autocomplete: 'off',
  });
  shotWatermarkInput.addEventListener('input', () => {
    const val = clipWatermark(shotWatermarkInput.value);
    if (shotWatermarkInput.value !== val) shotWatermarkInput.value = val;
    syncScreenshotPreviewUI({ ...settings, screenshotWatermark: val });
  });
  const shotWatermarkTokens = el('div', { className: 'token-bar' },
    ...['{handle}', '{name}', '{date}'].map(tok => {
      const b = el('button', { type: 'button', className: 'token-btn', text: tok, title: tok, dataset: { lgCursor: 'highlight', lgCursorRadius: '5' } });
      b.addEventListener('click', ev => {
        if (!ev.isTrusted) return;
        const start = shotWatermarkInput.selectionStart ?? shotWatermarkInput.value.length;
        const end = shotWatermarkInput.selectionEnd ?? start;
        const next = clipWatermark(shotWatermarkInput.value.slice(0, start) + tok + shotWatermarkInput.value.slice(end));
        shotWatermarkInput.value = next;
        syncScreenshotPreviewUI({ ...settings, screenshotWatermark: next });
        commit({ ...settings, screenshotWatermark: next });
        shotWatermarkInput.focus();
      });
      return b;
    })
  );

  const shotDetailAcc = el('details', { className: 'acc', id: 'shot-detail-acc', attrs: { open: '' } },
    el('summary', { id: 'shot-detail-open', dataset: { lgCursor: 'highlight', lgCursorRadius: '8', searchKey: 'shotDetailTitle', searchExtra: 'screenshot theme layout parts edge scale format watermark' } },
      el('span', { dataset: { i18n: 'shotDetailTitle' } }),
      el('span', { html: icon(SVG.chevron) }).firstChild
    ),
    el('div', { className: 'acc-body' },
      el('div', { className: 'shot-swatch-sec', dataset: { searchKey: 'shotStyle', searchExtra: 'screenshotTheme theme canvas background gradient' } },
        el('span', { className: 'shot-subhead', dataset: { i18n: 'shotStyle' } }),
        shotSwatchGrid
      ),
      shotCustomBox,
      seg('screenshotLayout', 'shotLayout', [['stack', 'layoutStack'], ['grid', 'layoutGrid'], ['row', 'layoutRow']], { dataKey: 'screenshotLayout' }),
      seg('screenshotAspect', 'shotAspect', [['auto', 'aspectAuto'], ['1:1', '1:1', true], ['4:5', '4:5', true], ['16:9', '16:9', true], ['9:16', '9:16', true]], { dataKey: 'screenshotAspect' }),
      el('div', { className: 'shot-swatch-sec', dataset: { searchKey: 'shotPrivacy', searchExtra: 'screenshotPartHeader screenshotPartText screenshotPartMedia screenshotPartQuote screenshotPartMetrics screenshotAnonymize' } },
        el('span', { className: 'shot-subhead', dataset: { i18n: 'shotPrivacy' } }),
        el('div', { className: 'chip-wall', attrs: { style: 'padding:0' } },
          chip('screenshotPartHeader', 'partHeader'),
          chip('screenshotPartText', 'partText'),
          chip('screenshotPartMedia', 'partMedia'),
          chip('screenshotPartQuote', 'partQuote'),
          chip('screenshotPartMetrics', 'partMetrics'),
          chip('screenshotAnonymize', 'shotAnonymize')
        )
      ),
      slider('screenshotPad', 'shotPad', 0, 80, 2),
      slider('screenshotGap', 'shotGap', 0, 40, 2),
      slider('screenshotInnerPad', 'shotInnerPad', 0, 24, 2),
      slider('screenshotRadius', 'shotRadius', 0, 32, 2),
      shotWidthRow,
      el('div', { className: 'chip-wall' },
        chip('screenshotShadow', 'shotShadow'),
        chip('screenshotBorder', 'shotBorder')
      ),
      seg('screenshotChrome', 'shotChrome', [['none', 'chromeNone'], ['dots', 'chromeDots']], { dataKey: 'screenshotChrome' }),
      seg('screenshotScale', 'shotScale', [['1', '1x', true], ['2', '2x', true], ['3', '3x', true]], { dataKey: 'screenshotScale' }),
      seg('screenshotFormat', 'shotFormat', [['png', 'PNG', true], ['webp', 'WebP', true], ['jpeg', 'JPEG', true]], { dataKey: 'screenshotFormat' }),
      el('div', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'shotWatermark', searchExtra: 'screenshotWatermark watermark' } },
        el('label', { className: 'field-label', attrs: { for: 'shot-watermark-input' }, dataset: { i18n: 'shotWatermark' } }),
        shotWatermarkTokens,
        shotWatermarkInput
      ),
      seg('screenshotWatermarkPos', 'shotWatermarkPos', [['off', 'wmOff'], ['bl', 'wmLeft'], ['bc', 'wmCenter'], ['br', 'wmRight']], { dataKey: 'screenshotWatermarkPos' }),
      seg('screenshotQrLogo', 'shotQrLogo', [['auto', 'qrLogoAuto'], ['x', 'X', true], ['twitter', 'Twitter', true], ['none', 'qrLogoNone']], { dataKey: 'screenshotQrLogo' })
    )
  );

  function syncScreenshotPreviewUI(st) {
    const pageDark = typeof themeRGB !== 'undefined' ? (themeRGB[0] + themeRGB[1] + themeRGB[2]) / 3 < 128 : false;
    const baseBg = typeof themeRGB !== 'undefined' ? `rgb(${themeRGB.join(',')})` : (pageDark ? '#000' : '#fff');
    const theme = st.screenshotTheme || 'auto';
    const framed = !!(st.screenshotPad > 0 || st.screenshotShadow || st.screenshotBorder || (st.screenshotAspect && st.screenshotAspect !== 'auto'));
    let canvasBg = baseBg, cardBg = baseBg, textCol = pageDark ? '#e7e9ea' : '#0f1419', borderCol = pageDark ? 'rgb(255 255 255 / .16)' : 'rgb(15 20 25 / .14)', shadowVal = pageDark ? '0 8px 20px rgb(0 0 0 / .45)' : '0 8px 18px rgb(15 20 25 / .16)', canvasLight = !pageDark;

    if (theme === 'custom') {
      const c1 = st.screenshotCustomBg1 || '#4f46e5';
      const c2 = st.screenshotCustomBg2 || '#ec4899';
      const ang = Number.isFinite(st.screenshotCustomAngle) ? st.screenshotCustomAngle : 135;
      canvasBg = c1.toLowerCase() === c2.toLowerCase() ? c1 : `linear-gradient(${ang}deg,${c1},${c2})`;
      const cardDark = st.screenshotCustomCard === 'dark' || (st.screenshotCustomCard !== 'light' && pageDark);
      cardBg = cardDark ? '#15181c' : '#ffffff';
      textCol = cardDark ? '#e7e9ea' : '#0f1419';
      borderCol = cardDark ? 'rgb(255 255 255 / .18)' : 'rgb(255 255 255 / .45)';
      const hexLum = h => /^#[0-9a-f]{6}$/i.test(h) ? 0.299 * parseInt(h.slice(1, 3), 16) + 0.587 * parseInt(h.slice(3, 5), 16) + 0.114 * parseInt(h.slice(5, 7), 16) : 128;
      canvasLight = (hexLum(c1) + hexLum(c2)) / 2 > 165;
    } else if (SHOT_THEMES[theme]) {
      const p = SHOT_THEMES[theme];
      if (p.transparent) {
        canvasBg = st.screenshotFormat === 'jpeg' ? (pageDark ? '#0f1419' : '#ffffff') : 'transparent';
        cardBg = baseBg;
      } else {
        canvasBg = p.canvas;
        cardBg = p.card;
        textCol = p.text;
        borderCol = p.border;
        canvasLight = !!p.canvasLight;
      }
    } else if (framed) {
      canvasBg = pageDark ? '#080a0e' : '#eef2f6';
    }

    const customSw = shotSwatchGrid.querySelector('[data-shot-swatch="custom"] .shot-sw-chip');
    if (customSw) customSw.style.background = `linear-gradient(${st.screenshotCustomAngle ?? 135}deg,${st.screenshotCustomBg1 || '#4f46e5'},${st.screenshotCustomBg2 || '#ec4899'})`;
    shotCustomBox.hidden = theme !== 'custom';
    shotWidthAutoBtn.setAttribute('aria-pressed', String(st.screenshotWidth === 0));

    const padPx = Math.round((st.screenshotPad || 0) * 0.35);
    const gapPx = Math.max(3, Math.round((st.screenshotGap || 0) * 0.35));
    const inPadPx = 6 + Math.round((st.screenshotInnerPad || 0) * 0.35);
    const radPx = Math.round((st.screenshotRadius || 0) * 0.65);

    const aspectVal = st.screenshotAspect && st.screenshotAspect !== 'auto' ? st.screenshotAspect.replace(':', ' / ') : '';
    shotMiniCanvas.style.aspectRatio = aspectVal;
    shotMiniCanvas.style.width = aspectVal ? 'auto' : '100%';
    shotMiniCanvas.style.minWidth = aspectVal ? '120px' : '';
    shotMiniCanvas.style.background = canvasBg;
    shotMiniCanvas.style.padding = `${padPx}px`;

    const multi = !!st.screenshotThread;
    miniCard2.card.hidden = !multi;
    shotMiniCardsWrap.dataset.layout = multi ? (st.screenshotLayout || 'stack') : 'stack';
    shotMiniCardsWrap.style.gap = multi ? `${gapPx}px` : '0px';

    const anon = !!st.screenshotAnonymize || !st.screenshotPartHeader;
    const styleCard = (mc, anonCode, anonName, anonHandle, realName, realHandle) => {
      mc.card.style.background = cardBg;
      mc.card.style.color = textCol;
      mc.card.style.borderRadius = `${radPx}px`;
      mc.card.style.border = st.screenshotBorder ? `1px solid ${borderCol}` : 'none';
      mc.card.style.boxShadow = st.screenshotShadow ? shadowVal : 'none';
      mc.body.style.padding = `${inPadPx}px`;
      mc.dots.hidden = st.screenshotChrome !== 'dots';
      mc.head.hidden = !st.screenshotPartHeader;
      mc.text.hidden = !st.screenshotPartText;
      if (mc.media) mc.media.hidden = !st.screenshotPartMedia;
      if (mc.quote) mc.quote.hidden = !st.screenshotPartQuote;
      mc.metrics.hidden = !st.screenshotPartMetrics;
      mc.ava.dataset.anon = anon ? anonCode : '';
      mc.nameEl.textContent = anon ? anonName : realName;
      mc.handleEl.textContent = anon ? anonHandle : realHandle;
    };
    styleCard(miniCard1, 'a', 'User A', '@user_a', 'X Minimal', '@xminimal');
    styleCard(miniCard2, 'b', 'User B', '@user_b', 'Reply Author', '@reply_dev');

    shotMiniFooter.hidden = !st.screenshotFooter;
    shotMiniFooter.style.background = cardBg;
    shotMiniFooter.style.color = textCol;
    shotMiniQrBox.hidden = anon;
    const qrLogoKind = st.screenshotQrLogo === 'none' ? 'none'
      : (st.screenshotQrLogo === 'x' || st.screenshotQrLogo === 'twitter') ? st.screenshotQrLogo
      : (st.restoreTwitterLogo ? 'twitter' : 'x');
    shotMiniQrLogo.hidden = qrLogoKind === 'none';
    if (qrLogoKind !== 'none' && shotMiniQrLogo.dataset.logo !== qrLogoKind) {
      shotMiniQrLogo.dataset.logo = qrLogoKind;
      const logoPath = (typeof BRAND_LOGO_PATHS !== 'undefined' && BRAND_LOGO_PATHS[qrLogoKind]) || '';
      shotMiniQrLogo.innerHTML = logoPath ? `<svg viewBox="0 0 24 24"><path fill="${qrLogoKind === 'twitter' ? '#1d9bf0' : '#0f1419'}" d="${logoPath}"/></svg>` : '';
    }
    shotMiniFooterLabel.textContent = anon ? 'Anonymous · x.com' : 'QR · x.com';

    const rawWm = (st.screenshotWatermark || '').trim();
    const showWm = !!rawWm && st.screenshotWatermarkPos !== 'off';
    shotMiniWm.hidden = !showWm;
    if (showWm) {
      const sampleDate = new Date().toLocaleDateString(typeof activeLang === 'function' ? activeLang() : 'en', { year: 'numeric', month: 'short', day: 'numeric' });
      shotMiniWm.textContent = formatWatermarkText(rawWm, { author: 'xminimal', name: 'X Minimal', date: sampleDate }, anon);
      shotMiniWm.style.justifyContent = st.screenshotWatermarkPos === 'bl' ? 'flex-start' : st.screenshotWatermarkPos === 'bc' ? 'center' : 'flex-end';
      shotMiniWm.style.color = canvasLight ? 'rgb(15 20 25 / .72)' : 'rgb(255 255 255 / .88)';
    }

    const notes = [];
    if (anon && st.screenshotFooter) notes.push(t('shotAnonNoQrNote'));
    if (st.screenshotFormat === 'jpeg' && theme === 'transparent') notes.push(t('shotJpegAlphaNote'));
    shotMiniNote.textContent = notes.join(' ');

    const aspectTag = st.screenshotAspect && st.screenshotAspect !== 'auto' ? ` · ${st.screenshotAspect}` : '';
    shotMiniMeta.textContent = `${st.screenshotScale || 2}x · ${(st.screenshotFormat || 'png').toUpperCase()}${aspectTag}`;
  }

  const shotSectionGroup = el('div', { className: 'shot-section-group' },
    shotMiniPreview,
    block('secScreenshot', [
      sw('postScreenshot', 'postScreenshot', 'postScreenshotDesc'),
      shotPresetRow,
      seg('screenshotAction', 'screenshotAction', [['copy', 'actCopy'], ['download', 'actDl'], ['both', 'actBoth']], { dataKey: 'screenshotAction' }),
      el('div', { className: 'chip-wall' },
        chip('screenshotThread', 'screenshotThread'),
        chip('screenshotFullText', 'screenshotFullText'),
        chip('screenshotExcerpt', 'screenshotExcerpt'),
        chip('screenshotFooter', 'screenshotFooter')
      ),
    ], { actions: el('span', { className: 'mini-actions' }, shotResetBtn), noteKey: 'screenshotNote' }),
    block('', [shotDetailAcc], { raw: true })
  );

  wsTools.append(
    block('secActionOrder', [actionOrderList], {
      actions: el('span', { className: 'mini-actions' }, actionOrderResetBtn),
      noteKey: 'actionOrderNote',
    }),
    block('secDownload', [
      el('div', { className: 'chip-wall' },
        chip('mediaDownloadEnabled', 'mediaDownloadEnabled')
      ),
      sw('rightClickSaveOrig', 'rightClickSaveOrig', 'rightClickSaveOrigDesc'),
      el('label', { className: 'field', dataset: { searchKey: 'tplTitle', searchExtra: 'downloadFilenameTemplate' } },
        el('span', { className: 'field-label', dataset: { i18n: 'tplTitle' } }),
        tokenBar,
        tplInput
      ),
      tplPreview,
    ], { noteKey: 'tplNote' }),
    block('', [historyAcc], { raw: true }),
    shotSectionGroup,
    block('secAudio', [
      sw('rememberVideoVolume', 'rememberVideoVolume', 'rememberVideoVolumeDesc'),
      slider(null, 'volumeLabel', 0, 100, 0.1, { id: 'video-volume' }),
      sw('balanceVideoAudio', 'balanceVideoAudio', 'balanceVideoAudioDesc'),
      el('p', { className: 'inote', id: 'audio-state', attrs: { role: 'status' }, dataset: { i18n: 'audioIdle' } }),
    ])
  );

  // =========================================================================
  // WORKSPACE 4: System — Language + Backup + Sync + Live Custom CSS + Experimental Lab
  // =========================================================================
  const LANG_OPTIONS = [
    ['auto', 'langAuto', false],
    ['en', 'English', true],
    ['ja', '日本語', true],
    ['ko', '한국어', true],
    ['zh-Hant', '繁體中文', true],
    ['zh-Hans', '简体中文', true],
  ];

  wsSystem.append(
    block('secLanguage', [
      seg('language', 'langLabel', LANG_OPTIONS, { dataKey: 'language', wrapGrid: true }),
    ]),
    block('secBackup', [
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'export', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'exportBtn', searchKey: 'exportBtn' } }),
        el('button', { type: 'button', className: 'action', id: 'import', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'importBtn', searchKey: 'importBtn' } }),
        el('button', { type: 'button', className: 'action danger', id: 'reset', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'resetBtn', searchKey: 'resetBtn' } }),
        el('input', { type: 'file', id: 'import-file', accept: 'application/json,.json', hidden: true })
      ),
    ], { noteKey: 'backupNote' }),
    block('secSync', [
      seg('sync-provider', 'syncProvider', [['drive', 'Google Drive', true], ['webdav', 'WebDAV', true]]),
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'syncUrl', searchExtra: 'sync url' } },
        el('span', { className: 'field-label', id: 'sync-url-label', dataset: { i18n: 'syncUrl' } }),
        el('input', { type: 'url', id: 'sync-url', placeholder: 'https://…', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'drive', searchKey: 'syncKey', searchExtra: 'sync key' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncKey' } }),
        el('input', { type: 'password', id: 'sync-key', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'webdav', searchKey: 'syncUser', searchExtra: 'webdav username' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncUser' } }),
        el('input', { type: 'text', id: 'sync-user', autocomplete: 'off', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('label', { className: 'field', dataset: { lgCursor: 'off', syncProvider: 'webdav', searchKey: 'syncPass', searchExtra: 'webdav password' } },
        el('span', { className: 'field-label', dataset: { i18n: 'syncPass' } }),
        el('input', { type: 'password', id: 'sync-password', autocomplete: 'new-password', spellcheck: false, dataset: { lgCursor: 'off' } })
      ),
      el('p', { className: 'inote', id: 'sync-connection', attrs: { role: 'status' } }),
      el('div', { className: 'btn-row' },
        el('button', { type: 'button', className: 'action primary', id: 'sync-now', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncNow' }, attrs: { 'aria-describedby': 'sync-connection' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-test', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncTest' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-save', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncSave' } }),
        el('button', { type: 'button', className: 'action', id: 'sync-discard', hidden: true, dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'syncDiscard' } })
      ),
      el('p', { className: 'inote', id: 'sync-state', attrs: { role: 'status', 'aria-live': 'polite' } }),
      sw(null, 'syncAuto', 'syncAutoDesc', { id: 'sync-auto', describedby: 'sync-connection' }),
    ]),
    block('secCSS', [
      el('label', { className: 'field', dataset: { lgCursor: 'off', searchKey: 'cssTitle', searchExtra: 'customCSS stylesheet' } },
        el('span', { className: 'field-label', dataset: { i18n: 'cssTitle' } }),
        el('small', { dataset: { i18n: 'cssDesc' } }),
        el('textarea', { dataset: { key: 'customCSS', lgCursor: 'off', i18nPlaceholder: 'cssPlaceholder' }, spellcheck: false })
      ),
      el('div', { id: 'css-pending', hidden: true },
        el('p', { className: 'inote', id: 'css-pending-state', attrs: { role: 'status' } }),
        el('details', {}, el('summary', { dataset: { i18n: 'cssReview' } }), el('pre', { id: 'css-pending-text' })),
        el('div', { className: 'btn-row' },
          el('button', { type: 'button', className: 'action primary', id: 'css-accept', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'cssAccept' } }),
          el('button', { type: 'button', className: 'action', id: 'css-keep', dataset: { lgCursor: 'highlight', lgCursorRadius: '7', i18n: 'cssKeep' } })
        )
      ),
    ]),
    block('secExp', [
      el('div', { id: 'experimental-options' },
        sw('expContentVisibility', 'expCV', 'expCVDesc'),
        sw('expDisableAnimations', 'expAnim', 'expAnimDesc'),
        sw('expContainOffscreen', 'expContain', 'expContainDesc'),
        sw('expDeferMedia', 'expDefer', 'expDeferDesc')
      ),
      el('p', { className: 'inote', id: 'experimental-empty', dataset: { i18n: 'expEmpty' } }),
    ], { noteKey: 'expNote' }),
    block('secSupport', [
      sw(null, 'starToggle', 'starToggleDesc', { id: 'star-prompt' }),
    ])
  );

  // =========================================================================
  // Workspace Switching & Wireframe Zone Switching (with keyboard arrow support)
  // =========================================================================
  const TAB_ORDER = ['canvas', 'clean', 'tools', 'system'];
  function selectTab(tab) {
    if (!TAB_ORDER.includes(tab)) return;
    ui.tab = tab;
    for (const btn of shadow.querySelectorAll('.tab-btn')) {
      btn.setAttribute('aria-selected', String(btn.dataset.tab === tab));
    }
    for (const ws of shadow.querySelectorAll('.ws')) {
      ws.dataset.active = String(ws.dataset.ws === tab);
    }
    if (searchInput.value) { searchInput.value = ''; renderSearch(); }
    scrollEl.scrollTop = 0;
  }

  function selectZone(zone) {
    if (!ZONE_TABS.some(z => z[0] === zone)) return;
    ui.zone = zone;
    for (const z of shadow.querySelectorAll('[data-zone]')) {
      z.setAttribute('aria-pressed', String(z.dataset.zone === zone));
    }
    for (const pane of shadow.querySelectorAll('[data-zone-pane]')) {
      pane.dataset.active = String(pane.dataset.zonePane === zone);
    }
  }

  const tabsNav = $('#tabs');
  tabsNav.addEventListener('keydown', ev => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    const i = TAB_ORDER.indexOf(ui.tab);
    if (i < 0) return;
    ev.preventDefault();
    const next = TAB_ORDER[(i + (ev.key === 'ArrowRight' ? 1 : -1) + TAB_ORDER.length) % TAB_ORDER.length];
    selectTab(next);
    shadow.querySelector(`.tab-btn[data-tab="${next}"]`)?.focus();
  });
  for (const btn of shadow.querySelectorAll('.tab-btn')) {
    btn.addEventListener('click', () => selectTab(btn.dataset.tab));
  }
  for (const z of shadow.querySelectorAll('[data-zone]')) {
    z.addEventListener('click', () => selectZone(z.dataset.zone));
  }

  // =========================================================================
  // Live Page Element Picker (Click-to-Edit directly on X; full event capture!)
  // =========================================================================
  let pickOverlay = null, pickLabel = null;
  function ensurePickOverlay() {
    if (pickOverlay) return;
    pickOverlay = document.createElement('div');
    pickOverlay.id = 'xm-picker-box';
    pickOverlay.style.cssText = 'position:fixed;z-index:2147483040;pointer-events:none;border:2px solid #1d9bf0;background:rgb(29 155 240 / .1);border-radius:10px;transition:all 90ms ease;display:none';
    pickLabel = document.createElement('span');
    pickLabel.style.cssText = 'position:absolute;top:-24px;left:0;padding:2px 8px;border-radius:6px;background:#1d9bf0;color:#fff;font:700 11.5px/18px system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgb(0 0 0 / .25)';
    pickOverlay.append(pickLabel);
  }

  function classifyPageTarget(target) {
    if (!(target instanceof Element)) return null;
    if (host.contains(target) || launcherHost.contains(target)) return null;
    const video = target.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"],video');
    if (video) return { el: video, label: t('pickLabelVideo'), tab: 'tools' };
    const layer = target.closest('#layers [role="dialog"],#layers [role="menu"],#layers [data-testid="Dropdown"]');
    if (layer) return { el: layer, label: t('pickLabelOverlay'), tab: 'canvas', zone: 'sidebar' };
    // Never match in-column nav[aria-label] to left navigation (Claude Opus M5).
    const nav = target.closest('[data-xm-nav-panel],header[role="banner"]');
    if (nav) return { el: nav, label: t('pickLabelNav'), tab: 'canvas', zone: 'nav' };
    const sidebar = target.closest('[data-xm-sidebar],[data-testid="sidebarColumn"]');
    if (sidebar) return { el: sidebar, label: t('pickLabelSidebar'), tab: 'canvas', zone: 'sidebar' };
    const article = target.closest('article');
    if (article) return { el: article, label: t('pickLabelPost'), tab: 'clean' };
    const primary = target.closest('[data-xm-primary],[data-testid="primaryColumn"],main');
    if (primary) return { el: primary, label: t('pickLabelTimeline'), tab: 'canvas', zone: 'timeline' };
    return { el: document.body, label: t('pickLabelBg'), tab: 'canvas', zone: 'wallpaper' };
  }

  function onPickMove(ev) {
    if (!ui.picking) return;
    const hit = classifyPageTarget(ev.target);
    if (!hit) { if (pickOverlay) pickOverlay.style.display = 'none'; return; }
    ensurePickOverlay();
    if (!pickOverlay.isConnected && document.body) document.body.append(pickOverlay);
    const r = hit.el.getBoundingClientRect();
    const { leftInset, rightInset } = editorInsets();
    const x = Math.max(leftInset + 2, r.left);
    const y = Math.max(26, r.top);
    const w = Math.max(40, Math.min((document.documentElement.clientWidth || innerWidth) - rightInset - x - 2, r.width));
    const h = Math.max(40, Math.min(innerHeight - y - 4, r.height));
    pickOverlay.style.display = 'block';
    pickOverlay.style.left = `${x}px`;
    pickOverlay.style.top = `${y}px`;
    pickOverlay.style.width = `${w}px`;
    pickOverlay.style.height = `${h}px`;
    pickLabel.textContent = hit.label;
  }

  function onPickBlock(ev) {
    if (!ui.picking) return;
    if (!(ev.target instanceof Element) || host.contains(ev.target) || launcherHost.contains(ev.target)) return;
    ev.preventDefault();
    ev.stopPropagation();
  }

  function onPickClick(ev) {
    if (!ui.picking) return;
    const hit = classifyPageTarget(ev.target);
    if (!hit) return;
    ev.preventDefault();
    ev.stopPropagation();
    setPicking(false);
    if (ui.collapsed) setCollapsed(false);
    selectTab(hit.tab);
    if (hit.zone) selectZone(hit.zone);
    status(t('jumpedMsg', { label: hit.label }));
  }

  function onPickKey(ev) {
    if (ui.picking && ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      setPicking(false);
    }
  }

  function onPickScroll() {
    if (pickOverlay) pickOverlay.style.display = 'none';
  }

  const PICK_BLOCK_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick', 'contextmenu'];
  function setPicking(on) {
    if (ui.picking === on) return;
    ui.picking = on;
    $('#pick-btn').setAttribute('aria-pressed', String(on));
    $('#pick-banner').hidden = !on;
    if (on) {
      document.addEventListener('pointermove', onPickMove, true);
      document.addEventListener('click', onPickClick, true);
      document.addEventListener('keydown', onPickKey, true);
      window.addEventListener('scroll', onPickScroll, true);
      for (const type of PICK_BLOCK_EVENTS) document.addEventListener(type, onPickBlock, true);
      status(t('pickBanner'));
    } else {
      document.removeEventListener('pointermove', onPickMove, true);
      document.removeEventListener('click', onPickClick, true);
      document.removeEventListener('keydown', onPickKey, true);
      window.removeEventListener('scroll', onPickScroll, true);
      for (const type of PICK_BLOCK_EVENTS) document.removeEventListener(type, onPickBlock, true);
      if (pickOverlay) { pickOverlay.style.display = 'none'; pickOverlay.remove(); }
    }
  }
  $('#pick-btn').addEventListener('click', () => setPicking(!ui.picking));
  $('#pick-exit').addEventListener('click', () => setPicking(false));

  // =========================================================================
  // Safe Live Original-X Comparison + Persisted Settings Protection (Claude Opus H1 & H2)
  // =========================================================================
  let previewBaseline = null, previewRaf = 0, scrubKey = '', cancelledScrubKey = '', activeScrubInput = null, scrubCancelledUntilRelease = false;

  function persistedSettings() {
    const base = previewBaseline || settings;
    return ui.comparing ? { ...base, enabled: ui.savedEnabled } : { ...base };
  }

  function leaveCompare(restore = false) {
    if (!ui.comparing) return;
    ui.comparing = false;
    $('#compare-btn').setAttribute('aria-pressed', 'false');
    $('#compare-banner').hidden = true;
    if (restore) settings = { ...settings, enabled: ui.savedEnabled };
  }

  function applyRemoteSettings(incoming) {
    const prevLang = activeLang();
    ui.savedEnabled = incoming.enabled;
    if (ui.comparing) {
      settings = { ...incoming, enabled: false };
    } else if (previewBaseline && scrubKey) {
      const scrubbed = settings[scrubKey];
      previewBaseline = { ...incoming };
      settings = { ...incoming, [scrubKey]: scrubbed };
    } else {
      previewBaseline = null;
      settings = incoming;
    }
    apply();
    if (booted) refresh();
    updateVideoAudio();
    if (activeLang() !== prevLang) relocalizeAll();
    else if (ui.open) syncUI();
  }

  function setCompareOriginal(on) {
    if (ui.comparing === on) return;
    if (on) {
      if (!settings.enabled) { status(t('alreadyOffMsg')); return; }
      ui.savedEnabled = settings.enabled;
      ui.comparing = true;
      settings = { ...settings, enabled: false };
    } else {
      ui.comparing = false;
      settings = { ...settings, enabled: ui.savedEnabled };
    }
    $('#compare-btn').setAttribute('aria-pressed', String(ui.comparing));
    $('#compare-banner').hidden = !ui.comparing;
    apply();
    if (booted) refresh();
    updateVideoAudio();
    syncUI();
    status(ui.comparing ? t('comparingMsg') : t('restoredMsg'));
  }

  $('#compare-btn').addEventListener('click', () => setCompareOriginal(!ui.comparing));
  $('#compare-exit').addEventListener('click', () => setCompareOriginal(false));

  // Master power button in footer
  $('#power-btn').addEventListener('click', ev => {
    if (!ev.isTrusted) return;
    if (ui.comparing) leaveCompare(true);
    commit({ ...settings, enabled: !settings.enabled });
  });

  // =========================================================================
  // Instant Search across all 4 workspaces & zones (accurate titles & visibility check)
  // =========================================================================
  const ALIASES = new Map([
    ['ads', 'hideAds'], ['sync', 'secSync'], ['cursor', 'cursorMode'], ['download', 'mediaDownloadEnabled'],
    ['screenshot', 'postScreenshot'], ['glass', 'timelineMode'], ['blur', 'blur'], ['background', 'showBackground'],
    ['wallpaper', 'showBackground'], ['nav', 'navLabels'], ['font', 'systemFont'], ['time', 'postTimeMode'],
    ['volume', 'rememberVideoVolume'], ['mute', 'keywordsTitle'], ['backup', 'exportBtn'], ['css', 'cssTitle'],
    ['grok', 'hideGrok'], ['radius', 'rTimeline'], ['star', 'starToggle'], ['width', 'width'],
    ['center', 'centerTimeline'], ['liquid', 'timelineMode'], ['floating', 'floatingTimeline'],
    ['language', 'langLabel'], ['lang', 'langLabel'], ['order', 'secActionOrder'],
    ['watermark', 'shotWatermark'], ['anonymize', 'shotAnonymize'], ['aspect', 'shotAspect'], ['studio', 'postScreenshot'],
  ]);

  let searchIndex = [];
  function isNodeCurrentlyAvailable(node) {
    let cur = node;
    while (cur && cur !== editorForm) {
      if (cur.hidden && !cur.classList.contains('ws') && !cur.hasAttribute('data-zone-pane')) return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function rebuildSearchIndex() {
    searchIndex = [];
    const frag = document.createDocumentFragment();
    const wsNames = { canvas: t('tabCanvas'), clean: t('tabClean'), tools: t('tabTools'), system: t('tabSystem') };
    const zoneNames = Object.fromEntries(ZONE_TABS.map(([z, k]) => [z, t(k)]));
    for (const node of editorForm.querySelectorAll('[data-search-key],[data-search-nav]')) {
      const ws = node.closest('.ws')?.dataset.ws || 'canvas';
      const zone = node.closest('[data-zone-pane]')?.dataset.zonePane || '';
      const key = node.dataset.searchKey || '';
      const navKey = node.dataset.searchNav || '';
      const title = navKey ? navLabel(navKey) : (key ? t(key) : '');
      if (!title) continue;
      const breadcrumb = [wsNames[ws], zone ? zoneNames[zone] : ''].filter(Boolean).join(' › ');
      const enTitle = navKey ? (I18N_NAV.en[navKey] || navKey) : (I18N.en[key] || '');
      const text = [title, enTitle, breadcrumb, node.dataset.searchExtra || '', key, navKey, node.id].join(' ').toLowerCase();
      const hit = el('button', { type: 'button', className: 's-hit', dataset: { lgCursor: 'highlight', lgCursorRadius: '8' } },
        el('span', {}, el('strong', { text: title }), el('small', { text: breadcrumb })),
        el('span', { html: icon(SVG.chevron) }).firstChild
      );
      hit.addEventListener('click', () => {
        searchInput.value = '';
        renderSearch();
        selectTab(ws);
        if (zone) selectZone(zone);
        const acc = node.closest('details.acc');
        if (acc) acc.open = true;
        node.scrollIntoView?.({ block: 'center', behavior: 'instant' });
        node.classList.remove('flash');
        void node.offsetWidth;
        node.classList.add('flash');
        const focusable = node.matches('button,input,textarea') ? node : node.querySelector('input,button,textarea');
        focusable?.focus?.({ preventScroll: true });
      });
      frag.append(hit);
      searchIndex.push({ hit, node, text, key });
    }
    searchResults.replaceChildren(frag);
  }

  function renderSearch() {
    const raw = searchInput.value.trim();
    const q = raw.toLowerCase();
    searchClear.hidden = !searchInput.value;
    const searching = !!q;
    searchWrap.hidden = !searching;
    editorForm.hidden = searching;
    if (!searching) return;
    const aliasKey = ALIASES.get(q);
    let count = 0;
    for (const item of searchIndex) {
      const visible = isNodeCurrentlyAvailable(item.node);
      const ok = visible && (item.text.includes(q) || (aliasKey && item.key === aliasKey));
      item.hit.hidden = !ok;
      if (ok) count++;
    }
    searchEmpty.hidden = count > 0;
    searchEmpty.textContent = t('searchEmpty', { q: raw });
  }

  function toggleSearch(force) {
    ui.searchOpen = force !== undefined ? force : !ui.searchOpen;
    searchBar.hidden = !ui.searchOpen;
    $('#search-toggle').setAttribute('aria-pressed', String(ui.searchOpen));
    if (ui.searchOpen) { searchInput.focus(); }
    else { searchInput.value = ''; renderSearch(); }
  }
  $('#search-toggle').addEventListener('click', () => toggleSearch());
  searchInput.addEventListener('input', renderSearch);
  searchClear.addEventListener('click', () => { searchInput.value = ''; renderSearch(); searchInput.focus(); });
  searchInput.addEventListener('keydown', ev => {
    if (ev.isComposing || !searchInput.value.trim()) return;
    const first = searchResults.querySelector('.s-hit:not([hidden])');
    if (ev.key === 'Enter') { ev.preventDefault(); first?.click(); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); first?.focus(); }
  });

  // =========================================================================
  // Dock Side, Collapse, Resize & Live Viewport Integration
  // =========================================================================
  let animTimer = 0;
  function syncEditorViewport(animate = false) {
    const info = editorInsets();
    studio.dataset.open = String(ui.open);
    studio.dataset.collapsed = String(ui.collapsed);
    studio.dataset.side = ui.side;
    // Match clamped push width at 768-900px so editor never overlaps page content (Claude Opus M4).
    studio.style.setProperty('--w', `${info.push ? info.width : ui.width}px`);

    expandPill.dataset.visible = String(ui.open && ui.collapsed);
    expandPill.dataset.side = ui.side;
    $('#dock-left').setAttribute('aria-pressed', String(ui.side === 'left'));
    $('#dock-right').setAttribute('aria-pressed', String(ui.side === 'right'));

    root.dataset.xmEditorOpen = String(info.push);
    root.dataset.xmEditorSide = ui.side;
    root.style.setProperty('--xm-editor-left', `${info.leftInset}px`);
    root.style.setProperty('--xm-editor-right', `${info.rightInset}px`);
    root.style.setProperty('--xm-editor-width', `${info.width}px`);

    if (animate) {
      clearTimeout(animTimer);
      root.dataset.xmEditorAnimate = 'true';
      animTimer = setTimeout(() => {
        delete root.dataset.xmEditorAnimate;
        if (booted) { refresh(); starPrompt?.update(); }
      }, 270);
    } else if (animTimer || root.dataset.xmEditorAnimate) {
      clearTimeout(animTimer);
      animTimer = 0;
      delete root.dataset.xmEditorAnimate;
    }
    if (booted) { refresh(); starPrompt?.update(); }
  }

  function setDockSide(side) {
    if ((side !== 'left' && side !== 'right') || ui.side === side) return;
    ui.side = side;
    saveEditorPrefs();
    // #studio switches edges immediately; snap body padding and floating search in the same frame.
    syncEditorViewport(false);
    status(side === 'left' ? t('dockLeftMsg') : t('dockRightMsg'));
  }
  $('#dock-left').addEventListener('click', () => setDockSide('left'));
  $('#dock-right').addEventListener('click', () => setDockSide('right'));

  function setCollapsed(collapsed) {
    if (!ui.open || ui.collapsed === collapsed) return;
    ui.collapsed = collapsed;
    syncEditorViewport(true);
  }
  $('#collapse-btn').addEventListener('click', () => setCollapsed(true));
  $('#expand-btn').addEventListener('click', () => setCollapsed(false));

  // Inner-edge drag resize
  {
    const resizer = $('#resizer');
    let dragging = false, startX = 0, startW = 368, raf = 0;
    resizer.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 || !ui.open || ui.collapsed) return;
      ev.preventDefault();
      dragging = true; startX = ev.clientX; startW = ui.width;
      studio.dataset.resizing = 'true';
      resizer.setPointerCapture?.(ev.pointerId);
    });
    resizer.addEventListener('pointermove', ev => {
      if (!dragging) return;
      const delta = ui.side === 'left' ? ev.clientX - startX : startX - ev.clientX;
      const vw = document.documentElement.clientWidth || innerWidth || 1280;
      const maxW = Math.min(480, Math.max(310, vw - 420));
      const next = Math.min(maxW, Math.max(310, Math.round(startW + delta)));
      if (next === ui.width) return;
      ui.width = next;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncEditorViewport(false); });
    });
    const finish = () => {
      if (!dragging) return;
      dragging = false;
      delete studio.dataset.resizing;
      saveEditorPrefs();
      syncEditorViewport(false);
    };
    resizer.addEventListener('pointerup', finish);
    resizer.addEventListener('pointercancel', finish);
  }

  // =========================================================================
  // Localization Engine (live switching across en / ja / ko / zh-Hant / zh-Hans)
  // =========================================================================
  function localizeRoot(container) {
    for (const node of container.querySelectorAll('[data-i18n]')) {
      node.textContent = t(node.dataset.i18n);
    }
    for (const node of container.querySelectorAll('[data-i18n-nav]')) {
      const k = node.dataset.i18nNav;
      node.textContent = navLabel(k);
    }
    for (const node of container.querySelectorAll('[data-nav-tile]')) {
      const k = node.dataset.navTile;
      node.title = k === 'more' ? t('navMoreTip') : navLabel(k);
      const input = node.querySelector('input');
      if (input) input.setAttribute('aria-label', navLabel(k));
    }
    for (const node of container.querySelectorAll('[data-i18n-title]')) {
      node.title = t(node.dataset.i18nTitle);
    }
    for (const node of container.querySelectorAll('[data-i18n-aria]')) {
      node.setAttribute('aria-label', t(node.dataset.i18nAria));
    }
    for (const node of container.querySelectorAll('[data-i18n-placeholder]')) {
      node.placeholder = t(node.dataset.i18nPlaceholder);
    }
  }

  function relocalizeAll() {
    localizeRoot(launcherShadow);
    localizeRoot(shadow);
    rebuildSearchIndex();
    starPrompt?.relocalize?.();
    mediaDownloader?.relocalize?.();
    postScreenshot?.relocalize?.();
    if (typeof syncTimelineLiquidUI === 'function') syncTimelineLiquidUI();
    if (typeof syncSidebarLiquidUI === 'function') syncSidebarLiquidUI();
    if (typeof syncAudioStateUI === 'function') syncAudioStateUI();
    if (ui.open) syncUI();
    if (booted) refresh();
  }

  // =========================================================================
  // Sync UI State <-> Settings + Live Preview Scrubbing + Commit
  // =========================================================================
  const systemReducedTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  systemReducedTransparency.addEventListener?.('change', () => { refresh(); if (ui.open) syncUI(); });

  const PX_KEYS = ['blur', 'sidebarBlur', 'width', 'navRadius', 'sidebarRadius', 'timelineRadius', 'floatingRadius', 'itemRadius', 'screenshotPad', 'screenshotGap', 'screenshotInnerPad', 'screenshotRadius', 'screenshotWidth'];
  const DEG_KEYS = ['screenshotCustomAngle'];

  function formatRangeOutput(key, val) {
    if (key === 'screenshotWidth') return val <= 0 ? t('shotWidthAuto') : `${val} px`;
    if (DEG_KEYS.includes(key)) return `${val}°`;
    return `${val}${PX_KEYS.includes(key) ? ' px' : '%'}`;
  }

  function status(message, error = false) {
    const node = $('#status');
    node.textContent = message;
    node.style.color = error ? 'var(--danger)' : '';
  }

  function syncUI() {
    const effective = ui.comparing ? { ...settings, enabled: ui.savedEnabled } : settings;
    for (const input of shadow.querySelectorAll('[data-key]')) {
      const key = input.dataset.key;
      const val = effective[key];
      if (input.type === 'checkbox') input.checked = val;
      else if (input.type === 'radio') input.checked = String(val) === input.value;
      else if (input !== shadow.activeElement) {
        input.value = key === 'screenshotWidth' ? String(val > 0 ? val : 560) : val;
      }
      if (input.type === 'range') {
        const out = key === 'screenshotWidth' ? shotWidthOut : input.nextElementSibling;
        if (out) out.textContent = formatRangeOutput(key, val);
      }
    }
    syncScreenshotPreviewUI(effective);
    for (const input of shadow.querySelectorAll('[data-nav]')) {
      input.checked = !effective.navHidden.includes(input.dataset.nav);
    }

    // Sync integrated multi-state combo controls
    const searchMode = effective.hideSearch ? 'hidden' : effective.transparentSearch ? 'transparent' : 'default';
    for (const r of shadow.querySelectorAll('[data-combo="searchBar"]')) r.checked = r.value === searchMode;
    const cursorMode = !effective.magneticCursor ? 'off' : effective.hideNativeCursor ? 'only' : 'glass';
    for (const r of shadow.querySelectorAll('[data-combo="cursorMode"]')) r.checked = r.value === cursorMode;
    const shareMode = !effective.fixupCopy ? 'native' : effective.hideNativeCopyLink ? 'replace' : 'both';
    for (const r of shadow.querySelectorAll('[data-combo="shareCopy"]')) r.checked = r.value === shareMode;

    // Power button & live dot
    $('#power-btn').setAttribute('aria-pressed', String(effective.enabled));
    $('#power-label').textContent = effective.enabled ? t('powerOn') : t('powerOff');
    $('#brand-dot').dataset.off = String(!effective.enabled || ui.comparing);

    // Update live mini-wireframe summary
    wfStage.style.backgroundImage = effective.showBackground && effective.background ? `url(${JSON.stringify(effective.background)})` : 'none';
    wfStage.style.setProperty('--wf-dim', String(effective.showBackground && effective.background ? effective.backgroundDim / 100 : 0));
    $('#wf-tl-meta').textContent = `${effective.width} px`;
    $('#wf-nav-meta').textContent = effective.navLabels === 'hidden' ? t('wfIcons') : effective.navLabels === 'hover' ? t('wfHover') : t('wfExpanded');
    $('#wf-side-meta').textContent = effective.hideSidebar ? t('wfHidden') : t('wfShown');
    $('#wf-sidebar').dataset.hiddenZone = String(effective.hideSidebar);

    for (const b of shadow.querySelectorAll('[data-width-preset]')) {
      b.dataset.active = String(Number(b.dataset.widthPreset) === effective.width);
    }

    renderActionOrderUI(effective.postActionOrder, effective);
    syncFilterUI();
    $('#experimental-empty').hidden = !!$('#experimental-options').children.length;
    $('#star-prompt').checked = !!starPrompt?.visible();
    syncVideoVolume();
    syncDownloadHistoryUI();
    syncConnectionUI();

    if ($('#image-url') !== shadow.activeElement) {
      $('#image-url').value = effective.background.startsWith('https:') ? effective.background : '';
    }
    $('#image-state').textContent = !effective.background
      ? t('imgNone')
      : effective.background.startsWith('data:') ? t('imgLocal') : t('imgUrl');
    $('#image-thumb').style.backgroundImage = effective.background ? `url(${JSON.stringify(effective.background)})` : 'none';
    $('#clear-image').disabled = !effective.background;

    const glass = effective.timelineMode === 'glass' || !!effective.background;
    for (const row of shadow.querySelectorAll('[data-glass]')) row.hidden = !glass;
    $('#liquid-options').hidden = effective.timelineMode !== 'liquid';
    $('#sidebar-liquid-options').hidden = effective.sidebarMode !== 'liquid';
    for (const row of shadow.querySelectorAll('[data-sidebar-glass]')) row.hidden = effective.sidebarMode === 'solid';

    const tlRadiusInput = $('[data-key="timelineRadius"]');
    tlRadiusInput.disabled = !effective.floatingTimeline;
    $('#timeline-radius-row').title = effective.floatingTimeline ? '' : t('timelineRadiusHint');

    syncPendingCSSUI();

    const reduced = systemReducedTransparency.matches;
    const honorReduced = reduced && !effective.ignoreReducedTransparency;
    $('#reduced-transparency-row').hidden = !reduced;
    $('#timeline-reduced-note').hidden = !honorReduced || effective.timelineMode === 'solid' || !effective.background;

    if ($('#download-template-preview')) {
      $('#download-template-preview').textContent = t('tplPreview', { name: downloadFilenamePreview(effective.downloadFilenameTemplate) });
    }
    if (typeof syncTimelineLiquidUI === 'function') syncTimelineLiquidUI();
    if (typeof syncSidebarLiquidUI === 'function') syncSidebarLiquidUI();
    if (searchInput.value.trim()) renderSearch();
  }

  function scheduleLivePreview() {
    if (previewRaf) return;
    previewRaf = requestAnimationFrame(() => {
      previewRaf = 0;
      apply();
      if (booted) refresh();
    });
  }

  function commit(next, retryEffect = '', track = true) {
    if (ui.comparing) {
      const prevCompareEnabled = settings.enabled;
      leaveCompare(true);
      if (track && next.enabled === prevCompareEnabled) {
        next = { ...next, enabled: ui.savedEnabled };
      }
    }
    const clean = normalize(next);
    const baseline = previewBaseline || settings;
    previewBaseline = null;
    scrubKey = '';
    activeScrubInput = null;
    scrubCancelledUntilRelease = false;
    if (lastPresetKeys) {
      for (const k of lastPresetKeys) {
        if (clean[k] !== baseline[k]) { clearPresetUndo(); break; }
      }
    }
    try { GM_setValue(KEY, clean); }
    catch (error) {
      settings = baseline;
      status(t('saveFailed', { msg: error.message || 'Storage quota' }), true);
      apply(); if (booted) refresh(); syncUI();
      return false;
    }
    if (track) markSyncFields(baseline, clean);
    const langChanged = clean.language !== baseline.language;
    const resetLiquid = retryEffect === 'timeline' || clean.liquidTier !== baseline.liquidTier || (clean.timelineMode === 'liquid' && baseline.timelineMode !== 'liquid');
    const resetSidebar = retryEffect === 'sidebar' || clean.sidebarTier !== baseline.sidebarTier || (clean.sidebarMode === 'liquid' && baseline.sidebarMode !== 'liquid');
    settings = clean;
    storageError = '';
    if (resetLiquid) liquid?.resetPerformance();
    if (resetSidebar) {
      for (const effect of sidebarLiquids) effect.controller.resetPerformance();
      for (const record of interfaceGlass.values()) record.controller.resetPerformance();
    }
    apply();
    refresh();
    updateVideoAudio();
    if (langChanged) relocalizeAll();
    else syncUI();
    if (track) syncController?.changed();
    status(t('savedMsg'));
    return true;
  }

  function cancelActiveScrub() {
    if (!previewBaseline) return false;
    const key = scrubKey;
    const input = activeScrubInput;
    settings = previewBaseline;
    previewBaseline = null;
    cancelledScrubKey = key;
    scrubKey = '';
    scrubCancelledUntilRelease = true;
    if (input && key) {
      input.value = key === 'screenshotWidth' ? String(settings[key] > 0 ? settings[key] : 560) : String(settings[key]);
      const out = key === 'screenshotWidth' ? shotWidthOut : input.nextElementSibling;
      if (out) out.textContent = formatRangeOutput(key, settings[key]);
    }
    const release = () => {
      scrubCancelledUntilRelease = false;
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
    };
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    apply();
    if (booted) refresh();
    syncUI();
    return true;
  }

  function closeSettings() {
    if (!ui.open) return;
    if (ui.picking) setPicking(false);
    if (ui.comparing) setCompareOriginal(false);
    cancelActiveScrub();
    clearPresetUndo();
    // Restore committed customCSS if user closed while typing without blur (Claude Opus L4).
    const cssInput = $('[data-key="customCSS"]');
    if (cssInput && cssInput.value !== settings.customCSS) {
      cssInput.value = settings.customCSS;
      customStyle.textContent = settings.enabled ? settings.customCSS : '';
    }
    $('#sync-key').value = '';
    $('#sync-password').value = '';
    syncConnectionUI();
    ui.open = false;
    ui.collapsed = false;
    syncEditorViewport(true);
  }

  function openSettings() {
    if (!host.isConnected && document.body) document.body.append(host);
    if (ui.open && ui.collapsed) { setCollapsed(false); syncUI(); return; }
    ui.open = true;
    ui.collapsed = false;
    syncUI();
    syncEditorViewport(true);
    status(storageError || t('readyMsg'), !!storageError);
    $('#studio-title').focus({ preventScroll: true });
  }

  function toggleSettings() {
    if (ui.open && !ui.collapsed) closeSettings();
    else openSettings();
  }

  launcherBtn.addEventListener('click', toggleSettings);
  $('#close').addEventListener('click', closeSettings);
  $('#expand-close').addEventListener('click', closeSettings);
  expandPill.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeSettings(); } });
  editorForm.addEventListener('submit', ev => ev.preventDefault());

  for (const type of ['keydown', 'keypress', 'keyup']) {
    host.addEventListener(type, ev => ev.stopPropagation());
  }
  studio.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      if (cancelActiveScrub()) return;
      if (ui.picking) { setPicking(false); return; }
      if (ui.searchOpen) { toggleSearch(false); return; }
      closeSettings();
      return;
    }
    if (ev.key === '/' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const active = shadow.activeElement;
      const isText = active && (
        active.tagName === 'TEXTAREA' ||
        (active.tagName === 'INPUT' && /^(text|search|url|password|email|tel|number)$/i.test(active.type))
      );
      if (!isText) {
        ev.preventDefault();
        toggleSearch(true);
      }
    }
  });

  shadow.addEventListener('pointerdown', ev => {
    if (ev.target?.type === 'range' && ev.target.dataset?.key) {
      cancelledScrubKey = '';
      scrubCancelledUntilRelease = false;
    }
  });
  shadow.addEventListener('keydown', ev => {
    if (ev.target?.type === 'range' && ev.target.dataset?.key && ev.key !== 'Escape') {
      cancelledScrubKey = '';
      scrubCancelledUntilRelease = false;
    }
  });

  // Real-time scrubbing for sliders & live customCSS typing
  shadow.addEventListener('input', ev => {
    const target = ev.target;
    if (target.type === 'range' && target.dataset.key) {
      const key = target.dataset.key;
      const out = key === 'screenshotWidth' ? shotWidthOut : target.nextElementSibling;
      if (scrubCancelledUntilRelease && cancelledScrubKey === key) {
        target.value = key === 'screenshotWidth' ? String(settings[key] > 0 ? settings[key] : 560) : String(settings[key]);
        if (out) out.textContent = formatRangeOutput(key, settings[key]);
        return;
      }
      const val = Number(target.value);
      if (out) out.textContent = formatRangeOutput(key, val);
      if (ev.isTrusted && Number.isFinite(val)) {
        if (ui.comparing) setCompareOriginal(false);
        if (!previewBaseline) previewBaseline = { ...settings };
        scrubKey = key;
        activeScrubInput = target;
        cancelledScrubKey = '';
        settings = { ...settings, [key]: val };
        if (key === 'width') $('#wf-tl-meta').textContent = `${val} px`;
        if (key.startsWith('screenshot')) {
          syncScreenshotPreviewUI(settings);
        } else {
          scheduleLivePreview();
        }
      }
      return;
    }
    if (target.type === 'range') {
      target.nextElementSibling.textContent = `${Number(target.value)}%`;
      return;
    }
    if (target.dataset?.key === 'customCSS' && ev.isTrusted) {
      customStyle.textContent = settings.enabled ? target.value : '';
    }
  });

  // Commit user edits (direct keys, nav matrix, and integrated combo controls)
  shadow.addEventListener('change', ev => {
    if (!ev.isTrusted) return;
    const input = ev.target;
    if (input.id === 'star-prompt') {
      starPrompt?.setVisible(input.checked);
      status(t('savedMsg'));
      return;
    }
    if (input.dataset.combo) {
      const combo = input.dataset.combo, v = input.value;
      if (combo === 'searchBar') {
        commit({ ...settings, hideSearch: v === 'hidden', transparentSearch: v === 'transparent' });
      } else if (combo === 'cursorMode') {
        commit({ ...settings, magneticCursor: v !== 'off', hideNativeCursor: v === 'only' });
      } else if (combo === 'shareCopy') {
        commit({ ...settings, fixupCopy: v !== 'native', hideNativeCopyLink: v === 'replace' });
      }
      return;
    }
    if (input.dataset.key) {
      const key = input.dataset.key;
      if (input.type === 'range' && cancelledScrubKey === key) {
        cancelledScrubKey = '';
        scrubCancelledUntilRelease = false;
        activeScrubInput = null;
        input.value = key === 'screenshotWidth' ? String(settings[key] > 0 ? settings[key] : 560) : String(settings[key]);
        syncUI();
        return;
      }
      scrubKey = '';
      activeScrubInput = null;
      const val = input.type === 'checkbox' ? input.checked
        : (input.type === 'range' || key === 'screenshotScale') ? Number(input.value)
        : input.value;
      const extra = key === 'liquidTier' ? { liquidLite: val === 'lite' }
        : key === 'sidebarTier' ? { sidebarLite: val === 'lite' }
        : (key === 'screenshotTheme' && val !== 'auto' && settings.screenshotPad === 0)
          ? { screenshotPad: 24, screenshotRadius: settings.screenshotRadius || 14, screenshotShadow: true }
          : {};
      commit({ ...settings, [key]: val, ...extra });
      return;
    }
    if (input.dataset.nav) {
      commit({
        ...settings,
        navHidden: [...shadow.querySelectorAll('[data-nav]:not(:checked)')].map(node => node.dataset.nav),
      });
    }
  });

  window.addEventListener('resize', () => {
    if (ui.open) syncEditorViewport(false);
  });

  // Initial localization pass on load
  localizeRoot(launcherShadow);
  localizeRoot(shadow);
  rebuildSearchIndex();
