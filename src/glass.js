  // Liquid Glass is drawn by @tw527e/liquid-glass (inlined above this script's body). Each group below is one library
  // instance: its own tier, automatic step-down and remembered performance level. The timeline is one group; the
  // side rails, tabs, popups, composer and settings dialog share the other. All of them sample the same wallpaper.
  const glassGroups=new Map();
  function glassGroup(name,s){
    if(typeof LiquidGlass==='undefined')return null;
    const image=wallpaperImage||navImage;
    if(!image)return null;
    const background={image,fit:settings.backgroundFit,position:settings.backgroundPosition,dim:settings.backgroundDim/100,box:wallpaper};
    const backgroundKey=[navImageSource,background.fit,background.position,background.dim].join('|');
    const tier=s.tier??s.liquidTier??'auto',reduced=s.ignoreReducedTransparency?'ignore':'respect';
    let group=glassGroups.get(name);
    if(!group){
      LiquidGlass.injectStyles(document,{components:false});
      const lib=LiquidGlass.createLiquidGlass({
        background,tier,reducedTransparency:reduced,liteToggle:null,
        perf:{key:name==='timeline'?'x-minimal-liquid-performance':'x-minimal-ui-liquid-performance',rememberMs:5*3600000,
          storage:{get:key=>{try{return GM_getValue(key,null);}catch{return null;}},set:(key,value)=>{try{GM_setValue(key,value);}catch{}}}}
      });
      group={lib,backgroundKey,image,tier,reduced,frame:0,refresh(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.lib.refresh();});}};glassGroups.set(name,group);
      return group;
    }
    if(group.backgroundKey!==backgroundKey||group.image!==image){group.backgroundKey=backgroundKey;group.image=image;group.lib.setBackground(background);}
    if(group.tier!==tier){group.tier=tier;group.lib.setTier(tier);}
    if(group.reduced!==reduced){group.reduced=reduced;group.lib.setReducedTransparency(reduced);}
    return group;
  }
  // Keeps the shape of the inline controller this replaced, so every caller stays as it was: one controller per surface,
  // update(element) on each pass, and onState({renderer:'webgl'|'blur'|'solid'|'off',engine,reason,fade}) with the reason in
  // 繁體中文. renderer stays 'webgl' for both refracting paths, which the transparent-host selectors key on; engine tells the
  // compositor ('composite', no script while scrolling) from WebGL ('gl') for the settings page.
  function createLiquidGlass(getSettings,getImage,getThemeRGB,onState,options={}){
    const group=options.group||'timeline';
    const reasons={'not-visible':'此區域目前不在畫面內','context-lost':'WebGL 內容已中斷，暫用毛玻璃','reduced-transparency':'依系統減少透明度','forced-colors':'依系統高對比配色','backdrop-unavailable':'瀏覽器不支援背景模糊，使用實色','manual-lite':'第二層：只保留模糊','performance-lite':'效能自動降級到第二層','manual-move':'第一層：移動時隱藏折射邊','performance-move':'效能自動降級到第一層','image-unavailable':'背景圖片暫不可取樣，使用毛玻璃','image-security':'圖片未提供跨來源存取，使用毛玻璃','webgl-unavailable':'WebGL 暫不可用，使用毛玻璃','software-gpu':'未偵測到硬體加速，使用毛玻璃','composite-unfit':'玻璃過大或合成器準備失敗，改用 WebGL','composite-budget':'超過合成器的數量或像素上限，改用 WebGL'};
    let target=null,attached=null,surfaceKey='',lastState='',disposed=false;
    function emit(renderer,reason='',fade=false,engine=''){
      const state={renderer,engine,reason:reasons[reason]||(reason?`原因：${reason}`:''),fade:!!fade};
      const key=JSON.stringify(state);if(key!==lastState){lastState=key;onState(state);}
    }
    function report(state,element){
      if(disposed||element!==target||element!==attached?.element||!element.isConnected)return;
      const refracting=!['off','blur','solid'].includes(state.renderer);
      // The compositor never hides its rim while moving: a move tier means nothing there, so it is not reported as one.
      const reason=state.renderer==='composite'&&/-move$/.test(state.reason||'')?'':state.reason;
      emit(refracting?'webgl':state.renderer,reason,state.renderer==='composite'?false:state.fade,refracting?state.renderer:'');
    }
    function detach(){surfaceKey='';if(attached){const {lib,element}=attached;attached=null;lib.remove(element);}}
    function render(){
      if(disposed)return;
      const s=getSettings();
      if(!s.enabled||s.timelineMode!=='liquid'||!(s.showBackground&&s.background)||!target?.isConnected){detach();emit('off');return;}
      const glass=glassGroup(group,s);
      if(!glass){detach();emit('blur','image-unavailable');return;}
      if(attached&&attached.lib!==glass.lib)detach();
      const root=target.getRootNode();if(root instanceof ShadowRoot)LiquidGlass.injectStyles(root,{components:false});
      const surface={blur:s.blur,opacity:s.opacity/100,tint:getThemeRGB(),radius:(typeof options.radius==='function'?options.radius():options.radius)??28,inset:options.inset||0,
        highlight:options.highlight!==false,compactEdges:!!options.compactEdges,zIndex:Number.isFinite(options.zIndex)?options.zIndex:-1,
        local:!!options.local,onState:report};
      // A number, measured on this layout pass: a function would make the library lay out the page again on every scroll.
      if(options.extendTop)surface.extendTop=Math.max(0,Number(options.extendTop())||0);
      // add/update redraws every surface of the group, so it only runs when this one's options change.
      const key=JSON.stringify(surface);
      if(!attached){attached={lib:glass.lib,element:target};surfaceKey=key;glass.lib.add(target,surface);}
      else if(key!==surfaceKey){surfaceKey=key;glass.lib.update(target,surface);}
      // The page changed around it (this runs on every layout pass): a surface can move without a scroll or resize.
      else glass.refresh();
    }
    return {
      update(element){if(element!==target){detach();target=element;lastState='';}render();},
      resetPerformance(){glassGroups.get(group)?.lib.resetPerformance();render();},
      dispose(){disposed=true;detach();}
    };
  }
