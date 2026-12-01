/* GAS Code.gs 의 실제 함수로 배포 내용을 만들어 모의 Blogger 피드 파일로 저장 */
'use strict';
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
const D = __dirname + '/../deploy/1-gas/';
const Utilities = {
  Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' },
  base64Encode: (x) => Buffer.from(typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(b => b & 255))).toString('base64'),
  computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()].map(b => b > 127 ? b - 256 : b)
};
const ctx = { Utilities, PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(D + 'Code.gs', 'utf8'), ctx);
const wrap = (kind, p) => `<div class="mp-store" data-kind="${kind}">~~MPB~~${p}~~MPE~~</div>`;
const out = (id, kind, p) => fs.writeFileSync(__dirname + '/../mock/feeds/' + id + '.json', JSON.stringify({ entry: { content: { $t: wrap(kind, p) } } }));

const RAW = __dirname + '/../deploy/raw/', raw = (n) => fs.readFileSync(RAW + n + '.txt', 'utf8');
/* STEP2 와 같은 방식: 편집기 페이지 + 코어에 설정 주입 (코어 블로그 = 다른 도메인 localhost:8766) */
const CORE_BLOG = process.env.CORE_BLOG || 'http://localhost:8766';
out('editor1', 'editor', 'editor:TEST1:' + Utilities.base64Encode(JSON.stringify({ v: 'TEST1', js: raw('editor_js'), css: raw('editor_css') })));
const coreJs = raw('core_js') + '\n;window.MP&&(window.MP.VCF_URL=window.MP.API=' + JSON.stringify('https://script.google.com/macros/s/MOCK/exec') +
  ',window.MP.EDITOR=' + JSON.stringify({ blog: CORE_BLOG, store: 'pages', page: 'editor1' }) + ');';
const core = ctx.buildCorePayload_(coreJs, raw('core_css'), 'TEST1');
out('core1', 'core', core);
out('qr1', 'qr', 'qr:TEST1:' + Utilities.base64Encode(raw('qrcode_js')));

const card = JSON.parse(raw('card_json'));
const ph = [0, 1, 2].map(i => fs.readFileSync(__dirname + '/shots/ph' + i + '.jpg'));
const tokens = [];
Object.keys(card.media).forEach((id, i) => {
  const m = card.media[id];
  tokens.push({ id, v: 'f', fmt: 'j', b64: ph[i % 3].toString('base64') });
  if (m.srcThumb) tokens.push({ id, v: 't', fmt: 'j', b64: ph[(i + 1) % 3].toString('base64') });
});
const packs = ctx.packMedia_(tokens, 250000);                 // 일부러 작게 → 여러 페이지로 나뉘는지 확인
packs.forEach((p, i) => {
  out('photo' + (i + 1), 'media', p.payload);
  p.ids.forEach(mid => { const m = card.media[mid]; m.post = 'photo' + (i + 1); m.fmt = 'jpeg'; m.thumb = !!p.hasThumb[mid]; delete m.src; delete m.srcThumb; });
});
card.rev = 1;                                                 // STEP3 와 같이 rev 1
const data = 'data:1:' + Utilities.base64Encode(JSON.stringify(card));
out('data1', 'data', data);
fs.writeFileSync(__dirname + '/../mock/data-page-body.html', wrap('data', data));
const ok = /^[A-Za-z0-9+\/=:;_\-.|]*$/;
console.log(JSON.stringify({ corePayloadKB: Math.round(core.length / 1024), photoPages: packs.map(p => [p.ids.length, Math.round(p.payload.length / 1024) + 'KB']),
  allImagesPacked: Object.values(card.media).every(m => m.post), charsetOK: [core, data].concat(packs.map(p => p.payload)).every(s => ok.test(s)),
  noPackOverLimit: packs.every(p => p.payload.length <= 250000 || p.ids.length === 1) }));
