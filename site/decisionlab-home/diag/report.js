/* 디씨젼랩 AI 추천 진단 결과지
   - 진단 페이지(#dgxApp, data-gas=진단 서버 주소): 입력 → 진단 서버 + 속도 → 결과지(대시보드 · A4 상담용 출력)
   서버가 돌려준 글자는 모두 textContent로만 넣는다 (외부 사이트 내용이라 HTML로 넣지 않음) */
(function () {
  'use strict';
  var D = document, W = window;
  var PAGE = '/p/diagnosis.html';

  function norm(u) { u = (u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { var x = new URL(u); return /\./.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } }

  var app = D.getElementById('dgxApp');
  if (!app) return;
  var GAS = app.getAttribute('data-gas');
  var $ = function (id) { return D.getElementById(id); };
  var form = $('dgxForm'), inp = $('dgxUrl'), btn = $('dgxBtn'), msg = $('dgxMsg'), run = $('dgxRun'), rep = $('dgxRep');
  var NS = 'http://www.w3.org/2000/svg';
  var ST = { pass: '통과', warn: '보완', fail: '미흡', na: '측정 전' };
  var IMP = { 3: '높음', 2: '보통', 1: '낮음' }, EFF = { 1: '낮음 · 1일 안', 2: '보통 · 1~2주', 3: '높음 · 구조 변경' };
  var reduce = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var R = null, SP = null, cwvMode = 'crux';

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
    var its = [];
    var mk = function (id, name, st, now, expect, fix, imp, eff) { its.push({ area: 'performance', id: id, name: name, st: st, now: now, expect: expect, fix: fix, imp: imp, eff: eff, code: '' }); };
    if (!SP || !SP.ok) {
      var why = SP && SP.nokey ? '속도 측정 키 설정 전' : SP ? '측정하지 못함' : '측정 중';
      mk('crux', '실사용자 체감 속도 (CrUX)', 'na', why, 'LCP 2.5초 · INP 200ms · CLS 0.1 이하', '', 3, 2);
      mk('lab', '모바일 성능 점수 (실험실)', 'na', why, '90점 이상', '', 2, 2);
      return its;
    }
    var c = SP.crux, L = SP.lab;
    if (c && (c.lcp || c.inp || c.cls)) {
      var cats = [c.lcp, c.inp, c.cls].filter(Boolean).map(function (m) { return m.cat; });
      var st = cats.indexOf('SLOW') >= 0 ? 'fail' : cats.every(function (x) { return x === 'FAST'; }) ? 'pass' : 'warn';
      mk('crux', '실사용자 체감 속도 (CrUX' + (c.scope === 'origin' ? ', 사이트 전체' : '') + ')', st,
        'LCP ' + (c.lcp ? c.lcp.v.toFixed(1) + '초' : '-') + ' · INP ' + (c.inp ? Math.round(c.inp.v) + 'ms' : '-') + ' · CLS ' + (c.cls ? c.cls.v.toFixed(2) : '-'),
        'LCP 2.5초 · INP 200ms · CLS 0.1 이하 (구글 기준)', '최근 28일 실제 크롬 방문자 기준입니다. 첫 화면 큰 사진을 줄이고 미리 불러오면 LCP가 가장 크게 좋아집니다.', 3, 2);
    } else mk('crux', '실사용자 체감 속도 (CrUX)', 'na', '방문자 수가 적어 구글 실측 자료 없음', 'LCP 2.5초 · INP 200ms · CLS 0.1 이하', '실험실 측정값으로 대신 판단합니다.', 3, 2);
    mk('lab', '모바일 성능 점수 (실험실)', L.perf >= 90 ? 'pass' : L.perf >= 50 ? 'warn' : 'fail', L.perf + '점 · LCP ' + L.lcp.toFixed(1) + '초 · FCP ' + L.fcp.toFixed(1) + '초 · TBT ' + Math.round(L.tbt) + 'ms', '90점 이상 · LCP 2.5초 이하', (SP.opps || []).length ? '가장 큰 절감: ' + SP.opps.map(function (o) { return o.t + '(' + (o.ms / 1000).toFixed(1) + '초)'; }).slice(0, 3).join(', ') : '', 2, 2);
    return its;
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
    add(acts, sh, pr);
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
    var b1 = el('span', 'dgx-badge ok'); add(b1, el('i'), D.createTextNode('HTML·robots·사이트맵 실시간 분석'));
    var sOk = SP && SP.ok, b2 = el('span', 'dgx-badge ' + (sOk ? 'ok' : 'wa')); add(b2, el('i'), D.createTextNode(sOk ? (SP.crux ? '구글 실사용자 속도(CrUX) 반영' : '구글 실험실 속도 반영') : '속도 미반영 · 점수에서 제외'));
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
    add(cta, el('a', 'dgx-btn', '이대로 고치는 기획 받기 (설문)', { href: '/p/survey.html?from=diag&url=' + encodeURIComponent(R.url) }), el('a', 'dgx-btn is-line', 'AI 추천 최적화 홈페이지 상담', { href: '/#contact' }));
    add(p6, road, cta, el('p', 'dgx-note', '이 결과지는 페이지 원본 HTML, robots.txt, llms.txt, sitemap.xml, DNS 기록, Google PageSpeed를 규칙으로 점검한 결과입니다. 백링크 수와 검색어 순위처럼 유료 자료가 필요한 항목, 실제 AI 답변 노출 여부는 포함하지 않습니다. 같은 주소의 결과는 6시간 동안 같게 보이며, 입력한 주소는 저장하지 않습니다. · 디씨젼랩 decisionlabx.com'));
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
    if (!SP) { box.appendChild(el('div', 'dgx-empty', '구글 PageSpeed로 측정하는 중입니다. 20~40초 걸립니다.')); return box; }
    if (!SP.ok) { box.appendChild(el('div', 'dgx-empty', SP.nokey ? '속도 측정은 준비 중입니다. 나머지 항목만으로 점수를 계산했습니다.' : '지금은 구글 속도 측정이 응답하지 않았습니다(사용량 한도 등). 나머지 항목만으로 점수를 계산했습니다.')); return box; }
    var hasC = SP.crux && (SP.crux.lcp || SP.crux.inp || SP.crux.cls);
    if (!hasC) cwvMode = 'lab';
    var tabs = el('div', 'dgx-tabs dgx-noprint', null, { role: 'tablist' });
    [['crux', '실사용자 (CrUX)'], ['lab', '실험실 (Lab)']].forEach(function (t) {
      var b = el('button', null, t[1], { type: 'button', role: 'tab', 'aria-selected': String(cwvMode === t[0]) });
      if (t[0] === 'crux' && !hasC) b.disabled = true;
      b.addEventListener('click', function () { cwvMode = t[0]; var nb = cwvBlock(); box.replaceWith(nb); });
      tabs.appendChild(b);
    });
    box.appendChild(tabs);
    var rows = el('div', 'dgx-cwv'), C = SP.crux || {}, L = SP.lab;
    var lab = cwvMode === 'lab';
    var defs = [
      ['LCP', '첫 큰 화면 표시', lab ? L.lcp : C.lcp && C.lcp.v, 2.5, 4, 6, function (v) { return v.toFixed(1) + '초'; }],
      lab ? ['TBT', '멈춤 시간 (실험실)', L.tbt, 200, 600, 1000, function (v) { return Math.round(v) + 'ms'; }] : ['INP', '눌렀을 때 반응', C.inp && C.inp.v, 200, 500, 800, function (v) { return Math.round(v) + 'ms'; }],
      ['CLS', '화면 밀림', lab ? L.cls : C.cls && C.cls.v, .1, .25, .4, function (v) { return v.toFixed(2); }]
    ];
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
    box.appendChild(el('p', 'dgx-hint', lab ? '실험실 값은 구글 서버가 느린 모바일 환경을 흉내 내 한 번 잰 값입니다. 성능 점수 ' + L.perf + '점.' : '최근 28일 동안 실제 크롬 방문자가 겪은 값(75번째 백분위)입니다' + (C.scope === 'origin' ? ' · 이 페이지 자료가 부족해 사이트 전체 값을 보여 줍니다.' : '.')));
    if ((SP.opps || []).length) {
      var t = el('table'), tb = el('tbody'), th = el('thead'), tr = el('tr');
      add(tr, el('th', null, '느린 원인 (구글 제안)', { scope: 'col' }), el('th', null, '예상 절감', { scope: 'col' }));
      th.appendChild(tr); t.appendChild(th);
      SP.opps.forEach(function (o) { var r2 = el('tr'); add(r2, el('td', null, o.t), el('td', null, (o.ms / 1000).toFixed(1) + '초')); tb.appendChild(r2); });
      t.appendChild(tb);
      var wrap = el('div', 'dgx-tablewrap', null, { style: 'margin-top:14px' }); wrap.appendChild(t); box.appendChild(wrap);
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

  function start(url) {
    if (!GAS) { msg.textContent = '진단 서버를 준비 중입니다.'; return; }
    btn.disabled = true; msg.textContent = ''; rep.hidden = true; R = null; SP = null; cwvMode = 'crux';
    progress(true);
    try { history.replaceState(null, '', PAGE + '?url=' + encodeURIComponent(url)); } catch (e) {}
    fetch(GAS + '?a=speed&url=' + encodeURIComponent(url)).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; }).then(function (j) { SP = j; if (R) render(); });
    fetch(GAS + '?url=' + encodeURIComponent(url)).then(function (r) { return r.json(); }).then(function (r) {
      btn.disabled = false; progress(false);
      if (!r || !r.ok) { msg.textContent = (r && r.msg) || '진단하지 못했어요. 주소를 확인해 주세요.'; return; }
      if (r.v !== 2) { msg.textContent = '진단 서버를 새 버전으로 바꾸는 중입니다. 잠시 뒤 다시 시도해 주세요.'; return; }
      R = r; render();
      msg.textContent = r.url + ' 진단을 마쳤어요.';
      rep.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      if (W.gtag) W.gtag('event', 'diagnosis_done', { grade: r.grade });
    }).catch(function () { btn.disabled = false; progress(false); msg.textContent = '진단 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'; });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var u = norm(inp.value);
    if (!u) { msg.textContent = '홈페이지 주소를 확인해 주세요. 예) www.내가게.com'; inp.focus(); return; }
    start(u);
  });
  [].forEach.call(D.querySelectorAll('[data-dgx-sample]'), function (b) {
    b.addEventListener('click', function () { inp.value = b.getAttribute('data-dgx-sample'); start(norm(inp.value)); });
  });
  var q = new URLSearchParams(location.search).get('url');
  if (q) { inp.value = q; var u0 = norm(q); if (u0) start(u0); }
})();
