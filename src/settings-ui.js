  const host = document.createElement('div');
  host.id = 'xm-settings';
  host.dataset.placement = 'menu';
  // Closed, so page scripts cannot read sync keys or WebDAV passwords typed into the settings form.
  const shadow = host.attachShadow({mode:'closed'});
  const SYNC_URL_LABEL={drive:'Apps Script 的 /exec 網址',webdav:'同步 JSON 檔案的完整網址（資料夾需已存在）'};
  if (document.body) document.body.append(host);
  shadow.innerHTML = `
    <style>
      :host{font:14px/1.5 system-ui,sans-serif;color:var(--xm-text,#101214);color-scheme:var(--xm-scheme,light)}
      *{box-sizing:border-box}button,input,select,textarea{font:inherit}button,select,input[type=checkbox],input[type=range]{cursor:pointer}
      button{color:inherit}button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--xm-text);outline-offset:3px}
      #launcher{display:flex;align-items:center;gap:14px;border:0;border-radius:24px;background:transparent;color:inherit;min-height:44px;padding:10px 12px;max-width:100%;white-space:nowrap}
      #launcher:hover{background:var(--xm-hover,#eee)}#launcher svg{width:24px;height:24px;flex:none}#launcher span{font-size:20px;line-height:24px}
      :host([data-placement=nav]){display:block;width:100%;align-self:stretch;flex-shrink:0}
      :host([data-placement=nav]) #launcher{color:var(--xm-nav-text,var(--xm-text));border-radius:12px}:host([data-placement=nav]) #launcher:hover{background:var(--xm-nav-hover,var(--xm-hover))}
      :host([data-placement=nav][data-labels=hidden]) #launcher-label,:host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher-label{display:none}
      :host([data-placement=nav]) #launcher{height:48px;min-height:48px;padding:12px 24px;gap:20px}:host([data-placement=nav][data-labels=hidden]) #launcher,:host([data-placement=nav][data-labels=hover]:not([data-nav-expanded])) #launcher{width:48px;max-width:48px;margin-inline:12px;justify-content:center;padding:12px}
      :host([data-placement=tabbar]){display:flex;flex:1 1 0;min-width:0;align-items:center;justify-content:center}
      :host([data-placement=tabbar]) #launcher{width:48px;height:48px;min-height:48px;padding:12px;justify-content:center;border-radius:999px}:host([data-placement=tabbar]) #launcher-label{display:none}
      :host([data-placement=menu]) #launcher{display:none}

      /* The settings dialog follows X's own settings modal: a category list on the left, one page at a time on the right. */
      dialog{width:min(1120px,calc(100vw - 32px));height:min(680px,calc(100dvh - 48px));max-width:none;max-height:none;margin:auto;padding:0;border:1px solid var(--xm-line,#ddd);border-radius:16px;background:var(--xm-panel,#fff);color:var(--xm-text,#111);overscroll-behavior:contain;font:15px/20px TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,"Noto Sans TC","PingFang TC",sans-serif;--xm-accent:#1d9bf0}
      dialog[open]{display:flex;flex-direction:column;overflow:hidden}dialog::backdrop{background:rgb(0 0 0 / .45)}
      #settings-body{display:flex;flex:1;min-height:0}
      dialog[data-xm-ui-glass]{isolation:isolate;background:rgb(var(--xm-rgb) / max(.92,var(--xm-sidebar-opacity)));backdrop-filter:blur(var(--xm-sidebar-blur))}
      dialog[data-xm-ui-glass]:not([data-xm-glass-renderer="off"]){background:transparent;backdrop-filter:none}
      dialog[data-xm-ui-floating]{border-color:transparent}
      @media(forced-colors:active){dialog[data-xm-ui-glass]{background:Canvas}}
      small{display:block;font-size:13px;line-height:16px;color:var(--xm-muted)}
      .icon-button{width:36px;height:36px;display:grid;place-items:center;padding:0;border:0;border-radius:9999px;background:transparent}.icon-button:hover{background:var(--xm-hover)}.icon-button svg{width:20px;height:20px}
      #toc{width:320px;flex:none;display:flex;flex-direction:column;min-height:0;border-right:1px solid var(--xm-line)}
      #toc-header{display:none;height:56px;flex:none;grid-template-columns:52px minmax(0,1fr) 52px;align-items:center;padding:0 8px}#toc-header h1{grid-column:2;margin:0;text-align:center;font-size:17px;line-height:20px;font-weight:700}#toc-close{grid-column:3;justify-self:end}
      #search-box{display:flex;align-items:center;gap:10px;height:40px;flex:none;margin:16px 16px 8px;padding:0 14px;border:1px solid var(--xm-line);border-radius:9999px;color:var(--xm-muted);cursor:text}#search-box:focus-within{border-color:var(--xm-accent);box-shadow:0 0 0 1px var(--xm-accent)}#search-box svg{width:18px;height:18px;flex:none}
      #search{flex:1;min-width:0;height:100%;padding:0;border:0;background:transparent;color:var(--xm-text);font-size:15px}#search:focus-visible{outline:0}#search::placeholder{color:var(--xm-muted)}
      #toc-list{list-style:none;margin:0;padding:8px 8px 16px;flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
      #toc-list li[data-divider]::before{content:"";display:block;height:1px;margin:8px 12px;background:var(--xm-line)}
      #toc-list button{width:100%;min-height:48px;display:flex;align-items:center;gap:16px;padding:0 12px;border:0;border-radius:9999px;background:transparent;text-align:left;font-weight:500}#toc-list button:hover,#toc-list button[aria-current=page]{background:var(--xm-hover)}
      #toc-list svg{width:20px;height:20px;flex:none}#toc-list span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding:8px 0}#toc-list small{font-size:12px;line-height:15px;font-weight:400;color:var(--xm-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#toc-list .chevron{display:none;width:18px;height:18px;color:var(--xm-muted)}
      #toc-footer{flex:none;padding:8px;border-top:1px solid var(--xm-line)}
      #status{flex:none;padding:8px 20px calc(8px + env(safe-area-inset-bottom));border-top:1px solid var(--xm-line);max-height:25dvh;overflow:auto;overflow-wrap:anywhere}#status:empty{display:none}
      #panel{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}
      #panel>header{height:56px;flex:none;display:grid;grid-template-columns:52px minmax(0,1fr) 52px;align-items:center;padding:0 8px}#back{grid-column:1}#close{grid-column:3;justify-self:end}
      #panel-title{grid-column:2;justify-self:center;max-width:100%;margin:0;text-align:center;font-size:17px;line-height:20px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      #panel-title:focus-visible{outline:2px solid var(--xm-accent);outline-offset:4px;border-radius:4px}
      form{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 8px 32px;scrollbar-width:thin}
      section>h2,section:not([data-current]),form[data-search] section,form:not([data-search]) #search-results{display:none}
      #search-empty{margin:0;padding:32px 12px;text-align:center;color:var(--xm-muted)}
      .description{margin:0;padding:4px 12px 12px;font-size:13px;line-height:16px;color:var(--xm-muted)}
      .fields{min-width:0;display:flex;flex-direction:column}
      .group-label,fieldset.choice>legend{margin:0;padding:20px 12px 8px;font-size:13px;line-height:16px;font-weight:500;color:var(--xm-muted)}.group-label{border-top:1px solid var(--xm-line)}
      fieldset.choice{min-width:0;margin:0;padding:0;border:0}fieldset.choice>legend{float:left;width:100%}fieldset.choice>legend+*{clear:both}
      .row,.option,.link-row{display:flex;gap:16px;align-items:center;min-height:48px;padding:12px;border-radius:12px;cursor:pointer}.row:hover,.option:hover,.link-row:hover{background:var(--xm-hover)}
      .row>span,.option>span,.link-row>span{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
      .row:has(input:disabled){cursor:default;opacity:.5}.row:has(input:disabled):hover{background:transparent}
      /* Motion Prompt #059 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#059 */
      .row input[type=checkbox]{appearance:none;position:relative;width:34px;height:20px;flex:0 0 34px;margin:0;border:0;border-radius:9999px;background:var(--xm-track,rgb(130 140 150 / .5));transition:background-color 200ms cubic-bezier(.333333,1,.666667,1)}
      .row input[type=checkbox]::before{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0 / .25);transform:translateX(0);transition:transform 200ms cubic-bezier(.333333,1,.666667,1)}
      .row input[type=checkbox]:checked{background:var(--xm-accent)}.row input[type=checkbox]:checked::before{transform:translateX(14px)}
      @media(forced-colors:active){.row input[type=checkbox]{appearance:auto;width:18px;height:18px;flex-basis:18px;background:Canvas}.row input[type=checkbox]::before{content:none}}
      .option{position:relative}.option input{appearance:none;display:grid;place-items:center;width:20px;height:20px;flex:none;margin:0;border:2px solid var(--xm-muted);border-radius:50%;background:transparent}
      .option input::before{content:"";width:10px;height:10px;border-radius:50%;background:var(--xm-text);transform:scale(0);transition:transform 160ms cubic-bezier(.333333,1,.666667,1)}.option input:checked{border-color:var(--xm-text)}.option input:checked::before{transform:scale(1)}
      @media(forced-colors:active){.option input{appearance:auto}.option input::before{content:none}}
      .link-row{width:100%;border:0;background:transparent;text-align:left}.link-row .value{flex:none;font-size:13px;color:var(--xm-muted)}.link-row>svg{width:18px;height:18px;flex:none;color:var(--xm-muted)}
      .danger,.link-row.danger{color:var(--xm-error,#f4212e)}
      .field{display:flex;flex-direction:column;gap:6px;padding:8px 12px;font-size:13px;line-height:16px;color:var(--xm-muted)}
      input[type=url],input[type=text],input[type=password],textarea{width:100%;height:44px;padding:0 14px;border:1px solid var(--xm-line);border-radius:12px;background:transparent;color:var(--xm-text);font-size:15px;line-height:20px}
      input[type=url]:focus-visible,input[type=text]:focus-visible,input[type=password]:focus-visible,textarea:focus-visible{outline:0;border-color:var(--xm-accent);box-shadow:0 0 0 1px var(--xm-accent)}
      textarea{height:auto;min-height:140px;padding:12px 14px;resize:vertical;font:13px/18px ui-monospace,SFMono-Regular,Menlo,monospace}
      .url-row{display:flex;gap:8px;align-items:center}.url-row input{flex:1;min-width:0}
      #muted-quotes .url-row{padding:6px 12px;justify-content:space-between}#muted-quotes a{color:inherit;overflow-wrap:anywhere}
      .slider{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 16px;padding:12px;font-size:15px;line-height:20px;color:var(--xm-text)}.slider .range{display:contents}
      .slider input{grid-column:1/-1;grid-row:2;width:100%;margin:0;accent-color:var(--xm-accent)}.slider output{grid-column:2;grid-row:1;color:var(--xm-muted);font-variant-numeric:tabular-nums}.slider:has(input:disabled){opacity:.5}
      .buttons{display:flex;gap:8px;flex-wrap:wrap;padding:8px 12px 12px}
      .action{height:36px;padding:0 16px;border:1px solid var(--xm-line);border-radius:9999px;background:transparent;font-weight:700;white-space:nowrap}.action:hover{background:var(--xm-hover)}.action:disabled{opacity:.5;cursor:default}
      .primary{background:var(--xm-text);border-color:var(--xm-text);color:var(--xm-panel)}.primary:hover{background:var(--xm-text);opacity:.88}
      .note{margin:0;padding:4px 12px 8px;font-size:13px;line-height:18px;color:var(--xm-muted);overflow-wrap:anywhere}.note:empty{display:none}
      #preview{height:168px;margin:0 12px 8px;border:1px solid var(--xm-line);border-radius:16px;background-size:cover;background-position:center;background-blend-mode:multiply;display:grid;place-items:center;overflow:hidden}
      #preview article{width:min(62%,420px);padding:12px 16px;border-radius:16px;color:var(--xm-text);background:var(--xm-panel)}#preview strong{font-weight:700}#preview p{margin:2px 0 0}
      #image-row{display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:12px}#image-row>span:not(#image-thumb){flex:1;min-width:150px;display:flex;flex-direction:column;gap:2px}
      #image-thumb{width:100px;height:64px;flex:none;border:1px solid var(--xm-line);border-radius:12px;background:var(--xm-hover) center/cover no-repeat}
      #nav-options{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px 4px;padding:8px 12px 16px}
      .nav-choice{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center;cursor:pointer;color:var(--xm-muted);font-size:13px;line-height:16px;min-width:0}
      .nav-choice input{position:absolute;width:1px;height:1px;opacity:0}.nav-icon{display:grid;place-items:center;width:52px;height:52px;border:2px solid var(--xm-line);border-radius:50%}.nav-icon svg{width:24px;height:24px}
      .nav-choice:has(input:checked){color:var(--xm-text)}.nav-choice:has(input:checked) .nav-icon{border-color:var(--xm-accent)}.nav-choice:hover .nav-icon{background:var(--xm-hover)}.nav-choice:has(input:focus-visible) .nav-icon{outline:2px solid var(--xm-accent);outline-offset:3px}.nav-choice:has(input:disabled){cursor:default}
      #download-history{list-style:none;margin:0;padding:0}#download-history>li{display:flex;flex-direction:column;gap:4px;padding:12px;border-radius:12px;overflow-wrap:anywhere}#download-history>li:hover{background:var(--xm-hover)}#download-history a{color:inherit;font-weight:700;text-decoration:none}#download-history a:hover{text-decoration:underline}#download-history>li>span,#download-history details{font-size:13px;line-height:16px;color:var(--xm-muted)}
      #download-history .history-remove{align-self:flex-start;padding:2px 0;border:0;background:none;font-size:13px;color:var(--xm-muted);text-decoration:underline;text-underline-offset:2px}#download-history .history-remove:hover{color:var(--xm-text)}
      #css-pending{margin:8px 12px;padding:12px;border:1px solid var(--xm-error,#c93030);border-radius:12px}#css-pending .note{padding:0}#css-pending .buttons{padding:8px 0 0}#css-pending pre{max-height:200px;overflow:auto;margin:8px 0 0;padding:8px;border-radius:8px;background:var(--xm-hover);font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
      [hidden]{display:none!important}
      /* Narrow windows: X shows the category list first and opens each page full screen. */
      @media(max-width:640px){
        dialog{width:100vw;height:100dvh;border:0;border-radius:0}#settings-body{flex-direction:column}
        #toc{width:100%;flex:1;border-right:0}#toc-header{display:grid}#search-box{margin-top:4px}
        #toc-list{padding:4px 0}#toc-list li[data-divider]::before{margin:8px 16px}#toc-list button{min-height:56px;padding:0 16px;border-radius:0}#toc-list button[aria-current=page]{background:transparent}#toc-list button:hover{background:var(--xm-hover)}#toc-list .chevron{display:block}
        #toc-footer{padding:8px 4px}
        dialog[data-view=list] #panel,dialog[data-view=detail] #toc{display:none}
        dialog[data-view=search] #toc{flex:none}dialog[data-view=search] :is(#toc-list,#toc-footer,#panel>header){display:none}
        #nav-options{grid-template-columns:repeat(4,minmax(0,1fr))}
      }
      /* Motion Prompt #049 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049 */
      dialog::backdrop{background:rgb(18 20 28 / .42);animation:xm-scrim-in 320ms cubic-bezier(.333333,1,.666667,1) both}
      dialog[data-closing]::backdrop{animation:xm-scrim-out 280ms linear(0.000000,0.000122,0.000977,0.003296,0.007812,0.015259,0.026367,0.041870,0.062500,0.088989,0.122070,0.162476,0.210938,0.268188,0.334961,0.411987,0.500000,0.588013,0.665039,0.731812,0.789062,0.837524,0.877930,0.911011,0.937500,0.958130,0.973633,0.984741,0.992188,0.996704,0.999023,0.999878,1.000000) both}
      @keyframes xm-scrim-in{from{opacity:0}to{opacity:1}}@keyframes xm-scrim-out{from{opacity:1}to{opacity:0}}
      @media(prefers-reduced-motion:reduce){*,*::before,*::after{transition:none!important;animation:none!important}}
      @media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
    </style>
    <button id="launcher" type="button" aria-label="X 極簡設定" title="X 極簡設定">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/><circle cx="15" cy="17" r="3" fill="var(--xm-nav-fill,var(--xm-panel,#fff))"/></svg><span id="launcher-label">介面設定</span>
    </button>
    <dialog aria-labelledby="xm-title" data-view="detail">
      <div id="settings-body">
      <nav id="toc" aria-label="設定分類">
        <header id="toc-header"><h1 id="xm-title">X 極簡設定</h1><button id="toc-close" class="icon-button" type="button" aria-label="關閉設定"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header>
        <label id="search-box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0zM16 16l5 5"/></svg><input type="search" id="search" placeholder="搜尋設定" aria-label="搜尋設定" autocomplete="off" spellcheck="false"></label>
        <ul id="toc-list"></ul>
        <div id="toc-footer"><label class="row"><span>啟用 X 極簡</span><input type="checkbox" data-key="enabled"></label></div>
      </nav>
      <div id="panel">
        <header><button id="back" class="icon-button" type="button" aria-label="返回" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg></button><h2 id="panel-title" tabindex="-1"></h2><button id="close" class="icon-button" type="button" aria-label="關閉設定"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></header>
        <form method="dialog">
        <div class="fields" id="search-results"><p id="search-empty" hidden></p></div>
        <section data-toc="快速設定" data-overview data-summary="常用開關、預設組合" data-icon="M13 2 4 14h7l-1 8 10-13h-8z"><h2>快速設定</h2><p class="description">最常調整的開關都在這裡，其他設定依左側分類整理。找不到時可用上方搜尋。</p><div class="fields">
          <h3 class="group-label" tabindex="-1">常用開關</h3><div class="fields" id="quick"></div>
          <h3 class="group-label">預設組合</h3>
          <p class="note">按一下就套用，只變更列出的項目，可復原上一次套用的組合。</p>
          <button type="button" class="link-row" id="preset-reading"><span><span>閱讀</span><small>開啟時間線水平置中，隱藏右側趨勢與推薦欄。</small></span><span class="value">套用</span></button>
          <button type="button" class="link-row" id="preset-native"><span><span>原始 X 外觀</span><small>隱藏背景圖片（圖片仍保留），關閉圓角卡片、懸浮側欄、Liquid Glass、毛玻璃、自動收起與游標特效，時間線寬度回到 600 px。過濾、下載、截圖等功能維持原狀。</small></span><span class="value">套用</span></button>
          <button type="button" class="link-row" id="preset-low"><span><span>低特效</span><small>將時間線和側欄、分頁與浮窗背景改為實色，關閉磁吸與文字游標。</small></span><span class="value">套用</span></button>
          <div class="buttons"><button type="button" class="action" id="preset-undo" hidden>復原</button></div>
          <p class="note">初次安裝時預設隱藏右側推薦欄、廣告、推薦追蹤與主題、瀏覽次數和 Grok，並收起 ${DEFAULTS.navHidden.length} 個導覽項目。同一瀏覽器設定檔內的 X 帳號共用這些設定。</p>
        </div></section>
        <section data-toc="外觀" data-summary="背景圖片、時間線與側欄材質、圓角、文字、游標" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM21 16l-5-5-9 9M11 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"><h2>外觀</h2><p class="description">背景留在頁面兩側；時間線與側欄可分別保留實色，或透出背景。</p><div class="fields" id="appearance">
          <div id="preview" aria-label="時間線背景預覽"><article><strong>你的時間線</strong><p>保留清晰文字與原始媒體。</p></article></div>
          <h3 class="group-label">背景圖片</h3>
          <label class="row"><span><span>顯示背景圖片</span><small>關閉後頁面回到 X 原本的底色，已選的圖片會保留，之後可再開啟。</small></span><input type="checkbox" data-key="showBackground"></label>
          <div id="image-row"><span id="image-thumb" aria-hidden="true"></span><span><span id="image-state"></span><small>本機圖片上限 6 MiB，與設定一起存在 Tampermonkey storage</small></span><button type="button" class="action" id="pick-image">選擇本機圖片</button><button type="button" class="action danger" id="clear-image">移除</button></div>
          <label class="field">或使用圖片網址<span class="url-row"><input type="url" id="image-url" placeholder="https://…" autocomplete="off"><button type="button" class="action" id="apply-url">套用</button></span></label>
          <input type="file" id="image-file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" hidden>
          <p class="note">使用網址時，瀏覽器會向圖片網站載入圖片。</p>
          <fieldset class="choice"><legend>背景排列</legend><label class="option"><span>填滿畫面</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="cover"></label><label class="option"><span>完整顯示</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="contain"></label><label class="option"><span>原尺寸平鋪</span><input type="radio" name="backgroundFit" data-key="backgroundFit" value="repeat"></label></fieldset>
          <fieldset class="choice"><legend>背景位置</legend><label class="option"><span>置中</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="center"></label><label class="option"><span>靠上</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="top"></label><label class="option"><span>靠下</span><input type="radio" name="backgroundPosition" data-key="backgroundPosition" value="bottom"></label></fieldset>
          <label class="field slider">背景壓暗<span class="range"><input type="range" data-key="backgroundDim" min="0" max="80" step="1"><output></output></span></label>
          <h3 class="group-label">時間線材質</h3>
          <fieldset class="choice"><legend>時間線背景</legend><label class="option"><span>保留實色背景</span><input type="radio" name="timelineMode" data-key="timelineMode" value="solid"></label><label class="option"><span>高斯模糊／毛玻璃</span><input type="radio" name="timelineMode" data-key="timelineMode" value="glass"></label><label class="option"><span><span>Liquid Glass</span><small>與導覽相同的折射效果</small></span><input type="radio" name="timelineMode" data-key="timelineMode" value="liquid"></label></fieldset>
          <div class="fields" id="liquid-options" hidden><fieldset class="choice" aria-describedby="liquid-state"><legend>效能</legend><label class="option"><span><span>自動</span><small>不夠流暢時依序降到第一層、第二層</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="auto"></label><label class="option"><span><span>永不降級</span><small>一律完整折射，捲動時也照常繪製</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="full"></label><label class="option"><span><span>第一層</span><small>玻璃移動時暫時隱藏折射邊，停下後恢復</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="move"></label><label class="option"><span><span>第二層</span><small>停用折射，只保留模糊</small></span><input type="radio" name="liquidTier" data-key="liquidTier" value="lite"></label></fieldset><p class="note" id="liquid-state" role="status"></p></div>
          <label class="field slider" data-glass>毛玻璃不透明度<span class="range"><input type="range" data-key="opacity" min="15" max="100" step="1"><output></output></span></label>
          <label class="field slider" data-glass>高斯模糊強度<span class="range"><input type="range" data-key="blur" min="0" max="60" step="1"><output></output></span></label>
          <p class="note" id="timeline-reduced-note" role="status" hidden>系統已開啟「減少透明度」，時間線目前以實色顯示。可在下方「側欄、分頁與浮窗材質」選擇忽略這項系統設定。</p>
          <h3 class="group-label">側欄、分頁與浮窗材質</h3>
          <label class="row"><span><span>懸浮側欄</span><small>左側導覽與右側欄改成浮在背景上的圓角卡片。關閉後保留 X 原本的側欄樣式，下方材質只套用在分頁與浮窗。</small></span><input type="checkbox" data-key="floatingSidebars"></label>
          <fieldset class="choice"><legend>側欄、分頁與浮窗背景</legend><label class="option"><span><span>Liquid Glass</span><small>同款折射</small></span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="liquid"></label><label class="option"><span>高斯模糊／毛玻璃</span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="glass"></label><label class="option"><span>實色背景</span><input type="radio" name="sidebarMode" data-key="sidebarMode" value="solid"></label></fieldset>
          <div class="fields" id="sidebar-liquid-options"><fieldset class="choice" aria-describedby="sidebar-liquid-state"><legend>效能</legend><label class="option"><span><span>自動</span><small>不夠流暢時依序降到第一層、第二層</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="auto"></label><label class="option"><span><span>永不降級</span><small>一律完整折射，捲動時也照常繪製</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="full"></label><label class="option"><span><span>第一層</span><small>玻璃移動時暫時隱藏折射邊，停下後恢復</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="move"></label><label class="option"><span><span>第二層</span><small>停用折射，只保留模糊</small></span><input type="radio" name="sidebarTier" data-key="sidebarTier" value="lite"></label></fieldset><p class="note" id="sidebar-liquid-state" role="status"></p></div>
          <label class="field slider" data-sidebar-glass>介面不透明度<span class="range"><input type="range" data-key="sidebarOpacity" min="15" max="100" step="1"><output></output></span></label>
          <label class="field slider" data-sidebar-glass>介面模糊強度<span class="range"><input type="range" data-key="sidebarBlur" min="0" max="60" step="1"><output></output></span></label>
          <label class="row" id="reduced-transparency-row" hidden><span><span>忽略系統的「減少透明度」</span><small>系統要求減少透明度，毛玻璃與 Liquid Glass 目前改用實色。開啟後仍依你的選擇顯示透明效果。Windows 可在「設定 → 個人化 → 色彩 → 透明效果」調整，macOS 在「輔助使用 → 顯示 → 減少透明度」。</small></span><input type="checkbox" data-key="ignoreReducedTransparency"></label>
          <h3 class="group-label">圓角</h3>
          <p class="note">拉到 0 px 就是直角。</p>
          <label class="field slider">左側導覽欄<span class="range"><input type="range" data-key="navRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">右側欄<span class="range"><input type="range" data-key="sidebarRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">時間線（Liquid Glass）<span class="range"><input type="range" data-key="timelineRadius" min="0" max="40" step="1"><output></output></span></label>
          <label class="field slider">浮窗與分頁<span class="range"><input type="range" data-key="floatingRadius" min="0" max="32" step="1"><output></output></span></label>
          <label class="field slider">導覽項目與按鈕<span class="range"><input type="range" data-key="itemRadius" min="0" max="24" step="1"><output></output></span></label>
          <h3 class="group-label">文字</h3>
          <fieldset class="choice"><legend>透明時間線的文字配色</legend><label class="option"><span>依背景自動調整</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="auto"></label><label class="option"><span>淺色文字</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="light"></label><label class="option"><span>深色文字</span><input type="radio" name="readingTextTone" data-key="readingTextTone" value="dark"></label></fieldset>
          <div class="fields" id="appearance-text"></div>
          <h3 class="group-label">游標</h3>
          <label class="row"><span><span>磁吸與文字游標</span><small>在系統游標旁加上玻璃游標，吸附連結與按鈕，移到文字時切換為文字光標。觸控、系統要求減少動態效果時不顯示。</small></span><input type="checkbox" data-key="magneticCursor"></label>
          <label class="row"><span><span>隱藏系統游標</span><small>需先開啟磁吸游標。只留下玻璃游標；下拉選單、影片等原生控制項上仍顯示系統游標。</small></span><input type="checkbox" data-key="hideNativeCursor"></label>
        </div></section>
        <section data-toc="版面" data-summary="時間線寬度與置中、兩側欄位、浮窗" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M9 10h12"><h2>版面</h2><p class="description">新舊版介面自動辨識。空間足夠時，置中的時間線會對齊視窗中央。</p><div class="fields" id="layout">
          <h3 class="group-label">時間線</h3>
          <label class="field slider">時間線寬度<span class="range"><input type="range" data-key="width" min="480" max="1100" step="10"><output></output></span></label>
          <div class="fields" id="layout-timeline"></div>
          <h3 class="group-label">兩側欄位</h3>
          <div class="fields" id="layout-sides"></div>
          <h3 class="group-label">浮窗與分頁標題</h3>
          <div class="fields" id="layout-other"></div>
        </div></section>
        <section data-toc="側邊導覽" data-summary="顯示項目、導覽文字、標誌與徽章" data-icon="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M5.5 8h1M5.5 11h1M5.5 14h1"><h2>側邊導覽</h2><p class="description">點圖示切換顯示，藍色外圈表示顯示。「更多」一直保留，X 極簡的設定入口在它的選單裡。</p><div class="fields">
          <div id="nav-options" role="group" aria-label="顯示於側邊導覽的項目"></div>
          <label class="row"><span><span>視窗變窄時自動收起</span><small>需開啟「懸浮側欄」。寬度不夠時只顯示圖示，滑鼠停留後展開；關閉後一律保持展開。</small></span><input type="checkbox" data-key="autoCollapseNav"></label>
          <fieldset class="choice"><legend>導覽文字</legend><label class="option"><span>持續顯示</span><input type="radio" name="navLabels" data-key="navLabels" value="always"></label><label class="option"><span><span>停留後展開</span><small>鍵盤聚焦時也會顯示</small></span><input type="radio" name="navLabels" data-key="navLabels" value="hover"></label><label class="option"><span>只顯示圖示</span><input type="radio" name="navLabels" data-key="navLabels" value="hidden"></label></fieldset>
          <h3 class="group-label">其他</h3><div class="fields" id="navigation"></div>
        </div></section>
        <section data-toc="時間線" data-divider data-summary="正在跟隨、廣告與推薦、貼文類型、關鍵字" data-icon="M3 5h18l-7 8v6l-4 2v-8z"><h2>時間線</h2><p class="description">關閉開關即恢復 X 原本的顯示。</p><div class="fields">
          <h3 class="group-label">首頁</h3><div class="fields" id="timeline-home"></div>
          <h3 class="group-label">隱藏的內容</h3><div class="fields" id="timeline-hide"></div>
          <h3 class="group-label">貼文類型</h3>
          <p class="note">適用於首頁的「為你推薦」、「正在跟隨」和列表。</p>
          <div class="fields" id="post-types"></div>
          <h3 class="group-label">關鍵字</h3>
          <label class="field">隱藏含有這些關鍵字的貼文
            <small>每行一則，文字不分大小寫，也可用正規表示式，例如 /劇透|結局/i。比對時間線、搜尋和回覆中的貼文、引用內容、作者名稱與帳號。點擊隱藏提示即可展開。關鍵字不會跨裝置同步。</small>
            <textarea data-key="mutedKeywords" maxlength="50000" spellcheck="false" aria-describedby="keyword-error"></textarea>
            <small id="keyword-error" class="danger" role="status"></small>
          </label>
          <h3 class="group-label">指定貼文的引用</h3>
          <div class="fields" id="quote-filter"></div>
          <div class="fields" id="muted-quotes"></div>
        </div></section>
        <section data-toc="貼文" data-summary="時間、多圖排列、連結、排序、計數、分享選單" data-icon="M5 20V10M12 20V4M19 20v-7"><h2>貼文</h2><p class="description">貼文本身的顯示方式，適用於時間線、搜尋和貼文頁。</p><div class="fields" id="post">
          <fieldset class="choice"><legend>貼文時間</legend><label class="option"><span>X 預設（相對時間）</span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="relative"></label><label class="option"><span>絕對時間</span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="absolute"></label><label class="option"><span><span>混合</span><small>未滿 24 小時顯示相對時間，之後改為絕對時間</small></span><input type="radio" name="postTimeMode" data-key="postTimeMode" value="mixed"></label></fieldset>
          <h3 class="group-label">圖片與連結</h3><div class="fields" id="post-content"></div>
          <h3 class="group-label">排序</h3><div class="fields" id="post-sort"></div>
          <h3 class="group-label">計數</h3>
          <p class="note">隱藏數字時，保留按讚、回覆與轉發操作。</p>
          <div class="fields" id="posts"></div>
          <h3 class="group-label">分享選單</h3><div class="fields" id="media-share"></div>
        </div></section>
        <section data-toc="下載與截圖" data-summary="媒體下載、檔名、貼文截圖、下載紀錄" data-icon="M12 3v12M7 10l5 5 5-5M4 20h16"><h2>下載與截圖</h2><p class="description">按鈕在每則貼文的操作列。</p><div class="fields" id="media">
          <h3 class="group-label">媒體下載</h3>
          <p class="note">一般點擊略過已下載的媒體；按住 Shift 再點可重新下載全部。按住 Alt 再點可挑選影片畫質（預設最高）。</p>
          <div class="fields" id="media-download"></div>
          <button type="button" class="link-row" id="history-open"><span><span>下載紀錄</span><small>成功下載後保留，用來略過重複的媒體</small></span><span class="value" id="history-count"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <h3 class="group-label">貼文截圖</h3>
          <p class="note">先選取貼文中的文字再按，會做成摘錄卡片。按住 Alt 再點，可只為這次挑選方式。</p>
          <div class="fields" id="media-screenshot"></div>
        </div></section>
        <section id="history-page" data-sub data-toc="下載紀錄"><h2>下載紀錄</h2><p class="description" id="download-summary" role="status"></p><div class="fields">
          <ol id="download-history"></ol>
          <div class="buttons"><button type="button" class="action" id="history-more" hidden>顯示更多</button></div>
          <button type="button" class="link-row danger" id="history-clear" hidden><span><span>清空下載紀錄</span><small>已下載的檔案不受影響，之後再按下載會重新下載</small></span></button>
        </div></section>
        <section id="audio-section" data-toc="影片音量" data-summary="音量記憶、音量平衡" data-icon="M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"><h2>影片音量</h2><p class="description">首頁自動播放保留 X 的靜音設定；靜音與取消靜音不會改變記住的音量。</p><div class="fields">
          <label class="row"><span><span>記憶影片音量</span><small>用播放器的音量滑桿調整後，之後的影片都用這個音量。X 自己換回的音量會被改回來。</small></span><input type="checkbox" data-key="rememberVideoVolume"></label>
          <label class="field slider">記憶音量<span class="range"><input id="video-volume" type="range" min="0" max="100" step="0.1"><output></output></span></label>
          <label class="row"><span><span>音量平衡</span><small>把每支影片調到相近的響度：太大聲的立刻壓低，太小聲的最多提高 12 dB，並防止破音。用瀏覽器內建的音訊節點在本機處理。</small></span><input type="checkbox" data-key="balanceVideoAudio"></label>
          <p class="note" id="audio-state" role="status">播放影片後啟用音量平衡。</p>
          <p class="note">音量會存進 Tampermonkey。滑桿採三次方曲線，低音量更容易微調；50% 對應 12.5% 原始增益。</p>
        </div></section>
        <section data-toc="同步與備份" data-divider data-summary="跨裝置同步、匯出與匯入、自訂 CSS" data-icon="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 16v-5M9.5 13.5 12 11l2.5 2.5"><h2>同步與備份</h2><p class="description">同步外觀、背景、音量與下載紀錄；匯出的檔案也包含本機背景圖。連線密鑰只保存在此裝置。</p><div class="fields">
          <h3 class="group-label">跨裝置同步</h3>
          <fieldset class="choice"><legend>同步服務</legend><label class="option"><span><span>Google Drive</span><small>使用配套 Apps Script</small></span><input type="radio" name="sync-provider" value="drive"></label><label class="option"><span><span>WebDAV</span><small>使用既有的同步檔案網址</small></span><input type="radio" name="sync-provider" value="webdav"></label></fieldset>
          <h3 class="group-label">連線</h3>
          <label class="field"><span id="sync-url-label">同步網址</span><input type="url" id="sync-url" placeholder="https://…" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="drive">同步密鑰<input type="password" id="sync-key" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="webdav">使用者名稱<input type="text" id="sync-user" autocomplete="off" spellcheck="false"></label>
          <label class="field" data-sync-provider="webdav">應用程式密碼<input type="password" id="sync-password" autocomplete="new-password" spellcheck="false"></label>
          <p class="note" id="sync-connection" role="status"></p>
          <div class="buttons"><button type="button" class="action primary" id="sync-now" aria-describedby="sync-connection">立即同步</button><button type="button" class="action" id="sync-test">測試連線</button><button type="button" class="action" id="sync-save">儲存連線</button><button type="button" class="action" id="sync-discard" hidden>捨棄草稿</button></div>
          <p class="note" id="sync-state" role="status" aria-live="polite"></p>
          <label class="row"><span><span>自動同步</span><small>開頁、變更後與每分鐘</small></span><input type="checkbox" id="sync-auto" aria-describedby="sync-connection"></label>
          <p class="note">啟用後會將上述資料傳送至你設定的服務；X 分頁關閉時停止同步。修改連線或切換服務會先關閉自動同步。來自其他裝置的自訂 CSS 需要你確認後才會套用。</p>
          <h3 class="group-label">備份</h3>
          <button type="button" class="link-row" id="export"><span><span>匯出設定</span><small>下載包含背景、音量與下載紀錄的 JSON 檔</small></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <button type="button" class="link-row" id="import"><span><span>匯入設定</span><small>從 X 極簡匯出的 JSON 檔還原</small></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
          <button type="button" class="link-row danger" id="reset"><span><span>恢復預設</span><small>清除設定、背景與影片音量；下載紀錄與同步連線保留</small></span></button>
          <input type="file" id="import-file" accept="application/json,.json" hidden>
          <h3 class="group-label">支持專案</h3>
          <label class="row"><span><span>顯示 GitHub Star 提示</span><small>右下角的星星按鈕，連到專案的 GitHub 頁面。只是一般連結，腳本不會讀取 GitHub 帳號。</small></span><input type="checkbox" id="star-prompt"></label>
          <h3 class="group-label">進階</h3>
          <label class="field">自訂 CSS<textarea data-key="customCSS" spellcheck="false"></textarea></label>
          <div class="fields" id="css-pending" hidden><p class="note" id="css-pending-state" role="status"></p><details><summary>查看雲端的自訂 CSS</summary><pre id="css-pending-text"></pre></details><div class="buttons"><button type="button" class="action" id="css-accept">套用雲端 CSS</button><button type="button" class="action" id="css-keep">保留本機 CSS</button></div></div>
        </div></section>
        <section id="experimental-section" data-toc="實驗性" data-summary="X 頁面本身的加速，可能不穩定" data-icon="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9"><h2>實驗性</h2><p class="description">這些選項會改動 X 頁面本身的運作來加速，可能在 X 更新後失效，甚至讓頁面無法正常載入。只存在這台裝置，不會同步。</p><div class="fields">
          <p class="note">頁面打不開或設定叫不出來時，可從 Tampermonkey 選單選「X 極簡：關閉所有實驗性功能」，會全部關閉並重新載入頁面。</p>
          <div class="fields" id="experimental-options">
            <label class="row"><span><span>略過畫面外貼文排版（content-visibility）</span><small>對畫面外的時間線貼文套用 content-visibility: auto，跳過可視範圍外的排版與繪製。實測首頁主欄重排降約 55%（136 → 62 ms）、個人頁面降約 41%（128 → 75 ms），即時生效免重整。快速捲動時捲軸高度可能微幅跳動，或影響依賴畫面外貼文高度的功能。</small></span><input type="checkbox" data-key="expContentVisibility"></label>
            <label class="row"><span><span>停用 X 原生按鈕與分頁轉場動畫</span><small>停用主欄、導覽列與側邊欄內按鈕、連結、分頁與進度條的 CSS 動畫與轉場（不動彈窗與設定面板）。實測互動動畫數降 95%（21 → 1）、狀態切換樣式耗時降 10–31%，即時生效免重整。載入進度條可能靜止，或讓依賴 transitionend 事件的介面反應延遲。</small></span><input type="checkbox" data-key="expDisableAnimations"></label>
            <label class="row"><span><span>隔離右側欄區塊排版（contain）</span><small>對右側欄的趨勢與推薦卡片套用 layout/style/paint 隔離與 content-visibility: auto（排除搜尋框）。實測右側欄更新重排降 22–31%（16 → 11–12.5 ms）、貼文頁主欄重排降 26%，即時生效免重整。若右側欄卡片內有超出邊界的浮動選單，可能會被裁切。</small></span><input type="checkbox" data-key="expContainOffscreen"></label>
            <label class="row"><span><span>延遲畫面外圖片解碼與影片預載</span><small>為時間線與側邊欄圖片加上 decoding="async"，並對畫面外尚未載入的圖片設 loading="lazy"、未播放且未緩衝的影片設 preload="none"（排除燈箱與彈窗）。X 原生圖片 0% 設為非同步解碼，開啟後全數補上；30 張畫面外圖片批次插入實測排版降 96%（12.0 → 0.5 ms），即時生效免重整。捲動到貼文時媒體可能晚一刻出現，且 React 已先發出的請求無法攔截。</small></span><input type="checkbox" data-key="expDeferMedia"></label>
          </div>
          <p class="note" id="experimental-empty">目前沒有實驗性功能。</p>
        </div></section>
        </form>
      </div>
      </div>
      <small id="status" role="status" aria-live="polite"></small>
    </dialog>`;

  const dialog = shadow.querySelector('dialog');
  const $ = selector => shadow.querySelector(selector);
  function toggles(target, entries) {
    const rows=[];
    for (const [key, title, detail] of entries) {
      const label = document.createElement('label');
      label.className = 'row';
      const text = document.createElement('span'),name = document.createElement('span');
      name.textContent = title;text.append(name);
      if(detail){const small=document.createElement('small');small.textContent=detail;text.append(small);}
      const input = document.createElement('input');
      input.type = 'checkbox'; input.dataset.key = key;
      label.append(text, input); rows.push(label);
    }
    $(target).append(...rows);
  }
  // Rows for each page. Each key has one home; 常用開關 repeats the most used ones.
  toggles('#quick', [
    ['centerTimeline','時間線水平置中'],['hideSidebar','隱藏右側趨勢與推薦欄'],['hideAds','隱藏廣告貼文'],['hideSuggestions','隱藏推薦追蹤與主題'],
    ['defaultFollowing','預設進入正在跟隨'],['imageGrid','多圖以格狀排列'],['mediaDownloadEnabled','在貼文操作列顯示下載按鈕'],['postScreenshot','在貼文操作列顯示截圖按鈕']
  ]);
  toggles('#appearance-text', [['systemFont','使用系統字體','以作業系統的字體取代 X 的 Chirp']]);
  toggles('#layout-timeline', [['centerTimeline','時間線水平置中'],['removeBorders','隱藏時間線兩側框線'],['removePostBorders','隱藏貼文分隔線'],['stickyHeader','固定頂部標頭']]);
  toggles('#layout-sides', [
    ['navAlignLeft','左側導覽靠齊視窗左緣'],['rightAlignSidebar','右側推薦欄靠齊視窗右緣'],['hideSidebar','隱藏右側趨勢與推薦欄'],
    ['hideSearch','隱藏右欄搜尋列'],['transparentSearch','透明搜尋列'],['hidePremiumUpsell','隱藏 Subscribe to Premium']
  ]);
  toggles('#layout-other', [['hideGrok','隱藏 Grok','浮窗與貼文上的 AI 按鈕'],['hideChatDrawer','隱藏右下角聊天浮窗','含按鈕'],['hideTitleCount','隱藏分頁標題的未讀數']]);
  toggles('#timeline-home', [
    ['defaultFollowing','預設進入正在跟隨','新開頁面進首頁時選「正在跟隨」。你在這個頁面自己切到「為你推薦」就保留；X 自行切回推薦時會再切回來。'],
    ['followingRecent','正在跟隨依時間排序','有最新或熱門可選時維持最新。你手動改過就保留。'],
    ['hideTopTabs','隱藏首頁時間線分頁'],['hideComposer','隱藏首頁發文框'],['zen','專注寫作模式','只保留發文框']
  ]);
  toggles('#timeline-hide', [
    ['hideAds','隱藏廣告貼文'],['hideSuggestions','隱藏推薦追蹤與主題'],['hideTimelineModules','隱藏「探索更多」等推薦區塊'],
    ['hidePaidPartnerships','隱藏付費合作貼文'],['hideAIGenerated','隱藏標示為 AI 生成的貼文']
  ]);
  toggles('#post-types', [['hideReposts','隱藏轉發'],['hideQuotes','隱藏引用貼文'],['hideReplies','隱藏回覆']]);
  toggles('#quote-filter', [['muteQuotes','隱藏引用指定貼文的貼文','在有引用的貼文分享選單中選擇「不看引用這則貼文的貼文」。最多保留最近 500 則。']]);
  toggles('#post-content', [
    ['imageGrid','多圖以格狀排列','2～4 張沿用 X 舊版格線；超過 4 張顯示 +N'],
    ['linkHeadlines','在連結卡片下方顯示文章標題'],
    ['skipTco','連結略過 t.co','僅在頁面上已顯示真實網址時改為直連，保留新分頁開啟'],
  ]);
  toggles('#post-sort', [
    ['searchLatest','搜尋預設顯示最新','新的搜尋，或網址沒有帶篩選時，顯示最新。同一則查詢你改過就保留。'],
    ['repliesLatest','回覆預設依最新排序','每則貼文選一次最新。你改過就保留。'],
  ]);
  toggles('#posts', [
    ['hideViewCount','隱藏瀏覽次數'],['hideReplyCount','隱藏回覆數'],['hideRepostCount','隱藏轉發數'],['hideLikeCount','隱藏喜歡數'],['hideFollowCount','隱藏追蹤與粉絲數'],
    ['linkPostCounts','將引用數和轉發數改為連結','只套用於貼文頁面上的純文字計數']
  ]);
  toggles('#media-share', [['fixupCopy','加入「複製 FixupX 連結」'],['hideNativeCopyLink','隱藏原本的「複製連結」']]);
  toggles('#media-download', [
    ['mediaDownloadEnabled','在貼文操作列顯示下載按鈕'],
    ['rightClickSaveOrig','右鍵存原圖','按住 Alt 再右鍵點擊時間線或檢視器中的圖片；一般右鍵仍為瀏覽器選單'],
  ]);
  {
    const label=document.createElement('label');
    label.className='field';
    label.innerHTML='<span>下載檔名樣板<small>可用 {handle} {name} {id} {date} {time} {index} {ext}</small></span><input type="text" data-key="downloadFilenameTemplate" spellcheck="false" autocomplete="off">';
    const preview=document.createElement('p');
    preview.className='note';preview.id='download-template-preview';preview.setAttribute('role','status');
    $('#media-download').append(label,preview);
    shadow.querySelector('[data-key="downloadFilenameTemplate"]')?.addEventListener('input',()=>{
      const value=shadow.querySelector('[data-key="downloadFilenameTemplate"]').value;
      $('#download-template-preview').textContent=`預覽：${downloadFilenamePreview(value)}`;
    });
  }
  toggles('#media-screenshot', [
    ['postScreenshot','在貼文操作列顯示截圖按鈕','把整則貼文轉成 PNG，保留目前的主題與字型'],
    ['screenshotThread','包含被回覆的貼文','回覆會連同畫面上與它相連的上方貼文一起截圖'],
    ['screenshotFullText','先展開全文','有「顯示更多」時先展開再截圖；關閉則截取目前顯示的未展開版本'],
    ['screenshotExcerpt','選取文字時只截那一段','保留上下各兩行並漸隱，做成摘錄卡片'],
    ['screenshotFooter','加上 QR code 資訊卡','底部顯示貼文開頭、作者與日期，掃描 QR code 可開啟原文'],
  ]);
  {
    const fieldset=document.createElement('fieldset');
    fieldset.innerHTML='<legend>按下截圖後</legend><label class="option"><span><span>複製到剪貼簿</span><small>按住 Shift 再點改為下載</small></span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="copy"></label><label class="option"><span>下載 PNG</span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="download"></label><label class="option"><span>複製並下載</span><input type="radio" name="screenshotAction" data-key="screenshotAction" value="both"></label>';
    $('#media-screenshot').append(fieldset);
  }
  toggles('#navigation', [['centerNav','垂直置中導覽'],['hideLogo','隱藏 X 標誌'],['hideUnread','隱藏導覽未讀徽章'],['hidePostButton','隱藏側邊發文按鈕']]);
  for (const [key, title] of NAV) {
    const label = document.createElement('label'); label.className = 'nav-choice';
    const text = document.createElement('span'); text.textContent = title;
    const input = document.createElement('input'); input.type='checkbox'; input.dataset.nav = key;
    input.setAttribute('aria-label',`顯示${title}`);
    // The settings entry lives in the More menu, so More itself can never be hidden.
    if(key==='more'){input.disabled=true;label.title='X 極簡的設定入口在「更多」選單裡，所以一直顯示';}
    const icon = document.createElement('span');icon.className='nav-icon';
    icon.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;
    label.append(input,icon,text); $('#nav-options').append(label);
  }
  // Only how X looks: filters, downloads, screenshots and other features keep their state.
  const NATIVE_LOOK={showBackground:false,floatingSidebars:false,autoCollapseNav:false,navLabels:'always',timelineMode:'solid',sidebarMode:'solid',magneticCursor:false,hideNativeCursor:false,
    width:600,centerTimeline:false,navAlignLeft:false,rightAlignSidebar:false,centerNav:false,removeBorders:false,removePostBorders:false,transparentSearch:false,systemFont:false};
  for(const [id,patch] of [['preset-reading',{centerTimeline:true,hideSidebar:true}],['preset-low',{timelineMode:'solid',sidebarMode:'solid',magneticCursor:false}],['preset-native',NATIVE_LOOK]]){
    const button=$('#'+id),name=button.querySelector('span>span').textContent,undo=$('#preset-undo');
    button.addEventListener('click',event=>{
      if(!event.isTrusted)return;
      const changed=Object.keys(patch).filter(key=>settings[key]!==patch[key]);
      if(!changed.length){status(`目前設定已符合「${name}」。`);return;}
      const previous=Object.fromEntries(changed.map(key=>[key,settings[key]]));
      if(!commit({...settings,...patch}))return;
      status(`已套用「${name}」。`);
      undo.hidden=false;undo.textContent=`復原「${name}」`;
      undo.onclick=event=>{
        if(!event.isTrusted)return;
        const next={...settings};
        for(const key of changed)if(settings[key]===patch[key])next[key]=previous[key];
        if(!commit(next))return;
        undo.hidden=true;button.focus();status(`已復原「${name}」。`);
      };
    });
  }
  // One page at a time, like X's settings: a search result opens its full page.
  const tocSections=[...shadow.querySelectorAll('section[data-toc]:not([data-sub])')];
  const narrowSettings=matchMedia('(max-width:640px)');
  // Windows "Transparency effects" off and macOS "Reduce transparency" both report this; the glass then falls back to solid.
  const systemReducedTransparency=matchMedia('(prefers-reduced-transparency: reduce)');
  systemReducedTransparency.addEventListener?.('change',()=>{refresh();if(dialog.open)syncUI();});
  let currentSection=tocSections[0],subSection=null,settingsView='detail';
  const tocButtons=tocSections.map(section=>{
    const item=document.createElement('li'),button=document.createElement('button');
    if(section.hasAttribute('data-divider'))item.dataset.divider='';
    button.type='button';
    button.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${section.dataset.icon}"/></svg><span></span><svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    const label=button.querySelector('span');label.textContent=section.dataset.toc;
    // A one-line list of what the page holds, so a setting can be found without opening each page.
    if(section.dataset.summary){const summary=document.createElement('small');summary.textContent=section.dataset.summary;label.append(summary);}
    button.addEventListener('click',()=>showSection(section));
    item.append(button);$('#toc-list').append(item);return button;
  });
  function searchTarget(item){
    if(item.matches('h2'))return $('#panel-title');
    if(item.matches('h3:not([tabindex])')){
      do{item=item.nextElementSibling;}while(item?.matches('.note'));
      if(!item)return null;
    }
    if(item.matches('legend'))item=item.parentElement.querySelector('input:checked')||item.parentElement;
    const control=item.control||item.querySelector('input,button,textarea')||item;
    const hidden=control.closest('[hidden]');
    if(hidden){
      if(hidden.id==='liquid-options')return $('[name="timelineMode"][value="liquid"]');
      if(hidden.id==='sidebar-liquid-options')return $('[name="sidebarMode"][value="liquid"]');
      if(hidden.hasAttribute('data-glass'))return $('[name="timelineMode"][value="glass"]');
      if(hidden.hasAttribute('data-sidebar-glass'))return $('[name="sidebarMode"][value="glass"]');
      if(hidden.dataset.syncProvider)return $(`[name="sync-provider"][value="${hidden.dataset.syncProvider}"]`);
      return null;
    }
    if(control.dataset.key==='hideNativeCursor'&&!settings.magneticCursor)return $('[data-key="magneticCursor"]');
    if(!control.disabled)return control;
    if(control.dataset.key==='hideNativeCopyLink')return $('[data-key="fixupCopy"]');
    if(control.id==='video-volume')return $(settings.enabled?'[data-key="rememberVideoVolume"]':'[data-key="enabled"]');
    if(control.id==='clear-image')return $('#pick-image');
    if(control.id.startsWith('sync-'))return $('#sync-save');
    return null;
  }
  // Capture static labels before any saved values, sync messages or download history enter the form.
  // 快速設定 repeats rows that live on other pages; search points at their home page instead.
  const searchItems=[...shadow.querySelectorAll('section:not([data-sub]) h2,section :is(h3,legend,label,button)')].filter(item=>!item.closest('[data-overview]')||item.matches('[id^="preset-"]')).map(item=>{
    const section=item.closest('section'),heading=item.matches('h2');
    const title=item.querySelector(':scope > span > span')?.textContent||(item.matches('.field')?item.firstChild:item).textContent.trim();
    const button=document.createElement('button');
    button.type='button';button.className='link-row';
    const label=document.createElement('span');label.textContent=title;
    if(!heading){
      const context=document.createElement('small');
      context.textContent=[section.dataset.toc,item.closest('label.option')?.parentElement.querySelector('legend')?.textContent].filter(Boolean).join(' › ');
      label.append(context);
    }
    button.append(label);$('#search-results').append(button);
    button.addEventListener('click',()=>{
      const target=searchTarget(item);
      if(section.hasAttribute('data-sub')){showSubSection(section,$('#history-open'));target?.focus();}
      else showSection(section,target);
    });
    const control=item.control||item;
    const detail=control.id==='sync-url'?Object.values(SYNC_URL_LABEL).join(' '):item.querySelector('small')?.textContent;
    const text=[title,detail,control.dataset.key,control.id].join(' ').toLowerCase();
    return {button,item,title,text};
  });
  const PX_KEYS=['blur','sidebarBlur','width','navRadius','sidebarRadius','timelineRadius','floatingRadius','itemRadius'];
  const searchAliases=new Map([['ads','廣告'],['sync','同步'],['cursor','游標'],['download','下載'],['screenshot','截圖'],['glass','材質'],['blur','模糊'],['background','背景'],['nav','導覽'],['font','字體'],['time','時間'],['volume','音量'],['filter','隱藏'],['mute','關鍵字'],['backup','備份'],['css','CSS'],['grok','Grok'],['tab','分頁'],['sort','排序'],['qr','QR'],['radius','圓角'],['experimental','實驗性'],['beta','實驗性'],['star','Star'],['github','GitHub'],['native','原始'],['original','原始'],['floating','懸浮'],['corner','圓角'],['rounded','圓角'],['animation','動畫'],['transition','轉場'],['lazy','延遲'],['decode','解碼'],['contain','隔離'],['visibility','略過']]);
  function renderPanel(){
    const raw=$('#search').value.trim(),query=raw.toLowerCase(),form=$('form');
    form.toggleAttribute('data-search',!!query);
    let matches=0;
    const alias=searchAliases.get(query);
    if(query)for(const {button,item,title,text} of searchItems){
      button.hidden=!(text.includes(query)||alias&&title.includes(alias))||!searchTarget(item);
      if(!button.hidden)matches++;
    }
    $('#search-empty').hidden=!query||matches>0;
    $('#search-empty').textContent=`找不到符合「${raw}」的設定。`;
    const shown=subSection||currentSection;
    for(const section of form.querySelectorAll('section'))section.toggleAttribute('data-current',section===shown);
    tocButtons.forEach((button,i)=>button.setAttribute('aria-current',!query&&tocSections[i]===currentSection?'page':'false'));
    $('#panel-title').textContent=query?'搜尋結果':shown.dataset.toc;
    dialog.dataset.view=query?'search':settingsView;
    $('#back').hidden=!!query;
    $('#back').setAttribute('aria-label',subSection?'返回':'返回設定分類');
  }
  function showSection(section,target=$('#panel-title')){
    currentSection=section;subSection=null;settingsView=target?.dataset.key==='enabled'&&narrowSettings.matches?'list':'detail';
    if($('#search').value){$('#search').value='';}
    renderPanel();$('form').scrollTop=0;
    (target||$('#panel-title')).focus();
  }
  function showSubSection(section,from){
    // Opening a sub-page from search results leaves search and lands in that page's category.
    if($('#search').value){$('#search').value='';currentSection=tocSections.find(page=>page.contains(from))||currentSection;settingsView='detail';}
    subSection=section;subSection.returnFocus=from;renderPanel();$('form').scrollTop=0;$('#back').focus();
  }
  $('#back').addEventListener('click',()=>{
    if(subSection){const focus=subSection.returnFocus;subSection=null;renderPanel();focus?.focus();return;}
    settingsView='list';renderPanel();tocButtons[tocSections.indexOf(currentSection)]?.focus();
  });
  $('#history-open').addEventListener('click',event=>showSubSection($('#history-page'),event.currentTarget));
  $('#search').addEventListener('input',()=>{renderPanel();$('form').scrollTop=0;});
  $('#search').addEventListener('keydown',event=>{
    if(event.isComposing||!$('#search').value.trim())return;
    const first=$('#search-results button:not([hidden])');
    if(event.key==='Enter'){event.preventDefault();first?.click();}
    if(event.key==='ArrowDown'){event.preventDefault();first?.focus();}
  });
  narrowSettings.addEventListener?.('change',renderPanel);
  renderPanel();

  function status(message, error=false) {
    $('#status').textContent = message;
    $('#status').style.color = error ? 'var(--xm-error,#c93030)' : '';
  }
  function syncUI() {
    for (const input of shadow.querySelectorAll('[data-key]')) {
      const value = settings[input.dataset.key];
      if (input.type === 'checkbox') input.checked = value;
      else if (input.type === 'radio') input.checked = String(value) === input.value;
      else if (input !== shadow.activeElement) input.value = value;
      if (input.type === 'range') input.nextElementSibling.textContent = `${value}${PX_KEYS.includes(input.dataset.key) ? ' px' : '%'}`;
    }
    for (const input of shadow.querySelectorAll('[data-nav]')) input.checked = !settings.navHidden.includes(input.dataset.nav);
    syncFilterUI();
    $('#experimental-empty').hidden=!!$('#experimental-options').children.length;
    $('#star-prompt').checked=!!starPrompt?.visible();
    syncVideoVolume();syncDownloadHistoryUI();syncConnectionUI();
    if ($('#image-url') !== shadow.activeElement) $('#image-url').value = settings.background.startsWith('https:') ? settings.background : '';
    $('#image-state').textContent = !settings.background ? '目前未設定背景圖片' : settings.background.startsWith('data:') ? '已儲存本機背景圖片' : '已設定網址背景圖片';
    const glass = settings.timelineMode === 'glass' || !!settings.background;
    for (const row of shadow.querySelectorAll('[data-glass]')) row.hidden = !glass;
    $('#image-thumb').style.backgroundImage = settings.background ? `url(${JSON.stringify(settings.background)})` : 'none';
    $('#clear-image').disabled = !settings.background;
    const preview = $('#preview');
    preview.style.backgroundImage = settings.background ? `url(${JSON.stringify(settings.background)})` : 'none';
    const shade=Math.round(255*(1-settings.backgroundDim/100));
    preview.style.backgroundColor = settings.background ? `rgb(${shade} ${shade} ${shade})` : 'var(--xm-hover)';
    $('#liquid-options').hidden=settings.timelineMode!=='liquid';
    $('#sidebar-liquid-options').hidden=settings.sidebarMode!=='liquid';
    for(const row of shadow.querySelectorAll('[data-sidebar-glass]'))row.hidden=settings.sidebarMode==='solid';
    $('[data-key="hideNativeCopyLink"]').disabled=!settings.fixupCopy;
    syncPendingCSSUI();
    const reducedTransparency=systemReducedTransparency.matches,honorReduced=reducedTransparency&&!settings.ignoreReducedTransparency;
    $('#reduced-transparency-row').hidden=!reducedTransparency;
    $('#timeline-reduced-note').hidden=!honorReduced||settings.timelineMode==='solid'||!settings.background;
    if($('#download-template-preview'))$('#download-template-preview').textContent=`預覽：${downloadFilenamePreview(settings.downloadFilenameTemplate)}`;
    const timelineGlass=settings.timelineMode!=='solid'&&!honorReduced;
    preview.querySelector('article').style.cssText = `background:rgb(var(--xm-rgb) / ${timelineGlass ? settings.opacity/100 : 1});backdrop-filter:blur(${timelineGlass ? settings.blur : 0}px);-webkit-backdrop-filter:blur(${timelineGlass ? settings.blur : 0}px)`;
    renderPanel();
  }
  function commit(next,retryEffect='',track=true) {
    const clean = normalize(next);
    try { GM_setValue(KEY, clean); }
    catch (error) { status(`儲存失敗：${error.message || '請檢查 Tampermonkey storage 可用空間。'}`, true); syncUI(); return false; }
    if(track)markSyncFields(settings,clean);
    const resetLiquid=retryEffect==='timeline'||clean.liquidTier!==settings.liquidTier||(clean.timelineMode==='liquid'&&settings.timelineMode!=='liquid');
    const resetSidebar=retryEffect==='sidebar'||clean.sidebarTier!==settings.sidebarTier||(clean.sidebarMode==='liquid'&&settings.sidebarMode!=='liquid');
    settings = clean; storageError = '';if(resetLiquid)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply(); refresh(); updateVideoAudio();syncUI();if(track)syncController?.changed();status('已儲存至 Tampermonkey');return true;
  }
  // Motion Prompt #049 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049
  // Motion Prompt #049-072 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#049
  let settingsAnimation=null;
  function animateSettings(open){
    settingsAnimation?.cancel();dialog.toggleAttribute('data-closing',!open);
    if(typeof dialog.animate!=='function'||typeof matchMedia!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches){if(!open)dialog.close();updateInterfaceGlass();return;}
    const frames=Array.from({length:33},(_,i)=>{const t=i/32,out=1-(1-t)**3,inside=t<.5?4*t**3:1-(-2*t+2)**3/2,a=open?out:1-inside;return {offset:t,opacity:a,transform:`scale(${.9+.1*a})`};});
    const animation=dialog.animate(frames,{duration:open?320:280,easing:'linear'});settingsAnimation=animation;
    animation.finished.then(()=>{if(settingsAnimation===animation){settingsAnimation=null;if(!open){dialog.close();dialog.removeAttribute('data-closing');}updateInterfaceGlass();}}).catch(()=>{});
  }
  function closeSettings(){if(dialog.open&&!dialog.hasAttribute('data-closing')){$('#sync-key').value='';$('#sync-password').value='';animateSettings(false);}}
  function openSettings() { if (!dialog.open){$('#search').value='';subSection=null;settingsView=narrowSettings.matches?'list':'detail';} syncUI(); if (!dialog.open){dialog.showModal();animateSettings(true);updateInterfaceGlass();} status(storageError || '一般設定會立即儲存，連線資料需另外儲存。', !!storageError); }
  $('#launcher').addEventListener('click', openSettings);
  for (const id of ['close','toc-close']) $(`#${id}`).addEventListener('click', closeSettings);
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r=dialog.getBoundingClientRect(); if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) closeSettings(); } });
  dialog.addEventListener('cancel',event=>{event.preventDefault();closeSettings();});
  // X cancels Escape at document level, suppressing the native search clear and dialog cancel.
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});
  shadow.querySelector('form').addEventListener('submit', event => event.preventDefault());
  shadow.addEventListener('change', event => {
    // Only real user input may change saved settings.
    if (!event.isTrusted) return;
    const input = event.target;
    if (input.id === 'star-prompt') { starPrompt?.setVisible(input.checked); status(input.checked ? '已開啟 Star 提示，會出現在右下角。' : '已關閉 Star 提示。'); return; }
    if (input.dataset.key) commit({...settings,[input.dataset.key]:input.type==='checkbox'?input.checked:input.type==='range'?Number(input.value):input.value,...input.dataset.key==='liquidTier'?{liquidLite:input.value==='lite'}:input.dataset.key==='sidebarTier'?{sidebarLite:input.value==='lite'}:{}});
    if (input.dataset.nav) commit({...settings,navHidden:[...shadow.querySelectorAll('[data-nav]:not(:checked)')].map(i=>i.dataset.nav)});
  });
  shadow.addEventListener('input', event => {
    if (event.target.type === 'range') {
      const input=event.target, value=Number(input.value);
      input.nextElementSibling.textContent=`${value}${PX_KEYS.includes(input.dataset.key)?' px':'%'}`;
    }
  });
