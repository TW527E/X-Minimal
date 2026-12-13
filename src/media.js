  // Media resolution adapted from Twitter/X Media Downloader (MIT).
  // Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc.
  function createMediaResolver() {
    const QUERY_ID = '2ICDjqPd81tulZcYrtpTuQ';
    const BEARER = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
    const FEATURES = {
      articles_preview_enabled: true,
      c9s_tweet_anatomy_moderator_badge_enabled: true,
      communities_web_enable_tweet_community_results_fetch: false,
      creator_subscriptions_quote_tweet_preview_enabled: false,
      creator_subscriptions_tweet_preview_api_enabled: false,
      freedom_of_speech_not_reach_fetch_enabled: true,
      graphql_is_translatable_rweb_tweet_is_translatable_enabled: true,
      longform_notetweets_consumption_enabled: false,
      longform_notetweets_inline_media_enabled: true,
      longform_notetweets_rich_text_read_enabled: false,
      premium_content_api_read_enabled: false,
      profile_label_improvements_pcf_label_in_post_enabled: true,
      responsive_web_edit_tweet_api_enabled: false,
      responsive_web_enhance_cards_enabled: false,
      responsive_web_graphql_exclude_directive_enabled: false,
      responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
      responsive_web_graphql_timeline_navigation_enabled: false,
      responsive_web_grok_analysis_button_from_backend: false,
      responsive_web_grok_analyze_button_fetch_trends_enabled: false,
      responsive_web_grok_analyze_post_followups_enabled: false,
      responsive_web_grok_image_annotation_enabled: false,
      responsive_web_grok_share_attachment_enabled: false,
      responsive_web_grok_show_grok_translated_post: false,
      responsive_web_jetfuel_frame: false,
      responsive_web_media_download_video_enabled: false,
      responsive_web_twitter_article_tweet_consumption_enabled: true,
      rweb_tipjar_consumption_enabled: true,
      rweb_video_screen_enabled: false,
      standardized_nudges_misinfo: true,
      tweet_awards_web_tipping_enabled: false,
      tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled: true,
      tweetypie_unmention_optimization_enabled: false,
      verified_phone_label_enabled: false,
      view_counts_everywhere_api_enabled: true
    };

    function mediaURL(value, host) {
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password &&
          (!url.port || url.port === '443') ? url : null;
      } catch { return null; }
    }

    function photo(media, index) {
      const url = mediaURL(media.media_url_https, 'pbs.twimg.com');
      if (!url || !url.pathname.startsWith('/media/')) throw new Error('圖片網址無效。');
      url.pathname = url.pathname.replace(/:(?:thumb|small|medium|large|orig)$/, '');
      const suffix = url.pathname.match(/\.([a-z]+)$/i);
      const extension = (url.searchParams.get('format') || suffix?.[1] || 'jpg').toLowerCase();
      if (!['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(extension)) throw new Error('圖片格式不支援。');
      if (suffix) url.pathname = url.pathname.slice(0, -suffix[0].length);
      url.search = new URLSearchParams({format: extension, name: 'orig'}).toString();
      url.hash = '';
      return {url: url.href, extension, index};
    }

    function video(media, index) {
      const variants = Array.isArray(media.video_info?.variants) ? media.video_info.variants : [];
      const playable = variants.filter(variant => variant.content_type === 'video/mp4' && mediaURL(variant.url, 'video.twimg.com'));
      playable.sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      if (!playable.length) throw new Error('找不到可下載的 MP4 影片。');
      const mapped = playable.map(variant => ({url: mediaURL(variant.url, 'video.twimg.com').href, bitrate: Number(variant.bitrate) || 0}));
      return {url: mapped[0].url, extension: 'mp4', index, variants: mapped};
    }

    function mediaItems(media) {
      if (!Array.isArray(media) || !media.length) throw new Error('這則貼文沒有可下載的圖片或影片。');
      return media.map((item, index) => {
        if (item?.type === 'photo') return photo(item, index + 1);
        if (item?.type === 'video' || item?.type === 'animated_gif') return video(item, index + 1);
        throw new Error('這則貼文包含目前不支援下載的媒體。');
      });
    }
    // Errors that mean the request shape is stale rather than the post being unavailable.
    const stale = message => Object.assign(new Error(message), {stale: true});
    let api = {queryId: QUERY_ID, features: FEATURES}, discovery = null;

    async function graphql(tweetId, cookies, current) {
      const headers = {
        authorization: `Bearer ${BEARER}`,
        'x-twitter-active-user': 'yes',
        'x-twitter-client-language': cookies.lang || 'en',
        'x-csrf-token': cookies.ct0
      };
      if (cookies.ct0.length === 32 && cookies.gt) headers['x-guest-token'] = cookies.gt;
      const url = new URL(`/i/api/graphql/${current.queryId}/TweetResultByRestId`, location.origin);
      url.searchParams.set('variables', JSON.stringify({
        tweetId, with_rux_injections: false, includePromotedContent: true, withCommunity: true,
        withQuickPromoteEligibilityTweetFields: true, withBirdwatchNotes: true, withVoice: true, withV2Timeline: true
      }));
      url.searchParams.set('features', JSON.stringify(current.features));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      let response, payload;
      try {
        response = await fetch(url.href, {headers, credentials: 'same-origin', signal: controller.signal});
        if (response.status === 429) throw new Error('X 暫時限制請求，請稍後重試。');
        if (response.status === 401 || response.status === 403) throw new Error('無法讀取這則貼文，請確認已登入且有存取權。');
        if ([400, 404, 410, 422].includes(response.status)) throw stale(`X 的媒體介面已變更（HTTP ${response.status}）。`);
        if (!response.ok) throw new Error(`讀取媒體失敗（HTTP ${response.status}）。`);
        try { payload = await response.json(); }
        catch { throw stale('X 回傳的媒體資料無效。'); }
      } catch (error) {
        if (controller.signal.aborted) throw new Error('讀取媒體逾時，請重試。');
        if (error?.name === 'TypeError') throw new Error('讀取媒體失敗，請檢查網路連線後重試。');
        throw error;
      } finally { clearTimeout(timeout); }
      const result = payload?.data?.tweetResult?.result;
      const tweet = result?.tweet || result;
      if (tweet?.__typename === 'TweetTombstone' || tweet?.__typename === 'TweetUnavailable') throw new Error('目前無法讀取這則貼文的媒體。');
      if (!tweet?.legacy) throw stale(payload?.errors?.length ? 'X 的媒體介面已變更。' : '目前無法讀取這則貼文的媒體。');
      return mediaItems(tweet.legacy.extended_entities?.media || tweet.legacy.entities?.media);
    }

    // The classic web bundle lists each GraphQL operation with its current ID and feature switches.
    function discover() {
      discovery ??= (async () => {
        const sources = new Set([...document.querySelectorAll('script[src]')].map(script => script.src));
        for (const entry of performance.getEntriesByType?.('resource') || []) sources.add(entry.name);
        const bundles = [...sources].filter(source => /^https:\/\/abs\.twimg\.com\/responsive-web\/client-web(?:-legacy)?\/main\.[\w-]+\.js$/.test(source));
        for (const source of bundles) {
          try {
            // A stalled CDN must not block the public-embed fallback below.
            const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 15000);
            let text;
            try {
              const response = await fetch(source, {credentials: 'omit', signal: abort.signal});
              if (!response.ok) continue;
              text = await response.text();
            } finally { clearTimeout(timer); }
            const match = text.match(/queryId:"([\w-]{8,64})",operationName:"TweetResultByRestId",operationType:"query",metadata:\{featureSwitches:\[([^\]]*)\]/);
            if (!match) continue;
            const switches = [...match[2].matchAll(/"(\w{1,100})"/g)].map(item => item[1]);
            return {queryId: match[1], features: Object.fromEntries(switches.map(key => [key, FEATURES[key] ?? false]))};
          } catch {}
        }
        return null;
      })();
      return discovery;
    }

    // Public embed endpoint. Works without the GraphQL query ID, but not for protected posts.
    function syndication(tweetId) {
      return new Promise((resolve, reject) => {
        if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('請更新腳本並允許 Tampermonkey 的跨站請求權限。')); return; }
        const token = ((Number(tweetId) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
        const url = `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=${encodeURIComponent(token)}&lang=en`;
        try {
          GM_xmlhttpRequest({url, method: 'GET', anonymous: true, timeout: 20000, redirect: 'error',
            onload: response => {
              try {
                if (response.status !== 200) throw new Error(`備用媒體來源無法讀取這則貼文（HTTP ${response.status}）。`);
                const tweet = JSON.parse(response.responseText);
                if (tweet?.__typename !== 'Tweet') throw new Error('備用媒體來源無法讀取這則貼文。');
                resolve(mediaItems(tweet.mediaDetails));
              } catch (error) { reject(error instanceof SyntaxError ? new Error('備用媒體來源回傳的資料無效。') : error); }
            },
            onerror: () => reject(new Error('備用媒體來源連線失敗。')),
            ontimeout: () => reject(new Error('備用媒體來源逾時。'))
          });
        } catch { reject(new Error('無法啟動備用媒體來源，請檢查 Tampermonkey 的跨站請求權限。')); }
      });
    }

    async function resolve(tweetId) {
      if (typeof tweetId !== 'string' || !/^\d{1,25}$/.test(tweetId)) throw new Error('貼文網址無效。');
      const cookies = Object.fromEntries(document.cookie.split(';').map(item => {
        const at = item.indexOf('=');
        return at < 0 ? ['', ''] : [item.slice(0, at).trim(), item.slice(at + 1).trim()];
      }));
      if (!cookies.ct0) return syndication(tweetId).catch(error => { throw new Error(`請先登入 X 再重試。（${error.message}）`); });
      let failure;
      try { return await graphql(tweetId, cookies, api); }
      catch (error) { if (!error.stale) throw error; failure = error; }
      const found = await discover();
      if (found && found.queryId !== api.queryId) {
        try { const media = await graphql(tweetId, cookies, found); api = found; return media; }
        catch (error) { if (!error.stale) throw error; }
      }
      try { return await syndication(tweetId); }
      catch (error) { throw new Error(`${failure.message}備用來源也失敗：${error.message}請更新 X 極簡後再試。`); }
    }
    return {resolve, photo};
  }

