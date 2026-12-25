/* =================================================
   디씨젼랩 AI 추천 진단 서버 v2 (Google Apps Script 웹앱)
   GET ?url=…            → 10개 영역 규칙 진단 JSON (6시간 캐시, 주소 저장 안 함)
   GET ?a=speed&url=…     → 자체 모바일 속도 측정 (외부 API 없음 · PSI_KEY 있으면 구글 실사용자 값 추가)
   배포: 배포 → 배포 관리 → 수정 → 새 버전 (주소 그대로)
================================================= */

var UA = 'Mozilla/5.0 (compatible; DecisionLabAudit/2.0; +https://www.decisionlabx.com/p/diagnosis.html)';
// 검색·답변에 쓰이는 로봇만 점수에 넣는다(SEARCH). 학습 전용(GPTBot·ClaudeBot·Google-Extended)은 표에만 보인다:
// OpenAI 공식 - ChatGPT 검색 노출은 OAI-SearchBot이 정함 / 구글 공식 - Google-Extended 차단은 AI 개요 노출과 무관
var BOTS = [['Googlebot', '구글 검색'], ['Yeti', '네이버 검색'], ['Bingbot', '빙·Copilot 검색'], ['OAI-SearchBot', 'ChatGPT 검색'], ['ChatGPT-User', 'ChatGPT 열람'], ['Claude-SearchBot', 'Claude 검색'], ['PerplexityBot', 'Perplexity 검색'], ['GPTBot', 'ChatGPT 학습'], ['ClaudeBot', 'Claude 학습'], ['Google-Extended', 'Gemini 학습']];
// schema.org LocalBusiness와 그 하위 유형(ProfessionalService·DaySpa·Dentist 등)
var LB_RE = /LocalBusiness|ProfessionalService|Store|Restaurant|FoodEstablishment|Cafe|Bakery|Clinic|MedicalBusiness|Dentist|Physician|Spa|DaySpa|HealthAndBeauty|BeautySalon|HairSalon|LodgingBusiness|Hotel|AutoRepair|AutomotiveBusiness|LegalService|Attorney|AccountingService|FinancialService|RealEstateAgent|EducationalOrganization|School|SportsActivityLocation|ExerciseGym|HomeAndConstructionBusiness|Electrician|Plumber|EntertainmentBusiness|TravelAgency|ChildCare|AnimalShelter|EmploymentAgency/;
var SEARCH_AI = /^(Bingbot|OAI-SearchBot|ChatGPT-User|Claude-SearchBot|PerplexityBot)$/;
var AREAS = [['technical', '색인·기술', 16], ['onpage', '온페이지 SEO', 16], ['performance', '속도·성능', 14], ['naver', '네이버·국내', 11], ['aeo', 'AEO 답변', 10], ['geo', 'GEO AI 인용', 9], ['usability', '사용성·모바일', 8], ['links', '링크', 6], ['social', '소셜', 5], ['local', '로컬', 5]];

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.ping) return out_({ ok: true, ping: 3 });
  var url = normUrl_(p.url || '');
  if (p.a === 'speed') return out_(speed_(url, p.fresh));
  if (p.a === 'ai') { try { return out_(aiCheck_(url, p)); } catch (err) { console.error(err); return out_({ ok: false, msg: 'AI 답변이 늦어 진단하지 못했어요. 잠시 뒤 다시 해 주세요.' }); } }
  if (!url) return out_({ ok: false, msg: '홈페이지 주소를 확인해 주세요. 예) www.내가게.com' });
  var cache = CacheService.getScriptCache(), key = 'a3:' + md5_(url), hit = cache.get(key);
  if (hit && !p.fresh) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  var res;
  try {
    var o = openUrl_(url);
    if (!o.ok) return out_(o);
    res = audit_(o.url, o.chain); res.moved = o.moved;
  } catch (err) { res = { ok: false, msg: '사이트를 읽지 못했어요: ' + String(err.message || err).slice(0, 120) }; }
  var s = JSON.stringify(res);
  if (res.ok) cachePut_(cache, key, s);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

// 캐시 한도(100KB)는 바이트 기준이라 한글이 많으면 글자 수로는 못 거른다. 못 넣어도 결과는 보여 준다
function cachePut_(cache, k, s) { try { cache.put(k, s, 21600); } catch (e) { console.warn('cache skip ' + k + ' ' + s.length); } }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function md5_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s)); }

function normUrl_(u) {
  u = String(u).trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  var m = u.match(/^(https?):\/\/([^\/?#\s]+)([^\s]*)$/i);
  if (!m || u.length > 400) return '';
  var host = m[2].toLowerCase();
  if (!/\./.test(host) || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.)/.test(host)) return ''; // 내부망 주소는 받지 않는다
  return m[1].toLowerCase() + '://' + host + (m[3] || '/');
}

function req_(u, follow) { return { url: u, muteHttpExceptions: true, followRedirects: follow !== false, headers: { 'User-Agent': UA, 'Accept-Language': 'ko,en;q=0.8' } }; }
function txt_(r) { if (!r || r.getResponseCode() >= 400) return ''; var t = r.getContentText(); return /<html/i.test(t.slice(0, 400)) ? '' : t; } // 없는 파일을 홈으로 돌려주는 사이트
function hdr_(r, k) { var h = r.getAllHeaders ? r.getAllHeaders() : r.getHeaders(); for (var n in h) if (n.toLowerCase() === k) return [].concat(h[n]).join(','); return ''; }

/* 실제로 열리는 주소 찾기: 적은 주소가 안 열리면 www 를 붙이거나 떼고, https 가 안 되면 http 로 열어 본다.
   같은 사이트 안에서 옮겨 가면(예: 내가게.com → www.내가게.com) 옮겨 간 주소를 진단한다 */
function altHost_(host) { // blogspot.com 같은 하위 주소는 www 주소가 없다
  if (/^www\./.test(host)) return host.slice(4);
  return host.split('.').length === (/\.(co|or|go|re|pe|ne|ac)\.kr$/.test(host) ? 3 : 2) ? 'www.' + host : '';
}
function openUrl_(url) {
  var cache = CacheService.getScriptCache(), ck = 'u1:' + md5_(url), hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  var m = url.match(/^https?:\/\/([^\/?#]+)(.*)$/), alt = altHost_(m[1]), t0 = Date.now(), first = null, dns = true;
  var tries = ['https://' + m[1]].concat(alt ? 'https://' + alt : [], 'http://' + m[1], alt ? 'http://' + alt : []);
  for (var i = 0; i < tries.length && Date.now() - t0 < 25000; i++) {
    var next = tries[i] + (m[2] || '/'), chain = [], code = 0;
    try {
      for (var n = 0; n < 5; n++) {
        var r = UrlFetchApp.fetch(next, req_(next, false)); code = r.getResponseCode(); chain.push(code); dns = false;
        var to = code >= 300 && code < 400 ? normUrl_(resolve_(next, hdr_(r, 'location'))) : '';
        if (!to || to === next) break;
        next = to;
      }
    } catch (e) { if (!/DNS/i.test(String(e.message || e))) dns = false; continue; }
    if (code < 300) {
      var h = next.match(/^https?:\/\/([^\/?#]+)/)[1], bare = function (x) { return x.replace(/^www\./, ''); }, msg = '';
      if (bare(h) !== bare(m[1])) msg = m[1] + ' 은(는) ' + h + ' 로 옮겨 가는 주소라 옮겨 간 곳을 진단했습니다.';
      else if (h !== m[1]) msg = '실제로 열리는 주소는 ' + h + ' 라서 이 주소로 진단했습니다.';
      if (/^http:/.test(next)) msg += (msg ? ' ' : '') + 'https:// 로는 열리지 않아 http:// 로 진단했습니다.';
      var ok = { ok: true, url: next, moved: msg, chain: chain };
      cache.put(ck, JSON.stringify(ok), 21600);
      return ok;
    }
    if (!first) first = { code: code, origin: next.match(/^https?:\/\/[^\/?#]+/)[0] + '/', home: /^\/?$/.test(m[2]) };
  }
  if (first) {
    if ((first.code === 404 || first.code === 410) && !first.home) return { ok: false, msg: '이 페이지는 없어졌거나 주소가 다릅니다. 첫 화면 주소로 진단해 보세요.', suggest: first.origin };
    if (first.code === 401 || first.code === 403 || first.code === 429) return { ok: false, msg: '주소는 맞지만 사이트가 자동 접속을 막고 있어 진단하지 못했습니다. (응답 ' + first.code + ')' };
    if (first.code < 400) return { ok: false, msg: '다른 주소로 계속 넘어가기만 해서 화면을 읽지 못했습니다. 주소창에서 마지막에 열리는 주소를 복사해 넣어 주세요.' };
    return { ok: false, msg: '사이트가 오류 화면을 보내고 있습니다. (응답 ' + first.code + ') 주소를 확인하거나 잠시 뒤 다시 해 주세요.' };
  }
  if (dns) return { ok: false, msg: m[1] + ' 은(는) 등록되지 않았거나 연결이 끊긴 주소입니다. 철자와 끝부분(.com, .co.kr, .kr)을 확인해 주세요.' };
  return { ok: false, msg: m[1] + ' 에 연결하지 못했습니다. 주소창에서 열리는 주소를 그대로 복사해 넣거나 잠시 뒤 다시 해 주세요.' };
}

function audit_(url, walked) {
  var m = url.match(/^(https?):\/\/([^\/]+)/), origin = m[0], host = m[2];
  var alt = altHost_(host), root = host.replace(/^www\./, '');
  var dns = 'https://dns.google/resolve?type=TXT&name=';
  var rs = UrlFetchApp.fetchAll([
    req_(url), req_(origin + '/robots.txt'), req_(origin + '/llms.txt'), req_(origin + '/llms-full.txt'), req_(origin + '/sitemap.xml'),
    req_(url, false),
    { url: dns + '_dmarc.' + root, muteHttpExceptions: true }, { url: dns + root, muteHttpExceptions: true }
  ]);
  // 한쪽 주소가 아예 없으면 요청이 오류를 던지므로 따로 확인한다 (code 0 = 연결 안 됨)
  var probe = function (u) { try { var r = UrlFetchApp.fetch(u, req_(u, false)); return { code: r.getResponseCode(), loc: hdr_(r, 'location') }; } catch (e) { return { code: 0, loc: '' }; } };
  var page = rs[0];
  if (page.getResponseCode() >= 400) return { ok: false, msg: '페이지가 ' + page.getResponseCode() + ' 응답을 돌려줬어요. 주소를 확인해 주세요.' };
  var html = page.getContentText();
  // 리디렉션 단계 수 (최대 4번까지 따라간다)
  var chain = [], cur = rs[5], next = url;
  for (var i = 0; i < 4; i++) {
    var c = cur.getResponseCode(); chain.push(c);
    if (c < 300 || c >= 400) break;
    next = resolve_(next, hdr_(cur, 'location')); if (!next) break;
    cur = UrlFetchApp.fetch(next, req_(next, false));
  }
  var dnsTxt = function (r) { try { return (JSON.parse(r.getContentText()).Answer || []).map(function (a) { return a.data; }).join(' '); } catch (e) { return ''; } };
  // 내부 링크 5개 표본으로 깨진 링크 확인
  var inner = links_(html, origin).filter(function (l) { return l.internal; }).map(function (l) { return l.abs; });
  inner = inner.filter(function (u, i) { return inner.indexOf(u) === i && u !== url; }).slice(0, 5);
  var sample = inner.length ? UrlFetchApp.fetchAll(inner.map(function (u) { return req_(u); })).map(function (r, i) { return { url: inner[i], code: r.getResponseCode() }; }) : [];
  return analyze(html, {
    url: url, ms: 0, bytes: page.getBlob().getBytes().length, xrobots: hdr_(page, 'x-robots-tag'),
    robots: txt_(rs[1]), llms: txt_(rs[2]), llmsFull: txt_(rs[3]), sitemap: txt_(rs[4]),
    httpRedirect: probe('http://' + host + '/'),
    altHost: alt ? Object.assign({ host: alt }, probe('https://' + alt + '/')) : null,
    // www 를 빼고 적은 것만으로 감점하지 않는다. 두 번 이상 넘어가는 주소만 그대로 보여 준다
    chain: walked && walked.length > 2 ? walked : chain, dmarc: dnsTxt(rs[6]), spf: dnsTxt(rs[7]), sample: sample
  });
}

function resolve_(base, loc) {
  if (!loc) return '';
  if (/^https?:\/\//i.test(loc)) return loc;
  var o = base.match(/^https?:\/\/[^\/]+/)[0];
  return loc.charAt(0) === '/' ? o + loc : o + '/' + loc;
}

function links_(html, origin) {
  var out = [], re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi, m, host = origin.replace(/^https?:\/\//, '').replace(/^www\./, '');
  while ((m = re.exec(html))) {
    var h = (m[1].match(/href=["']([^"'#][^"']*)["']/i) || [])[1];
    if (!h || /^(mailto|tel|javascript|data):/i.test(h)) continue;
    var abs = /^https?:/i.test(h) ? h : (/^\/\//.test(h) ? 'https:' + h : resolve_(origin + '/', h));
    var hh = (abs.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '';
    out.push({ abs: abs, internal: hh.replace(/^www\./, '') === host, text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), title: (m[1].match(/(?:title|aria-label)=["']([^"']+)/i) || [])[1] || '' });
  }
  return out;
}

/* ===== 채점 (GAS·노드 공용 순수 함수). 값이 없는 검사는 na(채점 제외) ===== */
function analyze(html, env) {
  var ent = function (s) { return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).trim(); };
  var body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/gi, ' ');
  var plain = function (s) { return ent(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); };
  var text = plain(body);
  var meta = function (k) {
    return (html.match(new RegExp('<meta[^>]+(?:name|property)=["\']' + k + '["\'][^>]*>', 'gi')) || []).map(function (t) { var c = t.match(/content=["']([^"']*)["']/i); return c ? ent(c[1]) : ''; });
  };
  var px = function (s) { var w = 0; for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) >= 0x1100 ? 2 : 1; return w; };
  var origin = env.url.match(/^https?:\/\/[^\/]+/)[0], host = origin.replace(/^https?:\/\//, '');
  var title = ent(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' '));
  var desc = meta('description'), ogTitle = meta('og:title')[0] || '', ogSite = meta('og:site_name')[0] || '';
  var heads = [], hre = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, hm;
  while ((hm = hre.exec(body))) heads.push({ l: +hm[1], t: plain(hm[2]), i: hm.index, end: hre.lastIndex });
  var h1 = heads.filter(function (h) { return h.l === 1; });
  var skips = heads.filter(function (h, i) { return i && h.l > heads[i - 1].l + 1; }).length;
  var canons = (html.match(/<link[^>]+rel=["']canonical["'][^>]*>/gi) || []).map(function (t) { return (t.match(/href=["']([^"']+)/i) || [])[1] || ''; });
  var robotsMeta = (meta('robots').join(',') + ',' + (env.xrobots || '')).toLowerCase();
  var lang = (html.match(/<html[^>]+lang=["']([^"']+)/i) || [])[1] || '';
  var charset = /<meta[^>]+charset=["']?utf-8/i.test(html) || /charset=utf-8/i.test(html);
  // 구조화 데이터
  var ldRaw = [], lds = [], ldBad = 0, ldBadWhy = [], faqQ = [], orgs = [];
  (html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).forEach(function (s) {
    var j = s.replace(/^<script[^>]*>|<\/script>$/gi, ''); ldRaw.push(j);
    try { walk_(JSON.parse(j), function (o) {
      [].concat(o['@type'] || []).forEach(function (t) { t = String(t); if (lds.indexOf(t) < 0) lds.push(t); if (/Organization|LocalBusiness|Person|Store|Restaurant|Clinic|Spa|HealthAndBeauty|Service/.test(t)) orgs.push(o); });
      if ([].concat(o['@type'] || []).indexOf('Question') >= 0 && o.name) faqQ.push(String(o.name));
    }); } catch (e) { ldBad++; ldBadWhy.push(((j.match(/"@type"\s*:\s*"([^"]+)"/) || [])[1] || '?') + (/\/\*|^\s*\/\//m.test(j) ? '(주석 포함)' : /,\s*[}\]]/.test(j) ? '(끝 쉼표)' : '(문법 오류)')); }
  });
  var ldAll = ldRaw.join(' ');
  var has = function (re) { return lds.some(function (t) { return re.test(t); }); };
  var imgs = body.match(/<img\b[^>]*>/gi) || [];
  var noAlt = imgs.filter(function (t) { return !/\salt=["'][^"']+["']/i.test(t); });
  var noSize = imgs.filter(function (t) { return !(/\swidth=/i.test(t) && /\sheight=/i.test(t)); });
  var src = function (t) { return ((t.match(/\s(?:data-)?src=["']([^"']+)/i) || [])[1] || '').slice(0, 120); };
  var links = links_(html, origin), inner = links.filter(function (l) { return l.internal; });
  var vague = links.filter(function (l) { return !l.title && (!l.text || /^(여기|클릭|click|here|more|더\s?보기|바로가기|자세히|go)$/i.test(l.text)); }).length;
  var sns = {}; links.forEach(function (l) { var hh = ((l.abs.match(/^https?:\/\/([^\/?#]+)/i) || [])[1] || '').toLowerCase().replace(/^(www|m)\./, ''); var m = hh.match(/^(facebook\.com|instagram\.com|youtube\.com|youtu\.be|linkedin\.com|twitter\.com|x\.com|blog\.naver\.com|pf\.kakao\.com|tiktok\.com|threads\.net)$/); if (m) sns[m[1]] = l.abs; });
  var snsList = Object.keys(sns).map(function (k) { return sns[k]; });
  var qWord = /\?|무엇|어떻게|왜|방법|차이|얼마|추천|비용|가요|나요|까요|인가|할까/;
  var qHeads = heads.filter(function (h) { return h.l >= 2 && h.l <= 4 && qWord.test(h.t); });
  (body.match(/<(summary|dt)[^>]*>[\s\S]*?<\/(summary|dt)>/gi) || []).forEach(function (s) { var t = plain(s); if (qWord.test(t)) qHeads.push({ t: t, end: body.indexOf(s) + s.length }); });
  var answered = qHeads.filter(function (q) {
    var after = body.slice(q.end, q.end + 1500), m = after.match(/<(p|dd|div)\b[^>]*>([\s\S]*?)<\/\1>/i);
    var t = m ? plain(m[2]) : plain(after).slice(0, 200), first = t.split(/(?<=[.!?。]|다\.)\s/)[0] || t;
    return t.length >= 40 && first.length <= 150;
  });
  var lists = (body.match(/<(ul|ol|table|dl)\b/gi) || []).length;
  var numbers = (text.match(/\d[\d,.]*\s?(%|원|명|개|건|년|분|초|만|억|mg|㎡|평|km|시간)/g) || []).length;
  var proofs = (text.match(/기준|출처|인증|조사|측정|분석|통계|자격|등록번호|허가/g) || []).length;
  var tldr = heads.some(function (h) { return /요약|핵심|정리|한눈에|결론|TL;?DR/i.test(h.t); });
  var phone = (text.match(/(\+82[\s-]?|0)\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}/) || [])[0] || ((html.match(/tel:([+\d-]+)/i) || [])[1] || '');
  var addr = (text.match(/[가-힣]+(?:특별시|광역시|도|시)\s?[가-힣]+(?:구|군|시)\s?[가-힣0-9]+(?:로|길|동)\s?\d+[\d-]*/) || [])[0] || '';
  var bizNo = /\d{3}-\d{2}-\d{5}/.test(text);
  var mapLink = links.some(function (l) { return /map\.naver\.com|naver\.me|map\.kakao\.com|place\.map\.kakao|kko\.to|google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(l.abs); });
  var emails = (text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []);
  var ga = /gtag\(|googletagmanager\.com|google-analytics\.com|G-[A-Z0-9]{6,}/.test(html), nlog = /wcs\.naver\.net|wcslog|wcs_add/.test(html);
  var iframes = (body.match(/<(iframe|frame|embed|object)\b/gi) || []).length;
  var siteName = ogSite || (orgs[0] && orgs[0].name) || title.split(/\s[|\-–·:]\s/)[0] || host;
  var bots = BOTS.map(function (b) { return { ua: b[0], label: b[1], allowed: env.robots === undefined ? null : !botBlocked_(env.robots || '', b[0]) }; });
  var aiBlocked = bots.filter(function (b) { return b.allowed === false && SEARCH_AI.test(b.ua); });
  var locs = (String(env.sitemap || '').match(/<loc>/g) || []).length, lastmod = (String(env.sitemap || '').match(/<lastmod>([^<]{10})/g) || []).map(function (s) { return s.slice(9); }).sort().pop() || '';

  var items = [];
  var add = function (area, id, name, st, now, expect, fix, imp, eff, code, ev) {
    items.push({ area: area, id: id, name: name, st: st === true ? 'pass' : st === false ? 'fail' : st, now: now, expect: expect, fix: fix, imp: imp || 2, eff: eff || 1, code: code || '', ev: ev || '' });
  };
  var W = 'warn', NA = 'na', q = function (s) { return String(s).replace(/"/g, '&quot;'); };

  // ① 색인·기술
  var hr = env.httpRedirect;
  add('technical', 'https', 'HTTPS 보안 연결', !/^https:/.test(env.url) ? false : !hr ? NA : (hr.code >= 300 && hr.code < 400 && /^https:/i.test(hr.loc) ? true : W), /^https:/.test(env.url) ? 'HTTPS 사용' + (hr ? ' · http 접속 시 ' + hr.code + (hr.loc ? ' → ' + hr.loc.slice(0, 60) : '') : '') : 'HTTP만 사용', 'https 200, http는 301로 https 이동', 'SSL 인증서를 적용하고 http 주소는 301로 https에 넘기세요.', 3, 2);
  add('technical', 'canon', '대표 주소(canonical) 1개', canons.length === 1 && /^https?:\/\//.test(canons[0]) ? true : (canons.length ? W : false), canons.length ? canons.length + '개 · ' + canons.join(' , ').slice(0, 160) : '없음', '절대 주소 1개', canons.length > 1 ? '중복된 canonical을 지우고 하나만 남기세요. 블로그스팟은 테마의 기본 머리말(all-head-content)과 직접 넣은 태그가 겹치는 경우가 많습니다.' : '페이지마다 대표 주소 하나를 알려 주세요.', 2, 1, '<link rel="canonical" href="' + q(canons[0] || env.url) + '" />');
  var robAll = env.robots ? botBlocked_(env.robots, '*') : false;
  add('technical', 'robots', 'robots.txt', env.robots === undefined ? NA : !env.robots ? W : (robAll ? false : true), env.robots === undefined ? '-' : env.robots ? (robAll ? '전체 차단(Disallow: /)' : '있음 · ' + env.robots.split('\n').length + '줄') : '없음', '200 응답, 전체 차단 없음', '검색·AI 로봇이 읽을 수 있게 robots.txt를 두고 사이트맵 주소를 적으세요.', 2, 1, robotsDraft_(origin));
  add('technical', 'sitemap', 'XML 사이트맵', env.sitemap === undefined ? NA : /<(urlset|sitemapindex)/i.test(env.sitemap) ? true : W, /<(urlset|sitemapindex)/i.test(env.sitemap || '') ? '있음 · 주소 ' + locs + '개' + (lastmod ? ' · 최근 수정 ' + lastmod : '') : '못 찾음', '/sitemap.xml 유효', '/sitemap.xml 을 만들고 구글 서치콘솔·네이버 서치어드바이저에 제출하세요.', 2, 1);
  var noidx = /noindex/.test(robotsMeta), nosnip = /nosnippet|max-snippet:\s*0/.test(robotsMeta);
  add('technical', 'index', '색인·스니펫 허용', noidx ? false : nosnip ? W : true, noidx ? 'noindex' : nosnip ? 'nosnippet / max-snippet:0 (AI 개요 인용 제한)' : '허용' + (env.xrobots ? ' · X-Robots-Tag: ' + env.xrobots : ''), 'noindex·nosnippet 없음', 'noindex가 있으면 검색에 나오지 않고, nosnippet이 있으면 구글 AI 개요에 인용되지 않습니다.', 3, 1);
  var ch = env.chain;
  add('technical', 'chain', 'HTTP 응답·리디렉션', !ch ? NA : ch[ch.length - 1] >= 400 ? false : ch.length === 1 ? true : ch.length === 2 ? W : false, ch ? ch.join(' → ') : '-', '200 바로 응답 (리디렉션 0~1회)', '여러 번 넘어가는 주소는 최종 주소로 바로 연결하세요.', 2, 2);
  var ah = env.altHost;
  add('technical', 'www', 'www 주소 통일', !ah ? NA : ah.code >= 300 && ah.code < 400 ? true : ah.code >= 400 || ah.code === 0 ? W : W, ah ? ah.host + ' → ' + ah.code + (ah.loc ? ' ' + ah.loc.slice(0, 60) : '') : '-', '한쪽 주소로 301 이동', 'www와 www 없는 주소 중 하나로 301 이동하게 도메인을 설정하세요.', 1, 2);

  // ② 온페이지
  var tp = px(title), dp = px(desc[0] || '');
  add('onpage', 'title', '제목 태그 길이(한글 기준)', !title ? false : tp >= 40 && tp <= 72 ? true : W, title ? title.length + '자(' + tp + 'pt) · ' + title.slice(0, 70) : '없음', '40~72pt (한글 20~36자)', '검색 결과에 그대로 보이는 제목입니다. 상호 + 업종·지역 + 강점 순으로 쓰세요.', 3, 1, '<title>' + (siteName || '상호') + ' | 업종·지역 키워드 - 대표 강점</title>');
  add('onpage', 'desc', '검색 설명 길이·중복', !desc.length || !desc[0] ? false : desc.length > 1 ? W : dp >= 100 && dp <= 180 ? true : W, desc[0] ? desc[0].length + '자(' + dp + 'pt)' + (desc.length > 1 ? ' · ' + desc.length + '번 중복' : '') + ' · ' + desc[0].slice(0, 80) : '없음', '1개, 100~180pt (한글 50~90자)', '이 페이지가 답하는 질문과 행동 유도를 한 문장으로 쓰세요.', 3, 1, '<meta name="description" content="' + q((desc[0] || title).slice(0, 80)) + '" />');
  add('onpage', 'h1', '대표 제목(h1) 1개', h1.length === 1 ? true : h1.length ? W : false, h1.length + '개' + (h1[0] ? ' · ' + h1[0].t.slice(0, 50) : ''), '정확히 1개', '화면마다 h1은 하나. 첫 화면 대표 문장을 h1로 쓰세요.', 2, 1);
  var firstNotH1 = heads.length && heads[0].l !== 1;
  add('onpage', 'heads', '제목 단계 순서', !heads.length ? false : skips || firstNotH1 ? W : true, heads.length ? (firstNotH1 ? '첫 제목이 h' + heads[0].l + ' · ' : '') + skips + '곳 건너뜀 · h2 ' + heads.filter(function (h) { return h.l === 2; }).length + ' / h3 ' + heads.filter(function (h) { return h.l === 3; }).length : '제목 태그 없음', 'h1 → h2 → h3 차례', '논리적인 제목 순서는 검색엔진과 AI가 내용을 나눠 읽는 기준이 됩니다.', 1, 2);
  add('onpage', 'alt', '이미지 대체 글(alt)', !imgs.length || !noAlt.length ? true : noAlt.length / imgs.length > .3 ? false : W, imgs.length + '개 중 ' + noAlt.length + '개 없음', '누락 0개', '사진마다 무엇이 보이는지 alt에 짧게 적으세요.', 1, 1, noAlt.slice(0, 5).map(function (t) { return '<img src="' + src(t) + '" alt="(무엇이 보이는지)" />'; }).join('\n'));
  add('onpage', 'text', '본문 글 양', text.length >= 500 ? true : text.length >= 200 ? W : false, text.length.toLocaleString() + '자', '500자 이상', '사진만 있는 페이지는 검색과 AI가 읽을 내용이 없습니다. 설명 글을 HTML로 쓰세요.', 2, 2);
  var kws = keywords_(text, title, desc[0] || '', heads.map(function (h) { return h.t; }).join(' '));
  var kwHit = kws.slice(0, 3).filter(function (k) { return k.title || k.desc; }).length;
  add('onpage', 'kw', '핵심어 일관성 (본문·제목·설명)', !kws.length ? NA : kwHit >= 2 ? true : kwHit ? W : false, kws.length ? kws.slice(0, 5).map(function (k) { return k.w + ' ' + k.n + '회'; }).join(', ') + ' · 상위 3개 중 제목·설명에 ' + kwHit + '개' : '본문이 짧아 판단 못 함', '본문 상위 핵심어 3개 중 2개 이상이 제목·설명에', '본문에 가장 많이 나오는 말(업종·지역·대표 서비스)을 제목과 검색 설명에도 넣으세요. 셋이 서로 다른 말을 하면 검색엔진이 페이지 주제를 헷갈립니다.', 2, 1);
  add('onpage', 'analytics', '방문 분석 도구', ga || nlog ? true : W, [ga ? 'GA4/구글 태그' : '', nlog ? '네이버 애널리틱스' : ''].filter(String).join(' · ') || '찾지 못함', 'GA4 또는 네이버 애널리틱스 1개 이상', '유입과 전환을 재야 개선 효과를 확인할 수 있습니다.', 1, 1);

  // ④ 네이버·국내
  var nv = meta('naver-site-verification'), gv = meta('google-site-verification');
  add('naver', 'nv', '네이버 서치어드바이저 소유확인', nv.length ? true : W, nv.length ? '있음' : '메타 태그 없음 (파일 방식이면 정상일 수 있음)', 'naver-site-verification', '네이버 서치어드바이저에 사이트를 등록하고 사이트맵·RSS를 제출하세요.', 2, 1, '<meta name="naver-site-verification" content="(서치어드바이저에서 받은 값)" />');
  add('naver', 'gv', '구글 서치콘솔 소유확인', gv.length ? true : W, gv.length ? '있음' : '메타 태그 없음 (DNS·파일 방식이면 정상일 수 있음)', 'google-site-verification', '구글 서치콘솔에 등록해 색인·검색어를 확인하세요.', 2, 1);
  var yeti = bots[1].allowed;
  add('naver', 'yeti', '네이버 로봇(Yeti) 허용', yeti === null ? NA : yeti, yeti === false ? '차단됨' : yeti ? '허용' : '-', 'robots.txt에서 허용', '네이버 검색 수집 로봇 Yeti를 막지 마세요.', 3, 1);
  add('naver', 'lang', '한국어·UTF-8 선언', /^ko/i.test(lang) && charset ? true : W, (lang || 'lang 없음') + ' · ' + (charset ? 'UTF-8' : '문자셋 미확인'), '<html lang="ko"> · UTF-8', '<html lang="ko"> 와 UTF-8 선언을 넣으세요.', 1, 1);
  var rss = /<link[^>]+type=["']application\/(rss|atom)\+xml/i.test(html);
  add('naver', 'rss', 'RSS 피드', rss ? true : W, rss ? '있음' : '없음', 'RSS(또는 Atom) 링크', 'RSS를 서치어드바이저에 제출하면 새 글이 빨리 수집됩니다. 요약보다 본문 전체 공개가 좋습니다.', 2, 1);

  // ⑤ AEO
  add('aeo', 'qhead', '질문형 제목', qHeads.length >= 3 ? true : qHeads.length ? W : false, qHeads.length + '개' + (qHeads[0] ? ' · 예) ' + qHeads[0].t.slice(0, 40) : ''), '3개 이상', '고객이 실제로 묻는 질문을 h2·h3 제목으로 쓰세요.', 3, 2);
  add('aeo', 'answer', '질문 바로 아래 두괄식 답', !qHeads.length ? false : answered.length / qHeads.length >= .6 ? true : W, qHeads.length ? qHeads.length + '개 중 ' + answered.length + '개' : '질문형 제목 없음', '질문 직후 40~150자 결론', '질문 바로 아래 첫 문장에 결론을 쓰세요. AI는 그 문장을 그대로 인용합니다.', 3, 2);
  add('aeo', 'struct', '목록·표 구조', lists >= 4 ? true : lists ? W : false, '목록·표 ' + lists + '개', '4개 이상', '비교·절차·가격은 목록이나 표로 정리하세요.', 1, 1);
  var faqVis = faqQ.filter(function (x) { return text.replace(/\s/g, '').indexOf(x.replace(/\s/g, '')) >= 0; }).length;
  var faqCode = qHeads.length ? faqLd_(qHeads.slice(0, 6), body, plain) : '';
  add('aeo', 'faqld', 'FAQ 구조화 데이터 (화면과 일치)', has(/FAQPage|QAPage|HowTo/) ? (faqQ.length && faqVis < faqQ.length ? W : true) : W, has(/FAQPage|QAPage|HowTo/) ? '있음 · 질문 ' + faqQ.length + '개 중 화면에 보이는 것 ' + faqVis + '개' : '없음', '화면에 보이는 FAQ와 같은 내용의 FAQPage', '화면에 실제로 보이는 질문·답만 FAQPage JSON-LD로 표시하세요. 숨긴 FAQ 스키마는 정책 위반입니다.', 2, 1, faqCode);
  add('aeo', 'facts', '숫자·근거 문장', numbers >= 8 && proofs >= 2 ? true : numbers >= 3 ? W : false, '숫자 ' + numbers + '개 · 근거 표현 ' + proofs + '개', '숫자 8개+ · 근거 2개+', '가격·시간·수량·인증처럼 그대로 인용할 수 있는 사실을 쓰세요.', 2, 2);
  add('aeo', 'tldr', '요약·핵심 정리 블록', tldr ? true : W, tldr ? '있음' : '없음', '요약 제목 1개', '페이지 위나 아래에 「한눈에 보기」 같은 요약을 두세요.', 1, 1);

  // ⑥ GEO
  add('ref', 'llms', 'llms.txt (참고 · 구글 검색은 사용 안 함)', env.llms === undefined ? NA : env.llms || env.llmsFull ? true : W, (env.llms ? 'llms.txt 있음' : 'llms.txt 없음') + (env.llmsFull ? ' · llms-full.txt 있음' : ''), '/llms.txt', '사이트 요약과 주요 페이지를 적은 /llms.txt 를 두면 AI가 구조를 빨리 파악합니다. (구글은 2026년 6월 공식 문서에서 검색·AI 개요에 쓰지 않는다고 밝힘. 점수에는 넣지 않는 참고 항목)', 1, 1, llmsDraft_(siteName, desc[0] || '', origin, inner));
  add('geo', 'aibots', 'AI 검색 로봇 허용', env.robots === undefined ? NA : !aiBlocked.length ? true : aiBlocked.length > 2 ? false : W, aiBlocked.length ? aiBlocked.map(function (b) { return b.ua; }).join(', ') + ' 차단' : '주요 AI 로봇 모두 허용', 'Bingbot·OAI-SearchBot·ChatGPT-User·Claude-SearchBot·PerplexityBot 허용 (학습 로봇 차단은 점수 무관)', 'AI 답변에 나오려면 AI 검색 로봇을 막지 마세요. 학습만 막고 싶으면 GPTBot·ClaudeBot·Google-Extended만 차단하세요.', 3, 1);
  var ratio = Math.round(text.length / Math.max(1, html.length) * 100);
  add('geo', 'ssr', '스크립트 없이 읽히는 본문', text.length >= 500 ? true : false, text.length.toLocaleString() + '자 · HTML 대비 글 ' + ratio + '%', 'JS 실행 전 본문 500자 이상', '글이 스크립트로만 그려지면 대부분의 AI 로봇이 읽지 못합니다.', 3, 3);
  var eeat = ['author', 'publisher', 'dateModified', 'sameAs'].filter(function (k) { return ldAll.indexOf('"' + k + '"') >= 0; });
  add('geo', 'entity', '업체·작성자 구조화 데이터', has(/Organization|LocalBusiness|Person|Store|Restaurant|Clinic|Spa|Service/) ? (eeat.length >= 2 ? true : W) : false, (lds.length ? lds.slice(0, 6).join(', ') : '없음') + (eeat.length ? ' · ' + eeat.join('/') : ''), 'Organization 또는 LocalBusiness + sameAs·dateModified', '상호·주소·전화·SNS(sameAs)를 Organization/LocalBusiness로 알려 주세요.', 2, 1, orgLd_(siteName, origin, phone, addr, meta('og:image')[0] || '', snsList, false));
  add('geo', 'ldok', '구조화 데이터 문법', !ldBad, ldBad ? ldBad + '개 깨짐 · ' + ldBadWhy.join(', ') + ' 정보가 검색엔진에 전달되지 않음' : (ldRaw.length ? ldRaw.length + '개 정상' : '없음'), '오류 0개', 'JSON-LD 안에는 주석(/* */)·끝 쉼표를 쓸 수 없습니다. 하나라도 있으면 그 블록 전체가 무시됩니다.', 3, 1);
  add('geo', 'trust', '운영 주체·연락처 공개', phone && (addr || bizNo) ? true : phone || addr ? W : false, [phone ? '전화 ' + phone : '', addr ? '주소' : '', bizNo ? '사업자번호' : ''].filter(String).join(' · ') || '없음', '상호·전화·주소·사업자정보', 'AI가 실제 업체인지 확인할 수 있게 연락처와 사업자 정보를 글로 쓰세요.', 2, 1);

  // ⑦ 사용성
  add('usability', 'viewport', '모바일 화면 설정', meta('viewport').length > 0, meta('viewport')[0] || '없음', 'width=device-width', '<meta name="viewport" content="width=device-width, initial-scale=1"> 을 넣으세요.', 3, 1);
  add('usability', 'favicon', '파비콘', /<link[^>]+rel=["'][^"']*icon/i.test(html) ? true : W, /<link[^>]+rel=["'][^"']*icon/i.test(html) ? '있음' : '링크 없음', 'rel="icon"', '탭과 검색 결과에 보이는 아이콘을 지정하세요.', 1, 1);
  add('usability', 'imgsize', '이미지 크기 지정(화면 밀림 방지)', !imgs.length || !noSize.length ? true : noSize.length / imgs.length > .3 ? false : W, imgs.length + '개 중 ' + noSize.length + '개 미지정', 'width·height 모두 지정', '이미지에 width·height를 넣으면 로딩 중 화면이 밀리지 않습니다.', 2, 1, noSize.slice(0, 5).map(function (t) { return '<img src="' + src(t) + '" width="(가로)" height="(세로)" ... />'; }).join('\n'));
  add('usability', 'iframe', 'iframe·frame 사용', iframes ? W : true, iframes ? iframes + '개' : '없음', '0개 (지도·영상은 예외)', 'iframe 안의 내용은 검색에 잡히지 않습니다. 꼭 필요한 지도·영상만 쓰세요.', 1, 2);

  // ⑧ 링크
  var bad = (env.sample || []).filter(function (s) { return s.code >= 400 || s.code === 0; });
  add('links', 'inner', '내부 링크', inner.length >= 10 ? true : inner.length >= 3 ? W : false, inner.length + '개', '10개 이상', '주요 페이지끼리 서로 연결해 검색엔진이 따라가게 하세요.', 2, 2);
  add('links', 'broken', '깨진 링크(표본 5개)', !env.sample ? NA : !env.sample.length ? NA : !bad.length, env.sample ? env.sample.length + '개 중 ' + bad.length + '개 오류' : '-', '오류 0개', '404가 나는 링크를 고치거나 지우세요.', 2, 1, bad.map(function (b) { return b.code + '  ' + b.url; }).join('\n'));
  add('links', 'anchor', '설명형 링크 글자', !links.length ? NA : vague / links.length <= .2 ? true : W, links.length + '개 중 ' + vague + '개가 「여기·더보기」 등', '80% 이상 설명형', '링크 글자에 무엇으로 가는지 쓰세요.', 1, 1);
  var path = env.url.replace(/^https?:\/\/[^\/]+/, '');
  add('links', 'url', '읽기 쉬운 주소', path.length <= 75 && !/%[0-9a-f]{2}/i.test(path) ? true : W, path.slice(0, 80) || '/', '짧고 영문·숫자 위주', '한글이 %로 바뀐 긴 주소보다 짧은 영문 주소가 공유·인용에 좋습니다.', 1, 2);

  // ⑨ 소셜
  var og4 = ['og:title', 'og:type', 'og:image', 'og:url'].filter(function (k) { var v = meta(k)[0]; return v && !/^data:/.test(v); });
  add('social', 'og', '공유 미리보기(OG) 4종', og4.length === 4 ? true : og4.length ? W : false, og4.length + '/4 · ' + og4.join(', '), 'og:title·type·image·url', '카카오톡·네이버 공유용 OG 태그를 넣으세요 (이미지 1200×630).', 2, 1, '<meta property="og:title" content="' + q(title) + '" />\n<meta property="og:type" content="website" />\n<meta property="og:image" content="(1200×630 이미지 주소)" />\n<meta property="og:url" content="' + q(env.url) + '" />');
  add('social', 'tw', 'X(트위터) 카드', meta('twitter:card').length ? true : W, meta('twitter:card')[0] || '없음', 'twitter:card', '<meta name="twitter:card" content="summary_large_image"> 를 넣으세요.', 1, 1);
  add('social', 'sns', '공식 SNS 연결', snsList.length >= 2 ? true : snsList.length ? W : false, snsList.length ? Object.keys(sns).join(', ') : '없음', '2곳 이상', '인스타그램·블로그·유튜브 등 공식 채널을 연결하고 sameAs에도 적으세요.', 1, 1);

  // ⑩ 로컬
  add('local', 'lb', '지역 업체(LocalBusiness) 스키마', has(LB_RE) ? true : W, has(LB_RE) ? '있음' : '없음', 'LocalBusiness(업종 유형)', '매장이 있다면 LocalBusiness로 주소·전화·영업시간을 알려 주세요.', 2, 1, orgLd_(siteName, origin, phone, addr, meta('og:image')[0] || '', snsList, true));
  add('local', 'nap', '주소·전화번호 표기', phone && addr ? true : phone || addr ? W : false, (phone ? '전화 ' + phone : '전화 없음') + ' · ' + (addr ? '주소 ' + addr : '주소 없음'), '전화·주소 모두 글로', '주소와 전화번호를 이미지가 아닌 글로 쓰세요.', 2, 1);
  add('local', 'map', '지도 연결', mapLink ? true : W, mapLink ? '있음' : '없음', '네이버·카카오·구글 지도 링크', '찾아오는 길에 지도 링크를 연결하세요.', 1, 1);

  // 참고 (점수 제외)
  add('ref', 'dmarc', 'DMARC 메일 레코드', env.dmarc === undefined ? NA : /v=DMARC1/i.test(env.dmarc) ? true : W, /v=DMARC1/i.test(env.dmarc || '') ? '있음' : '없음', 'v=DMARC1', '도메인으로 메일을 보낸다면 DMARC를 등록해 사칭 메일을 막으세요.', 1, 2, 'TXT  _dmarc  "v=DMARC1; p=none; rua=mailto:(받을 메일)"');
  add('ref', 'spf', 'SPF 메일 레코드', env.spf === undefined ? NA : /v=spf1/i.test(env.spf) ? true : W, /v=spf1/i.test(env.spf || '') ? '있음' : '없음', 'v=spf1', '도메인으로 메일을 보낸다면 SPF를 등록하세요.', 1, 2, 'TXT  @  "v=spf1 include:_spf.google.com ~all"');
  add('ref', 'email', '평문 이메일 노출', emails.length ? W : true, emails.length ? emails.length + '개' : '없음', '문의 폼 사용', '평문 이메일은 스팸 수집 대상이 됩니다. 문의 폼이나 링크로 바꾸는 것을 권합니다.', 1, 1);
  add('ref', 'pixel', '메타(페이스북) 픽셀', /fbq\(|connect\.facebook\.net/.test(html) ? true : W, /fbq\(/.test(html) ? '있음' : '없음', '광고를 한다면 설치', '인스타그램·페이스북 광고를 할 계획이면 픽셀을 설치하세요.', 1, 1);

  // 채점
  var areas = AREAS.map(function (a) {
    var its = items.filter(function (i) { return i.area === a[0] && i.st !== 'na'; });
    var wsum = its.reduce(function (s, i) { return s + i.imp; }, 0), got = its.reduce(function (s, i) { return s + (i.st === 'pass' ? i.imp : i.st === 'warn' ? i.imp / 2 : 0); }, 0);
    return { id: a[0], name: a[1], w: a[2], score: its.length ? Math.round(got / wsum * 100) : null };
  });
  var tot = total_(areas);
  var cnt = { pass: 0, warn: 0, fail: 0 };
  items.forEach(function (i) { if (i.area !== 'ref' && cnt[i.st] !== undefined) cnt[i.st]++; });
  return { ok: true, v: 2, url: env.url, at: new Date().toISOString(), title: title, siteName: siteName, desc: desc[0] || '', score: tot, grade: grade_(tot), areas: areas, items: items, bots: bots, keywords: kws, counts: cnt };
}

function total_(areas) {
  var w = 0, s = 0;
  areas.forEach(function (a) { if (a.score !== null) { w += a.w; s += a.score * a.w; } });
  return w ? Math.round(s / w) : 0;
}
// 본문에서 자주 나오는 말 (조사 떼고 3회 이상) → 제목·설명·소제목에 있는지
var KW_STOP = /^(그리고|하지만|또는|있습니다|합니다|입니다|있는|없는|하는|위한|대한|통해|에서|으로|까지|부터|모든|이런|그런|우리|저희|여기|바로|가장|함께|지금|자세히|보기|문의|this|that|with|from|your|the|and|for)$/i;
function keywords_(text, title, desc, heads) {
  var raw = {}, stems = {}, cnt = {};
  (String(text).replace(/&[a-z]+;/gi, ' ').match(/[가-힣A-Za-z0-9]{2,}/g) || []).forEach(function (w) {
    var ko = /[가-힣]/.test(w);
    if (/^\d+$/.test(w) || (!ko && w.length < 3 && !/^[A-Z]{2}$/.test(w))) return;
    w = ko ? w : w.toLowerCase(); raw[w] = (raw[w] || 0) + 1;
  });
  var stem = function (w) { return w.replace(/(으로|에서|에게|까지|부터|을|를|이|가|은|는|의|에|도|로|와|과)$/, ''); };
  Object.keys(raw).forEach(function (w) { var t = stem(w); if (t !== w && t.length >= 2) stems[t] = (stems[t] || 0) + 1; });
  // 조사로 끝나 보여도 뗀 꼴이 본문에 따로 있을 때만 뗀다 (치과·성형외과·속도를 자르지 않게)
  Object.keys(raw).forEach(function (w) { var t = stem(w), k = t.length >= 2 && t !== w && (raw[t] || stems[t] > 1) ? t : w; if (!KW_STOP.test(k)) cnt[k] = (cnt[k] || 0) + raw[w]; });
  var inn = function (w, s) { s = String(s).toLowerCase(); return /[가-힣]/.test(w) ? s.indexOf(w) >= 0 : new RegExp('(^|[^a-z0-9])' + w + '(?![a-z0-9])').test(s); };
  return Object.keys(cnt).filter(function (w) { return cnt[w] >= 3; }).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 8).map(function (w) {
    return { w: w, n: cnt[w], title: inn(w, title), desc: inn(w, desc), head: inn(w, heads) };
  });
}
function grade_(s) { return s >= 95 ? 'A+' : s >= 88 ? 'A' : s >= 80 ? 'B+' : s >= 72 ? 'B' : s >= 64 ? 'C+' : s >= 55 ? 'C' : s >= 45 ? 'D' : 'F'; }

function walk_(j, fn) {
  if (!j || typeof j !== 'object') return;
  if (Array.isArray(j)) { j.forEach(function (x) { walk_(x, fn); }); return; }
  fn(j);
  for (var k in j) if (j[k] && typeof j[k] === 'object') walk_(j[k], fn);
}

function botBlocked_(robots, bot) {
  var groups = robots.replace(/\r/g, '').split(/\n(?=\s*user-agent)/i), all = false, hit = null;
  groups.forEach(function (g) {
    var uas = (g.match(/user-agent:\s*(\S+)/gi) || []).map(function (l) { return l.split(':')[1].trim().toLowerCase(); });
    var full = /^\s*disallow:\s*\/\s*$/im.test(g);
    if (uas.indexOf(bot.toLowerCase()) >= 0) hit = full;
    if (uas.indexOf('*') >= 0) all = full;
  });
  return hit === null ? all : hit;
}

/* ===== 바로 붙여 넣는 수정 코드 ===== */
function robotsDraft_(origin) {
  return 'User-agent: *\nAllow: /\n\nUser-agent: Yeti\nAllow: /\n\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /\n\nSitemap: ' + origin + '/sitemap.xml';
}
function llmsDraft_(name, desc, origin, inner) {
  var seen = {}, rows = [];
  inner.forEach(function (l) { var t = (l.text || l.title).slice(0, 40); if (t && t.length > 1 && !seen[l.abs] && rows.length < 10) { seen[l.abs] = 1; rows.push('- [' + t + '](' + l.abs + ')'); } });
  return '# ' + name + '\n\n> ' + (desc || '(한 문장 소개: 무엇을, 어디서, 누구에게)') + '\n\n## 주요 페이지\n' + (rows.join('\n') || '- [홈](' + origin + '/)') + '\n\n## 연락처\n- 홈페이지: ' + origin + '/';
}
function orgLd_(name, origin, phone, addr, img, sns, local) {
  var o = { '@context': 'https://schema.org', '@type': local ? 'LocalBusiness' : 'Organization', name: name, url: origin + '/' };
  if (img) o.image = img;
  if (phone) o.telephone = phone;
  if (local) o.address = { '@type': 'PostalAddress', streetAddress: addr || '(도로명 주소)', addressCountry: 'KR' };
  if (local) o.openingHours = '(예: Mo-Su 06:00-22:00)';
  if (sns.length) o.sameAs = sns;
  return '<script type="application/ld+json">\n' + JSON.stringify(o, null, 2) + '\n</script>';
}
function faqLd_(qs, body, plain) {
  var ents = qs.map(function (q) {
    var after = body.slice(q.end, q.end + 1500), m = after.match(/<(p|dd|div)\b[^>]*>([\s\S]*?)<\/\1>/i);
    var a = (m ? plain(m[2]) : plain(after)).slice(0, 300);
    return { '@type': 'Question', name: q.t, acceptedAnswer: { '@type': 'Answer', text: a || '(화면에 보이는 답 그대로)' } };
  });
  return '<script type="application/ld+json">\n' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: ents }, null, 2) + '\n</script>';
}

/* ===== 속도: 자체 측정 (외부 API·AI 없음). 페이지와 리소스를 직접 받아 무게·압축·차단 리소스를 재고,
   느린 4G 휴대폰(1.6Mbps·왕복 150ms, 구글 Lighthouse 모바일 기준)에서의 표시 시간을 계산한다.
   스크립트 속성 PSI_KEY가 있으면 구글 실사용자 값(CrUX)을 덧붙인다 (선택) ===== */
function speed_(url, fresh) {
  if (!url) return { ok: false, msg: 'bad url' };
  var cache = CacheService.getScriptCache(), ck = 's4:' + md5_(url), hit = cache.get(ck);
  if (hit && !fresh) return JSON.parse(hit);
  var o = openUrl_(url); if (!o.ok) return o;
  url = o.url;
  var t0 = Date.now(), page = UrlFetchApp.fetch(url, req_(url)), ms = Date.now() - t0;
  if (page.getResponseCode() >= 400) return { ok: false, code: page.getResponseCode() };
  var html = page.getContentText(), base = url;
  var self = measure_(html, base, ms, size_(page), hdr_(page, 'content-encoding'), fetchRes_);
  var res = { ok: true, self: self, items: perfItems_(self, null) };
  var key = PropertiesService.getScriptProperties().getProperty('PSI_KEY');
  if (key) { try { var psi = psi_(url, key); if (psi) { res.crux = psi.crux; res.lab = psi.lab; res.items = perfItems_(self, psi); } } catch (e) {} }
  cachePut_(cache, ck, JSON.stringify(res));
  return res;
}
// 전송 크기: content-length가 없으면(압축+chunked) 받은 본문을 다시 gzip해서 실제 전송량에 맞춘다 (UrlFetchApp은 압축을 풀어 준다)
function size_(r) {
  var n = +hdr_(r, 'content-length'); if (n > 0) return n;
  var blob = r.getBlob(); return /gzip|br|deflate|zstd/i.test(hdr_(r, 'content-encoding')) ? Utilities.gzip(blob).getBytes().length : blob.getBytes().length;
}
function fetchRes_(urls) {
  if (!urls.length) return [];
  return UrlFetchApp.fetchAll(urls.map(function (u) { return { url: u, muteHttpExceptions: true, headers: { 'User-Agent': UA } }; })).map(function (r, i) {
    return { u: urls[i], code: r.getResponseCode(), bytes: size_(r), enc: hdr_(r, 'content-encoding'), cache: hdr_(r, 'cache-control'), type: hdr_(r, 'content-type') };
  });
}

// 순수 함수 (노드 검사용): get(urls) → [{u,code,bytes,enc,cache,type}]
function measure_(html, base, ms, htmlBytes, htmlEnc, get) {
  var abs = function (h) { h = String(h || '').replace(/&amp;/g, '&').trim(); if (!h || /^data:/i.test(h)) return ''; if (/^\/\//.test(h)) h = 'https:' + h; if (!/^https?:/i.test(h)) h = resolve_(base, h); return /^https?:\/\//i.test(h) ? h : ''; };
  var at = function (tag, k) { return (tag.match(new RegExp('\\s' + k + '=["\']([^"\']+)', 'i')) || [])[1] || ''; };
  var head = (html.match(/<head[\s\S]*?<\/head>/i) || [''])[0], body = html.slice(head.length);
  var block = [], js = [], img = [], seen = {};
  var push = function (arr, u, kind) { if (u && !seen[u]) { seen[u] = 1; arr.push({ u: u, kind: kind }); } };
  (head.match(/<link[^>]+>/gi) || []).forEach(function (t) { if (/rel=["']?stylesheet/i.test(t) && !/media=["']?print/i.test(t)) push(block, abs(at(t, 'href')), 'css'); });
  (html.match(/<script[^>]+src=[^>]*>/gi) || []).forEach(function (t) {
    var sync = !/\s(async|defer)\b|type=["']module/i.test(t);
    push(sync && head.indexOf(t) >= 0 ? block : js, abs(at(t, 'src')), 'js');
  });
  // 첫 화면 큰 그림 후보: preload 이미지, fetchpriority=high, 첫 부분의 인라인 배경 이미지
  (head.match(/<link[^>]+>/gi) || []).forEach(function (t) { if (/rel=["']?preload/i.test(t) && /as=["']?image/i.test(t)) push(img, abs(at(t, 'href')), 'img'); });
  (body.match(/<img\b[^>]*fetchpriority=["']?high[^>]*>/gi) || []).forEach(function (t) { push(img, abs(at(t, 'src')), 'img'); });
  (body.slice(0, 30000).match(/background(?:-image)?\s*:[^;"']*url\(\s*['"]?([^'")]+)/gi) || []).slice(0, 2).forEach(function (m) { push(img, abs(m.replace(/^[\s\S]*url\(\s*['"]?/i, '')), 'img'); });
  (body.match(/<img\b[^>]*>/gi) || []).forEach(function (t) { push(img, abs(at(t, 'src') || at(t, 'data-src')), /loading=["']?lazy|data-src=/i.test(t) ? 'lazy' : 'img'); });
  var list = block.concat(js.slice(0, 12), img.slice(0, 24));
  var got = get(list.map(function (x) { return x.u; }));
  var res = list.map(function (x, i) { var g = got[i] || {}; return { u: x.u, kind: x.kind, ok: g.code < 400, bytes: g.code < 400 ? g.bytes || 0 : 0, enc: g.enc || '', cache: g.cache || '' }; });
  var sum = function (k) { return res.filter(function (r) { return !k || r.kind === k; }).reduce(function (s, r) { return s + r.bytes; }, 0); };
  var blockBytes = res.filter(function (r, i) { return i < block.length; }).reduce(function (s, r) { return s + r.bytes; }, 0);
  var imgs = res.filter(function (r) { return r.kind === 'img'; }), big = res.filter(function (r) { return /img|lazy/.test(r.kind) && r.bytes > 307200; }), hero = imgs.slice(0, 3).reduce(function (m, r) { return r.bytes > m ? r.bytes : m; }, 0);
  var BW = 204800, RTT = 0.15, server = ms / 1000; // 1.6Mbps = 초당 약 200KB
  var start = RTT * 3 + server;                     // DNS·연결·보안 연결 + 서버 응답
  var fcp = start + RTT + (htmlBytes + blockBytes) / BW + (block.length ? RTT : 0);
  // JS로 화면을 그리는 사이트: 스크립트를 다 받고 실행해야 큰 화면이 뜬다 (CPU 4배 감속에서 압축 1KB당 약 3ms)
  var textLen = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ').length;
  var jsRender = textLen < 600 || sum('js') > 614400 || (sum('js') > 409600 && textLen < 2500);
  var lcp = jsRender ? fcp + sum('js') / BW + sum('js') / 1024 * 0.003 + hero / BW : fcp + hero / BW;
  var lazyBig = res.filter(function (r) { return r.kind === 'lazy' && r.bytes > 1048576; }).length;
  var why = [];
  if (jsRender) why.push('화면을 스크립트로 그리는 사이트라 실제 표시가 더 늦을 수 있음');
  if (/data-aos=|data-sal=|class=["'][^"']*\b(wow|reveal|fade-?in|animate__)\b/i.test(html)) why.push('글·사진을 스크롤 애니메이션으로 숨겼다가 보여 주는 사이트라 실제 표시가 늦을 수 있음');
  if (lazyBig) why.push('나중에 불러오는 1MB 넘는 이미지 ' + lazyBig + '개가 첫 화면에 들어오면 실제로 훨씬 느려짐');
  if (list.length < block.length + js.length + img.length) why.push('파일이 많아 일부만 표본으로 잼');
  if (server > 1.5) why.push('서버 응답이 측정 시점에 느렸음 (다시 재면 달라질 수 있음)');
  var total = htmlBytes + sum() - sum('lazy');
  var text = res.filter(function (r) { return !/img|lazy/.test(r.kind) && r.ok && r.bytes > 1500 && !/gzip|br|deflate|zstd/i.test(r.enc); });
  var noCache = res.filter(function (r) { return r.ok && !/max-age=([1-9]\d{3,})|immutable/i.test(r.cache); }).length;
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  return {
    server: r2(server), fcp: r2(fcp), lcp: r2(lcp), load: r2(start + total / BW),
    htmlKB: Math.round(htmlBytes / 1024), totalKB: Math.round(total / 1024), imgKB: Math.round(sum('img') / 1024), lazyKB: Math.round(sum('lazy') / 1024), big: big.length, jsKB: Math.round(sum('js') / 1024), cssKB: Math.round(sum('css') / 1024),
    count: res.length + 1, sampled: list.length < block.length + js.length + img.length, blocking: block.length, heroKB: Math.round(hero / 1024),
    jsRender: jsRender, conf: jsRender || why.length >= 2 ? 'low' : why.length ? 'mid' : 'high', why: why,
    htmlGzip: /gzip|br|deflate|zstd/i.test(htmlEnc || ''), noGzip: text.map(function (r) { return r.u; }).slice(0, 5), noCache: noCache,
    heavy: res.slice().sort(function (a, b) { return b.bytes - a.bytes; }).slice(0, 5).map(function (r) { return { u: r.u, kb: Math.round(r.bytes / 1024), kind: r.kind }; })
  };
}

function perfItems_(s, psi) {
  var it = [], add = function (id, name, st, now, expect, fix, imp, eff) { it.push({ area: 'performance', id: id, name: name, st: st, now: now, expect: expect, fix: fix, imp: imp, eff: eff, code: '' }); };
  var lv = function (v, g, m) { return v <= g ? 'pass' : v <= m ? 'warn' : 'fail'; };
  add('lcp', '모바일 첫 큰 화면 표시 (예상 LCP)', lv(s.lcp, 2.5, 4), s.lcp.toFixed(1) + '초 · 첫 큰 이미지 ' + s.heroKB + 'KB · 신뢰도 ' + ({ high: '높음', mid: '보통', low: '낮음' })[s.conf] + (s.why.length ? ' (' + s.why[0] + ')' : ''), '2.5초 이하 (느린 4G 기준)', '첫 화면 큰 사진을 WebP로 줄이고(200KB 이하) 미리 불러오면 가장 크게 빨라집니다.', 3, 2);
  add('fcp', '모바일 첫 글자 표시 (예상 FCP)', lv(s.fcp, 1.8, 3), s.fcp.toFixed(1) + '초', '1.8초 이하', '첫 화면 전에 받아야 하는 CSS·스크립트를 줄이세요.', 2, 2);
  add('ttfb', '서버 응답 시간', lv(s.server, 0.8, 1.8), s.server.toFixed(2) + '초', '0.8초 이하', '서버나 호스팅이 느리면 캐시·CDN을 쓰세요.', 2, 3);
  add('weight', '페이지 무게', lv(s.totalKB, 1600, 3000), (s.totalKB / 1024).toFixed(2) + 'MB · 첫 화면 이미지 ' + s.imgKB + 'KB · 스크립트 ' + s.jsKB + 'KB · 요청 ' + s.count + '개' + (s.sampled ? '+' : ''), '첫 화면 1.6MB 이하', '첫 화면에서 받는 양입니다. 스크롤하면 불러오는 이미지 ' + (s.lazyKB / 1024).toFixed(1) + 'MB는 따로 셉니다.', 2, 1);
  add('bigimg', '무거운 이미지 (300KB 넘음)', s.big ? (s.big > 3 ? 'fail' : 'warn') : 'pass', s.big + '개 · 가장 큰 파일 ' + s.heavy.slice(0, 3).map(function (h) { return h.kb + 'KB'; }).join(', '), '0개 (사진은 WebP 200KB 이하)', '사진을 가로 1600px 이하 WebP로 줄이면 데이터가 크게 줄어듭니다. 블로그스팟은 주소의 s16000을 s1600으로 바꾸면 됩니다.', 2, 1);
  add('block', '렌더링 차단 리소스', lv(s.blocking, 2, 5), s.blocking + '개 (head 안 CSS·동기 스크립트)', '2개 이하', '스크립트에 defer를 붙이고, 꼭 필요한 CSS만 먼저 읽게 하세요.', 2, 2);
  add('gzip', '텍스트 압축', s.htmlGzip && !s.noGzip.length ? 'pass' : 'warn', (s.htmlGzip ? 'HTML 압축됨' : 'HTML 압축 안 됨') + (s.noGzip.length ? ' · 압축 안 된 파일 ' + s.noGzip.length + '개' : ''), 'gzip 또는 br', '서버에서 gzip/brotli 압축을 켜세요.', 1, 1);
  add('cache', '브라우저 캐시', s.noCache <= 3 ? 'pass' : 'warn', '캐시 기간이 짧은 파일 ' + s.noCache + '개', '정적 파일 캐시 1일 이상', '이미지·CSS·JS에 긴 캐시 기간(Cache-Control max-age)을 주세요.', 1, 2);
  if (psi && psi.crux) {
    var c = psi.crux, cats = [c.lcp, c.inp, c.cls].filter(Boolean).map(function (m) { return m.cat; });
    add('crux', '실사용자 체감 속도 (구글 CrUX)', cats.indexOf('SLOW') >= 0 ? 'fail' : cats.every(function (x) { return x === 'FAST'; }) ? 'pass' : 'warn', 'LCP ' + (c.lcp ? c.lcp.v.toFixed(1) + '초' : '-') + ' · INP ' + (c.inp ? Math.round(c.inp.v) + 'ms' : '-') + ' · CLS ' + (c.cls ? c.cls.v.toFixed(2) : '-'), 'LCP 2.5초 · INP 200ms · CLS 0.1 이하', '최근 28일 실제 크롬 방문자 기준입니다.', 3, 2);
  }
  return it;
}

function psi_(url, key) {
  var r = UrlFetchApp.fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?category=performance&strategy=mobile&url=' + encodeURIComponent(url) + '&key=' + encodeURIComponent(key), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var j = JSON.parse(r.getContentText()), lh = j.lighthouseResult, a = lh.audits;
  var le = (j.loadingExperience && j.loadingExperience.metrics) ? j.loadingExperience : j.originLoadingExperience, cm = le && le.metrics;
  var pick = function (k, div) { var m = cm && cm[k]; return m ? { v: m.percentile / (div || 1), cat: m.category } : null; };
  return { crux: cm ? { scope: le === j.loadingExperience ? 'page' : 'origin', lcp: pick('LARGEST_CONTENTFUL_PAINT_MS', 1000), inp: pick('INTERACTION_TO_NEXT_PAINT'), cls: pick('CUMULATIVE_LAYOUT_SHIFT_SCORE', 100) } : null,
    lab: { perf: Math.round(lh.categories.performance.score * 100), lcp: a['largest-contentful-paint'].numericValue / 1000 } };
}

// ── AI 검색 노출 진단 (?a=ai&url=&kind=업종&area=지역&name=업체명&q=질문줄바꿈) ──
// ChatGPT 모델에 웹 검색을 켜고 고객 질문을 물어, 답에 이 업체가 나오는지 · 대신 누가 나오는지 · 어느 사이트가 인용되는지 센다.
// 키: Apps Script [프로젝트 설정 → 스크립트 속성] OPENAI_API_KEY (모델을 바꿀 때 OPENAI_MODEL). 키가 없으면 질문만 만들어 ready:false.
// 비용 보호: 하루 실행 수 AI_DAILY_LIMIT(기본 20), 같은 입력은 6시간 캐시. 키와 API 오류 원문은 응답에 넣지 않는다(오류 원문에 키 일부가 섞여 온다).
// Gemini는 넣지 않는다: Google 검색 그라운딩 약관이 답변의 저장·분석·링크 수집을 금지한다 (ai.google.dev/gemini-api/terms, 2026-12-23 확인).
// 기본 모델은 developers.openai.com/api/docs/deprecations 에서 종료일을 확인하고 바꾼다 (gpt-5-mini는 2026-12-11 종료).
var AI_ENGINES = [{ id: 'chatgpt', name: 'ChatGPT', key: 'OPENAI_API_KEY', model: 'OPENAI_MODEL', def: 'gpt-6.1-terra' }];
// 여러 업체가 한 도메인을 같이 쓰는 곳: 도메인으로 내 업체를 알아볼 수 없다
var AI_SHARED = /(^|\.)(naver\.com|instagram\.com|facebook\.com|youtube\.com|kakao\.com|x\.com|threads\.(net|com)|tiktok\.com|litt\.ly|linktr\.ee|sites\.google\.com)$/;
// 앞 이름이 업체 이름인 제작 플랫폼 (업체.imweb.me)
var AI_PLATFORM = /\.(imweb\.me|blogspot\.com|tistory\.com|wixsite\.com|modoo\.at|vercel\.app|netlify\.app|github\.io|cafe24\.com|notion\.site|oopy\.io|pages\.dev|web\.app|framer\.(website|app|ai)|creatorlink\.net|wordpress\.com)$/;
var AI_NOTBRAND = /^(blogger|blogspot|네이버 ?블로그|naver|네이버|imweb|아임웹|wix|cafe24|카페24|tistory|티스토리|wordpress|home|홈|메인|main|index|untitled)$/i;

function aiCheck_(url, p) {
  var cut = function (s, n) { return String(s || '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); };
  var kind = cut(p.kind, 30), area = cut(p.area, 20), name = cut(p.name, 30);
  if (!url) return { ok: false, msg: '홈페이지 주소를 적어 주세요.' };
  if (!kind) return { ok: false, msg: '업종(예: 홈페이지 제작, 치과)을 적어 주세요.' };
  var qs = aiQuestions_(kind, area, String(p.q || '').split('\n').map(function (x) { return cut(x, 80); }));
  if (name.length >= 2 && qs.some(function (q) { return aiMatcher_([name])(q); })) return { ok: false, msg: '질문에서 업체 이름을 빼 주세요. 이름을 넣고 물으면 답에 당연히 나와 노출을 잴 수 없어요.' };
  var props = PropertiesService.getScriptProperties();
  var engines = AI_ENGINES.filter(function (e) { return props.getProperty(e.key); });
  var base = { ok: true, v: 2, url: url, kind: kind, area: area, questions: qs, engines: AI_ENGINES.map(function (e) { return { id: e.id, name: e.name, on: !!props.getProperty(e.key) }; }) };
  if (!engines.length) { base.ready = false; base.brand = name; return base; }
  var cache = CacheService.getScriptCache(), ck = 'ai2:' + md5_([url, kind, area, name, qs.join('|')].join('#')), hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  var html = '', host = aiHost_(url);
  try { var page = UrlFetchApp.fetch(url, req_(url)); if (page.getResponseCode() < 400) html = page.getContentText(); }
  catch (e) { return { ok: false, msg: '홈페이지를 열지 못했어요. 주소를 확인해 주세요.' }; }
  var brands = aiBrands_(html, host, name, qs);
  if (!brands.length) return { ok: false, msg: '홈페이지에서 업체 이름을 찾지 못했어요. 「업체 이름·질문 직접 정하기」에 이름을 적어 주세요.' };
  var today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'), lim = +props.getProperty('AI_DAILY_LIMIT') || 20;
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var day = (props.getProperty('AI_DAY') || '').split('|'), used = day[0] === today ? +day[1] || 0 : 0;
    if (used >= lim) return { ok: false, msg: '오늘 AI 노출 진단 한도(' + lim + '회)가 찼어요. 내일 다시 해 주세요.' };
    props.setProperty('AI_DAY', today + '|' + (used + 1));
  } finally { lock.releaseLock(); }
  var reqs = [], at = [];
  engines.forEach(function (e) { qs.forEach(function (q, qi) { reqs.push(aiReq_(e, q, props)); at.push({ e: e.id, qi: qi }); }); });
  var answers = UrlFetchApp.fetchAll(reqs).map(function (r, i) {
    var code = r.getResponseCode(), a;
    if (code >= 400) { console.error('AI ' + at[i].e + ' HTTP ' + code + ' ' + r.getContentText().slice(0, 300)); a = { err: code }; }
    else { try { a = aiParse_(JSON.parse(r.getContentText())); } catch (e) { a = { err: 'parse' }; } }
    a.engine = at[i].e; a.qi = at[i].qi; return a;
  });
  var res = aiScore_(answers, brands, host, qs, engines);
  if (!res.answered) return { ok: false, msg: 'AI가 답하지 않아 진단하지 못했어요. 잠시 뒤 다시 해 주세요.' }; // 0점으로 보이면 안 된다
  for (var k in base) if (!(k in res)) res[k] = base[k];
  res.ready = true; res.brand = brands[0]; res.names = brands; res.host = host; res.at = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
  if (res.answered === answers.length) cachePut_(cache, ck, JSON.stringify(res)); // 일부 실패한 결과는 굳히지 않는다
  return res;
}
function aiQuestions_(kind, area, custom) {
  var own = (custom || []).filter(function (q) { return q && q.length >= 4; }).slice(0, 5);
  if (own.length) return own;
  var a = (area ? area + ' ' : '') + kind;
  return [a + ' 추천해줘', a + ' 어디가 좋은지 비교해줘', a + ' 잘하는 곳 어디야?', '믿을 만한 곳으로 ' + a + ' 알려줘', a + ' 후기 좋은 곳 추천'];
}
function aiReq_(e, q, props) {
  return { url: 'https://api.openai.com/v1/responses', method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + props.getProperty(e.key) },
    payload: JSON.stringify({ model: props.getProperty(e.model) || e.def, reasoning: { effort: 'low' }, store: false, tool_choice: 'required',
      tools: [{ type: 'web_search', user_location: { type: 'approximate', country: 'KR', timezone: 'Asia/Seoul' } }], input: q }) };
}
function aiHost_(url) { return (String(url).toLowerCase().match(/^https?:\/\/([^\/?#:]+)/) || ['', ''])[1].replace(/^www\./, ''); }
// 업체 이름 후보: 입력한 이름 → 구조화 데이터 이름·별칭 → og:site_name → (없으면) 제목 조각 → 도메인. 질문에 이미 든 말(업종명)은 뺀다
function aiBrands_(html, host, name, qs) {
  var out = [], qn = qs.map(aiNorm_).join('|');
  var put = function (x, own) {
    x = String(x || '').replace(/&amp;/g, '&').replace(/&#39;|&quot;/g, '').replace(/\s+/g, ' ').trim();
    if (x.length < 2 || x.length > 30 || AI_NOTBRAND.test(x) || (!own && qn.indexOf(aiNorm_(x)) >= 0) || out.some(function (o) { return aiNorm_(o) === aiNorm_(x); })) return false;
    out.push(x); return true;
  };
  put(name, true);
  (html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).forEach(function (s) {
    try { walk_(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/gi, '')), function (o) {
      if (![].concat(o['@type'] || []).some(function (t) { return t === 'Organization' || LB_RE.test(t); })) return;
      [].concat(o.name || [], o.alternateName || []).forEach(function (x) { if (typeof x === 'string') put(x); });
    }); } catch (e) {}
  });
  var og = html.match(/<meta[^>]+property=["']og:site_name["'][^>]*>/i); if (og) put((og[0].match(/content="([^"]*)"/i) || og[0].match(/content='([^']*)'/i) || [])[1]);
  if (!out.length) ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').split(/\s*[|·:]\s*|\s[-–—]\s/).sort(function (a, b) { return a.length - b.length; }).some(function (x) { return put(x); });
  if (host && !AI_SHARED.test(host)) {
    var label = AI_PLATFORM.test(host) ? host.split('.')[0] : host.replace(/\.(co|or|go|ne|pe|re|ac)\.kr$|\.[a-z]+$/, '').split('.').pop();
    if (label.length >= 4) put(label);
  }
  return out.slice(0, 6);
}
function aiNorm_(s) { return String(s).toLowerCase().replace(/\s+/g, ''); }
// 이름이 글에 있는지. 띄어쓰기는 무시하고, 영문은 낱말 단위, 짧은 한글(3자 이하)은 앞에 다른 한글이 붙으면 다른 말로 본다
function aiMatcher_(brands) {
  var res = brands.map(function (b) {
    var n = aiNorm_(b), body = n.split('').map(function (c) { return c.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&'); }).join('\\s*');
    return new RegExp(/[가-힣]/.test(n) ? (n.length <= 3 ? '(^|[^가-힣])' : '') + body : '(^|[^a-z0-9])' + body + '(?![a-z0-9])', 'i');
  });
  return function (text) { text = String(text).replace(/\]\([^)]*\)/g, ']'); return res.some(function (r) { return r.test(text); }); };
}
// Responses API: output[].content[].output_text + url_citation
function aiParse_(j) {
  var text = '', src = [];
  (j.output || []).forEach(function (o) { (o.content || []).forEach(function (c) {
    if (c.type !== 'output_text') return;
    text += c.text || '';
    (c.annotations || []).forEach(function (a) { var d = /^https?:\/\//i.test(a.url || '') && aiHost_(a.url); if (d && !src.some(function (s) { return s.url === a.url; })) src.push({ d: d, url: a.url }); });
  }); });
  return text.trim() ? { text: text, src: src } : { err: 'empty' };
}
// 답변에서 업체 이름 뽑기: 번호 목록 → 표 첫 칸 → 소제목 → 글머리 순으로 처음 나오는 형식 하나만 쓴다 (번호 아래 설명 글머리를 이름으로 세지 않게)
var AI_GENERIC = /^(장점|단점|특징|가격|비용|요금|추천|요약|참고|팁|주의|결론|정리|선택|고려|체크|기타|위치|주소|연락처|전화|후기|평점|서비스|업체|구분|항목|예산|포트폴리오|견적|상담|기준|질문)/;
function aiNames_(text) {
  var num = [], tab = [], head = [], bul = [], lines = String(text).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').split('\n');
  var put = function (arr, t) {
    var b = t.match(/\*\*([^*]{2,40})\*\*/); t = (b ? b[1] : t).split(/\s[-–—:]\s|[:：]|\s?\(/)[0];
    t = t.replace(/[*#`_|]/g, '').replace(/^\d{1,2}[.)]\s*/, '').trim();
    if (t.length >= 2 && t.length <= 30 && !AI_GENERIC.test(t) && !/(다|요|까|세요|하기|방법|기준|이유|업체들?)[.?!]?$/.test(t) && arr.indexOf(t) < 0) arr.push(t);
  };
  lines.forEach(function (l, i) {
    var m;
    if ((m = l.match(/^(?:#{1,4}\s*)?(?:\*\*)?\d{1,2}[.)]\s+(.+)$/))) put(num, (/^(?:#{1,4}\s*)?\*\*/.test(l) ? '**' : '') + m[1]);
    else if (/^\s*\|/.test(l)) { if (!/^\s*\|[\s:|-]+$/.test(l) && !/^\s*\|[\s:|-]+$/.test(lines[i + 1] || '')) put(tab, l.split('|')[1] || ''); }
    else if ((m = l.match(/^#{2,4}\s+(.+)$/))) put(head, m[1]);
    else if ((m = l.match(/^[-*•]\s+(.+)$/))) put(bul, m[1]);
  });
  return [num, tab, head, bul].filter(function (a) { return a.length; }).concat([[]])[0].slice(0, 10);
}
function aiScore_(answers, brands, host, qs, engines) {
  var isUs = aiMatcher_(brands), ownDom = function (d) { return !!host && !AI_SHARED.test(host) && (d === host || d.slice(-host.length - 1) === '.' + host); };
  var comp = {}, cite = {}, own = 0, sum = 0, n = 0, sample = null, eng = {};
  var rows = qs.map(function (q) { return { q: q, cells: [] }; });
  engines.forEach(function (e) { eng[e.id] = { id: e.id, name: e.name, hit: 0, total: 0, top: {} }; });
  answers.forEach(function (a) {
    var cell = { engine: a.engine };
    rows[a.qi].cells.push(cell);
    if (a.err) { cell.err = true; return; }
    var names = aiNames_(a.text), doms = a.src.map(function (s) { return s.d; }).filter(function (d, i, arr) { return arr.indexOf(d) === i; });
    var cited = doms.some(ownDom), hit = isUs(a.text) || cited, rank = 0;
    names.forEach(function (x, i) { if (!rank && isUs(x)) rank = i + 1; });
    names.filter(function (x) { return !isUs(x); }).forEach(function (x) { comp[x] = (comp[x] || 0) + 1; eng[a.engine].top[x] = (eng[a.engine].top[x] || 0) + 1; });
    doms.filter(function (d) { return !ownDom(d); }).forEach(function (d) { cite[d] = (cite[d] || 0) + 1; });
    if (cited) own++;
    n++; eng[a.engine].total++; if (hit) eng[a.engine].hit++;
    sum += hit ? (rank ? Math.max(.4, 1 - (rank - 1) * .15) : .6) : 0; // 목록 1위 100점, 아래로 15점씩(최저 40), 이름·출처로만 나오면 60점
    cell.hit = hit; cell.rank = rank; cell.names = names.slice(0, 8); cell.src = a.src.slice(0, 4);
    if (!sample) { var t = a.text.slice(0, 1200), nl = t.lastIndexOf('\n'); sample = { engine: a.engine, q: qs[a.qi], text: a.text.length > 1200 && nl > 300 ? t.slice(0, nl) : t, more: a.text.length > 1200 }; }
  });
  var top = function (o, k) { return Object.keys(o).sort(function (x, y) { return o[y] - o[x]; }).slice(0, k).map(function (x) { return { name: x, n: o[x] }; }); };
  var score = n ? Math.round(sum / n * 100) : 0;
  return { score: score, grade: grade_(score), answered: n, asked: answers.length, rows: rows, competitors: top(comp, 10), cites: top(cite, 10), ownCites: own, sample: sample,
    perEngine: Object.keys(eng).map(function (k) { var e = eng[k]; return { id: e.id, name: e.name, hit: e.hit, total: e.total, leader: top(e.top, 1)[0] || null }; }) };
}

if (typeof module !== 'undefined') module.exports = { measure_: measure_, perfItems_: perfItems_, analyze: analyze, botBlocked_: botBlocked_, normUrl_: normUrl_, openUrl_: openUrl_, links_: links_, total_: total_, keywords_: keywords_, cachePut_: cachePut_, aiQuestions_: aiQuestions_, aiBrands_: aiBrands_, aiNames_: aiNames_, aiParse_: aiParse_, aiScore_: aiScore_ };
