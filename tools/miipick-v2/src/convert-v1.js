/**
 * 미픽 v1(Firebase RTDB) → v2 변환기
 * ------------------------------------------------------------
 * convertCard(v1Card, opts) → { card, report }
 * convertSystem(v1Miipick)  → { system, report }
 *  - 결과는 반드시 MP.normalize() 를 통과한 v2 데이터
 *  - report: 옮긴 것 / 버린 것 / 사람이 확인해야 할 것 / 옮겨야 할 이미지 목록
 *  - 원본 내용(문구)은 바꾸지 않는다. 문제가 있어 보이면 report.review 에만 적는다.
 */
(function (root) {
  'use strict';
  var MP = (typeof module !== 'undefined' && module.exports) ? require('./schema.js') : root.MP;
  var str = MP._str, arr = MP._arr, isObj = MP._isObj;

  /* v1 config.businessType → v2 style.layout (근사 매핑, 보고서에 기록) */
  var LAYOUT_MAP = { type1: 'cover', type2: 'bento', type3: 'portrait', type4: 'type', type5: 'photo' };   // 그 외 → classic

  /* v1 SNS 기본 타입 → v2 links.kind */
  var SNS_KIND = { insta: 'insta', youtube: 'youtube', blog: 'blog', kakao: 'kakao', facebook: 'facebook', tiktok: 'tiktok', x: 'x', telegram: 'telegram' };

  /* 시대가 바뀌어 사실과 달라졌을 가능성이 큰 표현 (내용은 바꾸지 않고 검토 목록에만 올림) */
  var REVIEW_PATTERNS = [
    [/파이어베이스|firebase/i, 'Firebase 기반 설명 → v2는 Blogspot+GAS 구조'],
    [/결제\s*수단|카드\s*등록|구글.*결제|billing/i, '고객 카드 등록 안내 → v2는 고객 카드 등록이 필요 없음'],
    [/400\s*명|400~500/, '"일 방문자 400명 무료" 안내 → v2 기준과 다름'],
    [/영구\s*소유|소유권|법적\s*소유주/, '소유권 설명 → v2 독립형/중앙관리 정책에 맞게 확인 필요'],
    [/PWA|앱스토어/i, 'PWA 설명 → v2에서는 "홈 화면에 추가"로 단순화'],
    [/예\)/, '예시 문구(자리표시)가 남아 있음']
  ];

  function reviewText(report, where, text) {
    if (!text) return;
    REVIEW_PATTERNS.forEach(function (p) {
      if (p[0].test(text)) report.review.push(where + ' — ' + p[1]);
    });
  }

  function convertCard(v1, opts) {
    opts = opts || {};
    var report = { moved: [], dropped: [], review: [], images: [], notes: [] };
    var media = {};
    var imgSeq = 0;

    /* 이미지 등록: 원본 주소를 media 색인에 기록, 참조 id 반환 */
    function img(full, thumb, role, ratio) {
      full = MP.safeUrl(full); thumb = MP.safeUrl(thumb);
      if (!full && !thumb) return null;
      var key = 'i' + (++imgSeq).toString(36) + '_' + role;
      media[key] = { src: full || thumb, srcThumb: thumb && full ? thumb : '', thumb: !!(thumb && full), fmt: 'webp' };
      report.images.push({ id: key, role: role, src: full || thumb, srcThumb: thumb && full ? thumb : '' });
      return ratio ? { id: key, ratio: ratio } : { id: key };
    }
    function act(o) { return isObj(o) ? o.active !== false : !!o; }

    var info = isObj(v1.info) ? v1.info : {};
    var cfg = isObj(v1.config) ? v1.config : {};
    var acts = isObj(v1.actions) ? v1.actions : {};

    /* ── 프로필 ── */
    var name = str(info.displayName) || str(info.name);
    var org = str(info.displayBiz) || str(info.bizname);
    var profile = {
      name: name,
      vname: str(info.name) && str(info.name) !== name ? str(info.name) : '',
      org: org,
      title: info.job && act(info.job) ? str(info.job) : '',
      intro: str(info.displayAbout),
      slogan: str(cfg.heroSlogan),
      showSlogan: cfg.showHeroSlogan !== false && !!str(cfg.heroSlogan),
      photo: img(v1.profile && v1.profile.img, '', 'profile', '1:1'),
      cover: img(v1.hero && v1.hero.img, '', 'cover', '16:9')
    };
    report.moved.push('프로필: 이름 "' + name + '", 소속 "' + org + '"');
    if (str(info.name) && str(info.name) !== name) {
      report.notes.push('v1에 이름이 두 개 있음: 대문 이름 "' + name + '" / 연락처 이름 "' + str(info.name) + '" → 대문에는 대문 이름, 연락처 저장(vCard)에는 연락처 이름을 사용');
    }

    /* ── 스타일 ── */
    var layout = LAYOUT_MAP[cfg.businessType] || 'classic';
    var style = { layout: layout, color: cfg.themeColor || '#3b5bdb', buttons: 'grid', mode: 'light' };
    report.notes.push('대문 스타일: v1 ' + (cfg.businessType || '(없음)') + ' → v2 "' + layout + '" (근사 매핑, 편집기에서 바꿀 수 있음)');
    if (v1.pwaConfig && v1.pwaConfig.themeColor && v1.pwaConfig.themeColor !== cfg.themeColor) {
      report.notes.push('앱 아이콘 색(' + v1.pwaConfig.themeColor + ')이 테마색(' + cfg.themeColor + ')과 달랐음 → v2는 테마색 하나로 통일');
    }

    /* ── 연락처 ── */
    var contact = [];
    var order = arr(info.order).filter(function (k) { return typeof k === 'string'; });
    ['mobile', 'tel', 'fax', 'email', 'addr', 'web'].forEach(function (k) { if (order.indexOf(k) < 0) order.push(k); });
    order.forEach(function (k) {
      if (['mobile', 'tel', 'fax', 'email', 'addr', 'web'].indexOf(k) < 0) return;
      var f = info[k];
      var v = str(f);
      if (!v) return;
      contact.push({ key: k, value: k === 'mobile' || k === 'tel' || k === 'fax' ? MP.phoneDisplay(v) || v : v, show: act(f) });
    });
    arr(info.details).forEach(function (d, i) {
      if (!isObj(d) || d._empty) return;
      if (!str(d.label) && !str(d.val)) return;
      contact.push({ key: 'custom', label: str(d.label), value: str(d.val), show: d.active !== false });
    });
    report.moved.push('연락처 ' + contact.length + '줄 (숨김 ' + contact.filter(function (c) { return !c.show; }).length + '줄 포함)');

    /* ── 연락 버튼 ── */
    var actions = [];
    function pushAct(type, a, fallbackLabel) {
      if (!isObj(a)) return;
      var v = str(a.val);
      if (!v) { if (a.active) report.dropped.push('연락 버튼 "' + (str(a.name) || fallbackLabel) + '": 값이 비어 있음'); return; }
      if (type === 'kakao' && !MP.safeUrl(v)) {
        report.dropped.push('카카오 버튼: "' + v + '"는 링크가 아님(카카오 ID는 링크로 열 수 없음) → 오픈채팅/채널 주소 필요');
        return;
      }
      if (type === 'link' && /open\.kakao\.com|pf\.kakao\.com/.test(v)) type = 'kakao';
      actions.push({ type: type, label: str(a.name) || fallbackLabel, value: v, show: a.active !== false });
    }
    pushAct('tel', acts.tel, '전화');
    pushAct('sms', acts.sms, '문자');
    pushAct('kakao', acts.kakao, '카카오톡');
    pushAct('link', acts.link, '신청하기');
    actions.push({ type: 'save', label: '연락처 저장', show: true });
    report.moved.push('연락 버튼 ' + actions.length + '개 (연락처 저장 버튼 기본 추가)');

    /* ── 블록: v1 메뉴(탭) 순서를 그대로 한 페이지 순서로 ── */
    var blocks = [];
    var menu = arr(v1.menu && v1.menu.list);
    var menuName = {};
    menu.forEach(function (m) { if (isObj(m)) menuName[m.id] = { name: str(m.name), show: m.active !== false }; });

    /* 상단 고정 공지 → 맨 위 공지 블록 */
    var bn = isObj(v1.banner) ? v1.banner : {};
    var noticeItems = [];
    if (isObj(bn.fixed) && (str(bn.fixed.title) || str(bn.fixed.content))) {
      noticeItems.push({ title: str(bn.fixed.title), text: str(bn.fixed.content), url: bn.fixed.link, bg: bn.fixed.bgColor, fg: bn.fixed.textColor, show: bn.fixed.active !== false });
      reviewText(report, '공지 "' + str(bn.fixed.title).slice(0, 20) + '…"', str(bn.fixed.content));
    }
    arr(bn.list).forEach(function (b) {
      if (!isObj(b)) return;
      noticeItems.push({ title: str(b.title), text: str(b.desc) || str(b.content), url: b.link, img: img(b.imageUrl, '', 'notice'), show: b.active !== false });
      reviewText(report, '배너 "' + str(b.title).slice(0, 20) + '…"', str(b.desc));
    });
    /* 일부 v1 명함은 상단 공지를 broadcast.notice 에 저장함 (예: 이정화 심리상담연구소) */
    var bc = isObj(v1.broadcast) && isObj(v1.broadcast.notice) ? v1.broadcast.notice : null;
    if (bc && (str(bc.title) || str(bc.content))) {
      noticeItems.push({ title: str(bc.title), text: str(bc.content), url: bc.link, bg: bc.bgColor, fg: bc.textColor, show: bc.active !== false });
      reviewText(report, '공지 "' + str(bc.title).slice(0, 20) + '…"', str(bc.content));
    }
    if (noticeItems.length) blocks.push({ type: 'notice', title: '공지', pinned: true, items: noticeItems });

    var builders = {
      info: function (title, show) {
        var about = str(info.about);
        if (about) blocks.push({ type: 'about', title: title || '소개', show: show && act(info.about), items: [{ text: about }] });
      },
      services: function (title, show) {
        var items = arr(v1.services).map(function (s) {
          if (!isObj(s)) return null;
          reviewText(report, '상품 "' + str(s.name) + '"', str(s.desc));
          return { name: str(s.name), price: str(s.price), text: str(s.desc), img: img(s.img, s.thumb, 'menu'), show: s.active !== false };
        }).filter(Boolean);
        if (items.length) blocks.push({ type: 'menu', title: title || '상품', show: show, items: items });
      },
      gallery: function (title, show) {
        var items = arr(v1.gallery).map(function (g) {
          if (!isObj(g)) return null;
          return { img: img(g.img, g.thumb, 'gallery'), title: str(g.t), text: str(g.c), show: g.active !== false };
        }).filter(Boolean);
        if (items.length) blocks.push({ type: 'gallery', title: title || '갤러리', show: show, items: items });
      },
      sns: function (title, show) {
        var src = isObj(v1.sns) && Array.isArray(v1.sns.orderedList) ? v1.sns.orderedList : arr(v1.sns);
        var seen = {}, placeholders = 0;
        var items = src.map(function (s) {
          if (!isObj(s) || s._empty) return null;
          var url = MP.safeUrl(s.val);
          if (!url) { if (str(s.val) === '#' || !str(s.val)) placeholders++; return null; }
          var key = (s.rowId || '') + '|' + url;
          if (seen[key]) return null;
          seen[key] = 1;
          return { kind: SNS_KIND[s.type] || 'web', title: str(s.name) || str(s.label), url: url, img: img(s.img, '', 'link', '1:1'), show: s.active !== false };
        }).filter(Boolean);
        if (placeholders) report.dropped.push('SNS 링크 ' + placeholders + '개: 주소가 "#" 또는 비어 있는 자리표시');
        if (items.length) blocks.push({ type: 'links', title: title || '링크', show: show, items: items });
      },
      etc: function (title, show) {
        var items = [];
        var ratio = 'auto';
        arr(v1.etc).forEach(function (e) {
          if (!isObj(e)) return;
          var r = e.type === 'img-11' ? '1:1' : e.type === 'img-43' ? '4:3' : 'auto';
          if (ratio === 'auto') ratio = r;
          var fields = arr(e.fields).filter(isObj);
          var t = fields.map(function (f) { return str(f.t); }).filter(Boolean).join(' · ');
          var c = fields.map(function (f) { return str(f.c); }).filter(Boolean).join('\n\n');
          reviewText(report, '기타 "' + t.slice(0, 20) + '…"', c);
          items.push({ img: img(e.img, e.thumb, 'custom', r), title: t, text: c, url: e.url, show: e.active !== false });
        });
        if (items.length) blocks.push({ type: 'custom', title: title || '더보기', show: show, ratio: ratio, items: items });
      },
      event: function (title, show) {
        var items = arr(v1.event).map(function (e) {
          if (!isObj(e)) return null;
          var url = MP.safeUrl(e.val) || MP.safeUrl(e.desc);
          var isVideo = /youtu\.?be/.test(url);
          if (isVideo) {
            blocks.push({ type: 'video', title: str(e.name) || '영상', show: show && e.active !== false, items: [{ url: url, title: str(e.name) }] });
            return null;
          }
          return { title: str(e.name), text: str(e.desc), img: img(e.img, e.thumb, 'event'), url: url, show: e.active !== false };
        }).filter(Boolean);
        if (items.length) blocks.push({ type: 'event', title: title || '이벤트', show: show, items: items });
      },
      guide: function (title, show) {
        var items = arr(v1.guide).map(function (g) {
          if (!isObj(g)) return null;
          var t = str(g.title), c = str(g.content);
          if ((t === '제목 입력' || !t) && /^예\)/.test(c)) return null;          // 자리표시
          return { q: t, a: c, show: g.active !== false };
        }).filter(Boolean);
        var placeholders = arr(v1.guide).length - items.length;
        if (placeholders) report.dropped.push('이용안내 ' + placeholders + '개: "제목 입력 / 예)…" 자리표시');
        if (items.length) blocks.push({ type: 'faq', title: title || '이용안내', show: show, items: items });
      }
    };

    var done = {};
    menu.concat(['info', 'services', 'gallery', 'sns', 'etc', 'event', 'guide'].map(function (k) { return { id: k }; }))
      .forEach(function (m) {
        if (!isObj(m) || done[m.id] || !builders[m.id]) return;
        done[m.id] = 1;
        var meta = menuName[m.id] || { name: '', show: true };
        builders[m.id](meta.name, meta.show);
      });
    if (cfg.defaultMenuId) report.notes.push('v1 첫 화면 탭 "' + cfg.defaultMenuId + '" → v2는 한 페이지 스크롤이라 사용 안 함 (필요하면 해당 칸을 위로 옮기면 됨)');

    /* 비어 있던 v1 항목 기록 */
    ['career', 'education', 'hashtags', 'spec'].forEach(function (k) {
      if (v1[k] !== undefined) report.dropped.push('v1 "' + k + '": 비어 있음(_empty)');
    });
    if (isObj(v1.popup) && !str(v1.popup.img)) report.dropped.push('팝업: 꺼져 있고 이미지 없음');

    /* ── 공유·앱 ── */
    var u = isObj(v1.utility) ? v1.utility : {};
    var pwa = isObj(v1.pwaConfig) ? v1.pwaConfig : {};
    var share = {
      save: u.contact !== false, qr: u.qr !== false, copy: u.copy !== false, homescreen: u.app !== false,
      appName: (/^miipick 미픽$/.test(str(pwa.name)) ? '' : str(pwa.name)), appShort: (/^미픽$/.test(str(pwa.shortName)) ? '' : str(pwa.shortName)), appIcon: img(pwa.icon, '', 'appicon', '1:1')
    };

    /* 블록 id 고정 (변환을 다시 돌려도 같은 결과) */
    blocks.forEach(function (b, i) { b.id = 'b' + (i + 1); });

    var raw = {
      id: opts.id, plan: opts.plan || 'free', industry: opts.industry || 'personal',
      profile: profile, style: style, contact: contact, actions: actions,
      blocks: blocks, share: share, seo: { index: !!opts.index }, media: media,
      updatedAt: opts.now || ''
    };
    var card = MP.normalize(raw);

    /* 정규화로 빠진 것 보고 */
    var before = blocks.reduce(function (n, b) { return n + b.items.length; }, 0);
    var after = card.blocks.reduce(function (n, b) { return n + b.items.length; }, 0);
    if (before !== after) report.dropped.push('정규화 과정에서 빈 항목 ' + (before - after) + '개 제거');
    report.moved.push('칸(블록) ' + card.blocks.length + '개: ' + card.blocks.map(function (b) {
      return b.type + '"' + b.title + '"(' + b.items.length + ')' + (b.show ? '' : '[숨김]');
    }).join(', '));
    report.images = report.images.filter(function (im) { return !!card.media[im.id]; });
    return { card: card, report: report };
  }

  /* 중앙 공지·광고 (miipick 노드) → system */
  function convertSystem(v1) {
    var report = { moved: [], dropped: [], review: [], images: [], notes: [] };
    v1 = isObj(v1) ? v1 : {};
    function one(o, kind) {
      if (!isObj(o)) return null;
      var out = {
        show: o.active === true, kind: kind,
        title: str(o.title, 120), text: str(o.content || o.desc, 2000), url: MP.safeUrl(o.link),
        bg: MP.color(o.bgColor, ''), fg: MP.color(o.textColor, ''),
        start: str(o.startAt, 25), end: str(o.endAt, 25), imgSrc: MP.safeUrl(o.imageUrl)
      };
      if (out.end && out.end < new Date().toISOString().slice(0, 16)) report.notes.push(kind + ' "' + out.title + '": 종료일(' + out.end + ')이 지남 → 꺼진 상태로 이전');
      if (out.end && out.end < new Date().toISOString().slice(0, 16)) out.show = false;
      if (out.imgSrc) report.images.push({ id: 'sys_' + kind, role: kind, src: out.imgSrc });
      return out;
    }
    var system = { v: 2, notice: one(v1.notice, 'notice'), ad: one(v1.ads, 'ad') };
    report.moved.push('중앙 공지 1건, 중앙 광고 1건');
    return { system: system, report: report };
  }

  var API = { convertCard: convertCard, convertSystem: convertSystem };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.MPConvert = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
