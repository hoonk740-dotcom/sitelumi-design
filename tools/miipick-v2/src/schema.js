/**
 * 미픽 v2 · 데이터 구조(스키마) + 정규화
 * ------------------------------------------------------------
 * 모든 저장·표시는 반드시 MP.normalize() 를 거친다.
 *  - 모르는 필드는 버리고, 빠진 필드는 기본값으로 채운다.
 *  - 문자열 길이 제한, 링크 안전성 검사(safeUrl), 빈 항목 제거.
 *  - 브라우저 / GAS / Node 어디서나 같은 코드로 동작 (외부 의존성 없음).
 */
(function (root) {
  'use strict';

  var VERSION = 2;

  /* ───── 허용 값 ───── */
  var LAYOUTS = ['classic', 'cover', 'photo', 'portrait', 'bento', 'paper', 'type'];   // 대문 스타일 7종
  var BUTTON_STYLES = ['grid', 'list', 'tile'];
  var PHOTO_SHAPES = ['rounded', 'circle', 'square'];          // 사진 모양 (기본: 모서리 둥근 정사각)
  var BUTTON_SHAPES = ['rounded', 'pill', 'square'];
  var SURFACES = ['line', 'shadow', 'fill'];                   // 카드 표면: 얇은 선 / 그림자 / 색 채움
  var BGS = ['white', 'gray', 'tint'];                         // 바탕색

  /* 사진 틀 정의 — 편집기의 '사진 맞추기' 가이드와 명함 화면이 같은 값을 씀 (정확히 일치하는 근거)
     ratio: 가로/세로, show: 해당 대문에서 그 사진을 쓰는지 */
  var FRAMES = {
    classic:  { photo: '1:1', cover: null },
    cover:    { photo: '1:1', cover: '16:9' },
    photo:    { photo: null,  cover: '4:5' },
    portrait: { photo: '3:4', cover: null },
    bento:    { photo: '1:1', cover: '16:7' },
    paper:    { photo: '1:1', cover: null },
    type:     { photo: null,  cover: null }
  };
  function frameFor(layout, role) { return (FRAMES[layout] || FRAMES.classic)[role] || null; }
  function ratioNum(r) { var p = String(r).split(':'); return (+p[0] || 1) / (+p[1] || 1); }
  /* 맞춤 영역 [x,y,w,h] → 틀 안에서 사진을 놓을 위치 (가이드와 명함이 이 함수 하나를 같이 씀)
     틀 비율과 영역 비율이 같으므로: 너비 = 100/w %, 왼쪽 = -x/w %, 위 = -y/h % (틀 높이 기준) */
  function cropStyle(rect) {
    var x = rect[0], y = rect[1], w = rect[2], h = rect[3];
    return { width: (100 / w) + '%', left: (-x / w * 100) + '%', top: (-y / h * 100) + '%' };
  }
  /* 원본 크기와 틀 비율로 '가운데 꽉 채움' 기본 영역 계산 */
  function centerCrop(imgW, imgH, ratio) {
    var a = ratioNum(ratio), ia = imgW / imgH;
    if (ia > a) { var w = a / ia; return [(1 - w) / 2, 0, w, 1]; }
    var h = ia / a; return [0, (1 - h) / 2, 1, h];
  }
  var MODES = ['light', 'dark', 'auto'];
  var PLANS = ['free', 'indie', 'managed'];
  var ACTION_TYPES = ['tel', 'sms', 'kakao', 'link', 'map', 'email', 'save', 'share', 'pay'];
  var CONTACT_KEYS = ['mobile', 'tel', 'fax', 'email', 'addr', 'web'];
  var BLOCK_TYPES = ['about', 'info', 'notice', 'menu', 'gallery', 'links', 'custom', 'event', 'faq', 'hours', 'video', 'form'];
  var IMG_RATIOS = ['1:1', '4:3', '3:4', '16:9', 'auto'];

  var LIMITS = {
    name: 40, title: 40, org: 60, slogan: 60, intro: 200,
    label: 30, short: 120, long: 5000, url: 1000,
    blocks: 30, items: 60, actions: 8, contacts: 20
  };

  /* ───── 기본 유틸 ───── */
  function isObj(o) { return o !== null && typeof o === 'object' && !Array.isArray(o); }
  function arr(a) { return Array.isArray(a) ? a : (isObj(a) ? Object.keys(a).map(function (k) { return a[k]; }) : []); }
  function str(v, max) {
    if (v === null || v === undefined) return '';
    if (isObj(v) && v.val !== undefined) v = v.val;            // v1의 {val, active} 형태 흡수
    var s = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (s === '#') return '';                                   // v1 자리표시값
    return max ? s.slice(0, max) : s;
  }
  function bool(v, dflt) { return v === undefined || v === null ? !!dflt : v === true || v === 'true' || v === 1; }
  function oneOf(v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; }
  function color(v, dflt) {
    var s = str(v, 9);
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
    return dflt;
  }
  function id(v, prefix) {
    var s = str(v, 40).replace(/[^A-Za-z0-9_-]/g, '');
    return s || (prefix || 'x') + Math.random().toString(36).slice(2, 10);
  }

  /** 링크 안전 검사: 허용 스킴만 통과, 'www.' 로 시작하면 https 보정, 그 외는 '' */
  function safeUrl(v) {
    var s = str(v, LIMITS.url);
    if (!s) return '';
    if (/^www\./i.test(s)) s = 'https://' + s;
    if (/^(https?:\/\/)[^\s<>"']+$/i.test(s)) return s;
    if (/^(tel|sms):\+?[0-9\-]{3,20}(\?[^\s<>"']*)?$/i.test(s)) return s;
    if (/^mailto:[^\s<>"']+@[^\s<>"']+$/i.test(s)) return s;
    return '';
  }
  function phone(v) {
    var d = str(v, 30).replace(/[^0-9+]/g, '');
    return d.length >= 7 ? d : '';
  }
  /** 화면 표시용 전화번호 (010-1234-5678 형태) */
  function phoneDisplay(v) {
    var d = phone(v);
    if (/^1[5-9]\d{6}$/.test(d)) return d.replace(/^(\d{4})(\d{4})$/, '$1-$2');                 // 1588-1234
    if (/^050\d{8,9}$/.test(d)) return d.replace(/^(050\d)(\d{3,4})(\d{4})$/, '$1-$2-$3');      // 0505-686-3000
    if (/^02\d{7,8}$/.test(d)) return d.replace(/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3');
    if (/^0\d{9,10}$/.test(d)) return d.replace(/^(0\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3');
    if (/^0\d{3}\d{3,4}\d{4}$/.test(d)) return d.replace(/^(0\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
    return d;
  }

  /* ───── 이미지 참조 ─────
     데이터에는 이미지 id 만 둔다. 실제 바이트는 media 색인 → 사진 글(post)에 있다. */
  /* 사진 맞춤 영역: 비율별로 원본에서 보여줄 사각형 [x, y, w, h] (0~1). 편집기 가이드에서 정함 */
  function cropMap(c) {
    var out = {};
    if (!isObj(c)) return out;
    Object.keys(c).forEach(function (k) {
      if (!/^\d{1,2}:\d{1,2}$/.test(k) || !Array.isArray(c[k]) || c[k].length !== 4) return;
      var r = c[k].map(Number);
      if (r.some(function (n) { return !isFinite(n); })) return;
      var w = Math.min(1, Math.max(0.01, r[2])), h = Math.min(1, Math.max(0.01, r[3]));
      var x = Math.min(1 - w, Math.max(0, r[0])), y = Math.min(1 - h, Math.max(0, r[1]));
      out[k] = [x, y, w, h].map(function (n) { return Math.round(n * 1e5) / 1e5; });
    });
    return out;
  }
  function imgRef(v) {
    if (!v) return null;
    if (typeof v === 'string') return { id: id(v, 'img_') };
    if (isObj(v) && v.id) {
      var r = { id: id(v.id, 'img_'), ratio: oneOf(v.ratio, IMG_RATIOS, 'auto'), alt: str(v.alt, LIMITS.short) };
      var c = cropMap(v.crop);
      if (Object.keys(c).length) r.crop = c;
      return r;
    }
    return null;
  }
  function mediaEntry(m) {
    if (!isObj(m)) return null;
    var e = {
      post: str(m.post, 40),                 // 사진 글 키(p1, p2…) — 이전 전에는 비어 있음
      w: Math.max(0, Math.round(Number(m.w) || 0)),
      h: Math.max(0, Math.round(Number(m.h) || 0)),
      fmt: oneOf(m.fmt, ['webp', 'jpeg', 'png'], 'webp'),
      thumb: !!m.thumb,                      // 작은 사진 변형 존재 여부
      hash: str(m.hash || (typeof m.h === 'string' && !/^\d+$/.test(m.h) ? m.h : ''), 16).replace(/[^A-Za-z0-9]/g, ''),   // 내용 지문(캐시 무효화용)
      lqip: str(m.lqip, 400)                 // 흐린 미리보기(아주 작은 base64)
    };
    var src = safeUrl(m.src);                // 이전용 원본 주소 (이전 완료 후 비움)
    var srcThumb = safeUrl(m.srcThumb);
    if (src) e.src = src;
    if (srcThumb) e.srcThumb = srcThumb;
    return e;
  }

  /* ───── 블록 항목 정규화 ───── */
  var ITEM = {
    about: function (it) { return { text: str(it.text, LIMITS.long) }; },
    info: function (it) {
      return { label: str(it.label, LIMITS.label), value: str(it.value, LIMITS.short), url: safeUrl(it.url) };
    },
    notice: function (it) {
      return {
        title: str(it.title, LIMITS.short), text: str(it.text, LIMITS.long), url: safeUrl(it.url),
        img: imgRef(it.img), bg: color(it.bg, ''), fg: color(it.fg, '')
      };
    },
    menu: function (it) {
      return { name: str(it.name, LIMITS.short), price: str(it.price, 40), text: str(it.text, LIMITS.long), img: imgRef(it.img), url: safeUrl(it.url) };
    },
    gallery: function (it) { return { img: imgRef(it.img), title: str(it.title, LIMITS.short), text: str(it.text, LIMITS.long) }; },
    links: function (it) {
      return { kind: oneOf(it.kind, ['web', 'insta', 'youtube', 'blog', 'kakao', 'facebook', 'tiktok', 'x', 'telegram', 'naver'], 'web'),
        title: str(it.title, LIMITS.short), url: safeUrl(it.url), img: imgRef(it.img) };
    },
    custom: function (it) {
      return { img: imgRef(it.img), title: str(it.title, LIMITS.short), text: str(it.text, LIMITS.long), url: safeUrl(it.url) };
    },
    event: function (it) {
      return { title: str(it.title, LIMITS.short), text: str(it.text, LIMITS.long), img: imgRef(it.img), url: safeUrl(it.url),
        start: str(it.start, 25), end: str(it.end, 25) };
    },
    faq: function (it) { return { q: str(it.q, LIMITS.short), a: str(it.a, LIMITS.long) }; },
    hours: function (it) {
      return { days: arr(it.days).filter(function (d) { return d >= 0 && d <= 6; }).map(Number),
        open: str(it.open, 5), close: str(it.close, 5), note: str(it.note, LIMITS.short) };
    },
    video: function (it) { return { url: safeUrl(it.url), title: str(it.title, LIMITS.short) }; },
    form: function (it) { return { label: str(it.label, LIMITS.label), kind: oneOf(it.kind, ['text', 'tel', 'textarea'], 'text') }; }
  };

  /** 비어 있는 항목인지 (이미지/주요 텍스트/링크가 하나도 없으면 빈 항목) */
  function itemIsEmpty(it) {
    return !Object.keys(it).some(function (k) {
      if (k === 'show' || k === 'kind' || k === 'bg' || k === 'fg') return false;
      var v = it[k];
      return Array.isArray(v) ? v.length : !!v;
    });
  }

  function normBlock(b) {
    if (!isObj(b)) return null;
    var type = oneOf(b.type, BLOCK_TYPES, null);
    if (!type) return null;
    var items = arr(b.items).slice(0, LIMITS.items).map(function (it) {
      if (!isObj(it)) return null;
      var n = ITEM[type](it);
      n.show = bool(it.show, true);
      return itemIsEmpty(n) ? null : n;
    }).filter(Boolean);
    var out = {
      id: id(b.id, 'b_'),
      type: type,
      title: str(b.title, LIMITS.label),
      show: bool(b.show, true),
      items: items
    };
    if (type === 'gallery' || type === 'custom' || type === 'menu') out.ratio = oneOf(b.ratio, IMG_RATIOS, 'auto');
    if (type === 'notice') out.pinned = bool(b.pinned, false);
    return out;
  }

  /* ───── 명함 전체 정규화 ───── */
  function normalize(input) {
    var d = isObj(input) ? input : {};
    var p = isObj(d.profile) ? d.profile : {};
    var s = isObj(d.style) ? d.style : {};
    var sh = isObj(d.share) ? d.share : {};

    var card = {
      v: VERSION,
      id: id(d.id, 'c'),
      plan: oneOf(d.plan, PLANS, 'free'),
      industry: str(d.industry, 30) || 'personal',
      rev: Math.max(0, Math.floor(Number(d.rev) || 0)),
      updatedAt: str(d.updatedAt, 30),

      profile: {
        name: str(p.name, LIMITS.name),
        vname: str(p.vname, LIMITS.name),       // 연락처 저장(vCard)용 실명 — 비면 name 사용
        title: str(p.title, LIMITS.title),
        org: str(p.org, LIMITS.org),
        intro: str(p.intro, LIMITS.intro),
        slogan: str(p.slogan, LIMITS.slogan),
        showSlogan: bool(p.showSlogan, false),
        photo: imgRef(p.photo),
        cover: imgRef(p.cover),
        monogram: str(p.monogram, 2)
      },

      style: {
        layout: oneOf(s.layout, LAYOUTS, 'classic'),
        color: color(s.color, '#3b5bdb'),
        palette: str(s.palette, 20),
        mode: oneOf(s.mode, MODES, 'light'),
        buttons: oneOf(s.buttons, BUTTON_STYLES, 'grid'),
        photoShape: oneOf(s.photoShape, PHOTO_SHAPES, 'rounded'),
        buttonShape: oneOf(s.buttonShape, BUTTON_SHAPES, 'rounded'),
        surface: oneOf(s.surface, SURFACES, 'line'),
        bg: oneOf(s.bg, BGS, 'white'),
        coverColor: color(s.coverColor, '')
      },

      contact: arr(d.contact).slice(0, LIMITS.contacts).map(function (c) {
        if (!isObj(c)) return null;
        var key = oneOf(c.key, CONTACT_KEYS.concat(['custom']), 'custom');
        var value = str(c.value, LIMITS.short);
        if (key === 'web') value = safeUrl(value) ? value : '';
        if (!value) return null;
        return { key: key, label: str(c.label, LIMITS.label), value: value, show: bool(c.show, true), vcard: bool(c.vcard, key !== 'custom') };
      }).filter(Boolean),

      actions: arr(d.actions).slice(0, LIMITS.actions).map(function (a) {
        if (!isObj(a)) return null;
        var type = oneOf(a.type, ACTION_TYPES, null);
        if (!type) return null;
        var v = str(a.value, LIMITS.url);
        if (type === 'tel' || type === 'sms') v = phone(v);
        else if (type === 'link' || type === 'pay' || type === 'map') v = safeUrl(v);
        else if (type === 'kakao') v = safeUrl(v) || '';
        else if (type === 'email') v = /^[^\s@<>"']+@[^\s@<>"']+$/.test(v) ? v : '';
        else v = '';                                         // save, share 는 값 없음
        if (!v && ['save', 'share'].indexOf(type) < 0) return null;
        return { type: type, label: str(a.label, 12), value: v, show: bool(a.show, true) };
      }).filter(Boolean),

      topbar: { text: str(d.topbar && d.topbar.text, 40), show: bool(d.topbar && d.topbar.show, false) },

      blocks: arr(d.blocks).slice(0, LIMITS.blocks).map(normBlock).filter(function (b) {
        return b && (b.items.length > 0 || b.type === 'form');
      }),

      share: {
        save: bool(sh.save, true), qr: bool(sh.qr, true), copy: bool(sh.copy, true),
        homescreen: bool(sh.homescreen, true),
        appName: str(sh.appName, 30), appShort: str(sh.appShort, 12), appIcon: imgRef(sh.appIcon)
      },

      seo: { index: bool(d.seo && d.seo.index, false) },

      media: {}
    };

    /* media 색인: 실제로 쓰이는 이미지만 남김 */
    var used = {};
    (function collect(o) {
      if (Array.isArray(o)) { o.forEach(collect); return; }
      if (!isObj(o)) return;
      if (o.id && Object.keys(o).every(function (k) { return ['id', 'ratio', 'alt', 'crop'].indexOf(k) >= 0; })) { used[o.id] = 1; return; }
      Object.keys(o).forEach(function (k) { collect(o[k]); });
    })([card.profile, card.blocks, card.share]);
    var media = isObj(d.media) ? d.media : {};
    Object.keys(used).forEach(function (k) {
      var e = mediaEntry(media[k]);
      if (e) card.media[k] = e;
    });
    /* 색인에 없는 이미지 참조는 끊어진 참조 → 제거 */
    (function prune(o) {
      if (Array.isArray(o)) { o.forEach(prune); return; }
      if (!isObj(o)) return;
      Object.keys(o).forEach(function (k) {
        var v = o[k];
        if (isObj(v) && v.id && !card.media[v.id] && Object.keys(v).every(function (x) { return ['id', 'ratio', 'alt', 'crop'].indexOf(x) >= 0; })) o[k] = null;
        else prune(v);
      });
    })([card.profile, card.blocks, card.share]);
    return card;
  }

  /** 명함 완성도 (0~100) 와 다음 할 일 한 가지 */
  function completeness(card) {
    var checks = [
      [!!card.profile.name, '이름을 넣어주세요'],
      [!!(card.profile.photo || card.profile.monogram), '내 사진을 넣거나 이름 동그라미를 정해주세요'],
      [card.actions.some(function (a) { return a.show && (a.type === 'tel' || a.type === 'sms' || a.type === 'kakao'); }), '연락 버튼을 하나 이상 켜주세요'],
      [card.contact.some(function (c) { return c.show; }), '연락처 정보를 넣어주세요'],
      [!!card.profile.intro || card.blocks.some(function (b) { return b.type === 'about'; }), '한 줄 소개를 넣어주세요'],
      [card.blocks.filter(function (b) { return b.show; }).length >= 2, '칸을 하나 더 추가해 보세요'],
      [!frameFor(card.style.layout, 'cover') || !!card.profile.cover, '대문 사진을 넣으면 더 눈에 띄어요']
    ];
    var ok = checks.filter(function (c) { return c[0]; }).length;
    var next = checks.filter(function (c) { return !c[0]; })[0];
    return { score: Math.round(ok / checks.length * 100), next: next ? next[1] : '' };
  }

  var MP = {
    VERSION: VERSION, LAYOUTS: LAYOUTS, BUTTON_STYLES: BUTTON_STYLES, ACTION_TYPES: ACTION_TYPES,
    PHOTO_SHAPES: PHOTO_SHAPES, BUTTON_SHAPES: BUTTON_SHAPES, SURFACES: SURFACES, BGS: BGS,
    FRAMES: FRAMES, frameFor: frameFor, ratioNum: ratioNum, cropMap: cropMap, cropStyle: cropStyle, centerCrop: centerCrop,
    CONTACT_KEYS: CONTACT_KEYS, BLOCK_TYPES: BLOCK_TYPES, LIMITS: LIMITS,
    normalize: normalize, safeUrl: safeUrl, phone: phone, phoneDisplay: phoneDisplay, color: color,
    completeness: completeness, _str: str, _arr: arr, _isObj: isObj
  };

  /* 항상 전역 MP 에도 등록 (페이지에 다른 스크립트가 module 을 만들어 둬도 깨지지 않게) */
  root.MP = Object.assign(root.MP || {}, MP);
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MP;
})(typeof globalThis !== 'undefined' ? globalThis : this);
