  // Liquid Glass and the magnetic cursor come from @tw527e/liquid-glass (MIT, Copyright (c) 2026 TW527E), inlined before this script's body.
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
  // The magnetic cursor is the library's iPadOS-style pointer. With 隱藏系統游標 (hideNative) the OS cursor is hidden while a
  // mouse is in use and comes back over native controls, on touch, under reduced motion and when it is turned off. X's own
  // rules decide what it snaps to: posts and disabled controls are skipped, a video only offers its bottom controls, a
  // slider snaps to its rail and a navigation item to its inner pill. Built on first use, so it costs nothing while off.
  function createMagneticCursor(getEnabled,getHideNative) {
    const SELECTOR='a[href],button,[role="button"],[role="link"],[role="slider"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],input:is([type="checkbox"],[type="radio"],[type="button"],[type="submit"]),summary,label,[data-cursor]';
    const VIDEO='[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]';
    const SLIDER='[role="slider"],input[type="range"]';
    let handle=null,chat=null,shown=false,hidden=false,disposed=false;
    function sliderRail(slider){
      const box=slider.getBoundingClientRect(),parent=slider.parentElement?.getBoundingClientRect();
      // Legacy X puts the slider role on a 32px thumb inside a thin rail.
      if(box.width<=64&&box.height<=64&&parent&&parent.width>0&&parent.height>0){
        if(parent.height<=12&&parent.width>box.width*1.5)return {rect:parent,vertical:false};
        if(parent.width<=12&&parent.height>box.height*1.5)return {rect:parent,vertical:true};
      }
      const vertical=slider.getAttribute('aria-orientation')==='vertical'||box.height>box.width;
      const rect=[...slider.children].map(e=>e.getBoundingClientRect()).find(r=>r.width>0&&r.height>0&&(vertical?r.width<=12&&r.height>=box.height*.7:r.height<=12&&r.width>=box.width*.7))||box;
      return {rect,vertical};
    }
    function resolve(el){
      const hit=el.closest(SELECTOR);
      if(!hit||hit.closest(':disabled,[aria-disabled="true"],[data-disabled]')||hit.matches('article')||hit.querySelector('article'))return null;
      const slider=hit.matches(SLIDER),frame=el.closest(VIDEO);
      if(frame){
        // Over a video only the control bar counts; the picture itself and large overlays stay free.
        const r=hit.getBoundingClientRect(),box=frame.getBoundingClientRect(),edge=box.bottom-Math.min(80,box.height/3);
        const control=hit.matches('button,[role="button"]')||slider,rail=slider?sliderRail(hit):null;
        const bottom=!!hit.closest('[class~="group/controls"],[data-testid="videoControls"],[data-testid="videoPlayerControls"]')||r.top>=edge||rail?.vertical&&rail.rect.bottom>=edge&&rail.rect.top>=box.top;
        if(!control||!bottom||!slider&&r.height>64||r.width>=box.width*.85&&r.height>=box.height*.75)return null;
      }
      if(slider)return {getBoundingClientRect:()=>sliderRail(hit).rect};
      if(hit.closest('[data-xm-nav]'))return hit.querySelector(':scope > .outline-focus,:scope > div,:scope > span')||hit;
      // Snap onto X's own circle so the ring lines up with X's hover highlight and tooltip.
      return roundLayer(hit)||hit;
    }
    // X draws round buttons and avatars on an inner layer (the like/repost circle sits around the icon,
    // wider than the button's own box), so the target itself has square corners. Find that layer.
    function roundLayer(target){
      if(!(target instanceof Element))return null;
      const box=target.getBoundingClientRect();
      if(!box.height)return null;
      const round=element=>{
        const r=element.getBoundingClientRect(),corner=parseFloat(getComputedStyle(element).borderTopLeftRadius)||0;
        return r.width>0&&r.height>=box.height*.6&&corner>=Math.min(r.width,r.height)/2-1;
      };
      if(round(target))return target;
      let depth=0;
      for(const element of target.querySelectorAll('div,span,img,svg')){
        if(++depth>12)break;
        if(round(element))return element;
      }
      return null;
    }
    function radius(target){return roundLayer(target)?999:undefined;}
    function variant(target){return target.closest?.('[data-xm-nav]')?'nav':target.matches?.(SLIDER)?'slider':undefined;}
    function update(){
      if(disposed)return;
      const on=!!getEnabled();
      if(!handle){
        if(!on||typeof LiquidGlass==='undefined')return;
        LiquidGlass.injectStyles(document,{components:false});
        // The settings dialog is a closed shadow root: pointer events only show its host, so it is hit-tested directly.
        hidden=!!getHideNative();
        handle=LiquidGlass.initCursor({hideNative:hidden,selector:SELECTOR,resolve,variant,radius,roots:[shadow]});
      }
      if(hidden!==!!getHideNative()){hidden=!hidden;handle.setHideNative(hidden);}
      let changed=shown!==on;shown=on;handle.setEnabled(on);
      if(chat!==chatRoot){if(chat)handle.removeRoot(chat);chat=chatRoot;if(chat)handle.addRoot(chat);changed=true;}
      if(changed)handle.refresh();
    }
    update();
    return {update,dispose(){disposed=true;handle?.destroy();handle=null;}};
  }
