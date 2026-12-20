  const POST_TEXT='[data-testid="tweetText"],[data-slot="tweet-text"],[data-slot="xds-tweet-text"],[id^="_r_"][id$="-text"]';
  const POST_NAME='[data-testid="User-Name"],[data-slot="user-name"],[data-slot="xds-user-name"],[id^="_r_"][id$="-author"]';
  const QUOTE_FRAME='[data-slot="embedded-tweet-frame"],[data-slot="xds-embedded-tweet-frame"],[data-testid="quoteTweet"]';
  const QUOTE=`${QUOTE_FRAME},div[role="link"]:has([data-testid="User-Name"] time[datetime]),article[data-testid="tweet"]`;
  const POST_PATH=/^\/(?:[a-z0-9_]+|i\/web)\/status\/(\d+)$/i;
  let keywordSource,keywordRules=[],keywordErrors=[],keywordCache=new WeakMap();
  function compileKeywords(source){
    if(source===keywordSource)return;
    keywordSource=source;keywordRules=[];keywordErrors=[];keywordCache=new WeakMap();
    source.split('\n').forEach((line,i)=>{
      const label=line.trim();if(!label)return;
      const pattern=label.match(/^\/(.*)\/([^/]*)$/);
      try{
        keywordRules.push(pattern?{label,regex:new RegExp(pattern[1],pattern[2])}:{label,word:label.toLowerCase()});
      }catch{keywordErrors.push(i+1);}
    });
  }
  let renderedQuotes;
  function syncFilterUI(){
    const error=$('#keyword-error');
    error.textContent=keywordErrors.length?`第 ${keywordErrors.join('、')} 行的正規表示式無效，已略過。`:'';
    $('[data-key="mutedKeywords"]').setAttribute('aria-invalid',String(!!keywordErrors.length));
    if(renderedQuotes===settings.mutedQuotes)return;
    renderedQuotes=settings.mutedQuotes;
    const list=$('#muted-quotes'),fragment=document.createDocumentFragment();
    for(const {id,author} of [...renderedQuotes].reverse()){
      const row=document.createElement('div'),link=document.createElement('a'),remove=document.createElement('button');
      row.className='url-row';link.href=`/${author||'i'}/status/${id}`;
      link.target='_blank';link.rel='noopener noreferrer';link.textContent=author?`@${author} · ${id}`:id;
      remove.type='button';remove.className='action';remove.textContent='移除';
      remove.setAttribute('aria-label',`移除貼文 ${id} 的引用過濾`);
      remove.addEventListener('click',event=>{
        if(event.isTrusted)commit({...settings,mutedQuotes:settings.mutedQuotes.filter(post=>post.id!==id)});
      });
      row.append(link,remove);fragment.append(row);
    }
    list.replaceChildren(fragment);
  }

  function postPath(article){
    for(const time of article.querySelectorAll('time[datetime]')){
      const link=time.closest('a[href*="/status/"]');
      if(!link||!ownsPostContent(article,link))continue;
      const path=xPath(link);
      if(POST_PATH.test(path))return path;
    }
    const path=article.closest('[data-href*="/status/"]')?.dataset.href;
    return POST_PATH.test(path)?path:'';
  }
  function mutedQuote(quote){
    const link=quote.matches('a[href]')?quote:quote.querySelector(`a[href*="/status/"]:not(:is(${POST_TEXT}) *)`);
    const path=quote.dataset.href||(link&&xPath(link))||quote.querySelector('[data-href*="/status/"]')?.dataset.href;
    const id=path?.match(POST_PATH)?.[1]||quote.dataset.tweetId;
    if(id)return settings.mutedQuotes.some(post=>post.id===id);
    // Legacy quote frames expose only the original handle and timestamp.
    const name=quote.querySelector(POST_NAME),time=name?.querySelector('time')?.dateTime;
    const author=name?.querySelector('[tabindex="-1"]')?.textContent.match(/^@(\w+)$/)?.[1]||name?.textContent.match(/@(\w+)(?=·|$)/)?.[1];
    return author&&time&&settings.mutedQuotes.some(post=>post.time===time&&post.author.toLowerCase()===author.toLowerCase());
  }
  function keywordMatch(article,path){
    const cached=keywordCache.get(article);
    if(path&&cached?.path===path&&cached.revealed)return cached;
    const parts=[];
    for(const node of article.querySelectorAll(`${POST_TEXT},${POST_NAME}`)){
      if(node.matches(POST_TEXT)){parts.push(node.textContent);continue;}
      const time=node.querySelector('time')?.textContent;
      let name=node.textContent;
      if(time&&name.endsWith(time))name=name.slice(0,-time.length).replace(/\s*·\s*$/,'');
      parts.push(...name.split(/(?=@\w+$)/));
    }
    const text=parts.join('\n');
    if(cached?.path===path&&cached.text.length===text.length&&cached.text===text)return cached;
    const lower=parts.map(part=>part.toLowerCase());
    const rule=keywordRules.find(({regex,word})=>{
      if(!regex)return lower.some(part=>part.includes(word));
      return parts.some(part=>{regex.lastIndex=0;return regex.test(part);});
    });
    const result={path,text,label:rule?.label};
    keywordCache.set(article,result);
    return result;
  }
  function showKeywordRow(row,article,match){
    let button=row.querySelector(':scope > [data-xm-reveal]');
    if(!match?.label||match.revealed){
      if(button)button.remove();
      unmark(row,'collapsed');return;
    }
    if(!button){
      button=document.createElement('button');button.type='button';mark(button,'reveal');
      row.append(button);
    }
    const label=typeof t==='function'?t('revealHidden',{rule:match.label}):`已隱藏一則貼文（符合「${match.label}」）`;
    if(button.textContent!==label){
      button.textContent=label;button.setAttribute('aria-label',`${label}，點擊展開`);
    }
    button.onclick=event=>{
      event.stopPropagation();event.preventDefault();
      match.revealed=true;button.remove();unmark(row,'collapsed');article.focus({preventScroll:true});
    };
    mark(row,'collapsed');
  }

  const REPOST_ICON='[data-icon*="retweet"],[data-icon*="repost"],use[href*="icon-retweet"],use[href*="icon-repost"],path[d^="M4.75 3.79"],path[d^="M4.5 3.88"]';
  function isRepost(article){
    const context=article.querySelector('[data-testid="socialContext"],[data-slot="social-context"],[data-slot="xds-social-context"]');
    if(!context)return false;
    const icon=article.querySelector(REPOST_ICON);
    return icon&&(context.contains(icon)||!!(icon.compareDocumentPosition(context)&Node.DOCUMENT_POSITION_FOLLOWING));
  }
  const REPLY_PREFIX=/^(?:replying to|回覆|回復|回复|正在回复)\s*@|^@[\w]+(?:さん)?への返信/i;
  function isReply(article){
    if(article.querySelector('[data-testid="replyingTo"],[data-slot="replying-to"],[data-slot="xds-replying-to"]'))return true;
    // The connector above the avatar distinguishes a reply in a thread from its parent.
    const line=article.querySelector(':scope > div > div > div:first-child > div:first-child > div:first-child > div:first-child:empty');
    if(line&&getComputedStyle(line).width==='2px')return true;
    for(const node of article.querySelectorAll('div[dir]')){
      const text=node.textContent.trim();
      if(!text||text.length>80||!REPLY_PREFIX.test(text))continue;
      if(!node.closest(POST_TEXT)&&node.querySelector('a[href^="/"]'))return true;
    }
    return false;
  }
  const PAID=/^(?:paid partnership|付費合作(?:夥伴)?|付费合作(?:伙伴)?|有料パートナーシップ|タイアップ投稿)$/i;
  const AI=/^(?:AI[- ]generated(?: (?:content|media))?|(?:由\s*)?AI\s*生成(?:的?(?:內容|内容|媒體|媒体))?|AI\s*生成(?:コンテンツ)?|AI\s*によって生成(?:されました)?)$/i;
  function filteredLabel(article,quote){
    const paid=settings.hidePaidPartnerships&&article.querySelector('[data-testid^="paidPartnership" i],[data-slot="paid-partnership"],[data-slot="xds-paid-partnership"]');
    const ai=settings.hideAIGenerated&&article.querySelector('[data-testid^="aiGenerated" i],[data-slot="ai-generated"],[data-slot="xds-ai-generated"]');
    if(paid&&!quote?.contains(paid)||ai&&!quote?.contains(ai))return true;
    for(const label of article.querySelectorAll('span,div[dir],[data-slot*="badge"]')){
      if(label.childElementCount&&!label.hasAttribute('data-slot'))continue;
      const text=label.textContent.trim();
      if(!text||text.length>40)continue;
      if(!(settings.hidePaidPartnerships&&PAID.test(text)||settings.hideAIGenerated&&AI.test(text)))continue;
      if(!quote?.contains(label)&&!label.closest(`${POST_TEXT},${POST_NAME},[data-testid="card.wrapper"]`))return true;
    }
    return false;
  }
  const MODULE_HEADING=':is(h2,h3,[role="heading"],[data-testid="inlinePrompt"]):not(article *)';
  function isTimelineModule(row,article){
    if(row.querySelector(MODULE_HEADING))return true;
    if(article||row.querySelector('[role="progressbar"]'))return false;
    // A headed recommendation can span several non-post cells.
    for(let prev=row.previousElementSibling;prev?.matches(CELL)&&!prev.querySelector('article');prev=prev.previousElementSibling){
      if(prev.querySelector(MODULE_HEADING))return true;
    }
    return false;
  }

  let hasHeadlines=false,hasCountLinks=false;
  const filterCache=new WeakMap();
  const CARD_LINK='[data-testid="card.layoutLarge.media"] > a[rel][aria-label],[data-slot="xds-link-card"] a[rel][aria-label]';
  function updateHeadlines(row,enabled){
    const query=enabled||hasHeadlines?`${CARD_LINK},[data-xm-headline]`:'';
    if(!query)return;
    for(const link of row.querySelectorAll(query)){
      const title=enabled&&link.matches(CARD_LINK)&&link.getAttribute('aria-label').trim().match(/^\S+\.\S+\s+(.+)$/s)?.[1];
      if(title){mark(link,'headline',title);hasHeadlines=true;}else unmark(link,'headline');
      for(const overlay of link.children){
        if(title&&overlay.textContent.trim()===title&&!overlay.querySelector('img,video'))mark(overlay,'overlay-title');
        else unmark(overlay,'overlay-title');
      }
    }
  }
  const COUNT_LABEL=/^\d[\d.,\s]*[KMB萬万億亿]?\s*(quotes?|quote posts?|引用(?:貼文|帖子|ポスト)?|reposts?|retweets?|轉發|转发|转帖|リポスト|リツイート)$/i;
  const QUOTE_COUNT='[data-testid="quoteCount"],[data-slot="xds-quote-count"],[data-engagement-action="quote"]';
  const REPOST_COUNT='[data-testid="retweetCount"],[data-testid="repostCount"],[data-slot="xds-repost-count"]';
  const COUNT_NODES=`span,div[dir],div:has(>span + span),${QUOTE_COUNT},${REPOST_COUNT}`;
  function countRoute(node){
    const text=node.textContent.trim();
    if(!/^\d/.test(text)||node.closest(`a,button,[role="button"],[role="link"],${POST_TEXT},${POST_NAME},${QUOTE_FRAME},[data-testid="card.wrapper"]`))return '';
    const label=text.match(COUNT_LABEL)?.[1];
    if(label)return /^(?:quote|引用)/i.test(label)?'quotes':'retweets';
    if(node.matches(QUOTE_COUNT))return 'quotes';
    if(node.matches(REPOST_COUNT))return 'retweets';
    return '';
  }
  function hasQuotes(article,path){
    if([...article.querySelectorAll('a[href$="/quotes"]')].some(link=>xPath(link)===path+'/quotes'))return true;
    for(const node of article.querySelectorAll(COUNT_NODES)){
      if((node.matches(QUOTE_COUNT)||countRoute(node)==='quotes')&&/[1-9]/.test(node.textContent))return true;
    }
    return false;
  }
  function updateCountLinks(row,article,path){
    const stale=new Set(row.querySelectorAll('[data-xm-count-link]'));
    if(path)for(const node of article.querySelectorAll(COUNT_NODES)){
      const route=countRoute(node);
      if(!route||[...node.children].some(child=>countRoute(child)))continue;
      let link=node.nextElementSibling;
      if(!link?.hasAttribute('data-xm-count-link')){
        link=document.createElement('a');mark(link,'count-link');node.after(link);hasCountLinks=true;
      }
      const href=`${path}/${route}`;
      if(link.getAttribute('href')!==href)link.setAttribute('href',href);
      if(link.textContent!==node.textContent)link.textContent=node.textContent;
      mark(node,'plain-count');stale.delete(link);
    }
    for(const link of stale){unmark(link.previousElementSibling,'plain-count');link.remove();}
  }

  let filtering=false;
  function filterTimeline(primary,cells){
    const feed=location.pathname==='/'||/^\/(?:home|i\/lists\/\d+)\/?$/.test(location.pathname);
    const focus=location.pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1];
    const types=settings.enabled&&feed&&(settings.hideReposts||settings.hideReplies||settings.hideQuotes||settings.hideTimelineModules||settings.hidePaidPartnerships||settings.hideAIGenerated);
    const keywords=settings.enabled&&keywordRules.length,muted=settings.enabled&&settings.muteQuotes&&settings.mutedQuotes.length;
    const headlines=settings.enabled&&settings.linkHeadlines,counts=settings.enabled&&settings.linkPostCounts&&focus;
    const active=!!(types||keywords||muted||headlines||counts);
    if(!active&&!filtering)return;
    if(!cells){
      filtering=active;
      cells=primary.querySelectorAll(`${CELL},li[data-index]:not(:has(${CELL}),${CELL} *,article *),article:not(${CELL} *,li[data-index] *,article *)`);
    }
    const configKey=`${types?1:0}${settings.hideQuotes?1:0}${settings.hideReposts?1:0}${settings.hideReplies?1:0}${settings.hidePaidPartnerships?1:0}${settings.hideAIGenerated?1:0}|${muted?settings.mutedQuotes.length:0}|${focus||''}`;
    const changes=[];
    for(const row of cells){
      const article=row.matches('article')?row:row.querySelector('article');
      const needPath=article&&(keywords||muted||counts||types);
      const path=needPath?postPath(article):'';
      const focused=focus&&(!path||path.endsWith('/'+focus));
      let hidden=false;
      if(types&&settings.hideTimelineModules&&isTimelineModule(row,article)){
        hidden=true;
      }else if(article&&(muted||types)){
        const textLen=article.textContent.length;
        const cached=path?filterCache.get(article):null;
        if(cached&&cached.path===path&&cached.config===configKey&&cached.textLen===textLen&&cached.mutedQuotes===settings.mutedQuotes){
          hidden=cached.hidden;
        }else{
          const quote=(muted||types&&(settings.hideQuotes||settings.hidePaidPartnerships||settings.hideAIGenerated))?article.querySelector(QUOTE):null;
          hidden=!!(muted&&!focused&&quote&&mutedQuote(quote)||types&&(
            settings.hideQuotes&&quote||settings.hideReposts&&isRepost(article)||settings.hideReplies&&isReply(article)||
            (settings.hidePaidPartnerships||settings.hideAIGenerated)&&filteredLabel(article,quote)
          ));
          if(path)filterCache.set(article,{path,config:configKey,textLen,mutedQuotes:settings.mutedQuotes,hidden});
        }
      }
      const match=keywords&&article&&!focused&&!hidden?keywordMatch(article,path):null;
      changes.push({row,article,hidden,match,countPath:counts&&focused&&path});
    }
    for(const {row,article,hidden,match,countPath} of changes){
      if(hidden)mark(row,'filtered');else unmark(row,'filtered');
      if(match||row.hasAttribute('data-xm-collapsed'))showKeywordRow(row,article,match);
      if(headlines||hasHeadlines)updateHeadlines(row,headlines);
      if(countPath||hasCountLinks&&row.querySelector('[data-xm-count-link]'))updateCountLinks(row,article,countPath);
    }
    if(!headlines&&!cells)hasHeadlines=false;
    if(!counts&&!cells)hasCountLinks=false;
  }
