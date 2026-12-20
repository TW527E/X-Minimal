  function apply() {
    const wasFloatingRail=root.dataset.xmEnabled==='true'&&root.getAttribute('data-xm-floating-sidebars')==='true';
    const nextFloatingRail=settings.enabled&&settings.floatingSidebars;
    if(wasFloatingRail&&!nextFloatingRail&&typeof snapNavInstant==='function')snapNavInstant(true);
    compileKeywords(settings.mutedKeywords);
    root.dataset.xmEnabled=String(settings.enabled);
    root.dataset.xmHome=String(location.pathname==='/home'||location.pathname==='/');
    for(const [key,value] of Object.entries(settings)) if(typeof value==='boolean') root.setAttribute(`data-xm-${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,String(value));
    root.dataset.xmLabels=settings.navLabels;
    launcherHost.dataset.labels=settings.enabled?settings.navLabels:'always';
    root.dataset.xmMode=settings.timelineMode;
    root.dataset.xmSidebarMode=settings.sidebarMode;
    root.dataset.xmPostTime=settings.postTimeMode;
    root.dataset.xmImage=String(!!shownBackground());
    root.style.setProperty('--xm-width',`${settings.width}px`);
    root.style.setProperty('--xm-opacity',settings.opacity/100);
    root.style.setProperty('--xm-blur',`${settings.blur}px`);
    root.style.setProperty('--xm-sidebar-blur',`${settings.sidebarBlur}px`);
    root.style.setProperty('--xm-sidebar-opacity',settings.sidebarOpacity/100);
    for(const key of ['navRadius','sidebarRadius','timelineRadius','floatingRadius','itemRadius'])root.style.setProperty(`--xm-${key.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())}`,`${settings[key]}px`);
    if(Array.isArray(settings.postActionOrder))settings.postActionOrder.forEach((kind,idx)=>root.style.setProperty(`--xm-act-${kind}`,String(idx)));
    const hiddenActs=new Set(Array.isArray(settings.postActionHidden)?settings.postActionHidden:[]);
    for(const kind of (typeof DEFAULTS!=='undefined'?DEFAULTS.postActionOrder:['reply','repost','like','views','bookmark','share','grok','screenshot','download']))root.toggleAttribute?.(`data-xm-hide-act-${kind}`,hiddenActs.has(kind));
    wallpaper.style.backgroundImage=shownBackground()?`url(${JSON.stringify(shownBackground())})`:'none';
    wallpaper.style.filter=`brightness(${1-settings.backgroundDim/100})`;
    wallpaper.style.backgroundSize=settings.backgroundFit==='repeat'?'auto':settings.backgroundFit;
    wallpaper.style.backgroundRepeat=settings.backgroundFit==='repeat'?'repeat':'no-repeat';
    wallpaper.style.backgroundPosition=settings.backgroundPosition;
    if(navImageSource!==shownBackground()){
      navImageSource=shownBackground();navImage=null;wallpaperImage=null;
      if(navImageSource){
        const source=navImageSource,image=new Image();wallpaperImage=image;
        if(source.startsWith('https:'))image.crossOrigin='anonymous';
        image.referrerPolicy='no-referrer';
        image.onload=()=>{if(source===navImageSource){navImage=image;schedule();}};
        image.onerror=()=>{if(source===navImageSource)schedule();};
        image.src=source;
      }
    }
    const liveCSS=typeof shadow!=='undefined'&&shadow?.activeElement?.dataset?.key==='customCSS'?shadow.activeElement.value:settings.customCSS;
    customStyle.textContent=settings.enabled?liveCSS:'';
    if(typeof updatePreStyle==='function')updatePreStyle();
    if(typeof syncTwitterFavicon==='function')syncTwitterFavicon();
  }

  const TWITTER_BIRD_PATH=(typeof BRAND_LOGO_PATHS!=='undefined'&&BRAND_LOGO_PATHS.twitter)||'M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995c-.376 0-.747-.022-1.112-.065a13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41z';
  const TWITTER_BIRD_MASK=`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="black" d="${TWITTER_BIRD_PATH}"/></svg>`)}")`;

  const ENABLED='html[data-xm-enabled="true"]';
  const NATIVE_FIT='html[data-xm-enabled="false"][data-xm-editor-open="true"][data-xm-native-fit="true"]';
  // The system asks for less transparency; the user can still keep the glass they picked (ignoreReducedTransparency).
  // The floating rails: the glass cards around the side navigation and the right column, and the navigation's own sizing.
  const RAIL=`${ENABLED}[data-xm-floating-sidebars="true"]`;
  const EXPANDING_NAV=`${RAIL}[data-xm-nav-compact="true"][data-xm-nav-align-left="false"]`;
  const REDUCED=`${ENABLED}:not([data-xm-ignore-reduced-transparency="true"])`;
  // Direct X-markup selectors live in a removable pre-paint stylesheet so Blink drops their :has() invalidation once JS marks data-xm-*.
  const prePrimary=(extra='')=>`${ENABLED}[data-xm-image="true"][data-xm-home="true"]${extra} :is([data-testid="primaryColumn"],main)`;
  const PRE_COMPOSER=`${ENABLED}[data-xm-image="true"][data-xm-home="true"]`;
  const HOME_COMPOSER_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]),[data-testid="primaryColumn"] > div[aria-label] > div:has(> div:empty + div > div[dir]):has(button[disabled][tabindex="-1"]):not(:has(article,[role="dialog"],[role="tablist"],[data-testid="cellInnerDiv"]))';
  const HOME_COMPOSER_NEW_PRE='main :is(.bg-primary,[class~="bg-primary/80"]):has(:is([data-testid="tweetTextarea_0"],textarea[aria-multiline="true"]))';
  const COMPOSER_TOOLBAR_PRE='[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>[data-testid="toolBar"]),[data-testid="primaryColumn"] > div > div:has([data-testid="tweetTextarea_0"]) div:has(>div>div>[data-testid="toolBar"])';
  const PRE_STYLE_BASE=`
    ${ENABLED}[data-xm-home="true"] :is([data-testid="primaryColumn"],main){max-width:var(--xm-width)!important;--x-timeline-max-width:var(--xm-width)}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-sidebar="true"] :is([data-testid="sidebarColumn"],main + aside){display:none!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-sidebar="true"] :has(> main + aside){grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-top-tabs="true"] :is([data-testid="primaryColumn"],main) [role="tablist"]{display:none!important}
    ${prePrimary()}{background-color:rgb(var(--xm-rgb))!important}
    ${prePrimary(':is([data-xm-mode="glass"],[data-xm-mode="liquid"])')}{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"][data-xm-home="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is([data-testid="primaryColumn"],main){background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${prePrimary(':is([data-xm-mode="glass"],[data-xm-mode="liquid"])')}{background-color:rgb(var(--xm-rgb))!important}}
    ${prePrimary('[data-xm-mode="liquid"]:is([data-xm-liquid="webgl"],[data-xm-liquid="blur"],[data-xm-liquid="solid"])')}{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${PRE_COMPOSER}:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is(${HOME_COMPOSER_PRE},${HOME_COMPOSER_NEW_PRE},${COMPOSER_TOOLBAR_PRE}){background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-testid="primaryColumn"] div:has(>[data-testid="inlinePrompt"]){background-color:transparent!important}
  `;
  let lastPreNavKey='';
  function updatePreStyle(){
    const navKey=(settings.navHidden||[]).join(',');
    if(preStyle.textContent&&navKey===lastPreNavKey)return;
    lastPreNavKey=navKey;
    const parts=[];
    if(typeof NAV!=='undefined'&&Array.isArray(settings.navHidden))for(const [key,,paths] of NAV){
      if(!settings.navHidden.includes(key)||!paths.length)continue;
      for(const path of paths)parts.push(`a[href="${path}"]`,`a[href^="${path}/"]`);
    }
    preStyle.textContent=PRE_STYLE_BASE+(parts.length?`\n    ${ENABLED} nav :is(${parts.join(',')}){display:none!important}\n`:'');
  }
  updatePreStyle();
  const splitSelectors=selector=>{
    const out=[];let depth=0,quote='',start=0;
    for(let i=0;i<selector.length;i++){
      const ch=selector[i];
      if(quote){if(ch===quote&&selector[i-1]!=='\\')quote='';continue;}
      if(ch==='"'||ch==="'"){quote=ch;continue;}
      if(ch==='('||ch==='[')depth++;
      else if(ch===')'||ch===']')depth=Math.max(0,depth-1);
      else if(ch===','&&depth===0){out.push(selector.slice(start,i).trim());start=i+1;}
    }
    out.push(selector.slice(start).trim());
    return out.filter(Boolean);
  };
  const rules=(key,selector,body='display:none!important')=>`${splitSelectors(selector).map(part=>`${ENABLED}[data-xm-${key}="true"] ${part}`).join(',')}{${body}}`;
  style.textContent=`
    :root{--lg-cursor-z:2147483100}
    .lg-cursor{contain:layout style!important}
    .lg-cursor[data-xm-nav-anim="true"]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    [data-xm-menu-launcher]{cursor:pointer}[data-xm-menu-launcher]:is(:hover,:focus-visible,[data-highlighted]){background-color:color-mix(in srgb,currentColor 10%,transparent)}[data-xm-menu-launcher]:focus-visible{outline:2px solid #1d9bf0;outline-offset:-2px}
    .xm-media-download{position:relative;display:inline-flex;align-items:center;justify-content:center;align-self:center;flex:none;min-width:36px;height:36px;padding:0;margin:0!important;border:0;border-radius:999px;background:transparent;font:inherit;cursor:pointer;vertical-align:middle}
    ${ENABLED} [data-xm-spread-actions]{justify-content:space-between!important;align-items:center!important;gap:0!important}
    ${ENABLED} [data-xm-spread-actions] > *,${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail] > *{flex:0 0 auto!important;margin-inline:0!important;align-self:center!important}
    ${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail]{display:contents!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="reply"]{order:calc(var(--xm-act-reply,0) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="repost"]{order:calc(var(--xm-act-repost,1) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="like"]{order:calc(var(--xm-act-like,2) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="views"]{order:calc(var(--xm-act-views,3) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="bookmark"]{order:calc(var(--xm-act-bookmark,4) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="share"]{order:calc(var(--xm-act-share,5) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="grok"]{order:calc(var(--xm-act-grok,6) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="screenshot"]{order:calc(var(--xm-act-screenshot,7) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] [data-xm-action-kind="download"]{order:calc(var(--xm-act-download,8) * 10)!important}
    ${ENABLED} [data-xm-spread-actions] > :not([data-xm-actions-tail],[data-xm-action-kind]),${ENABLED} [data-xm-spread-actions] > [data-xm-actions-tail] > :not([data-xm-action-kind]){order:var(--xm-act-fallback,990)!important}
    ${['reply','repost','like','views','bookmark','share','grok','screenshot','download'].map(kind=>`${ENABLED}[data-xm-hide-act-${kind}] [data-xm-spread-actions] [data-xm-action-kind="${kind}"]{display:none!important}`).join('\n    ')}
    ${ENABLED}[data-xm-hide-act-grok] :is([data-xm-grok-action],article :is(button,[role="button"]):is([data-testid="GrokButton"],[data-testid="grokButton"],[data-engagement-action*="grok" i],[aria-label="Explain this post"],[aria-label="解釋這則貼文"],[aria-label="解释这条帖子"],[aria-label="このポストを説明"],[aria-label="이 게시물 설명"],:has([data-icon*="grok" i],use[href*="grok" i],path[d^="M12.745 20.54"]))){display:none!important}
    .xm-media-download:not([data-xm-native-action]){color:var(--xm-action-muted,var(--xm-reading-muted,var(--xm-muted,#536471)))}.xm-media-download:not([data-xm-native-action],[data-xm-download-empty]):hover{background:rgb(29 155 240 / .1);color:#1d9bf0}.xm-media-download:not([data-xm-native-action]):focus-visible{outline:2px solid currentColor;outline-offset:2px}.xm-media-download:disabled:not([data-xm-download-empty]){cursor:progress;opacity:.65}.xm-media-download[data-xm-download-empty]{opacity:.35;cursor:default}.xm-media-download[data-xm-download-empty] .x-engagement-pill::before{display:none!important}.xm-media-download svg{width:18.75px;height:18.75px;flex:none}.xm-media-result{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
    .xm-media-download[aria-busy] .xm-media-result,.xm-media-download[data-xm-download-error] .xm-media-result,.xm-media-download[data-xm-download-partial] .xm-media-result{width:auto;height:15px;min-width:15px;clip-path:none;overflow:visible;top:0;right:-4px;padding:0 4px;border-radius:999px;background:#1d9bf0;color:#fff;font:600 10px/15px system-ui,sans-serif;text-align:center;pointer-events:none;font-variant-numeric:tabular-nums}
    .xm-media-download[data-xm-download-error]{color:#f4212e!important}.xm-media-download[data-xm-download-error] .xm-media-result{background:#f4212e}
    .xm-media-download[data-xm-downloaded]:not([data-xm-native-action]){color:#00ba7c}
    .xm-quality-menu{display:flex;flex-direction:column;gap:2px;min-width:140px;padding:6px;border-radius:12px;background:rgb(var(--xm-rgb));border:1px solid var(--xm-line);box-shadow:0 8px 24px rgb(0 0 0 / .18)}
    .xm-quality-menu button{padding:8px 10px;border:0;border-radius:8px;background:transparent;color:var(--xm-text);font:600 13px/16px system-ui,sans-serif;text-align:left;cursor:pointer}
    .xm-shot-menu{min-width:200px}.xm-shot-menu label{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;color:var(--xm-text);font:13px/16px system-ui,sans-serif;cursor:pointer}.xm-shot-menu label:hover{background:var(--xm-hover)}.xm-shot-menu label:has(input:disabled){opacity:.5;cursor:default}.xm-shot-menu input{margin:0;accent-color:#1d9bf0}
    .xm-shot-menu .xm-shot-actions{display:flex;gap:6px;margin-top:4px;padding-top:6px;border-top:1px solid var(--xm-line)}.xm-shot-menu .xm-shot-actions button{flex:1;text-align:center}.xm-shot-menu .xm-shot-actions button[data-action="copy"]{background:#1d9bf0;color:#fff}
    .xm-quality-menu button:hover,.xm-quality-menu button:focus-visible{background:var(--xm-hover);outline:none}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid]{position:relative;padding-bottom:0!important;height:auto!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :has(:is([data-testid="ScrollSnap-List"],[role="slider"])){position:relative!important;inset:auto!important;width:100%!important;height:auto!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-prevButtonWrapper"],[data-testid="ScrollSnap-nextButtonWrapper"]){display:none!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"]){display:grid!important;gap:2px!important;overflow:hidden!important;transform:none!important;width:100%!important;height:auto!important;max-height:none!important;margin:0!important;padding:0!important;aspect-ratio:16/9;border-radius:16px}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>*{position:relative!important;width:auto!important;min-width:0!important;min-height:0!important;height:100%!important;inset:auto!important;margin:0!important;padding:0!important;transform:none!important;opacity:1!important;overflow:hidden}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>* *:has(img){width:100%!important;height:100%!important;max-width:none!important;margin:0!important;border-radius:0!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>* [style*="padding-bottom"]{padding-bottom:0!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="2"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr)}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="3"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="3"] :is([data-testid="ScrollSnap-List"],[role="slider"])>:first-child{grid-row:span 2}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid="4"] :is([data-testid="ScrollSnap-List"],[role="slider"]){grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr))}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] :is([data-testid="ScrollSnap-List"],[role="slider"])>:nth-child(n+5){display:none!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] img{width:100%!important;height:100%!important;object-fit:cover!important}
    ${ENABLED}[data-xm-image-grid="true"] [data-xm-media-grid] [data-xm-grid-more]{position:absolute;right:8px;bottom:8px;z-index:2;padding:2px 8px;border-radius:999px;background:rgb(15 20 25 / .72);color:#fff;font:700 13px/18px system-ui,sans-serif;pointer-events:none}
    #xm-wallpaper{display:none;position:fixed;inset:0;z-index:-2;pointer-events:none;contain:strict;will-change:transform}
    html[data-xm-editor-open="true"] body{box-sizing:border-box!important;padding-left:var(--xm-editor-left,0px)!important;padding-right:var(--xm-editor-right,0px)!important}
    html[data-xm-editor-animate="true"] body{transition:padding-left 240ms cubic-bezier(.22,1,.36,1),padding-right 240ms cubic-bezier(.22,1,.36,1)}
    html[data-xm-editor-animate="true"][data-xm-floating-search="true"] [data-xm-sidebar]{transition:right 240ms cubic-bezier(.22,1,.36,1),width 240ms cubic-bezier(.22,1,.36,1)!important}
    @media(prefers-reduced-motion:reduce){html[data-xm-editor-animate="true"] body,html[data-xm-editor-animate="true"][data-xm-floating-search="true"] [data-xm-sidebar]{transition:none!important}}
    html[data-xm-editor-open="true"] #xm-wallpaper{left:var(--xm-editor-left,0px)!important;right:var(--xm-editor-right,0px)!important}
    /* When the docked editor narrows a disabled/compared native X preview below its desktop breakpoint, keep native columns inside the remaining width. */
    ${NATIVE_FIT} [data-xm-old-header]{flex:0 0 auto!important;min-width:0!important}
    ${NATIVE_FIT} [data-xm-old-header]>div,${NATIVE_FIT} [data-xm-old-header] [data-xm-nav-rail]{margin-inline:0!important}
    ${NATIVE_FIT} [data-xm-layout="old-main"]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:100%!important;align-items:stretch!important}
    ${NATIVE_FIT} [data-xm-layout="old-main"] [data-xm-path]{width:100%!important;min-width:0!important;max-width:100%!important}
    ${NATIVE_FIT} [data-xm-old-columns]{column-gap:20px!important;justify-content:flex-start!important}
    ${NATIVE_FIT} [data-xm-old-columns]>[data-xm-primary]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:600px!important}
    ${NATIVE_FIT} [data-xm-old-columns]>[data-xm-sidebar]{flex:0 0 var(--xm-native-preview-side,350px)!important;width:var(--xm-native-preview-side,350px)!important;min-width:0!important;max-width:var(--xm-native-preview-side,350px)!important;margin-inline:0!important}
    ${NATIVE_FIT} [data-xm-old-columns] :is([data-xm-sidebar-surface],[data-xm-search-host],[data-xm-search]){min-width:0!important;max-width:var(--xm-native-preview-side,350px)!important;box-sizing:border-box!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) clamp(288px,calc(100% - 600px),380px)!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]>[data-xm-primary]{max-width:100%!important;min-width:0!important}
    ${NATIVE_FIT} [data-xm-layout="new-grid"]>[data-xm-sidebar]{min-width:0!important}
    ${ENABLED}[data-xm-image="true"] body{isolation:isolate;background:transparent!important}
    ${ENABLED}[data-xm-image="true"] #xm-wallpaper{display:block}
    ${ENABLED}[data-xm-image="true"] [data-xm-path]{background-color:transparent!important}
    ${ENABLED} [data-xm-primary]{width:100%!important;min-width:0!important;max-width:var(--xm-width)!important}
    ${ENABLED} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) 380px!important}
    ${ENABLED} [data-xm-layout="new-grid"] > [data-xm-primary]{--x-timeline-max-width:var(--xm-width)}
    ${ENABLED} [class~="group/app-frame"]:has(> [data-xm-shell] > [data-xm-layout="new-grid"]){max-width:none!important}
    @media(min-width:700px){${ENABLED} [data-xm-shell]{grid-template-columns:auto minmax(0,calc(var(--xm-width) + var(--xm-grid-side,380px)))!important;justify-content:center!important}}
    ${ENABLED}[data-xm-hide-sidebar="true"] [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-hide-sidebar="true"] [data-xm-shell]{--xm-grid-side:0px}
    ${ENABLED}[data-xm-hide-sidebar="true"]:not([data-xm-center-timeline="true"]) [data-xm-layout="old-main"]{flex:1 1 var(--xm-width)!important;max-width:none!important}
    ${ENABLED}[data-xm-hide-sidebar="true"]:not([data-xm-center-timeline="true"]) [data-xm-layout="old-main"] [data-xm-path]{width:var(--xm-width)!important;min-width:0!important;max-width:100%!important}
    ${ENABLED}[data-xm-hide-sidebar="false"] [data-xm-layout="old-main"]{max-width:calc(var(--xm-width) + 400px)!important}
    /* Balance outside the rails so fixed panels and their account switchers follow the nav track. */
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-shell],[data-xm-old-shell]){box-sizing:border-box!important;width:100%!important;max-width:var(--xm-center-max)!important;margin-inline:auto!important;padding-inline:var(--xm-center-pad-start) var(--xm-center-pad-end)!important;column-gap:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-old-header]>:has([data-xm-nav]),[data-xm-shell]>[data-app-frame-nav],[data-xm-nav-rail]:not([data-xm-shell],[data-xm-old-shell])){margin-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-shell],[data-xm-old-shell]) [data-xm-nav-panel]{inset-inline:auto!important}
    ${RAIL}[data-xm-center-timeline="true"] :is([data-xm-old-header],[data-xm-nav-rail]:not([data-xm-shell]),[data-app-frame-nav]):has([data-xm-nav-panel]){box-sizing:border-box!important;width:var(--xm-nav-width)!important;padding-inline:0!important}
    @media(min-width:700px){
      ${ENABLED}[data-xm-center-timeline="true"] [data-xm-shell]{grid-template-columns:var(--xm-nav-track,auto) minmax(0,1fr)!important}
      ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="new-grid"]{grid-column:2!important}
    }
    ${ENABLED}[data-xm-center-timeline="true"] :is([data-xm-layout="new-grid"],[data-xm-layout="old-main"]){box-sizing:border-box!important;padding-inline:0!important;column-gap:0!important}
    ${ENABLED}:where([data-xm-center-timeline="true"]) [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr) var(--xm-side-width)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-header]{flex:0 0 var(--xm-nav-track,auto)!important;min-width:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"]{flex:1 1 0!important;width:auto!important;min-width:0!important;max-width:none!important;align-items:stretch!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-layout="old-main"] [data-xm-path]:not([data-xm-old-columns]){box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:none!important}
    ${ENABLED} [data-xm-column-wrap]{width:100%!important;max-width:var(--xm-width)!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]{display:flex!important;width:100%!important;min-width:0!important;max-width:none!important;column-gap:0!important}
    ${ENABLED}[data-xm-center-timeline="true"] [data-xm-old-columns]>[data-xm-primary]{box-sizing:border-box!important;flex:1 1 0!important;width:0!important;margin-inline:0!important}
    /* Native cards start at the floating search inset (8px frame + 16px content). */
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"]{--xm-sidebar-gutter:24px;--xm-sidebar-gutter-end:12px}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-hide-sidebar="false"] [data-xm-layout="new-grid"]>[data-xm-sidebar]{box-sizing:border-box!important;width:100%!important;max-width:none!important;min-width:0!important;margin-inline:0!important;padding-inline:var(--xm-sidebar-gutter,0px) var(--xm-sidebar-gutter-end,0px)!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"] [data-xm-layout="new-grid"] :is([data-xm-sidebar-surface],[data-xm-sidebar] :has([data-xm-sidebar-surface]),[data-xm-sidebar-surface] :has([data-xm-search]):not([data-xm-search],[data-xm-search] *),[data-xm-sidebar-surface] [data-xm-search]:has(form)){box-sizing:border-box!important;min-width:0!important;max-width:100%!important;padding-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-hide-sidebar="false"] [data-xm-old-columns]>[data-xm-sidebar]{flex-shrink:0!important;margin-inline:var(--xm-sidebar-gutter,0px) 0!important;padding-inline:0!important}
    ${ENABLED}[data-xm-center-timeline="true"][data-xm-floating-sidebars="false"][data-xm-hide-sidebar="false"] [data-xm-old-columns] :is([data-xm-sidebar],[data-xm-sidebar-surface],[data-xm-search-host]){max-width:var(--xm-native-side-limit,none)!important}
    ${ENABLED}[data-xm-image="true"] [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb) / var(--xm-opacity))!important;backdrop-filter:blur(var(--xm-blur));-webkit-backdrop-filter:blur(var(--xm-blur))}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary]{background-color:rgb(var(--xm-rgb))!important}}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="liquid"]:is([data-xm-liquid="webgl"],[data-xm-liquid="blur"],[data-xm-liquid="solid"]) [data-xm-primary]{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary]{position:relative!important;isolation:isolate!important;margin-block:8px!important;border-radius:var(--xm-timeline-radius,28px)!important;overflow:clip!important;border:1px solid color-mix(in srgb,var(--xm-reading-text,var(--xm-text)) 18%,transparent)!important;box-shadow:0 8px 28px rgb(0 0 0 / .18)!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary]::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;box-shadow:inset 0 1px 0 rgb(255 255 255 / .24)}
    ${ENABLED}[data-xm-floating-timeline="false"] [data-xm-primary]{border-radius:0!important}
    ${ENABLED}[data-xm-floating-timeline="true"] [data-xm-primary] :is([data-xm-header],[data-xm-home-tabs],[data-xm-composer]){border-top-left-radius:var(--xm-timeline-radius,28px);border-top-right-radius:var(--xm-timeline-radius,28px)}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] :is([data-xm-composer],[data-xm-header],[data-xm-home-tabs],[role="tablist"]),
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] :is([data-xm-composer],[data-xm-header],[data-xm-home-tabs]) :is([class*="backdrop-blur"],[class~="bg-primary"],[class*="bg-primary/"],[data-xm-ui-clear]){background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    /* The new X header paints its opaque backdrop on .x-page-header-surface::before, not on the header itself. */
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) [data-xm-primary] [data-xm-header]::before{background-color:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED}[data-xm-image="true"][data-xm-mode="glass"][data-xm-sticky-header="true"][data-xm-scrolled="true"] [data-xm-primary] :is([data-xm-header],[data-xm-home-tabs]){background-color:rgb(var(--xm-rgb) / .28)!important;backdrop-filter:blur(16px) saturate(1.3)!important;-webkit-backdrop-filter:blur(16px) saturate(1.3)!important}
    ${ENABLED}[data-xm-image="true"]:is([data-xm-mode="glass"],[data-xm-mode="liquid"]) :is([data-xm-surface],[data-xm-composer-toolbar]){background-color:transparent!important}
    ${ENABLED} [data-xm-primary] :is([data-xm-prompt-root],[data-testid="inlinePrompt"]){background-color:transparent!important}
    ${ENABLED} [data-xm-primary] [data-testid="inlinePrompt"] :is([role="heading"],[role="heading"] span){color:var(--xm-reading-text,var(--xm-text))!important}
    ${ENABLED} [data-xm-primary] [data-testid="inlinePrompt"] :is(div,span):not([role="heading"],[role="heading"] *,[data-testid="inlinePrompt-primaryAction"],[data-testid="inlinePrompt-primaryAction"] *,[data-testid="inlinePrompt-secondaryAction"],[data-testid="inlinePrompt-secondaryAction"] *,button,button *,[role="button"],[role="button"] *,a,a *){color:var(--xm-reading-muted,var(--xm-muted))!important}
    ${ENABLED} [data-xm-primary] [data-xm-prompt-box]>:not([data-testid="inlinePrompt"]) :is(button,[role="button"]) svg{color:var(--xm-reading-muted,var(--xm-muted))!important}
    ${ENABLED}:not([data-xm-sidebar-mode="solid"]) :is([data-slot="xds-menu-content"],[data-slot="xds-popover-content"],[data-slot="xds-hover-card-content"],[data-slot="xds-hovercard-content"],[data-base-ui-focusable][data-open][data-side],[role="menu"]):not([data-xm-ui-glass]){background:rgb(var(--xm-rgb) / max(.8,var(--xm-sidebar-opacity)))!important;backdrop-filter:blur(var(--xm-sidebar-blur));-webkit-backdrop-filter:blur(var(--xm-sidebar-blur))}
    :where(${ENABLED} [data-xm-ui-glass]){position:relative}
    ${ENABLED} [data-xm-ui-glass]{isolation:isolate;background:rgb(var(--xm-rgb) / var(--xm-sidebar-opacity))!important;backdrop-filter:blur(var(--xm-sidebar-blur));-webkit-backdrop-filter:blur(var(--xm-sidebar-blur))}
    /* Menus and popovers carry text over arbitrary media, so keep them opaque enough to read (about 4.5:1 over white or black). */
    ${ENABLED} [data-xm-ui-glass][data-xm-ui-floating]{background:rgb(var(--xm-rgb) / max(.8,var(--xm-sidebar-opacity)))!important}
    ${ENABLED} [data-xm-ui-glass]:is([data-xm-glass-renderer="webgl"],[data-xm-glass-renderer="blur"],[data-xm-glass-renderer="solid"]){background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-xm-ui-glass][data-xm-glass-merged]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${ENABLED} [data-xm-glass-merged]>.lg-surface{display:none!important}
    ${ENABLED} [data-xm-ui-floating]{border-color:transparent!important;border-radius:var(--xm-floating-radius,16px)!important}
    ${ENABLED} [data-xm-ui-clear],${ENABLED}[data-xm-image="true"] [data-xm-utility-path]{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${ENABLED} [data-xm-generated-nav-label]{margin-inline-start:0;white-space:nowrap;font-size:20px;line-height:24px}
    ${ENABLED} [data-xm-generated-nav-wrap]{column-gap:20px!important}
    ${ENABLED} [data-xm-timeline-menu]{translate:0 0!important}
    ${ENABLED}[data-xm-hide-native-copy-link="true"] [data-xm-share-native]{display:none!important}
    ${ENABLED} :is([data-xm-fixup-row],[data-xm-mute-row]):not([data-slot]):is(:hover,:focus){background-color:color-mix(in srgb,currentColor 8%,transparent);outline:none}
    ${ENABLED} [data-xm-ui-glass]>[class~="pointer-events-none"][class~="absolute"][class*="backdrop-blur"]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    @media(prefers-reduced-transparency:reduce){${REDUCED} [data-xm-ui-glass][data-xm-glass-renderer="off"]{background:rgb(var(--xm-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    @media(forced-colors:active){${ENABLED} [data-xm-ui-glass]{background:Canvas!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
    ${ENABLED}[data-xm-reading] [data-xm-primary]{color:var(--xm-reading-text);--x-fg-primary:var(--xm-reading-text);--x-fg-secondary:var(--xm-reading-muted);--x-fg-tertiary:var(--xm-reading-tertiary)}
    :where(${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-preserve]){color:var(--xm-native-fg-primary);--x-fg-primary:var(--xm-native-fg-primary);--x-fg-secondary:var(--xm-native-fg-secondary);--x-fg-tertiary:var(--xm-native-fg-tertiary)}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="primary"]{color:var(--xm-reading-text)!important}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="secondary"]{color:var(--xm-reading-muted)!important}
    ${ENABLED}[data-xm-reading] [data-xm-primary] [data-xm-reading-color="tertiary"]{color:var(--xm-reading-tertiary)!important}
    ${ENABLED}[data-xm-reading] [data-xm-composer] :is([data-testid="toolBar"],[data-testid="ScrollSnap-List"]) :is(button,[role="button"],[role="tab"]) svg:not([data-testid^="ScrollSnap-"][data-testid$="ButtonWrapper"] *,[data-testid="tweetButtonInline"] *,[role="dialog"] *,[role="menu"] *){color:var(--xm-reading-muted)!important}
    :where(${RAIL} [data-xm-nav-panel],${RAIL} [data-xm-sidebar-surface]){position:relative}
    ${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface]){isolation:isolate;background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} [data-xm-nav-panel]{--xm-rail-radius:var(--xm-nav-radius,24px)}
    ${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{content:"";position:absolute;inset:8px;z-index:-1;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-rail-radius,24px);background:linear-gradient(145deg,rgb(255 255 255 / .12),transparent 45%,rgb(0 0 0 / .025)),rgb(var(--xm-rail-rgb) / var(--xm-rail-opacity));backdrop-filter:blur(var(--xm-sidebar-blur)) saturate(1.2);-webkit-backdrop-filter:blur(var(--xm-sidebar-blur)) saturate(1.2);box-shadow:0 8px 24px rgb(0 0 0 / .1),inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-sidebar-mode="solid"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} :is([data-xm-nav-panel]:not([data-xm-nav-dual="true"]:not([data-xm-nav-dual-ready="true"])),[data-xm-sidebar-surface]):is([data-xm-rail-renderer="webgl"],[data-xm-rail-renderer="blur"],[data-xm-rail-renderer="solid"])::before{background:linear-gradient(145deg,rgb(255 255 255 / .12),transparent 45%,rgb(0 0 0 / .025))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
    ${RAIL} [data-xm-nav-panel]{--xm-rail-rgb:var(--xm-nav-rgb);--xm-rail-text:var(--xm-nav-text);--xm-rail-opacity:var(--xm-nav-opacity);color:var(--xm-nav-text)!important;--x-fg-primary:var(--xm-nav-text);--x-fg-secondary:var(--xm-nav-muted);--x-fg-tertiary:var(--xm-nav-muted);--x-btn-ghost-hover:var(--xm-nav-hover)}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] svg,${RAIL} [data-xm-nav-label],${RAIL} [data-xm-nav-label] *,${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{color:var(--xm-nav-text)!important}
    ${ENABLED} [data-xm-nav]:not([data-xm-tabbar]) :is(a,button,[role="button"])[data-xm-nav-hidden]:not([data-xm-logo],[data-xm-post-button],[data-xm-nav-account]){width:fit-content!important;max-width:calc(100% - 24px)!important;margin-inline:12px!important;padding-inline:0!important;align-self:flex-start!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]{box-sizing:border-box;display:flex;align-items:center;justify-content:center;align-self:flex-start;flex:0 0 40px;width:40px!important;height:40px!important;min-width:40px;min-height:40px;margin-inline:16px 0!important;margin-block:16px!important;padding:8px!important;border:0!important;border-radius:var(--xm-item-radius,12px)!important;background:transparent!important;color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo] svg{display:block;width:24px!important;height:24px!important;flex:none}
    ${RAIL} [data-xm-nav-panel] [data-xm-logo]:hover{background:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav-panel] div:has(>h1>[data-xm-logo]){align-self:flex-start!important;padding-block:0!important}
    ${RAIL} [data-xm-nav-panel]>:has([data-xm-logo]){background:transparent!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]),${RAIL} [data-xm-nav] :is(a,button,[role="button"]):is(:hover,:focus-visible,[aria-current="page"]){background:transparent!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-nav]{padding-inline:0!important}
    ${RAIL} [data-xm-nav]:not([data-xm-nav-panel]){width:256px!important;min-width:256px!important;align-self:flex-start!important}
    ${RAIL} [data-xm-nav-panel]{overflow-x:clip!important}
    ${RAIL} [data-xm-nav]:not([data-xm-tabbar]) :is(a,button,[role="button"])[data-xm-nav-hidden]:not([data-xm-logo],[data-xm-post-button],[data-xm-nav-account]){box-sizing:border-box!important;flex-grow:0!important;flex-shrink:0!important;width:fit-content!important;max-width:calc(100% - 24px)!important;margin-inline:12px!important;align-items:flex-start!important;padding-inline:0!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child{box-sizing:border-box!important;padding:12px!important;min-height:48px;height:48px;align-items:center;flex-shrink:0!important;min-width:max-content!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]) svg{width:24px!important;height:24px!important;flex-shrink:0}
    ${RAIL} [data-xm-nav] .outline-focus>[aria-hidden="true"]:has(svg){width:24px!important;height:24px!important;flex:none!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child{border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]):is(:hover,:focus-visible,[aria-current="page"])>:is(span,div):first-child{background-color:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav] :is(a,button,[role="button"]):not(:has(>span,>div)):is(:hover,:focus-visible,[aria-current="page"]){background-color:var(--xm-nav-hover)!important}
    ${RAIL} [data-xm-nav-account] :is(span,div,svg){color:var(--xm-nav-text)!important}
    ${RAIL} [data-xm-sidebar]{color:var(--xm-rail-text);--x-fg-primary:var(--xm-rail-text);--x-fg-secondary:var(--xm-rail-muted);--x-fg-tertiary:var(--xm-rail-muted)}
    ${RAIL} [data-xm-sidebar]{padding:0!important}
    ${RAIL} [data-xm-sidebar-surface]{box-sizing:border-box;position:sticky!important;top:8px!important;width:calc(100% - 16px)!important;max-width:calc(100% - 16px)!important;margin:8px!important;padding:16px 0!important;--xm-rail-radius:var(--xm-sidebar-radius,24px);border-radius:var(--xm-sidebar-radius,24px);row-gap:0!important;max-height:calc(100dvh - 16px);overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
    ${RAIL} [data-xm-sidebar-surface]::before{inset:0}
    ${RAIL} [data-xm-search-path]{width:100%!important;min-width:0!important;max-width:100%!important}
    ${RAIL} [data-xm-search-list]{padding-block:0!important}
    ${RAIL} [data-xm-search-spacer]{display:none!important}
    ${RAIL} [data-xm-search-host]{box-sizing:border-box!important;position:sticky!important;z-index:2;width:100%!important;max-width:100%!important;top:0!important;padding:0!important;margin:0!important;background:transparent!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]{margin:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;overflow:visible!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-module]{padding:0!important}
    ${RAIL} [data-xm-sidebar-surface] aside[data-xm-sidebar-card][role="complementary"]:not(:has(h2,h3)){padding:16px!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]:has(>h2,>h3){padding:16px!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-sidebar-card]+[data-xm-sidebar-card]{border-top:1px solid color-mix(in srgb,var(--xm-rail-text) 10%,transparent)!important}
    ${RAIL} [data-xm-sidebar-surface] [class~="before:bg-primary"]{margin-block:0!important;padding-block:0!important;background:none!important}
    ${RAIL} [data-xm-sidebar-surface] [class~="before:bg-primary"]::before{content:none!important}
    ${RAIL} [data-xm-sidebar-surface] :has(>[data-xm-search]){background:transparent!important}
    ${RAIL} [data-xm-sidebar-surface] [data-xm-search]{box-sizing:border-box!important;width:calc(100% - 32px)!important;min-width:0!important;max-width:calc(100% - 32px)!important;margin-inline:16px!important;margin-bottom:8px!important}
    ${RAIL} [data-xm-sidebar-surface]>footer{margin:0!important;padding:16px 16px 0!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search]{border-color:transparent!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="primary"]{color:var(--xm-rail-text)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-rail-color="secondary"]{color:var(--xm-rail-muted)!important}
    ${RAIL} [data-xm-sidebar] [data-xm-search] input{color:var(--xm-rail-text)}
    ${RAIL} [data-xm-sidebar] [data-xm-search] input::placeholder{color:var(--xm-rail-muted)}
    ${RAIL} [data-xm-sidebar] :is([role="dialog"],[role="menu"],[role="listbox"],[data-slot="xds-popover-content"]){color:var(--xm-text);--x-fg-primary:var(--xm-text);--x-fg-secondary:var(--xm-muted);--x-fg-tertiary:var(--xm-muted);--xm-rail-text:var(--xm-text);--xm-rail-muted:var(--xm-muted)}
    ${ENABLED}[data-xm-nav-align-left="true"] [data-xm-edge-nav]{translate:var(--xm-edge-x,0px) 0}
    ${ENABLED}[data-xm-right-align-sidebar="true"] [data-xm-edge-sidebar]{position:relative!important;left:var(--xm-edge-x,0px)!important;right:auto!important}
    ${ENABLED}[data-xm-nav-align-left="true"] header[role="banner"]:has([data-xm-edge-nav]),${EXPANDING_NAV} header[role="banner"]:has([data-xm-nav-panel]){overflow:visible!important}
    ${ENABLED}[data-xm-nav-align-left="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){overflow-x:visible!important}
    ${ENABLED}:is([data-xm-nav-align-left="true"],[data-xm-right-align-sidebar="true"]) [data-xm-shell]{overflow-x:visible!important}
    ${EXPANDING_NAV} :is([data-xm-shell],[data-xm-old-shell],[class~="overflow-x-clip"]:has([data-xm-nav-panel])){overflow-x:visible!important}
    ${ENABLED} [data-xm-primary] [id^="urt:"]{max-width:100%!important;--x-timeline-max-width:var(--xm-width)}
    ${rules('hide-sidebar','[data-xm-sidebar]')}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar]{display:block!important;position:fixed!important;inset:0 calc(24px + var(--xm-editor-right,0px)) auto auto!important;z-index:3!important;width:var(--xm-floating-search-width,350px)!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :not([data-xm-search-box],[data-xm-search-box] *,[data-xm-search-ancestor]){display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box]){width:100%!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;background:none!important;translate:none!important;overflow:visible!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-ancestor]{position:static!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search-ancestor],[data-xm-search-box])::before{display:none!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search-box]{position:relative!important;inset:auto!important;padding-block:8px!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] [data-xm-search]{width:100%!important;max-width:none!important;margin:0!important}
    ${ENABLED}[data-xm-floating-search="true"] [data-xm-sidebar] :is([data-xm-search][data-xm-ui-glass] :is([data-xm-search-fill],[data-slot="xds-combobox-input-group"]),[data-xm-search-fill][data-xm-ui-glass]){background-color:transparent!important}
    ${ENABLED}[data-xm-remove-borders="true"]:not([data-xm-floating-timeline="true"]) [data-xm-primary]{border-left:0!important;border-right:0!important}
    ${rules('remove-post-borders','[data-xm-post-divider]','border-block-color:transparent!important')}
    /* X keeps stale virtual-row offsets at zero height; one invisible pixel triggers its native measurement. */
    ${ENABLED}[data-xm-hide-ads="true"] [data-xm-ad],${ENABLED} [data-xm-filtered]{visibility:hidden!important;pointer-events:none!important;max-height:1px!important;min-height:1px!important;height:1px!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important}
    ${ENABLED} [data-xm-collapsed]>:not([data-xm-reveal]){display:none!important}
    ${ENABLED} [data-xm-reveal]{display:block;width:100%;padding:12px 16px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:start;font:14px/20px system-ui,sans-serif;color:var(--xm-reading-muted,var(--xm-muted));background:transparent;border:0;border-block-end:1px solid var(--xm-line);cursor:pointer}
    ${ENABLED} [data-xm-reveal]:is(:hover,:focus-visible){background:var(--xm-hover);color:var(--xm-text)}
    ${ENABLED}[data-xm-link-headlines="true"] [data-xm-headline]::after{content:attr(data-xm-headline);display:block;padding:10px 12px;white-space:normal;overflow-wrap:anywhere;font:15px/20px TwitterChirp,system-ui,sans-serif;color:var(--xm-reading-text,var(--xm-text))}
    ${rules('link-headlines','[data-xm-overlay-title]')}
    ${rules('link-post-counts','[data-xm-plain-count]')}
    ${ENABLED} [data-xm-count-link]{color:inherit;text-decoration:none}
    ${ENABLED} [data-xm-count-link]:hover{text-decoration:underline}
    ${rules('hide-premium-upsell','[data-xm-premium-upsell]')}
    ${rules('hide-suggestions','[data-xm-suggestion]')}
    ${rules('hide-suggestions','li[data-index][data-xm-suggestion],[data-testid="cellInnerDiv"][data-xm-suggestion]','display:block!important;visibility:hidden!important;pointer-events:none!important;max-height:1px!important;min-height:1px!important;height:1px!important;overflow:hidden!important;margin:0!important;padding:0!important;border:0!important')}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-top-tabs="true"] [data-xm-home-tabs]{display:none!important}
    ${ENABLED}[data-xm-home="true"][data-xm-hide-composer="true"] [data-xm-composer]{display:none!important}
    ${rules('hide-view-count','[data-xm-primary] a[href$="/analytics"],a[href*="/status/"][href$="/analytics"],[data-engagement-action="views"],[data-xm-spread-actions] [data-xm-action-kind="views"]')}
    ${rules('hide-reply-count','[data-engagement-action="reply"] .x-animated-count-visual,[data-testid="reply"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-repost-count','[data-engagement-action="retweet"] .x-animated-count-visual,[data-testid="retweet"] [data-testid="app-text-transition-container"],[data-testid="unretweet"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-like-count','[data-engagement-action="like"] .x-animated-count-visual,[data-testid="like"] [data-testid="app-text-transition-container"],[data-testid="unlike"] [data-testid="app-text-transition-container"]')}
    ${rules('hide-follow-count','[data-xm-follow-count]')}
    ${rules('hide-logo','[data-xm-logo]')}
    ${ENABLED}[data-xm-restore-twitter-logo="true"]:not([data-xm-hide-logo="true"]) [data-xm-logo]{display:inline-flex!important;align-items:center!important;justify-content:center!important}
    ${ENABLED}[data-xm-restore-twitter-logo="true"]:not([data-xm-hide-logo="true"]) [data-xm-logo]>*{display:none!important}
    ${ENABLED}[data-xm-restore-twitter-logo="true"]:not([data-xm-hide-logo="true"]) [data-xm-logo]::before{content:"";display:block;width:28px;height:28px;flex:none;background:#1d9bf0;mask:${TWITTER_BIRD_MASK} center/contain no-repeat;-webkit-mask:${TWITTER_BIRD_MASK} center/contain no-repeat}
    ${RAIL}[data-xm-restore-twitter-logo="true"]:not([data-xm-hide-logo="true"]) [data-xm-nav-panel] [data-xm-logo]::before{width:24px;height:24px}
    ${rules('hide-unread','[data-xm-nav] [aria-live],[data-xm-nav] [data-testid="icon-badge"],[data-xm-nav] [aria-hidden="true"]>[class~="pointer-events-none"][class~="absolute"]')}
    ${rules('hide-grok','[data-testid="GrokDrawer"]:not(:has(textarea,[role="textbox"])),[data-testid="grokImgGen"],[data-slot="xds-dock-window"]:not([data-open]):has([data-slot="xds-dock-launcher"]:is([aria-label*="Grok" i],:has([data-icon*="grok" i],use[href*="grok" i]))),[data-xm-grok-dock]:not([data-open]),[data-xm-grok]')}
    ${ENABLED}[data-xm-hide-grok="true"][data-xm-hide-act-grok] :is([data-testid="GrokDrawer"],[data-testid="GrokDrawerHeader"],[data-xm-grok-dock],[data-slot="xds-dock-window"]:has([data-slot="xds-dock-launcher"]:is([aria-label*="Grok" i],:has([data-icon*="grok" i],use[href*="grok" i])))){display:none!important}
    ${rules('hide-chat-drawer','[data-testid="DMDrawer"],[data-testid="chat-drawer-root"],[data-testid="xchatEmbedDrawer"],[data-slot="xds-dock-window"]:has([data-slot="xds-dock-launcher"]:is([aria-label="Chat"],[aria-label="聊天"],[aria-label="訊息"],[aria-label="消息"],[aria-label="チャット"],[aria-label="채팅"],:has([data-icon^="icon-chat"],use[href^="#icon-chat"]))),[data-xm-chat-dock]')}
    ${rules('hide-search','[data-xm-sidebar] [data-xm-search],[data-xm-sidebar] [data-xm-search-host]')}
    ${rules('transparent-search','[data-xm-search], [data-xm-search-fill], [data-xm-search] [data-slot="xds-combobox-input-group"]','background-color:transparent!important')}
    ${rules('hide-post-button','[data-testid="SideNav_NewTweet_Button"],#sidebar-compose-post,[data-compose-fab],[data-xm-post-button],[data-xm-post-host]')}
    html[data-xm-auto-sort="true"] :is([data-base-ui-portal]:has([role="menu"],[data-slot="xds-menu-content"]),[data-slot="xds-menu-content"],[role="menu"],[data-testid="Dropdown"]){opacity:0!important;pointer-events:none!important;transition:none!important;animation:none!important}
    ${RAIL} [data-xm-post-host]{box-sizing:border-box!important;width:256px!important;min-width:0!important;margin:12px 0!important;padding:0!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]{--xm-post-icon:url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linejoin="round"><path d="m14 5 5 5M4 20l4-1L21 6a2.12 2.12 0 0 0-3-3L5 16z"/></svg>')}");box-sizing:border-box!important;display:flex;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:20px;width:232px!important;min-width:0!important;height:48px!important;min-height:48px!important;margin-inline:12px!important;padding:12px!important;border-radius:calc(var(--xm-item-radius,12px)*2)!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]::before{content:"";display:block;width:24px;height:24px;flex:0 0 24px;background:var(--xm-post-ink,currentColor);mask:var(--xm-post-icon) center/contain no-repeat;-webkit-mask:var(--xm-post-icon) center/contain no-repeat}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button]>:is(div,span){flex:none!important;min-width:0!important;height:auto!important;min-height:0!important;margin:0!important;padding:0!important;justify-content:flex-start!important;text-align:start!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-button] svg{display:none!important}
    ${RAIL} [data-xm-nav-panel] [data-xm-post-icon-only="true"]::after{content:attr(aria-label);color:var(--xm-post-ink,currentColor);font-size:20px;line-height:24px;white-space:nowrap}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]{width:48px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]>*{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-post-button]::after{display:none}
    ${rules('system-font','body,body button,body input,body textarea','font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important')}
    ${ENABLED} [data-xm-nav-hidden="true"]{display:none!important}
    ${ENABLED} [data-xm-tabbar]>:has([data-xm-nav-hidden="true"]):not(:has([data-xm-nav-hidden="false"])){display:none!important}
    ${ENABLED} [data-xm-tabbar] [data-xm-nav-label]{display:none!important}
    :where(${RAIL} [data-xm-nav-rail]){position:relative}
    ${RAIL} [data-xm-nav-rail],html[data-xm-nav-instant="true"] :is([data-xm-nav-rail],[data-xm-nav-snap]){transition:none!important}
    /* Dual-half zero-resize Liquid Glass driven purely by GPU transform: translate3d (zero clip-path animation, zero resize, zero PNG rebuilds). */
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-nav-dual-ready="true"][data-xm-rail-renderer="webgl"]::before{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-shadow{position:absolute;top:8px;bottom:8px;width:var(--xm-nav-shadow-w,240px);z-index:-3;pointer-events:none;border-radius:var(--xm-rail-radius,24px);background:transparent;box-shadow:0 8px 24px rgb(0 0 0 / .12);will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-shadow{right:8px;left:auto;transform-origin:right center}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-shadow{left:8px;right:auto;transform-origin:left center}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-shadow{transform:scaleX(var(--xm-nav-shadow-scale,.233333))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-shadow{transform:scaleX(1)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport{position:absolute;top:8px;bottom:8px;width:var(--xm-nav-shadow-w,240px);z-index:-2;pointer-events:none;overflow:clip;border-radius:var(--xm-nav-open-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport{border-radius:var(--xm-nav-card-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-viewport{right:8px;left:auto}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-viewport{left:8px;right:auto}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-mask{position:absolute;inset:0;overflow:clip;pointer-events:none;will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="right"]>.xm-nav-viewport>.xm-nav-mask{border-radius:var(--xm-nav-card-r,24px) 0 0 var(--xm-nav-card-r,24px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anchor="left"]>.xm-nav-viewport>.xm-nav-mask{border-radius:0 var(--xm-nav-card-r,24px) var(--xm-nav-card-r,24px) 0}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask{transform:translate3d(var(--xm-nav-edge-x,184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{position:absolute;inset:0;pointer-events:none;overflow:visible;will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{transform:translate3d(var(--xm-nav-body-x,-184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"])>.xm-nav-viewport>.xm-nav-mask>.xm-nav-body{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] .xm-nav-glass-anchor,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] .xm-nav-glass-edge{position:absolute;inset:-8px;pointer-events:none;overflow:visible}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]>.xm-nav-viewport>.xm-nav-glass-edge{z-index:1}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"]:not([data-xm-nav-dual-ready="true"]) :is(.xm-nav-glass-anchor,.xm-nav-glass-edge){opacity:0}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"] :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface{will-change:transform;backface-visibility:hidden}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-anchor="right"] .xm-nav-glass-edge>.lg-surface{clip-path:inset(0 calc(100% - 32px) 0 0 round var(--xm-nav-card-r,24px) 0 0 var(--xm-nav-card-r,24px))!important;-webkit-mask-image:linear-gradient(to right,#000 24px,transparent 32px);mask-image:linear-gradient(to right,#000 24px,transparent 32px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-anchor="left"] .xm-nav-glass-edge>.lg-surface{clip-path:inset(0 0 0 calc(100% - 32px) round 0 var(--xm-nav-card-r,24px) var(--xm-nav-card-r,24px) 0)!important;-webkit-mask-image:linear-gradient(to left,#000 24px,transparent 32px);mask-image:linear-gradient(to left,#000 24px,transparent 32px)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) .xm-nav-glass-edge>.lg-surface{transform:translate3d(var(--xm-nav-edge-x,184px),0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"]) .xm-nav-glass-edge>.lg-surface{transform:translate3d(0,0,0)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"] :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface::after{content:"";box-sizing:border-box;position:absolute;inset:0;z-index:2;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-nav-open-r,var(--xm-rail-radius,24px));background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025));box-shadow:inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-nav-dual="true"][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) :is(.xm-nav-glass-anchor,.xm-nav-glass-edge)>.lg-surface::after{border-radius:var(--xm-nav-card-r,var(--xm-rail-radius,24px))}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]{contain:layout style!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]:not([data-xm-nav-dual="true"]){clip-path:inset(0 8px)!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>:not(.lg-surface,.xm-nav-slide,.xm-nav-shadow,.xm-nav-viewport){will-change:transform}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface{overflow:clip!important;border-radius:var(--xm-rail-radius,24px)!important;background-color:transparent!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface>div{will-change:translate}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]>.lg-surface>div::after{content:"";box-sizing:border-box;position:absolute;inset:0;z-index:2;pointer-events:none;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);border-radius:var(--xm-rail-radius,24px);background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025));box-shadow:inset 0 1px 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="right"]>.lg-surface::after,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="right"]>.xm-nav-slide::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;border-right:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);box-shadow:inset -1px 0 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="left"]>.lg-surface::after,${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"][data-xm-panel-anchor="left"]>.xm-nav-slide::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;border-left:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);box-shadow:inset 1px 0 0 rgb(255 255 255 / .22)}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"]::before{display:none!important}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide{position:absolute;inset:8px;z-index:-2;pointer-events:none;overflow:clip;border-radius:var(--xm-rail-radius,24px);contain:layout paint}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card{position:absolute;inset:0;isolation:isolate;overflow:clip;border-radius:inherit;border:1px solid color-mix(in srgb,var(--xm-rail-text) 14%,transparent);background:transparent;box-shadow:inset 0 1px 0 rgb(255 255 255 / .22);will-change:transform}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card>.xm-nav-slide-bg{position:absolute;top:0;left:0;display:block;pointer-events:none;z-index:0;will-change:transform}
    ${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;border-radius:inherit;background:linear-gradient(180deg,rgb(255 255 255 / .11),transparent 42%,rgb(0 0 0 / .025)),rgb(var(--xm-rail-rgb) / var(--xm-rail-opacity))}
    ${RAIL}[data-xm-sidebar-mode="solid"] [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:rgb(var(--xm-rail-rgb))}
    ${RAIL}[data-xm-sidebar-mode="solid"] [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-floating-sidebars="true"] [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:rgb(var(--xm-rail-rgb))!important}${REDUCED}[data-xm-floating-sidebars="true"] [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}}
    @media(forced-colors:active){${RAIL} [data-xm-nav-panel]>.xm-nav-slide>.xm-nav-slide-card::after{background:Canvas!important}${RAIL} [data-xm-nav-panel]>.xm-nav-slide .xm-nav-slide-bg{display:none!important}}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-anim="true"] :is([data-xm-post-button],[data-xm-nav-account],[data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child){will-change:clip-path}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel] :is([data-xm-post-button],[data-xm-nav-account]){overflow:hidden!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav-account]{width:224px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){min-width:0!important;max-width:232px!important;overflow:hidden!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){max-width:48px!important}
    /* Anchor the panel to its timeline-facing edge so width alone reveals outward without dual-property skew. */
    ${EXPANDING_NAV} [data-xm-nav-rail]:not([data-xm-shell]){display:flex!important;flex-direction:column!important;align-items:flex-end!important}
    ${EXPANDING_NAV} [data-xm-shell][data-xm-nav-rail]>[data-xm-nav-panel]{justify-self:end!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]{inset-inline:auto!important;align-self:flex-end!important;flex-shrink:0}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){z-index:30}
    ${EXPANDING_NAV}[data-xm-nav-inward] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){margin-inline-end:calc(72px - var(--xm-nav-expand-w,256px))!important}
    ${RAIL}[data-xm-nav-compact="true"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:0!important}
    ${RAIL}[data-xm-nav-compact="false"] [class~="overflow-x-clip"]:has([data-xm-nav-panel]){--x-nav-open:1!important}
    ${RAIL} [data-xm-nav-panel]>div:has([data-xm-nav]){box-sizing:border-box!important;width:256px!important;min-width:256px!important;max-width:256px!important;overflow-x:clip!important;padding-inline:0!important}
    ${RAIL} [data-xm-account-host]{width:100%!important;min-width:0!important;margin:0!important;flex-shrink:0}
    ${RAIL} [data-xm-account-wrap]{box-sizing:border-box;width:100%;margin-top:auto;padding:8px 16px 16px!important;flex-shrink:0}
    ${RAIL} [data-xm-nav-account]{box-sizing:border-box;display:flex!important;align-items:center!important;width:100%;height:48px!important;min-height:0!important;padding:4px!important;border-radius:var(--xm-item-radius,12px)!important}
    ${RAIL} [data-xm-account-avatar]{width:32px!important;height:32px!important;flex-shrink:0}
    ${RAIL} [data-xm-account-avatar] img{width:100%;height:100%}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-account]{height:48px!important;width:40px!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-account-detail]{display:none!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-rail]:not([data-xm-shell]){box-sizing:border-box!important;width:72px!important;min-width:72px!important;flex:0 0 72px!important;overflow:visible!important}
    @media(min-width:700px){
      ${RAIL}[data-xm-nav-compact="true"][data-xm-center-timeline="false"] [data-xm-shell][data-xm-nav-rail]{max-width:calc(72px + var(--xm-width) + var(--xm-grid-side,380px))!important;margin-inline:auto!important;grid-template-columns:72px minmax(0,1fr)!important}
      ${RAIL}[data-xm-nav-compact="true"] [data-xm-shell][data-xm-nav-rail]>[data-xm-layout="new-grid"]{grid-column:2!important}
    }
    ${RAIL}[data-xm-nav-compact="false"] [data-xm-nav-panel]{width:256px!important;--x-sidebar-expanded:1!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]{width:72px!important;min-width:0!important;--x-sidebar-expanded:0!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){width:256px!important;--x-sidebar-expanded:1!important}
    /* Grow only into the space outside the rail, including the controls' hit areas. */
    ${EXPANDING_NAV} :is([data-xm-nav-panel]>div:has([data-xm-nav]),[data-xm-nav]:not([data-xm-nav-panel]),[data-xm-post-host]){width:var(--xm-nav-expand-w,256px)!important;min-width:0!important;max-width:min(100%,var(--xm-nav-expand-w,256px))!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]){width:var(--xm-nav-expand-w,256px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-post-button]{width:calc(var(--xm-nav-expand-w,256px) - 24px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav-account]{width:calc(var(--xm-nav-expand-w,256px) - 32px)!important}
    ${EXPANDING_NAV} [data-xm-nav-panel]:is([data-xm-panel-open="true"],[data-xm-panel-anim="true"]) [data-xm-nav] :is(a,button,[role="button"])>:is(span,div):first-child:has([data-xm-nav-label]){max-width:calc(var(--xm-nav-expand-w,256px) - 24px)!important}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-rail][data-xm-rail-open="true"]{z-index:30}
    ${RAIL}[data-xm-nav-compact="true"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{display:none!important}
    ${ENABLED}[data-xm-labels="hidden"] [data-xm-nav-label]{opacity:0!important;display:none!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-open="false"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{opacity:0!important;display:none!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-open="true"]:not([data-xm-panel-anim="true"]) [data-xm-nav-label]{opacity:1!important}
    ${ENABLED}[data-xm-labels="hover"] [data-xm-nav-panel][data-xm-panel-anim="true"] [data-xm-nav-label]{opacity:1}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav]{justify-content:center!important;flex-grow:1}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav] > :is(a,button,[role="button"]){flex-grow:0!important}
    ${ENABLED}[data-xm-center-nav="true"] [data-xm-nav-stack]{flex-grow:1!important;min-height:0!important}
    ${ENABLED}[data-xm-sticky-header="false"] [data-xm-header]{position:relative!important;top:auto!important}
    ${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-feed],${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-home-tabs],${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-sidebar]{display:none!important}
    ${ENABLED}[data-xm-zen="true"][data-xm-home="true"] [data-xm-composer]{display:block!important}
    ${ENABLED}[data-xm-exp-content-visibility="true"] [data-xm-primary] :is([data-testid="cellInnerDiv"],li[data-index]):not([data-xm-filtered],[data-xm-ad],[data-xm-suggestion]){content-visibility:auto!important;contain-intrinsic-block-size:auto 320px!important}
    ${ENABLED}[data-xm-exp-disable-animations="true"] :is([data-xm-primary],[data-xm-sidebar],[data-xm-nav]) :is(button,a,[role="button"],[role="tab"],[role="progressbar"],[role="menuitem"]){animation:none!important;transition:none!important}
    ${ENABLED}[data-xm-exp-disable-animations="true"]{scroll-behavior:auto!important}
    ${ENABLED}[data-xm-exp-contain-offscreen="true"] [data-xm-sidebar] :is(section,aside,footer):not([data-xm-search-box],[data-xm-search-box] *){content-visibility:auto!important;contain-intrinsic-block-size:auto 320px!important;contain:layout style paint!important}
    @media(max-width:1023px){${ENABLED} [data-xm-shell]{--xm-grid-side:0px}${ENABLED} [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-shell]{--xm-grid-side:0px}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-layout="new-grid"]{grid-template-columns:minmax(0,1fr)!important}
    ${ENABLED}[data-xm-narrow-preview="true"] [data-xm-sidebar]:not([data-xm-floating-search="true"] *){display:none!important}
    @media(max-width:699px){${ENABLED} [data-xm-primary]{max-width:100%!important}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important}}
    @media(prefers-reduced-transparency:reduce){${REDUCED}[data-xm-floating-sidebars="true"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:rgb(var(--xm-rail-rgb))!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${REDUCED}[data-xm-floating-sidebars="true"] :is([data-xm-nav-panel],[data-xm-sidebar-surface])[data-xm-rail-renderer="solid"]::before{background:none!important}}
    @media(forced-colors:active){${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])::before{background:Canvas!important;border-color:CanvasText;box-shadow:none;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}${RAIL} :is([data-xm-nav-panel],[data-xm-sidebar-surface])[data-xm-rail-renderer="solid"]::before{background:none!important}}
  `;

