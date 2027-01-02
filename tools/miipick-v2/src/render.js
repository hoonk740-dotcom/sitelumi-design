/**
 * 미픽 v2 · 공용 렌더러 (방문자 화면 = 편집 화면의 바탕)
 * ------------------------------------------------------------
 * MP.render(rootEl, card, opts) → { update(card), destroy(), vcard() }
 *   opts.mode      'view' | 'edit'
 *   opts.pageUrl   명함 주소 (공유·QR·복사용, 기본 location.href)
 *   opts.fetchPost (postId) → Promise<string 본문>   사진 글 읽기 (기본: 같은 도메인 피드)
 *   opts.loadQr    () → Promise<qrcode 함수>          QR 라이브러리 지연 로드
 *   opts.onEdit    () → void                          [내 명함 고치기] 눌렀을 때
 *   opts.now       Date                               (테스트용)
 *
 * 안전 원칙: 사용자 글자는 전부 textContent 로만 출력, 링크는 MP.safeUrl 통과한 것만.
 */
(function (root) {
  'use strict';
  var MP = root.MP;
  if (!MP || !MP.normalize) throw new Error('schema.js 를 먼저 불러오세요');

  /* ───────── 아이콘 (단순 선 아이콘, 자체 제작) ───────── */
  var IC = {
    tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    sms: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    kakao: 'M12 4c4.97 0 9 3.13 9 7s-4.03 7-9 7c-.6 0-1.18-.04-1.74-.13L6 20l.9-3.4C4.5 15.3 3 13.3 3 11c0-3.87 4.03-7 9-7z',
    link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1.5 1.5M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1.5-1.5',
    map: 'M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
    email: 'M3 6h18v12H3zM3 7l9 6 9-6',
    save: 'M15 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M8.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M19 8v6M22 11h-6',
    share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13',
    pay: 'M3 6h18v12H3zM3 10h18M7 15h3',
    qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    home: 'M3 11l9-7 9 7M5 10v10h14V10M12 14v4M10 16h4',
    web: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M3 12h18M12 3c2.5 2.7 2.5 15.3 0 18M12 3c-2.5 2.7-2.5 15.3 0 18',
    fax: 'M7 9V3h10v6M6 18H4v-8h16v8h-2M7 14h10v7H7z',
    addr: 'M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
    mobile: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5M12 8h.01',
    chev: 'M9 6l6 6-6 6',
    x: 'M6 6l12 12M18 6L6 18',
    prev: 'M15 6l-6 6 6 6',
    play: 'M8 5l11 7-11 7z',
    edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    install: 'M12 3v11M8 10l4 4 4-4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
    doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
    send: 'M4 12l16-8-6 16-2-7z',
    lock: 'M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
    teen: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M6 21a6 6 0 0 1 12 0',
    child: 'M12 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8.5 20a3.5 3.5 0 0 1 7 0M9.5 8.6C10 7 11 6 12 6s2 1 2.5 2.6',
    insta: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17.5 6.5h.01',
    youtube: 'M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM10 9l5 3-5 3z',
    blog: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3',
    facebook: 'M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8',
    tiktok: 'M14 3v11a4 4 0 1 1-4-4M14 3c.5 2.5 2.5 4.5 5 5',
    x_: 'M4 4l16 16M20 4L4 20',
    telegram: 'M21 4L3 11l6 2 2 6 3-4 5 4z',
    naver: 'M5 4h4l6 9V4h4v16h-4l-6-9v9H5z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2'
  };
  var SVGNS = 'http://www.w3.org/2000/svg';
  function icon(name, cls) {
    var s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', IC[name] || IC.link);
    if (name === 'play') { p.setAttribute('fill', 'currentColor'); p.setAttribute('stroke', 'none'); }
    s.appendChild(p);
    return s;
  }

  /* ───────── DOM 도우미 (글자는 항상 textContent) ───────── */
  function h(tag, props, kids) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') Object.keys(v).forEach(function (s) { el.style.setProperty(s, v[s]); });
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'href') { if (v) el.setAttribute('href', v); }
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  /* 본문 속 http(s) 주소만 안전하게 링크로 */
  function richText(text) {
    var frag = document.createDocumentFragment();
    var re = /(https?:\/\/[^\s<>"']+)/g, last = 0, m;
    while ((m = re.exec(text))) {
      var url = m[1].replace(/[.,)\]]+$/, '');
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var safe = MP.safeUrl(url);
      if (safe) frag.appendChild(h('a', { href: safe, target: '_blank', rel: 'noopener', text: url }));
      else frag.appendChild(document.createTextNode(url));
      last = m.index + url.length;
      re.lastIndex = last;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  /* ───────── 색 계산 (color-mix 미지원 브라우저도 동일하게) ───────── */
  function hex2rgb(x) { return [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]; }
  function rgb2hex(c) { return '#' + c.map(function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2); }).join(''); }
  function mix(a, b, t) { var x = hex2rgb(a), y = hex2rgb(b); return rgb2hex([0, 1, 2].map(function (i) { return x[i] * (1 - t) + y[i] * t; })); }
  function lum(x) {
    return hex2rgb(x).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
      .reduce(function (s, v, i) { return s + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contrast(a, b) { var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function palette(c, dark) {
    var bg = dark ? '#0d0f13' : '#ffffff';
    var ink = contrast(c, '#ffffff') >= 3 ? '#ffffff' : '#111318';
    var deep = c;
    var i = 0;
    while (contrast(deep, dark ? '#16191f' : '#ffffff') < 4.5 && i++ < 12) deep = dark ? mix(deep, '#ffffff', 0.15) : mix(deep, '#000000', 0.12);
    return {
      '--c': c, '--c-ink': ink, '--c-deep': deep,
      '--c-soft': mix(c, bg, dark ? 0.78 : 0.88),
      '--c-wash': mix(c, '#ffffff', 0.94),
      '--c-grad': 'linear-gradient(135deg, ' + mix(c, '#ffffff', 0.18) + ' 0%, ' + c + ' 45%, ' + mix(c, '#000000', 0.35) + ' 100%)'
    };
  }

  /* ───────── 이미지: 사진 글(텍스트 저장) → Blob URL, 이전 전에는 원래 주소 ───────── */
  var MARK_B = '~~MPB~~', MARK_E = '~~MPE~~';
  function defaultFetchPost(postId) {
    return fetch('/feeds/posts/default/' + encodeURIComponent(postId) + '?alt=json', { credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error('FEED_' + r.status); return r.json(); })
      .then(function (j) { return (j.entry && j.entry.content && j.entry.content.$t) || ''; });
  }
  function parseMediaPost(html) {
    var s = String(html || ''), a = s.indexOf(MARK_B), z = s.indexOf(MARK_E), map = {};
    if (a < 0 || z < a) return map;
    s.slice(a + MARK_B.length, z).replace(/\s+/g, '').split(';').forEach(function (tok) {
      var p = tok.split(':');                        // id.v : fmt : w : h : base64
      if (p.length === 5 && p[4]) map[p[0]] = { fmt: p[1], w: +p[2], h: +p[3], b64: p[4] };
    });
    return map;
  }
  var FMT = { w: 'image/webp', j: 'image/jpeg', p: 'image/png' };
  function b64ToBlobSync(b64, type) {
    var bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: type });
  }
  /* base64 → Blob: 브라우저 내장 디코더(fetch data:)로 빠르게, 안 되면 직접 */
  function b64ToBlob(b64, type) {
    if (root.fetch) return fetch('data:' + type + ';base64,' + b64).then(function (r) { return r.blob(); })
      .catch(function () { return b64ToBlobSync(b64, type); });
    return Promise.resolve(b64ToBlobSync(b64, type));
  }
  /* 사진 보관함(Cache Storage): 한 번 받은 사진은 기기에 두고 다음 방문부터 즉시 표시. 사진이 바뀌면 지문(hash)이 달라져 새로 받음 */
  var IMG_CACHE = 'mp-img-v1';
  function canCache() { try { return !!(root.caches && root.isSecureContext); } catch (e) { return false; } }
  function cacheKey(id, v, m) { return (root.location ? root.location.origin : '') + '/__mp_img/' + id + '.' + v + '?h=' + encodeURIComponent(m.hash || m.post || '0'); }
  function cacheGet(key) {
    if (!canCache()) return Promise.resolve(null);
    return caches.open(IMG_CACHE).then(function (c) { return c.match(key); })
      .then(function (r) { return r ? r.blob() : null; }).catch(function () { return null; });
  }
  function cachePut(key, blob) {
    if (!canCache()) return;
    caches.open(IMG_CACHE).then(function (c) { return c.put(key, new Response(blob, { headers: { 'Content-Type': blob.type || 'image/webp' } })); }).catch(function () {});
  }
  function cachePrune(keep) {
    if (!canCache()) return;
    caches.open(IMG_CACHE).then(function (c) {
      return c.keys().then(function (ks) { ks.forEach(function (rq) { if (!keep[rq.url]) c.delete(rq); }); });
    }).catch(function () {});
  }
  function ImageStore(media, fetchPost) {
    var posts = {}, urls = {}, waiting = {};
    function post(pid) {
      if (!posts[pid]) posts[pid] = fetchPost(pid).then(parseMediaPost).catch(function (e) { delete posts[pid]; throw e; });
      return posts[pid];
    }
    function fromPost(id, key, m) {
      return post(m.post).then(function (map) {
        var e = map[key] || map[id + '.f'];
        if (!e) throw new Error('NOT_IN_POST');
        return b64ToBlob(e.b64, FMT[e.fmt] || 'image/webp');
      });
    }
    this.url = function (id, variant) {
      var m = media[id];
      if (!m) return Promise.reject(new Error('NO_MEDIA'));
      var v = variant === 'thumb' && m.thumb ? 't' : 'f';
      var key = id + '.' + v;
      if (urls[key]) return Promise.resolve(urls[key]);
      var pend = MP.__pend && (MP.__pend[key] || MP.__pend[id + '.f']);   // 편집 중 새로 고른 사진(아직 저장 전)
      if (pend) return Promise.resolve(pend);
      if (!m.post) {                                  // 이전 전: 원래 주소 사용
        var src = v === 't' ? (m.srcThumb || m.src) : m.src;
        return src ? Promise.resolve(urls[key] = src) : Promise.reject(new Error('NO_SRC'));
      }
      if (waiting[key]) return waiting[key];
      var ck = cacheKey(id, v, m);
      waiting[key] = cacheGet(ck).then(function (hit) {
        if (hit && hit.size) return hit;
        return fromPost(id, key, m).then(function (blob) { cachePut(ck, blob); return blob; });
      }).then(function (blob) { delete waiting[key]; return (urls[key] = URL.createObjectURL(blob)); },
        function (e) { delete waiting[key]; throw e; });
      return waiting[key];
    };
    /* 첫 화면 사진을 받은 뒤, 나머지 사진도 미리 받아 보관함에 넣어 둠 (스크롤해도 바로 보이게) */
    this.warm = function (list) {
      var self = this;
      list.forEach(function (x) { self.url(x[0], x[1]).catch(function () {}); });
    };
    this.prune = function (list) {
      var keep = {};
      list.forEach(function (x) { var m = media[x[0]]; if (m && m.post) { keep[cacheKey(x[0], 'f', m)] = 1; keep[cacheKey(x[0], 't', m)] = 1; } });
      cachePrune(keep);
    };
    this.destroy = function () {
      Object.keys(urls).forEach(function (k) { if (urls[k].indexOf('blob:') === 0) URL.revokeObjectURL(urls[k]); });
    };
  }

  /* 화면 근처에 왔을 때만 이미지 로드 */
  var io = ('IntersectionObserver' in root) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target.__mpLoad && e.target.__mpLoad(); } });
  }, { rootMargin: '800px 0px' }) : null;

  /* ───────── 렌더러 ───────── */
  function render(rootEl, input, opts) {
    opts = opts || {};
    var card, store, cleanup = [], used = [], firstShots = [];
    var pageUrl = opts.pageUrl || (root.location ? root.location.href.split('#')[0] : '');
    var now = opts.now || new Date();

    /* 사진 틀: ratio 틀 안에 사진을 놓음. 맞춤 영역(crop)이 있으면 가이드와 같은 공식(MP.cropStyle)으로 정확히 배치 */
    function imgBox(ref, variant, ratio, alt, eager, cls) {
      var r = ratio || (ref && ref.ratio) || 'auto';
      var box = h('div', { class: 'mp-img' + (cls ? ' ' + cls : ''), 'data-ratio': r });
      var m = ref && card.media[ref.id];
      if (!m) return box;
      /* 흐린 미리보기(LQIP)가 있으면 바로 깔고, 없으면 반짝이는 자리 표시 */
      if (m.lqip && /^data:image\/(webp|jpeg|png);base64,/.test(m.lqip)) {
        box.appendChild(h('i', { class: 'lq', 'aria-hidden': 'true', style: { 'background-image': 'url("' + m.lqip + '")' } }));
        box.classList.add('has-lq');
      }
      box.classList.add('wait');
      var img = h('img', { alt: alt || (ref.alt || ''), decoding: 'async' });
      if (eager) img.setAttribute('fetchpriority', 'high');
      var rect = ref.crop && ref.crop[r];
      if (rect) {
        var cs = MP.cropStyle(rect);
        img.className = 'crop';
        img.style.width = cs.width; img.style.left = cs.left; img.style.top = cs.top;
      }
      function shown() { img.classList.add('on'); box.classList.add('ld'); }
      img.addEventListener('load', function () {
        if (img.decode) img.decode().then(shown, shown); else shown();
      });
      img.addEventListener('error', function () { img.remove(); box.classList.add('ld'); });
      box.appendChild(img);
      var v = rect ? 'full' : variant;
      used.push([ref.id, v]);
      box.__mpLoad = function () {
        store.url(ref.id, v).then(function (u) { img.src = u; }).catch(function () { img.remove(); box.classList.add('ld'); });
      };
      if (eager || !io) { box.__mpLoad(); firstShots.push(ref.id); } else io.observe(box);
      return box;
    }
    function monogramText() {
      if (card.profile.monogram) return card.profile.monogram;
      var words = (card.profile.name || card.profile.org || '').trim().split(/\s+/);
      var w = words[words.length - 1] || '';
      return /[\uac00-\ud7a3]/.test(w) ? w.slice(0, 2) : w.slice(0, 2).toUpperCase();
    }
    /* 프로필 사진: 대문 종류가 정한 틀 비율(MP.frameFor) + 사진 모양(data-shape) */
    function avatar() {
      var p = card.profile, ratio = MP.frameFor(card.style.layout, 'photo') || '1:1';
      var cls = 'mp-ph' + (ratio !== '1:1' ? ' tall' : '');
      if (p.photo) return imgBox(p.photo, 'full', ratio, p.name, true, cls);
      var box = h('div', { class: 'mp-img ' + cls, 'data-ratio': ratio });
      box.appendChild(h('div', { class: 'mp-mono', text: monogramText() }));
      return box;
    }
    function cover() {
      var p = card.profile, ratio = MP.frameFor(card.style.layout, 'cover') || '16:9';
      if (p.cover) return imgBox(p.cover, 'full', ratio, '', true, 'mp-cover');
      return h('div', { class: 'mp-img mp-cover empty', 'data-ratio': ratio });
    }
    function headText(withIntro) {
      var p = card.profile, kids = [];
      if (p.showSlogan && p.slogan) kids.push(h('div', { class: 'mp-slogan', text: p.slogan, 'data-edit': 'profile.slogan' }));
      kids.push(h('h1', { class: 'mp-name', text: p.name || '이름을 넣어주세요', 'data-edit': 'profile.name' }));
      var sub = [p.title, p.org].filter(Boolean).join(' · ');
      if (sub) kids.push(h('div', { class: 'mp-org', text: sub, 'data-edit': 'profile.org' }));
      if (withIntro && p.intro) kids.push(h('p', { class: 'mp-intro pre', text: p.intro, 'data-edit': 'profile.intro' }));
      var st = openStatus();
      if (st) kids.push(h('div', { class: 'mp-open' + (st.open ? '' : ' off'), text: st.label }));
      return kids;
    }

    /* 영업중 표시 (영업시간 칸이 있을 때만) */
    function openStatus() {
      var hb = card.blocks.filter(function (b) { return b.type === 'hours' && b.show; })[0];
      if (!hb) return null;
      var d = now.getDay(), mins = now.getHours() * 60 + now.getMinutes();
      var today = hb.items.filter(function (it) { return it.show && it.days.indexOf(d) >= 0; })[0];
      if (!today || !today.open || !today.close) return { open: false, label: '오늘 휴무' };
      function m(t) { var a = t.split(':'); return (+a[0]) * 60 + (+a[1] || 0); }
      var o = m(today.open), c = m(today.close);
      var isOpen = c > o ? (mins >= o && mins < c) : (mins >= o || mins < c);   // 자정 넘김 영업
      return { open: isOpen, label: isOpen ? '영업 중 · ' + today.close + '까지' : '영업 전/종료 · ' + today.open + ' 오픈' };
    }

    function hero() {
      var p = card.profile, L = card.style.layout;
      if (L === 'classic') return h('header', { class: 'mp-hero classic' }, [avatar(), h('div', { class: 'mp-head' }, headText(true))]);
      if (L === 'cover') return h('header', { class: 'mp-hero cover' }, [cover(), h('div', { class: 'mp-head' }, [avatar()].concat(headText(true)))]);
      if (L === 'photo') return h('header', { class: 'mp-hero photo' }, [cover(), h('div', { class: 'mp-head' }, headText(true))]);
      if (L === 'portrait') return h('header', { class: 'mp-hero portrait' }, [avatar(), h('div', { class: 'mp-head' }, headText(true))]);
      if (L === 'bento') {
        var kids = [avatar(), h('div', { class: 'mp-tile' }, headText(false))];
        if (p.cover) kids.push(cover());
        if (p.intro) kids.push(h('div', { class: 'mp-intro-tile pre', text: p.intro, 'data-edit': 'profile.intro' }));
        return h('header', { class: 'mp-hero bento' }, [h('div', { class: 'mp-grid' }, kids)]);
      }
      if (L === 'paper') {
        var sub = [p.title, p.org].filter(Boolean).join(' · ');
        var lines = card.contact.filter(function (c) { return c.show && ['mobile', 'tel', 'email'].indexOf(c.key) >= 0; }).slice(0, 2)
          .map(function (c) { return c.value; }).join('   ');
        var paper = h('div', { class: 'mp-paper' }, [
          h('div', null, [h('h1', { class: 'mp-name', text: p.name || '이름을 넣어주세요', 'data-edit': 'profile.name' }),
            sub ? h('div', { class: 'mp-org', text: sub, 'data-edit': 'profile.org' }) : null]),
          avatar(),
          lines ? h('div', { class: 'lines', text: lines }) : null
        ]);
        var under = [];
        if (p.showSlogan && p.slogan) under.push(h('div', { class: 'mp-slogan', text: p.slogan }));
        if (p.intro) under.push(h('p', { class: 'mp-intro pre', text: p.intro, style: { 'margin-top': '0' }, 'data-edit': 'profile.intro' }));
        var st = openStatus(); if (st) under.push(h('div', { class: 'mp-open' + (st.open ? '' : ' off'), text: st.label }));
        return h('header', { class: 'mp-hero paper' }, [paper, under.length ? h('div', { class: 'mp-under' }, under) : null]);
      }
      return h('header', { class: 'mp-hero type' }, [h('div', { class: 'mp-head' }, headText(true))]);
    }

    /* ── 연락 버튼 ── */
    var ACT_ICON = { tel: 'tel', sms: 'sms', kakao: 'kakao', link: 'link', map: 'map', email: 'email', save: 'save', share: 'share', pay: 'pay' };
    var ACT_LABEL = { tel: '전화', sms: '문자', kakao: '카카오톡', link: '바로가기', map: '길찾기', email: '메일', save: '연락처 저장', share: '공유', pay: '송금' };
    function actHref(a) {
      if (a.type === 'tel') return 'tel:' + a.value;
      if (a.type === 'sms') return 'sms:' + a.value;
      if (a.type === 'email') return 'mailto:' + a.value;
      return MP.safeUrl(a.value);
    }
    function doAction(a, ev) {
      if (a.type === 'save') { ev && ev.preventDefault(); saveContact(); }
      else if (a.type === 'share') { ev && ev.preventDefault(); shareSheet(); }
      else if (a.type === 'map' && !a.value) { ev && ev.preventDefault(); mapSheet(); }
    }
    function actionEl(a, i, primary) {
      var href = ['save', 'share'].indexOf(a.type) >= 0 || (a.type === 'map' && !a.value) ? null : actHref(a);
      var ext = href && /^https?:/.test(href);
      var el = h(href ? 'a' : 'button', {
        class: 'mp-act' + (primary ? ' primary' : ''), href: href, target: ext ? '_blank' : null, rel: ext ? 'noopener' : null,
        type: href ? null : 'button', 'data-edit': 'actions.' + i,
        onclick: function (e) { doAction(a, e); }
      }, [icon(ACT_ICON[a.type]), h('span', { text: a.label || ACT_LABEL[a.type] })]);
      return el;
    }
    function actions() {
      var list = card.actions.filter(function (a) { return a.show; });
      if (!list.length) return null;
      var style = card.style.buttons;
      var n = style === 'grid' ? Math.min(4, list.length) : 1;
      return h('nav', { class: 'mp-actions ' + style, style: { '--n': String(n) }, 'aria-label': '연락 버튼' },
        list.map(function (a) { return actionEl(a, card.actions.indexOf(a), false); }));
    }

    /* ── 연락처 ── */
    var CT = { mobile: ['mobile', '휴대폰'], tel: ['tel', '전화'], fax: ['fax', '팩스'], email: ['email', '이메일'], addr: ['addr', '주소'], web: ['web', '웹사이트'], custom: ['info', ''] };
    function contactEl() {
      var rows = card.contact.filter(function (c) { return c.show; }).map(function (c) {
        var meta = CT[c.key] || CT.custom;
        var label = c.label || meta[1];
        var href = null, onclick = null, go = true;
        if (c.key === 'mobile' || c.key === 'tel') href = 'tel:' + MP.phone(c.value);
        else if (c.key === 'email') href = 'mailto:' + c.value;
        else if (c.key === 'web') href = MP.safeUrl(c.value);
        else if (c.key === 'addr') onclick = function () { mapSheet(c.value); };
        else if (c.key === 'fax') { onclick = function () { copy(c.value, '팩스 번호를 복사했어요'); }; }
        else { go = false; onclick = function () { copy(c.value, '복사했어요'); }; }
        var ext = href && /^https?:/.test(href);
        return h(href ? 'a' : 'button', { class: 'mp-row', href: href, target: ext ? '_blank' : null, rel: ext ? 'noopener' : null, type: href ? null : 'button', onclick: onclick,
          'data-edit': 'contact.' + card.contact.indexOf(c) }, [
          icon(meta[0]),
          /* 앞의 아이콘이 종류를 알려 주므로 항목명은 화면에서 빼고(직접 만든 항목만 표시), 읽어 주기용으로만 남김 */
          h('span', { class: 'v', 'aria-label': (label ? label + ' ' : '') + c.value }, [c.key === 'custom' && c.label ? h('span', { class: 'k', text: c.label + '  ' }) : null, document.createTextNode(c.key === 'web' ? c.value.replace(/^https?:\/\//, '').replace(/\/$/, '') : c.value)]),
          go ? icon('chev', 'go') : null
        ]);
      });
      return rows.length ? h('section', { class: 'mp-contact', 'aria-label': '연락처' }, rows) : null;
    }

    /* ── 칸(블록) ── */
    function clampText(text, lines) {
      var wrap = h('div');
      var p = h('div', { class: 'mp-text mp-clamp', style: { '--lines': String(lines) } }, [richText(text)]);
      wrap.appendChild(p);
      var more = h('button', { class: 'mp-more', type: 'button', text: '더보기', hidden: true, onclick: function () {
        var open = p.classList.toggle('mp-clamp');
        more.textContent = open ? '더보기' : '접기';
      } });
      wrap.appendChild(more);
      requestAnimationFrame(function () { if (p.scrollHeight > p.clientHeight + 2) more.hidden = false; });
      return wrap;
    }
    function linkBtn(url, label) {
      var safe = MP.safeUrl(url);
      if (!safe) return null;
      return h('a', { class: 'mp-btn', href: safe, target: '_blank', rel: 'noopener' }, [h('span', { text: label || '바로가기' }), icon('chev')]);
    }

    var B = {
      about: function (b) {
        return b.items.filter(function (it) { return it.show; }).map(function (it) {
          return h('div', { class: 'mp-card' }, [h('div', { class: 'mp-body' }, [clampText(it.text, 8)])]);
        });
      },
      notice: function (b) {
        return b.items.filter(function (it) { return it.show; }).map(function (it) {
          var tint = it.bg && it.fg && contrast(it.bg, it.fg) >= 3;
          return h('div', { class: 'mp-card mp-notice' + (tint ? ' tint' : ''), style: tint ? { '--nb': it.bg, '--nf': it.fg } : null }, [
            h('div', { class: 'mp-body' }, [
              it.title ? h('div', { class: 'mp-title', text: it.title }) : null,
              it.text ? clampText(it.text, 3) : null,
              linkBtn(it.url, '자세히 보기')
            ])
          ]);
        });
      },
      menu: function (b) {
        var vis = b.items.filter(function (it) { return it.show; });
        return vis.map(function (it, i) {
          var img = it.img ? h('button', { class: 'thumb', type: 'button', 'aria-label': (it.name || '사진') + ' 크게 보기',
            onclick: function () { lightbox(vis.filter(function (x) { return x.img; }).map(function (x) { return { img: x.img, title: x.name, text: x.price }; }),
              vis.filter(function (x) { return x.img; }).indexOf(it)); } }, [imgBox(it.img, 'thumb', '1:1', it.name)]) : null;
          return h('div', { class: 'mp-card' }, [h('div', { class: 'mp-menu' }, [
            img,
            h('div', { class: 'info' }, [
              h('div', { class: 'head' }, [h('div', { class: 'mp-title', text: it.name }), it.price ? h('div', { class: 'mp-price', text: it.price }) : null]),
              it.text ? clampText(it.text, 3) : null,
              linkBtn(it.url)
            ])
          ])]);
        });
      },
      gallery: function (b) {
        var vis = b.items.filter(function (it) { return it.show && it.img; });
        return [h('div', { class: 'mp-gal' }, vis.map(function (it, i) {
          return h('button', { type: 'button', 'aria-label': (it.title || '사진 ' + (i + 1)) + ' 크게 보기', onclick: function () { lightbox(vis, i); } },
            [imgBox(it.img, 'thumb', '1:1', it.title)]);
        }))];
      },
      links: function (b) {
        return [h('div', { class: 'mp-links' }, b.items.filter(function (it) { return it.show && it.url; }).map(function (it) {
          var KIND = { insta: 'insta', youtube: 'youtube', blog: 'blog', kakao: 'kakao', facebook: 'facebook', tiktok: 'tiktok', x: 'x_', telegram: 'telegram', naver: 'naver', web: 'web' };
          return h('a', { class: 'mp-card mp-link', href: it.url, target: '_blank', rel: 'noopener' }, [
            it.img ? h('span', { class: 'thumb' }, [imgBox(it.img, 'thumb', '1:1', it.title)]) : h('span', { class: 'lic' }, [icon(KIND[it.kind] || 'web')]),
            h('span', { class: 't' }, [document.createTextNode(it.title || it.url), h('span', { class: 'u', text: it.url.replace(/^https?:\/\//, '').replace(/\/$/, '') })]),
            icon('chev', 'go')
          ]);
        }))];
      },
      custom: function (b) {
        var vis = b.items.filter(function (it) { return it.show; });
        return vis.map(function (it) {
          var withImg = vis.filter(function (x) { return x.img; });
          return h('div', { class: 'mp-card' }, [
            it.img ? h('button', { type: 'button', style: { display: 'block', width: '100%' }, 'aria-label': (it.title || '사진') + ' 크게 보기',
              onclick: function () { lightbox(withImg, withImg.indexOf(it)); } }, [imgBox(it.img, 'full', b.ratio || it.img.ratio, it.title)]) : null,
            h('div', { class: 'mp-body' }, [
              it.title ? h('div', { class: 'mp-title', text: it.title }) : null,
              it.text ? clampText(it.text, 4) : null,
              linkBtn(it.url)
            ])
          ]);
        });
      },
      event: function (b) {
        return b.items.filter(function (it) { return it.show; }).map(function (it) {
          var when = [it.start, it.end].filter(Boolean).join(' ~ ');
          return h('div', { class: 'mp-card' }, [
            it.img ? imgBox(it.img, 'full', '16:9', it.title) : null,
            h('div', { class: 'mp-body' }, [
              when ? h('div', { class: 'mp-slogan', text: when }) : null,
              h('div', { class: 'mp-title', text: it.title }),
              it.text ? clampText(it.text, 4) : null,
              linkBtn(it.url, '자세히 보기')
            ])
          ]);
        });
      },
      faq: function (b) {
        return [h('div', { class: 'mp-card mp-faq' }, b.items.filter(function (it) { return it.show; }).map(function (it) {
          return h('details', null, [h('summary', { text: it.q || '질문' }), h('div', { class: 'a', text: it.a })]);
        }))];
      },
      hours: function (b) {
        var D = ['일', '월', '화', '수', '목', '금', '토'], today = now.getDay();
        var rows = [1, 2, 3, 4, 5, 6, 0].map(function (d) {
          var it = b.items.filter(function (x) { return x.show && x.days.indexOf(d) >= 0; })[0];
          return h('div', { class: 'r' + (d === today ? ' today' : '') }, [
            h('span', { text: D[d] + '요일' }),
            h('span', { text: it && it.open ? it.open + ' – ' + it.close + (it.note ? ' (' + it.note + ')' : '') : '휴무' })
          ]);
        });
        return [h('div', { class: 'mp-card mp-hours' }, rows)];
      },
      video: function (b) {
        return b.items.filter(function (it) { return it.show; }).map(function (it) {
          var m = it.url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{11})/);
          if (!m) return linkBtn(it.url, it.title || '영상 보기');
          var vid = m[1];
          var box = h('div', { class: 'mp-video' }, [
            h('img', { src: 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg', alt: it.title || '영상', loading: 'lazy' }),
            h('button', { class: 'play', type: 'button', 'aria-label': '영상 재생', onclick: function () {
              box.textContent = '';
              box.appendChild(h('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + vid + '?autoplay=1&rel=0', allow: 'autoplay; encrypted-media; picture-in-picture', allowfullscreen: true, title: it.title || '영상' }));
            } }, [h('span', null, [icon('play')])])
          ]);
          return h('div', { class: 'mp-card' }, [box]);
        });
      },
      info: function (b) {
        return [h('div', { class: 'mp-card' }, b.items.filter(function (it) { return it.show; }).map(function (it) {
          return h('div', { class: 'mp-row' }, [h('span', { class: 'v' }, [h('span', { class: 'k', text: it.label + '  ' }), document.createTextNode(it.value)])]);
        }))];
      },
      /* 손님이 적은 내용을 명함 주인 휴대폰으로 보낼 문자로 만든다. 개인정보를 서버에 쌓지 않으려고 저장하지 않음 */
      form: function (b) {
        var to = (card.contact.filter(function (c) { return c.show && c.key === 'mobile'; })[0] ||
          card.actions.filter(function (a) { return a.show && a.type === 'sms'; })[0] || {}).value;
        var vis = b.items.filter(function (it) { return it.show && it.label; });
        if (!to || !vis.length) return [];
        var fields = vis.map(function (it) {
          var long = it.kind === 'textarea';
          return h(long ? 'textarea' : 'input', { type: long ? null : it.kind, rows: long ? '4' : null, maxlength: '500', autocomplete: it.kind === 'tel' ? 'tel' : 'off' });
        });
        return [h('form', { class: 'mp-card mp-form', onsubmit: function (e) {
          e.preventDefault();
          var lines = vis.map(function (it, i) { var v = fields[i].value.trim(); return v ? it.label + ': ' + v : ''; }).filter(Boolean);
          if (!lines.length) { toast('내용을 적어 주세요'); fields[0].focus(); return; }
          var text = ['[' + (b.title || '상담 신청') + ']'].concat(lines).join('\n'), ua = navigator.userAgent;
          if (/Android|iPhone|iPad|iPod/i.test(ua)) root.location.href = 'sms:' + MP.phone(to) + (/Android/i.test(ua) ? '?' : '&') + 'body=' + encodeURIComponent(text);
          else copy(text, '내용을 복사했어요. 보낼 번호: ' + to);
        } }, vis.map(function (it, i) { return h('label', null, [h('span', { text: it.label }), fields[i]]); }).concat([
          h('button', { class: 'mp-btn', type: 'submit' }, [icon('sms'), h('b', { text: '문자로 보내기' })]),
          h('p', { text: '누르면 문자 앱이 열려요. 거기서 보내기를 눌러야 전달돼요.' })
        ]))];
      }
    };

    function blockEl(b, i) {
      var body = (B[b.type] || function () { return []; })(b);
      body = body.filter(Boolean);
      if (!body.length) return null;
      return h('section', { class: 'mp-block mp-b-' + b.type, id: 'mp-' + b.id, 'data-edit': 'blocks.' + i, 'aria-label': b.title || null },
        [b.title ? h('h2', { text: b.title }) : null].concat(body));
    }

    /* ── 공유 / 연락처 저장 / QR / 지도 ── */
    var layer = null;
    function closeLayer() { if (layer) { layer.remove(); layer = null; document.removeEventListener('keydown', escClose); } }
    function escClose(e) { if (e.key === 'Escape') closeLayer(); }
    function openLayer(el) {
      closeLayer();
      layer = el;
      rootEl.appendChild(el);
      document.addEventListener('keydown', escClose);
      /* 포커스는 대화상자 자체로 (터치 사용자에게 굵은 테두리가 보이지 않게, 키보드는 Tab으로 이동) */
      var dlg = el.querySelector('[role="dialog"]') || el;
      dlg.setAttribute('tabindex', '-1');
      dlg.focus({ preventScroll: true });
    }
    function sheet(title, kids) {
      var s = h('div', { class: 'mp-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onclick: function (e) { e.stopPropagation(); } },
        [h('div', { class: 'grab' }), h('h3', { text: title })].concat(kids).concat([h('button', { class: 'close', type: 'button', text: '닫기', onclick: closeLayer })]));
      openLayer(h('div', { class: 'mp-layer', onclick: closeLayer }, [s]));
      return s;
    }
    function opt(ic, label, fn, href) {
      return h(href ? 'a' : 'button', { class: 'opt', type: href ? null : 'button', href: href, target: href ? '_blank' : null, rel: href ? 'noopener' : null,
        onclick: function (e) { if (fn) { e.preventDefault(); fn(); } } }, [icon(ic), h('span', { text: label })]);
    }
    var toastT;
    function toast(msg) {
      var old = rootEl.querySelector('.mp-toast'); if (old) old.remove();
      var t = h('div', { class: 'mp-toast', role: 'status', text: msg });
      rootEl.appendChild(t);
      clearTimeout(toastT); toastT = setTimeout(function () { t.remove(); }, 2200);
    }
    function copy(text, msg) {
      function fallback() {
        var ta = h('textarea', { style: { position: 'fixed', top: '-1000px', opacity: '0' } });
        ta.value = text; document.body.appendChild(ta); ta.select();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        toast(ok ? msg : '복사할 수 없어요. 길게 눌러 복사해 주세요');
      }
      if (navigator.clipboard && root.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast(msg); }, fallback);
      else fallback();
    }

    function vcardText() {
      function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;'); }
      var p = card.profile, L = ['BEGIN:VCARD', 'VERSION:3.0'];
      var name = String(p.vname || p.name || p.org || '연락처').trim();
      /* 성;이름 으로 나눔 → 갤럭시·아이폰 주소록에서 이름이 올바르게 정렬·표시됨 */
      var sp = name.split(/\s+/), fam = '', giv = name;
      if (sp.length > 1) { fam = sp[0]; giv = sp.slice(1).join(' '); }
      else if (/^[가-힣]{2,4}$/.test(name)) { fam = name.charAt(0); giv = name.slice(1); }
      L.push('FN:' + esc(name), 'N:' + esc(fam) + ';' + esc(giv) + ';;;');
      if (p.org) L.push('ORG:' + esc(p.org));
      if (p.title) L.push('TITLE:' + esc(p.title));
      card.contact.forEach(function (c) {
        if (!c.show || !c.vcard) return;                         // 숨긴 정보는 절대 내보내지 않음
        if (c.key === 'mobile') L.push('TEL;TYPE=CELL:' + MP.phone(c.value));
        else if (c.key === 'tel') L.push('TEL;TYPE=WORK,VOICE:' + MP.phone(c.value));
        else if (c.key === 'fax') L.push('TEL;TYPE=WORK,FAX:' + MP.phone(c.value));
        else if (c.key === 'email') L.push('EMAIL;TYPE=INTERNET:' + esc(c.value));
        else if (c.key === 'addr') L.push('ADR;TYPE=WORK:;;' + esc(c.value) + ';;;;');
        else if (c.key === 'web') L.push('URL:' + esc(c.value));
      });
      if (!card.contact.some(function (c) { return c.show && (c.key === 'mobile' || c.key === 'tel'); })) {
        var t = card.actions.filter(function (a) { return a.show && (a.type === 'tel' || a.type === 'sms'); })[0];
        if (t) L.push('TEL;TYPE=CELL:' + t.value);
      }
      if (pageUrl) L.push('URL:' + esc(pageUrl));
      L.push('END:VCARD');
      return L.join('\r\n');
    }
    function saveContact() {
      var v = vcardText();
      var ua = navigator.userAgent || '';
      var inApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
      var fname = (card.profile.vname || card.profile.name || 'contact').replace(/[\\/:*?"<>|\s]+/g, '_') + '.vcf';
      var mobile = inApp || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      /* 휴대폰: GAS가 진짜 연락처 파일(text/vcard)로 내려줌 → 연락처 앱으로 열림 */
      if (mobile && MP.VCF_URL) {
        var bytes = new TextEncoder().encode(v), bin = '';
        for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        var d = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_');
        toast(/iPhone|iPad|iPod/i.test(ua) ? '연락처 화면에서 [새로운 연락처 생성]을 누르세요' : '받은 파일을 누르고 [연락처]로 열면 저장돼요');
        setTimeout(function () { root.location.href = MP.VCF_URL + '?a=vcf&n=' + encodeURIComponent(fname) + '&d=' + encodeURIComponent(d); }, 300);
        return;
      }
      if (inApp) { root.location.href = 'data:text/vcard;charset=utf-8,' + encodeURIComponent(v); return; }
      try {
        var url = URL.createObjectURL(new Blob([v], { type: 'text/vcard;charset=utf-8' }));
        var a = h('a', { href: url, download: fname, style: { display: 'none' } });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        toast('연락처 파일을 열면 주소록에 저장돼요');
      } catch (e) {
        root.location.href = 'data:text/vcard;charset=utf-8,' + encodeURIComponent(v);
      }
    }
    function shareSheet() {
      var kids = [];
      if (navigator.share) kids.push(opt('share', '카톡·문자로 보내기', function () {
        navigator.share({ title: card.profile.name, text: [card.profile.name, card.profile.org].filter(Boolean).join(' · '), url: pageUrl }).catch(function () {});
      }));
      if (card.share.copy) kids.push(opt('copy', '명함 주소 복사', function () { copy(pageUrl, '명함 주소를 복사했어요'); }));
      if (card.share.save) kids.push(opt('save', '연락처 저장', saveContact));
      if (card.share.qr) kids.push(opt('qr', 'QR코드 보기', qrSheet));
      if (card.share.homescreen) kids.push(opt('home', '홈 화면에 추가', homeSheet));
      sheet('공유하기', kids);
    }
    function qrSheet() {
      var box = h('div', { class: 'box' }, [h('div', { text: '불러오는 중…', style: { width: '220px', height: '220px', display: 'grid', 'place-items': 'center', color: '#666' } })]);
      sheet('QR코드', [h('div', { class: 'mp-qr' }, [box, h('div', { class: 'cap', text: '카메라로 찍으면 이 명함이 열려요' })])]);
      var loader = opts.loadQr || function () { return root.qrcode ? Promise.resolve(root.qrcode) : Promise.reject(new Error('QR 없음')); };
      loader().then(function (qrcode) {
        var q = qrcode(0, 'M'); q.addData(pageUrl); q.make();
        var n = q.getModuleCount(), m = 2, size = n + m * 2;
        var svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
        svg.setAttribute('shape-rendering', 'crispEdges');
        svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', '명함 QR코드');
        var d = '';
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
        var bg = document.createElementNS(SVGNS, 'rect'); bg.setAttribute('width', size); bg.setAttribute('height', size); bg.setAttribute('fill', '#fff');
        var p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', '#111');
        svg.appendChild(bg); svg.appendChild(p);
        box.textContent = ''; box.appendChild(svg);
      }).catch(function () { box.textContent = 'QR을 불러오지 못했어요. 명함 주소 복사를 이용해 주세요.'; });
    }
    function homeSheet() {
      var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
      sheet('홈 화면에 추가', [h('p', { class: 'note', text: ios
        ? '① 아래쪽 공유 버튼(□↑)을 누르고\n② "홈 화면에 추가"를 고르면 끝이에요.'
        : '① 오른쪽 위 ⋮ 메뉴를 누르고\n② "홈 화면에 추가" 또는 "앱 설치"를 고르면 끝이에요.\n\n카카오톡에서 열었다면 먼저 "다른 브라우저로 열기"를 눌러주세요.' })]);
    }
    function mapSheet(addr) {
      addr = addr || (card.contact.filter(function (c) { return c.key === 'addr' && c.show; })[0] || {}).value;
      if (!addr) return;
      var q = encodeURIComponent(addr);
      sheet('길찾기', [
        h('p', { class: 'note', text: addr }),
        opt('map', '네이버 지도', null, 'https://map.naver.com/p/search/' + q),
        opt('map', '카카오맵', null, 'https://map.kakao.com/link/search/' + q),
        opt('map', '구글 지도', null, 'https://www.google.com/maps/search/?api=1&query=' + q),
        opt('copy', '주소 복사', function () { copy(addr, '주소를 복사했어요'); })
      ]);
    }

    /* ── 사진 크게 보기 ── */
    function lightbox(items, start) {
      if (!items.length) return;
      var i = Math.max(0, start), img = h('img', { alt: '' }), cap = h('div', { class: 'cap' }), cnt = h('span');
      function show() {
        var it = items[i];
        img.removeAttribute('src');
        store.url(it.img.id, 'full').then(function (u) { if (items[i] === it) img.src = u; }).catch(function () {});
        img.alt = it.title || '';
        cap.textContent = '';
        if (it.title) cap.appendChild(h('b', { text: it.title }));
        if (it.text) cap.appendChild(h('p', { text: it.text }));
        cnt.textContent = (i + 1) + ' / ' + items.length;
      }
      function go(d) { i = (i + d + items.length) % items.length; show(); }
      var x0 = null;
      var lb = h('div', { class: 'mp-lb', role: 'dialog', 'aria-modal': 'true', 'aria-label': '사진 크게 보기',
        ontouchstart: function (e) { x0 = e.touches[0].clientX; },
        ontouchend: function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); x0 = null; }
      }, [
        h('div', { class: 'top' }, [cnt, h('button', { type: 'button', 'aria-label': '닫기', onclick: closeLayer }, [icon('x')])]),
        h('div', { class: 'stage' }, [img,
          items.length > 1 ? h('button', { class: 'nav p', type: 'button', 'aria-label': '이전 사진', onclick: function () { go(-1); } }, [icon('prev')]) : null,
          items.length > 1 ? h('button', { class: 'nav n', type: 'button', 'aria-label': '다음 사진', onclick: function () { go(1); } }, [icon('chev')]) : null]),
        cap
      ]);
      openLayer(lb);
      lb.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); });
      show();
    }

    /* ── 바로가기 칩 ── */
    function chips(visBlocks) {
      var seller = !opts.preview && MP.sellerInstall && MP.sellerInstall() && isOwner();   /* 손님에게는 안 보이게: 주인으로 로그인한 기기에서만 */
      var counsel = false;   /* 상담 질문지를 쓰는 명함 + 이 기기에서 주인으로 로그인한 적 있을 때만 [상담 결과] 탭 */
      /* 상담사 메뉴는 첫 화면 패널(질문지 보내기·받은 결과)로 옮김 → 칩은 쓰지 않음 */
      if (visBlocks.length < 4 && !seller && !counsel) return null;
      var nav = h('nav', { class: 'mp-chips', 'aria-label': '바로가기' }, (visBlocks.length < 4 ? [] : visBlocks).map(function (b) {
        return h('button', { class: 'mp-chip', type: 'button', 'data-for': 'mp-' + b.id, text: b.title || '보기', onclick: function () {
          var t = rootEl.querySelector('#mp-' + b.id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } });
      }));
      /* 판매자 블로그에서만: 맨 앞에 [명함 설치] 탭 (고객 블로그 코어에는 MP.INSTALL 이 없어 나타나지 않음) */
      if (seller) nav.insertBefore(h('button', { class: 'mp-chip mp-chip-install', type: 'button', onclick: function () { root.location.hash = 'install'; } },
        [icon('install'), h('span', { text: '명함 설치' })]), nav.firstChild);
      if (counsel) nav.insertBefore(h('button', { class: 'mp-chip mp-chip-install', type: 'button', onclick: function () { root.location.hash = 'results'; } },
        [icon('doc'), h('span', { text: '상담 결과' })]), nav.firstChild);
      if (io && visBlocks.length >= 4) {
        var spy = new IntersectionObserver(function (es) {
          es.forEach(function (e) {
            if (!e.isIntersecting) return;
            nav.querySelectorAll('.mp-chip').forEach(function (c) {
              var on = c.getAttribute('data-for') === e.target.id;
              c.classList.toggle('on', on);
              if (on && c.scrollIntoView) nav.scrollTo({ left: c.offsetLeft - 16, behavior: 'smooth' });
            });
          });
        }, { rootMargin: '-45% 0px -50% 0px' });
        cleanup.push(function () { spy.disconnect(); });
        setTimeout(function () { visBlocks.forEach(function (b) { var t = rootEl.querySelector('#mp-' + b.id); if (t) spy.observe(t); }); }, 0);
      }
      return nav;
    }

    /* ── 상담사 전용 패널 (상담 질문지를 쓰는 명함 + 이 기기에서 주인으로 로그인했을 때만) ── */
    function isCounselor() { return !opts.preview && !!MP.SURVEY && isOwner(); }
    function isOwner() {
      try { return localStorage.getItem('mp:owner') === '1' && !!localStorage.getItem('mp:auth'); } catch (e) { return false; }
    }
    function svForms() {
      var f = MP.SURVEY && MP.SURVEY.forms;
      return f && f.length ? f : [{ id: 'adult', short: '성인용' }, { id: 'teen', short: '청소년용' }, { id: 'child', short: '아동용' }];
    }
    var SV_IC = { adult: 'user', teen: 'teen', child: 'child' };
    function counselSend() {
      if (!isCounselor()) return null;
      return h('section', { class: 'mp-counsel', 'aria-label': '상담 질문지 보내기' }, [
        h('div', { class: 'mp-cs-h' }, [icon('send'), h('div', null, [h('h2', { text: '상담 질문지 보내기' }),
          h('p', { text: '눌러서 상담받는 분께 링크를 보내세요. 작성이 끝나면 맨 아래 「받은 상담 결과」에 쌓여요.' })])]),
        h('div', { class: 'mp-cs-grid' }, svForms().map(function (f) {
          return h('button', { type: 'button', class: 'mp-cs-btn', onclick: function () { root.location.hash = 'svsend=' + encodeURIComponent(f.id); } }, [
            icon(SV_IC[f.id] || 'doc'), h('b', { text: f.short || f.title || f.id }), f.n ? h('small', { text: f.n + '문항' }) : null
          ]);
        }))
      ]);
    }
    function counselResults() {
      if (!isCounselor()) return null;
      return h('section', { class: 'mp-counsel mp-cs-res', 'aria-label': '받은 상담 결과' }, [
        h('button', { type: 'button', class: 'mp-cs-open', onclick: function () { root.location.hash = 'results'; } }, [
          icon('doc'), h('span', null, [h('b', { text: '받은 상담 결과' }), h('small', { text: '상담사만 볼 수 있어요' })]), icon('chev', 'go')
        ]),
        h('div', { class: 'mp-cs-sub' }, [
          h('button', { type: 'button', onclick: function () { root.location.hash = 'account'; } }, [icon('lock'), h('span', { text: '아이디·비밀번호 바꾸기' })]),
          h('button', { type: 'button', onclick: function () {
            try { localStorage.removeItem('mp:auth'); localStorage.removeItem('mp:owner'); } catch (e) {}
            draw();
          } }, [h('span', { text: '로그아웃' })])
        ])
      ]);
    }

    /* ── 하단 고정 바 ── */
    function dock() {
      var first = card.actions.filter(function (a) { return a.show && ['tel', 'sms', 'kakao'].indexOf(a.type) >= 0; })[0];
      var kids = [];
      if (first) kids.push(h('a', { class: 'a1', href: actHref(first), target: first.type === 'kakao' ? '_blank' : null, rel: first.type === 'kakao' ? 'noopener' : null },
        [icon(ACT_ICON[first.type]), h('span', { text: first.type === 'tel' ? '전화하기' : (first.label || ACT_LABEL[first.type]) })]));
      kids.push(h('button', { class: first ? 'a2' : 'a1', type: 'button', onclick: saveContact }, [icon('save'), h('span', { text: '연락처 저장' })]));
      kids.push(h('button', { class: 'a3', type: 'button', 'aria-label': '공유하기', onclick: shareSheet }, [icon('share')]));
      var inner = h('div', { class: 'in', style: first ? null : { 'grid-template-columns': '1fr 52px' } }, kids);
      return h('div', { class: 'mp-dock' }, [inner]);
    }

    function footer() {
      var year = now.getFullYear();
      return h('footer', { class: 'mp-foot' }, [
        h('button', { class: 'edit', type: 'button', onclick: function () { if (opts.onEdit) opts.onEdit(); else root.location.hash = 'edit'; } }, [icon('edit'), h('span', { text: '내 명함 고치기' })]),
        MP.SURVEY && !opts.preview && !isCounselor() ? h('button', { class: 'edit', type: 'button', onclick: function () { root.location.hash = 'results'; } }, [icon('lock'), h('span', { text: '상담사 로그인' })]) : null,
        h('div', { text: '© ' + year + ' ' + (card.profile.org || card.profile.name || '') }),
        card.plan === 'free' ? h('a', { class: 'make', href: 'https://miipick.blogspot.com/', target: '_blank', rel: 'noopener', text: '미픽으로 내 명함 무료로 만들기' }) : null
      ]);
    }

    /* ── 전체 그리기 ── */
    function draw() {
      cleanup.forEach(function (f) { f(); }); cleanup = [];
      if (store) store.destroy();
      store = new ImageStore(card.media, opts.fetchPost || defaultFetchPost);
      used = []; firstShots = [];

      var dark = card.style.mode === 'dark' || (card.style.mode === 'auto' && root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches);
      rootEl.className = 'mp';
      rootEl.setAttribute('data-mode', dark ? 'dark' : 'light');
      rootEl.setAttribute('data-bg', card.style.bg);
      rootEl.setAttribute('data-surface', card.style.surface);
      rootEl.setAttribute('data-shape', card.style.photoShape);
      rootEl.setAttribute('data-btn', card.style.buttonShape);
      if (!opts.preview) MP.__card = card;
      var pal = palette(card.style.color, dark);
      Object.keys(pal).forEach(function (k) { rootEl.style.setProperty(k, pal[k]); });

      var visBlocks = card.blocks.filter(function (b) { return b.show && b.items.some(function (it) { return it.show; }); });
      var wrap = h('div', { class: 'mp-wrap' });
      if (card.topbar.show && card.topbar.text) wrap.appendChild(h('div', { class: 'mp-topbar', text: card.topbar.text, 'data-edit': 'topbar' }));
      wrap.appendChild(hero());
      var a = actions(); if (a) wrap.appendChild(a);
      var c = contactEl(); if (c) wrap.appendChild(c);
      var cs1 = counselSend(); if (cs1) wrap.appendChild(cs1);
      var ch = chips(visBlocks); if (ch) wrap.appendChild(ch);
      var blocksEl = h('div', { class: 'mp-blocks' });
      card.blocks.forEach(function (b, i) { if (visBlocks.indexOf(b) >= 0) { var el = blockEl(b, i); if (el) blocksEl.appendChild(el); } });
      wrap.appendChild(blocksEl);
      var cs2 = counselResults(); if (cs2) wrap.appendChild(cs2);
      wrap.appendChild(footer());

      closeLayer();
      rootEl.textContent = '';
      rootEl.appendChild(wrap);
      var dk = dock();
      rootEl.appendChild(dk);
      /* 하단 바: 위쪽 연락 버튼이 화면에서 사라지면 나타남 */
      if (a && io) {
        var dio = new IntersectionObserver(function (es) { dk.classList.toggle('show', !es[0].isIntersecting && es[0].boundingClientRect.top < 0); });
        dio.observe(a);
        cleanup.push(function () { dio.disconnect(); });
      } else dk.classList.add('show');
      /* 첫 화면 사진이 뜨고 나면(최대 1.5초 대기) 나머지 사진을 미리 받아 둠 + 안 쓰는 보관 사진 정리 */
      var st0 = store, rest = used.slice();
      var first = firstShots.map(function (id) { return st0.url(id, 'full').catch(function () {}); });
      var warmed = false;
      function warm() { if (warmed || st0 !== store) return; warmed = true; st0.warm(rest); st0.prune(rest); }
      Promise.race([Promise.all(first), new Promise(function (r) { setTimeout(r, 1500); })]).then(function () {
        if (root.requestIdleCallback) root.requestIdleCallback(warm, { timeout: 1200 }); else setTimeout(warm, 200);
      });
    }

    card = MP.normalize(input);
    draw();
    var api = {
      update: function (next) { card = MP.normalize(next); draw(); },
      destroy: function () { cleanup.forEach(function (f) { f(); }); closeLayer(); if (store) store.destroy(); rootEl.textContent = ''; },
      vcard: vcardText,
      card: function () { return card; },
      root: rootEl,
      opts: opts
    };
    if (!opts.preview) {                                   // 편집기가 고칠 화면
      MP.current = api;
      if (MP.__checkEdit) setTimeout(MP.__checkEdit, 0);
      if (MP.__checkInstall) setTimeout(MP.__checkInstall, 0);
      if (MP.__checkSurvey) setTimeout(MP.__checkSurvey, 0);
    }
    return api;
  }

  MP.render = render;
  MP._palette = palette;
  MP._contrast = contrast;
  MP._parseMediaPost = parseMediaPost;
})(typeof globalThis !== 'undefined' ? globalThis : this);
