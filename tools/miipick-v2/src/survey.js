/**
 * 미픽 v2 · 상담 질문지 (문장완성검사 등)
 * ------------------------------------------------------------
 *  #sv=<양식id>[&to=이름]  → 상담받는 분이 작성하는 질문지 (로그인 없음)
 *  #results                 → 명함 주인(상담사)만: 받은 결과 보기 (휴대폰 번호 + 비밀번호 4자리 이상)
 *  #svsend=양식 · #account   → 명함 주인만: 질문지 하나 보내기 · 아이디·비밀번호 바꾸기
 * 결과는 고객 GAS 가 고객 블로그의 비공개 임시글(라벨 mp-survey)에 저장 → 공개되지 않고 검색되지 않음.
 * 양식 정의는 MP.SurveyDefs = { forms:[{ id, title, short, intro, fields, items:[{ n, lead?, parts:[{pre, post?}] }] }] }
 */
(function (root) {
  'use strict';
  var MP = root.MP;
  if (!MP) return;
  var doc = root.document, AUTH_KEY = 'mp:auth', OWNER_KEY = 'mp:owner';

  function h(tag, a, kids) {
    var el = doc.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return el;
  }
  var ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>', left: '<path d="M15 5l-7 7 7 7"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    sms: '<path d="M4 5h16v11H8l-4 4z"/>', print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    send: '<path d="M4 12l16-8-6 16-2-7z"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>'
  };
  function icon(n) {
    var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'svi');
    s.innerHTML = ICON[n] || ''; return s;
  }
  function cfg() { return root.MP_CONFIG || {}; }
  function defs() { return (MP.SurveyDefs && MP.SurveyDefs.forms) || []; }
  function formOf(id) { return defs().filter(function (f) { return f.id === id; })[0]; }
  function ownerName() {
    var c = MP.__card || {}, p = c.profile || {};
    return (c.share && c.share.appName) || p.org || p.name || doc.title || '';
  }
  function grow(ta) {
    if (root.CSS && CSS.supports && CSS.supports('field-sizing', 'content')) return;
    var fit = function () { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; };
    ta.addEventListener('input', fit); setTimeout(fit, 0);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(s) { var d = new Date(s); if (isNaN(d)) return ''; return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '. ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function api(req) {
    if (!MP.API) return Promise.reject(new Error('저장 주소가 설정되지 않았어요. 명함을 만든 곳에 알려 주세요.'));
    return fetch(MP.API, { method: 'POST', body: JSON.stringify(req) })
      .then(function (r) { return r.json(); }, function () { throw new Error('인터넷 연결을 확인해 주세요.'); })
      .then(function (j) { if (!j.ok) { var e = new Error(j.msg || '처리하지 못했어요.'); e.code = j.code; throw e; } return j; });
  }

  /* ───────── 화면 틀 ───────── */
  var S = null;
  function sheet(cls, label) {
    close(true);
    doc.documentElement.classList.add('sv-lock');
    var el = h('div', { class: 'sv ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    /* 명함 대표색을 그대로 씀 */
    var app = doc.querySelector('[data-mode]'), cs = app ? root.getComputedStyle(app) : null;
    if (cs && cs.getPropertyValue('--c').trim()) {
      el.style.setProperty('--svc', cs.getPropertyValue('--c').trim());
      el.style.setProperty('--svc-ink', cs.getPropertyValue('--c-ink').trim() || '#fff');
      el.style.setProperty('--svc-deep', cs.getPropertyValue('--c-deep').trim() || cs.getPropertyValue('--c').trim());
    }
    S = { el: el, onKey: function (e) { if (e.key === 'Escape' && cls === 'sv-owner') close(); } };
    doc.addEventListener('keydown', S.onKey);
    doc.body.appendChild(el);
    return el;
  }
  function close(silent) {
    if (!S) return;
    doc.removeEventListener('keydown', S.onKey);
    var el = S.el; S = null;
    el.remove(); doc.documentElement.classList.remove('sv-lock');
    if (!silent && /^#(sv=|svsend=|results|account)/.test(root.location.hash)) { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) {} }
  }
  function toast(msg) {
    var t = h('div', { class: 'sv-toast', role: 'status', text: msg });
    (S ? S.el : doc.body).appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 2000);
  }
  function stemText(it) {
    return (it.lead ? it.lead + ' ' : '') + it.parts.map(function (p) { return p.pre + ' ____ ' + (p.post || ''); }).join(' / ').replace(/\s+/g, ' ').trim();
  }

  /* ═════════ 1) 상담받는 분: 질문지 작성 ═════════ */
  function openForm(id, to) {
    var F = formOf(id);
    if (!F) { root.alert('질문지를 찾지 못했어요. 링크를 다시 확인해 주세요.'); close(); return; }
    var KEY = 'mp:sv:' + F.id, draft = {};
    try { draft = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    draft.info = draft.info || {}; draft.ans = draft.ans || {};
    if (to && !draft.info.name) draft.info.name = to;
    function keep() { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch (e) {} }

    var el = sheet('sv-form', F.title);
    var total = F.items.reduce(function (s, it) { return s + it.parts.length; }, 0);
    var countEl = h('b', { text: '0' }), bar = h('i');
    function refresh() {
      var n = 0;
      F.items.forEach(function (it) { it.parts.forEach(function (p, k) { if (String((draft.ans[it.n] || [])[k] || '').trim()) n++; }); });
      countEl.textContent = n; bar.style.width = Math.round(n / total * 100) + '%';
      return n;
    }

    /* 기본 정보 */
    function infoField(key, label, o) {
      o = o || {};
      var inp = h('input', { type: o.type || 'text', inputmode: o.mode || null, autocomplete: o.ac || 'off', maxlength: o.max || '40', id: 'sv-i-' + key });
      inp.value = draft.info[key] || '';
      inp.addEventListener('input', function () { draft.info[key] = inp.value.trim(); keep(); });
      return h('label', { class: 'sv-f' + (o.cls ? ' ' + o.cls : '') }, [h('span', { text: label }), inp]);
    }
    var sexWrap = h('div', { class: 'sv-sex', role: 'radiogroup', 'aria-label': '성별' });
    ['남', '여'].forEach(function (v) {
      var b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(draft.info.sex === v), text: v });
      b.addEventListener('click', function () {
        draft.info.sex = v; keep();
        sexWrap.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
      });
      sexWrap.appendChild(b);
    });
    var fl = F.fields || ['name'], info = h('div', { class: 'sv-info' }, [
      infoField('name', '이름', { ac: 'name', cls: 'wide' }),
      fl.indexOf('age') >= 0 ? infoField('age', fl.indexOf('grade') >= 0 ? '나이 (만)' : '나이', { type: 'text', mode: 'numeric', max: '3' }) : null,
      fl.indexOf('sex') >= 0 ? h('div', { class: 'sv-f' }, [h('span', { text: '성별' }), sexWrap]) : null,
      fl.indexOf('grade') >= 0 ? infoField('grade', '학년', { mode: 'numeric', max: '4' }) : null,
      fl.indexOf('grade') >= 0 ? infoField('cls', '반', { mode: 'numeric', max: '4' }) : null
    ]);

    /* 문항 */
    var list = h('ol', { class: 'sv-items' });
    F.items.forEach(function (it) {
      var li = h('li', { class: 'sv-item', id: 'sv-q' + it.n }, [h('span', { class: 'sv-n', text: it.n + '' })]);
      var body = h('div', { class: 'sv-q' });
      if (it.lead) body.appendChild(h('p', { class: 'sv-lead', text: it.lead }));
      it.parts.forEach(function (p, k) {
        var ta = h('textarea', { rows: '1', 'aria-label': it.n + '번 ' + p.pre + (p.post ? ' … ' + p.post : ''), maxlength: '1000' });
        ta.value = (draft.ans[it.n] || [])[k] || '';
        ta.addEventListener('input', function () {
          (draft.ans[it.n] = draft.ans[it.n] || [])[k] = ta.value; keep(); refresh();
        });
        grow(ta);
        body.appendChild(h('div', { class: 'sv-part' }, [h('span', { class: 'sv-pre', text: p.pre }), ta, p.post ? h('span', { class: 'sv-post', text: p.post }) : null]));
      });
      li.appendChild(body); list.appendChild(li);
    });

    var sendBtn = h('button', { type: 'button', class: 'sv-btn pri' }, [icon('send'), h('span', { text: '작성 완료, 보내기' })]);
    sendBtn.addEventListener('click', function () {
      var n = refresh();
      if (!String(draft.info.name || '').trim()) { toast('이름을 적어 주세요'); var i = el.querySelector('#sv-i-name'); if (i) i.focus(); return; }
      if (n < total && !root.confirm('아직 비어 있는 문장이 ' + (total - n) + '개 있어요. 이대로 보낼까요?')) return;
      sendBtn.disabled = true; sendBtn.lastChild.textContent = '보내는 중…';
      var answers = F.items.map(function (it) { return [it.n, it.parts.map(function (p, k) { return String((draft.ans[it.n] || [])[k] || '').trim(); })]; });
      api({ a: 'survey', form: F.id, title: F.title, info: draft.info, answers: answers, hp: el.querySelector('.sv-hp').value })
        .then(function () {
          try { localStorage.removeItem(KEY); } catch (e) {}
          done();
        }).catch(function (e) { sendBtn.disabled = false; sendBtn.lastChild.textContent = '작성 완료, 보내기'; root.alert(e.message); });
    });
    function done() {
      el.textContent = '';
      el.appendChild(h('div', { class: 'sv-wrap sv-done' }, [
        h('div', { class: 'sv-done-ic' }, [icon('check')]),
        h('h1', { text: '보내 주셔서 고맙습니다' }),
        h('p', { text: '작성하신 내용은 ' + (ownerName() || '상담 선생님') + '만 볼 수 있어요. 상담 때 함께 이야기 나눠요.' }),
        h('button', { type: 'button', class: 'sv-btn', onclick: function () { close(); } }, [h('span', { text: '닫기' })])
      ]));
      el.scrollTop = 0;
    }

    el.appendChild(h('div', { class: 'sv-wrap' }, [
      h('header', { class: 'sv-head' }, [
        h('p', { class: 'sv-org', text: ownerName() }),
        h('h1', { text: F.title }),
        h('p', { class: 'sv-intro', text: F.intro || '' }),
        h('p', { class: 'sv-priv' }, [icon('lock'), h('span', { text: '작성 내용은 상담 선생님만 볼 수 있고, 이 기기에 임시로 저장되어 나중에 이어서 쓸 수 있어요.' })])
      ]),
      info,
      list,
      h('input', { class: 'sv-hp', type: 'text', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' })
    ]));
    el.appendChild(h('div', { class: 'sv-bar' }, [
      h('div', { class: 'sv-prog' }, [h('span', null, [countEl, ' / ' + total]), h('div', { class: 'sv-track' }, [bar])]),
      sendBtn
    ]));
    refresh();
  }

  /* ═════════ 2) 상담사: 결과 보기 · 질문지 보내기 ═════════ */
  function authGet() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } }
  function authSet(a) { try { if (a) localStorage.setItem(AUTH_KEY, JSON.stringify(a)); else localStorage.removeItem(AUTH_KEY); } catch (e) {} }
  function token() {
    var a = authGet();
    if (!a || !a.rt) return Promise.resolve(null);
    if (a.exp - Date.now() > 120000) return Promise.resolve(a.id);
    return fetch('https://securetoken.googleapis.com/v1/token?key=' + encodeURIComponent(cfg().fbKey), {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.id_token) { authSet(null); return null; }
      a.id = j.id_token; a.rt = j.refresh_token || a.rt; a.exp = Date.now() + (+j.expires_in || 3600) * 1000; authSet(a); return a.id;
    }).catch(function () { return null; });
  }
  function login(phone, pin) {
    return MP.fbSignIn(cfg().fbKey, phone, pin).then(null, function () { throw new Error('인터넷 연결을 확인해 주세요.'); }).then(function (j) {
      if (j.error) throw new Error(/INVALID|NOT_FOUND/.test(j.error.message) ? '휴대폰 번호나 비밀번호가 맞지 않아요.' : /TOO_MANY/.test(j.error.message) ? '여러 번 틀려서 잠시 막혔어요. 몇 분 뒤에 다시 해 주세요.' : '로그인하지 못했어요.');
      authSet({ uid: j.localId, id: j.idToken, rt: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000, phone: phone });
      return j.idToken;
    });
  }
  function owned(t) {
    return api({ a: 'whoami', idToken: t, page: cfg().dataPage }).then(function (r) {
      try { if (r.owner) localStorage.setItem(OWNER_KEY, '1'); else localStorage.removeItem(OWNER_KEY); } catch (e) {}
      return !!r.owner;
    });
  }

  var O = null;   // 상담사 화면 상태
  /* 상담사 화면: mode = list(받은 결과) · send(질문지 하나 보내기) · account(아이디·비밀번호 바꾸기) — 모두 주인 로그인 필요 */
  function openOwner(mode, formId) {
    var el = sheet('sv-owner', mode === 'send' ? '질문지 보내기' : mode === 'account' ? '아이디·비밀번호' : '상담 결과');
    O = { el: el, mode: mode, form: formId || '', items: null, open: null, to: '' };
    el.appendChild(h('div', { class: 'sv-wrap' }, [h('p', { class: 'sv-muted', text: '확인하는 중…' })]));
    token().then(function (t) { return t ? owned(t).catch(function () { return false; }) : false; })
      .then(function (ok) { if (ok) enter(); else drawLogin(); });
  }
  function enter() {
    if (O.mode === 'list') { drawOwner(); load(); } else drawOwner();
    if (MP.current && MP.current.update && MP.current.card) { try { MP.current.update(MP.current.card()); } catch (e) {} }   /* 첫 화면에 상담사 메뉴가 바로 보이게 */
  }
  function openResults() { openOwner('list'); }
  function ownerHead(title, back) {
    return h('header', { class: 'sv-ohead' }, [
      back ? h('button', { type: 'button', class: 'sv-ic', 'aria-label': '목록으로', onclick: back }, [icon('left')]) : null,
      h('div', { class: 'sv-ot' }, [h('p', { text: ownerName() }), h('h1', { text: title })]),
      h('button', { type: 'button', class: 'sv-ic', 'aria-label': '닫기', onclick: function () { close(); } }, [icon('close')])
    ]);
  }
  function drawLogin() {
    var el = O.el; el.textContent = '';
    var ph = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'username', placeholder: '휴대폰 번호', maxlength: '13' });
    var pin = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '비밀번호', maxlength: '20' });
    var msg = h('p', { class: 'sv-err', role: 'alert' });
    var go = h('button', { type: 'submit', class: 'sv-btn pri' }, [h('span', { text: '들어가기' })]);
    var f = h('form', { class: 'sv-login' }, [
      h('div', { class: 'sv-lock-ic' }, [icon('lock')]),
      h('h2', { text: '명함 주인만 볼 수 있어요' }),
      h('p', { class: 'sv-muted', text: '상담사 아이디(휴대폰 번호)와 비밀번호로 들어갑니다. 「내 명함 고치기」와 같아요.' }),
      ph, pin, msg, go
    ]);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = ph.value.replace(/\D/g, ''), n = pin.value;
      if (!/^01\d{8,9}$/.test(p) || n.length < 4) { msg.textContent = '휴대폰 번호와 비밀번호(4자리 이상)를 확인해 주세요.'; return; }
      go.disabled = true; msg.textContent = '';
      login(p, n).then(owned).then(function (ok) {
        if (!ok) throw new Error('이 명함의 주인 번호가 아니에요.');
        enter();
      }).catch(function (x) { go.disabled = false; msg.textContent = x.message; });
    });
    el.appendChild(h('div', { class: 'sv-wrap' }, [ownerHead(O.mode === 'send' ? '질문지 보내기' : O.mode === 'account' ? '아이디·비밀번호' : '상담 결과'), f]));
    setTimeout(function () { ph.focus(); }, 50);
  }
  function load() {
    O.items = null; drawOwner();
    token().then(function (t) { if (!t) throw Object.assign(new Error('로그인이 만료됐어요.'), { code: 'AUTH' }); return api({ a: 'surveyList', idToken: t }); })
      .then(function (r) { O.items = r.items || []; drawOwner(); })
      .catch(function (e) { if (e.code === 'AUTH' || e.code === 'NOT_OWNER') { authSet(null); drawLogin(); } else { O.items = []; O.err = e.message; drawOwner(); } });
  }
  function drawOwner() {
    var el = O.el; el.textContent = '';
    if (O.open) return drawDetail(O.open);
    var body = h('div', { class: 'sv-obody' }), F = formOf(O.form);
    if (O.mode === 'send') { drawSend(body, O.form); el.appendChild(h('div', { class: 'sv-wrap' }, [ownerHead((F ? F.title : '질문지') + ' 보내기'), body])); return; }
    if (O.mode === 'account') { drawAccount(body); el.appendChild(h('div', { class: 'sv-wrap' }, [ownerHead('아이디·비밀번호 바꾸기'), body])); return; }
    drawList(body);
    el.appendChild(h('div', { class: 'sv-wrap' }, [ownerHead('받은 상담 결과'), body]));
  }
  function answered(d) { var n = 0; (d.answers || []).forEach(function (a) { (a[1] || []).forEach(function (x) { if (String(x || '').trim()) n++; }); }); return n; }
  function totalOf(d) { var F = formOf(d.form); return F ? F.items.reduce(function (s, it) { return s + it.parts.length; }, 0) : 0; }
  function drawList(body) {
    if (O.items === null) { body.appendChild(h('p', { class: 'sv-muted', text: '불러오는 중…' })); return; }
    var top = h('div', { class: 'sv-ltop' }, [
      h('p', { class: 'sv-muted', text: O.items.length ? '최근 ' + O.items.length + '건' : '' }),
      h('button', { type: 'button', class: 'sv-btn sm', onclick: load }, [icon('refresh'), h('span', { text: '새로고침' })])
    ]);
    body.appendChild(top);
    if (O.err) body.appendChild(h('p', { class: 'sv-err', text: O.err }));
    if (!O.items.length) {
      body.appendChild(h('div', { class: 'sv-empty' }, [h('h2', { text: '아직 받은 결과가 없어요' }), h('p', { text: '명함 첫 화면의 「상담 질문지 보내기」에서 질문지를 보내면, 작성이 끝나는 대로 여기에 쌓입니다.' })]));
      return;
    }
    body.appendChild(h('ul', { class: 'sv-list' }, O.items.map(function (it) {
      var d = it.data || {}, F = formOf(d.form), info = d.info || {};
      var meta = [F ? F.short : d.title, info.age ? (info.age + '세') : '', info.sex || '', info.grade ? info.grade + '학년' : ''].filter(Boolean).join(', ');
      return h('li', null, [h('button', { type: 'button', class: 'sv-row', onclick: function () { O.open = it; drawOwner(); } }, [
        h('span', { class: 'sv-av', text: String(info.name || '?').slice(0, 1) }),
        h('span', { class: 'sv-rt' }, [h('b', { text: info.name || '이름 없음' }), h('small', { text: meta })]),
        h('span', { class: 'sv-rm' }, [h('small', { text: fmtDate(d.at || it.published) }), h('small', { text: answered(d) + ' / ' + totalOf(d) })])
      ])]);
    })));
  }
  function drawDetail(it) {
    var el = O.el, d = it.data || {}, F = formOf(d.form) || { title: d.title, items: [] }, info = d.info || {};
    var map = {}; (d.answers || []).forEach(function (a) { map[a[0]] = a[1] || []; });
    var rows = F.items.map(function (q) {
      var ans = map[q.n] || [];
      return h('li', { class: 'sv-ans' }, [h('span', { class: 'sv-n', text: q.n + '' }), h('div', null, [
        q.lead ? h('p', { class: 'sv-lead', text: q.lead }) : null
      ].concat(q.parts.map(function (p, k) {
        var a = String(ans[k] || '').trim();
        return h('p', { class: 'sv-sent' }, [h('span', { class: 'sv-pre', text: p.pre + ' ' }), h('mark', { class: a ? '' : 'none', text: a || '(빈칸)' }), p.post ? h('span', { class: 'sv-pre', text: ' ' + p.post }) : null]);
      })))]);
    });
    var meta = [['이름', info.name], ['나이', info.age ? info.age + '세' : ''], ['성별', info.sex], ['학년·반', info.grade ? info.grade + '학년' + (info.cls ? ' ' + info.cls + '반' : '') : ''], ['작성일', fmtDate(d.at || it.published)]].filter(function (x) { return x[1]; });
    el.textContent = '';
    el.appendChild(h('div', { class: 'sv-wrap sv-detail' }, [
      ownerHead(F.title, function () { O.open = null; drawOwner(); }),
      h('dl', { class: 'sv-meta' }, [].concat.apply([], meta.map(function (m) { return [h('dt', { text: m[0] }), h('dd', { text: m[1] })]; }))),
      h('div', { class: 'sv-btns no-print' }, [
        h('button', { type: 'button', class: 'sv-btn', onclick: function () { root.print(); } }, [icon('print'), h('span', { text: '인쇄·PDF' })]),
        h('button', { type: 'button', class: 'sv-btn', onclick: function () {
          var txt = F.title + '\n' + meta.map(function (m) { return m[0] + ': ' + m[1]; }).join('\n') + '\n\n' + F.items.map(function (q) {
            var ans = map[q.n] || []; return q.n + '. ' + (q.lead ? q.lead + ' ' : '') + q.parts.map(function (p, k) { return p.pre + ' [' + (ans[k] || '') + '] ' + (p.post || ''); }).join(' / ');
          }).join('\n');
          copyText(txt, '결과를 복사했어요');
        } }, [icon('copy'), h('span', { text: '글로 복사' })]),
        h('button', { type: 'button', class: 'sv-btn danger', onclick: function () {
          if (!root.confirm((info.name || '이 결과') + ' 님의 결과를 지울까요? 지우면 되돌릴 수 없어요.')) return;
          token().then(function (t) { return api({ a: 'surveyDel', idToken: t, id: it.id }); })
            .then(function () { O.items = (O.items || []).filter(function (x) { return x.id !== it.id; }); O.open = null; drawOwner(); toast('지웠어요'); })
            .catch(function (e) { root.alert(e.message); });
        } }, [icon('trash'), h('span', { text: '지우기' })])
      ]),
      h('ol', { class: 'sv-anslist' }, rows)
    ]));
    el.scrollTop = 0;
  }
  function copyText(text, msg) {
    function ok() { toast(msg || '복사했어요'); }
    if (root.navigator.clipboard && root.isSecureContext) return root.navigator.clipboard.writeText(text).then(ok, fb);
    fb();
    function fb() { var ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = text; doc.body.appendChild(ta); ta.select(); try { doc.execCommand('copy'); ok(); } catch (e) { root.prompt('복사해서 쓰세요', text); } ta.remove(); }
  }
  function drawSend(body, only) {
    var who = h('input', { type: 'text', placeholder: '받는 분 이름 (선택)', maxlength: '20', value: O.to || '' });
    who.addEventListener('input', function () { O.to = who.value.trim(); cards.forEach(function (c) { c.update(); }); });
    body.appendChild(h('label', { class: 'sv-f wide sv-to' }, [h('span', { text: '받는 분 이름' }), who, h('small', { text: '적으면 질문지의 이름 칸이 미리 채워져요.' })]));
    var cards = defs().filter(function (F) { return !only || F.id === only; }).map(function (F) {
      var linkEl = h('code', { class: 'sv-link' });
      function link() { return root.location.origin + '/#sv=' + encodeURIComponent(F.id) + (O.to ? '&to=' + encodeURIComponent(O.to) : ''); }
      function msg() { return '[' + ownerName() + '] ' + (O.to ? O.to + ' 님, ' : '') + '상담 전에 ' + F.title + '를 부탁드립니다. 아래 링크에서 작성해 주세요. 작성 내용은 상담 선생님만 볼 수 있습니다.\n' + link(); }
      var count = F.items.length;
      var card = h('section', { class: 'sv-sendcard' }, [
        h('div', { class: 'sv-sc-h' }, [h('h3', { text: F.title }), h('small', { text: count + '문항' })]),
        linkEl,
        h('div', { class: 'sv-btns' }, [
          h('button', { type: 'button', class: 'sv-btn pri', onclick: function () { copyText(link(), '링크를 복사했어요'); } }, [icon('copy'), h('span', { text: '링크 복사' })]),
          root.navigator.share ? h('button', { type: 'button', class: 'sv-btn', onclick: function () { root.navigator.share({ title: F.title, text: msg().replace(/\n.*$/, ''), url: link() }).catch(function () {}); } }, [icon('share'), h('span', { text: '공유하기' })]) : null,
          h('a', { class: 'sv-btn', href: 'sms:?&body=' + encodeURIComponent(msg()), onclick: function (e) { e.currentTarget.href = 'sms:?&body=' + encodeURIComponent(msg()); } }, [icon('sms'), h('span', { text: '문자로 보내기' })]),
          h('button', { type: 'button', class: 'sv-btn', onclick: function () { copyText(msg(), '안내문과 링크를 복사했어요'); } }, [icon('copy'), h('span', { text: '안내문 복사' })]),
          h('a', { class: 'sv-btn ghost', href: link(), target: '_blank', rel: 'noopener', onclick: function (e) { e.currentTarget.href = link(); } }, [h('span', { text: '미리 보기' })])
        ])
      ]);
      card.update = function () { linkEl.textContent = link(); };
      card.update();
      body.appendChild(card);
      return card;
    });
  }

  /* 아이디(휴대폰 번호)·비밀번호 바꾸기 → GAS 가 Firebase 계정을 고침 (명함 주인 연결은 그대로) */
  function drawAccount(body) {
    var a = authGet() || {};
    var ph = h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'username', maxlength: '13', value: a.phone ? String(a.phone).replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : '' });
    var p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '4~20자', maxlength: '20' });
    var p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: '한 번 더', maxlength: '20' });
    var msg = h('p', { class: 'sv-err', role: 'alert' });
    var go = h('button', { type: 'submit', class: 'sv-btn pri' }, [h('span', { text: '바꾸기' })]);
    var f = h('form', { class: 'sv-login sv-acct' }, [
      h('p', { class: 'sv-muted', text: '아이디는 휴대폰 번호예요. 바꾸면 다음부터 새 번호와 새 비밀번호로 들어갑니다. 받은 결과와 명함은 그대로 남아요.' }),
      h('label', { class: 'sv-f wide' }, [h('span', { text: '아이디 (휴대폰 번호)' }), ph]),
      h('label', { class: 'sv-f wide' }, [h('span', { text: '새 비밀번호' }), p1]),
      h('label', { class: 'sv-f wide' }, [h('span', { text: '새 비밀번호 확인' }), p2]),
      msg, go
    ]);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var p = ph.value.replace(/\D/g, ''), n = p1.value;
      if (!/^01\d{8,9}$/.test(p)) { msg.textContent = '휴대폰 번호를 확인해 주세요.'; ph.focus(); return; }
      if (n.length < 4 || n.length > 20) { msg.textContent = '비밀번호는 4~20자로 정해 주세요.'; p1.focus(); return; }
      if (/^(.)\1+$/.test(n) || '0123456789'.indexOf(n) >= 0) { msg.textContent = '1111, 1234 같은 쉬운 번호는 쓸 수 없어요.'; p1.focus(); return; }
      if (n !== p2.value) { msg.textContent = '새 비밀번호 두 칸이 서로 달라요.'; p2.focus(); return; }
      go.disabled = true; msg.textContent = '';
      token().then(function (t) {
        if (!t) throw Object.assign(new Error('다시 로그인해 주세요.'), { code: 'AUTH' });
        return api({ a: 'account', idToken: t, page: cfg().dataPage, phone: p, pin: n });
      }).then(function () { return login(p, n); }).then(function () {
        toast('바꿨어요. 다음부터 새 아이디와 비밀번호로 들어가요');
        setTimeout(function () { close(); }, 1600);
      }).catch(function (x) {
        go.disabled = false; msg.textContent = x.message;
        if (x.code === 'AUTH' || x.code === 'NOT_OWNER') { authSet(null); setTimeout(drawLogin, 1200); }
      });
    });
    body.appendChild(f);
  }

  MP.Survey = {
    route: function (hash) {
      var m = /^#sv=([^&]+)(?:&to=([^&]*))?/.exec(hash || '');
      if (m) { var to = ''; try { to = decodeURIComponent(m[2] || ''); } catch (e) {} openForm(decodeURIComponent(m[1]), to.slice(0, 20)); return true; }
      var sm = /^#svsend=([^&]+)/.exec(hash || '');
      if (sm) { openOwner('send', decodeURIComponent(sm[1])); return true; }
      if (hash === '#results') { openResults(); return true; }
      if (hash === '#account') { openOwner('account'); return true; }
      return false;
    },
    isOpen: function () { return !!S; },
    close: close
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
