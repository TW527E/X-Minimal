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
  let scheduled=false,pendingVisibleRefresh=false;
  const CELL='[data-testid="cellInnerDiv"]';
  const TIMELINE_CELL='[data-testid="cellInnerDiv"],li[data-index]:not(article *)';
  // The timeline cells a batch touches, or null when anything outside them changed and the layout needs a full refresh.
  function timelineCells(records){
    if(!Array.isArray(records)||!records.length)return null;
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');if(!primary)return null;
    const cells=new Set();
    for(const record of records){
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      const cell=target?.closest(TIMELINE_CELL);
      if(cell){if(!primary.contains(cell))return null;cells.add(cell);continue;}
      if(record.type!=='childList'||!primary.contains(target))return null;
      if(!record.addedNodes.length&&!record.removedNodes.length)return null;
      for(const node of record.addedNodes){if(!(node instanceof Element&&node.matches(TIMELINE_CELL)))return null;cells.add(node);}
      for(const node of record.removedNodes){if(!(node instanceof Element&&node.matches(TIMELINE_CELL)))return null;}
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
  const OWN='.lg-surface,.lg-defs,.lg-cursor,.xm-nav-slide,.xm-nav-shadow,.xm-nav-viewport,.xm-nav-mask,.xm-nav-body,.xm-nav-glass-anchor,.xm-nav-glass-edge,[data-xm-download],[data-xm-reveal],[data-xm-count-link],#xm-wallpaper,#xm-style,#xm-pre-style,#xm-custom-style,#xm-settings,#xm-launcher,#xm-picker-box,#xm-shot-studio';
  const inert=node=>node.nodeType!==1?node.nodeType===8:node.matches(OWN)||/^(SCRIPT|IFRAME|NOSCRIPT)$/.test(node.tagName)||node.matches('link[rel~="preload"],link[rel~="modulepreload"],link[rel~="prefetch"]');
  const withoutLibraryClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!name.startsWith('lg-')).sort().join(' ');
  const withoutOwnVariables=value=>(value||'').split(';').map(part=>part.trim()).filter(part=>part&&!/^--(xm|lg)-/.test(part)).join(';');
  function ignorable(record){
    // The library flags the page while it scrolls or hides the cursor; X's own class changes still count.
    if(record.type==='attributes'&&record.attributeName==='class'&&(record.target===root||record.target===document.body))return withoutLibraryClasses(record.oldValue)===withoutLibraryClasses(record.target.getAttribute('class'));
    // The variables this script writes on <html> (theme colours, reading tone) do not need another pass.
    if(record.type==='attributes'&&record.attributeName==='style'&&record.target===root)return withoutOwnVariables(record.oldValue)===withoutOwnVariables(root.getAttribute('style'));
    const target=record.target.nodeType===1?record.target:record.target.parentElement;
    if(target===host||target===launcherHost||target?.closest(OWN))return true;
    if(record.type!=='childList')return false;
    const added=record.addedNodes,removed=record.removedNodes;
    if(!added.length&&!removed.length)return false;
    for(const node of added)if(!inert(node))return false;
    for(const node of removed)if(!inert(node))return false;
    return true;
  }
  const PAGE_ADDED='main,nav[aria-label="Primary"],nav:has(a[href="/home"]),[data-app-frame-nav],[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],textarea[aria-multiline="true"],[data-testid="toolBar"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"],[data-slot="xds-dock"]';
  function hasPageAdded(records){
    for(const record of records){
      if(record.type!=='childList'||!record.addedNodes.length)continue;
      const target=record.target instanceof Element?record.target:record.target.parentElement;
      if(target?.closest(TIMELINE_CELL))continue;
      for(const node of record.addedNodes){
        if(node instanceof Element&&!node.matches(TIMELINE_CELL)&&(node.matches(PAGE_ADDED)||node.querySelector(PAGE_ADDED)))return true;
      }
    }
    return false;
  }
  function schedule(records=[]) {
    if(!booted)return;
    if(document.hidden){pendingVisibleRefresh=true;syncDocumentTitle();return;}
    if(Array.isArray(records)&&records.length){records=records.filter(record=>!quietText(record)&&!ignorable(record));if(!records.length)return;}
    if(location.pathname!==lastRoute||(Array.isArray(records)&&records.length&&hasPageAdded(records))){refresh();return;}
    const cells=timelineCells(records);
    if(cells){queueCells(cells);return;}
    if(scheduled)return;scheduled=true;
    // Before the next paint, so new parts of X never show a frame without their markers; under steady churn at most every 100ms.
    const run=()=>{scheduled=false;refresh();},wait=lastFullRefresh+100-performance.now();
    if(wait>0)setTimeout(()=>requestAnimationFrame(run),wait);else requestAnimationFrame(run);
  }
  function isGlassCandidate(node){
    if(!node.matches(INTERFACE_GLASS))return false;
    const role=node.getAttribute('role');
    if(role==='tablist')return !!node.querySelector('[role="tab"]');
    if(role==='tooltip')return !!node.querySelector('img');
    return true;
  }
  // Starts once <body> exists: X's content, <body> and <head> changes.
  function observePage(){
    // Observe X's changing content, not the attributes this script writes itself.
    new MutationObserver(records=>guard('observer:body',()=>{
      if(document.hidden){pendingVisibleRefresh=true;return;}
      let shareDirty=false,glassDirty=false;
      const checkGlass=settings.enabled&&settings.sidebarMode!=='solid';
      for(const record of records){
        if(!shareDirty&&record.attributeName==='aria-expanded'&&record.target.matches('article [aria-haspopup="menu"]'))shareDirty=true;
        if(record.type==='attributes'){
          if(checkGlass&&!glassDirty&&!record.target.closest('article')&&isGlassCandidate(record.target))glassDirty=true;
        }else if(record.addedNodes.length){
          const target=record.target instanceof Element?record.target:record.target.parentElement;
          if(!target?.closest('article')){
            for(const node of record.addedNodes){
              if(!(node instanceof Element))continue;
              if(node.matches('[data-testid="inlinePrompt"]')||node.querySelector('[data-testid="inlinePrompt"]'))guard('observer:prompts',()=>markPrompts(node));
              if(checkGlass&&!glassDirty&&!node.matches('article')&&(isGlassCandidate(node)||!node.matches(TIMELINE_CELL)&&[...node.querySelectorAll(INTERFACE_GLASS)].some(isGlassCandidate)))glassDirty=true;
            }
          }
        }
      }
      if(root.dataset.xmAutoSort==='true'||sortPhase||replyPhase)guard('observer:autoSort',()=>stepAutoSort());
      if(shareDirty||glassDirty)guard('observer:shareMenu',()=>updateShareMenu());
      // Apply popup material in the mutation microtask, before its first paint.
      if(glassDirty)guard('observer:interfaceGlass',()=>updateInterfaceGlass());
      schedule(records);
    })).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden','aria-expanded','href','data-href','datetime']});
    new MutationObserver(records=>guard('observer:bodyAttr',()=>schedule(records))).observe(document.body,{attributes:true,attributeOldValue:true,attributeFilter:['style','class']});
    if(document.head)new MutationObserver(records=>guard('observer:head',()=>schedule(records))).observe(document.head,{childList:true,characterData:true,subtree:true});
    document.addEventListener('visibilitychange',()=>guard('event:visibility',()=>{if(!document.hidden&&pendingVisibleRefresh){pendingVisibleRefresh=false;schedule();}}));
  }
  new MutationObserver(records=>guard('observer:root',()=>{
    // X hydration replaces the root attributes after document-end (including <html lang>).
    if(root.dataset.xmEnabled!==String(settings.enabled)||root.style.getPropertyValue('--xm-width')!==`${settings.width}px`){apply();if(booted)updateTheme();}
    if(records.some(r=>r.attributeName==='lang')&&settings.language==='auto'&&typeof relocalizeAll==='function')relocalizeAll();
    schedule(records);
  })).observe(root,{attributes:true,attributeOldValue:true,attributeFilter:['data-theme','class','style','lang','data-xm-enabled']});
  window.addEventListener('popstate',()=>guard('event:popstate',()=>schedule()));
  window.addEventListener('pageshow',()=>guard('event:pageshow',()=>schedule()));
  window.addEventListener('resize',()=>guard('event:resize',()=>{if(typeof invalidateLayoutCaches==='function')invalidateLayoutCaches();schedule();}));
  let scrolledState=false;
  const syncScrolled=()=>{const next=(scrollY>8)||((markedPrimary?.scrollTop||0)>8);if(next!==scrolledState){scrolledState=next;root.dataset.xmScrolled=String(next);}};
  syncScrolled();
  window.addEventListener('scroll',syncScrolled,{passive:true,capture:true});
  document.addEventListener('load',event=>guard('event:mediaLoad',()=>{
    if(!settings.enabled||!(settings.mediaDownloadEnabled||settings.imageGrid))return;
    if(!(event.target instanceof HTMLImageElement&&/^https:\/\/pbs\.twimg\.com\/(?:media\/|(?:ext_tw|amplify|tweet)_video_thumb\/)/.test(event.target.currentSrc||event.target.src)))return;
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');
    if(!primary||location.pathname!==lastRoute||!primary.contains(event.target))return;
    const cell=event.target.closest(TIMELINE_CELL);
    if(cell)queueCells([cell]);
    else if(event.target.closest('article'))schedule();
  }),true);
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(KEY,(_key,_old,value,remote)=>{if(remote){imageRequest++;const incoming=normalize(value),reset=incoming.liquidTier!==settings.liquidTier,resetSidebar=incoming.sidebarTier!==settings.sidebarTier;if(typeof applyRemoteSettings==='function')applyRemoteSettings(incoming);else settings=incoming;if(reset)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply();refresh();updateVideoAudio();syncUI();}});
    GM_addValueChangeListener(SYNC_META_KEY,(_key,_old,value,remote)=>{if(remote){for(const [key,stamp] of Object.entries(value?.fields||{})){const old=syncMeta.fields[key];if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device)&&(!old||stamp.at>old.at||stamp.at===old.at&&stamp.device>old.device))syncMeta.fields[key]={at:stamp.at,device:stamp.device};}syncController?.changed();}});
    GM_addValueChangeListener(SYNC_CONFIG_KEY,(_key,_old,_value,remote)=>{if(remote){const old=syncConfig;syncConfig=loadSyncConfig();syncMessage='';syncConnectionUI();if(old.provider!==syncConfig.provider||old.auto!==syncConfig.auto||JSON.stringify(old[old.provider])!==JSON.stringify(syncConfig[syncConfig.provider]))syncController?.changed();}});
    GM_addValueChangeListener(DOWNLOAD_KEY,(_key,_old,value,remote)=>{if(remote){const merged=mergeDownloadHistory(downloadHistory,value);downloadHistory=merged;try{if(JSON.stringify(merged)!==JSON.stringify(normalizeDownloadHistory(value)))GM_setValue(DOWNLOAD_KEY,merged);}catch{}syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(DOWNLOAD_DELETED_KEY,(_key,_old,value,remote)=>{if(remote){downloadDeleted=mergeDownloadDeleted(downloadDeleted,value);downloadHistory=pruneDownloadHistory(downloadHistory,downloadDeleted);syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(AUDIO_KEY,(_key,_old,value,remote)=>{if(remote&&(value===null||validVolume(value))){videoVolume=value;updateVideoAudio();syncVideoVolume();}});
  }
