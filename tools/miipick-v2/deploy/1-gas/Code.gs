/**
 * 미픽 v2 · 배포·이전 GAS (Phase 2)
 * ------------------------------------------------------------
 * GAS 편집기에서 위에서부터 차례로 실행합니다. 각 단계 결과는 '실행 로그'에 나옵니다.
 *   STEP1_check        점검: 블로그 연결 · Firebase 키 · 정적 페이지 저장/읽기 자동 검사
 *   STEP2_deployCore   코어 배포: core_js + core_css + qrcode_js → 정적 페이지 mp-core, mp-qr
 *   STEP3_migrateCard  명함 이전: card_json + 기존 사진(Firebase) → 사진 페이지 + 데이터 페이지 mp-data
 *   STEP4_verify       최종 확인: 방문자 경로(공개 피드)로 모든 페이지를 읽어 원본과 비교
 *   STEP5_gadgetConfig 가젯 설정: 레이아웃 HTML 가젯에 붙여넣을 설정값 출력
 *   STEP6_inviteCode   명함 주인 초대 코드 만들기 → 고객이 직접 휴대폰 번호·비밀번호를 정해 주인으로 등록
 *
 * 웹 앱(배포 › 배포 관리 › 새 버전): 연락처 파일(GET ?a=vcf), 편집 저장(POST save)
 *
 * 같은 단계를 다시 실행하면 새로 만들지 않고 기존 페이지를 고칩니다(페이지 ID는 스크립트 속성에 기억).
 * 함께 필요한 HTML 파일: core_js, core_css, qrcode_js, card_json, editor_js, editor_css
 */

var CONFIG = {
  BLOG_URL: 'https://miipick-lab.blogspot.com/',     // 운영 전환 때 https://miipick.blogspot.com/ 으로
  STORE: 'pages',                                     // 'pages'(정적 페이지) | 'posts'(글) — STEP1 결과에 따라
  FIREBASE_SERVER_KEY: '여기에_FIREBASE_웹키',
  FIREBASE_PROJECT_ID: '여기에_FIREBASE_프로젝트ID',
  PAGE_LIMIT: 900000,                                 // 페이지 1개당 최대 글자 수 (측정 한계 2,000,000의 절반 이하)
  BLOG_ID: '',                                        // 비워두면 BLOG_URL로 자동 확인
  WEBAPP_URL: ''  // 이 GAS의 웹 앱 주소 (연락처 저장용)
};

var PROPS = PropertiesService.getScriptProperties();
var MB = '~~MPB~~', ME = '~~MPE~~';

/* ═════════════ 실행 단계 ═════════════ */

function STEP1_check() {
  var blog = api_('get', '', null, { fields: 'id,name,url' });
  log_('✅ 블로그 연결: ' + blog.name + ' (' + blog.url + ', ID ' + blog.id + ')');

  var fb = firebaseKeyCheck_();
  log_((fb.ok ? '✅' : '❌') + ' Firebase 키: ' + fb.msg);

  /* 저장 방식 자동 검사: 작은 글자 + 300KB 글자를 저장 → 관리자 보기 + 공개 피드로 읽어 비교 */
  var kind = store_();
  var results = [];
  [['small', 'test:' + Utilities.base64Encode('미픽 저장 테스트 "따옴표" <꺾쇠> & 🙂', Utilities.Charset.UTF_8)],
   ['300k', 'test:' + randomB64_(300000)]].forEach(function (t) {
    var title = 'mp-selftest-' + t[0];
    var id = upsert_(title, 'selftest', t[1], PROPS.getProperty('SELFTEST_' + t[0]));
    PROPS.setProperty('SELFTEST_' + t[0], id);
    var admin = extract_(api_('get', '/' + kind + '/' + id, null, { view: 'ADMIN', fields: 'content' }).content);
    var pub = readPublic_(id, 6);
    var ok = admin === t[1] && pub === t[1];
    results.push(ok);
    log_((ok ? '✅' : '❌') + ' ' + (kind === 'pages' ? '정적 페이지' : '글') + ' 저장·읽기 (' + t[0] + '): ' +
      (ok ? '원본과 일치' : '불일치 — 관리자 보기 ' + (admin === t[1]) + ' / 공개 피드 ' + (pub === t[1])));
  });
  if (results.every(Boolean)) {
    log_('🎉 STEP1 통과. ' + (kind === 'pages' ? '정적 페이지' : '글') + ' 저장 방식을 그대로 쓰면 됩니다. → STEP2_deployCore 실행');
  } else if (kind === 'pages') {
    log_('⚠️ 정적 페이지 저장이 확인되지 않았습니다. 맨 위 CONFIG.STORE 를 \'posts\' 로 바꾸고 STEP1 을 다시 실행하세요.');
  }
}

function STEP2_deployCore() {
  var js = file_('core_js'), css = file_('core_css'), qr = file_('qrcode_js');
  var ver = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMddHHmmss');

  /* 편집기: 방문자는 받지 않고, [내 명함 고치기]를 누른 사람만 받음 */
  var edPayload = 'editor:' + ver + ':' + Utilities.base64Encode(JSON.stringify({ v: ver, js: file_('editor_js'), css: file_('editor_css') }), Utilities.Charset.UTF_8);
  var edId = upsert_('mp-editor', 'editor', edPayload, PROPS.getProperty('PAGE_EDITOR'));
  PROPS.setProperty('PAGE_EDITOR', edId);

  /* 상담 질문지(선택): survey_js·survey_css·survey_defs 파일이 있는 명함만. 질문지를 연 사람만 받음 */
  var svId = '', svPayload = '';
  if (hasFile_('survey_js')) {
    svPayload = 'survey:' + ver + ':' + Utilities.base64Encode(JSON.stringify({ v: ver, js: file_('survey_js'), css: file_('survey_css'), defs: JSON.parse(file_('survey_defs')) }), Utilities.Charset.UTF_8);
    svId = upsert_('mp-survey', 'survey', svPayload, PROPS.getProperty('PAGE_SURVEY'));
    PROPS.setProperty('PAGE_SURVEY', svId);
  }

  var app = webAppUrl_();
  if (!app) log_('⚠️ 웹 앱 주소가 없습니다 → 연락처 저장·편집 저장이 동작하지 않음 (CONFIG.WEBAPP_URL 확인)');
  js += '\n;window.MP&&(window.MP.VCF_URL=window.MP.API=' + JSON.stringify(app) +
    ',window.MP.EDITOR=' + JSON.stringify({ blog: CONFIG.BLOG_URL.replace(/\/$/, ''), store: store_(), page: edId }) +
    (svId ? ',window.MP.SURVEY=' + JSON.stringify({ blog: CONFIG.BLOG_URL.replace(/\/$/, ''), store: store_(), page: svId, forms: surveyForms_() }) : '') + ');';
  var corePayload = buildCorePayload_(js, css, ver);
  var qrPayload = 'qr:' + ver + ':' + Utilities.base64Encode(qr, Utilities.Charset.UTF_8);

  var coreId = upsert_('mp-core', 'core', corePayload, PROPS.getProperty('PAGE_CORE'));
  PROPS.setProperty('PAGE_CORE', coreId);
  var qrId = upsert_('mp-qr', 'qr', qrPayload, PROPS.getProperty('PAGE_QR'));
  PROPS.setProperty('PAGE_QR', qrId);
  PROPS.setProperty('CORE_VER', ver);

  var ok1 = readPublic_(coreId, 6) === corePayload, ok2 = readPublic_(qrId, 6) === qrPayload, ok3 = readPublic_(edId, 6) === edPayload;
  log_((ok3 ? '✅' : '❌') + ' 편집기 배포: ' + Math.round(edPayload.length / 1024) + 'KB · 페이지 ID ' + edId);
  log_((ok1 ? '✅' : '❌') + ' 코어 코드 배포: 버전 ' + ver + ' · ' + Math.round(corePayload.length / 1024) + 'KB · 페이지 ID ' + coreId);
  log_((ok2 ? '✅' : '❌') + ' QR 코드 배포: 페이지 ID ' + qrId);
  var ok4 = !svId || readPublic_(svId, 6) === svPayload;
  if (svId) log_((ok4 ? '✅' : '❌') + ' 상담 질문지 배포: 페이지 ID ' + svId);
  ok3 = ok3 && ok4;
  if (ok1 && ok2 && ok3) log_('🎉 STEP2 통과 (처음이면 → STEP3_migrateCard, 이미 했으면 끝)');
}

function STEP3_migrateCard() {
  var card = JSON.parse(file_('card_json'));
  var media = card.media || {};
  var ids = Object.keys(media);
  log_('사진 ' + ids.length + '장 이전 시작 (기존 Firebase 주소에서 받아 Blogspot 페이지로)');

  /* 1) 사진 받기 */
  var tokens = [], failed = [];
  ids.forEach(function (id) {
    var m = media[id];
    [['f', m.src], ['t', m.srcThumb]].forEach(function (v) {
      if (!v[1]) return;
      try {
        if (/^parts:/.test(v[1])) v = [v[0], v[1].slice(6).split('|').map(function (u) { return UrlFetchApp.fetch(u).getContentText().trim(); }).join('')];   // 나눠 보낸 사진 글자 이어 붙이기
        var dd = String(v[1]).match(/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+\/=]+)$/);   // 미리 줄여 넣은 사진 (글자로 된 data 주소)
        if (dd) { tokens.push({ id: id, v: v[0], fmt: dd[1] === 'webp' ? 'w' : dd[1] === 'png' ? 'p' : 'j', b64: dd[2] }); return; }
        var res = UrlFetchApp.fetch(v[1], { muteHttpExceptions: true, followRedirects: true });
        if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
        var blob = res.getBlob(), type = String(blob.getContentType() || '');
        if (/^text\//.test(type)) {   // 디씨젼랩 접수 사진 주소: 글자로 된 data:image/…;base64 (사진은 블로그에만 두고 드라이브는 쓰지 않음)
          var dm = res.getContentText().trim().match(/^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+\/=]+)$/);
          if (!dm) throw new Error('사진 아님 (' + res.getContentText().slice(0, 20) + ')');
          tokens.push({ id: id, v: v[0], fmt: dm[1] === 'webp' ? 'w' : dm[1] === 'png' ? 'p' : 'j', b64: dm[2] });
          return;
        }
        var fmt = /webp/.test(type) ? 'w' : /png/.test(type) ? 'p' : 'j';
        tokens.push({ id: id, v: v[0], fmt: fmt, b64: Utilities.base64Encode(blob.getBytes()) });
      } catch (e) {
        failed.push(id + '.' + v[0] + ' (' + e.message + ')');
      }
    });
  });
  if (failed.length) log_('⚠️ 받지 못한 사진 ' + failed.length + '개 — 원래 주소를 계속 사용: ' + failed.join(', '));

  /* 2) 1MB 이하 묶음으로 나눠 사진 페이지 저장 (같은 사진의 큰/작은 사진은 같은 페이지에) */
  var packs = packMedia_(tokens, CONFIG.PAGE_LIMIT);
  var pageIds = JSON.parse(PROPS.getProperty('PAGE_PHOTOS') || '[]');
  packs.forEach(function (pack, i) {
    var id = upsert_('mp-photo-' + (i + 1), 'media', pack.payload, pageIds[i]);
    pageIds[i] = id;
    pack.ids.forEach(function (mid) {
      media[mid].post = id;
      media[mid].fmt = { w: 'webp', p: 'png', j: 'jpeg' }[pack.fmt[mid]] || 'webp';
      media[mid].hash = hash_(pack.payload).slice(0, 12);
      if (pack.hasThumb[mid]) media[mid].thumb = true; else media[mid].thumb = false;
      delete media[mid].src; delete media[mid].srcThumb;
    });
    log_('✅ 사진 페이지 ' + (i + 1) + ': ' + pack.ids.length + '장 · ' + Math.round(pack.payload.length / 1024) + 'KB · 페이지 ID ' + id);
  });
  /* 남는 예전 사진 페이지는 비워 둠 (삭제하지 않음 — 되돌리기용) */
  PROPS.setProperty('PAGE_PHOTOS', JSON.stringify(pageIds.slice(0, Math.max(packs.length, pageIds.length))));

  /* 3) 데이터 페이지 저장 */
  card.rev = (card.rev || 0) + 1;
  card.updatedAt = new Date().toISOString();
  var dataPayload = 'data:' + card.rev + ':' + Utilities.base64Encode(JSON.stringify(card), Utilities.Charset.UTF_8);
  var dataId = upsert_('mp-data', 'data', dataPayload, PROPS.getProperty('PAGE_DATA'));
  PROPS.setProperty('PAGE_DATA', dataId);
  var ok = readPublic_(dataId, 6) === dataPayload;
  log_((ok ? '✅' : '❌') + ' 명함 데이터 페이지: ' + Math.round(dataPayload.length / 1024) + 'KB · 페이지 ID ' + dataId);
  if (ok) log_('🎉 STEP3 통과 → 테마 교체와 가젯 붙여넣기 후 STEP4_verify 실행. 가젯 설정값은 "STEP5_gadgetConfig" 실행');
}

function STEP4_verify() {
  var all = [['코어', PROPS.getProperty('PAGE_CORE')], ['QR', PROPS.getProperty('PAGE_QR')], ['편집기', PROPS.getProperty('PAGE_EDITOR')], ['데이터', PROPS.getProperty('PAGE_DATA')]];
  photoPages_(PROPS.getProperty('PAGE_DATA') || '').forEach(function (id, i) { all.push(['사진' + (i + 1), id]); });
  var bad = 0;
  all.forEach(function (p) {
    if (!p[1]) { log_('❌ ' + p[0] + ': 아직 만들어지지 않음'); bad++; return; }
    var admin = extract_(api_('get', '/' + store_() + '/' + p[1], null, { view: 'ADMIN', fields: 'content' }).content);
    var pub = readPublic_(p[1], 3);
    var ok = !!admin && admin === pub;
    if (!ok) bad++;
    log_((ok ? '✅' : '❌') + ' ' + p[0] + ' 페이지 (' + p[1] + '): ' + (ok ? '방문자 경로로 원본과 일치' : '불일치'));
  });
  var home = UrlFetchApp.fetch(CONFIG.BLOG_URL, { muteHttpExceptions: true }).getContentText();
  var hasLoader = home.indexOf('MP_CONFIG') >= 0, hasRoot = home.indexOf('mp-root') >= 0;
  log_((hasLoader && hasRoot ? '✅' : '❌') + ' 블로그 첫 화면에 로더 가젯 ' + (hasLoader && hasRoot ? '있음' : '없음 (가젯 붙여넣기 확인)'));
  log_(bad === 0 && hasLoader ? '🎉 모두 통과. 휴대폰으로 ' + CONFIG.BLOG_URL + ' 를 열어보세요.' : '⚠️ 위 ❌ 항목을 확인하세요.');
}

function STEP5_gadgetConfig() {
  var cfg = {
    coreBlog: CONFIG.BLOG_URL.replace(/\/$/, ''),
    store: store_(),
    corePage: PROPS.getProperty('PAGE_CORE') || '',
    qrPage: PROPS.getProperty('PAGE_QR') || '',
    dataPage: PROPS.getProperty('PAGE_DATA') || '',
    fbKey: CONFIG.FIREBASE_SERVER_KEY
  };
  log_('아래 내용을 가젯 코드 맨 위 MP_CONFIG 자리에 그대로 붙여넣으세요:\n\nwindow.MP_CONFIG = ' + JSON.stringify(cfg, null, 2) + ';');
}

/** 테스트용 페이지(mp-selftest-*)를 비우기 — 필요할 때만 실행 */
function cleanup_selftest() {
  ['small', '300k'].forEach(function (k) {
    var id = PROPS.getProperty('SELFTEST_' + k);
    if (!id) return;
    try { api_('delete', '/' + store_() + '/' + id); log_('삭제: mp-selftest-' + k); } catch (e) { log_('삭제 실패: ' + e.message); }
    PROPS.deleteProperty('SELFTEST_' + k);
  });
}

/* ─── 명함 주인 초대 코드: 실행하면 6자리 코드가 나옴 → 고객에게 전달
 *     고객이 [내 명함 고치기] › [처음이에요] 에서 코드 + 자기 휴대폰 번호 + 원하는 비밀번호를 넣으면 주인으로 등록
 *     비밀번호를 잊은 고객도 새 코드로 같은 방법으로 다시 설정 (관리자는 고객 비밀번호를 알 필요 없음)
 *     코드: 7일 동안 유효 · 한 번 쓰면 사라짐 · 5번 틀리면 사용 불가 ─── */
function STEP6_inviteCode() {
  var page = PROPS.getProperty('PAGE_DATA');
  if (!page) { log_('❌ 명함 데이터 페이지가 없습니다. STEP3 먼저 실행'); return; }
  var code = makeInvite_(page);
  log_('✅ 초대 코드: ' + code + '   (7일 동안 유효, 한 번만 사용)');
  log_('고객 안내: 명함 맨 아래 [내 명함 고치기] › [처음이에요] › 초대 코드 ' + code + ' + 내 휴대폰 번호 + 원하는 비밀번호(4자리 이상)');
}
function makeInvite_(page) {
  var code = String(100000 + Math.floor(Math.random() * 900000));
  PROPS.setProperty('CLAIM_' + page, JSON.stringify({ code: code, exp: Date.now() + 7 * 864e5, tries: 0 }));
  return code;
}

/* ═════════════ 편집 저장 API (웹 앱 POST) ═════════════
 * 요청(JSON 본문, Content-Type text/plain):
 *   { a:'whoami', idToken, page }                       → { ok, owner }
 *   { a:'save', idToken, page, baseRev, card, uploads } → { ok, rev, card }
 *   { a:'claim', page, code, phone, pin }               → { ok }  초대 코드로 주인 등록·비밀번호 설정
 *   { a:'account', idToken, page, phone, pin, mail }    → { ok }  주인이 아이디(휴대폰)·비밀번호·비밀번호 찾기 이메일 바꾸기
 *   { a:'resetReq', page, phone }                       → { ok, to }  비밀번호 재설정 링크를 이메일로 (30분)
 *   { a:'resetDo', token, pin }                         → { ok, phone }  링크로 새 비밀번호 정하기
 *   { a:'acctInfo', idToken, page }                     → { ok, mail }  비밀번호 찾기 이메일(가린 값)
 *   uploads: { 사진id: { f: base64, t: base64(작은 사진), fmt: 'w'|'j'|'p', w, h } }
 */
var PHOTO_FMT = { w: 'webp', j: 'jpeg', p: 'png' };

function doPost(e) {
  var out;
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.a === 'whoami') out = whoami_(req);
    else if (req.a === 'save') out = save_(req);
    else if (req.a === 'claim') out = claim_(req);
    else if (req.a === 'account') out = account_(req);
    else if (req.a === 'acctInfo') out = acctInfo_(req);
    else if (req.a === 'resetReq') out = resetReq_(req);
    else if (req.a === 'resetDo') out = resetDo_(req);
    else if (req.a === 'survey') out = surveySave_(req);
    else if (req.a === 'surveyList') out = surveyList_(req);
    else if (req.a === 'surveyDel') out = surveyDel_(req);
    else out = { ok: false, code: 'BAD_ACTION' };
  } catch (err) {
    out = { ok: false, code: err.code || 'ERROR', msg: err.code ? err.message : '저장 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.' };
    if (!err.code) console.error(err && err.stack || err);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, msg) { var e = new Error(msg); e.code = code; throw e; }

/** 초대 코드로 주인 등록: 계정이 없으면 만들고, 있으면 비밀번호를 새로 정함 (관리자 권한) */
function claim_(req) {
  var page = String(req.page || ''), phone = String(req.phone || '').replace(/\D/g, ''), pin = String(req.pin || ''), code = String(req.code || '');
  if (!/^\d{5,25}$/.test(page)) fail_('BAD_PAGE', '명함 주소가 올바르지 않아요.');
  if (!/^01\d{8,9}$/.test(phone)) fail_('BAD_PHONE', '휴대폰 번호를 확인해 주세요.');
  if (pin.length < 4 || pin.length > 20) fail_('BAD_PIN', '비밀번호는 4~20자로 정해 주세요.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('BUSY', '잠시 후 다시 해 주세요.');
  try {
    var c = safeJson_(PROPS.getProperty('CLAIM_' + page) || 'null');
    if (!c || Date.now() > c.exp || c.tries >= 5) fail_('NO_CODE', '초대 코드가 없거나 기간이 지났어요. 명함을 만들어 준 곳에 새 코드를 요청해 주세요.');
    if (code !== c.code) {
      c.tries++; PROPS.setProperty('CLAIM_' + page, JSON.stringify(c));
      fail_('BAD_CODE', '초대 코드가 맞지 않아요. (' + (5 - c.tries) + '번 남음)');
    }
    var uid = upsertAccount_(phone, pin);
    PROPS.setProperty('OWNER_' + page, uid);
    PROPS.deleteProperty('CLAIM_' + page);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}
/** 비밀번호 → Firebase 에 저장하는 값 (Firebase 는 6자 이상만 받으므로 앞에 정해진 글자를 붙임 · 코어 MP.pwKey 와 같아야 함) */
function pwKey_(pin) { return 'mp!' + String(pin || ''); }
/** 휴대폰 번호 계정이 있으면 비밀번호를 고치고, 없으면 만듦 → uid */
function upsertAccount_(phone, pin) {
  var email = phone + '@miipick.card';
  var found = fbAdmin_('accounts:lookup', { email: [email] });
  var uid = found.users && found.users[0] && found.users[0].localId;
  if (uid) fbAdmin_('accounts:update', { localId: uid, password: pwKey_(pin) });
  else uid = fbAdmin_('accounts', { email: email, password: pwKey_(pin) }).localId;
  if (!uid) fail_('ERROR', '계정을 만들지 못했어요. 잠시 후 다시 해 주세요.');
  return uid;
}
/** 관리자용: 명함 주인 계정을 바로 정함 (아이디 = 휴대폰 번호, 비밀번호 4자리 이상). 편집기에서 setOwner_('010…', '비번') 한 줄로 실행 */
function setOwner_(phone, pin) {
  phone = String(phone || '').replace(/\D/g, ''); pin = String(pin || '');
  var page = PROPS.getProperty('PAGE_DATA');
  if (!page) { log_('❌ 명함 데이터 페이지가 없습니다. STEP3 먼저 실행'); return; }
  if (!/^01\d{8,9}$/.test(phone) || pin.length < 4) { log_('❌ 휴대폰 번호·비밀번호(4자리 이상)를 확인'); return; }
  var uid = upsertAccount_(phone, pin);
  PROPS.setProperty('OWNER_' + page, uid);
  log_('✅ 명함 주인 계정: 아이디 ' + phoneShow_(phone) + ' (비밀번호는 정한 값) · 상담 결과·명함 고치기에 같은 계정 사용');
}
/** 주인이 아이디(휴대폰 번호)·비밀번호 바꾸기: { a:'account', idToken, page, phone, pin } */
function account_(req) {
  var uid = verifyToken_(req.idToken), page = String(req.page || '');
  if (!page || ownerOf_(page) !== uid) fail_('NOT_OWNER', '명함 주인만 바꿀 수 있어요.');
  var phone = String(req.phone || '').replace(/\D/g, ''), pin = String(req.pin || '');
  if (!/^01\d{8,9}$/.test(phone)) fail_('BAD_PHONE', '휴대폰 번호를 확인해 주세요.');
  var email = phone + '@miipick.card';
  if (!pin) {   /* 비밀번호는 그대로, 비밀번호 찾기 이메일만 바꿀 때 (아이디도 그대로여야 함) */
    var me = fbAdmin_('accounts:lookup', { localId: [uid] }).users;
    if (!me || !me[0] || me[0].email !== email) fail_('BAD_PIN', '아이디를 바꿀 때는 새 비밀번호도 정해 주세요.');
    var m0 = String(req.mail || '').trim();
    if (m0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m0)) fail_('BAD_MAIL', '이메일 주소를 확인해 주세요.');
    if (m0) PROPS.setProperty('RESET_EMAIL', m0);
    return { ok: true };
  }
  if (pin.length < 4 || pin.length > 20) fail_('BAD_PIN', '비밀번호는 4~20자로 정해 주세요.');
  var found = fbAdmin_('accounts:lookup', { email: [email] });
  var other = found.users && found.users[0] && found.users[0].localId;
  if (other && other !== uid) fail_('TAKEN', '이미 다른 계정이 쓰는 번호예요. 다른 번호를 넣어 주세요.');
  var mail = String(req.mail || '').trim();
  if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) fail_('BAD_MAIL', '이메일 주소를 확인해 주세요.');
  fbAdmin_('accounts:update', { localId: uid, email: email, password: pwKey_(pin) });
  if (mail) PROPS.setProperty('RESET_EMAIL', mail);
  return { ok: true };
}
/* ───── 비밀번호 찾기: 등록 이메일(기본 = 이 GAS 주인 구글 계정)로 30분짜리 재설정 링크 ───── */
function resetMail_() {
  var m = PROPS.getProperty('RESET_EMAIL');
  if (!m) { try { m = Session.getEffectiveUser().getEmail(); } catch (e) { m = ''; } }
  return m || '';
}
function maskMail_(m) { return String(m).replace(/^(.)(.*?)(.)?@/, function (_, a, b, c) { return a + b.replace(/./g, '*') + (c ? '*' : '') + '@'; }); }
function acctInfo_(req) {
  var uid = verifyToken_(req.idToken), page = String(req.page || '');
  if (!page || ownerOf_(page) !== uid) fail_('NOT_OWNER', '명함 주인만 볼 수 있어요.');
  return { ok: true, mail: resetMail_() };
}
function resetReq_(req) {
  var page = PROPS.getProperty('PAGE_DATA'), uid = page && ownerOf_(page);
  if (!uid || String(req.page || '') !== page) fail_('NO_OWNER', '아직 주인이 등록되지 않은 명함이에요.');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('rst_rate') || 0);
  if (n >= 5) fail_('RATE', '요청이 많아요. 한 시간 뒤에 다시 해 주세요.');
  cache.put('rst_rate', String(n + 1), 3600);
  var phone = String(req.phone || '').replace(/\D/g, '');
  var u = fbAdmin_('accounts:lookup', { localId: [uid] }).users;
  var email = u && u[0] && u[0].email;
  if (!email || email !== phone + '@miipick.card') fail_('NOT_OWNER_PHONE', '등록된 아이디(휴대폰 번호)가 아니에요.');
  var to = resetMail_();
  if (!to) fail_('NO_MAIL', '비밀번호 찾기 이메일이 없어요. 명함을 만든 곳에 문의해 주세요.');
  var tok = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  cache.put('rst_' + tok, uid, 1800);
  var link = CONFIG.BLOG_URL.replace(/\/$/, '') + '/#pwreset=' + tok;
  var name = (function () { try { return api_('get', '', null, { fields: 'name' }).name || ''; } catch (e) { return ''; } })();
  MailApp.sendEmail({
    to: to, name: name || '미픽 명함',
    subject: '[' + (name || '명함') + '] 비밀번호 다시 정하기',
    body: '아래 링크를 열어 새 비밀번호를 정해 주세요. 링크는 30분 동안 한 번만 쓸 수 있어요.\n\n' + link + '\n\n아이디: ' + phoneShow_(phone) + '\n직접 요청하지 않았다면 이 메일은 무시해도 됩니다. 비밀번호는 바뀌지 않아요.',
    htmlBody: '<div style="font-family:sans-serif;font-size:16px;line-height:1.7;color:#111">' +
      '<p>아래 버튼을 눌러 새 비밀번호를 정해 주세요. 링크는 <b>30분</b> 동안 한 번만 쓸 수 있어요.</p>' +
      '<p><a href="' + link + '" style="display:inline-block;padding:14px 22px;border-radius:12px;background:#1f7a5a;color:#fff;font-weight:700;text-decoration:none">새 비밀번호 정하기</a></p>' +
      '<p style="color:#555">아이디: ' + phoneShow_(phone) + '<br>직접 요청하지 않았다면 이 메일은 무시해도 됩니다. 비밀번호는 바뀌지 않아요.</p></div>'
  });
  return { ok: true, to: maskMail_(to) };
}
function resetDo_(req) {
  var tok = String(req.token || ''), pin = String(req.pin || '');
  if (!/^[a-f0-9]{40}$/.test(tok)) fail_('BAD_TOKEN', '링크가 올바르지 않아요.');
  var cache = CacheService.getScriptCache(), uid = cache.get('rst_' + tok);
  if (!uid) fail_('BAD_TOKEN', '링크가 만료됐어요. 비밀번호 찾기를 다시 해 주세요.');
  if (pin.length < 4 || pin.length > 20) fail_('BAD_PIN', '비밀번호는 4~20자로 정해 주세요.');
  fbAdmin_('accounts:update', { localId: uid, password: pwKey_(pin) });
  cache.remove('rst_' + tok);
  var u = fbAdmin_('accounts:lookup', { localId: [uid] }).users;
  return { ok: true, phone: String(u && u[0] && u[0].email || '').replace(/@.*$/, '') };
}
function surveyForms_() {
  try {
    return (JSON.parse(file_('survey_defs')).forms || []).map(function (f) { return { id: f.id, title: f.title, short: f.short || '', n: (f.items || []).length }; });
  } catch (e) { return []; }
}

/** Firebase 관리자 API (이 GAS 의 Google 계정 권한, cloud-platform) */
function fbAdmin_(method, body) {
  var res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/projects/' + CONFIG.FIREBASE_PROJECT_ID + '/' + method, {
    method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var j = safeJson_(res.getContentText()) || {};
  if (res.getResponseCode() !== 200) {
    console.error('fbAdmin ' + method + ' ' + res.getResponseCode() + ' ' + res.getContentText().slice(0, 300));
    fail_('ERROR', '계정 처리 중 문제가 생겼어요. 관리자에게 알려 주세요.');
  }
  return j;
}

function whoami_(req) {
  var uid = verifyToken_(req.idToken);
  return { ok: true, owner: !!req.page && ownerOf_(req.page) === uid };
}

function save_(req) {
  var uid = verifyToken_(req.idToken);
  var page = String(req.page || '');
  if (!/^\d{5,25}$/.test(page)) fail_('BAD_PAGE', '명함 주소가 올바르지 않아요.');
  if (ownerOf_(page) !== uid) fail_('NOT_OWNER', '이 명함을 고칠 권한이 없어요. 명함 주인 번호로 로그인해 주세요.');
  var card = req.card;
  if (!card || typeof card !== 'object' || card.v !== 2 || !card.profile) fail_('BAD_CARD', '명함 내용이 올바르지 않아요.');
  var uploads = (req.uploads && typeof req.uploads === 'object') ? req.uploads : {};
  Object.keys(uploads).forEach(function (id) {
    var u = uploads[id];
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || !u || !PHOTO_FMT[u.fmt] || !isB64_(u.f) || u.f.length > 1200000 || (u.t && (!isB64_(u.t) || u.t.length > 400000)))
      fail_('BAD_PHOTO', '사진 하나가 너무 크거나 형식이 맞지 않아요.');
  });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('BUSY', '다른 저장이 진행 중이에요. 잠시 후 다시 눌러 주세요.');
  try {
    var curPage = readPage_(page);
    var cur = parseDataPayload_(curPage.payload);
    var curRev = cur ? Number(cur.rev || 0) : 0;
    if (Number(req.baseRev) !== curRev) fail_('CONFLICT', '다른 곳에서 먼저 고쳐졌어요. 새로고침한 뒤 다시 고쳐 주세요.');

    card.media = (card.media && typeof card.media === 'object') ? card.media : {};
    var curMedia = (cur && cur.media) || {};
    var removed = Object.keys(curMedia).some(function (k) { return !card.media[k]; });
    if (Object.keys(uploads).length || removed) storePhotos_(page, card, uploads);
    else Object.keys(card.media).forEach(function (k) {             // 사진 위치 정보는 서버 값을 믿음
      if (curMedia[k]) ['post', 'fmt', 'thumb', 'hash', 'w', 'h'].forEach(function (f) { if (curMedia[k][f] !== undefined) card.media[k][f] = curMedia[k][f]; });
    });

    card.rev = curRev + 1;
    card.updatedAt = new Date().toISOString();
    var json = JSON.stringify(card);
    if (json.length > 400000) fail_('TOO_BIG', '명함 내용이 너무 길어요. 글을 조금 줄여 주세요.');
    var payload = 'data:' + card.rev + ':' + Utilities.base64Encode(json, Utilities.Charset.UTF_8);
    upsert_(curPage.title || 'mp-data', 'data', payload, page);
    return { ok: true, rev: card.rev, card: card };
  } finally {
    lock.releaseLock();
  }
}

/** 사진 페이지 정리 + 새 사진 넣기. 쓰지 않는 사진은 지우고, 1페이지 PAGE_LIMIT 글자 이하로 채움 */
function storePhotos_(page, card, uploads) {
  var media = card.media, ids = photoPages_(page);
  var pages = ids.map(function (id) { return { id: id, tokens: parseTokens_(readPage_(id).payload), dirty: false }; });
  pages.forEach(function (p) {
    var n = p.tokens.length;
    p.tokens = p.tokens.filter(function (t) { return media[t.id] && !uploads[t.id]; });
    if (p.tokens.length !== n) p.dirty = true;
  });
  function size(p) { return p.tokens.reduce(function (a, t) { return a + tokenStr_(t).length + 1; }, 0); }
  Object.keys(uploads).forEach(function (id) {
    if (!media[id]) return;                                          // 저장 전에 지운 사진
    var u = uploads[id], toks = [{ id: id, v: 'f', fmt: u.fmt, w: u.w | 0, h: u.h | 0, b64: u.f }];
    if (u.t) toks.push({ id: id, v: 't', fmt: u.fmt, w: 0, h: 0, b64: u.t });
    var need = toks.reduce(function (a, t) { return a + tokenStr_(t).length + 1; }, 0);
    var target = null;
    for (var i = 0; i < pages.length; i++) if (size(pages[i]) + need <= CONFIG.PAGE_LIMIT) { target = pages[i]; break; }
    if (!target) { target = { id: '', tokens: [], dirty: true }; pages.push(target); }
    target.tokens = target.tokens.concat(toks); target.dirty = true;
    media[id].thumb = !!u.t; media[id].fmt = PHOTO_FMT[u.fmt];
    media[id].w = u.w | 0; media[id].h = u.h | 0;
    media[id].hash = hash_(u.f.slice(0, 5000) + u.f.length).slice(0, 12);
  });
  pages.forEach(function (p, i) {
    if (!p.dirty) return;
    p.id = upsert_('mp-photo-' + page + '-' + (i + 1), 'media', p.tokens.map(tokenStr_).join(';'), p.id);
  });
  pages.forEach(function (p) { p.tokens.forEach(function (t) { if (media[t.id]) media[t.id].post = p.id; }); });
  Object.keys(media).forEach(function (k) { delete media[k].src; delete media[k].srcThumb; });
  setPhotoPages_(page, pages.map(function (p) { return p.id; }));
}

function tokenStr_(t) { return t.id + '.' + t.v + ':' + t.fmt + ':' + (t.w | 0) + ':' + (t.h | 0) + ':' + t.b64; }
function parseTokens_(payload) {
  return String(payload || '').split(';').map(function (tok) {
    var p = tok.split(':'), k = (p[0] || '').split('.');
    return p.length === 5 && p[4] && k.length === 2 ? { id: k[0], v: k[1], fmt: p[1], w: +p[2] || 0, h: +p[3] || 0, b64: p[4] } : null;
  }).filter(Boolean);
}
function isB64_(s) { return typeof s === 'string' && s.length > 0 && /^[A-Za-z0-9+\/=]+$/.test(s); }
function parseDataPayload_(payload) {
  var p = String(payload || '').split(':');
  if (p[0] !== 'data' || !p[2]) return null;
  try { return JSON.parse(Utilities.newBlob(Utilities.base64Decode(p[2])).getDataAsString('UTF-8')); } catch (e) { return null; }
}
/** 관리자 경로로 페이지 읽기 (캐시 없음) → { title, payload } */
function readPage_(id) {
  var r = api_('get', '/' + store_() + '/' + id, null, { view: 'ADMIN', fields: 'title,content' });
  return { title: r.title || '', payload: extract_(r.content) || '' };
}
function photoPages_(page) {
  var v = PROPS.getProperty('PHOTOS_' + page);
  if (!v && page && page === PROPS.getProperty('PAGE_DATA')) v = PROPS.getProperty('PAGE_PHOTOS');
  return (safeJson_(v || '[]') || []).filter(Boolean);
}
function setPhotoPages_(page, ids) {
  PROPS.setProperty('PHOTOS_' + page, JSON.stringify(ids));
  if (page === PROPS.getProperty('PAGE_DATA')) PROPS.setProperty('PAGE_PHOTOS', JSON.stringify(ids));
}
function ownerOf_(page) { return PROPS.getProperty('OWNER_' + page) || ''; }
function hasFile_(name) { try { return !!HtmlService.createHtmlOutputFromFile(name).getContent(); } catch (e) { return false; } }

/* ═════════════ 상담 질문지 결과 ═════════════
 * 결과는 이 블로그의 「비공개 임시글」(라벨 mp-survey)로 저장 → 공개·검색되지 않음, 명함 주인만 읽음.
 *   { a:'survey', form, title, info:{name,age,sex,grade,cls}, answers:[[번호,[답,…]],…] }  → 누구나 (10분 40건 제한)
 *   { a:'surveyList', idToken }  /  { a:'surveyDel', idToken, id }                        → 명함 주인만
 */
var SV_MB = '~~MPB~~', SV_ME = '~~MPE~~';
function surveyOwner_(req) {
  var uid = verifyToken_(req.idToken), page = PROPS.getProperty('PAGE_DATA') || '';
  if (!page || ownerOf_(page) !== uid) fail_('NOT_OWNER', '명함 주인만 볼 수 있어요.');
}
function surveySave_(req) {
  if (req.hp) return { ok: true };                                    // 자동 입력 봇
  var form = String(req.form || ''), info = req.info || {}, ans = req.answers;
  if (!/^[a-z0-9_-]{1,30}$/.test(form) || !Array.isArray(ans) || ans.length > 120) fail_('BAD', '질문지 내용이 올바르지 않아요.');
  var clean = function (v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n); };
  var data = {
    v: 1, form: form, title: clean(req.title, 60), at: new Date().toISOString(),
    info: { name: clean(info.name, 30), age: clean(info.age, 4), sex: clean(info.sex, 2), grade: clean(info.grade, 4), cls: clean(info.cls, 4) },
    answers: ans.map(function (a) { return [Number(a && a[0]) || 0, (Array.isArray(a && a[1]) ? a[1] : []).slice(0, 6).map(function (x) { return clean(x, 1000); })]; })
  };
  if (!data.info.name) fail_('BAD', '이름을 적어 주세요.');
  var json = JSON.stringify(data);
  if (json.length > 90000) fail_('BAD', '내용이 너무 길어요.');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('sv_rate') || 0);
  if (n >= 40) fail_('BUSY', '잠시 후 다시 보내 주세요.');
  cache.put('sv_rate', String(n + 1), 600);
  var when = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  api_('post', '/posts', {
    title: '상담 결과 · ' + (data.title || form) + ' · ' + data.info.name + ' · ' + when,
    labels: ['mp-survey'],
    content: '<div class="mp-sv" style="display:none">' + SV_MB + 'sv:' + Utilities.base64Encode(json, Utilities.Charset.UTF_8) + SV_ME + '</div>'
  }, { isDraft: 'true' });
  return { ok: true };
}
function surveyList_(req) {
  surveyOwner_(req);
  var r = api_('get', '/posts', null, { status: 'draft', labels: 'mp-survey', view: 'ADMIN', fetchBodies: 'true', maxResults: '100', orderBy: 'published' });
  var items = (r.items || []).map(function (p) {
    var c = String(p.content || ''), a = c.indexOf(SV_MB), z = c.indexOf(SV_ME), data = null;
    if (a >= 0 && z > a) {
      var b = c.slice(a + SV_MB.length, z).replace(/\s+/g, '');
      if (b.indexOf('sv:') === 0) data = safeJson_(Utilities.newBlob(Utilities.base64Decode(b.slice(3))).getDataAsString('UTF-8'));
    }
    return { id: String(p.id), title: p.title || '', published: p.published || p.updated || '', data: data };
  }).filter(function (x) { return x.data; });
  items.sort(function (p, q) { return String(q.data.at || q.published).localeCompare(String(p.data.at || p.published)); });
  return { ok: true, items: items };
}
function surveyDel_(req) {
  surveyOwner_(req);
  var id = String(req.id || '');
  if (!/^\d{5,30}$/.test(id)) fail_('BAD', '지울 결과를 찾지 못했어요.');
  var p = api_('get', '/posts/' + id, null, { view: 'ADMIN', fetchBody: 'false' });
  if ((p.labels || []).indexOf('mp-survey') < 0) fail_('BAD', '상담 결과가 아니에요.');
  api_('delete', '/posts/' + id);
  return { ok: true };
}

/** Firebase 로그인 토큰 확인 → uid */
function verifyToken_(idToken) {
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4000) fail_('AUTH', '다시 로그인해 주세요.');
  var r = fb_('accounts:lookup', { idToken: idToken });
  var u = r.raw && r.raw.users && r.raw.users[0];
  if (!u || !u.localId) fail_('AUTH', '로그인이 만료됐어요. 다시 로그인해 주세요.');
  return u.localId;
}
function fb_(method, body) {
  var res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/' + method + '?key=' + encodeURIComponent(CONFIG.FIREBASE_SERVER_KEY), {
    method: 'post', contentType: 'application/json', headers: { Referer: CONFIG.BLOG_URL },
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var j = safeJson_(res.getContentText()) || {};
  return { raw: j, localId: j.localId || '', error: j.error ? String(j.error.message || '') : (res.getResponseCode() === 200 ? '' : 'HTTP ' + res.getResponseCode()) };
}
function phoneShow_(p) { return p.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3'); }

function doGet(e) {
  var q = (e && e.parameter) || {};
  if (q.a === 'vcf') return vcf_(q);
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'miipick-v2', core: PROPS.getProperty('CORE_VER') || '' }))
    .setMimeType(ContentService.MimeType.JSON);
}

/** 연락처 파일(.vcf)을 진짜 연락처 파일 형식(text/vcard)으로 내려줌 → 갤럭시·아이폰·카톡에서 연락처 앱으로 열림 */
function vcf_(q) {
  var v = '';
  try { v = Utilities.newBlob(Utilities.base64DecodeWebSafe(String(q.d || ''))).getDataAsString('UTF-8'); } catch (err) { v = ''; }
  if (v.indexOf('BEGIN:VCARD') !== 0 || v.length > 20000 || v.indexOf('END:VCARD') < 0) {
    return ContentService.createTextOutput('연락처 정보가 올바르지 않습니다.').setMimeType(ContentService.MimeType.TEXT);
  }
  // 파일 이름은 영문·숫자만 허용됨(한글이면 GAS 오류) → 연락처 이름은 파일 안에 그대로 들어 있음
  var tel = (v.match(/TEL;TYPE=CELL:(\d+)/) || [])[1] || '';
  var name = 'miipick' + (tel ? '_' + tel.slice(-4) : '') + '.vcf';
  return ContentService.createTextOutput(v).setMimeType(ContentService.MimeType.VCARD).downloadAsFile(name);
}

function webAppUrl_() {
  var u = '';
  try { u = ScriptApp.getService().getUrl() || ''; } catch (err) {}
  if (!/\/exec$/.test(u)) u = CONFIG.WEBAPP_URL || '';
  return u;
}

/* ═════════════ 순수 함수 (테스트 대상) ═════════════ */

/** 코어 페이지 내용: core:버전:base64(JSON{css,js}) */
function buildCorePayload_(js, css, ver) {
  return 'core:' + ver + ':' + Utilities.base64Encode(JSON.stringify({ v: ver, css: css, js: js }), Utilities.Charset.UTF_8);
}

/** 사진 토큰을 limit 글자 이하 묶음으로. 같은 id 의 f/t 는 같은 묶음. 형식: id.v:fmt:0:0:base64 ; ... */
function packMedia_(tokens, limit) {
  var byId = {}, order = [];
  tokens.forEach(function (t) { if (!byId[t.id]) { byId[t.id] = []; order.push(t.id); } byId[t.id].push(t); });
  var packs = [], cur = null;
  function str(t) { return t.id + '.' + t.v + ':' + t.fmt + ':0:0:' + t.b64; }
  order.forEach(function (id) {
    var parts = byId[id].map(str), size = parts.join(';').length + 1;
    if (!cur || (cur.size + size > limit && cur.ids.length)) { cur = { parts: [], ids: [], size: 0, fmt: {}, hasThumb: {} }; packs.push(cur); }
    cur.parts = cur.parts.concat(parts); cur.ids.push(id); cur.size += size;
    byId[id].forEach(function (t) { if (t.v === 'f') cur.fmt[id] = t.fmt; if (t.v === 't') cur.hasThumb[id] = true; if (!cur.fmt[id]) cur.fmt[id] = t.fmt; });
  });
  return packs.map(function (p) { return { payload: p.parts.join(';'), ids: p.ids, fmt: p.fmt, hasThumb: p.hasThumb }; });
}

function extract_(html) {
  var s = String(html || ''), a = s.indexOf(MB), z = s.indexOf(ME);
  if (a < 0 || z < a) return null;
  return s.slice(a + MB.length, z).replace(/\s+/g, '');
}

/* ═════════════ Blogger API ═════════════ */

function store_() { return (PROPS.getProperty('STORE') || CONFIG.STORE) === 'posts' ? 'posts' : 'pages'; }

function blogId_() {
  var id = PROPS.getProperty('BLOG_ID') || CONFIG.BLOG_ID;
  if (id) return id;
  var res = UrlFetchApp.fetch('https://www.googleapis.com/blogger/v3/blogs/byurl?fields=id&url=' + encodeURIComponent(CONFIG.BLOG_URL),
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  var d = safeJson_(res.getContentText());
  if (res.getResponseCode() !== 200 || !d || !d.id) throw new Error('블로그를 찾을 수 없음: ' + res.getContentText().slice(0, 200));
  PROPS.setProperty('BLOG_ID', d.id);
  return d.id;
}

/** 저장(있으면 수정, 없으면 생성) → 페이지/글 ID */
function upsert_(title, kind, payload, existingId) {
  if (!/^[A-Za-z0-9+\/=:;_\-.|]*$/.test(payload)) throw new Error('저장할 내용에 허용되지 않은 글자가 있음');
  var content = '<div class="mp-store" data-kind="' + kind + '">' + MB + payload + ME + '</div>';
  var path = '/' + store_();
  if (existingId) {
    try { return api_('patch', path + '/' + existingId, { title: title, content: content }).id; }
    catch (e) { if (!/_404/.test(e.message)) throw e; }          // 지워졌으면 새로 만듦
  }
  var body = { title: title, content: content };
  if (store_() === 'posts') body.labels = ['mp-data'];
  return api_('post', path + '/', body, { isDraft: 'false' }).id;
}

function api_(method, path, payload, query) {
  var url = 'https://www.googleapis.com/blogger/v3/blogs/' + blogId_() + path;
  if (query) url += '?' + Object.keys(query).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]); }).join('&');
  var opt = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (payload) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(payload); }
  var waited = 0, res, code;
  for (var i = 0; i < 6; i++) {
    res = UrlFetchApp.fetch(url, opt); code = res.getResponseCode();
    if (code >= 200 && code < 300) { var t = res.getContentText(); return t ? JSON.parse(t) : {}; }
    if ((code === 429 || code >= 500) && i < 5) {
      var ms = 1000 * Math.pow(2, i) + Math.floor(Math.random() * 1000);
      if (waited + ms > 40000) break;
      Utilities.sleep(ms); waited += ms; continue;
    }
    break;
  }
  throw new Error('BLOGGER_' + code + ': ' + res.getContentText().slice(0, 300));
}

/** 방문자와 같은 경로(공개 피드)로 읽기. 반영이 늦을 수 있어 재시도 */
function readPublic_(id, tries) {
  var url = CONFIG.BLOG_URL.replace(/\/$/, '') + '/feeds/' + store_() + '/default/' + id + '?alt=json&t=';
  for (var i = 0; i < (tries || 3); i++) {
    var res = UrlFetchApp.fetch(url + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) {
      var j = safeJson_(res.getContentText());
      var got = extract_(j && j.entry && j.entry.content && j.entry.content.$t);
      if (got) return got;
    }
    Utilities.sleep(1500);
  }
  return null;
}

/* ═════════════ 기타 ═════════════ */

function firebaseKeyCheck_() {
  var res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(CONFIG.FIREBASE_SERVER_KEY), {
    method: 'post', contentType: 'application/json', headers: { Referer: CONFIG.BLOG_URL },
    payload: JSON.stringify({ idToken: 'test' }), muteHttpExceptions: true
  });
  var e = (safeJson_(res.getContentText()) || {}).error;
  var msg = e ? e.message : res.getContentText().slice(0, 120);
  return { ok: /INVALID_ID_TOKEN/.test(msg), msg: /INVALID_ID_TOKEN/.test(msg) ? '정상' : msg };
}
function file_(name) {
  // 이름을 core_js.html 로 입력해 "core_js.html.html" 이 된 경우 등도 찾아줌
  var tries = [name, name + '.html', name.toUpperCase(), name.replace('_', '-')];
  var t = null;
  for (var i = 0; i < tries.length && t === null; i++) {
    try { t = HtmlService.createHtmlOutputFromFile(tries[i]).getContent(); } catch (e) {}
  }
  if (t === null) throw new Error('GAS 왼쪽 파일 목록에 HTML 파일 "' + name + '" 이 없습니다. [+] › HTML 로 만들고 이름 칸에 ' + name + ' 만 입력하세요 (.html 은 자동으로 붙음).');
  if (t.length < 10) throw new Error('HTML 파일 "' + name + '" 이 비어 있습니다. 내용을 붙여넣고 저장했는지 확인하세요.');
  // HTML 파일은 GAS 의 HTML 검사를 피하려고 "MPB64:" + base64 로 저장되어 있음 → 원래 코드로 복원
  var s = t.replace(/\s+/g, '');
  if (s.indexOf('MPB64:') !== 0) throw new Error('HTML 파일 "' + name + '" 의 내용이 새 버전이 아닙니다. 새로 받은 ' + name + '.html 내용(MPB64: 로 시작)으로 전부 바꿔 붙여넣으세요.');
  t = Utilities.newBlob(Utilities.base64Decode(s.slice(6))).getDataAsString('UTF-8');
  return t;
}
function randomB64_(n) {
  var bytes = [];
  for (var i = 0; i < Math.ceil(n * 3 / 4); i++) bytes.push((Math.random() * 256 | 0) - 128);
  var s = Utilities.base64Encode(bytes);
  return s.slice(0, n - (n % 4));
}
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function safeJson_(t) { try { return JSON.parse(t); } catch (e) { return null; } }
function log_(m) { Logger.log(m); console.log(m); }
