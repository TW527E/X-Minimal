  // Coordinates are always pixels of the final bitmap, independent of viewport zoom.
  function shotPoint(canvas,event){
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height)return {x:0,y:0};
    return {
      x:Math.max(0,Math.min(canvas.width,(event.clientX-box.left)*canvas.width/box.width)),
      y:Math.max(0,Math.min(canvas.height,(event.clientY-box.top)*canvas.height/box.height)),
    };
  }

  let shotTileCanvas=null;
  function getShotTileCanvas(){
    if(!shotTileCanvas)shotTileCanvas=document.createElement('canvas');
    return shotTileCanvas;
  }

  function shotMarkRect(ctx,mark){
    const {kind,points,size}=mark;
    if(kind==='text'){
      const fontPx=Math.max(12,size*5);
      ctx.save();
      ctx.font=`bold ${fontPx}px system-ui,sans-serif`;
      const w=Math.max(fontPx*0.8,Math.ceil(ctx.measureText(mark.text||' ').width));
      ctx.restore();
      const h=Math.ceil(fontPx*1.22);
      return {x:points[0].x,y:points[0].y,w,h};
    }
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const p of points){
      if(p.x<minX)minX=p.x;
      if(p.y<minY)minY=p.y;
      if(p.x>maxX)maxX=p.x;
      if(p.y>maxY)maxY=p.y;
    }
    return {x:Math.floor(minX),y:Math.floor(minY),w:Math.ceil(maxX)-Math.floor(minX),h:Math.ceil(maxY)-Math.floor(minY)};
  }

  function shotDistToSeg(px,py,ax,ay,bx,by){
    const dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy;
    if(!len2)return Math.hypot(px-ax,py-ay);
    const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/len2));
    return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
  }

  function paintShotMark(ctx,mark){
    const {kind,points,size,color}=mark;
    const a=points[0],b=points.at(-1);
    const x=Math.floor(Math.min(a.x,b.x)),y=Math.floor(Math.min(a.y,b.y));
    const w=Math.ceil(Math.max(a.x,b.x))-x,h=Math.ceil(Math.max(a.y,b.y))-y;
    ctx.save();
    try{
      ctx.lineCap=ctx.lineJoin='round';
      ctx.strokeStyle=ctx.fillStyle=color;
      ctx.lineWidth=size;
      if(kind==='text'){
        ctx.font=`bold ${Math.max(12,size*5)}px system-ui,sans-serif`;
        ctx.textBaseline='top';
        ctx.fillText(mark.text,a.x,a.y);
      }else if(kind==='image'){
        if(mark.image&&w>0&&h>0){
          ctx.imageSmoothingEnabled=true;
          ctx.imageSmoothingQuality='high';
          ctx.drawImage(mark.image,x,y,w,h);
        }
      }else if(kind==='redact'){
        ctx.fillStyle=color||'#000000';
        ctx.fillRect(x,y,w,h);
      }else if(kind==='rect'){
        if(mark.filled)ctx.fillRect(x,y,w,h);
        else ctx.strokeRect(x,y,w,h);
      }else if(kind==='mosaic'||kind==='blur'){
        if(w<=0||h<=0)return;
        // Sample only the selected rectangle with a single reusable offscreen tile canvas
        // so dragging/resizing mosaic & blur stays smooth at 60fps without GC churn.
        const tile=getShotTileCanvas();
        const block=Math.max(2,size*(kind==='blur'?1.8:3));
        const tw=Math.max(1,Math.round(w/block)),th=Math.max(1,Math.round(h/block));
        if(tile.width!==tw)tile.width=tw;
        if(tile.height!==th)tile.height=th;
        const sample=tile.getContext('2d');
        sample.clearRect(0,0,tw,th);
        sample.imageSmoothingEnabled=true;
        sample.imageSmoothingQuality='medium';
        sample.drawImage(ctx.canvas,x,y,w,h,0,0,tw,th);
        ctx.clearRect(x,y,w,h);
        ctx.imageSmoothingEnabled=kind==='blur';
        ctx.drawImage(tile,0,0,tw,th,x,y,w,h);
      }else if(kind==='arrow'){
        const angle=Math.atan2(b.y-a.y,b.x-a.x);
        const len=Math.hypot(b.x-a.x,b.y-a.y);
        const head=Math.min(len*0.45,Math.max(10,size*4.2));
        const shaftEndX=b.x-head*0.65*Math.cos(angle);
        const shaftEndY=b.y-head*0.65*Math.sin(angle);
        ctx.beginPath();
        ctx.moveTo(a.x,a.y);
        ctx.lineTo(shaftEndX,shaftEndY);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(b.x,b.y);
        ctx.lineTo(b.x-head*Math.cos(angle-0.46),b.y-head*Math.sin(angle-0.46));
        ctx.lineTo(b.x-head*Math.cos(angle+0.46),b.y-head*Math.sin(angle+0.46));
        ctx.closePath();
        ctx.fill();
      }else{
        ctx.beginPath();
        if(kind==='highlight'){ctx.globalAlpha=.36;ctx.lineWidth=size*4;}
        ctx.moveTo(a.x,a.y);
        if(points.length===2){
          ctx.lineTo(b.x,b.y);
        }else{
          for(let i=1;i<points.length-1;i++){
            const mx=(points[i].x+points[i+1].x)/2,my=(points[i].y+points[i+1].y)/2;
            ctx.quadraticCurveTo(points[i].x,points[i].y,mx,my);
          }
          ctx.lineTo(b.x,b.y);
        }
        ctx.stroke();
      }
    }finally{ctx.restore();}
  }

  function createShotTools(q,onChange,onSelect,onRequestImage){
    const canvas=q('#preview-img'),bar=q('#shot-tools');
    const colors=q('#tool-color'),width=q('#tool-size'),sizeOut=q('#tool-size-out'),text=q('#tool-text');
    const fillBtn=q('#tool-fill'),delBtn=q('#tool-delete'),redoBtn=q('#tool-redo'),clearBtn=q('#tool-clear');
    const inlineInput=q('#tool-inline-text');
    const toolGroups=[
      ['view'],
      ['pen','highlight','arrow','rect','text','image'],
      ['mosaic','blur','redact'],
    ];
    const SWATCHES=['#ef3340','#f59e0b','#22c55e','#1d9bf0','#ffffff','#0f1419'];
    const cloneMark=m=>({...m,points:m.points.map(p=>({x:p.x,y:p.y}))});
    const cloneList=list=>list.map(cloneMark);

    let marks=[],undoStack=[],redoStack=[],nextUid=1;
    let base=null,tool='view',selectedUid=null,draft=null,drag=null,raf=0,rectFilled=false;
    let inlineEdit=null; // { x, y, editUid }
    // Offscreen cache of base + static marks below the actively dragged/drawn mark for 60fps interaction.
    let cacheCanvas=null,cacheCutoff=-1;

    function getMark(uid){return uid?marks.find(m=>m.uid===uid)||null:null;}
    function cssRatio(){
      const box=canvas.getBoundingClientRect();
      return box.width>0?canvas.width/box.width:(base?.scale||1);
    }
    function pushHistory(){
      undoStack.push({marks:cloneList(marks),selectedUid});
      if(undoStack.length>60)undoStack.shift();
      redoStack.length=0;
    }
    function invalidateCache(){cacheCutoff=-1;}
    function ensureCache(cutoff){
      if(!base)return null;
      if(!cacheCanvas)cacheCanvas=document.createElement('canvas');
      if(cacheCanvas.width!==canvas.width||cacheCanvas.height!==canvas.height){
        cacheCanvas.width=canvas.width;
        cacheCanvas.height=canvas.height;
        cacheCutoff=-1;
      }
      if(cacheCutoff===cutoff)return cacheCanvas;
      const cctx=cacheCanvas.getContext('2d');
      cctx.clearRect(0,0,cacheCanvas.width,cacheCanvas.height);
      cctx.drawImage(base.canvas,0,0);
      for(let i=0;i<cutoff;i++)paintShotMark(cctx,marks[i]);
      cacheCutoff=cutoff;
      return cacheCanvas;
    }

    function markHandles(ctx,mark){
      if(mark.kind==='arrow'){
        return [
          {id:'start',x:mark.points[0].x,y:mark.points[0].y,cursor:'grab'},
          {id:'end',x:mark.points.at(-1).x,y:mark.points.at(-1).y,cursor:'grab'},
        ];
      }
      if(mark.kind==='rect'||mark.kind==='redact'||mark.kind==='mosaic'||mark.kind==='blur'||mark.kind==='image'){
        const r=shotMarkRect(ctx,mark);
        return [
          {id:'nw',x:r.x,y:r.y,cursor:'nwse-resize'},
          {id:'ne',x:r.x+r.w,y:r.y,cursor:'nesw-resize'},
          {id:'sw',x:r.x,y:r.y+r.h,cursor:'nesw-resize'},
          {id:'se',x:r.x+r.w,y:r.y+r.h,cursor:'nwse-resize'},
        ];
      }
      if(mark.kind==='text'){
        const r=shotMarkRect(ctx,mark);
        return [{id:'se',x:r.x+r.w,y:r.y+r.h,cursor:'nwse-resize'}];
      }
      return [];
    }

    function drawSelectionOverlay(ctx,mark){
      const ratio=cssRatio();
      const pad=Math.round(4*ratio);
      const hr=Math.max(4,Math.round(5*ratio));
      ctx.save();
      try{
        ctx.strokeStyle='#1d9bf0';
        ctx.lineWidth=Math.max(1.5,1.5*ratio);
        if(mark.kind==='arrow'){
          ctx.setLineDash([4*ratio,4*ratio]);
          ctx.beginPath();
          ctx.moveTo(mark.points[0].x,mark.points[0].y);
          ctx.lineTo(mark.points.at(-1).x,mark.points.at(-1).y);
          ctx.stroke();
        }else{
          const r=shotMarkRect(ctx,mark);
          ctx.setLineDash([5*ratio,4*ratio]);
          ctx.strokeRect(r.x-pad,r.y-pad,Math.max(1,r.w+pad*2),Math.max(1,r.h+pad*2));
        }
        ctx.setLineDash([]);
        for(const h of markHandles(ctx,mark)){
          ctx.fillStyle='#ffffff';
          ctx.strokeStyle='#1d9bf0';
          ctx.lineWidth=Math.max(1.5,1.8*ratio);
          ctx.beginPath();
          ctx.arc(h.x,h.y,hr,0,Math.PI*2);
          ctx.fill();
          ctx.stroke();
        }
      }finally{ctx.restore();}
    }

    function hitHandle(ctx,mark,pt){
      const tol=Math.max(10,11*cssRatio());
      for(const h of markHandles(ctx,mark)){
        if(Math.hypot(pt.x-h.x,pt.y-h.y)<=tol)return h;
      }
      return null;
    }

    function hitMark(ctx,mark,pt){
      const tol=Math.max(8,9*cssRatio());
      if(mark.kind==='arrow'){
        const a=mark.points[0],b=mark.points.at(-1);
        return shotDistToSeg(pt.x,pt.y,a.x,a.y,b.x,b.y)<=Math.max(tol,mark.size*1.8);
      }
      if(mark.kind==='pen'||mark.kind==='highlight'){
        const strokeTol=Math.max(tol,mark.kind==='highlight'?mark.size*2.2:mark.size*1.2);
        for(let i=1;i<mark.points.length;i++){
          if(shotDistToSeg(pt.x,pt.y,mark.points[i-1].x,mark.points[i-1].y,mark.points[i].x,mark.points[i].y)<=strokeTol)return true;
        }
        if(mark.uid===selectedUid){
          const r=shotMarkRect(ctx,mark);
          return pt.x>=r.x-tol&&pt.x<=r.x+r.w+tol&&pt.y>=r.y-tol&&pt.y<=r.y+r.h+tol;
        }
        return false;
      }
      const r=shotMarkRect(ctx,mark);
      return pt.x>=r.x-tol&&pt.x<=r.x+r.w+tol&&pt.y>=r.y-tol&&pt.y<=r.y+r.h+tol;
    }

    function findTopMark(ctx,pt){
      for(let i=marks.length-1;i>=0;i--){
        if(hitMark(ctx,marks[i],pt))return marks[i];
      }
      return null;
    }

    function redraw(showSelection=true){
      cancelAnimationFrame(raf);raf=0;
      if(!base)return;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if(draft){
        const cached=ensureCache(marks.length);
        if(cached)ctx.drawImage(cached,0,0);
        paintShotMark(ctx,draft);
      }else if(drag){
        const idx=marks.findIndex(m=>m.uid===drag.uid);
        if(idx>=0){
          const cached=ensureCache(idx);
          if(cached)ctx.drawImage(cached,0,0);
          for(let i=idx;i<marks.length;i++)paintShotMark(ctx,marks[i]);
        }else{
          ctx.drawImage(base.canvas,0,0);
          for(const mark of marks)paintShotMark(ctx,mark);
        }
      }else{
        ctx.drawImage(base.canvas,0,0);
        for(const mark of marks)paintShotMark(ctx,mark);
      }
      if(showSelection&&!draft){
        const sel=getMark(selectedUid);
        if(sel)drawSelectionOverlay(ctx,sel);
      }
    }

    function syncControls(){
      const sel=getMark(selectedUid);
      const activeKind=sel?sel.kind:tool;
      const needSize=!['view','image'].includes(activeKind)&&(activeKind!=='redact'||!!sel&&false);
      const needColor=['pen','highlight','arrow','rect','text'].includes(activeKind)||(activeKind==='redact'&&!!sel);
      const isFilledRect=activeKind==='rect'&&(sel?!!sel.filled:rectFilled);
      width.disabled=activeKind==='view'||activeKind==='image'||activeKind==='redact'||isFilledRect;
      colors.disabled=!needColor;
      if(fillBtn){
        fillBtn.hidden=!(tool==='rect'||sel?.kind==='rect');
        fillBtn.setAttribute('aria-pressed',String(sel?.kind==='rect'?!!sel.filled:rectFilled));
      }
      if(sizeOut)sizeOut.textContent=`${width.value}px`;
      text.hidden=!(tool==='text'||sel?.kind==='text');
      if(sel?.kind==='text'&&document.activeElement!==text&&text.value!==sel.text)text.value=sel.text;
      if(delBtn)delBtn.disabled=!sel||!!draft||!!drag;
      if(redoBtn)redoBtn.disabled=!redoStack.length||!!draft||!!drag;
      if(clearBtn)clearBtn.disabled=!marks.length||!!draft||!!drag;
      const swHost=q('#tool-swatches');
      if(swHost){
        for(const b of swHost.querySelectorAll('button')){
          b.disabled=colors.disabled;
          b.setAttribute('aria-pressed',String(b.dataset.color.toLowerCase()===colors.value.toLowerCase()));
        }
      }
    }

    function syncSelectionToInputs(){
      const sel=getMark(selectedUid);
      if(!sel||!base)return;
      if(sel.color&&sel.kind!=='mosaic'&&sel.kind!=='blur'&&sel.kind!=='image')colors.value=sel.color;
      if(sel.size&&sel.kind!=='image'&&sel.kind!=='redact'){
        const val=Math.max(1,Math.min(24,Math.round(sel.size/(base.scale||1))));
        width.value=String(val);
      }
      if(sel.kind==='text')text.value=sel.text||'';
    }

    function changed(){
      syncControls();
      onChange(marks.length>0||!!draft||!!drag||!!inlineEdit);
    }

    function closeInline(commit){
      if(!inlineEdit)return;
      const cur=inlineEdit;
      inlineEdit=null;
      const val=(inlineInput?.value||'').trim();
      if(inlineInput){inlineInput.hidden=true;inlineInput.value='';}
      if(commit&&val){
        pushHistory();
        invalidateCache();
        if(cur.editUid){
          const m=getMark(cur.editUid);
          if(m){m.text=val;selectedUid=m.uid;}
        }else{
          const m={
            uid:nextUid++,kind:'text',
            size:Math.max(1,Number(width.value)*(base?.scale||1)),
            color:colors.value,
            points:[{x:cur.x,y:cur.y}],
            text:val,
          };
          marks.push(m);
          selectedUid=m.uid;
        }
        syncSelectionToInputs();
        redraw();
      }else if(commit&&!val&&cur.editUid){
        pushHistory();
        invalidateCache();
        marks=marks.filter(m=>m.uid!==cur.editUid);
        if(selectedUid===cur.editUid)selectedUid=null;
        redraw();
      }
      changed();
    }

    function openInlineAt(canvasPt,editMark=null){
      if(!inlineInput||!base)return;
      const stage=q('#stage');
      const cBox=canvas.getBoundingClientRect();
      const sBox=stage.getBoundingClientRect();
      const scaleX=cBox.width/canvas.width,scaleY=cBox.height/canvas.height;
      const left=cBox.left-sBox.left+stage.scrollLeft+canvasPt.x*scaleX;
      const top=cBox.top-sBox.top+stage.scrollTop+canvasPt.y*scaleY;
      const fontPx=Math.max(13,Math.round((editMark?editMark.size:Number(width.value)*(base.scale||1))*5*scaleY));
      inlineEdit={x:canvasPt.x,y:canvasPt.y,editUid:editMark?editMark.uid:null};
      inlineInput.style.left=`${Math.max(4,Math.round(left))}px`;
      inlineInput.style.top=`${Math.max(4,Math.round(top-4))}px`;
      inlineInput.style.fontSize=`${fontPx}px`;
      inlineInput.style.color=editMark?editMark.color:colors.value;
      inlineInput.value=editMark?editMark.text:'';
      inlineInput.hidden=false;
      inlineInput.focus();
      inlineInput.select();
      changed();
    }

    function select(kind){
      if(kind==='image'){
        closeInline(true);
        onRequestImage?.();
        return;
      }
      closeInline(true);
      tool=kind;
      for(const b of bar.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
      canvas.classList.toggle('drawing',tool!=='view');
      canvas.style.cursor=tool==='view'?'default':tool==='text'?'text':'crosshair';
      syncControls();
      if(tool==='text'&&!getMark(selectedUid))text.focus();
    }

    const toolList=q('#tool-list');
    toolGroups.forEach((group,gi)=>{
      if(gi>0){
        const sep=document.createElement('span');
        sep.className='tool-sep';
        toolList.append(sep);
      }
      for(const kind of group){
        const b=document.createElement('button');
        b.type='button';b.className='mini';b.dataset.tool=kind;
        b.textContent=t(`tool${kind[0].toUpperCase()}${kind.slice(1)}`);
        b.addEventListener('click',()=>{
          if(draft||drag)return;
          if(kind==='image'){
            onSelect?.();
            onRequestImage?.();
            return;
          }
          select(kind);
          if(kind!=='view')onSelect?.();
        });
        toolList.append(b);
      }
    });

    const swHost=q('#tool-swatches');
    if(swHost){
      for(const hex of SWATCHES){
        const sw=document.createElement('button');
        sw.type='button';sw.className='sw-dot';sw.dataset.color=hex;
        sw.style.background=hex;sw.title=hex;sw.setAttribute('aria-label',hex);
        sw.addEventListener('click',()=>{
          if(sw.disabled)return;
          colors.value=hex;
          applyColorToSelection(hex);
          syncControls();
        });
        swHost.append(sw);
      }
    }

    function applyColorToSelection(hex){
      const sel=getMark(selectedUid);
      if(!sel||sel.kind==='mosaic'||sel.kind==='blur'||sel.kind==='image')return;
      if(sel.color===hex)return;
      pushHistory();
      invalidateCache();
      sel.color=hex;
      redraw();changed();
    }

    let sizeHistoryArmed=false;
    width.addEventListener('pointerdown',()=>{sizeHistoryArmed=true;});
    width.addEventListener('input',()=>{
      const sel=getMark(selectedUid);
      if(sel&&base&&sel.kind!=='image'&&sel.kind!=='redact'){
        if(sizeHistoryArmed){pushHistory();sizeHistoryArmed=false;}
        invalidateCache();
        sel.size=Math.max(1,Number(width.value)*(base.scale||1));
        redraw();changed();
      }else{
        syncControls();
      }
    });
    colors.addEventListener('input',()=>{
      applyColorToSelection(colors.value);
      syncControls();
    });
    text.addEventListener('input',()=>{
      const sel=getMark(selectedUid);
      if(sel?.kind==='text'&&text.value.trim()){
        invalidateCache();
        sel.text=text.value;
        redraw();
      }
    });
    text.addEventListener('keydown',ev=>{
      if(ev.key==='Enter'){
        ev.preventDefault();
        text.blur();
      }
    });
    if(inlineInput){
      inlineInput.addEventListener('keydown',ev=>{
        if(ev.key==='Enter'){ev.preventDefault();closeInline(true);}
        else if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();closeInline(false);}
      });
      inlineInput.addEventListener('blur',()=>{closeInline(true);});
    }

    select('view');

    function setBase(result){
      closeInline(false);
      base=result;
      invalidateCache();
      canvas.width=base?.width||0;
      canvas.height=base?.height||0;
      redraw();
    }

    function undo(){
      if(inlineEdit){closeInline(false);return true;}
      if(draft){draft=null;redraw();changed();return true;}
      if(drag){
        marks=drag.before;
        selectedUid=drag.uid;
        drag=null;invalidateCache();redraw();changed();return true;
      }
      if(!undoStack.length)return false;
      redoStack.push({marks:cloneList(marks),selectedUid});
      const prev=undoStack.pop();
      marks=prev.marks;
      selectedUid=prev.selectedUid;
      invalidateCache();
      syncSelectionToInputs();
      redraw();changed();return true;
    }

    function redo(){
      if(draft||drag||inlineEdit||!redoStack.length)return false;
      undoStack.push({marks:cloneList(marks),selectedUid});
      const next=redoStack.pop();
      marks=next.marks;
      selectedUid=next.selectedUid;
      invalidateCache();
      syncSelectionToInputs();
      redraw();changed();return true;
    }

    function deleteSelected(){
      const sel=getMark(selectedUid);
      if(!sel||draft||drag)return false;
      pushHistory();
      invalidateCache();
      marks=marks.filter(m=>m.uid!==sel.uid);
      selectedUid=null;
      redraw();changed();return true;
    }

    function addImage(imgEl){
      if(!base||!imgEl||!imgEl.naturalWidth||!imgEl.naturalHeight)return;
      closeInline(true);
      onSelect?.();
      pushHistory();
      invalidateCache();
      const maxW=Math.max(80,canvas.width*0.44),maxH=Math.max(80,canvas.height*0.44);
      const fit=Math.min(1,maxW/imgEl.naturalWidth,maxH/imgEl.naturalHeight);
      const w=Math.max(32,Math.round(imgEl.naturalWidth*fit));
      const h=Math.max(32,Math.round(imgEl.naturalHeight*fit));
      const x=Math.round((canvas.width-w)/2),y=Math.round((canvas.height-h)/2);
      const m={uid:nextUid++,kind:'image',size:1,color:'#000',points:[{x,y},{x:x+w,y:y+h}],image:imgEl,aspect:imgEl.naturalWidth/imgEl.naturalHeight};
      marks.push(m);
      selectedUid=m.uid;
      select('view');
      redraw();changed();
    }

    delBtn?.addEventListener('click',deleteSelected);
    fillBtn?.addEventListener('click',()=>{
      const sel=getMark(selectedUid);
      if(sel?.kind==='rect'){
        pushHistory();
        invalidateCache();
        sel.filled=!sel.filled;
        rectFilled=sel.filled;
        redraw();changed();
      }else{
        rectFilled=!rectFilled;
        syncControls();
      }
    });
    redoBtn?.addEventListener('click',redo);
    clearBtn?.addEventListener('click',()=>{
      if(!marks.length&&!draft)return;
      closeInline(false);
      pushHistory();
      invalidateCache();
      draft=null;drag=null;marks=[];selectedUid=null;
      redraw();changed();
    });

    canvas.addEventListener('dblclick',event=>{
      if(!base||draft||drag)return;
      const pt=shotPoint(canvas,event);
      const ctx=canvas.getContext('2d');
      const hit=findTopMark(ctx,pt);
      if(hit?.kind==='text'){
        selectedUid=hit.uid;
        openInlineAt(hit.points[0],hit);
      }
    });

    canvas.addEventListener('pointerdown',event=>{
      if(!base||draft||drag||event.button!==0||!event.isPrimary)return;
      if(inlineEdit){closeInline(true);return;}
      event.preventDefault();
      const point=shotPoint(canvas,event);
      const ctx=canvas.getContext('2d');
      const sel=getMark(selectedUid);

      // 1. Direct handle drag on selected mark works from ANY tool without switching modes!
      if(sel){
        const handle=hitHandle(ctx,sel,point);
        if(handle){
          const rect=shotMarkRect(ctx,sel);
          drag={
            mode:'handle',handle:handle.id,uid:sel.uid,id:event.pointerId,
            start:point,orig:cloneMark(sel),origRect:rect,before:cloneList(marks),moved:false,
          };
          canvas.setPointerCapture(event.pointerId);
          changed();
          return;
        }
        // 2. Direct body drag on selected mark works immediately after drawing (no tool switch needed)!
        if((tool==='view'||sel.kind!=='pen'&&sel.kind!=='highlight')&&hitMark(ctx,sel,point)){
          drag={
            mode:'move',uid:sel.uid,id:event.pointerId,
            start:point,orig:cloneMark(sel),before:cloneList(marks),moved:false,
          };
          canvas.setPointerCapture(event.pointerId);
          changed();
          return;
        }
      }

      // 3. Select mode: hit-test topmost mark to select & drag immediately, or deselect on blank space.
      if(tool==='view'){
        const hit=findTopMark(ctx,point);
        selectedUid=hit?hit.uid:null;
        syncSelectionToInputs();
        if(hit){
          drag={
            mode:'move',uid:hit.uid,id:event.pointerId,
            start:point,orig:cloneMark(hit),before:cloneList(marks),moved:false,
          };
          canvas.setPointerCapture(event.pointerId);
        }
        redraw();changed();
        return;
      }

      // 4. Text tool: place immediately if #tool-text has text, otherwise open inline editor right at click spot.
      if(tool==='text'){
        const val=text.value.trim();
        if(!val){
          if(inlineInput)openInlineAt(point,null);
          else text.focus();
          return;
        }
        text.blur();
        pushHistory();
        invalidateCache();
        const m={uid:nextUid++,kind:'text',size:Math.max(1,Number(width.value)*(base.scale||1)),color:colors.value,points:[point],text:val};
        marks.push(m);
        selectedUid=m.uid;
        redraw();changed();
        return;
      }

      // 5. Drawing tools: start a new draft mark.
      selectedUid=null;
      const markColor=tool==='redact'?'#000000':colors.value;
      const mark={uid:nextUid++,kind:tool,size:Math.max(1,Number(width.value)*(base.scale||1)),color:markColor,filled:tool==='rect'&&rectFilled,points:[point],id:event.pointerId};
      canvas.setPointerCapture(event.pointerId);
      draft=mark;
      changed();
    });

    function constrainPoint(kind,start,pt,shiftKey){
      if(!shiftKey)return pt;
      const dx=pt.x-start.x,dy=pt.y-start.y;
      if(kind==='arrow'){
        const ang=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*(Math.PI/4);
        const len=Math.hypot(dx,dy);
        return {x:start.x+Math.cos(ang)*len,y:start.y+Math.sin(ang)*len};
      }
      if(kind==='highlight'){
        return Math.abs(dx)>=Math.abs(dy)?{x:pt.x,y:start.y}:{x:start.x,y:pt.y};
      }
      if(kind==='rect'||kind==='redact'||kind==='mosaic'||kind==='blur'){
        const side=Math.max(Math.abs(dx),Math.abs(dy));
        return {x:start.x+Math.sign(dx||1)*side,y:start.y+Math.sign(dy||1)*side};
      }
      return pt;
    }

    function applyDrag(event){
      const pt=shotPoint(canvas,event);
      const m=getMark(drag.uid);
      if(!m)return;
      const dx=pt.x-drag.start.x,dy=pt.y-drag.start.y;
      if(Math.abs(dx)>1||Math.abs(dy)>1)drag.moved=true;
      if(drag.mode==='move'){
        m.points=drag.orig.points.map(p=>({x:p.x+dx,y:p.y+dy}));
      }else if(drag.mode==='handle'){
        if(m.kind==='arrow'){
          const fixed=drag.handle==='start'?drag.orig.points.at(-1):drag.orig.points[0];
          const nextPt=constrainPoint('arrow',fixed,pt,event.shiftKey);
          m.points=drag.handle==='start'?[nextPt,{...fixed}]:[{...fixed},nextPt];
        }else if(m.kind==='text'){
          const origW=Math.max(20,drag.origRect.w);
          const scale=Math.max(0.35,Math.min(5,(pt.x-drag.origRect.x)/origW));
          m.size=Math.max(1*(base?.scale||1),Math.min(32*(base?.scale||1),drag.orig.size*scale));
          if(base)width.value=String(Math.max(1,Math.min(24,Math.round(m.size/(base.scale||1)))));
        }else{
          const r=drag.origRect;
          let x1=r.x,y1=r.y,x2=r.x+r.w,y2=r.y+r.h;
          if(drag.handle.includes('w'))x1=pt.x;
          if(drag.handle.includes('e'))x2=pt.x;
          if(drag.handle.includes('n'))y1=pt.y;
          if(drag.handle.includes('s'))y2=pt.y;
          if(m.kind==='image'&&!event.shiftKey&&m.aspect){
            const aw=Math.max(16,Math.abs(x2-x1)),ah=Math.max(16,aw/m.aspect);
            if(drag.handle.includes('n'))y1=y2-ah;else y2=y1+ah;
          }
          m.points=[{x:Math.min(x1,x2),y:Math.min(y1,y2)},{x:Math.max(x1,x2),y:Math.max(y1,y2)}];
        }
      }
    }

    function moveDraft(event){
      const raw=shotPoint(canvas,event);
      const point=constrainPoint(draft.kind,draft.points[0],raw,event.shiftKey);
      if(draft.kind==='pen'||draft.kind==='highlight'){
        if(draft.kind==='highlight'&&event.shiftKey){
          draft.points[1]=point;
          draft.points.length=2;
        }else{
          const prev=draft.points.at(-1);
          if(Math.hypot(point.x-prev.x,point.y-prev.y)>=Math.max(2,draft.size*0.35))draft.points.push(point);
        }
      }else{
        draft.points[1]=point;
      }
    }

    canvas.addEventListener('pointermove',event=>{
      if(drag?.id===event.pointerId){
        applyDrag(event);
        if(!raf)raf=requestAnimationFrame(()=>redraw(true));
        return;
      }
      if(draft?.id===event.pointerId){
        moveDraft(event);
        if(!raf)raf=requestAnimationFrame(()=>redraw(false));
        return;
      }
      // Lightweight hover cursor feedback only — zero canvas redraws!
      if(!base||!marks.length)return;
      const pt=shotPoint(canvas,event);
      const ctx=canvas.getContext('2d');
      const sel=getMark(selectedUid);
      if(sel){
        const h=hitHandle(ctx,sel,pt);
        if(h){canvas.style.cursor=h.cursor;return;}
        if((tool==='view'||sel.kind!=='pen'&&sel.kind!=='highlight')&&hitMark(ctx,sel,pt)){
          canvas.style.cursor='move';return;
        }
      }
      if(tool==='view'){
        canvas.style.cursor=findTopMark(ctx,pt)?'move':'default';
      }else{
        canvas.style.cursor=tool==='text'?'text':'crosshair';
      }
    });

    canvas.addEventListener('pointerup',event=>{
      if(drag?.id===event.pointerId){
        applyDrag(event);
        if(drag.moved){
          undoStack.push({marks:drag.before,selectedUid:drag.uid});
          if(undoStack.length>60)undoStack.shift();
          redoStack.length=0;
          invalidateCache();
        }
        drag=null;
        syncSelectionToInputs();
        redraw(true);changed();
        return;
      }
      if(draft?.id===event.pointerId){
        moveDraft(event);
        const [a,b]=draft.points;
        const valid=['pen','highlight'].includes(draft.kind)||(b&&(draft.kind==='arrow'?a.x!==b.x||a.y!==b.y:a.x!==b.x&&a.y!==b.y));
        if(valid){
          pushHistory();
          invalidateCache();
          const committed={...draft};delete committed.id;
          marks.push(committed);
          // Immediately select newly placed shapes/redactions so user can drag or resize them right away!
          if(committed.kind!=='pen'&&committed.kind!=='highlight')selectedUid=committed.uid;
        }
        draft=null;
        syncSelectionToInputs();
        redraw(true);changed();
      }
    });

    for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{
      if(drag?.id===event.pointerId||draft?.id===event.pointerId)undo();
    });

    return {
      setBase,
      undo,
      redo,
      deleteSelected,
      addImage,
      flushForExport(){closeInline(true);redraw(false);},
      view:()=>select('view'),
      get busy(){return !!draft||!!drag||!!inlineEdit;},
      get marked(){return marks.length>0;},
      get hasSelection(){return !!getMark(selectedUid);},
      get canRedo(){return redoStack.length>0;},
    };
  }
