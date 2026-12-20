  // One-click post screenshots + Advanced Alt-Screenshot Studio.
  // Posts are cloned with inline computed styles, embedded images/fonts, selective per-post
  // parts, custom themes/borders/layouts (stack, 2-column grid, free canvas), and rendered via
  // SVG foreignObject onto a high-DPI PNG canvas without any external service.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],:is(button,[role="button"]):has(use[href^="#icon-more-dots-"]),[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret-color|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain-intrinsic|view-transition|touch-action|-webkit-tap-highlight-color|overscroll-behavior|scroll-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline))/;
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  const SHOT_COLUMN=598;
  const SHOT_MIN_COLUMN=420;
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  const SHOT_THEMES={
    auto:null,
    light:{dark:false,canvas:'#eef2f6',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#dfe4ea',border:'rgb(15 20 25 / .12)',shadow:'0 16px 40px rgb(15 20 25 / .14)'},
    dark:{dark:true,canvas:'#0a0d12',card:'#15181c',text:'#e7e9ea',muted:'#8b98a5',line:'#2f3336',border:'rgb(255 255 255 / .14)',shadow:'0 18px 46px rgb(0 0 0 / .52)'},
    gradient:{dark:false,canvas:'linear-gradient(135deg,#4f46e5 0%,#7c3aed 48%,#ec4899 100%)',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#e5e7eb',border:'rgb(255 255 255 / .45)',shadow:'0 22px 54px rgb(15 23 42 / .34)'},
    sunset:{dark:false,canvas:'linear-gradient(135deg,#f97316 0%,#fb7185 52%,#8b5cf6 100%)',card:'#ffffff',text:'#0f1419',muted:'#536471',line:'#e5e7eb',border:'rgb(255 255 255 / .45)',shadow:'0 22px 54px rgb(67 20 7 / .32)'},
    midnight:{dark:true,canvas:'linear-gradient(135deg,#0f172a 0%,#1e1b4b 52%,#0e7490 100%)',card:'#111827',text:'#f3f4f6',muted:'#9ca3af',line:'#374151',border:'rgb(255 255 255 / .18)',shadow:'0 24px 56px rgb(0 0 0 / .55)'},
  };

  // Remap cloned neutral foreground/background/border colors when the chosen screenshot card theme
  // has opposite polarity from the live X page (e.g. light card on dark X, or dark card on light X).
  function remapClonedTheme(rootNode,palette,themeDark){
    const pageDark=(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128;
    const parseRgb=v=>{
      const m=typeof v==='string'&&v.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/);
      return m?[Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?1:Number(m[4])]:null;
    };
    const isNeutral=(r,g,b)=>Math.max(r,g,b)-Math.min(r,g,b)<28;
    const walk=el=>{
      if(el.nodeType!==Node.ELEMENT_NODE)return;
      const st=el.style;
      if(st){
        const c=parseRgb(st.color);
        if(c&&c[3]>0.05&&isNeutral(c[0],c[1],c[2])){
          const lum=(c[0]+c[1]+c[2])/3;
          if(pageDark&&!themeDark){
            st.color=lum>175?palette.text:palette.muted;
          }else if(!pageDark&&themeDark){
            st.color=lum<85?palette.text:palette.muted;
          }
        }
        const bg=parseRgb(st.backgroundColor);
        if(bg&&bg[3]>0.5&&isNeutral(bg[0],bg[1],bg[2])){
          const lum=(bg[0]+bg[1]+bg[2])/3;
          if((pageDark&&lum<45)||(!pageDark&&lum>220)){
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
      for(const child of el.children)walk(child);
    };
    if(pageDark!==themeDark)walk(rootNode);
  }

  const DEFAULT_PARTS=Object.freeze({header:true,text:true,media:true,quote:true,metrics:true});

  function screenshotFilename(post){
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.png`;
  }

  function createShotRenderer(){
    const defaults=new Map(),embedded=new Map(),references=new Set(),families=new Set(),pending=[];
    let sandbox=null,skipNode=null;
    function defaultStyle(element,pseudo){
      const namespace=pseudo?document.documentElement.namespaceURI:element.namespaceURI,name=pseudo?'span':element.localName,key=`${namespace} ${name}`;
      if(defaults.has(key))return defaults.get(key);
      if(!sandbox){
        sandbox=document.createElement('iframe');sandbox.setAttribute('aria-hidden','true');sandbox.tabIndex=-1;
        sandbox.style.cssText='position:fixed;left:-10000px;top:0;width:600px;height:400px;border:0;visibility:hidden';
        document.body.append(sandbox);
      }
      const doc=sandbox.contentDocument,probe=doc.createElementNS(namespace,name);
      let host=doc.body;
      if(namespace===SVG_NS&&name!=='svg'){host=doc.createElementNS(SVG_NS,'svg');doc.body.append(host);}
      host.append(probe);
      const style=sandbox.contentWindow.getComputedStyle(probe),values=Object.create(null);
      for(let i=0;i<style.length;i++)values[style[i]]=style.getPropertyValue(style[i]);
      (host===doc.body?probe:host).remove();defaults.set(key,values);return values;
    }
    function inlineStyle(style,base,parent){
      const out=[];
      for(let i=0;i<style.length;i++){
        const name=style[i];
        if(SHOT_IGNORED.test(name))continue;
        const value=style.getPropertyValue(name);
        if(value===base[name]&&(!parent||value===parent.getPropertyValue(name)))continue;
        out.push(`${name}:${value}`);
      }
      for(const [width,line] of SHOT_WIDTHS)if(style.getPropertyValue(line)!=='none')out.push(`${width}:${style.getPropertyValue(width)}`);
      for(const family of style.fontFamily.split(','))families.add(family.trim().replace(/^["']|["']$/g,'').toLowerCase());
      return out.join(';');
    }
    function embed(url){
      if(!url||url.startsWith('data:'))return Promise.resolve(url||'');
      let absolute;
      try{absolute=new URL(url,location.href);}catch{return Promise.resolve('');}
      if(absolute.protocol!=='https:'&&absolute.protocol!=='blob:')return Promise.resolve('');
      if(!embedded.has(absolute.href))embedded.set(absolute.href,fetchImageBlob(absolute.href).then(shrinkImage).then(blobDataURL).catch(()=>''));
      return embedded.get(absolute.href);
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
    function pseudo(element,which,parent){
      const style=getComputedStyle(element,which),content=style.content;
      if(!content||content==='none'||content==='normal'||style.display==='none')return null;
      const span=document.createElement('span');
      span.setAttribute('style',inlineStyle(style,defaultStyle(element,true),parent));
      const text=content.match(/^"((?:[^"\\]|\\.)*)"$/)?.[1];
      if(text)span.textContent=text.replace(/\\(.)/g,'$1');
      embedStyle(span);return span;
    }
    function clone(node,parent){
      if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.data);
      if(node.nodeType!==Node.ELEMENT_NODE||node.matches(SHOT_SKIP)||skipNode?.(node))return null;
      const style=getComputedStyle(node);
      if(style.display==='none')return null;
      const name=node.localName;
      let copy;
      if(name==='video'||name==='canvas'){
        copy=document.createElement('img');
        let source=name==='video'?node.poster:'';
        if(name==='canvas')try{source=node.toDataURL();}catch{}
        if(!source)source=node.closest('[data-testid="videoPlayer"]')?.querySelector('img')?.currentSrc||'';
        copy.setAttribute('style',`${inlineStyle(style,defaultStyle(node),parent)};object-fit:${style.objectFit==='fill'?'cover':style.objectFit}`);
        setImage(copy,source);return copy;
      }
      copy=document.createElementNS(node.namespaceURI,name);
      for(const attribute of node.attributes){
        if(/^(on|data-)|^(style|srcset|sizes|loading|tabindex|contenteditable|autofocus)$/i.test(attribute.name))continue;
        try{copy.setAttributeNS(attribute.namespaceURI,attribute.name,attribute.value);}catch{}
      }
      if(name==='use'){
        const target=(node.getAttribute('href')||node.getAttribute('xlink:href')||'').trim();
        if(target.startsWith('#'))references.add(target.slice(1));
      }
      let inline=inlineStyle(style,defaultStyle(node),parent);
      if(style.textOverflow==='ellipsis'&&node.scrollWidth<=node.clientWidth)inline+=';text-overflow:clip;overflow:visible';
      copy.setAttribute('style',inline);
      embedStyle(copy);
      if(name==='img'){setImage(copy,node.currentSrc||node.src);return copy;}
      if(name==='image'&&node.namespaceURI===SVG_NS){
        const href=node.getAttribute('href')||node.getAttribute('xlink:href');
        pending.push(embed(href).then(data=>{copy.setAttribute('href',data||BLANK_IMAGE);copy.removeAttribute('xlink:href');}));
      }
      if(name==='input'||name==='textarea')copy.setAttribute('value',node.value);
      const before=pseudo(node,'::before',style);if(before)copy.append(before);
      const shift=node.scrollLeft||node.scrollTop?`${-node.scrollLeft}px ${-node.scrollTop}px`:'';
      for(const child of node.childNodes){
        const part=clone(child,style);if(!part)continue;
        if(shift&&part.nodeType===Node.ELEMENT_NODE)part.style.translate=shift;
        copy.append(part);
      }
      const after=pseudo(node,'::after',style);if(after)copy.append(after);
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
        addAll('[data-testid="User-Name"],[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],.x-avatar');
        const avatar=findAvatarElement(article);
        if(avatar){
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
        for(const img of article.querySelectorAll('img[src*="pbs.twimg.com/media"],img[src*="video_thumb"]')){
          if(!ownsPostContent(article,img))continue;
          const wrap=img.closest('[data-testid="tweetPhoto"],[data-testid="videoPlayer"],a')||img;
          if(wrap!==article)blocked.add(wrap);
        }
      }
      if(!p.quote){
        // ownsPostContent() excludes elements inside QUOTE (including QUOTE itself), so collect outermost quote/card boxes directly belonging to this article.
        for(const el of article.querySelectorAll(`${QUOTE},[data-testid="card.wrapper"]`)){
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

    function copyArticle(article,column,parts){
      const {actions}=postActionSlot(article);
      const restore=narrow(article,column);
      try{return copyNarrowed(article,actions,parts);}finally{restore();}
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
    function copyNarrowed(article,actions,parts){
      const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
      let bottom=rect.bottom;
      if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
      let height=Math.ceil(bottom-rect.top);
      if(!width||!height)throw Error('Post is not visible on screen.');
      const blocked=parts?buildPartSkips(article,actions,parts):null;
      const customParts=!!(blocked&&blocked.size);
      skipNode=node=>{
        if(actions&&!actions.contains(node)&&(actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING))return true;
        if(blocked&&blocked.has(node))return true;
        return false;
      };
      const tone=nativeColors();
      try{
        const node=clone(article,null);
        node.style.margin='0';node.style.transform='none';node.style.width=`${width}px`;node.style.boxSizing='border-box';
        if(customParts){
          node.style.height='auto';
          node.style.minHeight='0';
          height=measureClonedHeight(node,width);
        }
        return {node,width,height};
      }finally{skipNode=null;tone();}
    }
    function copyElement(element){
      const tone=nativeColors();
      let node;try{node=clone(element,null);}finally{tone();}
      node.style.margin='0';node.style.transform='none';
      return node;
    }
    function image(url,style){
      const img=document.createElement('img');img.setAttribute('style',style);img.setAttribute('alt','');
      setImage(img,url);return img;
    }
    async function render(frame,width,height){
      try{
        const styleSheet=document.createElement('style');frame.prepend(styleSheet);
        if(references.size){
          const defs=document.createElementNS(SVG_NS,'svg');defs.setAttribute('style','position:absolute;width:0;height:0;overflow:hidden');
          for(const id of references){const symbol=document.getElementById(id);if(symbol)defs.append(clone(symbol,null)||symbol.cloneNode(true));}
          frame.prepend(defs);
        }
        styleSheet.textContent=await fontFaces();
        await Promise.all(pending);
        const markup=new XMLSerializer().serializeToString(frame);
        const svg=`<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
        const source=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        const scale=Math.max(1,Math.min(3,Math.max(2,devicePixelRatio||1),16000/height,16000/width));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        const context=canvas.getContext('2d');
        context.scale(scale,scale);
        for(let pass=0;pass<(SAFARI?3:1);pass++){
          const picture=new Image();picture.src=source;
          await picture.decode();
          if(pass)await new Promise(resolve=>setTimeout(resolve,120));
          context.clearRect(0,0,width,height);context.drawImage(picture,0,0,width,height);
        }
        return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Failed to export PNG.')),'image/png'));
      }finally{sandbox?.remove();sandbox=null;}
    }
    function dispose(){sandbox?.remove();sandbox=null;}
    return {copyArticle,copyElement,dispose,fitColumn,image,noteFamily,render};
  }

  const SHOW_MORE='[data-testid="tweet-text-show-more-link"]';
  function ownedPart(article,selector){return [...article.querySelectorAll(selector)].find(element=>ownsPostContent(article,element))||null;}

  // Cross-layout (Legacy + XDS) avatar finder
  function findAvatarElement(article){
    return ownedPart(article,'[data-testid="Tweet-User-Avatar"],[data-testid^="UserAvatar-Container"],.x-avatar')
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
    const identity=postIdentity(article),names=ownedPart(article,'[data-testid="User-Name"]');
    const name=(names?.querySelector('a')?.textContent||'').trim()||identity?.author||'';
    const time=ownedPart(article,'time[datetime]')?.getAttribute('datetime');
    const lang=typeof activeLang==='function'?activeLang():'en';
    const date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleDateString(lang,{year:'numeric',month:'long',day:'numeric'}):'';
    const text=(ownedPart(article,POST_TEXT)?.textContent||'').replace(/\s+/g,' ').trim();
    return {...identity,name,date,text,url:identity?`https://x.com/${identity.author}/status/${identity.id}`:''};
  }
  function shotPalette(article,themeKey='auto'){
    const preset=SHOT_THEMES[themeKey];
    const vars=getComputedStyle(root),text=ownedPart(article,POST_TEXT)||ownedPart(article,'[data-testid="User-Name"] span')||article;
    const style=getComputedStyle(text);
    const baseBg=`rgb(${themeRGB.join(',')})`;
    if(preset){
      return {
        canvas:preset.canvas,background:preset.card,text:preset.text,font:style.fontFamily,
        muted:preset.muted,line:preset.line,border:preset.border,shadow:preset.shadow,
      };
    }
    return {
      canvas:baseBg,background:baseBg,text:style.color,font:style.fontFamily,
      muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',
      line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
      border:vars.getPropertyValue('--xm-line').trim()||'#cfd9de',
      shadow:'0 16px 40px rgb(0 0 0 / .24)',
    };
  }
  function element(tag,style,text){const node=document.createElement(tag);node.setAttribute('style',style);if(text)node.textContent=text;return node;}
  const SHOT_FOOTER=112;
  function shotFooter(details,palette,width,top,padding){
    const footer=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_FOOTER}px;box-sizing:border-box;padding:16px ${padding}px;border-top:1px solid ${palette.line};display:flex;align-items:center;gap:16px;font-family:${palette.font};color:${palette.text};background:${palette.background}`);
    const info=element('div','flex:1;min-width:0;display:flex;flex-direction:column;gap:6px');
    info.append(
      element('div','font-size:15px;line-height:20px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere',details.text||details.name),
      element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.name,details.author&&`@${details.author}`].filter(Boolean).join(' ')+(details.date?` · ${details.date}`:'')),
      element('div',`font-size:12px;line-height:16px;color:${palette.muted}`,'QR · x.com')
    );
    footer.append(info);
    const grid=details.url&&qrMatrix(details.url);
    if(grid){
      const box=element('div','flex:none;width:80px;height:80px;box-sizing:border-box;padding:4px;border-radius:8px;background:#fff');
      const svg=document.createElementNS(SVG_NS,'svg'),path=document.createElementNS(SVG_NS,'path');
      svg.setAttribute('viewBox',`0 0 ${grid.length} ${grid.length}`);svg.setAttribute('width','72');svg.setAttribute('height','72');svg.setAttribute('shape-rendering','crispEdges');
      let d='';grid.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)d+=`M${x} ${y}h1v1h-1z`;}));
      path.setAttribute('d',d);path.setAttribute('fill','#000');svg.append(path);box.append(svg);footer.append(box);
    }
    return footer;
  }

  // Unified composer supporting vertical stack, 2-column grid, free canvas, themes, borders, shadows, and per-post parts.
  async function composePosts(items,main,cfg={}){
    const renderer=createShotRenderer();
    try{
      const theme=cfg.theme||'auto';
      const palette=shotPalette(main,theme);
      const layout=cfg.layout||'stack';
      const pad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const gap=Number.isFinite(cfg.gap)?cfg.gap:0;
      const radius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const shadowOn=!!cfg.shadow;
      const borderOn=!!cfg.border;
      const footer=!!cfg.footer;
      const forcedWidth=Number.isFinite(cfg.cardWidth)&&cfg.cardWidth>0?cfg.cardWidth:0;
      const column=forcedWidth||(items.length>1?Math.max(...items.map(it=>renderer.fitColumn(it.article))):0);

      const themePreset=SHOT_THEMES[theme];
      const copies=items.map(it=>{
        const c=renderer.copyArticle(it.article,it.width||column,it.parts);
        if(themePreset)remapClonedTheme(c.node,palette,themePreset.dark);
        return {...c,x:it.x,y:it.y};
      });

      const cardDecor=cardRadius=>[
        `background:${palette.background}`,
        `border-radius:${cardRadius}px`,
        borderOn?`border:1px solid ${palette.border}`:'',
        shadowOn?`box-shadow:${palette.shadow}`:'',
        'overflow:hidden',
        'box-sizing:border-box',
      ].filter(Boolean).join(';');

      const frame=element('div','');
      let totalW=0,totalH=0;

      if(layout==='free'){
        let maxRight=0,maxBottom=0;
        copies.forEach((copy,i)=>{
          const x=Number.isFinite(copy.x)?copy.x:(pad+(i%2)*((column||copy.width)+Math.max(16,gap)));
          const y=Number.isFinite(copy.y)?copy.y:(pad+Math.floor(i/2)*(copy.height+Math.max(16,gap)));
          const slot=element('div',`position:absolute;left:${Math.round(x)}px;top:${Math.round(y)}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          maxRight=Math.max(maxRight,x+copy.width);
          maxBottom=Math.max(maxBottom,y+copy.height);
        });
        totalW=Math.max(400,Math.ceil(maxRight+pad));
        totalH=Math.max(200,Math.ceil(maxBottom+pad));
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }else if(layout==='grid'&&copies.length>1){
        const colW=Math.max(...copies.map(c=>c.width));
        const colY=[pad,pad];
        copies.forEach(copy=>{
          const col=colY[0]<=colY[1]?0:1;
          const x=pad+col*(colW+gap);
          const y=colY[col];
          const slot=element('div',`position:absolute;left:${x}px;top:${y}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          colY[col]=y+copy.height+gap;
        });
        totalW=pad*2+colW*2+gap;
        totalH=Math.max(colY[0],colY[1])-gap+pad;
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }else{
        const colW=Math.max(...copies.map(c=>c.width));
        totalW=colW+pad*2;
        let y=pad;
        copies.forEach((copy,i)=>{
          const slot=element('div',`position:absolute;left:${pad}px;top:${y}px;width:${copy.width}px;height:${copy.height}px;${cardDecor(radius)}`);
          slot.append(copy.node);
          frame.append(slot);
          y+=copy.height+(i<copies.length-1?gap:0);
        });
        totalH=y+pad;
        if(footer){
          frame.append(shotFooter(postDetails(main),palette,totalW,totalH,Math.max(16,pad)));
          totalH+=SHOT_FOOTER;
        }
      }

      frame.setAttribute('style',`position:relative;width:${totalW}px;height:${totalH}px;overflow:hidden;background:${palette.canvas}`);
      renderer.noteFamily(palette.font);
      return await renderer.render(frame,totalW,totalH);
    }finally{renderer.dispose();}
  }

  async function shootPosts(articles,main,footer){
    return composePosts(articles.map(article=>({article,parts:DEFAULT_PARTS})),main,{footer});
  }

  async function shootExcerpt(article,{range,text},footer,cfg={}){
    const renderer=createShotRenderer();
    try{
      const palette=shotPalette(article,cfg.theme||'auto'),details=postDetails(article);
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
      const outerPad=Number.isFinite(cfg.pad)?cfg.pad:0;
      const cardRadius=Number.isFinite(cfg.radius)?cfg.radius:0;
      const padding=28,cardW=textWidth+padding*2,header=40,gap=20;
      const cardH=padding+header+gap+height+padding;
      const frame=element('div','');
      const card=element('div',`position:absolute;left:${outerPad}px;top:${outerPad}px;width:${cardW}px;height:${cardH}px;overflow:hidden;background:${palette.background};border-radius:${cardRadius}px;${cfg.border?`border:1px solid ${palette.border};`:''}${cfg.shadow?`box-shadow:${palette.shadow};`:''}`);
      const author=element('div',`position:absolute;left:${padding}px;top:${padding}px;width:${textWidth}px;height:${header}px;display:flex;align-items:center;gap:12px;font-family:${palette.font};color:${palette.text}`);
      const avatar=findAvatarElement(article)?.querySelector?.('img')||ownedPart(article,'img[src*="profile_images"]');
      if(avatar)author.append(renderer.image(avatar.currentSrc||avatar.src,'width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none'));
      const names=element('div','min-width:0;display:flex;flex-direction:column');
      names.append(
        element('div','font-size:15px;line-height:20px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis',details.name),
        element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.author&&`@${details.author}`,details.date].filter(Boolean).join(' · '))
      );
      author.append(names);
      const fade=`linear-gradient(to bottom,transparent 0,#000 ${fadeTop}px,#000 ${height-fadeBottom}px,transparent ${height}px)`;
      const view=element('div',`position:absolute;left:${padding}px;top:${padding+header+gap}px;width:${textWidth}px;height:${height}px;overflow:hidden;-webkit-mask-image:${fade};mask-image:${fade}`);
      const copy=renderer.copyElement(text);
      const exPreset=SHOT_THEMES[cfg.theme||'auto'];
      if(exPreset)remapClonedTheme(copy,palette,exPreset.dark);
      copy.style.position='absolute';copy.style.left='0';copy.style.top=`${box.top-top}px`;copy.style.width=`${textWidth}px`;
      view.append(copy);card.append(author,view);frame.append(card);
      const width=cardW+outerPad*2;
      let total=cardH+outerPad*2;
      if(footer){frame.append(shotFooter(details,palette,width,total,Math.max(padding,outerPad)));total+=SHOT_FOOTER;}
      frame.setAttribute('style',`position:relative;width:${width}px;height:${total}px;overflow:hidden;background:${palette.canvas}`);
      renderer.noteFamily(palette.font);
      return await renderer.render(frame,width,total);
    }finally{renderer.dispose();}
  }

  function primaryArticleForOptions(article,options){
    if(options?.items?.length){
      return options.items.find(it=>it.article===article)?.article||options.items[0].article;
    }
    return article;
  }

  async function capturePost(article,options){
    if(options.excerpt)return shootExcerpt(article,options.excerpt,options.footer,options);
    if(options.items&&options.items.length){
      if(options.fullText)for(const it of options.items)await expandPost(it.article);
      return composePosts(options.items,primaryArticleForOptions(article,options),options);
    }
    const articles=options.thread?[...threadParents(article),article]:[article];
    if(options.fullText)for(const post of articles)await expandPost(post);
    return shootPosts(articles,article,options.footer);
  }

  function fetchImageBlob(url){
    return fetch(url,{credentials:'omit',mode:'cors'}).then(response=>{if(!response.ok)throw Error(response.status);return response.blob();}).catch(()=>new Promise((resolve,reject)=>{
      if(typeof GM_xmlhttpRequest!=='function'||!url.startsWith('https:')){reject(Error('fetch failed'));return;}
      GM_xmlhttpRequest({method:'GET',url,responseType:'blob',anonymous:true,timeout:20000,
        onload:response=>response.status===200&&response.response?resolve(response.response):reject(Error(response.status)),
        onerror:reject,ontimeout:reject});
    }));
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
    return await new Promise(resolve=>canvas.toBlob(out=>resolve(out||blob),blob.type==='image/png'?'image/png':'image/jpeg',0.92));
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
  function collectStudioCandidates(article){
    const parents=threadParents(article);
    const statusMatch=location.pathname.match(/\/status\/(\d+)/);
    const pageStatusId=statusMatch?statusMatch[1]:'';
    const all=primaryArticles(article);
    const baseSet=new Set([...parents,article]);
    const extras=[];
    const idx=all.indexOf(article);
    if(idx>=0){
      for(let i=Math.max(0,idx-3);i<Math.min(all.length,idx+6);i++){
        if(!baseSet.has(all[i])&&extras.length<6)extras.push(all[i]);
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
        parts:{...DEFAULT_PARTS},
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

    let activeStudioShadow=null,activeStudioFinish=null;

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
    function copyImage(blob){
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

        const candidates=collectStudioCandidates(article);
        const state={
          mode:initialOptions.excerpt&&selection?'excerpt':(initialOptions.thread&&candidates.filter(c=>c.included).length>1?'thread':'single'),
          theme:(themeRGB[0]+themeRGB[1]+themeRGB[2])/3<128?'midnight':'gradient',
          layout:'stack',
          pad:28,
          gap:14,
          radius:16,
          cardWidth:560,
          shadow:true,
          border:true,
          footer:!!initialOptions.footer,
          fullText:!!initialOptions.fullText,
          selectedUid:candidates.find(c=>c.isCurrent)?.uid||candidates[0]?.uid||'',
        };
        if(state.mode==='single'){
          for(const c of candidates)c.included=c.isCurrent;
        }

        function estimateCardHeight(c,colW){
          const r=c.article.getBoundingClientRect();
          return Math.max(120,Math.round(r.height*(colW/Math.max(300,r.width))));
        }
        function autoArrangeFree(preservePositioned=false){
          const colW=state.cardWidth;
          const stepX=colW+Math.max(20,state.gap);
          let col0Y=state.pad,col1Y=state.pad;
          const inc=candidates.filter(c=>c.included);
          if(preservePositioned){
            for(const c of inc){
              if(Number.isFinite(c.x)&&Number.isFinite(c.y)){
                const h=estimateCardHeight(c,colW);
                if(c.x<state.pad+colW/2)col0Y=Math.max(col0Y,c.y+h+Math.max(20,state.gap));
                else col1Y=Math.max(col1Y,c.y+h+Math.max(20,state.gap));
              }
            }
          }
          inc.forEach(c=>{
            if(preservePositioned&&Number.isFinite(c.x)&&Number.isFinite(c.y))return;
            const h=estimateCardHeight(c,colW);
            const col=inc.length>1?(col0Y<=col1Y?0:1):0;
            c.x=state.pad+col*stepX;
            c.y=col===0?col0Y:col1Y;
            if(col===0)col0Y+=h+Math.max(20,state.gap);
            else col1Y+=h+Math.max(20,state.gap);
          });
        }
        autoArrangeFree(false);

        sRoot.innerHTML=`<style>
          :host{all:initial;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans TC","Noto Sans JP","Noto Sans KR",sans-serif;color:var(--xm-text,#0f1419);color-scheme:var(--xm-scheme,light)}
          *{box-sizing:border-box}
          button,input{font:inherit;color:inherit}
          button{cursor:pointer}
          [hidden]{display:none!important}
          .backdrop{position:fixed;inset:0;z-index:2147483060;background:rgb(0 0 0 / .62);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:18px}
          .shell{width:min(1140px,96vw);height:min(820px,92vh);background:var(--xm-panel,#ffffff);color:var(--xm-text,#0f1419);border:1px solid color-mix(in srgb,currentColor 14%,transparent);border-radius:16px;box-shadow:0 28px 80px rgb(0 0 0 / .45);display:flex;flex-direction:column;overflow:hidden}
          .top{height:50px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .top h2{margin:0;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px}
          .xbtn{width:30px;height:30px;border:0;border-radius:8px;background:transparent;display:grid;place-items:center;font-size:16px}
          .xbtn:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
          .main{flex:1;min-height:0;display:grid;grid-template-columns:348px 1fr}
          @media(max-width:860px){.main{grid-template-columns:1fr;grid-template-rows:1fr 42%}}
          .side{overflow-y:auto;padding:12px;border-right:1px solid color-mix(in srgb,currentColor 10%,transparent);display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}
          .sec-title{margin:0 0 6px;font-size:11px;font-weight:800;letter-spacing:.04em;color:var(--xm-muted,#536471);display:flex;align-items:center;justify-content:space-between}
          .seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:3px;padding:3px;border-radius:8px;background:color-mix(in srgb,currentColor 7%,transparent)}
          .seg button{height:28px;border:0;border-radius:6px;background:transparent;font-size:12px;font-weight:600;color:var(--xm-muted,#536471);padding:0 6px}
          .seg button[aria-pressed=true]{background:var(--xm-panel,#fff);color:var(--xm-text,#0f1419);font-weight:700;box-shadow:0 1px 3px rgb(0 0 0 / .16)}
          .seg button:disabled{opacity:.4;cursor:default}
          .swatches{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
          .swatch{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;border:1.5px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:9px;background:transparent;font-size:11px;font-weight:600}
          .swatch[aria-pressed=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .12)}
          .sw-chip{width:100%;height:24px;border-radius:5px;border:1px solid rgb(128 128 128 / .25)}
          .plist{display:flex;flex-direction:column;gap:5px}
          .pitem{display:flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:8px;background:color-mix(in srgb,currentColor 2.5%,transparent);cursor:pointer}
          .pitem[data-selected=true]{border-color:#1d9bf0;background:rgb(29 155 240 / .1)}
          .pitem[data-over=true]{border-color:#1d9bf0;box-shadow:0 0 0 2px rgb(29 155 240 / .22)}
          .pitem input[type=checkbox]{margin:0;flex:none;width:15px;height:15px;accent-color:#1d9bf0}
          .pmeta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
          .phead{display:flex;align-items:center;gap:5px;font-size:12px;font-weight:700}
          .phead .badge{font-size:10px;padding:1px 5px;border-radius:4px;background:rgb(29 155 240 / .16);color:#1d9bf0;font-weight:700}
          .psnip{font-size:11px;color:var(--xm-muted,#536471);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .pmove{width:22px;height:22px;padding:0;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:5px;background:color-mix(in srgb,currentColor 8%,transparent);color:var(--xm-text,#e7e9ea);font-size:11px;font-weight:700;display:grid;place-items:center}
          .pmove:disabled{opacity:.35;cursor:default}
          .chips{display:flex;flex-wrap:wrap;gap:5px}
          .chip{height:28px;padding:0 9px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:999px;background:transparent;font-size:11.5px;font-weight:600;color:var(--xm-muted,#536471)}
          .chip[aria-pressed=true]{background:rgb(29 155 240 / .14);border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .mini{height:22px;padding:0 7px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:6px;background:transparent;font-size:11px;font-weight:600;color:var(--xm-muted,#536471)}
          .mini:hover{border-color:#1d9bf0;color:var(--xm-text,#0f1419)}
          .sl{display:grid;grid-template-columns:1fr auto;gap:3px 8px;align-items:center;margin-bottom:8px}
          .sl span{font-size:12px;font-weight:600}
          .sl output{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--xm-muted,#536471)}
          .sl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:#1d9bf0}
          .stage-wrap{display:flex;flex-direction:column;min-width:0;min-height:0;background:repeating-conic-gradient(color-mix(in srgb,currentColor 4%,transparent) 0% 25%,transparent 0% 50%) 50%/18px 18px}
          .stage-bar{flex:none;height:38px;display:flex;align-items:center;justify-content:space-between;padding:0 14px;border-bottom:1px solid color-mix(in srgb,currentColor 8%,transparent);background:color-mix(in srgb,var(--xm-panel,#fff) 86%,transparent);font-size:12px;color:var(--xm-muted,#536471)}
          .stage{flex:1;min-height:0;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px;position:relative}
          #preview-img{max-width:100%;height:auto;border-radius:10px;box-shadow:0 12px 36px rgb(0 0 0 / .24);display:block}
          #free-board-wrap{flex:none;position:relative}
          #free-board{flex:none;position:relative;border-radius:12px;overflow:hidden;box-shadow:0 12px 36px rgb(0 0 0 / .28);user-select:none;transform-origin:top left}
          .free-card{position:absolute;cursor:grab;border-radius:12px;padding:12px;box-sizing:border-box;display:flex;flex-direction:column;gap:6px;overflow:hidden;touch-action:none}
          .free-card:active{cursor:grabbing;outline:2px solid #1d9bf0}
          .free-card .fc-head{font-size:12.5px;font-weight:700;display:flex;justify-content:space-between;gap:6px}
          .free-card .fc-body{font-size:12px;line-height:1.4;overflow:hidden;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}
          .free-card .fc-tags{font-size:10.5px;opacity:.7;display:flex;gap:5px;flex-wrap:wrap}
          .foot{flex:none;height:54px;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 16px;border-top:1px solid color-mix(in srgb,currentColor 10%,transparent);background:color-mix(in srgb,currentColor 2.5%,var(--xm-panel,#fff))}
          .btn{height:34px;padding:0 14px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:8px;background:var(--xm-panel,#fff);font-size:12.5px;font-weight:700}
          .btn:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
          .btn.primary{background:#1d9bf0;border-color:#1d9bf0;color:#fff}
          .btn.primary:hover{background:#1a8cd8}
          .btn:disabled{opacity:.45;cursor:default}
          .spacer{flex:1}
          .preview-status{font-size:12px;color:var(--xm-muted,#536471)}
        </style>
        <div class="backdrop" id="backdrop">
          <div class="shell" role="dialog" aria-modal="true" aria-label="${t('shotStudioTitle')}">
            <div class="top">
              <h2>${t('shotStudioTitle')}</h2>
              <button type="button" class="xbtn" id="close-x" data-lg-cursor="highlight" data-lg-cursor-radius="8" aria-label="${t('shotCancel')}">✕</button>
            </div>
            <div class="main">
              <div class="side">
                <div>
                  <div class="sec-title"><span>${t('shotMode')}</span></div>
                  <div class="seg" id="mode-seg">
                    <button type="button" data-mode="thread" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotModeThread')}</button>
                    <button type="button" data-mode="single" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotModeSingle')}</button>
                    <button type="button" data-mode="excerpt" data-lg-cursor="highlight" data-lg-cursor-radius="6" ${selection?'':'disabled'}>${t('shotModeExcerpt')}</button>
                  </div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotStyle')}</span></div>
                  <div class="swatches" id="theme-grid"></div>
                </div>
                <div id="layout-sec">
                  <div class="sec-title">
                    <span>${t('shotLayout')}</span>
                    <button type="button" class="mini" id="reset-free" hidden data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotResetFree')}</button>
                  </div>
                  <div class="seg" id="layout-seg">
                    <button type="button" data-layout="stack" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutStack')}</button>
                    <button type="button" data-layout="grid" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutGrid')}</button>
                    <button type="button" data-layout="free" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('layoutFree')}</button>
                  </div>
                </div>
                <div id="posts-sec">
                  <div class="sec-title"><span>${t('shotPosts')}</span></div>
                  <div class="plist" id="post-list"></div>
                </div>
                <div id="parts-sec">
                  <div class="sec-title">
                    <span id="parts-title">${t('shotParts')}</span>
                    <button type="button" class="mini" id="apply-all-parts" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotApplyAll')}</button>
                  </div>
                  <div class="chips" id="parts-chips"></div>
                </div>
                <div>
                  <div class="sec-title"><span>${t('shotEdge')}</span></div>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotPad')}</span><output id="out-pad"></output><input type="range" id="sl-pad" min="0" max="80" step="2" data-lg-cursor="off"></label>
                  <label class="sl" id="row-gap" data-lg-cursor="off"><span>${t('shotGap')}</span><output id="out-gap"></output><input type="range" id="sl-gap" min="0" max="40" step="2" data-lg-cursor="off"></label>
                  <label class="sl" data-lg-cursor="off"><span>${t('shotRadius')}</span><output id="out-radius"></output><input type="range" id="sl-radius" min="0" max="32" step="2" data-lg-cursor="off"></label>
                  <label class="sl" id="row-width" data-lg-cursor="off"><span>${t('shotWidth')}</span><output id="out-width"></output><input type="range" id="sl-width" min="380" max="760" step="10" data-lg-cursor="off"></label>
                  <div class="chips" id="edge-chips"></div>
                </div>
              </div>
              <div class="stage-wrap">
                <div class="stage-bar">
                  <span id="stage-label">${t('shotPreview')}</span>
                  <button type="button" class="mini" id="refresh-preview" data-lg-cursor="highlight" data-lg-cursor-radius="6">${t('shotRefresh')}</button>
                </div>
                <div class="stage" id="stage" data-lg-cursor="off">
                  <img id="preview-img" alt="">
                  <div id="free-board-wrap" hidden><div id="free-board"></div></div>
                </div>
              </div>
            </div>
            <div class="foot">
              <span class="preview-status" id="studio-status"></span>
              <span class="spacer"></span>
              <button type="button" class="btn" id="act-cancel" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCancel')}</button>
              <button type="button" class="btn" id="act-download" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotDownload')}</button>
              <button type="button" class="btn" id="act-both" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotBoth')}</button>
              <button type="button" class="btn primary" id="act-copy" data-lg-cursor="highlight" data-lg-cursor-radius="8">${t('shotCopy')}</button>
            </div>
          </div>
        </div>`;

        const q=sel=>sRoot.querySelector(sel);
        const themeList=[
          ['auto','styleAuto',`rgb(${themeRGB.join(',')})`],
          ['light','styleLight','#eef2f6'],
          ['dark','styleDark','#15181c'],
          ['gradient','styleGradient','linear-gradient(135deg,#4f46e5,#7c3aed,#ec4899)'],
          ['sunset','styleSunset','linear-gradient(135deg,#f97316,#fb7185,#8b5cf6)'],
          ['midnight','styleMidnight','linear-gradient(135deg,#0f172a,#1e1b4b,#0e7490)'],
        ];
        const themeGrid=q('#theme-grid');
        for(const [k,lblKey,bg] of themeList){
          const b=document.createElement('button');
          b.type='button';b.className='swatch';b.dataset.theme=k;
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='9';
          b.innerHTML=`<span class="sw-chip" style="background:${bg}"></span><span>${t(lblKey)}</span>`;
          b.addEventListener('click',()=>{state.theme=k;syncStudioUI();schedulePreview();});
          themeGrid.append(b);
        }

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

        const EDGE_TOGGLES=[['shadow','shotShadow'],['border','shotBorder'],['footer','shotFooter'],['fullText','shotFullText']];
        const edgeChips=q('#edge-chips');
        for(const [ek,lk] of EDGE_TOGGLES){
          const b=document.createElement('button');
          b.type='button';b.className='chip';b.dataset.edge=ek;b.textContent=t(lk);
          b.dataset.lgCursor='highlight';b.dataset.lgCursorRadius='999';
          b.addEventListener('click',()=>{state[ek]=!state[ek];syncStudioUI();schedulePreview();});
          edgeChips.append(b);
        }

        q('#apply-all-parts').addEventListener('click',()=>{
          const sel=candidates.find(c=>c.uid===state.selectedUid);
          if(!sel)return;
          for(const c of candidates)c.parts={...sel.parts};
          syncStudioUI();schedulePreview();
        });

        for(const b of sRoot.querySelectorAll('#mode-seg button')){
          b.addEventListener('click',()=>{
            if(b.disabled)return;
            state.mode=b.dataset.mode;
            if(state.mode==='single'){
              for(const c of candidates)c.included=c.isCurrent;
            }else if(state.mode==='thread'){
              const parents=new Set(threadParents(article));
              for(const c of candidates)c.included=c.isCurrent||parents.has(c.article);
            }
            if(!candidates.find(c=>c.uid===state.selectedUid&&c.included)){
              state.selectedUid=candidates.find(c=>c.included)?.uid||state.selectedUid;
            }
            if(state.layout==='free')autoArrangeFree(true);
            syncStudioUI();schedulePreview();
          });
        }
        for(const b of sRoot.querySelectorAll('#layout-seg button')){
          b.addEventListener('click',()=>{
            state.layout=b.dataset.layout;
            if(state.layout==='free')autoArrangeFree(true);
            syncStudioUI();schedulePreview();
          });
        }
        q('#reset-free').addEventListener('click',()=>{autoArrangeFree(false);renderFreeBoard();});

        const bindRange=(id,outId,key)=>{
          const inp=q(id),out=q(outId);
          inp.value=String(state[key]);
          out.textContent=`${state[key]} px`;
          inp.addEventListener('input',()=>{
            state[key]=Number(inp.value);
            out.textContent=`${state[key]} px`;
            schedulePreview();
          });
        };
        bindRange('#sl-pad','#out-pad','pad');
        bindRange('#sl-gap','#out-gap','gap');
        bindRange('#sl-radius','#out-radius','radius');
        bindRange('#sl-width','#out-width','cardWidth');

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
              if(state.layout==='free')autoArrangeFree(true);
              syncStudioUI();schedulePreview();
            });
            const meta=document.createElement('div');meta.className='pmeta';
            const head=document.createElement('div');head.className='phead';
            const author=document.createElement('span');author.textContent=c.info.name||`@${c.info.author||'post'}`;
            head.append(author);
            if(c.isMain){const b=document.createElement('span');b.className='badge';b.textContent=t('shotMainBadge');head.append(b);}
            if(c.isCurrent){const b=document.createElement('span');b.className='badge';b.textContent=t('shotCurrentBadge');head.append(b);}
            const snip=document.createElement('div');snip.className='psnip';snip.textContent=c.info.text||`@${c.info.author||''}`;
            meta.append(head,snip);
            const up=document.createElement('button');up.type='button';up.className='pmove';up.textContent='↑';up.disabled=idx===0;
            up.dataset.lgCursor='highlight';up.dataset.lgCursorRadius='5';
            const dn=document.createElement('button');dn.type='button';dn.className='pmove';dn.textContent='↓';dn.disabled=idx===candidates.length-1;
            dn.dataset.lgCursor='highlight';dn.dataset.lgCursorRadius='5';
            up.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx-1],candidates[idx]]=[candidates[idx],candidates[idx-1]];syncStudioUI();schedulePreview();});
            dn.addEventListener('click',ev=>{ev.stopPropagation();[candidates[idx+1],candidates[idx]]=[candidates[idx],candidates[idx+1]];syncStudioUI();schedulePreview();});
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
              syncStudioUI();schedulePreview();
            });
            row.append(cb,meta,up,dn);
            frag.append(row);
          });
          listEl.replaceChildren(frag);
        }

        function renderFreeBoard(){
          const wrap=q('#free-board-wrap');
          const board=q('#free-board');
          const img=q('#preview-img');
          const isFree=state.mode!=='excerpt'&&state.layout==='free';
          wrap.hidden=!isFree;
          img.hidden=isFree;
          q('#stage-label').textContent=isFree?t('shotDragHint'):t('shotPreview');
          if(!isFree)return;
          autoArrangeFree(true);
          const pal=shotPalette(article,state.theme);
          const inc=candidates.filter(c=>c.included);
          let maxR=640,maxB=400;
          for(const c of inc){
            const h=estimateCardHeight(c,state.cardWidth);
            maxR=Math.max(maxR,(c.x||0)+state.cardWidth+state.pad);
            maxB=Math.max(maxB,(c.y||0)+h+state.pad);
          }
          const stageW=Math.max(360,(q('#stage').clientWidth||620)-48);
          const scale=Math.min(1,stageW/maxR);
          wrap.style.width=`${Math.round(maxR*scale)}px`;
          wrap.style.height=`${Math.round(maxB*scale)}px`;
          board.style.width=`${Math.round(maxR)}px`;
          board.style.height=`${Math.round(maxB)}px`;
          board.style.background=pal.canvas;
          board.style.transform=`scale(${scale})`;
          const frag=document.createDocumentFragment();
          for(const c of inc){
            const h=estimateCardHeight(c,state.cardWidth);
            const card=document.createElement('div');
            card.className='free-card';
            card.style.left=`${Math.round(c.x||0)}px`;
            card.style.top=`${Math.round(c.y||0)}px`;
            card.style.width=`${state.cardWidth}px`;
            card.style.minHeight=`${h}px`;
            card.style.background=pal.background;
            card.style.color=pal.text;
            card.style.borderRadius=`${state.radius}px`;
            card.style.border=state.border?`1px solid ${pal.border}`:'none';
            card.style.boxShadow=state.shadow?pal.shadow:'none';
            const activeParts=PART_KEYS.filter(([pk])=>c.parts[pk]).map(([,lk])=>t(lk)).join(' · ');
            const headDiv=document.createElement('div');headDiv.className='fc-head';
            const nameSpan=document.createElement('span');nameSpan.textContent=c.info.name||c.info.author||'';
            const handleSpan=document.createElement('span');handleSpan.textContent=`@${c.info.author||''}`;
            headDiv.append(nameSpan,handleSpan);
            const bodyDiv=document.createElement('div');bodyDiv.className='fc-body';bodyDiv.textContent=c.info.text||'';
            const tagsDiv=document.createElement('div');tagsDiv.className='fc-tags';tagsDiv.textContent=activeParts;
            card.append(headDiv,bodyDiv,tagsDiv);
            let dragging=false,sx=0,sy=0,ox=0,oy=0;
            card.addEventListener('pointerdown',ev=>{
              ev.preventDefault();dragging=true;sx=ev.clientX;sy=ev.clientY;ox=c.x||0;oy=c.y||0;
              card.setPointerCapture?.(ev.pointerId);
            });
            card.addEventListener('pointermove',ev=>{
              if(!dragging)return;
              c.x=Math.max(0,Math.round(ox+(ev.clientX-sx)/scale));
              c.y=Math.max(0,Math.round(oy+(ev.clientY-sy)/scale));
              card.style.left=`${c.x}px`;card.style.top=`${c.y}px`;
            });
            const end=()=>{if(!dragging)return;dragging=false;renderFreeBoard();};
            card.addEventListener('pointerup',end);
            card.addEventListener('pointercancel',end);
            frag.append(card);
          }
          board.replaceChildren(frag);
        }

        function buildOptions(){
          if(state.mode==='excerpt'&&selection){
            return {
              excerpt:selection,
              theme:state.theme,
              pad:state.pad,
              radius:state.radius,
              shadow:state.shadow,
              border:state.border,
              footer:state.footer,
            };
          }
          const items=candidates.filter(c=>c.included).map(c=>({
            article:c.article,
            parts:{...c.parts},
            x:c.x,
            y:c.y,
            width:state.cardWidth,
          }));
          return {
            excerpt:null,
            items,
            theme:state.theme,
            layout:state.layout,
            pad:state.pad,
            gap:state.gap,
            radius:state.radius,
            cardWidth:state.cardWidth,
            shadow:state.shadow,
            border:state.border,
            footer:state.footer,
            fullText:state.fullText,
          };
        }

        let previewTimer=0,previewGen=0,previewUrl='';
        async function renderPreviewNow(){
          if(state.mode!=='excerpt'&&state.layout==='free'){renderFreeBoard();return;}
          q('#free-board-wrap').hidden=true;q('#preview-img').hidden=false;
          q('#stage-label').textContent=t('shotPreview');
          const gen=++previewGen;
          const st=q('#studio-status');
          st.textContent='…';
          try{
            const blob=await capturePost(article,buildOptions());
            if(gen!==previewGen)return;
            if(previewUrl)URL.revokeObjectURL(previewUrl);
            previewUrl=URL.createObjectURL(blob);
            q('#preview-img').src=previewUrl;
            st.textContent=`${Math.round(blob.size/1024)} KB PNG`;
          }catch(err){
            if(gen===previewGen)st.textContent=err?.message||'Preview error';
          }
        }
        function schedulePreview(){
          clearTimeout(previewTimer);
          if(state.mode!=='excerpt'&&state.layout==='free'){renderFreeBoard();return;}
          previewTimer=setTimeout(renderPreviewNow,140);
        }

        function syncStudioUI(){
          const isExcerpt=state.mode==='excerpt';
          for(const b of sRoot.querySelectorAll('#mode-seg button'))b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode));
          for(const b of sRoot.querySelectorAll('#theme-grid button'))b.setAttribute('aria-pressed',String(b.dataset.theme===state.theme));
          for(const b of sRoot.querySelectorAll('#layout-seg button'))b.setAttribute('aria-pressed',String(b.dataset.layout===state.layout));
          q('#layout-sec').hidden=isExcerpt;
          q('#posts-sec').hidden=isExcerpt;
          q('#parts-sec').hidden=isExcerpt;
          q('#row-gap').hidden=isExcerpt;
          q('#row-width').hidden=isExcerpt;
          q('#reset-free').hidden=isExcerpt||state.layout!=='free';
          renderPostList();
          const sel=candidates.find(c=>c.uid===state.selectedUid)||candidates[0];
          if(sel){
            q('#parts-title').textContent=`${t('shotParts')} · @${sel.info.author||'post'}`;
            for(const b of partsChips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!sel.parts[b.dataset.part]));
          }
          for(const b of edgeChips.querySelectorAll('button'))b.setAttribute('aria-pressed',String(!!state[b.dataset.edge]));
        }

        let finished=false;
        const finish=choice=>{
          if(finished)return;
          finished=true;
          if(activeStudioFinish===finish)activeStudioFinish=null;
          clearTimeout(previewTimer);
          previewGen++;
          if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
          document.removeEventListener('keydown',onKey,true);
          hostEl.remove();
          activeStudioShadow=null;
          magneticCursor?.update?.();
          resolve(choice);
          if(!choice)anchor?.focus?.();
        };
        activeStudioFinish=finish;
        const onKey=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();finish(null);}};
        document.addEventListener('keydown',onKey,true);
        q('#backdrop').addEventListener('click',ev=>{if(ev.target===q('#backdrop'))finish(null);});
        q('#close-x').addEventListener('click',()=>finish(null));
        q('#act-cancel').addEventListener('click',()=>finish(null));
        q('#refresh-preview').addEventListener('click',()=>renderPreviewNow());
        q('#act-copy').addEventListener('click',()=>finish({action:'copy',options:buildOptions()}));
        q('#act-download').addEventListener('click',()=>finish({action:'download',options:buildOptions()}));
        q('#act-both').addEventListener('click',()=>finish({action:'both',options:buildOptions()}));

        document.body.append(hostEl);
        magneticCursor?.update?.();
        syncStudioUI();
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
        let options={excerpt:settings.screenshotExcerpt?selection:null,thread:settings.screenshotThread,fullText:settings.screenshotFullText,footer:settings.screenshotFooter};
        if(event.altKey){
          const picked=await openStudio(button,article,options,selection);
          if(!picked)return;
          ({action,options}=picked);
        }
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='…';
        const blob=capturePost(article,options);
        let message;
        try{
          let copied=false;
          if(action!=='download')copied=await copyImage(blob).then(()=>true,error=>{if(error?.message!=='unsupported')console.warn('[X Minimal] Copy screenshot failed',error);return false;});
          const saved=action!=='copy'||!copied;
          const targetIdentity=postIdentity(primaryArticleForOptions(article,options))||current;
          if(saved)saveScreenshot(await blob,screenshotFilename(targetIdentity));
          else await blob;
          message=copied&&saved?t('shotBoth'):copied?t('shotCopy'):t('shotDownload');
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
