// node --test gas/dlx-diagnosis/url.test.mjs : 진단 주소 정리(diag/url.js)와 실제 주소 찾기(openUrl_). 인터넷을 쓰지 않는다
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import crypto from 'node:crypto';
const d = import.meta.dirname;
const w = { URL }; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(d, '../../site/decisionlab-home/diag/url.js'), 'utf8'), w);
export function gas(fetch) {
  const c = {}, g = { console: { warn() {}, error() {} }, CacheService: { getScriptCache: () => ({ get: (k) => c[k] || null, put: (k, v) => { c[k] = v; } }) }, UrlFetchApp: { fetch, fetchAll: (a) => a.map((x) => fetch(x.url, x)) }, PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    Utilities: { DigestAlgorithm: {}, computeDigest: (a, s) => s, base64EncodeWebSafe: (s) => crypto.createHash('md5').update(String(s)).digest('hex') }, ContentService: { MimeType: {}, createTextOutput: (t) => ({ t, setMimeType() { return this; } }) } };
  vm.createContext(g); vm.runInContext(fs.readFileSync(path.join(d, 'Code.gs'), 'utf8'), g); return g;
}

test('자동으로 고치는 주소', () => {
  const A = 'https://www.abc.com/';
  for (const [i, o, fixed] of [['www.abc.com', A], [' https://www.abc.com ', A], ['WWW.ABC.COM', A], ['abc.com', 'https://abc.com/'], ['http://abc.co.kr/shop?id=3', 'https://abc.co.kr/shop?id=3'],
    ['http//www.abc.com', A, 1], ['htps://www.abc.com', A, 1], ['https:/www.abc.com', A, 1], ['https;//www.abc.com', A, 1], ['https://https://www.abc.com', A, 1], ['https:\\\\www.abc.com', A, 1], ['https:www.abc.com', A, 1], ['https//:www.abc.com', A, 1], ['hhttps://www.abc.com', A, 1],
    ['ww.abc.com', A, 1], ['wwww.abc.com', A, 1], ['www,abc,com', A, 1], ['www abc.com', A, 1], ['www. abc. com', A, 1], ['www..abc..com', A, 1], ['www.www.abc.com', A, 1],
    ['www.abc.con', A, 1], ['www.abc.co.k', 'https://www.abc.co.kr/', 1], ['ｗｗｗ．ａｂｃ．ｃｏｍ', A], ['홈페이지 주소: www.abc.com', A], ['www.abc.com 입니다', A], ['www.abc.com/ 입니다', A], ['www.abc.com.', A], ['"www.abc.com"', A],
    ['https://www.abc.com/?utm_source=x&fbclid=1#top', A], ['https://a.blogspot.com/?m=1', 'https://a.blogspot.com/'], ['내가게.com', new URL('https://내가게.com/').href], ['내가게.한국', new URL('https://내가게.한국/').href], ['http.kr', 'https://http.kr/'], ['abc.co', 'https://abc.co/'], ['www.kr', 'https://www.kr/'], ['https://abc.com:8443/a', 'https://abc.com:8443/a']]) {
    const r = w.dlxUrl(i); assert.equal(r.url, o, i + ' → ' + JSON.stringify(r)); assert.ok(!r.ask, i); assert.equal(!!r.note, !!fixed, i + ' note=' + r.note);
  }
});
test('물어보거나 안내하는 입력', () => {
  assert.equal(w.dlxUrl('abccom').url, 'https://abc.com/'); assert.ok(w.dlxUrl('abccom').ask);
  for (const i of ['blog.naver.com/abc', 'https://www.instagram.com/abc', 'https://naver.me/x', 'm.place.naver.com/restaurant/1']) assert.ok(w.dlxUrl(i).ask, i);
  for (const i of ['', '  ', '디씨젼랩', '우리 가게', 'abc', 'me@abc.com', '192.168.0.1', 'localhost', 'file:///c/a.html', 'a..', '<script>', 'https://', 'www.']) { const r = w.dlxUrl(i); assert.ok(r.err && !r.url, i + ' ' + JSON.stringify(r)); }
});

const R = (code, loc) => ({ getResponseCode: () => code, getAllHeaders: () => (loc ? { Location: loc } : {}) });
const net = (map) => { const n = []; const g = gas((u) => { n.push(u); const x = map[u]; if (!x) throw new Error('DNS error: ' + u); if (x === 'ssl') throw new Error('SSL Error ' + u); return R(...[].concat(x)); }); g.n = n; return g; };
test('서버: 실제로 열리는 주소를 찾는다', () => {
  let o = net({ 'https://abc.com/': [301, 'https://www.abc.com/'], 'https://www.abc.com/': 200 }).openUrl_('https://abc.com/');
  assert.equal(o.url, 'https://www.abc.com/'); assert.match(o.moved, /www\.abc\.com/);
  o = net({ 'https://www.abc.com/a?b=1': 200 }).openUrl_('https://abc.com/a?b=1'); assert.equal(o.url, 'https://www.abc.com/a?b=1');
  o = net({ 'https://www.x.blogspot.com/': 'ssl', 'https://x.blogspot.com/': 200 }).openUrl_('https://www.x.blogspot.com/'); assert.equal(o.url, 'https://x.blogspot.com/');
  o = net({ 'http://abc.kr/': 200 }).openUrl_('https://abc.kr/'); assert.equal(o.url, 'http://abc.kr/'); assert.match(o.moved, /http:\/\/ 로/);
  const g = net({ 'https://abc.com/': 200 }); assert.equal(g.openUrl_('https://abc.com/').moved, ''); g.openUrl_('https://abc.com/'); assert.equal(g.n.length, 1);
});
test('서버: 못 열면 이유를 한국어로', () => {
  assert.match(net({}).openUrl_('https://abc.com/').msg, /등록되지 않았거나/);
  assert.match(net({ 'https://abc.com/': 'ssl' }).openUrl_('https://abc.com/').msg, /연결하지 못했습니다/);
  assert.equal(net({ 'https://abc.com/x': 404 }).openUrl_('https://abc.com/x').suggest, 'https://abc.com/');
  assert.match(net({ 'https://abc.com/': 403 }).openUrl_('https://abc.com/').msg, /막고/);
  const loop = net({ 'https://abc.com/': [301, 'https://abc.com/b'], 'https://abc.com/b': [301, 'https://abc.com/'] }).openUrl_('https://abc.com/'); assert.match(loop.msg, /넘어가기만/);
  assert.equal(JSON.parse(net({}).doGet({ parameter: { url: '디씨젼랩' } }).t).ok, false);
  const g = net({ 'https://abc.com/': [302, 'http://169.254.169.254/'] }); assert.equal(g.openUrl_('https://abc.com/').ok, false); assert.ok(g.n.length && !g.n.some((u) => /169/.test(u)));
});
