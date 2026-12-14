  function syncVideoVolume(force=false){
    const input=$('#video-volume'),percent=Math.cbrt(videoVolume??document.querySelector('video')?.volume??1)*100;
    if(force||input!==shadow.activeElement)input.value=percent;
    input.disabled=!settings.enabled||!settings.rememberVideoVolume;
    input.nextElementSibling.textContent=`${Number(percent.toFixed(1))}%`;
  }
  // X sets each player to its own stored volume (on load, and again when you unmute). The remembered volume wins,
  // but if X keeps rewriting one video several times a second the script stops for a moment instead of fighting it.
  const VOLUME_GESTURE_MS=1500,volumeGuards=new WeakMap();
  function restoreVideoVolume(video){
    if(!settings.enabled||!settings.rememberVideoVolume||videoVolume===null)return;
    if(Math.abs(video.volume-videoVolume)<0.001||Date.now()-volumeGesture<VOLUME_GESTURE_MS)return;
    const now=Date.now();let guard=volumeGuards.get(video);
    if(!guard||now-guard.at>1000){guard={at:now,count:0};volumeGuards.set(video,guard);}
    if(++guard.count>4)return;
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
      for(const name of ['loadedmetadata','play'])video.addEventListener(name,()=>restoreVideoVolume(video));
      video.addEventListener('volumechange',()=>{
        if(!settings.enabled||!settings.rememberVideoVolume)return;
        const written=videoWrites.get(video);
        if(written!==undefined&&Math.abs(written-video.volume)<0.001){videoWrites.delete(video);return;}
        // Muting and unmuting keep the level; only the level itself is remembered.
        if(videoVolume!==null&&Math.abs(video.volume-videoVolume)<0.001)return;
        // Only a change made on a volume control counts as the user's choice. Clicks elsewhere on the player
        // (unmute, play) let X apply its own stored level, which is put back to the remembered one.
        if(Date.now()-volumeGesture<VOLUME_GESTURE_MS){if(!saveVideoVolume(video.volume))restoreVideoVolume(video);}
        else restoreVideoVolume(video);
      });
    }
    if(videos.length||scope===document)audioBalance?.update();
  }
  function updateVideoAudio(){
    for(const video of document.querySelectorAll('video'))restoreVideoVolume(video);
    audioBalance?.update();
  }
  // X can render its volume slider in a deep tree or a separate popup outside the player.
  let draggingVolume=false,volumeGesture=0;
  function isVolumeControl(element){
    if(!element.matches('[role="slider"],input[type="range"],[data-testid*="volume" i]'))return false;
    // A slider inside a player counts even when X leaves it unlabelled. The other one there is the seek bar,
    // and treating that as a volume gesture only lets X's own writes through while it is dragged.
    if(element.closest('[data-xm-video-frame],[data-testid="videoPlayer"],[data-testid="videoComponent"]'))return true;
    const labelled=(element.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
    return /volume|音量|ボリューム|볼륨/i.test([element.getAttribute('aria-label'),element.title,element.id,element.getAttribute('data-testid'),labelled].join(' '));
  }
  for(const name of ['pointerdown','keydown','wheel'])document.addEventListener(name,event=>{
    if(!event.isTrusted)return;
    if(name!=='wheel'&&document.querySelector('video'))audioBalance?.resume();
    const path=event.composedPath().filter(element=>element instanceof Element);
    if(path.includes(host)||path.includes(launcherHost))return;
    if(name==='pointerdown')draggingVolume=false;
    if(path.some(isVolumeControl)){volumeGesture=Date.now();if(name==='pointerdown')draggingVolume=true;}
  },{capture:true,passive:true});
  document.addEventListener('pointermove',event=>{if(event.isTrusted&&event.buttons&&draggingVolume)volumeGesture=Date.now();},{capture:true,passive:true});
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,event=>{
    if(event.isTrusted&&draggingVolume){volumeGesture=Date.now();draggingVolume=false;}
  },{capture:true,passive:true});
  $('#video-volume').addEventListener('input',event=>{
    if(saveVideoVolume((Number(event.target.value)/100)**3))status('影片音量已儲存至 Tampermonkey');
  });
