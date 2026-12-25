/* 진단 주소 정리 (diagnosis.html · ai-visibility.html 공용, report.js · ai.js 보다 먼저 불러온다)
   dlxUrl(입력) → { url, note }          바로 진단할 수 있는 주소. note = 무엇을 고쳤는지 (고친 것이 없으면 '')
                 → { ask, url, note }     확인이 필요한 주소. 사용자가 누르면 url 로 진단
                 → { err }                주소가 아님. 화면에 보여 줄 안내
   www 유무와 https 지원 여부처럼 접속해 봐야 아는 것은 진단 서버(openUrl_)가 맞춘다 */
(function (W) {
  'use strict';
  var HOW = '네이버나 구글에서 내 홈페이지를 연 뒤, 맨 위 주소창의 주소를 복사해 붙여 넣어 주세요.';
  // 실제로 없는 끝 글자만 자동으로 고친다 (.co .cm .om 은 실제로 있는 주소라 건드리지 않는다)
  var TLD = [[/\.(con|cmo|ocm|comm|coom|ccom|vom|xom|cpm|clm|coml)$/, '.com'], [/\.co\.(k|krr|kt|lr|kr\.kr)$/, '.co.kr'], [/\.(nett|ner|ent)$/, '.net'], [/\.(krr|kkr)$/, '.kr']];
  // 업체가 고칠 수 없는 남의 서비스 안 주소
  var OTHER = [[/(^|\.)blog\.naver\.com$/, '네이버 블로그'], [/(^|\.)(smartstore|brand)\.naver\.com$/, '네이버 스마트스토어'], [/(^|\.)cafe\.naver\.com$/, '네이버 카페'],
    [/(^|\.)((place|map|booking)\.naver\.com|naver\.me)$/, '네이버 플레이스'], [/(^|\.)(naver|google|daum)\.com$|(^|\.)(google\.co\.kr|daum\.net)$/, '검색 사이트'], [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)facebook\.com$/, '페이스북'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, '유튜브'], [/(^|\.)(kakao\.com|kko\.to)$/, '카카오'], [/(^|\.)coupang\.com$/, '쿠팡']];

  W.dlxUrl = function (input) {
    var raw = String(input || '').normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\u3002\uff61]/g, '.').trim(), fix = [];
    if (!raw) return { err: '홈페이지 주소를 적어 주세요. 예) www.내가게.com' };
    var s = raw.replace(/^["'<(\[「『]+|["'>)\]」』]+$/g, '').replace(/^(홈페이지|사이트|주소|도메인|url)(\s*주소)?\s*[:=]?\s+/i, '');
    if (/^[^\s\/@]+@[^\s\/@]+\.[a-z]+$/i.test(s)) return { err: '이메일 주소입니다. 홈페이지 주소를 적어 주세요. 예) www.내가게.com' };
    // http 부분: 빠짐, 오타(htps:/ · http// · https;//), 두 번 붙음을 모두 https:// 하나로
    var t = s.replace(/^(?:h+t+p*s?\s*[:;.]*\s*[\/\\]+[:;\s]*|https?\s*[:;]\s*)+/i, '');
    if (t !== s && !/^https?:\/\/[^\/\s]/i.test(s) || /^https?:\/\/h+t+p/i.test(s)) fix.push('https://');
    s = t.replace(/^[\/\\.]+/, '').replace(/\\/g, '/');
    // www 부분: ww. · wwww. · www, · www 띄어쓰기
    t = s.replace(/^(?:w{2,5}\s*[.,\s]\s*)+(?=[^\s])/i, 'www.');
    if (t.toLowerCase() !== s.toLowerCase()) fix.push('www');
    var m = t.match(/^([^\/?#]*)([\s\S]*)$/), host = m[1].toLowerCase(), rest = m[2];
    if (/\S\s+\S/.test(host) && !/\s*[.,]\s*/.test(host)) return { err: '업체 이름이 아니라 홈페이지 주소가 필요합니다. ' + HOW };
    if (/,|\.\.|\s\.|\.\s+(?=[a-z])/.test(host.trim())) fix.push('점');
    host = host.replace(/^.*@/, '').replace(/\s*[.,]+\s*/g, '.').replace(/\.+$/, '');
    if (/\s/.test(host)) { // 주소 뒤에 다른 말이 붙은 경우: 앞의 주소만 쓴다
      var first = host.split(/\s+/).filter(function (x) { return /\.[a-z]{2,}$/.test(x); })[0];
      if (!first) return { err: '주소에 빈칸이 있습니다. ' + HOW };
      host = first; rest = '';
    }
    var before = host;
    TLD.forEach(function (x) { host = host.replace(x[0], x[1]); });
    if (host !== before) fix.push(before.match(/(\.co)?\.[^.]+$/)[0] + ' → ' + host.match(/(\.co)?\.[^.]+$/)[0]);
    if (host.indexOf('.') < 0) {
      var g = host.match(/^([a-z0-9-]{2,})(cokr|com|net|kr)$/);
      if (g) return { ask: true, url: 'https://' + g[1] + (g[2] === 'cokr' ? '.co.kr' : '.' + g[2]) + '/', note: '점(.)이 빠진 것 같습니다. 이 주소가 맞나요?' };
      if (/^[a-z0-9-]{2,}$/.test(host)) return { err: '주소 끝부분(.com, .co.kr 등)까지 적어 주세요. ' + HOW };
      return { err: '업체 이름이 아니라 홈페이지 주소가 필요합니다. ' + HOW };
    }
    rest = rest.replace(/#[\s\S]*$/, '').replace(/^(\/\S*)\s[\s\S]*$/, '$1').replace(/^\/([)\]"'>]+)$/, '/');
    var x; try { x = new URL('https://' + host + rest); } catch (e) { return { err: '주소에 쓸 수 없는 글자가 있습니다. ' + HOW }; }
    if (/^[\d.]+$|^\[/.test(x.hostname) || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+([a-z]{2,}|xn--[a-z0-9-]+)$/.test(x.hostname)) return { err: '인터넷에 공개된 홈페이지 주소가 아닙니다. ' + HOW };
    // 광고·공유 꼬리표는 같은 페이지라 떼고 진단한다
    Array.from(x.searchParams.keys()).forEach(function (k) { if (/^(utm_|n_|fbclid$|gclid$|gbraid$|wbraid$|igsh)/i.test(k)) x.searchParams.delete(k); });
    if (/\.blogspot\.com$/.test(x.hostname)) x.searchParams.delete('m');
    var url = x.origin + x.pathname + (x.searchParams.toString() ? x.search : '');
    var o = OTHER.filter(function (y) { return y[0].test(x.hostname); })[0];
    if (o) return { ask: true, url: url, note: o[1] + ' 주소입니다. 직접 고칠 수 있는 내 홈페이지 주소를 넣어야 결과가 맞습니다. 그래도 진단할까요?' };
    return { url: url, note: fix.length ? '주소를 바르게 고쳤습니다 (' + fix.join(', ') + ').' : '' };
  };

  // 입력칸 아래 안내와, 확인이 필요할 때 누르는 버튼
  W.dlxUrlBox = function (inp, msg, go) {
    inp.setAttribute('autocapitalize', 'none'); inp.setAttribute('autocorrect', 'off');
    var tip = document.createElement('p'); tip.className = 'dgx-hint dgx-noprint'; tip.id = inp.id + 'Tip';
    var base = '내 도메인만 적어도 됩니다. https:// 와 www 는 진단할 때 자동으로 맞춥니다. 예) 내가게.com';
    tip.textContent = base; inp.setAttribute('aria-describedby', tip.id);
    inp.form.parentNode.insertBefore(tip, inp.form.nextSibling);
    inp.addEventListener('blur', function () { var r = W.dlxUrl(inp.value); if (r.url && !r.ask && r.note) { inp.value = r.url; tip.textContent = r.note + ' 맞는지 확인해 주세요.'; } });
    inp.addEventListener('input', function () { tip.textContent = base; msg.textContent = ''; });
    function ask(text, url, label) {
      msg.textContent = text + ' ';
      if (!url) return;
      var b = document.createElement('button'); b.type = 'button'; b.textContent = label || url + ' 진단하기';
      b.addEventListener('click', function () { inp.value = url; go(url, ''); }); msg.appendChild(b);
    }
    return { ask: ask, read: function () { // 바로 진단할 수 있으면 { url, note }, 아니면 안내를 띄우고 null
      var r = W.dlxUrl(inp.value);
      if (r.url && !r.ask) { inp.value = r.url; tip.textContent = base; return r; }
      ask(r.err || r.note, r.url); inp.focus(); return null;
    } };
  };
})(typeof window === 'undefined' ? globalThis : window);
