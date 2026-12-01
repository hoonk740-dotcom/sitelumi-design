/* 실행: node tests/test.js  (실패 시 종료코드 1) */
'use strict';
var assert = require('assert');
var fs = require('fs');
var MP = require('../src/schema.js');
var C = require('../src/convert-v1.js');

var pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}
function walk(o, fn, path) {
  path = path || '$';
  if (Array.isArray(o)) o.forEach(function (v, i) { walk(v, fn, path + '[' + i + ']'); });
  else if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { fn(k, o[k], path + '.' + k); walk(o[k], fn, path + '.' + k); });
}

var src = JSON.parse(fs.readFileSync(__dirname + '/../input/rtdb-export.json', 'utf8'));
var res = C.convertCard(src.card, { id: 'miipick', plan: 'managed' });
var card = res.card;

console.log('\n[1] 실제 데이터 변환');
t('버전 2', function () { assert.strictEqual(card.v, 2); });
t('자리표시 "#" / _empty 가 남지 않음', function () {
  walk(card, function (k, v, p) {
    assert.notStrictEqual(k, '_empty', p);
    if (typeof v === 'string') assert.notStrictEqual(v, '#', p);
  });
});
t('모든 링크가 안전한 형식', function () {
  walk(card, function (k, v, p) {
    if ((k === 'url' || k === 'src' || k === 'srcThumb') && v) assert.ok(MP.safeUrl(v) === v, p + ' = ' + v);
  });
});
t('모든 이미지 참조가 media 색인에 있음 (끊어진 참조 없음)', function () {
  walk(card, function (k, v, p) {
    if (v && typeof v === 'object' && !Array.isArray(v) && v.id && Object.keys(v).every(function (x) { return ['id', 'ratio', 'alt'].indexOf(x) >= 0; })) {
      assert.ok(card.media[v.id], p + ' → ' + v.id);
    }
  });
});
t('media 색인에 쓰이지 않는 이미지 없음', function () {
  var used = {};
  walk([card.profile, card.blocks, card.share], function (k, v) { if (v && v.id && typeof v.id === 'string' && !v.type) used[v.id] = 1; });
  Object.keys(card.media).forEach(function (k) { assert.ok(used[k], k); });
});
t('원본 개수 보존: 갤러리 9, 상품 7, 링크(실제 주소) 8, 공지 3', function () {
  function b(type) { return card.blocks.filter(function (x) { return x.type === type; })[0]; }
  assert.strictEqual(b('gallery').items.length, 9);
  assert.strictEqual(b('menu').items.length, 7);
  assert.strictEqual(b('links').items.length, 8);
  assert.strictEqual(b('notice').items.length, 3);
});
t('긴 본문이 잘리지 않음 (파트너 제안 글)', function () {
  var orig = src.card.etc[1].fields[0].c.replace(/\r\n?/g, '\n').trim();
  var custom = card.blocks.filter(function (x) { return x.type === 'custom'; })[0];
  assert.strictEqual(custom.items[1].text, orig);
});
t('줄바꿈·이모지 보존', function () {
  var ev = card.blocks.filter(function (x) { return x.type === 'event'; })[0];
  assert.ok(ev.items[0].text.indexOf('🔥') >= 0 && ev.items[0].text.indexOf('\n') >= 0);
});
t('전화번호 표시 형식', function () {
  var fax = card.contact.filter(function (c) { return c.key === 'fax'; })[0];
  assert.strictEqual(fax.value, '0505-686-3000');
  assert.strictEqual(MP.phoneDisplay('01012345678'), '010-1234-5678');
  assert.strictEqual(MP.phoneDisplay('0212345678'), '02-1234-5678');
  assert.strictEqual(MP.phoneDisplay('15881234'), '1588-1234');
  assert.strictEqual(MP.phoneDisplay('0311234567'), '031-123-4567');
});
t('오픈채팅 신청 버튼은 카카오 버튼으로 분류', function () {
  var k = card.actions.filter(function (a) { return a.type === 'kakao'; })[0];
  assert.ok(k && /open\.kakao\.com/.test(k.value));
});
t('연락처 저장 버튼 기본 포함', function () {
  assert.ok(card.actions.some(function (a) { return a.type === 'save'; }));
});

console.log('\n[2] 정규화 안정성');
t('정규화를 두 번 해도 결과 동일 (멱등)', function () {
  assert.deepStrictEqual(MP.normalize(JSON.parse(JSON.stringify(card))), card);
});
t('JSON 왕복 후에도 동일', function () {
  assert.deepStrictEqual(MP.normalize(JSON.parse(JSON.stringify(card))), MP.normalize(card));
});
t('엉뚱한 입력에도 예외 없이 기본 명함 반환', function () {
  [null, undefined, 0, 'x', [], {}, { profile: 5 }, { blocks: 'x' }, { blocks: [null, 1, { type: 'nope' }] },
    { media: [] }, { actions: [{ type: 'tel', value: {} }] }, { contact: [{ key: 'web', value: 'javascript:alert(1)' }] }]
    .forEach(function (x) {
      var c = MP.normalize(x);
      assert.strictEqual(c.v, 2);
      assert.ok(Array.isArray(c.blocks) && Array.isArray(c.actions) && Array.isArray(c.contact));
    });
});

console.log('\n[3] 보안·입력 방어');
t('위험한 링크 차단', function () {
  ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>', 'vbscript:x', '//evil.com',
    'https://a.com/"><script>', 'tel:abc', 'mailto:', ' javascript:alert(1)'].forEach(function (u) {
    assert.strictEqual(MP.safeUrl(u), '', u);
  });
});
t('정상 링크 허용 + www 보정', function () {
  assert.strictEqual(MP.safeUrl('https://miipick.blogspot.com/'), 'https://miipick.blogspot.com/');
  assert.strictEqual(MP.safeUrl('www.naver.com'), 'https://www.naver.com');
  assert.strictEqual(MP.safeUrl('tel:010-1234-5678'), 'tel:010-1234-5678');
  assert.strictEqual(MP.safeUrl('mailto:a@b.co'), 'mailto:a@b.co');
});
t('HTML·따옴표는 텍스트로 그대로 보존 (화면 출력 시 렌더러가 글자로만 표시)', function () {
  var c = MP.normalize({ profile: { name: '<b>"홍&길동"</b>' } });
  assert.strictEqual(c.profile.name, '<b>"홍&길동"</b>');
});
t('제어문자 제거, 길이 제한', function () {
  var c = MP.normalize({ profile: { name: 'a\u0000b\u0007c' + 'x'.repeat(100) } });
  assert.strictEqual(c.profile.name.indexOf('\u0000'), -1);
  assert.ok(c.profile.name.length <= MP.LIMITS.name);
});
t('색상값 검증 (#fff → #ffffff, 잘못된 값 → 기본색)', function () {
  assert.strictEqual(MP.normalize({ style: { color: '#FFF' } }).style.color, '#ffffff');
  assert.strictEqual(MP.normalize({ style: { color: 'red;background:url(x)' } }).style.color, '#3b5bdb');
});
t('카카오 ID(링크 아님)는 버튼에서 제외 + 보고서 기록', function () {
  var r = C.convertCard({ actions: { kakao: { active: true, val: 'hoonk9', name: '카톡' } } });
  assert.ok(!r.card.actions.some(function (a) { return a.type === 'kakao'; }));
  assert.ok(r.report.dropped.some(function (s) { return /hoonk9/.test(s); }));
});
t('숨긴 연락처는 show=false 로 보존 (vCard 제외 판단용)', function () {
  var r = C.convertCard({ info: { mobile: { active: false, val: '010-1111-2222' }, order: ['mobile'] } });
  assert.strictEqual(r.card.contact[0].show, false);
});

console.log('\n[4] 완성도');
t('빈 명함 0~30%, 변환 명함 100%', function () {
  assert.ok(MP.completeness(MP.normalize({})).score <= 30);
  assert.strictEqual(MP.completeness(card).score, 100);
});

console.log('\n결과: ' + pass + ' 통과 / ' + fail + ' 실패\n');
process.exit(fail ? 1 : 0);
