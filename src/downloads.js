  const FILENAME_BAD=/[\\/:*?"<>|\u0000-\u001f]/g;
  function sanitizeFilenamePart(value,fallback=''){
    const text=String(value??'').replace(FILENAME_BAD,'_').replace(/[.\s]+$/,'');
    return text||fallback;
  }
  function padDownloadIndex(value){const n=Math.max(1,Number.parseInt(value,10)||1);return String(n).padStart(2,'0');}
  function formatDownloadFilename(template,ctx){
    const date=ctx.date instanceof Date?ctx.date:new Date();
    const time=ctx.time instanceof Date?ctx.time:date;
    const pad=n=>String(n).padStart(2,'0');
    const tokens={
      handle:sanitizeFilenamePart(ctx.handle,'user'),
      name:sanitizeFilenamePart(ctx.name,''),
      id:sanitizeFilenamePart(ctx.id,'0'),
      date:sanitizeFilenamePart(`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`,'date'),
      time:sanitizeFilenamePart(`${pad(time.getHours())}${pad(time.getMinutes())}${pad(time.getSeconds())}`,'time'),
      index:padDownloadIndex(ctx.index),
      ext:sanitizeFilenamePart((ctx.ext||'bin').replace(/^\./,''),'bin').toLowerCase()
    };
    let name=String(template||'{handle}_{id}_{index}.{ext}');
    for(const [key,value] of Object.entries(tokens))name=name.replaceAll(`{${key}}`,value);
    name=sanitizeFilenamePart(name,'download').slice(0,180);
    if(!/\./.test(name))name+=`.${tokens.ext}`;
    return name;
  }
  function downloadFilenamePreview(template){
    const now=new Date();
    return formatDownloadFilename(template,{handle:'elonmusk',name:'',id:'1234567890123456789',date:now,time:now,index:1,ext:'jpg'});
  }
  function canonicalMedia(value) {
    if(typeof value!=='string'||value.length>4096)return '';
    try {
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
      if(url.hostname==='pbs.twimg.com'&&url.pathname.startsWith('/media/')){
        const format=(url.searchParams.get('format')||url.pathname.match(/\.([a-z]+)$/i)?.[1]||'jpg').toLowerCase();
        if(!['jpg','jpeg','png','webp','gif','avif'].includes(format))return '';
        url.pathname=url.pathname.replace(/\.(jpg|jpeg|png|webp|gif|avif)$/i,'');
        url.search=new URLSearchParams({format}).toString();
      }else if(url.hostname==='video.twimg.com'&&/\.mp4$/i.test(url.pathname))url.search='';
      else return '';
      url.hash='';return url.href;
    }catch{return '';}
  }
  function normalizeDownloadHistory(value,strict=false) {
    const out=Object.create(null);
    if(!value||typeof value!=='object'||Array.isArray(value)){if(strict)throw Error('下載紀錄格式錯誤。');return out;}
    for(const id of Object.keys(value).sort()){
      const post=value[id];
      if(!/^\d{1,25}$/.test(id)||!post||!/^\w{1,30}$/.test(post.author)||!Number.isInteger(post.total)||post.total<1||post.total>1000||!post.files||typeof post.files!=='object'||Array.isArray(post.files)){if(strict)throw Error('下載紀錄格式錯誤。');continue;}
      const files=Object.create(null);
      for(const key of Object.keys(post.files).sort()){
        const file=post.files[key],url=canonicalMedia(key);
        if(!url||!file||!Number.isInteger(file.index)||file.index<1||file.index>post.total||typeof file.name!=='string'||!/^[\w.-]{1,180}$/.test(file.name)||!Number.isSafeInteger(file.downloadedAt)||file.downloadedAt<1){if(strict)throw Error('下載紀錄包含無效媒體。');continue;}
        if(!files[url]||file.downloadedAt>files[url].downloadedAt)files[url]={index:file.index,name:file.name,downloadedAt:file.downloadedAt};
      }
      if(Object.keys(files).length)out[id]={author:post.author,total:post.total,files};
    }
    return out;
  }
  function mergeDownloadHistory(a,b,deleted=downloadDeleted) {
    const out=normalizeDownloadHistory(a);
    for(const [id,post] of Object.entries(normalizeDownloadHistory(b))){
      const previous=out[id];
      if(!previous){out[id]=post;continue;}
      for(const [url,file] of Object.entries(post.files))if(!previous.files[url]||file.downloadedAt>previous.files[url].downloadedAt)previous.files[url]=file;
      previous.total=Math.max(previous.total,post.total);
    }
    return pruneDownloadHistory(normalizeDownloadHistory(out),deleted);
  }
  // Removal markers: "*" clears everything recorded before it, a post ID clears that post.
  function normalizeDownloadDeleted(value) {
    const entries=[];
    if(value&&typeof value==='object'&&!Array.isArray(value))for(const [id,at] of Object.entries(value))if((id==='*'||/^\d{1,25}$/.test(id))&&Number.isSafeInteger(at)&&at>0)entries.push([id,at]);
    const all=entries.find(([id])=>id==='*')?.[1]||0;
    const posts=entries.filter(([id,at])=>id!=='*'&&at>all).sort((x,y)=>y[1]-x[1]||x[0].localeCompare(y[0])).slice(0,5000);
    const out=Object.create(null);
    if(all)out['*']=all;
    for(const [id,at] of posts.sort((x,y)=>x[0].localeCompare(y[0])))out[id]=at;
    return out;
  }
  function mergeDownloadDeleted(a,b) {
    const out={...normalizeDownloadDeleted(a)};
    for(const [id,at] of Object.entries(normalizeDownloadDeleted(b)))out[id]=Math.max(out[id]||0,at);
    return normalizeDownloadDeleted(out);
  }
  function pruneDownloadHistory(history,deleted) {
    const all=deleted['*']||0,out=Object.create(null);
    for(const [id,post] of Object.entries(history)){
      const limit=Math.max(all,deleted[id]||0);
      if(!limit){out[id]=post;continue;}
      const files=Object.create(null);
      for(const [url,file] of Object.entries(post.files))if(file.downloadedAt>limit)files[url]=file;
      if(Object.keys(files).length)out[id]={...post,files};
    }
    return out;
  }
  let historyLimit=50,renderedHistory=null,renderedLimit=0,renderedHistLang='';
  function syncDownloadHistoryUI(){
    const lang=typeof activeLang==='function'?activeLang():'en';
    if(renderedHistory===downloadHistory&&renderedLimit===historyLimit&&renderedHistLang===lang)return;
    renderedHistory=downloadHistory;renderedLimit=historyLimit;renderedHistLang=lang;
    const posts=Object.entries(downloadHistory).map(([id,post])=>({id,...post,count:Object.keys(post.files).length,at:Math.max(...Object.values(post.files).map(file=>file.downloadedAt))})).sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
    $('#history-count').textContent=posts.length?t('historyCount',{n:posts.length}):'';
    $('#download-summary').textContent=posts.length?t('historySummary',{posts:posts.length,media:posts.reduce((sum,post)=>sum+post.count,0)}):t('historyEmpty');
    const list=$('#download-history'),fragment=document.createDocumentFragment();
    for(const post of posts.slice(0,historyLimit)){
      const row=document.createElement('li'),link=document.createElement('a'),detail=document.createElement('span');
      link.href=`https://x.com/${post.author}/status/${post.id}`;link.target='_blank';link.rel='noopener noreferrer';link.textContent=`@${post.author} · ${post.id}`;
      detail.textContent=`${post.count} · ${new Date(post.at).toLocaleString(lang)}`;
      const files=document.createElement('details'),summary=document.createElement('summary'),names=document.createElement('ul');
      summary.textContent='Files';files.append(summary,names);
      for(const file of Object.values(post.files).sort((a,b)=>a.index-b.index)){
        const item=document.createElement('li');item.textContent=`${file.name} · ${new Date(file.downloadedAt).toLocaleString(lang)}`;names.append(item);
      }
      const remove=document.createElement('button');remove.type='button';remove.className='history-remove';remove.textContent=t('historyRemove');
      remove.setAttribute('aria-label',`${t('historyRemove')} @${post.author} ${post.id}`);
      remove.addEventListener('click',event=>{if(event.isTrusted)removeDownloads(post.id);});
      row.append(link,detail,files,remove);fragment.append(row);
    }
    list.replaceChildren(fragment);$('#history-more').hidden=posts.length<=historyLimit;$('#history-clear').hidden=!posts.length;
  }
  function saveDownloadDeleted(next){
    downloadDeleted=mergeDownloadDeleted(mergeDownloadDeleted(downloadDeleted,GM_getValue(DOWNLOAD_DELETED_KEY,{})),next);
    try{GM_setValue(DOWNLOAD_DELETED_KEY,downloadDeleted);}catch{throw Error('下載紀錄的移除標記儲存失敗；請檢查 Tampermonkey storage 空間。');}
    const pruned=pruneDownloadHistory(downloadHistory,downloadDeleted);
    if(JSON.stringify(pruned)!==JSON.stringify(downloadHistory)){
      downloadHistory=pruned;
      try{GM_setValue(DOWNLOAD_KEY,downloadHistory);}catch{throw Error('下載紀錄儲存失敗；請檢查 Tampermonkey storage 空間。');}
    }
  }
  // An explicit restore must survive an earlier "clear history": entries older than the
  // deletion marker would be pruned on merge, so they are stamped as restored now.
  function restoredDownloadHistory(history){
    const all=downloadDeleted['*']||0,now=Date.now(),out=Object.create(null);
    for(const [id,post] of Object.entries(history)){
      const limit=Math.max(all,downloadDeleted[id]||0),files=Object.create(null);
      for(const [url,file] of Object.entries(post.files))files[url]=file.downloadedAt>limit?file:{...file,downloadedAt:now};
      out[id]={...post,files};
    }
    return out;
  }
  function saveDownloadHistory(next,notify=true){
    const merged=mergeDownloadHistory(mergeDownloadHistory(downloadHistory,GM_getValue(DOWNLOAD_KEY,{})),next);
    downloadHistory=merged;
    try{GM_setValue(DOWNLOAD_KEY,merged);}catch{syncDownloadHistoryUI();throw Error('媒體已下載，但紀錄儲存失敗；請檢查 Tampermonkey storage 空間。');}
    syncDownloadHistoryUI();if(notify)syncController?.changed();return merged;
  }
  function removeDownloads(id){
    const posts=id==='*'?Object.values(downloadHistory):[downloadHistory[id]].filter(Boolean);
    const newest=Math.max(0,...posts.flatMap(post=>Object.values(post.files).map(file=>file.downloadedAt)));
    try{
      saveDownloadDeleted({[id]:Math.max(Date.now(),newest+1)});
      status(id==='*'?'已清空下載紀錄。':'已移除這筆下載紀錄。');
    }catch(error){status(error.message||'移除下載紀錄失敗。',true);}
    syncDownloadHistoryUI();mediaDownloader?.update();syncController?.changed();
  }
  $('#history-clear').addEventListener('click',event=>{
    if(event.isTrusted&&confirm(`清空全部下載紀錄？已下載的檔案不受影響，之後再按下載會重新下載。${syncConfig.auto?'\n\n已開啟自動同步，其他裝置的紀錄也會一併清空。':''}`))removeDownloads('*');
  });
  function rememberDownload(post,item,name,total){
    const url=canonicalMedia(item.url);
    if(!url)throw Error('媒體已下載，但無法記錄這個媒體網址。');
    saveDownloadHistory({[post.id]:{author:post.author,total,files:{[url]:{index:item.index,name,downloadedAt:Date.now()}}}});
  }

  // Buttons this script adds to a post's action bar; X's own last button is the one they line up with.
  const OWN_POST_ACTIONS='[data-xm-download],[data-xm-screenshot]';
  const STATUS_PATH_RE=/^\/([a-z0-9_]+)\/status\/(\d+)(?:\/|$)/i;
  const actionColorCache=new WeakMap(),mediaArticleCache=new WeakMap();
  function postIdentity(article){
    for(const link of article.querySelectorAll('a[href*="/status/"]')){
      if(!ownsPostContent(article,link))continue;
      const raw=link.getAttribute('href')||'';
      if(raw.charCodeAt(0)===47&&raw.charCodeAt(1)!==47){
        const cut=raw.search(/[?#]/);
        const match=(cut<0?raw:raw.slice(0,cut)).match(STATUS_PATH_RE);
        if(match)return {author:match[1],id:match[2]};
        continue;
      }
      try {
        const url=new URL(link.href,location.href);
        if(!/^(www\.)?(x\.com|twitter\.com)$/.test(url.hostname)||url.protocol!=='https:')continue;
        const match=url.pathname.match(STATUS_PATH_RE);
        if(match)return {author:match[1],id:match[2]};
      }catch{}
    }
    return null;
  }
  function postActionSlot(article){
    const actions=findPostActionBar(article);
    const native=actions&&[...actions.querySelectorAll(`button:not(${OWN_POST_ACTIONS}),[role="button"]:not(${OWN_POST_ACTIONS})`)].filter(element=>ownsPostContent(article,element)).at(-1)||null;
    // Fail open when no recognizable action bar exists so buttons are never appended directly to an article.
    return actions&&native?{actions,native}:{actions:null,native:null};
  }
  // A round icon button styled like X's own actions; in the xds layout it copies only visual classes (never layout/margin classes).
  function makePostAction(native,shape){
    const button=document.createElement('button');button.type='button';button.className='xm-media-download';
    const pill=native?.querySelector('.x-engagement-pill');
    if(pill){
      const safeClasses=(native.className||'').split(/\s+/).filter(c=>c&&!/^(?:m[lrtbxyse]?-|flex-|grow\b|shrink\b|w-full\b|justify-|self-|order-)/.test(c)).join(' ');
      button.className=`${safeClasses} xm-media-download`.trim();
      button.setAttribute('data-xm-native-action','');
    }
    button.innerHTML=`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${shape}"/></svg><span class="xm-media-result" role="status" aria-live="polite"></span>`;
    if(pill){const frame=document.createElement('span');frame.className=pill.className;frame.append(button.firstElementChild);button.prepend(frame);}
    return button;
  }
  // The native action each of our buttons copies its colour from, so a later reading-colour pass can recolour it.
  const postActionNatives=new WeakMap();
  function tintPostAction(button,native){
    if(native)postActionNatives.set(button,native);
    if(!native||button.hasAttribute('data-xm-native-action')||native.matches(':hover'))return;
    const icon=native.querySelector('svg')||native;
    const key=`${themeRGB.join(' ')}|${root.dataset.xmReading||''}|${icon.closest('[data-xm-reading-color]')?.getAttribute('data-xm-reading-color')||''}|${icon.getAttribute('class')||''}|${icon.style.color}|${native.getAttribute('class')||''}`;
    let cached=actionColorCache.get(native);
    if(!cached||cached.key!==key){
      // Under reading colours X's icon eases from its own grey to the reading colour, so a computed
      // read right after marking catches the old grey. Use the same variable the icon ends on instead.
      const role=root.dataset.xmReading&&icon.closest('[data-xm-primary] [data-xm-reading-color]')?.getAttribute('data-xm-reading-color');
      const variable={primary:'--xm-reading-text',secondary:'--xm-reading-muted',tertiary:'--xm-reading-tertiary'}[role];
      cached={key,color:variable?`var(${variable})`:getComputedStyle(icon).color};
      actionColorCache.set(native,cached);
    }
    if(button.style.getPropertyValue('--xm-action-muted')!==cached.color)button.style.setProperty('--xm-action-muted',cached.color);
  }
  function retintPostActions(scope){
    for(const button of scope.querySelectorAll(OWN_POST_ACTIONS)){
      const native=postActionNatives.get(button);
      if(native?.isConnected)tintPostAction(button,native);
    }
  }
  function classifyPostAction(node){
    const matchAny=sel=>node.matches(sel)||!!node.querySelector(sel);
    if(node.matches('[data-xm-download]'))return 'download';
    if(node.matches('[data-xm-screenshot]'))return 'screenshot';
    if(matchAny('[data-testid="reply"],[data-engagement-action="reply"],[data-slot="xds-reply-count"]'))return 'reply';
    if(matchAny('[data-testid="retweet"],[data-testid="unretweet"],[data-testid="repost"],[data-testid="unrepost"],[data-testid="retweet-disabled"],[data-engagement-action="retweet"],[data-engagement-action="repost"],[data-slot="xds-repost-count"]'))return 'repost';
    if(matchAny('[data-testid="like"],[data-testid="unlike"],[data-engagement-action="like"],[data-slot="xds-like-count"]'))return 'like';
    if(matchAny('a[href$="/analytics"],[data-engagement-action="views"],[data-testid="analytics"]'))return 'views';
    if(matchAny('[data-testid="bookmark"],[data-testid="removeBookmark"],[data-engagement-action="bookmark"]'))return 'bookmark';
    if(matchAny('[data-testid="share"],[data-engagement-action="share"]'))return 'share';
    if(matchAny('[data-icon*="reply" i],use[href*="reply" i],use[*|href*="reply" i],path[d^="M1.751 10c"]'))return 'reply';
    if(matchAny('[data-icon*="retweet" i],[data-icon*="repost" i],use[href*="retweet" i],use[*|href*="retweet" i],use[href*="repost" i],use[*|href*="repost" i],path[d^="M4.75 3.79"],path[d^="M4.5 3.88"]'))return 'repost';
    if(matchAny('[data-icon*="heart" i],[data-icon*="like" i],use[href*="heart" i],use[*|href*="heart" i],use[href*="like" i],use[*|href*="like" i],path[d^="M16.697 5.5"],path[d^="M20.884 13.19"]'))return 'like';
    if(matchAny('[data-icon*="analytics" i],[data-icon*="chart" i],[data-icon*="views" i],use[href*="analytics" i],use[*|href*="analytics" i],use[href*="chart" i],use[*|href*="chart" i],path[d^="M8.75 21V3"]'))return 'views';
    if(matchAny('[data-icon*="bookmark" i],use[href*="bookmark" i],use[*|href*="bookmark" i],path[d^="M4 4.5C4 3.12"]'))return 'bookmark';
    if(matchAny('[data-icon*="share" i],use[href*="share" i],use[*|href*="share" i],path[d^="M12 2.59l5.7"]'))return 'share';
    const aria=(node.getAttribute('aria-label')||node.querySelector('[aria-label]:not([aria-label=""])')?.getAttribute('aria-label')||'').toLowerCase();
    if(/\b(?:repl(?:y|ies)|comment)\b|回覆|回復|回复|返信|답글/.test(aria))return 'reply';
    if(/\b(?:repost|retweet)|轉發|轉推|转发|转帖|リポスト|リツイート|리포스트|리트윗|재게시/.test(aria))return 'repost';
    if(/\b(?:unlike|likes?|liked)\b|喜歡|喜欢|讚|赞|いいね|마음에\s*들/.test(aria))return 'like';
    if(/\b(?:views?|analytics)\b|觀看|观看|瀏覽|浏览|表示回数|조회수/.test(aria))return 'views';
    if(/bookmark|書籤|书签|ブックマーク|북마크/.test(aria))return 'bookmark';
    if(/share|分享|共有|공유/.test(aria))return 'share';
    if(node.querySelectorAll('button,[role="button"],a').length<=1&&isGrokElement(node))return 'grok';
    return '';
  }
  function placePostAction(article,button,{actions,native}){
    if(!actions)return false;
    if(native)postActionNatives.set(button,native);
    tintPostAction(button,native);
    actions.append(button);
    spreadPostActions(actions,native);
    return true;
  }
  function unspreadPostActions(actions){
    if(!actions||!actions.hasAttribute('data-xm-spread-actions'))return;
    unmark(actions,'spread-actions');
    for(const el of actions.querySelectorAll('[data-xm-actions-tail],[data-xm-action-kind]')){
      unmark(el,'actions-tail');unmark(el,'action-kind');
      el.style?.removeProperty?.('--xm-act-fallback');
    }
    for(const el of actions.children){
      el.style?.removeProperty?.('--xm-act-fallback');
      for(const sub of el.children)sub.style?.removeProperty?.('--xm-act-fallback');
    }
  }
  // Spread every action icon evenly across the bar (unwrapping X's multi-button clusters)
  // and tag each flex participant with data-xm-action-kind so CSS `order` reorders them cleanly without touching React's tree.
  function spreadPostActions(actions,native){
    mark(actions,'spread-actions');
    const items=[];
    for(const child of actions.children){
      const isCluster=!child.matches(OWN_POST_ACTIONS)&&child.children.length>1&&child.querySelectorAll('button,[role="button"],a').length>1;
      if(isCluster){
        mark(child,'actions-tail');
        unmark(child,'action-kind');
        child.style?.removeProperty?.('--xm-act-fallback');
        for(const sub of child.children)items.push(sub);
      }else{
        unmark(child,'actions-tail');
        items.push(child);
      }
    }
    const orderList=Array.isArray(settings?.postActionOrder)?settings.postActionOrder:(typeof DEFAULTS!=='undefined'?DEFAULTS.postActionOrder:['reply','repost','like','views','bookmark','share','grok','screenshot','download']);
    const orderIndex=new Map(orderList.map((kind,idx)=>[kind,idx]));
    const entries=items.map(item=>{
      const kind=classifyPostAction(item);
      if(kind){
        mark(item,'action-kind',kind);
        item.style?.removeProperty?.('--xm-act-fallback');
      }else{
        unmark(item,'action-kind');
      }
      return {item,kind};
    });
    // Keep unclassified items (e.g. disabled buttons with changed markup) next to their DOM
    // neighbors rather than unconditionally pushing them to the far right end of the bar.
    for(let i=0;i<entries.length;i++){
      if(entries[i].kind)continue;
      let j=i;
      while(j<entries.length&&!entries[j].kind)j++;
      const prevKind=i>0?entries[i-1].kind:'';
      const nextKind=j<entries.length?entries[j].kind:'';
      const prevIdx=prevKind?orderIndex.get(prevKind):undefined;
      const nextIdx=nextKind?orderIndex.get(nextKind):undefined;
      const usePrev=prevIdx!==undefined&&(nextIdx===undefined||prevIdx<=nextIdx);
      for(let k=i;k<j;k++){
        const val=usePrev
          ?`calc(var(--xm-act-${prevKind},${prevIdx}) * 10 + ${k-i+1})`
          :(nextIdx!==undefined?`calc(var(--xm-act-${nextKind},${nextIdx}) * 10 - ${j-k})`:'990');
        if(entries[k].item.style?.getPropertyValue('--xm-act-fallback')!==val){
          entries[k].item.style?.setProperty('--xm-act-fallback',val);
        }
      }
      i=j-1;
    }
  }
  function positionAnchoredPopup(menu,anchor){
    menu.style.cssText='position:fixed;left:0;top:0;visibility:hidden;z-index:2147483060;max-height:none;overflow:visible;';
    if(!menu.isConnected)document.body.append(menu);
    const rect=anchor.getBoundingClientRect();
    const w=menu.offsetWidth||180,naturalH=menu.offsetHeight||80;
    const {leftInset,rightInset}=typeof editorInsets==='function'?editorInsets():{leftInset:0,rightInset:0};
    const minLeft=leftInset+8,maxLeft=Math.max(minLeft,innerWidth-rightInset-w-8);
    const left=Math.max(minLeft,Math.min(rect.left,maxLeft));
    const availBelow=Math.max(0,innerHeight-rect.bottom-12);
    const availAbove=Math.max(0,rect.top-12);
    const openBelow=availBelow>=naturalH||availBelow>=availAbove;
    const maxH=Math.max(72,openBelow?availBelow:availAbove);
    const finalH=Math.min(naturalH,maxH);
    const top=openBelow?rect.bottom+6:Math.max(6,rect.top-6-finalH);
    menu.style.cssText=`position:fixed;left:${Math.round(left)}px;top:${Math.round(top)}px;max-height:${Math.round(maxH)}px;overflow-y:auto;z-index:2147483060;visibility:visible;`;
  }

  function createMediaDownloader(getEnabled) {
    const resolver=createMediaResolver();
    const ACTION='[data-xm-download]';
    const MEDIA_NODES='img[src*="pbs.twimg.com/media/"],img[srcset*="pbs.twimg.com/media/"],img[src*="video_thumb/"],img[srcset*="video_thumb/"],video,[data-testid="videoPlayer"]';
    function postMedia(article){
      const mediaEls=article.querySelectorAll(MEDIA_NODES);
      if(!mediaEls.length)return null;
      const identity=postIdentity(article);
      if(!identity)return null;
      const photos=[],seen=new Set();let hasVideo=false;
      for(const element of mediaEls){
        if(!ownsPostContent(article,element))continue;
        if(element.tagName==='VIDEO'||element.getAttribute('data-testid')==='videoPlayer'){hasVideo=true;continue;}
        try {
          const url=new URL(element.currentSrc||element.src,location.href);
          if(url.protocol!=='https:'||url.hostname!=='pbs.twimg.com')continue;
          if(/^\/(ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//.test(url.pathname)){hasVideo=true;continue;}
          if(!url.pathname.startsWith('/media/'))continue;
          const photo=resolver.photo({media_url_https:url.href},photos.length+1);
          if(!seen.has(photo.url)){seen.add(photo.url);photos.push(photo);}
        }catch{}
      }
      return hasVideo||photos.length?{...identity,photos,hasVideo}:null;
    }
    function pickVideoVariant(variants,anchor){
      return new Promise(resolve=>{
        if(!variants?.length||variants.length<2){resolve(variants?.[0]||null);return;}
        const menu=document.createElement('div');
        menu.className='xm-quality-menu';
        menu.setAttribute('role','menu');
        menu.innerHTML=variants.map((variant,i)=>{
          const kb=variant.bitrate?`${Math.round(variant.bitrate/1000)} kbps`:'MP4';
          return `<button type="button" role="menuitem" data-index="${i}">${kb}</button>`;
        }).join('');
        positionAnchoredPopup(menu,anchor);
        const finish=choice=>{
          menu.remove();document.removeEventListener('keydown',onKey,true);document.removeEventListener('pointerdown',onOutside,true);
          window.removeEventListener('scroll',onViewport,true);window.removeEventListener('resize',onViewport);
          resolve(choice);
        };
        const onKey=event=>{if(event.key==='Escape')finish(null);};
        const onOutside=event=>{if(!menu.contains(event.target))finish(null);};
        const onViewport=event=>{if(event?.type==='scroll'&&menu.contains(event.target))return;finish(null);};
        menu.addEventListener('click',event=>{
          const button=event.target.closest('button[data-index]');
          if(!button)return;
          event.preventDefault();event.stopPropagation();
          finish(variants[Number(button.dataset.index)]||null);
        });
        document.addEventListener('keydown',onKey,true);document.addEventListener('pointerdown',onOutside,true);
        window.addEventListener('scroll',onViewport,true);window.addEventListener('resize',onViewport);
        menu.querySelector('button')?.focus();
      });
    }
    async function resolveVideoItem(item,event,button){
      if(!event.altKey||!item.variants?.length||item.variants.length<2)return item;
      const picked=await pickVideoVariant(item.variants,button);
      if(!picked)return null;
      return {...item,url:picked.url};
    }
    function downloadFile(media,name){
      return new Promise((resolve,reject)=>{
        if(typeof GM_download!=='function'){reject(new Error('請更新並啟用 Tampermonkey 的下載功能。'));return;}
        try {
          GM_download({url:media.url,name,saveAs:false,conflictAction:'uniquify',
            onload:resolve,
            onerror:error=>{
              const message={not_enabled:'請在 Tampermonkey 設定啟用下載功能。',not_whitelisted:'請在 Tampermonkey 允許下載此副檔名。',not_permitted:'請允許 Tampermonkey 的下載權限。',not_supported:'目前瀏覽器不支援 Tampermonkey 下載。'}[error?.error];
              reject(new Error(message||'下載失敗，請檢查網路連線後重試。'));
            },
            ontimeout:()=>reject(new Error('下載逾時，請重試。'))
          });
        }catch(error){reject(new Error(error.message||'無法啟動下載，請檢查 Tampermonkey 的下載設定。'));}
      });
    }
    function makeButton(article,post,native){
      const button=makePostAction(native,ICON_DOWNLOAD);button.dataset.xmDownload=post.id;
      button.title='下載這則貼文的所有媒體';button.setAttribute('aria-label','下載媒體');
      let busy=false;
      const output=button.querySelector('.xm-media-result');
      decorate(button,post);
      button.addEventListener('click',async event=>{
        event.preventDefault();event.stopPropagation();
        if(busy||!getEnabled())return;
        const current=postMedia(article);if(!current)return;
        button.removeAttribute('data-xm-download-error');setIcon(button,ICON_DOWNLOAD);
        busy=true;button.disabled=true;button.setAttribute('aria-busy','true');
        output.textContent='…';button.title='正在讀取媒體…';
        let completed=0;
        try {
          const media=await resolver.resolve(current.id);
          for(const item of media){
            let chosen=await resolveVideoItem(item,event,button);
            if(!chosen)continue;
            const name=formatDownloadFilename(settings.downloadFilenameTemplate,{handle:current.author,name:'',id:current.id,date:new Date(),time:new Date(),index:chosen.index,ext:chosen.extension});
            button.title=`正在下載 ${completed+1}/${media.length}`;
            output.textContent=`${completed}/${media.length}`;
            if(!event.shiftKey&&downloadHistory[current.id]?.files[canonicalMedia(chosen.url)]){completed++;continue;}
            await downloadFile(chosen,name);completed++;rememberDownload(current,chosen,name,media.length);
          }
          output.textContent='✓';
        }catch(error){
          button.setAttribute('data-xm-download-error','');
          output.textContent='!';button.title=`${completed?`已下載 ${completed} 個；`:''}${error.message}按一下重試。`;
          button.setAttribute('aria-label',`下載失敗：${button.title}`);
        }finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy');decorate(button,current);}
      });
      return button;
    }
    const ICON_DOWNLOAD='M11 3h2v10.17l3.59-3.58L18 11l-6 6-6-6 1.41-1.41L11 13.17V3ZM4 16h2v4h12v-4h2v6H4v-6Z';
    const ICON_DONE='m9.5 18.5-6-6L5 11l4.5 4.5L20 5l1.5 1.5z';
    const ICON_ERROR='M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm0 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-1 3h2v7h-2V7Zm0 9h2v2h-2v-2Z';
    function setIcon(button,shape){const path=button.querySelector('svg path');if(path&&path.getAttribute('d')!==shape)path.setAttribute('d',shape);}
    function decorate(button,post){
      if(button.disabled)return;
      const output=button.querySelector('.xm-media-result');
      if(button.hasAttribute('data-xm-download-error')){setIcon(button,ICON_ERROR);return;}
      const saved=downloadHistory[post.id];
      if(!saved){
        setIcon(button,ICON_DOWNLOAD);
        if(button.hasAttribute('data-xm-downloaded'))button.removeAttribute('data-xm-downloaded');
        if(button.hasAttribute('data-xm-download-partial'))button.removeAttribute('data-xm-download-partial');
        if(button.title!=='下載這則貼文的所有媒體')button.title='下載這則貼文的所有媒體';
        if(button.getAttribute('aria-label')!=='下載媒體')button.setAttribute('aria-label','下載媒體');
        if(output.textContent)output.textContent='';
        return;
      }
      const count=new Set(Object.values(saved.files).map(file=>file.index)).size;
      const done=count>=saved.total;
      setIcon(button,done?ICON_DONE:ICON_DOWNLOAD);
      if(button.hasAttribute('data-xm-downloaded')!==done)button.toggleAttribute('data-xm-downloaded',done);
      if(button.hasAttribute('data-xm-download-partial')===done)button.toggleAttribute('data-xm-download-partial',!done);
      const nextTitle=done?`已下載 ${count} 個媒體；按住 Shift 再按可重新下載，按住 Alt 可選畫質。`:`已下載 ${count}/${saved.total} 個媒體；點擊繼續下載，按住 Alt 可選畫質。`;
      if(button.title!==nextTitle)button.title=nextTitle;
      if(button.getAttribute('aria-label')!==nextTitle)button.setAttribute('aria-label',nextTitle);
      const text=done?'✓':`${count}/${saved.total}`;
      if(output.textContent!==text)output.textContent=text;
    }
    const noMediaText=()=>typeof t==='function'?t('dlNoMedia'):'這則貼文沒有媒體';
    function makeDisabledButton(native){
      const button=makePostAction(native,ICON_DOWNLOAD);button.dataset.xmDownload='';
      button.setAttribute('data-xm-download-empty','');
      if(button.hasAttribute('data-xm-native-action')){
        button.className=(button.className||'').split(/\s+/).filter(c=>c&&c!=='group'&&!/^(?:group-)?hover:/.test(c)).join(' ');
        const pill=button.querySelector('.x-engagement-pill');
        if(pill)pill.className=(pill.className||'').split(/\s+/).filter(c=>c&&!/^(?:group-hover:|hover:|before:)/.test(c)).join(' ');
      }
      const label=noMediaText();
      button.disabled=true;button.title=label;button.setAttribute('aria-label',label);
      return button;
    }
    function relocalize(){
      const label=noMediaText();
      for(const button of document.querySelectorAll(`${ACTION}[data-xm-download-empty]`)){
        if(button.title!==label)button.title=label;
        if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
      }
    }
    const customOrderNow=()=>settings.enabled&&(JSON.stringify(settings.postActionOrder)!==JSON.stringify(DEFAULTS.postActionOrder)||(Array.isArray(settings.postActionHidden)&&settings.postActionHidden.length>0));
    function syncSlotSpread(article,customOrder){
      const slot=postActionSlot(article);
      if(!slot.actions)return;
      if(customOrder||slot.actions.querySelector(OWN_POST_ACTIONS))spreadPostActions(slot.actions,slot.native);
      else unspreadPostActions(slot.actions);
    }
    function sameActionStyle(button,native){
      return button.hasAttribute('data-xm-native-action')===!!native?.querySelector('.x-engagement-pill');
    }
    function cleanupOldActionBar(oldParent,nextActions,customOrder){
      if(!oldParent||oldParent===nextActions||!oldParent.hasAttribute('data-xm-spread-actions'))return;
      if(!customOrder&&!oldParent.querySelector(OWN_POST_ACTIONS))unspreadPostActions(oldParent);
    }
    function syncEmptyButton(article,sig,identity,customOrder){
      const cached=mediaArticleCache.get(article);
      const slot=identity?postActionSlot(article):{actions:null,native:null};
      if(!slot.actions){
        const oldParent=cached?.button?.parentElement;
        if(cached?.button?.isConnected)cached.button.remove();
        else for(const b of article.querySelectorAll(ACTION))if(b.closest('article')===article)b.remove();
        cleanupOldActionBar(oldParent,null,customOrder);
        mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});
        syncSlotSpread(article,customOrder);
        return;
      }
      if(cached&&cached.sig===sig&&!cached.post&&cached.button&&cached.button.isConnected&&cached.button.hasAttribute('data-xm-download-empty')&&cached.button.parentElement===slot.actions&&cached.native===slot.native&&cached.native?.isConnected&&sameActionStyle(cached.button,slot.native)){
        tintPostAction(cached.button,slot.native);
        syncSlotSpread(article,customOrder);
        return;
      }
      const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
      let button=buttons.find(b=>b.hasAttribute('data-xm-download-empty')&&sameActionStyle(b,slot.native));
      for(const previous of buttons)if(previous!==button){const old=previous.parentElement;previous.remove();cleanupOldActionBar(old,slot.actions,customOrder);}
      if(button){
        const label=noMediaText();
        if(button.title!==label)button.title=label;
        if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
        if(button.parentElement!==slot.actions){
          const old=button.parentElement;
          placePostAction(article,button,slot);
          cleanupOldActionBar(old,slot.actions,customOrder);
        }else{
          tintPostAction(button,slot.native);
          spreadPostActions(slot.actions,slot.native);
        }
      }else{
        button=makeDisabledButton(slot.native);
        placePostAction(article,button,slot);
      }
      mediaArticleCache.set(article,{sig,button,native:slot.native,history:downloadHistory,post:null});
    }
    function update(scope=document){
      const customOrder=customOrderNow();
      if(!getEnabled()){
        for(const button of scope.querySelectorAll(ACTION))button.remove();
        for(const article of scope.querySelectorAll('article'))syncSlotSpread(article,customOrder);
        return;
      }
      for(const article of scope.querySelectorAll('article')){
        const mediaEls=article.querySelectorAll(MEDIA_NODES);
        const identity=postIdentity(article);
        const cached=mediaArticleCache.get(article);
        if(!mediaEls.length){
          syncEmptyButton(article,`${identity?.id||''}|`,identity,customOrder);
          continue;
        }
        let sig=`${identity?.id||''}|`;
        for(const el of mediaEls){
          const owned=ownsPostContent(article,el)?'1':'0';
          const ref=el.tagName==='IMG'?(el.currentSrc||el.getAttribute('src')||''):el.tagName;
          sig+=`${owned}:${ref}|`;
        }
        if(cached&&cached.sig===sig&&cached.button&&cached.button.isConnected&&cached.native?.isConnected){
          const slot=postActionSlot(article);
          if(slot.actions&&cached.button.parentElement===slot.actions&&cached.native===slot.native&&sameActionStyle(cached.button,slot.native)){
            if(cached.post&&cached.history!==downloadHistory){cached.history=downloadHistory;decorate(cached.button,cached.post);}
            tintPostAction(cached.button,cached.native);
            syncSlotSpread(article,customOrder);
            continue;
          }
        }
        const post=postMedia(article);
        if(!post){syncEmptyButton(article,sig,identity,customOrder);continue;}
        const slot=postActionSlot(article);
        const buttons=[...article.querySelectorAll(ACTION)].filter(button=>button.closest('article')===article);
        let button=buttons.find(button=>button.dataset.xmDownload===post.id&&sameActionStyle(button,slot.native));
        for(const previous of buttons)if(previous!==button){const old=previous.parentElement;previous.remove();cleanupOldActionBar(old,slot.actions,customOrder);}
        if(!slot.actions){button?.remove();mediaArticleCache.set(article,{sig,button:null,native:null,history:downloadHistory,post:null});syncSlotSpread(article,customOrder);continue;}
        if(button){
          decorate(button,post);
          if(button.parentElement!==slot.actions){
            const old=button.parentElement;
            placePostAction(article,button,slot);
            cleanupOldActionBar(old,slot.actions,customOrder);
          }else{
            tintPostAction(button,slot.native);
            spreadPostActions(slot.actions,slot.native);
          }
        }else{
          button=makeButton(article,post,slot.native);
          placePostAction(article,button,slot);
        }
        mediaArticleCache.set(article,{sig,button,native:slot.native,history:downloadHistory,post});
      }
    }
    return {update,relocalize};
  }
