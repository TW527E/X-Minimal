  // One-click post screenshots. The post is copied with its computed styles written inline and its
  // images, video posters and web fonts embedded as data URLs, then drawn through an SVG
  // foreignObject onto a canvas, so the picture matches what is on screen without a server.
  const SHOT_SKIP=`${OWN_POST_ACTIONS},[data-testid="caret"],[aria-label*="Grok"],script,style,noscript,template,link,iframe`;
  // Properties that only matter for motion, input or compositing against the live page.
  // Custom properties are already resolved into the values that use them, and logical properties repeat the physical ones.
  const SHOT_IGNORED=/^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user-select|caret-color|backdrop-filter|-webkit-backdrop-filter|content-visibility|contain-intrinsic|view-transition|touch-action|-webkit-tap-highlight-color|overscroll-behavior|scroll-|inset-|block-size|inline-size|(min|max)-(block|inline)-size|(margin|padding|border|overflow|scroll-padding|scroll-margin)-(block|inline))/;
  // A computed border or outline width reads 0px while its style is none, but the copy starts from medium (3px).
  const SHOT_WIDTHS=[...['top','right','bottom','left'].map(side=>[`border-${side}-width`,`border-${side}-style`]),['outline-width','outline-style'],['column-rule-width','column-rule-style']];
  const SVG_NS='http://www.w3.org/2000/svg';
  const BLANK_IMAGE='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function screenshotFilename(post){
    return `${sanitizeFilenamePart(post.author,'user')}_${sanitizeFilenamePart(post.id,'0')}_screenshot.png`;
  }

  function capturePost(article){
    const defaults=new Map(),embedded=new Map(),references=new Set(),families=new Set(),pending=[];
    // On a post's own page the reply sort menu sits after the action bar, inside the article.
    const {actions}=postActionSlot(article);
    const trailing=node=>actions&&!actions.contains(node)&&actions.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING;
    let sandbox=null;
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
      if(!embedded.has(absolute.href))embedded.set(absolute.href,fetchImageBlob(absolute.href).then(blobDataURL).catch(()=>''));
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
      if(node.nodeType!==Node.ELEMENT_NODE||node.matches(SHOT_SKIP)||trailing(node))return null;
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
      copy.setAttribute('style',inlineStyle(style,defaultStyle(node),parent));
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
    async function draw(){
      try{
        const rect=article.getBoundingClientRect(),width=Math.ceil(rect.width);
        let bottom=rect.bottom;
        if(actions)for(let node=actions;node&&node!==article;node=node.parentElement)if(node.nextElementSibling){bottom=Math.min(bottom,actions.getBoundingClientRect().bottom+12);break;}
        const height=Math.ceil(bottom-rect.top);
        if(!width||!height)throw Error('這則貼文目前沒有顯示在畫面上。');
        const copy=clone(article,null);
        copy.style.margin='0';copy.style.transform='none';
        const frame=document.createElement('div');
        frame.setAttribute('style',`width:${width}px;height:${height}px;overflow:hidden;background:rgb(${themeRGB.join(',')})`);
        const styleSheet=document.createElement('style');frame.append(styleSheet);
        if(references.size){
          const defs=document.createElementNS(SVG_NS,'svg');defs.setAttribute('style','position:absolute;width:0;height:0;overflow:hidden');
          for(const id of references){const symbol=document.getElementById(id);if(symbol)defs.append(clone(symbol,null)||symbol.cloneNode(true));}
          frame.append(defs);
        }
        frame.append(copy);
        styleSheet.textContent=await fontFaces();
        await Promise.all(pending);
        const markup=new XMLSerializer().serializeToString(frame);
        const svg=`<svg xmlns="${SVG_NS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="100%" height="100%">${markup}</foreignObject></svg>`;
        const image=new Image();
        image.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await image.decode();
        const scale=Math.max(1,Math.min(3,Math.max(2,devicePixelRatio||1),16000/height,16000/width));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        const context=canvas.getContext('2d');
        context.scale(scale,scale);context.drawImage(image,0,0,width,height);
        return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('瀏覽器無法輸出截圖。')),'image/png'));
      }finally{sandbox?.remove();}
    }
    return draw();
  }
  function fetchImageBlob(url){
    return fetch(url,{credentials:'omit',mode:'cors'}).then(response=>{if(!response.ok)throw Error(response.status);return response.blob();}).catch(()=>new Promise((resolve,reject)=>{
      if(typeof GM_xmlhttpRequest!=='function'||!url.startsWith('https:')){reject(Error('fetch failed'));return;}
      GM_xmlhttpRequest({method:'GET',url,responseType:'blob',anonymous:true,timeout:20000,
        onload:response=>response.status===200&&response.response?resolve(response.response):reject(Error(response.status)),
        onerror:reject,ontimeout:reject});
    }));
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
    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function reset(button){
      if(button.disabled)return;
      button.removeAttribute('data-xm-download-error');button.removeAttribute('data-xm-shot-result');setIcon(button,ICON_CAMERA);
      // Writing an unchanged title still queues a mutation, and the page observer would answer it.
      const title=TITLE[settings.screenshotAction]||TITLE.copy,output=button.querySelector('.xm-media-result');
      if(button.title!==title)button.title=title;
      if(button.getAttribute('aria-label')!=='截圖貼文')button.setAttribute('aria-label','截圖貼文');
      if(output.textContent)output.textContent='';
    }
    function copyImage(blob){
      if(!navigator.clipboard?.write||typeof ClipboardItem!=='function')return Promise.reject(Error('unsupported'));
      // Handing the clipboard a promise keeps the click's user activation while the picture is drawn.
      return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
    }
    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_CAMERA);button.dataset.xmScreenshot=post.id;
      const output=button.querySelector('.xm-media-result');
      let timer=0;reset(button);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        if(button.disabled||!getEnabled())return;
        const current=postIdentity(article);if(!current)return;
        const action=event.shiftKey?'download':settings.screenshotAction;
        clearTimeout(timer);button.removeAttribute('data-xm-download-error');
        button.disabled=true;button.setAttribute('aria-busy','true');output.textContent='…';button.title='正在截圖…';
        const blob=capturePost(article);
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
