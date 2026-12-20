  // Cross-device storage. Credentials stay in this device's GM storage.
  const SYNC_DEFAULTS={...DEFAULTS,videoVolume:null};
  // A field this version can apply. Unknown or newer-format fields stay in the cloud copy untouched.
  function applicableSyncValue(key,value){
    if(key==='videoVolume')return value===null||validVolume(value);
    if(key==='mutedKeywords'||!Object.hasOwn(DEFAULTS,key))return false;
    if(key==='postActionOrder'){
      if(!Array.isArray(value))return false;
      const seen=new Set();
      for(const item of value){
        if(!DEFAULTS.postActionOrder.includes(item)||seen.has(item))return false;
        seen.add(item);
      }
      const legacy=DEFAULTS.postActionOrder.filter(k=>k!=='grok');
      return seen.size===DEFAULTS.postActionOrder.length||(seen.size===legacy.length&&legacy.every(k=>seen.has(k)));
    }
    if(key==='postActionHidden'){
      if(!Array.isArray(value))return false;
      const seen=new Set();
      for(const item of value){
        if(!DEFAULTS.postActionOrder.includes(item)||seen.has(item))return false;
        seen.add(item);
      }
      return true;
    }
    return JSON.stringify(normalize({[key]:value})[key])===JSON.stringify(value);
  }
  function normalizeSyncDocument(value){
    if(!value||value.format!=='x-minimal-sync'||value.version!==1||!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields))throw Error('雲端資料格式錯誤，已保留本機資料。');
    const fields=Object.create(null);
    for(const key of Object.keys(value.fields).sort()){
      const field=value.fields[key];
      if(!/^[A-Za-z]\w{0,63}$/.test(key))throw Error('雲端資料的欄位名稱無效，已保留本機資料。');
      if(!field||!Number.isSafeInteger(field.at)||field.at<0||field.at>8640000000000000||typeof field.device!=='string'||!/^[-\w]{0,80}$/.test(field.device))throw Error('雲端資料的版本標記無效。');
      if(field.value===undefined)throw Error('雲端設定內容無效，已保留本機資料。');
      let clean;try{clean=JSON.parse(JSON.stringify(field.value));}catch{throw Error('雲端設定內容無效，已保留本機資料。');}
      fields[key]={value:clean,at:field.at,device:field.device};
    }
    const downloadDeleted=normalizeDownloadDeleted(value.downloadDeleted??{});
    return {format:'x-minimal-sync',version:1,fields,downloadHistory:pruneDownloadHistory(normalizeDownloadHistory(value.downloadHistory??{},true),downloadDeleted),downloadDeleted};
  }
  function mergeSyncDocuments(a,b){
    a=normalizeSyncDocument(a);b=normalizeSyncDocument(b);
    const fields=Object.create(null);
    for(const key of [...new Set([...Object.keys(a.fields),...Object.keys(b.fields)])].sort()){
      const left=a.fields[key],right=b.fields[key];
      fields[key]=!left?right:!right?left:right.at>left.at||right.at===left.at&&right.device>=left.device?right:left;
    }
    const downloadDeleted=mergeDownloadDeleted(a.downloadDeleted,b.downloadDeleted);
    return {format:'x-minimal-sync',version:1,fields,downloadHistory:mergeDownloadHistory(a.downloadHistory,b.downloadHistory,downloadDeleted),downloadDeleted};
  }
  function syncURL(value,provider){
    if(typeof value!=='string'||value.length>2048)throw Error('請輸入有效的同步網址。');
    let url;try{url=new URL(value);}catch{throw Error('請輸入完整的同步網址。');}
    if(url.username||url.password||url.search||url.hash||url.protocol!=='https:')throw Error('同步網址需要 HTTPS，且不能包含帳密、查詢參數或片段。');
    if(provider==='drive'&&(url.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)))throw Error('請使用 Google Apps Script 的 /exec 部署網址。');
    return url.href;
  }
  function loadSyncConfig(){
    const out={provider:'drive',auto:false,drive:{url:'',key:''},webdav:{url:'',user:'',password:''},lastSuccess:0};
    try{
      const raw=GM_getValue(SYNC_CONFIG_KEY,{});
      if(raw?.provider==='webdav')out.provider='webdav';
      for(const provider of ['drive','webdav'])if(raw?.[provider]?.url){
        const url=syncURL(raw[provider].url,provider),entry=raw[provider];
        if(provider==='drive'&&typeof entry.key==='string'&&entry.key.length>=32&&entry.key.length<=256)out.drive={url,key:entry.key};
        if(provider==='webdav'&&typeof entry.user==='string'&&entry.user.length<=256&&!entry.user.includes(':')&&typeof entry.password==='string'&&entry.password.length<=2048)out.webdav={url,user:entry.user,password:entry.password};
      }
      out.auto=raw?.auto===true&&!!out[out.provider].url;
      if(Number.isSafeInteger(raw?.lastSuccess))out.lastSuccess=raw.lastSuccess;
    }catch{}
    return out;
  }
  function loadSyncMeta(){
    let raw={};try{raw=GM_getValue(SYNC_META_KEY,{})||{};}catch{}
    const fields=Object.create(null);
    for(const [key,stamp] of Object.entries(raw.fields||{}))if([...Object.keys(DEFAULTS),'videoVolume'].includes(key)&&Number.isSafeInteger(stamp?.at)&&stamp.at>=0&&typeof stamp.device==='string'&&/^[-\w]{0,80}$/.test(stamp.device))fields[key]={at:stamp.at,device:stamp.device};
    const device=typeof raw.device==='string'&&/^[-\w]{16,80}$/.test(raw.device)?raw.device:Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    return {device,fields};
  }
  function markSyncFields(previous,next){
    const changed=Object.keys(next).filter(key=>JSON.stringify(previous[key])!==JSON.stringify(next[key]));
    if(!changed.length)return;
    const at=Math.max(Date.now(),...Object.values(syncMeta.fields).map(stamp=>stamp.at+1));
    for(const key of changed)syncMeta.fields[key]={at,device:syncMeta.device};
    try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{syncMessage='本機設定已變更，但同步版本紀錄儲存失敗。';}
  }
  function storageSnapshot(){
    const base=typeof persistedSettings==='function'?persistedSettings():settings;
    const fields=Object.create(null);
    for(const [key,value] of Object.entries({...base,videoVolume})){
      if(key==='mutedKeywords'||EXPERIMENTAL_KEYS.includes(key))continue;
      const stamp=syncMeta.fields[key]||{at:0,device:''};
      // Untouched defaults stay local, so older versions never see settings they do not know yet.
      if(stamp.at===0&&JSON.stringify(value)===JSON.stringify(SYNC_DEFAULTS[key]))continue;
      fields[key]={value,...stamp};
    }
    return normalizeSyncDocument({format:'x-minimal-sync',version:1,fields,downloadHistory,downloadDeleted});
  }
  let pendingCSS=null;
  function applySynchronized(document){
    const base=typeof persistedSettings==='function'?persistedSettings():settings;
    const next={...base},applied=[];
    for(const [key,field] of Object.entries(document.fields)){
      if(key==='videoVolume'||EXPERIMENTAL_KEYS.includes(key)||!applicableSyncValue(key,field.value))continue;
      if(key==='customCSS'&&field.value.trim()&&field.value!==base.customCSS){
        // CSS runs on x.com, so another device's stylesheet waits for confirmation here.
        pendingCSS={value:field.value,at:field.at,device:field.device};continue;
      }
      next[key]=key==='postActionOrder'||key==='postActionHidden'?normalize({[key]:field.value})[key]:field.value;applied.push(key);
    }
    if(pendingCSS&&(document.fields.customCSS?.value!==pendingCSS.value||base.customCSS===pendingCSS.value))pendingCSS=null;
    if(JSON.stringify(next)!==JSON.stringify(base)){
      if(typeof leaveCompare==='function')leaveCompare(true);
      if(!commit(next,'',false))throw Error('本機設定儲存失敗，雲端版本已保留。');
    }
    const volume=document.fields.videoVolume;
    if(volume&&applicableSyncValue('videoVolume',volume.value)){
      if(videoVolume!==volume.value&&!saveVideoVolume(volume.value,false))throw Error('本機音量儲存失敗。');
      applied.push('videoVolume');
    }
    if(JSON.stringify(document.downloadDeleted)!==JSON.stringify(downloadDeleted))saveDownloadDeleted(document.downloadDeleted);
    if(JSON.stringify(document.downloadHistory)!==JSON.stringify(downloadHistory))saveDownloadHistory(document.downloadHistory,false);
    for(const key of applied){const field=document.fields[key];syncMeta.fields[key]={at:field.at,device:field.device};}
    if(JSON.stringify(GM_getValue(SYNC_META_KEY,{}))!==JSON.stringify(syncMeta))GM_setValue(SYNC_META_KEY,syncMeta);syncUI();mediaDownloader?.update();
  }
  function syncPendingCSSUI(){
    const box=$('#css-pending');box.hidden=!pendingCSS;
    if(!pendingCSS)return;
    $('#css-pending-state').textContent=`另一部裝置在 ${new Date(pendingCSS.at).toLocaleString()} 更新了自訂 CSS（${pendingCSS.value.length} 字元）。自訂 CSS 會直接套用到 X 頁面，請先確認內容。`;
    if($('#css-pending-text').textContent!==pendingCSS.value)$('#css-pending-text').textContent=pendingCSS.value;
  }
  $('#css-accept').addEventListener('click',event=>{
    if(!event.isTrusted||!pendingCSS)return;
    const accepted=pendingCSS;pendingCSS=null;
    if(commit({...settings,customCSS:accepted.value},'',false)){
      syncMeta.fields.customCSS={at:accepted.at,device:accepted.device};
      try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{}
      status('已套用雲端的自訂 CSS。');
    }
    syncPendingCSSUI();
  });
  $('#css-keep').addEventListener('click',event=>{
    if(!event.isTrusted||!pendingCSS)return;
    const rejected=pendingCSS;pendingCSS=null;
    // A stamp newer than the cloud copy makes this device's stylesheet win the next merge everywhere.
    syncMeta.fields.customCSS={at:Math.max(Date.now(),rejected.at+1,...Object.values(syncMeta.fields).map(stamp=>stamp.at+1)),device:syncMeta.device};
    try{GM_setValue(SYNC_META_KEY,syncMeta);}catch{}
    syncPendingCSSUI();syncController?.changed();status('已保留本機的自訂 CSS，下次同步會覆蓋雲端版本。');
  });
  // Unsaved edits in the connection form survive status updates; saving or switching services reloads it.
  let syncFormDirty=false,syncFormProvider='',syncRunning=false;
  for(const id of ['#sync-url','#sync-key','#sync-user','#sync-password'])$(id).addEventListener('input',()=>{
    if(syncFormDirty&&!syncMessage)return;
    syncFormDirty=true;syncMessage='';syncConnectionUI();
  });
  function syncFormUI(){
    const provider=syncConfig.provider,entry=syncConfig[provider];
    $('#sync-url-label').textContent=SYNC_URL_LABEL[provider];
    for(const field of shadow.querySelectorAll('[data-sync-provider]'))field.hidden=field.dataset.syncProvider!==provider;
    if(syncFormProvider!==provider){syncFormProvider=provider;syncFormDirty=false;clearSecretFields();}
    if(!syncFormDirty){$('#sync-url').value=entry.url;$('#sync-user').value=syncConfig.webdav.user;}
    $('#sync-key').placeholder=syncConfig.drive.key?t('syncKeySaved'):t('syncKeyHint');
    $('#sync-password').placeholder=syncConfig.webdav.password?t('syncPassSaved'):t('syncPassHint');
  }
  function renderSyncMessage(msg,lang){
    if(!msg)return '';
    if(typeof msg==='string')return msg;
    if(msg.key){
      const vars={...(msg.vars||{})};
      if(msg.time)vars.time=new Date(msg.time).toLocaleString(lang);
      if(msg.targetKey)vars.target=t(msg.targetKey);
      return t(msg.key,vars);
    }
    return msg.text||'';
  }
  function syncConnectionUI(){
    const provider=syncConfig.provider,entry=syncConfig[provider];
    syncFormUI();
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.checked=option.value===provider;$('#sync-auto').checked=syncConfig.auto;
    $('#sync-now').disabled=syncRunning||syncFormDirty;
    $('#sync-auto').disabled=syncFormDirty&&!syncConfig.auto;
    $('#sync-discard').hidden=!syncFormDirty;
    const destLabel=provider==='drive'?`Google Drive · ${entry.url}`:`WebDAV · ${entry.user} · ${entry.url}`;
    const destination=entry.url?t('syncDestSaved',{dest:destLabel}):t('syncDestNone');
    const warning=syncFormDirty?t('syncDraftWarn')+(syncConfig.auto?t('syncDraftAutoNote'):''):'';
    $('#sync-connection').textContent=warning+destination;
    const lang=typeof activeLang==='function'?activeLang():'en';
    $('#sync-state').textContent=renderSyncMessage(syncMessage,lang)||(syncConfig.lastSuccess?t('syncLastOk',{time:new Date(syncConfig.lastSuccess).toLocaleString(lang)}):t('syncNever'));
  }
  function persistSyncConfig(next){
    try{GM_setValue(SYNC_CONFIG_KEY,next);syncConfig=next;syncMessage=null;syncConnectionUI();return true;}
    catch{syncMessage={key:'syncConfigSaveFail'};syncConnectionUI();return false;}
  }
  // Reads the connection form. Empty secret fields keep the saved secret for the same address.
  function connectionFromForm(){
    const provider=syncConfig.provider,old=syncConfig[provider];
    const url=syncURL($('#sync-url').value.trim(),provider);
    if(provider==='drive'){
      const secret=$('#sync-key').value.trim()||url===old.url&&old.key;
      if(typeof secret!=='string'||secret.length<32||secret.length>256)throw Error('同步密鑰需要 32–256 個字元。');
      return {provider,entry:{url,key:secret}};
    }
    const user=$('#sync-user').value.trim();
    const secret=$('#sync-password').value||url===old.url&&user===old.user&&old.password;
    if(!user||user.length>256||user.includes(':')||typeof secret!=='string'||!secret||secret.length>2048)throw Error('請輸入有效的 WebDAV 帳號與應用程式密碼。');
    return {provider,entry:{url,user,password:secret}};
  }
  function clearSecretFields(){$('#sync-key').value='';$('#sync-password').value='';}
  function createStorageSync(){
    let timer=0,dirty=false,retryAt=0,failures=0,cache=null;
    function request(details){
      return new Promise((resolve,reject)=>{
        if(typeof GM_xmlhttpRequest!=='function'){reject(Error('請更新腳本並允許 Tampermonkey 的跨站請求權限。'));return;}
        if(details.data&&new Blob([details.data]).size>MAX_BACKUP+4096){reject(Error('同步資料超過 32 MiB；已保留本機資料。'));return;}
        let settled=false,handle;
        const finish=(error,response)=>{if(settled)return;settled=true;clearTimeout(deadline);error?reject(error):resolve(response);};
        const deadline=setTimeout(()=>{finish(Error('同步連線逾時，請稍後重試。'));handle?.abort();},20000);
        try{handle=GM_xmlhttpRequest({...details,anonymous:true,timeout:20000,
          onprogress:event=>{if(event.loaded>MAX_BACKUP+4096){finish(Error('雲端資料超過 32 MiB，已停止讀取。'));handle?.abort();}},
          onload:response=>{if(typeof response.responseText!=='string'||new Blob([response.responseText]).size>MAX_BACKUP+4096)finish(Error('雲端回應無效或過大。'));else finish(null,response);},
          onerror:()=>finish(Error('同步連線失敗，請檢查網址、網路與 Tampermonkey 權限。')),
          ontimeout:()=>finish(Error('同步連線逾時，請稍後重試。')),onabort:()=>finish(Error('同步連線已中止。'))});}
        catch{finish(Error('無法啟動同步，請檢查 Tampermonkey 的跨站請求權限。'));}
      });
    }
    function json(response){try{return JSON.parse(response.responseText);}catch{throw Error('雲端回應不是有效的同步 JSON，已保留本機資料。');}}
    async function drive(config,action,data,revision){
      const connection=config.drive,response=await request({url:connection.url,method:'POST',redirect:'follow',headers:{'Content-Type':'text/plain;charset=UTF-8'},data:JSON.stringify({version:1,key:connection.key,action,data,revision})});
      if(response.status!==200)throw Error(`Google Drive 同步失敗（HTTP ${response.status}）。`);
      if(response.finalUrl&&!/^https:\/\/(script\.google\.com|script\.googleusercontent\.com)\//.test(response.finalUrl))throw Error('Google Drive 回應的來源不符。');
      const result=json(response);
      if(result.error==='conflict')return {conflict:true};
      if(!result.ok)throw Error(({unauthorized:'Google Drive 同步密鑰錯誤。','not-configured':'請先執行 Apps Script 的 configureSync。',invalid:'Google Drive 收到的同步資料無效。'})[result.error]||'Google Drive 同步服務發生錯誤，請稍後重試。');
      if(!Number.isSafeInteger(result.revision)||result.revision<0||action==='read'&&!result.unchanged&&(result.revision===0?result.data!==null:!result.data))throw Error('Google Drive 同步版本無效。');
      return result;
    }
    function webdavHeaders(config){
      const bytes=new TextEncoder().encode(`${config.webdav.user}:${config.webdav.password}`);
      return {Authorization:`Basic ${btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))}`};
    }
    async function read(config,previous){
      if(config.provider==='drive'){
        const result=await drive(config,'read',undefined,previous?.revision);
        if(!result.unchanged)return result;
        if(previous&&previous.revision===result.revision)return previous;
        throw Error('Google Drive 同步版本無效。');
      }
      const headers={...webdavHeaders(config),'Cache-Control':'no-cache'};
      if(previous?.revision)headers['If-None-Match']=previous.revision;
      const response=await request({url:config.webdav.url,method:'GET',redirect:'error',headers});
      if(response.finalUrl&&response.finalUrl!==config.webdav.url)throw Error('WebDAV 網址發生轉址，請填入最後的檔案網址。');
      if(response.status===304&&previous?.revision)return previous;
      if(response.status===404)return {data:null,revision:null};
      if(response.status!==200)throw Error(`WebDAV 讀取失敗（HTTP ${response.status}）。`);
      const etag=response.responseHeaders?.match(/^etag:\s*(.+)$/im)?.[1].trim();
      if(!etag||!/^"[^"\r\n]*"$/.test(etag))throw Error('WebDAV 需提供強 ETag，才能安全合併多裝置資料。');
      return {data:json(response),revision:etag};
    }
    async function write(config,data,revision){
      if(config.provider==='drive')return drive(config,'write',data,revision);
      const response=await request({url:config.webdav.url,method:'PUT',redirect:'error',headers:{...webdavHeaders(config),'Content-Type':'application/json',...(revision===null?{'If-None-Match':'*'}:{'If-Match':revision})},data:JSON.stringify(data)});
      if(response.finalUrl&&response.finalUrl!==config.webdav.url)throw Error('WebDAV 網址發生轉址，請填入最後的檔案網址。');
      if(response.status===412)return {conflict:true};
      if(![200,201,204].includes(response.status))throw Error(`WebDAV 寫入失敗（HTTP ${response.status}）。`);
      return {ok:true};
    }
    async function run(manual=false){
      if(manual&&syncFormDirty)return;
      if(syncRunning){dirty=true;return;}
      const config=syncConfig,connection=config[config.provider];
      const same=JSON.stringify(connection),active=()=>config.provider===syncConfig.provider&&same===JSON.stringify(syncConfig[config.provider]);
      if(!config[config.provider].url){syncMessage={key:'syncNeedConfig'};syncConnectionUI();return;}
      if(!manual&&(!config.auto||Date.now()<retryAt||document.hidden))return;
      syncRunning=true;dirty=false;clearTimeout(timer);timer=0;syncMessage={key:'syncRunning'};syncConnectionUI();
      try{
        let completed=false;
        for(let attempt=0;attempt<3;attempt++){
          const remote=await read(config,cache?.connection===connection?cache:null);
          if(!active())throw Error('同步連線已變更，請重新同步。');
          const local=storageSnapshot(),merged=remote.data===null?local:mergeSyncDocuments(local,remote.data);
          cache=remote.data===null?null:{...remote,connection};
          if(remote.data===null||JSON.stringify(merged)!==JSON.stringify(normalizeSyncDocument(remote.data))){
            const result=await write(config,merged,remote.revision);if(!active())throw Error('同步連線已變更，請重新同步。');
            if(result.conflict){cache=null;continue;}
            cache=config.provider==='drive'?{data:merged,revision:result.revision,connection}:null;
          }
          const current=mergeSyncDocuments(storageSnapshot(),merged);applySynchronized(current);
          if(JSON.stringify(current)!==JSON.stringify(merged))continue;
          completed=true;break;
        }
        if(!completed)throw Error('多裝置同時更新，請稍後再同步；本機資料已保留。');
        failures=0;retryAt=0;
        const lastSuccess=Date.now();GM_setValue(SYNC_CONFIG_KEY,{...syncConfig,lastSuccess});syncConfig={...syncConfig,lastSuccess};
        syncMessage={key:'syncDone',time:lastSuccess};
      }catch(error){failures++;retryAt=Date.now()+Math.min(300000,30000*2**Math.min(failures,4));syncMessage=error.message?{text:error.message}:{key:'syncFail'};}
      finally{syncRunning=false;syncConnectionUI();if(dirty&&syncConfig.auto)changed();}
    }
    function changed(){if(syncRunning)dirty=true;if(!syncConfig.auto)return;clearTimeout(timer);timer=setTimeout(()=>{timer=0;run();},1500);}
    for(const option of shadow.querySelectorAll('[name="sync-provider"]'))option.addEventListener('change',event=>{if(!event.isTrusted||!event.target.checked){syncConnectionUI();return;}persistSyncConfig({...syncConfig,provider:event.target.value==='webdav'?'webdav':'drive',auto:false,lastSuccess:0});});
    function saveConnection(){
      try{
        const {provider,entry}=connectionFromForm();
        if(persistSyncConfig({...syncConfig,auto:false,[provider]:entry,lastSuccess:0})){syncFormDirty=false;clearSecretFields();cache=null;syncMessage={key:'syncSavedOk'};syncConnectionUI();}
      }catch(error){syncMessage={text:error.message};syncConnectionUI();}
    }
    $('#sync-save').addEventListener('click',event=>{if(event.isTrusted)saveConnection();});
    $('#sync-discard').addEventListener('click',event=>{
      if(!event.isTrusted)return;
      syncFormDirty=false;clearSecretFields();syncMessage={key:'syncDiscarded'};syncConnectionUI();
    });
    $('#sync-test').addEventListener('click',async event=>{
      if(!event.isTrusted)return;
      const button=$('#sync-test'),targetKey=syncFormDirty?'syncTargetDraft':'syncTargetSaved';
      const testing={key:'syncTesting',targetKey};
      button.disabled=true;syncMessage=testing;syncConnectionUI();
      try{
        const {provider,entry}=connectionFromForm();
        const remote=await read({...syncConfig,provider,[provider]:entry},null);
        if(remote.data!==null)normalizeSyncDocument(remote.data);
        if(syncMessage===testing)syncMessage={key:remote.data===null?'syncTestOkEmpty':'syncTestOkData',targetKey};
      }catch(error){if(syncMessage===testing)syncMessage={key:'syncTestFail',targetKey,vars:{msg:error.message||''}};}
      finally{button.disabled=false;syncConnectionUI();}
    });
    for(const id of ['#sync-url','#sync-key','#sync-user','#sync-password'])$(id).addEventListener('keydown',event=>{if(event.key==='Enter'&&event.isTrusted){event.preventDefault();saveConnection();}});
    $('#sync-auto').addEventListener('change',event=>{if(!event.isTrusted||event.target.checked&&syncFormDirty){syncConnectionUI();return;}if(event.target.checked&&!syncConfig[syncConfig.provider].url){syncMessage={key:'syncNeedConfig'};syncConnectionUI();return;}if(persistSyncConfig({...syncConfig,auto:event.target.checked}))changed();});
    $('#sync-now').addEventListener('click',event=>{if(event.isTrusted)run(true);});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed();});
    setInterval(()=>{if(!document.hidden&&syncConfig.auto)run();},60000);
    window.addEventListener('pagehide',()=>{clearTimeout(timer);timer=0;});
    syncConnectionUI();if(syncConfig.auto)changed();
    return {changed};
  }

