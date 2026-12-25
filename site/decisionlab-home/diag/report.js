/* 디씨젼랩 AI 추천 진단 결과지
   - 진단 페이지(#dgxApp, data-gas=진단 서버 주소): 입력 → 진단 서버 + 속도 → 결과지(대시보드 · A4 상담용 출력)
   서버가 돌려준 글자는 모두 textContent로만 넣는다 (외부 사이트 내용이라 HTML로 넣지 않음) */
(function () {
  'use strict';
  var D = document, W = window;
  var PAGE = '/p/diagnosis.html';

  var app = D.getElementById('dgxApp');
  if (!app) return;
  var GAS = app.getAttribute('data-gas');
  var $ = function (id) { return D.getElementById(id); };
  var form = $('dgxForm'), inp = $('dgxUrl'), btn = $('dgxBtn'), msg = $('dgxMsg'), run = $('dgxRun'), rep = $('dgxRep');
  var NS = 'http://www.w3.org/2000/svg';
  var ST = { pass: '통과', warn: '보완', fail: '미흡', na: '측정 전' };
  var IMP = { 3: '높음', 2: '보통', 1: '낮음' }, EFF = { 1: '낮음 · 1일 안', 2: '보통 · 1~2주', 3: '높음 · 구조 변경' };
  var reduce = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var R = null, SP = null, cwvMode = 'self';

  function el(tag, cls, txt, attrs) {
    var e = D.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function svg(tag, attrs, txt) { var e = D.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; return e; }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function badge(st) { return el('span', 'dgx-st ' + st, ST[st]); }
  function grade(s) { return s >= 95 ? 'A+' : s >= 88 ? 'A' : s >= 80 ? 'B+' : s >= 72 ? 'B' : s >= 64 ? 'C+' : s >= 55 ? 'C' : s >= 45 ? 'D' : 'F'; }
  function total(areas) { var w = 0, s = 0; areas.forEach(function (a) { if (a.score !== null) { w += a.w; s += a.score * a.w; } }); return w ? Math.round(s / w) : 0; }
  function animTrack(i, v) { i.style.transform = 'scaleX(0)'; requestAnimationFrame(function () { requestAnimationFrame(function () { i.style.transform = 'scaleX(' + Math.max(0, Math.min(1, v)) + ')'; }); }); }
  function cls(v) { return v >= 80 ? '' : v >= 55 ? 'lo' : 'vlo'; }

  /* ---------- 속도 영역: 서버 결과를 항목으로 바꿔 점수에 넣는다 ---------- */
  function perfItems() {
    if (SP && SP.ok && SP.items) return SP.items;
    var why = SP ? '측정하지 못함 (사이트가 응답하지 않음)' : '측정 중';
    return [{ area: 'performance', id: 'lcp', name: '모바일 첫 큰 화면 표시 (예상 LCP)', st: 'na', now: why, expect: '2.5초 이하', fix: '', imp: 3, eff: 2, code: '' }];
  }
  function merged() {
    var items = R.items.filter(function (i) { return i.area !== 'performance'; }).concat(perfItems());
    var areas = R.areas.map(function (a) {
      if (a.id !== 'performance') return a;
      var its = items.filter(function (i) { return i.area === 'performance' && i.st !== 'na'; });
      var ws = its.reduce(function (s, i) { return s + i.imp; }, 0), got = its.reduce(function (s, i) { return s + (i.st === 'pass' ? i.imp : i.st === 'warn' ? i.imp / 2 : 0); }, 0);
      return { id: a.id, name: a.name, w: a.w, score: its.length ? Math.round(got / ws * 100) : null };
    });
    var cnt = { pass: 0, warn: 0, fail: 0 };
    items.forEach(function (i) { if (i.area !== 'ref' && cnt[i.st] !== undefined) cnt[i.st]++; });
    var t = total(areas);
    return { items: items, areas: areas, score: t, grade: grade(t), counts: cnt };
  }

  /* ---------- 그리기 ---------- */
  function render() {
    var M = merged(), areaName = {};
    M.areas.forEach(function (a) { areaName[a.id] = a.name; });
    rep.textContent = '';

    // 1. 요약
    var p1 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH1' });
    var top = el('div', 'dgx-bar-top');
    var meta = el('div', 'dgx-meta');
    add(meta, el('b', null, R.siteName || R.url), D.createTextNode('  ' + R.url));
    meta.appendChild(el('br'));
    meta.appendChild(D.createTextNode('진단 ' + new Date(R.at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) + ' · 디씨젼랩 AI 추천 진단 v2'));
    var acts = el('div', 'dgx-noprint', null, { style: 'display:flex;gap:8px;flex-wrap:wrap' });
    var pr = el('button', 'dgx-btn is-line is-sm', '상담용 리포트 · PDF 저장', { type: 'button' });
    pr.addEventListener('click', printReport);
    var sh = el('button', 'dgx-btn is-line is-sm', '결과 주소 복사', { type: 'button' });
    sh.addEventListener('click', function () { copy(location.href, sh, '결과 주소 복사'); });
    var rf = el('button', 'dgx-btn is-line is-sm', '새로 측정', { type: 'button' });
    rf.addEventListener('click', function () { start(R.url, true); });
    add(acts, rf, sh, pr);
    add(top, meta, acts);
    var kick = el('span', 'dgx-kick', '01 · 한눈에 보기');
    var h = el('h2', null, '진단 결과 요약', { id: 'dgxH1' });
    var hero = el('div', 'dgx-hero');
    var g = el('div', 'dgx-gauge', null, { role: 'img', 'aria-label': '종합 ' + M.score + '점, ' + M.grade + ' 등급' });
    var s = svg('svg', { viewBox: '0 0 200 200' }), C = 2 * Math.PI * 86;
    var val = svg('circle', { class: 'val', cx: 100, cy: 100, r: 86, 'stroke-dasharray': C, 'stroke-dashoffset': C });
    add(s, svg('circle', { class: 'trk', cx: 100, cy: 100, r: 86 }), val);
    var gin = el('div', 'in'); add(gin, el('div', 'g', M.grade), el('div', 's', M.score + ' / 100점'));
    add(g, s, gin);
    requestAnimationFrame(function () { requestAnimationFrame(function () { val.setAttribute('stroke-dashoffset', C * (1 - M.score / 100)); }); });
    var right = el('div');
    var measured = M.areas.filter(function (a) { return a.score !== null; }).sort(function (a, b) { return b.score - a.score; });
    var best = measured[0], worst = measured[measured.length - 1];
    var sum = el('p', 'dgx-sum');
    if (best && worst && best !== worst) {
      add(sum, D.createTextNode('검색 노출 기반 중 '), el('b', null, best.name + '(' + best.score + '점)'), D.createTextNode('은 잘 갖춰져 있지만, '), el('b', null, worst.name + '(' + worst.score + '점)'), D.createTextNode(' 영역에서 검색 유입과 AI 추천 기회를 놓치고 있습니다.'));
    } else sum.textContent = '진단한 영역의 결과입니다.';
    var cnt = el('ul', 'dgx-cnt');
    [['p', '통과', M.counts.pass], ['w', '보완 필요', M.counts.warn], ['f', '즉시 조치', M.counts.fail]].forEach(function (c) { var li = el('li', c[0]); add(li, el('b', null, c[2] + '건'), D.createTextNode(c[1])); cnt.appendChild(li); });
    var bd = el('div', 'dgx-badges');
    var b1 = el('span', 'dgx-badge ok'); add(b1, el('i'), D.createTextNode('디씨젼랩 자체 규칙 엔진 · 외부 AI 미사용'));
    var sOk = SP && SP.ok, b2 = el('span', 'dgx-badge ' + (sOk ? 'ok' : 'wa')); add(b2, el('i'), D.createTextNode(sOk ? '모바일 속도 자체 측정 반영' + (SP.crux ? ' · 구글 실사용자 값 포함' : '') : '속도 측정 실패 · 점수에서 제외'));
    add(bd, b1, b2);
    add(right, sum, cnt, bd);
    add(hero, g, right);
    // 레이더 + 영역 목록
    var two = el('div', 'dgx-two');
    var rc = el('div', 'dgx-card dgx-radar'); add(rc, el('h3', null, '10개 영역 균형'), radar(M.areas), el('p', 'dgx-hint', '점선은 디씨젼랩 목표선(85점)입니다. 측정 전 영역은 0으로 그려집니다.'));
    var lc = el('div', 'dgx-card'); lc.appendChild(el('h3', null, '영역별 점수 (가중치)'));
    var ul = el('ul', 'dgx-arealist');
    M.areas.forEach(function (a) {
      var li = el('li'), lk = el('a', null, a.name, { href: '#dgxA-' + a.id }), tr = el('span', 'dgx-track'), i = el('i', cls(a.score || 0));
      tr.appendChild(i); add(li, lk, tr, el('em', null, a.score === null ? '-' : a.score)); ul.appendChild(li);
      animTrack(i, (a.score || 0) / 100);
    });
    lc.appendChild(ul);
    add(two, rc, lc);
    add(p1, top, kick, h, hero, el('div', null, null, { style: 'height:16px' }), two);
    rep.appendChild(p1);

    // 2. 우선순위
    var issues = M.items.filter(function (i) { return (i.st === 'fail' || i.st === 'warn') && i.area !== 'ref'; })
      .map(function (i) { i.score = i.imp * (i.st === 'fail' ? 1.5 : 1) - i.eff * .4; return i; })
      .sort(function (a, b) { return b.score - a.score; });
    var p2 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH2' });
    add(p2, el('span', 'dgx-kick', '02 · 먼저 할 일'), el('h2', null, '핵심 개선 과제 TOP 5', { id: 'dgxH2' }));
    if (!issues.length) p2.appendChild(el('div', 'dgx-empty', '규칙 점검 항목은 모두 통과했습니다.'));
    else {
      var tw = el('div', 'dgx-tablewrap'), tb = el('table', 'dgx-top5'), th = el('thead'), tr0 = el('tr');
      ['순위', '개선 항목', '현재 상태', '효과', '난이도'].forEach(function (t) { tr0.appendChild(el('th', null, t, { scope: 'col' })); });
      th.appendChild(tr0); tb.appendChild(th);
      var tbody = el('tbody');
      issues.slice(0, 5).forEach(function (it, n) {
        var tr = el('tr'), td2 = el('td'); add(td2, badge(it.st), D.createTextNode(' '), el('b', null, it.name), el('div', 'dgx-hint', areaName[it.area] || ''));
        add(tr, el('td', null, String(n + 1)), td2, el('td', null, it.now), el('td', null, IMP[it.imp]), el('td', null, EFF[it.eff]));
        tbody.appendChild(tr);
      });
      tb.appendChild(tbody); tw.appendChild(tb);
      var two2 = el('div', 'dgx-two', null, { style: 'margin-top:16px' });
      var qc = el('div', 'dgx-card dgx-quad'); add(qc, el('h3', null, '효과 × 난이도'), quad(issues.slice(0, 10)), el('p', 'dgx-hint', '왼쪽 위(쉽고 효과 큰 일)부터 하세요. 숫자는 우선순위입니다. 빨간 점은 즉시 조치 항목입니다.'));
      var ol = el('div', 'dgx-card'); ol.appendChild(el('h3', null, '우선순위 6~10'));
      var ol2 = el('ol', null, null, { start: '6', style: 'margin:0;padding-left:1.4em;font-size:.9em' });
      issues.slice(5, 10).forEach(function (it) { var li = el('li'); add(li, el('b', null, it.name), D.createTextNode(' · ' + (areaName[it.area] || ''))); ol2.appendChild(li); });
      if (!issues.slice(5, 10).length) ol2.appendChild(el('li', null, '추가 과제가 없습니다.'));
      ol.appendChild(ol2);
      add(two2, qc, ol);
      add(p2, tw, two2);
    }
    rep.appendChild(p2);

    // 3. AI 검색 준비도 (로봇 + 검색 결과 미리보기)
    var p3 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH3' });
    add(p3, el('span', 'dgx-kick', '03 · AI·검색 로봇'), el('h2', null, '검색·AI 로봇이 들어올 수 있나요?', { id: 'dgxH3' }), el('p', null, 'robots.txt 기준으로 로봇별 출입 허용 여부를 봤습니다. 막혀 있으면 그 서비스의 검색 결과나 AI 답변에 나오기 어렵습니다.'));
    var bl = el('ul', 'dgx-bots');
    R.bots.forEach(function (b) { var li = el('li', b.allowed === null ? 'u' : b.allowed ? 'y' : 'n'); add(li, el('b', null, b.label), el('small', null, b.ua), el('span', null, b.allowed === null ? '확인 불가' : b.allowed ? '허용' : '차단')); bl.appendChild(li); });
    p3.appendChild(bl);
    var serpH = el('h3', null, '검색 결과에 이렇게 보입니다', { style: 'margin-top:22px' });
    var serp = el('div', 'dgx-serp');
    var host = R.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    var gb = el('div', 'box'); add(gb, el('div', 'who', 'GOOGLE'), el('div', 'u', (R.siteName || host) + ' · ' + R.url), el('div', 't', R.title || '(제목 없음)'), el('div', 'd', R.desc || '(검색 설명이 없어 검색엔진이 본문 일부를 임의로 보여 줍니다)'));
    var nb = el('div', 'box'); add(nb, el('div', 'who', 'NAVER'), el('div', 't nv', R.title || '(제목 없음)'), el('div', 'u', host), el('div', 'd', R.desc || '(검색 설명 없음)'));
    add(serp, gb, nb);
    add(p3, serpH, serp, el('p', 'dgx-hint', '실제 화면은 검색어와 기기에 따라 검색엔진이 다르게 만듭니다. 참고용 미리보기입니다.'));
    if (R.keywords && R.keywords.length) {
      var kt = el('table'), kh = el('tr'), kb = el('tbody'), kw = el('div', 'dgx-tablewrap');
      ['본문 핵심어', '본문 횟수', '제목', '검색 설명', '소제목'].forEach(function (t) { kh.appendChild(el('th', null, t, { scope: 'col' })); });
      add(kt, add(el('thead'), kh), kb);
      R.keywords.slice(0, 6).forEach(function (k) {
        var tr = el('tr'); add(tr, el('td', null, k.w), el('td', null, k.n + '회'));
        [k.title, k.desc, k.head].forEach(function (v) { tr.appendChild(el('td', v ? 'y' : 'n', v ? '있음' : '없음')); });
        kb.appendChild(tr);
      });
      add(p3, el('h3', null, '본문 핵심어가 제목·설명에도 있나요?', { style: 'margin-top:22px' }), add(kw, kt), el('p', 'dgx-hint', '본문에 많이 나오는 말이 제목·검색 설명에 없으면 검색엔진이 페이지 주제를 다르게 읽습니다. 업종·지역·대표 서비스 낱말은 세 곳에 함께 두세요.'));
    }
    rep.appendChild(p3);

    // 4. 속도
    var p4 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH4' });
    add(p4, el('span', 'dgx-kick', '04 · 속도·모바일'), el('h2', null, '모바일 속도 (Core Web Vitals)', { id: 'dgxH4' }));
    p4.appendChild(cwvBlock());
    rep.appendChild(p4);

    // 5. 영역별 상세
    var p5 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH5' });
    add(p5, el('span', 'dgx-kick', '05 · 상세 진단'), el('h2', null, '영역별 상세와 바로 쓰는 수정 코드', { id: 'dgxH5' }), el('p', null, '항목마다 지금 상태(증거), 기준, 고치는 방법을 적었습니다. 「수정 코드 보기」는 사이트에 붙여 넣을 수 있는 초안입니다. 괄호 안은 실제 값으로 바꿔 주세요.'));
    M.areas.forEach(function (a) { p5.appendChild(areaBlock(a, M.items.filter(function (i) { return i.area === a.id; }), a.score !== null && a.score < 80)); });
    var refIts = M.items.filter(function (i) { return i.area === 'ref'; });
    if (refIts.length) p5.appendChild(areaBlock({ id: 'ref', name: '참고 (점수 제외)', w: 0, score: null }, refIts, false, '메일 보안·광고 도구처럼 검색 순위와 직접 관계없는 항목'));
    rep.appendChild(p5);

    // 6. 로드맵
    var p6 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'dgxH6' });
    add(p6, el('span', 'dgx-kick', '06 · 실행 계획'), el('h2', null, '1주 · 1개월 · 3개월 실행 계획', { id: 'dgxH6' }));
    var road = el('div', 'dgx-road');
    [[1, '1주 안', '바로 고치는 일 (코드 몇 줄)'], [2, '1개월', '구조 다듬기'], [3, '3개월', '콘텐츠·권위 쌓기']].forEach(function (r) {
      var sec = el('section'), h3 = el('h3'); add(h3, el('small', null, r[1]), D.createTextNode(r[2]));
      var u = el('ul'), list = issues.filter(function (i) { return i.eff === r[0]; });
      list.slice(0, 7).forEach(function (i) { u.appendChild(el('li', null, i.name)); });
      if (r[0] === 3) ['외부 사이트 언급·링크(백링크) 늘리기', '최신 사실(가격·인증·통계) 정기 갱신', '3개월 뒤 같은 주소로 다시 진단해 비교'].forEach(function (t) { u.appendChild(el('li', null, t)); });
      if (!u.children.length) u.appendChild(el('li', null, '해당 과제 없음'));
      add(sec, h3, u); road.appendChild(sec);
    });
    var cta = el('div', 'dgx-cta dgx-noprint');
    add(cta, el('a', 'dgx-btn', '이대로 고치는 기획 받기 (의뢰서)', { href: '/p/brief.html?from=diag&url=' + encodeURIComponent(R.url) }), el('a', 'dgx-btn is-line', '실제 AI 답변에 나오는지 보기', { href: '/p/ai-visibility.html?url=' + encodeURIComponent(R.url) }), el('a', 'dgx-btn is-line', 'AI 추천 최적화 홈페이지 상담', { href: '/#contact' }));
    add(p6, road, cta, el('p', 'dgx-note', '이 결과지는 페이지 원본 HTML, robots.txt, llms.txt, sitemap.xml, DNS 기록, 페이지 리소스를 외부 AI나 유료 도구 없이 디씨젼랩 자체 규칙으로 점검한 결과입니다. 백링크 수와 검색어 순위처럼 유료 자료가 필요한 항목, 실제 AI 답변 노출 여부는 포함하지 않습니다. 같은 주소의 결과는 6시간 동안 같게 보이며, 입력한 주소는 저장하지 않습니다. · 디씨젼랩 decisionlabx.com'));
    rep.appendChild(p6);
    rep.hidden = false;
  }

  function radar(areas) {
    var n = areas.length, cx = 170, cy = 150, r = 105, s = svg('svg', { viewBox: '-60 -6 460 312', role: 'img', 'aria-label': '10개 영역 점수 방사형 그래프' });
    var pt = function (i, v) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r * v, cy + Math.sin(a) * r * v]; };
    [.25, .5, .75, 1].forEach(function (k) { s.appendChild(svg('polygon', { class: 'grid', points: areas.map(function (a, i) { return pt(i, k).join(','); }).join(' ') })); });
    areas.forEach(function (a, i) { var p = pt(i, 1); s.appendChild(svg('line', { class: 'grid', x1: cx, y1: cy, x2: p[0], y2: p[1] })); });
    s.appendChild(svg('polygon', { class: 'goal', points: areas.map(function (a, i) { return pt(i, .85).join(','); }).join(' ') }));
    s.appendChild(svg('polygon', { class: 'me', points: areas.map(function (a, i) { return pt(i, (a.score || 0) / 100).join(','); }).join(' ') }));
    areas.forEach(function (a, i) {
      var p = pt(i, 1.2), anchor = Math.abs(p[0] - cx) < 8 ? 'middle' : p[0] > cx ? 'start' : 'end';
      s.appendChild(svg('text', { x: p[0], y: p[1] + 4, 'text-anchor': anchor }, a.name + ' ' + (a.score === null ? '-' : a.score)));
    });
    return s;
  }

  function quad(list) {
    var s = svg('svg', { viewBox: '0 0 340 260', role: 'img', 'aria-label': '효과와 난이도 사분면' }), x0 = 40, y0 = 20, w = 280, h = 200;
    add(s, svg('rect', { class: 'qw', x: x0, y: y0, width: w / 2, height: h / 2, rx: 8 }),
      svg('line', { class: 'ax', x1: x0, y1: y0 + h, x2: x0 + w, y2: y0 + h }), svg('line', { class: 'ax', x1: x0, y1: y0, x2: x0, y2: y0 + h }),
      svg('line', { class: 'ax', x1: x0 + w / 2, y1: y0, x2: x0 + w / 2, y2: y0 + h, 'stroke-dasharray': '3 4' }), svg('line', { class: 'ax', x1: x0, y1: y0 + h / 2, x2: x0 + w, y2: y0 + h / 2, 'stroke-dasharray': '3 4' }),
      svg('text', { class: 'lb', x: x0 + 8, y: y0 + 16 }, '쉽고 효과 큼'), svg('text', { x: x0 + w, y: y0 + h + 18, 'text-anchor': 'end' }, '어려움 →'), svg('text', { x: x0, y: y0 + h + 18 }, '쉬움'),
      svg('text', { x: 14, y: y0 + h / 2, transform: 'rotate(-90 14 ' + (y0 + h / 2) + ')', 'text-anchor': 'middle' }, '효과 큼 ↑'));
    var used = {};
    list.forEach(function (it, n) {
      var key = it.eff + '-' + it.imp, k = used[key] = (used[key] || 0) + 1;
      var x = x0 + (it.eff - .5) / 3 * w + ((k - 1) % 3 - 1) * 18, y = y0 + h - (it.imp - .5) / 3 * h + Math.floor((k - 1) / 3) * 18 - 6;
      var gr = svg('g', {});
      add(gr, svg('title', {}, (n + 1) + '. ' + it.name), svg('circle', { class: 'dot' + (it.st === 'fail' ? ' f' : ''), cx: x, cy: y, r: 9 }), svg('text', { class: 'n', x: x, y: y }, String(n + 1)));
      s.appendChild(gr);
    });
    return s;
  }

  function cwvBlock() {
    var box = el('div');
    if (!SP) { box.appendChild(el('div', 'dgx-empty', '모바일 속도를 재는 중입니다. 10~30초 걸립니다.')); return box; }
    if (!SP.ok || !SP.self) { box.appendChild(el('div', 'dgx-empty', '사이트가 속도 측정 요청에 응답하지 않아 속도는 점수에서 뺐습니다.')); return box; }
    var S = SP.self, C = SP.crux, hasC = C && (C.lcp || C.inp || C.cls);
    if (!hasC) cwvMode = 'self';
    if (hasC) {
      var tabs = el('div', 'dgx-tabs dgx-noprint', null, { role: 'tablist' });
      [['self', '디씨젼랩 자체 측정'], ['crux', '구글 실사용자 (CrUX)']].forEach(function (tb) {
        var b = el('button', null, tb[1], { type: 'button', role: 'tab', 'aria-selected': String(cwvMode === tb[0]) });
        b.addEventListener('click', function () { cwvMode = tb[0]; box.replaceWith(cwvBlock()); });
        tabs.appendChild(b);
      });
      box.appendChild(tabs);
    }
    var crux = cwvMode === 'crux', sec = function (v) { return v.toFixed(1) + '초'; };
    var defs = crux ? [
      ['LCP', '첫 큰 화면 표시', C.lcp && C.lcp.v, 2.5, 4, 6, sec],
      ['INP', '눌렀을 때 반응', C.inp && C.inp.v, 200, 500, 800, function (v) { return Math.round(v) + 'ms'; }],
      ['CLS', '화면 밀림', C.cls && C.cls.v, .1, .25, .4, function (v) { return v.toFixed(2); }]
    ] : [
      ['LCP', '첫 큰 화면 표시 (예상)', S.lcp, 2.5, 4, 8, function (v) { return v.toFixed(1) + '초' + (S.conf === 'low' ? '+' : ''); }],
      ['FCP', '첫 글자 표시 (예상)', S.fcp, 1.8, 3, 6, sec],
      ['서버', '서버 응답', S.server, .8, 1.8, 3, function (v) { return v.toFixed(2) + '초'; }],
      ['무게', '첫 화면에서 받는 양', S.totalKB / 1024, 1.6, 3, 6, function (v) { return v.toFixed(1) + 'MB'; }]
    ];
    if (!crux && S.conf) {
      var cf = el('div', 'dgx-conf ' + S.conf), CL = { high: '높음', mid: '보통', low: '낮음' };
      add(cf, el('b', null, '측정 신뢰도 ' + CL[S.conf]), el('span', null, S.why && S.why.length ? ' \u00b7 ' + S.why.join(' \u00b7 ') : ' \u00b7 정적 HTML 사이트라 실제 크롬 측정과 차이가 작습니다 (\u00b10.5초 안팎)'));
      box.appendChild(cf);
    }
    var rows = el('div', 'dgx-cwv');
    defs.forEach(function (d) {
      var row = el('div', 'row'), nm = el('div', 'nm'); add(nm, el('b', null, d[0]), el('small', null, d[1]));
      var sc = el('div', 'scale', null, { 'aria-hidden': 'true' });
      add(sc, el('span', null, null, { style: 'width:' + d[3] / d[5] * 100 + '%' }), el('span', null, null, { style: 'width:' + (d[4] - d[3]) / d[5] * 100 + '%' }), el('span', null, null, { style: 'width:' + (1 - d[4] / d[5]) * 100 + '%' }));
      var v = d[2], vv = el('div', 'v');
      if (v == null) vv.textContent = '-';
      else {
        var pin = el('i', 'pin'); pin.style.left = '0%'; sc.appendChild(pin);
        requestAnimationFrame(function () { requestAnimationFrame(function () { pin.style.left = Math.min(100, v / d[5] * 100) + '%'; }); });
        vv.textContent = d[6](v); vv.className = 'v ' + (v <= d[3] ? 'g' : v <= d[4] ? 'm' : 'b');
      }
      add(row, nm, sc, vv); rows.appendChild(row);
    });
    box.appendChild(rows);
    box.appendChild(el('p', 'dgx-hint', crux ? '최근 28일 동안 실제 크롬 방문자가 겪은 값(75번째 백분위)입니다' + (C.scope === 'origin' ? ' · 사이트 전체 값입니다.' : '.')
      : '외부 도구 없이 디씨젼랩 서버가 페이지와 리소스 ' + S.count + '개를 직접 받아 잰 값으로, 느린 4G 휴대폰(1.6Mbps)에서 걸릴 시간을 계산했습니다. 서버는 화면을 직접 그리지 않으므로 스크립트·애니메이션이 많은 사이트는 실제가 더 느립니다(LCP 값 뒤 + 표시).' + (S.lazyKB ? ' 스크롤하면 불러오는 이미지 ' + (S.lazyKB / 1024).toFixed(1) + 'MB는 첫 화면 무게에서 뺐습니다.' : '')));
    if (!crux && (S.heavy || []).length) {
      var tbl = el('table'), tb = el('tbody'), th = el('thead'), tr = el('tr'), KIND = { img: '이미지', lazy: '이미지(나중)', js: '스크립트', css: 'CSS' };
      add(tr, el('th', null, '가장 무거운 파일', { scope: 'col' }), el('th', null, '종류', { scope: 'col' }), el('th', null, '크기', { scope: 'col' }));
      th.appendChild(tr); tbl.appendChild(th);
      S.heavy.forEach(function (h) { var r2 = el('tr'); add(r2, el('td', null, h.u.replace(/^https?:\/\//, '').slice(0, 70) + (h.u.length > 78 ? '\u2026' : '')), el('td', null, KIND[h.kind] || h.kind), el('td', null, h.kb >= 1024 ? (h.kb / 1024).toFixed(1) + 'MB' : h.kb + 'KB', { style: 'white-space:nowrap' })); tb.appendChild(r2); });
      tbl.appendChild(tb);
      var wrap = el('div', 'dgx-tablewrap', null, { style: 'margin-top:14px' }); wrap.appendChild(tbl); box.appendChild(wrap);
    }
    return box;
  }

  function areaBlock(a, its, open, sub) {
    var d = el('details', 'dgx-area', null, { id: 'dgxA-' + a.id });
    if (open) d.open = true;
    var sm = el('summary'), nm = el('span'), bad = its.filter(function (i) { return i.st === 'fail' || i.st === 'warn'; }).length;
    add(nm, D.createTextNode(a.name), el('small', null, sub || (a.w ? '가중치 ' + a.w + '% · ' : '') + its.length + '개 항목' + (bad ? ' · 개선 ' + bad + '개' : ' · 모두 통과')));
    var tr = el('span', 'dgx-track'), ti = el('i', cls(a.score || 0)); tr.appendChild(ti); ti.style.transform = 'scaleX(' + ((a.score || 0) / 100) + ')';
    add(sm, nm, tr, el('em', null, a.score === null ? '-' : String(a.score)));
    d.appendChild(sm);
    var ul = el('ul', 'dgx-items');
    var order = { fail: 0, warn: 1, na: 2, pass: 3 };
    its.slice().sort(function (x, y) { return order[x.st] - order[y.st]; }).forEach(function (it) {
      var li = el('li', 'dgx-it'), b = el('div');
      add(b, el('b', null, it.name), el('span', 'now', it.now || '-'), el('span', 'exp', '기준 · ' + it.expect));
      if (it.st !== 'pass' && it.fix) b.appendChild(el('div', 'fix', it.fix));
      if (it.st !== 'pass' && it.code) {
        var cd = el('details', 'dgx-code'), cs = el('summary', null, '수정 코드 보기'), pre = el('pre'), code = el('code', null, it.code), cp = el('button', 'dgx-btn is-line is-sm cp', '복사', { type: 'button' });
        cp.addEventListener('click', function () { copy(it.code, cp, '복사'); });
        pre.appendChild(code); add(cd, cs, pre, cp); b.appendChild(cd);
      }
      add(li, el('div', null, null), b); li.firstChild.appendChild(badge(it.st));
      ul.appendChild(li);
    });
    d.appendChild(ul);
    return d;
  }

  function copy(text, b, label) {
    var done = function () { b.textContent = '복사됨'; setTimeout(function () { b.textContent = label; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function () { b.textContent = '복사 실패'; });
    else { var t = el('textarea'); t.value = text; D.body.appendChild(t); t.select(); try { D.execCommand('copy'); done(); } catch (e) {} t.remove(); }
  }

  function printReport() {
    var opened = [];
    [].forEach.call(rep.querySelectorAll('details'), function (d) { if (!d.open) { opened.push(d); d.open = true; } });
    var restore = function () { opened.forEach(function (d) { d.open = false; }); W.removeEventListener('afterprint', restore); };
    W.addEventListener('afterprint', restore);
    if (W.gtag) W.gtag('event', 'diagnosis_print');
    W.print();
  }

  /* ---------- 실행 ---------- */
  var steps = run ? run.querySelectorAll('li') : [], timer = null;
  function progress(on) {
    if (!run) return;
    clearInterval(timer);
    run.hidden = !on;
    [].forEach.call(steps, function (s) { s.className = ''; });
    if (!on) return;
    var i = 0; steps[0].className = 'on';
    timer = setInterval(function () { if (i < steps.length - 1) { steps[i].className = 'done'; i++; steps[i].className = 'on'; } }, 1800);
  }

  function start(url, fresh, note) {
    if (!GAS) { msg.textContent = '진단 서버를 준비 중입니다.'; return; }
    btn.disabled = true; msg.textContent = (note ? note + ' ' : '') + url + ' 진단 중입니다.'; rep.hidden = true; R = null; SP = null; cwvMode = 'self';
    progress(true);
    try { history.replaceState(null, '', PAGE + '?url=' + encodeURIComponent(url)); } catch (e) {}
    fetch(GAS + '?a=speed&url=' + encodeURIComponent(url) + (fresh ? '&fresh=1' : '')).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; }).then(function (j) { SP = j; if (R) render(); });
    fetch(GAS + '?url=' + encodeURIComponent(url) + (fresh ? '&fresh=1' : '')).then(function (r) { return r.json(); }).then(function (r) {
      btn.disabled = false; progress(false);
      if (!r || !r.ok) { box.ask((r && r.msg) || '진단하지 못했어요. 주소를 확인해 주세요.', r && r.suggest); return; }
      if (r.v !== 2) { msg.textContent = '진단 서버를 새 버전으로 바꾸는 중입니다. 잠시 뒤 다시 시도해 주세요.'; return; }
      R = r; render();
      inp.value = r.url; // 서버가 찾은 실제 주소
      try { history.replaceState(null, '', PAGE + '?url=' + encodeURIComponent(r.url)); } catch (e) {}
      msg.textContent = (r.moved ? r.moved + ' ' : note ? note + ' ' : '') + r.url + ' 진단을 마쳤어요.';
      rep.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      if (W.gtag) W.gtag('event', 'diagnosis_done', { grade: r.grade });
    }).catch(function () { btn.disabled = false; progress(false); msg.textContent = '진단 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'; });
  }

  var box = W.dlxUrlBox(inp, msg, function (u) { start(u); });
  function submit() { var r = box.read(); if (r) start(r.url, false, r.note); }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    submit();
  });
  [].forEach.call(D.querySelectorAll('[data-dgx-sample]'), function (b) {
    b.addEventListener('click', function () { inp.value = b.getAttribute('data-dgx-sample'); submit(); });
  });
  var q = new URLSearchParams(location.search).get('url');
  if (q) { inp.value = q; submit(); }
})();
