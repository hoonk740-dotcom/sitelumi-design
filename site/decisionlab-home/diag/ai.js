/* 디씨젼랩 AI 검색 노출 진단 화면 (/p/ai-visibility.html, #aivApp data-gas=진단 서버 주소)
   진단 서버 ?a=ai 가 ChatGPT(웹 검색 켬)에 업종 질문을 묻고 센 결과를 그린다.
   엔진 키가 아직 없으면 서버가 ready:false 와 질문 목록만 주므로 「연결 준비 중」 화면을 보여 준다.
   AI 답변·업체 이름은 외부 글이라 모두 textContent로만 넣는다.
   인용 출처는 눌러 볼 수 있는 링크로 보여야 한다 (OpenAI 웹 검색 표시 조건). */
(function () {
  'use strict';
  var D = document, app = D.getElementById('aivApp');
  if (!app) return;
  var GAS = app.getAttribute('data-gas'), PAGE = '/p/ai-visibility.html';
  var $ = function (id) { return D.getElementById(id); };
  var form = $('aivForm'), btn = $('aivBtn'), msg = $('aivMsg'), run = $('aivRun'), rep = $('aivRep');
  var F = { url: $('aivUrl'), kind: $('aivKind'), area: $('aivArea'), name: $('aivName'), q: $('aivQ') };

  function el(tag, cls, txt, attrs) {
    var e = D.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function add(p) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
  function norm(u) { u = (u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { var x = new URL(u); return /\./.test(x.hostname) ? x.href : ''; } catch (e) { return ''; } }
  function link(url, txt) { return /^https?:\/\//i.test(url) ? el('a', null, txt, { href: url, target: '_blank', rel: 'nofollow noopener noreferrer' }) : D.createTextNode(txt); }
  function bars(list, max, usName) {
    var ul = el('ul', 'aiv-bars');
    list.forEach(function (x) {
      var li = el('li', x.name === usName ? 'us' : null), bar = el('i');
      bar.style.setProperty('--w', Math.round(x.n / Math.max(1, max) * 100) + '%');
      add(li, el('span', null, x.name, { title: x.name }), bar, el('b', null, x.n + '건'));
      ul.appendChild(li);
    });
    return ul;
  }
  // 답변 글: 마크다운 기호는 빼고, 인용 링크는 살리고, 우리 이름에 형광 표시 (노드로만 조립)
  function answer(text, names) {
    var box = el('blockquote', 'aiv-quote'), list = names.filter(function (n) { return n && n.length >= 2; });
    var re = list.length && new RegExp('(' + list.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    var put = function (t) {
      t = t.replace(/\*\*|__|`/g, '').replace(/^#{1,4}\s*/gm, '');
      (re ? t.split(re) : [t]).forEach(function (part, i) { if (part) box.appendChild(i % 2 ? el('mark', null, part) : D.createTextNode(part)); });
    };
    String(text).split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\))/).forEach(function (part, i) {
      if (!(i % 2)) return put(part);
      var m = part.match(/^\[([^\]]+)\]\((.+)\)$/); box.appendChild(link(m[2], m[1]));
    });
    return box;
  }

  function waiting(j) {
    var host = j.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    var w = el('section', 'aiv-wait', null, { 'aria-labelledby': 'aivH0' });
    add(w, el('span', 'dgx-kick', 'AI 연결 준비 중'), el('h2', null, '아직 AI에 물어볼 수 없습니다', { id: 'aivH0' }),
      el('p', null, '이 진단은 ChatGPT에 아래 질문을 물어, 답변에 「' + (j.brand || host) + '」 이름이 나오는지와 대신 어느 업체가 나오는지 셉니다. 아직 AI 연결 전이라 실제 결과는 나오지 않고, 물어볼 질문만 미리 보여 드립니다.'));
    var ol = el('ol'); j.questions.forEach(function (q) { ol.appendChild(el('li', null, q)); }); w.appendChild(ol);
    var cta = el('div', 'dgx-cta');
    add(cta, el('a', 'dgx-btn', '무료 구조 진단 먼저 받기', { href: '/p/diagnosis.html?url=' + encodeURIComponent(j.url) }), el('a', 'dgx-btn is-line', 'AI 노출 진단 상담 신청', { href: '/p/brief.html?from=ai&url=' + encodeURIComponent(j.url) }));
    add(w, el('p', 'dgx-hint', '구조 진단은 AI 로봇이 사이트를 읽고 인용하기 좋은 상태인지 10개 영역으로 봅니다. AI 없이 바로 결과가 나옵니다.'), cta);
    rep.appendChild(w);
  }

  function render(j) {
    rep.textContent = '';
    if (!j || !j.ok) { msg.textContent = (j && j.msg) || '진단하지 못했어요. 잠시 뒤 다시 해 주세요.'; return; }
    if (!j.ready) { waiting(j); rep.hidden = false; return; }
    var host = j.url.replace(/^https?:\/\//, '').replace(/\/$/, ''), dom = j.host || host.replace(/^www\./, '').split('/')[0], brand = j.brand || host;
    var names = {}; j.engines.forEach(function (e) { names[e.id] = e.name; });
    var hits = j.perEngine.reduce(function (s, e) { return s + e.hit; }, 0), n = j.answered, top = j.competitors[0];
    var on = j.engines.filter(function (e) { return e.on; });
    var date = (j.at || '').slice(0, 10);

    // 1. 요약
    var p1 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'aivH1' }), head = el('div', 'aiv-head'), who = el('div'), chips = el('div', 'aiv-chips');
    add(who, el('span', 'dgx-kick', '01 · AI 답변 속 내 업체'), el('h2', null, brand, { id: 'aivH1' }), el('small', null, host));
    add(chips, el('span', hits ? 'good' : 'bad', '언급 ' + hits + '/' + n + '건'), el('span', j.score >= 55 ? 'good' : 'bad', '종합 ' + j.score + '점 · ' + j.grade), el('span', null, '질문 ' + j.questions.length + '개 × ' + on.map(function (e) { return e.name; }).join('·') + ' · ' + date));
    if (j.answered < j.asked) chips.appendChild(el('span', 'bad', '응답 못 받은 질문 ' + (j.asked - j.answered) + '개 제외'));
    add(head, who, chips);
    var loss = el('p', 'aiv-loss');
    add(loss, D.createTextNode('「' + j.questions[0] + '」 같은 질문에 AI가 한 답 ' + n + '건 중 「' + brand + '」 이름이 나온 답은 '), el('em', hits ? 'ok' : null, hits + '건'), D.createTextNode('입니다.'));
    if (top) add(loss, D.createTextNode(' 가장 자주 나온 곳은 ' + top.name + '(' + top.n + '건)입니다.'));
    add(p1, head, loss, el('p', 'dgx-hint', '답변에서 찾은 이름: ' + (j.names || [brand]).join(', ') + '. 실제 상호와 다르면 위 「업체 이름·질문 직접 정하기」에 이름을 적고 다시 진단하세요.'));

    var two = el('div', 'dgx-two'), ca = el('div', 'dgx-card'), cb = el('div', 'dgx-card');
    var t = el('table'), tb = el('tbody'), tr0 = el('tr');
    ['AI', '언급', '목록 최고 순위', '대신 가장 많이 나온 곳'].forEach(function (x) { tr0.appendChild(el('th', null, x, { scope: 'col' })); });
    j.perEngine.forEach(function (e) {
      var best = 0; j.rows.forEach(function (r) { r.cells.forEach(function (c) { if (c.engine === e.id && c.rank && (!best || c.rank < best)) best = c.rank; }); });
      var tr = el('tr'); add(tr, el('td', null, e.name), el('td', e.hit ? 'y' : 'n', e.hit + '/' + e.total), el('td', null, best ? best + '위' : '-'), el('td', null, e.leader ? e.leader.name + ' ' + e.leader.n + '건' : '-'));
      tb.appendChild(tr);
    });
    add(t, add(el('thead'), tr0), tb);
    add(ca, el('h3', null, 'AI별 결과'), add(el('div', 'dgx-tablewrap'), t), el('p', 'dgx-hint', '목록 순위는 AI가 번호·글머리로 나열한 업체 중 몇 번째에 나왔는지입니다.'));
    add(cb, el('h3', null, '대신 나온 업체'), bars([{ name: brand, n: hits }].concat(j.competitors.slice(0, 7)), Math.max(hits, top ? top.n : 0), brand), el('p', 'dgx-hint', '답변 목록에서 자동으로 뽑은 이름이라 업체가 아닌 낱말이 섞일 수 있습니다.'));
    add(two, ca, cb); p1.appendChild(two);

    if (j.cites.length) {
      var cc = el('div', 'dgx-card'), ours = j.ownCites || 0;
      add(cc, el('h3', null, 'AI가 근거로 인용한 사이트'), bars([{ name: dom, n: ours }].concat(j.cites.slice(0, 7)), Math.max(ours, j.cites[0].n), dom), el('p', 'dgx-hint', 'AI가 답변에 출처로 단 사이트와 그 답변 수입니다. 이런 곳에 내 업체 정보가 있는지 먼저 확인해 보세요.'));
      add(p1, el('div', null, null, { style: 'height:14px' }), cc);
    }
    rep.appendChild(p1);

    // 2. 질문별 답변
    var p2 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'aivH2' });
    add(p2, el('span', 'dgx-kick', '02 · 질문별'), el('h2', null, '질문마다 AI가 꼽은 업체', { id: 'aivH2' }));
    var qt = el('table', 'aiv-q'), qh = el('tr'), qb = el('tbody');
    qh.appendChild(el('th', null, '질문', { scope: 'col' }));
    on.forEach(function (e) { qh.appendChild(el('th', null, e.name, { scope: 'col' })); });
    j.rows.forEach(function (r) {
      var tr = el('tr'); tr.appendChild(el('td', null, r.q));
      on.forEach(function (e) {
        var c = r.cells.filter(function (x) { return x.engine === e.id; })[0] || {}, td = el('td');
        if (c.err) td.appendChild(el('span', 'aiv-mark e', '응답 오류'));
        else {
          td.appendChild(el('span', 'aiv-mark ' + (c.hit ? 'y' : 'n'), c.hit ? (c.rank ? c.rank + '위로 언급' : '언급') : '언급 없음'));
          var ol = el('ol'); (c.names || []).slice(0, 6).forEach(function (x, i) { ol.appendChild(el('li', c.rank === i + 1 ? 'us' : null, x)); });
          if (ol.children.length) td.appendChild(ol);
          if ((c.src || []).length) { var sp1 = el('p', 'aiv-src', '출처 '); c.src.forEach(function (x, i) { if (i) sp1.appendChild(D.createTextNode(' · ')); sp1.appendChild(link(x.url, x.d)); }); td.appendChild(sp1); }
        }
        tr.appendChild(td);
      });
      qb.appendChild(tr);
    });
    add(qt, add(el('thead'), qh), qb);
    add(p2, add(el('div', 'dgx-tablewrap'), qt));
    if (j.sample) {
      add(p2, el('h3', null, 'AI가 실제로 한 답변', { style: 'margin-top:22px' }), el('p', 'dgx-hint', (names[j.sample.engine] || '') + ' · 「' + j.sample.q + '」'), answer(j.sample.text + (j.sample.more ? '\n… (뒷부분 생략)' : ''), j.names || [brand]));
    }
    rep.appendChild(p2);

    // 3. 먼저 할 일
    var p3 = el('section', 'dgx-pg', null, { 'aria-labelledby': 'aivH3' }), todo = el('ol', 'dgx-road');
    add(p3, el('span', 'dgx-kick', '03 · 먼저 할 일'), el('h2', null, 'AI 답변에 들어가려면', { id: 'aivH3' }));
    [
      ['비교·선택 기준 글 쓰기', '「추천·비교」 질문에 AI는 목록으로 답합니다. ' + j.kind + ' 비교표, 가격 기준, 고르는 법을 담은 글을 내 사이트에 두면 근거로 쓰일 수 있습니다.'],
      ['AI가 읽는 곳에 이름 올리기', j.cites.length ? 'AI가 자주 인용한 ' + j.cites.slice(0, 3).map(function (c) { return c.name; }).join(', ') + '에 업체 정보·후기·소개 글이 있는지 확인하세요.' : '네이버 블로그, 지역 플랫폼, 업계 목록 사이트에 업체 정보와 후기를 꾸준히 쌓으세요.'],
      ['질문 문장 그대로 FAQ 만들기', '위 질문을 FAQ 제목으로 두고 바로 아래에 두세 줄짜리 답을 쓰세요. 업체 이름·지역·대표 서비스를 함께 넣습니다.'],
      ['사이트 구조 점검', 'AI 로봇이 내 사이트에 들어올 수 있는지, 업체 정보 구조화 데이터가 있는지 무료 구조 진단으로 확인하세요.']
    ].forEach(function (x) { var li = el('li'); add(li, el('b', null, x[0]), el('p', null, x[1])); todo.appendChild(li); });
    var cta = el('div', 'dgx-cta');
    add(cta, el('a', 'dgx-btn', '이대로 고치는 기획 받기 (의뢰서)', { href: '/p/brief.html?from=ai&url=' + encodeURIComponent(j.url) }), el('a', 'dgx-btn is-line', '무료 구조 진단', { href: '/p/diagnosis.html?url=' + encodeURIComponent(j.url) }));
    add(p3, todo, cta, el('p', 'dgx-note', '이 결과는 OpenAI API의 ChatGPT 모델에 웹 검색을 켜고 ' + date + '에 질문마다 한 번씩 물은 값입니다. 물을 때마다 답이 달라지고, 로그인한 ChatGPT 앱의 답과도 다를 수 있습니다. 같은 입력은 6시간 동안 같은 결과를 보여 줍니다. 점수는 답변마다 목록 1위 100점, 한 칸 내려갈 때마다 15점 감점(최저 40점), 목록 밖 언급·출처 인용 60점, 언급 없음 0점을 평균한 값입니다(디씨젼랩 기준). · 디씨젼랩 decisionlabx.com'));
    rep.appendChild(p3);
    rep.hidden = false;
  }

  function start() {
    var url = norm(F.url.value), kind = F.kind.value.trim(), area = F.area.value.trim(), name = F.name.value.trim();
    msg.textContent = '';
    if (!url) { msg.textContent = '홈페이지 주소를 확인해 주세요.'; F.url.focus(); return; }
    if (!kind) { msg.textContent = '업종을 적어 주세요. 예) 홈페이지 제작, 치과, 카페'; F.kind.focus(); return; }
    var qs = '?url=' + encodeURIComponent(url) + '&kind=' + encodeURIComponent(kind) + (area ? '&area=' + encodeURIComponent(area) : '') + (name ? '&name=' + encodeURIComponent(name) : '');
    try { history.replaceState(null, '', PAGE + qs); } catch (e) {}
    btn.disabled = true; run.hidden = false; rep.hidden = true;
    fetch(GAS + qs + '&a=ai' + (F.q.value.trim() ? '&q=' + encodeURIComponent(F.q.value.trim()) : ''))
      .then(function (r) { return r.json(); })
      .then(render)
      .catch(function () { msg.textContent = '진단 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.'; })
      .then(function () { btn.disabled = false; run.hidden = true; if (!rep.hidden) rep.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); start(); });
  var sp = new URLSearchParams(location.search);
  ['url', 'kind', 'area', 'name'].forEach(function (k) { if (sp.get(k)) F[k].value = sp.get(k); });
  if (sp.get('url') && sp.get('kind')) start();
})();
