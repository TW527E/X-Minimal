  let themeRGB=[255,255,255];
  function updateTheme() {
    const html=getComputedStyle(root);
    const theme=root.getAttribute('data-theme');
    let bg=html.getPropertyValue('--x-bg-primary').trim()||document.body?.style.backgroundColor||html.getPropertyValue('--body-bg-color').trim()||initialBackground;
    if(!bg||bg==='transparent'||bg==='rgba(0, 0, 0, 0)')bg=theme==='dark'?'rgb(0,0,0)':'rgb(255,255,255)';
    let rgb;
    if(bg.startsWith('#')){let hex=bg.slice(1);if(hex.length===3||hex.length===4)hex=[...hex].map(c=>c+c).join('');rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));}
    else rgb=bg.match(/[\d.]+/g)?.slice(0,3).map(Number);
    if(!rgb||rgb.length!==3||rgb.some(n=>!Number.isFinite(n)))rgb=theme==='dark'?[0,0,0]:[255,255,255];
    themeRGB=rgb;
    const dark=(rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)<128;
    const vars={'--xm-rgb':rgb.join(' '),'--xm-panel':`rgb(${rgb.join(' ')})`,'--xm-text':dark?'#eff3f4':'#0f1419','--xm-muted':dark?'#a0a6ac':'#59636b','--xm-line':dark?'#34383c':'#d8dde0','--xm-hover':dark?'#24272b':'#f1f3f4','--xm-error':dark?'#ff9d9d':'#bb2626','--xm-scheme':dark?'dark':'light'};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
  }
  let scheduled=false;
  const CELL='[data-testid="cellInnerDiv"]';
  // The timeline cells a batch touches, or null when anything outside them changed and the layout needs a full refresh.
  function timelineCells(records){
    if(!Array.isArray(records)||!records.length)return null;
    const primary=document.querySelector('[data-xm-primary]');if(!primary)return null;
    const cells=new Set();
    for(const record of records){
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      const cell=target?.closest(CELL);
      if(cell){if(!primary.contains(cell))return null;cells.add(cell);continue;}
      if(record.type!=='childList'||!primary.contains(target))return null;
      const nodes=[...record.addedNodes,...record.removedNodes];
      if(!nodes.length||!nodes.every(node=>node instanceof Element&&node.matches(CELL)))return null;
      for(const node of record.addedNodes)cells.add(node);
    }
    return cells;
  }
  // Relative times and video clocks stay quiet, but edited posts can change their filter match.
  const quietText=record=>{
    if(record.type!=='characterData')return false;
    const parent=record.target.parentElement;
    if(parent?.closest('time,[data-testid="videoPlayer"],[data-testid="videoComponent"],[role="slider"]'))return true;
    return !!parent?.closest('article')&&!(settings.enabled&&(keywordRules.length&&parent.closest(`${POST_TEXT},${POST_NAME}`)||parent.closest('[data-xm-plain-count]')));
  };
  // Nodes this script and the glass library add, and nodes that never change the layout (X's script chunks, tracking frames).
  const OWN='.lg-surface,.lg-defs,.lg-cursor,[data-xm-download],[data-xm-reveal],[data-xm-count-link],#xm-wallpaper,#xm-style,#xm-custom-style';
  const inert=node=>node.nodeType!==1?node.nodeType===8:node.matches(OWN)||/^(SCRIPT|IFRAME|NOSCRIPT)$/.test(node.tagName)||node.matches('link[rel~="preload"],link[rel~="modulepreload"],link[rel~="prefetch"]');
  const withoutLibraryClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!name.startsWith('lg-')).sort().join(' ');
  const withoutOwnVariables=value=>(value||'').split(';').map(part=>part.trim()).filter(part=>part&&!/^--(xm|lg)-/.test(part)).join(';');
  function ignorable(record){
    // The library flags the page while it scrolls or hides the cursor; X's own class changes still count.
    if(record.type==='attributes'&&record.attributeName==='class'&&(record.target===root||record.target===document.body))return withoutLibraryClasses(record.oldValue)===withoutLibraryClasses(record.target.getAttribute('class'));
    // The variables this script writes on <html> (theme colours, reading tone) do not need another pass.
    if(record.type==='attributes'&&record.attributeName==='style'&&record.target===root)return withoutOwnVariables(record.oldValue)===withoutOwnVariables(root.getAttribute('style'));
    const target=record.target.nodeType===1?record.target:record.target.parentElement;
    if(target===host||target?.closest(OWN))return true;
    if(record.type!=='childList')return false;
    const nodes=[...record.addedNodes,...record.removedNodes];
    return nodes.length>0&&nodes.every(inert);
  }
  function schedule(records=[]) {
    if(!booted)return;
    if(Array.isArray(records)&&records.length){records=records.filter(record=>!quietText(record)&&!ignorable(record));if(!records.length)return;}
    const pageAdded=Array.isArray(records)&&records.some(record=>record.type==='childList'&&[...record.addedNodes].some(node=>node instanceof Element&&!node.closest(CELL)&&(node.matches('main,[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],textarea[aria-multiline="true"],[data-testid="toolBar"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"]')||node.querySelector('main,[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],textarea[aria-multiline="true"],[data-testid="toolBar"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"]'))));
    if(location.pathname!==lastRoute||pageAdded){refresh();return;}
    const cells=timelineCells(records);
    if(cells){queueCells(cells);return;}
    if(scheduled)return;scheduled=true;
    // Before the next paint, so new parts of X never show a frame without their markers; under steady churn at most every 100ms.
    const run=()=>{scheduled=false;refresh();},wait=lastFullRefresh+100-performance.now();
    if(wait>0)setTimeout(()=>requestAnimationFrame(run),wait);else requestAnimationFrame(run);
  }
  // Starts once <body> exists: X's content, <body> and <head> changes.
  function observePage(){
    // Observe X's changing content, not the attributes this script writes itself.
    new MutationObserver(records=>{
      if(records.some(record=>record.attributeName==='aria-expanded'&&record.target.matches('article [aria-haspopup="menu"]')))updateShareMenu();
      // Apply popup material in the mutation microtask, before its first paint.
      if(records.some(record=>record.type==='attributes'?record.target.matches(INTERFACE_GLASS):[...record.addedNodes].some(node=>node instanceof Element&&(node.matches(INTERFACE_GLASS)||node.querySelector(INTERFACE_GLASS))))){
        updateShareMenu();updateInterfaceGlass();
      }
      schedule(records);
    }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden','aria-expanded','href','data-href','datetime']});
    new MutationObserver(schedule).observe(document.body,{attributes:true,attributeOldValue:true,attributeFilter:['style','class']});
    if(document.head)new MutationObserver(schedule).observe(document.head,{childList:true,characterData:true,subtree:true});
  }
  new MutationObserver(records=>{
    // X hydration replaces the root attributes after document-end.
    if(root.dataset.xmEnabled!==String(settings.enabled)||root.style.getPropertyValue('--xm-width')!==`${settings.width}px`){apply();if(booted)updateTheme();}
    schedule(records);
  }).observe(root,{attributes:true,attributeOldValue:true,attributeFilter:['data-theme','class','style','data-xm-enabled']});
  window.addEventListener('popstate',schedule);
  window.addEventListener('pageshow',schedule);
  window.addEventListener('resize',schedule);
  document.addEventListener('load',event=>{
    if(!(event.target instanceof HTMLImageElement&&event.target.src.includes('pbs.twimg.com/')))return;
    const cell=event.target.closest(CELL);
    if(cell&&location.pathname===lastRoute&&document.querySelector('[data-xm-primary]')?.contains(cell))queueCells([cell]);else schedule();
  },true);
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand('X 極簡設定',openSettings);
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(KEY,(_key,_old,value,remote)=>{if(remote){imageRequest++;const next=normalize(value),reset=next.liquidTier!==settings.liquidTier,resetSidebar=next.sidebarTier!==settings.sidebarTier;settings=next;if(reset)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply();refresh();updateVideoAudio();syncUI();}});
    GM_addValueChangeListener(SYNC_META_KEY,(_key,_old,value,remote)=>{if(remote){for(const [key,stamp] of Object.entries(value?.fields||{})){const old=syncMeta.fields[key];if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device)&&(!old||stamp.at>old.at||stamp.at===old.at&&stamp.device>old.device))syncMeta.fields[key]={at:stamp.at,device:stamp.device};}syncController?.changed();}});
    GM_addValueChangeListener(SYNC_CONFIG_KEY,(_key,_old,_value,remote)=>{if(remote){const old=syncConfig;syncConfig=loadSyncConfig();syncMessage='';syncConnectionUI();if(old.provider!==syncConfig.provider||old.auto!==syncConfig.auto||JSON.stringify(old[old.provider])!==JSON.stringify(syncConfig[syncConfig.provider]))syncController?.changed();}});
    GM_addValueChangeListener(DOWNLOAD_KEY,(_key,_old,value,remote)=>{if(remote){const merged=mergeDownloadHistory(downloadHistory,value);downloadHistory=merged;try{if(JSON.stringify(merged)!==JSON.stringify(normalizeDownloadHistory(value)))GM_setValue(DOWNLOAD_KEY,merged);}catch{}syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(DOWNLOAD_DELETED_KEY,(_key,_old,value,remote)=>{if(remote){downloadDeleted=mergeDownloadDeleted(downloadDeleted,value);downloadHistory=pruneDownloadHistory(downloadHistory,downloadDeleted);syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(AUDIO_KEY,(_key,_old,value,remote)=>{if(remote&&(value===null||validVolume(value))){videoVolume=value;updateVideoAudio();syncVideoVolume();}});
  }
