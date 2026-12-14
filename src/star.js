  // A one-time reminder for new installs to star the project on GitHub. It is only a link: the
  // script never reads from or sends anything to GitHub. Closing it, or following it, hides it until the settings switch turns it back on.
  const STAR_URL='https://github.com/TW527E/X-Minimal';
  const X_FLOATING='[data-testid="chat-drawer-main"],[data-testid="GrokDrawerHeader"]';
  function createStarPrompt(getEnabled){
    let state='done',host=null,view=null,placed='',ready=false;
    try{state=GM_getValue(STAR_KEY,'done');}catch{}
    function remove(){host?.remove();host=null;view=null;placed='';magneticCursor?.update();}
    function dismiss(){
      state='done';remove();
      try{GM_setValue(STAR_KEY,'done');}catch{}
    }
    function build(){
      host=document.createElement('div');host.id='xm-star';
      view=host.attachShadow({mode:'closed'});
      view.innerHTML=`<style>
        :host{all:initial;position:fixed;z-index:2147483000;right:35px;bottom:12px;font:14px/1.4 TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:var(--xm-text,#0f1419)}
        @media (max-width:500px){:host{display:none}}
        .dot{position:relative;display:grid;place-items:center;width:55px;height:55px;padding:0;border:1px solid var(--xm-line,#cfd9de);border-radius:16px;background:rgb(var(--xm-rgb,255 255 255) / .85);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);box-shadow:rgb(101 119 134 / .2) 0 0 15px,rgb(101 119 134 / .15) 0 0 3px 1px;color:inherit;cursor:pointer;animation:xm-star-in .4s ease-out}
        .dot:hover{background:var(--xm-hover,#f1f3f4)}.dot:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}
        .dot svg{width:26px;height:26px}
        .close{position:absolute;top:-7px;right:-7px;display:grid;place-items:center;width:20px;height:20px;padding:0;border:1px solid var(--xm-line,#cfd9de);border-radius:50%;background:rgb(var(--xm-rgb,255 255 255));color:var(--xm-muted,#536471);font:600 13px/1 system-ui,sans-serif;cursor:pointer;opacity:0;transition:opacity .15s}
        :host(:hover) .close,.close:focus-visible,:host([data-open]) .close{opacity:1}
        @media (hover:none){.close{opacity:1}}
        .card{position:absolute;right:0;bottom:67px;width:280px;box-sizing:border-box;padding:16px;border:1px solid var(--xm-line,#cfd9de);border-radius:16px;background:rgb(var(--xm-rgb,255 255 255));box-shadow:rgb(101 119 134 / .2) 0 0 15px,rgb(101 119 134 / .15) 0 0 3px 1px}
        .card[hidden]{display:none}
        h2{margin:0 0 6px;font-size:17px;line-height:22px;font-weight:800}
        p{margin:0 0 14px;color:var(--xm-text,#0f1419)}
        small{display:block;margin-top:12px;color:var(--xm-muted,#536471);font-size:12px;line-height:16px}
        .row{display:flex;gap:8px}
        .row a,.row button{flex:1;display:grid;place-items:center;min-height:36px;padding:0 12px;border-radius:999px;font-family:inherit;font-size:14px;font-weight:700;line-height:1;text-decoration:none;cursor:pointer}
        .row a{background:var(--xm-text,#0f1419);color:rgb(var(--xm-rgb,255 255 255));border:0}
        .row button{background:transparent;color:inherit;border:1px solid var(--xm-line,#cfd9de)}
        .row button:hover{background:var(--xm-hover,#f1f3f4)}
        @keyframes xm-star-in{from{opacity:0;transform:translateY(8px) scale(.9)}}
        @media (prefers-reduced-motion:reduce){.dot{animation:none}.close{transition:none}}
      </style>
      <div class="card" id="card" role="dialog" aria-labelledby="title" hidden>
        <h2 id="title">${t('starTitle')}</h2>
        <p>${t('starBody')}</p>
        <div class="row"><a href="${STAR_URL}" target="_blank" rel="noopener noreferrer" data-lg-cursor="highlight" data-lg-cursor-radius="999">${t('starGo')}</a><button type="button" data-dismiss data-lg-cursor="highlight" data-lg-cursor-radius="999">${t('starDismiss')}</button></div>
        <small>${t('starNote')}</small>
      </div>
      <button type="button" class="dot" data-lg-cursor="lift" data-lg-cursor-radius="16" aria-label="${t('starTitle')}" aria-expanded="false" aria-controls="card" title="${t('starTitle')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ffc107" stroke="#e0a800" stroke-width="1" stroke-linejoin="round" d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/></svg></button>
      <button type="button" class="close" data-dismiss data-lg-cursor="highlight" data-lg-cursor-radius="999" aria-label="${t('starDismiss')}" title="${t('starDismiss')}">×</button>`;
      const dot=view.querySelector('.dot'),card=view.querySelector('.card');
      const toggle=open=>{card.hidden=!open;dot.setAttribute('aria-expanded',String(open));host.toggleAttribute('data-open',open);};
      dot.addEventListener('click',()=>toggle(card.hidden));
      for(const button of view.querySelectorAll('[data-dismiss]'))button.addEventListener('click',dismiss);
      // Let the link open its tab before the prompt goes away.
      view.querySelector('a').addEventListener('click',()=>setTimeout(dismiss,0));
      view.addEventListener('keydown',event=>{if(event.key==='Escape'&&!card.hidden){toggle(false);dot.focus();}});
      document.body.append(host);
      magneticCursor?.update();
    }
    // Sit beside X's own floating Grok and chat buttons, in the same row.
    function place(){
      const info=editorInsets();
      const rightOffset=info.rightInset||(info.open&&!info.collapsed&&!info.push&&info.side==='right'?Math.min(ui.width,innerWidth):0);
      let right=35+rightOffset,bottom=12;
      const native=[...document.querySelectorAll(X_FLOATING)].map(element=>element.getBoundingClientRect()).filter(rect=>rect.width&&rect.height);
      if(native.length){
        const left=Math.min(...native.map(rect=>rect.left));
        right=Math.max(rightOffset+16,Math.round(document.documentElement.clientWidth-left+12));bottom=Math.max(0,Math.round(document.documentElement.clientHeight-Math.max(...native.map(rect=>rect.bottom))));
      }
      const next=`${right} ${bottom}`;
      if(next===placed)return;
      placed=next;host.style.right=`${right}px`;host.style.bottom=`${bottom}px`;
    }
    function update(){
      if(!ready||state!=='pending'||!getEnabled()||!document.body){if(host)remove();return;}
      if(!host)build();
      place();
    }
    try{GM_addValueChangeListener(STAR_KEY,(_key,_old,value)=>{state=value;update();});}catch{}
    addEventListener('resize',()=>{if(host)place();});
    // Let X draw its first screen before the prompt appears.
    function start(){setTimeout(()=>{ready=true;update();},1500);}
    // The settings switch turns it back on after it was dismissed, or off again.
    function setVisible(on){
      state=on?'pending':'done';
      try{GM_setValue(STAR_KEY,state);}catch{}
      update();
    }
    function relocalize(){
      if(!view)return;
      const h=view.querySelector('#title'),p=view.querySelector('.card p'),a=view.querySelector('.card a'),b=view.querySelector('.card button'),sm=view.querySelector('.card small'),dot=view.querySelector('.dot'),cls=view.querySelector('.close');
      if(h)h.textContent=t('starTitle');if(p)p.textContent=t('starBody');if(a)a.textContent=t('starGo');if(b)b.textContent=t('starDismiss');if(sm)sm.textContent=t('starNote');
      if(dot){dot.setAttribute('aria-label',t('starTitle'));dot.title=t('starTitle');}
      if(cls){cls.setAttribute('aria-label',t('starDismiss'));cls.title=t('starDismiss');}
    }
    return {start,update,setVisible,relocalize,visible:()=>state==='pending',root:()=>view};
  }
