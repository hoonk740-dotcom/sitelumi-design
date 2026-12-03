/**
 * 미픽 v2 · 편집기 불러오기 (코어에 포함, 아주 작음)
 * ------------------------------------------------------------
 * 주소 끝이 #edit 이 되면(= [내 명함 고치기]) 편집기 페이지(mp-editor)를 그때 받아 실행.
 * 방문자는 편집기 코드를 받지 않으므로 명함 속도에 영향 없음.
 * MP.EDITOR = { blog, store, page }, MP.API 는 GAS STEP2 가 코어에 넣어 줌.
 */
(function (root) {
  'use strict';
  var MP = root.MP;
  if (!MP) return;
  var loading = null, seq = 0;

  function jsonp(origin, kind, id) {
    return new Promise(function (res, rej) {
      var cb = '__mped' + (++seq) + Date.now().toString(36), s = document.createElement('script');
      var t = setTimeout(function () { done(); rej(new Error('시간 초과')); }, 15000);
      function done() { clearTimeout(t); try { delete root[cb]; } catch (e) { root[cb] = undefined; } s.remove(); }
      root[cb] = function (j) { done(); res((j && j.entry && j.entry.content && j.entry.content.$t) || ''); };
      s.onerror = function () { done(); rej(new Error('불러오기 실패')); };
      s.src = origin + '/feeds/' + (kind === 'posts' ? 'posts' : 'pages') + '/default/' + encodeURIComponent(id) +
        '?alt=json-in-script&callback=' + cb + '&t=' + Date.now();
      document.head.appendChild(s);
    });
  }
  function b64utf8(b) {
    var bin = atob(b), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(u);
  }

  /* ── 로그인 공통: 휴대폰 번호 + 비밀번호(4자리 이상). Firebase 는 6자 이상만 받으므로 앞에 정해진 글자를 붙여 저장
   *    (예전에 6자리로 정한 계정은 원래 비밀번호로도 한 번 더 시도) ── */
  MP.pwKey = function (pin) { return 'mp!' + String(pin || ''); };
  MP.fbSignIn = function (key, phone, pin) {
    function go(pw) {
      return fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: phone + '@miipick.card', password: pw, returnSecureToken: true })
      }).then(function (r) { return r.json(); });
    }
    return go(MP.pwKey(pin)).then(function (j) {
      if (j.error && String(pin).length >= 6 && /INVALID|NOT_FOUND/.test(String(j.error.message))) return go(String(pin));
      return j;
    });
  };

  function loadEditor() {
    if (MP.Editor) return Promise.resolve();
    if (loading) return loading;
    var E = MP.EDITOR;
    if (!E || !E.page) return Promise.reject(new Error('편집기 설정이 없어요'));
    loading = jsonp(E.blog, E.store, E.page).then(function (html) {
      var s = String(html), a = s.indexOf('~~MPB~~'), z = s.indexOf('~~MPE~~');
      var p = (a < 0 || z < a ? '' : s.slice(a + 7, z).replace(/\s+/g, '')).split(':');
      if (p[0] !== 'editor' || !p[2]) throw new Error('편집기 형식 오류');
      var o = JSON.parse(b64utf8(p[2]));
      var st = document.createElement('style'); st.id = 'mp-editor-css'; st.textContent = o.css; document.head.appendChild(st);
      var sc = document.createElement('script'); sc.textContent = o.js; document.head.appendChild(sc);
      if (!MP.Editor) throw new Error('편집기 실행 실패');
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }

  function busy(on) {
    var el = document.getElementById('mp-ed-boot');
    if (!on) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = 'mp-ed-boot';
    el.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(15,18,25,.35);font:600 15px/1.4 system-ui,sans-serif;color:#fff');
    el.textContent = '편집기를 여는 중…';
    document.body.appendChild(el);
  }

  function check() {
    var hs = root.location.hash, rm = /^#pwreset=([a-f0-9]{40})$/.exec(hs);
    if (rm && MP.SURVEY) return;   /* 상담 질문지를 쓰는 명함은 상담사 화면이 맡음 */
    if ((hs !== '#edit' && !rm) || !MP.current || (MP.Editor && MP.Editor.isOpen && MP.Editor.isOpen())) return;
    busy(true);
    loadEditor().then(function () { busy(false); MP.Editor.open(MP.current, rm ? { reset: rm[1] } : null); })
      .catch(function (e) {
        busy(false);
        root.alert('편집기를 열지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.\n(' + (e && e.message || '오류') + ')');
        try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (x) {}
      });
  }
  root.addEventListener('hashchange', check);
  MP.__checkEdit = check;
  MP.loadEditor = loadEditor;

  /* ── 판매자 전용 명함 설치 마법사: 판매자 블로그 + MP.INSTALL 이 있을 때만 ── */
  var SELLER_HOSTS = /^(miipick-lab|miipick)\.blogspot\.com$/;
  MP.sellerInstall = function () {
    var I = MP.INSTALL;
    return !!(I && I.page && root.location && SELLER_HOSTS.test(root.location.hostname));
  };
  var instLoading = null;
  function loadInstaller() {
    if (MP.Installer) return Promise.resolve();
    if (instLoading) return instLoading;
    var I = MP.INSTALL;
    instLoading = jsonp(I.blog, I.store, I.page).then(function (html) {
      var s = String(html), a = s.indexOf('~~MPB~~'), z = s.indexOf('~~MPE~~');
      var p = (a < 0 || z < a ? '' : s.slice(a + 7, z).replace(/\s+/g, '')).split(':');
      if (p[0] !== 'install' || !p[2]) throw new Error('설치 화면 형식 오류');
      var o = JSON.parse(b64utf8(p[2]));
      var st = document.createElement('style'); st.id = 'mp-install-css'; st.textContent = o.css; document.head.appendChild(st);
      var sc = document.createElement('script'); sc.textContent = o.js; document.head.appendChild(sc);
      if (!MP.Installer) throw new Error('설치 화면 실행 실패');
    }).catch(function (e) { instLoading = null; throw e; });
    return instLoading;
  }
  function checkInstall() {
    if (root.location.hash !== '#install' || !MP.sellerInstall() || (MP.Installer && MP.Installer.isOpen())) return;
    busy(true);
    var el = document.getElementById('mp-ed-boot'); if (el) el.textContent = '설치 화면을 여는 중…';
    loadInstaller().then(function () { busy(false); MP.Installer.open(); })
      .catch(function (e) {
        busy(false);
        root.alert('설치 화면을 열지 못했어요. (' + (e && e.message || '오류') + ')');
        try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (x) {}
      });
  }
  root.addEventListener('hashchange', checkInstall);
  MP.__checkInstall = checkInstall;

  /* ── 상담 질문지: #sv=양식 (상담받는 분) · #results (명함 주인) — MP.SURVEY 가 있는 명함만 ── */
  var svLoading = null;
  function loadSurvey() {
    if (MP.Survey) return Promise.resolve();
    if (svLoading) return svLoading;
    var I = MP.SURVEY;
    svLoading = jsonp(I.blog, I.store, I.page).then(function (html) {
      var s = String(html), a = s.indexOf('~~MPB~~'), z = s.indexOf('~~MPE~~');
      var p = (a < 0 || z < a ? '' : s.slice(a + 7, z).replace(/\s+/g, '')).split(':');
      if (p[0] !== 'survey' || !p[2]) throw new Error('질문지 형식 오류');
      var o = JSON.parse(b64utf8(p[2]));
      MP.SurveyDefs = o.defs || { forms: [] };
      var st = document.createElement('style'); st.id = 'mp-survey-css'; st.textContent = o.css; document.head.appendChild(st);
      var sc = document.createElement('script'); sc.textContent = o.js; document.head.appendChild(sc);
      if (!MP.Survey) throw new Error('질문지 실행 실패');
    }).catch(function (e) { svLoading = null; throw e; });
    return svLoading;
  }
  function checkSurvey() {
    var hs = root.location.hash;
    if (!MP.SURVEY || !/^#(sv=|svsend=|results$|account$|pwreset=)/.test(hs) || (MP.Survey && MP.Survey.isOpen())) return;
    busy(true);
    var el = document.getElementById('mp-ed-boot'); if (el) el.textContent = /^#sv=/.test(hs) ? '질문지를 여는 중…' : /^#svsend=/.test(hs) ? '보내기 화면을 여는 중…' : /^#account/.test(hs) ? '계정 설정을 여는 중…' : /^#pwreset=/.test(hs) ? '비밀번호 화면을 여는 중…' : '상담 결과를 여는 중…';
    loadSurvey().then(function () { busy(false); MP.Survey.route(root.location.hash); })
      .catch(function (e) {
        busy(false);
        root.alert('질문지를 열지 못했어요. (' + (e && e.message || '오류') + ')');
        try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (x) {}
      });
  }
  root.addEventListener('hashchange', checkSurvey);
  MP.__checkSurvey = checkSurvey;
})(typeof globalThis !== 'undefined' ? globalThis : this);
