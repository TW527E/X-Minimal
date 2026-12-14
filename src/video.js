  function syncVideoVolume(force=false){
    const input=$('#video-volume'),percent=Math.cbrt(videoVolume??document.querySelector('video')?.volume??1)*100;
    if(force||input!==shadow.activeElement)input.value=percent;
    input.disabled=!settings.enabled||!settings.rememberVideoVolume;
    input.nextElementSibling.textContent=`${Number(percent.toFixed(1))}%`;
  }
  function restoreVideoVolume(video){
    if(!settings.enabled||!settings.rememberVideoVolume||videoVolume===null||video.volume===videoVolume)return;
    videoWrites.set(video,videoVolume);video.volume=videoVolume;
  }
  function saveVideoVolume(value,track=true){
    if(value!==null&&!validVolume(value))return false;
    try { GM_setValue(AUDIO_KEY,value); }
    catch(error){status(`影片音量儲存失敗：${error.message||'請檢查 Tampermonkey storage。'}`,true);syncVideoVolume(true);return false;}
    if(track)markSyncFields({videoVolume},{videoVolume:value});
    videoVolume=value;if(track)syncController?.changed();
    for(const video of document.querySelectorAll('video'))restoreVideoVolume(video);
    syncVideoVolume();return true;
  }
  function scanVideos(scope=document){
    const videos=scope.querySelectorAll('video');
    for(const video of videos){
      mark(video.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"]')||video.parentElement,'video-frame');
      audioBalance?.attach(video);
      if(knownVideos.has(video))continue;
      knownVideos.add(video);restoreVideoVolume(video);
      for(const name of ['loadedmetadata','emptied','play'])video.addEventListener(name,()=>{
        if(name!=='play')videoGestures.delete(video);
        restoreVideoVolume(video);
      });
      video.addEventListener('volumechange',()=>{
        if(!settings.enabled||!settings.rememberVideoVolume)return;
        if(videoWrites.get(video)===video.volume)return;
        videoWrites.delete(video);
        if(Date.now()-Math.max(videoGestures.get(video)||0,volumeGesture)<2000){
          if(!saveVideoVolume(video.volume))restoreVideoVolume(video);
        }else restoreVideoVolume(video);
      });
    }
    if(videos.length||scope===document)audioBalance?.update();
  }
  function updateVideoAudio(){
    for(const video of document.querySelectorAll('video'))restoreVideoVolume(video);
    audioBalance?.update();
  }
  // X can render its volume slider in a deep tree or a separate popup outside the player.
  let draggingVideos=[],draggingVolume=false,volumeGesture=0;
  function isVolumeControl(element){
    if(!element.matches('[role="slider"],input[type="range"],[data-testid*="volume" i]'))return false;
    const labelled=(element.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
    return /volume|音量|ボリューム|볼륨/i.test([element.getAttribute('aria-label'),element.title,element.id,element.getAttribute('data-testid'),labelled].join(' '));
  }
  for(const name of ['pointerdown','keydown','wheel'])document.addEventListener(name,event=>{
    if(!event.isTrusted)return;
    if(name!=='wheel'&&document.querySelector('video'))audioBalance?.resume();
    const path=event.composedPath().filter(element=>element instanceof Element);
    if(path.includes(host))return;
    if(name==='pointerdown'){draggingVideos=[];draggingVolume=false;}
    if(path.some(isVolumeControl)){
      volumeGesture=Date.now();if(name==='pointerdown')draggingVolume=true;return;
    }
    if(path.some(element=>element.matches('[role="slider"],input[type="range"]')))return;
    for(const target of path){
      if(target.matches('main,body,html'))break;
      const videos=target.matches('video')?[target]:[...target.querySelectorAll('video')];
      if(videos.length){for(const video of videos)videoGestures.set(video,Date.now());if(name==='pointerdown')draggingVideos=videos;break;}
      if(target.matches('article'))break;
    }
  },{capture:true,passive:true});
  document.addEventListener('pointermove',event=>{
    if(event.isTrusted&&event.buttons){if(draggingVolume)volumeGesture=Date.now();for(const video of draggingVideos)videoGestures.set(video,Date.now());}
  },{capture:true,passive:true});
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,event=>{
    if(event.isTrusted){if(draggingVolume)volumeGesture=Date.now();for(const video of draggingVideos)videoGestures.set(video,Date.now());draggingVideos=[];draggingVolume=false;}
  },{capture:true,passive:true});
  $('#video-volume').addEventListener('input',event=>{
    if(saveVideoVolume((Number(event.target.value)/100)**3))status('影片音量已儲存至 Tampermonkey');
  });
