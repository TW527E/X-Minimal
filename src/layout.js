  function mark(element,name,value='') { if(element&&element.getAttribute(`data-xm-${name}`)!==value)element.setAttribute(`data-xm-${name}`,value); }
  function unmark(element,name) { if(element?.hasAttribute(`data-xm-${name}`))element.removeAttribute(`data-xm-${name}`); }
  function syncMarks(previous,next,name){
    for(const element of previous)if(!next.has(element))unmark(element,name);
    for(const element of next)mark(element,name);
    return next;
  }
  function setSingleMark(previous,next,name){
    if(previous&&previous!==next)unmark(previous,name);
    if(next)mark(next,name);
    return next||null;
  }
  let paths=new Set(),surfaces=new Set(),dividers=new Set(),postRows=new Set(),adRows=new Set(),headers=new Set(),homeTabs=new Set(),composers=new Set(),composerToolbars=new Set(),feeds=new Set(),columnWraps=new Set(),promptRoots=new Set(),promptBoxes=new Set();
  let suggestions=new Set(),groks=new Set(),grokDocks=new Set(),grokActions=new Set(),chatDocks=new Set(),premiumUpsells=new Set(),navStacks=new Set();
  let searchHosts=new Set(),searchPaths=new Set(),searchLists=new Set(),searchSpacers=new Set(),searchBoxes=new Set(),searchAncestors=new Set(),searchFillSet=new Set(),searchMarkSet=new Set();
  let pageGlasses=new Set(),utilityPaths=new Set();
  let markedPrimary=null,markedNav=null,markedSidebar=null,markedTabbar=null,markedNavPanel=null,markedSidebarSurface=null,markedGrid=null,markedShell=null,markedOldMain=null,markedOldShell=null,markedOldHeader=null,markedOldColumns=null,hasEdgeAlign=false;
  const healthState=createHealthState();
  let stickyCache=new WeakMap(),postRowCache=new WeakMap(),sidebarPanels=new WeakMap(),navPanels=new WeakMap(),postInkCache=new WeakMap(),columnWrapCache=new WeakMap();
  function invalidateLayoutCaches(){stickyCache=new WeakMap();navPanels=new WeakMap();columnWrapCache=new WeakMap();}
  let wallpaperSampleCache=null;
  let chatRoot=null,chatObserver=null,chatStyle=null,chatProbe=0;
  let lastRoute='',lastHomeRoute=false,lastFullRefresh=0;
  let originalTitle='',cleanTitle='';
  let activeNav=null,activeNavPanel=null,navPointerInside=false,navHoverReady=false,navHoverTimer=0,navHeldByMenu=false;
  let navInstantFrame=0,navSnapRail=null;
  /* Motion Prompt #050 · MIT License (c) 2026 Shohei Ohtaki · https://showheyohtaki.github.io/motion-prompt/#050 */
  const NAV_EXPAND_EASE='cubic-bezier(.333333,1,.666667,1)';
  const NAV_COLLAPSE_EASE='linear(0.000000,0.000122,0.000977,0.003296,0.007812,0.015259,0.026367,0.041870,0.062500,0.088989,0.122070,0.162476,0.210938,0.268188,0.334961,0.411987,0.500000,0.588013,0.665039,0.731812,0.789062,0.837524,0.877930,0.911011,0.937500,0.958130,0.973633,0.984741,0.992188,0.996704,0.999023,0.999878,1.000000)';
  let navAnim=null,navAnimId=0;
  let navSlideEl=null,navSlideCard=null,navSlideBg=null,navSlideKey='',navSlideBgTainted=false;
  let navShadowEl=null,navViewportEl=null,navMaskEl=null,navBodyEl=null,navGlassAnchor=null,navGlassEdge=null,navEdgeRestAnims=[],navEdgeRestKey='';
  const NAV_OWN_CLS=el=>el===navSlideEl||el===navShadowEl||el===navViewportEl||el.classList?.contains('lg-surface');
  function finiteRadius(value,fallback){const n=Number(value);return Number.isFinite(n)?Math.max(0,n):fallback;}
  function navExpandedWidth(){return settings.navAlignLeft?256:(parseFloat(root.style.getPropertyValue('--xm-nav-expand-w'))||256);}
  function navSlideGeometry(){
    const expandingW=navExpandedWidth();
    const cardW=Math.max(56,expandingW-16);
    const delta=Math.max(0,expandingW-72);
    const rtl=getComputedStyle(root).direction==='rtl';
    const outward=!settings.navAlignLeft&&!root.hasAttribute('data-xm-nav-inward');
    const slideSign=(rtl===outward)?-1:1;
    const collapsedX=slideSign*delta;
    const anchor=slideSign>0?'right':'left';
    const navR=finiteRadius(settings.navRadius,24);
    const cardR=Math.min(28,navR);
    return {expandingW,cardW,delta,rtl,outward,slideSign,collapsedX,anchor,navR,cardR};
  }
  function clearNavEdgeRestTrack(){
    if(navEdgeRestAnims.length){for(const a of navEdgeRestAnims)a.cancel();navEdgeRestAnims=[];}
    navEdgeRestKey='';
  }
  function syncNavEdgeRestTrack(panel){
    if(navAnim)return;
    if(!panel?.isConnected||panel.getAttribute('data-xm-nav-dual')!=='true'||!navGlassEdge?.isConnected){clearNavEdgeRestTrack();return;}
    const expanded=panel.getAttribute('data-xm-panel-open')==='true';
    if(expanded){clearNavEdgeRestTrack();return;}
    const tracks=[...navGlassEdge.querySelectorAll('.lg-cg__track')];
    if(!tracks.length){clearNavEdgeRestTrack();return;}
    const {collapsedX}=navSlideGeometry();
    const tx=-collapsedX;
    const key=`${tx}|${tracks.length}`;
    if(key===navEdgeRestKey&&navEdgeRestAnims.length===tracks.length&&navEdgeRestAnims.every((a,i)=>a.effect?.target===tracks[i]))return;
    clearNavEdgeRestTrack();
    if(typeof tracks[0].animate!=='function')return;
    const opts={duration:1,fill:'both',composite:'add'};
    for(const track of tracks)navEdgeRestAnims.push(track.animate([{transform:`translate3d(${tx}px,0,0)`}],opts));
    navEdgeRestKey=key;
  }
  function removeNavDualHosts(panel){
    clearNavEdgeRestTrack();
    if(navShadowEl?.isConnected)navShadowEl.remove();
    if(navViewportEl?.isConnected)navViewportEl.remove();
    if(panel){
      unmark(panel,'nav-dual');
      unmark(panel,'nav-dual-ready');
      for(const prop of ['--xm-nav-shadow-w','--xm-nav-shadow-scale','--xm-nav-edge-x','--xm-nav-body-x','--xm-nav-card-r','--xm-nav-open-r']){
        if(panel.style?.getPropertyValue?.(prop))panel.style.removeProperty(prop);
      }
    }
  }
  function navDualEligible(panel){
    if(!settings.enabled||!settings.floatingSidebars||settings.sidebarMode!=='liquid'||!shownBackground()||!panel?.isConnected||!compactNavigation())return false;
    if(navExpandedWidth()-72<1)return false;
    const state=typeof sidebarStates!=='undefined'?sidebarStates.get('nav'):null;
    return !state||state.renderer==='off'||(state.renderer==='webgl'&&state.engine==='composite');
  }
  function syncNavDualHosts(panel){
    if(!panel?.isConnected||!settings.enabled||!settings.floatingSidebars||!compactNavigation()){
      removeNavDualHosts(panel);
      return null;
    }
    const geo=navSlideGeometry();
    mark(panel,'panel-anchor',geo.anchor);
    if(!navDualEligible(panel)){
      removeNavDualHosts(panel);
      return null;
    }
    if(!navShadowEl){navShadowEl=document.createElement('div');navShadowEl.className='xm-nav-shadow';navShadowEl.setAttribute('aria-hidden','true');}
    if(!navViewportEl){
      navViewportEl=document.createElement('div');navViewportEl.className='xm-nav-viewport';navViewportEl.setAttribute('aria-hidden','true');
      navMaskEl=document.createElement('div');navMaskEl.className='xm-nav-mask';
      navBodyEl=document.createElement('div');navBodyEl.className='xm-nav-body';
      navGlassAnchor=document.createElement('div');navGlassAnchor.className='xm-nav-glass-anchor';
      navGlassEdge=document.createElement('div');navGlassEdge.className='xm-nav-glass-edge';
      navBodyEl.append(navGlassAnchor);navMaskEl.append(navBodyEl);navViewportEl.append(navMaskEl,navGlassEdge);
    }
    for(const hostEl of [navShadowEl,navViewportEl])if(hostEl.parentElement!==panel)panel.append(hostEl);
    mark(panel,'nav-dual','true');
    const vars={
      '--xm-nav-shadow-w':`${geo.cardW}px`,
      '--xm-nav-shadow-scale':String(56/geo.cardW),
      '--xm-nav-edge-x':`${geo.collapsedX}px`,
      '--xm-nav-body-x':`${-geo.collapsedX}px`,
      '--xm-nav-card-r':`${geo.cardR}px`,
      '--xm-nav-open-r':`${geo.navR}px`,
    };
    for(const [k,v] of Object.entries(vars))if(panel.style.getPropertyValue(k)!==v)panel.style.setProperty(k,v);
    syncNavEdgeRestTrack(panel);
    return {anchor:navGlassAnchor,edge:navGlassEdge};
  }
  // Menus opened from the sidebar (More, the account switcher) render outside it, in X's layers.
  const NAV_MENU='#layers :is([role="menu"],[data-testid="Dropdown"],[data-testid="sheetDialog"],[data-testid="HoverCard"]:has([role="menuitem"])),[data-slot="xds-menu-content"]';
  const boundNavs=new WeakSet();
  // Without the floating rail, X lays the navigation out itself: it folds below 1265px and never opens on hover.
  function previewViewportWidth(){
    const {leftInset,rightInset}=editorInsets();
    return Math.max(0,(document.documentElement.clientWidth||innerWidth)-leftInset-rightInset);
  }
  function compactNavigation(){
    if(!settings.enabled)return false;
    const width=previewViewportWidth();
    if(!settings.floatingSidebars)return width<1265;
    return settings.navLabels!=='always'||settings.autoCollapseNav&&width<Math.max(1280,settings.width+256+(settings.hideSidebar?0:380));
  }
  function liveNavGlassBox(panel){
    if(settings.sidebarMode!=='liquid'||sidebarStates.get('nav')?.renderer!=='webgl')return null;
    const surf=panel?.querySelector(':scope > .lg-surface');
    if(!surf)return null;
    const box=[...surf.children].find(c=>c.tagName==='DIV'&&c.querySelector(':scope > svg.lg-defs'))||null;
    if(box&&box.style.visibility!=='hidden')return box;
    const canvas=surf.querySelector(':scope > canvas.lg-refract__canvas');
    return canvas&&canvas.style.opacity!=='0'?canvas:null;
  }
  function ensureNavSlide(){
    if(!navSlideEl){
      navSlideEl=document.createElement('div');navSlideEl.className='xm-nav-slide';navSlideEl.setAttribute('aria-hidden','true');
      navSlideCard=document.createElement('div');navSlideCard.className='xm-nav-slide-card';
      navSlideBg=document.createElement('canvas');navSlideBg.className='xm-nav-slide-bg';
      navSlideCard.append(navSlideBg);navSlideEl.append(navSlideCard);
    }
    return navSlideEl;
  }
  function paintNavSlideBg(cardLeft,cardTop,cardW,cardH,wpRect){
    const reduced=typeof matchMedia==='function'&&((!settings.ignoreReducedTransparency&&matchMedia('(prefers-reduced-transparency: reduce)').matches)||matchMedia('(forced-colors: active)').matches);
    if(reduced||settings.sidebarMode==='solid'||!shownBackground()||!navImage?.complete||!(navImage.naturalWidth>0)||!(cardW>0)||!(cardH>0)||!(wpRect.width>0)||!(wpRect.height>0)){
      navSlideBg.style.display='none';return false;
    }
    const blur=finiteRadius(settings.sidebarBlur,0);
    const key=[navImageSource,Math.round(wpRect.left),Math.round(wpRect.top),Math.round(wpRect.width),Math.round(wpRect.height),Math.round(cardLeft),Math.round(cardTop),Math.round(cardW),Math.round(cardH),settings.backgroundFit,settings.backgroundPosition,settings.backgroundDim,blur,themeRGB.join(',')].join('|');
    if(key!==navSlideKey){
      navSlideKey=key;navSlideBgTainted=false;
      const scale=blur>0?0.25:0.5,cw=Math.max(1,Math.round(cardW*scale)),ch=Math.max(1,Math.round(cardH*scale));
      const pad=blur>0?Math.ceil(blur*scale*2):0;
      try{
        navSlideBg.width=cw;navSlideBg.height=ch;
        const ctx=navSlideBg.getContext('2d');
        const tmp=document.createElement('canvas');tmp.width=cw+pad*2;tmp.height=ch+pad*2;
        const tctx=tmp.getContext('2d');
        const wpW=wpRect.width,wpH=wpRect.height;
        const size=settings.backgroundFit==='repeat'?1:settings.backgroundFit==='contain'?Math.min(wpW/navImage.naturalWidth,wpH/navImage.naturalHeight):Math.max(wpW/navImage.naturalWidth,wpH/navImage.naturalHeight);
        const iw=navImage.naturalWidth*size,ih=navImage.naturalHeight*size;
        const ix=(wpW-iw)/2,iy=settings.backgroundPosition==='top'?0:settings.backgroundPosition==='bottom'?wpH-ih:(wpH-ih)/2;
        const dx=cardLeft-wpRect.left,dy=cardTop-wpRect.top,dim=1-settings.backgroundDim/100;
        tctx.fillStyle=`rgb(${themeRGB.join(' ')})`;tctx.fillRect(0,0,tmp.width,tmp.height);
        tctx.filter=blur>0?`brightness(${dim}) blur(${blur*scale}px) saturate(1.2)`:`brightness(${dim}) saturate(1.2)`;
        tctx.save();tctx.translate(pad-dx*scale,pad-dy*scale);
        if(settings.backgroundFit==='repeat'){
          tctx.scale(scale,scale);tctx.translate(ix,iy);
          tctx.fillStyle=tctx.createPattern(navImage,'repeat');
          tctx.fillRect(-ix-wpW,-iy-wpH,wpW*3,wpH*3);
        }else tctx.drawImage(navImage,ix*scale,iy*scale,iw*scale,ih*scale);
        tctx.restore();
        ctx.clearRect(0,0,cw,ch);ctx.drawImage(tmp,pad,pad,cw,ch,0,0,cw,ch);
      }catch{navSlideBgTainted=true;}
    }
    navSlideBg.style.width=`${cardW}px`;navSlideBg.style.height=`${cardH}px`;
    navSlideBg.style.display=navSlideBgTainted?'none':'block';
    return !navSlideBgTainted;
  }
  function liveNavOpen(anim){
    const p=anim?.mainAnim?.effect?.getComputedTiming?.().progress;
    return Number.isFinite(p)?Math.max(0,Math.min(1,anim.fromOpen+(anim.toOpen-anim.fromOpen)*p)):anim.toOpen;
  }
  function removeNavSlide(){
    if(!navSlideEl)return;
    navSlideCard.style.transform='';navSlideBg.style.transform='';
    if(navSlideEl.isConnected)navSlideEl.remove();
  }
  function setNavAnimState(panel,on,anchor=''){
    if(panel){
      if(on){mark(panel,'panel-anim','true');if(anchor)mark(panel,'panel-anchor',anchor);}
      else{unmark(panel,'panel-anim');if(panel.getAttribute('data-xm-nav-dual')!=='true')unmark(panel,'panel-anchor');}
      const rail=panel.parentElement;
      if(rail?.hasAttribute('data-xm-nav-rail'))mark(rail,'rail-open',String(on||root.dataset.xmNavExpanded==='true'));
    }
    if(on)root.dataset.xmNavAnimating='true';else delete root.dataset.xmNavAnimating;
    const cursor=document.querySelector('.lg-cursor');
    if(cursor){if(on)cursor.setAttribute('data-xm-nav-anim','true');else cursor.removeAttribute('data-xm-nav-anim');}
  }
  function stopNavAnimation(){
    navAnimId++;
    const prevPanel=navAnim?.panel||activeNavPanel||markedNavPanel;
    if(navAnim){for(const a of navAnim.anims)a.cancel();navAnim=null;}
    setNavAnimState(prevPanel,false);
    removeNavSlide();
    syncNavEdgeRestTrack(prevPanel);
    if(typeof magneticCursor!=='undefined')magneticCursor?.update?.();
  }
  function animateNavPanel(panel,expanding){
    const geo=navSlideGeometry();
    const {expandingW,cardW,delta,rtl,outward,slideSign,collapsedX,anchor,navR}=geo;
    if(delta<1){stopNavAnimation();return;}
    const fromOpen=navAnim&&navAnim.panel===panel?liveNavOpen(navAnim):(expanding?0:1);
    const toOpen=expanding?1:0;
    const dualActive=panel.getAttribute('data-xm-nav-dual')==='true';
    const anchorSurf=dualActive?navGlassAnchor?.querySelector(':scope > .lg-surface'):null;
    const edgeSurf=dualActive?navGlassEdge?.querySelector(':scope > .lg-surface'):null;
    const glassBox=dualActive?null:liveNavGlassBox(panel);
    const id=++navAnimId;
    if(navAnim){for(const a of navAnim.anims)a.cancel();navAnim=null;}
    const dist=Math.abs(toOpen-fromOpen);
    const duration=Math.max(90,Math.round((expanding?380:350)*(dist||1)));
    const opts={duration,easing:expanding?NAV_EXPAND_EASE:NAV_COLLAPSE_EASE,fill:'both'};
    const x0=collapsedX*(1-fromOpen),x1=collapsedX*(1-toOpen);
    const anims=[];
    let mainAnim=null;
    if(anchorSurf&&edgeSurf&&navMaskEl&&navBodyEl){
      // Pure GPU transform-only dual-half Liquid Glass: mask + edge cap slide together on the exact same compositor tick, zero clip-path animation, zero gap.
      clearNavEdgeRestTrack();
      removeNavSlide();
      setNavAnimState(panel,true,anchor);
      mainAnim=navMaskEl.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts);
      anims.push(mainAnim);
      anims.push(navBodyEl.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],opts));
      anims.push(edgeSurf.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts));
      const trackOpts={...opts,composite:'add'};
      for(const track of edgeSurf.querySelectorAll('.lg-cg__track')){
        anims.push(track.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],trackOpts));
      }
      if(navShadowEl?.isConnected){
        const s0=(56+delta*fromOpen)/cardW,s1=(56+delta*toOpen)/cardW;
        anims.push(navShadowEl.animate([{transform:`scaleX(${s0})`},{transform:`scaleX(${s1})`}],opts));
      }
      // The collapsed card caps its radius at 28px; ease the rim and clip toward it instead of snapping when the slide ends.
      if(geo.cardR!==navR){
        const r0=`${geo.cardR+(navR-geo.cardR)*fromOpen}px`,r1=`${geo.cardR+(navR-geo.cardR)*toOpen}px`;
        if(navViewportEl?.isConnected)anims.push(navViewportEl.animate([{borderRadius:r0},{borderRadius:r1}],opts));
        for(const surf of [anchorSurf,edgeSurf]){
          try{anims.push(surf.animate([{borderRadius:r0},{borderRadius:r1}],{...opts,pseudoElement:'::after'}));}catch{}
        }
      }
    }else if(glassBox){
      removeNavSlide();
      setNavAnimState(panel,true,anchor);
      mainAnim=glassBox.animate([{translate:`${x0}px 0`},{translate:`${x1}px 0`}],opts);
      anims.push(mainAnim);
      const trackOpts={...opts,composite:'add'};
      for(const track of glassBox.querySelectorAll('.lg-cg__track')){
        anims.push(track.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],trackOpts));
      }
    }else{
      const panelRect=panel.getBoundingClientRect(),wpRect=wallpaper.getBoundingClientRect();
      const expandedLeft=(navAnim||!expanding)?panelRect.left:(slideSign>0?panelRect.right-expandingW:panelRect.left);
      const slideCardH=Math.max(1,panelRect.height-16);
      const cardLeft=expandedLeft+8,cardTop=panelRect.top+8;
      ensureNavSlide();
      navSlideCard.style.transform='';navSlideBg.style.transform='';
      const hasBg=paintNavSlideBg(cardLeft,cardTop,cardW,slideCardH,wpRect);
      if(navSlideEl.parentElement!==panel)panel.append(navSlideEl);
      setNavAnimState(panel,true,anchor);
      mainAnim=navSlideCard.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts);
      anims.push(mainAnim);
      if(hasBg)anims.push(navSlideBg.animate([{transform:`translate3d(${-x0}px,0,0)`},{transform:`translate3d(${-x1}px,0,0)`}],opts));
    }
    const clipAt=o=>{const c=Math.max(0,delta*(1-o));return rtl?`inset(0 0 0 ${c}px)`:`inset(0 ${c}px 0 0)`;};
    for(const child of panel.children){
      if(NAV_OWN_CLS(child))continue;
      if(outward)anims.push(child.animate([{transform:`translate3d(${x0}px,0,0)`},{transform:`translate3d(${x1}px,0,0)`}],opts));
      else anims.push(child.animate([{clipPath:clipAt(fromOpen)},{clipPath:clipAt(toOpen)}],opts));
    }
    const labelOp=o=>Math.max(0,Math.min(1,(o-0.15)/0.85));
    const op0=labelOp(fromOpen),op1=labelOp(toOpen);
    for(const el of panel.querySelectorAll('[data-xm-nav-label],[data-xm-account-detail],[data-xm-post-button]>*')){
      anims.push(el.animate([{opacity:op0},{opacity:op1}],opts));
    }
    const itemR=finiteRadius(settings.itemRadius,12);
    const pillClip=(d,o,r)=>{const c=Math.max(0,d*(1-o));return rtl?`inset(0 0 0 ${c}px round ${r}px)`:`inset(0 ${c}px 0 0 round ${r}px)`;};
    for(const [sel,rad] of [['[data-xm-post-button]',Math.min(24,itemR*2)],['[data-xm-nav-account]',itemR]]){
      const btn=panel.querySelector(sel);
      if(!btn)continue;
      anims.push(btn.animate([{clipPath:pillClip(delta,fromOpen,rad)},{clipPath:pillClip(delta,toOpen,rad)}],opts));
      if(sel==='[data-xm-post-button]'&&btn.getAttribute('data-xm-post-icon-only')==='true'){
        try{anims.push(btn.animate([{opacity:op0},{opacity:op1}],{...opts,pseudoElement:'::after'}));}catch{}
      }
    }
    // Smoothly expand/collapse highlighted nav item pills (active/hovered) with rounded corners instead of flat edge slicing.
    const itemPills=[...panel.querySelectorAll('[data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child')];
    const itemDeltas=itemPills.map(el=>Math.max(0,(el.offsetWidth||0)-48));
    for(let i=0;i<itemPills.length;i++){
      if(itemDeltas[i]>1)anims.push(itemPills[i].animate([{clipPath:pillClip(itemDeltas[i],fromOpen,itemR)},{clipPath:pillClip(itemDeltas[i],toOpen,itemR)}],opts));
    }
    magneticCursor?.update();
    navAnim={id,panel,fromOpen,toOpen,mainAnim,anims};
    mainAnim.onfinish=()=>{
      if(id!==navAnimId)return;
      for(const a of anims)a.cancel();
      navAnim=null;
      setNavAnimState(panel,false);
      removeNavSlide();
      syncNavEdgeRestTrack(panel);
      magneticCursor?.update();
    };
  }
  function clearNavInstant(){
    cancelAnimationFrame(navInstantFrame);navInstantFrame=0;
    delete root.dataset.xmNavInstant;
    unmark(navSnapRail,'nav-snap');navSnapRail=null;
  }
  function snapNavInstant(exiting=false){
    if(!exiting&&(!settings.enabled||!settings.floatingSidebars))return;
    if(navAnim||navSlideEl?.isConnected)stopNavAnimation();
    root.dataset.xmNavInstant='true';
    if(exiting){
      const rail=document.querySelector('[data-xm-nav-rail]');
      if(navSnapRail&&navSnapRail!==rail)unmark(navSnapRail,'nav-snap');
      navSnapRail=rail;mark(navSnapRail,'nav-snap');
    }
    cancelAnimationFrame(navInstantFrame);
    navInstantFrame=requestAnimationFrame(()=>{navInstantFrame=requestAnimationFrame(clearNavInstant);});
  }
  function updateLauncherState(nav){
    // The sidebar stays expanded while a menu it opened is showing, and folds once that menu closes.
    if(navHeldByMenu&&!document.querySelector(NAV_MENU)){navHeldByMenu=false;navHoverReady=navPointerInside;}
    const compact=compactNavigation(),previous=root.dataset.xmNavCompact,prevExpanded=root.dataset.xmNavExpanded;
    if(previous!==String(compact)){
      clearTimeout(navHoverTimer);navHoverTimer=0;navHoverReady=navHeldByMenu=false;
      stopNavAnimation();
      snapNavInstant();
    }
    const keyboard=!!nav?.querySelector(':focus-visible')||(launcherShadow.activeElement===launcherBtn&&launcherBtn.matches(':focus-visible'));
    const expanded=!compact||settings.floatingSidebars&&settings.navLabels!=='hidden'&&(navHoverReady||keyboard);
    root.dataset.xmNavCompact=String(compact);root.dataset.xmNavExpanded=String(expanded);
    launcherHost.dataset.labels=settings.enabled?(compact?(settings.navLabels==='hidden'?'hidden':'hover'):settings.navLabels):'always';
    launcherHost.toggleAttribute('data-nav-expanded',expanded);
    const panel=activeNavPanel||markedNavPanel;
    if(panel){
      mark(panel,'panel-open',String(expanded));
      if(panel.parentElement?.hasAttribute('data-xm-nav-rail'))mark(panel.parentElement,'rail-open',String(expanded||!!navAnim));
    }
    const navStateChanged=previous!==String(compact)||prevExpanded!==String(expanded);
    if(!compact||!settings.floatingSidebars){
      if(navAnim||navSlideEl?.isConnected)stopNavAnimation();
      else if(navStateChanged&&typeof magneticCursor!=='undefined')magneticCursor?.update?.();
    }else if(previous==='true'&&prevExpanded!==undefined&&prevExpanded!==String(expanded)){
      const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(root.dataset.xmNavInstant==='true'||reduced||!panel?.isConnected||typeof panel.animate!=='function'){
        stopNavAnimation();
      }else animateNavPanel(panel,expanded);
    }else{
      syncNavEdgeRestTrack(panel);
      if(navStateChanged&&typeof magneticCursor!=='undefined')magneticCursor?.update?.();
    }
  }
  function navigationPointer(inside){
    if(inside===navPointerInside)return;
    navPointerInside=inside;clearTimeout(navHoverTimer);navHoverTimer=0;
    if(!inside){
      if(navHoverReady&&document.querySelector(NAV_MENU)){navHeldByMenu=true;return;}
      navHoverReady=false;updateLauncherState(activeNav);return;
    }
    navHeldByMenu=false;
    if((root.dataset.xmNavExpanded==='true'||navAnim)&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);return;}
    navHoverTimer=setTimeout(()=>{navHoverTimer=0;if(navPointerInside&&settings.navLabels!=='hidden'){navHoverReady=true;updateLauncherState(activeNav);}},240);
  }
  function bindNavigation(nav){
    const panel=document.querySelector('[data-xm-nav-panel]')||nav;
    if(activeNavPanel!==panel){clearTimeout(navHoverTimer);navHoverTimer=0;navPointerInside=navHoverReady=false;stopNavAnimation();}
    activeNav=nav;activeNavPanel=panel;
    for(const previous of document.querySelectorAll('[data-xm-nav-rail]'))if(previous!==panel?.parentElement){unmark(previous,'nav-rail');unmark(previous,'rail-open');}
    mark(panel?.parentElement,'nav-rail');
    for(const target of new Set([panel,nav]))if(target&&!boundNavs.has(target)){
      boundNavs.add(target);
      target.addEventListener('mouseenter',()=>navigationPointer(true));
      target.addEventListener('mouseleave',event=>{if(event.relatedTarget instanceof Node&&activeNavPanel?.contains(event.relatedTarget))return;navigationPointer(false);});
      for(const event of ['focusin','focusout'])target.addEventListener(event,()=>queueMicrotask(()=>{updateLauncherState(activeNav);}));
    }
    updateLauncherState(nav);
  }
  for(const event of ['focus','blur'])launcherBtn.addEventListener(event,()=>queueMicrotask(()=>updateLauncherState(activeNav)));
  function xPath(element){
    const href=element.getAttribute('href');if(!href)return '';
    if(href.charCodeAt(0)===47&&href.charCodeAt(1)!==47){
      const cut=href.search(/[?#]/);
      const path=cut<0?href:href.slice(0,cut);
      return path.length>1?path.replace(/\/+$/,'')||'/':'/';
    }
    try{const url=new URL(href,location.origin);return url.origin===location.origin||['x.com','www.x.com','twitter.com','www.twitter.com'].includes(url.hostname)?url.pathname.replace(/\/+$/,'')||'/':'';}catch{return '';}
  }
  function ownsPostContent(article,element){
    if(element.closest('article')!==article)return false;
    const quote=element.closest(`${QUOTE_FRAME},div[role="link"]:has([data-testid="User-Name"] time[datetime])`);
    return !quote||!article.contains(quote);
  }
  const ACTION_BAR_MARKER='[data-engagement-action],[data-testid="reply"],[data-testid="retweet"],[data-testid="unretweet"],[data-testid="like"],[data-testid="unlike"]';
  const ACTION_BAR_FALLBACK='[data-testid="bookmark"],[data-testid="removeBookmark"],[data-testid="share"],a[href$="/analytics"]';
  function findPostActionBar(article){
    if(!article)return null;
    const hasOwn=(root,sel)=>[...root.querySelectorAll(sel)].some(el=>ownsPostContent(article,el));
    const groups=[...article.querySelectorAll('[role="group"]')].filter(group=>ownsPostContent(article,group)&&!group.querySelector('[role="slider"]'));
    const marked=groups.find(group=>hasOwn(group,ACTION_BAR_MARKER));
    if(marked)return marked;
    // XDS omits role="group" on zero-engagement action bars (0 replies/reposts/likes).
    const anchor=[...article.querySelectorAll(ACTION_BAR_MARKER)].find(el=>ownsPostContent(article,el));
    if(anchor){
      for(let bar=anchor.parentElement;bar&&bar!==article;bar=bar.parentElement){
        if(!ownsPostContent(article,bar)||bar.querySelector('[role="slider"]')||bar.querySelector(POST_TEXT))continue;
        if(bar.children.length>=2&&[...bar.querySelectorAll('button,[role="button"],a')].filter(el=>ownsPostContent(article,el)).length>=2)return bar;
      }
    }
    return groups.find(group=>hasOwn(group,ACTION_BAR_FALLBACK))||null;
  }
  const SHARE_MENU='[role="menu"],[data-slot="xds-menu-content"]';
  const LOGO_ICON='svg[data-icon="icon-logo-x"],use[href$="icon-logo-x"]';
  const COPY_LINK=/^(copy (?:post )?link|copy link to (?:post|tweet)|複製(?:貼文)?連[結接]|复制(?:帖子)?链接|リンクをコピー|ポストのリンクをコピー)$/i;
  const SHARE_TRIGGER='[data-testid="share"],[data-engagement-action="share"]';
  let shareCopy=null;
  function updateShareMenu(){
    const trigger=settings.enabled&&(settings.fixupCopy||settings.muteQuotes)?[...document.querySelectorAll('article [aria-expanded="true"][aria-haspopup="menu"]')].find(button=>
      button.closest(SHARE_TRIGGER)||button.querySelector(SHARE_TRIGGER)||/^(share(?: post| tweet)?|分享(?:貼文|推文|帖子)?|(?:ポスト|ツイート)を共有)$/i.test(button.getAttribute('aria-label')||'')
    ):null;
    const article=trigger?.closest('article');
    const own=article&&ownsPostContent(article,trigger);
    const path=own&&postPath(article);
    const id=path&&path.split('/').pop();
    const mute=id&&settings.muteQuotes&&!settings.mutedQuotes.some(post=>post.id===id)&&hasQuotes(article,path);
    const copyPath=own&&settings.fixupCopy&&(path||[...article.querySelectorAll('a[href*="/status/"]')].find(link=>ownsPostContent(article,link)&&POST_PATH.test(xPath(link)))?.pathname);
    const url=copyPath&&`https://fixupx.com${copyPath.replace(/^\/i\/web\//i,'/i/')}`;
    const controlled=trigger&&document.getElementById(trigger.getAttribute('aria-controls'));
    const native=(url||mute)&&[...(controlled||document).querySelectorAll('[role="menuitem"]')].find(item=>{
      if(item.matches('[data-xm-fixup-row],[data-xm-mute-row]')||!item.closest(SHARE_MENU)?.getClientRects().length)return false;
      if(item!==shareCopy?.native&&!item.getClientRects().length)return false;
      return item.matches('[data-testid="copyLink"]')||COPY_LINK.test(item.getAttribute('aria-label')||'')||COPY_LINK.test(item.textContent.trim());
    });
    if(shareCopy&&shareCopy.native===native&&shareCopy.url===url&&shareCopy.muteId===(mute&&id)&&shareCopy.rows.every(row=>row.isConnected))return;
    if(shareCopy){
      unmark(shareCopy.native,'share-native');
      shareCopy.menu.removeEventListener('keydown',shareArrow,true);
      for(const row of shareCopy.rows)row.remove();
      shareCopy=null;
    }
    if(!native)return;
    const rows=[],menu=native.closest(SHARE_MENU);
    if(url){
      const {row,label}=shareRow(native,'fixup-row',typeof t==='function'?t('copyFixup'):'複製 FixupX 連結',async()=>{
        try{
          await navigator.clipboard.writeText(url);
          label.textContent='已複製連結';
          setTimeout(()=>closeShareMenu(row,trigger),450);
        }catch{
          label.textContent='複製失敗，點擊重試';
          unmark(native,'share-native');
        }
      });
      rows.push(row);mark(native,'share-native');
    }
    if(mute){
      const {row,label}=shareRow(native,'mute-row',typeof t==='function'?t('muteQuotesMenu'):'不看引用這則貼文的貼文',()=>{
        if(!settings.enabled||!settings.muteQuotes||path!==postPath(article))return;
        const author=path.split('/')[1],time=[...article.querySelectorAll('time[datetime]')].find(t=>t.closest('a')&&xPath(t.closest('a'))===path)?.dateTime||'';
        if(commit({...settings,mutedQuotes:[...settings.mutedQuotes,{id,author,time}]}))closeShareMenu(native,trigger);
        else label.textContent='儲存失敗，請重試';
      });
      const svg=row.querySelector('svg');
      if(svg){svg.setAttribute('viewBox','0 0 24 24');svg.innerHTML='<path d="M3 3l18 18M5 10H3v4h3l5 4v-4m0-6V6L9 8m7 0q3 3 2 6m1-9q5 5 2 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';}
      rows.push(row);
    }
    native.after(...rows);
    menu.addEventListener('keydown',shareArrow,true);
    shareCopy={rows,native,menu,url,muteId:mute&&id};
  }
  function shareRow(native,name,title,action){
    const row=native.cloneNode(true);
    for(const element of [row,...row.querySelectorAll('[id]')])element.removeAttribute('id');
    for(const attribute of ['data-testid','href','aria-label','aria-labelledby','data-highlighted'])row.removeAttribute(attribute);
    row.tabIndex=-1;
    mark(row,name);
    const label=[...row.querySelectorAll('span,div')].find(element=>!element.childElementCount&&element.textContent.trim()===native.textContent.trim())||row;
    label.textContent=title;
    label.setAttribute('aria-live','polite');
    const select=event=>{
      if(!event.isTrusted)return;
      event.preventDefault();
      event.stopPropagation();
      action();
    };
    row.addEventListener('click',select);
    row.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')select(event);});
    row.addEventListener('pointermove',()=>{if(row.isConnected&&document.activeElement!==row)row.focus({preventScroll:true});});
    // The new UI paints the hover/keyboard highlight from data-highlighted, which X only sets on its own items.
    row.addEventListener('focus',()=>row.setAttribute('data-highlighted',''));
    row.addEventListener('blur',()=>row.removeAttribute('data-highlighted'));
    return {row,label};
  }
  // X only registers its own menu items. Handle the steps into or out of our rows.
  function shareArrow(event){
    if(!event.isTrusted||!shareCopy||!['ArrowDown','ArrowUp'].includes(event.key))return;
    const list=[...shareCopy.menu.querySelectorAll('[role="menuitem"]')].filter(item=>item.getClientRects().length);
    const index=list.indexOf(event.target.closest('[role="menuitem"]'));if(index<0)return;
    const next=list[(index+(event.key==='ArrowDown'?1:-1)+list.length)%list.length];
    if(shareCopy.rows.includes(list[index])||shareCopy.rows.includes(next)){event.preventDefault();event.stopPropagation();next.focus();}
  }
  function closeShareMenu(row,trigger){
    if(!row.isConnected)return;
    const options={key:'Escape',code:'Escape',keyCode:27,which:27,bubbles:true,cancelable:true,composed:true};
    // The new UI closes on keydown; the old React Native Web dropdown closes on keyup.
    const escape=target=>{for(const type of ['keydown','keyup'])target.dispatchEvent(new KeyboardEvent(type,options));};
    escape(row);
    setTimeout(()=>{
      if(!row.isConnected||!row.getClientRects().length)return;
      escape(document);
      if(row.isConnected&&trigger?.getAttribute('aria-expanded')==='true')trigger.focus();
    },60);
  }
  function markControl(control,name,into=null){
    const dock=control.closest('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]');
    const target=control.closest('[data-slot="xds-dock-panel"]')?control:dock||control;
    if(into)into.add(target);else mark(target,name);
  }
  function isReadingSurface(element){
    // Liquid Glass layers paint the theme colour themselves when solid; clearing them would let the page show through.
    if(element.closest('.lg-surface,button,a,[role="button"],[role="slider"],[role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"],[data-slot="xds-popover-content"],[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="card.wrapper"]'))return false;
    const kids=element.children;
    if(kids.length===1&&(kids[0].tagName==='BUTTON'||kids[0].getAttribute('role')==='button'))return false;
    for(let i=0;i<kids.length;i++){const tag=kids[i].tagName;if(tag==='IMG'||tag==='VIDEO')return false;}
    return true;
  }
  function sampleWallpaper(rect){
    if(!settings.enabled||!shownBackground()||!navImage?.naturalWidth||!rect)return themeRGB;
    const {leftInset,rightInset}=editorInsets();
    const w=Math.max(0,innerWidth-leftInset-rightInset),h=innerHeight;
    if(!w||!h)return themeRGB;
    let cache=wallpaperSampleCache;
    if(!cache||cache.image!==navImage||cache.source!==navImageSource||cache.w!==w||cache.h!==h||cache.fit!==settings.backgroundFit||cache.pos!==settings.backgroundPosition){
      const scale=96/w,cw=96,ch=Math.max(1,Math.round(h*scale));
      cache={image:navImage,source:navImageSource,w,h,fit:settings.backgroundFit,pos:settings.backgroundPosition,scale,cw,ch,data:null,tainted:false};
      try{
        const canvas=document.createElement('canvas');
        canvas.width=cw;canvas.height=ch;
        const context=canvas.getContext('2d',{willReadFrequently:true});
        const size=settings.backgroundFit==='repeat'?1:settings.backgroundFit==='contain'?Math.min(w/navImage.naturalWidth,h/navImage.naturalHeight):Math.max(w/navImage.naturalWidth,h/navImage.naturalHeight);
        const width=navImage.naturalWidth*size,height=navImage.naturalHeight*size;
        const x=(w-width)/2,y=settings.backgroundPosition==='top'?0:settings.backgroundPosition==='bottom'?h-height:(h-height)/2;
        if(settings.backgroundFit==='repeat'){
          context.save();context.scale(scale,scale);context.translate(x,y);
          context.fillStyle=context.createPattern(navImage,'repeat');context.fillRect(-x,-y,w,h);context.restore();
        }else context.drawImage(navImage,x*scale,y*scale,width*scale,height*scale);
        cache.data=context.getImageData(0,0,cw,ch).data;
      }catch{cache.tainted=true;}
      wallpaperSampleCache=cache;
    }
    if(cache.tainted||!cache.data)return themeRGB;
    const {scale,cw,ch,data}=cache;
    const left=Math.max(0,Math.min(cw-1,Math.floor((rect.left-leftInset)*scale))),top=Math.max(0,Math.min(ch-1,Math.floor(rect.top*scale)));
    const sw=Math.max(1,Math.min(cw-left,Math.ceil(rect.width*scale))),sh=Math.max(1,Math.min(ch-top,Math.ceil(rect.height*scale)));
    const dim=1-settings.backgroundDim/100,t0=themeRGB[0],t1=themeRGB[1],t2=themeRGB[2];
    let r=0,g=0,b=0,count=0;
    for(let py=top,yEnd=top+sh;py<yEnd;py++){
      let idx=(py*cw+left)*4;
      for(let px=0;px<sw;px++,idx+=4){
        const a=data[idx+3]/255,inv=1-a,f=dim*a;
        r+=data[idx]*f+t0*inv;g+=data[idx+1]*f+t1*inv;b+=data[idx+2]*f+t2*inv;count++;
      }
    }
    return count?[r/count,g/count,b/count]:themeRGB;
  }
  function colorRGB(value){
    if(typeof value!=='string')return null;
    value=value.trim();
    if(/^#[\da-f]{3}$/i.test(value))value='#'+[...value.slice(1)].map(c=>c+c).join('');
    if(/^#[\da-f]{6}$/i.test(value))return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
    if(/^rgba?\(/.test(value)){
      const channels=value.match(/[\d.]+/g)?.map(Number);
      return channels?.length>=3&&channels[3]!==0?channels.slice(0,3):null;
    }
    return null;
  }
  function luminance(rgb){return rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);}
  function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  let readingColors=new Set(),readingPreserves=new Set();
  const readingRoles=new WeakMap();
  const READING_KNOWN={'0 0 0':'primary','15 20 25':'primary','20 23 26':'primary','255 255 255':'primary','239 243 244':'primary','231 233 234':'primary','83 100 113':'secondary','101 119 134':'secondary','102 102 102':'secondary','113 118 123':'secondary','139 152 165':'secondary','153 153 153':'secondary','160 166 172':'secondary','110 118 125':'tertiary','178 178 178':'tertiary'};
  const PRESERVE_FIXED='.bg-primary,[class~="bg-primary/80"],[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="card.wrapper"],[role="dialog"],[role="menu"],[role="listbox"],[role="tooltip"],[data-slot="xds-popover-content"]';
  const PRESERVE_QUERY=`${PRESERVE_FIXED},[style*="background-color"]`;
  let readingContext=null;
  function hasDirectText(element){
    for(let node=element.firstChild;node;node=node.nextSibling){
      if(node.nodeType===3&&node.data.trim())return true;
    }
    return false;
  }
  // Marks the text colours and the media to keep inside one subtree: the whole timeline on a full pass, or a few new cells.
  function scanReading(scope,nextColors=readingColors,nextPreserves=readingPreserves,stalePreserves=null){
    if(!readingContext)return;
    const {primaryKey,secondaryKey,legacy,themeKey}=readingContext,known=READING_KNOWN;
    const toPreserve=[];
    for(const element of scope.querySelectorAll(PRESERVE_QUERY)){
      const inlineBg=element.style.backgroundColor;
      if(inlineBg&&!element.matches(PRESERVE_FIXED)){
        const bg=inlineBg.includes('var(')?getComputedStyle(element).backgroundColor:inlineBg;
        if(!colorRGB(bg))continue;
      }
      if(!isReadingSurface(element))toPreserve.push(element);
    }
    for(const element of toPreserve){nextPreserves.add(element);mark(element,'reading-preserve');}
    if(stalePreserves)for(const previous of stalePreserves)if(!nextPreserves.has(previous))unmark(previous,'reading-preserve');
    const uncached=[];
    const startPreserved=scope.closest?.('[data-xm-reading-preserve],[data-xm-download],[data-xm-screenshot]');
    if(!startPreserved){
      const startControl=scope.closest?.('button,[role="button"],a')||null;
      const visit=(element,control)=>{
        if(element.hasAttribute('data-xm-reading-preserve')||element.hasAttribute('data-xm-download')||element.hasAttribute('data-xm-screenshot')||element.classList.contains('lg-surface'))return;
        const tag=element.tagName;
        const isBtn=tag==='BUTTON'||element.getAttribute('role')==='button';
        const nextControl=isBtn||tag==='A'?element:control;
        let check=false;
        if(legacy){
          if(tag==='SPAN'||tag==='A'||tag==='DIV'||tag==='SVG'||isBtn){
            check=!!element.style.color||tag==='SVG'||isBtn||element.classList.contains('text-primary')||element.classList.contains('text-secondary')||element.classList.contains('text-tertiary')||hasDirectText(element);
          }
        }else{
          check=!!element.style.color||element.classList.contains('text-primary')||element.classList.contains('text-secondary')||element.classList.contains('text-tertiary');
        }
        if(check){
          const signature=themeKey+element.getAttribute('class')+element.getAttribute('style')+nextControl?.getAttribute('class')+nextControl?.getAttribute('style')+nextControl?.getAttribute('aria-pressed')+nextControl?.getAttribute('aria-selected');
          const cached=readingRoles.get(element);
          if(cached&&cached.signature===signature){
            if(cached.role){nextColors.add(element);mark(element,'reading-color',cached.role);}
          }else uncached.push([element,signature,'']);
        }
        if(tag==='SVG')return;
        for(let child=element.firstElementChild;child;child=child.nextElementSibling)visit(child,nextControl);
      };
      for(let child=scope.firstElementChild;child;child=child.nextElementSibling)visit(child,startControl);
    }
    if(uncached.length){
      for(const item of uncached)unmark(item[0],'reading-color');
      for(const item of uncached){
        const element=item[0];
        const rgb=colorRGB(element.style.color||getComputedStyle(element).color);
        const key=rgb?`${Math.round(rgb[0])} ${Math.round(rgb[1])} ${Math.round(rgb[2])}`:'';
        const role=key===primaryKey?'primary':key===secondaryKey?'secondary':known[key];
        readingRoles.set(element,{signature:item[1],role});
        item[2]=role;
      }
      for(const item of uncached)if(item[2]){nextColors.add(item[0]);mark(item[0],'reading-color',item[2]);}
    }
  }
  const backdropSupported=CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)');
  const forcedColors=matchMedia('(forced-colors: active)');
  forcedColors.addEventListener?.('change',refresh);
  function wallpaperVisible(mode,opacity,renderer){
    return settings.enabled&&!!shownBackground()&&mode!=='solid'&&opacity<100&&backdropSupported&&!forcedColors.matches&&
      (!systemReducedTransparency.matches||settings.ignoreReducedTransparency)&&(mode!=='liquid'||renderer!=='solid');
  }
  function updateReadingTheme(primary){
    const nextColors=new Set(),nextPreserves=new Set();
    const transparent=primary&&wallpaperVisible(settings.timelineMode,settings.opacity,root.dataset.xmLiquid);
    let tone='';readingContext=null;
    if(transparent){
      const nativeDark=luminance(themeRGB)<.179;
      const body=getComputedStyle(document.body);
      const nativePrimary=body.getPropertyValue('--x-fg-primary').trim()||(nativeDark?'#eff3f4':'#0f1419');
      const nativeSecondary=body.getPropertyValue('--x-fg-secondary').trim()||(nativeDark?'#71767b':'#536471');
      const nativeTertiary=body.getPropertyValue('--x-fg-tertiary').trim()||nativeSecondary;
      const primaryRGB=colorRGB(nativePrimary)||[...themeRGB].map(()=>nativeDark?255:0);
      const legacy=primary.tagName!=='MAIN';
      const secondaryRGB=colorRGB(legacy?(nativeDark?'#71767b':'#536471'):nativeSecondary)||primaryRGB;
      const background=sampleWallpaper(primary.getBoundingClientRect()).map((c,i)=>c*(1-settings.opacity/100)+themeRGB[i]*settings.opacity/100);
      if(settings.readingTextTone!=='auto'||contrastRatio(primaryRGB,background)<4.5||contrastRatio(secondaryRGB,background)<7){
        tone=settings.readingTextTone==='auto'?(luminance(background)<.179?'light':'dark'):settings.readingTextTone;
        const light=tone==='light';
        const ink=light?'#fff':'#000',readable=color=>contrastRatio(colorRGB(color),background)<4.5?ink:color;
        const vars={'--xm-reading-text':ink,'--xm-reading-muted':readable(light?'#e6edf2':'#1b242c'),'--xm-reading-tertiary':readable(light?'#d4dfe7':'#202830'),'--xm-native-fg-primary':nativePrimary,'--xm-native-fg-secondary':nativeSecondary,'--xm-native-fg-tertiary':nativeTertiary};
        for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
        readingContext={primaryKey:`${Math.round(primaryRGB[0])} ${Math.round(primaryRGB[1])} ${Math.round(primaryRGB[2])}`,secondaryKey:`${Math.round(secondaryRGB[0])} ${Math.round(secondaryRGB[1])} ${Math.round(secondaryRGB[2])}`,legacy,themeKey:themeRGB.join(' ')+nativePrimary+nativeSecondary};
        scanReading(primary,nextColors,nextPreserves,readingPreserves);
      }
    }
    for(const previous of readingColors)if(!nextColors.has(previous))unmark(previous,'reading-color');
    for(const previous of readingPreserves)if(!nextPreserves.has(previous))unmark(previous,'reading-preserve');
    readingColors=nextColors;readingPreserves=nextPreserves;
    if(tone){if(root.dataset.xmReading!==tone)root.dataset.xmReading=tone;}
    else {
      if(root.hasAttribute('data-xm-reading'))root.removeAttribute('data-xm-reading');
      for(const key of ['--xm-reading-text','--xm-reading-muted','--xm-reading-tertiary'])if(root.style.getPropertyValue(key))root.style.removeProperty(key);
    }
    // Our post buttons copy the colour of X's last action; that colour only settles here.
    if(primary)guard('retint',()=>retintPostActions(primary));
  }
  function updateNavTheme(nav){
    // The bottom tab bar keeps X's own background; the glass rail is only for the side navigation.
    let panel=null;
    if(nav&&!nav.hasAttribute('data-xm-tabbar')){
      const cached=navPanels.get(nav);
      if(cached&&cached.parent===nav.parentElement&&cached.panel?.isConnected&&cached.panel.contains(nav))panel=cached.panel;
      else{
        panel=nav.closest('header[role="banner"]')?.firstElementChild||nav;
        for(let parent=panel&&nav.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
          if(parent.matches('header[role="banner"]'))break;
          if(['sticky','fixed'].includes(getComputedStyle(parent).position)){panel=parent;break;}
        }
        navPanels.set(nav,{parent:nav.parentElement,panel});
      }
    }
    if(panel&&panel!==markedNavPanel&&settings.floatingSidebars&&compactNavigation())snapNavInstant();
    markedNavPanel=setSingleMark(markedNavPanel,panel,'nav-panel');
    for(const account of panel?.querySelectorAll('[data-testid="SideNav_AccountSwitcher_Button"],button[aria-label="Account menu"]')||[]){
      mark(account,'nav-account');mark(account.parentElement,'account-wrap');
      const accountHost=account.parentElement.parentElement;
      if(accountHost!==panel&&panel.contains(accountHost)&&!accountHost.contains(nav))mark(accountHost,'account-host');
      const image=account.querySelector('img'),avatar=image?.closest('.x-avatar,[data-testid^="UserAvatar-Container"]')||(image?.parentElement!==account?image?.parentElement:image);
      mark(avatar,'account-avatar');
      for(let branch=avatar;branch&&branch!==account;branch=branch.parentElement){
        for(const sibling of branch.parentElement.children)if(sibling!==branch&&(sibling.textContent.trim()||sibling.querySelector('svg')))mark(sibling,'account-detail');
      }
    }
    const nextStacks=new Set();
    for(let parent=panel&&nav?.parentElement;parent&&parent!==panel&&!parent.querySelector('[data-xm-nav-account]');parent=parent.parentElement)nextStacks.add(parent);
    navStacks=syncMarks(navStacks,nextStacks,'nav-stack');
    const dark=darkRail(panel,'nav');
    const fill=dark?'15 20 25':'255 255 255';
    const vars={'--xm-nav-rgb':fill,'--xm-nav-fill':`rgb(${fill})`,'--xm-nav-text':dark?'#eff3f4':'#0f1419','--xm-nav-muted':dark?'#b1b8bd':'#4e5962','--xm-nav-hover':dark?'rgb(255 255 255 / .12)':'rgb(0 0 0 / .08)','--xm-nav-opacity':String(settings.sidebarOpacity/100)};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==value)root.style.setProperty(key,value);
  }
  function navMoreButton(nav){
    return nav.querySelector('[data-testid="AppTabBar_More_Menu"]')||[...nav.querySelectorAll('button[aria-haspopup="menu"],[role="button"][aria-haspopup="menu"]')].find(button=>!button.closest('[data-testid="SideNav_AccountSwitcher_Button"]')&&!button.querySelector('img'));
  }
  const MENU_LAUNCHER_ICON='<path d="M4 7h2M12 7h8M4 17h8M18 17h2"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>';
  // Adds 「介面設定」 under X's own "Settings and privacy" item by cloning it, so the entry inherits X's menu styling in both UIs.
  function injectMenuLauncher(){
    for(const menu of document.querySelectorAll('[role="menu"]')){
      if(menu.querySelector('[data-xm-menu-launcher]'))continue;
      const link=menu.querySelector('a[href="/settings"],a[href^="/settings/"]');
      const source=link?.closest('[role="menuitem"]')||link;
      if(!source||!menu.contains(source))continue;
      // The old UI wraps the link in its own row; copy that wrapper so the entry becomes a new row instead of sitting beside it.
      let anchor=source;
      while(anchor.parentElement&&anchor.parentElement!==menu&&anchor.parentElement.querySelectorAll('a[href],[role="menuitem"]').length===1)anchor=anchor.parentElement;
      const copy=anchor.cloneNode(true);
      const item=anchor===source?copy:copy.querySelector('a[href="/settings"],a[href^="/settings/"]')?.closest('[role="menuitem"]')||copy.querySelector('a[href="/settings"],a[href^="/settings/"]');
      if(!item)continue;
      for(const element of [copy,...copy.querySelectorAll('*')])for(const name of ['href','id','data-testid','data-highlighted','aria-current','aria-selected'])element.removeAttribute(name);
      item.setAttribute('role','menuitem');item.tabIndex=-1;item.dataset.xmMenuLauncher='';
      const svg=item.querySelector('svg');
      if(svg){
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
        for(const name of ['class','style','width','height'])if(svg.hasAttribute(name))icon.setAttribute(name,svg.getAttribute(name));
        for(const [name,value] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','aria-hidden':'true'}))icon.setAttribute(name,value);
        icon.innerHTML=MENU_LAUNCHER_ICON;svg.replaceWith(icon);
      }
      const texts=[];const walker=document.createTreeWalker(item,NodeFilter.SHOW_TEXT);
      while(walker.nextNode())if(walker.currentNode.data.trim())texts.push(walker.currentNode);
      if(!texts.length)continue;
      texts[0].data=typeof t==='function'?t('launcherLabel'):'介面設定';for(const text of texts.slice(1))text.data='';
      const highlight=on=>{if(on){for(const other of menu.querySelectorAll('[data-highlighted]'))other.removeAttribute('data-highlighted');item.setAttribute('data-highlighted','');}else item.removeAttribute('data-highlighted');};
      const activate=event=>{
        event.preventDefault();event.stopPropagation();
        menu.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',keyCode:27,bubbles:true,cancelable:true}));
        // The new UI closes on Escape; the old UI's dropdown ignores synthetic keys but closes when its trigger is pressed again.
        setTimeout(()=>{if(menu.isConnected)document.querySelector('[aria-haspopup="menu"][aria-expanded="true"]')?.click();openSettings();});
      };
      item.addEventListener('click',activate);
      item.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' ')activate(event);
        else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
          event.preventDefault();event.stopPropagation();
          const items=[...menu.querySelectorAll('[role="menuitem"]')];
          (event.key==='ArrowUp'?source:items[0])?.focus();
        }
      });
      item.addEventListener('pointerenter',()=>highlight(true));item.addEventListener('pointerleave',()=>highlight(false));
      item.addEventListener('focus',()=>highlight(true));item.addEventListener('blur',()=>highlight(false));
      menu.addEventListener('keydown',event=>{
        if(event.key==='ArrowDown'&&event.target===source&&item.isConnected){event.preventDefault();event.stopPropagation();item.focus();}
      },true);
      anchor.after(copy);
    }
  }
  function moveSettings(target,placement){
    target.append(launcherHost);launcherHost.dataset.placement=placement;
  }
  function sidebarModule(heading,sidebar){
    for(let parent=heading.parentElement;parent&&parent!==sidebar;parent=parent.parentElement){
      if(parent.hasAttribute('data-xm-sidebar-module'))return parent;
      const css=getComputedStyle(parent);
      if(parseFloat(css.borderRadius)>=8&&colorRGB(css.backgroundColor)){mark(parent,'sidebar-module');return parent;}
    }
    return null;
  }
  function darkRail(panel,kind){
    const transparent=wallpaperVisible(settings.sidebarMode,settings.sidebarOpacity,sidebarStates.get(kind)?.renderer);
    return luminance(transparent?sampleWallpaper(panel?.getBoundingClientRect()):themeRGB)<.179;
  }
  const SIDEBAR_MODULES='h2,h3,aside[role="complementary"][aria-label],section:has(h2,h3)';
  function commonAncestorWithin(nodes,boundary){
    if(!nodes.length)return null;
    let anc=nodes[0];
    while(anc&&anc!==boundary&&!nodes.every(n=>anc.contains(n)))anc=anc.parentElement;
    return anc&&anc!==boundary?anc:null;
  }
  function updateSidebarTheme(sidebar){
    const prevSurface=markedSidebarSurface;
    const sidebarHidden=settings.enabled&&settings.hideSidebar;
    let panel=null;
    if(sidebar&&!sidebarHidden){
      const modules=[...sidebar.querySelectorAll(SIDEBAR_MODULES)].filter(e=>!e.closest('button,a,[role="dialog"],[role="menu"],[role="listbox"],.lg-surface'));
      const coversModules=el=>!modules.length||modules.every(m=>el.contains(m));
      const cached=sidebarPanels.get(sidebar);
      if(cached&&cached.isConnected&&sidebar.contains(cached)&&!cached.closest('.lg-surface')&&coversModules(cached)){
        panel=cached;
      }else{
        sidebarPanels.delete(sidebar);
        const native=[...sidebar.querySelectorAll('div,section')].filter(e=>!e.closest('.lg-surface')&&coversModules(e));
        const anchor=commonAncestorWithin(modules,sidebar);
        panel=native.find(e=>['sticky','fixed'].includes(getComputedStyle(e).position))
          ||(anchor&&!anchor.matches('h2,h3')?anchor:null)
          ||native.find(e=>e.parentElement===sidebar)
          ||sidebar.firstElementChild||null;
        if(panel&&!panel.closest('.lg-surface'))sidebarPanels.set(sidebar,panel);
      }
    }
    if(prevSurface&&prevSurface!==panel)unmark(prevSurface,'rail-renderer');
    markedSidebarSurface=setSingleMark(markedSidebarSurface,panel,'sidebar-surface');
    if(!sidebar)return;
    const dark=darkRail(sidebar,'right');
    const vars={'--xm-rail-rgb':dark?'15 20 25':'255 255 255','--xm-rail-text':dark?'#eff3f4':'#0f1419','--xm-rail-muted':dark?'#b1b8bd':'#4e5962','--xm-rail-opacity':String(settings.sidebarOpacity/100)};
    for(const [key,value] of Object.entries(vars))if(sidebar.style.getPropertyValue(key)!==value)sidebar.style.setProperty(key,value);
    if(sidebarHidden)return;
    const cards=new Set(sidebar.querySelectorAll('section,aside,[style*="background-color"],[data-xm-sidebar-card]'));
    for(const heading of sidebar.querySelectorAll('h2,h3,aside[role="complementary"][aria-label]')){const module=sidebarModule(heading,sidebar);if(module)cards.add(module);}
    for(const element of cards){
      if(!element.closest('button,a,[role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]')&&(element.matches('aside[role="complementary"][aria-label]')||element.querySelector('h2,h3,aside[role="complementary"][aria-label]')))mark(element,'sidebar-card');else unmark(element,'sidebar-card');
    }
    for(const element of sidebar.querySelectorAll('[style*="color"],[data-xm-rail-color]')){
      if(element.closest('button,[role="button"],[role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]')){unmark(element,'rail-color');continue;}
      const rgb=colorRGB(element.style.color),key=rgb?.map(Math.round).join(' ');
      const role=['0 0 0','15 20 25','20 23 26','255 255 255','239 243 244','231 233 234'].includes(key)?'primary':['83 100 113','101 119 134','102 102 102','113 118 123','139 152 165','153 153 153','160 166 172','110 118 125','178 178 178'].includes(key)?'secondary':'';
      if(role)mark(element,'rail-color',role);else unmark(element,'rail-color');
    }
  }
  function clearNavExpansion(){
    root.style.removeProperty('--xm-nav-expand-w');
    root.removeAttribute('data-xm-nav-inward');
  }
  function updateNavExpansion(panel){
    if(!settings.enabled||!settings.floatingSidebars||settings.navAlignLeft||root.dataset.xmNavCompact!=='true'||!panel?.getClientRects().length){
      clearNavExpansion();return;
    }
    // An outward panel keeps its timeline-facing edge, an inward one its outer edge; read the collapsed box from whichever stays put.
    const rect=panel.getBoundingClientRect();
    const {leftInset,rightInset}=editorInsets(),rtl=getComputedStyle(root).direction==='rtl';
    const wasInward=root.hasAttribute('data-xm-nav-inward');
    const outerEdge=rtl?(wasInward?rect.right:rect.left+72):(wasInward?rect.left:rect.right-72);
    const room=rtl?(root.clientWidth||innerWidth)-rightInset-outerEdge:outerEdge-leftInset;
    // Without room for the full width outside, the panel opens over the timeline instead of truncating its labels.
    root.toggleAttribute('data-xm-nav-inward',room<256-72);
    if(root.style.getPropertyValue('--xm-nav-expand-w')!=='256px')root.style.setProperty('--xm-nav-expand-w','256px');
  }
  function alignSidebarEdges(primary,nav){
    updateNavExpansion(markedNavPanel);
    const wantsAlign=settings.enabled&&(settings.navAlignLeft||settings.rightAlignSidebar);
    if(!wantsAlign&&!hasEdgeAlign)return false;
    const panel=nav?.closest('[data-xm-nav-panel]')||markedNavPanel||document.querySelector('[data-xm-nav-panel]');
    const sidebar=findSidebarAnchor(document,primary);
    let moved=false,anyActive=false;
    const rightAlignActive=settings.enabled&&settings.rightAlignSidebar&&!settings.hideSidebar&&root.getAttribute('data-xm-floating-search')!=='true';
    for(const [element,name,active,direction] of [[panel,'edge-nav',settings.enabled&&settings.navAlignLeft&&nav?.getClientRects().length,'left'],[sidebar,'edge-sidebar',rightAlignActive,'right']]){
      for(const previous of document.querySelectorAll(`[data-xm-${name}]`))if(previous!==element){unmark(previous,name);previous.style.removeProperty('--xm-edge-x');}
      if(!element)continue;
      const previous=parseFloat(element.style.getPropertyValue('--xm-edge-x'))||0;
      if(!active||!element.getClientRects().length){
        if(previous)moved=true;
        unmark(element,name);element.style.removeProperty('--xm-edge-x');continue;
      }
      anyActive=true;
      mark(element,name);
      const rect=element.getBoundingClientRect();
      const {leftInset,rightInset}=editorInsets();
      const shift=direction==='left'?Math.min(0,previous+leftInset-rect.left):Math.max(0,((document.documentElement.clientWidth||innerWidth)-rightInset)-rect.right+previous);
      const value=Math.round(shift*1000)/1000;
      if(value!==previous){element.style.setProperty('--xm-edge-x',`${value}px`);moved=true;}
    }
    hasEdgeAlign=anyActive;
    return moved;
  }
  // X can keep animating its native rail after the last window resize event.
  let observedNavBox=null;
  const navBoxObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
    if(!entries.some(entry=>entry.target===observedNavBox))return;
    guard('centering',()=>measureCentering(markedPrimary,markedNav));
    guard('edgeAlign',()=>alignSidebarEdges(markedPrimary,markedNav));
  }):null;
  function observeNativeNav(box){
    if(observedNavBox===box)return;
    navBoxObserver?.disconnect();
    observedNavBox=box;
    if(box)navBoxObserver?.observe(box,{box:'border-box'});
  }
  function measureCentering(primary,nav){
    if(!primary||!settings.enabled||!settings.centerTimeline){observeNativeNav(null);return;}
    const legacy=primary.tagName!=='MAIN';
    const header=legacy?markedOldHeader:null;
    const sidebar=findSidebarAnchor(document,primary);
    const navBox=legacy?header&&([...header.children].find(child=>child.contains(nav))||header.firstElementChild):primary.parentElement?.parentElement?.firstElementChild;
    // Let native in-flow rails size themselves before measuring, including after a floating-to-native switch.
    const floatingNav=settings.floatingSidebars&&nav&&!nav.hasAttribute('data-xm-tabbar')&&nav.getClientRects().length;
    const navCSS=navBox&&getComputedStyle(navBox);
    const outOfFlow=navCSS&&['fixed','absolute'].includes(navCSS.position);
    observeNativeNav(!settings.floatingSidebars&&!outOfFlow?navBox:null);
    const navTrack=floatingNav||outOfFlow?'var(--xm-nav-width)':'auto';
    if(root.style.getPropertyValue('--xm-nav-track')!==navTrack)root.style.setProperty('--xm-nav-track',navTrack);
    // Signed-out XDS still reserves the navigation track even without a primary <nav>.
    let navWidth=!legacy&&navBox?.hasAttribute('data-app-frame-nav')?navBox.getBoundingClientRect().width:
      nav?.getClientRects().length?navBox?.getBoundingClientRect().width||nav.getBoundingClientRect().width:0;
    if(floatingNav)navWidth=compactNavigation()?72:256;
    else if(navWidth){
      if(navCSS&&!outOfFlow)navWidth+=(parseFloat(navCSS.marginInlineStart)||0)+(parseFloat(navCSS.marginInlineEnd)||0);
      if(header){const css=getComputedStyle(header);navWidth+=['paddingInlineStart','paddingInlineEnd','borderInlineStartWidth','borderInlineEndWidth'].reduce((sum,key)=>sum+(parseFloat(css[key])||0),0);}
    }
    const available=previewViewportWidth(),sideRoom=(available-settings.width)/2;
    // Leave room for the full timeline when native cards can still fit a 240px search field.
    const fitNative=!settings.floatingSidebars&&!settings.hideSidebar&&sideRoom>=240+(legacy?24:36);
    const limit=legacy&&fitNative?`${sideRoom-24}px`:'';
    if(root.style.getPropertyValue('--xm-native-side-limit')!==limit)root.style.setProperty('--xm-native-side-limit',limit);
    let sideWidth=0;
    if(sidebar&&!settings.hideSidebar&&getComputedStyle(sidebar).display!=='none'){
      const css=getComputedStyle(sidebar);
      sideWidth=legacy?sidebar.getBoundingClientRect().width+(parseFloat(css.marginInlineStart)||0)+(parseFloat(css.marginInlineEnd)||0)+(parseFloat(getComputedStyle(sidebar.parentElement).columnGap)||0):fitNative?Math.min(380,sideRoom):380;
    }
    const rail=Math.max(navWidth,sideWidth);
    const balanced=available>=settings.width+2*rail||rail===0;
    const vars={'--xm-nav-width':navWidth,'--xm-side-width':sideWidth,'--xm-center-max':settings.width+(balanced?2*rail:navWidth+sideWidth),'--xm-center-pad-start':balanced?Math.max(0,sideWidth-navWidth):0,'--xm-center-pad-end':balanced?Math.max(0,navWidth-sideWidth):0};
    for(const [key,value] of Object.entries(vars))if(root.style.getPropertyValue(key)!==`${value}px`)root.style.setProperty(key,`${value}px`);
  }
  const SURFACE='[data-testid="cellInnerDiv"], [data-testid="tweet"], [data-testid="primaryColumn"] > div, .bg-primary, [class~="bg-primary/80"]';
  function collectSurfaces(scope,into){
    if(!settings.enabled||!shownBackground()||settings.timelineMode==='solid')return;
    const themeBg=`rgb(${themeRGB.join(',')})`;
    if(scope.matches(SURFACE)&&isReadingSurface(scope))into.add(scope);
    for(const element of scope.querySelectorAll(SURFACE))if(isReadingSurface(element))into.add(element);
    // Legacy React Native wrappers paint the page background inline; media and cards keep theirs.
    for(const element of scope.querySelectorAll('div[style*="background-color"]')){
      if(!isReadingSurface(element))continue;
      // The inline colour, not the computed one: once marked, the surface computes as transparent and would flip back.
      const inline=element.style.backgroundColor,bg=inline&&!inline.includes('var(')?inline:getComputedStyle(element).backgroundColor;
      if(bg.replace(/\s/g,'')===themeBg)into.add(element);
    }
  }
  function postRow(article,primary){
    const row=article.closest('[data-testid="cellInnerDiv"]')||article.closest('[data-href]')||article;
    let divider;
    const cached=postRowCache.get(article);
    if(cached&&cached.primary===primary&&cached.row===row&&cached.row.isConnected&&(!cached.divider||(cached.divider.isConnected&&cached.divider.contains(article)))){
      divider=cached.divider;
    }else{
      if(cached?.row&&cached.row!==row&&cached.row.isConnected&&!cached.row.querySelector('article')){
        unmark(cached.row,'post');unmark(cached.row,'ad');postRows.delete(cached.row);adRows.delete(cached.row);
      }
      divider=null;
      for(let edge=article;edge&&edge!==primary;edge=edge.parentElement){
        if(edge!==article&&edge.matches('article'))break;
        const css=getComputedStyle(edge);
        if(parseFloat(css.borderRadius)===0&&(parseFloat(css.borderBottomWidth)>0||parseFloat(css.borderTopWidth)>0)){divider=edge;break;}
        if(edge!==article){
          let count=0;
          for(const child of edge.children){if(child.matches('article')||child.querySelector('article')){if(++count>1)break;}}
          if(count>1)break;
        }
      }
      postRowCache.set(article,{primary,row,divider});
    }
    const ad=!!(article.closest('[data-testid="placementTracking"]')||article.querySelector('[data-ad-disclosure],[class*="data-ad-disclosure"],a[href*="twclid="]'));
    return [row,divider,ad];
  }
  // Hides follow and topic suggestions in the whole page, or only inside new timeline cells.
  function markSuggestions(scope,{home,peoplePage,primary,sidebar},into=null){
    if(!settings.enabled||!settings.hideSuggestions)return;
    const add=el=>{
      if(!el)return;
      const item=el.closest?.('li[data-index]');
      const targets=item&&item!==el?[el,item]:[el];
      for(const t of targets){if(into)into.add(t);else{suggestions.add(t);mark(t,'suggestion');}}
    };
    const checkSidebar=sidebar&&!settings.hideSidebar;
    const searchRoot=scope===document&&!checkSidebar?primary:scope;
    if(!searchRoot)return;
    for(const suggestion of searchRoot.querySelectorAll('[data-testid="topicsToFollow"],a[href^="/i/connect_people"],a[href^="/i/topics/suggested"],a[href*="/i/flow/topics_selector"],a[href*="/i/topics/picker/home"]')){
      if(suggestion.closest('article'))continue;
      const cell=suggestion.closest('[data-testid="cellInnerDiv"]');
      const module=checkSidebar?suggestion.closest('aside section,aside [class*="rounded"], [data-testid="sidebarColumn"] aside'):null;
      if(module||home&&!peoplePage)add(cell||module||suggestion.closest('li[data-index]')||suggestion);
    }
    if(home&&primary)for(const user of (scope===document?primary:scope).querySelectorAll('[data-testid="UserCell"]')){
      if(!user.closest('article'))add(user.closest('[data-testid="cellInnerDiv"]')||user);
    }
    for(const heading of searchRoot.querySelectorAll('h2,h3')){
      if(!/^(who to follow|topics to follow|you might like|推薦跟隨|推薦追蹤|你可能喜歡|你可能會喜歡|你可能感興趣|推荐关注|感兴趣的话题|おすすめユーザー|おすすめトピック)$/i.test(heading.textContent.trim()))continue;
      const inSide=checkSidebar&&sidebar.contains(heading);
      const module=inSide?sidebarModule(heading,sidebar)||heading.closest('[data-testid="cellInnerDiv"],aside section,aside [class*="rounded"],li[data-index]'):heading.closest('[data-testid="cellInnerDiv"],aside section,aside [class*="rounded"],li[data-index]');
      if(module&&(home||inSide))add(module);
    }
  }
  function markPrompts(scope,rootsInto=null,boxesInto=null){
    if(!scope)return;
    const prompts=scope.matches?.('[data-testid="inlinePrompt"]')?[scope]:scope.querySelectorAll('[data-testid="inlinePrompt"]');
    for(const prompt of prompts){
      const box=prompt.parentElement;
      if(box){
        if(boxesInto)boxesInto.add(box);else{promptBoxes.add(box);mark(box,'prompt-box');}
        if(rootsInto)rootsInto.add(box);else{promptRoots.add(box);mark(box,'prompt-root');}
      }
      const cell=prompt.closest('[data-testid="cellInnerDiv"]');
      for(let p=box?.parentElement;p&&p!==cell&&p!==markedPrimary&&p!==document.body;p=p.parentElement){
        if(rootsInto)rootsInto.add(p);else{promptRoots.add(p);mark(p,'prompt-root');}
      }
    }
  }
  const GROK_ICON_SEL='[data-icon*="grok" i],use[href*="grok" i],use[*|href*="grok" i],path[d^="M12.745 20.54"]';
  const GROK_CTRL_SEL='[data-testid="GrokButton"],[data-testid="grokButton"],[data-testid="grokImgGen"],[data-engagement-action*="grok" i],:is(button,[role="button"])[aria-label="Explain this post"],:is(button,[role="button"])[aria-label="解釋這則貼文"],:is(button,[role="button"])[aria-label="解释这条帖子"],:is(button,[role="button"])[aria-label="このポストを説明"],:is(button,[role="button"])[aria-label="이 게시물 설명"]';
  const GROK_ARIA_QUERY=':is(button,[role="button"])[aria-label*="grok" i]';
  const GROK_NON_ACTION_ARIA=/(?:^|\s)@[\w-]*grok|^(?:(?:follow|following|unfollow|subscribe|subscribed|unsubscribe|notify|notifications|mute|unmute|block|unblock|more actions|profile)\b|跟隨|追蹤|取消跟隨|取消追蹤|訂閱|通知|靜音|封鎖|关注|取消关注|订阅|静音|屏蔽|フォロー|팔로우)/i;
  const GROK_LINKS='a[href^="/i/grok"],a[href^="/i/ai"],a[href^="https://x.com/i/grok"],a[href^="https://x.com/i/ai"],a[href^="https://twitter.com/i/grok"],a[href^="https://twitter.com/i/ai"]';
  const GROK_CELL_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},${GROK_ARIA_QUERY},${GROK_LINKS}`;
  const GROK_DOC_QUERY=`${GROK_ICON_SEL},${GROK_CTRL_SEL},${GROK_ARIA_QUERY},:is(article,[data-testid="tweet"]) :is(${GROK_LINKS})`;
  function isGrokLink(node){return node?.tagName==='A'&&['/i/grok','/i/ai'].includes(xPath(node));}
  function isGrokAriaControl(node){
    if(!node?.matches?.(GROK_ARIA_QUERY))return false;
    const tid=node.getAttribute('data-testid')||'';
    if(/-(?:follow|unfollow)$/i.test(tid))return false;
    const label=(node.getAttribute('aria-label')||'').trim();
    return /\bgrok\b/i.test(label)&&!GROK_NON_ACTION_ARIA.test(label);
  }
  function isGrokElement(node){
    if(!node)return false;
    if(node.matches?.(GROK_ICON_SEL)||node.querySelector?.(GROK_ICON_SEL))return true;
    if(node.matches?.(GROK_CTRL_SEL)||node.querySelector?.(GROK_CTRL_SEL))return true;
    if(isGrokAriaControl(node)||[...(node.querySelectorAll?.(GROK_ARIA_QUERY)||[])].some(isGrokAriaControl))return true;
    if(isGrokLink(node)||[...(node.querySelectorAll?.(GROK_LINKS)||[])].some(isGrokLink))return true;
    return false;
  }
  function grokTarget(control){
    const article=control.closest('article');
    const bar=article&&findPostActionBar(article);
    if(bar&&bar.contains(control)){
      let slot=control;
      while(slot.parentElement&&slot.parentElement!==bar&&!slot.parentElement.hasAttribute('data-xm-actions-tail'))slot=slot.parentElement;
      if(slot.parentElement&&slot.querySelectorAll('button,[role="button"],a').length===1)return slot;
    }
    return control;
  }
  function isPostActionGrok(control){
    const article=control?.closest?.('article');
    const bar=article&&findPostActionBar(article);
    return !!(bar&&bar.contains(control));
  }
  function markGrok(scope,nav,into=null,actionInto=null,dockInto=null){
    const hidePostGrok=Array.isArray(settings.postActionHidden)&&settings.postActionHidden.includes('grok');
    if(!settings.enabled||(!settings.hideGrok&&!hidePostGrok))return;
    const record=control=>{
      if(control.closest?.('[data-slot="xds-dock-panel"]'))return;
      if(isPostActionGrok(control)){
        if(!hidePostGrok)return;
        const node=grokTarget(control);
        if(actionInto){actionInto.add(node);}
        else{grokActions.add(node);mark(node,'grok-action');}
        return;
      }
      if(!settings.hideGrok)return;
      const node=grokTarget(control);
      const dock=node.closest?.('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]');
      if(dock){
        if(dockInto)dockInto.add(dock);
        else{grokDocks.add(dock);mark(dock,'grok-dock');}
        return;
      }
      if(into){markControl(node,'grok',into);}
      else{groks.add(node);mark(node,'grok');}
    };
    for(const node of scope.querySelectorAll(scope===document?GROK_DOC_QUERY:GROK_CELL_QUERY)){
      if(node.tagName==='A'){if(isGrokLink(node)&&!nav?.contains(node))record(node);continue;}
      if(node.matches(GROK_CTRL_SEL)){if(!nav?.contains(node))record(node);continue;}
      if(node.matches(GROK_ARIA_QUERY)){if(isGrokAriaControl(node)&&!nav?.contains(node))record(node);continue;}
      const control=node.closest('button,a,[role="button"]');if(control&&!nav?.contains(control))record(control);
    }
  }
  let pendingCells=new Set(),cellQueued=false;
  // New timeline cells only need their own markers; run in a microtask before the browser paints the newly committed rows.
  function queueCells(cells){
    for(const cell of cells)pendingCells.add(cell);
    if(cellQueued||!pendingCells.size)return;
    cellQueued=true;
    queueMicrotask(()=>{
      cellQueued=false;const batch=[...pendingCells];pendingCells.clear();
      if(location.pathname!==lastRoute){refresh();return;}
      guard('cells:flush',()=>refreshCells(batch));
    });
  }
  function refreshCells(cells){
    const primary=markedPrimary?.isConnected?markedPrimary:document.querySelector('[data-xm-primary]');
    cells=primary?cells.filter(cell=>cell.isConnected&&primary.contains(cell)):[];
    if(!cells.length)return;
    const route=location.pathname,home=root.dataset.xmHome==='true',peoplePage=isPeoplePage(route);
    const sidebar=markedSidebar?.isConnected?markedSidebar:document.querySelector('[data-xm-sidebar]');
    const nav=markedNav?.isConnected?markedNav:document.querySelector('[data-xm-nav]');
    // Read every computed style first and write the markers afterwards, as the full pass does.
    const found=new Set(),posts=[];
    guard('cells:surfaces',()=>{for(const cell of cells)collectSurfaces(cell,found);});
    guard('cells:posts',()=>{
      for(const cell of cells){
        if(cell.hasAttribute('data-xm-post')&&!cell.querySelector('article')){unmark(cell,'post');unmark(cell,'ad');postRows.delete(cell);adRows.delete(cell);}
        for(const article of cell.querySelectorAll('article'))posts.push(postRow(article,primary));
      }
    });
    guard('cells:filters',()=>filterTimeline(primary,cells));
    for(const element of found){surfaces.add(element);mark(element,'surface');}
    for(const [row,divider,ad] of posts){
      postRows.add(row);mark(row,'post');if(divider){dividers.add(divider);mark(divider,'post-divider');}
      if(ad){adRows.add(row);mark(row,'ad');}else{adRows.delete(row);unmark(row,'ad');}
    }
    for(const cell of cells){
      guard('cells:prompts',()=>markPrompts(cell));
      guard('cells:suggestions',()=>markSuggestions(cell,{home,peoplePage,primary,sidebar}));
      guard('cells:grok',()=>{
        const next=new Set(),nextActions=new Set();
        markGrok(cell,nav,next,nextActions);
        for(const el of cell.querySelectorAll('[data-xm-grok]'))if(!next.has(el)){unmark(el,'grok');groks.delete(el);}
        for(const el of next){groks.add(el);mark(el,'grok');}
        for(const el of cell.querySelectorAll('[data-xm-grok-action]'))if(!nextActions.has(el)){unmark(el,'grok-action');grokActions.delete(el);}
        for(const el of nextActions){grokActions.add(el);mark(el,'grok-action');}
      });
      guard('cells:reading',()=>scanReading(cell));
      guard('cells:videos',()=>scanVideos(cell));
      guard('cells:postTimes',()=>scanPostTimes(cell));
      guard('cells:mediaGrid',()=>scanMediaGrid(cell));
      guard('cells:downloads',()=>mediaDownloader?.update(cell));
      guard('cells:screenshot',()=>postScreenshot?.update(cell));
      guard('cells:expDeferMedia',()=>updateExperimentalMedia(cell));
    }
  }
  // Home, Following sort, search and reply order. Remembered choices last for this document only.
  // A trusted pointerdown, click or Enter/Space is the user's choice; clicks this script fires are not.
  // A missing control is left alone, and a switch that does not take is not retried in a loop.
  let preferClick=false;
  const prefer={home:null,sort:null,search:new Map(),reply:new Map()};
  const replyDone=new Set();
  let sortPhase=null,sortDeadline=0,sortVerified=null,replyPhase=null,replyDeadline=0,autoSortTimer=0;
  const preferTries={home:{key:'',n:0,until:0},search:{key:'',n:0,until:0}};
  let sortOpens=[];
  const onHome=()=>location.pathname==='/home'||location.pathname==='/';
  const primaryColumn=()=>findPrimaryAnchor(document,false);
  function currentAccountId(){
    try{
      const m=(document.cookie||'').match(/(?:^|;\s*)twid=([^;]+)/);
      if(!m)return '';
      const raw=decodeURIComponent(m[1]).match(/^u=(\d+)$/);
      return raw?raw[1]:'';
    }catch{return '';}
  }
  function xdsFollowingAlreadyRecent(tab){
    if(!tab?.hasAttribute?.('data-pinned-timeline'))return false;
    const uid=currentAccountId();
    if(!uid)return false;
    try{
      return localStorage.getItem(`home.followingSortInUse.${uid}`)==='recent'&&localStorage.getItem(`home.followingSort.${uid}`)==='recent';
    }catch{return false;}
  }
  function setAutoSort(on){
    if(autoSortTimer){clearTimeout(autoSortTimer);autoSortTimer=0;}
    if(on){
      root.dataset.xmAutoSort='true';
      autoSortTimer=setTimeout(()=>{autoSortTimer=0;if(!sortPhase&&!replyPhase)delete root.dataset.xmAutoSort;},1800);
    }else delete root.dataset.xmAutoSort;
  }
  function syncAutoSortState(){
    if(root.dataset.xmAutoSort!=='true')return;
    if(sortPhase||replyPhase)return;
    const busy=openMenus().length>0||followingTab()?.getAttribute('aria-expanded')==='true'||replySortButton()?.getAttribute('aria-expanded')==='true';
    if(!busy){setAutoSort(false);return;}
    if(autoSortTimer)clearTimeout(autoSortTimer);
    autoSortTimer=setTimeout(()=>{autoSortTimer=0;if(!sortPhase&&!replyPhase)delete root.dataset.xmAutoSort;},400);
  }
  function controlText(el){
    if(!el)return '';
    const span=[...el.querySelectorAll('span')].find(node=>!node.closest('svg')&&node.textContent.trim()&&!node.querySelector('span'));
    return (span?.textContent||el.textContent||el.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim();
  }
  const isRecent=text=>/^(recent|most recent|latest|最新|最近|新しい順|最新順)$/i.test(text);
  const isPopular=text=>/^(popular|熱門|最熱門|热门|最热门|人気|人氣)$/i.test(text);
  const isRelevant=text=>/^(relevant|most relevant|相關|最相關|相关|最相关|関連|関連性が高い)$/i.test(text);
  const isLikes=text=>/^(likes|喜歡|喜欢|いいね|喜歡的內容)$/i.test(text);
  const isSortByTitle=text=>/^(sort by|排序方式|排序|並べ替え|並び替え)$/i.test(text);
  const isSortRepliesTitle=text=>/^(sort replies|將回覆排序|對回覆排序|对回复排序|返信を並べ替え|返信の並べ替え)$/i.test(text);
  function homeTabKind(tab){
    const pin=(tab.getAttribute('data-pinned-timeline')||'').toLowerCase();
    if(pin==='following')return 'following';
    if(pin==='for-you'||pin==='foryou'||pin==='for_you')return 'foryou';
    const href=tab.getAttribute('href')||'';
    if(/\/home\/following\/?$/.test(href))return 'following';
    if(/\/home\/for-you\/?$/.test(href))return 'foryou';
    const text=controlText(tab);
    if(/^(following|正在跟隨|跟隨中|关注|正在关注|フォロー中|フォロー)$/i.test(text))return 'following';
    if(/^(for you|為你推薦|为你推荐|推薦|推荐|おすすめ)$/i.test(text))return 'foryou';
    return '';
  }
  function homeTablist(){
    if(!onHome())return null;
    const primary=primaryColumn();
    if(!primary)return null;
    return [...primary.querySelectorAll('[role="tablist"]')].find(list=>[...list.querySelectorAll('[role="tab"]')].some(homeTabKind))||null;
  }
  function followingTab(){
    const list=homeTablist();
    return list?[...list.querySelectorAll('[role="tab"]')].find(tab=>homeTabKind(tab)==='following')||null:null;
  }
  function searchTabKind(tab){
    const href=tab.getAttribute('href')||'';
    if(href){
      try{
        const url=new URL(href,location.origin);
        if(!url.pathname.startsWith('/search'))return '';
        const filter=url.searchParams.get('f');
        if(filter==='live')return 'latest';
        if(filter===null||filter===''||filter==='top')return 'top';
        return '';
      }catch{return '';}
    }
    if(location.pathname!=='/search')return '';
    const text=controlText(tab);
    if(/^(latest|最新|最新帖子|最新のポスト|最新ポスト)$/i.test(text))return 'latest';
    if(/^(top|熱門|热门|トップ|話題)$/i.test(text))return 'top';
    return '';
  }
  // Legacy X sort menus use plain menuitems (Popular, Recent); the new XDS menus use menuitemradio (Recent, Popular) with aria-checked.
  const SORT_ITEM='[role="menuitem"],[role="menuitemradio"]';
  const sortItems=menu=>[...menu.querySelectorAll(SORT_ITEM)];
  const legacyOrder=items=>items.length>0&&items.every(item=>item.getAttribute('role')==='menuitem');
  function menuTitle(menu){
    const span=[...menu.querySelectorAll('span')].find(node=>!node.closest(SORT_ITEM)&&node.textContent.trim());
    return (span?.textContent||'').replace(/\s+/g,' ').trim();
  }
  function menuKind(menu){
    if(!menu)return '';
    const title=menuTitle(menu);
    if(isSortByTitle(title))return 'following';
    if(isSortRepliesTitle(title))return 'reply';
    const labels=sortItems(menu).map(controlText);
    const recent=labels.some(isRecent),popular=labels.some(isPopular),relevant=labels.some(isRelevant),likes=labels.some(isLikes);
    if(recent&&popular&&!relevant&&!likes)return 'following';
    if(recent&&(relevant||likes))return 'reply';
    return '';
  }
  function openMenus(){
    return [...document.querySelectorAll(SHARE_MENU)].filter(menu=>menu.querySelector(SORT_ITEM)&&menu.getClientRects().length);
  }
  function itemChecked(item){
    if(!item)return false;
    if(item.hasAttribute('aria-checked'))return item.getAttribute('aria-checked')==='true';
    return !!item.lastElementChild?.querySelector('svg');
  }
  function menuChoice(menu,kind,family){
    const items=sortItems(menu);
    const test=kind==='recent'?isRecent:isPopular;
    const found=items.find(item=>test(controlText(item)));
    if(found)return found;
    if(menuKind(menu)!==family||!legacyOrder(items))return null;
    if(family==='following'&&items.length>=2)return kind==='recent'?items[1]:items[0];
    if(family==='reply'&&kind==='recent'&&items.length>=2)return items[1];
    return null;
  }
  function replySortButton(){
    const primary=primaryColumn();
    if(!primary)return null;
    return [...primary.querySelectorAll('button[aria-haspopup="menu"],[role="button"][aria-haspopup="menu"]')].find(btn=>{
      if(btn.getAttribute('data-testid')==='caret'||btn.closest('[data-testid="caret"],[data-testid="retweet"],[role="menu"]'))return false;
      const text=controlText(btn);
      return isRecent(text)||isRelevant(text)||isLikes(text);
    })||null;
  }
  function activate(el){
    if(!el?.isConnected)return false;
    preferClick=true;
    try{el.click();return true;}catch{return false;}finally{preferClick=false;}
  }
  function attempt(slot,key){
    const row=preferTries[slot],now=performance.now();
    if(row.key!==key){row.key=key;row.n=0;}
    if(row.until>now||row.n>=2)return false;
    row.n++;row.until=now+1000;return true;
  }
  function settle(slot){const row=preferTries[slot];row.key='';row.n=0;row.until=0;}
  function closeExpanded(el){if(el?.getAttribute('aria-expanded')==='true')activate(el);}
  function abortSort(){if(!sortPhase){syncAutoSortState();return;}closeExpanded(followingTab());sortPhase=null;syncAutoSortState();}
  function abortReply(){if(!replyPhase){syncAutoSortState();return;}closeExpanded(replySortButton());replyPhase=null;syncAutoSortState();}
  function intentMenuKind(menu){
    const kind=menuKind(menu);
    if(kind)return kind;
    if(replySortButton()?.getAttribute('aria-expanded')==='true')return 'reply';
    if(followingTab()?.getAttribute('aria-expanded')==='true')return 'following';
    return '';
  }
  function preferIntent(event){
    if(!event.isTrusted||preferClick)return;
    if(event.type==='pointerdown'&&event.button!==0)return;
    if(event.type==='keydown'&&event.key!=='Enter'&&event.key!==' '&&event.key!=='Spacebar')return;
    if(root.dataset.xmAutoSort==='true'){sortPhase=null;replyPhase=null;setAutoSort(false);}
    const node=event.target instanceof Element?event.target:event.target?.parentElement;
    if(!node)return;
    const item=node.closest(SORT_ITEM);
    if(item){
      const menu=item.closest(SHARE_MENU);
      const kind=intentMenuKind(menu);
      const label=controlText(item);
      if(kind==='following'){
        const items=sortItems(menu);
        const index=legacyOrder(items)?items.indexOf(item):-1;
        const choice=isRecent(label)?'recent':isPopular(label)?'popular':index===0?'popular':index===1?'recent':'';
        if(choice){prefer.sort=choice;sortVerified=choice==='recent'?homeTablist():null;sortPhase=null;}
      }else if(kind==='reply'){
        const id=location.pathname.match(/\/status\/(\d+)/)?.[1];
        if(id){
          const items=sortItems(menu);
          const recent=isRecent(label)||(!isRelevant(label)&&!isLikes(label)&&legacyOrder(items)&&items.indexOf(item)===1);
          prefer.reply.set(id,recent?'recent':'other');replyDone.add(id);replyPhase=null;
        }
      }
      return;
    }
    const tab=node.closest('[role="tab"]')||node.closest('[role="tablist"] a[href*="/search"]');
    if(!tab)return;
    const list=homeTablist();
    if(list?.contains(tab)){
      prefer.home=homeTabKind(tab)||'other';
      if(prefer.home==='following')settle('home');
      return;
    }
    const search=searchTabKind(tab);
    const href=tab.getAttribute('href')||'';
    if(!search||(location.pathname!=='/search'&&!href.includes('/search')))return;
    let query=new URL(location.href).searchParams.get('q')??'';
    if(href){try{const url=new URL(href,location.origin);if(url.pathname.startsWith('/search')&&url.searchParams.has('q'))query=url.searchParams.get('q')??query;}catch{}}
    prefer.search.set(query,search);
    if(search==='latest')settle('search');
  }
  for(const type of ['pointerdown','click','keydown'])document.addEventListener(type,event=>guard('preferIntent',()=>preferIntent(event)),true);
  function enforceHome(){
    if(!settings.enabled||!settings.defaultFollowing){settle('home');return false;}
    if(!onHome()){settle('home');return false;}
    const list=homeTablist();
    const selected=list?.querySelector('[role="tab"][aria-selected="true"]');
    const kind=selected?homeTabKind(selected)||'other':'';
    // Re-arm only after Following has stuck past the cooldown, so a revert on the next frame cannot loop.
    if(kind==='following'){const row=preferTries.home;if(row.n&&performance.now()>row.until)settle('home');return false;}
    if(kind!=='foryou'||prefer.home==='foryou')return false;
    const tab=followingTab();
    if(!tab||tab.getAttribute('aria-selected')==='true'||!attempt('home','foryou'))return false;
    return activate(tab);
  }
  function finishSort(tab,list){
    if(prefer.sort==='popular'){abortSort();return;}
    const menu=openMenus().find(candidate=>menuKind(candidate)==='following')||(tab.getAttribute('aria-expanded')==='true'&&openMenus().length===1?openMenus()[0]:null);
    if(!menu){
      if(sortPhase==='pick')sortVerified=list;
      if(sortPhase==='pick'||performance.now()>sortDeadline){sortPhase=null;syncAutoSortState();}
      return;
    }
    const recent=menuChoice(menu,'recent','following');
    if(!recent){closeExpanded(tab);sortPhase=null;syncAutoSortState();return;}
    if(itemChecked(recent)){closeExpanded(tab);sortVerified=list;sortPhase=null;syncAutoSortState();return;}
    if(sortPhase==='pick'){if(performance.now()>sortDeadline){closeExpanded(tab);sortPhase=null;syncAutoSortState();}return;}
    if(!activate(recent)){sortPhase=null;syncAutoSortState();return;}
    sortPhase='pick';sortDeadline=performance.now()+1500;
  }
  function enforceSort(){
    if(!settings.enabled||!settings.followingRecent){abortSort();return;}
    const tab=followingTab(),list=tab?.closest('[role="tablist"]');
    if(!onHome()||!tab||!list||tab.getAttribute('aria-selected')!=='true'||!tab.hasAttribute('aria-haspopup')){if(sortPhase)abortSort();else syncAutoSortState();return;}
    if(prefer.sort==='popular'){abortSort();return;}
    if(sortPhase){finishSort(tab,list);return;}
    if(sortVerified===list||tab.getAttribute('aria-expanded')==='true'||openMenus().length)return;
    if(xdsFollowingAlreadyRecent(tab)){sortVerified=list;return;}
    const now=performance.now();
    sortOpens=sortOpens.filter(time=>now-time<10000);
    if(sortOpens.length>=3)return;
    sortOpens.push(now);
    setAutoSort(true);
    if(!activate(tab)){syncAutoSortState();return;}
    sortPhase='open';sortDeadline=now+1500;
  }
  function enforceSearch(){
    if(!settings.enabled||!settings.searchLatest){settle('search');return;}
    if(location.pathname!=='/search'){settle('search');return;}
    const params=new URL(location.href).searchParams,query=params.get('q')??'',filter=params.get('f');
    // A typed search arrives as f=top. That is X's default, same as a missing filter, until the user picks Top.
    if(filter&&filter!=='top'){
      const row=preferTries.search;
      if(row.key===query&&row.n&&performance.now()>row.until)settle('search');
      return;
    }
    if(prefer.search.get(query)==='top')return;
    const primary=primaryColumn();
    const tab=[...primary?.querySelectorAll('[role="tablist"] [role="tab"],[role="tablist"] a[href*="/search"]')||[]].find(item=>searchTabKind(item)==='latest');
    if(!tab||tab.getAttribute('aria-selected')==='true'||!attempt('search',query))return;
    activate(tab);
  }
  function enforceReplies(){
    if(!settings.enabled||!settings.repliesLatest){abortReply();return;}
    const id=location.pathname.match(/\/status\/(\d+)/)?.[1]||'';
    if(!id){abortReply();return;}
    if(prefer.reply.get(id)==='other'||replyDone.has(id)){abortReply();return;}
    const btn=replySortButton();
    if(!btn){if(replyPhase&&performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);syncAutoSortState();}return;}
    if(isRecent(controlText(btn))){replyDone.add(id);abortReply();return;}
    if(replyPhase){
      const menu=openMenus().find(candidate=>menuKind(candidate)==='reply')||(btn.getAttribute('aria-expanded')==='true'&&openMenus().length===1?openMenus()[0]:null);
      if(!menu){if(performance.now()>replyDeadline){replyPhase=null;replyDone.add(id);syncAutoSortState();}return;}
      const recent=menuChoice(menu,'recent','reply');
      if(recent&&!itemChecked(recent))activate(recent);
      else closeExpanded(btn);
      replyDone.add(id);replyPhase=null;syncAutoSortState();return;
    }
    if(openMenus().length)return;
    setAutoSort(true);
    if(!activate(btn)){syncAutoSortState();return;}
    replyPhase='open';replyDeadline=performance.now()+1500;
  }
  function stepAutoSort(){
    if(sortPhase)enforceSort();
    if(replyPhase)enforceReplies();
    syncAutoSortState();
  }
  function enforceTabPreferences(){
    if(!settings.enabled||!(settings.defaultFollowing||settings.followingRecent||settings.searchLatest||settings.repliesLatest)){abortSort();abortReply();return;}
    if(!enforceHome())enforceSort();
    enforceSearch();
    enforceReplies();
  }
  const isPeoplePage=route=>/\/(followers|following|verified_followers)(\/|$)/.test(route)||route==='/search'||route.startsWith('/i/connect_people');
  function isNativeSticky(element){
    const key=`${element.getAttribute('class')||''}|${element.style.position}`;
    const cached=stickyCache.get(element);
    if(cached&&cached.key===key)return cached.sticky;
    // If sticky-header=false forced position:relative via [data-xm-header], unmark briefly to read X's own position.
    const hadHeader=element.hasAttribute('data-xm-header')&&settings.enabled&&!settings.stickyHeader;
    if(hadHeader)unmark(element,'header');
    const sticky=getComputedStyle(element).position==='sticky';
    if(hadHeader)mark(element,'header');
    stickyCache.set(element,{key,sticky});
    return sticky;
  }
  const origFavicons=new WeakMap();
  const TWITTER_FAVICON_URL=`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#1d9bf0" d="${(typeof BRAND_LOGO_PATHS!=='undefined'&&BRAND_LOGO_PATHS.twitter)||'M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995c-.376 0-.747-.022-1.112-.065a13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41z'}"/></svg>`)}`;
  const TWITTER_FAVICON_PIP_URL=`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#1d9bf0" d="${(typeof BRAND_LOGO_PATHS!=='undefined'&&BRAND_LOGO_PATHS.twitter)||'M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995c-.376 0-.747-.022-1.112-.065a13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41z'}"/><circle cx="19.5" cy="4.5" r="3.6" fill="#1d9bf0" stroke="#fff" stroke-width="1.4"/></svg>`)}`;
  function syncTwitterFavicon(){
    const links=document.querySelectorAll('link[rel="shortcut icon"],link[rel="icon"]');
    const active=!!(settings.enabled&&settings.restoreTwitterLogo);
    for(const link of links){
      const cur=link.getAttribute('href')||'';
      const isOurs=cur===TWITTER_FAVICON_URL||cur===TWITTER_FAVICON_PIP_URL;
      if(!isOurs&&cur)origFavicons.set(link,cur);
      if(active){
        const nativeHref=origFavicons.get(link)||cur;
        const pip=/pip/i.test(nativeHref)&&!settings.hideUnread;
        const desired=pip?TWITTER_FAVICON_PIP_URL:TWITTER_FAVICON_URL;
        if(cur!==desired)link.setAttribute('href',desired);
      }else if(isOurs&&origFavicons.has(link)){
        link.setAttribute('href',origFavicons.get(link));
      }
    }
  }
  function syncDocumentTitle(){
    if(settings.enabled&&settings.hideTitleCount){
      if(document.title!==cleanTitle){originalTitle=document.title;cleanTitle=document.title.replace(/^\(\d+\+?\)\s*/,'');}
      if(cleanTitle!==document.title)document.title=cleanTitle;
    }else if(originalTitle){if(document.title===cleanTitle)document.title=originalTitle;originalTitle='';cleanTitle='';}
    syncTwitterFavicon();
  }
  function isConstrainedColumnWrap(element){
    const key=`${element.getAttribute('class')||''}|${element.style.maxWidth}`;
    const cached=columnWrapCache.get(element);
    if(cached&&cached.key===key)return cached.constrained;
    const hadWrap=element.hasAttribute('data-xm-column-wrap');
    if(hadWrap)unmark(element,'column-wrap');
    const maxW=parseFloat(getComputedStyle(element).maxWidth);
    const constrained=Number.isFinite(maxW)&&maxW>0&&maxW<=700;
    if(hadWrap&&constrained)mark(element,'column-wrap');
    columnWrapCache.set(element,{key,constrained});
    return constrained;
  }
  function clearNativePreviewFit(){
    delete root.dataset.xmNativeFit;
    root.style.removeProperty('--xm-native-preview-side');
  }
  function syncNativePreviewFit(primary,nav,sidebar){
    const info=editorInsets();
    if(settings.enabled||!info.push||!primary||!sidebar||getComputedStyle(sidebar).display==='none'){
      clearNativePreviewFit();return;
    }
    const available=previewViewportWidth(),legacy=primary.tagName!=='MAIN';
    let navW=0;
    if(legacy){
      const header=markedOldHeader||document.querySelector('header[role="banner"]');
      const rail=header&&([...header.children].find(c=>c.contains(nav))||header.firstElementChild);
      navW=rail?.getBoundingClientRect().width||0;
    }else{
      const navBox=primary.parentElement?.parentElement?.firstElementChild;
      navW=navBox?.hasAttribute('data-app-frame-nav')?navBox.getBoundingClientRect().width:nav?.getBoundingClientRect().width||0;
    }
    const needed=legacy?navW+1110:navW+980;
    if(available>=needed){clearNativePreviewFit();return;}
    root.dataset.xmNativeFit='true';
    if(legacy){
      const mainRoom=Math.max(0,available-navW);
      const sideW=Math.floor(Math.max(Math.min(240,mainRoom*.42),Math.min(350,mainRoom-620)));
      const value=`${sideW}px`;
      if(root.style.getPropertyValue('--xm-native-preview-side')!==value)root.style.setProperty('--xm-native-preview-side',value);
    }else root.style.removeProperty('--xm-native-preview-side');
  }
  function clearLayoutMarkers(){
    clearNativePreviewFit();
    stopNavAnimation();
    removeNavDualHosts(markedNavPanel||activeNavPanel);
    if(!navSnapRail)clearNavInstant();
    clearNavExpansion();
    root.style.removeProperty('--xm-native-side-limit');
    observeNativeNav(null);
    markedPrimary=setSingleMark(markedPrimary,null,'primary');
    markedSidebar=setSingleMark(markedSidebar,null,'sidebar');
    markedSidebarSurface=setSingleMark(markedSidebarSurface,null,'sidebar-surface');
    markedNavPanel=setSingleMark(markedNavPanel,null,'nav-panel');
    markedTabbar=setSingleMark(markedTabbar,null,'tabbar');
    paths=syncMarks(paths,new Set(),'path');
    surfaces=syncMarks(surfaces,new Set(),'surface');
    headers=syncMarks(headers,new Set(),'header');
    homeTabs=syncMarks(homeTabs,new Set(),'home-tabs');
    composers=syncMarks(composers,new Set(),'composer');
    composerToolbars=syncMarks(composerToolbars,new Set(),'composer-toolbar');
    dividers=syncMarks(dividers,new Set(),'post-divider');
    postRows=syncMarks(postRows,new Set(),'post');
    adRows=syncMarks(adRows,new Set(),'ad');
    feeds=syncMarks(feeds,new Set(),'feed');
    columnWraps=syncMarks(columnWraps,new Set(),'column-wrap');
    navStacks=syncMarks(navStacks,new Set(),'nav-stack');
    searchHosts=syncMarks(searchHosts,new Set(),'search-host');
    searchPaths=syncMarks(searchPaths,new Set(),'search-path');
    searchLists=syncMarks(searchLists,new Set(),'search-list');
    searchSpacers=syncMarks(searchSpacers,new Set(),'search-spacer');
    searchBoxes=syncMarks(searchBoxes,new Set(),'search-box');
    searchAncestors=syncMarks(searchAncestors,new Set(),'search-ancestor');
    for(const old of document.querySelectorAll('[data-xm-layout],[data-xm-shell],[data-xm-old-shell],[data-xm-old-header],[data-xm-old-columns],[data-xm-nav-rail],[data-xm-rail-open],[data-xm-panel-open],[data-xm-panel-anim],[data-xm-panel-anchor],[data-xm-nav-dual],[data-xm-nav-dual-ready],[data-xm-edge-nav],[data-xm-edge-sidebar]')){
      for(const name of ['layout','shell','old-shell','old-header','old-columns','nav-rail','rail-open','panel-open','panel-anim','panel-anchor','nav-dual','nav-dual-ready','edge-nav','edge-sidebar'])unmark(old,name);
      old.style?.removeProperty?.('--xm-edge-x');
    }
    hasEdgeAlign=false;
    if(root.getAttribute('data-xm-floating-search')!=='false')root.setAttribute('data-xm-floating-search','false');
    if(preStyle.isConnected)preStyle.remove();
    guard('liquid',()=>liquid?.update(null));
    guard('sidebarLiquids',()=>{for(const effect of sidebarLiquids)effect.controller.update(null);});
  }
  function refresh() {
    if(!booted)return;
    lastFullRefresh=performance.now();
    if(wallpaper.parentElement!==document.body)document.body.prepend(wallpaper);
    for(const sheet of [style,customStyle])if(!sheet.isConnected&&document.head)document.head.append(sheet);
    guard('theme',()=>updateTheme());
    const route=location.pathname;
    const rawHome=route==='/home'||route==='/';
    const isSettingsRoute=/^\/settings(\/|$)/.test(route);
    if(!isSettingsRoute)lastHomeRoute=rawHome;
    const hasTimelineBehind=!!(document.querySelector('main article:not([role="dialog"] *)')||document.querySelector('[data-testid="primaryColumn"] article:not([role="dialog"] *)'));
    const settingsModal=isSettingsRoute&&hasTimelineBehind;
    const home=rawHome||(settingsModal&&lastHomeRoute);
    if(root.dataset.xmHome!==String(home))root.dataset.xmHome=String(home);
    const utility=/^\/(settings|messages|i\/chat)(\/|$)/.test(route);
    const excluded=(utility&&!settingsModal)||/^\/i\/(grok|calls)(\/|$)/.test(route);
    guard('utilityGlass',()=>updateUtilityGlass(utility&&!settingsModal));
    const nav=guard('nav:find',()=>findNavAnchor(document,launcherHost),null);
    markedNav=setSingleMark(markedNav,nav,'nav');
    const navVisible=!!(nav&&nav.getClientRects().length>0);
    // Narrow windows turn the side navigation into a bottom tab bar; the launcher then joins it as one more tab.
    const tabbar=navVisible&&guard('nav:tabbar',()=>getComputedStyle(nav).flexDirection.startsWith('row'),false);
    markedTabbar=setSingleMark(markedTabbar,tabbar?nav:null,'tabbar');
    // The launcher lives in X's More menu (injectMenuLauncher). A tab bar has no More menu, so it keeps its own tab there.
    // While the navigation is missing (page loading, media viewer) nothing floats over X; the Tampermonkey menu still opens settings.
    const moreButton=navVisible&&!tabbar?guard('nav:more',()=>navMoreButton(nav),null):null;
    const placement=!navVisible||moreButton?'menu':tabbar?'tabbar':'nav';
    const parent=placement==='tabbar'||placement==='nav'?nav:document.body;
    if(launcherHost.parentElement!==parent)guard('settings:move',()=>moveSettings(parent,placement));
    else if(launcherHost.dataset.placement!==placement)launcherHost.dataset.placement=placement;
    guard('menuLauncher',()=>injectMenuLauncher());
    guard('navTheme',()=>updateNavTheme(nav));
    guard('bindNavigation',()=>bindNavigation(nav));
    const primary=guard('primary:find',()=>findPrimaryAnchor(document,excluded),null);
    const sidebar=guard('sidebar:find',()=>findSidebarAnchor(document,primary),null);
    const firstArticle=primary?primary.querySelector('article'):null;
    const hasActionBar=!!(firstArticle&&guard('actionBar:check',()=>postActionSlot(firstArticle)?.actions,null));
    const health=evaluateLayoutHealth(healthState,{
      enabled:settings.enabled,excluded,route,
      anchors:{primary:!!primary,nav:!!nav,sidebar:!!sidebar,article:!!firstArticle,'action-bar':hasActionBar}
    });
    if(root.dataset.xmHealth!==health.attribute)root.dataset.xmHealth=health.attribute;
    if(health.failOpen){
      clearLayoutMarkers();
      guard('titleCount',()=>syncDocumentTitle());
      guard('videos',()=>scanVideos());
      guard('postTimes',()=>scanPostTimes(document));
      guard('downloads',()=>mediaDownloader?.update());
      guard('screenshot',()=>postScreenshot?.update());
      guard('expDeferMedia',()=>restoreAllDeferredMedia());
      guard('starPrompt',()=>starPrompt?.update());
      guard('shareMenu',()=>updateShareMenu());
      guard('interfaceGlass',()=>updateInterfaceGlass());
      guard('magneticCursor',()=>magneticCursor?.update());
      lastRoute=route;
      return;
    }
    const narrowPreview=previewViewportWidth()<1024;
    if(root.dataset.xmNarrowPreview!==String(narrowPreview))root.dataset.xmNarrowPreview=String(narrowPreview);
    markedPrimary=setSingleMark(markedPrimary,primary,'primary');
    markedSidebar=setSingleMark(markedSidebar,sidebar,'sidebar');
    const oldLayout=!!primary&&primary.tagName!=='MAIN';
    const xdsGrid=!oldLayout&&primary?.parentElement?.querySelector(':scope > aside')?primary.parentElement:null;
    markedGrid=setSingleMark(markedGrid,xdsGrid,'layout');
    if(xdsGrid)mark(xdsGrid,'layout','new-grid');
    markedShell=setSingleMark(markedShell,xdsGrid?.parentElement||null,'shell');
    markedOldMain=setSingleMark(markedOldMain,oldLayout?primary.closest('main'):null,'layout');
    if(oldLayout&&markedOldMain)mark(markedOldMain,'layout','old-main');
    const oldHeader=markedOldMain?.parentElement?.querySelector(':scope > header[role="banner"]')||null;
    markedOldShell=setSingleMark(markedOldShell,oldHeader?.parentElement||null,'old-shell');
    markedOldHeader=setSingleMark(markedOldHeader,oldHeader,'old-header');
    markedOldColumns=setSingleMark(markedOldColumns,oldHeader?primary.parentElement:null,'old-columns');
    guard('centering',()=>measureCentering(primary,nav));
    guard('nativePreviewFit',()=>syncNativePreviewFit(primary,nav,sidebar));
    const nextPaths=new Set(),nextSurfaces=new Set(),nextDividers=new Set();
    const nextHeaders=new Set(),nextHomeTabs=new Set(),nextComposers=new Set(),nextComposerToolbars=new Set(),nextFeeds=new Set(),nextColumnWraps=new Set(),nextPromptRoots=new Set(),nextPromptBoxes=new Set(),nextPostRows=new Set(),nextAdRows=new Set();
    if(primary){
      guard('prompts',()=>markPrompts(primary,nextPromptRoots,nextPromptBoxes));
      const old=primary.tagName!=='MAIN';
      if(old){
        guard('columnWraps',()=>{
          for(const anchor of [firstArticle,primary.querySelector('[role="tablist"] [role="tab"]')]){
            for(let el=anchor?.parentElement;el&&el!==primary;el=el.parentElement){
              if(isConstrainedColumnWrap(el))nextColumnWraps.add(el);
            }
          }
        });
      }
      let p=primary.parentElement;
      while(p&&p!==document.body){nextPaths.add(p);p=p.parentElement;}
      guard('surfaces',()=>collectSurfaces(primary,nextSurfaces));
      const pageHeader=primary.querySelector('[data-page-header]');
      if(pageHeader)nextHeaders.add(pageHeader);
      const tabs=home?primary.querySelector('[role="tablist"]'):null;
      if(tabs?.parentElement)nextHomeTabs.add(tabs.parentElement);
      let composerContainer=null;
      if(home||/\/status\/\d+\/?$/.test(route)){
        guard('composer',()=>{
          const composer=primary.querySelector(':is([data-testid="tweetTextarea_0"],textarea[aria-multiline="true"]):not(article *,[role="dialog"] *)');
          let container=composer;
          while(container?.parentElement&&container.parentElement!==primary){
            const upper=container.parentElement;
            if(upper.contains(tabs)||upper.matches('[id^="urt:"]')||upper.querySelector('article,[id^="urt:"],[data-testid="cellInnerDiv"]'))break;
            container=upper;
          }
          if(container&&container!==composer&&(home||container.querySelector('[data-testid="tweetButtonInline"]'))){
            composerContainer=container;nextComposers.add(container);nextSurfaces.add(container);
            const tb=container.querySelector('[data-testid="toolBar"]');
            for(let w=tb?.parentElement;w&&w!==container;w=w.parentElement){
              if(w.contains(composer))break;
              nextComposerToolbars.add(w);
            }
          }
        });
      }
      if(home){
        for(const feed of primary.querySelectorAll('[id^="urt:"],section[role="region"]:has([data-testid="cellInnerDiv"])'))nextFeeds.add(feed);
      }
      // Read every computed style first and write the markers afterwards, so the browser lays out once per pass.
      guard('stickyHeaders',()=>{
        const walker=document.createTreeWalker(primary,NodeFilter.SHOW_ELEMENT,{acceptNode:node=>
          node===composerContainer||node.matches('article,.lg-surface,[role=dialog],[role=menu],[data-xm-composer],[data-testid="cellInnerDiv"]')?NodeFilter.FILTER_REJECT:node.tagName==='DIV'?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP});
        const stickyNodes=[],uncachedSticky=[];
        for(let element=walker.nextNode();element;element=walker.nextNode()){
          const key=`${element.getAttribute('class')||''}|${element.style.position}`;
          const cached=stickyCache.get(element);
          if(cached&&cached.key===key){if(cached.sticky)stickyNodes.push(element);}
          else uncachedSticky.push({element,key,hadHeader:element.hasAttribute('data-xm-header')&&settings.enabled&&!settings.stickyHeader});
        }
        if(uncachedSticky.length){
          for(const item of uncachedSticky)if(item.hadHeader)unmark(item.element,'header');
          for(const item of uncachedSticky){
            item.sticky=getComputedStyle(item.element).position==='sticky';
            stickyCache.set(item.element,{key:item.key,sticky:item.sticky});
            if(item.sticky)stickyNodes.push(item.element);
          }
          for(const item of uncachedSticky)if(item.hadHeader)mark(item.element,'header');
        }
        for(const element of stickyNodes){
          const height=element.getBoundingClientRect().height;
          if(height>0&&height<=180)nextHeaders.add(element);
        }
      });
      const posts=guard('posts',()=>[...primary.querySelectorAll('article')].map(article=>postRow(article,primary)),[]);
      guard('filters',()=>filterTimeline(primary));
      for(const [row,divider,ad] of posts){
        nextPostRows.add(row);if(divider)nextDividers.add(divider);
        if(ad)nextAdRows.add(row);
      }
    }
    postRows=syncMarks(postRows,nextPostRows,'post');
    adRows=syncMarks(adRows,nextAdRows,'ad');
    homeTabs=syncMarks(homeTabs,nextHomeTabs,'home-tabs');
    composers=syncMarks(composers,nextComposers,'composer');
    composerToolbars=syncMarks(composerToolbars,nextComposerToolbars,'composer-toolbar');
    promptRoots=syncMarks(promptRoots,nextPromptRoots,'prompt-root');
    promptBoxes=syncMarks(promptBoxes,nextPromptBoxes,'prompt-box');
    const needPreStyle=!markedNav||(home&&(!primary||!nextComposers.size));
    if(needPreStyle){if(!preStyle.isConnected&&document.head)document.head.append(preStyle);}
    else if(preStyle.isConnected)preStyle.remove();
    columnWraps=syncMarks(columnWraps,nextColumnWraps,'column-wrap');
    feeds=syncMarks(feeds,nextFeeds,'feed');
    headers=syncMarks(headers,nextHeaders,'header');
    dividers=syncMarks(dividers,nextDividers,'post-divider');
    paths=syncMarks(paths,nextPaths,'path');
    surfaces=syncMarks(surfaces,nextSurfaces,'surface');
    // When sidebar becomes visible, clear floating-search overrides BEFORE measuring sidebar panels so outer sticky wrappers are never forced static.
    if(!settings.enabled||!settings.hideSidebar){
      if(root.getAttribute('data-xm-floating-search')!=='false')root.setAttribute('data-xm-floating-search','false');
      searchAncestors=syncMarks(searchAncestors,new Set(),'search-ancestor');
      searchBoxes=syncMarks(searchBoxes,new Set(),'search-box');
    }
    guard('sidebarTheme',()=>updateSidebarTheme(sidebar));
    const nextSearchHosts=new Set(),nextSearchPaths=new Set(),nextSearchLists=new Set(),nextSearchSpacers=new Set(),nextSearchBoxes=new Set(),nextSearchAncestors=new Set(),nextSearchFills=new Set(),nextSearchMarks=new Set();
    guard('sidebarSearch',()=>{
      const hasModules=el=>!!el.querySelector(SIDEBAR_MODULES);
      for(const search of sidebar?.querySelectorAll('form[role="search"],[data-testid="SearchBox_Search_Input"]')||[]){
        const form=search.closest('form')||search;
        for(let p=form.querySelector('input')?.parentElement;p&&form.contains(p);p=p.parentElement){
          if(p.hasAttribute('data-xm-search-fill')||parseFloat(getComputedStyle(p).borderRadius)>=8){nextSearchFills.add(p);break;}
        }
        nextSearchMarks.add(form.closest('[class~="bg-primary"]')||form);
        let hostEl=null;
        if(sidebar.tagName!=='ASIDE')for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement){
          if(p===markedSidebarSurface||p.hasAttribute('data-xm-sidebar-surface')||hasModules(p))break;
          if(p.hasAttribute('data-xm-search-host')||['fixed','sticky'].includes(getComputedStyle(p).position)){
            hostEl=p;nextSearchHosts.add(p);
            if(!p.parentElement.hasAttribute('data-xm-sidebar-surface'))nextSearchLists.add(p.parentElement);
            const spacer=p.nextElementSibling;
            if(spacer&&!spacer.childElementCount&&!spacer.textContent.trim())nextSearchSpacers.add(spacer);
            break;
          }
          nextSearchPaths.add(p);
        }
        // The sticky box around the field (and its suggestions) stays on screen when the sidebar is hidden; never include trends/news modules.
        let box=hostEl;
        if(!box)for(let p=form.parentElement;p&&p!==sidebar;p=p.parentElement){
          if(p===markedSidebarSurface||p.hasAttribute('data-xm-sidebar-surface')||hasModules(p))break;
          if(p.hasAttribute('data-xm-search-box')||['fixed','sticky'].includes(getComputedStyle(p).position)){box=p;break;}
        }
        if(!box){
          box=form;
          while(box.parentElement&&box.parentElement!==sidebar&&box.parentElement!==markedSidebarSurface&&!box.parentElement.hasAttribute('data-xm-sidebar-surface')&&!hasModules(box.parentElement))box=box.parentElement;
        }
        nextSearchBoxes.add(box);
        for(let anc=box.parentElement;anc&&anc!==sidebar;anc=anc.parentElement)nextSearchAncestors.add(anc);
      }
    });
    // Measure timelineEdge before writing search markers so layout is not dirtied yet.
    const vw=document.documentElement.clientWidth||innerWidth,{leftInset,rightInset}=editorInsets();
    const bodyCSS=document.body?getComputedStyle(document.body):null;
    const liveLeft=parseFloat(bodyCSS?.paddingLeft)||0,liveRight=parseFloat(bodyCSS?.paddingRight)||0;
    const animatingEditor=root.dataset.xmEditorAnimate==='true'&&(Math.abs(liveLeft-leftInset)>0.5||Math.abs(liveRight-rightInset)>0.5);
    const primaryRect=primary?.getBoundingClientRect();
    const liveSearchRoom=primaryRect?(vw-liveRight)-primaryRect.right-48:0;
    let searchRoom=primaryRect?(vw-rightInset)-primaryRect.right-48:0;
    if(primaryRect&&animatingEditor){
      const dW=(vw-leftInset-rightInset)-(vw-liveLeft-liveRight);
      const legacyUnCentered=primary.tagName!=='MAIN'&&!settings.centerTimeline;
      searchRoom=liveSearchRoom+(legacyUnCentered?dW:dW/2);
    }
    const wasFloatingSearch=root.getAttribute('data-xm-floating-search')==='true';
    const canShowFloating=animatingEditor&&!wasFloatingSearch?liveSearchRoom>=240&&searchRoom>=240:searchRoom>=240;
    const floatingSearch=settings.enabled&&settings.hideSidebar&&!settings.hideSearch&&nextSearchBoxes.size>0&&canShowFloating;
    searchFillSet=syncMarks(searchFillSet,nextSearchFills,'search-fill');
    searchMarkSet=syncMarks(searchMarkSet,nextSearchMarks,'search');
    searchHosts=syncMarks(searchHosts,nextSearchHosts,'search-host');
    searchPaths=syncMarks(searchPaths,nextSearchPaths,'search-path');
    searchLists=syncMarks(searchLists,nextSearchLists,'search-list');
    searchSpacers=syncMarks(searchSpacers,nextSearchSpacers,'search-spacer');
    searchBoxes=syncMarks(searchBoxes,nextSearchBoxes,'search-box');
    searchAncestors=syncMarks(searchAncestors,nextSearchAncestors,'search-ancestor');
    if(root.getAttribute('data-xm-floating-search')!==String(floatingSearch))root.setAttribute('data-xm-floating-search',String(floatingSearch));
    const searchWidth=`${Math.round(Math.min(350,searchRoom))}px`;if(floatingSearch&&root.style.getPropertyValue('--xm-floating-search-width')!==searchWidth)root.style.setProperty('--xm-floating-search-width',searchWidth);
    const nextUpsells=new Set();
    guard('premiumUpsell',()=>{
      if(settings.enabled&&settings.hidePremiumUpsell&&sidebar&&!settings.hideSidebar){
        for(const item of sidebar.querySelectorAll('h2,h3,aside[role="complementary"][aria-label],a[href]')){
          if(!(/premium/i.test(item.getAttribute('aria-label')||item.matches('h2,h3')&&item.textContent||'')||/^\/i\/premium(?:_|\/|$)/.test(xPath(item))))continue;
          const card=sidebarModule(item,sidebar)||item.closest('[data-xm-sidebar-card]');
          if(card&&card!==sidebar)nextUpsells.add(card);
        }
      }
    });
    premiumUpsells=syncMarks(premiumUpsells,nextUpsells,'premium-upsell');
    const peoplePage=isPeoplePage(route);
    const nextSuggestions=new Set();
    guard('suggestions',()=>markSuggestions(document,{home,peoplePage,primary,sidebar},nextSuggestions));
    suggestions=syncMarks(suggestions,nextSuggestions,'suggestion');
    guard('followCounts',()=>{
      if(settings.enabled&&settings.hideFollowCount){
        for(const link of document.querySelectorAll('a[href$="/followers"],a[href$="/verified_followers"],a[href$="/following"]')){
          const count=[...link.querySelectorAll('span,div')].find(e=>/^\s*[\d,.]+\s*[KMB萬万億亿]?\s*$/.test(e.textContent)&&e.children.length===0);mark(count,'follow-count');
        }
      }
    });
    guard('navItems',()=>{
      if(nav){
        for(const link of nav.querySelectorAll('a,button,[role="button"]')){
          if(link.matches('[data-xm-logo],[data-xm-post-button],[data-xm-nav-account],[data-testid="SideNav_AccountSwitcher_Button"],button[aria-label="Account menu"]'))continue;
          const outer=link.parentElement.closest('a,button,[role="button"]');if(outer&&nav.contains(outer))continue;
          const href=xPath(link);
          const known=NAV.find(n=>n[2].some(path=>href===path||href.startsWith(path+'/')));
          const legacyList=link.matches('[data-testid="AppTabBar_Lists_Link"]')||/^\/[^/]+\/lists$/.test(href);
          const key=legacyList?'lists':known?.[0]||(link.matches('[data-testid="AppTabBar_Profile_Link"]')||href&&/^\/[^/]+$/.test(href)?'profile':'more');
          mark(link,'nav-hidden',String(settings.navHidden.includes(key)));
          if(!link.hasAttribute('aria-label')&&link.textContent.trim())link.setAttribute('aria-label',link.textContent.trim());
          const inner=link.querySelector(':scope > span,:scope > div');
          let label=inner&&[...inner.children].find(e=>!e.hasAttribute('data-xm-generated-nav-label')&&e.textContent.trim()&&!e.querySelector('svg'));
          const generated=inner?.querySelector('[data-xm-generated-nav-label]');
          if(label){generated?.remove();unmark(inner,'generated-nav-wrap');}
          else if(inner&&settings.enabled&&settings.floatingSidebars){
            label=generated||document.createElement('span');
            if(!generated){mark(label,'generated-nav-label');inner.append(label);}
            mark(inner,'generated-nav-wrap');
            const text=typeof navLabel==='function'?navLabel(key):(NAV.find(n=>n[0]===key)?.[1]||link.getAttribute('aria-label')||key);
            if(label.textContent!==text)label.textContent=text;
          }
          if(!settings.enabled||!settings.floatingSidebars){generated?.remove();unmark(inner,'generated-nav-wrap');}
          mark(label,'nav-label');
        }
      }
    });
    guard('postButtons',()=>{
      const postButtons=[...document.querySelectorAll('[data-testid="SideNav_NewTweet_Button"],#sidebar-compose-post,[data-compose-fab]')];
      const themeInkKey=themeRGB.join(' ');
      const postButtonData=postButtons.map(button=>{
        const panel=button.closest('[data-xm-nav-panel]');
        const label=panel?[...button.children].find(e=>e.textContent.trim()):null;
        const target=label||button;
        let ink='';
        if(panel){
          const key=themeInkKey+'|'+(target.getAttribute('class')||'')+'|'+target.style.color;
          const cached=postInkCache.get(button);
          if(cached&&cached.key===key)ink=cached.ink;
          else{ink=getComputedStyle(target).color;postInkCache.set(button,{key,ink});}
        }
        return {button,panel,label,ink};
      });
      for(const {button,panel,label,ink} of postButtonData){
        mark(button,'post-button');
        if(!panel)continue;
        const wrap=button.parentElement;
        if(wrap!==panel&&!wrap.matches('[data-xm-nav]')&&!wrap.querySelector('[data-xm-nav],[data-xm-nav-account]'))mark(wrap,'post-host');
        mark(button,'post-icon-only',String(!label));
        if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',button.textContent.trim()||'發文');
        if(button.style.getPropertyValue('--xm-post-ink')!==ink)button.style.setProperty('--xm-post-ink',ink);
      }
    });
    // The newer layout puts the logo inside <nav>, so a /home link that is the X mark counts there too;
    // other X-shaped links in the nav (Premium) stay unmarked.
    guard('logo',()=>{
      const scope=markedNavPanel||nav?.closest('header[role="banner"]')||nav||document.querySelector('header[role="banner"],[data-app-frame-nav]');
      if(!scope)return;
      for(const logo of scope.querySelectorAll(`a:has(${LOGO_ICON}),a[href="/home"][aria-label="X"],header[role="banner"] a[href="/home"]:not([data-testid="AppTabBar_Home_Link"])`))
        if(!nav?.contains(logo)||logo.matches(`a[href="/home"]:not([data-testid="AppTabBar_Home_Link"]):is([aria-label="X"],:has(${LOGO_ICON}))`))mark(logo,'logo');
    });
    const nextGroks=new Set(),nextGrokDocks=new Set(),nextGrokActions=new Set(),nextChatDocks=new Set();
    guard('grok',()=>{
      markGrok(document,nav,nextGroks,nextGrokActions,nextGrokDocks);
      if(settings.enabled&&(settings.hideGrok||settings.hideChatDrawer)){
        for(const dock of document.querySelectorAll('[data-slot="xds-dock-window"],[data-slot="xds-dock-item"]')){
          const launcher=dock.querySelector('[data-slot="xds-dock-launcher"]');if(!launcher)continue;
          const label=launcher.getAttribute('aria-label')||'';
          if(settings.hideGrok&&(launcher.querySelector(GROK_ICON_SEL)||/grok/i.test(label)))nextGrokDocks.add(dock);
          else if(settings.hideChatDrawer&&(launcher.querySelector('[data-icon^="icon-chat"],use[href^="#icon-chat"]')||/chat|messages|聊天|訊息|消息|チャット|メッセージ/i.test(label)))nextChatDocks.add(dock);
        }
        if(settings.hideChatDrawer)for(const control of document.querySelectorAll('button[aria-label="Chat"],button[aria-label="聊天"],button[aria-label="訊息"]'))if(!control.closest('nav,main'))markControl(control,'chat-dock',nextChatDocks);
      }
    });
    groks=syncMarks(groks,nextGroks,'grok');
    grokDocks=syncMarks(grokDocks,nextGrokDocks,'grok-dock');
    grokActions=syncMarks(grokActions,nextGrokActions,'grok-action');
    chatDocks=syncMarks(chatDocks,nextChatDocks,'chat-dock');
    guard('titleCount',()=>syncDocumentTitle());
    if(guard('edgeAlign',()=>alignSidebarEdges(primary,nav),false))guard('navTheme',()=>updateNavTheme(nav));
    guard('liquid',()=>liquid?.update(primary));
    guard('readingTheme',()=>updateReadingTheme(primary));
    guard('videos',()=>scanVideos());
    guard('postTimes',()=>scanPostTimes(document));
    guard('mediaGrid',()=>scanMediaGrid(document));
    guard('postTimeTick',()=>ensurePostTimeTick());
    guard('downloads',()=>mediaDownloader?.update());
    guard('screenshot',()=>postScreenshot?.update());
    guard('expDeferMedia',()=>updateExperimentalMedia(document));
    guard('starPrompt',()=>starPrompt?.update());
    guard('sidebarLiquids',()=>{
      for(const effect of sidebarLiquids){
        const panel=effect.kind==='nav'?markedNavPanel:markedSidebarSurface;
        // With only the floating search left of the sidebar, the search box draws its own glass instead of the panel.
        effect.controller.update(panel?.getClientRects().length&&!(effect.kind==='right'&&root.getAttribute('data-xm-floating-search')==='true')?panel:null);
        mark(panel,'rail-renderer',sidebarStates.get(effect.kind)?.renderer||'off');
      }
    });
    guard('shareMenu',()=>updateShareMenu());
    guard('interfaceGlass',()=>updateInterfaceGlass());
    guard('magneticCursor',()=>magneticCursor?.update());
    guard('tabPreferences',()=>enforceTabPreferences());
    lastRoute=route;
  }

