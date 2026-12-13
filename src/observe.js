  let themeRGB=[255,255,255];
  function updateTheme() {
    const html=getComputedStyle(root);
    const theme=root.getAttribute('data-theme');
    let bg=html.getPropertyValue('--x-bg-primary').trim()||document.body.style.backgroundColor||html.getPropertyValue('--body-bg-color').trim()||initialBackground;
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
  // Text that changes inside posts (relative times, counters, video clocks) never changes the layout this script manages.
  const quietText=record=>record.type==='characterData'&&!!record.target.parentElement?.closest('article,time,[data-testid="videoPlayer"],[data-testid="videoComponent"],[role="slider"]');
  function schedule(records=[]) {
    if(Array.isArray(records)&&records.length){records=records.filter(record=>!quietText(record));if(!records.length)return;}
    if(records.length&&records.every(record=>record.target===host||record.target===wallpaper||record.target===style||record.target===customStyle))return;
    const pageAdded=Array.isArray(records)&&records.some(record=>record.type==='childList'&&[...record.addedNodes].some(node=>node instanceof Element&&(node.matches('main,[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"]')||node.querySelector('main,[data-testid="primaryColumn"],[data-testid="xchatEmbedRoute"],[data-page-header],[role="tablist"],[data-testid="tweetTextarea_0"],form[role="search"],input[role="combobox"],[data-testid="sidebarColumn"]'))));
    if(location.pathname!==lastRoute||pageAdded){refresh();return;}
    if(scheduled)return;scheduled=true;
    setTimeout(()=>{scheduled=false;refresh();},80);
  }
  // Observe X's changing content, not the attributes this script writes itself.
  new MutationObserver(records=>{
    if(records.some(record=>record.attributeName==='aria-expanded'&&record.target.matches('article [aria-haspopup="menu"]')))updateShareMenu();
    // Apply popup material in the mutation microtask, before its first paint.
    if(records.some(record=>record.type==='attributes'?record.target.matches(INTERFACE_GLASS):[...record.addedNodes].some(node=>node instanceof Element&&(node.matches(INTERFACE_GLASS)||node.querySelector(INTERFACE_GLASS))))){
      updateShareMenu();updateInterfaceGlass();
    }
    schedule(records);
  }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden','aria-expanded']});
  new MutationObserver(records=>{
    // X hydration replaces the root attributes after document-end.
    if(root.dataset.xmEnabled!==String(settings.enabled)||root.style.getPropertyValue('--xm-width')!==`${settings.width}px`)apply();
    schedule(records);
  }).observe(root,{attributes:true,attributeFilter:['data-theme','class','style','data-xm-enabled']});
  new MutationObserver(schedule).observe(document.body,{attributes:true,attributeFilter:['style','class']});
  new MutationObserver(schedule).observe(document.head,{childList:true,characterData:true,subtree:true});
  window.addEventListener('popstate',schedule);
  window.addEventListener('pageshow',schedule);
  window.addEventListener('resize',schedule);
  document.addEventListener('load',event=>{if(event.target instanceof HTMLImageElement&&event.target.src.includes('pbs.twimg.com/'))schedule();},true);
  if(typeof GM_registerMenuCommand==='function')GM_registerMenuCommand('X 極簡設定',openSettings);
  if(typeof GM_addValueChangeListener==='function'){
    GM_addValueChangeListener(KEY,(_key,_old,value,remote)=>{if(remote){imageRequest++;const next=normalize(value),reset=next.liquidTier!==settings.liquidTier,resetSidebar=next.sidebarTier!==settings.sidebarTier;settings=next;if(reset)liquid?.resetPerformance();if(resetSidebar){for(const effect of sidebarLiquids)effect.controller.resetPerformance();for(const record of interfaceGlass.values())record.controller.resetPerformance();}apply();refresh();updateVideoAudio();syncUI();}});
    GM_addValueChangeListener(SYNC_META_KEY,(_key,_old,value,remote)=>{if(remote){for(const [key,stamp] of Object.entries(value?.fields||{})){const old=syncMeta.fields[key];if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device)&&(!old||stamp.at>old.at||stamp.at===old.at&&stamp.device>old.device))syncMeta.fields[key]={at:stamp.at,device:stamp.device};}syncController?.changed();}});
    GM_addValueChangeListener(SYNC_CONFIG_KEY,(_key,_old,_value,remote)=>{if(remote){const old=syncConfig;syncConfig=loadSyncConfig();syncMessage='';syncConnectionUI();if(old.provider!==syncConfig.provider||old.auto!==syncConfig.auto||JSON.stringify(old[old.provider])!==JSON.stringify(syncConfig[syncConfig.provider]))syncController?.changed();}});
    GM_addValueChangeListener(DOWNLOAD_KEY,(_key,_old,value,remote)=>{if(remote){const merged=mergeDownloadHistory(downloadHistory,value);downloadHistory=merged;try{if(JSON.stringify(merged)!==JSON.stringify(normalizeDownloadHistory(value)))GM_setValue(DOWNLOAD_KEY,merged);}catch{}syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(DOWNLOAD_DELETED_KEY,(_key,_old,value,remote)=>{if(remote){downloadDeleted=mergeDownloadDeleted(downloadDeleted,value);downloadHistory=pruneDownloadHistory(downloadHistory,downloadDeleted);syncDownloadHistoryUI();mediaDownloader?.update();}});
    GM_addValueChangeListener(AUDIO_KEY,(_key,_old,value,remote)=>{if(remote&&(value===null||validVolume(value))){videoVolume=value;updateVideoAudio();syncVideoVolume();}});
  }
