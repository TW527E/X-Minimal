  // One-click post screenshots + Advanced Alt-Screenshot Studio.
  // Posts are cloned with inline computed styles, embedded images/fonts, selective per-post
  // parts, custom themes/borders/layouts (stack, 2-column grid, horizontal row, free canvas),
  // aspect ratio framing, author anonymization, watermarks, and rendered via SVG foreignObject
  // onto a high-DPI PNG/WebP/JPEG canvas without any external service.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],:is(button,[role="button"]):has(use[href^="#icon-more-dots-"]),:is(button,[role="button"]):has(use[href="#icon-logo-grok"]),:is(button,[role="button"]):has(svg[data-icon="icon-logo-grok"]),[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  const SHOT_SOCIAL='[data-testid="socialContext"],[data-testid="replyingTo"],[data-slot$="social-context"],[data-slot$="replying-to"],[id^="_r_"][id$="-social"]';
  const SHOT_QR_LOGOS={
    x:(typeof BRAND_LOGO_PATHS!=='undefined'&&BRAND_LOGO_PATHS.x)||'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
    twitter:(typeof BRAND_LOGO_PATHS!=='undefined'&&BRAND_LOGO_PATHS.twitter)||'M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995c-.376 0-.747-.022-1.112-.065a13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41z',
  };
  function resolveQrLogo(mode){
    if(mode==='none'||mode==='x'||mode==='twitter')return mode;
    return typeof settings!=='undefined'&&settings?.restoreTwitterLogo?'twitter':'x';
  }
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-|caret-|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain($|-)|container-|counter-|view-transition|view-timeline|timeline-|trigger-scope|touch-action|-webkit-tap-highlight-color|-webkit-app-region|-webkit-rtl-ordering|-webkit-locale|-webkit-ruby-position|-webkit-text-decorations-in-effect|-webkit-border-(horizontal|vertical)-spacing|overscroll-behavior|overflow-anchor|scroll-|scrollbar-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline)|border-(start|end)-(start|end)-radius|accent-color|anchor-|app-region|window-drag|break-|page$|orphans|widows|speak|field-sizing|frame-sizing|interactivity|interest-delay|interpolate-size|overlay|reading-|resize|print-color-adjust|forced-color-adjust|color-scheme|dynamic-range-limit|margin-trim|offset-|position-(anchor|area|try|visibility)|ruby-|math-|corner-|row-rule-|column-rule-(inset|break|visibility)|rule-overlap|shape-(image|margin|outside))/;
  const SHOT_SVG_ONLY=/^(?:(?:cx|cy|d|r|rx|ry|x|y)$|fill(?:$|-)|stroke(?:$|-)|flood-|lighting-color|stop-|marker-|clip-rule|color-(?:interpolation|rendering)|dominant-baseline|alignment-baseline|baseline-shift|paint-order|shape-rendering|text-anchor|vector-effect|buffered-rendering)/;
  const SHOT_SVG_CHILD_KEEP=/^(fill($|-)|stroke($|-)|clip-path|clip-rule|mask|opacity|color|display|visibility|transform($|-)|translate|rotate|scale|filter|mix-blend-mode|paint-order|shape-rendering|vector-effect|text-anchor|dominant-baseline|alignment-baseline|font-|letter-spacing|word-spacing|text-decoration|direction)/;
  const SHOT_INHERITED_SET=new Set(['color','direction','fill','fill-opacity','fill-rule','font-family','font-feature-settings','font-kerning','font-optical-sizing','font-size','font-stretch','font-style','font-variant-caps','font-variant-ligatures','font-variant-numeric','font-variation-settings','font-weight','hyphens','letter-spacing','line-height','list-style-image','list-style-position','list-style-type','overflow-wrap','quotes','stroke','stroke-dasharray','stroke-dashoffset','stroke-linecap','stroke-linejoin','stroke-miterlimit','stroke-opacity','stroke-width','tab-size','text-align','text-align-last','text-indent','text-rendering','text-shadow','text-transform','visibility','white-space-collapse','text-wrap-mode','word-break','word-spacing','-webkit-font-smoothing','-webkit-text-fill-color','-webkit-text-stroke-width']);
  const SHOT_UA_OVERRIDE_TAG=/^(a|button|input|textarea|select|pre|code|h[1-6]|table|th|td)$/;
  const SHOT_NO_PSEUDO_TAG=/^(img|br|hr|input|textarea|canvas|video)$/;
  const SHOT_DEFAULTS=new Map();
  let SHOT_META=null;
  function initShotMeta(style){
    const props=[],idx=Object.create(null);
    for(let i=0;i<style.length;i++){
      const name=style[i];
      if(SHOT_IGNORED.test(name))continue;
      idx[name]=props.length;
      props.push(name);
    }
    const html=[],svgChild=[];
    const inherited=new Uint8Array(props.length);
    for(let i=0;i<props.length;i++){
      const name=props[i];
      if(SHOT_INHERITED_SET.has(name))inherited[i]=1;
      if(!SHOT_SVG_ONLY.test(name))html.push(i);
      if(SHOT_SVG_CHILD_KEEP.test(name))svgChild.push(i);
    }
    const g=k=>(k in idx?idx[k]:-1);
    // Gate pairs: [propIdx, gateIdx, skipWhenVal] — skip zero-effect companions when their gate is inactive.
    const gatePairs=[
      ['border-top-color','border-top-style','none'],['border-right-color','border-right-style','none'],
      ['border-bottom-color','border-bottom-style','none'],['border-left-color','border-left-style','none'],
      ['outline-color','outline-style','none'],['outline-offset','outline-style','none'],
      ['column-rule-color','column-rule-style','none'],
      ['text-decoration-color','text-decoration-line','none'],['text-decoration-style','text-decoration-line','none'],['text-decoration-thickness','text-decoration-line','none'],
      ['text-emphasis-color','text-emphasis-style','none'],['text-emphasis-position','text-emphasis-style','none'],
      ['-webkit-text-stroke-color','-webkit-text-stroke-width','0px'],
      ['perspective-origin','perspective','none'],
    ];
    const gateByProp=new Int16Array(props.length).fill(-1);
    const gateSkipVal=new Array(props.length);
    for(const [p,gate,val] of gatePairs){
      const pi=g(p),gi=g(gate);
      if(pi>=0&&gi>=0){gateByProp[pi]=gi;gateSkipVal[pi]=val;}
    }
    const widths=SHOT_WIDTHS.map(([w,l])=>[g(w),g(l)]).filter(([w,l])=>w>=0&&l>=0);
    SHOT_META={
      props,idx,html,svgChild,all:props.map((_,i)=>i),inherited,gateByProp,gateSkipVal,widths,
      iColor:g('color'),iBg:g('background-color'),iTextFill:g('-webkit-text-fill-color'),
      iTrans:g('transform'),iTransl:g('translate'),iRot:g('rotate'),iScale:g('scale'),iTransOrig:g('transform-origin'),
      iOvX:g('overflow-x'),iOvY:g('overflow-y'),iOvClip:g('overflow-clip-margin'),
      iFontFamily:g('font-family'),
    };
    return SHOT_META;
  }
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  const SHOT_COLUMN=598;
  const SHOT_MIN_COLUMN=420;
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const ANON_AVATAR_SVG='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="#64748b"/><circle cx="40" cy="31" r="14" fill="#cbd5e1"/><path d="M16 74c3-16 13-24 24-24s21 8 24 24" fill="#cbd5e1"/></svg>');
  const SHOT_ASPECT_RATIOS={'1:1':1,'4:5':0.8,'16:9':16/9,'9:16':9/16};
  const SHOT_FORMAT_MIME={png:'image/png',webp:'image/webp',jpeg:'image/jpeg'};
  const SHOT_FORMAT_EXT={png:'png',webp:'webp',jpeg:'jpg'};
  const SHOT_CHROME_H=32;
  const SHOT_WM_H=28;

  // Remap cloned neutral foreground/background/border colors when the chosen screenshot card theme
  // has opposite polarity from the live X page (e.g. light card on dark X, or dark card on light X).
  function remapClonedTheme(rootNode,palette,themeDark){
    const parseRgb=v=>{
      const m=v?.match(/^(rgba?\(|color\(srgb\s+)\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/);
      if(!m)return null;
      const factor=m[1].startsWith('color')?255:1;
      return [m[2]*factor,m[3]*factor,m[4]*factor,Number(m[5]??1)];
    };
    const isNeutral=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<36;
    const ownBg=parseRgb(rootNode.style?.backgroundColor);
    const pageDark=(ownBg&&ownBg[3]>0.5&&isNeutral(ownBg[0],ownBg[1],ownBg[2]))
      ?(ownBg[0]+ownBg[1]+ownBg[2])/3<128
      :(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128;
    const walk=(el,keepColors=false)=>{
      if(el.nodeType!==Node.ELEMENT_NODE)return;
      const st=el.style;
      let childKeep=keepColors;
      if(st){
        const bg=parseRgb(st.backgroundColor);
        const bgNeutral=bg?isNeutral(bg[0],bg[1],bg[2]):true;
        const bgLum=bg?(bg[0]+bg[1]+bg[2])/3:-1;
        const keepBg=bg&&bg[3]>=0.4&&(!bgNeutral||(bgLum<50&&bg[3]<0.95));
        if(keepBg)childKeep=true;
        if(!childKeep){
          for(const prop of ['color','webkitTextFillColor','textDecorationColor','fill','stroke']){
            const c=parseRgb(st[prop]);
            if(!c||c[3]<=0.05||!isNeutral(...c))continue;
            const lum=(c[0]+c[1]+c[2])/3;
            st[prop]=(pageDark?lum>175:lum<85)?palette.text:palette.muted;
          }
          if(bg&&bg[3]>0.5&&bgNeutral){
            if((pageDark&&bgLum<45)||(!pageDark&&bgLum>220)){
              st.backgroundColor='transparent';
            }
          }
          for(const side of ['Top','Right','Bottom','Left']){
            const bc=parseRgb(st[`border${side}Color`]);
            if(bc&&bc[3]>0.05&&isNeutral(bc[0],bc[1],bc[2])){
              st[`border${side}Color`]=palette.line;
            }
          }
        }
      }
      for(const child of el.children)walk(child,childKeep);
    };
    if(themeDark!==null&&themeDark!==undefined&&pageDark!==themeDark){
      walk(rootNode);
      // Primary text may match the sandbox iframe's default rgb(0,0,0) and be omitted by inlineStyle().
      rootNode.style.color=palette.text;
      if(rootNode.style.webkitTextFillColor)rootNode.style.webkitTextFillColor=palette.text;
    }
  }

  const DEFAULT_PARTS=Object.freeze({header:true,text:true,media:true,quote:true,metrics:true});

  function hexLuminance(hex){
    if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return 128;
    const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);
    return 0.299*r+0.587*g+0.114*b;
  }

  function resolveAspectFrame(contentW,contentH,aspect){
    const ratio=SHOT_ASPECT_RATIOS[aspect];
    if(!ratio||contentW<=0||contentH<=0)return {width:contentW,height:contentH,offsetX:0,offsetY:0};
    let width=contentW,height=contentH;
    if(contentW/contentH<ratio){
      width=Math.ceil(contentH*ratio);
    }else{
      height=Math.ceil(contentW/ratio);
    }
    return {
      width,
      height,
      offsetX:Math.max(0,Math.round((width-contentW)/2)),
      offsetY:Math.max(0,Math.round((height-contentH)/2)),
    };
  }

  function formatWatermarkText(template,details,anonymize=false){
    if(typeof template!=='string')return '';
    const trimmed=template.trim();
    if(!trimmed)return '';
    const handle=anonymize?'@anonymous':(details.author?`@${details.author}`:'');
    const name=anonymize?'Anonymous':(details.name||'');
    return trimmed
      .replaceAll('{handle}',handle)
      .replaceAll('{name}',name)
      .replaceAll('{date}',details.date||'')
      .trim();
  }

  function screenshotFilename(post,format='png',anonymous=false){
    const ext=SHOT_FORMAT_EXT[format]||'png';
    if(anonymous)return `anonymous_screenshot.${ext}`;
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.${ext}`;
  }

  function quickShotOptions(selection){
    return {
      excerpt:settings.screenshotExcerpt?selection:null,
      thread:settings.screenshotThread,
      fullText:settings.screenshotFullText,
      footer:settings.screenshotFooter,
      qrLogo:settings.screenshotQrLogo,
      theme:settings.screenshotTheme,
      customBg1:settings.screenshotCustomBg1,
      customBg2:settings.screenshotCustomBg2,
      customAngle:settings.screenshotCustomAngle,
      customCard:settings.screenshotCustomCard,
      layout:settings.screenshotLayout,
      aspect:settings.screenshotAspect,
      pad:settings.screenshotPad,
      gap:settings.screenshotGap,
      innerPad:settings.screenshotInnerPad,
      radius:settings.screenshotRadius,
      cardWidth:settings.screenshotWidth,
      shadow:settings.screenshotShadow,
      border:settings.screenshotBorder,
      chrome:settings.screenshotChrome,
      parts:{
        header:settings.screenshotPartHeader,
        text:settings.screenshotPartText,
        media:settings.screenshotPartMedia,
        quote:settings.screenshotPartQuote,
        metrics:settings.screenshotPartMetrics,
      },
      anonymize:settings.screenshotAnonymize,
      scale:settings.screenshotScale,
      format:settings.screenshotFormat,
      watermark:settings.screenshotWatermark,
      watermarkPos:settings.screenshotWatermarkPos,
    };
  }

  function shotScale(width,height,requested){
    const pixels=16000000;
    return Math.min(requested,16000/width,16000/height,Math.sqrt(pixels/(width*height)));
  }

  async function encodeShot(canvas,options){
    const encode=(source,mime,quality)=>new Promise((resolve,reject)=>{
      source.toBlob(blob=>blob?resolve(blob):reject(Error('Failed to export image.')),mime,quality);
    });
    const requested=options.format||'png';
    // Make the lossless clipboard image before applying a JPEG-only matte.
    const png=options.needPng&&requested!=='png'?encode(canvas,'image/png'):null;
    let output=canvas;
    if(requested==='jpeg'){
      output=document.createElement('canvas');
      output.width=canvas.width;output.height=canvas.height;
      const ctx=output.getContext('2d');
      ctx.fillStyle=options.jpegBg||'#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(canvas,0,0);
    }
    const [blob,pngBlob]=await Promise.all([encode(output,SHOT_FORMAT_MIME[requested],requested==='jpeg'?0.93:0.94),png]);
    const format=Object.keys(SHOT_FORMAT_MIME).find(key=>SHOT_FORMAT_MIME[key]===blob.type)||'png';
    return {blob,format,pngBlob:pngBlob||(format==='png'?blob:null)};
  }

  function createShotRenderer({assets:embedded=new Map(),highlight,signal}={}){
    const references=new Set(),families=new Set(),pending=[],inFlight=new Map();
    const aliases=new Map(),reflow=new Set(),autoWidth=new Set(),autoHeight=new Set();
    let currentAlias=null,lastFontFamily='',gateVals=null,gateSeen=null,gateTick=0;
    function aliasFor(key){
      if(!aliases.has(key)){
        const index=aliases.size,code=index<26?String.fromCharCode(65+index):String(index+1);
        const color=['3b82f6','8b5cf6','059669','b45309','be185d'][index%5];
        aliases.set(key,{name:`User ${code}`,handle:`@user_${code.toLowerCase()}`,avatar:ANON_AVATAR_SVG.replace('64748b',color)});
      }
      return aliases.get(key);
    }
    const maskMentions=value=>value.replace(/@([a-z0-9_]{1,15})\b/ig,(_,key)=>aliasFor(key.toLowerCase()).handle);
    let sandbox=null,skipNode=null,anonymizing=false;
    function defaultStyle(element,pseudo){
      const namespace=pseudo?document.documentElement.namespaceURI:element.namespaceURI,name=pseudo?'span':element.localName,key=`${namespace} ${name}`;
      if(SHOT_DEFAULTS.has(key))return SHOT_DEFAULTS.get(key);
      if(!sandbox){
        sandbox=document.createElement('iframe');sandbox.setAttribute('aria-hidden','true');sandbox.tabIndex=-1;
        sandbox.style.cssText='position:fixed;left:-10000px;top:0;width:600px;height:400px;border:0;visibility:hidden';
        document.body.append(sandbox);
      }
      const doc=sandbox.contentDocument,probe=doc.createElementNS(namespace,name);
      let host=doc.body;
      if(namespace===SVG_NS&&name!=='svg'){host=doc.createElementNS(SVG_NS,'svg');doc.body.append(host);}
      host.append(probe);
      const style=sandbox.contentWindow.getComputedStyle(probe);
      const meta=SHOT_META||initShotMeta(style);
      const values=new Array(meta.props.length);
      for(let i=0;i<meta.props.length;i++)values[i]=style.getPropertyValue(meta.props[i]);
      (host===doc.body?probe:host).remove();SHOT_DEFAULTS.set(key,values);return values;
    }
    function inlineStyle(style,base,parentVals,element,pseudo){
      const meta=SHOT_META||initShotMeta(style);
      const {props,inherited,gateByProp,gateSkipVal,widths,iColor,iBg,iTextFill,iTrans,iTransl,iRot,iScale,iTransOrig,iOvX,iOvY,iOvClip,iFontFamily}=meta;
      const isSvg=!pseudo&&element.namespaceURI===SVG_NS;
      const isSvgChild=isSvg&&element.localName!=='svg';
      const indices=isSvg?(isSvgChild?meta.svgChild:meta.all):meta.html;
      const inheritSafe=!pseudo&&!isSvgChild&&!SHOT_UA_OVERRIDE_TAG.test(element.localName);
      const needVals=!pseudo&&!!element.firstElementChild;
      const vals=needVals?new Array(props.length):null;
      if(!gateVals){gateVals=new Array(props.length);gateSeen=new Uint32Array(props.length);}
      const tick=++gateTick;
      const gateVal=gi=>{
        if(gateSeen[gi]!==tick){gateVals[gi]=style.getPropertyValue(props[gi]);gateSeen[gi]=tick;}
        return gateVals[gi];
      };
      // Read the tiny set of gate values once so zero-effect companions can be skipped BEFORE calling getPropertyValue() on them.
      const colorVal=iColor>=0?style.getPropertyValue(props[iColor]):'';
      const bgVal=!isSvgChild&&iBg>=0?style.getPropertyValue(props[iBg]):'';
      const hasBg=!!bgVal&&bgVal!=='rgba(0, 0, 0, 0)'&&bgVal!=='transparent';
      const transVal=iTrans>=0?style.getPropertyValue(props[iTrans]):'none';
      const noTransform=iTransOrig>=0&&transVal==='none'
        &&(iTransl<0||style.getPropertyValue(props[iTransl])==='none')
        &&(iRot<0||style.getPropertyValue(props[iRot])==='none')
        &&(iScale<0||style.getPropertyValue(props[iScale])==='none');
      const noClipMargin=!isSvgChild&&iOvClip>=0&&style.getPropertyValue(props[iOvX])!=='clip'&&style.getPropertyValue(props[iOvY])!=='clip';
      const out=[];
      for(let k=0;k<indices.length;k++){
        const i=indices[k];
        const gi=gateByProp[i];
        if(gi>=0&&gateVal(gi)===gateSkipVal[i])continue;
        if(i===iTransOrig&&noTransform)continue;
        if(i===iOvClip&&noClipMargin)continue;
        const value=i===iColor?colorVal:i===iBg?bgVal:i===iTrans?transVal:style.getPropertyValue(props[i]);
        if(vals&&inherited[i])vals[i]=value;
        if(i===iTextFill&&iColor>=0&&value===colorVal&&(!parentVals||parentVals[iTextFill]===parentVals[iColor]))continue;
        if(inherited[i]){
          const pv=parentVals?parentVals[i]:undefined;
          if(pv!==undefined){
            if(inheritSafe?(value===pv&&!(i===iColor&&hasBg)):(value===pv&&value===base[i]))continue;
          }else if(value===base[i])continue;
        }else if(value===base[i]&&!(i===iBg&&hasBg))continue;
        out.push(`${props[i]}:${value}`);
      }
      if(!isSvgChild){
        for(const [wi,li] of widths){
          const lv=gateVal(li);
          if(lv&&lv!=='none'){
            const wv=style.getPropertyValue(props[wi]);
            if(wv===base[wi])out.push(`${props[wi]}:${wv}`);
          }
        }
      }
      const ff=vals&&iFontFamily>=0&&vals[iFontFamily]?vals[iFontFamily]:style.fontFamily;
      if(ff&&ff!==lastFontFamily){
        lastFontFamily=ff;
        noteFamily(ff);
      }
      return {text:out.join(';'),vals};
    }
    function embed(url){
      if(!url||url.startsWith('data:'))return Promise.resolve(url||'');
      let absolute;
      try{absolute=new URL(url,location.href);}catch{return Promise.resolve('');}
      if(absolute.protocol!=='https:'&&absolute.protocol!=='blob:')return Promise.resolve('');
      if(embedded.has(absolute.href)){
        const cached=embedded.get(absolute.href);
        return typeof cached==='string'?Promise.resolve(cached):cached;
      }
      if(!inFlight.has(absolute.href)){
        const job=fetchImageBlob(absolute.href,signal).then(shrinkImage).then(blobDataURL).then(data=>{
          inFlight.delete(absolute.href);
          if(data)embedded.set(absolute.href,data);
          return data||'';
        },()=>{
          inFlight.delete(absolute.href);
          return '';
        });
        inFlight.set(absolute.href,job);
      }
      return inFlight.get(absolute.href);
    }
    function embedStyle(copy){
      const text=copy.getAttribute('style');
      if(!text||!text.includes('url('))return;
      const urls=[...new Set([...text.matchAll(/url\("([^"]+)"\)/g)].map(match=>match[1]))];
      pending.push(Promise.all(urls.map(embed)).then(data=>{
        let next=copy.getAttribute('style');
        urls.forEach((url,i)=>{next=next.replaceAll(`url("${url}")`,data[i]?`url("${data[i]}")`:'none');});
        copy.setAttribute('style',next);
      }));
    }
    function setImage(copy,url){
      copy.setAttribute('src',BLANK_IMAGE);
      pending.push(embed(url).then(data=>{if(data)copy.setAttribute('src',data);}));
    }
    function pseudo(element,which,parentVals){
      if(element.namespaceURI===SVG_NS||SHOT_NO_PSEUDO_TAG.test(element.localName))return null;
      const style=getComputedStyle(element,which),content=style.content;
      if(!content||content==='none'||content==='normal'||style.display==='none')return null;
      const span=document.createElement('span');
      span.setAttribute('style',inlineStyle(style,defaultStyle(element,true),parentVals,element,true).text);
      const text=content.match(/^"((?:[^"\\]|\\.)*)"$/)?.[1];
      if(text)span.textContent=text.replace(/\\(.)/g,'$1');
      if(anonymizing&&(/profile_images/.test(span.style.backgroundImage)||element.closest(POST_NAME)))return null;
      embedStyle(span);return span;
    }
    function isAvatarImage(node){
      const src=node.currentSrc||node.src||'';
      if(typeof src==='string'&&src.includes('profile_images'))return true;
      return !!node.closest?.('[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],[data-post-avatar],.x-avatar');
    }
    const findHandleInName=nameEl=>[...nameEl.querySelectorAll('a,span')].find(el=>/^@\w+$/.test(el.textContent.trim()))?.textContent.trim().slice(1).toLowerCase()||'';
    function clone(node,parent,anonCtx=null,scopeAlias=null){
      if(node.nodeType===Node.TEXT_NODE){
        if(anonCtx&&!anonCtx.inTime){
          const trimmed=node.data.trim();
          if(!trimmed||trimmed==='·'||trimmed==='•')return document.createTextNode(node.data);
          if(trimmed.startsWith('@')){
            if(anonCtx.handled)return document.createTextNode('');
            anonCtx.handled=true;
            return document.createTextNode(anonCtx.alias.handle);
          }
          if(!anonCtx.named){
            anonCtx.named=true;
            return document.createTextNode(anonCtx.alias.name);
          }
          return document.createTextNode('');
        }
        const clean=value=>anonymizing?maskMentions(value):value;
        if(highlight?.text.contains(node)&&highlight.range.intersectsNode(node)&&!(anonymizing&&node.data.includes('@'))){
          const {range}=highlight;
          const start=node===range.startContainer?range.startOffset:0;
          const end=node===range.endContainer?range.endOffset:node.length;
          if(end>start){
            const span=document.createElement('span');
            span.append(clean(node.data.slice(0,start)),element('span','background:rgba(255,201,0,.48)',clean(node.data.slice(start,end))),clean(node.data.slice(end)));
            return span;
          }
        }
        return document.createTextNode(clean(node.data));
      }
      if(node.nodeType!==Node.ELEMENT_NODE||node.matches(SHOT_SKIP)||skipNode?.(node))return null;
      const style=getComputedStyle(node);
      if(style.display==='none')return null;
      const name=node.localName;
      if(anonCtx&&!anonCtx.inTime&&(name==='svg'||name==='img')&&!isAvatarImage(node))return null;
      let nextAnon=anonCtx,nextScopeAlias=scopeAlias;
      if(anonymizing){
        if(node.matches(QUOTE)){
          const quoteName=[...node.querySelectorAll(POST_NAME)].find(el=>el.closest(QUOTE)===node);
          const quoteHandle=quoteName?findHandleInName(quoteName):'';
          nextScopeAlias=quoteHandle?aliasFor(quoteHandle):aliasFor(node);
        }
        if(node.matches(POST_NAME)){
          const handle=findHandleInName(node);
          nextAnon={alias:handle?aliasFor(handle):(nextScopeAlias||currentAlias),named:false,handled:false,inTime:false};
        }else if(anonCtx&&name==='time')nextAnon={...anonCtx,inTime:true};
      }
      if(anonymizing&&(name==='a'||name==='span'||(name==='div'&&node.getAttribute('role')==='link'))&&!node.matches(POST_NAME)&&!node.querySelector('a,div[role="link"],img,video,canvas,time')){
        let rawMention='';
        const tw=document.createTreeWalker(node,NodeFilter.SHOW_TEXT,{acceptNode:t=>t.parentElement?.closest('svg')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
        for(let t=tw.nextNode();t;t=tw.nextNode())rawMention+=t.data;
        const mentionMatch=rawMention.trim().match(/^@([a-z0-9_]{1,15})$/i);
        if(mentionMatch){
          const copy=document.createElementNS(node.namespaceURI,name);
          for(const attribute of node.attributes){
            if(/^(on|data-)|^(style|srcset|sizes|loading|tabindex|contenteditable|autofocus|title|aria-label|alt)$/i.test(attribute.name))continue;
            if(name==='a'&&attribute.name==='href')continue;
            try{copy.setAttributeNS(attribute.namespaceURI,attribute.name,attribute.value);}catch{}
          }
          let inline=inlineStyle(style,defaultStyle(node),parent,node,false).text;
          if(nextAnon&&!nextAnon.inTime)inline+=';width:auto;max-width:none;min-width:0;height:auto';
          copy.setAttribute('style',inline);
          if(nextAnon&&!nextAnon.inTime){
            if(nextAnon.handled)return document.createTextNode('');
            nextAnon.handled=true;
            copy.textContent=nextAnon.alias.handle;
          }else{
            copy.textContent=aliasFor(mentionMatch[1].toLowerCase()).handle;
          }
          return copy;
        }
      }
      let copy;
      if(name==='video'||name==='canvas'){
        if(anonymizing&&isAvatarImage(node)){
          copy=document.createElement('img');
          copy.setAttribute('style',`${inlineStyle(style,defaultStyle(node),parent,node,false).text};object-fit:cover;opacity:1`);
          copy.src=(nextAnon?.alias||nextScopeAlias||currentAlias).avatar;
          copy.alt='';
          return copy;
        }
        copy=document.createElement('img');
        let source=name==='video'?node.poster:'';
        if(name==='canvas')try{source=node.toDataURL();}catch{}
        if(!source)source=node.closest('[data-testid="videoPlayer"]')?.querySelector('img')?.currentSrc||'';
        copy.setAttribute('style',`${inlineStyle(style,defaultStyle(node),parent,node,false).text};object-fit:${style.objectFit==='fill'?'cover':style.objectFit}`);
        setImage(copy,source);return copy;
      }
      copy=document.createElementNS(node.namespaceURI,name);
      for(const attribute of node.attributes){
        if(/^(on|data-)|^(style|srcset|sizes|loading|tabindex|contenteditable|autofocus)$/i.test(attribute.name))continue;
        if(anonymizing&&(/^(title|aria-label|alt)$/i.test(attribute.name)||name==='a'&&attribute.name==='href'))continue;
        try{copy.setAttributeNS(attribute.namespaceURI,attribute.name,attribute.value);}catch{}
      }
      if(name==='use'){
        const target=(node.getAttribute('href')||node.getAttribute('xlink:href')||'').trim();
        if(target.startsWith('#'))references.add(target.slice(1));
      }
      const styled=inlineStyle(style,defaultStyle(node),parent,node,false);
      let inline=styled.text;
      if(anonymizing&&nextAnon&&!nextAnon.inTime){
        if(node.matches(POST_NAME))inline+=';height:auto';
        else if(name==='a'||name==='span'||name==='div')inline+=';width:auto;max-width:none;min-width:0;height:auto';
      }
      if(reflow.has(node))inline+=';height:auto;min-height:0;flex-basis:auto';
      if(autoWidth.has(node))inline+=';width:auto;max-width:100%';
      if(autoHeight.has(node))inline+=';height:auto';
      if(style.textOverflow==='ellipsis'&&style.whiteSpace==='nowrap'&&node.scrollWidth<=node.clientWidth&&node.scrollHeight<=node.clientHeight+1)inline+=';text-overflow:clip;overflow:visible';
      copy.setAttribute('style',inline);
      if(anonymizing){
        const avatar=(nextAnon?.alias||nextScopeAlias||currentAlias).avatar;
        if(/profile_images/.test(style.backgroundImage)||isAvatarImage(node)&&style.backgroundImage!=='none'){
          copy.style.backgroundImage=`url("${avatar}")`;
        }
        if(name==='img'&&isAvatarImage(node)){
          copy.src=avatar;copy.alt='';copy.style.opacity='1';
          return copy;
        }
        if(name==='image'&&(isAvatarImage(node)||/profile_images/.test(node.getAttribute('href')||node.getAttribute('xlink:href')))){
          copy.setAttribute('href',avatar);copy.removeAttribute('xlink:href');return copy;
        }
      }
      embedStyle(copy);
      if(name==='img'){
        setImage(copy,node.currentSrc||node.src);return copy;
      }
      if(name==='image'&&node.namespaceURI===SVG_NS){
        const href=node.getAttribute('href')||node.getAttribute('xlink:href');
        pending.push(embed(href).then(data=>{copy.setAttribute('href',data||BLANK_IMAGE);copy.removeAttribute('xlink:href');}));
      }
      if(name==='input'||name==='textarea')copy.setAttribute('value',node.value);
      const before=pseudo(node,'::before',styled.vals);if(before)copy.append(before);
      const shift=node.scrollLeft||node.scrollTop?`${-node.scrollLeft}px ${-node.scrollTop}px`:'';
      for(const child of node.childNodes){
        const part=clone(child,styled.vals,nextAnon,nextScopeAlias);if(!part)continue;
        if(shift&&part.nodeType===Node.ELEMENT_NODE)part.style.translate=shift;
        copy.append(part);
      }
      const after=pseudo(node,'::after',styled.vals);if(after)copy.append(after);
      return copy;
    }
    async function fontFaces(){
      const faces=[];
      for(const sheet of document.styleSheets){
        let rules;try{rules=sheet.cssRules;}catch{continue;}
        for(const rule of rules){
          if(!(rule instanceof CSSFontFaceRule))continue;
          const family=rule.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g,'').toLowerCase();
          const url=rule.style.getPropertyValue('src').match(/url\(\s*["']?([^"')]+)["']?\s*\)/)?.[1];
          if(!families.has(family)||!url)continue;
          faces.push(embed(new URL(url,sheet.href||location.href).href).then(data=>{
            if(!data)return '';
            const descriptors=['font-family','font-style','font-weight','font-stretch','unicode-range','font-display'].map(name=>[name,rule.style.getPropertyValue(name)]).filter(([,value])=>value);
            return `@font-face{${descriptors.map(([name,value])=>`${name}:${value}`).join(';')};src:url("${data}")}`;
          }));
        }
      }
      return (await Promise.all(faces)).join('\n');
    }
    function noteFamily(value){for(const family of value.split(','))families.add(family.trim().replace(/^["']|["']$/g,'').toLowerCase());}

    // Build a selective skip predicate for per-post content toggles (header, text, media, quote, metrics).
    function buildPartSkips(article,actions,parts){
      const p={...DEFAULT_PARTS,...parts};
      const blocked=new Set();
      const addAll=selector=>{
        for(const el of article.querySelectorAll(selector)){
          if(el!==article&&ownsPostContent(article,el))blocked.add(el);
        }
      };
      if(!p.header){
        addAll(`${POST_NAME},[id^="_r_"][id$="-time"],[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],[data-post-avatar],.x-avatar`);
        const avatar=findAvatarElement(article);
        if(avatar){
          blocked.add(avatar);
          // Also skip a dedicated thin avatar sidebar column if it contains no tweetText.
          let col=avatar.parentElement;
          while(col&&col!==article&&col.getBoundingClientRect().width<=72&&!col.querySelector(POST_TEXT)){
            blocked.add(col);
            col=col.parentElement;
          }
        }
      }
      if(!p.text){
        addAll(`${POST_TEXT},${SHOW_MORE}`);
      }
      if(!p.media){
        addAll('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-testid="card.layoutLarge.media"],[data-testid="card.layoutSmall.media"]');
        const blockNonQuoteMedia=container=>{
          for(const child of container.children){
            if(child.matches?.(QUOTE)||child.matches?.('[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-slot="link-card"]'))continue;
            if(child.querySelector?.(QUOTE)||child.querySelector?.('[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-slot="link-card"]')){
              blockNonQuoteMedia(child);
            }else if(ownsPostContent(article,child)){
              blocked.add(child);
            }
          }
        };
        for(const el of article.querySelectorAll('[id^="_r_"][id$="-attachments"]')){
          if(!ownsPostContent(article,el))continue;
          if(el.querySelector(QUOTE)||el.querySelector('[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-slot="link-card"]')){
            blockNonQuoteMedia(el);
          }else{
            blocked.add(el);
          }
        }
        for(const img of article.querySelectorAll('img[src*="pbs.twimg.com/media"],img[src*="video_thumb"]')){
          if(!ownsPostContent(article,img))continue;
          const cardHost=img.closest('[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-slot="link-card"]');
          const wrap=img.closest('[data-testid="tweetPhoto"],[data-testid="videoPlayer"]')||(cardHost?img:(img.closest('a')||img));
          if(wrap!==article&&ownsPostContent(article,wrap))blocked.add(wrap);
        }
      }
      if(!p.quote){
        // ownsPostContent() excludes elements inside QUOTE (including QUOTE itself), so collect outermost quote/card boxes directly belonging to this article.
        for(const el of article.querySelectorAll(`${QUOTE},[data-testid="card.wrapper"],[data-slot="xds-link-card"],[data-slot="link-card"]`)){
          if(el===article)continue;
          const ownerArticle=el.parentElement?.closest('article');
          if(ownerArticle&&ownerArticle!==article)continue;
          const parentQuote=el.parentElement?.closest(QUOTE);
          if(parentQuote&&parentQuote!==article)continue;
          blocked.add(el);
        }
      }
      if(!p.metrics){
        if(actions)blocked.add(actions);
        addAll('[data-testid="app-text-transition-container"],a[href$="/analytics"],a[href$="/retweets"],a[href$="/likes"],a[href$="/quotes"]');
      }
      return blocked;
    }

    function measureClonedHeight(node,width){
      const probe=document.createElement('div');
      probe.style.cssText=`position:fixed;left:-10000px;top:0;width:${width}px;visibility:hidden;pointer-events:none;overflow:visible`;
      probe.append(node);
      document.body.append(probe);
      const h=Math.ceil(probe.getBoundingClientRect().height||node.getBoundingClientRect().height);
      probe.remove();
      return Math.max(24,h);
    }

    function copyArticle(article,column,parts,anonymize=false){
      const {actions}=postActionSlot(article);
      const restore=narrow(article,column);
      try{return copyNarrowed(article,actions,parts,anonymize);}finally{restore();}
    }
    function fitColumn(article){
      const restore=narrow(article);
      try{return Math.ceil(article.getBoundingClientRect().width);}finally{restore();}
    }
    function narrow(article,column){
      const live=article.getBoundingClientRect().width;
      if(!column&&live<=SHOT_MIN_COLUMN+1)return ()=>{};
      if(column&&Math.abs(live-column)<=1)return ()=>{};
      const width=article.style.getPropertyValue('width'),widthPriority=article.style.getPropertyPriority('width');
      const max=article.style.getPropertyValue('max-width'),maxPriority=article.style.getPropertyPriority('max-width');
      const set=value=>{article.style.setProperty('width',`${value}px`,'important');article.style.setProperty('max-width',`${value}px`,'important');};
      const start=column||Math.min(SHOT_COLUMN,live);
      set(start);
      if(column)return ()=>restore();
      const photos=mediaPhotosInArticle(article);
      if(photos.length!==1||photos[0].naturalHeight<=photos[0].naturalWidth||article.querySelector(QUOTE+',video,[data-testid="videoPlayer"]'))return restore;
      const fit=contentWidth(article,photos[0]);
      if(fit<start-32)set(Math.max(SHOT_MIN_COLUMN,fit));
      return ()=>restore();
      function restore(){
        if(width)article.style.setProperty('width',width,widthPriority);else article.style.removeProperty('width');
        if(max)article.style.setProperty('max-width',max,maxPriority);else article.style.removeProperty('max-width');
      }
    }
    function contentWidth(article,photo){
      const {actions}=postActionSlot(article),rect=article.getBoundingClientRect();
      let right=0;
      const reach=box=>{if(box.width&&box.height)right=Math.max(right,box.right);};
      const walker=document.createTreeWalker(article,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode:node=>{
        if(node.nodeType===Node.ELEMENT_NODE&&(node.matches(SHOT_SKIP)||actions&&(actions.contains(node)||actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING)))return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }});
      const range=document.createRange();
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(node.nodeType===Node.TEXT_NODE){
          if(!node.data.trim())continue;
          range.selectNodeContents(node);for(const box of range.getClientRects())reach(box);continue;
        }
        if(/^(img|video|canvas|svg)$/.test(node.localName)){reach(node.getBoundingClientRect());continue;}
        if(node.contains(photo))continue;
        const style=getComputedStyle(node);
        if(style.display==='none'||style.visibility==='hidden')continue;
        if(parseFloat(style.borderRightWidth)||style.backgroundImage!=='none'||style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.backgroundColor!=='transparent')reach(node.getBoundingClientRect());
      }
      const text=article.querySelector('[data-testid="tweetText"]')?.getBoundingClientRect();
      const padding=text?Math.max(0,rect.right-text.right):16;
      return right?Math.ceil(right-rect.left+padding):rect.width;
    }
    function copyNarrowed(article,actions,parts,anonymize=false){
      const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
      let bottom=rect.bottom;
      if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
      let height=Math.ceil(bottom-rect.top);
      if(!width||!height)throw Error('Post is not visible on screen.');
      const blocked=buildPartSkips(article,actions,parts);
      if(anonymize){
        currentAlias=aliasFor(postIdentity(article)?.author?.toLowerCase()||article);
        for(const el of article.querySelectorAll(SHOT_SOCIAL))blocked.add(el);
      }
      // Computed heights on the wrappers would otherwise retain removed media.
      for(const el of blocked){
        for(let p=el.parentElement;p&&p!==article;p=p.parentElement)reflow.add(p);
      }
      // Release frozen subpixel widths/heights on non-truncated social banners ("... reposted")
      // and author headers so minor font/DPR differences in SVG foreignObject never wrap or overlap.
      for(const el of article.querySelectorAll(SHOT_SOCIAL)){
        if(blocked.has(el))continue;
        if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)continue;
        const r=el.getBoundingClientRect();
        if(!r.width||!r.height)continue;
        for(let p=el;p&&p!==article;p=p.parentElement){
          const pr=p.getBoundingClientRect();
          const pos=getComputedStyle(p).position;
          if(pos==='absolute'||pos==='fixed')break;
          if(pr.width<=r.width+2)autoWidth.add(p);
          if(pr.height<=r.height+4&&!p.querySelector(`${POST_NAME},${POST_TEXT},img[src*="profile_images"],video`))autoHeight.add(p);
        }
      }
      for(const nameEl of article.querySelectorAll(POST_NAME)){
        if(blocked.has(nameEl))continue;
        const truncated=new Set();
        const nodes=[nameEl,...nameEl.querySelectorAll('div,a,span,time')];
        for(const el of nodes){
          if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).overflowX!=='visible'){
            for(let p=el;p&&p!==nameEl.parentElement;p=p.parentElement)truncated.add(p);
          }
        }
        for(const el of nodes){
          if(truncated.has(el)||!el.textContent.trim())continue;
          const r=el.getBoundingClientRect();
          if(!r.width||!r.height)continue;
          const cs=getComputedStyle(el);
          if(cs.display==='inline'||cs.position==='absolute'||cs.position==='fixed'||cs.flexGrow!=='0'||cs.justifyContent==='space-between')continue;
          if(el===nameEl){
            const pr=el.parentElement?.getBoundingClientRect();
            if(!pr||r.width>=pr.width-2)continue;
          }
          autoWidth.add(el);
        }
      }
      skipNode=node=>{
        if(actions&&!actions.contains(node)&&(actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))return true;
        if(blocked&&blocked.has(node))return true;
        return false;
      };
      anonymizing=!!anonymize;
      const tone=nativeColors();
      try{
        const node=clone(article,null);
        node.style.margin='0';node.style.transform='none';node.style.width=`${width}px`;node.style.boxSizing='border-box';
        if(blocked.size){
          node.style.height='auto';
          node.style.minHeight='0';
          height=measureClonedHeight(node,width);
        }
        return {node,width,height};
      }finally{reflow.clear();autoWidth.clear();autoHeight.clear();skipNode=null;anonymizing=false;tone();}
    }
    function copyElement(element,anonymous){
      const tone=nativeColors();
      anonymizing=anonymous;
      if(anonymous)currentAlias=aliasFor(postIdentity(element.closest('article'))?.author?.toLowerCase()||element);
      let node;try{node=clone(element,null);}finally{anonymizing=false;tone();}
      node.style.margin='0';node.style.transform='none';
      return node;
    }
    function image(url,style){
      const img=document.createElement('img');img.setAttribute('style',style);img.setAttribute('alt','');
      setImage(img,url);return img;
    }
    async function render(frame,width,height,renderOpts={}){
      try{
        const styleSheet=document.createElement('style');frame.prepend(styleSheet);
        let defs;
        if(references.size){
          defs=document.createElementNS(SVG_NS,'svg');defs.setAttribute('style','position:absolute;width:0;height:0;overflow:hidden');
          for(const id of references){const symbol=document.getElementById(id);if(symbol)defs.append(clone(symbol,null)||symbol.cloneNode(true));}
          frame.prepend(defs);
        }
        // Sandbox iframe is only needed during synchronous cloning; drop it before awaiting network fetches.
        sandbox?.remove();sandbox=null;
        styleSheet.textContent=await fontFaces();
        await Promise.all(pending);
        const svgSource=(node,w,h,pixelW=w,pixelH=h)=>{
          const rawMarkup=new XMLSerializer().serializeToString(node);
          const markup=typeof rawMarkup.toWellFormed==='function'?rawMarkup.toWellFormed():rawMarkup.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,'\uFFFD');
          const svg=`<svg xmlns="${SVG_NS}" width="${pixelW}" height="${pixelH}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        };
        if(renderOpts.cards){
          // Serialize the actual, fully embedded card, not a text-only stand-in.
          return {cards:renderOpts.cards.map(({slot,width,height})=>{
            const preview=element('div','position:relative');
            slot.style.left=slot.style.top='0';
            preview.append(styleSheet.cloneNode(true),slot);
            if(defs)preview.prepend(defs.cloneNode(true));
            return {src:svgSource(preview,width,height),width,height};
          })};
        }
        const wantedScale=[1,2,3].includes(renderOpts.scale)?renderOpts.scale:Math.min(3,Math.max(2,devicePixelRatio||1));
        const scale=shotScale(width,height,wantedScale);
        const canvas=document.createElement('canvas');
        canvas.width=Math.max(1,Math.floor(width*scale));canvas.height=Math.max(1,Math.floor(height*scale));
        const source=svgSource(frame,width,height,canvas.width,canvas.height);
        const context=canvas.getContext('2d');
        for(let pass=0;pass<(SAFARI?3:1);pass++){
          const picture=new Image();picture.src=source;
          await picture.decode();
          if(pass)await new Promise(resolve=>setTimeout(resolve,120));
          context.clearRect(0,0,canvas.width,canvas.height);
          context.drawImage(picture,0,0);
        }
        if(renderOpts.preview)return {canvas,width:canvas.width,height:canvas.height,cssWidth:width,cssHeight:height,scale,jpegBg:renderOpts.jpegBg};
        return await encodeShot(canvas,renderOpts);
      }finally{sandbox?.remove();sandbox=null;}
    }
    function dispose(){sandbox?.remove();sandbox=null;}
    return {copyArticle,copyElement,dispose,fitColumn,image,noteFamily,render};
  }

  const SHOW_MORE='[data-testid="tweet-text-show-more-link"]';
  function ownedPart(article,selector){return [...article.querySelectorAll(selector)].find(element=>ownsPostContent(article,element))||null;}

  // Cross-layout (Legacy + XDS) avatar finder
  function findAvatarElement(article){
    return ownedPart(article,'[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],[data-post-avatar],.x-avatar')
      ||ownedPart(article,'a[href^="/"] img[src*="profile_images"]')?.closest('a')
      ||ownedPart(article,'img[src*="profile_images"]');
  }

  // Detect vertical thread connector line above/below an article's avatar (Legacy + XDS).
  function threadLine(article,upward){
    const avatar=findAvatarElement(article);
    if(!avatar)return false;
    const box=avatar.getBoundingClientRect();
    if(!box.width||!box.height)return false;
    const center=(box.left+box.right)/2;
    const scope=article.closest('[data-testid="cellInnerDiv"],li[data-index]')||article;
    for(const line of scope.querySelectorAll('div,span')){
      if(line===article||line.contains(avatar)||avatar.contains(line))continue;
      const rect=line.getBoundingClientRect();
      if(rect.width<=0||rect.width>4||rect.height<4||Math.abs((rect.left+rect.right)/2-center)>8)continue;
      if(article.contains(line)&&!ownsPostContent(article,line))continue;
      if(upward?rect.bottom<=box.top+4:rect.top>=box.bottom-4)return true;
    }
    return false;
  }

  // All top-level timeline articles in the primary column in DOM order.
  function primaryArticles(article){
    const container=article.closest('[data-xm-primary],[data-testid="primaryColumn"],main')||document;
    return [...container.querySelectorAll('article')].filter(a=>a.parentElement?.closest('article')===null&&a.getBoundingClientRect().height>0);
  }

  // Check if `reply` explicitly shows "Replying to @<parentAuthor>" above its body text.
  function hasReplyingToHandle(reply,parentAuthor){
    if(!parentAuthor)return false;
    const handle=`@${parentAuthor.toLowerCase()}`;
    const textEl=ownedPart(reply,POST_TEXT);
    for(const a of reply.querySelectorAll('a[href^="/"]')){
      if(!ownsPostContent(reply,a))continue;
      if(textEl&&textEl.contains(a))continue;
      if(a.textContent.trim().toLowerCase()===handle){
        const ctx=(a.parentElement?.textContent||'').trim();
        if(ctx.length<120&&!/^@/.test(ctx))return true;
      }
    }
    return false;
  }

  // Collect parent posts (including the focal main tweet on /status/<id> pages + thread ancestors
  // on both legacy and XDS timelines), oldest first.
  function threadParents(article){
    const list=primaryArticles(article);
    const idx=list.indexOf(article);
    if(idx<=0)return [];
    const seen=new Set([article]);
    const collected=[];

    const collectThreadChainUp=(startIdx)=>{
      const chain=[];
      let curIdx=startIdx;
      while(curIdx>0&&chain.length<10){
        const cur=list[curIdx];
        const prev=list[curIdx-1];
        if(!prev||seen.has(prev))break;
        const connected=(threadLine(cur,true)&&threadLine(prev,false))
          ||hasReplyingToHandle(cur,postIdentity(prev)?.author);
        if(!connected)break;
        chain.unshift(prev);
        seen.add(prev);
        curIdx--;
      }
      return chain;
    };

    // 1. On /status/<id> detail pages, ALWAYS capture the focal main tweet (and its ancestors)
    //    when screenshotting a reply below it — even across reply composers & sort headers!
    const statusMatch=location.pathname.match(/\/status\/(\d+)/);
    const pageStatusId=statusMatch?statusMatch[1]:'';
    let focalIdx=-1;
    if(pageStatusId){
      focalIdx=list.findIndex(a=>postIdentity(a)?.id===pageStatusId);
    }

    if(focalIdx>=0&&idx>focalIdx){
      const focal=list[focalIdx];
      // Direct sub-thread parents above the clicked reply, stopping before focal.
      const subParents=[];
      let curIdx=idx;
      while(curIdx>focalIdx+1&&subParents.length<6){
        const cur=list[curIdx];
        const prev=list[curIdx-1];
        if(!prev)break;
        const connected=(threadLine(cur,true)&&threadLine(prev,false))
          ||hasReplyingToHandle(cur,postIdentity(prev)?.author);
        if(!connected)break;
        subParents.unshift(prev);
        seen.add(prev);
        curIdx--;
      }
      // Ancestors above the focal main tweet.
      const focalAncestors=[];
      if(!seen.has(focal)){
        seen.add(focal);
        focalAncestors.push(...collectThreadChainUp(focalIdx),focal);
      }
      collected.push(...focalAncestors,...subParents);
      return collected;
    }

    // 2. Standard upward thread chain (focal tweet's ancestors, or home/profile reply chain).
    collected.push(...collectThreadChainUp(idx));
    return collected;
  }

  function showMoreButton(article){
    const control=ownedPart(article,SHOW_MORE);
    return control&&(control.localName==='button'||control.getAttribute('role')==='button')?control:null;
  }
  function expandPost(article){
    const button=showMoreButton(article);
    if(!button)return Promise.resolve(false);
    return new Promise(resolve=>{
      let timer=0;
      const observer=new MutationObserver(()=>{if(!button.isConnected)finish();});
      function finish(){observer.disconnect();clearTimeout(timer);setTimeout(()=>resolve(true),60);}
      observer.observe(article,{childList:true,subtree:true});
      timer=setTimeout(finish,3000);
      button.click();
    });
  }
  function postSelection(article){
    const selection=getSelection();
    if(!selection||selection.isCollapsed||!selection.rangeCount)return null;
    const range=selection.getRangeAt(0),text=ownedPart(article,POST_TEXT);
    if(!text||!text.contains(range.startContainer)||!text.contains(range.endContainer))return null;
    return {range:range.cloneRange(),text};
  }
  function postDetails(article){
    const identity=postIdentity(article),names=ownedPart(article,POST_NAME);
    const name=(names?.querySelector('a')?.textContent||'').trim()||identity?.author||'';
    const time=ownedPart(article,'time[datetime]')?.getAttribute('datetime');
    const lang=typeof activeLang==='function'?activeLang():'en';
    const date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleDateString(lang,{year:'numeric',month:'long',day:'numeric'}):'';
    const text=(ownedPart(article,POST_TEXT)?.textContent||'').replace(/\s+/g,' ').trim();
    const avatarSrc=findAvatarElement(article)?.querySelector?.('img')?.currentSrc||ownedPart(article,'img[src*="profile_images"]')?.currentSrc||'';
    const hasVideo=!!ownedPart(article,'video,[data-testid="videoPlayer"],[data-testid="videoComponent"]');
    const photoCount=[...article.querySelectorAll('[data-testid="tweetPhoto"] img,img[src*="pbs.twimg.com/media"]')].filter(img=>ownsPostContent(article,img)).length;
    return {...identity,name,date,text,avatarSrc,hasVideo,photoCount,url:identity?`https://x.com/${identity.author}/status/${identity.id}`:''};
  }
  function shotPalette(article,themeKey='auto',cfg={}){
    const vars=getComputedStyle(root),text=ownedPart(article,POST_TEXT)||ownedPart(article,`${POST_NAME} span`)||article;
    const tone=nativeColors();
    let nativeColor='',nativeFont='';
    try{
      const computed=getComputedStyle(text);
      nativeColor=computed.color;
      nativeFont=computed.fontFamily;
    }finally{tone();}
    const pageDark=(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128;
    const baseBg=`rgb(${themeRGB.join(',')})`;
    const nativeText=nativeColor||(pageDark?'#e7e9ea':'#0f1419');
    const style={color:nativeText,fontFamily:nativeFont};
    const framed=!!((cfg.pad>0)||cfg.shadow||cfg.border||(cfg.aspect&&cfg.aspect!=='auto'));

    if(themeKey==='custom'){
      const c1=/^#[0-9a-f]{6}$/i.test(cfg.customBg1||'')?cfg.customBg1:'#4f46e5';
      const c2=/^#[0-9a-f]{6}$/i.test(cfg.customBg2||'')?cfg.customBg2:'#ec4899';
      const angle=Number.isFinite(cfg.customAngle)?Math.max(0,Math.min(360,cfg.customAngle)):135;
      const canvas=c1.toLowerCase()===c2.toLowerCase()?c1:`linear-gradient(${angle}deg,${c1} 0%,${c2} 100%)`;
      const avgLum=(hexLuminance(c1)+hexLuminance(c2))/2;
      const cardTone=cfg.customCard==='light'?'light':cfg.customCard==='dark'?'dark':(pageDark?'dark':'light');
      const cardPreset=cardTone==='dark'?SHOT_THEMES.dark:SHOT_THEMES.light;
      return {
        canvas,background:cardPreset.card,text:cardPreset.text,font:style.fontFamily,
        muted:cardPreset.muted,line:cardPreset.line,
        border:cardTone==='dark'?'rgb(255 255 255 / .18)':'rgb(255 255 255 / .45)',
        shadow:cardTone==='dark'?'0 24px 56px rgb(0 0 0 / .55)':'0 22px 54px rgb(15 23 42 / .32)',
        cardDark:cardTone==='dark',transparent:false,canvasLight:avgLum>165,
      };
    }

    const preset=SHOT_THEMES[themeKey];
    if(preset){
      if(preset.transparent){
        return {
          canvas:'transparent',background:baseBg,text:nativeText,font:style.fontFamily,
          muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',
          line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
          border:preset.border,shadow:preset.shadow,
          cardDark:null,transparent:true,canvasLight:!pageDark,
        };
      }
      return {
        canvas:preset.canvas,background:preset.card,text:preset.text,font:style.fontFamily,
        muted:preset.muted,line:preset.line,border:preset.border,shadow:preset.shadow,
        cardDark:preset.dark,transparent:false,canvasLight:!!preset.canvasLight,
      };
    }

    const autoCanvas=framed?(pageDark?'#080a0e':'#eef2f6'):baseBg;
    return {
      canvas:autoCanvas,background:baseBg,text:nativeText,font:style.fontFamily,
      muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',
      line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
      border:pageDark?'rgb(255 255 255 / .14)':'rgb(15 20 25 / .12)',
      shadow:pageDark?'0 18px 46px rgb(0 0 0 / .5)':'0 16px 40px rgb(15 20 25 / .14)',
      cardDark:null,transparent:false,canvasLight:!pageDark,
    };
  }
  function element(tag,style,text){const node=document.createElement(tag);node.setAttribute('style',style);if(text)node.textContent=text;return node;}
  function shotChromeBar(palette,width){
    const bar=element('div',`width:${width}px;height:${SHOT_CHROME_H}px;box-sizing:border-box;padding:0 14px;display:flex;align-items:center;gap:7px;background:${palette.background};border-bottom:1px solid ${palette.line}`);
    for(const color of ['#ff5f56','#ffbd2e','#27c93f']){
      bar.append(element('span',`display:block;width:11px;height:11px;border-radius:50%;background:${color};box-shadow:inset 0 0 0 0.5px rgb(0 0 0 / .16)`));
    }
    return bar;
  }
  function shotWatermarkBar(text,pos,palette,width,top,padX){
    const justify=pos==='bl'?'flex-start':pos==='bc'?'center':'flex-end';
    const color=palette.canvasLight?'rgb(15 20 25 / .62)':'rgb(255 255 255 / .82)';
    const shadow=palette.canvasLight?'none':'0 1px 3px rgb(0 0 0 / .35)';
    const bar=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_WM_H}px;box-sizing:border-box;padding:0 ${Math.max(14,padX)}px;display:flex;align-items:center;justify-content:${justify};font-family:${palette.font};font-size:12px;font-weight:700;letter-spacing:.02em;color:${color};text-shadow:${shadow}`);
    bar.append(element('span','white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%',text));
    return bar;
  }
  function buildQrSvg(url,qrLogo='auto'){
    const logo=resolveQrLogo(qrLogo);
    const wantLogo=logo==='x'||logo==='twitter';
    const grid=wantLogo?(qrMatrix(url,'H')||qrMatrix(url,'Q')||qrMatrix(url,'M')):qrMatrix(url,'M');
    if(!grid)return null;
    const n=grid.length;
    let cut=0,cutStart=0;
    if(wantLogo&&n>=21){
      cut=Math.max(5,Math.min(Math.floor(n*0.26),n-16));
      if(cut%2===0)cut--;
      cutStart=(n-cut)/2;
    }
    const svg=document.createElementNS(SVG_NS,'svg'),path=document.createElementNS(SVG_NS,'path');
    svg.setAttribute('viewBox',`0 0 ${n} ${n}`);svg.setAttribute('width','72');svg.setAttribute('height','72');svg.setAttribute('shape-rendering','crispEdges');
    let d='';
    grid.forEach((row,y)=>row.forEach((dark,x)=>{
      if(!dark)return;
      if(cut&&x>=cutStart&&x<cutStart+cut&&y>=cutStart&&y<cutStart+cut)return;
      d+=`M${x} ${y}h1v1h-1z`;
    }));
    path.setAttribute('d',d);path.setAttribute('fill','#000');svg.append(path);
    if(cut){
      const badge=document.createElementNS(SVG_NS,'g');
      badge.setAttribute('shape-rendering','geometricPrecision');
      const pad=0.35,bg=document.createElementNS(SVG_NS,'rect');
      bg.setAttribute('x',String(cutStart+pad));bg.setAttribute('y',String(cutStart+pad));
      bg.setAttribute('width',String(cut-pad*2));bg.setAttribute('height',String(cut-pad*2));
      bg.setAttribute('rx',(cut*0.22).toFixed(2));bg.setAttribute('fill','#fff');
      const mark=document.createElementNS(SVG_NS,'path');
      const iconSize=cut*0.74,iconPos=(n-iconSize)/2,scale=iconSize/24;
      mark.setAttribute('d',SHOT_QR_LOGOS[logo]);
      mark.setAttribute('fill',logo==='twitter'?'#1d9bf0':'#0f1419');
      mark.setAttribute('transform',`translate(${iconPos.toFixed(3)} ${iconPos.toFixed(3)}) scale(${scale.toFixed(5)})`);
      badge.append(bg,mark);
      svg.append(badge);
    }
    return svg;
  }
  const SHOT_FOOTER=112;
  function shotFooter(details,palette,width,top,padding,anonymize=false,qrLogo='auto'){
    const shownName=anonymize?'Anonymous':details.name;
    const shownAuthor=anonymize?'anonymous':details.author;
    const qrSvg=!anonymize&&details.url?buildQrSvg(details.url,qrLogo):null;
    const footer=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_FOOTER}px;box-sizing:border-box;padding:16px ${padding}px;border-top:1px solid ${palette.line};display:flex;align-items:center;gap:16px;font-family:${palette.font};color:${palette.text};background:${palette.background}`);
    const info=element('div','flex:1;min-width:0;display:flex;flex-direction:column;gap:6px');
    info.append(
      element('div','font-size:15px;line-height:20px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere',anonymize?details.text.replace(/@\w+/g,'@anonymous'):details.text),
      element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[shownName,shownAuthor&&`@${shownAuthor}`].filter(Boolean).join(' ')+(details.date?` · ${details.date}`:'')),
      element('div',`font-size:12px;line-height:16px;color:${palette.muted}`,qrSvg?'QR · x.com':'x.com')
    );
    footer.append(info);
    if(qrSvg){
      const box=element('div','flex:none;width:80px;height:80px;box-sizing:border-box;padding:4px;border-radius:8px;background:#fff');
      box.append(qrSvg);footer.append(box);
    }
    return footer;
  }

  function arrangeFreePositions(rects,{pad=0,gap=0,leftOnly=false,minColW=0}={}){
    const stepGap=Math.max(20,gap);
    const colW=Math.max(minColW,...rects.map(r=>r.width||0));
    const stepX=colW+stepGap;
    let col0Y=pad,col1Y=pad;
    for(const r of rects){
      if(!r.manual||!Number.isFinite(r.x)||!Number.isFinite(r.y))continue;
      if(r.x<pad+colW)col0Y=Math.max(col0Y,r.y+r.height+stepGap);
      if(r.x+r.width>pad+stepX)col1Y=Math.max(col1Y,r.y+r.height+stepGap);
    }
    return rects.map(r=>{
      if(r.manual&&Number.isFinite(r.x)&&Number.isFinite(r.y))return {x:r.x,y:r.y};
      const col=!leftOnly&&col0Y>col1Y?1:0;
      const x=pad+col*stepX,y=col===0?col0Y:col1Y;
      if(col===0)col0Y+=r.height+stepGap;
      else col1Y+=r.height+stepGap;
      return {x,y};
    });
  }

  function frameShot(renderer,content,contentW,contentH,details,parts,palette,cfg){
    const pad=cfg.pad||0;
    const anonymous=!!cfg.anonymize||parts?.header===false;
    if(parts?.text===false)details={...details,text:''};
    const wm=cfg.watermarkPos&&cfg.watermarkPos!=='off'?formatWatermarkText(cfg.watermark,details,anonymous):'';
    const wmSpace=wm&&pad<SHOT_WM_H+6?SHOT_WM_H+6:0;
    const footerH=cfg.footer?SHOT_FOOTER:0;
    const {width,height,offsetX,offsetY}=resolveAspectFrame(contentW,contentH+wmSpace+footerH,cfg.aspect);
    const frame=element('div',`position:relative;width:${width}px;height:${height}px;overflow:hidden;background:${palette.canvas}`);
    content.setAttribute('style',`position:absolute;left:${offsetX}px;top:${offsetY}px;width:${contentW}px;height:${contentH}px`);
    frame.append(content);
    if(wm)frame.append(shotWatermarkBar(wm,cfg.watermarkPos,palette,width,height-footerH-SHOT_WM_H-4,pad));
    if(footerH)frame.append(shotFooter(details,palette,width,height-footerH,Math.max(16,pad),anonymous,cfg.qrLogo));
    renderer.noteFamily(palette.font);
    return renderer.render(frame,width,height,{...cfg,jpegBg:palette.canvasLight?'#ffffff':'#0f1419'});
  }

  // Unified composer supporting stack, 2-column grid, horizontal row, free canvas, themes,
  // custom gradients, aspect ratio framing, window chrome, anonymization, watermarks, and per-post parts.
  async function composePosts(items,main,cfg={}){
    const renderer=createShotRenderer(cfg);
    try{
      const theme=cfg.theme||'auto';
      const layout=cfg.layout||'stack';
      const aspect=cfg.aspect||'auto';
      const pad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const gap=Number.isFinite(cfg.gap)?cfg.gap:0;
      const innerPad=Number.isFinite(cfg.innerPad)?Math.max(0,Math.min(24,cfg.innerPad)):0;
      const radius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const shadowOn=!!cfg.shadow;
      const borderOn=!!cfg.border;
      const chromeOn=cfg.chrome==='dots';
      const chromeH=chromeOn?SHOT_CHROME_H:0;
      const anonymize=!!cfg.anonymize;
      const palette=shotPalette(main,theme,{...cfg,pad,shadow:shadowOn,border:borderOn,aspect});
      const forcedWidth=Number.isFinite(cfg.cardWidth)&&cfg.cardWidth>0?cfg.cardWidth:0;
      const postItems=items.filter(it=>it.article);
      const column=forcedWidth||(postItems.length>1?Math.max(...postItems.map(it=>renderer.fitColumn(it.article))):0);

      const copies=items.map(it=>{
        const scale=Number.isFinite(it.scale)&&it.scale>0?Math.max(0.35,Math.min(2.5,it.scale)):1;
        if(it.customSrc){
          const cw=Math.max(40,Math.round(it.customW||320)),ch=Math.max(40,Math.round(it.customH||240));
          const imgNode=renderer.image(it.customSrc,`display:block;width:${cw}px;height:${ch}px;object-fit:cover`);
          return {node:imgNode,width:cw,height:ch,cardW:cw,cardH:ch,x:it.x,y:it.y,scale,isCustom:true};
        }
        const c=renderer.copyArticle(it.article,it.width||column,it.parts,anonymize);
        if(palette.cardDark!==null)remapClonedTheme(c.node,palette,palette.cardDark);
        if(innerPad>0||palette.cardDark!==null)c.node.style.backgroundColor='transparent';
        return {
          ...c,
          cardW:c.width+innerPad*2,
          cardH:c.height+innerPad*2+chromeH,
          x:it.x,
          y:it.y,
          scale,
          isCustom:false,
        };
      });

      const cardDecor=cardRadius=>[
        `background:${palette.background}`,
        `border-radius:${cardRadius}px`,
        borderOn?`outline:1px solid ${palette.border};outline-offset:-1px`:'',
        shadowOn?`box-shadow:${palette.shadow}`:'',
        'overflow:hidden',
        'box-sizing:border-box',
      ].filter(Boolean).join(';');

      const buildCardSlot=(copy,left,top,applyScale=false)=>{
        const s=applyScale&&copy.scale&&copy.scale!==1?copy.scale:1;
        const sw=Math.max(40,Math.round(copy.cardW*s)),sh=Math.max(40,Math.round(copy.cardH*s));
        if(copy.isCustom){
          const slot=element('div',`position:absolute;left:${Math.round(left)}px;top:${Math.round(top)}px;width:${sw}px;height:${sh}px;border-radius:${radius}px;${borderOn?`outline:1px solid ${palette.border};outline-offset:-1px;`:''}${shadowOn?`box-shadow:${palette.shadow};`:''}overflow:hidden;box-sizing:border-box`);
          copy.node.style.width=`${sw}px`;copy.node.style.height=`${sh}px`;
          slot.append(copy.node);
          return slot;
        }
        const inner=element('div',`position:absolute;left:${s===1?Math.round(left):0}px;top:${s===1?Math.round(top):0}px;width:${copy.cardW}px;height:${copy.cardH}px;${cardDecor(radius)}${s!==1?`;transform:scale(${s});transform-origin:top left`:''}`);
        if(chromeOn)inner.append(shotChromeBar(palette,copy.cardW));
        const body=element('div',`position:absolute;left:${innerPad}px;top:${chromeH+innerPad}px;width:${copy.width}px;height:${copy.height}px`);
        body.append(copy.node);
        inner.append(body);
        if(s===1)return inner;
        const wrap=element('div',`position:absolute;left:${Math.round(left)}px;top:${Math.round(top)}px;width:${sw}px;height:${sh}px;overflow:visible`);
        wrap.append(inner);
        return wrap;
      };

      const content=element('div','');
      let contentW=0,contentH=0;

      const mainParts=items.find(it=>it.article===main)?.parts;
      // Freeze identity & metadata synchronously BEFORE awaiting any async image/font fetches.
      const details=postDetails(main);
      if(cfg.freeEdit){
        const cards=copies.map(copy=>({slot:buildCardSlot(copy,0,0,false),width:copy.cardW,height:copy.cardH}));
        renderer.noteFamily(palette.font);
        const out=await renderer.render(content,0,0,{cards});
        return {...out,palette,details,mainParts};
      }
      if(layout==='free'){
        const dims=copies.map(c=>({w:Math.max(40,Math.round(c.cardW*(c.scale||1))),h:Math.max(40,Math.round(c.cardH*(c.scale||1)))}));
        const useStored=!cfg.reflowFree&&copies.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y));
        const positions=useStored
          ?copies.map(c=>({x:c.x,y:c.y}))
          :arrangeFreePositions(copies.map((c,i)=>({x:c.x,y:c.y,width:dims[i].w,height:dims[i].h,manual:!!items[i]?.manual})),{pad,gap,leftOnly:!!cfg.leftOnly});
        let maxRight=0,maxBottom=0;
        copies.forEach((copy,i)=>{
          const {x,y}=positions[i];
          content.append(buildCardSlot(copy,x,y,true));
          maxRight=Math.max(maxRight,x+dims[i].w);
          maxBottom=Math.max(maxBottom,y+dims[i].h);
        });
        contentW=Math.max(400,Math.ceil(maxRight+pad));
        contentH=Math.max(200,Math.ceil(maxBottom+pad));
      }else if(layout==='grid'&&copies.length>1){
        const colW=Math.max(...copies.map(c=>c.cardW));
        const colY=[pad,pad];
        copies.forEach(copy=>{
          const col=colY[0]<=colY[1]?0:1;
          const x=pad+col*(colW+gap);
          const y=colY[col];
          content.append(buildCardSlot(copy,x,y));
          colY[col]=y+copy.cardH+gap;
        });
        contentW=pad*2+colW*2+gap;
        contentH=Math.max(colY[0],colY[1])-gap+pad;
      }else if(layout==='row'&&copies.length>1){
        let x=pad,maxH=0;
        copies.forEach((copy,i)=>{
          content.append(buildCardSlot(copy,x,pad));
          x+=copy.cardW+(i<copies.length-1?gap:0);
          maxH=Math.max(maxH,copy.cardH);
        });
        contentW=x+pad;
        contentH=maxH+pad*2;
      }else{
        const colW=Math.max(...copies.map(c=>c.cardW));
        contentW=colW+pad*2;
        let y=pad;
        copies.forEach((copy,i)=>{
          const x=pad+Math.round((colW-copy.cardW)/2);
          content.append(buildCardSlot(copy,x,y));
          y+=copy.cardH+(i<copies.length-1?gap:0);
        });
        contentH=y+pad;
      }

      const out=await frameShot(renderer,content,contentW,contentH,details,mainParts,palette,cfg);
      return out&&typeof out==='object'?{...out,details}:out;
    }finally{renderer.dispose();}
  }

  async function shootExcerpt(article,{range,text},cfg){
    const renderer=createShotRenderer(cfg);
    try{
      const outerPad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const innerPad=Number.isFinite(cfg.innerPad)?Math.max(0,Math.min(24,cfg.innerPad)):0;
      const cardRadius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const chromeOn=cfg.chrome==='dots';
      const chromeH=chromeOn?SHOT_CHROME_H:0;
      const anonymize=!!cfg.anonymize;
      const aspect=cfg.aspect||'auto';
      const palette=shotPalette(article,cfg.theme||'auto',{...cfg,pad:outerPad,shadow:!!cfg.shadow,border:!!cfg.border,aspect});
      const details=postDetails(article);
      const box=text.getBoundingClientRect(),style=getComputedStyle(text);
      const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.3||20;
      const rects=[...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);
      if(!rects.length)throw Error('Selected text is not visible.');
      const first=Math.max(box.top,Math.min(...rects.map(rect=>rect.top))-3),last=Math.min(box.bottom,Math.max(...rects.map(rect=>rect.bottom))+3);
      const lines=[];
      const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT);
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        if(!node.data.trim())continue;
        const whole=document.createRange();whole.selectNodeContents(node);
        for(const rect of whole.getClientRects()){
          if(rect.width<1||!rect.height||rect.bottom<=box.top||rect.top>=box.bottom)continue;
          const line=lines.find(line=>Math.abs(line.top-rect.top)<lineHeight/2);
          if(line){line.top=Math.min(line.top,rect.top);line.bottom=Math.max(line.bottom,rect.bottom);}else lines.push({top:rect.top,bottom:rect.bottom});
        }
      }
      lines.sort((a,b)=>a.top-b.top);
      const above=lines.filter(line=>line.bottom<=first+4).slice(-2),below=lines.filter(line=>line.top>=last-4).slice(0,2);
      const top=Math.max(box.top,above.length?Math.min(first,above[0].top-3):first);
      const bottom=Math.min(box.bottom,below.length?Math.max(last,below.at(-1).bottom+3):last);
      const fadeTop=first-top,fadeBottom=bottom-last,height=Math.ceil(bottom-top),textWidth=Math.ceil(box.width);
      const padding=28+innerPad,cardW=textWidth+padding*2,header=cfg.parts?.header===false?0:40,gap=header?20:0;
      const cardH=chromeH+padding+header+gap+height+padding;
      const contentW=cardW+outerPad*2,contentH=cardH+outerPad*2;
      const frame=element('div','');
      const card=element('div',`position:absolute;left:${outerPad}px;top:${outerPad}px;width:${cardW}px;height:${cardH}px;overflow:hidden;background:${palette.background};border-radius:${cardRadius}px;${cfg.border?`outline:1px solid ${palette.border};outline-offset:-1px;`:''}${cfg.shadow?`box-shadow:${palette.shadow};`:''}`);
      if(chromeOn)card.append(shotChromeBar(palette,cardW));
      const author=element('div',`position:absolute;left:${padding}px;top:${chromeH+padding}px;width:${textWidth}px;height:${header}px;display:flex;align-items:center;gap:12px;font-family:${palette.font};color:${palette.text}`);
      const avatar=findAvatarElement(article)?.querySelector?.('img')||ownedPart(article,'img[src*="profile_images"]');
      if(anonymize){
        const anonImg=document.createElement('img');
        anonImg.setAttribute('style','width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none');
        anonImg.setAttribute('alt','');
        anonImg.setAttribute('src',ANON_AVATAR_SVG);
        author.append(anonImg);
      }else if(header&&avatar){
        author.append(renderer.image(avatar.currentSrc||avatar.src,'width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none'));
      }
      const names=element('div','min-width:0;display:flex;flex-direction:column');
      const shownName=anonymize?'Anonymous':details.name;
      const shownAuthor=anonymize?'anonymous':details.author;
      names.append(
        element('div','font-size:15px;line-height:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',shownName),
        element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[shownAuthor&&`@${shownAuthor}`,details.date].filter(Boolean).join(' · '))
      );
      author.append(names);
      const fade=`linear-gradient(to bottom,transparent 0,#000 ${fadeTop}px,#000 ${height-fadeBottom}px,transparent ${height}px)`;
      const view=element('div',`position:absolute;left:${padding}px;top:${chromeH+padding+header+gap}px;width:${textWidth}px;height:${height}px;overflow:hidden;-webkit-mask-image:${fade};mask-image:${fade}`);
      const copy=renderer.copyElement(text,anonymize);
      if(palette.cardDark!==null)remapClonedTheme(copy,palette,palette.cardDark);
      copy.style.position='absolute';copy.style.left='0';copy.style.top=`${box.top-top}px`;copy.style.width=`${textWidth}px`;
      view.append(copy);
      if(header)card.append(author);
      card.append(view);frame.append(card);
      const out=await frameShot(renderer,frame,contentW,contentH,{...details,text:range.toString()},cfg.parts,palette,cfg);
      return out&&typeof out==='object'?{...out,details}:out;
    }finally{renderer.dispose();}
  }

  function primaryArticleForOptions(article,options){
    if(options?.items?.length){
      return options.items.find(it=>it.article===article)?.article||options.items.find(it=>it.article)?.article||article;
    }
    return article;
  }

  async function capturePost(article,options){
    if(options.excerpt)return shootExcerpt(article,options.excerpt,options);
    if(options.items&&options.items.length){
      if(options.fullText)for(const it of options.items)if(it.article)await expandPost(it.article);
      return composePosts(options.items,primaryArticleForOptions(article,options),options);
    }
    const articles=options.thread?[...threadParents(article),article]:[article];
    if(options.fullText)for(const post of articles)await expandPost(post);
    const parts=options.parts?{...DEFAULT_PARTS,...options.parts}:DEFAULT_PARTS;
    return composePosts(articles.map(post=>({article:post,parts})),article,options);
  }

  function fetchImageBlob(url,signal){
    return fetch(url,{credentials:'omit',mode:'cors',signal}).then(response=>{if(!response.ok)throw Error(response.status);return response.blob();}).catch(err=>{
      if(signal?.aborted)throw err;
      return new Promise((resolve,reject)=>{
        if(typeof GM_xmlhttpRequest!=='function'||!url.startsWith('https:')){reject(Error('fetch failed'));return;}
        let req;
        const onAbort=()=>{try{req?.abort?.();}catch{}reject(new DOMException('Aborted','AbortError'));};
        signal?.addEventListener('abort',onAbort,{once:true});
        req=GM_xmlhttpRequest({method:'GET',url,responseType:'blob',anonymous:true,timeout:20000,
          onload:response=>{signal?.removeEventListener('abort',onAbort);response.status===200&&response.response?resolve(response.response):reject(Error(response.status));},
          onerror:e=>{signal?.removeEventListener('abort',onAbort);reject(e);},
          ontimeout:e=>{signal?.removeEventListener('abort',onAbort);reject(e);}});
      });
    });
  }
  const SAFARI=/^((?!chrome|chromium|crios|fxios|android).)*safari/i.test(navigator.userAgent);
  async function shrinkImage(blob){
    const MAX=2048;
    if(!/^image\/(jpeg|png|webp)$/.test(blob.type)||typeof createImageBitmap!=='function')return blob;
    let bitmap;try{bitmap=await createImageBitmap(blob);}catch{return blob;}
    const ratio=MAX/Math.max(bitmap.width,bitmap.height);
    if(ratio>=1){bitmap.close?.();return blob;}
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(bitmap.width*ratio);canvas.height=Math.round(bitmap.height*ratio);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
    return await new Promise(resolve=>canvas.toBlob(out=>resolve(out||blob),blob.type,0.92));
  }
  function nativeColors(){
    const tone=root.getAttribute('data-xm-reading');
    if(tone===null)return ()=>{};
    root.removeAttribute('data-xm-reading');
    return ()=>root.setAttribute('data-xm-reading',tone);
  }
  function blobDataURL(blob){
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
  }
  function saveScreenshot(blob,name){
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=name;link.style.display='none';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }

  // Collect candidate posts around `article` for the Advanced Screenshot Studio.
  function collectStudioCandidates(article,defaultParts=DEFAULT_PARTS,extraLimit=6){
    const parents=threadParents(article);
    const statusMatch=location.pathname.match(/\/status\/(\d+)/);
    const pageStatusId=statusMatch?statusMatch[1]:'';
    const all=primaryArticles(article);
    const baseSet=new Set([...parents,article]);
    const extras=[];
    const idx=all.indexOf(article);
    if(idx>=0){
      for(let i=Math.max(0,idx-3);i<Math.min(all.length,idx+extraLimit);i++){
        if(!baseSet.has(all[i])&&extras.length<extraLimit)extras.push(all[i]);
      }
    }
    const list=[...parents,article,...extras];
    return list.map((node,index)=>{
      const info=postDetails(node);
      const isMain=!!(pageStatusId&&info.id===pageStatusId)||(parents.length>0&&node===parents[0]);
      const isCurrent=node===article;
      return {
        uid:`p${index}`,
        article:node,
        info,
        included:baseSet.has(node),
        isMain,
        isCurrent,
        parts:{...DEFAULT_PARTS,...defaultParts},
        x:null,
        y:null,
      };
    });
  }

  function createPostScreenshot(getEnabled){
    const ACTION='[data-xm-screenshot]';
    const ICON_CAMERA='M9.4 4h5.2l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.9l1.5-2Zm1 2-1.5 2H4v10h16V8h-4.9l-1.5-2h-3.2ZM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';

    let activeStudioShadow=null,activeStudioFinish=null,lastStudioStyle=null;

    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function reset(button){
      if(button.disabled)return;
      button.removeAttribute('data-xm-download-error');button.removeAttribute('data-xm-shot-result');setIcon(button,ICON_CAMERA);
      const title=`${t('actScreenshot')} · ${t('screenshotNote')}`;
      const output=button.querySelector('.xm-media-result');
      if(button.title!==title)button.title=title;
      if(button.getAttribute('aria-label')!==t('actScreenshot'))button.setAttribute('aria-label',t('actScreenshot'));
      if(output.textContent)output.textContent='';
    }
    async function copyImage(blob){
      if(!navigator.clipboard?.write||typeof ClipboardItem!=='function')return Promise.reject(Error('unsupported'));
      return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
    }

    // =========================================================================
    // Advanced Screenshot Studio (Alt+Click on screenshot button)
    // =========================================================================
    function openStudio(anchor,article,initialOptions,selection){
      return new Promise(resolve=>{
        if(activeStudioFinish)activeStudioFinish(null);
        document.getElementById('xm-shot-studio')?.remove();
        const hostEl=document.createElement('div');
        hostEl.id='xm-shot-studio';
        const sRoot=hostEl.attachShadow({mode:'closed'});
        activeStudioShadow=sRoot;

        const baseParts={...DEFAULT_PARTS,...(initialOptions.parts||{})};
        const candidates=collectStudioCandidates(article,baseParts,6);
        let nextCandidateId=candidates.length;
        const threadParentSet=new Set(threadParents(article));

        const state={
          mode:initialOptions.excerpt&&selection?'excerpt':(initialOptions.thread&&candidates.filter(c=>c.included).length>1?'thread':'single'),
          theme:initialOptions.theme||'auto',
          customBg1:initialOptions.customBg1||'#4f46e5',
          customBg2:initialOptions.customBg2||'#ec4899',
          customAngle:Number.isFinite(initialOptions.customAngle)?initialOptions.customAngle:135,
          customCard:initialOptions.customCard||'auto',
          layout:initialOptions.layout||'stack',
          aspect:initialOptions.aspect||'auto',
          pad:Number.isFinite(initialOptions.pad)?initialOptions.pad:0,
          gap:Number.isFinite(initialOptions.gap)?initialOptions.gap:0,
          innerPad:Number.isFinite(initialOptions.innerPad)?initialOptions.innerPad:0,
          radius:Number.isFinite(initialOptions.radius)?initialOptions.radius:0,
          cardWidth:Number.isFinite(initialOptions.cardWidth)?initialOptions.cardWidth:0,
          shadow:!!initialOptions.shadow,
          border:!!initialOptions.border,
          chrome:initialOptions.chrome==='dots'?'dots':'none',
          footer:!!initialOptions.footer,
          qrLogo:['auto','x','twitter','none'].includes(initialOptions.qrLogo)?initialOptions.qrLogo:'auto',
          fullText:!!initialOptions.fullText,
          anonymize:!!initialOptions.anonymize,
          scale:[1,2,3].includes(initialOptions.scale)?initialOptions.scale:2,
          format:SHOT_FORMAT_MIME[initialOptions.format]?initialOptions.format:'png',
          watermark:typeof initialOptions.watermark==='string'?initialOptions.watermark:'',
          watermarkPos:['off','bl','bc','br'].includes(initialOptions.watermarkPos)?initialOptions.watermarkPos:'br',
          freePreview:false,
          excerptMark:false,
          snapGrid:true,
          zoom:0, // 0 = Fit, >0 = explicit zoom factor (e.g. 0.5, 1, 1.5)
          stageBg:'checker', // 'checker' | 'light' | 'dark'
          selectedUid:candidates.find(c=>c.isCurrent)?.uid||candidates[0]?.uid||'',
        };
        if(state.mode==='single'){
          for(const c of candidates)c.included=c.isCurrent;
        }

        function effectiveCardWidth(){
          if(state.cardWidth>0)return state.cardWidth;
          const live=Math.ceil(article.getBoundingClientRect().width||SHOT_COLUMN);
          return Math.min(SHOT_COLUMN,Math.max(SHOT_MIN_COLUMN,live));
        }
        function autoArrangeFree(leftOnly=false){
          const inc=candidates.filter(c=>c.included);
          const positions=arrangeFreePositions(
            inc.map(c=>({x:c.x,y:c.y,width:c.card?.width||0,height:c.card?.height||0,manual:!!c.manual})),
            {pad:state.pad,gap:state.gap,leftOnly,minColW:effectiveCardWidth()+state.innerPad*2}
          );
          inc.forEach((c,i)=>{c.x=positions[i].x;c.y=positions[i].y;});
        }

        function applyPresetToState(presetKey){
          const p=SHOT_PRESETS[presetKey];
          if(!p)return;
          state.theme=p.theme;
          if(state.layout!=='free')state.layout=p.layout;
          state.aspect=p.aspect;
          state.pad=p.pad;
          state.gap=p.gap;
          state.innerPad=p.innerPad;
          state.radius=p.radius;
          state.cardWidth=p.width;
          state.shadow=p.shadow;
          state.border=p.border;
          state.chrome=p.chrome;
          for(const c of candidates){
            c.parts={
              header:p.partHeader,
              text:p.partText,
              media:p.partMedia,
              quote:p.partQuote,
              metrics:p.partMetrics,
            };
          }
          Object.assign(baseParts,candidates[0].parts);
          syncSlidersFromState();
          syncStudioUI();
          schedulePreview();
        }

        function loadStyle(qOpts){
          state.theme=qOpts.theme;
          state.customBg1=qOpts.customBg1;
          state.customBg2=qOpts.customBg2;
          state.customAngle=qOpts.customAngle;
          state.customCard=qOpts.customCard;
          state.layout=qOpts.layout;
          state.freePreview=false;
          state.aspect=qOpts.aspect;
          state.pad=qOpts.pad;
          state.gap=qOpts.gap;
          state.innerPad=qOpts.innerPad;
          state.radius=qOpts.radius;
          state.cardWidth=qOpts.cardWidth;
          state.shadow=qOpts.shadow;
          state.border=qOpts.border;
          state.chrome=qOpts.chrome;
          state.footer=qOpts.footer;
          state.qrLogo=['auto','x','twitter','none'].includes(qOpts.qrLogo)?qOpts.qrLogo:'auto';
          state.fullText=qOpts.fullText;
          state.anonymize=qOpts.anonymize;
          state.scale=qOpts.scale;
          state.format=qOpts.format;
          state.watermark=qOpts.watermark;
          state.watermarkPos=qOpts.watermarkPos;
          Object.assign(baseParts,qOpts.parts);
          for(const c of candidates)c.parts={...baseParts};
          syncSlidersFromState();
          syncStudioUI();
          schedulePreview();
        }

        function saveStateToQuickDefaults(){
          if(typeof commit!=='function')return false;
          const sel=candidates.find(c=>c.uid===state.selectedUid&&c.included)||candidates.find(c=>c.included)||candidates[0];
          const p=sel?sel.parts:DEFAULT_PARTS;
          const ok=commit({
            ...settings,
            screenshotTheme:state.theme,
            screenshotCustomBg1:state.customBg1,
            screenshotCustomBg2:state.customBg2,
            screenshotCustomAngle:state.customAngle,
            screenshotCustomCard:state.customCard,
            screenshotLayout:state.layout==='free'?settings.screenshotLayout:state.layout,
            screenshotAspect:state.aspect,
            screenshotPad:state.pad,
            screenshotGap:state.gap,
            screenshotInnerPad:state.innerPad,
            screenshotRadius:state.radius,
            screenshotWidth:state.cardWidth,
            screenshotShadow:state.shadow,
            screenshotBorder:state.border,
            screenshotChrome:state.chrome,
            screenshotFooter:state.footer,
            screenshotQrLogo:state.qrLogo,
            screenshotFullText:state.fullText,
            screenshotPartHeader:!!p.header,
            screenshotPartText:!!p.text,
            screenshotPartMedia:!!p.media,
            screenshotPartQuote:!!p.quote,
            screenshotPartMetrics:!!p.metrics,
            screenshotAnonymize:state.anonymize,
            screenshotScale:state.scale,
            screenshotFormat:state.format,
            screenshotWatermark:state.watermark,
            screenshotWatermarkPos:state.watermarkPos,
          });
          if(ok){
            const st=q('#studio-status');
            if(st)st.textContent=t('shotSavedQuick');
          }
          return ok;
        }

        sRoot.innerHTML=`<style>
          :host{all:initial;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans JP","Noto Sans KR",sans-serif;color:var(--xm-text,#0f1419);color-scheme:var(--xm-scheme,light)}
          *{box-sizing:border-box}
          button,input{font:inherit;color:inherit}
          button{cursor:pointer}
          [hidden]{display:none!important}
          .backdrop{position:fixed;inset:0;z-index:2147483060;background:rgb(0 0 0 / .58);display:flex;align-items:center;justify-content:center;padding:16px}
          .shell{width:min(1220px,97vw);height:min(860px,94vh);background:var(--xm-panel,#ffffff);color:var(--xm-text,#0f1419);border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:16px;box-shadow:0 28px 80px rgb(0 0 0 / .45);display:flex;flex-direction:column;overflow:hidden}
          .top{height:50px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 14px 0 16px;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .top h2{margin:0;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px}
          .top-actions{display:flex;align-items:center;gap:6px}
          .xbtn{width:30px;height:30px;border:0;border-radius:8px;background:transparent;display:grid;place-items:center;font-size:16px}
          .xbtn:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
          .main{flex:1;min-height:0;display:grid;grid-template-columns:364px minmax(0,1fr);position:relative}
          .side{overflow-y:auto;padding:12px 13px 20px;border-right:1px solid color-mix(in srgb,currentColor 10%,transparent);display:flex;flex-direction:column;gap:13px;overscroll-behavior:contain;scrollbar-width:thin}
          .sec-title{margin:0 0 6px;font-size:11px;font-weight:800;letter-spacing:.04em;color:var(--xm-muted,#536471);display:flex;align-items:center;justify-content:space-between;gap:6px}
          .sec-actions{display:inline-flex;align-items:center;gap:4px}
          .preset-bar{display:flex;flex-wrap:wrap;gap:5px}
          .preset-btn{height:26px;padding:0 9px;border:1px solid color-mix(in srgb,currentColor 15%,transparent);border-radius:7px;background:color-mix(in srgb,currentColor 3%,transparent);font-size:11.5px;font-weight:600;color:var(--xm-text,#0f1419)}
          .preset-btn:hover{border-color:#1d9bf0;background:rgb(29 155 240 / .12)}
          .seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:8px;background:color-mix(in srgb,currentColor 7%,transparent)}
          .seg button{height:27px;border:0;border-radius:6px;background:transparent;font-size:11.5px;font-weight:600;color:var(--xm-muted,#536471);padding:0 5px;white-space:nowrap}
          .seg button[aria-pressed=true]{background:var(--xm-panel,#fff);color:var(--xm-text,#0f1419);font-weight:700;box-shadow:0 1px 3px rgb(0 0 0 / .16)}
          .seg button:disabled{opacity:.4;cursor:default}
          .swatches{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
          .swatch{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 4px;border:1.5px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:8px;background:transparent;font-size:10.5px;font-weight:600;min-width:0}
          .swatch>span:last-child{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
          .swatch[aria-pressed=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .12)}
          .sw-chip{width:100%;height:20px;border-radius:5px;border:1px solid rgb(128 128 128 / .25)}
          .sw-chip.checker{background:repeating-conic-gradient(rgb(128 128 128 / .25) 0% 25%,transparent 0% 50%) 50%/8px 8px}
          .custom-box{margin-top:8px;padding:8px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:9px;background:color-mix(in srgb,currentColor 2.5%,transparent);display:flex;flex-direction:column;gap:8px}
          .color-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
          .color-field{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px;font-weight:600}
          .color-field input[type=color]{width:34px;height:24px;padding:1px;border:1px solid color-mix(in srgb,currentColor 20%,transparent);border-radius:6px;background:transparent;cursor:pointer}
          .plist{display:flex;flex-direction:column;gap:5px}
          .pitem{display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:8px;background:color-mix(in srgb,currentColor 2.5%,transparent);cursor:pointer}
          .pitem[data-selected=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .1)}
          .pitem[data-over=true]{border-color:#1d9bf0;box-shadow:0 0 0 2px rgb(29 155 240 / .22)}
          .pitem input[type=checkbox]{margin:0;flex:none;width:15px;height:15px;accent-color:#1d9bf0}
          .pmeta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
          .phead{display:flex;align-items:center;gap:4px;font-size:12px;font-weight:700;flex-wrap:wrap}
          .phead .badge{font-size:10px;padding:1px 5px;border-radius:4px;background:rgb(29 155 240 / .16);color:#1d9bf0;font-weight:700}
          .phead .mbadge{font-size:10px;padding:1px 4px;border-radius:4px;background:color-mix(in srgb,currentColor 9%,transparent);color:var(--xm-muted,#536471);font-weight:600}
          .psnip{font-size:11px;color:var(--xm-muted,#536471);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .pmove{width:22px;height:22px;padding:0;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:5px;background:color-mix(in srgb,currentColor 8%,transparent);color:var(--xm-text,#e7e9ea);font-size:11px;font-weight:700;display:grid;place-items:center}
          .pmove:disabled{opacity:.35;cursor:default}
          .load-more{margin-top:6px;width:100%;height:26px;border:1px dashed color-mix(in srgb,currentColor 20%,transparent);border-radius:7px;background:transparent;font-size:11.5px;font-weight:600;color:var(--xm-muted,#536471)}
          .load-more:hover{border-color:#1d9bf0;color:#1d9bf0}
          .chips{display:flex;flex-wrap:wrap;gap:5px}
          .chip{height:27px;padding:0 9px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:999px;background:transparent;font-size:11.5px;font-weight:600;color:var(--xm-muted,#536471)}
          .chip[aria-pressed=true]{background:rgb(29 155 240 / .14);border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .mini{height:24px;padding:0 8px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:6px;background:transparent;font-size:11px;font-weight:600;color:var(--xm-muted,#536471);white-space:nowrap}
          .mini:hover{border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .mini[aria-pressed=true]{background:rgb(29 155 240 / .16);border-color:#1d9bf0;color:#1d9bf0}
          .mini.accent{border-color:rgb(29 155 240 / .45);color:#1d9bf0;background:rgb(29 155 240 / .08)}
          .mini.accent:hover{background:rgb(29 155 240 / .16)}
          .sl{display:grid;grid-template-columns:1fr auto;gap:3px 8px;align-items:center;margin-bottom:8px}
          .sl span{font-size:12px;font-weight:600}
          .sl-right{display:inline-flex;align-items:center;gap:5px}
          .sl output{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--xm-muted,#536471)}
          .sl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:#1d9bf0}
          .text-inp{width:100%;height:30px;padding:0 9px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:7px;background:color-mix(in srgb,currentColor 3%,var(--xm-panel,#fff));font-size:12px}
          .text-inp:focus{outline:none;border-color:#1d9bf0}
          .sub-row{display:flex;flex-direction:column;gap:6px;margin-top:6px}
          .stage-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;background:repeating-conic-gradient(color-mix(in srgb,currentColor 5%,transparent) 0% 25%,transparent 0% 50%) 50%/18px 18px}
          .stage-wrap[data-bg=light]{background:#eef2f6}
          .stage-wrap[data-bg=dark]{background:#0b0e14}
          .stage-bar{flex:none;min-height:40px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 10px;padding:6px 12px;border-bottom:1px solid color-mix(in srgb,currentColor 8%,transparent);background:color-mix(in srgb,var(--xm-panel,#fff) 90%,transparent);font-size:11.5px;color:var(--xm-muted,#536471)}
          .stage-group{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
          .dim-pill{padding:2px 7px;border-radius:999px;background:color-mix(in srgb,currentColor 7%,transparent);font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--xm-text,#0f1419)}
          .stage{flex:1;min-height:0;overflow:auto;display:flex;align-items:safe center;justify-content:safe center;padding:24px;position:relative;overscroll-behavior:contain}
          #preview-img{flex:none;height:auto;box-shadow:0 12px 36px rgb(0 0 0 / .24);display:block;transition:opacity .12s ease}
          .stage-wrap[data-loading=true] #preview-img{opacity:.62}
          #preview-img.drawing{touch-action:none;cursor:crosshair}
          #shot-tools{justify-content:flex-start;gap:5px}
          #tool-list{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap}
          .tool-sep{width:1px;height:16px;background:color-mix(in srgb,currentColor 16%,transparent);margin:0 2px;flex:none}
          #tool-swatches{display:inline-flex;align-items:center;gap:4px}
          .sw-dot{width:16px;height:16px;padding:0;border-radius:50%;border:1.5px solid color-mix(in srgb,currentColor 26%,transparent);flex:none}
          .sw-dot[aria-pressed=true]{outline:2px solid #1d9bf0;outline-offset:1px}
          .sw-dot:disabled{opacity:.35;cursor:default}
          #tool-color{width:24px;height:22px;padding:1px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:5px;background:transparent;cursor:pointer}
          #tool-size{width:70px;margin:0;accent-color:#1d9bf0}
          #tool-size-out{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;min-width:28px;color:var(--xm-muted,#536471)}
          #tool-text{width:155px;height:24px}
          #tool-inline-text{position:absolute;z-index:10;min-width:110px;max-width:340px;padding:2px 6px;border:1.5px solid #1d9bf0;border-radius:6px;background:rgb(255 255 255 / .92);font-weight:700;outline:none;box-shadow:0 4px 14px rgb(0 0 0 / .22)}
          .stage[data-drop=true]{outline:2px dashed #1d9bf0;outline-offset:-8px}
          .mini:disabled,.side[inert]{opacity:.48;cursor:default}
          #tool-lock{position:absolute;z-index:1;top:12px;left:12px;width:min(340px,calc(100% - 24px));padding:10px 12px;font-size:12px;font-weight:600;border:1px solid #1d9bf0;border-radius:8px;background:var(--xm-panel,#fff);box-shadow:0 4px 16px #0002}
          @media(max-width:880px){
            .main{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) 58%}
            .stage-bar{overflow-x:auto;scrollbar-width:thin;flex-wrap:nowrap;white-space:nowrap}
            .stage-group{flex-wrap:nowrap}
            .shortcut-hint,.top h2{display:none}
            .top{justify-content:flex-end;overflow-x:auto}
            .top-actions{max-width:100%}
            .foot{padding:6px;gap:4px}
            .btn{padding:0 7px}
          }
          #free-board-wrap{flex:none;position:relative}
          #free-board{position:absolute;top:0;left:0;box-shadow:0 12px 36px rgb(0 0 0 / .28);user-select:none;transform-origin:top left}
          .free-card{position:absolute;cursor:grab;border-radius:12px;box-sizing:border-box;display:flex;flex-direction:column;overflow:visible;touch-action:none;will-change:transform}
          .free-card[data-selected=true]{outline:2px solid #1d9bf0}
          .free-card:active{cursor:grabbing;outline:2px solid #1d9bf0}
          .free-card img{display:block;width:100%;height:100%;pointer-events:none;border-radius:inherit}
          .free-card .fc-coords{display:none;position:absolute;left:8px;bottom:8px;font-size:12px;padding:3px 6px;border-radius:5px;background:#111c;color:white;font-variant-numeric:tabular-nums;pointer-events:none}
          .free-card:active .fc-coords,.free-card[data-resizing=true] .fc-coords{display:block}
          .free-card .fc-resize{position:absolute;right:-6px;bottom:-6px;width:18px;height:18px;border-radius:50%;border:2px solid #1d9bf0;background:#fff;cursor:nwse-resize;box-shadow:0 2px 6px rgb(0 0 0 / .28);opacity:0;transition:opacity .12s;touch-action:none}
          .free-card:hover .fc-resize,.free-card[data-selected=true] .fc-resize,.free-card[data-resizing=true] .fc-resize{opacity:1}
          .free-card .fc-del{position:absolute;top:-8px;right:-8px;width:22px;height:22px;padding:0;border-radius:50%;border:1.5px solid #fff;background:#ef3340;color:#fff;font-size:12px;font-weight:800;display:grid;place-items:center;box-shadow:0 2px 6px rgb(0 0 0 / .28);opacity:0;transition:opacity .12s}
          .free-card:hover .fc-del,.free-card[data-selected=true] .fc-del{opacity:1}
          .foot{flex:none;min-height:54px;display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding:8px 16px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .btn{height:34px;padding:0 13px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:8px;background:var(--xm-panel,#fff);font-size:12.5px;font-weight:700}
          .btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
          .btn.primary{background:#1d9bf0;border-color:#1d9bf0;color:#fff}
          .btn.primary:hover{background:#1a8cd8}
          .btn:disabled{opacity:.45;cursor:default}
          .spacer{flex:1}
          .preview-status{font-size:12px;color:var(--xm-muted,#536471)}
          .shortcut-hint{font-size:11px;color:var(--xm-muted,#536471);opacity:.78}
        </style>
        <div class="backdrop" id="backdrop">
          <div class="shell" role="dialog" aria-modal="true" aria-label="${t('shotStudioTitle')}">
            <div class="top">
              <h2>${t('shotStudioTitle')}</h2>
              <div class="top-actions">
                <button type="button" class="mini" id="btn-last-style" ${lastStudioStyle?'':'hidden'}>${t('shotRestoreLast')}</button>
                <button type="button" class="mini" id="btn-load-quick" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotLoadQuick')}</button>
                <button type="button" class="mini accent" id="btn-save-quick" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotSaveQuick')}</button>
                <button type="button" class="xbtn" id="close-x" data-lg-cursor="highlight" data-lg-cursor-radius="8" aria-label="${t('shotCancel')}">✕</button>
              </div>
            </div>
            <div class="main">
              <span id="tool-lock" role="status" hidden>${t('toolLock')}</span>
              <div class="side">
                <div>
                  <div class="sec-title"><span>${t('shotPresets')}</span></div>
                  <div class="preset-bar" id="preset-bar">
                    <button type="button" class="preset-btn" data-preset="native">${t('shotPresetNative')}</button>
                    <button type="button" class="preset-btn" data-preset="card">${t('shotPresetCard')}</button>
                    <button type="button" class="preset-btn" data-preset="vibrant">${t('shotPresetVibrant')}</button>
                    <button type="button" class="preset-btn" data-preset="editorial">${t('shotPresetEditorial')}</button>
                    <button type="button" class="preset-btn" data-preset="transparent">${t('shotPresetTransparent')}</button>
                  </div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotMode')}</span></div>
                  <div class="seg" id="mode-seg">
                    <button type="button" data-mode="thread">${t('shotModeThread')}</button>
                    <button type="button" data-mode="single">${t('shotModeSingle')}</button>
                    <button type="button" data-mode="excerpt" ${selection?'':'disabled'}>${t('shotModeExcerpt')}</button>
                  </div>
                  <div class="seg" id="excerpt-seg" hidden>
                    <button type="button" data-excerpt="crop">${t('shotExcerptCrop')}</button>
                    <button type="button" data-excerpt="mark">${t('shotExcerptMark')}</button>
                  </div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotStyle')}</span></div>
                  <div class="swatches" id="theme-grid"></div>
                  <div class="custom-box" id="custom-theme-box" hidden>
                    <div class="color-row">
                      <label class="color-field"><span>${t('shotCustomBg1')}</span><input type="color" id="inp-bg1"></label>
                      <label class="color-field"><span>${t('shotCustomBg2')}</span><input type="color" id="inp-bg2"></label>
                    </div>
                    <label class="sl" style="margin-bottom:2px"><span>${t('shotCustomAngle')}</span><output id="out-angle"></output><input type="range" id="sl-angle" min="0" max="360" step="15"></label>
                    <div>
                      <div class="sec-title" style="margin-bottom:4px"><span>${t('shotCustomCard')}</span></div>
                      <div class="seg" id="custom-card-seg">
                        <button type="button" data-ccard="auto">${t('toneAuto')}</button>
                        <button type="button" data-ccard="light">${t('cardToneLight')}</button>
                        <button type="button" data-ccard="dark">${t('cardToneDark')}</button>
                      </div>
                    </div>
                  </div>
                </div>
                <div id="layout-sec">
                  <div class="sec-title"><span>${t('shotLayout')}</span></div>
                  <div class="seg" id="layout-seg">
                    <button type="button" data-layout="stack">${t('layoutStack')}</button>
                    <button type="button" data-layout="grid">${t('layoutGrid')}</button>
                    <button type="button" data-layout="row">${t('layoutRow')}</button>
                    <button type="button" data-layout="free">${t('layoutFree')}</button>
                  </div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotAspect')}</span></div>
                  <div class="seg" id="aspect-seg">
                    <button type="button" data-aspect="auto">${t('aspectAuto')}</button>
                    <button type="button" data-aspect="1:1">1:1</button>
                    <button type="button" data-aspect="4:5">4:5</button>
                    <button type="button" data-aspect="16:9">16:9</button>
                    <button type="button" data-aspect="9:16">9:16</button>
                  </div>
                </div>
                <div id="posts-sec">
                  <div class="sec-title">
                    <span>${t('shotPosts')}</span>
                    <span class="sec-actions">
                      <button type="button" class="mini" id="sel-thread">${t('shotSelectThread')}</button>
                      <button type="button" class="mini" id="sel-all">${t('shotSelectAll')}</button>
                      <button type="button" class="mini" id="sel-current">${t('shotSelectCurrent')}</button>
                    </span>
                  </div>
                  <div class="plist" id="post-list"></div>
                  <button type="button" class="load-more" id="load-more-posts" hidden>+ ${t('shotLoadMore')}</button>
                </div>
                <div id="parts-sec">
                  <div class="sec-title">
                    <span id="parts-title">${t('shotParts')}</span>
                    <button type="button" class="mini" id="apply-all-parts">${t('shotApplyAll')}</button>
                  </div>
                  <div class="chips" id="parts-chips"></div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotEdge')}</span></div>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotPad')}</span><output id="out-pad"></output><input type="range" id="sl-pad" min="0" max="80" step="2" data-lg-cursor="off"></label>
                  <label class="sl" id="row-gap" data-lg-cursor="off"><span>${t('shotGap')}</span><output id="out-gap"></output><input type="range" id="sl-gap" min="0" max="40" step="2" data-lg-cursor="off"></label>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotInnerPad')}</span><output id="out-innerpad"></output><input type="range" id="sl-innerpad" min="0" max="24" step="2" data-lg-cursor="off"></label>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotRadius')}</span><output id="out-radius"></output><input type="range" id="sl-radius" min="0" max="32" step="2" data-lg-cursor="off"></label>
                  <div class="sl" id="row-width" data-lg-cursor="off">
                    <label for="sl-width">${t('shotWidth')}</label>
                    <span class="sl-right"><button type="button" class="mini" id="btn-width-auto">${t('shotWidthAuto')}</button><output id="out-width"></output></span>
                    <input type="range" id="sl-width" min="380" max="760" step="10" data-lg-cursor="off">
                  </div>
                  <div class="chips" id="edge-chips"></div>
                  <div class="sub-row" id="qrlogo-row" style="margin-top:8px" hidden>
                    <div class="sec-title" style="margin:0"><span>${t('shotQrLogo')}</span></div>
                    <div class="seg" id="qrlogo-seg">
                      <button type="button" data-qrlogo="auto">${t('qrLogoAuto')}</button>
                      <button type="button" data-qrlogo="x">X</button>
                      <button type="button" data-qrlogo="twitter">Twitter</button>
                      <button type="button" data-qrlogo="none">${t('qrLogoNone')}</button>
                    </div>
                  </div>
                  <div id="shot-notes" class="preview-status"></div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotOutput')}</span></div>
                  <div class="sub-row">
                    <div class="seg" id="scale-seg">
                      <button type="button" data-scale="1">1x</button>
                      <button type="button" data-scale="2">2x</button>
                      <button type="button" data-scale="3">3x</button>
                    </div>
                    <div class="seg" id="format-seg">
                      <button type="button" data-format="png">PNG</button>
                      <button type="button" data-format="webp">WebP</button>
                      <button type="button" data-format="jpeg">JPEG</button>
                    </div>
                    <input type="text" class="text-inp" id="inp-watermark" aria-label="${t('shotWatermark')}" placeholder="${t('shotWatermarkHint')}">
                    <div class="seg" id="wmpos-seg">
                      <button type="button" data-wmpos="off">${t('wmOff')}</button>
                      <button type="button" data-wmpos="bl">${t('wmLeft')}</button>
                      <button type="button" data-wmpos="bc">${t('wmCenter')}</button>
                      <button type="button" data-wmpos="br">${t('wmRight')}</button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="stage-wrap" id="stage-wrap" data-bg="checker">
                <div class="stage-bar">
                  <div class="stage-group">
                    <span id="stage-label">${t('shotPreview')}</span>
                    <span class="dim-pill" id="dim-pill" hidden></span>
                  </div>
                  <div class="stage-group">
                    <span class="stage-group" id="free-tools" hidden>
                      <button type="button" class="mini" id="btn-free-mode">${t('shotFreePreview')}</button>
                      <button type="button" class="mini accent" id="btn-free-add-img">${t('shotAddImage')}</button>
                      <button type="button" class="mini" id="btn-snap-grid" aria-pressed="true">${t('shotSnapGrid')}</button>
                      <button type="button" class="mini" id="btn-align-left">${t('shotAlignLeft')}</button>
                      <button type="button" class="mini" id="reset-free">${t('shotResetFree')}</button>
                    </span>
                    <span class="stage-group" id="zoom-tools">
                      <button type="button" class="mini" id="zoom-out">−</button>
                      <button type="button" class="mini" id="zoom-fit" aria-pressed="true">${t('shotZoomFit')}</button>
                      <button type="button" class="mini" id="zoom-100">100%</button>
                      <button type="button" class="mini" id="zoom-in">+</button>
                    </span>
                    <span class="stage-group">
                      <button type="button" class="mini" data-stage-bg="checker" aria-pressed="true">${t('shotBgChecker')}</button>
                      <button type="button" class="mini" data-stage-bg="light">${t('shotBgLight')}</button>
                      <button type="button" class="mini" data-stage-bg="dark">${t('shotBgDark')}</button>
                    </span>
                    <button type="button" class="mini" id="refresh-preview">${t('shotRefresh')}</button>
                  </div>
                </div>
                <div class="stage-bar" id="shot-tools" role="group" aria-label="${t('toolHint')}">
                  <span id="tool-list"></span>
                  <span class="tool-sep"></span>
                  <span id="tool-swatches"></span>
                  <input id="tool-color" type="color" value="#ef3340" aria-label="${t('toolColor')}" title="${t('toolColor')}">
                  <input id="tool-size" type="range" min="1" max="24" value="5" aria-label="${t('toolSize')}" title="${t('toolSize')}">
                  <output id="tool-size-out">5px</output>
                  <button type="button" class="mini" id="tool-fill" aria-pressed="false" hidden>${t('toolFill')}</button>
                  <input id="tool-text" type="text" class="text-inp" maxlength="160" placeholder="${t('toolTextPrompt')}" aria-label="${t('toolText')}" hidden>
                  <input id="tool-image-file" type="file" accept="image/*" hidden>
                  <span class="tool-sep"></span>
                  <button type="button" class="mini" id="tool-delete" disabled>${t('toolDelete')}</button>
                  <button type="button" class="mini" id="tool-undo" disabled>↶ ${t('shotUndo')}</button>
                  <button type="button" class="mini" id="tool-redo" disabled>↷ ${t('shotRedo')}</button>
                  <button type="button" class="mini" id="tool-clear" disabled>${t('toolClear')}</button>
                </div>
                <div class="stage" id="stage" data-lg-cursor="off">
                  <canvas id="preview-img" aria-label="${t('shotPreview')}"></canvas>
                  <input id="tool-inline-text" type="text" maxlength="160" placeholder="${t('toolTextPrompt')}" aria-label="${t('toolText')}" hidden>
                  <div id="free-board-wrap" hidden><div id="free-board"></div></div>
                </div>
              </div>
            </div>
            <div class="foot">
              <span class="preview-status" id="studio-status"></span>
              <span class="shortcut-hint">${t('shotShortcutsHint')}</span>
              <span class="spacer"></span>
              <button type="button" class="btn" id="act-cancel" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCancel')}</button>
              <button type="button" class="btn" id="act-download" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotDownload')}</button>
              <button type="button" class="btn" id="act-both" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotBoth')}</button>
              <button type="button" class="btn primary" id="act-copy" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCopy')}</button>
            </div>
          </div>
        </div>`;

        const q=sel=>sRoot.querySelector(sel);
        for(const input of sRoot.querySelectorAll('label.sl input'))input.closest('label').htmlFor=input.id;
        const themeList=[
          ['auto','styleAuto',`rgb(${themeRGB.join(',')})`],
          ['transparent','styleTransparent',''],
          ['light','styleLight','#eef2f6'],
          ['paper','stylePaper','#f1ebe1'],
          ['dark','styleDark','#15181c'],
          ['amoled','styleAmoled','#000000'],
          ['gradient','styleGradient','linear-gradient(135deg,#4f46e5,#7c3aed,#ec4899)'],
          ['sunset','styleSunset','linear-gradient(135deg,#f97316,#fb7185,#8b5cf6)'],
          ['ocean','styleOcean','linear-gradient(135deg,#06b6d4,#3b82f6,#6366f1)'],
          ['forest','styleForest','linear-gradient(135deg,#064e3b,#0f766e,#115e59)'],
          ['midnight','styleMidnight','linear-gradient(135deg,#0f172a,#1e1b4b,#0e7490)'],
          ['custom','styleCustom',`linear-gradient(${state.customAngle}deg,${state.customBg1},${state.customBg2})`],
        ];
        const themeGrid=q('#theme-grid');
        for(const [k,lblKey,bg] of themeList){
          const b=document.createElement('button');
          b.type='button';b.className='swatch';b.dataset.theme=k;
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='8';
          const chipClass=k==='transparent'?'sw-chip checker':'sw-chip';
          b.innerHTML=`<span class="${chipClass}" ${bg?`style="background:${bg}"`:''}></span><span>${t(lblKey)}</span>`;
          b.addEventListener('click',()=>{
            state.theme=k;
            if(k!=='auto'&&!state.pad){
              state.pad=24;state.radius||=14;state.shadow=true;
              syncSlidersFromState();
            }
            syncStudioUI();schedulePreview();
          });
          themeGrid.append(b);
        }

        function refreshCustomSwatch(){
          const swChip=themeGrid.querySelector('[data-theme="custom"] .sw-chip');
          if(swChip)swChip.style.background=`linear-gradient(${state.customAngle}deg,${state.customBg1},${state.customBg2})`;
        }

        for(const b of sRoot.querySelectorAll('#preset-bar button')){
          b.addEventListener('click',()=>applyPresetToState(b.dataset.preset));
        }
        q('#btn-load-quick').addEventListener('click',()=>loadStyle(quickShotOptions(selection)));
        q('#btn-last-style').addEventListener('click',()=>{
          if(lastStudioStyle)loadStyle({...lastStudioStyle,anonymize:state.anonymize||lastStudioStyle.anonymize});
        });
        q('#btn-save-quick').addEventListener('click',saveStateToQuickDefaults);

        const PART_KEYS=[['header','partHeader'],['text','partText'],['media','partMedia'],['quote','partQuote'],['metrics','partMetrics']];
        const partsChips=q('#parts-chips');
        for(const [pk,lk] of PART_KEYS){
          const b=document.createElement('button');
          b.type='button';b.className='chip';b.dataset.part=pk;b.textContent=t(lk);
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='999';
          b.addEventListener('click',()=>{
            const sel=candidates.find(c=>c.uid===state.selectedUid);
            if(!sel)return;
            sel.parts[pk]=!sel.parts[pk];
            syncStudioUI();schedulePreview();
          });
          partsChips.append(b);
        }

        const EDGE_TOGGLES=[
          ['shadow','shotShadow'],
          ['border','shotBorder'],
          ['chrome','shotChrome'],
          ['footer','shotFooter'],
          ['fullText','shotFullText'],
          ['anonymize','shotAnonymize'],
        ];
        const edgeChips=q('#edge-chips');
        for(const [ek,lk] of EDGE_TOGGLES){
          const b=document.createElement('button');
          b.type='button';b.className='chip';b.dataset.edge=ek;b.textContent=t(lk);
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='999';
          b.addEventListener('click',()=>{
            if(ek==='chrome')state.chrome=state.chrome==='dots'?'none':'dots';
            else state[ek]=!state[ek];
            syncStudioUI();schedulePreview();
          });
          edgeChips.append(b);
        }

        q('#apply-all-parts').addEventListener('click',()=>{
          const sel=candidates.find(c=>c.uid===state.selectedUid);
          if(!sel)return;
          Object.assign(baseParts,sel.parts);
          for(const c of candidates)c.parts={...sel.parts};
          syncStudioUI();schedulePreview();
        });

        q('#sel-thread').addEventListener('click',()=>{
          if(state.mode==='single')state.mode='thread';
          for(const c of candidates)c.included=c.isCurrent||threadParentSet.has(c.article);
          if(!candidates.find(c=>c.uid===state.selectedUid&&c.included))state.selectedUid=candidates.find(c=>c.included)?.uid||state.selectedUid;
          resetFreePreview();syncStudioUI();schedulePreview();
        });
        q('#sel-all').addEventListener('click',()=>{
          if(state.mode==='single')state.mode='thread';
          for(const c of candidates)c.included=true;
          resetFreePreview();syncStudioUI();schedulePreview();
        });
        q('#sel-current').addEventListener('click',()=>{
          for(const c of candidates)c.included=c.isCurrent;
          state.selectedUid=candidates.find(c=>c.isCurrent)?.uid||state.selectedUid;
          resetFreePreview();syncStudioUI();schedulePreview();
        });
        q('#load-more-posts').addEventListener('click',()=>{
          const seen=new Set(candidates.map(c=>c.article));
          const all=primaryArticles(article);
          let added=0;
          for(const node of all){
            if(seen.has(node))continue;
            candidates.push({
              uid:`p${nextCandidateId++}`,
              article:node,
              info:postDetails(node),
              included:false,
              isMain:false,
              isCurrent:node===article,
              parts:{...DEFAULT_PARTS,...baseParts},
              x:null,
              y:null,
            });
            seen.add(node);
            if(++added>=8)break;
          }
          syncStudioUI();
        });

        for(const b of sRoot.querySelectorAll('#mode-seg button')){
          b.addEventListener('click',()=>{
            if(b.disabled)return;
            state.mode=b.dataset.mode;
            if(state.mode==='single'){
              for(const c of candidates)c.included=c.isCurrent;
            }else if(state.mode==='thread'){
              for(const c of candidates)c.included=c.isCurrent||threadParentSet.has(c.article);
            }
            if(!candidates.find(c=>c.uid===state.selectedUid&&c.included)){
              state.selectedUid=candidates.find(c=>c.included)?.uid||state.selectedUid;
            }
            resetFreePreview();syncStudioUI();schedulePreview();
          });
        }
        const bindSeg=(id,onPick,redraw=true)=>{
          for(const b of sRoot.querySelectorAll(`#${id} button`)){
            b.addEventListener('click',()=>{onPick(b);syncStudioUI();if(redraw)schedulePreview();});
          }
        };
        bindSeg('layout-seg',b=>{state.layout=b.dataset.layout;state.freePreview=false;});
        bindSeg('excerpt-seg',b=>{state.excerptMark=b.dataset.excerpt==='mark';});
        bindSeg('aspect-seg',b=>{state.aspect=b.dataset.aspect;});
        bindSeg('custom-card-seg',b=>{state.customCard=b.dataset.ccard;});
        bindSeg('scale-seg',b=>{state.scale=Number(b.dataset.scale);});
        bindSeg('format-seg',b=>{state.format=b.dataset.format;},false);
        bindSeg('wmpos-seg',b=>{state.watermarkPos=b.dataset.wmpos;});
        bindSeg('qrlogo-seg',b=>{state.qrLogo=b.dataset.qrlogo;});
        for(const b of sRoot.querySelectorAll('[data-stage-bg]')){
          b.addEventListener('click',()=>{
            state.stageBg=b.dataset.stageBg;
            q('#stage-wrap').dataset.bg=state.stageBg;
            for(const btn of sRoot.querySelectorAll('[data-stage-bg]'))btn.setAttribute('aria-pressed',String(btn.dataset.stageBg===state.stageBg));
          });
        }

        q('#inp-bg1').addEventListener('input',ev=>{state.customBg1=ev.target.value;refreshCustomSwatch();schedulePreview();});
        q('#inp-bg2').addEventListener('input',ev=>{state.customBg2=ev.target.value;refreshCustomSwatch();schedulePreview();});
        q('#sl-angle').addEventListener('input',ev=>{state.customAngle=Number(ev.target.value);q('#out-angle').textContent=`${state.customAngle}°`;refreshCustomSwatch();schedulePreview();});
        q('#inp-watermark').addEventListener('input',ev=>{
          const raw=ev.target.value;
          state.watermark=typeof clipWatermark==='function'?clipWatermark(raw):Array.from(typeof raw.toWellFormed==='function'?raw.toWellFormed():raw).slice(0,80).join('');
          if(ev.target.value!==state.watermark)ev.target.value=state.watermark;
          schedulePreview();
        });

        q('#btn-free-mode').addEventListener('click',()=>{
          state.freePreview=!state.freePreview;
          tools.view();
          syncStudioUI();
          renderPreviewNow();
        });
        q('#btn-snap-grid').addEventListener('click',()=>{
          state.snapGrid=!state.snapGrid;
          q('#btn-snap-grid').setAttribute('aria-pressed',String(state.snapGrid));
        });
        let leftAligned=false,arrangedKey='',arrangedStamp='';
        const freeStyleStamp=()=>JSON.stringify([state.pad,state.gap,state.innerPad,state.cardWidth,state.theme,state.chrome,leftAligned,...candidates.filter(c=>c.included).map(c=>[c.uid,c.parts,c.scale||1,c.customSrc?1:0])]);
        const moveHistory=[];
        function rememberPositions(moved,oldX,oldY,oldScale){
          const positions=candidates.filter(c=>c.included).map(c=>({
            c,x:c===moved?oldX:c.x,y:c===moved?oldY:c.y,scale:c===moved?(oldScale??c.scale??1):(c.scale??1),manual:c.manual,
          }));
          moveHistory.push({positions,leftAligned});
          if(moveHistory.length>60)moveHistory.shift();
        }
        function undo(){
          if(tools.undo()||moving||!editingFree()||!preview||!moveHistory.length)return;
          const entry=moveHistory.pop();
          leftAligned=entry.leftAligned;
          for(const {c,x,y,scale,manual} of entry.positions)Object.assign(c,{x,y,scale,manual});
          arrangedStamp=freeStyleStamp();
          renderFreeBoard();syncActions();
        }
        function arrange(left){
          rememberPositions();
          leftAligned=left;
          for(const c of candidates){c.manual=false;c.scale=1;}
          autoArrangeFree(left);
          arrangedStamp=freeStyleStamp();
          renderFreeBoard();syncActions();
        }
        q('#btn-align-left').addEventListener('click',()=>arrange(true));
        q('#reset-free').addEventListener('click',()=>arrange(false));

        function applyZoomUI(){
          const img=q('#preview-img');
          q('#zoom-fit').setAttribute('aria-pressed',String(state.zoom===0));
          q('#zoom-100').setAttribute('aria-pressed',String(state.zoom===1));
          if(!preview?.canvas)return;
          const stage=q('#stage');
          const zoom=state.zoom||Math.min(1,(stage.clientWidth-48)/preview.cssWidth,(stage.clientHeight-48)/preview.cssHeight);
          img.style.width=`${Math.max(1,Math.round(preview.cssWidth*zoom))}px`;
        }
        q('#zoom-fit').addEventListener('click',()=>{state.zoom=0;applyZoomUI();});
        q('#zoom-100').addEventListener('click',()=>{state.zoom=1;applyZoomUI();});
        q('#zoom-in').addEventListener('click',()=>{state.zoom=Math.min(2.5,Math.round(((state.zoom||1)+0.25)*100)/100);applyZoomUI();});
        q('#zoom-out').addEventListener('click',()=>{state.zoom=Math.max(0.25,Math.round(((state.zoom||1)-0.25)*100)/100);applyZoomUI();});
        q('#stage').addEventListener('wheel',ev=>{
          if(!ev.ctrlKey&&!ev.metaKey)return;
          ev.preventDefault();
          const cur=state.zoom||1;
          state.zoom=Math.max(0.25,Math.min(2.5,Math.round((cur+(ev.deltaY<0?0.15:-0.15))*100)/100));
          applyZoomUI();
        },{passive:false});

        const bindRange=(id,outId,key,unit=' px')=>{
          const inp=q(id),out=q(outId);
          inp.addEventListener('input',()=>{
            state[key]=Number(inp.value);
            out.textContent=`${state[key]}${unit}`;
            schedulePreview();
          });
        };
        bindRange('#sl-pad','#out-pad','pad');
        bindRange('#sl-gap','#out-gap','gap');
        bindRange('#sl-innerpad','#out-innerpad','innerPad');
        bindRange('#sl-radius','#out-radius','radius');
        q('#sl-width').addEventListener('input',ev=>{
          state.cardWidth=Number(ev.target.value);
          q('#out-width').textContent=`${state.cardWidth} px`;
          q('#btn-width-auto').setAttribute('aria-pressed','false');
          schedulePreview();
        });
        q('#btn-width-auto').addEventListener('click',()=>{
          state.cardWidth=state.cardWidth===0?560:0;
          syncSlidersFromState();
          schedulePreview();
        });

        function syncSlidersFromState(){
          q('#sl-pad').value=String(state.pad);q('#out-pad').textContent=`${state.pad} px`;
          q('#sl-gap').value=String(state.gap);q('#out-gap').textContent=`${state.gap} px`;
          q('#sl-innerpad').value=String(state.innerPad);q('#out-innerpad').textContent=`${state.innerPad} px`;
          q('#sl-radius').value=String(state.radius);q('#out-radius').textContent=`${state.radius} px`;
          q('#sl-width').value=String(state.cardWidth>0?state.cardWidth:560);
          q('#out-width').textContent=state.cardWidth>0?`${state.cardWidth} px`:t('shotWidthAuto');
          q('#btn-width-auto').setAttribute('aria-pressed',String(state.cardWidth===0));
          q('#inp-bg1').value=state.customBg1;
          q('#inp-bg2').value=state.customBg2;
          q('#sl-angle').value=String(state.customAngle);q('#out-angle').textContent=`${state.customAngle}°`;
          q('#inp-watermark').value=state.watermark;
          refreshCustomSwatch();
        }
        syncSlidersFromState();

        let draggedUid='';
        function renderPostList(){
          const listEl=q('#post-list');
          const frag=document.createDocumentFragment();
          candidates.forEach((c,idx)=>{
            const row=document.createElement('div');
            row.className='pitem';
            row.draggable=true;
            row.dataset.uid=c.uid;
            row.dataset.selected=String(c.uid===state.selectedUid);
            const cb=document.createElement('input');
            cb.type='checkbox';cb.checked=c.included;
            cb.addEventListener('change',()=>{
              c.included=cb.checked;
              if(!candidates.some(x=>x.included)){c.included=true;cb.checked=true;}
              if(c.included&&state.mode==='single'){
                for(const other of candidates)if(other!==c)other.included=false;
              }
              if(!candidates.find(x=>x.uid===state.selectedUid&&x.included)){
                state.selectedUid=candidates.find(x=>x.included)?.uid||c.uid;
              }
              resetFreePreview();syncStudioUI();schedulePreview();
            });
            const meta=document.createElement('div');meta.className='pmeta';
            const head=document.createElement('div');head.className='phead';
            const author=document.createElement('span');author.textContent=c.info.name||`@${c.info.author||'post'}`;
            head.append(author);
            if(c.isMain){const b=document.createElement('span');b.className='badge';b.textContent=t('shotMainBadge');head.append(b);}
            if(c.isCurrent){const b=document.createElement('span');b.className='badge';b.textContent=t('shotCurrentBadge');head.append(b);}
            if(c.info.hasVideo){const b=document.createElement('span');b.className='mbadge';b.textContent='▶';head.append(b);}
            else if(c.info.photoCount>0){const b=document.createElement('span');b.className='mbadge';b.textContent=`🖼 ${c.info.photoCount}`;head.append(b);}
            const snip=document.createElement('div');snip.className='psnip';snip.textContent=c.info.text||`@${c.info.author||''}`;
            meta.append(head,snip);
            const up=document.createElement('button');up.type='button';up.className='pmove';up.textContent='↑';up.disabled=idx===0;
            const dn=document.createElement('button');dn.type='button';dn.className='pmove';dn.textContent='↓';dn.disabled=idx===candidates.length-1;
            cb.setAttribute('aria-label',`${t('shotPosts')} · ${author.textContent}`);
            up.setAttribute('aria-label',`↑ ${author.textContent}`);
            dn.setAttribute('aria-label',`↓ ${author.textContent}`);
            up.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx-1],candidates[idx]]=[candidates[idx],candidates[idx-1]];resetFreePreview();syncStudioUI();schedulePreview();});
            dn.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx+1],candidates[idx]]=[candidates[idx],candidates[idx+1]];resetFreePreview();syncStudioUI();schedulePreview();});
            row.addEventListener('click',ev=>{if(ev.target!==cb){state.selectedUid=c.uid;syncStudioUI();}});
            row.addEventListener('dragstart',ev=>{draggedUid=c.uid;ev.dataTransfer?.setData('text/plain',c.uid);});
            row.addEventListener('dragend',()=>{draggedUid='';for(const el of listEl.children)delete el.dataset.over;});
            row.addEventListener('dragover',ev=>{if(!draggedUid||draggedUid===c.uid)return;ev.preventDefault();row.dataset.over='true';});
            row.addEventListener('dragleave',()=>{delete row.dataset.over;});
            row.addEventListener('drop',ev=>{
              ev.preventDefault();delete row.dataset.over;
              const from=candidates.findIndex(x=>x.uid===draggedUid),to=candidates.findIndex(x=>x.uid===c.uid);
              if(from<0||to<0||from===to)return;
              const [moved]=candidates.splice(from,1);candidates.splice(to,0,moved);
              resetFreePreview();syncStudioUI();schedulePreview();
            });
            row.append(cb,meta,up,dn);
            frag.append(row);
          });
          listEl.replaceChildren(frag);
          const allCount=primaryArticles(article).length;
          q('#load-more-posts').hidden=candidates.length>=allCount;
        }

        const editingFree=()=>state.mode!=='excerpt'&&state.layout==='free'&&!state.freePreview;
        let moving=false;
        function freeCardDims(c){
          const s=Number.isFinite(c.scale)&&c.scale>0?c.scale:1;
          return {w:Math.max(60,Math.round((c.card?.width||0)*s)),h:Math.max(40,Math.round((c.card?.height||0)*s)),s};
        }
        function renderFreeBoard(){
          const wrap=q('#free-board-wrap');
          const board=q('#free-board');
          if(!editingFree()||!preview?.cards||moving)return;
          const pal=shotPalette(article,state.theme,state);
          const inc=candidates.filter(c=>c.included&&c.card);
          let maxR=640,maxB=400;
          for(const c of inc){
            const d=freeCardDims(c);
            maxR=Math.max(maxR,(c.x||0)+d.w+state.pad);
            maxB=Math.max(maxB,(c.y||0)+d.h+state.pad);
          }
          const stageW=Math.max(1,q('#stage').clientWidth-48);
          const scale=Math.min(1,stageW/maxR);
          wrap.style.width=`${Math.round(maxR*scale)}px`;
          wrap.style.height=`${Math.round(maxB*scale)}px`;
          board.style.width=`${Math.round(maxR)}px`;
          board.style.height=`${Math.round(maxB)}px`;
          board.style.background=pal.canvas;
          board.style.transform=`scale(${scale})`;
          const frag=document.createDocumentFragment();
          for(const c of inc){
            const d=freeCardDims(c);
            const card=document.createElement('div');
            card.className='free-card';
            card.dataset.uid=c.uid;
            card.dataset.selected=String(c.uid===state.selectedUid);
            card.style.left=`${Math.round(c.x||0)}px`;
            card.style.top=`${Math.round(c.y||0)}px`;
            card.style.width=`${d.w}px`;
            card.style.height=`${d.h}px`;
            card.style.borderRadius=`${state.radius}px`;
            card.style.boxShadow=state.shadow?pal.shadow:'none';
            const coords=document.createElement('div');coords.className='fc-coords';
            coords.textContent=`${Math.round(c.x||0)}, ${Math.round(c.y||0)} · ${Math.round(d.s*100)}%`;
            const resizeHandle=document.createElement('div');
            resizeHandle.className='fc-resize';
            resizeHandle.title='Drag to resize';
            card.append(c.card.image,coords,resizeHandle);
            if(c.customSrc){
              const del=document.createElement('button');
              del.type='button';del.className='fc-del';del.textContent='✕';
              del.setAttribute('aria-label',t('shotRemoveItem'));
              del.addEventListener('pointerdown',ev=>ev.stopPropagation());
              del.addEventListener('click',ev=>{
                ev.stopPropagation();
                const i=candidates.indexOf(c);
                if(i>=0)candidates.splice(i,1);
                if(state.selectedUid===c.uid)state.selectedUid=candidates.find(x=>x.included)?.uid||'';
                syncStudioUI();renderPreviewNow();
              });
              card.append(del);
            }
            // Corner resize handle scales tweet or image card smoothly while preserving aspect ratio.
            let rPtr=null,rsx=0,oldScale=1;
            resizeHandle.addEventListener('pointerdown',ev=>{
              if(moving||ev.button!==0||!ev.isPrimary)return;
              ev.preventDefault();ev.stopPropagation();
              if(state.selectedUid!==c.uid){state.selectedUid=c.uid;syncStudioUI();}
              moving=true;rPtr=ev.pointerId;rsx=ev.clientX;oldScale=c.scale||1;
              card.dataset.resizing='true';
              syncActions();
              resizeHandle.setPointerCapture?.(ev.pointerId);
            });
            resizeHandle.addEventListener('pointermove',ev=>{
              if(rPtr!==ev.pointerId)return;
              const baseW=Math.max(40,c.card.width);
              const nextW=Math.max(120,baseW*oldScale+(ev.clientX-rsx)/scale);
              c.scale=Math.max(0.35,Math.min(2.5,Math.round((nextW/baseW)*100)/100));
              const nd=freeCardDims(c);
              card.style.width=`${nd.w}px`;card.style.height=`${nd.h}px`;
              coords.textContent=`${Math.round(c.scale*100)}% · ${nd.w}×${nd.h}`;
            });
            const endResize=ev=>{
              if(rPtr!==ev.pointerId)return;
              if(ev.type==='pointercancel')c.scale=oldScale;
              if((c.scale||1)!==oldScale){
                rememberPositions(c,c.x,c.y,oldScale);
                c.manual=true;
              }
              delete card.dataset.resizing;
              rPtr=null;moving=false;
              arrangedStamp=freeStyleStamp();
              renderFreeBoard();syncActions();
            };
            resizeHandle.addEventListener('pointerup',endResize);
            resizeHandle.addEventListener('pointercancel',endResize);
            resizeHandle.addEventListener('lostpointercapture',endResize);

            // Body drag uses GPU translate3d during active drag to stay 60fps without board reflow.
            let pointer=null,sx=0,sy=0,ox=0,oy=0;
            card.addEventListener('pointerdown',ev=>{
              if(moving||ev.button!==0||!ev.isPrimary)return;
              ev.preventDefault();
              if(state.selectedUid!==c.uid){state.selectedUid=c.uid;syncStudioUI();}
              moving=true;pointer=ev.pointerId;sx=ev.clientX;sy=ev.clientY;ox=c.x||0;oy=c.y||0;
              syncActions();
              card.setPointerCapture?.(ev.pointerId);
            });
            card.addEventListener('pointermove',ev=>{
              if(pointer!==ev.pointerId)return;
              let nx=Math.max(0,Math.round(ox+(ev.clientX-sx)/scale));
              let ny=Math.max(0,Math.round(oy+(ev.clientY-sy)/scale));
              if(state.snapGrid){nx=Math.round(nx/16)*16;ny=Math.round(ny/16)*16;}
              c.x=nx;c.y=ny;
              card.style.transform=`translate3d(${nx-ox}px,${ny-oy}px,0)`;
              coords.textContent=`${c.x}, ${c.y}`;
            });
            const end=ev=>{
              if(pointer!==ev.pointerId)return;
              if(ev.type==='pointercancel'){c.x=ox;c.y=oy;}
              card.style.transform='';
              if(c.x!==ox||c.y!==oy){
                rememberPositions(c,ox,oy,c.scale);
                c.manual=true;
              }
              pointer=null;moving=false;
              renderFreeBoard();syncActions();
            };
            card.addEventListener('pointerup',end);
            card.addEventListener('pointercancel',end);
            card.addEventListener('lostpointercapture',end);
            frag.append(card);
          }
          board.replaceChildren(frag);
        }

        function buildOptions(needPng=false){
          const common={
            theme:state.theme,
            customBg1:state.customBg1,
            customBg2:state.customBg2,
            customAngle:state.customAngle,
            customCard:state.customCard,
            aspect:state.aspect,
            pad:state.pad,
            innerPad:state.innerPad,
            radius:state.radius,
            shadow:state.shadow,
            border:state.border,
            chrome:state.chrome,
            footer:state.footer,
            qrLogo:state.qrLogo,
            anonymize:state.anonymize,
            scale:state.scale,
            format:state.format,
            watermark:state.watermark,
            watermarkPos:state.watermarkPos,
            needPng,
          };
          if(state.mode==='excerpt'&&selection){
            const parts={...candidates.find(c=>c.isCurrent).parts,text:true};
            return state.excerptMark?{...common,parts,highlight:selection,cardWidth:state.cardWidth}:{...common,parts,excerpt:selection};
          }
          const items=candidates.filter(c=>c.included).map(c=>c.customSrc?({
            customSrc:c.customSrc,
            customW:c.customW,
            customH:c.customH,
            x:c.x,
            y:c.y,
            scale:c.scale||1,
            manual:!!c.manual,
          }):({
            article:c.article,
            parts:{...c.parts},
            x:c.x,
            y:c.y,
            scale:c.scale||1,
            manual:!!c.manual,
            width:state.layout==='free'?effectiveCardWidth():(state.cardWidth>0?state.cardWidth:0),
          }));
          return {
            ...common,
            excerpt:null,
            items,
            layout:state.layout,
            leftOnly:leftAligned,
            reflowFree:state.layout==='free'&&arrangedStamp!==freeStyleStamp(),
            gap:state.gap,
            cardWidth:state.cardWidth,
            fullText:state.fullText,
          };
        }

        let previewTimer=0,previewGen=0,previewAbort=null,preview=null,previewPending=false,escArmed=false,escTimer=0;
        const clearEscArm=()=>{
          escArmed=false;clearTimeout(escTimer);
          const st=q('#studio-status');
          if(st&&st.textContent===t('shotEscConfirm'))st.textContent='';
        };
        const assets=new Map();
        const fileInput=q('#tool-image-file');
        function insertUploadedFile(file){
          if(!file||!file.type.startsWith('image/'))return;
          const reader=new FileReader();
          reader.onload=async ()=>{
            const dataUrl=String(reader.result||'');
            if(!dataUrl)return;
            const img=new Image();
            img.src=dataUrl;
            try{await img.decode();}catch{return;}
            if(editingFree()){
              const maxW=480,fit=Math.min(1,maxW/Math.max(1,img.naturalWidth));
              const cw=Math.max(100,Math.round(img.naturalWidth*fit));
              const ch=Math.max(80,Math.round(img.naturalHeight*fit));
              const cand={
                uid:`img${nextCandidateId++}`,
                article:null,
                customSrc:dataUrl,
                customW:cw,
                customH:ch,
                info:{name:file.name||'Image',author:'image',text:`${img.naturalWidth}×${img.naturalHeight}`,hasVideo:false,photoCount:1},
                included:true,isMain:false,isCurrent:false,
                parts:{...DEFAULT_PARTS},
                x:state.pad+40,y:state.pad+40,scale:1,manual:true,
              };
              candidates.push(cand);
              state.selectedUid=cand.uid;
              syncStudioUI();renderPreviewNow();
            }else{
              tools.addImage(img);
            }
          };
          reader.readAsDataURL(file);
        }
        fileInput.addEventListener('change',()=>{
          const f=fileInput.files?.[0];
          fileInput.value='';
          if(f)insertUploadedFile(f);
        });
        q('#btn-free-add-img').addEventListener('click',()=>fileInput.click());
        const stageEl=q('#stage');
        stageEl.addEventListener('dragover',ev=>{
          if([...(ev.dataTransfer?.types||[])].includes('Files')){ev.preventDefault();stageEl.dataset.drop='true';}
        });
        stageEl.addEventListener('dragleave',()=>{delete stageEl.dataset.drop;});
        stageEl.addEventListener('drop',ev=>{
          delete stageEl.dataset.drop;
          const f=[...(ev.dataTransfer?.files||[])].find(x=>x.type.startsWith('image/'));
          if(f){ev.preventDefault();insertUploadedFile(f);}
        });
        const tools=createShotTools(q,locked=>{
          if(!locked)clearEscArm();
          q('.side').inert=locked;
          q('#tool-lock').hidden=!locked;
          q('#btn-load-quick').disabled=locked;
          q('#btn-last-style').disabled=locked;
          q('#refresh-preview').disabled=locked;
          syncActions();
        },()=>{
          if(!editingFree())return;
          state.freePreview=true;
          syncStudioUI();renderPreviewNow();
        },()=>fileInput.click());
        q('#tool-undo').addEventListener('click',undo);
        function syncActions(){
          const disabled=!preview||previewPending||tools.busy||moving;
          q('#tool-undo').disabled=disabled||!(tools.marked||editingFree()&&moveHistory.length);
          for(const id of ['act-copy','act-both','act-download'])q(`#${id}`).disabled=disabled;
          q('#btn-free-mode').disabled=previewPending||tools.marked||tools.busy||moving||(editingFree()&&!preview);
          for(const id of ['btn-align-left','reset-free','btn-snap-grid','btn-free-add-img'])q(`#${id}`).disabled=disabled||!editingFree();
          q('#shot-tools').inert=moving||(editingFree()&&!preview);
        }
        function invalidatePreview(blank=false){
          clearTimeout(previewTimer);
          previewAbort?.abort();
          previewAbort=null;
          previewGen++;
          previewPending=true;
          moving=false;
          q('#stage-wrap').dataset.loading='true';
          if(blank){
            preview=null;
            tools.setBase(null);
            q('#free-board').replaceChildren();
            for(const c of candidates)c.card=null;
            q('#dim-pill').hidden=true;
          }
          q('#studio-status').textContent='…';
          syncActions();
        }
        async function renderPreviewNow(){
          if(tools.marked||tools.busy)return;
          const freeEdit=editingFree();
          invalidatePreview(freeEdit||!preview?.canvas);
          const gen=previewGen,options=buildOptions();
          const abort=new AbortController();
          previewAbort=abort;
          q('#free-board-wrap').hidden=!freeEdit;q('#preview-img').hidden=freeEdit;
          q('#zoom-tools').hidden=freeEdit;
          q('#stage-label').textContent=freeEdit?t('shotDragHint'):t('shotPreview');
          try{
            const res=await capturePost(article,{...options,preview:true,freeEdit,assets,signal:abort.signal});
            if(gen!==previewGen)return;
            if(freeEdit){
              await Promise.all(res.cards.map(async card=>{
                const image=new Image();
                image.alt='';image.draggable=false;image.src=card.src;
                await image.decode();
                card.image=image;
              }));
              if(gen!==previewGen)return;
              const included=candidates.filter(c=>c.included);
              included.forEach((c,i)=>{c.card=res.cards[i];});
              const geometry=JSON.stringify([state.pad,state.gap,...included.map(c=>[c.uid,c.card.width,c.card.height])]);
              if(geometry!==arrangedKey){
                moveHistory.length=0;
                autoArrangeFree(leftAligned);
              }
              arrangedKey=geometry;
              arrangedStamp=freeStyleStamp();
              preview=res;
              renderFreeBoard();
            }else{
              preview=res;
              tools.setBase(res);
              applyZoomUI();
              const dim=q('#dim-pill');
              dim.textContent=`${res.width} × ${res.height} px · ${Number(res.scale.toFixed(2))}×`;
              dim.hidden=false;
            }
            previewPending=false;
            delete q('#stage-wrap').dataset.loading;
            q('#studio-status').textContent='';
            syncActions();
          }catch(err){
            if(gen!==previewGen||err?.name==='AbortError')return;
            previewPending=false;
            delete q('#stage-wrap').dataset.loading;
            preview=null;syncActions();
            q('#studio-status').textContent=err?.message||'Preview error';
          }
        }
        function resetFreePreview(){
          if(state.layout==='free'&&state.mode!=='excerpt'&&state.freePreview){
            state.freePreview=false;tools.view();
          }
        }
        function schedulePreview(){
          if(tools.marked||tools.busy)return;
          invalidatePreview();
          previewTimer=setTimeout(renderPreviewNow,140);
        }

        function syncStudioUI(){
          const isExcerpt=state.mode==='excerpt';
          const isFree=state.layout==='free'&&!isExcerpt;
          q('#excerpt-seg').hidden=!isExcerpt;
          for(const b of sRoot.querySelectorAll('#excerpt-seg button'))b.setAttribute('aria-pressed',String((b.dataset.excerpt==='mark')===state.excerptMark));
          for(const card of sRoot.querySelectorAll('.free-card'))card.dataset.selected=String(card.dataset.uid===state.selectedUid);
          q('#shot-notes').textContent=[
            state.anonymize&&state.footer?t('shotAnonNoQrNote'):'',
            state.format==='jpeg'&&state.theme==='transparent'?t('shotJpegAlphaNote'):'',
          ].filter(Boolean).join(' ');
          for(const b of sRoot.querySelectorAll('#mode-seg button'))b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));
          for(const b of sRoot.querySelectorAll('#theme-grid button'))b.setAttribute('aria-pressed',String(b.dataset.theme===state.theme));
          for(const b of sRoot.querySelectorAll('#layout-seg button'))b.setAttribute('aria-pressed',String(b.dataset.layout===state.layout));
          for(const b of sRoot.querySelectorAll('#aspect-seg button'))b.setAttribute('aria-pressed',String(b.dataset.aspect===state.aspect));
          for(const b of sRoot.querySelectorAll('#custom-card-seg button'))b.setAttribute('aria-pressed',String(b.dataset.ccard===state.customCard));
          for(const b of sRoot.querySelectorAll('#scale-seg button'))b.setAttribute('aria-pressed',String(Number(b.dataset.scale)===state.scale));
          for(const b of sRoot.querySelectorAll('#format-seg button'))b.setAttribute('aria-pressed',String(b.dataset.format===state.format));
          for(const b of sRoot.querySelectorAll('#wmpos-seg button'))b.setAttribute('aria-pressed',String(b.dataset.wmpos===state.watermarkPos));
          for(const b of sRoot.querySelectorAll('#qrlogo-seg button'))b.setAttribute('aria-pressed',String(b.dataset.qrlogo===state.qrLogo));
          q('#qrlogo-row').hidden=!state.footer||state.anonymize;
          q('#custom-theme-box').hidden=state.theme!=='custom';
          q('#layout-sec').hidden=isExcerpt;
          q('#posts-sec').hidden=isExcerpt;
          q('#parts-sec').hidden=isExcerpt;
          q('#row-gap').hidden=isExcerpt;
          q('#row-width').hidden=isExcerpt;
          q('#free-tools').hidden=!isFree;
          q('#btn-free-mode').textContent=state.freePreview?t('shotFreeEdit'):t('shotFreePreview');
          q('#btn-free-mode').setAttribute('aria-pressed',String(state.freePreview));
          q('#act-download').textContent=t('shotDownloadFmt',{fmt:state.format.toUpperCase()});
          renderPostList();
          const sel=candidates.find(c=>c.uid===state.selectedUid)||candidates[0];
          if(sel){
            q('#parts-title').textContent=`${t('shotParts')} · @${sel.info.author||'post'}`;
            for(const b of partsChips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!sel.parts[b.dataset.part]));
          }
          for(const b of edgeChips.querySelectorAll('button')){
            const k=b.dataset.edge;
            b.setAttribute('aria-pressed',String(k==='chrome'?state.chrome==='dots':!!state[k]));
          }
        }

        let finished=false;
        const resize=new ResizeObserver(()=>{
          if(editingFree())renderFreeBoard();
          else applyZoomUI();
        });
        const finish=choice=>{
          if(finished)return;
          finished=true;
          if(choice){
            // Keep settings in memory only; never retain a post, image, selection or annotation.
            const {mode,selectedUid,freePreview,stageBg,zoom,snapGrid,excerptMark,...style}=state;
            const selected=candidates.find(c=>c.uid===selectedUid&&c.included)||candidates.find(c=>c.included);
            lastStudioStyle={...style,parts:{...selected.parts}};
          }
          if(activeStudioFinish===finish)activeStudioFinish=null;
          clearTimeout(previewTimer);
          previewAbort?.abort();
          previewAbort=null;
          clearEscArm();
          previewGen++;
          resize.disconnect();
          assets.clear();
          document.removeEventListener('keydown',onKey,true);
          document.removeEventListener('keypress',onStrayKey,true);
          document.removeEventListener('keyup',onStrayKey,true);
          document.removeEventListener('paste',onPaste,true);
          hostEl.remove();
          activeStudioShadow=null;
          magneticCursor?.update?.();
          resolve(choice);
          anchor?.focus?.({preventScroll:true});
        };
        activeStudioFinish=finish;
        async function composeFreeSnapshot(snap,options){
          const renderer=createShotRenderer({assets:new Map()});
          try{
            const pad=options.pad||0;
            const inc=candidates.filter(c=>c.included&&c.card);
            const content=element('div','');
            let maxRight=0,maxBottom=0;
            for(const c of inc){
              const d=freeCardDims(c);
              const x=Number.isFinite(c.x)?Math.round(c.x):pad;
              const y=Number.isFinite(c.y)?Math.round(c.y):pad;
              const img=renderer.image(c.card.src,`position:absolute;left:${x}px;top:${y}px;width:${d.w}px;height:${d.h}px;border-radius:${options.radius||0}px;${options.shadow?`box-shadow:${snap.palette.shadow};`:''}display:block`);
              content.append(img);
              maxRight=Math.max(maxRight,x+d.w);
              maxBottom=Math.max(maxBottom,y+d.h);
            }
            const contentW=Math.max(400,Math.ceil(maxRight+pad));
            const contentH=Math.max(200,Math.ceil(maxBottom+pad));
            return await frameShot(renderer,content,contentW,contentH,snap.details,snap.mainParts,snap.palette,options);
          }finally{renderer.dispose();}
        }
        function exportShot(action){
          if(!preview||tools.busy||moving||finished)return;
          const options=buildOptions(action!=='download');
          const identity=preview.details||null;
          if(preview.canvas)tools.flushForExport();
          // Never re-clone a moving timeline beneath the user's redactions or free-canvas edits.
          const resultPromise=preview.canvas
            ?encodeShot(q('#preview-img'),{...options,jpegBg:preview.jpegBg})
            :preview.cards
              ?composeFreeSnapshot(preview,options)
              :capturePost(article,{...options,assets:new Map(assets)});
          finish({action,options,resultPromise,identity});
        }
        // Stop every key event from bubbling out of Studio's closed Shadow DOM to X's global shortcut handlers (e.g. 'N' composer).
        for(const type of ['keydown','keypress','keyup'])hostEl.addEventListener(type,ev=>ev.stopPropagation());
        const onStrayKey=ev=>{
          if(ev.target!==hostEl&&!hostEl.contains(ev.target))ev.stopPropagation();
        };
        const onPaste=ev=>{
          const active=sRoot.activeElement;
          const inText=active&&(active.tagName==='INPUT'&&active.type==='text'||active.tagName==='TEXTAREA');
          if(inText)return;
          const item=[...(ev.clipboardData?.items||[])].find(it=>it.type.startsWith('image/'));
          const file=item?.getAsFile();
          if(file){ev.preventDefault();ev.stopPropagation();insertUploadedFile(file);}
        };
        const onKey=ev=>{
          const active=sRoot.activeElement;
          const fromOutside=ev.target!==hostEl&&!hostEl.contains(ev.target);
          if(ev.key==='Escape'){
            ev.preventDefault();ev.stopPropagation();
            if(ev.repeat)return;
            if(tools.busy){tools.undo();return;}
            if(active===q('#tool-text')||active===q('#tool-inline-text')){active.blur();return;}
            if(tools.marked&&!escArmed){
              escArmed=true;
              clearTimeout(escTimer);
              const msg=t('shotEscConfirm');
              q('#studio-status').textContent=msg;
              escTimer=setTimeout(clearEscArm,3000);
              return;
            }
            finish(null);return;
          }
          clearEscArm();
          if(ev.key==='Tab'){
            const focusable=[...sRoot.querySelectorAll('button:enabled,input:enabled')].filter(el=>el.getClientRects().length&&!el.closest('[inert]'));
            if(!focusable.includes(active)||active===(ev.shiftKey?focusable[0]:focusable.at(-1))){
              ev.preventDefault();
              (ev.shiftKey?focusable.at(-1):focusable[0])?.focus();
            }
            return;
          }
          const inText=active&&(active.tagName==='INPUT'&&active.type==='text'||active.tagName==='TEXTAREA');
          if(!inText&&(ev.key==='Delete'||ev.key==='Backspace')&&tools.hasSelection){
            ev.preventDefault();ev.stopPropagation();
            tools.deleteSelected();
            return;
          }
          if((ev.ctrlKey||ev.metaKey)&&!ev.altKey){
            const k=ev.key.toLowerCase();
            if(!inText&&((k==='z'&&ev.shiftKey)||k==='y')){
              ev.preventDefault();ev.stopPropagation();
              tools.redo();return;
            }
            if(!ev.shiftKey&&!inText&&['c','s','z'].includes(k)){
              ev.preventDefault();ev.stopPropagation();
              if(k==='z')undo();
              else exportShot(k==='c'?'copy':'download');
              return;
            }
          }
          // Block any key that landed outside Studio's shadow DOM (e.g. after blur) from reaching X's shortcuts.
          if(fromOutside){
            ev.stopPropagation();
            if(!ev.ctrlKey&&!ev.metaKey&&!ev.altKey)ev.preventDefault();
          }
        };
        document.addEventListener('keydown',onKey,true);
        document.addEventListener('keypress',onStrayKey,true);
        document.addEventListener('keyup',onStrayKey,true);
        document.addEventListener('paste',onPaste,true);
        q('#backdrop').addEventListener('click',ev=>{if(ev.target===q('#backdrop'))finish(null);});
        q('#close-x').addEventListener('click',()=>finish(null));
        q('#act-cancel').addEventListener('click',()=>finish(null));
        q('#refresh-preview').addEventListener('click',()=>{assets.clear();renderPreviewNow();});
        for(const action of ['copy','download','both'])q(`#act-${action}`).addEventListener('click',()=>exportShot(action));

        document.body.append(hostEl);
        magneticCursor?.update?.();
        syncStudioUI();
        q('#close-x').focus({preventScroll:true});
        resize.observe(q('#stage'));
        renderPreviewNow();
      });
    }

    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_CAMERA);button.dataset.xmScreenshot=post.id;
      const output=button.querySelector('.xm-media-result');
      let timer=0,held=null;reset(button);
      button.addEventListener('pointerdown',()=>{held=postSelection(article);},true);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        const selection=held||postSelection(article);held=null;
        if(button.disabled||!getEnabled())return;
        const current=postIdentity(article);if(!current)return;
        let action=event.shiftKey?'download':settings.screenshotAction;
        let options=quickShotOptions(selection);
        let resultPromise,identity=null;
        if(event.altKey){
          const picked=await openStudio(button,article,options,selection);
          if(!picked)return;
          ({action,options,resultPromise,identity}=picked);
        }
        options={...options,needPng:action!=='download'};
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='…';
        resultPromise??=capturePost(article,options);
        let message;
        try{
          let copied=false;
          if(action!=='download'&&navigator.clipboard?.write&&typeof ClipboardItem==='function'){
            const png=resultPromise.then(res=>res.pngBlob||res.blob);
            png.catch(()=>{}); // The clipboard API can reject before consuming the promise.
            copied=await copyImage(png).then(()=>true,error=>{console.warn('[X Minimal] Copy screenshot failed',error);return false;});
          }
          const result=await resultPromise;
          const saved=action!=='copy'||!copied;
          const primary=primaryArticleForOptions(article,options);
          const targetIdentity=result.details||identity||postIdentity(primary)||current;
          const hideAuthor=options.anonymize||(options.items?.find(it=>it.article===primary)?.parts||options.parts)?.header===false;
          if(saved)saveScreenshot(result.blob,screenshotFilename(targetIdentity,result.format,hideAuthor));
          message=copied&&saved?t('shotBoth'):copied?t('shotCopy'):t('shotDownloadFmt',{fmt:result.format.toUpperCase()});
          setIcon(button,ICON_DONE);output.textContent='';
        }catch(error){
          console.warn('[X Minimal] Screenshot failed',error);
          message=`${error?.message||'Error'}`;
          button.setAttribute('data-xm-download-error','');setIcon(button,ICON_ERROR);output.textContent='!';
        }finally{button.disabled=false;button.removeAttribute('aria-busy');}
        button.title=message;button.setAttribute('aria-label',message);button.setAttribute('data-xm-shot-result','');
        timer=setTimeout(()=>reset(button),2500);
      });
      return button;
    }

    function relocalize(){
      for(const button of document.querySelectorAll(ACTION))reset(button);
    }

    function update(scope=document){
      if(!getEnabled()){for(const button of scope.querySelectorAll(ACTION))button.remove();return;}
      for(const article of scope.querySelectorAll('article')){
        const post=postIdentity(article);
        const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
        const button=buttons.find(button=>post&&button.dataset.xmScreenshot===post.id);
        for(const previous of buttons)if(previous!==button)previous.remove();
        if(!post)continue;
        const slot=postActionSlot(article);
        if(!slot.actions)continue;
        if(button){
          if(button.parentElement!==slot.actions)placePostAction(article,button,slot);
          if(!button.disabled&&!button.hasAttribute('data-xm-shot-result'))reset(button);
          tintPostAction(button,slot.native);
          continue;
        }
        placePostAction(article,makeButton(article,post,slot.native),slot);
      }
    }
    return {update,relocalize,studioRoot:()=>activeStudioShadow};
  }
