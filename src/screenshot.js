  // One-click post screenshots. The post is copied with its computed styles written inline and its
  // images, video posters and web fonts embedded as data URLs, then drawn through an SVG
  // foreignObject onto a canvas, so the picture matches what is on screen without a server.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],:is(button,[role="button"]):has(use[href^="#icon-more-dots-"]),[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  // Properties that only matter for motion, input or compositing against the live page.
  // Custom properties are already resolved into the values that use them, and logical properties repeat the physical ones.
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret-color|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain-intrinsic|view-transition|touch-action|-webkit-tap-highlight-color|overscroll-behavior|scroll-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline))/;
  // A computed border or outline width reads 0px while its style is none, but the copy starts from medium (3px).
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  // X's own timeline column width; wider posts are laid out at this width for the picture.
  const SHOT_COLUMN=598;
  // Narrow enough for a portrait photo, wide enough that the action bar keeps its spacing.
  const SHOT_MIN_COLUMN=420;
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function screenshotFilename(post){
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.png`;
  }

  // One capture: the computed-style defaults, embedded files and fonts it collected, and the hidden
  // iframe that measures defaults. Copies of several articles or parts of one share it.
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
    // Write what differs from a bare element of the same kind, and anything the copy would otherwise inherit wrongly.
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
      // Text that fits on screen can come out a pixel wider in another engine's drawing (Safari):
      // let it run on instead of cutting a whole name down to "…".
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
      // A static copy cannot scroll: move the children instead, so a swiped photo carousel stays where it was.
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
    // A copy of a whole post. On a post's own page the reply sort menu sits after the action bar,
    // inside the article: it is left out and the picture ends just below the action bar.
    // `column` sets the width outright, so the posts of a thread come out the same width.
    function copyArticle(article,column){
      const {actions}=postActionSlot(article);
      const restore=narrow(article,column);
      try{return copyNarrowed(article,actions);}finally{restore();}
    }
    function fitColumn(article){
      const restore=narrow(article);
      try{return Math.ceil(article.getBoundingClientRect().width);}finally{restore();}
    }
    // A wide timeline leaves a short portrait photo with a wide empty band beside it. Lay the post
    // out at X's own column width while it is copied; it is put back before the page paints.
    function narrow(article,column){
      const live=article.getBoundingClientRect().width;
      if(column&&live<=column+1||live<=SHOT_MIN_COLUMN+1)return ()=>{};
      const width=article.style.getPropertyValue('width'),widthPriority=article.style.getPropertyPriority('width');
      const max=article.style.getPropertyValue('max-width'),maxPriority=article.style.getPropertyPriority('max-width');
      const set=value=>{article.style.setProperty('width',`${value}px`,'important');article.style.setProperty('max-width',`${value}px`,'important');};
      const start=Math.min(column||SHOT_COLUMN,live);
      set(start);
      if(column)return ()=>restore();
      // X keeps a portrait photo at a fixed size, so the column can shrink to what is drawn in it.
      // Every line of text already fits, so nothing rewraps.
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
    // How far right the post's text, pictures and boxes reach, plus the article's own right padding.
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
    function copyNarrowed(article,actions){
      const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
      let bottom=rect.bottom;
      if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
      const height=Math.ceil(bottom-rect.top);
      if(!width||!height)throw Error('這則貼文目前沒有顯示在畫面上。');
      skipNode=node=>actions&&!actions.contains(node)&&actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING;
      const tone=nativeColors();
      try{
        const node=clone(article,null);
        node.style.margin='0';node.style.transform='none';
        return {node,width,height};
      }finally{skipNode=null;tone();}
    }
    // A copy of any element on its own, with everything it inherits written out.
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
        // Safari loads the images inside a foreignObject lazily: the first draw can leave them blank,
        // so it draws the picture again until they are in. Other browsers draw it once.
        for(let pass=0;pass<(SAFARI?3:1);pass++){
          const picture=new Image();picture.src=source;
          await picture.decode();
          if(pass)await new Promise(resolve=>setTimeout(resolve,120));
          context.clearRect(0,0,width,height);context.drawImage(picture,0,0,width,height);
        }
        return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('瀏覽器無法輸出截圖。')),'image/png'));
      }finally{sandbox?.remove();sandbox=null;}
    }
    return {copyArticle,copyElement,fitColumn,image,noteFamily,render};
  }

  const SHOW_MORE='[data-testid="tweet-text-show-more-link"]';
  function ownedPart(article,selector){return [...article.querySelectorAll(selector)].find(element=>ownsPostContent(article,element))||null;}
  // X joins a reply to the post above it with a short line through the avatar column: above the
  // reply's avatar, and below the replied-to post's avatar.
  function threadLine(article,upward){
    const avatar=ownedPart(article,'[data-testid="Tweet-User-Avatar"]');
    if(!avatar)return false;
    const box=avatar.getBoundingClientRect(),center=(box.left+box.right)/2;
    for(const line of article.querySelectorAll('div')){
      const rect=line.getBoundingClientRect();
      if(rect.width<=0||rect.width>3||rect.height<4||Math.abs((rect.left+rect.right)/2-center)>4||!ownsPostContent(article,line))continue;
      if(upward?rect.bottom<=box.top+2:rect.top>=box.bottom-2)return true;
    }
    return false;
  }
  // The posts above this one in the same thread, oldest first, as far as they are on the page.
  function threadParents(article){
    const parents=[];
    for(let current=article;parents.length<8&&threadLine(current,true);){
      const previous=current.closest('[data-testid="cellInnerDiv"]')?.previousElementSibling?.querySelector('article');
      if(!previous||!threadLine(previous,false))break;
      parents.unshift(previous);current=previous;
    }
    return parents;
  }
  function showMoreButton(article){
    const control=ownedPart(article,SHOW_MORE);
    return control&&(control.localName==='button'||control.getAttribute('role')==='button')?control:null;
  }
  // X's "Show more" on a long post expands it in place; wait for the button to go away.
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
    const date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric'}):'';
    const text=(ownedPart(article,POST_TEXT)?.textContent||'').replace(/\s+/g,' ').trim();
    return {...identity,name,date,text,url:identity?`https://x.com/${identity.author}/status/${identity.id}`:''};
  }
  function shotPalette(article){
    const vars=getComputedStyle(root),text=ownedPart(article,POST_TEXT)||ownedPart(article,'[data-testid="User-Name"] span')||article;
    const style=getComputedStyle(text);
    return {
      background:`rgb(${themeRGB.join(',')})`,text:style.color,font:style.fontFamily,
      muted:vars.getPropertyValue('--xm-muted').trim()||'#536471',line:vars.getPropertyValue('--xm-line').trim()||'#cfd9de'
    };
  }
  function element(tag,style,text){const node=document.createElement(tag);node.setAttribute('style',style);if(text)node.textContent=text;return node;}
  const SHOT_FOOTER=112;
  // A footer like a shared article card: the post's opening words, author and date, and a QR code to the post.
  function shotFooter(details,palette,width,top,padding){
    const footer=element('div',`position:absolute;left:0;top:${top}px;width:${width}px;height:${SHOT_FOOTER}px;box-sizing:border-box;padding:16px ${padding}px;border-top:1px solid ${palette.line};display:flex;align-items:center;gap:16px;font-family:${palette.font};color:${palette.text}`);
    const info=element('div','flex:1;min-width:0;display:flex;flex-direction:column;gap:6px');
    info.append(
      element('div','font-size:15px;line-height:20px;font-weight:700;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere',details.text||`${details.name} 的貼文`),
      element('div',`font-size:13px;line-height:16px;color:${palette.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`,[details.name,details.author&&`@${details.author}`].filter(Boolean).join(' ')+(details.date?` · ${details.date}`:'')),
      element('div',`font-size:12px;line-height:16px;color:${palette.muted}`,'掃描 QR code 在 X 查看原文')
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
  // The whole post, or the thread down to it, stacked as on the page.
  async function shootPosts(articles,main,footer){
    const renderer=createShotRenderer(),palette=shotPalette(main);
    const column=articles.length>1?Math.max(...articles.map(renderer.fitColumn)):0;
    const copies=articles.map(article=>renderer.copyArticle(article,column));
    const width=Math.max(...copies.map(copy=>copy.width));
    const frame=element('div','');
    let top=0;
    for(const copy of copies){
      const slot=element('div',`position:absolute;left:0;top:${top}px;width:${copy.width}px;height:${copy.height}px;overflow:hidden`);
      slot.append(copy.node);frame.append(slot);top+=copy.height;
    }
    if(footer){frame.append(shotFooter(postDetails(main),palette,width,top,16));top+=SHOT_FOOTER;}
    frame.setAttribute('style',`position:relative;width:${width}px;height:${top}px;overflow:hidden;background:${palette.background}`);
    renderer.noteFamily(palette.font);
    return renderer.render(frame,width,top);
  }
  // A passage card: the author, then the selected lines with two lines above and below fading out.
  async function shootExcerpt(article,{range,text},footer){
    const renderer=createShotRenderer(),palette=shotPalette(article),details=postDetails(article);
    const box=text.getBoundingClientRect(),style=getComputedStyle(text);
    const lineHeight=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.3||20;
    const rects=[...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0);
    if(!rects.length)throw Error('選取的文字目前沒有顯示在畫面上。');
    const first=Math.max(box.top,Math.min(...rects.map(rect=>rect.top))-3),last=Math.min(box.bottom,Math.max(...rects.map(rect=>rect.bottom))+3);
    // Two lines of text on each side, skipping the empty lines between paragraphs.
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
    const padding=28,width=textWidth+padding*2,header=40,gap=20;
    const frame=element('div','');
    const author=element('div',`position:absolute;left:${padding}px;top:${padding}px;width:${textWidth}px;height:${header}px;display:flex;align-items:center;gap:12px;font-family:${palette.font};color:${palette.text}`);
    const avatar=ownedPart(article,'[data-testid="Tweet-User-Avatar"] img');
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
    copy.style.position='absolute';copy.style.left='0';copy.style.top=`${box.top-top}px`;copy.style.width=`${textWidth}px`;
    view.append(copy);frame.append(author,view);
    let total=padding+header+gap+height+padding;
    if(footer){frame.append(shotFooter(details,palette,width,total,padding));total+=SHOT_FOOTER;}
    frame.setAttribute('style',`position:relative;width:${width}px;height:${total}px;overflow:hidden;background:${palette.background}`);
    renderer.noteFamily(palette.font);
    return renderer.render(frame,width,total);
  }
  async function capturePost(article,options){
    if(options.excerpt)return shootExcerpt(article,options.excerpt,options.footer);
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
  // Large photos make the SVG huge, and Safari then drops them: anything over 2048 px is resized first.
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
  // A picture always uses X's own text colours: the light text of a see-through timeline would vanish on its solid card.
  // The tone is lifted only while the copy reads styles, within one task, so the page never paints without it.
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

  function createPostScreenshot(getEnabled){
    const ACTION='[data-xm-screenshot]';
    const ICON_CAMERA='M9.4 4h5.2l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.9l1.5-2Zm1 2-1.5 2H4v10h16V8h-4.9l-1.5-2h-3.2ZM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Zm0 2a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';
    const TITLE={copy:'截圖這則貼文並複製；按住 Shift 再點改為下載',download:'截圖這則貼文並下載 PNG',both:'截圖這則貼文，複製並下載 PNG'};
    const HINT='。先選取文字可只截那一段；按住 Alt 再點可選這次的截圖方式';
    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function reset(button){
      if(button.disabled)return;
      button.removeAttribute('data-xm-download-error');button.removeAttribute('data-xm-shot-result');setIcon(button,ICON_CAMERA);
      // Writing an unchanged title still queues a mutation, and the page observer would answer it.
      const title=(TITLE[settings.screenshotAction]||TITLE.copy)+HINT,output=button.querySelector('.xm-media-result');
      if(button.title!==title)button.title=title;
      if(button.getAttribute('aria-label')!=='截圖貼文')button.setAttribute('aria-label','截圖貼文');
      if(output.textContent)output.textContent='';
    }
    function copyImage(blob){
      if(!navigator.clipboard?.write||typeof ClipboardItem!=='function')return Promise.reject(Error('unsupported'));
      // Handing the clipboard a promise keeps the click's user activation while the picture is drawn.
      return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
    }
    // Alt+click: choose this capture's options and whether to copy or download.
    function pickOptions(anchor,article,options,selection){
      return new Promise(resolve=>{
        const rows=[
          selection&&['excerpt','只截選取的段落'],
          threadParents(article).length&&['thread','包含被回覆的貼文'],
          showMoreButton(article)&&['fullText','先展開全文'],
          ['footer','加上 QR code 資訊卡']
        ].filter(Boolean);
        const menu=document.createElement('div');
        menu.className='xm-quality-menu xm-shot-menu';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','截圖選項');
        for(const [key,label] of rows){
          const row=document.createElement('label'),box=document.createElement('input'),text=document.createElement('span');
          box.type='checkbox';box.dataset.option=key;box.checked=key==='excerpt'?!!options.excerpt:!!options[key];text.textContent=label;
          row.append(box,text);menu.append(row);
        }
        const buttons=document.createElement('div');buttons.className='xm-shot-actions';
        buttons.innerHTML='<button type="button" data-action="copy">複製</button><button type="button" data-action="download">下載</button>';
        menu.append(buttons);
        const sync=()=>{const excerpt=menu.querySelector('[data-option="excerpt"]')?.checked;for(const key of ['thread','fullText']){const box=menu.querySelector(`[data-option="${key}"]`);if(box)box.disabled=!!excerpt;}};
        menu.addEventListener('change',sync);sync();
        const finish=choice=>{
          menu.remove();document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onOutside,true);
          resolve(choice);
        };
        const onKey=event=>{if(event.key==='Escape'){event.preventDefault();finish(null);anchor.focus();}};
        const onOutside=event=>{if(!menu.contains(event.target)&&event.target!==anchor)finish(null);};
        buttons.addEventListener('click',event=>{
          const choice=event.target.closest('button[data-action]');
          if(!choice)return;
          event.preventDefault();event.stopPropagation();
          const checked=key=>!!menu.querySelector(`[data-option="${key}"]`)?.checked;
          finish({action:choice.dataset.action,options:{excerpt:checked('excerpt')?selection:null,thread:checked('thread'),fullText:checked('fullText'),footer:checked('footer')}});
        });
        document.body.append(menu);
        const rect=anchor.getBoundingClientRect(),height=menu.offsetHeight;
        const top=rect.bottom+4+height>innerHeight?Math.max(4,rect.top-4-height):rect.bottom+4;
        menu.style.cssText=`position:fixed;left:${Math.round(Math.min(rect.left,innerWidth-menu.offsetWidth-4))}px;top:${Math.round(top)}px;z-index:100000;`;
        document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onOutside,true);
        menu.querySelector('button[data-action]')?.focus();
      });
    }
    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_CAMERA);button.dataset.xmScreenshot=post.id;
      const output=button.querySelector('.xm-media-result');
      let timer=0,held=null;reset(button);
      // Clicking can clear a selection, so remember it as the press starts.
      button.addEventListener('pointerdown',()=>{held=postSelection(article);},true);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        const selection=held||postSelection(article);held=null;
        if(button.disabled||!getEnabled())return;
        const current=postIdentity(article);if(!current)return;
        let action=event.shiftKey?'download':settings.screenshotAction;
        let options={excerpt:settings.screenshotExcerpt?selection:null,thread:settings.screenshotThread,fullText:settings.screenshotFullText,footer:settings.screenshotFooter};
        if(event.altKey){
          const picked=await pickOptions(button,article,options,selection);
          if(!picked)return;
          ({action,options}=picked);
        }
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='正在截圖…';
        const blob=capturePost(article,options);
        let message;
        try{
          let copied=false;
          if(action!=='download')copied=await copyImage(blob).then(()=>true,error=>{if(error?.message!=='unsupported')console.warn('[X 極簡] 複製截圖失敗',error);return false;});
          const saved=action!=='copy'||!copied;
          if(saved)saveScreenshot(await blob,screenshotFilename(current));
          else await blob;
          message=copied&&saved?'已複製並下載截圖':copied?'已複製截圖':action==='download'?'已下載截圖':'無法複製圖片，已改為下載';
          setIcon(button,ICON_DONE);output.textContent='';
        }catch(error){
          console.warn('[X 極簡] 截圖失敗',error);
          message=`截圖失敗：${error?.message||'請重試'}`;
          button.setAttribute('data-xm-download-error','');setIcon(button,ICON_ERROR);output.textContent='!';
        }finally{button.disabled=false;button.removeAttribute('aria-busy');}
        button.title=message;button.setAttribute('aria-label',message);button.setAttribute('data-xm-shot-result','');
        timer=setTimeout(()=>reset(button),2500);
      });
      return button;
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
        if(button){if(!button.disabled&&!button.hasAttribute('data-xm-shot-result'))reset(button);tintPostAction(button,slot.native);continue;}
        placePostAction(article,makeButton(article,post,slot.native),slot);
      }
    }
    return {update};
  }
