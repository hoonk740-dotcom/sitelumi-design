#!/usr/bin/env node
'use strict';
/**
 * 미픽 v2 · 독립형 고객 설치 패키지 만들기
 *
 *   node tools/customer-setup.js <설정.json> <출력폴더>
 *
 * 설정.json 예:
 * {
 *   "id": "leejeongwha",                         // 영문 소문자 (명함 ID)
 *   "name": "이정화 심리상담연구소",               // 홈 화면 앱 이름 기본값
 *   "short": "이정화상담",                        // 홈 화면 짧은 이름 (12자 이하)
 *   "account": "고객@gmail.com",                  // GAS·Firebase·Blogspot 소유 계정 (고객 본인)
 *   "blogUrl": "https://고객블로그.blogspot.com/",
 *   "firebase": { "projectId": "고객-firebase-프로젝트", "webKey": "AIza..." },
 *   "source": "rtdb-export.json",                 // v1 Firebase 내보내기({card:{...}}). 없으면 null → 빈 명함
 *   "industry": "service",
 *   "telFromMobile": true,                        // [전화] 버튼을 휴대폰 번호로
 *   "ogImage": "https://blogger.googleusercontent.com/...",  // 카톡 미리보기 기본 사진 (선택)
 *   "surveys": "surveys.json",                    // 상담 질문지 양식(선택) — 있으면 survey_* 파일 생성
 *   "intake": "intake.txt"                        // 디씨젼랩 접수 블록(관리자 모드 「세팅 요청 복사」) — 있으면 명함 내용·사진에 반영
 * }
 * intake 가 있으면 name·short·account·blogUrl 은 비워도 접수 블록 값으로 채움.
 *
 * 결과: <출력폴더>/gas/ (Code.gs, appsscript.json, HTML 6개), theme/<id>-shell-theme.xml, card.v2.json
 * Code.gs 의 WEBAPP_URL 은 비워 둠 → 웹 앱 배포 후 채움.
 * 테마의 corePage·qrPage·dataPage 는 「여기에_…」 → STEP5_gadgetConfig 결과로 교체.
 */
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..');
var MP = require(path.join(ROOT, 'src/schema.js'));
var C = require(path.join(ROOT, 'src/convert-v1.js'));

var cfgPath = process.argv[2], out = process.argv[3];
if (!cfgPath || !out) { console.error('사용법: node tools/customer-setup.js <설정.json> <출력폴더>'); process.exit(1); }
var cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
var base = path.dirname(path.resolve(cfgPath));
var IC = require(path.join(ROOT, 'tools/intake-card.js'));
var intakeText = cfg.intake ? fs.readFileSync(path.resolve(base, cfg.intake), 'utf8') : '';
if (intakeText) {
  var I0 = IC.parse(intakeText);
  cfg.name = cfg.name || I0['명함 이름'] || '';
  cfg.short = cfg.short || I0['홈 화면 이름'] || '';
  cfg.account = cfg.account || I0['고객 구글 계정'] || I0.first || '';
  cfg.blogUrl = cfg.blogUrl || I0['고객 블로그'] || '';
  if (cfg.telFromMobile == null) cfg.telFromMobile = !/대표/.test(I0['[전화] 버튼'] || '');
}
['id', 'blogUrl', 'account', 'firebase'].forEach(function (k) { if (!cfg[k]) { console.error('설정에 ' + k + ' 가 없습니다'); process.exit(1); } });
if (!/^[a-z0-9-]{2,40}$/.test(cfg.id)) { console.error('id 는 영문 소문자·숫자·- 만'); process.exit(1); }
var blog = cfg.blogUrl.replace(/\/?$/, '/');

/* 1) 명함 데이터 */
var card, report = null;
if (cfg.source) {
  var src = JSON.parse(fs.readFileSync(path.resolve(base, cfg.source), 'utf8'));
  var r = C.convertCard(src.card || src, { id: cfg.id, plan: 'indie', industry: cfg.industry || 'service', index: true, now: new Date().toISOString() });
  card = r.card; report = r.report;
} else {
  card = MP.normalize({ v: 2, id: cfg.id, plan: 'indie', profile: { name: cfg.name || '' } });
}
/* 접수 블록 반영 (v1 이전이면 적힌 칸만 덮어씀) */
var applied = null;
if (intakeText) { var ir = IC.apply(intakeText, cfg.source ? card : null, { id: cfg.id }); card = ir.card; applied = ir.applied; }
/* 고객 공통 보정 */
var mob = ((card.contact || []).filter(function (x) { return x.key === 'mobile'; })[0] || {}).value || '';
var digits = function (s) { return String(s || '').replace(/\D/g, ''); };
(card.contact || []).forEach(function (x) { if (x.key === 'tel' && mob && digits(x.value) === digits(mob)) { x.show = false; x.vcard = false; } });
if (cfg.telFromMobile && mob) (card.actions || []).forEach(function (a) { if (a.type === 'tel') a.value = digits(mob); });
if (card.profile && card.profile.title && card.profile.org && card.profile.org.indexOf(card.profile.title) > -1 && card.profile.org.slice(-card.profile.title.length) === card.profile.title)
  card.profile.org = card.profile.org.slice(0, -card.profile.title.length).trim();
card.share = card.share || {};
if (cfg.name) card.share.appName = cfg.name;
if (cfg.short) card.share.appShort = cfg.short;
card = MP.normalize(card);

/* 2) GAS 파일 */
var G = path.join(out, 'gas'), T = path.join(out, 'theme');
fs.mkdirSync(G, { recursive: true }); fs.mkdirSync(T, { recursive: true });
var D = path.join(ROOT, 'deploy/1-gas');
['core_js', 'core_css', 'editor_js', 'editor_css', 'qrcode_js'].forEach(function (f) {
  fs.copyFileSync(path.join(D, f + '.html'), path.join(G, f + '.html'));
});
fs.copyFileSync(path.join(D, 'appsscript.json'), path.join(G, 'appsscript.json'));
var b64 = Buffer.from(JSON.stringify(card, null, 2), 'utf8').toString('base64');
fs.writeFileSync(path.join(G, 'card_json.html'), 'MPB64:' + b64.match(/.{1,100}/g).join('\n') + '\n');
/* 상담 질문지(선택): cfg.surveys = 양식 정의 JSON 파일 → survey_js·survey_css·survey_defs */
if (cfg.surveys) {
  var mpb = function (txt) { return 'MPB64:' + Buffer.from(txt, 'utf8').toString('base64').match(/.{1,100}/g).join('\n') + '\n'; };
  var defsTxt = fs.readFileSync(path.resolve(base, cfg.surveys), 'utf8'); JSON.parse(defsTxt);
  fs.writeFileSync(path.join(G, 'survey_js.html'), mpb(fs.readFileSync(path.join(ROOT, 'deploy/raw/survey_js.txt'), 'utf8')));
  fs.writeFileSync(path.join(G, 'survey_css.html'), mpb(fs.readFileSync(path.join(ROOT, 'deploy/raw/survey_css.txt'), 'utf8')));
  fs.writeFileSync(path.join(G, 'survey_defs.html'), mpb(defsTxt));
}
var code = fs.readFileSync(path.join(D, 'Code.gs'), 'utf8');
code = code.replace(/BLOG_URL: '[^']*',[^\n]*/, "BLOG_URL: '" + blog + "',     // 고객 " + (cfg.name || cfg.id) + " (독립형, 소유 계정 " + cfg.account + ")")
  .replace(/FIREBASE_SERVER_KEY: '[^']*'/, "FIREBASE_SERVER_KEY: '" + cfg.firebase.webKey + "'")
  .replace(/FIREBASE_PROJECT_ID: '[^']*'/, "FIREBASE_PROJECT_ID: '" + cfg.firebase.projectId + "'")
  .replace(/WEBAPP_URL: '[^']*'/, "WEBAPP_URL: ''");
if (code.indexOf(blog) < 0 || code.indexOf(cfg.firebase.projectId) < 0) { console.error('Code.gs 설정 교체 실패'); process.exit(1); }
fs.writeFileSync(path.join(G, 'Code.gs'), code);

/* 3) 테마 */
var th = fs.readFileSync(path.join(ROOT, 'deploy/2-theme/shell-theme.xml'), 'utf8');
var origin = blog.replace(/\/$/, '');
th = th.replace(/<link href='https:\/\/[^']+' rel='preconnect'\/>/, "<link href='" + origin + "' rel='preconnect'/>")
  .replace(/"coreBlog": "[^"]*"/, '"coreBlog": "' + origin + '"')
  .replace(/"fbKey": "[^"]*"/, '"fbKey": "' + cfg.firebase.webKey + '"');
['corePage', 'qrPage', 'dataPage'].forEach(function (k) { th = th.replace(new RegExp('"' + k + '": "[^"]*"'), '"' + k + '": "여기에_' + k + '"'); });
if (cfg.ogImage) th = th.replace(/(<b:with value='&quot;)(https:\/\/blogger\.googleusercontent\.com[^&]*)(&quot;' var='mpDefaultImg'>)/, '$1' + cfg.ogImage + '$3');
fs.writeFileSync(path.join(T, cfg.id + '-shell-theme.xml'), th);

fs.writeFileSync(path.join(out, 'card.v2.json'), JSON.stringify(card, null, 2));
console.log(JSON.stringify({ ok: true, out: out, blocks: card.blocks.map(function (b) { return b.type + ':' + b.title; }), media: Object.keys(card.media || {}).length, review: report && report.review, intake: applied }, null, 1));
