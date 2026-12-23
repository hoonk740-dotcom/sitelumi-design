/* =================================================
   디씨젼랩 AI 추천 진단 서버 (Google Apps Script 웹앱)
   GET ?url=https://example.com  →  JSON { ok, url, grade, score, cats[], items[], tips[] }
   - 다른 사이트의 HTML·robots.txt·llms.txt·sitemap.xml 을 읽어 규칙으로 채점한다.
   - 속도(PageSpeed)는 브라우저가 Google PageSpeed API를 직접 부른다(이 서버는 HTML만).
   - 결과는 6시간 캐시. 진단한 주소는 저장하지 않는다.
   배포: 배포 → 새 배포 → 웹 앱 · 실행: 나 · 액세스: 모든 사용자
================================================= */

var UA = 'Mozilla/5.0 (compatible; DecisionLabAudit/1.0; +https://www.decisionlabx.com/p/diagnosis.html)';
var AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'anthropic-ai', 'Google-Extended', 'PerplexityBot', 'CCBot'];

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.ping) return out_({ ok: true, ping: 1 });
  if (p.a === 'speed') return out_(speed_(normUrl_(p.url || '')));
  var url = normUrl_(p.url || '');
  if (!url) return out_({ ok: false, msg: '주소를 http:// 또는 https:// 로 시작하게 적어 주세요.' });
  var cache = CacheService.getScriptCache(), key = 'a1:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url));
  var hit = cache.get(key);
  if (hit && !p.fresh) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  var res;
  try { res = audit_(url); } catch (err) { res = { ok: false, msg: '사이트를 읽지 못했어요: ' + String(err.message || err).slice(0, 120) }; }
  var s = JSON.stringify(res);
  if (res.ok && s.length < 90000) cache.put(key, s, 21600);
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}

/* 모바일 속도: Google PageSpeed API. 키는 프로젝트 설정 → 스크립트 속성 PSI_KEY 에만 둔다 (페이지에 노출 안 됨) */
function speed_(url) {
  if (!url) return { ok: false, msg: 'bad url' };
  var key = PropertiesService.getScriptProperties().getProperty('PSI_KEY');
  if (!key) return { ok: false, nokey: 1 };
  var cache = CacheService.getScriptCache(), ck = 's1:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url));
  var hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  var r = UrlFetchApp.fetch('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?category=performance&strategy=mobile&url=' + encodeURIComponent(url) + '&key=' + encodeURIComponent(key), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, code: r.getResponseCode() };
  var lh = JSON.parse(r.getContentText()).lighthouseResult, a = lh.audits;
  var res = { ok: true, perf: Math.round(lh.categories.performance.score * 100), lcp: a['largest-contentful-paint'].displayValue, cls: a['cumulative-layout-shift'].displayValue };
  cache.put(ck, JSON.stringify(res), 21600);
  return res;
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function normUrl_(u) {
  u = String(u).trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  var m = u.match(/^(https?):\/\/([^\/?#\s]+)([^\s]*)$/i);
  if (!m || u.length > 400) return '';
  var host = m[2].toLowerCase();
  if (!/\./.test(host) || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host)) return ''; // 내부망 주소는 받지 않는다
  return m[1].toLowerCase() + '://' + host + (m[3] || '/');
}

function audit_(url) {
  var origin = url.match(/^https?:\/\/[^\/]+/)[0];
  var reqs = [url, origin + '/robots.txt', origin + '/llms.txt', origin + '/sitemap.xml'].map(function (u) {
    return { url: u, muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': UA, 'Accept-Language': 'ko,en;q=0.8' } };
  });
  var t0 = Date.now(), rs = UrlFetchApp.fetchAll(reqs), ms = Date.now() - t0;
  var page = rs[0];
  if (page.getResponseCode() >= 400) return { ok: false, msg: '페이지가 ' + page.getResponseCode() + ' 응답을 돌려줬어요. 주소를 확인해 주세요.' };
  var txt = function (r) { var t = r.getResponseCode() < 400 ? r.getContentText() : ''; return /<html/i.test(t.slice(0, 400)) ? '' : t; }; // 없는 파일을 홈으로 돌려주는 사이트
  return analyze(page.getContentText(), {
    url: url, https: /^https:/.test(url), ms: ms, bytes: page.getBlob().getBytes().length,
    robots: txt(rs[1]), llms: txt(rs[2]), sitemap: /<(urlset|sitemapindex)/i.test(txt(rs[3]))
  });
}

/* ===== 채점 (GAS·노드 공용 순수 함수) ===== */
function analyze(html, env) {
  var strip = function (s) { return s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' '); };
  var body = strip(html);
  var text = body.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim();
  var ent = function (s) { return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); }).trim(); };
  var meta = function (k) {
    var m = html.match(new RegExp('<meta[^>]+(?:name|property)=["\']' + k + '["\'][^>]*>', 'gi')) || [];
    return m.map(function (t) { var c = t.match(/content=["']([^"']*)["']/i); return c ? ent(c[1]) : ''; });
  };
  var title = ent(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' '));
  var desc = meta('description');
  var heads = (body.match(/<h[1-6][\s>]/gi) || []).map(function (h) { return +h.charAt(2); });
  var h1 = heads.filter(function (l) { return l === 1; }).length;
  var skips = heads.filter(function (l, i) { return i && l > heads[i - 1] + 1; }).length;
  var canon = /<link[^>]+rel=["']canonical["']/i.test(html);
  var robotsMeta = meta('robots').join(',').toLowerCase();
  var lang = (html.match(/<html[^>]+lang=["']([^"']+)/i) || [])[1] || '';
  var viewport = meta('viewport').length > 0;
  var lds = [], ldBad = 0;
  (html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []).forEach(function (s) {
    try { walkLd_(JSON.parse(s.replace(/^<script[^>]*>|<\/script>$/gi, '')), lds); } catch (e) { ldBad++; }
  });
  var has = function (re) { return lds.some(function (t) { return re.test(t); }); };
  var imgs = body.match(/<img\b[^>]*>/gi) || [];
  var noAlt = imgs.filter(function (t) { return !/\salt=["'][^"']+["']/i.test(t); }).length;
  var qHeads = (body.match(/<(h[2-4]|summary|dt)[^>]*>[^<]{4,120}\?\s*<\/(h[2-4]|summary|dt)>/gi) || []).length;
  var phone = /(tel:|0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}|\+82)/.test(html);
  var addr = /(시|도)\s?\S{1,10}(구|군|시)\s?\S{1,12}(로|길|동)\s?\d/.test(text) || has(/PostalAddress|LocalBusiness/);
  var dateSig = /20\d\d[-.년\/]\s?\d{1,2}/.test(text) || /datePublished|dateModified/.test(html);
  var numbers = (text.match(/\d[\d,.]*\s?(%|원|명|개|건|년|분|초|만|억)/g) || []).length;
  var blocked = AI_BOTS.filter(function (b) { return botBlocked_(env.robots || '', b); });
  var ratio = Math.round(text.length / Math.max(1, html.length) * 100);
  var ogImg = meta('og:image')[0] || '';

  var items = [];
  var add = function (cat, id, name, ok, w, now, fix, pri) { items.push({ cat: cat, id: id, name: name, st: ok === true ? 'pass' : ok === 'warn' ? 'warn' : 'fail', w: w, now: now, fix: fix, pri: pri || '중' }); };
  var tl = title.length, dl = (desc[0] || '').length;
  add('SEO', 'title', '제목 태그(title)', !tl ? false : (tl >= 15 && tl <= 60 ? true : 'warn'), 8, tl ? tl + '자 · ' + title.slice(0, 60) : '없음', '검색 결과에 그대로 보이는 제목입니다. 업종·지역·상호를 넣어 15~60자로 쓰세요.', '상');
  add('SEO', 'desc', '검색 설명(description)', !dl ? false : (desc.length > 1 ? 'warn' : (dl >= 50 && dl <= 160 ? true : 'warn')), 7, dl ? dl + '자' + (desc.length > 1 ? ' · ' + desc.length + '번 중복' : '') : '없음', '한 페이지에 하나, 50~160자로 이 페이지가 답하는 질문과 행동 유도를 쓰세요.', '상');
  add('SEO', 'h1', '대표 제목(h1)', h1 === 1 ? true : (h1 ? 'warn' : false), 7, h1 + '개', '화면마다 h1은 하나. 대표 키워드가 들어간 첫 화면 제목을 h1로 쓰세요.', '상');
  add('SEO', 'heads', '제목 단계', skips ? 'warn' : true, 3, skips ? skips + '곳 건너뜀' : '순서대로', 'h1 다음 h3처럼 단계를 건너뛰지 말고 h2부터 차례로 쓰세요.', '하');
  add('SEO', 'canon', '대표 주소(canonical)', canon, 4, canon ? '있음' : '없음', '같은 내용이 여러 주소로 열려도 하나로 모이도록 canonical을 넣으세요.');
  add('SEO', 'index', '검색 허용', !/noindex/.test(robotsMeta), 6, /noindex/.test(robotsMeta) ? 'noindex 설정됨' : '허용', '홈에 noindex가 있으면 검색에 나오지 않습니다.', '상');
  add('SEO', 'sitemap', '사이트맵', env.sitemap ? true : 'warn', 3, env.sitemap ? '있음' : '못 찾음', '/sitemap.xml 을 만들고 네이버·구글 웹마스터 도구에 제출하세요.', '하');
  add('SEO', 'alt', '이미지 대체 글(alt)', imgs.length && noAlt ? (noAlt / imgs.length > .3 ? false : 'warn') : true, 3, imgs.length + '개 중 ' + noAlt + '개 없음', '사진마다 무엇이 보이는지 alt에 짧게 적으세요.', '하');
  add('SEO', 'og', '공유 미리보기(og)', ogImg && !/^data:/.test(ogImg) && meta('og:title').length ? true : 'warn', 3, ogImg ? '있음' : '없음', '카카오톡·네이버 공유용 og:title·og:image(1200×630)를 넣으세요.', '하');

  add('AEO', 'faq', '질문형 제목·FAQ', qHeads >= 3 ? true : (qHeads ? 'warn' : false), 8, qHeads + '개', '고객이 실제로 묻는 질문을 제목으로 쓰고 바로 아래에 두 문장 답을 두세요.', '상');
  add('AEO', 'faqld', 'FAQ 구조화 데이터', has(/FAQPage/) ? true : 'warn', 5, has(/FAQPage/) ? '있음' : '없음', '자주 묻는 질문을 FAQPage JSON-LD로도 표시하세요.');
  add('AEO', 'text', '읽을 수 있는 본문 양', text.length >= 1500 ? true : (text.length >= 600 ? 'warn' : false), 5, text.length.toLocaleString() + '자', '스크립트가 아니라 HTML에 글로 쓰인 설명이 1,500자 이상 있어야 답변에 인용됩니다.');
  add('AEO', 'lang', '언어 표시(lang)', lang ? true : 'warn', 2, lang || '없음', '<html lang="ko"> 를 넣으세요.', '하');

  add('GEO', 'org', '업체 정보 구조화 데이터', has(/Organization|LocalBusiness|Service|Store|Restaurant|Clinic|Dentist|Physician|Attorney|Person/), 8, lds.length ? lds.slice(0, 5).join(', ') : '없음', 'LocalBusiness(또는 업종 유형)와 Organization JSON-LD로 상호·주소·전화·영업시간을 알려 주세요.', '상');
  add('GEO', 'ldok', '구조화 데이터 문법', !ldBad, 3, ldBad ? ldBad + '개 깨짐' : '정상', '깨진 JSON-LD는 무시됩니다. 따옴표·쉼표를 확인하세요.');
  add('GEO', 'contact', '연락처·주소 공개', phone && addr ? true : (phone || addr ? 'warn' : false), 5, ((phone ? '전화 ' : '') + (addr ? '주소' : '')) || '없음', 'AI가 업체를 확인할 수 있게 전화·주소를 글로 적으세요.');
  add('GEO', 'facts', '인용할 수 있는 사실(숫자)', numbers >= 8 ? true : (numbers >= 3 ? 'warn' : false), 4, numbers + '개', '가격·경력·시간·수량처럼 그대로 인용할 수 있는 숫자 문장을 넣으세요.');
  add('GEO', 'fresh', '최신 날짜 신호', dateSig ? true : 'warn', 2, dateSig ? '있음' : '없음', '작성일·수정일이나 기준일을 표시하세요.', '하');
  add('GEO', 'aibots', 'AI 검색 로봇 허용', blocked.length ? (blocked.length > 3 ? false : 'warn') : true, 6, blocked.length ? blocked.join(', ') + ' 차단' : '허용', 'robots.txt에서 GPTBot·ClaudeBot·PerplexityBot 등을 막으면 AI 답변에 나오기 어렵습니다.', '상');
  add('GEO', 'llms', 'llms.txt', env.llms ? true : 'warn', 2, env.llms ? '있음' : '없음', '사이트 요약과 주요 주소를 적은 /llms.txt 를 두면 AI가 구조를 빨리 파악합니다. (효과는 아직 검증 중)', '하');

  add('기술', 'https', 'HTTPS 보안 연결', !!env.https, 5, env.https ? '사용' : '미사용', 'SSL 인증서를 적용하고 http는 https로 넘기세요.', '상');
  add('기술', 'viewport', '모바일 화면 설정', viewport, 4, viewport ? '있음' : '없음', '<meta name="viewport" content="width=device-width, initial-scale=1"> 을 넣으세요.', '상');
  add('기술', 'resp', '서버 응답·HTML 크기', env.ms < 1500 && env.bytes < 300000 ? true : 'warn', 3, (env.ms / 1000).toFixed(1) + '초 · ' + Math.round(env.bytes / 1024) + 'KB', 'HTML이 크거나 느리면 첫 화면이 늦습니다. 사진·스크립트를 줄이세요.');
  add('기술', 'render', 'HTML에 쓰인 글 비율', ratio >= 10 ? true : 'warn', 2, ratio + '%', '글이 스크립트로만 그려지면 일부 AI 로봇이 읽지 못합니다.', '하');

  var cats = ['SEO', 'AEO', 'GEO', '기술'].map(function (c) {
    var its = items.filter(function (i) { return i.cat === c; });
    var tot = its.reduce(function (s, i) { return s + i.w; }, 0), got = its.reduce(function (s, i) { return s + (i.st === 'pass' ? i.w : i.st === 'warn' ? i.w / 2 : 0); }, 0);
    return { cat: c, score: Math.round(got / tot * 100) };
  });
  var score = Math.round(cats.reduce(function (s, c) { return s + c.score; }, 0) / cats.length);
  var order = { '상': 0, '중': 1, '하': 2 };
  var tips = items.filter(function (i) { return i.st !== 'pass'; }).sort(function (a, b) { return (a.st === 'fail' ? 0 : 1) - (b.st === 'fail' ? 0 : 1) || order[a.pri] - order[b.pri] || b.w - a.w; });
  return { ok: true, url: env.url, at: new Date().toISOString(), grade: grade_(score), score: score, cats: cats, items: items, tips: tips.map(function (i) { return i.id; }), title: title };
}

function walkLd_(j, out) {
  if (!j) return;
  if (Array.isArray(j)) { j.forEach(function (x) { walkLd_(x, out); }); return; }
  if (typeof j !== 'object') return;
  if (j['@type']) [].concat(j['@type']).forEach(function (t) { if (out.indexOf(String(t)) < 0) out.push(String(t)); });
  if (j['@graph']) walkLd_(j['@graph'], out);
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

function grade_(s) { return s >= 95 ? 'A+' : s >= 88 ? 'A' : s >= 80 ? 'B+' : s >= 72 ? 'B' : s >= 64 ? 'C+' : s >= 55 ? 'C' : s >= 45 ? 'D' : 'F'; }

if (typeof module !== 'undefined') module.exports = { analyze: analyze, botBlocked_: botBlocked_, normUrl_: normUrl_ };
