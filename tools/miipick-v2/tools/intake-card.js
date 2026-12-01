'use strict';
/**
 * 미픽 v2 · 디씨젼랩 접수 블록 → 명함 데이터
 * ------------------------------------------------------------
 * 관리자 모드 「세팅 요청 복사」(Miipick.gs mpKit_)가 만든 「라벨: 값」 블록을 읽어
 *  - 새 명함: 접수 내용으로 명함을 새로 만듦
 *  - v1 이전: 이미 변환한 명함 위에 접수에 적힌 칸만 덮어씀 (비운 칸은 기존 값 유지)
 * 사진은 접수함 블로그 사진의 기간 한정 주소 → media.src 로 넣음 → 고객 GAS STEP3 가 받아 고객 블로그 정적 페이지(검색 제외)로 옮김. 드라이브는 쓰지 않음.
 */
var MP = require('../src/schema.js');

function parse(text) {
  var t = String(text || '').replace(/\r/g, ''), o = { _multi: {} }, sec = '';
  t.split('\n').forEach(function (line) {
    var s = line.trim();
    if (!s) return;
    var h = s.match(/^##\s*(.+)$/); if (h) { sec = h[1]; return; }
    var m = s.match(/^\[미픽 접수\]\s*(\S+)/); if (m) { o.no = m[1]; return; }
    var a = s.match(/^미픽 세팅\s+(\S+)/); if (a) { o.first = a[1]; return; }
    var kv = s.match(/^([^:]{1,30}):\s*(.*)$/); if (!kv) return;
    var k = kv[1].trim(), v = kv[2].trim();
    if (!v || /^\(.*\)$/.test(v)) return;
    if (['SNS', '서비스', '갤러리'].indexOf(k) >= 0) { (o._multi[k] = o._multi[k] || []).push(v); return; }
    if (/^사진/.test(sec) || ['프로필 사진', '대표 배경', '로고'].indexOf(k) >= 0) { o['사진:' + k] = v; return; }
    o[k] = v;
  });
  return o;
}

function linkKind(u) {
  return /instagram\./.test(u) ? 'insta' : /youtu/.test(u) ? 'youtube' : /blog\.naver\.|blogspot\.|tistory\./.test(u) ? 'blog'
    : /facebook\./.test(u) ? 'facebook' : /tiktok\./.test(u) ? 'tiktok' : /kakao\./.test(u) ? 'kakao' : /naver\./.test(u) ? 'naver'
    : /(x|twitter)\.com/.test(u) ? 'x' : 'web';
}
var LAYOUT = { '프로필 사진 + 이름': 'classic', '사진 크게': 'photo', '배경 사진 + 프로필': 'cover', '종이 명함처럼': 'paper', '글자 중심': 'type' };
var COLOR_WORDS = { '남색': '#1e2a5a', '네이비': '#1e2a5a', '파랑': '#2f5bea', '하늘': '#3b9ae1', '초록': '#1e8a5b', '민트': '#2bb3a3', '빨강': '#d93a3a', '주황': '#e8752a',
  '노랑': '#e0b21c', '보라': '#6b4bd6', '분홍': '#e0558d', '갈색': '#8a5a3c', '베이지': '#b89b72', '검정': '#1b1d22', '회색': '#5f6571', '금색': '#b8913f' };
function colorOf(s) {
  var m = String(s || '').match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i); if (m) return '#' + m[1];
  for (var w in COLOR_WORDS) if (String(s || '').indexOf(w) >= 0) return COLOR_WORDS[w];
  return '';
}
function lh3(u, w) { var m = String(u).match(/googleusercontent\.com\/d\/([\w-]+)/); return m ? 'https://lh3.googleusercontent.com/d/' + m[1] + '=w' + w : u; }
function digits(s) { return String(s || '').replace(/\D/g, ''); }

/** 접수 블록을 명함에 반영. base 가 없으면 새 명함 */
function apply(text, base, opt) {
  opt = opt || {};
  var I = parse(text), M = I._multi;
  var card = base ? JSON.parse(JSON.stringify(base)) : { v: 2, id: opt.id || 'card', plan: 'indie', profile: {}, style: {}, contact: [], actions: [], blocks: [], share: {}, media: {} };
  card.media = card.media || {}; card.profile = card.profile || {}; card.style = card.style || {}; card.share = card.share || {};
  card.contact = card.contact || []; card.actions = card.actions || []; card.blocks = card.blocks || [];
  var seq = 0, rep = [];
  function media(url, ratio) {
    var id = 'in' + (++seq) + Math.random().toString(36).slice(2, 6);
    var drive = /googleusercontent\.com\/d\//.test(url);   // 예전 접수(드라이브 사본)만 크기별 주소, 새 접수는 블로그 사진 주소 1개
    card.media[id] = drive ? { post: '', src: lh3(url, 1280), srcThumb: lh3(url, 480), thumb: true, w: 0, h: 0, fmt: 'jpeg' }
      : { post: '', src: url, thumb: false, w: 0, h: 0, fmt: 'jpeg' };
    return { id: id, ratio: ratio || 'auto' };
  }
  function set(obj, k, v, label) { if (v) { obj[k] = v; rep.push(label || k); } }

  /* 프로필 */
  var P = card.profile;
  set(P, 'name', I['이름'] || (!base ? I['명함 이름'] : ''), '이름');
  set(P, 'title', I['직함'], '직함'); set(P, 'org', I['소속'], '소속'); set(P, 'intro', I['한 줄 소개'], '한 줄 소개');
  if (I['사진:프로필 사진'] || I['사진:로고']) { P.photo = media(I['사진:프로필 사진'] || I['사진:로고']); rep.push('프로필 사진'); }
  if (I['사진:대표 배경']) { P.cover = media(I['사진:대표 배경']); rep.push('대표 배경'); }

  /* 연락처 */
  function contact(key, v, label) {
    if (!v) return;
    if (key === 'web' && !/^https?:\/\//i.test(v)) v = 'https://' + v;
    var c = card.contact.filter(function (x) { return x.key === key; })[0];
    if (c) { c.value = v; c.show = true; } else card.contact.push({ key: key, value: v, show: true, vcard: true });
    rep.push(label);
  }
  contact('mobile', I['휴대폰'], '휴대폰'); contact('tel', I['대표번호'], '대표번호'); contact('fax', I['팩스'], '팩스');
  contact('email', I['이메일'], '이메일'); contact('addr', I['주소'], '주소'); contact('web', I['홈페이지'], '홈페이지');
  var mob = (card.contact.filter(function (x) { return x.key === 'mobile'; })[0] || {}).value || '';
  var tel = (card.contact.filter(function (x) { return x.key === 'tel'; })[0] || {}).value || '';

  /* 버튼 */
  function action(type, v, label) {
    if (!v) return;
    var a = card.actions.filter(function (x) { return x.type === type; })[0];
    if (a) { a.value = v; a.show = true; } else card.actions.push({ type: type, value: v, show: true, label: label || '' });
  }
  var telBtn = /대표/.test(I['[전화] 버튼'] || '') ? (tel || mob) : (mob || tel);
  if (telBtn) action('tel', digits(telBtn));
  if (!base && mob) action('sms', digits(mob));
  if (I['카카오톡']) { action('kakao', I['카카오톡']); rep.push('카카오톡'); }
  if (!base && !card.actions.some(function (a) { return a.type === 'save'; })) card.actions.push({ type: 'save', show: true });

  /* 블록: 접수에 적힌 종류만 새로 만들거나 바꿈 */
  function block(type, title, items, extra) {
    var b = card.blocks.filter(function (x) { return x.type === type; })[0];
    if (b) { b.items = items; b.show = true; if (!b.title) b.title = title; }
    else { b = { type: type, title: title, show: true, items: items }; for (var k in (extra || {})) b[k] = extra[k];
      if (type === 'notice') card.blocks.unshift(b); else card.blocks.push(b); }
    rep.push(title);
  }
  if (I['공지']) block('notice', '공지', [{ title: '', text: I['공지'] }], { pinned: true });
  if (I['소개 글']) block('about', '소개', [{ text: I['소개 글'].replace(/ \/ /g, '\n') }]);
  if (M['서비스']) block('menu', '서비스·가격', M['서비스'].map(function (s) {
    var m = s.match(/^(.*?)\s*[-–—:]\s*([\d,]+\s*원.*|문의|상담 후.*)$/); return m ? { name: m[1], price: m[2] } : { name: s };
  }));
  if (I['운영 시간']) block('info', '운영 안내', [{ label: '운영 시간', value: I['운영 시간'] }]);
  if (M['갤러리']) block('gallery', '갤러리', M['갤러리'].map(function (u) { return { img: media(u, '1:1') }; }), { ratio: '1:1' });
  if (M['SNS']) block('links', 'SNS', M['SNS'].map(function (u) { if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return { kind: linkKind(u), url: u, title: '' }; }));

  /* 디자인·홈 화면 */
  if (LAYOUT[I['첫 화면 모양']]) { card.style.layout = LAYOUT[I['첫 화면 모양']]; rep.push('첫 화면 모양'); }
  else if (!base && P.cover) card.style.layout = 'cover';
  var col = colorOf(I['대표색']); if (col) { card.style.color = col; rep.push('대표색'); }
  var mode = I['화면 밝기']; if (mode) card.style.mode = /어둡/.test(mode) ? 'dark' : /설정/.test(mode) ? 'auto' : 'light';
  if (I['명함 이름']) card.share.appName = I['명함 이름'];
  if (I['홈 화면 이름']) card.share.appShort = I['홈 화면 이름'].slice(0, 12);

  /* 대표번호와 휴대폰이 같으면 한 줄만 */
  card.contact.forEach(function (x) { if (x.key === 'tel' && mob && digits(x.value) === digits(mob)) { x.show = false; x.vcard = false; } });
  return { card: MP.normalize(card), intake: I, applied: rep };
}

module.exports = { parse: parse, apply: apply };
