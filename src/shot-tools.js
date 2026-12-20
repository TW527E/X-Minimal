  // Coordinates are always pixels of the final bitmap, independent of viewport zoom.
  function shotPoint(canvas,event){
    const box=canvas.getBoundingClientRect();
    return {
      x:Math.max(0,Math.min(canvas.width,(event.clientX-box.left)*canvas.width/box.width)),
      y:Math.max(0,Math.min(canvas.height,(event.clientY-box.top)*canvas.height/box.height)),
    };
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
        ctx.font=`bold ${size*5}px system-ui,sans-serif`;
        ctx.textBaseline='top';
        ctx.fillText(mark.text,a.x,a.y);
      }else if(kind==='redact'){
        ctx.fillStyle='#000';
        ctx.fillRect(x,y,w,h);
      }else if(kind==='rect'){
        ctx.strokeRect(x,y,w,h);
      }else if(kind==='mosaic'||kind==='blur'){
        if(!w||!h)return;
        // Sample only the selected rectangle. Replace its pixels (including alpha)
        // so the unfiltered source cannot show through transparent edges.
        const tile=document.createElement('canvas');
        const block=Math.max(2,size*(kind==='blur'?1.5:3));
        tile.width=Math.max(1,Math.round(w/block));
        tile.height=Math.max(1,Math.round(h/block));
        const sample=tile.getContext('2d');
        sample.imageSmoothingQuality='high';
        sample.drawImage(ctx.canvas,x,y,w,h,0,0,tile.width,tile.height);
        ctx.clearRect(x,y,w,h);
        ctx.imageSmoothingEnabled=kind==='blur';
        ctx.drawImage(tile,x,y,w,h);
        tile.width=tile.height=0;
      }else{
        ctx.beginPath();
        ctx.moveTo(a.x,a.y);
        if(kind==='arrow'){
          const angle=Math.atan2(b.y-a.y,b.x-a.x);
          ctx.lineTo(b.x,b.y);
          for(const side of [-1,1]){
            ctx.moveTo(b.x,b.y);
            ctx.lineTo(b.x-size*4*Math.cos(angle+side*.55),b.y-size*4*Math.sin(angle+side*.55));
          }
        }else{
          if(kind==='highlight'){ctx.globalAlpha=.36;ctx.lineWidth=size*4;}
          for(const point of points)ctx.lineTo(point.x,point.y);
        }
        ctx.stroke();
      }
    }finally{ctx.restore();}
  }

  function createShotTools(q,onChange,onSelect){
    const canvas=q('#preview-img'),bar=q('#shot-tools');
    const colors=q('#tool-color'),width=q('#tool-size'),text=q('#tool-text');
    const tools=['view','pen','highlight','arrow','rect','text','mosaic','blur','redact'];
    const marks=[];
    let base=null,tool='view',draft=null,raf=0;
    function select(kind){
      tool=kind;
      for(const b of bar.querySelectorAll('[data-tool]'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
      canvas.classList.toggle('drawing',tool!=='view');
      text.hidden=tool!=='text';
      width.disabled=['view','redact'].includes(tool);
      colors.disabled=width.disabled||['mosaic','blur'].includes(tool);
      if(tool==='text')text.focus();
    }
    for(const kind of tools){
      const b=document.createElement('button');
      b.type='button';b.className='mini';b.dataset.tool=kind;
      b.textContent=t(`tool${kind[0].toUpperCase()}${kind.slice(1)}`);
      b.addEventListener('click',()=>{
        if(draft)return;
        select(kind);
        if(kind!=='view')onSelect();
      });
      q('#tool-list').append(b);
    }
    select('view');
    function redraw(){
      cancelAnimationFrame(raf);raf=0;
      if(!base)return;
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(base.canvas,0,0);
      for(const mark of marks)paintShotMark(ctx,mark);
      if(draft)paintShotMark(ctx,draft);
    }
    function setBase(result){
      base=result;
      canvas.width=base?.width||0;
      canvas.height=base?.height||0;
      redraw();
    }
    function changed(){
      q('#tool-clear').disabled=!marks.length||!!draft;
      onChange(marks.length>0||!!draft);
    }
    function undo(){
      if(!draft&&!marks.length)return false;
      if(draft)draft=null;
      else marks.pop();
      redraw();changed();return true;
    }
    q('#tool-clear').addEventListener('click',()=>{
      draft=null;marks.length=0;redraw();changed();
    });
    canvas.addEventListener('pointerdown',event=>{
      if(!base||tool==='view'||draft||event.button!==0||!event.isPrimary)return;
      event.preventDefault();
      const point=shotPoint(canvas,event);
      const mark={kind:tool,size:Math.max(1,Number(width.value)*base.scale),color:colors.value,points:[point],id:event.pointerId};
      if(tool==='text'){
        if(!text.value.trim()){text.focus();return;}
        text.blur();
        marks.push({...mark,text:text.value.trim()});redraw();
      }else{
        canvas.setPointerCapture(event.pointerId);
        draft=mark;
      }
      changed();
    });
    function move(event){
      const point=shotPoint(canvas,event);
      if(['pen','highlight'].includes(draft.kind))draft.points.push(point);
      else draft.points[1]=point;
    }
    canvas.addEventListener('pointermove',event=>{
      if(draft?.id!==event.pointerId)return;
      move(event);
      if(!raf)raf=requestAnimationFrame(redraw);
    });
    canvas.addEventListener('pointerup',event=>{
      if(draft?.id!==event.pointerId)return;
      move(event);
      const [a,b]=draft.points;
      if(['pen','highlight'].includes(draft.kind)||(draft.kind==='arrow'?a.x!==b.x||a.y!==b.y:a.x!==b.x&&a.y!==b.y))marks.push(draft);
      draft=null;redraw();changed();
    });
    for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>{
      if(draft?.id===event.pointerId)undo();
    });
    return {setBase,undo,view:()=>select('view'),get busy(){return !!draft;},get marked(){return marks.length>0;}};
  }
