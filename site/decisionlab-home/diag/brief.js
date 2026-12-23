/* 디씨젼랩 제작 의뢰서 (/p/brief.html)
   - ?url= 이 있으면 진단 서버 결과(6시간 캐시)를 붙여 요청서에 넣는다
   - 보내기: 접수 GAS {a:'ask'} → 관리자페이지 접수함 (msg = 요청서 본문, 연락처는 msg에 넣지 않음)
   - ?mode=staff : 상담 칸과 「요청서 복사」 버튼 (복사해서 클로드에 붙여 넣으면 조사 → 기획서 → 제작) */
(function () {
  'use strict';
  var D = document, W = window, app = D.getElementById('dgbApp');
  if (!app) return;
  var $ = function (id) { return D.getElementById(id); };
  var form = $('dgbForm'), msg = $('dgbMsg'), btn = $('dgbBtn');
  var q = new URLSearchParams(location.search), staff = q.get('mode') === 'staff', diag = null;
  if (staff) $('dgbStaff').hidden = false;
  if (q.get('url')) form.url.value = q.get('url');
  // 사이트루미 체험에서 넘어온 템플릿 (?tpl=cafe&ind=bakery)
  var ind = /^[a-z]{2,16}$/.test(q.get('ind') || '') ? q.get('ind') : '';
  if (q.get('tpl')) [].forEach.call(form.elements.tpl, function (x) { if (x.value.indexOf('(' + q.get('tpl') + ')') > 0) x.checked = true; });

  // 진단 결과 붙이기
  var ST = { fail: '즉시 조치', warn: '보완' };
  function loadDiag(u) {
    if (!/\./.test(u)) return;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    fetch(app.getAttribute('data-gas') + '?url=' + encodeURIComponent(u)).then(function (r) { return r.json(); }).then(function (r) {
      if (!r || !r.ok || r.v !== 2) return;
      diag = r;
      if (!form.elements['name'].value && r.siteName) form.elements['name'].value = r.siteName;
      var box = $('dgbDiag'); box.textContent = '';
      var b = D.createElement('b'); b.textContent = '진단 결과가 의뢰서에 함께 들어갑니다: ' + r.grade + ' (' + r.score + '점)';
      var p = D.createElement('div');
      p.textContent = r.areas.filter(function (a) { return a.score !== null; }).map(function (a) { return a.name + ' ' + a.score; }).join(' \u00b7 ');
      box.append(b, p); box.hidden = false;
    }).catch(function () {});
  }
  if (form.url.value) loadDiag(form.url.value);
  form.url.addEventListener('change', function () { if (!diag) loadDiag(form.url.value.trim()); });

  function val(n) { var e = form.elements[n]; if (!e) return ''; if (e.length && e[0] && (e[0].type === 'checkbox' || e[0].type === 'radio')) return [].filter.call(e, function (x) { return x.checked; }).map(function (x) { return x.value; }).join(', '); return (e.value || '').trim(); }
  function line(k, v) { return v ? '- ' + k + ': ' + v.replace(/\s*\n\s*/g, ' / ') : '- ' + k + ': (미입력)'; }

  // 클로드에 붙여 넣을 요청서 (연락처 제외)
  function brief() {
    var d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    var L = ['[제작 의뢰서] ' + val('name'), '접수일 ' + today + ' \u00b7 방식 ' + (val('via') || '고객 직접 입력') + (q.get('from') ? ' \u00b7 경로 ' + q.get('from') : ''), ''];
    L.push('## 1. 업체 (로컬·GEO)', line('상호', val('name')), line('업종', val('biz')), line('지역', val('area')), line('매장 대표번호', val('storeTel')), line('도로명 주소', val('addr')), line('영업시간', val('hours')), line('주차', val('parking')), line('한 줄 소개', val('intro')), line('사업자 정보', val('bizinfo')), line('지금 홈페이지', val('url')), line('플레이스·지도', val('place')), line('공식 SNS·블로그', val('sns')), '');
    L.push('## 2. 목표', line('늘리고 싶은 것', val('goal')), line('주요 손님', val('who')), line('손님 걱정', val('worry')), '');
    L.push('## 3. 상품·가격·근거 (AEO·GEO 사실)', line('대표 상품·가격', val('items')), line('고르는 이유·증명 자료', val('proof')), '');
    L.push('## 4. 검색·AI 노출 (SEO·AEO)', line('검색어', val('keywords')), line('자주 묻는 질문', val('faq')), '');
    L.push('## 5. 기능', line('필요 기능', val('feat')), '');
    L.push('## 6. 디자인·자료', line('템플릿', val('tpl') || '추천받기'), line('업종코드', ind), line('대표색', val('color')), line('있는 자료', val('assets')), line('좋아하는 사이트', val('like')), line('피할 느낌', val('avoid')), '');
    L.push('## 7. 운영', line('제작 방식', val('platform') || '추천받기'), line('희망 플랜', val('plan') || '상담 후 결정'), line('오픈 희망일', val('open')), line('고칠 사람', val('editor')), line('도메인', val('domain')), line('디씨젼랩 공개', val('publish')), '');
    if (val('memo')) L.push('## 상담 메모', val('memo'), '');
    if (diag) {
      var bad = diag.items.filter(function (i) { return (i.st === 'fail' || i.st === 'warn') && i.area !== 'ref'; });
      L.push('## 디씨젼랩 진단 (' + diag.url + ' \u00b7 ' + diag.at.slice(0, 10) + ')', '- 종합 ' + diag.grade + ' (' + diag.score + '점)',
        '- 영역: ' + diag.areas.filter(function (a) { return a.score !== null; }).map(function (a) { return a.name + ' ' + a.score; }).join(', '));
      ['fail', 'warn'].forEach(function (s) {
        var its = bad.filter(function (i) { return i.st === s; });
        if (its.length) L.push('- ' + ST[s] + ' ' + its.length + '건: ' + its.map(function (i) { return i.name + '(' + String(i.now).slice(0, 40) + ')'; }).join('; '));
      });
      L.push('');
    }
    L.push('→ decisionlab-web-skills 1일 제작: 조사(RS) → 기획서(PL) → 시안(DS) → 제작·검수 → 보고서(RP), 디씨젼랩 글로 의뢰인 확인');
    return L.join('\n');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (form.website.value) return; // 스팸 로봇
    var need = [['name', '상호'], ['biz', '업종'], ['area', '지역'], ['contact', '연락받을 분 이름']];
    for (var i = 0; i < need.length; i++) if (!val(need[i][0])) { msg.textContent = need[i][1] + '을(를) 적어 주세요.'; form.elements[need[i][0]].focus(); return; }
    if (!/\d{2,}.*\d{3,}/.test(val('phone'))) { msg.textContent = '연락받을 휴대폰 번호를 적어 주세요.'; form.phone.focus(); return; }
    if (!form.agree.checked) { msg.textContent = '개인정보 수집·이용에 동의해 주세요.'; return; }
    var text = brief();
    btn.disabled = true; msg.textContent = '보내는 중이에요\u2026';
    var data = { who: val('contact'), phone: val('phone'), email: val('email'), msg: text, plan: val('plan'), agree: true, website: '',
      wants: ['AI 추천 최적화 홈페이지'].concat([].filter.call(form.elements.goal, function (x) { return x.checked; }).map(function (x) { return x.value; })), from: '제작 의뢰서' + (staff ? ' (' + (val('via') || '상담') + ')' : '') };
    fetch(app.getAttribute('data-intake'), { method: 'POST', body: JSON.stringify({ a: 'ask', form: data }) }).then(function (r) { return r.json(); }).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) { msg.textContent = (r && r.msg) || '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.'; return; }
      form.hidden = true; $('dgbDone').hidden = false;
      $('dgbDoneP').textContent = (r.no ? '접수번호 ' + r.no + ' \u00b7 ' : '') + '내용을 확인하고 조사와 기획서를 준비해 연락드리겠습니다. 기획서는 디씨젼랩 글 주소로 보내 드립니다.';
      if (staff) { $('dgbCopyBox').hidden = false; $('dgbText').textContent = text; }
      $('dgbDoneH').focus();
      if (W.gtag) W.gtag('event', 'generate_lead', { method: 'dlx_brief' });
    }).catch(function () { btn.disabled = false; msg.textContent = '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.'; });
  });

  $('dgbCopy').addEventListener('click', function () {
    var b = this, t = $('dgbText').textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = '복사됨'; setTimeout(function () { b.textContent = '요청서 복사'; }, 1500); }, function () {
      var r = D.createRange(); r.selectNodeContents($('dgbText')); var s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Ctrl+C로 복사';
    });
  });
})();
