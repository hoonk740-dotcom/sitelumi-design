/**
 * 미픽 v2 · 명함 편집기 (Phase 3)
 * ------------------------------------------------------------
 * MP.Editor.open(view)  view = MP.render() 가 돌려준 화면 (MP.current)
 *  - 명함 화면 그대로 위에서 고침: 고칠 곳을 누르거나 아래 메뉴(기본정보·연락 버튼·연락처·꾸미기·칸 목록)
 *  - 바꾸는 즉시 명함에 미리 보임, [저장]을 눌러야 실제로 저장
 *  - 로그인: 휴대폰 번호 + 비밀번호 4자리 이상 (Firebase), 저장: GAS(MP.API)가 주인 확인 후 Blogspot 페이지에 기록
 *  - 사진: 휴대폰에서 줄여서(웹용 압축) 보내고, 프로필·대문 사진은 '사진 맞추기'로 위치 지정
 */
(function (root) {
  'use strict';
  var MP = root.MP, doc = document;
  var S = null;                                     // 열려 있는 편집 상태
  var AUTH_KEY = 'mp:auth';

  /* ───────── 작은 도구 ───────── */
  function h(tag, a, kids) {
    var el = doc.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { el.style.setProperty(s, v[s]); });
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return el;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function cfg() { return root.MP_CONFIG || {}; }
  function rid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    tap: '<path d="M8 13V5a2 2 0 1 1 4 0v6l5 1.2a2 2 0 0 1 1.5 2.3L17.6 20H9.5L6 15.5a1.8 1.8 0 0 1 2.7-2.3z"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8-.5-1.1.2-2.2 1.4-2.2H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>',
    crop: '<path d="M6 2v16h16M2 6h16v16"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  function icon(n) {
    var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'mpe-ic'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[n] || '';
    return s;
  }
  function toast(msg, ms) {
    var t = h('div', { class: 'mpe-toast', role: 'status', text: msg });
    doc.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('in'); });
    setTimeout(function () { t.classList.remove('in'); setTimeout(function () { t.remove(); }, 300); }, ms || 2600);
  }

  /* ───────── 로그인 (Firebase, 휴대폰 번호 + 비밀번호 4자리 이상) ───────── */
  function authGet() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } }
  function authSet(a) { try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) {} }
  function fbMsg(code) {
    code = String(code || '');
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/.test(code)) return '휴대폰 번호나 비밀번호가 맞지 않아요.';
    if (/TOO_MANY_ATTEMPTS/.test(code)) return '여러 번 틀려서 잠시 막혔어요. 몇 분 뒤에 다시 해 주세요.';
    if (/USER_DISABLED/.test(code)) return '사용이 중지된 계정이에요. 고객센터에 문의해 주세요.';
    if (/API_KEY|REFERER|PERMISSION/.test(code)) return '이 주소에서는 로그인이 허용되지 않았어요. 관리자에게 알려 주세요.';
    return '로그인하지 못했어요. (' + code + ')';
  }
  function login(phone, pin) {
    return MP.fbSignIn(cfg().fbKey, phone, pin).then(null, function () { throw new Error('인터넷 연결을 확인해 주세요.'); })
      .then(function (j) {
        if (j.error) throw new Error(fbMsg(j.error.message));
        var a = { uid: j.localId, id: j.idToken, rt: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000, phone: phone };
        authSet(a);
        return a.id;
      });
  }
  function token() {
    var a = authGet();
    if (!a || !a.rt) return Promise.resolve(null);
    if (a.exp - Date.now() > 120000) return Promise.resolve(a.id);
    return fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(cfg().fbKey), {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.id_token) { authSet(null); return null; }
      a.id = j.id_token; a.rt = j.refresh_token || a.rt; a.exp = Date.now() + (+j.expires_in || 3600) * 1000;
      authSet(a);
      return a.id;
    }).catch(function () { return null; });
  }
  function api(req) {
    if (!MP.API) return Promise.reject(new Error('저장 주소가 설정되지 않았어요. 관리자에게 알려 주세요.'));
    return fetch(MP.API, { method: 'POST', body: JSON.stringify(req) })     // text/plain → 사전 요청 없이 GAS 로
      .then(function (r) { return r.json(); }, function () { throw new Error('인터넷 연결을 확인해 주세요.'); });
  }
  function apiOk(req) {   /* 실패면 오류로 (예전 서버에 없는 기능이면 안내) */
    return api(req).then(function (r) {
      if (r && r.ok) return r;
      var e = new Error(r && r.code === 'BAD_ACTION' ? '이 명함은 아직 이 기능을 쓸 수 없어요. 명함을 만든 곳에 알려 주세요.' : (r && r.msg) || '처리하지 못했어요.');
      e.code = r && r.code; throw e;
    });
  }
  function pinBad(n) {
    if (n.length < 4 || n.length > 20) return '비밀번호는 4~20자로 정해 주세요.';
    if (/^(.)\1+$/.test(n) || '0123456789'.indexOf(n) >= 0) return '1111, 1234 같은 쉬운 번호는 쓸 수 없어요.';
    return '';
  }

  /* ───────── 사진: 줄이기·압축 ───────── */
  var WEBP = (function () {
    try { var c = doc.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; }
  })();
  var MIME = { w: 'image/webp', j: 'image/jpeg', p: 'image/png' };
  function loadImg(src) {
    return new Promise(function (res, rej) {
      var i = new Image();
      i.onload = function () { res(i); };
      i.onerror = function () { rej(new Error('이 사진은 열 수 없어요. 다른 사진을 골라 주세요.')); };
      i.src = src;
    });
  }
  function encode(img, max, q) {
    var W = img.naturalWidth, H = img.naturalHeight, s = Math.min(1, max / Math.max(W, H));
    var w = Math.max(1, Math.round(W * s)), hh = Math.max(1, Math.round(H * s));
    var c = doc.createElement('canvas'); c.width = w; c.height = hh;
    var x = c.getContext('2d');
    if (!WEBP) { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, hh); }
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, w, hh);
    var d = c.toDataURL(WEBP ? 'image/webp' : 'image/jpeg', q);
    return { b64: d.slice(d.indexOf(',') + 1), w: w, h: hh, fmt: WEBP ? 'w' : 'j' };
  }
  /* 흐린 미리보기(LQIP): 16px 아주 작은 사진 → 명함 데이터에 함께 저장, 첫 방문에도 사진 자리가 바로 보임 */
  function lqipOf(img) {
    try {
      var W = img.naturalWidth, H = img.naturalHeight, s = 16 / Math.max(W, H);
      var w = Math.max(1, Math.round(W * s)), hh = Math.max(1, Math.round(H * s));
      var c = doc.createElement('canvas'); c.width = w; c.height = hh;
      var x = c.getContext('2d'); x.drawImage(img, 0, 0, w, hh);
      var d = c.toDataURL(WEBP ? 'image/webp' : 'image/jpeg', 0.5);
      return d.length <= 400 ? d : '';
    } catch (e) { return ''; }
  }
  function fillLqip(card) {
    var miss = Object.keys(card.media || {}).filter(function (id) { return !card.media[id].lqip; });
    if (!miss.length) return Promise.resolve();
    var jobs = miss.map(function (id) {
      return imageUrl(id).then(loadImg).then(function (img) { var q = lqipOf(img); if (q) card.media[id].lqip = q; }).catch(function () {});
    });
    return Promise.race([Promise.all(jobs), new Promise(function (r) { setTimeout(r, 6000); })]);
  }
  function b64Url(b64, mime) {
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([u], { type: mime }));
  }
  /** 고른 파일 → 큰 사진(최대 1280px) + 작은 사진(480px) → 편집 중 목록에 등록, { id, url } */
  function prepare(file) {
    if (!file || !/^image\//.test(file.type || 'image/')) return Promise.reject(new Error('사진 파일만 넣을 수 있어요.'));
    if (file.size > 40 * 1024 * 1024) return Promise.reject(new Error('사진이 너무 커요 (40MB 이하).'));
    var src = URL.createObjectURL(file);
    return loadImg(src).then(function (img) {
      var full = encode(img, 1280, 0.82), n = 0;
      while (full.b64.length > 650000 && n++ < 4) full = encode(img, Math.round(1280 * Math.pow(0.82, n)), 0.76);
      var th = encode(img, 480, 0.72);
      var lq = lqipOf(img);
      URL.revokeObjectURL(src);
      var id = rid('n');
      S.pending[id] = { f: full.b64, t: th.b64, fmt: full.fmt, w: full.w, h: full.h };
      MP.__pend[id + '.f'] = b64Url(full.b64, MIME[full.fmt]);
      MP.__pend[id + '.t'] = b64Url(th.b64, MIME[full.fmt]);
      S.draft.media[id] = { post: '', w: full.w, h: full.h, fmt: full.fmt === 'w' ? 'webp' : 'jpeg', thumb: true, lqip: lq };
      return { id: id, url: MP.__pend[id + '.f'] };
    }, function (e) { URL.revokeObjectURL(src); throw e; });
  }
  function dropPending(id) {
    delete S.pending[id]; delete S.draft.media[id];
    ['.f', '.t'].forEach(function (v) { var u = MP.__pend[id + v]; if (u) { URL.revokeObjectURL(u); delete MP.__pend[id + v]; } });
  }
  /** 저장돼 있는 사진의 주소 (다시 맞추기·미리보기용) */
  var pageCache = {};
  function imageUrl(id) {
    if (MP.__pend[id + '.f']) return Promise.resolve(MP.__pend[id + '.f']);
    var m = (S.draft.media || {})[id] || (S.orig.media || {})[id];
    if (!m) return Promise.reject(new Error('NO_MEDIA'));
    if (!m.post) return m.src ? Promise.resolve(m.src) : Promise.reject(new Error('NO_SRC'));
    var kind = cfg().store === 'posts' ? 'posts' : 'pages';
    if (!pageCache[m.post]) pageCache[m.post] = fetch('/feeds/' + kind + '/default/' + encodeURIComponent(m.post) + '?alt=json&t=' + Date.now(), { credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (j) { return MP._parseMediaPost((j.entry && j.entry.content && j.entry.content.$t) || ''); })
      .catch(function (e) { delete pageCache[m.post]; throw e; });
    return pageCache[m.post].then(function (map) {
      var e = map[id + '.f'] || map[id + '.t'];
      if (!e) throw new Error('NOT_FOUND');
      return (MP.__pend[id + '.f'] = b64Url(e.b64, MIME[e.fmt] || 'image/webp'));
    });
  }
  function pickFiles(multiple) {
    return new Promise(function (res) {
      var inp = h('input', { type: 'file', accept: 'image/*', style: { position: 'fixed', left: '-9999px' } });
      if (multiple) inp.multiple = true;
      inp.addEventListener('change', function () { var f = Array.prototype.slice.call(inp.files || []); inp.remove(); res(f); });
      doc.body.appendChild(inp);
      inp.click();
    });
  }

  /* ───────── 이름표 ───────── */
  var LAYOUT_NAMES = [['classic', '기본'], ['cover', '커버'], ['photo', '사진 가득'], ['portrait', '세로 사진'], ['bento', '타일'], ['paper', '종이 카드'], ['type', '글자만']];
  var ACTION_NAMES = { tel: '전화', sms: '문자', kakao: '카카오톡', link: '링크', map: '길찾기', email: '이메일', save: '연락처 저장', share: '공유', pay: '송금·결제' };
  var ACTION_HINT = { tel: '010-1234-5678', sms: '010-1234-5678', kakao: 'https://open.kakao.com/… 또는 https://pf.kakao.com/…', link: 'https://…', map: '네이버·카카오 지도에서 [공유 › 링크 복사] 한 주소', email: 'name@example.com', pay: '송금·결제 링크 https://…' };
  var CONTACT_NAMES = { mobile: '휴대폰', tel: '전화', fax: '팩스', email: '이메일', addr: '주소', web: '홈페이지', custom: '직접 입력' };
  var CONTACT_HINT = { mobile: '010-1234-5678', tel: '02-123-4567', fax: '02-123-4568', email: 'name@example.com', addr: '도로명 주소', web: 'https://…', custom: '내용' };
  var BLOCK_INFO = {
    about: ['소개', '나·가게를 소개하는 글'], info: ['기본 정보', '주차·영업 등 한 줄 정보'], notice: ['소식·공지', '알림, 새 소식'],
    menu: ['메뉴·상품', '가격이 있는 목록'], gallery: ['사진첩', '사진 여러 장'], links: ['링크·SNS', '인스타·유튜브·블로그'],
    custom: ['자유 칸', '사진+글 자유롭게'], event: ['행사·이벤트', '기간이 있는 행사'], faq: ['자주 묻는 질문', '질문과 답'],
    hours: ['영업시간', '요일별 여는 시간'], video: ['동영상', '유튜브 영상'], form: ['상담 신청', '손님이 남기는 문의']
  };
  var LINK_KINDS = [['web', '웹사이트'], ['insta', '인스타그램'], ['youtube', '유튜브'], ['blog', '블로그'], ['naver', '네이버'], ['kakao', '카카오'], ['facebook', '페이스북'], ['tiktok', '틱톡'], ['x', 'X(트위터)'], ['telegram', '텔레그램']];
  var FIELDS = {
    about: [['text', '소개 글', 'multi']],
    info: [['label', '항목 이름 (예: 주차)'], ['value', '내용 (예: 건물 뒤 무료)'], ['url', '링크 (선택)', 'url']],
    notice: [['title', '제목'], ['text', '내용', 'multi'], ['img', '사진 (선택)', 'img'], ['url', '링크 (선택)', 'url']],
    menu: [['name', '이름'], ['price', '가격 (예: 12,000원)'], ['text', '설명 (선택)', 'multi'], ['img', '사진 (선택)', 'img'], ['url', '링크 (선택)', 'url']],
    gallery: [['img', '사진', 'img'], ['title', '제목 (선택)'], ['text', '설명 (선택)', 'multi']],
    links: [['kind', '종류', 'kind'], ['title', '이름 (예: 우리 가게 인스타)'], ['url', '주소', 'url']],
    custom: [['img', '사진 (선택)', 'img'], ['title', '제목'], ['text', '내용', 'multi'], ['url', '링크 (선택)', 'url']],
    event: [['title', '제목'], ['text', '내용', 'multi'], ['start', '시작일', 'date'], ['end', '종료일', 'date'], ['img', '사진 (선택)', 'img'], ['url', '링크 (선택)', 'url']],
    faq: [['q', '질문'], ['a', '답변', 'multi']],
    hours: [['days', '요일', 'days'], ['open', '여는 시간', 'time'], ['close', '닫는 시간', 'time'], ['note', '메모 (선택, 예: 브레이크 15~17시)']],
    video: [['url', '유튜브 주소', 'url'], ['title', '제목 (선택)']],
    form: [['label', '물어볼 내용 (예: 연락처)'], ['kind', '입력 방식', 'formkind']]
  };
  var COLORS = ['#3b5bdb', '#1c7ed6', '#1098ad', '#0ca678', '#2f9e44', '#f59f00', '#f76707', '#e03131', '#d6336c', '#ae3ec9', '#7048e8', '#495057', '#111318'];
  function newItem(type) {
    if (type === 'hours') return { days: [1, 2, 3, 4, 5], open: '09:00', close: '18:00', note: '', show: true };
    if (type === 'form') return { label: '', kind: 'text', show: true };
    if (type === 'links') return { kind: 'web', title: '', url: '', show: true };
    return { show: true };
  }

  /* ───────── 바뀜 반영 ───────── */
  function changed(now) {
    S.dirty = true; syncTop();
    clearTimeout(S.tm);
    var run = function () { try { S.view.update(S.draft); } catch (e) { if (root.console) console.error(e); } };
    if (now) run(); else S.tm = setTimeout(run, 180);
  }
  function syncTop() {
    if (!S) return;
    S.saveBtn.disabled = !S.dirty || S.saving;
    S.saveBtn.textContent = S.saving ? '저장 중…' : (S.dirty ? '저장' : '저장됨');
  }

  /* ───────── 입력 칸 만들기 ───────── */
  function field(label, control, help) {
    return h('label', { class: 'mpe-f' }, [h('span', { class: 'mpe-l', text: label }), control, help ? h('small', { class: 'mpe-help', text: help }) : null]);
  }
  function tf(label, obj, key, o) {
    o = o || {};
    var inp = o.multi ? h('textarea', { rows: o.rows || 3 }) : h('input', { type: o.type || 'text' });
    inp.value = obj[key] == null ? '' : obj[key];
    if (o.ph) inp.placeholder = o.ph;
    if (o.max) inp.maxLength = o.max;
    if (o.mode) inp.setAttribute('inputmode', o.mode);
    inp.setAttribute('autocomplete', 'off');
    inp.addEventListener('input', function () { obj[key] = inp.value; changed(); if (o.after) o.after(inp.value); });
    if (o.multi) autoGrow(inp);
    return field(label, inp, o.help);
  }
  /* 긴 글 칸: 쓰는 만큼 높이가 늘어남 (최신 브라우저는 CSS field-sizing, 나머지는 스크립트로) */
  var FIELD_SIZING = !!(root.CSS && CSS.supports && CSS.supports('field-sizing', 'content'));
  function autoGrow(ta) {
    ta.classList.add('mpe-grow');
    if (FIELD_SIZING) return;
    function fit() { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }
    ta.addEventListener('input', fit);
    ta.addEventListener('focus', fit);
    if (root.ResizeObserver) { var ro = new ResizeObserver(function () { if (ta.isConnected && ta.offsetWidth) { fit(); } }); ro.observe(ta); }
    root.requestAnimationFrame && root.requestAnimationFrame(fit);
  }
  function sw(label, obj, key, o) {
    o = o || {};
    var cb = h('input', { type: 'checkbox', class: 'mpe-sw' });
    cb.checked = o.invert ? !obj[key] : !!obj[key];
    cb.addEventListener('change', function () { obj[key] = o.invert ? !cb.checked : cb.checked; changed(true); if (o.after) o.after(); });
    return h('label', { class: 'mpe-swrow' + (o.small ? ' small' : '') }, [h('span', { text: label }), cb]);
  }
  function seg(label, obj, key, options, o) {
    o = o || {};
    var wrap = h('div', { class: 'mpe-seg' + (o.wide ? ' wide' : ''), role: 'radiogroup', 'aria-label': label });
    options.forEach(function (op) {
      var b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(obj[key] === op[0]), class: obj[key] === op[0] ? 'on' : '' }, [h('b', { text: op[1] }), op[2] ? h('small', { text: op[2] }) : null]);
      b.addEventListener('click', function () {
        obj[key] = op[0];
        Array.prototype.forEach.call(wrap.children, function (x) { x.className = ''; x.setAttribute('aria-checked', 'false'); });
        b.className = 'on'; b.setAttribute('aria-checked', 'true');
        changed(true); if (o.after) o.after();
      });
      wrap.appendChild(b);
    });
    return h('div', { class: 'mpe-f' }, [h('span', { class: 'mpe-l', text: label }), wrap, o.help ? h('small', { class: 'mpe-help', text: o.help }) : null]);
  }
  function sel(obj, key, options, after) {
    var s = h('select', { class: 'mpe-sel' });
    options.forEach(function (op) { var x = h('option', { value: op[0], text: op[1] }); if (obj[key] === op[0]) x.selected = true; s.appendChild(x); });
    s.addEventListener('change', function () { obj[key] = s.value; changed(true); if (after) after(); });
    return s;
  }
  function colorPick(label, obj, key, o) {
    o = o || {};
    var wrap = h('div', { class: 'mpe-colors' });
    function mark() { Array.prototype.forEach.call(wrap.children, function (x) { x.classList.toggle('on', (x.getAttribute('data-c') || '') === (obj[key] || '')); }); }
    var list = (o.allowEmpty ? [''] : []).concat(COLORS);
    list.forEach(function (c) {
      var b = h('button', { type: 'button', class: 'sw' + (c ? '' : ' none'), 'data-c': c, 'aria-label': c || '기본', style: c ? { background: c } : null, text: c ? '' : '기본' });
      b.addEventListener('click', function () { obj[key] = c; mark(); changed(true); });
      wrap.appendChild(b);
    });
    var custom = h('input', { type: 'color', 'aria-label': '직접 고르기', value: /^#[0-9a-f]{6}$/i.test(obj[key] || '') ? obj[key] : '#3b5bdb' });
    custom.addEventListener('input', function () { obj[key] = custom.value; mark(); changed(); });
    wrap.appendChild(h('label', { class: 'sw custom', title: '직접 고르기' }, [custom, h('span', { text: '+' })]));
    mark();
    return h('div', { class: 'mpe-f' }, [h('span', { class: 'mpe-l', text: label }), wrap, o.help ? h('small', { class: 'mpe-help', text: o.help }) : null]);
  }
  /** 순서 바꾸기·지우기·추가가 되는 목록 */
  function list(arr, row, o) {
    o = o || {};
    var wrap = h('div', { class: 'mpe-list' });
    arr.forEach(function (it, i) {
      var body = h('div', { class: 'mpe-rbody' });
      row(body, it, i);
      var tools = h('div', { class: 'mpe-rtools' }, [
        h('span', { class: 'mpe-rno', text: (o.name ? o.name(it, i) : (i + 1) + '번') }),
        h('button', { type: 'button', 'aria-label': '위로', disabled: i === 0 ? true : null, onclick: function () { move(arr, i, -1); } }, [icon('up')]),
        h('button', { type: 'button', 'aria-label': '아래로', disabled: i === arr.length - 1 ? true : null, onclick: function () { move(arr, i, 1); } }, [icon('down')]),
        h('button', { type: 'button', class: 'del', 'aria-label': '지우기', onclick: function () {
          if (o.confirm && !root.confirm(o.confirm)) return;
          arr.splice(i, 1); changed(true); rebuild();
        } }, [icon('trash')])
      ]);
      wrap.appendChild(h('div', { class: 'mpe-row' }, [tools, body]));
    });
    if (o.add && (!o.max || arr.length < o.max)) {
      wrap.appendChild(h('button', { type: 'button', class: 'mpe-add', onclick: function () {
        var n = o.add(); if (n === undefined) return;
        arr.push(n); changed(true); rebuild();
        setTimeout(function () { var b = S && S.sheetBody; if (b) b.scrollTop = b.scrollHeight; }, 30);
      } }, [icon('plus'), h('span', { text: o.addText || '추가' })]));
    }
    return wrap;
  }
  function move(arr, i, d) {
    var j = i + d; if (j < 0 || j >= arr.length) return;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    changed(true); rebuild();
  }

  /* 사진 칸: 미리보기 + [고르기] [위치 맞추기] [빼기] */
  function photoField(label, obj, key, o) {
    o = o || {};
    var ref = obj[key];
    var ratio = o.ratio || 'auto';
    var prev = h('div', { class: 'mpe-pv' + (o.round ? ' round' : ''), 'data-ratio': ratio });
    if (ref && ref.id) {
      var im = h('img', { alt: '' });
      var rect = ref.crop && ref.crop[ratio];
      if (rect) { var cs = MP.cropStyle(rect); im.className = 'crop'; im.style.width = cs.width; im.style.left = cs.left; im.style.top = cs.top; }
      imageUrl(ref.id).then(function (u) { im.src = u; }).catch(function () {});
      prev.appendChild(im);
    } else prev.appendChild(h('span', { class: 'empty' }, [icon('photo')]));
    var btns = h('div', { class: 'mpe-pbtns' });
    btns.appendChild(h('button', { type: 'button', class: 'pri', onclick: function () { choose(); } }, [icon('photo'), h('span', { text: ref ? '사진 바꾸기' : '사진 고르기' })]));
    if (ref && o.crop) btns.appendChild(h('button', { type: 'button', onclick: function () { recrop(); } }, [icon('crop'), h('span', { text: '위치 맞추기' })]));
    if (ref) btns.appendChild(h('button', { type: 'button', class: 'del', onclick: function () { obj[key] = null; changed(true); rebuild(); } }, [h('span', { text: '빼기' })]));

    function cropIt(src, rect) {
      return MP.openCropper({ src: src, ratio: ratio, shape: S.draft.style.photoShape, role: o.role || 'photo', rect: rect || null, title: o.cropTitle || '사진 맞추기', hint: o.hint });
    }
    function choose() {
      pickFiles(false).then(function (files) {
        if (!files.length) return;
        var wait = busy('사진을 준비하는 중…');
        prepare(files[0]).then(function (p) {
          wait();
          if (!o.crop) { obj[key] = { id: p.id, ratio: 'auto', alt: '' }; changed(true); rebuild(); return; }
          return cropIt(p.url).then(function (r) {
            if (!r) { dropPending(p.id); return; }
            var c = {}; c[ratio] = r.rect;
            obj[key] = { id: p.id, ratio: ratio, alt: '', crop: c };
            changed(true); rebuild();
          });
        }).catch(function (e) { wait(); toast(e.message || '사진을 넣지 못했어요'); });
      });
    }
    function recrop() {
      var wait = busy('사진을 여는 중…');
      imageUrl(ref.id).then(function (u) {
        wait();
        return cropIt(u, ref.crop && ref.crop[ratio]).then(function (r) {
          if (!r) return;
          ref.crop = ref.crop || {}; ref.crop[ratio] = r.rect; ref.ratio = ratio;
          changed(true); rebuild();
        });
      }).catch(function () { wait(); toast('사진을 열지 못했어요. 새로 골라 주세요.'); });
    }
    return h('div', { class: 'mpe-f' }, [h('span', { class: 'mpe-l', text: label }), h('div', { class: 'mpe-photo' }, [prev, btns]), o.help ? h('small', { class: 'mpe-help', text: o.help }) : null]);
  }
  function busy(msg) {
    var el = h('div', { class: 'mpe-busy', role: 'alert' }, [h('div', { class: 'spin' }), h('p', { text: msg })]);
    doc.body.appendChild(el);
    return function () { el.remove(); };
  }

  /* ───────── 아래에서 올라오는 편집 칸(시트) ───────── */
  function openSheet(title, build, opt) {
    closeSheet(true);
    var body = h('div', { class: 'mpe-body' });
    var head = h('div', { class: 'mpe-sh-head' }, [
      opt && opt.back ? h('button', { type: 'button', class: 'back', onclick: opt.back, text: '‹ 뒤로' }) : null,
      h('b', { text: title }),
      h('button', { type: 'button', class: 'done', onclick: function () { closeSheet(); }, text: '완료' })
    ]);
    var el = h('div', { class: 'mpe-sheet', role: 'dialog', 'aria-label': title }, [head, body]);
    if (opt && opt.login) el.classList.add('login');
    doc.body.appendChild(el);
    S.sheet = el; S.sheetBody = body; S.sheetBuild = build;
    markBar(title);
    build(body);
    requestAnimationFrame(function () { el.classList.add('in'); });
  }
  function rebuild() {
    if (!S || !S.sheet) return;
    var b = S.sheetBody, top = b.scrollTop;
    b.textContent = '';
    S.sheetBuild(b);
    b.scrollTop = top;
  }
  function markBar(title) {
    if (!S || !S.bar) return;
    Array.prototype.forEach.call(S.bar.children, function (b) { b.classList.toggle('on', !!title && b.textContent === title); });
  }
  function closeSheet(instant) {
    if (!S || !S.sheet) return;
    markBar('');
    var el = S.sheet; S.sheet = null; S.sheetBody = null; S.sheetBuild = null;
    clearTimeout(S.tm); try { S.view.update(S.draft); } catch (e) {}
    if (instant) { el.remove(); return; }
    el.classList.remove('in'); setTimeout(function () { el.remove(); }, 250);
  }

  /* ── 1. 기본 정보 ── */
  function profileSheet() {
    openSheet('기본 정보', function (b) {
      var p = S.draft.profile, L = S.draft.style.layout;
      var pr = MP.frameFor(L, 'photo'), cv = MP.frameFor(L, 'cover');
      if (pr) b.appendChild(photoField('내 사진', p, 'photo', { crop: true, ratio: pr, role: 'photo', round: true, cropTitle: '내 사진 맞추기',
        help: '얼굴이 가운데 오게 맞추면 가장 보기 좋아요' }));
      if (cv) b.appendChild(photoField('대문 사진', p, 'cover', { crop: true, ratio: cv, role: 'cover', cropTitle: '대문 사진 맞추기',
        hint: L === 'photo' ? 'fade' : (L === 'cover' ? 'avatar' : null), help: '가게 전경·대표 사진이 잘 어울려요' }));
      if (!pr && !cv) b.appendChild(h('p', { class: 'mpe-note', text: '지금 대문 모양(글자만)은 사진을 쓰지 않아요. [꾸미기]에서 대문 모양을 바꾸면 사진을 넣을 수 있어요.' }));
      b.appendChild(tf('이름 (명함에 크게 보여요)', p, 'name', { max: 40, ph: '예: 홍길동 / 한빛부동산' }));
      b.appendChild(tf('회사·상호', p, 'org', { max: 60, ph: '예: 한빛부동산' }));
      b.appendChild(tf('직함', p, 'title', { max: 40, ph: '예: 대표 공인중개사' }));
      b.appendChild(tf('한 줄 소개', p, 'intro', { max: 200, multi: true, rows: 2, ph: '예: 동네 아파트 매매·전세 20년, 친절하게 상담해 드려요' }));
      b.appendChild(tf('연락처에 저장될 이름', p, 'vname', { max: 40, ph: p.name || '홍길동', help: '손님 휴대폰 주소록에 저장되는 이름이에요. 비우면 위 이름을 써요.' }));
      if (!pr || !p.photo) b.appendChild(tf('사진 대신 보일 글자 (2자)', p, 'monogram', { max: 2, ph: '예: 길동', help: '사진이 없을 때 동그라미 안에 보여요' }));
      b.appendChild(h('div', { class: 'mpe-sep' }));
      b.appendChild(tf('슬로건', p, 'slogan', { max: 60, ph: '예: 믿을 수 있는 동네 부동산' }));
      b.appendChild(sw('슬로건 보이기', p, 'showSlogan'));
      b.appendChild(tf('맨 위 알림 띠', S.draft.topbar, 'text', { max: 40, ph: '예: 이번 주 토요일 휴무합니다' }));
      b.appendChild(sw('알림 띠 보이기', S.draft.topbar, 'show'));
    });
  }

  /* ── 2. 연락 버튼 ── */
  function actionsSheet() {
    openSheet('연락 버튼', function (b) {
      b.appendChild(h('p', { class: 'mpe-note', text: '이름 바로 아래 큰 버튼이에요. 손님이 가장 많이 누르는 버튼을 맨 위에 두세요.' }));
      var types = Object.keys(ACTION_NAMES).map(function (k) { return [k, ACTION_NAMES[k]]; });
      b.appendChild(list(S.draft.actions, function (row, a) {
        row.appendChild(h('div', { class: 'mpe-2' }, [
          field('종류', sel(a, 'type', types, rebuild)),
          tf('버튼 글자 (선택)', a, 'label', { max: 12, ph: ACTION_NAMES[a.type] })
        ]));
        if (['save', 'share'].indexOf(a.type) < 0) row.appendChild(tf(a.type === 'tel' || a.type === 'sms' ? '전화번호' : '주소', a, 'value',
          { ph: ACTION_HINT[a.type], mode: a.type === 'tel' || a.type === 'sms' ? 'tel' : (a.type === 'email' ? 'email' : 'url') }));
        row.appendChild(sw('보이기', a, 'show', { small: true }));
      }, { add: function () { return { type: 'tel', label: '', value: '', show: true }; }, addText: '버튼 추가', max: 8,
        name: function (a) { return ACTION_NAMES[a.type] || '버튼'; } }));
    });
  }

  /* ── 3. 연락처 ── */
  function contactSheet() {
    openSheet('연락처', function (b) {
      b.appendChild(h('p', { class: 'mpe-note', text: '버튼 아래에 줄로 보이는 정보예요. [연락처 저장]을 누르면 켜 둔 항목이 손님 주소록에 들어가요.' }));
      var keys = Object.keys(CONTACT_NAMES).map(function (k) { return [k, CONTACT_NAMES[k]]; });
      b.appendChild(list(S.draft.contact, function (row, c) {
        row.appendChild(field('종류', sel(c, 'key', keys, function () { if (c.key === 'custom') c.vcard = false; rebuild(); })));
        if (c.key === 'custom') row.appendChild(tf('항목 이름', c, 'label', { max: 30, ph: '예: 사업자번호' }));
        row.appendChild(tf('내용', c, 'value', { ph: CONTACT_HINT[c.key], mode: /mobile|tel|fax/.test(c.key) ? 'tel' : (c.key === 'email' ? 'email' : (c.key === 'web' ? 'url' : null)) }));
        row.appendChild(h('div', { class: 'mpe-2' }, [sw('보이기', c, 'show', { small: true }), c.key !== 'custom' ? sw('연락처 저장에 넣기', c, 'vcard', { small: true }) : null]));
      }, { add: function () { return { key: 'mobile', label: '', value: '', show: true, vcard: true }; }, addText: '연락처 추가', max: 20,
        name: function (c) { return CONTACT_NAMES[c.key] || '연락처'; } }));
    });
  }

  /* ── 4. 꾸미기 ── */
  function styleSheet() {
    openSheet('꾸미기', function (b) {
      var s = S.draft.style;
      b.appendChild(seg('대문 모양', s, 'layout', LAYOUT_NAMES, { wide: true, after: rebuild, help: '사진 칸 모양이 바뀌면 [기본 정보]에서 사진 위치를 다시 맞춰 주세요' }));
      b.appendChild(colorPick('대표 색', s, 'color'));
      b.appendChild(seg('사진 모양', s, 'photoShape', [['rounded', '둥근 네모'], ['circle', '동그라미'], ['square', '네모']]));
      b.appendChild(seg('버튼 배치', s, 'buttons', [['grid', '나란히'], ['list', '한 줄씩'], ['tile', '큰 타일']]));
      b.appendChild(seg('버튼 모양', s, 'buttonShape', [['rounded', '둥글게'], ['pill', '알약'], ['square', '각지게']]));
      b.appendChild(seg('칸 테두리', s, 'surface', [['line', '얇은 선'], ['shadow', '그림자'], ['fill', '색 채움']]));
      b.appendChild(seg('바탕색', s, 'bg', [['white', '흰색'], ['gray', '연회색'], ['tint', '대표 색 연하게']]));
      b.appendChild(seg('화면', s, 'mode', [['light', '밝게'], ['dark', '어둡게'], ['auto', '휴대폰 설정대로']]));
      if (MP.frameFor(s.layout, 'cover')) b.appendChild(colorPick('대문 색 (대문 사진이 없을 때)', s, 'coverColor', { allowEmpty: true }));
    });
  }

  /* ── 5. 칸 목록 ── */
  function blocksSheet() {
    openSheet('칸 목록', function (b) {
      b.appendChild(h('p', { class: 'mpe-note', text: '명함 아래쪽에 차례로 보이는 칸이에요. 순서를 바꾸거나, 숨기거나, 새 칸을 더할 수 있어요.' }));
      b.appendChild(list(S.draft.blocks, function (row, bl, i) {
        var info = BLOCK_INFO[bl.type] || ['칸', ''];
        row.appendChild(h('div', { class: 'mpe-blk' }, [
          h('div', { class: 't' }, [h('b', { text: bl.title || info[0] }), h('small', { text: info[0] + ' · ' + bl.items.length + '개 항목' })]),
          h('button', { type: 'button', class: 'mpe-mini', onclick: function () { blockSheet(i); } }, [icon('edit'), h('span', { text: '고치기' })])
        ]));
        row.appendChild(sw('명함에 보이기', bl, 'show', { small: true }));
      }, { add: function () { typePicker(); return undefined; }, addText: '새 칸 추가', max: 30,
        confirm: '이 칸을 지울까요? (저장하기 전까지는 [닫기]로 되돌릴 수 있어요)',
        name: function (bl) { return (BLOCK_INFO[bl.type] || ['칸'])[0]; } }));
    });
  }
  function typePicker() {
    openSheet('어떤 칸을 더할까요?', function (b) {
      var grid = h('div', { class: 'mpe-types' });
      Object.keys(BLOCK_INFO).forEach(function (t) {
        grid.appendChild(h('button', { type: 'button', onclick: function () {
          S.draft.blocks.push({ id: rid('b'), type: t, title: BLOCK_INFO[t][0], show: true, items: t === 'form' ? [{ label: '이름', kind: 'text', show: true }, { label: '문의 내용', kind: 'textarea', show: true }] : [newItem(t)], ratio: 'auto', pinned: false });
          changed(true);
          blockSheet(S.draft.blocks.length - 1);
        } }, [h('b', { text: BLOCK_INFO[t][0] }), h('small', { text: BLOCK_INFO[t][1] })]));
      });
      b.appendChild(grid);
    }, { back: blocksSheet });
  }
  function blockSheet(i) {
    var bl = S.draft.blocks[i];
    if (!bl) return;
    var info = BLOCK_INFO[bl.type] || ['칸', ''];
    openSheet(info[0] + ' 칸 고치기', function (b) {
      b.appendChild(tf('칸 제목', bl, 'title', { max: 30, ph: info[0] }));
      if (['gallery', 'custom', 'menu'].indexOf(bl.type) >= 0) b.appendChild(seg('사진 비율', bl, 'ratio',
        [['auto', '원래대로'], ['1:1', '정사각'], ['4:3', '가로'], ['3:4', '세로'], ['16:9', '와이드']]));
      if (bl.type === 'notice') b.appendChild(sw('맨 위에 고정', bl, 'pinned'));
      b.appendChild(sw('명함에 보이기', bl, 'show'));
      if (bl.type === 'gallery') b.appendChild(h('button', { type: 'button', class: 'mpe-add big', onclick: bulkPhotos }, [icon('photo'), h('span', { text: '사진 여러 장 한번에 넣기' })]));
      b.appendChild(h('div', { class: 'mpe-sep' }));
      b.appendChild(list(bl.items, function (row, it) {
        (FIELDS[bl.type] || []).forEach(function (f) { var el = itemField(it, f); if (el) row.appendChild(el); });
        row.appendChild(sw('보이기', it, 'show', { small: true }));
      }, { add: function () { return newItem(bl.type); }, addText: '항목 추가', max: 60 }));
      if (bl.type === 'form') b.appendChild(h('p', { class: 'mpe-note', text: '손님이 적은 내용은 내 휴대폰 문자로 와요. 연락처에 휴대폰 번호가 보이게 켜져 있어야 명함에 나와요.' }));
    }, { back: blocksSheet });

    function bulkPhotos() {
      pickFiles(true).then(function (files) {
        if (!files.length) return;
        var room = 60 - bl.items.length, list = files.slice(0, Math.max(0, room)), done = 0;
        var stop = busy('사진 ' + list.length + '장을 준비하는 중…');
        (function next() {
          if (done >= list.length) { stop(); changed(true); rebuild(); toast(list.length + '장을 넣었어요'); return; }
          prepare(list[done]).then(function (p) {
            var empty = bl.items.filter(function (x) { return !x.img && !x.title && !x.text; })[0];
            var it = empty || newItem('gallery');
            it.img = { id: p.id, ratio: 'auto', alt: '' };
            if (!empty) bl.items.push(it);
            done++; next();
          }).catch(function (e) { done++; toast(e.message); next(); });
        })();
      });
    }
  }
  function itemField(it, f) {
    var key = f[0], label = f[1], kind = f[2];
    if (kind === 'multi') return tf(label, it, key, { multi: true, rows: 3 });
    if (kind === 'url') return tf(label, it, key, { mode: 'url', ph: 'https://…' });
    if (kind === 'img') return photoField(label, it, key, {});
    if (kind === 'date') return tf(label, it, key, { type: 'date' });
    if (kind === 'time') return tf(label, it, key, { type: 'time' });
    if (kind === 'kind') return field(label, sel(it, key, LINK_KINDS));
    if (kind === 'formkind') return field(label, sel(it, key, [['text', '짧은 글'], ['tel', '전화번호'], ['textarea', '긴 글']]));
    if (kind === 'days') {
      var D = ['일', '월', '화', '수', '목', '금', '토'], wrap = h('div', { class: 'mpe-days' });
      it.days = Array.isArray(it.days) ? it.days : [];
      D.forEach(function (d, n) {
        var b = h('button', { type: 'button', class: it.days.indexOf(n) >= 0 ? 'on' : '', text: d, 'aria-pressed': String(it.days.indexOf(n) >= 0) });
        b.addEventListener('click', function () {
          var k = it.days.indexOf(n);
          if (k >= 0) it.days.splice(k, 1); else { it.days.push(n); it.days.sort(); }
          b.className = it.days.indexOf(n) >= 0 ? 'on' : ''; b.setAttribute('aria-pressed', String(k < 0));
          changed(true);
        });
        wrap.appendChild(b);
      });
      return h('div', { class: 'mpe-f' }, [h('span', { class: 'mpe-l', text: label }), wrap]);
    }
    return tf(label, it, key, { max: 120 });
  }

  /* ───────── 로그인 화면 ───────── */
  function loginSheet(msg) {
    return new Promise(function (resolve) {
      closeSheet(true);
      var a = authGet() || {};
      var phone = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: '010-1234-5678', maxlength: '13' });
      phone.value = a.phone ? MP.phoneDisplay(a.phone) : '';
      var pin = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '비밀번호', maxlength: '20' });
      var err = h('p', { class: 'mpe-err', role: 'alert', text: msg || '' });
      var go = h('button', { type: 'submit', class: 'mpe-go', text: '로그인' });
      var first = h('button', { type: 'button', class: 'mpe-first' }, [h('b', { text: '처음이에요' }), h('small', { text: '초대 코드로 내 번호와 비밀번호를 정해요' })]);
      var forgot = h('button', { type: 'button', class: 'mpe-link', text: '비밀번호를 잊으셨나요?' });
      var form = h('form', { class: 'mpe-login' }, [
        h('p', { class: 'mpe-note', text: '내가 정한 휴대폰 번호(아이디)와 비밀번호를 넣어 주세요.' }),
        field('휴대폰 번호 (아이디)', phone), field('비밀번호', pin), err, go, forgot, first
      ]);
      first.addEventListener('click', function () { claimForm(); });
      forgot.addEventListener('click', function () { forgotForm(phone.value); });
      /* 비밀번호 찾기: 아이디(휴대폰 번호) → 등록 이메일로 30분짜리 링크 */
      function forgotForm(v) {
        var ph3 = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: '010-1234-5678', maxlength: '13', value: v || '' });
        var e3 = h('p', { class: 'mpe-err', role: 'alert' });
        var send = h('button', { type: 'submit', class: 'mpe-go', text: '이메일로 링크 받기' });
        var f3 = h('form', { class: 'mpe-login' }, [
          h('p', { class: 'mpe-note', text: '아이디(휴대폰 번호)를 넣으면, 등록해 둔 이메일로 새 비밀번호를 정하는 링크를 보내 드려요. 링크를 열기 전에는 비밀번호가 바뀌지 않아요.' }),
          field('휴대폰 번호 (아이디)', ph3), e3, send,
          h('button', { type: 'button', class: 'mpe-first', onclick: function () { loginSheet(msg).then(resolve); } }, [h('b', { text: '‹ 로그인으로 돌아가기' })])
        ]);
        f3.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var ph = ph3.value.replace(/\D/g, '');
          if (!/^01\d{8,9}$/.test(ph)) { e3.textContent = '휴대폰 번호를 확인해 주세요.'; ph3.focus(); return; }
          send.disabled = true; send.textContent = '보내는 중…'; e3.textContent = '';
          apiOk({ a: 'resetReq', page: cfg().dataPage, phone: ph }).then(function (r) {
            f3.textContent = '';
            f3.appendChild(h('p', { class: 'mpe-note ok', text: (r.to || '등록된 이메일') + ' 로 메일을 보냈어요. 30분 안에 메일의 「새 비밀번호 정하기」를 눌러 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.' }));
            f3.appendChild(h('button', { type: 'button', class: 'mpe-first', onclick: function () { loginSheet(msg).then(resolve); } }, [h('b', { text: '‹ 로그인으로 돌아가기' })]));
          }).catch(function (x) { e3.textContent = x.message; send.disabled = false; send.textContent = '이메일로 링크 받기'; });
        });
        openSheet('비밀번호 찾기', function (b) { b.appendChild(f3); }, { login: true });
        var hd3 = S.sheet.querySelector('.done');
        hd3.textContent = '나가기';
        hd3.onclick = function (e) { e.stopPropagation(); if (!done) { closeSheet(); resolve(false); } };
        setTimeout(function () { ph3.focus(); }, 300);
      }
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var ph = phone.value.replace(/\D/g, '');
        if (!/^01\d{8,9}$/.test(ph)) { err.textContent = '휴대폰 번호를 확인해 주세요.'; phone.focus(); return; }
        if (pin.value.length < 4) { err.textContent = '비밀번호를 넣어 주세요. (4자리 이상)'; pin.focus(); return; }
        go.disabled = true; go.textContent = '확인 중…'; err.textContent = '';
        login(ph, pin.value).then(function (t) { return checkOwner(t); }).then(function (r) {
          if (r === true) { done = true; closeSheet(); resolve(true); return; }
          err.textContent = r; go.disabled = false; go.textContent = '로그인';
        }).catch(function (e) { err.textContent = e.message || '로그인하지 못했어요.'; go.disabled = false; go.textContent = '로그인'; });
      });
      /* 초대 코드로 처음 설정 (또는 비밀번호 다시 정하기) */
      function claimForm() {
        function num(i) { i.addEventListener('input', function () { i.value = i.value.replace(/\D/g, '').slice(0, 6); }); return i; }
        var code = num(h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '받은 코드 6자리', maxlength: '6' }));
        var ph2 = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: '010-1234-5678', maxlength: '13' });
        var p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '4자리 이상', maxlength: '20' });
        var p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '한 번 더', maxlength: '20' });
        var e2 = h('p', { class: 'mpe-err', role: 'alert' });
        var ok = h('button', { type: 'submit', class: 'mpe-go', text: '이렇게 정하고 시작하기' });
        var f2 = h('form', { class: 'mpe-login' }, [
          h('p', { class: 'mpe-note', text: '명함을 만들어 준 곳에서 받은 초대 코드를 넣고, 앞으로 쓸 내 휴대폰 번호와 비밀번호를 정해 주세요. 비밀번호는 나만 알아요.' }),
          field('초대 코드', code), field('내 휴대폰 번호', ph2), field('새 비밀번호 (4자리 이상)', p1), field('새 비밀번호 확인', p2), e2, ok,
          h('button', { type: 'button', class: 'mpe-first', onclick: function () { loginSheet(msg).then(resolve); } }, [h('b', { text: '‹ 로그인으로 돌아가기' })])
        ]);
        f2.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var ph = ph2.value.replace(/\D/g, '');
          if (!/^\d{6}$/.test(code.value)) { e2.textContent = '초대 코드 6자리를 넣어 주세요.'; code.focus(); return; }
          if (!/^01\d{8,9}$/.test(ph)) { e2.textContent = '휴대폰 번호를 확인해 주세요.'; ph2.focus(); return; }
          if (p1.value.length < 4 || p1.value.length > 20) { e2.textContent = '비밀번호는 4~20자로 정해 주세요.'; p1.focus(); return; }
          if (/^(.)\1+$/.test(p1.value) || '0123456789'.indexOf(p1.value) >= 0) { e2.textContent = '1111, 1234 같은 쉬운 번호는 쓸 수 없어요.'; p1.focus(); return; }
          if (p1.value !== p2.value) { e2.textContent = '새 비밀번호 두 칸이 서로 달라요.'; p2.focus(); return; }
          ok.disabled = true; ok.textContent = '설정하는 중…'; e2.textContent = '';
          api({ a: 'claim', page: cfg().dataPage, code: code.value, phone: ph, pin: p1.value }).then(function (r) {
            if (!r.ok) throw new Error(r.msg || '설정하지 못했어요.');
            return login(ph, p1.value);
          }).then(function (t) { return checkOwner(t); }).then(function (r) {
            if (r === true) { done = true; closeSheet(); toast('설정했어요! 다음부터는 이 번호와 비밀번호로 로그인해요', 3500); resolve(true); return; }
            throw new Error(r);
          }).catch(function (x) { e2.textContent = x.message || '설정하지 못했어요.'; ok.disabled = false; ok.textContent = '이렇게 정하고 시작하기'; });
        });
        openSheet('처음 설정하기', function (b) { b.appendChild(f2); }, { login: true });
        var hd = S.sheet.querySelector('.done');
        hd.textContent = '나가기';
        hd.onclick = function (e) { e.stopPropagation(); if (!done) { closeSheet(); resolve(false); } };
        setTimeout(function () { code.focus(); }, 300);
      }

      var done = false;
      openSheet('내 명함 고치기', function (b) { b.appendChild(form); }, { login: true });
      var head = S.sheet.querySelector('.done');
      head.textContent = '나가기';
      head.onclick = function (e) { e.stopPropagation(); if (!done) { closeSheet(); resolve(false); } };
      setTimeout(function () { (phone.value ? pin : phone).focus(); }, 300);
    });
  }
  /* 메일 링크(#pwreset=…)로 들어왔을 때: 새 비밀번호 정하기 → 바로 로그인 */
  function resetSheet(tok) {
    return new Promise(function (resolve) {
      var p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '4자리 이상', maxlength: '20' });
      var p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '한 번 더', maxlength: '20' });
      var err = h('p', { class: 'mpe-err', role: 'alert' });
      var go = h('button', { type: 'submit', class: 'mpe-go', text: '새 비밀번호로 정하기' });
      var done = false;
      var f = h('form', { class: 'mpe-login' }, [
        h('p', { class: 'mpe-note', text: '앞으로 쓸 새 비밀번호를 정해 주세요. 정하면 바로 명함 고치기로 들어가요.' }),
        field('새 비밀번호 (4자리 이상)', p1), field('새 비밀번호 확인', p2), err, go
      ]);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var n = p1.value, bad = pinBad(n);
        if (bad) { err.textContent = bad; p1.focus(); return; }
        if (n !== p2.value) { err.textContent = '두 칸이 서로 달라요.'; p2.focus(); return; }
        go.disabled = true; go.textContent = '정하는 중…'; err.textContent = '';
        apiOk({ a: 'resetDo', token: tok, pin: n }).then(function (r) { return login(r.phone, n); }).then(checkOwner).then(function (r) {
          if (r !== true) throw new Error(r);
          done = true; closeSheet(); toast('새 비밀번호로 정했어요', 3000);
          try { root.history.replaceState(null, '', root.location.pathname + root.location.search + '#edit'); } catch (x) {}
          resolve(true);
        }).catch(function (x) { err.textContent = x.message || '정하지 못했어요.'; go.disabled = false; go.textContent = '새 비밀번호로 정하기'; });
      });
      openSheet('비밀번호 다시 정하기', function (b) { b.appendChild(f); }, { login: true });
      var hd = S.sheet.querySelector('.done');
      hd.textContent = '나가기';
      hd.onclick = function (e) { e.stopPropagation(); if (!done) { closeSheet(); resolve(false); } };
      setTimeout(function () { p1.focus(); }, 300);
    });
  }
  /* 내 계정: 아이디(휴대폰 번호)·비밀번호·비밀번호 찾기 이메일 바꾸기, 로그아웃 */
  function accountSheet() {
    openSheet('내 계정', function (b) {
      var a = authGet() || {};
      var ph = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', maxlength: '13', value: a.phone ? MP.phoneDisplay(a.phone) : '' });
      var p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '바꿀 때만 (4자리 이상)', maxlength: '20' });
      var p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '한 번 더', maxlength: '20' });
      var ml = h('input', { type: 'email', autocomplete: 'email', placeholder: '불러오는 중…', maxlength: '80' });
      var err = h('p', { class: 'mpe-err', role: 'alert' });
      var go = h('button', { type: 'submit', class: 'mpe-go', text: '계정 저장하기' });
      token().then(function (t) { return t ? api({ a: 'acctInfo', idToken: t, page: cfg().dataPage }) : null; })
        .then(function (r) { ml.placeholder = '이메일 주소'; if (r && r.ok && r.mail && !ml.value) ml.value = r.mail; }, function () { ml.placeholder = '이메일 주소'; });
      var f = h('form', { class: 'mpe-login' }, [
        h('p', { class: 'mpe-note', text: '아이디는 휴대폰 번호예요. 아이디를 바꿀 때는 새 비밀번호도 함께 정해 주세요. 명함 내용은 그대로 남아요.' }),
        field('아이디 (휴대폰 번호)', ph), field('새 비밀번호', p1), field('새 비밀번호 확인', p2),
        field('비밀번호 찾기 이메일', ml, '비밀번호를 잊었을 때 이 주소로 다시 정하는 링크가 가요.'),
        err, go,
        h('button', { type: 'button', class: 'mpe-first', onclick: function () {
          if (S.dirty && !root.confirm('저장하지 않은 내용이 있어요. 저장하지 않고 로그아웃할까요?')) return;
          authSet(null); try { localStorage.removeItem('mp:owner'); } catch (x) {} close(true); toast('로그아웃했어요');
        } }, [h('b', { text: '로그아웃' }), h('small', { text: '이 기기에서 로그인 정보를 지워요' })])
      ]);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var p = ph.value.replace(/\D/g, ''), n = p1.value, mail = ml.value.trim();
        if (!/^01\d{8,9}$/.test(p)) { err.textContent = '휴대폰 번호를 확인해 주세요.'; ph.focus(); return; }
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { err.textContent = '이메일 주소를 확인해 주세요.'; ml.focus(); return; }
        var pinOnly = !n && !p2.value;
        if (pinOnly && p !== String(a.phone || '')) { err.textContent = '아이디를 바꿀 때는 새 비밀번호도 정해 주세요.'; p1.focus(); return; }
        if (!pinOnly) {
          var bad = pinBad(n); if (bad) { err.textContent = bad; p1.focus(); return; }
          if (n !== p2.value) { err.textContent = '새 비밀번호 두 칸이 서로 달라요.'; p2.focus(); return; }
        }
        go.disabled = true; go.textContent = '저장하는 중…'; err.textContent = '';
        token().then(function (t) {
          if (!t) throw new Error('다시 로그인해 주세요.');
          return apiOk({ a: 'account', idToken: t, page: cfg().dataPage, phone: p, pin: pinOnly ? '' : n, mail: mail });
        }).then(function () { return pinOnly ? null : login(p, n); }).then(function () {
          toast(pinOnly ? '저장했어요' : '바꿨어요. 다음부터 새 아이디와 비밀번호로 들어가요', 3200);
          closeSheet();
        }).catch(function (x) { err.textContent = x.message || '저장하지 못했어요.'; go.disabled = false; go.textContent = '계정 저장하기'; });
      });
      b.appendChild(f);
    });
  }
  /** 로그인한 사람이 이 명함 주인인지 → true 또는 안내 문구 */
  function checkOwner(t) {
    return api({ a: 'whoami', idToken: t, page: cfg().dataPage }).then(function (r) {
      try { if (r.ok && r.owner) localStorage.setItem('mp:owner', '1'); } catch (e) {}
      if (r.ok && r.owner) return true;
      if (r.ok) { authSet(null); return '이 번호는 이 명함의 주인이 아니에요. 명함 주인 번호로 로그인해 주세요.'; }
      if (r.code === 'AUTH') authSet(null);
      return r.msg || '확인하지 못했어요. 다시 시도해 주세요.';
    });
  }
  function ensureAuth() {
    return token().then(function (t) {
      if (!t) return loginSheet();
      var stop = busy('확인 중…');
      return checkOwner(t).then(function (r) { stop(); return r === true ? true : loginSheet(r); },
        function (e) { stop(); return loginSheet(e.message); });
    });
  }

  /* ───────── 저장 ───────── */
  function save() {
    if (!S || S.saving || !S.dirty) return;
    closeSheet(true);
    var card = MP.normalize(clone(S.draft));
    var uploads = {};
    Object.keys(card.media).forEach(function (id) { if (S.pending[id]) uploads[id] = S.pending[id]; });
    var n = Object.keys(uploads).length;
    S.saving = true; syncTop();
    var stop = busy(n ? '사진 ' + n + '장과 함께 저장하는 중… (조금 걸려요)' : '저장하는 중…');
    fillLqip(card).then(token).then(function (t) {
      if (t) return t;
      stop(); return loginSheet('저장하려면 다시 로그인해 주세요.').then(function (ok) { stop = busy('저장하는 중…'); return ok ? token() : null; });
    }).then(function (t) {
      if (!t) throw new Error('로그인해야 저장할 수 있어요.');
      return api({ a: 'save', idToken: t, page: cfg().dataPage, baseRev: S.orig.rev || 0, card: card, uploads: uploads });
    }).then(function (r) {
      if (!r || !r.ok) {
        if (r && r.code === 'AUTH') authSet(null);
        throw new Error((r && r.msg) || '저장하지 못했어요. 잠시 후 다시 눌러 주세요.');
      }
      var saved = MP.normalize(r.card);
      try { localStorage.setItem('mp:data:' + cfg().dataPage, JSON.stringify(saved)); } catch (e) {}
      S.orig = clone(saved); S.draft = clone(saved); S.pending = {}; S.dirty = false;
      S.view.update(S.draft);
      stop(); S.saving = false; syncTop();
      toast('저장했어요. 손님에게도 바로 이렇게 보여요.', 3200);
    }).catch(function (e) {
      stop(); S.saving = false; syncTop();
      root.alert(e.message || '저장하지 못했어요.');
    });
  }

  /* ───────── 열기 / 닫기 ───────── */
  function onTap(e) {
    if (!S || S.sheet) return;
    var t = e.target, el;
    function hit(sel) { el = t.closest && t.closest(sel); return !!el; }
    var act = null;
    if (hit('[data-edit^="blocks."]')) { var i = +el.getAttribute('data-edit').split('.')[1]; act = function () { blockSheet(i); }; }
    else if (hit('.mp-hero') || hit('.mp-topbar')) act = profileSheet;
    else if (hit('.mp-actions')) act = actionsSheet;
    else if (hit('.mp-contact')) act = contactSheet;
    else if (hit('.mp-chips') || hit('.mp-blocks')) act = blocksSheet;
    if (!act) return;
    e.preventDefault(); e.stopPropagation();
    act();
  }
  function onHash() {
    if (!S || root.location.hash === '#edit') return;
    if (S.dirty && !root.confirm('저장하지 않은 내용이 있어요. 저장하지 않고 나갈까요?')) { root.location.hash = 'edit'; return; }
    close(true);
  }
  function onUnload(e) { if (S && S.dirty) { e.preventDefault(); e.returnValue = ''; } }

  function open(view, opt) {
    if (S || !view) return;
    MP.__pend = MP.__pend || {};
    var base = clone(view.card());
    S = { view: view, orig: base, draft: clone(base), pending: {}, dirty: false, saving: false };
    var saveBtn = h('button', { type: 'button', class: 'mpe-save', onclick: save, text: '저장됨', disabled: true });
    S.saveBtn = saveBtn;
    var top = h('div', { class: 'mpe-top' }, [
      h('button', { type: 'button', class: 'mpe-x', onclick: function () { close(); } }, [icon('close'), h('span', { text: '닫기' })]),
      h('b', { text: '명함 고치는 중' }),
      saveBtn
    ]);
    function nb(ic, label, fn) { return h('button', { type: 'button', onclick: function () { fn(); } }, [icon(ic), h('span', { text: label })]); }
    var bar = h('nav', { class: 'mpe-bar', 'aria-label': '편집 메뉴' }, [
      nb('user', '기본 정보', profileSheet), nb('tap', '연락 버튼', actionsSheet), nb('phone', '연락처', contactSheet),
      nb('palette', '꾸미기', styleSheet), nb('list', '칸 목록', blocksSheet), nb('lock', '내 계정', accountSheet)
    ]);
    S.top = top; S.bar = bar;
    doc.body.appendChild(top); doc.body.appendChild(bar);
    doc.documentElement.classList.add('mpe-on');
    view.root.addEventListener('click', onTap, true);
    root.addEventListener('hashchange', onHash);
    root.addEventListener('beforeunload', onUnload);
    (opt && opt.reset ? resetSheet(opt.reset) : ensureAuth()).then(function (ok) {
      if (!ok) { close(true); return; }
      toast('고치고 싶은 곳을 누르거나, 아래 메뉴를 눌러 보세요', 3500);
    });
  }
  function close(force) {
    if (!S) return;
    if (!force && S.dirty && !root.confirm('저장하지 않은 내용이 있어요. 저장하지 않고 나갈까요?')) return;
    var s = S;
    closeSheet(true);
    s.view.root.removeEventListener('click', onTap, true);
    root.removeEventListener('hashchange', onHash);
    root.removeEventListener('beforeunload', onUnload);
    s.top.remove(); s.bar.remove();
    doc.documentElement.classList.remove('mpe-on');
    S = null;
    try { s.view.update(s.orig); } catch (e) {}
    Object.keys(MP.__pend || {}).forEach(function (k) { if (String(MP.__pend[k]).indexOf('blob:') === 0) URL.revokeObjectURL(MP.__pend[k]); });
    MP.__pend = {}; pageCache = {};
    if (root.location.hash === '#edit' || /^#pwreset=/.test(root.location.hash)) { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) {} }
  }

  MP.Editor = {
    open: open,
    close: close,
    isOpen: function () { return !!S; },
    logout: function () { authSet(null); },
    _state: function () { return S; },            // 테스트용
    _prepare: function (f) { return prepare(f); }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
