  // Liquid Glass is rendered by @tw527e/liquid-glass (MIT, Copyright (c) 2026 TW527E), inlined before this script's body.
  /*
   * MIT License
   *
   * Copyright (c) 2026 X Minimal contributors
   * Copyright (c) 2026 TW527E
   * Copyright (c) 2026 Shohei Ohtaki
   * Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc
   *
   * Permission is hereby granted, free of charge, to any person obtaining a copy
   * of this software and associated documentation files (the "Software"), to deal
   * in the Software without restriction, including without limitation the rights
   * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
   * copies of the Software, and to permit persons to whom the Software is
   * furnished to do so, subject to the following conditions:
   *
   * The above copyright notice and this permission notice shall be included in all
   * copies or substantial portions of the Software.
   *
   * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
   * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
   * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
   * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
   * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
   * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
   * SOFTWARE.
   */
  // Cursor adapted from TW527E/tw527e.zip, MIT, Copyright (c) 2026 TW527E.
  function createMagneticCursor(getEnabled) {
    const fine=matchMedia('(hover: hover) and (pointer: fine)'),reduce=matchMedia('(prefers-reduced-motion: reduce)'),contrast=matchMedia('(forced-colors: active)');
    const INTERACTIVE='a[href],button,[role="button"],[role="link"],[role="slider"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],input:is([type="range"],[type="checkbox"],[type="radio"],[type="button"],[type="submit"]),select,summary,label,[data-cursor]';
    const TEXT_FIELD='input:is([type="text"],[type="search"],[type="email"],[type="url"],[type="password"],[type="tel"],[type="number"],:not([type])):not(:disabled),textarea:not(:disabled),[contenteditable="true"],[role="textbox"]';
    const css=`#xm-cursor-ring{position:fixed;top:0;left:0;z-index:2147483647;width:22px;height:22px;border-radius:50%;background:rgb(255 255 255 / .1);box-shadow:inset 0 0 0 1px rgb(255 255 255 / .12),0 2px 10px rgb(0 0 0 / .08);backdrop-filter:blur(3px) saturate(1.6) brightness(1.05);-webkit-backdrop-filter:blur(3px) saturate(1.6) brightness(1.05);opacity:0;pointer-events:none!important;will-change:transform;transition:opacity .15s,background-color .2s,box-shadow .2s;--xm-cursor-snap:rgb(20 22 28 / .12);--xm-cursor-wide:rgb(20 22 28 / .05);--xm-cursor-beam:rgb(20 22 28 / .6);--xm-cursor-edge:rgb(255 255 255 / .55)}#xm-cursor-ring[data-theme="dark"]{--xm-cursor-snap:rgb(255 255 255 / .18);--xm-cursor-wide:rgb(255 255 255 / .07);--xm-cursor-beam:rgb(255 255 255 / .65);--xm-cursor-edge:rgb(255 255 255 / .35)}#xm-cursor-ring.is-visible{opacity:1}#xm-cursor-ring::after{content:"";position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgb(255 255 255 / .2),transparent 48%);opacity:0;pointer-events:none}#xm-cursor-ring.is-snapped{background:var(--xm-cursor-snap);box-shadow:inset 0 1px 0 var(--xm-cursor-edge),inset 0 -1px 1px rgb(0 0 0 / .06),inset 1px 0 0 rgb(255 120 160 / .18),inset -1px 0 0 rgb(110 170 255 / .18),inset 0 0 0 1px rgb(255 255 255 / .12),0 6px 18px rgb(0 0 0 / .14);backdrop-filter:blur(0);-webkit-backdrop-filter:blur(0)}#xm-cursor-ring.is-snapped::after{opacity:1}#xm-cursor-ring.is-snapped.is-wide{background:var(--xm-cursor-wide);box-shadow:inset 0 1px 0 var(--xm-cursor-edge),inset 0 0 0 1px rgb(255 255 255 / .12)}#xm-cursor-ring.is-snapped.is-wide::after{opacity:.5}#xm-cursor-ring.is-text{background:var(--xm-cursor-beam);box-shadow:none;backdrop-filter:blur(0);-webkit-backdrop-filter:blur(0)}`;
    const style=document.createElement('style');style.textContent=css+'#xm-cursor-ring{margin:0;padding:0;border:0;overflow:visible;right:auto;bottom:auto}#xm-cursor-ring::backdrop{display:none!important;pointer-events:none!important}#xm-cursor-ring.is-snapped.is-nav{background:transparent;box-shadow:inset 0 1px 0 var(--xm-cursor-edge),inset 0 0 0 1px rgb(255 255 255 / .12)}';document.head.append(style);
    const ring=document.createElement('div');ring.id='xm-cursor-ring';ring.setAttribute('aria-hidden','true');document.body.append(ring);
    const shadowStyles=new Map(),abort=new AbortController(),options={passive:true,signal:abort.signal};
    const topLayer=typeof ring.showPopover==='function';if(topLayer)ring.setAttribute('popover','manual');
    let enabled=false,disposed=false,px=-100,py=-100,target=null,hovered=null,overlay=null,beam=null,down=false,radius=0,pad=5,raf=0,scrollPick=0,drawn=false,lastTick=0;
    const cur={x:px,y:py,w:22,h:22,r:11,s:1},radii=new WeakMap();
    function mount(hit){
      const dialog=hit?.closest('dialog[open],[popover]:popover-open'),destination=dialog||document.body;
      if(topLayer){if(!ring.matches(':popover-open')||overlay!==dialog){if(ring.matches(':popover-open'))ring.hidePopover();ring.showPopover();}overlay=dialog;return;}
      if(ring.parentElement===destination)return;
      const root=destination.getRootNode();
      if(root instanceof ShadowRoot&&!shadowStyles.has(root)){const copy=style.cloneNode(true);root.append(copy);shadowStyles.set(root,copy);}
      destination.append(ring);
    }
    function hide(){ring.classList.remove('is-visible','is-snapped','is-wide','is-nav','is-text','is-slider');if(topLayer&&ring.matches(':popover-open'))ring.hidePopover();cancelAnimationFrame(raf);cancelAnimationFrame(scrollPick);raf=scrollPick=0;target=hovered=beam=null;drawn=false;}
    function update(){
      if(!disposed){if(!ring.isConnected)document.body.append(ring);if(!style.isConnected)document.head.append(style);}
      enabled=!disposed&&!!getEnabled()&&fine.matches&&!reduce.matches&&!contrast.matches;
      if(!enabled||target&&!target.isConnected)hide();
    }
    function sliderGeometry(slider){
      const box=slider.getBoundingClientRect(),parent=slider.parentElement?.getBoundingClientRect();
      // Legacy X puts the slider role on a 32px thumb inside a thin rail.
      if(box.width<=64&&box.height<=64&&parent&&parent.width>0&&parent.height>0){
        if(parent.height<=12&&parent.width>box.width*1.5)return {rect:parent,vertical:false,legacy:true};
        if(parent.width<=12&&parent.height>box.height*1.5)return {rect:parent,vertical:true,legacy:true};
      }
      const vertical=slider.getAttribute('aria-orientation')==='vertical'||box.height>box.width;
      const rect=[...slider.children].map(e=>e.getBoundingClientRect()).find(r=>r.width>0&&r.height>0&&(vertical?r.width<=12&&r.height>=box.height*.7:r.height<=12&&r.width>=box.width*.7))||box;
      return {rect,vertical,legacy:false};
    }
    function legacySliderAt(element,frame){
      for(let branch=element,depth=0;branch&&branch!==frame&&depth<4;branch=branch.parentElement,depth++)for(const slider of branch.querySelectorAll('[role="slider"]')){
        const {rect,vertical,legacy}=sliderGeometry(slider);
        if(legacy&&px>=rect.left-(vertical?12:0)&&px<=rect.right+(vertical?12:0)&&py>=rect.top-(vertical?0:12)&&py<=rect.bottom+(vertical?0:12))return slider;
      }
      return null;
    }
    function goal(){
      const s=down?0.94:1;
      if(!target)return beam?{x:px,y:beam.y,w:3,h:beam.h,r:1.5,s}:{x:px,y:py,w:22,h:22,r:11,s};
      const rect=target.getBoundingClientRect();
      if(target.matches('[role="slider"],input[type="range"]')){
        const {rect:rail,vertical}=sliderGeometry(target);
        const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),size=down?18:14,cross=down?26:22;
        return vertical?{x:rail.x+rail.width/2,y:clamp(py,rail.top,rail.bottom),w:cross,h:size,r:7,s:1}:{x:clamp(px,rail.left,rail.right),y:rail.y+rail.height/2,w:size,h:cross,r:7,s:1};
      }
      const cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
      const shift=d=>Math.max(-8,Math.min(8,d*.2));
      return {x:cx+shift(px-cx),y:cy+shift(py-cy),w:rect.width+pad*2,h:rect.height+pad*2,r:Math.min(radius+pad,(rect.height+pad*2)/2,(rect.width+pad*2)/2),s};
    }
    const following=()=>!target&&Math.abs(cur.w-(beam?3:22))<.5&&Math.abs(cur.h-(beam?beam.h:22))<.5;
    function place(){ring.style.transform=`translate3d(${cur.x-cur.w/2}px,${cur.y-cur.h/2}px,0) scale(${cur.s})`;}
    function tick(now){
      raf=0;if(!enabled)return;
      const blend=1-Math.pow(.72,Math.min(100,Math.max(1,now-lastTick))/(1000/60));lastTick=now;
      if(target&&!target.isConnected){hide();return;}
      const g=goal();let moving=false;
      if(following()){cur.x=g.x;if(!beam)cur.y=g.y;}
      for(const key of ['x','y','w','h','r','s']){const d=g[key]-cur[key];if(Math.abs(d)>(key==='s'?.001:.1)){cur[key]+=d*blend;moving=true;}else cur[key]=g[key];}
      if(moving||!drawn){drawn=!moving;ring.style.width=`${cur.w}px`;ring.style.height=`${cur.h}px`;ring.style.borderRadius=`${cur.r}px`;place();}
      if(moving)raf=requestAnimationFrame(tick);
    }
    function kick(){if(enabled&&!raf){lastTick=performance.now();raf=requestAnimationFrame(tick);}}
    function textLine(x,y,hit){
      const root=hit?.getRootNode(),node=document.caretPositionFromPoint?.(x,y,root instanceof ShadowRoot?{shadowRoots:[root]}:undefined)?.offsetNode??document.caretRangeFromPoint?.(x,y)?.startContainer;
      if(!(node instanceof Text)||!node.data.trim())return null;
      const range=document.createRange();range.selectNodeContents(node);
      const height=parseFloat(getComputedStyle(node.parentElement||document.body).lineHeight);
      for(const r of range.getClientRects()){const gap=Number.isNaN(height)?2:Math.max((height-r.height)/2,0)+1;if(x>=r.left-2&&x<=r.right+2&&y>=r.top-gap&&y<=r.bottom+gap)return {y:r.top+r.height/2,h:r.height};}
      return null;
    }
    function pick(el){
      mount(el);
      const field=el?.closest(TEXT_FIELD);
      let hit=down&&target?.matches('[role="slider"],input[type="range"]')?target:field?null:el?.closest(INTERACTIVE);
      const videoFrame=el?.closest('[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]');
      if(videoFrame&&!down&&!hit?.matches('[role="slider"],input[type="range"]'))hit=legacySliderAt(el,videoFrame)||hit;
      if(hit&&((hit.closest(':disabled,[aria-disabled="true"],[data-disabled]')||hit.matches('article'))||hit.querySelector('article')))hit=null;
      if(hit&&videoFrame){
        const r=hit.getBoundingClientRect(),frame=videoFrame.getBoundingClientRect();
        const control=hit.matches('button,[role="button"],[role="slider"],input[type="range"]');
        const slider=hit.matches('[role="slider"],input[type="range"]')?sliderGeometry(hit):null,edge=frame.bottom-Math.min(80,frame.height/3);
        const bottom=!!hit.closest('[class~="group/controls"],[data-testid="videoControls"],[data-testid="videoPlayerControls"]')||r.top>=edge||slider?.vertical&&slider.rect.bottom>=edge&&slider.rect.top>=frame.top;
        if(!control||!bottom||!slider&&r.height>64||r.width>=frame.width*.85&&r.height>=frame.height*.75)hit=null;
      }
      const rect=field?.getBoundingClientRect();
      beam=field?{y:field.matches('textarea,[contenteditable="true"],[role="textbox"]')?py:rect.y+rect.height/2,h:(parseFloat(getComputedStyle(field).fontSize)||16)*1.25}:hit||videoFrame?null:textLine(px,py,el);
      ring.classList.toggle('is-text',!!beam);
      const rgb=el&&getComputedStyle(el).color.match(/[\d.]+/g)?.slice(0,3).map(Number);
      ring.dataset.theme=rgb&&rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>140?'dark':'light';
      if(hit===hovered)return;
      hovered=hit||null;target=hit?.closest('[data-xm-nav]')?hit.querySelector(':scope > .outline-focus,:scope > div,:scope > span')||hit:hit||null;drawn=false;ring.classList.remove('is-snapped','is-wide','is-nav','is-slider');
      if(!hit)return;
      const box=target.getBoundingClientRect(),wide=box.height>72;
      pad=wide?3:5;
      if(!radii.has(target))radii.set(target,Math.max(parseFloat(getComputedStyle(target).borderTopLeftRadius)||0,8));
      radius=radii.get(target);ring.classList.toggle('is-slider',target.matches('[role="slider"],input[type="range"]'));ring.classList.add('is-snapped');ring.classList.toggle('is-wide',wide);ring.classList.toggle('is-nav',!!hit.closest('[data-xm-nav]'));
    }
    function hitAtPoint(){let el=document.elementFromPoint(px,py),next,root;while((root=el===host?shadow:el?.shadowRoot)&&(next=root.elementFromPoint(px,py))&&next!==el)el=next;return el;}
    function move(e){
      if(!enabled||e.pointerType!=='mouse')return;
      px=e.clientX;py=e.clientY;
      if(down&&!getSelection()?.isCollapsed){hide();return;}
      if(!ring.classList.contains('is-visible')){cur.x=px;cur.y=py;ring.classList.add('is-visible');}
      // 設定面板是封閉 Shadow DOM，composedPath 只看得到 host；在 host 上時改用 hitAtPoint 找到裡面的控制項。
      let target=e.composedPath().find(node=>node instanceof Element)||null;
      if(target===host)target=hitAtPoint();
      pick(target);
      if(following()){cur.x=px;if(!beam)cur.y=py;place();}
      kick();
    }
    function repick(){if(!enabled||scrollPick)return;scrollPick=requestAnimationFrame(()=>{scrollPick=0;pick(hitAtPoint());drawn=false;kick();});}
    window.addEventListener('pointermove',move,{...options,capture:true});
    window.addEventListener('scroll',repick,{...options,capture:true});window.addEventListener('resize',repick,options);
    window.addEventListener('pointerdown',()=>{down=true;kick();},{...options,capture:true});
    window.addEventListener('pointerup',()=>{down=false;kick();},{...options,capture:true});
    window.addEventListener('blur',hide,options);document.documentElement.addEventListener('pointerleave',hide,options);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();},options);
    for(const preference of [fine,reduce,contrast])preference.addEventListener('change',update);
    update();
    return {update,dispose(){disposed=true;hide();abort.abort();for(const preference of [fine,reduce,contrast])preference.removeEventListener('change',update);for(const copy of shadowStyles.values())copy.remove();style.remove();ring.remove();}};
  }

