  let liquid=null,magneticCursor=null;
  const sidebarStates=new Map(),sidebarLiquids=[],interfaceGlass=new Map();
  let interfacePaints=new Set();
  const uiClearCache=new WeakMap();
  let glassObserved=new Set();
  const glassVisibilityObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    if(entries.some(e=>e.isIntersecting||interfaceGlass.has(e.target)))queueMicrotask(()=>guard('observer:glassVis',()=>updateInterfaceGlass()));
  },{rootMargin:'0px',threshold:[0,0.01]}):null;
  function glassEngineName(state){return state.engine==='composite'?t('glassComposite'):t('glassWebgl');}
  function syncSidebarLiquidUI(){
    if(!isSettingsOpen())return;
    const names={blur:t('glassBlur'),solid:t('glassSolid'),off:t('glassOff')};
    const sideLabel=kind=>kind==='nav'?t('zoneNav'):t('zoneSidebar');
    const text=(!shownBackground()?t('glassSidesNoBg'):sidebarLiquids.map(effect=>{
      const state=sidebarStates.get(effect.kind);
      return `${sideLabel(effect.kind)}: ${state?.renderer==='webgl'?glassEngineName(state):names[state?.renderer||'off']}${state?.reason?' · '+state.reason:''}`;
    }).join(' · '))+([...interfaceGlass.values()].some(record=>['blur','solid'].includes(record.state?.renderer))?` · ${t('glassFloatingLite')}`:'');
    const el=$('#sidebar-liquid-state');
    if(el.textContent!==text)el.textContent=text;
  }
  let lastLiquidState=null;
  function syncTimelineLiquidUI(){
    if(!lastLiquidState)return;
    const state=lastLiquidState,reason=state.reason;
    const name=state.renderer==='webgl'?glassEngineName(state):{blur:t('glassBlur'),solid:t('glassSolid'),off:shownBackground()?t('glassNotPage'):settings.background?t('glassBgOff'):t('glassNoBg')}[state.renderer];
    $('#liquid-state').textContent=t('glassCurrent',{state:`${name}${reason?' · '+reason:''}`});
  }
  liquid=createLiquidGlass(()=>settings,()=>navImage,()=>themeRGB,state=>{
    lastLiquidState=state;
    if((root.dataset.xmLiquid==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
    root.dataset.xmLiquid=state.renderer;
    root.dataset.xmLiquidFade=String(state.fade);
    syncTimelineLiquidUI();
  },{radius:()=>settings.floatingTimeline?settings.timelineRadius:0});
  function updateUtilityGlass(utility){
    const nextPageGlasses=new Set(),nextUtilityPaths=new Set();
    const main=utility?document.querySelector('main'):null;
    const next=main?.querySelector('[data-testid="xchatEmbedRoute"]')?.shadowRoot||[...main?.querySelectorAll('div')||[]].find(e=>e.shadowRoot&&(e.className.includes('--dm-bottom-inset')||e.shadowRoot.querySelector('[data-testid="dm-container"]')))?.shadowRoot||null;
    if(!next&&main&&/^\/i\/chat(\/|$)/.test(location.pathname)&&!chatProbe){
      const deadline=performance.now()+15000;
      const probe=()=>{
        chatProbe=0;
        if(!main.isConnected||!/^\/i\/chat(\/|$)/.test(location.pathname))return;
        if([...main.querySelectorAll('div')].some(e=>e.shadowRoot)){updateUtilityGlass(true);updateInterfaceGlass();}
        else if(performance.now()<deadline)chatProbe=requestAnimationFrame(probe);
      };
      chatProbe=requestAnimationFrame(probe);
    }
    if(next!==chatRoot){
      chatObserver?.disconnect();chatStyle?.remove();chatRoot=next;chatObserver=chatStyle=null;
      if(chatRoot){
        chatStyle=document.createElement('style');
        chatStyle.textContent='[data-xm-ui-floating]{border-color:transparent!important;border-radius:var(--xm-floating-radius,16px)!important}:host([data-xm-chat-active]) [data-xm-chat-fade]{background-image:none!important}[data-xm-ui-glass]{position:relative;isolation:isolate;background:rgb(var(--xm-rgb) / var(--xm-sidebar-opacity))!important;backdrop-filter:blur(var(--xm-sidebar-blur))}[data-xm-ui-glass]:is([data-xm-glass-renderer=webgl],[data-xm-glass-renderer=blur],[data-xm-glass-renderer=solid]){background:transparent!important;backdrop-filter:none!important}[data-xm-ui-clear]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';
        chatRoot.append(chatStyle);
        chatObserver=new MutationObserver(()=>guard('observer:chat',()=>{updateUtilityGlass(true);updateInterfaceGlass();schedule();}));
        chatObserver.observe(chatRoot,{childList:true,subtree:true,attributes:true,attributeFilter:['data-open','hidden','aria-hidden']});
      }
    }
    if(chatRoot){
      chatRoot.host.toggleAttribute('data-xm-chat-active',settings.enabled);
      for(const fade of chatRoot.querySelectorAll('.pointer-events-none')){
        if(fade.closest('[data-testid="dm-conversation-header"],[data-testid="dm-conversation-content"]')&&getComputedStyle(fade).backgroundImage.includes('gradient'))mark(fade,'chat-fade');
      }
    }
    if(main){
      const page=chatRoot&&[...chatRoot.children].find(e=>e.tagName==='DIV')||main;
      nextPageGlasses.add(page);
      if(settings.enabled&&shownBackground()&&settings.sidebarMode!=='solid'){
        for(let e=page===main?main:chatRoot.host;e&&e!==document.body;e=e.parentElement)nextUtilityPaths.add(e);
      }
    }
    pageGlasses=syncMarks(pageGlasses,nextPageGlasses,'page-glass');
    utilityPaths=syncMarks(utilityPaths,nextUtilityPaths,'utility-path');
  }
  function updateInterfaceGlass(){
    const active=settings.enabled&&settings.sidebarMode!=='solid';
    if(!active&&!interfaceGlass.size&&!interfacePaints.size){syncSidebarLiquidUI();return;}
    // The search box left behind by a hidden sidebar floats on the page; with 透明搜尋列 it carries its own pane.
    const floatingSearch=active&&settings.transparentSearch&&root.getAttribute('data-xm-floating-search')==='true'?[...document.querySelectorAll('[data-xm-sidebar] [data-xm-search]')].map(search=>parseFloat(getComputedStyle(search).borderRadius)>=8?search:search.querySelector('[data-xm-search-fill]')||search):[];
    const candidates=active?[...[...document.querySelectorAll(INTERFACE_GLASS),...chatRoot?.querySelectorAll(INTERFACE_GLASS)||[]].filter(isGlassCandidate),...floatingSearch].map(element=>{
      if(!element.matches('[data-testid="HoverCard"],[data-slot],[data-rootownerid],[role="dialog"],[role="menu"],[role="tooltip"]'))return element;
      return [element,...element.querySelectorAll('div')].find(e=>{const r=e.getBoundingClientRect();if(r.width<160||r.height<32)return false;if(e.hasAttribute('data-xm-ui-glass'))return true;const c=getComputedStyle(e);return parseFloat(c.borderRadius)>=8&&c.backgroundColor!=='rgba(0, 0, 0, 0)';})||element;
    }):[];
    const boxes=new Map();
    const timelineHasGlass=active&&!!shownBackground()&&settings.timelineMode!=='solid';
    const clearOnly=new Set();
    const nextObserved=new Set();
    const visible=active?candidates.filter(e=>{
      if(!e.isConnected||!floatingSearch.includes(e)&&e.closest('[data-xm-nav-panel],[data-xm-sidebar-surface],article')||e.closest('[data-xm-composer]')&&!e.hasAttribute('data-xm-composer'))return false;
      // Avoid stacking a second glass layer inside a timeline that already renders its own glass/liquid surface,
      // while still clearing X's opaque/translucent child fills inside them.
      if(timelineHasGlass&&e.closest('[data-xm-primary]')&&e.matches('[data-xm-composer],[data-xm-header],[data-xm-home-tabs],[role="tablist"]')){clearOnly.add(e);return false;}
      nextObserved.add(e);
      const b=e.getBoundingClientRect();
      if(!(b.width>0&&b.height>0&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight))return false;
      boxes.set(e,b);return true;
    }):[];
    if(glassVisibilityObserver){
      for(const el of glassObserved)if(!nextObserved.has(el))glassVisibilityObserver.unobserve(el);
      for(const el of nextObserved)if(!glassObserved.has(el))glassVisibilityObserver.observe(el);
      glassObserved=nextObserved;
    }
    const targets=new Set(visible.filter((e,i)=>visible.indexOf(e)===i&&!visible.some(parent=>parent!==e&&!parent.hasAttribute('data-xm-page-glass')&&parent.contains(e))));
    // Stacked sticky headers (Explore's search row over its tabs) share one pane: the lower one's glass reaches up behind the upper one.
    const headers=[...targets].filter(e=>e.hasAttribute('data-xm-header')),zByHeader=new Map(),covers=new Map();
    if(headers.length>1)for(const h of headers)zByHeader.set(h,parseInt(getComputedStyle(h).zIndex)||0);
    for(const lower of headers)for(const upper of headers){
      const a=boxes.get(upper),b=boxes.get(lower);
      if(upper!==lower&&Math.abs(a.bottom-b.top)<=1.5&&Math.abs(a.left-b.left)<=1.5&&Math.abs(a.right-b.right)<=1.5&&zByHeader.get(upper)>zByHeader.get(lower))covers.set(lower,upper);
    }
    const merged=new Set(covers.values());
    for(const [element,record] of interfaceGlass)if(!targets.has(element)){
      record.controller.dispose();unmark(element,'ui-glass');unmark(element,'glass-renderer');unmark(element,'timeline-menu');unmark(element,'ui-floating');unmark(element,'glass-merged');interfaceGlass.delete(element);
    }
    // Read inner clear candidates and current border radii before writing markers.
    const themeKey=`${themeRGB.join(' ')}|${settings.timelineMode}|${shownBackground()?1:0}|${timelineHasGlass?1:0}`,nextPaints=new Set(),radii=new Map();
    for(const element of new Set([...targets,...clearOnly])){
      if(targets.has(element))radii.set(element,parseFloat(getComputedStyle(element).borderTopLeftRadius)||0);
      if(element.matches('[data-xm-composer],[data-xm-header],[data-xm-home-tabs],[data-xm-page-glass],[role="tablist"]')){
        for(const child of element.querySelectorAll('div,header')){
          if(child.classList.contains('lg-surface'))continue;
          const key=`${themeKey}|${targets.has(element)?1:0}|${child.getAttribute('class')||''}|${child.style.cssText}|${child.children.length}`;
          let cached=uiClearCache.get(child);
          if(cached&&cached.key===key&&cached.owner===element){
            if(cached.clear)nextPaints.add(child);
            continue;
          }
          if(!isReadingSurface(child)){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          const ownGlass=child.closest('[data-xm-ui-glass]');
          if(ownGlass&&ownGlass!==element){uiClearCache.set(child,{key,owner:element,clear:false});continue;}
          const hadClear=child.hasAttribute('data-xm-ui-clear');
          if(hadClear)unmark(child,'ui-clear');
          const css=getComputedStyle(child),rgb=colorRGB(css.backgroundColor);
          const clear=css.backdropFilter!=='none'||!!rgb?.every((c,i)=>c===themeRGB[i]);
          if(hadClear&&clear)mark(child,'ui-clear');
          uiClearCache.set(child,{key,owner:element,clear});
          if(clear)nextPaints.add(child);
        }
      }
    }
    for(const element of targets){
      mark(element,'ui-glass');
      if(merged.has(element))mark(element,'glass-merged');else unmark(element,'glass-merged');
      const floating=!!element.closest('[role="menu"],[role="dialog"],[role="tooltip"],[data-testid="HoverCard"],[data-slot$="-content"],[data-base-ui-focusable][data-open][data-side]');
      if(floating)mark(element,'ui-floating');else unmark(element,'ui-floating');
      const owner=document.getElementById(element.getAttribute('aria-labelledby'));
      if(owner?.matches('[data-pinned-timeline]'))mark(element,'timeline-menu');else unmark(element,'timeline-menu');
      const currentRadius=floating?settings.floatingRadius:(radii.get(element)||0);
      let record=interfaceGlass.get(element);
      if(!record){
        record={state:null,controller:null,above:null,radius:currentRadius};interfaceGlass.set(element,record);
        record.controller=createLiquidGlass(()=>({...settings,timelineMode:settings.sidebarMode,liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:floating?Math.max(80,settings.sidebarOpacity):settings.sidebarOpacity,blur:floating?Math.max(12,settings.sidebarBlur):settings.sidebarBlur}),()=>navImage,()=>themeRGB,state=>{
          record.state=state;mark(element,'glass-renderer',state.renderer);syncSidebarLiquidUI();
        },{group:'ui',inset:0,radius:()=>record.radius,local:true,zIndex:-1,compactEdges:true,highlight:!element.hasAttribute('data-xm-composer'),extendTop:()=>{
          const upper=record.above;if(!upper?.isConnected)return 0;
          const a=upper.getBoundingClientRect(),b=element.getBoundingClientRect();return Math.abs(a.bottom-b.top)<=1.5?b.top-a.top:0;
        }});
      }
      record.radius=currentRadius;
      record.above=covers.get(element)||null;
      record.controller.update(element);
    }
    interfacePaints=syncMarks(interfacePaints,nextPaints,'ui-clear');
    syncSidebarLiquidUI();
  }
  for(const [kind,label,selector] of [['nav','左側','[data-xm-nav-panel]'],['right','右側','[data-xm-sidebar-surface]']]){
    const resizing=new WeakSet();
    const controller=createLiquidGlass(()=>({...settings,timelineMode:settings.floatingSidebars&&!resizing.has(markedNavPanel)?settings.sidebarMode:'solid',liquidLite:settings.sidebarLite,tier:settings.sidebarTier,opacity:settings.sidebarOpacity,blur:settings.sidebarBlur}),()=>navImage,()=>{
      const panel=document.querySelector(selector);
      return panel?(getComputedStyle(panel).getPropertyValue('--xm-rail-rgb').match(/[\d.]+/g)?.slice(0,3).map(Number)||themeRGB):themeRGB;
    },state=>{
      if((sidebarStates.get(kind)?.renderer==='solid')!==(state.renderer==='solid'))queueMicrotask(schedule);
      sidebarStates.set(kind,state);mark(document.querySelector(selector),'rail-renderer',state.renderer);syncSidebarLiquidUI();
    },{group:'ui',inset:kind==='right'?0:8,radius:()=>kind==='right'?settings.sidebarRadius:settings.navRadius,local:true,zIndex:-2});
    // Keep the CSS blur while the width changes to avoid rasterizing a new map every frame.
    if(kind==='nav')for(const type of ['transitionrun','transitionend','transitioncancel']){
      document.addEventListener(type,event=>{
        if(event.target!==markedNavPanel||event.propertyName!=='width'||event.pseudoElement)return;
        if(type==='transitionrun')resizing.add(event.target);else resizing.delete(event.target);
        guard('sidebarLiquids',()=>controller.update(markedNavPanel));
      },true);
    }
    sidebarLiquids.push({kind,label,selector,controller});
  }
  let lastAudioState=null;
  function syncAudioStateUI(){
    const state=lastAudioState;
    if(!state){$('#audio-state').textContent=t('audioIdle');return;}
    let message;
    if(!state.enabled)message=t('audioOff');
    else if(state.error)message=state.error;
    else if(state.waitingGesture)message=t('audioGesture');
    else if(state.active)message=t('audioActive');
    else if(state.unsafe)message=t('audioUnsafe');
    else message=t('audioIdle');
    $('#audio-state').textContent=message;
  }
  audioBalance=createAudioBalance(()=>settings.enabled&&settings.balanceVideoAudio,state=>{
    lastAudioState=state;
    syncAudioStateUI();
    root.dataset.xmAudio=state.enabled?state.backend:'off';
  });
  if(typeof matchMedia==='function')magneticCursor=createMagneticCursor(()=>settings.enabled&&settings.magneticCursor,()=>settings.hideNativeCursor);
  mediaDownloader=createMediaDownloader(()=>settings.enabled&&settings.mediaDownloadEnabled);
  postScreenshot=createPostScreenshot(()=>settings.enabled&&settings.postScreenshot);
  starPrompt=createStarPrompt(()=>settings.enabled);
  syncController=createStorageSync();
  apply();
  // <body> appears while the page is still parsing: start then, so X's first render is already watched and marked.
  function boot(){
    if(booted||!document.body)return;
    booted=true;initialBackground=document.body.style.backgroundColor||getComputedStyle(document.body).backgroundColor;
    if(!host.isConnected)document.body.append(host);
    if(document.head)document.head.append(style,customStyle);
    installReadingFeatures();observePage();refresh();syncUI();
    starPrompt?.start();
  }
  if(document.body)boot();
  else{
    const bodyWatch=new MutationObserver(()=>guard('observer:boot',()=>{if(document.body){bodyWatch.disconnect();boot();}}));
    bodyWatch.observe(root,{childList:true});
  }
