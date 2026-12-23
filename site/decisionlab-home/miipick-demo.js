/* 미픽 체험 명함 (디씨젼랩 /p/miipick.html 전체 화면 iframe 안)
 * 진짜 미픽 v2 렌더러·편집기를 그대로 쓰고, 서버(GAS·Firebase)만 이 브라우저 localStorage 로 바꿔 끼움.
 * 필요: schema.js · render.js · cropper.js · editor.js 를 먼저 불러오고, window.MP_DEMO_CARD 에 견본 카드.
 */
(function (W) {
  'use strict';
  var MP = W.MP, K = 'mp-demo-card', KP = 'mp-demo-photos';
  var FMT = { w: 'webp', j: 'jpeg', p: 'png' };
  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function photos() { return get(KP) || {}; }

  /* 저장된 사진 → 미픽 사진 글 본문 형식 (id.v:fmt:w:h:base64;…) */
  function photoPost() {
    var P = photos(), t = [];
    Object.keys(P).forEach(function (id) {
      var p = P[id];
      t.push(id + '.f:' + p.fmt + ':' + p.w + ':' + p.h + ':' + p.f);
      if (p.t) t.push(id + '.t:' + p.fmt + ':' + p.w + ':' + p.h + ':' + p.t);
    });
    return '~~MPB~~' + t.join(';') + '~~MPE~~';
  }

  /* 미픽 서버(GAS) 대신 답하는 곳 */
  function api(r) {
    if (r.a === 'whoami') return { ok: true, owner: true };
    if (r.a === 'acctInfo') return { ok: true, phone: '01000000000', mail: '' };
    if (r.a !== 'save') return { ok: false, msg: '체험 명함에서는 계정 기능을 쓸 수 없어요. 내용과 사진은 고칠 수 있어요.' };
    var card = MP.normalize(r.card), up = r.uploads || {}, P = photos();
    Object.keys(up).forEach(function (id) {
      var u = up[id], m = card.media[id];
      if (!m || !u || !u.f) return;
      P[id] = { fmt: u.fmt, w: u.w | 0, h: u.h | 0, f: u.f, t: u.t || '' };
      m.post = 'demo'; m.fmt = FMT[u.fmt] || 'webp'; m.thumb = !!u.t; m.w = u.w | 0; m.h = u.h | 0;
      m.hash = Date.now().toString(36) + id.slice(-4);
    });
    Object.keys(P).forEach(function (id) { if (!card.media[id]) delete P[id]; });   // 지운 사진은 같이 지움
    card.rev = (+r.baseRev || 0) + 1;
    try { localStorage.setItem(KP, JSON.stringify(P)); localStorage.setItem(K, JSON.stringify(card)); }
    catch (e) { return { ok: false, msg: '이 브라우저의 저장 공간이 모자라요. 사진 수를 줄이거나 상단 [처음 견본으로]를 눌러 주세요.' }; }
    return { ok: true, rev: card.rev, card: card };
  }

  MP.API = 'https://miipick-demo.invalid/api';
  W.MP_CONFIG = { fbKey: 'demo', dataPage: 'demo', store: 'pages' };
  MP.fbSignIn = function () { return Promise.resolve({ localId: 'demo', idToken: 'demo', refreshToken: 'demo', expiresIn: '86400' }); };
  try { localStorage.setItem('mp:auth', JSON.stringify({ uid: 'demo', id: 'demo', rt: 'demo', exp: Date.now() + 864e5, phone: '01000000000' })); } catch (e) {}

  var json = function (o) { return Promise.resolve(new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } })); };
  var realFetch = W.fetch.bind(W);
  W.fetch = function (u, o) {
    var s = String(u && u.url || u);
    if (s === MP.API) return json(api(JSON.parse((o && o.body) || '{}')));
    if (/\/feeds\/pages\/default\/demo\b/.test(s)) return json({ entry: { content: { $t: photoPost() } } });   // 편집기가 저장된 사진 읽을 때
    return realFetch(u, o);
  };

  var view = MP.render(document.getElementById('mp-root'), MP.normalize(get(K) || W.MP_DEMO_CARD), {
    mode: 'view', preview: true, pageUrl: 'https://www.decisionlabx.com/p/miipick.html',
    fetchPost: function () { return Promise.resolve(photoPost()); },
    onEdit: function () { if (!MP.Editor.isOpen()) MP.Editor.open(view); }
  });
  MP.current = view;
})(window);
