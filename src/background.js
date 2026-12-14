  let imageRequest = 0;
  async function setImage(value) {
    const request = ++imageRequest;
    const valid = imageValue(value.trim());
    if (value && !valid) { status(t('imgInvalidUrl'),true); return; }
    if (!valid) { commit({...settings,background:''}); return; }
    status(t('imgLoading'));
    try {
      await new Promise((resolve,reject) => {
        const image = new Image();
        image.referrerPolicy='no-referrer';
        const timeout=setTimeout(()=>{image.src='';reject(new Error(t('imgTimeout')));},15000);
        image.onload=()=>{clearTimeout(timeout);resolve();};
        image.onerror=()=>{clearTimeout(timeout);reject(new Error(t('imgLoadFail')));};
        image.src=valid;
      });
      if(request===imageRequest) commit({...settings,background:valid,showBackground:true});
    } catch(error) { if(request===imageRequest) status(error.message,true); }
  }
  $('#apply-url').addEventListener('click',()=>setImage($('#image-url').value));
  $('#image-url').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();setImage(event.target.value);}});
  $('#pick-image').addEventListener('click',()=>$('#image-file').click());
  $('#clear-image').addEventListener('click',()=>{imageRequest++;commit({...settings,background:''});});
  $('#image-file').addEventListener('change',async event=>{
    const file=event.target.files[0]; event.target.value=''; if(!file)return;
    if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)||file.size>MAX_IMAGE){status(t('dropBadImg'),true);return;}
    try { const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error(t('dropReadErr')));reader.readAsDataURL(file);});await setImage(data); }
    catch(error){status(error.message,true);}
  });
  $('#history-more').addEventListener('click',()=>{historyLimit+=50;syncDownloadHistoryUI();});
  $('#export').addEventListener('click',()=>{
    const saved=typeof persistedSettings==='function'?persistedSettings():settings;
    const blob=new Blob([JSON.stringify({format:'x-minimal',version:1,settings:saved,videoVolume,downloadHistory},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='x-minimal-settings.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status(t('imgExported'));
  });
  $('#import').addEventListener('click',()=>$('#import-file').click());
  $('#import-file').addEventListener('change',async event=>{
    const file=event.target.files[0];event.target.value='';if(!file)return;
    try {
      if(file.size>MAX_BACKUP)throw new Error('設定檔過大，請使用 X 極簡匯出的 JSON。');
      const data=JSON.parse(await file.text());
      if(data.format!=='x-minimal'||data.version!==1||!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings))throw new Error('設定檔格式錯誤，請使用 X 極簡匯出的 JSON。');
      if(data.settings.background&&!imageValue(data.settings.background))throw new Error('設定檔的背景圖片格式無效。');
      if(data.videoVolume!==undefined&&data.videoVolume!==null&&!validVolume(data.videoVolume))throw new Error('設定檔的影片音量無效。');
      const history=data.downloadHistory===undefined?null:normalizeDownloadHistory(data.downloadHistory,true);
      const incoming=normalize(data.settings),warnings=[];
      if(incoming.customCSS.trim()&&incoming.customCSS!==settings.customCSS)warnings.push(`包含 ${incoming.customCSS.length} 字元的自訂 CSS。自訂 CSS 會直接套用到 X 頁面，可以改變按鈕和文字，也可能把頁面內容送到外部網站。`);
      if(incoming.background.startsWith('https:')&&incoming.background!==settings.background)warnings.push(`背景圖片來自 ${new URL(incoming.background).host}，該網站會看到你的 IP 位址與瀏覽時間。`);
      if(syncConfig.auto)warnings.push('已開啟自動同步，匯入的設定也會套用到其他裝置。');
      if(warnings.length&&!confirm(`匯入這份設定前請確認：\n\n${warnings.map(text=>`• ${text}`).join('\n')}\n\n只匯入你信任的檔案。要繼續嗎？`)){status('已取消匯入。');return;}
      imageRequest++;if(typeof leaveCompare==='function')leaveCompare(true);if(commit(data.settings)){if(data.videoVolume!==undefined)saveVideoVolume(data.videoVolume);if(history)saveDownloadHistory(restoredDownloadHistory(history));}
    }catch(error){status(`匯入失敗：${error.message}`,true);}
  });
  $('#reset').addEventListener('click',()=>{if(confirm(`將所有 X 極簡設定恢復預設，並移除已儲存的背景圖片與影片音量？${syncConfig.auto?'\n\n已開啟自動同步，其他裝置也會一併恢復預設。':''}\n\n下載紀錄與同步連線不受影響。`)){imageRequest++;if(typeof leaveCompare==='function')leaveCompare(true);if(commit(DEFAULTS))saveVideoVolume(null);}});

