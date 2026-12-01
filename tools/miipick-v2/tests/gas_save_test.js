/* GAS 저장 API 실검증: Code.gs 를 그대로 vm 에서 실행, Blogger·Firebase·Lock 은 메모리 흉내 */
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../deploy/1-gas/Code.gs'), 'utf8');
let pass = 0, fail = 0;
function check(name, ok, d) { if (ok) pass++; else fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || d === undefined ? '' : '  — ' + d)); }

function makeEnv() {
  const props = {}, pages = {}, calls = [], accounts = {}; let nextId = 1000;
  const tokens = { 'tok-owner': 'UID_OWNER', 'tok-other': 'UID_OTHER' };
  function resp(code, obj) { return { getResponseCode: () => code, getContentText: () => typeof obj === 'string' ? obj : JSON.stringify(obj) }; }
  const ctx = {
    console, JSON, Math, Date, Object, Array, String, Number, RegExp, Error,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    ScriptApp: { getOAuthToken: () => 'oauth', getService: () => ({ getUrl: () => '' }) },
    Logger: { log: () => {} },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      base64Encode: (s) => Buffer.from(typeof s === 'string' ? s : Buffer.from(s)).toString('base64'),
      base64Decode: (s) => [...Buffer.from(s, 'base64')],
      base64DecodeWebSafe: (s) => [...Buffer.from(s, 'base64url')],
      newBlob: (b) => ({ getDataAsString: () => Buffer.from(b).toString('utf8') }),
      computeDigest: (a, s) => [...require('crypto').createHash('md5').update(String(s)).digest()],
      DigestAlgorithm: { MD5: 'md5' }, sleep: () => {}, formatDate: () => '20260101000000'
    },
    ContentService: { MimeType: { JSON: 'json', TEXT: 'text', VCARD: 'vcard' }, createTextOutput: t => { const o = { t, setMimeType: () => o, downloadAsFile: () => o }; return o; } },
    UrlFetchApp: {
      fetch(url, opt) {
        opt = opt || {};
        calls.push((opt.method || 'get') + ' ' + url.replace(/\?.*/, ''));
        if (/identitytoolkit\.googleapis\.com\/v1\/projects\//.test(url)) {      // 관리자 API
          const body = JSON.parse(opt.payload || '{}');
          if (!/Bearer/.test((opt.headers || {}).Authorization || '')) return resp(401, {});
          if (/accounts:lookup$/.test(url)) { const u = accounts[body.email[0]]; return resp(200, u ? { users: [{ localId: u.uid }] } : {}); }
          if (/accounts:update$/.test(url)) { const e = Object.keys(accounts).find(k => accounts[k].uid === body.localId); accounts[e].pw = body.password; return resp(200, { localId: body.localId }); }
          if (/accounts$/.test(url)) { const uid = 'UID_' + body.email.slice(0, 11); accounts[body.email] = { uid, pw: body.password }; return resp(200, { localId: uid }); }
        }
        if (/identitytoolkit/.test(url)) {
          const body = JSON.parse(opt.payload || '{}');
          if (/accounts:lookup/.test(url)) return tokens[body.idToken] ? resp(200, { users: [{ localId: tokens[body.idToken] }] }) : resp(400, { error: { message: 'INVALID_ID_TOKEN' } });
          return resp(400, { error: { message: 'X' } });
        }
        const m = url.match(/blogs\/(\d+)\/pages(?:\/(\d+))?/);
        if (m) {
          const method = (opt.method || 'get').toLowerCase(), id = m[2];
          if (method === 'get') return pages[id] ? resp(200, { title: pages[id].title, content: pages[id].content }) : resp(404, {});
          const body = JSON.parse(opt.payload);
          if (method === 'patch') { if (!pages[id]) return resp(404, {}); pages[id] = body; return resp(200, { id }); }
          if (method === 'post') { const nid = String(nextId++); pages[nid] = body; return resp(200, { id: nid }); }
        }
        throw new Error('unexpected fetch ' + url);
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  props.BLOG_ID = '42';
  return { ctx, props, pages, calls, accounts };
}
function payloadOf(page) { const c = page.content, a = c.indexOf('~~MPB~~'), z = c.indexOf('~~MPE~~'); return c.slice(a + 7, z); }
function dataOf(env, id) { const p = payloadOf(env.pages[id]).split(':'); return JSON.parse(Buffer.from(p[2], 'base64').toString('utf8')); }
function post(env, req) { const out = env.ctx.doPost({ postData: { contents: JSON.stringify(req) } }); return JSON.parse(out.t); }
function b64(n, ch) { return Buffer.alloc(n, ch || 'a').toString('base64'); }

// 준비: 명함 데이터 페이지 + 사진 페이지 1개 (STEP3 결과와 같은 형태)
function seed(env) {
  const card = { v: 2, id: 'miipick', rev: 1, profile: { name: '홍길동', photo: { id: 'p1' } }, style: {}, contact: [], actions: [], blocks: [{ id: 'b1', type: 'gallery', items: [{ img: { id: 'g1' } }, { img: { id: 'g2' } }] }],
    media: { p1: { post: '5000001', fmt: 'webp', thumb: true }, g1: { post: '5000001', fmt: 'webp', thumb: false }, g2: { post: '5000001', fmt: 'webp', thumb: false } } };
  env.pages['9000001'] = { title: 'mp-data', content: '<div class="mp-store" data-kind="data">~~MPB~~data:1:' + Buffer.from(JSON.stringify(card)).toString('base64') + '~~MPE~~</div>' };
  env.pages['5000001'] = { title: 'mp-photo-1', content: '<div class="mp-store" data-kind="media">~~MPB~~p1.f:w:0:0:' + b64(30) + ';p1.t:w:0:0:' + b64(10) + ';g1.f:w:0:0:' + b64(20, 'b') + ';g2.f:w:0:0:' + b64(20, 'c') + '~~MPE~~</div>' };
  env.props.PAGE_DATA = '9000001'; env.props.PAGE_PHOTOS = JSON.stringify(['5000001']);
  return card;
}

console.log('GAS 저장 API');
let env = makeEnv(), card = seed(env);
check('주인 없음 → whoami owner=false', post(env, { a: 'whoami', idToken: 'tok-owner', page: '9000001' }).owner === false);
env.props.OWNER_9000001 = 'UID_OWNER';
check('주인 토큰 → whoami owner=true', post(env, { a: 'whoami', idToken: 'tok-owner', page: '9000001' }).owner === true);
check('잘못된 토큰 → AUTH', post(env, { a: 'whoami', idToken: 'bad', page: '9000001' }).code === 'AUTH');
check('다른 사람 → NOT_OWNER', post(env, { a: 'save', idToken: 'tok-other', page: '9000001', baseRev: 1, card }).code === 'NOT_OWNER');
check('rev 불일치 → CONFLICT', post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 0, card }).code === 'CONFLICT');

// 1) 글만 고침 → 사진 페이지는 읽지도 않음
env.calls.length = 0;
let c2 = JSON.parse(JSON.stringify(card)); c2.profile.name = '홍길동 대표';
c2.media.p1.post = '999';                                        // 조작 시도 → 서버 값으로 되돌림
let r = post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 1, card: c2 });
check('글 저장 성공, rev 2', r.ok && r.rev === 2, JSON.stringify(r).slice(0, 200));
check('저장된 이름', dataOf(env, '9000001').profile.name === '홍길동 대표');
check('사진 위치 조작은 무시', dataOf(env, '9000001').media.p1.post === '5000001');
check('글만 고칠 때 사진 페이지 안 건드림', !env.calls.some(c => /pages\/5000001/.test(c)), env.calls.join(' | '));
check('제목 유지', env.pages['9000001'].title === 'mp-data');

// 2) 사진 하나 지우고(g1) 새 사진 2장 추가
let c3 = dataOf(env, '9000001');
c3.blocks[0].items = [{ img: { id: 'g2' } }, { img: { id: 'n1' } }, { img: { id: 'n2' } }];
delete c3.media.g1; c3.media.n1 = { post: '', thumb: true }; c3.media.n2 = { post: '', thumb: true };
r = post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 2, card: c3,
  uploads: { n1: { f: b64(40, 'x'), t: b64(10, 'y'), fmt: 'w', w: 1280, h: 960 }, n2: { f: b64(40, 'z'), fmt: 'j', w: 800, h: 600 } } });
check('사진 저장 성공, rev 3', r.ok && r.rev === 3, JSON.stringify(r).slice(0, 300));
const pl = payloadOf(env.pages['5000001']);
check('지운 사진 g1 은 사진 페이지에서 제거', pl.indexOf('g1.f') < 0);
check('남은 사진 p1, g2 유지', pl.indexOf('p1.f') >= 0 && pl.indexOf('p1.t') >= 0 && pl.indexOf('g2.f') >= 0);
check('새 사진 n1(큰+작은), n2 추가', pl.indexOf('n1.f:w:1280:960:') >= 0 && pl.indexOf('n1.t:w') >= 0 && pl.indexOf('n2.f:j:800:600:') >= 0);
const d3 = dataOf(env, '9000001');
check('새 사진 media.post 채움', d3.media.n1.post === '5000001' && d3.media.n2.post === '5000001');
check('새 사진 형식/작은사진 표시', d3.media.n1.fmt === 'webp' && d3.media.n1.thumb === true && d3.media.n2.fmt === 'jpeg' && d3.media.n2.thumb === false);
check('사진 목록 속성 갱신', JSON.parse(env.props.PHOTOS_9000001)[0] === '5000001' && JSON.parse(env.props.PAGE_PHOTOS)[0] === '5000001');

// 3) 페이지 한도 초과 → 새 사진 페이지 생성
env.ctx.CONFIG.PAGE_LIMIT = 400;
let c4 = dataOf(env, '9000001'); c4.blocks[0].items.push({ img: { id: 'n3' } }); c4.media.n3 = { post: '', thumb: false };
r = post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 3, card: c4, uploads: { n3: { f: b64(150, 'q'), fmt: 'w', w: 10, h: 10 } } });
const ids = JSON.parse(env.props.PHOTOS_9000001);
check('한도 넘으면 사진 페이지 새로 만듦', r.ok && ids.length === 2 && dataOf(env, '9000001').media.n3.post === ids[1], JSON.stringify(ids));
check('새 페이지 제목', /^mp-photo-9000001-2$/.test(env.pages[ids[1]].title));

// 4) 잘못된 사진 데이터 거부
let c5 = dataOf(env, '9000001'); c5.media.bad = { post: '' };
r = post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 4, card: c5, uploads: { bad: { f: '<script>', fmt: 'w' } } });
check('base64 아닌 사진 거부', r.code === 'BAD_PHOTO');
r = post(env, { a: 'save', idToken: 'tok-owner', page: '9000001', baseRev: 4, card: { v: 1 } });
check('형식 틀린 명함 거부', r.code === 'BAD_CARD');
check('알 수 없는 요청', post(env, { a: 'zzz' }).code === 'BAD_ACTION');
check('깨진 JSON 요청 → ERROR', JSON.parse(env.ctx.doPost({ postData: { contents: '{' } }).t).code === 'ERROR');

console.log('\n초대 코드로 주인 등록');
env = makeEnv(); seed(env);
const C = () => JSON.parse(env.props.CLAIM_9000001 || 'null');
check('코드 없을 때 → NO_CODE', post(env, { a: 'claim', page: '9000001', code: '123456', phone: '01011112222', pin: '482913' }).code === 'NO_CODE');
env.ctx.STEP6_inviteCode();
const code = C().code;
check('STEP6 → 6자리 코드 저장', /^\d{6}$/.test(code));
check('틀린 코드 → BAD_CODE + 남은 횟수', /4번 남음/.test(post(env, { a: 'claim', page: '9000001', code: code === '000000' ? '111111' : '000000', phone: '01011112222', pin: '482913' }).msg));
check('번호 형식 검사', post(env, { a: 'claim', page: '9000001', code, phone: '0212345678', pin: '482913' }).code === 'BAD_PHONE');
r = post(env, { a: 'claim', page: '9000001', code, phone: '010-1111-2222', pin: '482913' });
check('맞는 코드 → 계정 생성 + 주인 등록', r.ok && env.accounts['01011112222@miipick.card'].pw === '482913' && env.props.OWNER_9000001 === 'UID_01011112222', JSON.stringify(r));
check('코드는 한 번 쓰면 사라짐', C() === null && post(env, { a: 'claim', page: '9000001', code, phone: '01011112222', pin: '482913' }).code === 'NO_CODE');
env.ctx.STEP6_inviteCode();
r = post(env, { a: 'claim', page: '9000001', code: C().code, phone: '01011112222', pin: '739104' });
check('비밀번호 잊음 → 새 코드로 같은 계정 비밀번호만 변경', r.ok && env.accounts['01011112222@miipick.card'].pw === '739104' && Object.keys(env.accounts).length === 1);
env.ctx.STEP6_inviteCode();
const cx = C().code; for (let i = 0; i < 5; i++) post(env, { a: 'claim', page: '9000001', code: cx === '000000' ? '111111' : '000000', phone: '01011112222', pin: '739104' });
check('5번 틀리면 맞는 코드도 막힘', post(env, { a: 'claim', page: '9000001', code: cx, phone: '01011112222', pin: '739104' }).code === 'NO_CODE');

console.log('\n결과: ' + pass + ' 통과 / ' + fail + ' 실패');
process.exit(fail ? 1 : 0);
