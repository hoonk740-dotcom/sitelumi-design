/* 사용법: node tools/run-convert.js input/rtdb-export.json out/ */
'use strict';
var fs = require('fs');
var path = require('path');
var MP = require('../src/schema.js');
var C = require('../src/convert-v1.js');
var PATCH = require('./content-patch.js');

var src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
var outDir = process.argv[3] || 'out';
var now = new Date().toISOString();

var main = C.convertCard(src.card || {}, { id: 'miipick', plan: 'managed', industry: 'service', index: true, now: now });
var sys = C.convertSystem(src.miipick || {});
var patchLog = PATCH.apply(main.card);
main.card = MP.normalize(main.card);

fs.writeFileSync(path.join(outDir, 'card.v2.json'), JSON.stringify(main.card, null, 2));
fs.writeFileSync(path.join(outDir, 'system.v2.json'), JSON.stringify(sys.system, null, 2));

function remainingReview(card) {
  var approved = Object.keys(PATCH.TEXT).map(function (k) { return PATCH.TEXT[k]; });
  var re = /파이어베이스|firebase|결제\s*수단|카드\s*등록|400\s*명|영구\s*소유|평생|PWA|예\)/i, out = [];
  card.blocks.forEach(function (b) { b.items.forEach(function (it) {
    ['title', 'name', 'text'].forEach(function (k) { if (it[k] && approved.indexOf(it[k]) < 0 && re.test(it[k])) out.push(b.title + ' / ' + (it.title || it.name || '').slice(0, 24) + ' — "' + it[k].match(re)[0] + '" 표현 남음'); });
  }); });
  return out;
}
function section(title, list) {
  return '## ' + title + ' (' + list.length + ')\n' + (list.length ? list.map(function (x) { return '- ' + x; }).join('\n') : '- 없음') + '\n';
}
var r = main.report;
var c = MP.completeness(main.card);
var md = [
  '# 미픽 v1 → v2 변환 보고서', '', '생성: ' + now, '',
  '명함 완성도: **' + c.score + '%**' + (c.next ? ' · 다음 할 일: ' + c.next : ''), '',
  section('옮긴 것', r.moved),
  section('버린 것', r.dropped),
  section('확정 문구 반영 (2026-11-04 승인)', patchLog),
  section('남은 검토 항목', remainingReview(main.card)),
  section('참고', r.notes),
  '## 옮길 이미지 (' + r.images.length + ')',
  r.images.map(function (im) { return '- `' + im.id + '` ' + im.role + (im.srcThumb ? ' (+작은 사진)' : ''); }).join('\n'), '',
  section('중앙 공지·광고', sys.report.moved.concat(sys.report.notes)),
  '## 제외한 데이터',
  '- `cardealer`(중고차 딜러 견본): 사업자번호 123-45-67890 등 샘플 값 → 이전하지 않음. 중고차 업종 프리셋의 "매물 칸" 설계 참고용으로만 사용', ''
].join('\n');
fs.writeFileSync(path.join(outDir, 'migration-report.md'), md);
console.log(md);
