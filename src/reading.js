  const TCO=/\/\/t\.co\//i;
  const HTTP_URL=/^https?:\/\/\S+$/i;
  let timeWatch=null,timeTick=0,timeWriting=false;

  function formatPostTimeValue(iso){
    const date=new Date(iso);
    if(Number.isNaN(date.getTime()))return null;
    const now=new Date();
    const opts={month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false};
    if(date.getFullYear()!==now.getFullYear())opts.year='numeric';
    return new Intl.DateTimeFormat(undefined,opts).format(date);
  }
  function postTimeModeActive(){
    return settings.enabled&&settings.postTimeMode!=='relative';
  }
  function shouldFormatPostTime(iso){
    if(settings.postTimeMode==='absolute')return true;
    if(settings.postTimeMode!=='mixed')return false;
    const age=Date.now()-new Date(iso).getTime();
    return Number.isFinite(age)&&age>=24*60*60*1000;
  }
  function writePostTime(time,text){
    timeWriting=true;
  try{if(time.firstChild?.nodeType===3){if(time.firstChild.data!==text)time.firstChild.data=text;}
    else if(time.textContent!==text)time.textContent=text;}finally{timeWriting=false;}
  }
  function restorePostTime(time){
    const stored=time.getAttribute('data-xm-time-native');
    if(stored===null)return;
    writePostTime(time,stored);
    time.removeAttribute('data-xm-time-native');
    unmark(time,'time-formatted');
  }
  function applyPostTime(time){
    if(!time?.matches('time[datetime]'))return;
    const iso=time.getAttribute('datetime');
    if(!iso)return;
    if(!postTimeModeActive()||!shouldFormatPostTime(iso)){restorePostTime(time);return;}
    const next=formatPostTimeValue(iso);
    if(!next)return;
    if(!time.hasAttribute('data-xm-time-native'))time.setAttribute('data-xm-time-native',time.textContent);
    mark(time,'time-formatted');
    writePostTime(time,next);
  }
  function scanPostTimes(scope){
    for(const time of scope.querySelectorAll('time[datetime]')){
      if(!postTimeModeActive()){restorePostTime(time);continue;}
      if(settings.postTimeMode==='mixed'&&!shouldFormatPostTime(time.getAttribute('datetime')))restorePostTime(time);
      else applyPostTime(time);
    }
  }
  function ensurePostTimeWatch(){
    if(timeWatch)return;
    timeWatch=new MutationObserver(records=>{
      if(timeWriting||!postTimeModeActive())return;
      for(const record of records){
        if(record.type!=='characterData')continue;
        const time=(record.target.nodeType===3?record.target.parentElement:record.target)?.closest?.('time[datetime]');
        if(!time)continue;
        if(shouldFormatPostTime(time.getAttribute('datetime')))applyPostTime(time);
        else restorePostTime(time);
      }
    });
    timeWatch.observe(document.body,{characterData:true,subtree:true});
  }
  function ensurePostTimeTick(){
    clearInterval(timeTick);
    timeTick=0;
    if(!postTimeModeActive())return;
    ensurePostTimeWatch();
    if(settings.postTimeMode!=='mixed')return;
    timeTick=setInterval(()=>{
      const primary=document.querySelector('[data-xm-primary]');
      if(primary)scanPostTimes(primary);
    },60000);
  }

  function mediaPhotosInArticle(article){
    const photos=[];
    for(const img of article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')){
      if(!ownsPostContent(article,img))continue;
      if(img.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"],video'))continue;
      photos.push(img);
    }
    return photos;
  }
  // X shows several photos as a swipe carousel: a ScrollSnap list in the older layout, a slider in some builds.
  const MEDIA_TRACK='[data-testid="ScrollSnap-List"],[role="slider"]';
  function mediaGridRoot(article,photos){
    if(photos.length<2)return null;
    const tracks=[...article.querySelectorAll(MEDIA_TRACK)].filter(track=>ownsPostContent(article,track)&&photos.filter(img=>track.contains(img)).length>1);
    if(tracks.length){
      tracks.sort((a,b)=>b.querySelectorAll('img').length-a.querySelectorAll('img').length);
      // The carousel sits in a box that keeps its height with an inline padding-bottom; the grid replaces that box.
      let box=tracks[0].parentElement;
      for(let node=box;node&&node!==article;node=node.parentElement)if(node.style.paddingBottom){box=node;break;}
      return box;
    }
    return null;
  }
  function scanMediaGrid(scope){
    const active=settings.enabled&&settings.imageGrid;
    for(const previous of scope.querySelectorAll('[data-xm-media-grid]'))if(!active)unmark(previous,'media-grid');
    if(!active){
      for(const badge of scope.querySelectorAll('[data-xm-grid-more]'))badge.remove();
      return;
    }
    for(const article of scope.querySelectorAll('article')){
      const photos=mediaPhotosInArticle(article);
      const root=mediaGridRoot(article,photos);
      for(const old of article.querySelectorAll('[data-xm-media-grid]'))if(old!==root)unmark(old,'media-grid');
      if(!root){continue;}
      const count=Math.min(photos.length,4);
      const shown=count<photos.length?String(count):String(photos.length);
      mark(root,'media-grid',shown);
      let badge=root.querySelector('[data-xm-grid-more]');
      if(photos.length>4){
        if(!badge){badge=document.createElement('span');badge.setAttribute('data-xm-grid-more','');badge.setAttribute('aria-hidden','true');root.append(badge);}
        badge.textContent=`+${photos.length-4}`;
      }else badge?.remove();
    }
  }

  function expandedTcoUrl(anchor){
    for(const raw of [anchor.textContent,anchor.getAttribute('title'),anchor.getAttribute('aria-label')]){
      const text=(raw||'').trim();
      if(!HTTP_URL.test(text)||TCO.test(text))continue;
      try{const url=new URL(text);if(url.protocol==='https:'||url.protocol==='http:')return url.href;}catch{}
    }
    const card=anchor.closest('[data-testid="card.wrapper"],[data-testid="card.layoutSmall"],[data-testid="card.layoutLarge"]');
    if(card){
      for(const link of card.querySelectorAll('a[href^="http"]')){
        if(TCO.test(link.href))continue;
        try{const url=new URL(link.href);if(url.protocol==='https:'||url.protocol==='http:')return url.href;}catch{}
      }
    }
    return null;
  }
  function openTcoTarget(url,event){
    const blank=event.button===1||event.ctrlKey||event.metaKey;
    if(blank){
      const tab=window.open(url,'_blank','noopener,noreferrer');
      if(tab)tab.opener=null;
    }else location.assign(url);
  }
  function onTcoClick(event){
    if(!settings.enabled||!settings.skipTco||!event.isTrusted)return;
    const anchor=event.target.closest?.('a[href]');
    if(!anchor||!TCO.test(anchor.href))return;
    const real=expandedTcoUrl(anchor);
    if(!real)return;
    event.preventDefault();event.stopPropagation();
    if(event.type==='click'&&event.button!==0)return;
    if(event.type==='auxclick'&&event.button!==1)return;
    openTcoTarget(real,event);
  }

  function origPhotoUrl(src){
    try{
      const url=new URL(src,location.href);
      if(url.protocol!=='https:'||url.hostname!=='pbs.twimg.com'||!url.pathname.startsWith('/media/'))return '';
      url.pathname=url.pathname.replace(/:(?:thumb|small|medium|large)$/,'').replace(/\.(jpg|jpeg|png|webp|gif|avif)$/i,'');
      const format=(url.searchParams.get('format')||url.pathname.match(/\.([a-z]+)$/i)?.[1]||'jpg').toLowerCase();
      url.search=new URLSearchParams({format,name:'orig'}).toString();
      url.hash='';return url.href;
    }catch{return '';}
  }
  function postIdentity(article){
    const links=[...article.querySelectorAll('a[href*="/status/"]')].filter(link=>ownsPostContent(article,link));
    for(const link of links){
      try{
        const url=new URL(link.href,location.href);
        const match=url.pathname.match(/^\/([a-z0-9_]+)\/status\/(\d+)(?:\/|$)/i);
        if(match)return{author:match[1],id:match[2]};
      }catch{}
    }
    return null;
  }
  function onOrigImageMenu(event){
    if(!settings.enabled||!settings.rightClickSaveOrig||!event.isTrusted||!event.altKey)return;
    const img=event.target.closest?.('img[src*="pbs.twimg.com/media/"]');
    if(!img||img.closest('[data-xm-download],[data-xm-screenshot]'))return;
    const url=origPhotoUrl(img.currentSrc||img.src);
    if(!url||typeof GM_download!=='function')return;
    event.preventDefault();event.stopPropagation();
    const article=img.closest('article');
    const post=article?postIdentity(article):null;
    const ext=(()=>{try{return new URL(url).searchParams.get('format')||'jpg';}catch{return 'jpg';}})();
    const index=article?Math.max(1,[...article.querySelectorAll('img[src*="pbs.twimg.com/media/"]')].indexOf(img)+1):1;
    const name=formatDownloadFilename(settings.downloadFilenameTemplate,{handle:post?.author||'image',name:'',id:post?.id||'0',date:new Date(),time:new Date(),index,ext});
    try{GM_download({url,name,saveAs:false,conflictAction:'uniquify'});}catch{}
  }

  function installReadingFeatures(){
    if(installReadingFeatures.ready)return;
    installReadingFeatures.ready=true;
    document.addEventListener('click',onTcoClick,true);
    document.addEventListener('auxclick',onTcoClick,true);
    document.addEventListener('contextmenu',onOrigImageMenu,true);
    ensurePostTimeTick();
  }
  installReadingFeatures.ready=false;
