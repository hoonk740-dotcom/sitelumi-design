/*BQ-APP-START*/
/* 바로 견적 - core */
(function(){
'use strict';
var BQ = window.BQ = window.BQ || {};
var BOOT = window.BQ_BOOT || {};
BQ.GAS = BOOT.gas || '';
BQ.SITE = BOOT.site || (location.origin + '/');
BQ.SRC = (document.currentScript && document.currentScript.textContent) || '';
BQ.SRC_URL = (document.currentScript && document.currentScript.src) || '';
BQ.DEMO = BOOT.mode === 'demo' || BOOT.mode === 'seller';  /* 체험용 데모(barogyeonjeok): 구매자 사이트와 같은 화면, 데이터는 방문자 기기에만 */
BQ.MODE = 'biz';                                    /* 화면은 항상 구매자(업체) 사이트 기준 */
BQ.SEED = BOOT.seed || null;                        /* 설치 때 넣은 업체 기본 데이터 */

/* ---------- 작은 도구 ---------- */
function bare(n){ return String(n || '').replace(/\s*(고객)?님\s*$/, '').trim(); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function uid(n){ var a = 'abcdefghijkmnpqrstuvwxyz23456789', s = '', r = new Uint8Array(n || 10); crypto.getRandomValues(r); for (var i = 0; i < r.length; i++) s += a[r[i] % a.length]; return s; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
function grp(v){ var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''); if (s === '' || s === '-') return s; var neg = s[0] === '-', p = s.replace(/-/g, '').split('.'); var i = p[0].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (neg ? '-' : '') + i + (p.length > 1 ? '.' + p.slice(1).join('') : ''); }
function won(n){ n = Math.round(num(n)); return (n < 0 ? '-' : '') + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function addDays(ymd, days){ var p = String(ymd || today()).split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]); d.setDate(d.getDate() + num(days)); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmtAt(iso){ if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return String(iso).slice(0, 16).replace('T', ' '); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function fmtDate(ymd){ if (!ymd) return ''; var p = String(ymd).slice(0, 10).split('-'); return p[0] + '. ' + (+p[1]) + '. ' + (+p[2]) + '.'; }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function getPath(o, path){ var k = String(path).split('.'); for (var i = 0; i < k.length; i++){ if (o == null) return undefined; o = o[k[i]]; } return o; }
function setPath(o, path, v){ var k = String(path).split('.'); for (var i = 0; i < k.length - 1; i++){ if (o[k[i]] == null) o[k[i]] = /^\d+$/.test(k[i + 1]) ? [] : {}; o = o[k[i]]; } o[k[k.length - 1]] = v; }

/* 한글 금액: 일금 일백이십삼만사천원정 */
function korAmount(n){
  n = Math.floor(Math.abs(num(n)));
  if (!n) return '영원정';
  var d = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], u = ['', '십', '백', '천'], big = ['', '만', '억', '조'];
  var s = '', g = 0;
  while (n > 0){
    var part = n % 10000, ps = '';
    for (var i = 0; i < 4 && part > 0; i++){ var dg = part % 10; if (dg) ps = d[dg] + u[i] + ps; part = Math.floor(part / 10); }
    if (ps) s = ps + big[g] + s;
    n = Math.floor(n / 10000); g++;
  }
  return s + '원정';
}

/* ---------- 저장소 (휴대폰 안에 저장) ---------- */
var LS = {
  get: function(k, d){ try { var v = localStorage.getItem('bq_' + k); return v ? JSON.parse(v) : d; } catch (e){ return d; } },
  set: function(k, v){ try { localStorage.setItem('bq_' + k, JSON.stringify(v)); return true; } catch (e){ BQ.toast('휴대폰 저장 공간이 부족합니다. 견적함에서 오래된 견적을 정리해 주세요.'); return false; } },
  del: function(k){ try { localStorage.removeItem('bq_' + k); } catch (e){} }
};

/* 사진은 용량이 커서 IndexedDB에 저장 */
var IDB = (function(){
  var dbp = null, mem = {};
  function open(){
    if (dbp) return dbp;
    dbp = new Promise(function(res){
      try {
        var r = indexedDB.open('baroquote', 1);
        r.onupgradeneeded = function(){ r.result.createObjectStore('photos'); };
        r.onsuccess = function(){ res(r.result); };
        r.onerror = function(){ res(null); };
      } catch (e){ res(null); }
    });
    return dbp;
  }
  function tx(mode, fn){ return open().then(function(db){ if (!db) return fn(null); return new Promise(function(res){ var t = db.transaction('photos', mode), st = t.objectStore('photos'), out = fn(st); t.oncomplete = function(){ res(out && out.result !== undefined ? out.result : out); }; t.onerror = function(){ res(null); }; }); }); }
  return {
    put: function(id, data){ mem[id] = data; return tx('readwrite', function(st){ if (st) st.put(data, id); return null; }); },
    get: function(id){ if (mem[id]) return Promise.resolve(mem[id]); return tx('readonly', function(st){ return st ? st.get(id) : null; }).then(function(v){ if (v) mem[id] = v; return v || mem[id] || null; }); },
    del: function(id){ delete mem[id]; return tx('readwrite', function(st){ if (st) st.delete(id); return null; }); }
  };
})();

/* ---------- 기본 설정 ---------- */
var DEFAULT_CFG = {
  company: { name: '', ceo: '', bizNo: '', bizType: '', bizItem: '', phone: '', mobile: '', fax: '', email: '', address: '', account: '', manager: '', logo: '', seal: '', color: '#24425f' },
  labels: { name: '품명', spec: '규격', qty: '수량', unit: '단위', price: '단가', amount: '금액', note: '비고' },
  cols: { spec: true, unit: true, note: true },
  show: { sections: false, site: true, period: true, payment: true, warranty: true, scope: true, materials: false, change: false, cancel: false, siteCond: false, tax: true, overhead: false, korean: true, photos: true, account: true, memo: true },
  def: {
    validDays: 14, vat: 'separate', round: 10, roundMode: 'floor',
    deposit: 30, middle: 0, balance: 70, payMemo: '',
    warranty: '1년', warrantyScope: '시공 부위의 자연 발생 하자', warrantyExcl: '사용자 과실, 천재지변, 고객 지급 자재로 인한 하자',
    scopeIn: '', scopeOut: '', materials: '', change: '추가 작업은 사전 협의 후 별도 견적', cancel: '착공 전 취소 시 계약금 환불, 착공 후 진행분 정산',
    siteCond: '', tax: '세금계산서 발행 가능', memo: '', overhead: 0, profit: 0
  },
  surcharges: [
    { id: 's1', name: '야간 작업', type: 'pct', value: 20 },
    { id: 's2', name: '주말·공휴일', type: 'pct', value: 10 },
    { id: 's3', name: '엘리베이터 없음(3층 이상)', type: 'amt', value: 50000 }
  ],
  fees: [ { id: 'f1', name: '출장비', value: 30000 }, { id: 'f2', name: '폐기물 처리비', value: 50000 } ],
  seq: { date: '', n: 0 },
  /* 모바일 명함 (회사 정보 company 를 서류와 같이 씀) */
  card: {
    cid: '', name: '', title: '', intro: '', photo: '', kakao: '', web: '', insta: '', area: '', hours: '',
    services: [], gallery: [],
    kinds: ['견적 요청', '방문 상담', '주문·발주'],
    secs: [ { k: 'request', on: true }, { k: 'docs', on: true }, { k: 'services', on: true }, { k: 'gallery', on: true }, { k: 'info', on: true }, { k: 'account', on: true }, { k: 'biz', on: true } ]
  }
};

var DEFAULT_LIB = {
  items: [
    { id: 'i1', name: '도배(실크 벽지)', spec: '', unit: '평', price: 45000, cat: '도배', fav: true, area: true },
    { id: 'i2', name: '장판(1.8T)', spec: '', unit: '평', price: 38000, cat: '바닥', fav: true, area: true },
    { id: 'i3', name: '욕실 벽타일 시공', spec: '300×600', unit: '㎡', price: 65000, cat: '타일', fav: false, area: true },
    { id: 'i4', name: '기존 마감재 철거', spec: '', unit: '식', price: 300000, cat: '철거', fav: false },
    { id: 'i5', name: '실리콘 재시공', spec: '', unit: '식', price: 120000, cat: '마감', fav: true },
    { id: 'i6', name: '양변기 교체', spec: '', unit: '대', price: 280000, cat: '설비', fav: false },
    { id: 'i7', name: '세면대 교체', spec: '', unit: '대', price: 220000, cat: '설비', fav: false },
    { id: 'i8', name: '인건비(기술자)', spec: '8시간', unit: '인', price: 300000, cat: '인건비', fav: true },
    { id: 'i9', name: '인건비(조공)', spec: '8시간', unit: '인', price: 180000, cat: '인건비', fav: false }
  ],
  bundles: [
    { id: 'b1', name: '욕실 기본 리모델링', items: [
      { name: '기존 마감재 철거', spec: '', unit: '식', price: 300000, qty: 1 },
      { name: '욕실 벽타일 시공', spec: '300×600', unit: '㎡', price: 65000, qty: 20 },
      { name: '양변기 교체', spec: '', unit: '대', price: 280000, qty: 1 },
      { name: '세면대 교체', spec: '', unit: '대', price: 220000, qty: 1 },
      { name: '실리콘 재시공', spec: '', unit: '식', price: 120000, qty: 1 }
    ] }
  ]
};

/* 체험용 데모(바로 견적 판매 사이트) 품목: 사이트 제작. 가격이 정해지지 않은 항목은 0원(협의) */
var DEMO_LIB = {
  items: [
    { id: 'i1', name: '기본 제작', spec: '모바일 명함, 서류 7종, 견적 링크', unit: '식', price: 100000, cat: '제작', fav: true },
    { id: 'i2', name: '맞춤 제작', spec: '기본 제작 포함, 기능 추가', unit: '식', price: 290000, cat: '제작', fav: true },
    { id: 'i3', name: '인천 방문 세팅', spec: '사장님 휴대폰 설정', unit: '회', price: 0, cat: '설치', fav: true },
    { id: 'i4', name: '온라인 설치 안내', spec: '원격 안내', unit: '회', price: 0, cat: '설치', fav: false },
    { id: 'i5', name: '기능 추가', spec: '내용에 따라 협의', unit: '건', price: 0, cat: '추가', fav: false },
    { id: 'i6', name: '서류 양식 조정', spec: '칸 이름, 조건 문구', unit: '종', price: 0, cat: '추가', fav: false },
    { id: 'i7', name: '명함 디자인 조정', spec: '색상, 블록 배치', unit: '식', price: 0, cat: '추가', fav: false }
  ],
  bundles: [
    { id: 'b1', name: '기본 제작 + 인천 방문 세팅', items: [
      { name: '기본 제작', spec: '모바일 명함, 서류 7종, 견적 링크', unit: '식', price: 100000, qty: 1 },
      { name: '인천 방문 세팅', spec: '사장님 휴대폰 설정', unit: '회', price: 0, qty: 1 }
    ] }
  ]
};
var DEMO_DEF = { warranty: '1개월', warrantyScope: '제작한 화면과 기능의 오류 수정', warrantyExcl: '추가 기능 요청, 블로거·구글 정책 변경으로 인한 변경',
  change: '기능 추가는 사전 협의 후 별도 견적', cancel: '작업 시작 전 취소 시 전액 환불, 시작 후 진행분 정산' };

/* ---------- 서식 종류 ----------
   keys: 서식마다 쓰는 항목 (all = 전부) */
var DOCS = {
  quote:     { name: '견적서', pre: 'Q', me: '공급자', you: '귀하', youLbl: '받는 분', greet: '아래와 같이 견적합니다.', date: '견적일', sum: '합계 금액', cond: '견적 조건', place: '현장 주소', done: '승인', actBtn: '이 견적 승인하기', agree: '위 견적 내용(품목·금액·조건)을 확인했으며 이 견적을 승인합니다.', desc: '품목·단가·조건을 정리하고 고객 승인까지', keys: 'all' },
  order:     { name: '발주서', pre: 'PO', me: '발주처', you: '귀중', youLbl: '수신 (공급처)', greet: '아래와 같이 발주합니다.', date: '발주일', due: '납기일', sum: '발주 금액', cond: '발주 조건', place: '납품 장소', done: '수락', actBtn: '이 발주 수락하기', agree: '위 발주 내용(품목·수량·납기·금액)을 확인했으며 수락합니다.', desc: '거래처에 품목·수량·납기를 정확하게 주문', keys: ['due', 'site', 'payment', 'inspect', 'tax', 'scope', 'memo', 'photos'] },
  delivery:  { name: '납품서', pre: 'DN', me: '공급자', you: '귀중', youLbl: '납품처', greet: '아래와 같이 납품합니다.', date: '납품일', sum: '납품 금액', cond: '납품 내용', place: '납품 장소', done: '수령 확인', actBtn: '납품 수령 확인', agree: '위 물품을 납품받았음을 확인합니다.', desc: '납품한 물품과 수량을 남기는 서류', keys: ['site', 'memo', 'photos'], sign: true },
  confirm:   { name: '납품확인서', pre: 'DC', me: '공급자', you: '귀중', youLbl: '인수자', greet: '아래 물품을 정히 인수하였음을 확인합니다.', date: '인수일', sum: '인수 금액', cond: '확인 사항', place: '납품 장소', done: '인수 확인', actBtn: '인수 확인하기', agree: '위 물품을 이상 없이 인수하였음을 확인합니다.', desc: '받는 쪽이 이상 없이 받았다고 확인', keys: ['site', 'memo', 'photos'], sign: true },
  statement: { name: '거래명세서', pre: 'TS', me: '공급자', you: '귀하', youLbl: '공급받는 자', greet: '아래와 같이 거래합니다.', date: '거래일', sum: '합계 금액', cond: '비고', done: '확인', actBtn: '거래 내용 확인', agree: '위 거래 내용을 확인했습니다.', desc: '공급자·공급받는 자와 거래 품목 명세', keys: ['account', 'tax', 'memo'], two: true },
  invoice:   { name: '청구서', pre: 'IV', me: '청구인', you: '귀하', youLbl: '청구 대상', greet: '아래와 같이 청구합니다.', date: '청구일', due: '납부기한', sum: '청구 금액', cond: '청구 내용', done: '확인', actBtn: '청구 내용 확인', agree: '위 청구 내용을 확인했습니다.', desc: '청구 금액과 입금 계좌·기한 안내', keys: ['due', 'account', 'payment', 'tax', 'memo'] },
  receipt:   { name: '영수증', pre: 'RC', me: '영수인', you: '귀하', youLbl: '납부자', greet: '위 금액을 정히 영수합니다.', date: '영수일', sum: '영수 금액', cond: '비고', done: '확인', actBtn: '영수 내용 확인', agree: '위 영수 내용을 확인했습니다.', desc: '받은 돈을 증빙하는 간이영수증', keys: ['memo'] }
};
var DOC_ORDER = ['quote', 'order', 'delivery', 'confirm', 'statement', 'invoice', 'receipt'];
function docT(q){ return DOCS[(q && q.type) || 'quote'] || DOCS.quote; }
function allow(q, key){ var k = docT(q).keys; return k === 'all' ? (key !== 'due' && key !== 'inspect') : k.indexOf(key) >= 0; }
function stLabel(q){ var st = effStatus(q); return st === 'approved' ? docT(q).done : STATUS[st]; }

/* ---------- 상태 ---------- */
var S = BQ.S = {
  cfg: null, lib: null, quotes: null, customers: null, cur: null
};
function loadAll(){
  var c = LS.get('cfg', null);
  S.cfg = c ? merge(clone(DEFAULT_CFG), c) : clone(DEFAULT_CFG);
  S.lib = LS.get('lib', null) || clone(BQ.DEMO ? DEMO_LIB : DEFAULT_LIB);
  S.quotes = LS.get('quotes', []);
  S.customers = LS.get('customers', []);
  S.ownerKey = LS.get('owner', '') || (function(){ var k = uid(24); LS.set('owner', k); return k; })();
  S.inbox = LS.get('inbox', []);
  S.admin = LS.get('admin', '');
  /* 설치 때 넣은 업체 데이터: 이 기기에 아직 아무것도 없을 때 한 번 채움 */
  if (!c && BQ.SEED && BQ.SEED.cfg){ S.cfg = merge(clone(DEFAULT_CFG), clone(BQ.SEED.cfg)); S.cfg.card.cid = ''; saveCfg(); if (BQ.SEED.lib){ S.lib = clone(BQ.SEED.lib); saveLib(); } }
  /* 체험용 데모: 견적 조건 예시는 사이트 제작에 맞춤 */
  if (!c && BQ.DEMO) merge(S.cfg.def, clone(DEMO_DEF));
  /* 명함 섹션: 새로 생긴 섹션은 뒤에 붙임 */
  var have = S.cfg.card.secs.map(function(x){ return x.k; });
  DEFAULT_CFG.card.secs.forEach(function(x){ if (have.indexOf(x.k) < 0) S.cfg.card.secs.push(clone(x)); });
}
function saveInbox(){ LS.set('inbox', S.inbox); }
function merge(base, over){
  for (var k in over){
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], over[k]);
    else base[k] = over[k];
  }
  return base;
}
function saveCfg(){ LS.set('cfg', S.cfg); }
function saveLib(){ LS.set('lib', S.lib); }
function saveQuotes(){ LS.set('quotes', S.quotes); }

function nextNo(type){
  var d = today().replace(/-/g, '');
  if (S.cfg.seq.date !== d){ S.cfg.seq.date = d; S.cfg.seq.n = 0; }
  S.cfg.seq.n++; saveCfg();
  return (DOCS[type] || DOCS.quote).pre + '-' + d + '-' + pad(S.cfg.seq.n);
}

function newItem(src){
  src = src || {};
  return { id: uid(8), name: src.name || '', spec: src.spec || '', unit: src.unit || '식', qty: src.qty != null ? src.qty : 1, price: src.price || 0, note: src.note || '', opt: false, on: true, area: !!src.area, w: '', h: '', loss: 0, libId: src.libId || src.id || '' };
}
function newQuote(type){
  var d = S.cfg.def, t = today();
  type = DOCS[type] ? type : 'quote';
  return {
    id: uid(10), type: type, no: nextNo(type), status: 'draft', ver: 1, created: Date.now(), updated: Date.now(),
    date: t, validDays: type === 'quote' ? d.validDays : 0, due: '',
    cust: { name: '', phone: '', email: '', address: '', site: '', bizNo: '', ceo: '', bizType: '', bizItem: '', manager: '' },
    inspect: type === 'order' ? '납품 즉시 수량·외관 검사, 이상 시 3일 이내 통보' : '',
    title: '',
    plans: [ { name: '기본안', sections: [ { name: '', items: [ newItem({ name: '' }) ] } ] } ],
    plan: 0,
    surch: [], fees: [], disc: { type: 'amt', value: 0 },
    vat: d.vat, round: d.round, roundMode: d.roundMode,
    overhead: d.overhead, profit: d.profit,
    period: { start: '', end: '', days: '', workers: '' },
    pay: { deposit: d.deposit, middle: d.middle, balance: d.balance, memo: d.payMemo },
    warranty: { term: d.warranty, scope: d.warrantyScope, excl: d.warrantyExcl },
    scopeIn: d.scopeIn, scopeOut: d.scopeOut, materials: d.materials, change: d.change, cancel: d.cancel, siteCond: d.siteCond, tax: d.tax, memo: d.memo,
    photos: [],
    share: null
  };
}

/* ---------- 금액 계산 ---------- */
function itemQty(it){
  if (it.area && (num(it.w) > 0 || num(it.h) > 0)){
    var q = num(it.w) * num(it.h) * (1 + num(it.loss) / 100);
    return Math.round(q * 100) / 100;
  }
  return num(it.qty);
}
function itemAmt(it){ return Math.round(itemQty(it) * num(it.price)); }
function calc(q, planIdx, optSel){
  var plan = q.plans[planIdx == null ? (q.plan || 0) : planIdx] || q.plans[0];
  var items = 0, secs = [];
  plan.sections.forEach(function(sec, si){
    var sub = 0;
    sec.items.forEach(function(it){
      var on = it.opt ? (optSel && optSel[it.id] != null ? !!optSel[it.id] : it.on !== false) : true;
      if (on) sub += itemAmt(it);
    });
    secs.push(sub); items += sub;
  });
  var overhead = Math.round(items * num(q.overhead) / 100);
  var profit = Math.round((items + overhead) * num(q.profit) / 100);
  var surch = 0, surchList = [];
  (q.surch || []).forEach(function(s){ var v = s.type === 'pct' ? Math.round(items * num(s.value) / 100) : num(s.value); surch += v; surchList.push({ name: s.name, amt: v, label: s.type === 'pct' ? s.value + '%' : '' }); });
  var fees = 0; (q.fees || []).forEach(function(f){ fees += num(f.value); });
  var gross = items + overhead + profit + surch + fees;
  var disc = q.disc && num(q.disc.value) ? (q.disc.type === 'pct' ? Math.round(gross * num(q.disc.value) / 100) : num(q.disc.value)) : 0;
  var base = gross - disc;
  var supply, vat, total, unit = num(q.round) || 1, adj = 0;
  function rnd(v){ return q.roundMode === 'round' ? Math.round(v / unit) * unit : Math.floor(v / unit) * unit; }
  if (q.vat === 'include'){
    total = base; var t2 = rnd(total); adj = t2 - total; total = t2;
    supply = Math.round(total / 1.1); vat = total - supply;
  } else if (q.vat === 'exempt'){
    supply = base; vat = 0; total = rnd(base); adj = total - base; supply = total;
  } else {
    supply = base; vat = Math.floor(supply * 0.1); var t3 = supply + vat; total = rnd(t3); adj = total - t3;
  }
  var p = q.pay || {}, dep = Math.round(total * num(p.deposit) / 100), mid = Math.round(total * num(p.middle) / 100);
  return { items: items, secs: secs, overhead: overhead, profit: profit, surch: surch, surchList: surchList, fees: fees, disc: disc, base: base, supply: supply, vat: vat, total: total, adj: adj,
    pay: { deposit: dep, middle: mid, balance: total - dep - mid } };
}

/* ---------- 서버(GAS) 호출 ---------- */
function api(action, data){
  if (!BQ.GAS) return Promise.reject(new Error('서버 주소가 설정되지 않았습니다'));
  var body = Object.assign({ action: action }, data || {});
  return fetch(BQ.GAS, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
    .then(function(r){ return r.json(); })
    .then(function(j){ if (!j.ok) throw new Error(j.error || '서버 오류'); return j.data; });
}

/* ---------- 이미지 줄이기 (위치정보 제거) ---------- */
function shrinkImage(file, max, quality, type){
  max = max || 1400; quality = quality || 0.72;
  return new Promise(function(res, rej){
    var fr = new FileReader();
    fr.onload = function(){
      var img = new Image();
      img.onload = function(){
        var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
        var x = c.getContext('2d');
        if (type !== 'image/png'){ x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
        x.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL(type || 'image/jpeg', quality));
      };
      img.onerror = function(){ rej(new Error('이미지를 읽지 못했습니다')); };
      img.src = fr.result;
    };
    fr.onerror = function(){ rej(new Error('파일을 읽지 못했습니다')); };
    fr.readAsDataURL(file);
  });
}

/* ---------- 상태 이름 ---------- */
var STATUS = { draft: '작성 중', sent: '보냄', opened: '열람', approved: '승인', change: '수정 요청', rejected: '거절', expired: '만료' };
function effStatus(q){
  var st = q.status || 'draft';
  if ((st === 'sent' || st === 'opened') && (q.type || 'quote') === 'quote' && q.validDays && addDays(q.date, q.validDays) < today()) return 'expired';
  return st;
}

BQ.u = { esc: esc, bare: bare, uid: uid, num: num, won: won, today: today, addDays: addDays, fmtDate: fmtDate, clone: clone, getPath: getPath, setPath: setPath, korAmount: korAmount, pad: pad, grp: grp, fmtAt: fmtAt };
BQ.LS = LS; BQ.IDB = IDB; BQ.loadAll = loadAll; BQ.saveCfg = saveCfg; BQ.saveLib = saveLib; BQ.saveQuotes = saveQuotes;
BQ.newQuote = newQuote; BQ.newItem = newItem; BQ.calc = calc; BQ.itemQty = itemQty; BQ.itemAmt = itemAmt;
BQ.DOCS = DOCS; BQ.DOC_ORDER = DOC_ORDER; BQ.docT = docT; BQ.allow = allow; BQ.stLabel = stLabel; BQ.nextNo = nextNo;
BQ.api = api; BQ.saveInbox = saveInbox; BQ.merge = merge; BQ.shrinkImage = shrinkImage; BQ.STATUS = STATUS; BQ.effStatus = effStatus; BQ.DEFAULT_CFG = DEFAULT_CFG;
})();

/* 바로 견적 - 화면 공통 */
(function(){
'use strict';
var BQ = window.BQ, u = BQ.u, esc = u.esc;

var CSS = [
':root{--c:#24425f;--c2:rgba(36,66,95,.10);--bg:#f7f4ee;--card:#fdfbf7;--raised:#efe9df;--ink:#1f1b16;--ink2:#3a332b;--sub:#5e554a;--mut:#7b7266;--line:rgba(31,27,22,.10);--line2:rgba(31,27,22,.06);--ok:#2f6b3f;--warn:#8a5a00;--bad:#b3261e;--seal:#b5452f;--r:12px;--ease:cubic-bezier(.22,1,.36,1)}',
'*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
'html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;font-size:15px;line-height:1.6;word-break:keep-all;overflow-wrap:break-word;font-variant-numeric:tabular-nums}',
'button,input,select,textarea{font:inherit;color:inherit}',
'a{color:var(--c)}',
':focus-visible{outline:2px solid var(--c);outline-offset:2px}',
'#bq{min-height:100vh;padding-bottom:96px}',
'.wrap{max-width:760px;margin:0 auto;padding:12px}',
'.wrap.wide{max-width:1200px}',
'.demobar{display:flex;align-items:center;justify-content:center;gap:12px;min-height:32px;padding:4px 12px;background:var(--ink);color:#e9e3d8;font-size:12.5px}',
'.demobar a,.demobar button{color:#fff;background:none;border:0;padding:0;font-size:12.5px;font-weight:500;text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
'.top{position:sticky;top:0;z-index:20;background:rgba(247,244,238,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}',
'.top .ti{display:flex;align-items:center;gap:8px;height:56px;padding:0 12px;max-width:1200px;margin:0 auto}',
'.top .ti.n{max-width:760px}',
'.nav{display:none;gap:4px;margin-left:16px}',
'.nav a{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:8px;color:var(--sub);text-decoration:none;font-weight:500;font-size:14.5px;transition:background-color .15s var(--ease),color .15s var(--ease)}',
'.nav a:hover{background:var(--raised);color:var(--ink)}',
'.nav a svg{width:18px;height:18px}',
'.nav a.on{color:var(--ink);background:var(--raised)}',
'.nb{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:600;line-height:1}',
'.nb[hidden]{display:none}',
'.tabbar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:grid;grid-template-columns:repeat(5,1fr);background:rgba(253,251,247,.97);backdrop-filter:blur(8px);border-top:1px solid var(--line);padding:4px 4px calc(4px + env(safe-area-inset-bottom))}',
'.tabbar a{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:52px;color:var(--mut);text-decoration:none;font-size:11.5px;font-weight:500}',
'.tabbar a svg{width:22px;height:22px}',
'.tabbar a.on{color:var(--ink)}',
'.tabbar a.plus span.pl{display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--c);color:var(--con,#fff)}',
'.tabbar a.plus span.pl svg{width:22px;height:22px}',
'.tabbar a .nb{position:absolute;top:4px;left:calc(50% + 6px)}',
'@media (min-width:900px){.nav{display:flex}.tabbar{display:none}#bq.tb{padding-bottom:40px}.dim{align-items:center}.sheet{border-radius:16px;max-height:84vh;padding-bottom:16px}.sheet .grab{visibility:hidden}.sh-top{cursor:default}}',
'.top h1,.top .tt{flex:1;margin:0;font-size:17px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.brand{display:flex;align-items:center;gap:8px;font-weight:600;font-size:16px;color:var(--ink);text-decoration:none;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.brand i{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:6px;background:var(--c);color:var(--con,#fff);font-style:normal;font-size:13px;font-weight:500;flex:none;overflow:hidden}',
'.brand i img{width:100%;height:100%;object-fit:cover}',
'.ib{display:inline-grid;place-items:center;width:40px;height:40px;border:0;border-radius:8px;background:transparent;cursor:pointer;color:var(--ink);transition:background-color .15s var(--ease)}',
'.ib:hover,.ib:active{background:var(--raised)}',
'svg.i{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.ib svg,.btn svg,.chip svg,.ico svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.card{background:var(--card);border-radius:var(--r);padding:20px;margin-bottom:16px;border:1px solid var(--line)}',
'.card h2{margin:0 0 12px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}',
'.card h2 svg{color:var(--sub)}',
'.card h2 .sp{flex:1}',
'.hint{font-size:13px;color:var(--sub);margin:4px 0 0}',
'.fld{display:block;margin-bottom:12px}',
'.fld>span{display:block;font-size:15px;font-weight:500;color:var(--ink2);margin-bottom:6px}',
'.in{width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid var(--line);border-radius:8px;background:#fff;outline:none;font-size:16px;transition:border-color .15s var(--ease),box-shadow .15s var(--ease)}',
'textarea.in{height:auto;min-height:44px;padding:10px 12px;resize:none;overflow:hidden;line-height:1.6}',
'.in:placeholder-shown{border-color:rgba(31,27,22,.34)}',
'.in:focus{border-color:var(--c);box-shadow:0 0 0 3px var(--c2)}',
'.in[readonly]{background:var(--raised)}',
'.row{display:flex;gap:8px}.row>*{flex:1;min-width:0}',
'.btn{text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;padding:0 16px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color .15s var(--ease),border-color .15s var(--ease),transform .12s var(--ease)}',
'.btn:hover{background:var(--raised)}',
'.btn:active{transform:scale(.98)}',
'.btn.pri{background:var(--c);border-color:var(--c);color:var(--con,#fff)}',
'.btn.pri:hover{background:var(--c);opacity:.92}',
'.btn.ghost{background:transparent;border-color:transparent;color:var(--c)}',
'.btn.ghost:hover{background:var(--c2)}',
'.btn.sm{height:36px;padding:0 12px;font-size:14px;border-radius:6px}',
'.btn.full{width:100%}',
'.btn:disabled{opacity:.5}',
'.chips{display:flex;flex-wrap:wrap;gap:8px}',
'.chip{display:inline-flex;align-items:center;gap:4px;height:32px;padding:0 12px;border-radius:6px;border:1px solid var(--line);background:var(--card);font-size:14px;cursor:pointer;transition:background-color .15s var(--ease)}',
'.chip:hover{background:var(--raised)}',
'.chip.on{background:var(--ink);border-color:var(--ink);color:#fff}',
'.swc{display:inline-block;width:16px;height:16px;border-radius:4px}',
'.seg{display:flex;background:var(--raised);border-radius:8px;padding:4px}',
'.seg button{flex:1;height:36px;border:0;border-radius:6px;background:transparent;font-size:14px;font-weight:500;color:var(--sub);cursor:pointer}',
'.seg button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.05)}',
'.it{border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:8px;background:#fff}',
'.it.off{opacity:.55}',
'.it .hd{display:flex;align-items:flex-start;gap:8px}',
'.it .nm{flex:1;min-width:0;border:0;outline:0;font-size:16px;font-weight:500;padding:2px 0;background:transparent}',
'.it .nm::placeholder{color:var(--mut);font-weight:400}',
'.it .ln{display:grid;grid-template-columns:minmax(0,1fr) 56px minmax(0,1.3fr);gap:8px;margin-top:8px}',
'.it .ln .in{height:40px;font-size:15px;padding:0 8px;text-align:right}',
'.it .ln .in.u{text-align:center}',
'.it .ft{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:13px;color:var(--sub);min-width:0}',
'.it .amt{margin-left:auto;font-weight:600;color:var(--ink);font-size:15px;white-space:nowrap}',
'.it .more{display:none;margin-top:8px}.it.open .more{display:block}',
'.sec{margin-bottom:8px}',
'.sec .sh{display:flex;align-items:center;gap:8px;margin:8px 0}',
'.sec .sh .in{height:36px;font-weight:500}',
'.add{display:grid;grid-template-columns:minmax(0,1fr) 44px 44px;gap:8px;margin-top:4px}',
'.add .btn{padding:0;width:44px}',
'.sum{display:grid;grid-template-columns:1fr auto;gap:4px 12px;font-size:14px}',
'.sum b{text-align:right;font-weight:500}',
'.sum .tot{font-size:17px;font-weight:600;padding-top:8px;border-top:1px solid var(--line);margin-top:4px}',
'.bar{position:fixed;left:0;right:0;bottom:0;z-index:30;background:var(--card);border-top:1px solid var(--line);padding:12px 12px calc(12px + env(safe-area-inset-bottom))}',
'.bar .in2{max-width:736px;margin:0 auto;display:flex;align-items:center;gap:8px}',
'.bar .in2.wide{max-width:1176px}',
'.bar .tt{flex:1;min-width:0}',
'.bar .tt small{display:block;font-size:12px;color:var(--sub)}',
'.bar .tt strong{font-size:19px;font-weight:600}',
'.list .li{display:flex;gap:12px;align-items:center;padding:12px 4px;border-bottom:1px solid var(--line);cursor:pointer;transition:background-color .15s var(--ease)}',
'.list .li:hover{background:var(--line2)}',
'.list .li:last-child{border-bottom:0}',
'.li .m{flex:1;min-width:0}',
'.li .t{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.li .s{font-size:13px;color:var(--sub)}',
'.li .r{text-align:right;font-weight:500;white-space:nowrap}',
'.badge{display:inline-block;padding:0 6px;border-radius:4px;font-size:12px;font-weight:500;line-height:20px;background:var(--raised);color:var(--sub)}',
'.b-sent{background:var(--c2);color:var(--c)}.b-opened{background:#f3e8cf;color:#7a5200}.b-approved{background:#e2eddf;color:var(--ok)}.b-change{background:#f5e2d6;color:#8f3f12}.b-rejected{background:#f6dedb;color:var(--bad)}.b-expired{background:var(--raised);color:var(--mut)}',
'.photos{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
'.ph{position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;background:var(--raised)}',
'.ph img{width:100%;height:100%;object-fit:cover;display:block}',
'.ph .tg{position:absolute;left:6px;top:6px;background:rgba(20,17,13,.6);color:#fff;font-size:11px;padding:0 6px;border-radius:4px}',
'.ph .x{position:absolute;right:4px;top:4px;width:28px;height:28px;border-radius:14px;border:0;background:rgba(20,17,13,.55);color:#fff;display:grid;place-items:center}',
'.ph .x svg{width:14px;height:14px;stroke:#fff;stroke-width:2;fill:none}',
'.phadd svg.i{width:24px;height:24px}',
'.phadd{display:grid;place-items:center;align-content:center;gap:4px;aspect-ratio:1;border-radius:8px;border:1.5px dashed rgba(31,27,22,.22);color:var(--sub);font-size:13px;cursor:pointer;text-align:center}',
'.toast{position:fixed;left:50%;bottom:100px;transform:translateX(-50%);z-index:100;background:var(--ink);color:#fff;padding:10px 16px;border-radius:8px;font-size:14px;max-width:90%;box-shadow:0 8px 24px rgba(0,0,0,.12)}',
'.dim{position:fixed;inset:0;z-index:60;background:rgba(20,17,13,.42);display:flex;align-items:flex-end;justify-content:center}',
'.sheet{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:var(--card);border-radius:16px 16px 0 0;padding:8px 16px calc(16px + env(safe-area-inset-bottom))}',
'.sheet{transition:transform .2s var(--ease)}',
'.sh-top{position:sticky;top:-8px;z-index:3;margin:-8px -16px 4px;padding:10px 16px 6px;background:var(--card);display:flex;justify-content:center;touch-action:none;cursor:grab}',
'.sheet .grab{width:44px;height:5px;border-radius:3px;background:rgba(31,27,22,.22);margin:2px auto 4px}',
'.sh-x{position:absolute;right:8px;top:4px;width:40px;height:40px;border:0;border-radius:20px;background:transparent;color:var(--sub);display:grid;place-items:center;cursor:pointer}',
'.sh-x:hover{background:var(--raised)}.sh-x svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.75;stroke-linecap:round}',
'.sheet>h3:first-of-type{padding-right:36px}',
'.sheet h3{margin:4px 0 12px;font-size:17px;font-weight:600}',
'.opt{display:flex;align-items:center;gap:12px;width:100%;padding:12px 4px;border:0;border-bottom:1px solid var(--line);background:transparent;text-align:left;cursor:pointer;font-size:15px}',
'.opt:last-child{border-bottom:0}',
'.opt .ico{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--raised);color:var(--ink)}',
'.opt small{display:block;color:var(--sub);font-size:12.5px}',
'.empty{text-align:center;color:var(--sub);padding:28px 8px;font-size:14px}',
'.tabs{display:flex;gap:4px;overflow-x:auto;padding:2px 0 8px}',
'.tabs button{flex:none;height:32px;padding:0 12px;border-radius:6px;border:1px solid var(--line);background:var(--card);font-size:14px;cursor:pointer}',
'.tabs button.on{background:var(--ink);border-color:var(--ink);color:#fff}',
'.sw{position:relative;width:44px;height:26px;flex:none}',
'.sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}',
'.sw i{position:absolute;inset:0;border-radius:13px;background:rgba(31,27,22,.18);transition:background-color .15s var(--ease)}',
'.sw i:after{content:"";position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:10px;background:#fff;transition:transform .15s var(--ease)}',
'.sw input:checked+i{background:var(--c)}.sw input:checked+i:after{transform:translateX(18px)}',
'.sw input:focus-visible+i{outline:2px solid var(--c);outline-offset:2px}',
'.tgl{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--line)}',
'.tgl:last-child{border-bottom:0}.tgl .m{flex:1}',
'.doc-wrap{background:var(--raised);padding:12px;overflow:hidden;border-radius:10px}',
'.doc-scale{transform-origin:0 0}',
'.muted{color:var(--sub)}',
'.kv{display:grid;grid-template-columns:96px 1fr;gap:8px 12px;font-size:14px}.kv dt{color:var(--sub)}.kv dd{margin:0}',
'.search{position:relative;min-width:0}.search .in{padding-left:36px}.search svg{position:absolute;left:12px;top:13px;width:18px;height:18px;stroke:var(--mut);fill:none;stroke-width:1.5;pointer-events:none}',
'.sugg{border:1px solid var(--line);border-radius:8px;margin-top:4px;max-height:240px;overflow:auto;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.06)}',
'.sugg button{display:flex;width:100%;gap:8px;align-items:center;padding:10px 12px;border:0;border-bottom:1px solid var(--line);background:#fff;text-align:left;cursor:pointer}',
'.sugg button:hover{background:var(--line2)}',
'.sugg button:last-child{border-bottom:0}.sugg .p{margin-left:auto;color:var(--sub);font-size:13px;white-space:nowrap}',
'.star{color:#a8791d}',
'.sh2{margin:16px 0 12px;display:flex;align-items:baseline;gap:8px}.sh2 h3{margin:0;font-size:16px;font-weight:600}.sh2 small{color:var(--sub);font-size:13px}',
'.dgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}',
'.blankedit{margin:0 0 12px}.blankedit .btn{width:100%;justify-content:center}.blankrows{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:14px}.blankrows>span{color:var(--sub)}.blankrows b{min-width:28px;text-align:center;font-weight:600;font-variant-numeric:tabular-nums}.blankrows .ib{width:36px;height:36px;border:1px solid var(--line);border-radius:8px}.blankrows .sp{flex:1}.blankrows .btn{height:36px}',
'.dzoom{min-width:0;max-width:100%;overflow:hidden}.dzoom .doc-wrap{overflow:auto;-webkit-overflow-scrolling:touch;max-width:100%}.dzoom .doc-scale{width:794px}',
'#bq-doc.fillable .fc{outline:none;cursor:text;caret-color:#24425f;min-height:1.2em}#bq-doc.fillable span.fc{display:inline-block;min-width:24px;vertical-align:bottom}#bq-doc.fillable .fc:empty{min-height:18px}#bq-doc.fillable .fc:hover{background-color:rgba(36,66,95,.05)}#bq-doc.fillable .fc:focus{background-color:rgba(36,66,95,.08);box-shadow:inset 0 0 0 1.5px rgba(36,66,95,.45)}',
'.fillmode{margin:0 0 12px}.fillmode button{flex:1}',
'.swmode{display:flex}.swmode button{flex:1}',
'.dmode{margin:0 0 12px;padding:4px;border-radius:12px}.dmode button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;font-size:15.5px;border-radius:9px}.dmode button svg{width:18px;height:18px}',
'.dlist{background:var(--card);border-radius:16px;border:1px solid var(--line);overflow:hidden}',
'.dli{display:flex;align-items:center;gap:14px;width:100%;min-height:64px;padding:10px 16px;border:0;border-top:1px solid var(--line2);background:transparent;color:var(--ink);text-align:left;cursor:pointer;transition:background-color .15s var(--ease)}.dli:first-child{border-top:0}.dli:hover{background:var(--raised)}.dli:active{background:var(--raised)}',
'.dli .di{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:var(--raised);color:var(--ink2);flex:none}.dli .di svg{width:22px;height:22px}.dli b{flex:1;font-size:17px;font-weight:500}.dli>svg{width:18px;height:18px;color:var(--mut)}',
'.dcards .dlist{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:transparent;border:0;border-radius:0;overflow:visible}.dcards .dli,.dcards .dli:first-child{flex-direction:column;justify-content:center;gap:8px;min-height:96px;padding:14px 6px;border:1px solid var(--line);border-radius:14px;background:var(--card);text-align:center}.dcards .dli b{flex:none;font-size:14.5px;line-height:1.3;word-break:keep-all}.dcards .dli>svg{display:none}',
'@media (max-width:340px){.dcards .dlist{grid-template-columns:repeat(2,1fr)}}',
'.blankrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:4px;font-size:15px}',
'.blankrow>span{display:inline-flex;align-items:center;gap:4px;color:var(--sub);margin-right:2px}.blankrow>span svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.5}',
'.blankrow a{padding:8px 14px;border:1px solid var(--line);border-radius:10px;color:var(--ink2);text-decoration:none;background:var(--card)}.blankrow a:hover{border-color:var(--c);color:var(--c)}',
'.blankseg{overflow-x:auto;margin:8px 0 6px;scrollbar-width:none}.blankseg button{flex:none;white-space:nowrap}',
'.dcard{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:16px;border-radius:var(--r);border:1px solid var(--line);background:var(--card);text-align:left;cursor:pointer;min-height:112px;transition:background-color .15s var(--ease),border-color .15s var(--ease)}',
'.dcard:hover{background:#fff;border-color:rgba(31,27,22,.18)}',
'.dcard:active{transform:scale(.98)}',
'.dcard .di{display:grid;place-items:center;width:24px;height:24px;margin-bottom:4px;color:var(--sub)}',
'.dcard .di svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.dcard b{font-size:15px;font-weight:500}.dcard span{font-size:12.5px;color:var(--sub);line-height:1.5}',
'.dcard.wide{grid-column:1/3;flex-direction:row;align-items:center;min-height:auto;gap:12px}.dcard.wide .di{margin:0}.dcard.wide .tx{flex:1;display:flex;flex-direction:column;gap:2px}',
'.flow{display:flex;align-items:center;gap:4px;overflow-x:auto;padding:4px 0 2px;font-size:12.5px;color:var(--sub);scrollbar-width:none}',
'.flow span{flex:none;padding:4px 8px;border-radius:6px;background:var(--card);border:1px solid var(--line);color:var(--ink);font-weight:500}',
'.flow svg{width:14px;height:14px;flex:none;stroke:var(--mut);fill:none;stroke-width:1.5}',
'.faq details{background:var(--card);border:1px solid var(--line);border-radius:10px;margin-bottom:8px}',
'.faq summary{list-style:none;cursor:pointer;padding:12px 40px 12px 16px;font-weight:500;font-size:14.5px;position:relative}',
'.faq summary::-webkit-details-marker{display:none}',
'.faq summary:after{content:"";position:absolute;right:16px;top:50%;width:8px;height:8px;border-right:1.5px solid var(--sub);border-bottom:1.5px solid var(--sub);transform:translateY(-70%) rotate(45deg)}',
'.faq details[open] summary:after{transform:translateY(-30%) rotate(225deg)}',
'.faq details p{margin:0;padding:0 16px 16px;font-size:14px;color:var(--sub);line-height:1.7}',
'.tchips{display:flex;gap:8px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}.tchips .chip{flex:none}',
'details.more{margin:-4px 0 12px;border:1px dashed rgba(31,27,22,.18);border-radius:8px;padding:0 12px}',
'details.more summary{cursor:pointer;padding:10px 0;font-size:13.5px;color:var(--c);font-weight:500}',
'details.more[open]{padding-bottom:4px}',
'.kvline{display:flex;gap:12px;align-items:baseline;padding:10px 12px;margin-bottom:12px;border-radius:8px;background:var(--raised);font-size:14px}.kvline span{color:var(--sub);flex:none;font-size:13px}',
'.dtype{display:inline-block;font-size:12px;font-weight:500;color:var(--sub);margin-right:6px}',
'.stat{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}',
'.stat div{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px}',
'.stat small{display:block;color:var(--sub);font-size:12px}.stat b{font-size:16px;font-weight:600}',
'.mini-card{display:flex;align-items:center;gap:12px;margin-top:12px;padding:12px;border-radius:10px;background:var(--raised);color:var(--ink);text-decoration:none}',
'.mini-card img,.mini-card i{width:44px;height:44px;border-radius:8px;object-fit:cover;flex:none;display:grid;place-items:center;background:var(--c);color:var(--con,#fff);font-style:normal;font-weight:500}',
'.mini-card span{flex:1;min-width:0}.mini-card b{display:block;font-weight:500}.mini-card b small{color:var(--sub);font-weight:400}.mini-card span>small{color:var(--sub);font-size:12.5px}',
'ol.steps{margin:0;padding-left:20px}ol.steps li{margin-bottom:12px}ol.steps b{display:block;font-weight:500}ol.steps span{font-size:13.5px;color:var(--sub)}',
/* 사이트 바닥글 */
'.sfoot{max-width:1200px;margin:32px auto 0;padding:24px 16px 32px;border-top:1px solid var(--line);font-size:13px;color:var(--sub)}',
'.sfoot nav{display:flex;flex-wrap:wrap;gap:8px 20px;margin-bottom:12px}',
'.sfoot nav a{color:var(--ink2);text-decoration:none}.sfoot nav a:hover{text-decoration:underline;text-underline-offset:3px}',
'.sfoot nav a.pv{font-weight:600;color:var(--ink)}',
'.pg-dark .sfoot{color:#b1a99c;border-color:rgba(255,255,255,.12)}.pg-dark .sfoot nav a,.pg-dark .sfoot nav a.pv{color:#eeeae2}.pg-dark .sfoot .co,.pg-dark .sfoot .mk,.pg-dark .sfoot .mk a,.pg-dark .sfoot .mk small{color:#968f84}.pg-dark .sfoot .mk b{color:#eeeae2}.pg-dark .sfoot .mk{border-color:rgba(255,255,255,.08)}',
'.sfoot .co{line-height:1.8;font-size:12.5px;color:var(--mut)}',
'.sfoot .mk{display:flex;align-items:center;gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid var(--line2);font-size:12px;color:var(--mut)}.sfoot .mk a{display:flex;flex-direction:column;gap:2px;color:var(--ink2);text-decoration:none}.sfoot .mk b{font-size:16px;font-weight:600;letter-spacing:-.01em;color:var(--ink)}.sfoot .mk small{font-size:12px;color:var(--mut)}.sfoot .mk a:hover b{text-decoration:underline;text-underline-offset:3px}',
/* 홈 (사장님) */
'.hgrid{padding-top:4px}',
'.hl{margin-bottom:4px}',
'.hr{padding-top:8px}',
'.ohead{display:flex;align-items:flex-end;gap:12px;margin:8px 0 16px}.ohead h2{flex:1;margin:0;font-size:22px;font-weight:600;line-height:1.35}.ohead small{display:block;font-size:13px;color:var(--sub);font-weight:400}',
'.kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:16px}',
'.kpi{display:block;background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 16px;color:var(--ink);text-decoration:none;transition:background-color .15s var(--ease)}',
'a.kpi:hover{background:#fff}',
'.kpi small{display:flex;align-items:center;gap:6px;color:var(--sub);font-size:12.5px}',
'.kpi b{display:block;font-size:24px;font-weight:600;line-height:1.35;margin-top:2px}',
'.kpi em{display:block;font-style:normal;font-size:12px;color:var(--mut)}',
'.kpi.hot b{color:var(--c)}',
'.tools .dgrid{margin-bottom:12px}.tools{margin-bottom:16px}',
'.tour{background:#fff;border-color:rgba(36,66,95,.14)}.tour ol{list-style:none;counter-reset:t;margin:0;padding:0}.tour li{counter-increment:t;position:relative;padding:5px 0 5px 32px;font-size:14.5px;line-height:1.6}.tour li::before{content:counter(t);position:absolute;left:0;top:6px;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:rgba(36,66,95,.08);color:var(--c);font-size:12.5px;font-weight:600}.tour h2 svg{color:var(--c)}',
'.edg #ed{min-width:0}.lpv{display:none}',
'.lpv-h{display:flex;align-items:center;gap:6px;font-weight:500;font-size:14px;margin:0 0 8px;color:var(--sub)}.lpv-h svg{width:18px;height:18px}.lpv-h .sp{flex:1}',
'@media (max-width:899px){.hgrid{display:flex;flex-direction:column}.hr{order:-1}.hl{margin-top:0}.hl .vc-r{display:none}}',
'@media (min-width:900px){',
' .hgrid{display:grid;grid-template-columns:400px minmax(0,1fr);gap:32px;align-items:start;padding-top:20px}',
' .hl{position:sticky;top:72px;max-height:calc(100vh - 84px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(31,27,22,.28) transparent;padding:0 6px 24px 2px}',
' .hl::-webkit-scrollbar{width:8px}.hl::-webkit-scrollbar-thumb{background:rgba(31,27,22,.24);border-radius:4px}.hl::-webkit-scrollbar-track{background:transparent}',
' .hl .vc-docs-s{display:none}',
' .hr{padding-top:0}',
' .kpis{grid-template-columns:repeat(4,1fr)}',
' .dgrid{grid-template-columns:repeat(4,1fr)}.dcard.wide{grid-column:1/3}',
' .stat b{font-size:18px}',
' .dgrid2{display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:28px;align-items:start}',
' .dgrid2 .dgrid{grid-template-columns:1fr 1fr}.dgrid2 .dcard.wide{grid-column:1/3}',
'}',
'@media (min-width:1100px){.edg{display:grid;grid-template-columns:minmax(0,1fr) 500px;gap:24px;align-items:start}.lpv{display:block;position:sticky;top:72px;max-height:calc(100vh - 160px);overflow:auto;scrollbar-width:thin}}',
'@media (prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important;animation:none!important}}',
'@media print{body *{visibility:hidden}#bq-print,#bq-print *{visibility:visible}#bq-print{position:absolute;left:0;top:0}}'
].join('\n');

var ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M12 3v12M7 8l5-5 5 5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>',
  pdf: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  sms: '<path d="M4 5h16v11H9l-5 4z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  box: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
  building: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16M15 9h4a1 1 0 0 1 1 1v11M3 21h18M8 8h3M8 12h3M8 16h3"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V8M7 13l5-5 5 5M5 4h14"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  d_quote: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h4"/>',
  d_order: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  d_delivery: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  d_confirm: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/>',
  d_statement: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 9v11"/>',
  d_invoice: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8.5 14h6M12 11l3 3-3 3"/>',
  d_receipt: '<path d="M5 3h14v18l-3.5-2L12 21l-3.5-2L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  zap: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  kakao: '<path d="M12 4C7 4 3 7.1 3 11c0 2.5 1.7 4.7 4.2 6l-.9 3.3c-.1.3.3.6.6.4l3.9-2.6c.4 0 .8.1 1.2.1 5 0 9-3.1 9-7S17 4 12 4z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  userplus: '<circle cx="10" cy="8" r="4"/><path d="M3 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5M19 8v6M16 11h6"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2M16 16h2v2"/>',
  inbox: '<path d="M4 13l2.5-8h11L20 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M15 10h3.5M15 13.5h3.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h11v4"/><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M16 14.5h.01"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.5 5.3 3.5 8.5s-1.1 6-3.5 8.5c-2.4-2.5-3.5-5.3-3.5-8.5s1.1-6 3.5-8.5z"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3z"/><path d="M14.5 6.5L17 4l3 3-2.5 2.5"/>',
  blog: '<path d="M5 4h9l5 5v11H5z"/><path d="M14 4v5h5M8.5 13h7M8.5 16.5h4.5"/>',
  bag: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  social: '<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="M8.2 10.9l7.1-3.8M8.2 13.1l7.1 3.8"/>',
  insta: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><path d="M16.8 7.2h.01"/>',
  arrowup: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowdown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16l4-5 3 3 5-7"/>',
  palette: '<circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="15.5" cy="10" r="1"/><path d="M12 20.5a2 2 0 0 1 0-4h1.5a2 2 0 0 0 0-4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  minus: '<path d="M5 12h14"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7h-3"/><path d="M7 14h10v7H7z"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  stamp: '<circle cx="12" cy="10" r="5"/><path d="M9 15v2h6v-2M5 20h14"/>'
};
/* 글상자 높이를 내용에 맞추기 */
function grow(el){ if (!el || el.tagName !== 'TEXTAREA') return; el.style.height = 'auto'; el.style.height = (el.scrollHeight + 2) + 'px'; }
function growAll(root){ (root || document).querySelectorAll('textarea.in').forEach(grow); }
document.addEventListener('input', function(e){ grow(e.target); dashFmt(e.target); groupNum(e.target); }, true);
/* 빈 입력칸 표시: 안내 문구가 없는 칸도 :placeholder-shown 이 걸리게 빈칸 하나를 넣음 */
function markEmpty(root){ (root || document).querySelectorAll('input.in:not([placeholder]),textarea.in:not([placeholder])').forEach(function(i){ if (/^(text|tel|email|url|search|number|)$/.test(i.getAttribute('type') || '') || i.tagName === 'TEXTAREA') i.setAttribute('placeholder', ' '); }); }
/* 전화번호, 사업자등록번호: 입력하면서 - 자동 */
function fmtTel(v){
  var d = v.replace(/[^0-9]/g, '').slice(0, 12); if (!d) return '';
  if (/^02/.test(d)) return d.length <= 2 ? d : d.length <= 5 ? d.slice(0, 2) + '-' + d.slice(2) : d.length <= 9 ? d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5) : d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6, 10);
  if (/^1[5-9]/.test(d) && d.length <= 8) return d.length <= 4 ? d : d.slice(0, 4) + '-' + d.slice(4);
  if (/^050/.test(d) || /^0130/.test(d)) return d.length <= 4 ? d : d.length <= 8 ? d.slice(0, 4) + '-' + d.slice(4) : d.slice(0, 4) + '-' + d.slice(4, 8) + '-' + d.slice(8, 12);
  if (d.length <= 3) return d;
  if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
  if (d.length <= 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
  return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7, 11);
}
function fmtBiz(v){ var d = v.replace(/[^0-9]/g, '').slice(0, 10); return d.length <= 3 ? d : d.length <= 5 ? d.slice(0, 3) + '-' + d.slice(3) : d.slice(0, 3) + '-' + d.slice(3, 5) + '-' + d.slice(5); }
function dashFmt(t){
  if (!t || t.tagName !== 'INPUT' || t.readOnly) return;
  var key = [t.getAttribute('data-p'), t.getAttribute('data-b'), t.getAttribute('data-f'), t.getAttribute('data-c'), t.getAttribute('data-i'), t.name].join(' ');
  var kind = t.getAttribute('data-fmt') || (/bizNo/i.test(key) || t.hasAttribute('data-bizno') ? 'biz' : /(phone|mobile|fax)/i.test(key) || t.type === 'tel' || t.getAttribute('inputmode') === 'tel' ? 'tel' : '');
  if (!kind) return;
  if (/[^0-9\-\s]/.test(t.value)) return; /* 내선 번호처럼 글자가 섞이면 그대로 둠 */
  var v = t.value, pos = t.selectionStart == null ? v.length : t.selectionStart;
  var before = v.slice(0, pos).replace(/[^0-9]/g, '').length;
  var out = kind === 'biz' ? fmtBiz(v) : fmtTel(v);
  if (out === v) return;
  t.value = out;
  var i = 0, n = 0; while (i < out.length && n < before){ if (/[0-9]/.test(out[i])) n++; i++; }
  try { t.setSelectionRange(i, i); } catch (x){}
}
/* 숫자 입력칸: 1,000 단위 쉼표 자동 (소수점 유지, 커서 위치 보존) */
function groupNum(t){
  if (!t || t.tagName !== 'INPUT' || t.readOnly) return;
  var m = t.getAttribute('inputmode');
  if (m !== 'numeric' && m !== 'decimal') return;
  if (t.hasAttribute('data-bizno') || t.hasAttribute('data-nogrp') || t.hasAttribute('data-fmt') || /bizNo|phone|mobile|fax|tel/i.test([t.getAttribute('data-b'), t.getAttribute('data-f'), t.getAttribute('data-p'), t.getAttribute('data-c'), t.getAttribute('data-i')].join(' '))) return;
  var v = t.value, pos = t.selectionStart == null ? v.length : t.selectionStart;
  var right = v.slice(pos).replace(/[^0-9.]/g, '').length;
  var out = u.grp(v);
  if (out === v) return;
  t.value = out;
  var i = out.length, cnt = 0; while (i > 0 && cnt < right){ i--; if (/[0-9.]/.test(out[i])) cnt++; }
  try { t.setSelectionRange(i, i); } catch (x){}
}
(function(){
  var raf = 0;
  function run(){ raf = 0; growAll(); markEmpty(); }
  function start(){ new MutationObserver(function(){ if (!raf) raf = requestAnimationFrame(run); }).observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.addEventListener('resize', function(){ if (!raf) raf = requestAnimationFrame(run); });
})();
function ic(n){ return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; }

function injectBase(){
  if (document.getElementById('bq-css')) return;
  var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css'; document.head.appendChild(l);
  var s = document.createElement('style'); s.id = 'bq-css'; s.textContent = CSS;
  /* 기본 스타일을 맨 앞에: 모듈별 스타일(addCSS)이 뒤에서 덮어쓰도록 */
  var first = document.head.querySelector('style'); if (first) document.head.insertBefore(s, first); else document.head.appendChild(s);
  if (!document.querySelector('meta[name=viewport]')){ var m = document.createElement('meta'); m.name = 'viewport'; m.content = 'width=device-width,initial-scale=1,viewport-fit=cover'; document.head.appendChild(m); }
}
function setColor(c){
  c = c || '#24425f';
  document.documentElement.style.setProperty('--c', c);
  document.documentElement.style.setProperty('--c2', hexA(c, .12));
  var hx = String(c).replace('#', ''), n = parseInt(hx.length === 3 ? hx.replace(/./g, '$&$&') : hx, 16), L = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function(v){ v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
  document.documentElement.style.setProperty('--con', (.2126 * L[0] + .7152 * L[1] + .0722 * L[2]) > .36 ? '#1f1b16' : '#ffffff');
}
function hexA(hex, a){ var h = hex.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

var toastT;
function toast(msg){
  var t = document.querySelector('.toast'); if (!t){ t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(function(){ t.style.display = 'none'; }, 2600);
}

/* 아래에서 올라오는 창: 닫기 버튼, 손잡이를 끌어 내리기, 휴대폰 뒤로 가기로 닫기 (사이트를 벗어나지 않음) */
var sheetPop = 0;
function sheet(html, onMount){
  var d = document.createElement('div'); d.className = 'dim';
  d.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="sh-top"><div class="grab" aria-hidden="true"></div><button type="button" class="sh-x" aria-label="닫기">' + ic('x') + '</button></div>' + html + '</div>';
  document.body.appendChild(d);
  document.body.style.overflow = 'hidden';
  var sh = d.querySelector('.sheet');
  try { history.pushState({ bqIn: 1, bqSheet: 1 }, ''); d.hist = true; } catch (x){}
  function close(how){
    if (!d.parentNode) return;
    d.parentNode.removeChild(d); if (!document.querySelector('.dim')) document.body.style.overflow = '';
    if (d.hist && how !== 'pop' && how !== 'nav' && history.state && history.state.bqSheet){ sheetPop++; history.back(); }
  }
  d.addEventListener('click', function(e){ if (e.target === d) close(); });
  sh.querySelector('.sh-x').onclick = function(){ close(); };
  /* 끌어 내리기: 손잡이 줄, 또는 맨 위로 올린 상태에서 아래로 */
  var y0 = null, dy = 0;
  function down(e){ var p = e.touches ? e.touches[0] : e; var onTop = !!e.target.closest('.sh-top'); if (!onTop && (sh.scrollTop > 0 || e.target.closest('input,textarea,select,[draggable],.ce-list'))) return; y0 = p.clientY; dy = 0; sh.style.transition = 'none'; }
  function move(e){ if (y0 == null) return; var p = e.touches ? e.touches[0] : e; dy = Math.max(0, p.clientY - y0); if (dy > 4){ sh.style.transform = 'translateY(' + dy + 'px)'; if (e.cancelable && e.touches) e.preventDefault(); } }
  function up(){ if (y0 == null) return; y0 = null; sh.style.transition = ''; if (dy > 90) close(); else sh.style.transform = ''; }
  sh.addEventListener('touchstart', down, { passive: true }); sh.addEventListener('touchmove', move, { passive: false }); sh.addEventListener('touchend', up);
  sh.querySelector('.sh-top').addEventListener('pointerdown', function(e){ if (e.pointerType !== 'mouse' || e.target.closest('.sh-x')) return; down(e); window.addEventListener('pointermove', move); window.addEventListener('pointerup', function f(){ window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', f); up(); }); });
  d.close = close;
  if (onMount) onMount(sh, close);
  return d;
}
window.addEventListener('popstate', function(){
  if (sheetPop > 0){ sheetPop--; return; }
  var ds = document.querySelectorAll('.dim'), last = ds[ds.length - 1];
  if (last && last.close) last.close('pop');
});
function confirmBox(msg, okLabel){
  return new Promise(function(res){
    sheet('<h3>' + esc(msg) + '</h3><div class="row"><button class="btn" data-n>취소</button><button class="btn pri" data-y>' + esc(okLabel || '확인') + '</button></div>', function(el, close){
      el.querySelector('[data-n]').onclick = function(){ close(); res(false); };
      el.querySelector('[data-y]').onclick = function(){ close(); res(true); };
    });
  });
}
function promptBox(title, value, ph){
  return new Promise(function(res){
    sheet('<h3>' + esc(title) + '</h3><input class="in" data-v value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"><div class="row" style="margin-top:12px"><button class="btn" data-n>취소</button><button class="btn pri" data-y>확인</button></div>', function(el, close){
      var i = el.querySelector('[data-v]'); setTimeout(function(){ i.focus(); }, 50);
      el.querySelector('[data-n]').onclick = function(){ close(); res(null); };
      el.querySelector('[data-y]').onclick = function(){ close(); res(i.value); };
    });
  });
}

function copyText(t){
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(function(){ return true; }, function(){ return fallback(); });
  return Promise.resolve(fallback());
  function fallback(){ var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e){} document.body.removeChild(a); return ok; }
}
function loadScript(src){
  return new Promise(function(res, rej){
    if (document.querySelector('script[src="' + src + '"]')) return res();
    var s = document.createElement('script'); s.src = src; s.onload = function(){ res(); }; s.onerror = function(){ rej(new Error('불러오기 실패: ' + src)); }; document.head.appendChild(s);
  });
}

/* ---------- 라우터 ---------- */
var routes = [];
function route(re, fn){ routes.push([re, fn]); }
function go(hash){ if (location.hash === hash) render(); else location.hash = hash; }
function render(){
  var h = location.hash || '#/';
  document.body.style.background = ''; document.body.classList.remove('pg-dark');
  document.querySelectorAll('.dim,.zoom').forEach(function(d){ if (d.close) d.close('nav'); else d.remove(); });
  for (var i = 0; i < routes.length; i++){
    var m = h.match(routes[i][0]);
    if (m){ window.scrollTo(0, 0); var rr = root(); if (rr) rr.classList.remove('tb'); routes[i][1].apply(null, m.slice(1)); demobar(); badges(); return; }
  }
  go('#/');
}
function root(){ return document.getElementById('bq'); }
var NAV = [['home', '#/', 'idcard', '홈'], ['docs', '#/docs', 'folder', '서류'], ['inbox', '#/inbox', 'inbox', '요청함'], ['lib', '#/lib', 'box', '품목'], ['admin', '#/admin', 'chart', '관리'], ['settings', '#/settings', 'gear', '설정']];
function owner(){ return !!(BQ.S && BQ.S.admin); }
function unread(){ return ((BQ.S && BQ.S.inbox) || []).filter(function(x){ return !x.seen; }).length; }
function nb(){ var n = unread(); return '<span class="nb" data-nb' + (n ? '' : ' hidden') + '>' + (n > 99 ? '99+' : n) + '</span>'; }
/* 새 요청 숫자 배지: 화면 어디서든 바로 갱신 */
function badges(){
  var n = unread(), t = n > 99 ? '99+' : String(n);
  document.querySelectorAll('[data-unread]').forEach(function(b){ b.textContent = n; var k = b.closest('.kpi'); if (k) k.classList.toggle('hot', !!n); });
  document.querySelectorAll('[data-nb]').forEach(function(b){ b.textContent = t; if (n) b.removeAttribute('hidden'); else b.setAttribute('hidden', ''); });
  var base = document.title.replace(/^\(\d+\+?\)\s*/, ''); document.title = (n && owner() ? '(' + t + ') ' : '') + base;
}
function brandHTML(){
  var co = (BQ.S && BQ.S.cfg && BQ.S.cfg.company) || {}, k = (BQ.S && BQ.S.cfg && BQ.S.cfg.card) || {};
  var name = co.name || k.name || (BQ.DEMO ? '바로 견적' : '내 명함');
  var logo = co.logo || k.photo;
  return '<a class="brand" href="#/"><i>' + (logo ? '<img src="' + esc(logo) + '" alt="">' : esc(name.slice(0, 1))) + '</i>' + esc(name) + '</a>';
}
function top(title, opts){
  opts = opts || {};
  if (opts.back) return '<header class="top"><div class="ti' + (opts.wide ? '' : ' n') + '"><button class="ib" data-back aria-label="뒤로">' + ic('back') + '</button><strong class="tt">' + esc(title) + '</strong>' + (opts.right || '') + '</div></header>';
  var nav = owner() && opts.nav !== false ? '<nav class="nav">' + NAV.map(function(n){ return '<a href="' + n[1] + '"' + (opts.nav === n[0] ? ' class="on"' : '') + '>' + ic(n[2]) + n[3] + (n[0] === 'inbox' ? nb() : '') + '</a>'; }).join('') + '</nav>' : '';
  return '<header class="top"><div class="ti">' + brandHTML() + nav + '<span style="flex:1"></span>' + (opts.right || '') + '</div></header>';
}
function tabbar(on){
  if (!owner()) return '';
  var r = ui.root && ui.root(); if (r) r.classList.add('tb');
  return '<nav class="tabbar">' +
    '<a href="#/"' + (on === 'home' ? ' class="on"' : '') + '>' + ic('idcard') + '홈</a>' +
    '<a href="#/docs"' + (on === 'docs' ? ' class="on"' : '') + '>' + ic('folder') + '서류</a>' +
    '<a href="#/new" class="plus" aria-label="새 서류"><span class="pl">' + ic('plus') + '</span></a>' +
    '<a href="#/inbox"' + (on === 'inbox' ? ' class="on"' : '') + '>' + ic('inbox') + '요청함' + nb() + '</a>' +
    '<a href="#/admin"' + (on === 'admin' || on === 'settings' ? ' class="on"' : '') + '>' + ic('chart') + '관리</a></nav>';
}
/* 사이트 바닥글: 구매자(업체) 기준 */
function foot(c){
  c = c || (BQ.S && BQ.S.cfg && BQ.S.cfg.company) || {};
  var info = [c.name, c.ceo ? '대표 ' + c.ceo : '', c.bizNo ? '사업자등록번호 ' + c.bizNo : '', c.address ? String(c.address).split('\n')[0] : '', c.phone || c.mobile ? '전화 ' + (c.phone || c.mobile) : '', c.email].filter(Boolean);
  return '<footer class="sfoot"><nav aria-label="사이트 안내">' +
    '<a class="pv" href="#/privacy">개인정보 처리방침</a><a href="#/guide">이용 안내</a><a href="#/admin">관리자</a><a href="#/settings">설정</a><a href="#/card">명함 편집</a></nav>' +
    (info.length ? '<div class="co">' + info.map(esc).join('<span aria-hidden="true"> | </span>') + '</div>' : '') +
    '<div class="mk"><span>제작</span><a href="https://www.decisionlabx.com" target="_blank" rel="noopener"><b>디씨젼랩</b><small>현장 업체를 위한 명함, 견적, 서류 도구</small></a></div></footer>';
}
/* 체험용 데모 띠 */
function demobar(){
  if (!BQ.DEMO) return;
  var bar = document.getElementById('bq-demo'), r = root();
  if (!bar && r){ bar = document.createElement('div'); bar.id = 'bq-demo'; bar.className = 'demobar'; r.parentNode.insertBefore(bar, r); bar.onclick = function(e){ var t = e.target.closest('[data-demo]'); if (!t) return; BQ.S.admin = t.dataset.demo === 'admin' ? 'demo' : ''; BQ.LS.set('admin', BQ.S.admin); if (location.hash === '#/' || !location.hash) render(); else go('#/'); }; }
  if (!bar) return;
  bar.innerHTML = owner()
    ? '<span>체험용 데모 관리자 화면 (입력 내용은 이 기기에만 저장)</span><button data-demo="visitor">손님 화면 보기</button>'
    : '<span>체험판 · 직접 견적서를 써서 보내 보세요</span><button data-demo="admin">관리자 화면 보기</button>';
}
function addCSS(css){ var s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-back]');
  if (b){ e.preventDefault(); if ((location.hash || '#/') !== '#/' && history.state && history.state.bqIn) history.back(); else go('#/'); }
});

/* 사이트 안 이동 기록: 하위 화면 주소로 바로 들어오면 첫 화면을 아래에 깔아, 휴대폰 뒤로 가기가 사이트를 벗어나지 않고 이전 화면으로 가게 함 */
function anchorHome(){
  var h = location.hash || '#/';
  if (history.state && history.state.bqIn) return;
  var base = location.href.split('#')[0]; /* srcdoc iframe(데모)에서도 같은 문서 주소 */
  if (/^#\/./.test(h)){ history.replaceState({ bqIn: 1, home: 1 }, '', base + '#/'); history.pushState({ bqIn: 1 }, '', base + h); }
  else history.replaceState({ bqIn: 1, home: 1 }, '');
}
/* 해시 이동으로 생긴 기록에도 사이트 안 표시 */
window.addEventListener('hashchange', function(){ if (!history.state) try { history.replaceState({ bqIn: 1 }, ''); } catch (x){} });
var ui = BQ.ui = { anchorHome: anchorHome, fmtTel: fmtTel, fmtBiz: fmtBiz, foot: foot, badges: badges, demobar: demobar, brand: brandHTML, ic: ic, tabbar: tabbar, addCSS: addCSS, owner: owner, unread: unread, ICON: ICON, injectBase: injectBase, setColor: setColor, toast: toast, sheet: sheet, confirm: confirmBox, prompt: promptBox, copy: copyText, loadScript: loadScript, route: route, go: go, render: render, root: root, top: top };
BQ.toast = toast;
})();

/* 바로 견적 - A4 견적서 그리기, PDF·이미지·글자 내보내기 */
(function(){
'use strict';
var BQ = window.BQ, u = BQ.u, esc = u.esc, bare = u.bare, won = u.won, num = u.num;

/* q: 서류, cfg: 공급자 설정(공유 링크에서는 함께 저장된 값), opt: {plan, optSel, photos:{id:dataURL}, approval, copy}
   실무 서식 기준: 견적서·발주서·납품서·납품확인서·거래명세서·청구서·간이영수증 */
var INK = '#1f1b16', SUB = '#5e554a', LN = '#d8d0c3', HD = '#f3efe7', SEAL = '#b5452f';
function docHTML(q, cfg, opt){
  opt = opt || {};
  var type = q.type || 'quote';
  var pi = opt.plan != null ? opt.plan : (q.plan || 0);
  var plan = q.plans[pi] || q.plans[0];
  var c = BQ.calc(q, pi, opt.optSel);
  var co = cfg.company || {}, L = cfg.labels || {}, cols = cfg.cols || {}, sh = cfg.show || {};
  var color = co.color || '#24425f';
  var T = BQ.docT(q), al = function(k){ return BQ.allow(q, k); };
  var cu = q.cust || {};
  /* 빈 양식: 누구나 출력해서 손으로 쓰도록 공급자·받는 쪽·금액을 비우고 쓸 칸만 남김 */
  var B = !!opt.blank, W = function(v){ return B ? '' : won(v); };
  var GAP = function(w){ return '<span style="display:inline-block;width:' + w + 'px"></span>'; };
  var YMD = GAP(44) + '년' + GAP(28) + '월' + GAP(28) + '일';
  if (B){ co = { color: co.color }; cu = {}; }
  var isQ = type === 'quote', isR = type === 'receipt', isS = type === 'statement', isO = type === 'order', isI = type === 'invoice';
  var vatOn = q.vat !== 'exempt' && !isR;
  var taxCol = vatOn && (isQ || isO || isS || isI);
  var multiSec = plan.sections.length > 1 || (plan.sections[0] && plan.sections[0].name);
  var cell = 'border:1px solid ' + LN + ';padding:5px 7px;font-size:12px;vertical-align:middle';
  var thc = cell + ';background:' + HD + ';font-weight:600;text-align:center;white-space:nowrap;color:' + INK;
  var NUM = ';text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap';
  var h = [];
  h.push('<div id="bq-doc" style="position:relative;width:794px;min-height:1123px;padding:44px 48px 40px;background:#fff;color:' + INK + ';font-family:Pretendard,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif;line-height:1.5;word-break:keep-all;font-variant-numeric:tabular-nums">');
  /* 머리: 가운데 제목, 문서번호·일자 */
  var title = isR ? '영 수 증' : T.name.split('').join(T.name.length <= 3 ? '  ' : ' ');
  h.push('<div style="border-top:3px solid ' + color + ';padding-top:14px;display:flex;align-items:flex-start;justify-content:space-between;gap:16px">');
  h.push('<div style="width:180px;font-size:11.5px;color:' + SUB + '">No. ' + (B ? GAP(110) : esc(q.no)) + (q.ver > 1 ? '<br>수정 ' + q.ver + '차' : '') + '</div>');
  h.push('<div style="flex:1;text-align:center;font-size:30px;font-weight:600;letter-spacing:6px;white-space:pre">' + esc(title) + '</div>');
  h.push('<div style="width:180px;text-align:right">' + (co.logo ? '<img src="' + co.logo + '" style="max-height:44px;max-width:170px">' : '') + '</div></div>');
  if (isS || isR) h.push('<div style="text-align:center;font-size:11.5px;color:' + SUB + ';margin-top:2px">(' + (opt.copy === 'me' ? '공급자 보관용' : '공급받는자 보관용') + ')</div>');

  /* 당사자 */
  var meRows = [['등록번호', co.bizNo], ['상호', co.name], ['성명', co.ceo], ['사업장 주소', co.address], ['업태', co.bizType], ['종목', co.bizItem], ['연락처', [co.phone, co.mobile].filter(Boolean).join(', ')]];
  if (!isS && !isR){ if (co.fax) meRows.push(['팩스', co.fax]); if (co.email) meRows.push(['이메일', co.email]); }
  if (co.manager && !isR) meRows.push(['담당자', co.manager]);
  h.push('<div style="display:flex;gap:14px;margin-top:16px;align-items:stretch">');
  if (isS){
    var youRows = [['등록번호', cu.bizNo], ['상호', bare(cu.name)], ['성명', cu.ceo], ['사업장 주소', cu.address], ['업태', cu.bizType], ['종목', cu.bizItem], ['연락처', cu.phone]];
    h.push(party('공급자', meRows, true));
    h.push(party('공급받는자', youRows, false));
    h.push('</div>');
    h.push('<div style="display:flex;gap:28px;margin-top:10px;font-size:12.5px"><span><span style="color:' + SUB + '">거래일자</span> ' + (B ? YMD : u.fmtDate(q.date)) + '</span>' + (B ? '<span><span style="color:' + SUB + '">건명</span> ' + GAP(260) + '</span>' : '') + (q.title ? '<span><span style="color:' + SUB + '">건명</span> ' + esc(q.title) + '</span>' : '') + '</div>');
  } else {
    var to = bare(cu.name) || T.youLbl;
    h.push('<div style="flex:1;display:flex;flex-direction:column;font-size:12.5px;min-width:0">');
    h.push('<div style="font-size:18px;font-weight:600;border-bottom:1.5px solid ' + INK + ';padding-bottom:4px;margin-bottom:8px">' + (B ? GAP(200) : esc(to)) + ' <span style="font-size:14px;font-weight:400">' + (isR ? '귀하' : T.you) + '</span></div>');
    if (B){ h.push(kv(isO ? '건명' : (isR ? '내역' : '건명'), '', 1)); if (!isR) h.push(kv(isO ? '납품장소' : (T.place === '현장 주소' ? '현장' : '장소'), '', 1)); h.push(kv('연락처', '', 1)); h.push(kv(isR ? '작성일' : T.date, YMD, 1, 1)); }
    if (cu.manager) h.push(kv(isO ? '담당' : '참조', cu.manager));
    if (q.title) h.push(kv(isO ? '건명' : (isR ? '내역' : '건명'), q.title));
    if (!isR && (cu.ceo || cu.bizNo)) h.push(kv('사업자', [cu.ceo, cu.bizNo].filter(Boolean).join(', ')));
    if (al('site') && sh.site !== false && (cu.site || cu.address)) h.push(kv(isO ? '납품장소' : (T.place === '현장 주소' ? '현장' : '장소'), [cu.site, cu.address].filter(Boolean).join(' ')));
    if (cu.phone && !isR) h.push(kv('연락처', cu.phone));
    if (!B) h.push(kv(isR ? '작성일' : T.date, u.fmtDate(q.date)));
    if (!B && al('due') && q.due) h.push(kv(T.due, u.fmtDate(q.due)));
    if (!B && al('valid') && q.validDays) h.push(kv('유효기간', T.date + '로부터 ' + q.validDays + '일 (' + u.fmtDate(u.addDays(q.date, q.validDays)) + '까지)'));
    if (!isR) h.push('<div style="margin-top:auto;padding-top:10px">' + esc(T.greet) + '</div>');
    h.push('</div>');
    h.push(party(isR ? '공급자' : T.me, meRows, true));
    h.push('</div>');
  }

  /* 합계 금액 줄 */
  var sumLbl = isR ? '공급대가 총액' : T.sum.replace(/\s/g, '');
  var vatTxt = isR || B ? '' : (q.vat === 'exempt' ? '면세' : '부가세 포함');
  h.push('<table style="width:100%;border-collapse:collapse;margin-top:14px"><tr>');
  h.push('<td style="' + thc + ';width:120px;font-size:13px">' + esc(sumLbl) + (vatTxt ? '<div style="font-size:11px;font-weight:400;color:' + SUB + '">(' + vatTxt + ')</div>' : '') + '</td>');
  h.push('<td style="' + cell + ';font-size:15px;padding:9px 12px"><span style="font-weight:600">일금 ' + (B ? GAP(240) + '원정' : u.korAmount(c.total)) + '</span><span style="float:right;font-weight:600;font-size:17px">(₩' + (B ? GAP(130) : won(c.total)) + ')</span>' +
    (vatOn ? '<div style="font-size:11.5px;color:' + SUB + ';margin-top:2px">공급가액 ' + (B ? GAP(110) : won(c.supply)) + '원, 세액 ' + (B ? GAP(90) : won(c.vat)) + '원</div>' : '') + '</td></tr></table>');
  if (isR) h.push('<div style="margin-top:8px;font-size:14px;text-align:center">위 금액을 정히 <b style="font-weight:600">영수</b>함</div>');
  if (q.plans.length > 1 && !B) h.push('<div style="font-size:11.5px;color:' + SUB + ';margin-top:4px">선택 안: ' + esc(plan.name) + ' (전체 ' + q.plans.length + '개 안 중)</div>');

  /* 품목표 */
  var C = [];
  if (isS || isR) C.push({ k: 'md', t: '월일', w: 46 });
  else C.push({ k: 'no', t: 'No', w: 30 });
  C.push({ k: 'name', t: L.name || (isR ? '품목' : '품명') });
  if (cols.spec !== false && !isR) C.push({ k: 'spec', t: L.spec || '규격' });
  C.push({ k: 'qty', t: L.qty || '수량', w: 58 });
  if (cols.unit !== false) C.push({ k: 'unit', t: L.unit || '단위', w: 40 });
  C.push({ k: 'price', t: L.price || '단가', w: 82 });
  C.push({ k: 'amt', t: isR ? '금액' : (taxCol ? '공급가액' : (L.amount || '금액')), w: 92 });
  if (taxCol) C.push({ k: 'tax', t: '세액', w: 76 });
  if (cols.note !== false && !isR) C.push({ k: 'note', t: L.note || '비고' });
  h.push('<table style="width:100%;border-collapse:collapse;margin-top:12px"><thead><tr>');
  C.forEach(function(x){ h.push('<th style="' + thc + (x.w ? ';width:' + x.w + 'px' : '') + '">' + esc(x.t) + '</th>'); });
  h.push('</tr></thead><tbody>');
  var n = 0, md = (function(){ var p = String(q.date || '').split('-'); return p.length === 3 ? (+p[1]) + '/' + (+p[2]) : ''; })();
  var sumAmt = 0, sumTax = 0;
  plan.sections.forEach(function(sec, si){
    if (multiSec) h.push('<tr><td colspan="' + C.length + '" style="' + cell + ';background:#faf8f3;font-weight:600">' + esc(sec.name || ('구역 ' + (si + 1))) + '</td></tr>');
    sec.items.forEach(function(it){
      if (!it.name && !num(it.price)) return;
      var on = it.opt ? (opt.optSel && opt.optSel[it.id] != null ? !!opt.optSel[it.id] : it.on !== false) : true;
      if (it.opt && !on && opt.hideOff) return;
      n++;
      var qv = BQ.itemQty(it), qs = (it.area && (num(it.w) || num(it.h))) ? (grp(it.w) + '×' + grp(it.h) + (num(it.loss) ? '+' + num(it.loss) + '%' : '') + '=' + grp(qv)) : grp(qv);
      var amt = BQ.itemAmt(it), sup = amt, tax = 0;
      if (taxCol){ if (q.vat === 'include'){ sup = Math.round(amt / 1.1); tax = amt - sup; } else tax = Math.floor(amt * 0.1); }
      else if (isR && q.vat === 'separate') sup = amt + Math.floor(amt * 0.1);   /* 영수증: 부가세를 나누지 않고 공급대가로 */
      if (on){ sumAmt += sup; sumTax += tax; }
      var st = on ? '' : ';color:#a39a8c;text-decoration:line-through';
      h.push('<tr>');
      C.forEach(function(x){
        var v = '', s = cell + st;
        if (x.k === 'no'){ v = n; s += ';text-align:center'; }
        else if (x.k === 'md'){ v = md; s += ';text-align:center'; }
        else if (x.k === 'name') v = esc(it.name) + (it.opt ? ' <span style="font-size:10.5px;color:' + SUB + '">(선택)</span>' : '');
        else if (x.k === 'spec') v = esc(it.spec);
        else if (x.k === 'qty'){ v = esc(qs); s += NUM; }
        else if (x.k === 'unit'){ v = esc(it.unit); s += ';text-align:center'; }
        else if (x.k === 'price'){ v = won(it.price); s += NUM; }
        else if (x.k === 'amt'){ v = won(sup); s += NUM; }
        else if (x.k === 'tax'){ v = won(tax); s += NUM; }
        else if (x.k === 'note'){ v = esc(it.note); s += ';font-size:11px'; }
        h.push('<td style="' + s + '">' + v + '</td>');
      });
      h.push('</tr>');
    });
    if (multiSec) h.push('<tr><td colspan="' + C.map(function(x){ return x.k; }).indexOf('amt') + '" style="' + cell + ';text-align:right;color:' + SUB + '">소계</td><td style="' + cell + NUM + ';font-weight:600">' + won(c.secs[si]) + '</td>' + (C.length - C.map(function(x){ return x.k; }).indexOf('amt') - 1 > 0 ? '<td colspan="' + (C.length - C.map(function(x){ return x.k; }).indexOf('amt') - 1) + '" style="' + cell + '"></td>' : '') + '</tr>');
  });
  /* 빈 줄로 서식 모양 유지 (품목이 적을 때) */
  var minRows = B ? Math.max(1, Math.min(40, +opt.rows || 14)) : 6;
  for (var e = n; e < minRows; e++){ h.push('<tr' + (B ? ' data-br' : '') + '>' + C.map(function(x){ return '<td style="' + cell + ';height:' + (B ? 30 : 26) + 'px' + (B && x.k === 'no' ? ';text-align:center;color:' + SUB : '') + '"' + (B && x.k === 'no' ? ' data-no' : '') + '>' + (B && x.k === 'no' ? (e + 1) : '') + '</td>'; }).join('') + '</tr>'); }
  var ai = C.map(function(x){ return x.k; }).indexOf('amt');
  h.push('<tr><td colspan="' + ai + '" style="' + thc + '">계</td><td style="' + cell + NUM + ';font-weight:600;background:' + HD + '">' + W(sumAmt) + '</td>' + (taxCol ? '<td style="' + cell + NUM + ';font-weight:600;background:' + HD + '">' + W(sumTax) + '</td>' : '') + (C.length - ai - (taxCol ? 2 : 1) > 0 ? '<td colspan="' + (C.length - ai - (taxCol ? 2 : 1)) + '" style="' + cell + ';background:' + HD + '"></td>' : '') + '</tr>');
  h.push('</tbody></table>');

  /* 금액 요약 (조정이 있을 때만 자세히) */
  var rows = [];
  if (c.overhead) rows.push(['일반관리비 (' + q.overhead + '%)', c.overhead]);
  if (c.profit) rows.push(['이윤 (' + q.profit + '%)', c.profit]);
  c.surchList.forEach(function(s){ rows.push([s.name + (s.label ? ' (' + s.label + ')' : ''), s.amt]); });
  (q.fees || []).forEach(function(f){ if (num(f.value)) rows.push([f.name, num(f.value)]); });
  if (c.disc) rows.push(['할인' + (q.disc.type === 'pct' ? ' (' + q.disc.value + '%)' : ''), -c.disc]);
  if (!B && (rows.length || c.adj)){
    rows.unshift(['품목 합계', c.items]);
    if (!isR){ rows.push(['공급가액', c.supply]); if (vatOn) rows.push(['세액 (10%)', c.vat]); }
    if (c.adj) rows.push(['끝전 정리', c.adj]);
    h.push('<table style="width:52%;margin:8px 0 0 auto;border-collapse:collapse;font-size:12px">');
    rows.forEach(function(r){ h.push('<tr><td style="padding:3px 6px;color:' + SUB + '">' + esc(r[0]) + '</td><td style="padding:3px 6px' + NUM + '">' + won(r[1]) + '</td></tr>'); });
    h.push('<tr><td style="padding:6px;border-top:1.5px solid ' + INK + ';font-weight:600">합계</td><td style="padding:6px;border-top:1.5px solid ' + INK + NUM + ';font-weight:600;font-size:14px">₩' + won(c.total) + '</td></tr></table>');
  }

  /* 조건 */
  var cond = [];
  if (al('period') && sh.period !== false && (q.period.start || q.period.end || q.period.days)) cond.push([isQ ? '공사 기간' : '작업 기간', [q.period.start ? u.fmtDate(q.period.start) : '', q.period.end ? '~ ' + u.fmtDate(q.period.end) : '', q.period.days ? '(' + q.period.days + ')' : '', q.period.workers ? ', 인원 ' + q.period.workers : ''].filter(Boolean).join(' ')]);
  if (al('payment') && sh.payment !== false){
    var p = q.pay, parts = [];
    if (isQ){
      if (num(p.deposit)) parts.push('계약금 ' + p.deposit + '% (' + won(c.pay.deposit) + '원)');
      if (num(p.middle)) parts.push('중도금 ' + p.middle + '% (' + won(c.pay.middle) + '원)');
      if (num(p.deposit) || num(p.middle)) parts.push('잔금 ' + (100 - num(p.deposit) - num(p.middle)) + '% (' + won(c.pay.balance) + '원)');
    }
    if (p.memo) parts.push(p.memo);
    if (parts.length) cond.push([isO ? '지불조건' : '결제 조건', parts.join(', ')]);
  }
  if (isO && q.inspect) cond.push(['검사 방법·시기', q.inspect]);
  if (al('account') && sh.account !== false && co.account) cond.push(['입금 계좌', co.account]);
  if (al('tax') && sh.tax !== false && q.tax) cond.push(['증빙', q.tax]);
  if (al('warranty') && sh.warranty !== false && q.warranty && q.warranty.term) cond.push(['하자보수', q.warranty.term + (q.warranty.scope ? ', 범위: ' + q.warranty.scope : '') + (q.warranty.excl ? ', 제외: ' + q.warranty.excl : '')]);
  if (al('scope') && sh.scope !== false){ if (q.scopeIn) cond.push([isQ ? '포함 사항' : '요구 사항', q.scopeIn]); if (q.scopeOut) cond.push([isQ ? '별도(제외) 사항' : '제외 사항', q.scopeOut]); }
  if (al('materials') && sh.materials && q.materials) cond.push(['자재', q.materials]);
  if (al('change') && sh.change && q.change) cond.push(['추가·변경', q.change]);
  if (al('cancel') && sh.cancel && q.cancel) cond.push(['취소·환불', q.cancel]);
  if (al('siteCond') && sh.siteCond && q.siteCond) cond.push(['현장 여건', q.siteCond]);
  if (al('memo') && sh.memo !== false && q.memo) cond.push([isQ ? '특기사항' : '비고', q.memo]);
  if (B){ cond = [[isQ ? '결제 조건' : (isO ? '지불조건' : '결제 방법'), ''], [isQ ? '특기사항' : '비고', '']]; if (isQ) cond.splice(1, 0, ['공사 기간', '']); }
  if (cond.length){
    h.push('<table style="width:100%;border-collapse:collapse;margin-top:14px;font-size:12px">');
    cond.forEach(function(r, ri){ h.push('<tr><td style="' + thc + ';width:104px;text-align:left">' + esc(r[0]) + '</td><td style="' + cell + ';white-space:pre-wrap' + (B ? ';height:' + (ri === cond.length - 1 ? 64 : 32) + 'px' : '') + '">' + esc(r[1]) + '</td></tr>'); });
    h.push('</table>');
  }
  /* 사진 */
  if (al('photos') && sh.photos !== false && q.photos && q.photos.length && opt.photos){
    h.push('<div style="margin-top:16px;font-size:12.5px;font-weight:600">' + (isQ ? '현장 사진' : '사진') + '</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px">');
    q.photos.forEach(function(p){
      var src = opt.photos[p.id]; if (!src) return;
      h.push('<div style="break-inside:avoid"><div style="aspect-ratio:4/3;background:' + HD + ';overflow:hidden;border-radius:4px"><img src="' + src + '" style="width:100%;height:100%;object-fit:cover"></div><div style="font-size:10.5px;color:' + SUB + ';margin-top:2px">' + esc([p.tag, p.cap].filter(Boolean).join(', ')) + '</div></div>');
    });
    h.push('</div>');
  }
  /* 서명란 / 확인 도장 */
  if (opt.approval){
    var a = opt.approval;
    h.push('<div style="display:flex;align-items:center;justify-content:flex-end;gap:14px;margin-top:22px">' +
      '<div style="text-align:right;font-size:11.5px;color:' + SUB + '">' + (isQ ? '고객 승인' : '상대방 ' + esc(T.done)) + ': ' + esc(a.name) + '<br>' + esc(a.at) + (a.hash ? '<br><span style="font-size:10px">문서 지문 ' + esc(String(a.hash).slice(0, 16)) + '</span>' : '') + '</div>' +
      seal(T.done, a.at) + '</div>');
  } else if (T.sign || isS){
    h.push('<table style="width:100%;border-collapse:collapse;margin-top:22px;font-size:12px"><tr>' +
      (isS ? '<td style="' + thc + ';width:80px">납품자</td><td style="' + cell + ';height:40px"></td>' : '') +
      '<td style="' + thc + ';width:80px">인수자</td><td style="' + cell + ';height:40px"><div style="display:flex;align-items:center;gap:6px"><span style="flex:1;min-width:40px;min-height:16px"></span><span data-noedit style="flex:none;color:' + SUB + '">(서명 또는 인)</span></div></td></tr></table>');
  }
  /* 빈 양식: 인쇄해도 남는 제작 표시 */
  if (B) h.push('<div data-credit contenteditable="false" style="display:flex;justify-content:space-between;margin-top:28px;padding-top:8px;border-top:1px solid ' + LN + ';font-size:10.5px;color:' + SUB + '"><span>제작 디씨젼랩</span><span>decisionlabx.com</span></div>');
  h.push('</div>');
  return h.join('');
  function kv(k, v, line, raw){ return '<div style="display:flex;gap:8px;margin-bottom:' + (line ? '6px;padding-bottom:4px;border-bottom:1px solid ' + LN : '2px') + '"><span style="width:58px;color:' + SUB + ';flex:none">' + esc(k) + '</span><span' + (line ? ' style="flex:1;min-height:18px"' : '') + '>' + (raw ? v : esc(v)) + '</span></div>'; }
  function party(title, rows, mine){
    var t = '<table style="flex:1;border-collapse:collapse;font-size:11.5px;align-self:stretch">';
    rows.forEach(function(r, i){
      t += '<tr>' + (i === 0 ? '<td rowspan="' + rows.length + '" style="width:24px;background:' + HD + ';text-align:center;font-weight:600;border:1px solid ' + LN + ';writing-mode:vertical-rl;letter-spacing:4px;font-size:12px">' + esc(title) + '</td>' : '') +
        '<td style="padding:4px 6px;background:#faf8f3;border:1px solid ' + LN + ';width:64px;color:' + SUB + ';white-space:nowrap">' + r[0] + '</td><td style="padding:4px 6px;border:1px solid ' + LN + ';position:relative;white-space:pre-wrap' + (B ? ';height:24px' : '') + '">' +
        (r[0] === '성명' && B ? '<div style="display:flex;align-items:center;gap:6px"><span style="flex:1;min-width:40px;min-height:16px"></span><span data-noedit style="flex:none;color:' + SUB + '">(인)</span></div>' : esc(r[1] || '')) +
        (r[0] === '성명' && r[1] ? ' <span style="color:' + SUB + '">(인)</span>' : '') +
        (mine && r[0] === '성명' && co.seal ? '<img src="' + co.seal + '" style="position:absolute;left:' + (30 + String(co.ceo || '').length * 12) + 'px;top:-11px;width:44px;height:44px;opacity:.9">' : '') + '</td></tr>';
    });
    return t + '</table>';
  }
}
/* 시그니처: 확인·승인된 서류에만 찍히는 작은 원형 도장 */
function seal(word, at){
  word = String(word || '확인').replace(/\s/g, '').slice(-2);
  var d = String(at || '').slice(0, 10).replace(/-/g, '.');
  return '<svg width="76" height="76" viewBox="0 0 76 76" style="flex:none;transform:rotate(-8deg)" aria-label="' + esc(word) + '"><circle cx="38" cy="38" r="34" fill="none" stroke="' + SEAL + '" stroke-width="2.5"/><circle cx="38" cy="38" r="28" fill="none" stroke="' + SEAL + '" stroke-width="1"/>' +
    '<text x="38" y="40" text-anchor="middle" font-size="15" font-weight="600" fill="' + SEAL + '" font-family="Pretendard,sans-serif">' + esc(word) + '</text>' +
    '<text x="38" y="55" text-anchor="middle" font-size="8.5" fill="' + SEAL + '" font-family="Pretendard,sans-serif">' + esc(d) + '</text></svg>';
}
function grp(v){ return u.grp ? u.grp(v) : String(v); }
function hexA(hex, a){ var h = String(hex || '#24425f').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }

/* 미리보기 칸에 맞게 축소해서 넣기 */
function mountPreview(box, html){
  box.innerHTML = '<div class="doc-wrap"><div class="doc-scale">' + html + '</div></div>';
  var wrap = box.firstChild, sc = wrap.firstChild, doc = sc.firstChild;
  function fit(){ var w = wrap.clientWidth - 24, s = box.classList.contains('dzoom') ? 1 : Math.min(1, w / 794); sc.style.transform = 'scale(' + s + ')'; wrap.style.height = (doc.offsetHeight * s + 24) + 'px'; }
  fit(); setTimeout(fit, 300); if (box._fit) window.removeEventListener('resize', box._fit); box._fit = fit; window.addEventListener('resize', fit);
}

/* 화면 밖에서 원본 크기로 그린 뒤 캡처 */
var H2C = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
var JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
function capture(html){
  return BQ.ui.loadScript(H2C).then(function(){
    var box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff;z-index:-1';
    box.innerHTML = html; document.body.appendChild(box);
    var imgs = box.querySelectorAll('img'), wait = [];
    imgs.forEach(function(i){ if (!i.complete) wait.push(new Promise(function(r){ i.onload = i.onerror = r; })); });
    return Promise.all(wait).then(function(){ return document.fonts && document.fonts.ready; }).then(function(){
      return window.html2canvas(box.firstChild, { scale: 2, backgroundColor: '#fff', useCORS: true, logging: false });
    }).then(function(cv){ document.body.removeChild(box); return cv; }, function(e){ document.body.removeChild(box); throw e; });
  });
}
function toPDF(html){
  return Promise.all([capture(html), BQ.ui.loadScript(JSPDF)]).then(function(r){
    var cv = r[0], jsPDF = window.jspdf.jsPDF;
    var pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    var pw = 210, ph = 297, pxPerMm = cv.width / pw, pageH = Math.floor(ph * pxPerMm);
    var y = 0, first = true;
    while (y < cv.height - 4){
      var hgt = Math.min(pageH, cv.height - y);
      var pc = document.createElement('canvas'); pc.width = cv.width; pc.height = hgt;
      var x = pc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, pc.width, pc.height); x.drawImage(cv, 0, y, cv.width, hgt, 0, 0, cv.width, hgt);
      if (!first) pdf.addPage();
      pdf.addImage(pc.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, hgt / pxPerMm);
      y += hgt; first = false;
    }
    return pdf.output('blob');
  });
}
function toImage(html){ return capture(html).then(function(cv){ return new Promise(function(res){ cv.toBlob(function(b){ res(b); }, 'image/jpeg', 0.9); }); }); }

/* 파일 공유(가능하면 공유창, 아니면 내려받기) */
function shareOrDownload(blob, name, title){
  var file;
  try { file = new File([blob], name, { type: blob.type }); } catch (e){ file = null; }
  if (file && navigator.canShare && navigator.canShare({ files: [file] })){
    return navigator.share({ files: [file], title: title || name }).catch(function(e){ if (e && e.name === 'AbortError') return; download(blob, name); });
  }
  download(blob, name); return Promise.resolve();
}
/* 엑셀·워드·한글용 문서: 화면에 그린 양식의 칸 위치를 재서 A4 폭 표 하나로 옮김 (엑셀·워드는 화면용 배치를 읽지 못함). shortcut: 진짜 .xlsx/.docx/.hwp 아님, 서식 깨짐 신고가 오면 라이브러리로 교체 */
function officeGrid(html, xls){
  var box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;background:#fff';
  box.innerHTML = html; document.body.appendChild(box);
  try {
    var root = box.firstElementChild; root.style.minHeight = '0';
    /* 빈칸용 너비만 있는 칸은 띄어쓰기로 (워드는 글자 사이 칸 너비를 무시) */
    root.querySelectorAll('span').forEach(function(s){ if (!s.textContent && !s.children.length && s.style.width && s.style.display === 'inline-block'){ s.outerHTML = new Array(Math.max(2, Math.round(parseFloat(s.style.width) / 4)) + 1).join('&nbsp;'); } });
    var R = root.getBoundingClientRect(), rs = getComputedStyle(root);
    var ox = R.left + parseFloat(rs.paddingLeft), oy = R.top + parseFloat(rs.paddingTop);
    var W = Math.round(R.width - parseFloat(rs.paddingLeft) - parseFloat(rs.paddingRight));
    var leaves = [], boxes = [];
    function hasText(el){ return [].some.call(el.childNodes, function(n){ return n.nodeType === 3 && n.nodeValue.trim(); }); }
    function rect(el){ var r = el.getBoundingClientRect(); return { x0: r.left - ox, x1: r.right - ox, y0: r.top - oy, y1: r.bottom - oy }; }
    (function walk(el){
      var st = getComputedStyle(el), tg = el.tagName;
      if (st.display === 'none' || st.position === 'absolute' || tg === 'svg' || tg === 'IMG') return;
      var cellish = tg === 'TD' || tg === 'TH';
      if ((cellish && !el.querySelector('table')) || (!cellish && !/^(TABLE|TBODY|THEAD|TR)$/.test(tg) && el !== root && hasText(el))){ leaves.push(el); return; }
      if (el !== root && !/^(TABLE|TBODY|THEAD|TR)$/.test(tg)) boxes.push(el);
      [].forEach.call(el.children, walk);
    })(root);
    var L = leaves.map(function(el){ var r = rect(el); r.el = el; return r; }).filter(function(r){ return r.x1 - r.x0 > 0.5 && r.y1 - r.y0 > 0.5; });
    function edges(list, a, b, max){
      var v = [0, max]; list.forEach(function(r){ v.push(r[a], r[b]); }); v = v.map(function(x){ return Math.max(0, Math.min(max, Math.round(x))); }).sort(function(p, q){ return p - q; });
      var out = []; v.forEach(function(x){ if (!out.length || x - out[out.length - 1] > 3) out.push(x); }); return out;
    }
    var H = Math.round(Math.max.apply(null, L.map(function(r){ return r.y1; }).concat([1])));
    var XS = edges(L, 'x0', 'x1', W), YS = edges(L, 'y0', 'y1', H);
    function ix(E, v){ var b = 0, d = 1e9; E.forEach(function(x, i){ var k = Math.abs(x - v); if (k < d){ d = k; b = i; } }); return b; }
    var nr = YS.length - 1, nc = XS.length - 1, own = [], sty = [];
    for (var r = 0; r < nr; r++){ own.push(new Array(nc)); sty.push(new Array(nc)); }
    /* 워드는 맑은 고딕이 넓고 줄이 조금씩 길어져 4% 줄여서 A4 한 장에 맞춤 */
    var K = xls ? 0.75 : 0.71;
    function px(v){ return Math.round(parseFloat(v) * K * 100) / 100 + 'pt'; }
    function bord(cs, side){ var w = parseFloat(cs['border' + side + 'Width']); return w > 0 && cs['border' + side + 'Style'] !== 'none' ? px(w) + ' solid ' + cs['border' + side + 'Color'] : ''; }
    var cells = [];
    L.forEach(function(r){
      var c0 = ix(XS, r.x0), c1 = ix(XS, r.x1), r0 = ix(YS, r.y0), r1 = ix(YS, r.y1);
      if (c1 <= c0) c1 = Math.min(nc, c0 + 1); if (r1 <= r0) r1 = Math.min(nr, r0 + 1);
      if (c0 >= nc || r0 >= nr) return;
      for (var i = r0; i < r1; i++) for (var j = c0; j < c1; j++) if (own[i][j] != null){ cells[own[i][j]].extra.push(r.el); return; }
      var k = cells.length; cells.push({ el: r.el, r0: r0, r1: r1, c0: c0, c1: c1, extra: [], b: {} });
      for (i = r0; i < r1; i++) for (j = c0; j < c1; j++) own[i][j] = k;
    });
    /* 칸이 아닌 글은 엑셀·워드 글꼴이 넓어 꺾이므로 옆 빈칸까지 넓힘 */
    function free(i0, i1, j){ for (var i = i0; i < i1; i++) if (own[i][j] != null) return false; return true; }
    cells.forEach(function(c, k){
      if (/^T[DH]$/.test(c.el.tagName)) return;
      var w = XS[c.c1] - XS[c.c0], ta = getComputedStyle(c.el).textAlign, i, j;
      if (/right|end/.test(ta)){ while (c.c0 > 0 && XS[c.c1] - XS[c.c0 - 1] <= w * 1.8 && free(c.r0, c.r1, c.c0 - 1)){ c.c0--; for (i = c.r0; i < c.r1; i++) own[i][c.c0] = k; } }
      else { while (c.c1 < nc && XS[c.c1 + 1] - XS[c.c0] <= w * 1.8 && free(c.r0, c.r1, c.c1)){ for (i = c.r0; i < c.r1; i++) own[i][c.c1] = k; c.c1++; } }
    });
    /* 칸이 아닌 상자(제목 위 굵은 줄, 이름 밑줄 등)의 테두리를 해당 칸에 옮김 */
    boxes.forEach(function(el){
      var cs = getComputedStyle(el), r = rect(el), c0 = ix(XS, r.x0), c1 = Math.max(c0 + 1, ix(XS, r.x1)), r0 = ix(YS, r.y0), r1 = Math.max(r0 + 1, ix(YS, r.y1));
      [['Top', r0, r0 + 1, c0, c1], ['Bottom', r1 - 1, r1, c0, c1], ['Left', r0, r1, c0, c0 + 1], ['Right', r0, r1, c1 - 1, c1]].forEach(function(s){
        var b = bord(cs, s[0]); if (!b) return;
        for (var i = s[1]; i < s[2] && i < nr; i++) for (var j = s[3]; j < s[4] && j < nc; j++){ var o = own[i][j]; if (o != null) cells[o].b[s[0]] = b; else (sty[i][j] = sty[i][j] || {})[s[0]] = b; }
      });
    });
    function inner(el){
      var cs = getComputedStyle(el);
      if (/^vertical/.test(cs.writingMode)) return esc(el.textContent.trim()).split('').join('<br>');
      /* 칸 안의 블록은 줄바꿈으로: 워드에서 칸마다 문단 하나만 남김 */
      var k = el.cloneNode(true);
      k.querySelectorAll('div').forEach(function(d){ var sp = document.createElement('span'); sp.setAttribute('style', d.getAttribute('style') || ''); sp.style.display = ''; sp.style.flex = ''; sp.innerHTML = d.innerHTML; if (d.previousSibling) d.parentNode.insertBefore(document.createElement('br'), d); d.parentNode.replaceChild(sp, d); });
      return k.innerHTML;
    }
    var out = ['<table border="0" cellspacing="0" cellpadding="0"' + (xls ? '' : ' align="center"') + ' style="width:' + px(W) + ';table-layout:fixed;border-collapse:collapse;font-family:\'Malgun Gothic\',sans-serif;color:#1f1b16">'];
    for (var j = 0; j < nc; j++) out.push('<col width="' + (XS[j + 1] - XS[j]) + '" style="width:' + px(XS[j + 1] - XS[j]) + '">');
    /* 워드는 줄 높이에 칸 안쪽 위아래 여백을 더함: 그만큼 빼서 화면 높이에 맞춤 */
    var vpad = YS.map(function(){ return 0; });
    if (!xls) cells.forEach(function(c){ if (c.r1 - c.r0 !== 1 || !/^T[DH]$/.test(c.el.tagName)) return; var cs = getComputedStyle(c.el); vpad[c.r0] = Math.max(vpad[c.r0], parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)); });
    for (var i = 0; i < nr; i++){
      /* 워드: 내용 없는 간격 줄은 절반으로 (맑은 고딕이 커서 늘어난 만큼 A4 한 장에 맞춤) */
      var gap = !xls && own[i].every(function(o){ return o == null; });
      out.push('<tr style="height:' + px(Math.max(1, (YS[i + 1] - YS[i] - vpad[i]) * (gap ? 0.5 : 1))) + '">');
      for (j = 0; j < nc; j++){
        var o = own[i][j];
        if (o == null){ var e = sty[i][j] || {}; out.push('<td class="e" style="width:' + px(XS[j + 1] - XS[j]) + (Object.keys(e).length ? ';' : '') + Object.keys(e).map(function(s){ return 'border-' + s.toLowerCase() + ':' + e[s]; }).join(';') + '"></td>'); continue; }
        var c = cells[o]; if (c.r0 !== i || c.c0 !== j) continue;
        var cs = getComputedStyle(c.el), cellish = /^T[DH]$/.test(c.el.tagName), s = [];
        s.push('font-size:' + px(cs.fontSize), 'font-weight:' + (+cs.fontWeight >= 600 ? 'bold' : 'normal'), 'color:' + cs.color, 'text-align:' + (/center|right/.test(cs.textAlign) ? cs.textAlign.replace('-webkit-', '') : 'left'), 'vertical-align:' + (cellish ? (cs.verticalAlign === 'top' ? 'top' : 'middle') : 'middle'));
        if (parseFloat(cs.letterSpacing)) s.push('letter-spacing:' + px(cs.letterSpacing));
        s.push('width:' + px(Math.max(4, XS[c.c1] - XS[c.c0] - (cellish ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0))));
        /* 엑셀은 글꼴이 넓어 칸 밖 글자가 줄바꿈되며 잘림: 칸이 아닌 글은 옆 빈칸으로 넘치게 */
        if (cs.whiteSpace === 'pre' || cs.whiteSpace === 'pre-wrap') s.push('white-space:pre-wrap'); else if (cs.whiteSpace === 'nowrap' || (xls && !cellish)) s.push('white-space:nowrap');
        var bg = cs.backgroundColor; if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) s.push('background:' + bg);
        /* 워드는 합친 칸의 위아래 여백을 줄마다 더함: 합친 칸은 위아래 여백 없이 가운데 정렬 */
        var tall = !xls && c.r1 - c.r0 > 1;
        if (cellish) s.push('padding:' + (tall ? '0' : px(cs.paddingTop)) + ' ' + px(cs.paddingRight) + ' ' + (tall ? '0' : px(cs.paddingBottom)) + ' ' + px(cs.paddingLeft));
        ['Top', 'Right', 'Bottom', 'Left'].forEach(function(sd){ var b = c.b[sd] || bord(cs, sd); if (b) s.push('border-' + sd.toLowerCase() + ':' + b); });
        out.push('<td' + (c.r1 - c.r0 > 1 ? ' rowspan="' + (c.r1 - c.r0) + '"' : '') + (c.c1 - c.c0 > 1 ? ' colspan="' + (c.c1 - c.c0) + '"' : '') + ' style="' + s.join(';').replace(/"/g, '\'') + '"><p class="MsoNormal" style="margin:0;mso-layout-grid-align:none;font-size:' + px(cs.fontSize) + ';line-height:' + Math.round(parseFloat(cs.fontSize) * K * 1.4 * 4) / 4 + 'pt;mso-line-height-rule:exactly">' + inner(c.el) + c.extra.map(function(x){ return ' ' + inner(x); }).join('') + '</p></td>');
      }
      out.push('</tr>');
    }
    out.push('</table>');
    return out.join('');
  } finally { document.body.removeChild(box); }
}
function toOffice(html, kind, name){
  var xls = kind === 'xls', LT = '<';
  var ns = xls ? 'xmlns:x="urn:schemas-microsoft-com:office:excel"' : 'xmlns:w="urn:schemas-microsoft-com:office:word"';
  var meta = xls
    ? LT + '!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>' + esc(name || '양식') + '</x:Name><x:WorksheetOptions><x:PageSetup><x:Layout><x:CenterHorizontal/></x:Layout><x:PageMargins x:Left="0.4" x:Right="0.4" x:Top="0.4" x:Bottom="0.4"/></x:PageSetup><x:FitToPage/><x:Print><x:FitHeight>1</x:FitHeight><x:FitWidth>1</x:FitWidth><x:PaperSizeIndex>9</x:PaperSizeIndex><x:ValidPrinterInfo/></x:Print><x:DoNotDisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--' + '>'
    : LT + '!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]--' + '>';
  var css = xls ? 'td{mso-number-format:"\\@";white-space:normal}td.e{font-size:1pt}'
    : 'p.MsoNormal,li.MsoNormal,div.MsoNormal{margin:0;line-height:11pt;mso-line-height-rule:exactly;font-size:8pt;mso-layout-grid-align:none}p{margin:0;mso-para-margin:0;mso-margin-top-alt:0;mso-margin-bottom-alt:0}td{padding:0}table{mso-padding-alt:0 0 0 0}@page WordSection1{size:21cm 29.7cm;margin:22.7pt 28.35pt 22.7pt 28.35pt;mso-header-margin:14.2pt;mso-footer-margin:14.2pt;mso-paper-source:0;mso-page-orientation:portrait}div.WordSection1{page:WordSection1}td.e{font-size:1pt;line-height:1pt;mso-line-height-rule:exactly}';
  var doc = LT + 'html xmlns:o="urn:schemas-microsoft-com:office:office" ' + ns + ' xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8">' + meta + '<style>' + css + '</style></head><body>' + (xls ? '' : '<div class="WordSection1">') + officeGrid(html, xls) + (xls ? '' : '</div>') + '</body></html>';
  return new Blob(['﻿' + doc], { type: xls ? 'application/vnd.ms-excel' : 'application/msword' });
}
function download(blob, name){
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/* 메신저에 바로 붙여 넣는 글자 견적 */
function textSummary(q, cfg, link){
  var c = BQ.calc(q), co = cfg.company || {}, plan = q.plans[q.plan || 0], L = [];
  var T = BQ.docT(q);
  L.push('[' + T.name + '] ' + (q.title || '') + (q.cust.name ? ' - ' + bare(q.cust.name) + ' 님' : ''));
  L.push('문서번호 ' + q.no + ' · ' + T.date + ' ' + u.fmtDate(q.date));
  L.push('');
  plan.sections.forEach(function(sec){
    if (sec.name) L.push('■ ' + sec.name);
    sec.items.forEach(function(it){ if (!it.name) return; L.push('- ' + it.name + (it.spec ? ' (' + it.spec + ')' : '') + ' ' + BQ.itemQty(it) + (it.unit || '') + ' × ' + won(it.price) + ' = ' + won(BQ.itemAmt(it)) + '원' + (it.opt ? ' [선택]' : '')); });
  });
  L.push('');
  if (c.disc) L.push('할인 -' + won(c.disc) + '원');
  L.push('공급가액 ' + won(c.supply) + '원' + (q.vat !== 'exempt' ? ' / 부가세 ' + won(c.vat) + '원' : ''));
  L.push(T.sum.replace(' 금액', '') + ' ' + won(c.total) + '원');
  if (q.due && BQ.allow(q, 'due')) L.push(T.due + ' ' + u.fmtDate(q.due));
  if (BQ.allow(q, 'account') && co.account) L.push('입금 계좌 ' + co.account);
  if (BQ.allow(q, 'valid') && q.validDays) L.push('유효기간 ' + u.fmtDate(u.addDays(q.date, q.validDays)) + '까지');
  if (BQ.allow(q, 'warranty') && q.warranty && q.warranty.term && (cfg.show || {}).warranty !== false) L.push('하자보수 ' + q.warranty.term);
  if (link) { L.push(''); L.push(T.name + ' 보기·' + T.done + ': ' + link); }
  L.push(''); L.push((co.name || '') + (co.phone ? ' ' + co.phone : ''));
  return L.join('\n');
}

/* 인쇄: 보이지 않는 틀에 A4 한 장으로 넣고 인쇄 창 열기 */
function printDoc(html, title){
  var f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  var d = f.contentDocument;
  d.open(); /* 블로그 테마 해석기가 스크립트 안의 문서 태그를 읽지 않도록 나눠 씀 */
  var LT = '<';
  d.write(LT + '!DOCTYPE html>' + LT + 'html lang="ko">' + LT + 'head><meta charset="utf-8"><title>' + esc(title || '서식') + '</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"><style>@page{size:A4;margin:0}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}#bq-doc{min-height:0!important}</style>' + LT + '/head>' + LT + 'body>' + html + LT + '/body>' + LT + '/html>'); d.close();
  var go = function(){ try { f.contentWindow.focus(); f.contentWindow.print(); } catch (x){} setTimeout(function(){ f.remove(); }, 60000); };
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(function(){ setTimeout(go, 200); }); else setTimeout(go, 800);
}
BQ.doc = { office: toOffice, print: printDoc, html: docHTML, mount: mountPreview, toPDF: toPDF, toImage: toImage, share: shareOrDownload, download: download, text: textSummary };
})();

/* 바로 견적 - 모바일 명함 (명함 + 서류 결합) */
(function(){
'use strict';
var BQ = window.BQ, u = BQ.u, ui = BQ.ui, esc = u.esc, ic = ui.ic, won = u.won;
function S(){ return BQ.S; }

ui.addCSS([
'.vc{--vc:var(--c);--vc2:var(--c2);max-width:480px;margin:0 auto}',
'.vc-hero{position:relative;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:0 20px 20px;overflow:hidden}',
'.vc-band{height:80px;margin:0 -20px;background:var(--vc);background-size:cover;background-position:center}',
'.has-cover .vc-band{height:132px}',
'.d-head-center.has-cover .vc-band{display:block}.d-head-center.has-cover .vc-hero{padding-top:0}.d-head-center.has-cover .vc-ph{margin:-48px auto 0;border:3px solid var(--card)}',
'.vc-ph{position:relative;width:88px;height:88px;border-radius:14px;margin-top:-44px;border:4px solid var(--card);background:var(--raised);color:var(--vc);display:grid;place-items:center;font-size:32px;font-weight:500;overflow:hidden}',
'.vc-ph img{width:100%;height:100%;object-fit:cover;display:block}',
'.vc-org{margin:12px 0 0;font-size:14px;line-height:1.4;font-weight:500;color:var(--sub);letter-spacing:0}',
'.vc-nm{margin:4px 0 0;font-size:26px;line-height:1.3;letter-spacing:-.02em;font-weight:600}',
'.vc-nm small{font-size:15px;color:var(--sub);font-weight:400;margin-left:8px;letter-spacing:0}',
'.vc-in{margin:8px 0 0;color:var(--ink2);font-size:15px;line-height:1.7;white-space:pre-line}',
'.vc-tags{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px}',
'.vc-tags span{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--sub)}',
'.vc-tags svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.5}',
'.vc-acts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:20px}',
'.vc-acts a,.vc-acts button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 0;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);text-decoration:none;font-size:13px;font-weight:500;cursor:pointer;transition:background-color .15s var(--ease),border-color .15s var(--ease)}',
'.vc-acts a:hover,.vc-acts button:hover{background:var(--raised)}',
'.vc-acts a:first-child{background:var(--vc);border-color:var(--vc);color:#fff}',
'.vc-acts a:first-child i{color:#fff}',
'.vc-acts i{display:grid;place-items:center;width:24px;height:24px;color:var(--ink)}',
'.vc-acts i svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.vc-acts2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}',
'.vc-acts.n1 a,.vc-acts.n2 a{flex-direction:row;justify-content:center;gap:8px;padding:0;height:52px;font-size:15px}',
'.vc-acts2 .btn{height:44px;font-size:14px}',
'.vc-s{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-top:12px}',
'.vc-s h2{margin:0 0 12px;font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}',
'.vc-s h2 svg{width:18px;height:18px;stroke:var(--sub);fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.vc-s h2 .sp{flex:1}.vc-s h2 a{font-size:13px;font-weight:500;text-decoration:none}',
'.vc-s .lead{margin:-4px 0 12px;color:var(--sub);font-size:14px}',
'.vc-kinds{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}',
'.vc-kinds button{height:48px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-weight:500;font-size:15px;cursor:pointer;transition:background-color .15s var(--ease)}',
'.vc-kinds button:first-child{background:var(--vc);border-color:var(--vc);color:#fff}',
'.vc-kinds button:hover{background:var(--raised)}.vc-kinds button:first-child:hover{background:var(--vc);opacity:.92}',
'.vc-docs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}',
'.vc-docs button{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 0;border:1px solid var(--line);border-radius:12px;background:var(--card);font-size:13px;font-weight:500;cursor:pointer;color:var(--ink)}',
'.vc-docs button:hover{background:var(--raised)}',
'.vc-docs i{display:grid;place-items:center;width:24px;height:24px;color:var(--sub)}',
'.vc-docs i svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.vc-svc{display:flex;gap:12px;align-items:baseline;padding:12px 0;border-bottom:1px solid var(--line)}',
'.vc-svc:last-child{border-bottom:0}',
'.vc-svc .n{flex:1;min-width:0;font-weight:500;font-size:15px}',
'.vc-svc .n p{margin:2px 0 0;font-size:13px;color:var(--sub);font-weight:400;white-space:pre-line}',
'.vc-svc .p{font-weight:500;color:var(--ink);white-space:nowrap;font-size:14px;font-variant-numeric:tabular-nums}',
'.vc-gal{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
'.vc-gal img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;display:block;background:var(--raised);cursor:zoom-in}',
'.vc-info{display:grid;gap:0}',
'.vc-info div{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-bottom:1px solid var(--line);font-size:14.5px}',
'.vc-info div:last-child{border-bottom:0}',
'.vc-info svg{width:18px;height:18px;flex:none;margin-top:3px;stroke:var(--sub);fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}',
'.vc-info span{flex:1;white-space:pre-line;min-width:0;overflow-wrap:anywhere}',
'.vc-info a{font-weight:500;text-decoration:none;white-space:nowrap}',
'.vc-acc{display:flex;gap:12px;align-items:center;padding:12px 16px;border-radius:10px;background:var(--raised)}',
'.vc-acc span{flex:1;font-weight:500;white-space:pre-line;font-variant-numeric:tabular-nums}',
'.vc-biz{font-size:13px;color:var(--sub);line-height:1.8}',
'.vc-foot{text-align:center;font-size:12px;color:var(--mut);padding:20px 0 8px}',
'.vc-own{display:flex;gap:8px;margin-bottom:12px}.vc-own .btn{flex:1}',
'.zoom{position:fixed;inset:0;z-index:90;background:rgba(20,17,13,.92);display:grid;place-items:center;padding:16px}',
'.zoom img{max-width:100%;max-height:90vh;border-radius:8px}',
'.qrbox{display:grid;place-items:center;padding:12px;background:#fff;border-radius:12px}.qrbox svg{width:200px;height:200px}',
/* 디자인 설정 */
'.vc{font-family:var(--vf,inherit);color:var(--ink)}',
'.vc .vc-acts a:first-child,.vc .vc-kinds button:first-child,.vc .vc-lk.main{color:var(--vcon,#fff)}.vc .vc-acts a:first-child i{color:var(--vcon,#fff)}',
'.vc-links{display:grid;gap:8px}.vc-links h3{margin-bottom:4px}',
'.vc-lk{display:flex;align-items:center;justify-content:center;min-height:48px;padding:8px 16px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink);text-decoration:none;font-weight:500;text-align:center;transition:background-color .15s var(--ease)}',
'.vc-lk:hover{background:var(--raised)}.vc-lk.main{background:var(--vc);border-color:var(--vc)}',
'.vc-lk{position:relative;overflow:hidden;gap:8px}.vc-lk .lk-i{position:absolute;left:14px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:24px;height:24px;opacity:.85}.vc-lk .lk-i svg{width:20px;height:20px}.vc-lk .lk-t{padding:0 28px;word-break:keep-all;overflow-wrap:break-word}',
'.vc-lk.has-img{min-height:96px;border-color:transparent;background:#2b2722;color:#fff}.vc-lk.has-img .vc-lki{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
'.vc-lk.has-img::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.28),rgba(0,0,0,.55))}',
'.vc-lk.has-img .lk-i,.vc-lk.has-img .lk-t{position:relative;z-index:1;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.55)}.vc-lk.has-img .lk-i{position:absolute;opacity:1}.vc-lk.has-img .lk-i svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}',
'.vc-lk.has-img:hover::after{background:linear-gradient(180deg,rgba(0,0,0,.36),rgba(0,0,0,.62))}',
'.vc-empty{display:flex;flex-direction:column;gap:2px;padding:14px 16px;border:1.5px dashed rgba(127,127,127,.35);border-radius:12px;font-size:13px;color:var(--sub)}.vc-empty b{font-weight:500;color:var(--ink2)}',
'.vc-flash{outline:2px solid var(--vc,#24425f);outline-offset:4px;border-radius:12px}',
'.vc-note{position:relative;border-color:var(--vc);background:linear-gradient(var(--vc2),var(--vc2)),var(--card)}.vc-note .vh{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
'.vc-note .nt{display:flex;gap:12px;align-items:flex-start}.vc-note .nt+.nt{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}.vc-note .nt>svg{width:18px;height:18px;flex:none;margin-top:3px;stroke:var(--vc);fill:none;stroke-width:1.5}.vc-note p{margin:0;white-space:pre-line;font-weight:500}.vc-note small{color:var(--sub);font-size:12.5px}',
'.vc-txt{margin:0;white-space:pre-line;line-height:1.75;color:var(--ink2)}',
'.vc-vid,.vc-map{position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:var(--raised)}.vc-map{aspect-ratio:4/3}.vc-vid iframe,.vc-map iframe{position:absolute;inset:0;width:100%;height:100%;border:0}',
'.d-btn-square .vc-acts a,.d-btn-square .vc-acts button,.d-btn-square .vc-kinds button,.d-btn-square .vc-acts2 .btn,.d-btn-square .vc-lk,.d-btn-square .vc-docs button{border-radius:6px}',
'.d-btn-pill .vc-acts a,.d-btn-pill .vc-acts button,.d-btn-pill .vc-kinds button,.d-btn-pill .vc-acts2 .btn,.d-btn-pill .vc-lk{border-radius:999px}',
'.d-btn-pill .vc-acts a{border-radius:20px}',
'.d-fill-line .vc-acts a:first-child,.d-fill-line .vc-kinds button:first-child,.d-fill-line .vc-lk.main{background:transparent;border:1.5px solid var(--vc);color:var(--vc)}.d-fill-line .vc-acts a:first-child i{color:var(--vc)}',
'.d-fill-tint .vc-acts a:first-child,.d-fill-tint .vc-kinds button:first-child,.d-fill-tint .vc-lk.main{background:var(--vc2);border-color:transparent;color:var(--vc)}.d-fill-tint .vc-acts a:first-child i{color:var(--vc)}',
'.d-dark.d-fill-tint .vc-acts a:first-child,.d-dark.d-fill-tint .vc-kinds button:first-child,.d-dark.d-fill-tint .vc-lk.main,.d-dark.d-fill-line .vc-acts a:first-child,.d-dark.d-fill-line .vc-kinds button:first-child{color:var(--ink)}',
'.d-sh-soft .vc-acts a,.d-sh-soft .vc-kinds button,.d-sh-soft .vc-acts2 .btn,.d-sh-soft .vc-lk{box-shadow:0 2px 8px rgba(0,0,0,.08)}',
'.d-sh-hard .vc-acts a,.d-sh-hard .vc-kinds button,.d-sh-hard .vc-acts2 .btn,.d-sh-hard .vc-lk{border:1.5px solid var(--ink);box-shadow:3px 3px 0 var(--ink);transition:transform .12s var(--ease),box-shadow .12s var(--ease)}',
'.d-sh-hard .vc-acts a:active,.d-sh-hard .vc-kinds button:active,.d-sh-hard .vc-lk:active{transform:translate(2px,2px);box-shadow:1px 1px 0 var(--ink)}',
'.d-sh-hard .vc-hero,.d-sh-hard .vc-s{border:1.5px solid var(--ink)}',
'.d-head-center .vc-band{display:none}.d-head-center .vc-hero{text-align:center;padding-top:28px}.d-head-center .vc-ph{margin:0 auto;border-radius:50%;width:96px;height:96px;border:0}.d-head-center .vc-tags{justify-content:center}',
'.d-head-cover .vc-band{height:168px;background-size:cover;background-position:center}.d-head-cover .vc-ph{margin-top:-48px;width:96px;height:96px;border-radius:50%;border:3px solid var(--card)}',
'.d-head-cover:not(.has-cover) .vc-band{background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.12) 0 2px,transparent 2px 14px)}',
/* 사진 배치: 프로필 사진도 왼쪽/오른쪽/위에 크게 (가운데 머리는 항상 가운데) */
'.d-media-right:not(.d-head-center) .vc-ph{margin-left:auto}',
'.d-media-top:not(.d-head-center) .vc-hero{text-align:center}.d-media-top:not(.d-head-center) .vc-ph{margin-left:auto;margin-right:auto;width:112px;height:112px}.d-media-top:not(.d-head-center) .vc-tags{justify-content:center}',
'.d-svc-grid .vc-svcs{display:grid;grid-template-columns:1fr 1fr;gap:8px}.d-svc-grid .vc-svc{flex-direction:column;align-items:flex-start;gap:6px;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--raised)}.d-svc-grid .vc-svc:last-child{border-bottom:1px solid var(--line)}.d-svc-grid .vc-svc .p{color:var(--vc)}',
'.d-dark .vc-svc .p{color:var(--ink)}',
/* 항목 사진: 왼쪽 / 오른쪽 / 위 크게 */
'.vc-mi{display:block;object-fit:cover;background:var(--raised);border-radius:12px;cursor:zoom-in;flex:none}',
'.vc-svc.has-img{align-items:center}.vc-svc .vc-mi{width:64px;height:64px}',
'.d-media-right .vc-svc .vc-mi{order:3}',
'.d-media-top .vc-svc.has-img{flex-wrap:wrap;align-items:baseline}.d-media-top .vc-svc .vc-mi{width:100%;height:auto;aspect-ratio:16/9;margin-bottom:4px}',
'.d-svc-grid .vc-svc .vc-mi{width:100%;height:auto;aspect-ratio:4/3;order:0;margin:0 0 4px}',
'.vc-txb{display:block}.vc-tx .vc-mi{width:100%;height:auto;aspect-ratio:16/9;margin:0 0 12px}',
'.d-media-left .vc-tx.has-img .vc-txb,.d-media-right .vc-tx.has-img .vc-txb{display:grid;grid-template-columns:112px 1fr;gap:16px;align-items:start}',
'.d-media-right .vc-tx.has-img .vc-txb{grid-template-columns:1fr 112px}.d-media-right .vc-tx .vc-mi{order:2}',
'.d-media-left .vc-tx .vc-mi,.d-media-right .vc-tx .vc-mi{aspect-ratio:1;margin:0}',
'.vc-note .nt .vc-mi{width:56px;height:56px;border-radius:10px}.d-media-right .vc-note .nt .vc-mi{order:2}',
'.d-media-top .vc-note .nt.has-img{flex-direction:column}.d-media-top .vc-note .nt .vc-mi{width:100%;height:auto;aspect-ratio:16/9}',
'.vc-note .nt .tx{flex:1;min-width:0}',
/* 플랫 카드: 테두리 없이 면으로 구분, 큰 제목, 넉넉한 여백 */
'.d-card-flat .vc-hero,.d-card-flat .vc-s{border-color:transparent;border-radius:20px}',
'.d-card-flat .vc-s{padding:24px 20px;margin-top:12px}',
'.d-card-flat .vc-s h2{font-size:18px;margin-bottom:16px;letter-spacing:-.01em}.d-card-flat .vc-s h2 svg{display:none}',
'.d-card-flat:not(.d-fill-line) .vc-acts a,.d-card-flat:not(.d-fill-line) .vc-acts button,.d-card-flat:not(.d-fill-line) .vc-kinds button,.d-card-flat .vc-docs button,.d-card-flat .vc-acts2 .btn{border-color:transparent;background:var(--raised)}',
'.d-card-flat:not(.d-fill-line) .vc-acts a:first-child,.d-card-flat:not(.d-fill-line):not(.d-fill-tint) .vc-kinds button:first-child{background:var(--vc)}',
'.d-card-flat.d-fill-tint .vc-acts a:first-child,.d-card-flat.d-fill-tint .vc-kinds button:first-child{background:var(--vc2)}',
'.d-card-flat .vc-svc{border-bottom:0;padding:12px 0}',
'.d-card-flat.d-svc-grid .vc-svc{border-color:transparent;border-radius:16px;padding:16px}',
'.d-card-flat .vc-note{border-color:transparent}',
'.d-card-flat .vc-info>div{border-bottom:0}',
'.hl .vc{background:var(--page);padding:8px;border-radius:18px}',
'@media (min-width:960px){',
' .vc.two{max-width:1080px;display:grid;grid-template-columns:400px minmax(0,1fr);gap:24px;align-items:start}',
' .vc.two .vc-l{position:sticky;top:76px}',
' .vc.two .vc-r>.vc-s:first-child{margin-top:0}',
' .vc.two .vc-gal{grid-template-columns:repeat(4,1fr)}',
' .vc.two.d-svc-grid .vc-svcs{grid-template-columns:repeat(3,minmax(0,1fr))}',
'}'
].join('\n'));

/* ---------- 체험용 데모 업체 ----------
   전화·문자·계좌는 실제로 연결되지 않도록 데모에서 막는다 (bindCard 참고) */
function demoImg(k){
  /* 글자 없는 작업 사진 자리: 타일 줄눈, 벽지 결, 마루 판, 세면대, 창 */
  var bg = ['#d9d3c7', '#e6dccb', '#cfd6d2', '#d8c7b0', '#d3d1cb', '#e2ddd3'][k % 6];
  var ln = ['#bdb4a4', '#d2c4ad', '#aebab4', '#bea98c', '#b7b4ab', '#c9c2b4'][k % 6];
  var s = '';
  if (k === 0){ for (var x = 0; x <= 400; x += 66) s += '<path d="M' + x + ' 0V400" stroke="' + ln + '" stroke-width="3"/>'; for (var y = 0; y <= 400; y += 34) s += '<path d="M0 ' + y + 'H400" stroke="' + ln + '" stroke-width="3"/>'; }
  else if (k === 1){ for (var i = 0; i < 400; i += 18) s += '<path d="M' + i + ' 0V400" stroke="' + ln + '" stroke-width="1" opacity=".7"/>'; s += '<rect x="0" y="330" width="400" height="70" fill="' + ln + '"/>'; }
  else if (k === 2){ s += '<rect x="0" y="0" width="400" height="230" fill="' + ln + '" opacity=".35"/><rect x="110" y="200" width="180" height="60" rx="10" fill="#f4f1ec"/><rect x="190" y="150" width="20" height="54" fill="#9aa29e"/><rect x="140" y="260" width="120" height="140" fill="#e9e5de"/>'; }
  else if (k === 3){ for (var j = 0; j < 400; j += 50) s += '<path d="M0 ' + j + 'H400" stroke="' + ln + '" stroke-width="2"/>' + '<path d="M' + ((j * 3) % 400) + ' ' + j + 'v50" stroke="' + ln + '" stroke-width="2"/>'; }
  else if (k === 4){ s += '<rect x="0" y="250" width="400" height="150" fill="' + ln + '"/><rect x="40" y="250" width="320" height="20" fill="#f1eee8"/>'; for (var m = 60; m < 360; m += 60) s += '<rect x="' + m + '" y="60" width="44" height="150" rx="4" fill="#f1eee8" opacity=".8"/>'; }
  else { s += '<rect x="60" y="50" width="280" height="220" fill="#eef0ef"/><path d="M200 50v220M60 160h280" stroke="' + ln + '" stroke-width="8"/><rect x="0" y="300" width="400" height="100" fill="' + ln + '"/>'; }
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="' + bg + '"/>' + s + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
/* 판매 사이트 첫 화면: 바로 견적 상품 소개. 그림은 디씨젼랩이 직접 만든 원본(WebP, 외부 사진 없음) */
var DEMO_IMG = {"logo":"data:image/webp;base64,UklGRnQOAABXRUJQVlA4IGgOAADwbgCdASqQAZABPnk8nEmkoyYkIjLJaMAPCWlu7xASB1LHisZk4hYqOJdroBCZb3XljAN9/8+z+9byf+q0uVfNPnH+/fkb8R+gHnLBT/bP8rxL8AL1F/k997AF9WuI7uUeOqoCfzT+/ehJ9Oehj689hL9aOuT6O4Jt9QM/JGwm4ksWXeDP6c2l5Du9mQ9PPtKFt3j4m0YSxyVG9AcbZvSs5TUSusXjXbenphPl710/aN1eKFBEXtfQxHF7V+qOLDy5YbtZ0eB/H3UpqmgBoABzBHF4tcIemJuJCRHL5OV2PqHy1PgW0Fdyw7sXP5J6uvPRfQtAhg0PtJH6SVz29GeleN+83qI4vCl9dh4cxiO5JW25dmxfB3FET19nQ7jCDzAaHonFPIIYUdselrgI/ZhOJpYUbmvghoMCeJkzhoSRSilqe+0Selkgu9NIqDN1Bu8jd10Umf1qjtM/23JEIlc0NMOAwJT1rQHw2q2MyBxVTxhi/ojiVutejh16aA3EzfPnQzXshOqEoWCodu7Tcdes52oFkt56KujCdntD52WMU4SHAUUzzWCQOjkNGD1UKYloY3l9YOlS8oh2S4bfOFSBBBt6RxFkbkIEb1uV6FNV7kq0ke6Umwuh2Kpq8eovURxeSM+qd42PRppO3D31ZiVHXc6M7yXqD21KGwIseFck7Ot+WEbZVgyj9xn0lvCKhfIW7ucc49T/dTCPJMmRw/STkidmX1sC6Jb3XSaT/nTubtSwpg4dnFshAUMcQOfPxa/dwjnr4Nn/8TTktBcm/apDvcI9G82ECdoekIV769XSH+Zebs127/fpMdesXKmGOZQIoEzkM6xIEsWXPMNS/m8/UHiweVs0aCvqp6PQf2O9I7f2Q+4Zs6JTkQm2xHofYnb2cSjIIskfFOtNzc8F4wnVhIj8KK/ToEUJ6FR/HUF8A4vAKrBzF8rzFB+hrfGuE5G5GDcQOQNGxW5ludnEnXjXwZhQpUV5Tt0lJZ7VxczSGUtOWVbl8r1TcKI5NvHXTvvr7nfFh5FtOKyNVe6ljmPH9y2GYYMO8jBNfiqjtOdn5MmOOfxNW+YWrpl+k9D4sCqUMaSecnCLK/qbzryxLQF35hdv5Xtv5hVaJgLnWNhkG1Z3b+TPk5Alin7Bwu38r4qjT6WNs3mrb69yti/elyN83RROTwt+Hp0a6Z6OGo1EIAD8RbZbIB/GKa1SGJ/QL4s1FmkK0iIHNv1xE0ibUPflHG6qd3T/+S5dMD+tMil8ImkTah78nmAnBdi0MfxLeKk7zcwDfKI9MhaubwUMhvPycarvXHIIfRRuBJdho+E9YWKUWVn///j1Rvd0u9CbBocjH5P0TjriGDz91vdAZxU0IG8gyC+83g3kmjCc4dbBJDSk++gJeeKdlCiY82HhV3qo9jpbiSNz0hNgTTfPuF5ITux1bxXfaoxf8TYtEKF0ATvG72jHXPvVPoEIBot31YnrtOcuR1DiCe2dPWo/ZuFTlbULJ22ItLaWLatMgTjO64CgTkLlFxJ/aA1TXxMf0gcvLn5BErgalTHyh1xZa6KFSqo1HpYBKlrLuAZHzzuxqztaxhSwdi4f1rGrfpaGHX+TuanSqHna1hnx10BBdDF/alsz13bke7kTh+Os0Yawh3iVlvGCShpsD7DoY7cfZpIN8edQNG4Tuir6PcJE9ALClS7rSR+B+bvwg027yNQdsoJRmRW7sPrSnmNvSkdFbymlmLHSrvqeqZP5bLwrVtPMG3pjbpbgkz5hVRrHzLl0KKg0V5A0CN0k/Xx3TRs9nl46Y0CMm1JvuKD/GksuEL/49ln/8KG0tDA18XgdA49YxqE4JrZocCgmaTW7vqqRG0wrFDRfvZeAQ9DczHluQeWF/fEj/oXYhJQ7Lch83D4qxcPfItesbx1ygbfH3zWY1ns45sZNvH1Sjg2aMa4hGKhMzItMUcGrah31mBhFeWpSnfzY70IYQ7TFhn3Gz22x7Q7UzhzBn/8S3JZ7/0Bva5hXlvjz91bFxWLCg7u8NSyyv+iEXnm1/ve+MPBYV1O8ePE+utK5Ev7NCJxh67pHhGCo478897oVaBYivT3FUoDQR5mpB5VpUP5lj3bdmUNy1WjqF0T8BHcDNqN9NGOYOsDsZ0Y/hOKNOZJaF/TZBEkGw1AX7szADZ6pwo3RfFJF/d472+jdMxC/phU+LX3Ris0f8HKEsQPRUyslgEsICVRt5FlN8fCBjjPhwDfiJcrdUjDGFSxEaMrRPXUI4EhZE5FFcIBxLJkm+ApsRqGm2DvowsWz8g0PJkOGZ3YVfdRAPR3PUbat/v/WbECsnDj/nidf+feSVhIk/xP0sntUvGcJk3Vo6gzTJdxvCbQI9L9xqsslaEfb6Is3d41+DlQ3BbeRZLWzGXeYD6DvsqiC1bf0TOMl8LoFfcu1Pp+SXqE7VUhcRD/BtyNIq0chpgfnBpIi3ZFG7yvupDL2M4MXuJuAYjZvAsQ1DbtHR5ku1IS+fme80/xy2wA9Dz+tf52mx7LIKHOcLcwV7xdCjnCQY8npLRgZ82Vk0wXAIfI1fhdPRvhMaB1bgE4PRTeyS7/L941M/AEVTzAQZNGC/Kyd+oRRrdNTy8o9SX0kAPHmX4e6Cl1n3c6wNfO8+gHVgCgZwifuEa30sMlMwbCduAAMZ6Yj4IEvR9m4eVx/IyqSNDBPUL38+o1tdbRZ0PmqXkeRlbyfJ8EPxPU4shLV8B8qubi6/mrywzXwsMua+hCxy7gzvPNQqk2TcbngckfXH0lfyCGOCxyWrxVJNXXOZtFBCRTqCsTrdpHiT2PCQFKvyg91wBFSHae42MRIVd0hDCtGCRBRmso8RH4cCmfk08xrjAz2KZzT0vuZEob7VoTvZLsAVBRwL1AuP6BUupKVhE6t5yRbXaUy94Ab6rbwopXlHDeEnRvkaowB4ycGkMUznDJWeRcu/182+CwTVZGBi/zjyAjf4ntAr8XrJ/EPYr4QLj5OQJvBbEcYHXGBUlhV0inG7vlEl7vnHrAFGaBQb/wujfQI6PTQ77Q5wFqQo2qE5d4QmIPQqLjvqkc4LNuvQhatn+H5kX6WJR++XJSm3fOuALFnAO5zS/QgWiTgFUMskDgOi9O3MZuw3i3EMd+NvvD2+7APrieRtW+8jYy9+Fs9HvJag6tYDmhW0lvKqoaysJCImncpluEGL45kCZuqLKjH/2mInu0zr52JDdxR6cVbxYyRXZIh7VBVCohBE1rzEyG6CDbPE7kSFJMlrkV4KPAq67HClpsWAS49UEpghAyeG3qEqt9MKoIzpiiIHADkRNleWs/L7J1Z3GGzk60YzmaKmOybm/t9bH5UW+IZnbiwvnNi8AQUXk2AZRyC6FLH0/oSuYue9f38NQ8wT2Cx/MJmrYsZ5U5pNwnfThYYFgT2qL1diPfhrLO9Rpn+SHC25QfAO3Dly5xaHFDdrJ2vIkMnUBLMtnSDABxqJXwTcdESRJnsmt+GGVfXdkrUFtSa5OS379I9ahwtJ+imb2UMnGmMy8tTr+cckHePbIzIrInyWJuOuC+YHYyDrpa17j7qZaWzzPhKQr84qEypUmLqnn5gC7QDqPrF9AuEuDDMTCN6yzk9BOH+BvJ3vYIcxSJ/dYtTUGz1ES02ljovJ1n4YTCAZqbgIWsD2EF92VHyOxyr/xfSj04bY0OAmv4z/RMc083SGD32fkh2JYhfGlt6TsGVAalrXRc1EcbOX0GTv1a1qPw6BT7RI17lJIh9nGCZ+EjJiRcTqSSK4FKs8+nPpgHECiPD1LjD4R6Nlccp+31GRje5/Ld3BQ7d+ESe4AHqs83Upn2S2w5tZJVg4pKrDoLX3lOUyv8V4rbBjNJldUwjK6qFRMk7/frY+wtQrZBKAjZwYixAdWmf+rP3ijl0ilcy4O/BWUIXJnskoc2VJV1b2iw95IBkop0vDX0Hj62AshXXARDvUXaJ0WiGf8WNyXoSIPi4qvd4xCcUK6MVAUHaqgVC4IuE39/uWzdjzvj77fp1Pt6XwQx/hqBMtq0RAM6zeLI+kDW/2udlWPZNunvTKYkeLLuPFbdsAardZg58XU/i8cceog1Pd/Ox/jsyKZvB6Hqp+isarPVi8sIWYHksh5y4Eb6GQPEA1QVkfaSPI3vAcWBA6r3vwVLWXHwuUaDDSUz4P/IX3XQnSVOHJM+vVmSgap77mJSfUVAqIVzYeVWSOjydIIZXfzBbgXnx53MtJI0K4Hj1rSuI904fURZhqkZdL78JEj0z2ZJBoDyOJPCdZWEXDTzhFuprjWSYZbrU8MaXQ7KyB1OXRX4rix6PSIUmwGRYa9rW61nKsVvvWuRfbhybne79bvQV/dvMU1ZcCACbk2+ce1MElKk3jVFsDhl0uwy26UDsbEmX3MYiBFJHIaeLM/TuEj7FB7h39rHI6gDsF/u+TS1w7CZO1uIg7SHj5J0DqkcmGSmI58oKMH61ZFtf9nIBnki9rZ/JJ6qXJUyzOKgUAPmHRfrHK/sMV/UBP7cexXIL6WYVLBcD8yghEkqnMwBImZk+Hcwc5qPbuG+b05sz7CPUZf3eZggO3yPDNJ3FEoNHdrolEOYYh5LOPwjfwP6gG+C9nGuHbAVUE5CBRZSn6ieNKnshn9rveTWFi0Ccu4rv3jNUwCcQ/LI2BCjaqGoLy+j4wWDOebDuZ6Kl+N2VAEv++s4aRJQGI1DcD2iGxmmYdpDYrDuTzrHfg122x2RRq78roF0MtpAOiFhjpjtYvfpwLvi4yVZLaRbpQ+9Ct9kIop2+PQEdBS/hB6x8lbwjNQFaR5SHs027M6rfcK6KrjAXuPHTjdLyhZlbFVb+a/yB0Hj1OyXuVTnTZxqY2xBpxfUxmjWfcoghakCCvw+wDMZGi2KgFgJR14eF9HibIexVKZd+jelvM1vkAih8p4CAAAAA","cover-quote-blueprint":"data:image/webp;base64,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","basic-site":"data:image/webp;base64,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","custom-site":"data:image/webp;base64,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","incheon-visit-setup":"data:image/webp;base64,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","quote-link":"data:image/webp;base64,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","quote-approval":"data:image/webp;base64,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","mobile-business-card":"data:image/webp;base64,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","transaction-statement":"data:image/webp;base64,UklGRkxHAABXRUJQVlA4IEBHAACQUwGdASpYAlgCPnk8mUokoyIiIzNZeJAPCWdu2ARuOzeqiqZ/++PCaif0/KN/oP6b6Pyxv4Bzw/8fv/PLy0dZxMPLRc/B9sAObsNA3xFanHiJ8x5XkHXo1/4/Tv9LPmA/ZL9ZveV9H3+H9Hb0hPVH/rn/U9gD9u/XC/+H7XfDx/pP+v+1XtOf//2AP//7c/Sz+a/q/6avpH85/i/zB9D/xf6D+/f3f9wv759G35VlT+c/tf+v6J/TP9V/cf3j9t/+94Y/GT/D/xPsC/ln8u/zv9z4HvOP996AvqJ9L/5v+V/yft0fK/8T/Hepv14/yH3KfYB/I/61/w/71+OntD+F59D/4P6t/AD/KP6v/xf8X/of29+Rv/s/zXpL/Qf8v/6v9H8BX8z/uf/g/w/txf//3f/u37JX7f//8WSw5LpOoA2wwHRyKGmei5flJ1ANeLjmw0s0QZT3OYDyP2UdcXf5ksNuEB+DzcmXaHkZXR+y/xIlcODQIbkz7Z5uS9sO1IAG+BMLtDSAzeYyCRfSc4B3BRGD8YOz9y94IWVmjPQDab9jXknUf+JLGfRy4Ibk03QsGWK5VrEkK4WT3B6QTdQXVRCJbbEvsNDg0bBu/vRoT/vkoaATwQLbXqSlzFSwPEmA7KjzBal27Z/BOY1yjkMy1ck21mM07YeBzAOMKWc8/RnWQI6hID6vQeapqnmpqqvjKY52qsvFTwhJs0JtgQAG1Ur8sgVzFmY59weCo7yJaSrLLOBnZ17/AEI8DC5IJv99r6pjNmiaelelG3gAkKEZbL2x3RdMnTPuZ4AO9NLbY+7UYWlguDnhuC0NKUEi+yv/tkzgbjRLDOUkG1OUNeftetlK86eojJm2fqCqubAHW11U7aMEum/fuGxMc1IU6MXFeXinbsN+/wgnRfEKQPrkxkrrYCGqN8ijykkCpgpdOoZ9v0YunoumRvPH0Aa2Z5ndmhwXC3SeDuarNDiNrQkBSI7DXVqUu4isFim3u+6TeTPczevp9NyXeqtTkGAesWEiaYXTq8JClZSzOsoFzokJ8ssgXaGbtNGgg15+nmRWQ//qb+9+IsYyxfroQFBfveMUU/LbErEcLn2lc2u6IPW1jH+BG/HLUgrLtWJeuxc5bXvmzPrC8n9hUb4ayikHWEnYk90SotUI6j3fywF/Dh4AFcPdFo46bp389Ki3oJ5IOwnv9sTsT8BuA8CwUudlM6o06c5tL/mMIffBCmRL//9VXzKu4CPKTl5JiL0WTPKaXv156mA+BloBa3KHqhcuyBcqFrDhgXxPM741bGQK9c3P/NxqQXBfqf2xtublNDq3Lb+lbq5GpxjKt/5bW/pXVXBKVZaXXswk/xo8jQEVXvjAz1EqcWlukWAOPkHceA/eixpQeeqaZZArnqPzMg6nH9jZmIEuyIm36Ha/lczVYYkFdL02e+kvrb0hz/MQ4GipG/aBDFutZZIP0rWhN062AY2KFkKRUls32k5BBqPTeTkB9UmIuE5m0ZrwIu5qNhUUlqINp8WwN0YO7/SAjCXoGseQ+kbRaNzWEL5Dx1d/fAJOXO2OZKKIaaxUDyM7N/a3d9mnVij/UKT4CgpG8w9MwCZF5lqvzmiSNXRFjx9ccs8G9Tkd0YO+4Jc5jsJ2dSyTuZ5bSGD2lXOsh8BEHQlgz18C69FQTOaW/PTHj4JsTem877C9oFl1R9w6xYaV0RSVN/htZ3RXY8M/xGd2G0r/s0QVCzB6PMdsJQ4mMzxwoXI87O/sAWIVfzH+QV4H9CzVT+JKSafdPg4hH4dc/6xHJuXDiV9yVrliAh49F5SrlBh9QSHhnyTnLu4NUymYJpATzff9UU6HO/lBqHdkrI/yA8xUbRZAxTWdQ+7fjq/1eb+tTaRkwdi0iFRnLjfsv5ed3ozO1Mu9wtUz7T6kaQ/7L+/jeahp+VwhQHKlOvNBQ7Uk7YSXzTKMK+YPnitQ1ohzpv1Bl08/GPRiy+8grKrOzePg99LPp7pdQuwIgwehjmh/zp2a6kh/bVNOtdsVSRBiafuZfdo4mZB3JSv0/Jcusnxv2jxlE9en/hWG1bH7L/Br3m8solF5PP0foxxX1JMonTDzw/i/SrHIxzifLqAxUu2iwSowCDVWK9Hz6RYF/HHe/ypt6dfydV8kkYslQmXpt85jCxZ7COWiPG3JsWUfcQSUs7uaACsctc4UXPvjhbFxaWHBMAj9k6uzrv4bhmX+lCVj0/P6E5DcxsAevmrqxc7LO5Drgdwhtm4ZcoQBmlkpSaSPe1tM9akLeUyliOUpB09xMoq/BVQ+YZ78lU96senJmN3xJO3G236Mk7vs5Vj99zIH7zOtPjMGtXebgnowd1s/oG1xrDVxlla3eAIPIiCGnE0eEwD+ofXi6yxaLqVnXZ6q2JcYL9B8zU+xS/aBRj/31/8bVaSCiuM8tmPiRo9tJOn3SVJfqDx8/7a4yW8RO8EyGqrBCAlAtITUprzp27EomfbOylScsCzDAA8GILqzonlyYKF4vqO92IzTyqx5KO6+FonZHIM4HmApOEOFZnv89u7bC+MQSZYlfqgGjIEfsB8wD/tjfHI9770F1+UcOJmq2ajyjQE23QJjB4as7V4Ce1alOpxaRDH1+mmMW478HCqeGxdH+9BHFARuDrhRtz/iEwL/TiwRx0N31rcpQ/PadVuT9By+92J4/u0H3k9hpZDQrhFVJ2YxRoB7ggvGrx+3YGIIjwzXRz+W+bkz6to3Xe794hlPTO5f0VKeSnbcQh7V+VtG0b2zZze837WJf90v+1lHPEG8Do5dT4RO6Y7S8UXksB0glmOlas6JIMHRP8Ajw1Z2llNHpv3IlLtLVK32jQqmwzet1xk+TaQf+QsC/IuEKSW83bXseXIGzGX5CJy5jnY3a7ORNYWQIB08Uie840UyjjYpZzukoEsFOr44W95Ey38yTFOfWkVs2o/BsDguIlBO1YCjDWfvw1mRtsw7LQtlV2vTBsTbQexJUrlTJ03FdsJJEzGLTUoQY6QBUgGdUO/q/xmXAfieHKgaZ9qeETcbRY/oQADpjxi7pKES+0x/8VfBRxQGpaqEmzA1715GVd/8n93PdhMG5AgAJdE2TdhvuWQdZXqUVloWyqy7n1aYNZPR/H+Kkoyp+GgRk2vkVTdGDsQFeQVlVloWyWFng4bL5v9JIKqE3GsSomxHkMan4ESjyag19HpTT4yMAfP/EesHVakQ5gPFC2VVqClWBnIwDvC0RqlHzAJXXxES4ZIX9MaeYWwGOzb1THGU00vesdfuzrXmKsDg0XAO/lFQgfskSdXIltRSPYWVWWhbKrJ78VM2GM5hSk8qbWG2TdhvQZT/GebkytUUscrZVZaFsqstC2TbFjS/VqMGh8SWPloCiKiUT9ZaFsqstC2VWWbXs/y2t6VUYPDeyzrc3kKQktC2VWWhbKsCBr3nQoWH8jfyZ9l/iPxSkJLQtlVloWyquVkGqE6uAXBpCu/ElgFT/n/rTyTVPH1Y0qjP/52Am+0KfWNStJTvuYikJP1GKYFO7n379/zLBVd3xkZ9Ixb+TPthGGdC9M4fM72iY9ZLddAm/LYsGqSSpxLOllBxqonkfru/W5MkNaf1IDDmTI7d5uS9sPgIse3lLOwiZJTzo+gAAP77owcBklYHYU9iVPd8FcLvEx7n84SIdsZXkbdjwHOlK0JpEvYVB/lGIOgsnWSzREAs6S2uFQf5Rbv+c3cW0PXt8sYYxYU+VwsNaYCp4VB/lGR9d4LFF4ls+wgMx/wqD/KLrwUSadRL1CnyuFhq34RkhVnCoP8oxAhdgfUPYdVmcTSEeQHWzBEw2inyuFhu4WAvWUjyLPrACgyQKUb7K8h4IDk4P3y3A5LzfVA4cdDC9Mvb5wWEow2J3srG/0mPw0qLItxMZUyzYN/EzmaT2jB45bZFwUzxLzcWbxNSp/sJGcG5qfuI0xmmJN4m53/W0XhqH/GFK9Hje2HjbsQGvEHDpjbsbvWKpIinTLLzWy3V/dbs9vmeOeOHPPbHkBcuWx05LI9U8o2wewCltbKl/e4rA1vxZ87UtVPMiYZfpNLuI30Htmns3E/aUK5dL5hh2ftUYPRR65n61WHAovvyv685J0kKYUyUJuZdzDmViMbaceGJWJjI4yydSNBT7ohgiJjAlUMxU3xSGj7m+JdEg61mGb+S/PXKoOG95MHPCZG/JA1fai9rXhflAD3ab/vIwKdxB+w3RtkwP3s9BF6uXQ/hTAcrjAP2IYzooJHkowNT1Mexk4xO52i97HGaK6FeKX71ojU/sS0c1U+dDnoBdPUiyd81HI003874P3ClnPKlniio1Q9Y64OKWLuRNpMFKPHR4w9K182IYiQKXgUUa1bz2ikUGSc5FMLMvr7Bn+z7gAHtnVyWz4J8+undF7LjTxgXE57CTYZSqvxMVQNKWBDo69KTs0Zk4ywNEt967oErShE/tYOlfkWjh18fJ7GYqHawqFMVoK9B2gbok4+DNwoMc0u9PrHjtRvUiRIhSBNvGPb+38tDtzfgejJeurJ359GDz3Lx8b823E7UtER4tYCnkmOswSmyeNlIqnowsUV1e/h+7XTGTwNctZMHttHKWfg/i3euE/pZQOTnNCsxtEsarv7THTXwY5Zj/mgsf/Ctl9WKlv5t8tJlzyRpltKO7M8aiuF82jvD5X77tNuLp5mil1DZ73ezw5tss7K/PPGevxMDles2GOwyxXJnfaROZN6Vb1ja9GCahJYvZbqlogaUikblDJo+TB9Sxw1PT3Mf8/n15mMlWguwWtJuGNfhdmEnatttrmHQc4Vaf/MAabqFRGWJN/NefntyT23JCiCUAlj1TxGyrTC1mJnKOaaw1YAvpZ+jEalgVi73YtZnaXCoYuZKr13/FPlcI40rv9bdWzrS7fSwxSlPiTtP642GSPRAAAAAAAO3kWuH6XTvyHnbnOEtVlG3MqlYtiKepMeYBtsES9CxFcQau120/aMWuRj4XyauD0HhxH3ZsApUUHhJrkzusNGXz+hjba+Te0SE6BvvD7L1jDOxf4PO5j4MxlH8xJy1x/K3r77++dUv/GfLDF4tFJjkMJTEl5w42JNvEQ87w+AxF/vzYJrzfNMLS1IdsdJ/BBi68EYsFcgW/GY/AqYV/mWRR3NOnPWCopx0eYaKGDXP+jwtIRQFkurulE2/r3uvcwDsLtcxDbuv1oc4qks/MIShsqbtuiwRCILYod5pahye0nk+jom5XVUtIEgGAD9Z8t8+2A9aZR+xqx+NtQpdZanO4tMPLPv1Ghv0/gd+Dnt1QuUqjGefHVIp8zYdV+PMzNPtnEMnn3kro4nPxCWKDFXkyVq8jBJ8mWAkFReehKeoqSjvO66mELL+IvRT6dWi6P7RHwJ4yi5PB5voZ14VHgD+9/McKtMPVm9ateQYzTLvJSe612ANglcyYtK+FkguLVFkPI7XbFOyGr1nWKb5oFQn4aZpyJJ6iBXT+zXHZBjUGSCT4IXiVWGb45ekoTzwqPUCXb+TsXLdnKqTuy/45OafOzlPEWUYPJGTlVY/uwxYgcixgX3lezQ2w4FSe0neqx7IftWJkUbgHSbhii+eCs4oXcwKeNJN+4X83uIjZ8FL+hj+DZTMvuGYyGNotrzkBSXgQo/qR7tMIDb3ZKGR99zHsAfPn6SmaePfxYKwqVyFMyHOTyijs+XPMolnlaU+dtrAyMvMGPcWZ1sHpUy9hL3bcAA+7LCGMjFQkfRC0kMW1NaaFKpud/39XNZArP/pBrf9mxwfQuujMyK3tO/88Ogo388ykdegVhQvny6J9L5V3ql/JskuNaaK5jJX9bM6GIT7vrnpyQ+dopufDzriegf9dfpAlQr3yGqUCJFjmwmyr/hu6//AzncJ2zfUpAVgA4NnmaIJrcwjFOla4trSfl7K7cbrJoWqW3M+LUpsXoxiaZEYRm870Im30Yo55YRZY+X+YvxVwj1CU5ULEghtAT6lx5hducEyL7D8QFHo2iwZP4i/zhT6CThlSqkt5m+1GDN43lIif7XexmSmdniFOfF7smqq9YoKszZ4XhPUUOXuviq9JEWG4uSqdqpIS6ElE2knkO7Dg2UEMZ/Vi/Uh1u0IHLW+u123dONdcgJzXdASpeCoxNgd7WauOX6ksKT/hnu/WdTfmAnLpFPevrNZqWNmbOpUGHNRzB2aqtoHAvOA1mlOSa1ocdFZGPxA+ey9YdpmevW0IudcF9KR1/NxQkrMrPayygP5SPW0j/JydtsFeN4lm0Kpt3DMCeKOMxkGyC7d+2szMSfZzAWBR4pfG+QrOv+Ii0lgAAAEDha3sLCKgs4Mll5dCVAs8FWENh+kAti0RdzI2GbS+uUdR1DoSm/0oFdTbbsdoout9kGlaylQrDWJFVNQ0ASqmkojdRYiTs0QoekJ5pYqCjcDOcIKXVv8UHwij8iTjDhjtj4isZfFHfHIO5WSbtsUlqVQRKxg9xVyROVm2t1zjrf0DgYZOMHWIu7qL3dlnaIS4ZwR1zqu2SG2ZkcnMQU1o1R1K0KYtnPqsVV643LuUEMSQiyj/nwMeQ3NezTBaZbLXFnyH5rv8X7iwc5ljWXrq54C7xuvK65uf6p26kM4YYyrCCrm1y4eLPCWQ/Re2xMBljWaWudF3gZQMoC4US5MsPz7It181hthpr70HbaDtHkhWsRyFj5Detrkqs60NY9kPQOCAdU+B0T47VvG9eR4ZKF7Gi1eQyn+jQQwP0QDZEzn3fZG4N55QgeyWitXtHYS1U8uL6H5dCMtYFjwzZv5uLXgB/J3Fi1ENi80dqC40+z3Fr4aVu51m8fsAiwM1NCoPn+OoobQbR7dnpPXQAXpIGXu/aFK44Vq59/84Xy6mjHm7Cn/H6F8FS29jf2KcAud9FfS/OohzlWKzLp+OiEntICuX8VSzfCGJh3BvOPm2Ri9GbgzSMKwnbhDhR4ZPmG5sd3Izpu2BfhPYwGieRkXrLC5sRpOro9DqH7Kewki9zlG8dIHtIuGwe1javybx64yz0eEbVQYF3xog94aRuEYG5Ijd2jXHYe7upbBeA56WINjhZNu5g5qUVefMvxGYEhDd7ZUgJyjaCaIvFykLs3Y/4RYJzBDb0HAwKtztANRNgKSvbmFrwVJbYhnjdVPC6L8kmlEhulzpX3yadNtXhHcsC0ZZVvZ/SZLqzPMRlTo8pnt5ziL0hNsiEZpFDq/jF/mIzzoxjxRWAtQT75hug//VipA+ZC2Q0PLl0GLohSRboiZjt5ud7eVdgVzP2fntpXs1YdmdjDe+IapD8kDr/+fn1I82XDbQJau9KcLfnFQrlXIl+w6fcaQ6LAFvXkjZFWsK1InT26fYfuC/shgCXMLxM6Rt6AoQLUnI7kegGh4AifU3MwBLfv6jztL0AeMHLcgJWJHd3iIu2eyb91jURcgq6Lps751vxAL8KMyTZBX7J1bLWvJl5BNuICb9M1fRlk9stHthw6Pb4NuBCXvz3++VLE/A6FZPzCAy0vfPBwtN0/D2JCEB+DU3Owsx0oj2XqGakSQEjgCKz1GZBf9uW5AEd6wtyc1+urGqYaOrWt0jGyTL7Ir9kMGIOlNtZadAdS63aXp7fcMoWdq4uX5StZzFySn33DOGBOwxRHqGWE+NZjBtEhfkNTWNXLHBrecb1uqiPEMOCbGehTQPYti41024hrS9MsYMJ+vGG5mJjbV2+UnsJm7KqdpQZgMfbHpVlfNBTz64iJMri/lPUafax//pPVrNjYbKzHKBQXqE5bd1qbEK0YjuaELAJyeTh0peax5/6bhmUngH0DEekWV22xz4xAvhNpcQSF6mgAeOcaqYpcMJh9VlRA7zMjAF6D4yZoOsOiIBIAJWCubTfnbsfL9/VoRNYLb4UYvCtcWKJRXgRng5mztrUB4buJN/xdRVEetxGRoVhkOvGjA0H583Qa+7KSHKLU4OwqvVa//HmRW+B+XsT83mC1atrWzYmJAvADo+b/yJHG0fuDm0vlL4hAmYBBAnoS1gJPNvpj8A+omp0uBDEFg258Qpw+9WXPXsP+uo7afl7FW7PfR5zkskGa0ExKmQkeN7gCriOkVjwg/iVxcxjxmhCABO0VYbHFAFeM56q53XfEvSbgDtgm/c8wgVKFNZF3E7xChgzpbgoY7UvPSEePG1M4vXAft+ol6IjTh7NBUixMFNlJ24JonNY/hf3pg4C8VqoKiwcWCtMx1b8zeSGCm/WoZe49kgH9pX+9adFjBQAjRBrIV7U+EfiQkMMKn6d065waRC2fjKDz/IA58B+Htc+JDvp4yex6XZ9tBPgL7MnBEFY1kNBgUn9M/nEVe38h7v+1CklcQhbMkwyiwuyJ2YdARCrmR/xYQ+LL+JRrVSvqsQ8XDHs0QDvd1b7+5hXBpRpB8S0VIfVU1YkSm+efDiSUJXYmcU/V0xv0clJCzdjdq4t7eEhIvr3jLxL3Lik8ogSqNN+iIYWbGP79CHiUSVDki1bl8If6T0WBCVUiefke1dFzUyZXaujwz/GqhEou+RpLuY0y+SR1WkJxrP9JtN/IYpB78mBb4glOjs7CQczNV5U3EsxiUEP8i1vFToUKdd6FXRFdEgdaPtzA2Zld3a7gNAbOPZIKa33wdeOLK9YNVJsR7c3FeLqQPsBMU8bnIwwz4TxMK3JBYHHPxLR8sJzob47BJ6dWk2I/hQz30I4LAJ5vqueVDjK+T1Fok/Jz9Sp0VOejAdp/f4v7h3YCVHOeiK/BBa68JsZqikkv84n3HbafQ0oDM8XgwjF2X12uH/xark37VSA/3b3/As5Fljc84a/1bgVfR9t6ylSoIeegdn0QPmGgsHuAL4mY44t0t2JrbeMB2nWDaoWYnV7z/nb6gtTDs/rVUMwICugiIJoto+6mfOP2Kjshm2J2zsbzTW95scPuPkl7T5C6/jtq7sXCTTfr668YdcNKefweJTrgL1CNtQrg0pJcRNSthxk72QhfA8IXarns32TqoYeizxSG43oXykLXKPbfvKPk+Jbw4yBpwi5qIe8gG6YEsyJYDo8ysnHMLPaL7cA7BduiAoFCm4QfCQiNbk6EBfODFxzDYpabV8kj5raXdysmjeGP0WEZd9uCJRyRSmz01a0upzDiH3XhQhvQnATi0SsCPiUp7o+A6F+apA7qBLWrtqB5+b0bO4YnI6PvlE2ZccR0BkMBglt2HtcwuUkaX4sQkTUiLOzVOK6jiLvBAXHv+va10Xt94jUExBMeibmZu9a4+rzgGUBx+GEvm0bKmgPtfW1mCTqn+nJLfMqR0QetOygQoon82YBM9o02mpx2L8FKMqU6/xZx6fLy6yG2o/+OWqCzGNun3eHuyit2TPWIqHPd8ZJoBtVCg1tgaaZPrprO65bz0BhZurI0Evq9ly6fqvmVPjsGG98U2xjN91/IAYp27rHBmlQPX+SjDhAfPIG+NeojNXljZSLdzYAcHgpCzIShq80PanxZKoEpXDucV/IMkAhhkTWoYrYgPOet9HwnCr71Xj16N9eeSlZn+zUlbCigIG6GAXtqqtGqgFYlqaya/ufNvqaWLdnQxWini2VualB+ki+3lrEdb5Bx2VUAE3OR8zGTIu+iCdhogU0g4S6LAicE+6jXorFPgFhIxkEcPiMn1jQH7gUnBV1C/h0QZNES6yPMUhRbDGpLHDb025CiOUSDBvkknaAk2jv8pOE7vVUwfRpGUDxpxHlT3CgmD1z1b6SNWnRjS6CvdQjlaKMm2LpbjAL7bPE/g2rOv1r9IFDe9cg/sPBmwNqJwnSuPpHf/l54tYXCjcs0CO4Kd/OUqthIPhgNvgfdXrhXa+qg5NBSpxrpc2TAywAY/TlaoA/d7Z73IKG5x8JEttnEnOXXTyoSysXr1sNpdxOs8zdA34jI5wFwF31WUb/HiTrVISTY5iP/6+LlEy76yDUDoM6APham+BeFWLFtNkUohySjoSVAdM56G0so9oFV8J6W5XPRgoYLiPCxYdxpoUPUcM2NRG6wXLrLIaECaQAelDmaWYfQHz7WeRsTbXhABaxS/SXFvO7WcfOQS5ToJuKhpauhFJjVRPPPqJQkapI3qNy/qCpEUJVoXOgev7Ud34BoTmDGzKQGP2zSWlJVIDmFAbc/SGuDhAiC4tk7pZspwSOTTqvk/wWEzS4Ni3cS+Oy2Lb7py0lRIbxpXF6W/jt1SRESCuqJT4eYygiQTwkbHcYIMF0cgfEKtdEIyPBaBE3PuE/GZYMXCSdVl7aT+jpEAn8SFIxFPjsCd5HUpLw+O4xQFZ17W7XoBuk4iJ8e6oq3Z70WruZgXHs6Bifx6R2NyxC4ucn6KCP7LCv43Vxfm3/SVRa/QPuqKBsgI+BgK2l15B6SSre+2JQpAUg02jb9PNnGW7D82obGPcqU771Knh+9waJ8sfeqh2hYzxW2s/LD0aD9Haf0aSeqoLCHdnsBxg29rzJCt6NE4pmmiWvZJfUghThiz8WwxJBQ8ur4zuYR2+BDJcWOd9NUsejFSMZjlhyRRVYAqN/iDUr93WFAMs9uAQtL3zkGCIsVOJu1Dpvls2MjiMTQiuGyNSbliijEdUpRDnG7qScy8Az9P9c8mnK13+M5b7WCnJcijO3SEnj8ET8wgJND1baSEqzFP1pgKZQGoFm4Zsxq75sbL1j5KkwT6HYfQH64XmyOaSqfG0mezkyCwwGeoUWbLSL1Mc7vBtwdK2jcrsjBFK++WkJpDQ2o5V192AlRaRXDXboz6zVa90ekEbDM9apjhPcasBK55gzfrDL+TrepCr78NSisVmeTSbc/ITN6BCdswjQwaMCn5ylTXrmtet7b6a8GRhreOv9SXxruA/bgyMNcuHkoyBJLT1vmuGAr8qfEzqL8QVHEPqxifMzH2eRvzDiWB36sqUuXKuQmDo0gYnPcQzK9VPbLHeaunNtSuD5lvroGWYL/JaNFvSk8EGpdXLpH/onQ5QhhRwe8yRwCTcomcWL164a6FIB/WpeNKMv6RCeS0EppXP4PX5o5jqMXVn/lwnMcuKKMVb3GXsZynowJgktaPEfFEvoOsNpl+8DLXdMQhv7XCQ6CkRYzhCfZR6sjoQikxXpajrB9ZiBPJiBUaqtL6LyLPFuEucdMLPtABF+DQXi8Ci075yw45eLTNrTYhMyE+EUj7QrKDsv7mLClL5YO+wdPARCRwNoYxDatdobrOCE/7Lzy8qsPyRn+ZtxtU9rsPHFFifUi1Jzu5FGlhmYCYQVtykYzB0qVuo57wT04hSinUsd0j1BHsn+xUsBS1TJxvMjooobJUHfAcUglybRUU2r6ym85F/xFskm4pKah6yDwQzMmD+mjW6n1p99yKHQXQU2SBjzn1Z+v22I1e+rv/jB+3L0Sj2Ed9ephqrOgq8Ve5F4T6FMGZUgdyULKBZKhwkQ+YgtXSdtUZ/53QsRKZGnLOcQioqGBWLHjDP4g5aeW0fW+2XCGd4JgNgAMu0dSadIsPKL0J7m5gOUBq3W6E9fZpFd6TZvJgYdEBD2Mvh4Rg6G41qbTVpmGhAyhMYmvNlAj8IeS8IWmNNod61pWaulrw+oGPojiD9Rt2OayWEO7v3XnIk0k6Il6xwUj7/yHsfyTu/bTYeQyz0LttUr6sPsdPTU+lhGG+hKe/Zvi4vy8CgWbbJuA0jFNvOPOt0LD5M+xDs/sE2oFb/OB2+oawXryDKmv5ZtOYrXXIz3j8ZP49AAHM1NugmYk/Y+hWgaKeEwPprJPSZWe9BBV2WhhyYq8AgUterHQIp790JBvCwLnbVFlAsHpw8k2AHCjyHou1pmPYgnF/Cu4NUJwJhTaDSLWFoivrXNywzhdBfKOJdXJu9hnzCg4yim5OKBH+72TorhEEYf6vkHafaW1s2BdNQDmLCqDtIV1StObPOsaGF7LsgLIG/AlL5t3N+yHMgt7Xjq6kexRtfWpDxB8cmKm/IvHy3EHhZqChwpGwPnLQod/QnarpORGYRl0+BFU7+CkXfvReEJwEg91ZYIm3ui6218UTmKkzMXmcQph7KcJ8IuTZChf1ZiSdLWvgwrWtPIypKCjhCUObNWEOHkjyE2qTZJljOCHijvxqs67C1HxqVdcISVSNCUkhGuMoZXL7x/VkNGxYCXkkO+rSM0q8ScuhiTKFGFMVj3VOKTyiDTW6WeCmyHN4rVirkaaKJCV2X+3IoUE/po1cNKeCO+Fe8zm/jRLEWy423rEguv4IJztuElqxu/le8SiDApBm9UL8TQtwvEurYnSX2cyTuF1/5NaZaFA3d94yZlEBprSd43HiWpmkXWFEg+j8GeTJqeVMDQGvqikjh4k4O2sj84OFSdwN9IFiypoz+lEK4FdxIwQsBqkMS5+m1jHRgkDbiFJHc0V3B3tzOYSMmxu+FcrhX/8fHNK+cCs8v7jcZNcJV6tiKWkmY6WnH0P0DdotYsSfKur0erQfyrHmA73NqLBlOUHRmtsD3H6uhusiqeECWqDVuKLV4mVhDYjwKtedmrGc8D+AWhEDuuwjfJzwVoZfD93SWMtl9W+JWXHrpXxlIXZb53ayrwQwqbqfYUeO5No+b0IDtcEH9P5L+w6IAfWon3KQ2mQGLro1bs40h50wPJZ6XHQ9iTZ1eGZghATiASen8L04netdq091mW+wE/tXQnZ0JBQY3wdB5Dy3M1VPUW6PLCwnbYlNZTCJpKROJEUto6IO8PIni7b6sR+GdVXAVnS9sXwSvIvtjJ+gI9ARHF24pF87Kra+wYY10lYBDSr78HTc9o+gINcUMlqBsy01KJ+gqvbi7dmK/Jv1hX3b1HJhYHItFFbmrmbAKgLjWNoF2Sj9dTbfJwxc7h7e0pppJV6LZhRpKXOkQMg8gkAwtNlpA6T3a/4WV6Ye+pWBmit3juoWFp/D8biDbL4qGwVS3C4Umq36A+p+EA6A7aI9yKOTKbisyb6tsdo2j59oPeJCCgOnn5F1PF79G7gvA4Eof/bisz9TVosL+W3gGaT1JBmKlQ6B3ho1gElX5I51B4lNGWL5fFCjNCko+SpFeg3AObKqcduGw/q8r1RA7Lz6v1QmEFvWPy36HBrjnQfRqGHffdwSv8cvjTqXjXl36Am1n9G8D0aU6DmHUAp2w2uNyFCIBjAxjAJ19xT577B+xjB5RC2FEDkeOSfZpa8GIjhF4fDZT881h8TE6mNYgmorfApR7qn280TKW9JSxb9ZF9jqg7jXGf9Txl1tMoTUZ/h5PTFfLGqGP2IWmdcVbI9UycsUaOOCYixfR3523jj0Y3yMH9AbcimmpSjYY9Uzoqv50sttMQzNUV9e4SaLL04EWqvuvQJy0lCt5mu6oRSq9xy6sYWN5qvFq3KoZQVp7CWMa3vZ0Hkcz7vx4AZhU7OBi/uqjhbejhyHcpnY8MzKV+R5cOnGwR/mEv1LSIddBFPU+cezoibvbM7hT7yB9tb0OyucbVNTrKMdWEGXji+dj48tL/SyKw75UO0pOcVIBcawVZxCBk7YJE3Oi4uNvb+pfygsM2V5YmLXFzdQtArtn0gflKmeN908VVYGL6OSttA8p7zucu6eQnSP/OV1D2axeAAcLQdiAkNj/w1hGUB+lNZS1fxzaxs/rQPVgADsg+A4FfDE0jrp1Wm0Suz4D6lgYpgPCzmisO7j2DOLqkQkLXLZmf67+cRzNWwRMbUYi26xvxVScHSJ1oZOCFOSEDTF205WNbAK5VJz8Bm2/gQjIIwAIP2uBWU0d9gZNbACsor+I/fiorU/+WktGiRxM4ZCUlq4BRRcfXwy4BV8sKmYFo2zndg2CNIfBM0aJUiijbPrRBIWiof/I3qkAqYezPdgHhbUBO0QR4m2qpCit3YoAofDNsdGc7ZYAWZOq5HdfiSLfQmNctLH9n90zuivkuBi5XCNY0y92eX/FM0GGS5cR2Og6n8GYFhrysbVGCqkT3EtIvZ8ASfyL27CWAqciE2p+bRxYKwmV81A94atziqubBvHkVOfHz14NX/A0eQhaaQXv56R1yHX46FNDYrIVXXhqQV890NIrSp0mXDIgNCTo1tlIe/PAkzqCKTP+2smbiKp7boeiE3kvg0ViGTDsJkG39Nbtk/C6ozoj0KKJfS3WkO2EgzYn3LdK9qvE3KzWnEN93VuQhmPeukWtm6gdrEalF/gbyq3V9i6p42ZXgvV9BF117VFuuJ41lF8Dg8DamXA4FDbOjyYP/AMDkjUv8rVaz6jH16vKSOot6X9O90IpXI6eXs6mFmQPTdT8FWwHcKVRIwLxBK7DgsEiOrFvzUI8KwPDhmrkUrDWwtBBRi9y4W52UV42XWr/jNsQemH4bxpqu7dAsK2M9Gc1ZRNwhx9U7ea6Xvlf2Y23B7lKkg7dWOofueIeoNFRHM0Yp5cIdiDUCPlL9JYgVHTmPDiK+58j/2rdwN7P1Ai1yf7pApgmi/lJISrtN3V9DytwOPSLfmUUqDQmpz7c2CGK6QoUvcPMu5CERdEOIPKl2JLL0FThzWQ06LuxrARKRwmCHUGTweRK5s/EufWF1OEDAkusC7j9ry7v5p+gsA6G8JnBo1ooolmDtuDbp6L6GSu03zSao/Mlp+VTi4za6x78YgLWAf7SqT8jeNyG2regEatkaxFVpQG+zvXL4skmd+MsDYiOBXdhoMbaZA4fbkDe125+T2rYwgoi3uU0E3G1SQC2j75Z8B9fDiGHWWYlKNN0pTzgko7u8adzQV6Nvlilmi5ECaR6zeyHKyr2vPwER+P1uAQN0QXj3McD/kMKp1E+/7vSGxIArueES5mOh1NIvxkhdiWyq1GQO36WukYDLRi9KqjkO2oyjlUqauq1HFmuvM6u8rMlgUA+yxnNVl4F+yMiEX4BPC6lt+iEgQtI++dxX/k5FiMn0CBtbCd0rmPajaajCRhMn+hZ900gFUmiz9CtN++PpBpmOkMctbf9TtwKIKYVweZ3CLsszurOwEz4gpOww/eFJURF5uwyJ5JxnPReOPzZEQjuzoj8Y4VWd1tnd+jLGdUBpn3GdDYZoWuQnOspW9vMhtv7LLKOTQiLLzmGpgHW9UrVVWrFuZMwEZzbqODSpZ2VWuqb6Oyj38AAogEptEanqLFvhgZdfP/k9yxwhui2SP7iJubo2APTqA4MrTdLgIfUkTe33oeGqHxhW/26NC90XjEt3k0q1z/EH6WPQaZ2Ld33fNaYdZGnsEIFFN7nsa4CBuP3RxWhTSgjEoYJygXyIkvzKzu/rwclVcUX8+dq8FkPkkC1Pj5YE7BTpJb9xCu25Ge2FV8Xn+QN4eOsxU0Lm1/sHNEr1ErewO31Yovl93m7vix+/mbAooAXxG1uvXDBaGbm34RU0u3i/IxZczGHzY4/ztp7mb2ymZZZfA/ZmaipnBuHKwGxNHqdbGobjSUGWhhS46/sp3JeLY29Z/pguR/a88D1YVe/XRe0s89tH2+DZUn+sF2PrAIg+KO8Cb5GNdESBfJTWP5LpB0qGrKgLRYnQyxARMPbTvcr+nCz67/gMjzvixyhPTD3JDys6J9276wtAJZywYh+3uCEMn/wy5Fmb8o1/zw9lcQK3ZI29Ot6u9ymPafRKDNSAZoha/NHLagngs21AEDahw/5ieWK0KQ2YoKMMFuYLgRR6EJr/iPAPCsyM12TCE/yt8ppaw4zOIFtteqs4pPKJb5NPxSAdmJqMEd2ELbrml9T4kqUVN/IUxV/mAFFWPGjxE3C9RTJWr8REbkGs2EGlXZMarXgtz5QuROVwmJanVV16raV/202/WsLA/LAp4qkFa5fyO4iQlqzPRN2t1DL0MZ/dTKNusqj8yyQY5nTHawUsu+3cyTLPyPXsx+2LGf9+oUofxy5abLCjCsMOoN953D4msuPPvKIMx1VDz5hlW+el2mQI9sltzzip53+BkI74/CvMoDMZQm7Zod/7xMB4kGAo8tGaGXFQ1OTT1+fahs4Nfr7nIeQecBI9NYIGzos4XAXjGr1BRYWJLKUAGBqq7+qMAQF22SOzpK70JjzD2gB2usjunRdWfr+j6JC/AMjmwKC5M1lIkgiMKiVcmbV7EQ8aAS4IDdMqQd+9KAI98xP6bjZa9DcJkZiRTFP+1f4ESGabcIdsQXjGC5Z8F4HIuUUct7S0tz/KId9BpUs8/pN99JXjqPiipc+I66T54trMgnvVKvyw24fcx/LlK8YMlVRpCG8R99PCcRI81r8yNT4Vqdsm+lwHhytJPrapMr9/riBUZcYtNIUZFQXkHCQJOTxr7W1xZFlU7Fl01dXpBf+xjNliUTYh2uRATQmoNIdHWlUcwEs9Fd/zFIPQWKpMvHg+9zIqpGtid8moasYJaGZ0G1sRxZDhG/Wj58g/LOtFUI0n547I7jBY0kJ6lXiXp1Mp5V8WT8yFxkPCYFILKV/CznukbYCv4Ka2iuwn7+9JejBZhJaoS6oD/9VcqvZcKMQ8DKhysZ2qTITdhRFq55tu57JcYFqrIS1zzkauSM6fZsbqVrx+VnZbgC67i4VkNlCmKVOHXZJKltoO1V0E7ZK31zTzbms1dLXLCCnmVTb21qm8smWcmZh3K1h2+PH9N77ObPlG4qVxdNKEo5B//e83dR9Q9fVjKzNOH+8XZ37aoSCRLRC96ziPGLe/6Qyny4uH31cyUB+WjrQ6PU5kKwWmd4IWMfi4b9nDoDycMfW6tp/AFvfDbTaXxrRmBJGHyNMJoNAFrrQHiypOzqERzKJDfR5Hl/8Gc4i0WTl7Gwa5oJok2azxZf/Z466sj+TrclK2H+tJ7coVVoVQbknobWvszrrzUjGq5zJW8f62cXR2iVWmJAoYJNjEQIreg/XLghtGMLh1Djp+02cQm2UMj1/4Kq77E4Ll/1QOBJXOo1CxjjCuiYLB6atBb6g4a1qq+jHCCP6T2BODS2CqKSAmQS4XVnJm6iEXFX7OyeB2YqMqNpl1q2ODmK0T6JAPcHbZHRFsRcL+bbfH3kCsP/HvPu+Zt8HbvW7Rvqtg77+23JyBe9b3631Cy7xsRz4fuOU2JIXbmjJaBav+lvky/lABtFTHmX6llxNFENS8RfGZvZGxllrRFxjoYhF/lIYdU2tk2X0ZIvJrON157qvnVbZhYkY/zwCaTAl/S5ypLysLiEbKiniYIh7SOxIrfSYQGlz1tAioeLbqsgCOQCLF9Q+vPY1A1/BSQ0LrTnplLnoujjL3o9lJnGVX9aNUP4m2ZNJPSAUpEH3x2FTmyUHzS8qVgktrZqcEiLJGz8ocr9TpGyOUvdmXYO2lvuVRHO6/xt8uwX1jftJtC1MMM+Y5EFh2Un75y3f67crY+FS85LQRMvP7gAzpgchulwagJzDAZpVlGdBHAaT2kEFxHFIWPUUkWWcDd1ZnGTL21sW9kQIaNOousOnvEbIScjiNq4TpChKM9RBqLRpn98joHyL7oce0f+GpQtH3rViX811iBlHy9Wsv09jpSM41BX96DUEugeW4iBzzA9XaO3O2sL3E19HVbpQm9/zqN36jwIIEdUfoUpySKiuUwVXTu30/j1TspGMVxkjHkau644H3x55eYyJh7nPuhZOjYuuCsFWCGrU+iXWCQgpUy7FCtnMuML3B2ILfJfaqi8/9VD2bfCZ++xar1Z2/ucMic6Mj7vSOYZJbc30t5Kblp8vXkutnx4Yki7eGkTMFBi91BmDj3nsxEsln4ml63tcu+EKTqaeg4fRgzSZdpM6OHo2j4aWNVtu7Q8oXpbymGueA8MOtdudYVKXc5FttNQWUKWp1sL0gh1x3CZWx30u7/L2Hyy6mPivd+4Mh4X1krSU0r8DwsmbjrlL4Q0WEMPB3Fzvd45th8J+uIFVrrFgUHCuM+Yuzb8DUGCaU4PjIhre+2JxmzZiwZYZsc8gOVeDXK4CsElPd/o/9aEAdOVDsFcZFdU6Hi/DPk+EnS2Tra+yH6qQHZX0TOsT/SORP2qDTwmQeXtz3acjfok97CVur4CfCk2weO8jj096vnLGjhkz9n/a1OVvmK0+JSIxniKAp1SLdh6RoGodMKYWZKAqWRVRq6QTCOq+Y4eVMPSiipAlfp2r0bzfAyU2vNwqD+uyOJjAYiti40Rm487AboF4dnvhsh6VQ76kh++XAHilQ669/civ0g8lbvIKvM15uKN1+4G1AfZpoduXFT5xaKxJ+ZLaVBm8s1OZQUr8ImTuQn6slPNj1v/arZNDkwPYG/TOMeyyDtu0kxij5wwY5VyWLl+ZQ/K+Qd0q7JFNwcavejqRYh8203mbdlnzB4HuXbh+kyG2EX9PrSxtTX0Ae6d21VfMajZNDX3vxPb+h8I09AuuHDgSGtQJlJPRApAiUkd4hEFWbLjo9TAGgvJBOwdZiivgpfuGN3O8WJIIS0YJHQAdM+U3UAoG2L0MR6Vuo08t2hOIB3VLrDYRtPETJirAnXXUm/fgLCvTK+Cl60bTkIoZqi3eS/gj82bpKemFc3j2GyOh6SU9Ju4jjGJLfrkbhyt1jKMu0i/ayoYQtOGrRoof3s/Q9VIprbvu5j2XEAoTNc766wfqAFNJZv9EtWvfGTjRc3ZmiCmTqSEiGsWt3TS34e7QBRsW5QA3xHV+U82yclntdGnT+Z0AslaUw/51K5C94uTAmjJeqkLEdHITMZrffw6z94NsprpF9N3ybGV1h7OWWTJUP3zyP7aMJ+bY3lfUpAjjl8+sHzalY2mufwz3gMOwWNqLLbLN6B1z7iXdtXIGbhVK5sXmTNXjiDXLnxYkH4pOdKnl3NX3fc7bU609Hf39Ka8Q+7Vn+dF3nsmSnqUDVxUJP2XtKAt3ENgb6vYeku3W5kA56qdDGUsGAOa+2OzOiH/M6tu2khxunfkDIm2hS7366bKguXyQpKqU4O1fehrikQZp1/rRQmMxhtSFXVWZGpTLvNARWnK/VYFQIWAoTXj+r0XhN4A2qv1na8VEfRvkGneJtEGdv3kPEIH4QgkFJx061EF6eBsr+wRJ7IKZeEmQEhrhaT3WgYJXyAWXqBV/XD6uoiL3l0zxZsW8/BqK42p61OWwx1AMRfPfbapJsW+zGXmteQh/ZWtFdaKEaK0zgmY81neVk8icgLabe7SBmAc2TGH3VLSdoFohS+4EamNyDOl95dOnDO0G0jwjZI3Ci65morzX1r2BGAYN1+M3Jo7Nb7OMgdSS1j8TF2vsfMzkuKYntWZ5YixHYSFV0s76PMfnxPCtx/DMQd7Kd8Vl2jPPn34iyyKM/7wZ1kkTIEA3WvPPzccKZoC0MnUT2D04VwvriUNzL+aFUm/mycI9Q/mBggxxmzy4fWLP0VYjRpKB+uJnXrfLOuApJ8QTw9lXdEOIbPF3Fqfva5ZJgXHde0bPT8oS4mB/gh+9QYfXcM+priKYsr6BdbtdmDFbcGPnprhLFyBPL995CnjN8RG+z3BuCP144NU5sZ1iv+0GTsIZ9ljl3mS3xzA0zFw39r6lSnaqtdGR8ScCwonwZvjmBMye6YQ5NGZaghqiO6Z43o6+QA2ODBh8VfAtKs6tsRK1el8LkVYEK9MggQ28GjnB4bUxP+EZsgJ7TwdHsy07J2lUESappevbkEE/HQdJSdU3KXbxYozY4utr7NqCMCAlky/FbgnmtPJCizeIv9AUiMkTYoO5EUIOqZLitMENEp+TX6Oo3pP2qoY0rM3wxzz2m8DBhejOvJmKounY4wXc1wva8d2LNOMeRSu3kxCykGpd92Z4rrx3INnhw/Ysm8T+5wSWdb3OQuKFFAQmWEAc9mfT2CAFCibaE+yi7nTuNiwfGRQLEJL9iKrsVzRmNMSlO5Q14ROWSjVz/sKPhKHP5ADm8Mwtvk/nV4MqIjBZHqGGbxkajavWjTI374zU+9YE4RuurC19rqykqMWILYI8behBoeHkj26rOOd7GRG66wZgjFTOarv/pUXe6R1uimMV8V9X9WkwS2NO5Uf48iDdWN+tZAmVzmWNLvGABcHZeuI6I/HtClOwQ8TKRO3+WU6Cy9tPcNoTurokkDnnT24bbngraWXrGCIIq2UzJx6UbHkdAVN11/LrhuKW/h1g5Bf/ZFDBbqim9nb81trsD5UgLsZ3QSQUgpPai2O0+sDri8lYfW7x/2NsoEZAyPr0UVaHg2dH8eiGprfbedorXma3nO64TYsluNBibYM5G+H11ZtExl3E6L8ZPheJlHOUjmUfQDTmhYv+wNG7AmGACcrpr/T+oXwS/oxTcS6MHPMwqMf4dAmQ2ISQ4AsGPX4CRcH/MoKLqB5HbCDkM/eHFCMH5DKFi86CU+T6jhZeUvFnaKxjwb6p77w8PNpnxbUKYO697D5VGUv9qvBge5YawRB6DkC/2FdGMXMeXdo+9pw3g5yeANlUx+lwT94eWfFCtec+rIBdLo3qUwSxTmr7zkwuW/yI49z3S009Dr5IhuMSX/f6ZG1CzofxlNdo422q/fe7WJ+WmAJ9Kwi9Toc7ijs09ST7Fa5JrTOmEsw3R3txnPRKPTwHaVVDzX5Ey27sxV/uvlU1Jvt1PavyZhfdfHNPJ6qufyOFWnG6rkm9RikpTzMgAB8+JTaTgi8naZVWkRjSq2X/0j/kR38/oz4pEIyrcEey60c+Pup4PZ7GvYmAeIpBoU6NMKIOsk9zHShQOhnuNlzQTG8K4w/Z3rjsCd/U86gxlf0b34GG/v8S+NA6DU7nIFzJGCCTWrfEV2I/3+m0mSHQNoOLcCLjvikB97bn4XxpCLZOJlrlhYmACSp3WOR1q1kw1JXwiujoaBV7uGI2gYS3Qywqw1RTsj0OCJLDJUZaXxMdQ3Kf7hXnu8VnpCsSOu1jbM9HzocJkr/eCW2/rhn6U26Fq3+SL5pBCGAsbuIp2PF/tNJ1pLUc1OFzlVUq2Xo2DeXXV+kVN073bAaTgAMVLTBvPmtWDgEBLNhtLnIrnd/1p7Cv+1xFsaafkdBIm4hrAnyCTuhpCBQMqSO6EqDGCNJPg5n1bOtD+crCdO16ZreRLLQLOmbSo32+Lov5NEXkhmggodxcPloXQRd7lWTTtGqmESAtClfhV6ke3qH4QSRdqBeNhTNWUbcGDUEZD/KzMkWlv+4hlrQaAXHNQcjQJcVWs6hInfjnJ0dVQF3ALP4U82juzVlmeS49acoqiwloqrt3TeJ9Rnk9cs6H3UQoZipce74T75wflXm2pUb7idr3scJPtouFc1Iu9AbrU74F/Wxfy0WZWeTTIgrSEm5cSPkCUQ6LKlTtRcp9Qca5FmqsSvQAAAAKXPVToAcIG4HQvm5IR1wNLvyLYKwkcAFLpbFv7OhNppYI1HqoC/NmfCj2s18DCBYPw9j2kjcDsiOOseQoC/vt+yFdahZam2UV1d6B26FoAuUTumbXmvYhemgJyauzUxdVbeYmV19VAMgdQbBE5nFiSUYjR7jJWYJ7bIqOPnce93qoxKWqh5l0+6O6gHxtyXNv9bJUkFcVUAtDqDZG4ykH49FxSeUQEzhpT9wWhLmbWEzVUI4TXlKUtacE/t1yUzr5Xlwhf5eJO8fYna8Hc9HvSyIEhl1AsjZHjOvuEr4IeCB7HfJtuLQnJF46dWu122IW5KX81/fIJPeJnXxzYS5BG7wERZ7dLJflsnGFbhgC8tyUqOu/EC6+ve1Li3oSPK18m8hYLWPfv72rW0VQjWQCjbWtNuWuTZw3uufQZ49u5bVaSZCEu/JvwGBRU5NY0iGFHqiBILvdLHa+JFDUjcBbLQIy0tlsSKRYhOuilMqlbsAaTyh2THTebrNK+jhZMh37ZfNGm5uXIF3mqGW17srqn0K7PMJXaByWcN8m8mq6RCB9+qX/Lps+gctyeckmzNFDBe+Czkh9Fz63+rmmPoiuq3nZhaH3FuSYw+kIW6Wt4X3ld5RkorW0CqyZ/10nc7m/esE01eMZqlYDDNUpP2eqVmE7dJrmY92u+LaSveUegbdYVBNr+8hXUG2qeOYdNDQYh+dSZSnGrF4AnX/lmUWwEbZ88zayWLaBHbUNYY0obggKiOqPEnqJCC8lNqqL0SXfwh0ARQhwQX927/QZ999QDXPIe8xuAQwqPAc+uAACplZOtW46GjKyUeAvPUXfCMuuZfbLgqvMqCUOjtsE+muk8f32+tUqBsmfqsuNbZxX+nVHsQ9Liyvn88z4++T59FP/IRBQURgq2mwY6IWVfa4GjwcNmvahy8GwgBhVZL6ms1fOv9fxIj/JEBCEKisVsNhCZhuDNAi6Kkx2xdVuz3otXczARWL+Na9sFmtgBcbffRH3jekORlwwCtw6knMZxzoywtkoQ0JVZgKVYQH+h+DpvUNcy+wyvrYmoirKkEPzQr6gUG34laneDNevsSL8hXkS8h+n1qD53pHC1hnUyKQqeCGtdzcP/uG8qO63fCyDfj4oDLeYqlIc+UX0N7uPx1js1REIkDsZLq3NgVRV9bTAytA8Jf1NT1s0NXrYwreuImZTeUlfAeVNmvmPVQzziSxCKkavct+eloBBA+6x34Yb3+Rn0xZdyyU8iCL4dsFzH3s3vyq9q4YKWZvx33LMf5IW9LuZwIuSR05w5l6mhe7/N0lNLjqCdk+c3DiRqInQFelZtK/G1Tz9F6/w/fmxdHMfHv5zr/8nfOdsQnxf47/wJNno9rOITwXyjI4ppQSpCO85oIdfu/GUekMeocVuhCmOxPxfCoivWwvsB+L7uAv7NFuLQnlgAOo7Zr1iUc0UU533ff0sEgi3U+sYNQT27SH1ckx/HLuzgiRcEGbWawB7gD/qMi2bFh48r8OQkzIzrnw8DnpxyHlLV0xMrITXdKaQJbVC0JC3VyWWIfR86Yv//l1+7s0aJLnw+bHW3r6G38oh2XRjTU4xtwjz7dTw2MeKpsjZ4YQsXv/zQ/FdpHxE713ZVysrBjdJgAirdnvRau5mHBMEUdfRFyHYaLVwTLUB0JaSamh0ZiTU0mo3Inf0Y67bD7up86zMkgGv+MyHMR3pIHnyi9uh+j6IA9kyS9/+/y/OlDJ29BgL/CGt5d8tP/49a3+XOftEqMQcjR15wEi734aRnty+jthYw2m0zV6rWoCHAc/9gHecef4iZmtRTGbmrrgBEC0pkWh2FYbAApqc5JWACk3sxvIekJMyLyJdyjiXaCVVW1XGrs+bwVCvxqgXAlxo7111Cjtq9e65u91tOWuaXtGt3GsmIfYubwsIcSKq1bIK7z2yX4tYSzhP+l75obRsSK3eTkBr+aGLLhXU2WxhbCfbCpyRp9uZ6DhOSbQR0ipilEnJeSuwy3qNRT5AR8/n/SlX9V6jbRYZdYGtNTJkNfeCNPw10BBUArg2jraA60maA8NvO3n+L7IwybP9NWgHCmeetUA2qUlQaLXYIlrEX+ihPQv+QceKfxbPjyFxkCC7Qzi0tnNBv2hUELsXe/ywwj0RvRCtZ5ZktteUUEenWT/+/DN8eq19MSepW/X0MUFhqS8C7JRnzzoPpVSIQWpY1lV3rzpdFtwjqBTXQEqyIDUJgjXSFS2HUEL+NZMaSnjuWNwDIi4cIRHHKQFswMGvNk5gJf+W28YQILvrVMaTilyF54YNrdJs3oLTEBG6ClyPTl6/67HEfBJAjGPDR671txHGXatNO+Rir5dZXdPRVEwZSro2yYV/8YLKWNk/kzq0+zhctmGP9LNqYQ89Xjt6gic5cZ+wGTPVwSh6hgv4cBF8CnM1okuuDdXcncUnlEBhXZbWexXAAAABkh0BEhUqQ8ltZtMuE+YOEtfEuqpDjT5/GnbTR8b8cT6wO3dGNnL1XnSTCHK/NvjvPxe56uM+9XfRt/XWTb3aBmzd2L+cDpGNZWhlQ319fDIUiE7V8Ko2/6TosqtG0OBgcIfeGROdWEq9Xr+n2/+K4HqOIrgAAANJwCmor6hBPrZclHbK5pE3IAGmjiLIPQAABTvxbQvCUcFFERxEH3FJ5RSNRhgcgAAD1KZGuPBNbpfQ02C/Q7/oFGPhUeHfSWcMAAABjevYbQcPyhZb6amzSEoMGxY9WCnux57ImCT1+LvzFLQiYlElIXotzLyIPlWg/Xw56M+6dS/D2jEN5lKgark6akGqav7gzG7DPKubfLXjZupDcuMN3InPVz3CcFqUQpgGDAFUYJENiz2cgiONqxWpm8vnOCsqQmDl/4YTpqmssh8s8OOdihAgoCanfXbj1RIe9N7zi8CL8Fy3/lZ9BfR+vF762Usdhwj8iuvLZVoxVbVT5zJgpHF5EKLLEShe2RbdvIkugHaH+0eyABLM4RdRk1Qnf52/RlhPMGX1PjJMWgZjp/4jIAdrKjI/OjOnc+tC9mXXsznlHvaDXLtjP0ZZbhsJjZYxmkh4u4HpUHinyuFhn4Ol0anR7NfXxX132xotNWNqd4ARRPOBcJ+PpcYgIDTK3jmopBJk6H8KLbEjjNDatamcJF1ugAAAAA=","request-inbox":"data:image/webp;base64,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","admin-stats":"data:image/webp;base64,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"};
var DEMO_PH = {
  photo: DEMO_IMG['logo'], cover: DEMO_IMG['cover-quote-blueprint'],
  s1: DEMO_IMG['basic-site'], s2: DEMO_IMG['custom-site'], s3: DEMO_IMG['incheon-visit-setup'],
  d1: DEMO_IMG['quote-link'], d2: DEMO_IMG['quote-approval'], d3: DEMO_IMG['mobile-business-card'],
  d4: DEMO_IMG['transaction-statement'], d5: DEMO_IMG['request-inbox'], d6: DEMO_IMG['admin-stats']
};
var DEMO_ALT = {
  d1: '바로 견적 견적서 링크 화면: 합계 금액, 품목별 단가, 이 견적 승인하기 버튼',
  d2: '고객이 휴대폰 링크에서 견적을 승인한 화면',
  d3: '바로 견적 모바일 명함: 전화, 문자, 카카오톡, 길찾기와 견적 요청 버튼',
  d4: '바로 견적으로 만든 거래명세서: 공급자, 공급받는자, 품목, 수량, 단가, 공급가액',
  d5: '명함으로 들어온 견적 요청과 전화 접수를 모아 보는 요청함',
  d6: '관리 통계: 명함 방문, 견적 요청, 보낸 견적, 승인율과 일별 그래프'
};
var DEMO = {
  c: { name: '바로 견적', ceo: '박은주', bizNo: '131-33-09389', bizType: '서비스업', bizItem: '현장 견적 사이트 제작', phone: '', mobile: '010-2390-3811', fax: '', email: 'hoonk9@naver.com', address: '인천광역시 남동구 논고개로 403\n4층 디씨젼랩', account: '', logo: '', color: '#1d3448' },
  k: { name: '바로 견적', title: '디씨젼랩 제작 · 설치', intro: '현장에서 견적서를 쓰고, 링크로 바로 보냅니다.', photo: '', kakao: '#demo', web: 'https://www.decisionlabx.com/', insta: '', area: '인천 방문 세팅 무료', hours: '평일 09:00 ~ 18:00\n기본 제작 1일, 맞춤 제작 3일',
    services: [
      { name: '기본 제작', price: '100,000원', desc: '모바일 명함, 서류 7종, 견적서 링크 발송과 고객 승인. 업종만 바꿔 바로 세팅, 작업 1일', img: 's1' },
      { name: '맞춤 제작', price: '290,000원', desc: '기본 제작 모두 포함. 원하는 기능 추가, 서류 양식과 명함 블록 조정, 작업 3일', img: 's2' },
      { name: '인천 방문 세팅', price: '무료', desc: '사장님 휴대폰에서 바로 쓰도록 현장에서 설정해 드립니다', img: 's3' },
      { name: '서류 7종', price: '기본 포함', desc: '견적서, 발주서, 납품서, 납품확인서, 거래명세서, 청구서, 영수증' },
      { name: '월 운영비', price: '0원', desc: '사장님 구글 계정의 블로그와 Apps Script에 저장되어 서버비가 없습니다' },
      { name: '빈 양식 7종', price: '무료', desc: '인쇄해서 손으로 쓰는 견적서, 거래명세서 등 PDF와 이미지' }
    ],
    gallery: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'],
    kinds: ['도입 상담', '기본 제작', '맞춤 제작'],
    reqLead: '업종과 필요한 서류를 남겨 주시면 맞춤 견적을 드립니다.',
    reqPh: '예: 설비업 1인 사장님입니다. 견적서 링크와 거래명세서가 필요해요. 인천 남동구.',
    design: { bg: 'custom', bgc: '#f4f1ea', tex: 'none', media: 'left', card: 'flat', btn: 'soft', fill: 'solid', shadow: 'soft', font: 'pretendard', head: 'cover', svc: 'list', text: 'auto' },
    secs: [
      { k: 'notice', on: true, items: [{ body: '인천 지역은 방문 세팅이 무료입니다. 기본 제작은 작업 1일이면 바로 씁니다.', from: '', to: '' }] },
      { k: 'request', on: true },
      { k: 'services', on: true },
      { k: 'text', on: true, items: [{ title: '현장에서 견적을 끝내는 4단계', body: '1. 현장: 치수와 품목을 휴대폰에서 바로 입력합니다.\n2. 작성: 자주 쓰는 품목과 단가를 불러오면 합계와 부가세가 자동으로 계산됩니다.\n3. 발송: 견적서를 링크 하나로 카카오톡이나 문자로 보냅니다.\n4. 확인: 고객이 링크에서 승인하면 요청함과 통계에 바로 표시됩니다.' }] },
      { k: 'gallery', on: true },
      { k: 'text', on: true, items: [{ title: '이런 업체에 맞습니다', body: '인테리어, 설비, 전기, 시공, 자재 납품처럼 현장에서 견적을 바로 내야 하는 업체.\n저녁에 사무실에서 견적을 다시 정리하던 1인 사장님과 소규모 팀.' }] },
      { k: 'links', on: true, title: '무료 양식과 안내', main: true, items: [
        { label: '견적서 빈 양식 무료 받기', url: 'https://barogyeonjeok.blogspot.com/2026/12/quote-form.html' },
        { label: '거래명세서 빈 양식 무료 받기', url: 'https://barogyeonjeok.blogspot.com/2026/12/transaction-statement-form.html' },
        { label: '디씨젼랩 홈페이지', url: 'https://www.decisionlabx.com/' }
      ] },
      { k: 'info', on: true },
      { k: 'map', on: true, title: '디씨젼랩 찾아오는 길' },
      { k: 'biz', on: true }
    ]
  },
  gal: {},
  alt: DEMO_ALT
};
for (var di = 0; di < 6; di++){ DEMO.gal['d' + (di + 1)] = DEMO_PH['d' + (di + 1)] || demoImg(di); DEMO.gal['s' + (di + 1)] = DEMO_PH['s' + (di + 1)] || DEMO.gal['d' + (di + 1)]; }
DEMO.k.photo = DEMO_PH.photo; DEMO.k.cover = DEMO_PH.cover;
ui.addCSS([
'.vc-hero{border-radius:22px;padding:0 22px 24px;box-shadow:0 24px 48px -32px rgba(16,24,34,.32)}',
'.vc-band{margin:0 -22px}.has-cover .vc-band{height:148px}',
'.vc-org{font-size:12.5px;font-weight:600;letter-spacing:.04em;color:var(--vc)}',
'.vc-nm{font-size:28px;font-weight:700;letter-spacing:-.03em;line-height:1.25}',
'.vc-nm small{font-size:14px;font-weight:500}',
'.vc-in{font-size:15.5px;line-height:1.6;color:var(--ink2);margin-top:10px}',
'.vc-tags{margin-top:14px}',
'.vc-acts{margin-top:22px}.vc-acts a,.vc-acts button{border-radius:14px;padding:13px 0}',
'.vc-s{border-radius:20px;padding:24px 22px;margin-top:14px}',
'.vc-s h2{font-size:17px;font-weight:700;letter-spacing:-.015em;margin-bottom:14px}.vc-s h2 svg{stroke:var(--vc)}',
'.vc-kinds{grid-template-columns:repeat(auto-fit,minmax(84px,1fr))}',
'.vc-kinds button{height:auto;min-height:50px;padding:10px 8px;line-height:1.3;word-break:keep-all;overflow-wrap:anywhere;font-size:14.5px;font-weight:600;border-radius:12px}',
'.vc-svc{padding:14px 0}.vc-svc .n{font-weight:600}.vc-svc .p{font-weight:700;color:var(--vc)}',
'.vc-gal{gap:10px}.vc-gal img{border-radius:12px}',
'.blankoff{display:flex;align-items:center;gap:6px;margin:-4px 0 12px;font-size:14px}.blankoff>span{color:var(--sub);margin-right:4px}'
].join(''));

/* ---------- 데이터 ---------- */
var PUB_C = ['name', 'ceo', 'bizNo', 'bizType', 'bizItem', 'phone', 'mobile', 'fax', 'email', 'address', 'account', 'logo', 'color'];
function mine(){ var cfg = S().cfg; return { c: cfg.company, k: cfg.card, gal: null }; }
function hasMine(){ var cfg = S().cfg; return !!(cfg.company.name || cfg.card.name || cfg.company.mobile); }
function pubData(){ /* 서버에 올리는 공개용 (도장·담당자 등은 빼고) */
  var c = S().cfg.company, k = u.clone(S().cfg.card), out = {};
  PUB_C.forEach(function(x){ out[x] = c[x] || ''; });
  delete k.cid;
  return { c: out, k: k, v: 2 };
}
function darker(hex, f){ var h = String(hex || '#24425f').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); var r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; function d(x){ return Math.max(0, Math.min(255, Math.round(x * f))); } return 'rgb(' + d(r) + ',' + d(g) + ',' + d(b) + ')'; }
function tint(hex, a){ var h = String(hex || '#24425f').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
function tel(s){ return String(s || '').replace(/[^0-9+]/g, ''); }
function line1(s){ return String(s || '').split('\n')[0].trim(); }
/* 링크 주소로 서비스 종류를 알아내 선 아이콘을 고름 (상표 로고는 그리지 않음) */
var LINK_KINDS = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'play'], [/(^|\.)instagram\.com$/, 'insta'],
  [/(^|\.)(pf\.kakao\.com|open\.kakao\.com|kakao\.com|kakaocorp\.com|line\.me|lin\.ee)$/, 'kakao'],
  [/(^|\.)(blog\.naver\.com|tistory\.com|brunch\.co\.kr|velog\.io|blogspot\.com|wordpress\.com|medium\.com|post\.naver\.com)$/, 'blog'],
  [/(^|\.)(smartstore\.naver\.com|brand\.naver\.com|shopping\.naver\.com|coupang\.com|11st\.co\.kr|gmarket\.co\.kr|auction\.co\.kr|ssg\.com|idus\.com|cafe24\.com|imweb\.me)$/, 'bag'],
  [/(^|\.)(booking\.naver\.com|m\.booking\.naver\.com|calendly\.com|catchtable\.co\.kr)$/, 'calendar'],
  [/(^|\.)(map\.naver\.com|naver\.me|map\.kakao\.com|kko\.to|maps\.google\.com|goo\.gl|maps\.app\.goo\.gl|tmap\.co\.kr)$/, 'pin'],
  [/(^|\.)(cafe\.naver\.com|band\.us|facebook\.com|fb\.com|x\.com|twitter\.com|threads\.net|threads\.com|tiktok\.com|linkedin\.com|pinterest\.com|pin\.it|daangn\.com|karrot\.com|soomgo\.com|todayhouse\.com|ohou\.se)$/, 'social']
];
function linkIcon(url){
  var s = String(url || '').trim();
  if (/^tel:/i.test(s)) return 'phone'; if (/^mailto:/i.test(s)) return 'mail';
  var m = s.replace(/^https?:\/\//i, '').split(/[\/?#]/)[0].toLowerCase().replace(/^www\.|^m\./, '');
  if (!m) return 'social';
  for (var i = 0; i < LINK_KINDS.length; i++) if (LINK_KINDS[i][0].test(m)) return LINK_KINDS[i][1];
  return 'social';
}
function safeUrl(s){ s = String(s || '').trim(); if (!s) return ''; if (s === '#demo') return s; if (!/^https?:\/\//i.test(s)) s = 'https://' + s; return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }

/* ---------- 그리기 ----------
   ctx.role: owner(내 명함, 서류 도구 보임) / demo(예시) / visitor(손님)
   ctx.two: PC에서 2단 */
var SEC_NAME = { request: '견적 · 상담 요청', docs: '서류 바로 만들기', services: '서비스 · 가격', gallery: '작업 사진', info: '영업 안내', account: '입금 계좌', biz: '사업자 정보',
  notice: '공지', text: '소개 글', links: '링크 버튼', video: '동영상', map: '지도', space: '여백' };
var EMPTY_HINT = { services: '서비스 이름을 넣으면 손님 화면에 보입니다', gallery: '작업 사진을 올리면 손님 화면에 보입니다', info: '영업시간이나 주소를 넣으면 보입니다', account: '프로필의 입금 계좌를 넣으면 보입니다', links: '버튼 글자와 주소를 넣으면 보입니다', video: '유튜브 주소를 넣으면 보입니다', map: '프로필에 사업장 주소를 넣으면 보입니다', notice: '공지 내용을 넣으면 보입니다. 기간이 지난 공지는 숨겨집니다', text: '제목이나 내용을 넣으면 보입니다' };
var SEC_ICON = { request: 'd_quote', docs: 'folder', services: 'list', gallery: 'image', info: 'clock', account: 'wallet', biz: 'building', notice: 'bell', text: 'edit', links: 'globe', video: 'play', map: 'pin', space: 'minus' };
/* ---------- 디자인: 현장의 재료에서 고른 조합 ---------- */
var BG = {
  paper:    { name: '종이',     page: '#f7f4ee', card: '#fdfbf7', raised: '#efe9df', ink: '#1f1b16', ink2: '#3a332b', sub: '#5e554a', mut: '#7b7266', line: 'rgba(31,27,22,.10)' },
  white:    { name: '흰 벽',    page: '#ffffff', card: '#ffffff', raised: '#f3f2ef', ink: '#1a1a18', ink2: '#33322f', sub: '#58564f', mut: '#7a776f', line: 'rgba(26,26,24,.12)' },
  concrete: { name: '콘크리트', page: '#e3e1dc', card: '#f3f2ee', raised: '#e8e6e0', ink: '#1d1d1b', ink2: '#353430', sub: '#55534d', mut: '#75726b', line: 'rgba(29,29,27,.12)' },
  blueprint:{ name: '청사진',   page: '#e8edf1', card: '#f7f9fa', raised: '#e3e9ee', ink: '#14212c', ink2: '#2a3a47', sub: '#4d5e6b', mut: '#6c7c88', line: 'rgba(20,33,44,.12)' },
  night:    { name: '야간',     page: '#1b1a17', card: '#25231f', raised: '#2f2d28', ink: '#eeeae2', ink2: '#d9d3c8', sub: '#b1a99c', mut: '#8f887c', line: 'rgba(255,255,255,.10)' }
};
var FONTS = {
  pretendard: { name: '프리텐다드', fam: 'Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif', css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css', kind: '고딕' },
  suit:       { name: 'SUIT', fam: 'SUIT,Pretendard,sans-serif', css: 'https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/static/woff2/SUIT.css', kind: '고딕' },
  plex:       { name: 'IBM Plex', fam: '"IBM Plex Sans KR",Pretendard,sans-serif', css: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600&display=swap', kind: '고딕' },
  maru:       { name: '마루부리', fam: 'MaruBuri,"Noto Serif KR",serif', css: 'https://hangeul.pstatic.net/hangeul_static/css/maru-buri.css', kind: '명조' },
  noto:       { name: '본명조', fam: '"Noto Serif KR",serif', css: 'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500;600&display=swap', kind: '명조' },
  gowun:      { name: '고운돋움', fam: '"Gowun Dodum",Pretendard,sans-serif', css: 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap', kind: '부드러운' }
};
/* 배경 무늬: 그림 파일 없이 SVG로 그림 (글자 없음). 바탕에 고정되고 위로 카드가 지나감 */
var TEX = {
  none:  { name: '없음' },
  ruled: { name: '먹줄', w: 64, h: 32, svg: function(c){ return '<path d="M0 31.5H64" stroke="' + c + '" stroke-opacity=".14"/><path d="M0 15.5H64" stroke="' + c + '" stroke-opacity=".06"/>'; } },
  grid:  { name: '모눈', w: 48, h: 48, svg: function(c){ return '<path d="M48 .5H.5V48" fill="none" stroke="' + c + '" stroke-opacity=".14"/><path d="M24 0V48M0 24H48" fill="none" stroke="' + c + '" stroke-opacity=".06"/>'; } },
  speck: { name: '콘크리트', w: 140, h: 140, svg: function(c){ var o = '', x = 7; for (var i = 0; i < 46; i++){ x = (x * 73 + 41) % 997; var px = x % 140, py = (x * 7) % 140, r = (x % 3) * .5 + .6; o += '<circle cx="' + px + '" cy="' + py + '" r="' + r + '" fill="' + c + '" fill-opacity="' + (.05 + (x % 5) * .025) + '"/>'; } return o; } },
  grain: { name: '나뭇결', w: 320, h: 96, svg: function(c){ var o = ''; for (var i = 0; i < 8; i++){ var y = 6 + i * 12, a = 3 + (i % 3) * 2; o += '<path d="M0 ' + y + 'C80 ' + (y - a) + ' 160 ' + (y + a) + ' 240 ' + y + 'S320 ' + (y - a) + ' 320 ' + y + '" fill="none" stroke="' + c + '" stroke-opacity="' + (i % 2 ? .08 : .14) + '"/>'; } return o; } },
  hatch: { name: '빗금', w: 16, h: 16, svg: function(c){ return '<path d="M-4 4L4-4M0 16L16 0M12 20L20 12" stroke="' + c + '" stroke-opacity=".10"/>'; } },
  topo:  { name: '등고선', w: 240, h: 240, svg: function(c){ var o = ''; for (var i = 1; i < 7; i++){ var r = i * 18; o += '<ellipse cx="60" cy="70" rx="' + (r * 1.3) + '" ry="' + r + '" fill="none" stroke="' + c + '" stroke-opacity=".11"/><ellipse cx="200" cy="200" rx="' + (r * .9) + '" ry="' + (r * 1.1) + '" fill="none" stroke="' + c + '" stroke-opacity=".08"/>'; } return o; } },
  photo: { name: '내 사진' }
};
function texCSS(id, ink){
  var t = TEX[id]; if (!t || !t.svg) return '';
  var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + t.w + '" height="' + t.h + '" viewBox="0 0 ' + t.w + ' ' + t.h + '">' + t.svg(ink) + '</svg>';
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27').replace(/\(/g, '%28').replace(/\)/g, '%29') + '")';
}
var PRESETS = [
  { id: 'mukjul',   name: '먹줄',       note: '종이 위 남색 먹줄. 기본',       color: '#24425f', d: { bg: 'paper', tex: 'ruled', btn: 'soft', fill: 'solid', shadow: 'none', font: 'pretendard', head: 'band', svc: 'list' } },
  { id: 'concrete', name: '콘크리트',   note: '각진 버튼, 선명한 그림자',       color: '#2f2a24', d: { bg: 'concrete', tex: 'speck', btn: 'square', fill: 'solid', shadow: 'hard', font: 'plex', head: 'center', svc: 'grid' } },
  { id: 'lamp',     name: '야간 작업등', note: '어두운 바탕에 호박색 조명',      color: '#d9a441', d: { bg: 'night', tex: 'hatch', btn: 'soft', fill: 'solid', shadow: 'none', font: 'suit', head: 'band', svc: 'list' } },
  { id: 'wood',     name: '원목',       note: '명조 글씨, 사진을 크게',         color: '#8a3b12', d: { bg: 'paper', tex: 'grain', btn: 'pill', fill: 'solid', shadow: 'soft', font: 'maru', head: 'cover', svc: 'list' } },
  { id: 'moss',     name: '이끼',       note: '흰 벽에 연한 초록 버튼',         color: '#3f5a3c', d: { bg: 'white', tex: 'topo', btn: 'soft', fill: 'tint', shadow: 'none', font: 'gowun', head: 'center', svc: 'grid' } },
  { id: 'blue',     name: '청사진',     note: '도면 바탕, 테두리 버튼',         color: '#1f4e79', d: { bg: 'blueprint', tex: 'grid', btn: 'square', fill: 'line', shadow: 'none', font: 'plex', head: 'band', svc: 'grid' } }
];
var DZ0 = { bg: 'paper', bgc: '', tex: 'none', media: 'left', card: 'flat', btn: 'soft', fill: 'solid', shadow: 'none', font: 'pretendard', head: 'band', svc: 'list', text: 'auto', tc: '' };
function dz(k){ var d = (k && k.design) || {}; var o = {}; for (var x in DZ0) o[x] = d[x] != null && d[x] !== '' ? d[x] : DZ0[x]; return o; }
function lum(hex){ var h = String(hex || '').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); if (!/^[0-9a-f]{6}$/i.test(h)) return 1; var n = parseInt(h, 16); var c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function(v){ v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function onColor(hex){ return lum(hex) > .36 ? '#1f1b16' : '#ffffff'; }
var fontsOn = {};
function loadFont(id){ var f = FONTS[id]; if (!f || fontsOn[id]) return; fontsOn[id] = 1; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css; document.head.appendChild(l); }
loadFont('pretendard');
/* 명함 겉모습: CSS 변수와 클래스로 */
function look(c, k){
  var d = dz(k), col = c.color || '#24425f', b;
  if (d.bg === 'custom' && /^#[0-9a-f]{6}$/i.test(d.bgc)){
    var dark = lum(d.bgc) < .2;
    b = dark ? { page: d.bgc, card: 'rgba(255,255,255,.06)', raised: 'rgba(255,255,255,.10)', ink: '#eeeae2', ink2: '#d9d3c8', sub: '#b9b2a6', mut: '#968f84', line: 'rgba(255,255,255,.12)' }
             : { page: d.bgc, card: 'rgba(255,255,255,.78)', raised: 'rgba(255,255,255,.55)', ink: '#1f1b16', ink2: '#3a332b', sub: '#55493e', mut: '#6e6559', line: 'rgba(31,27,22,.12)' };
  } else b = BG[d.bg] || BG.paper;
  var ink = d.text === 'custom' && /^#[0-9a-f]{6}$/i.test(d.tc) ? d.tc : b.ink;
  loadFont(d.font);
  var st = '--vc:' + col + ';--vc2:' + tint(col, .14) + ';--vcon:' + onColor(col) + ';--page:' + b.page + ';--card:' + b.card + ';--raised:' + b.raised + ';--ink:' + ink + ';--ink2:' + b.ink2 + ';--sub:' + b.sub + ';--mut:' + b.mut + ';--line:' + b.line + ';--vf:' + (FONTS[d.font] || FONTS.pretendard).fam;
  var cls = ' d-btn-' + d.btn + ' d-fill-' + d.fill + ' d-sh-' + d.shadow + ' d-head-' + d.head + ' d-svc-' + d.svc + ' d-media-' + (d.media || 'left') + ' d-card-' + (d.card || 'flat') + (d.bg === 'night' || (d.bg === 'custom' && lum(d.bgc) < .2) ? ' d-dark' : '');
  /* 바탕: 색 + 무늬(또는 내 사진). 사진은 글자가 잘 보이도록 바탕색을 덮어 흐리게 */
  var img = '', size = '';
  if (d.tex === 'photo' && k && k.bgphoto){ img = 'linear-gradient(' + tint(b.page, .74) + ',' + tint(b.page, .74) + '),url("' + k.bgphoto + '")'; size = 'cover'; }
  else if (TEX[d.tex] && TEX[d.tex].svg){ img = texCSS(d.tex, b.ink); size = TEX[d.tex].w + 'px ' + TEX[d.tex].h + 'px'; }
  var bgcss = 'background-color:' + b.page + (img ? ';background-image:' + img + ';background-size:' + size + ';background-position:center' : '');
  return { style: st, cls: cls + (img ? ' has-tex' : ''), page: b.page, bg: bgcss };
}
function ytId(u){ var m = String(u || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : ''; }
/* 소개 글, 공지 블록의 항목 (예전 한 칸짜리 저장 형식도 읽음). keep=true면 원본을 바꾸지 않음 */
function itemsOf(b, keep){
  if (!b) return [];
  if (b.items && b.items.length) return b.items;
  var one = b.k === 'notice' ? { body: b.body || '', from: b.from || '', to: b.to || '' } : { title: b.title || '', body: b.body || '' };
  if (keep) return [one];
  b.items = [one]; delete b.title; delete b.body; delete b.from; delete b.to;
  return b.items;
}
/* 항목 사진: 작업 사진과 같은 저장 방식 (이 기기 → 서버) */
function mImg(id, alt){ return id ? '<img class="vc-mi" data-gid="' + esc(id) + '" alt="' + esc(alt || '') + '" loading="lazy">' : ''; }
function liveNow(b){ var t = u.today(); return (!b.from || b.from <= t) && (!b.to || b.to >= t); }
function cardHTML(D, ctx){
  ctx = ctx || {};
  var c = D.c || {}, k = D.k || {}, col = c.color || '#24425f';
  var role = ctx.role || 'visitor', h = [];
  var who = k.name || c.ceo || '';
  var L = look(c, k);
  h.push('<div class="vc' + (ctx.two ? ' two' : '') + L.cls + (k.cover ? ' has-cover' : '') + '" style="' + esc(L.style) + '">');
  h.push('<div class="vc-l">');
  if (ctx.top) h.push(ctx.top);
  var ph = k.photo || c.logo;
  h.push('<div class="vc-hero"><div class="vc-band"' + (k.cover ? ' style="background-image:url(' + esc(k.cover) + ')"' : '') + '></div>');
  h.push('<div class="vc-ph">' + (ph ? '<img src="' + esc(ph) + '" alt="' + esc(c.name || who || '') + '">' : esc((who || c.name || '바').slice(0, 1))) + '</div>');
  /* 제목 구조: 상호가 있으면 상호가 h1, 이름은 그 아래 문단. 한 화면에 h1은 하나만 (미리보기 안에서는 h1을 쓰지 않음) */
  var hx = ctx.noH1 ? 'div' : 'h1';
  if (c.name && c.name !== who){
    h.push('<' + hx + ' class="vc-org">' + esc(c.name) + '</' + hx + '>');
    h.push('<p class="vc-nm">' + esc(who || '이름을 넣어 주세요') + (k.title ? '<small>' + esc(k.title) + '</small>' : '') + '</p>');
  } else h.push('<' + hx + ' class="vc-nm">' + esc(who || '이름을 넣어 주세요') + (k.title ? '<small>' + esc(k.title) + '</small>' : '') + '</' + hx + '>');
  if (k.intro) h.push('<p class="vc-in">' + esc(k.intro) + '</p>');
  var tags = [];
  if (k.area) tags.push('<span>' + ic('pin') + esc(k.area) + '</span>');
  if (c.bizItem) tags.push('<span>' + ic('tool') + esc(c.bizItem) + '</span>');
  if (tags.length) h.push('<div class="vc-tags">' + tags.join('') + '</div>');
  /* 빠른 연락 */
  var mob = tel(c.mobile), ph2 = tel(c.phone), acts = [];
  if (mob || ph2) acts.push('<a href="tel:' + (mob || ph2) + '" data-ca="tel"><i>' + ic('phone') + '</i>전화</a>');
  if (mob) acts.push('<a href="sms:' + mob + '" data-ca="sms"><i>' + ic('sms') + '</i>문자</a>');
  var kk = safeUrl(k.kakao);
  if (kk) acts.push('<a href="' + esc(kk) + '" target="_blank" rel="noopener" data-ca="kakao"><i>' + ic('kakao') + '</i>카카오톡</a>');
  else if (c.email) acts.push('<a href="mailto:' + esc(c.email) + '" data-ca="mail"><i>' + ic('mail') + '</i>이메일</a>');
  if (c.address) acts.push('<a href="https://map.naver.com/p/search/' + encodeURIComponent(line1(c.address)) + '" target="_blank" rel="noopener" data-ca="map"><i>' + ic('pin') + '</i>길찾기</a>');
  var web = safeUrl(k.web); if (acts.length < 4 && web) acts.push('<a href="' + esc(web) + '" target="_blank" rel="noopener"><i>' + ic('globe') + '</i>홈페이지</a>');
  if (acts.length) h.push('<div class="vc-acts n' + acts.length + '" style="grid-template-columns:repeat(' + acts.length + ',minmax(0,1fr))">' + acts.join('') + '</div>');
  h.push('<div class="vc-acts2"><button class="btn" data-ca="vcf">' + ic('userplus') + '연락처 저장</button><button class="btn" data-ca="share">' + ic('share') + '명함 보내기</button></div>');
  h.push('</div></div>');
  /* 섹션 */
  h.push('<div class="vc-r">');
  (k.secs || BQ.DEFAULT_CFG.card.secs).forEach(function(sx, si){
    if (!sx.on) return;
    var f = SECS[sx.k]; if (!f) return;
    var html = f(D, ctx, sx);
    if (html) h.push(html.replace(/^<(section|div)/, '<$1 data-sb="' + si + '"'));
    else if (ctx.edit && sx.k !== 'docs' && sx.k !== 'space') h.push('<section class="vc-s vc-empty" data-sb="' + si + '"><b>' + esc(SEC_NAME[sx.k] || '') + '</b><span>' + (EMPTY_HINT[sx.k] || '내용을 넣으면 손님 화면에 보입니다') + '</span></section>');
  });
  h.push('</div></div>');
  return h.join('');
}
var SECS = {
  request: function(D, ctx){
    var kinds = (D.k.kinds || []).filter(Boolean); if (!kinds.length) kinds = ['견적 요청'];
    return '<section class="vc-s vc-req"><h2>' + ic('d_quote') + SEC_NAME.request + '</h2><p class="lead">' + esc(D.k.reqLead || '현장 사진과 내용을 남겨 주시면 확인 후 연락드립니다.') + '</p><div class="vc-kinds">' + kinds.slice(0, 4).map(function(x){ return '<button data-req="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div></section>';
  },
  docs: function(D, ctx){
    if (ctx.role !== 'owner') return '';
    return '<section class="vc-s vc-docs-s"><h2>' + ic('folder') + SEC_NAME.docs + '<span class="sp"></span><a href="#/docs">문서함</a></h2><div class="vc-docs">' + BQ.DOC_ORDER.map(function(t){ return '<button data-new="' + t + '"><i>' + ic('d_' + t) + '</i>' + BQ.DOCS[t].name + '</button>'; }).join('') + '<button data-go="#/inbox"><i>' + ic('inbox') + '</i>요청함</button></div></section>';
  },
  services: function(D){
    var list = (D.k.services || []).filter(function(s){ return s && s.name; }); if (!list.length) return '';
    return '<section class="vc-s"><h2>' + ic('list') + SEC_NAME.services + '</h2><div class="vc-svcs">' + list.map(function(s){ return '<div class="vc-svc' + (s.img ? ' has-img' : '') + '">' + mImg(s.img, s.name) + '<div class="n">' + esc(s.name) + (s.desc ? '<p>' + esc(s.desc) + '</p>' : '') + '</div>' + (s.price ? '<div class="p">' + esc(s.price) + '</div>' : '') + '</div>'; }).join('') + '</div></section>';
  },
  gallery: function(D){
    var g = D.k.gallery || []; if (!g.length) return '';
    return '<section class="vc-s"><h2>' + ic('image') + SEC_NAME.gallery + '</h2><div class="vc-gal">' + g.map(function(id){ var src = D.gal && D.gal[id]; return '<img data-gid="' + esc(id) + '" alt="' + esc((D.alt && D.alt[id]) || (BQ.DEMO && typeof DEMO_ALT !== 'undefined' && DEMO_ALT[id]) || ((D.c && D.c.name) ? D.c.name + ' 작업 사진' : '사진')) + '"' + (src ? ' src="' + esc(src) + '"' : '') + '>'; }).join('') + '</div></section>';
  },
  info: function(D){
    var c = D.c, k = D.k, rows = [];
    if (k.hours) rows.push('<div>' + ic('clock') + '<span>' + esc(k.hours) + '</span></div>');
    if (k.area) rows.push('<div>' + ic('pin') + '<span>서비스 지역: ' + esc(k.area) + '</span></div>');
    if (c.address) rows.push('<div>' + ic('building') + '<span>' + esc(c.address) + '</span><a href="https://map.naver.com/p/search/' + encodeURIComponent(line1(c.address)) + '" target="_blank" rel="noopener">지도</a></div>');
    if (c.phone) rows.push('<div>' + ic('phone') + '<span>대표 ' + esc(c.phone) + (c.fax ? '  팩스 ' + esc(c.fax) : '') + '</span></div>');
    if (c.email) rows.push('<div>' + ic('mail') + '<span>' + esc(c.email) + '</span></div>');
    var web = safeUrl(k.web); if (web && web !== '#demo') rows.push('<div>' + ic('globe') + '<span><a href="' + esc(web) + '" target="_blank" rel="noopener">' + esc(web.replace(/^https?:\/\//, '')) + '</a></span></div>');
    var ins = safeUrl(k.insta); if (ins) rows.push('<div>' + ic('insta') + '<span><a href="' + esc(ins) + '" target="_blank" rel="noopener">인스타그램</a></span></div>');
    if (!rows.length) return '';
    return '<section class="vc-s"><h2>' + ic('clock') + SEC_NAME.info + '</h2><div class="vc-info">' + rows.join('') + '</div></section>';
  },
  account: function(D){
    if (!D.c.account) return '';
    return '<section class="vc-s"><h2>' + ic('wallet') + SEC_NAME.account + '</h2><div class="vc-acc"><span>' + esc(D.c.account) + '</span><button class="btn sm" data-ca="acc">' + ic('copy') + '복사</button></div></section>';
  },
  biz: function(D){
    var c = D.c, r = [];
    if (c.name) r.push('상호 ' + esc(c.name));
    if (c.ceo) r.push('대표 ' + esc(c.ceo));
    if (c.bizNo) r.push('사업자등록번호 ' + esc(c.bizNo));
    if (c.bizType || c.bizItem) r.push('업태 ' + esc(c.bizType || '-') + ' · 종목 ' + esc(c.bizItem || '-'));
    if (!r.length) return '';
    return '<section class="vc-s"><h2>' + ic('building') + SEC_NAME.biz + '</h2><div class="vc-biz">' + r.join('<br>') + '</div></section>';
  },
  notice: function(D, ctx, b){
    var its = itemsOf(b, true).filter(function(x){ return x && x.body && liveNow(x); }); if (!its.length) return '';
    return '<section class="vc-s vc-note"><h2 class="vh">공지</h2>' + its.map(function(x){ return '<div class="nt' + (x.img ? ' has-img' : '') + '">' + (x.img ? mImg(x.img, '공지 사진') : ic('bell')) + '<div class="tx"><p>' + esc(x.body) + '</p>' + (x.to ? '<small>' + esc(u.fmtDate(x.to)) + '까지</small>' : '') + '</div></div>'; }).join('') + '</section>';
  },
  text: function(D, ctx, b){
    return itemsOf(b, true).filter(function(x){ return x && (x.title || x.body); }).map(function(x){ return '<section class="vc-s vc-tx' + (x.img ? ' has-img' : '') + '">' + (x.title ? '<h2>' + esc(x.title) + '</h2>' : '') + '<div class="vc-txb">' + mImg(x.img, x.title || '') + (x.body ? '<p class="vc-txt">' + esc(x.body) + '</p>' : '') + '</div></section>'; }).join('');
  },
  links: function(D, ctx, b){
    var items = ((b && b.items) || []).filter(function(x){ return x && x.label && safeUrl(x.url); }); if (!items.length) return '';
    return '<section class="vc-s vc-links">' + (b.title ? '<h2>' + esc(b.title) + '</h2>' : '') + items.map(function(x, i){ var url = safeUrl(x.url); return '<a class="vc-lk' + (i === 0 && b.main ? ' main' : '') + (x.img ? ' has-img' : '') + '" href="' + esc(url) + '" target="_blank" rel="noopener" data-ca="link">' + (x.img ? '<img class="vc-lki" data-gid="' + esc(x.img) + '" alt="" loading="lazy">' : '') + '<span class="lk-i">' + ic(linkIcon(url)) + '</span><span class="lk-t">' + esc(x.label) + '</span></a>'; }).join('') + '</section>';
  },
  video: function(D, ctx, b){
    var id = ytId(b && b.url); if (!id) return '';
    return '<section class="vc-s">' + (b.title ? '<h2>' + esc(b.title) + '</h2>' : '') + '<div class="vc-vid"><iframe src="https://www.youtube-nocookie.com/embed/' + id + '" title="' + esc(b.title || '동영상') + '" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div></section>';
  },
  map: function(D, ctx, b){
    var a = line1(D.c.address); if (!a) return '';
    return '<section class="vc-s"><h2>' + ic('pin') + ((b && b.title) || '찾아오는 길') + '</h2><div class="vc-map"><iframe src="https://maps.google.com/maps?q=' + encodeURIComponent(a) + '&z=16&output=embed" title="지도" loading="lazy"></iframe></div><p class="lead" style="margin:8px 0 0">' + esc(a) + ' <a href="https://map.naver.com/p/search/' + encodeURIComponent(a) + '" target="_blank" rel="noopener" data-ca="map">네이버 지도</a></p></section>';
  },
  space: function(D, ctx, b){ return '<div class="vc-space" style="height:' + ({ s: 8, m: 24, l: 48 }[(b && b.size) || 'm']) + 'px" aria-hidden="true"></div>'; }
};

/* 갤러리 사진 채우기: 예시 → 이 기기 → 서버 */
function fillGallery(el, D, ctx){
  el.querySelectorAll('img[data-gid]').forEach(function(img){
    if (img.getAttribute('src')) return;
    var id = img.dataset.gid;
    if (D.gal && D.gal[id]){ img.src = D.gal[id]; return; }
    if (ctx.role === 'owner' || ctx.local || (BQ.DEMO && D.gal === null)) BQ.IDB.get('cg_' + id).then(function(d){ if (d) img.src = d; });
    else if (ctx.cid) BQ.api('cpphoto', { cid: ctx.cid, pid: id }).then(function(r){ if (r && r.data){ img.src = r.data; D.gal = D.gal || {}; D.gal[id] = r.data; } }).catch(function(){});
  });
}

/* ---------- 동작 ---------- */
function shareLink(D, ctx){
  if (ctx.link) return ctx.link;
  if (ctx.role === 'demo') return BQ.SITE;
  if (ctx.cid && ctx.cid !== 'main') return BQ.SITE.replace(/\/?$/, '/') + '#c=' + ctx.cid;
  return BQ.SITE;
}
function bindCard(el, D, ctx){
  fillGallery(el, D, ctx);
  el.addEventListener('click', function(e){
    var t = e.target.closest('[data-ca],[data-req],[data-gid]'); if (!t || !el.contains(t)) return;
    if (t.dataset.gid != null){ if (t.src) zoom(t.src); return; }
    if (t.dataset.req != null){ e.preventDefault(); if (BQ.track && ctx.role !== 'owner') BQ.track('reqopen'); reqSheet(D, ctx, t.dataset.req); return; }
    var a = t.dataset.ca;
    if (a && BQ.track && ctx.role !== 'owner') BQ.track(a);
    if (ctx.role === 'demo' && /^(tel|sms|kakao|mail|vcf|acc)$/.test(a)){ e.preventDefault(); BQ.toast('체험용 데모라 실제로 연결되지 않습니다. 구매하시면 사장님 번호로 바로 연결됩니다.'); return; }
    if (a === 'vcf'){ e.preventDefault(); saveVcf(D, ctx); }
    if (a === 'share'){ e.preventDefault(); if (ctx.onShare) ctx.onShare(); else shareCard(D, ctx); }
    if (a === 'acc'){ e.preventDefault(); ui.copy(D.c.account).then(function(){ BQ.toast('계좌번호를 복사했습니다'); }); }
  });
}
function zoom(src){
  var z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = '<img src="' + esc(src) + '" alt="">';
  z.onclick = function(){ z.remove(); }; document.body.appendChild(z);
}
function vEsc(s){ return String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, '\\$&'); }
function saveVcf(D, ctx){
  var c = D.c, k = D.k, nm = k.name || c.ceo || c.name || '';
  var v = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vEsc(nm) + ';;;;', 'FN:' + vEsc(nm)];
  if (c.name) v.push('ORG:' + vEsc(c.name));
  if (k.title) v.push('TITLE:' + vEsc(k.title));
  if (c.mobile) v.push('TEL;TYPE=CELL:' + tel(c.mobile));
  if (c.phone) v.push('TEL;TYPE=WORK:' + tel(c.phone));
  if (c.email) v.push('EMAIL:' + vEsc(c.email));
  if (c.address) v.push('ADR;TYPE=WORK:;;' + vEsc(String(c.address).replace(/\n/g, ' ')) + ';;;;');
  v.push('URL:' + shareLink(D, ctx));
  if (k.intro) v.push('NOTE:' + vEsc(k.intro));
  v.push('END:VCARD');
  var blob = new Blob([v.join('\r\n')], { type: 'text/vcard;charset=utf-8' });
  BQ.doc.download(blob, (nm || '명함') + '.vcf');
  BQ.toast('연락처 파일을 받았습니다. 열면 주소록에 저장됩니다.');
}
var QRJS = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
function qrSVG(text){ return ui.loadScript(QRJS).then(function(){ var q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }); }
function shareCard(D, ctx){
  var link = shareLink(D, ctx), c = D.c, k = D.k;
  var text = (c.name ? c.name + ' ' : '') + (k.name || c.ceo || '') + (k.title ? ' ' + k.title : '') + ' 명함입니다.\n' + link;
  ui.sheet('<h3>명함 보내기</h3><div class="qrbox" data-qr><span class="muted">QR 만드는 중</span></div><p class="hint" style="text-align:center">휴대폰 카메라로 찍으면 명함이 열립니다.</p>' +
    '<button class="opt" data-s="share"><span class="ico">' + ic('kakao') + '</span><span style="flex:1">카카오톡 · 문자로 보내기<small>휴대폰 공유 창이 열립니다</small></span></button>' +
    '<button class="opt" data-s="copy"><span class="ico">' + ic('link') + '</span><span style="flex:1">링크 복사<small>' + esc(link) + '</small></span></button>' +
    '<button class="opt" data-s="vcf"><span class="ico">' + ic('userplus') + '</span><span style="flex:1">연락처 파일(.vcf) 받기<small>문자에 첨부하면 바로 저장</small></span></button>', function(el, close){
    qrSVG(link).then(function(svg){ el.querySelector('[data-qr]').innerHTML = svg; }, function(){ el.querySelector('[data-qr]').innerHTML = '<span class="muted">QR을 만들지 못했습니다</span>'; });
    el.onclick = function(e){
      var t = e.target.closest('[data-s]'); if (!t) return;
      if (t.dataset.s === 'share'){ if (navigator.share) navigator.share({ title: (c.name || '명함'), text: text, url: link }).catch(function(){}); else ui.copy(text).then(function(){ BQ.toast('보낼 내용을 복사했습니다. 카카오톡에 붙여 넣으세요.'); }); }
      if (t.dataset.s === 'copy') ui.copy(link).then(function(){ BQ.toast('링크를 복사했습니다'); });
      if (t.dataset.s === 'vcf') saveVcf(D, ctx);
    };
  });
}

/* ---------- 견적 요청 (손님) ---------- */
function reqSheet(D, ctx, kind){
  var kinds = (D.k.kinds || []).filter(Boolean); if (kinds.indexOf(kind) < 0) kinds.unshift(kind);
  var photos = [];
  ui.sheet('<h3>' + esc(D.c.name || '') + ' ' + esc(kind) + '</h3>' +
    '<div class="chips" style="margin-bottom:12px">' + kinds.map(function(x){ return '<button class="chip' + (x === kind ? ' on' : '') + '" data-k="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>' +
    '<div class="row"><label class="fld"><span>성함</span><input class="in" data-f="name" autocomplete="name"></label><label class="fld"><span>연락처 (필수)</span><input class="in" data-f="phone" inputmode="tel" autocomplete="tel"></label></div>' +
    '<label class="fld"><span>현장 주소 · 지역</span><input class="in" data-f="addr" autocomplete="street-address"></label>' +
    '<label class="fld"><span>희망 날짜</span><input class="in" data-f="date" placeholder="예: 다음 주 평일 오전"></label>' +
    '<label class="fld"><span>요청 내용</span><textarea class="in" rows="3" data-f="msg" placeholder="' + esc(D.k.reqPh || '예: 어떤 작업인지, 크기나 수량, 원하는 날짜를 적어 주세요.') + '"></textarea></label>' +
    '<div class="photos" data-phs style="margin-bottom:10px"></div>' +
    '<label class="agree" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;color:var(--sub);margin:4px 0 12px"><input type="checkbox" data-ok checked style="margin-top:3px">입력한 연락처는 이 요청에 답하는 데에만 쓰입니다.</label>' +
    '<button class="btn pri full" data-send style="height:50px">' + ic('check') + '요청 보내기</button>', function(el, close){
    function drawPh(){
      el.querySelector('[data-phs]').innerHTML = photos.map(function(p, i){ return '<div class="ph"><img src="' + p + '" alt=""><button class="x" data-px="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>'; }).join('') + (photos.length < 10 ? '<label class="phadd">' + ic('camera') + '<span>사진 추가<br>(' + photos.length + '/10장)</span><input type="file" accept="image/*" multiple data-pf hidden></label>' : '');
    }
    drawPh();
    el.addEventListener('change', function(e){
      if (e.target.dataset.pf == null) return;
      var fs = Array.prototype.slice.call(e.target.files || [], 0, 10 - photos.length); if ((e.target.files || []).length > fs.length) BQ.toast('사진은 10장까지 올릴 수 있습니다');
      Promise.all(fs.map(function(f){ return BQ.shrinkImage(f, 960, 0.62); })).then(function(ds){ photos = photos.concat(ds).slice(0, 10); drawPh(); e.target.value = ''; });
    });
    el.onclick = function(e){
      var t = e.target.closest('[data-k],[data-px],[data-send]'); if (!t) return;
      if (t.dataset.k != null){ kind = t.dataset.k; el.querySelectorAll('[data-k]').forEach(function(b){ b.classList.toggle('on', b === t); }); return; }
      if (t.dataset.px != null){ photos.splice(+t.dataset.px, 1); drawPh(); return; }
      var f = {}; el.querySelectorAll('[data-f]').forEach(function(i){ f[i.dataset.f] = i.value.trim(); });
      if (!/[0-9]{8,}/.test(f.phone.replace(/[^0-9]/g, ''))){ BQ.toast('연락받을 전화번호를 넣어 주세요'); return; }
      if (!el.querySelector('[data-ok]').checked){ BQ.toast('안내에 동의해 주세요'); return; }
      var req = { kind: kind, name: f.name, phone: f.phone, addr: f.addr, date: f.date, msg: f.msg, photos: photos };
      t.disabled = true; t.textContent = '보내는 중…';
      if (ctx.role === 'demo'){
        /* 예시 명함: 내 요청함으로 들어와 사장님 화면을 체험 */
        req.id = 'demo' + u.uid(6); req.at = new Date().toISOString(); req.demo = true;
        Promise.all(photos.map(function(p, i){ var id = 'rq_' + req.id + '_' + i; return BQ.IDB.put(id, p).then(function(){ return id; }); })).then(function(ids){
          req.pids = ids; delete req.photos; S().inbox.unshift(req); BQ.saveInbox(); close();
          ui.sheet('<h3>요청이 접수되었습니다</h3><p class="hint" style="margin:-4px 0 14px">체험용 데모라 실제 업체로 가지 않고 이 기기의 요청함으로 들어왔습니다. 관리자 화면에서 숫자 배지로 바로 보이고, 버튼 한 번으로 견적서가 됩니다.</p><button class="btn pri full" data-x="doc">' + ic('d_quote') + '이 요청으로 견적서 만들기</button><button class="btn full" style="margin-top:8px" data-x="inbox">요청함 보기</button>', function(el2, close2){
            el2.onclick = function(ev){ var x = ev.target.closest('[data-x]'); if (!x) return; close2(); if (x.dataset.x === 'doc') reqToDoc(req); else ui.go('#/inbox'); };
          });
        });
        return;
      }
      BQ.api('request', { to: ctx.cid || 'main', req: req }).then(function(){
        close(); ui.sheet('<h3>요청을 보냈습니다</h3><p class="hint" style="margin:-4px 0 14px">' + esc(D.c.name || '업체') + '에서 확인 후 ' + esc(f.phone) + '(으)로 연락드립니다.</p><button class="btn pri full" data-c>확인</button>', function(el2, close2){ el2.querySelector('[data-c]').onclick = close2; });
      }).catch(function(er){ t.disabled = false; t.textContent = '요청 보내기'; BQ.toast(er.message); });
    };
  });
}

/* ---------- 요청함 (사장님) ---------- */
function inboxTarget(){
  if (BQ.DEMO) return null;
  if (S().admin) return { to: 'main', admin: S().admin };
  if (S().cfg.card.cid) return { to: S().cfg.card.cid };
  return null;
}
function pullInbox(loud){
  var tg = inboxTarget(); if (!tg || !BQ.GAS) return Promise.resolve(0);
  return BQ.api('inbox', { to: tg.to, admin: tg.admin || '', owner: S().ownerKey }).then(function(list){
    var have = {}, added = 0; S().inbox.forEach(function(x){ have[x.id] = x; });
    var gone = S().gone || [];
    (list || []).forEach(function(r){ if (!have[r.id] && gone.indexOf(r.id) < 0){ r.seen = false; r.ch = 'card'; S().inbox.push(r); added++; } });
    S().inbox.sort(function(a, b){ return String(b.at).localeCompare(String(a.at)); });
    S().inbox = S().inbox.slice(0, 300); BQ.saveInbox();
    if (loud) BQ.toast(added ? '새 요청 ' + added + '건' : '새 요청이 없습니다');
    else if (added) BQ.toast('새 견적 요청 ' + added + '건이 들어왔습니다');
    return added;
  }).catch(function(e){ if (loud) BQ.toast(e.message); return 0; });
}
function reqPhotos(r){
  if (r.pids) return Promise.all(r.pids.map(function(id){ return BQ.IDB.get(id); }));
  var tg = inboxTarget(); if (!tg || !r.np) return Promise.resolve([]);
  return BQ.api('rget', { to: tg.to, admin: tg.admin || '', owner: S().ownerKey, id: r.id }).then(function(full){
    var ps = (full && full.photos) || [], ids = [];
    return Promise.all(ps.map(function(p, i){ var id = 'rq_' + r.id + '_' + i; ids.push(id); return BQ.IDB.put(id, p); })).then(function(){ r.pids = ids; BQ.saveInbox(); return ps; });
  });
}
function reqToDoc(r){
  var q = BQ.newQuote('quote');
  q.cust.name = r.name || ''; q.cust.phone = r.phone || ''; q.cust.site = r.addr || ''; q.cust.address = r.addr || '';
  q.title = (r.kind || '견적 요청') + (r.addr ? ' · ' + r.addr.slice(0, 20) : '');
  q.memo = [r.msg ? '요청 내용: ' + r.msg : '', r.date ? '희망 날짜: ' + r.date : ''].filter(Boolean).join('\n');
  q.fromReq = r.id;
  return reqPhotos(r).catch(function(){ return []; }).then(function(ps){
    return Promise.all((ps || []).filter(Boolean).map(function(d){ var id = 'p' + u.uid(10); return BQ.IDB.put(id, d).then(function(){ q.photos.push({ id: id, cap: '고객 요청 사진', tag: '작업 전' }); }); }));
  }).then(function(){
    S().quotes.push(q); BQ.saveQuotes();
    r.seen = true; r.doc = q.id; BQ.saveInbox();
    ui.go('#/q/' + q.id); BQ.toast('요청 내용으로 견적서를 만들었습니다. 품목만 넣으세요.');
  });
}
var STAGE = [['new', '접수'], ['called', '연락함'], ['quoted', '견적 보냄'], ['won', '계약'], ['lost', '보류']];
function stageOf(r){ return r.stage || (r.doc ? 'quoted' : (r.seen ? 'new' : 'new')); }
function chOf(r){ return r.ch === 'phone' ? 'phone' : 'card'; }
function nowLocal(){ var d = new Date(); return d.getFullYear() + '-' + u.pad(d.getMonth() + 1) + '-' + u.pad(d.getDate()) + 'T' + u.pad(d.getHours()) + ':' + u.pad(d.getMinutes()); }
/* 전화로 받은 요청 직접 등록 */
function phoneSheet(r0, done){
  var r = r0 || {}, kinds = S().cfg.card.kinds && S().cfg.card.kinds.length ? S().cfg.card.kinds : ['견적 요청', '방문 상담'];
  ui.sheet('<h3>' + (r0 ? '요청 고치기' : '전화 접수 등록') + '</h3><p class="hint" style="margin:-4px 0 12px">전화로 받은 견적 문의도 여기에 남기면 요청함과 통계에 함께 잡힙니다.</p>' +
    '<div class="fld"><span>요청 종류</span><div class="chips" data-kinds>' + kinds.map(function(k, i){ return '<button class="chip' + ((r.kind ? r.kind === k : i === 0) ? ' on' : '') + '" data-k="' + esc(k) + '">' + esc(k) + '</button>'; }).join('') + '</div></div>' +
    '<div class="row"><label class="fld"><span>성함</span><input class="in" data-f="name" value="' + esc(r.name || '') + '"></label><label class="fld"><span>연락처 (필수)</span><input class="in" data-f="phone" inputmode="tel" value="' + esc(r.phone || '') + '"></label></div>' +
    '<label class="fld"><span>현장 주소</span><input class="in" data-f="addr" value="' + esc(r.addr || '') + '"></label>' +
    '<div class="row"><label class="fld"><span>희망 날짜</span><input class="in" data-f="date" value="' + esc(r.date || '') + '" placeholder="예: 다음 주 평일"></label><label class="fld"><span>받은 시각</span><input class="in" type="datetime-local" data-f="at" value="' + esc(r.at ? u.fmtAt(r.at).replace(' ', 'T') : nowLocal()) + '"></label></div>' +
    '<label class="fld"><span>통화 메모</span><textarea class="in" rows="2" data-f="msg">' + esc(r.msg || '') + '</textarea></label>' +
    '<button class="btn pri full" data-save>저장</button>', function(el, close){
    var kind = r.kind || kinds[0];
    el.querySelector('[data-kinds]').onclick = function(e){ var b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; el.querySelectorAll('[data-k]').forEach(function(x){ x.classList.toggle('on', x === b); }); };
    el.querySelector('[data-save]').onclick = function(){
      var f = {}; el.querySelectorAll('[data-f]').forEach(function(i){ f[i.dataset.f] = i.value.trim(); });
      if (!/[0-9]{8,}/.test(f.phone.replace(/[^0-9]/g, ''))){ BQ.toast('연락처를 넣어 주세요'); return; }
      var x = r0 || { id: 'ph' + u.uid(8), ch: 'phone', seen: true, stage: 'new' };
      x.kind = kind; x.name = f.name; x.phone = f.phone; x.addr = f.addr; x.date = f.date; x.msg = f.msg; x.at = f.at ? new Date(f.at).toISOString() : new Date().toISOString(); x.mod = Date.now();
      if (!r0) S().inbox.unshift(x);
      S().inbox.sort(function(a, b){ return String(b.at).localeCompare(String(a.at)); });
      BQ.saveInbox(); close(); BQ.toast(r0 ? '고쳤습니다' : '전화 접수를 등록했습니다'); if (done) done();
    };
  });
}
function inbox(){
  var all = S().inbox, f = inbox.f || 'all', h = [];
  var cnt = { all: all.length, card: 0, phone: 0, open: 0 };
  all.forEach(function(r){ cnt[chOf(r)]++; if (stageOf(r) === 'new' || stageOf(r) === 'called') cnt.open++; });
  var list = all.filter(function(r){ return f === 'all' || (f === 'open' ? (stageOf(r) === 'new' || stageOf(r) === 'called') : chOf(r) === f); });
  h.push(ui.top('', { nav: 'inbox' }));
  h.push('<div class="wrap"><div class="pg-h"><h2>요청함</h2><span class="sp"></span><button class="btn sm" data-a="pull" aria-label="새로 확인">' + ic('refresh') + '</button><button class="btn sm pri" data-a="phone">' + ic('phone') + '전화 접수</button></div>');
  h.push('<div class="tabs">' + [['all', '전체'], ['open', '처리 대기'], ['card', '명함 요청'], ['phone', '전화 접수']].map(function(x){ return '<button data-f="' + x[0] + '" class="' + (f === x[0] ? 'on' : '') + '">' + x[1] + ' ' + cnt[x[0]] + '</button>'; }).join('') + '</div>');
  if (!all.length) h.push('<div class="card"><h2>' + ic('inbox') + '아직 들어온 요청이 없습니다</h2><p class="hint" style="margin:-4px 0 12px">손님이 명함에서 견적을 요청하면 여기로 들어오고, 위쪽 숫자 배지로 바로 알려 드립니다. 전화로 받은 문의는 전화 접수로 남겨 두세요.</p><div class="row"><button class="btn" data-go="#/card">' + ic('idcard') + '명함 편집</button><button class="btn" data-a="sharecard">' + ic('share') + '명함 보내기</button></div></div>');
  else if (!list.length) h.push('<div class="empty">조건에 맞는 요청이 없습니다.</div>');
  list.forEach(function(r){
    var i = all.indexOf(r), stg = stageOf(r), ph = chOf(r) === 'phone';
    h.push('<div class="card rq' + (r.seen ? '' : ' new') + '" data-ri="' + i + '"><div class="rq-h"><span class="rq-ch">' + ic(ph ? 'phone' : 'idcard') + (ph ? '전화 접수' : '명함 요청') + '</span><span class="badge">' + esc(r.kind || '요청') + '</span>' + (r.demo ? '<span class="muted" style="font-size:12px">체험</span>' : '') + '<span class="sp"></span><small>' + esc(u.fmtAt(r.at)) + '</small></div>' +
      '<div class="rq-nm">' + esc(r.name || '이름 없음') + '</div>' +
      '<div class="rq-b">' + (r.addr ? '<div>' + ic('pin') + esc(r.addr) + '</div>' : '') + (r.date ? '<div>' + ic('calendar') + esc(r.date) + '</div>' : '') + (r.msg ? '<p>' + esc(r.msg) + '</p>' : '') + ((r.np || (r.pids && r.pids.length)) ? '<div class="photos rq-ph" data-rph="' + i + '"></div>' : '') + '</div>' +
      '<div class="rq-st" role="group" aria-label="진행 단계">' + STAGE.map(function(x){ return '<button data-stg="' + x[0] + '" data-i="' + i + '" class="' + (stg === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="row rq-act"><a class="btn" href="tel:' + esc(tel(r.phone)) + '" data-call="' + i + '">' + ic('phone') + esc(r.phone || '') + '</a>' + (r.doc ? '<button class="btn" data-od="' + esc(r.doc) + '">' + ic('d_quote') + '견적서 열기</button>' : '<button class="btn pri" data-mk="' + i + '">' + ic('d_quote') + '견적서로 만들기</button>') + (ph ? '<button class="ib" data-ed="' + i + '" aria-label="고치기" style="flex:none">' + ic('edit') + '</button>' : '') + '<button class="ib" data-del="' + i + '" aria-label="삭제" style="flex:none">' + ic('trash') + '</button></div></div>');
  });
  h.push('</div>' + ui.foot() + ui.tabbar('inbox'));
  var root = ui.root(); root.innerHTML = h.join('');
  list.forEach(function(r){ var i = all.indexOf(r), box = root.querySelector('[data-rph="' + i + '"]'); if (!box) return; reqPhotos(r).then(function(ps){ box.innerHTML = (ps || []).filter(Boolean).map(function(p){ return '<div class="ph"><img src="' + p + '" alt="" data-z></div>'; }).join(''); }).catch(function(){}); });
  var dirty = false; all.forEach(function(r){ if (!r.seen){ r.seen = true; dirty = true; } }); if (dirty) setTimeout(function(){ BQ.saveInbox(); ui.badges(); }, 800);
  root.onclick = function(e){
    var t = e.target.closest('[data-a],[data-mk],[data-od],[data-del],[data-go],[data-f],[data-stg],[data-ed],[data-call],img[data-z]'); if (!t) return;
    if (t.dataset.z != null) return zoom(t.src);
    if (t.dataset.go) return ui.go(t.dataset.go);
    if (t.dataset.f){ inbox.f = t.dataset.f; return inbox(); }
    if (t.dataset.a === 'pull') return pullInbox(true).then(function(){ inbox(); });
    if (t.dataset.a === 'phone') return phoneSheet(null, inbox);
    if (t.dataset.a === 'sharecard') return publishThen(function(){ shareMine(); });
    if (t.dataset.ed) return phoneSheet(all[+t.dataset.ed], inbox);
    if (t.dataset.call){ var rc = all[+t.dataset.call]; if (stageOf(rc) === 'new'){ rc.stage = 'called'; rc.mod = Date.now(); BQ.saveInbox(); setTimeout(inbox, 300); } return; }
    if (t.dataset.stg){ var rs = all[+t.dataset.i]; rs.stage = t.dataset.stg; rs.mod = Date.now(); BQ.saveInbox(); return inbox(); }
    if (t.dataset.mk) return reqToDoc(all[+t.dataset.mk]);
    if (t.dataset.od) return ui.go('#/q/' + t.dataset.od);
    if (t.dataset.del) ui.confirm('이 요청을 요청함에서 지울까요?', '지우기').then(function(ok){ if (!ok) return; var r = all.splice(+t.dataset.del, 1)[0]; (r.pids || []).forEach(function(id){ BQ.IDB.del(id); }); S().gone = (S().gone || []).concat([r.id]).slice(-500); BQ.LS.set('gone', S().gone); BQ.saveInbox(); inbox(); });
  };
  if (!inbox.pulled){ inbox.pulled = true; pullInbox(false).then(function(n){ if (n && /^#\/inbox/.test(location.hash)) inbox(); }); }
}
ui.addCSS([
'.pg-h{display:flex;align-items:center;gap:8px;padding:20px 4px 12px}.pg-h h2{margin:0;font-size:22px;font-weight:600}.pg-h .sp{flex:1}',
'.rq.new{border-color:var(--c)}',
'.rq-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.rq-h .sp{flex:1}.rq-h small{color:var(--sub);font-size:12px}',
'.rq-ch{display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:var(--sub)}.rq-ch svg{width:16px;height:16px}',
'.rq-nm{margin-top:8px;font-size:17px;font-weight:600}',
'.rq-b{margin-top:4px;font-size:14.5px}.rq-b div{display:flex;gap:8px;align-items:center;color:var(--ink2);margin-bottom:4px}.rq-b svg{width:16px;height:16px;stroke:var(--sub);fill:none;stroke-width:1.5}',
'.rq-b p{margin:8px 0 0;padding:10px 12px;border-radius:8px;background:var(--raised);white-space:pre-line}',
'.rq-ph{margin-top:8px;grid-template-columns:repeat(3,1fr)}',
'.rq-st{display:flex;gap:4px;margin-top:12px;padding:4px;background:var(--raised);border-radius:8px;overflow-x:auto}',
'.rq-st button{flex:1;min-width:56px;height:32px;border:0;border-radius:6px;background:transparent;font-size:13px;color:var(--sub);cursor:pointer;white-space:nowrap}',
'.rq-st button.on{background:#fff;color:var(--ink);font-weight:500;box-shadow:0 1px 2px rgba(0,0,0,.05)}',
'.rq-act{margin-top:12px;gap:8px}.rq-act .btn{min-width:0;padding:0 10px;gap:4px;font-size:14px;overflow:hidden;text-overflow:ellipsis}.rq-act .ib{width:36px}',
'@media (min-width:900px){.rq .row .btn{flex:none}}'
].join('\n'));

/* ---------- 명함 꾸미기 (편집기) ---------- */
var ED = { tab: 'content', open: {}, undo: null };
var BUILTIN = ['request', 'docs', 'services', 'gallery', 'info', 'account', 'biz'];
var PICK = [
  ['글과 링크', [['text', '소개 글', '경력, 작업 방식, 보증 내용'], ['links', '링크 버튼', '블로그, 스마트스토어, 예약 페이지'], ['notice', '공지', '휴무, 이벤트. 기간을 정하면 자동으로 내려갑니다'], ['space', '여백', '블록 사이 간격']]],
  ['보여 주기', [['video', '동영상', '유튜브 시공 영상'], ['map', '지도', '사업장 주소로 지도 표시'], ['gallery', '작업 사진', '최대 9장'], ['services', '서비스, 가격', '대표 작업과 가격']]],
  ['영업', [['request', '견적 요청', '사진과 함께 받는 요청 버튼'], ['info', '영업 안내', '영업시간, 지역, 주소'], ['account', '입금 계좌', '복사 버튼'], ['biz', '사업자 정보', '상호, 사업자번호, 업태']]]
];
function cardEditor(){
  var cfg = S().cfg, c = cfg.company, k = cfg.card, h = [];
  if (!k.design) k.design = {};
  h.push(ui.top('명함 편집', { back: true, wide: true }));
  h.push('<div class="wrap wide cedit"><div class="ce-grid"><div class="ce-form">');
  h.push('<div class="ce-tabs" role="tablist"><button role="tab" data-tab="content" class="' + (ED.tab === 'content' ? 'on' : '') + '">' + ic('layers') + '콘텐츠</button><button role="tab" data-tab="design" class="' + (ED.tab === 'design' ? 'on' : '') + '">' + ic('palette') + '디자인</button></div>');
  h.push(ED.tab === 'design' ? designPane(c, k) : contentPane(c, k));
  h.push('</div><div class="ce-prev"><div class="ce-phone" id="cprev"></div></div></div></div>');
  h.push('<button class="ce-fab" data-a="vtoggle">' + ic('eye') + '미리보기</button>');
  h.push('<div class="bar ce-bar"><div class="in2 wide"><div class="tt"><small data-svst>' + saveState() + '</small><strong style="font-size:15px">' + esc(c.name || k.name || '내 명함') + '</strong></div><button class="btn" data-a="open">' + ic('eye') + '손님 화면</button><button class="btn" data-a="save">' + ic('check') + '저장</button><button class="btn pri" data-a="publish">' + ic('share') + '명함 보내기</button></div></div>');
  var r = ui.root(); r.innerHTML = h.join('');
  drawPrev(); loadGal();
  r.onclick = edClick; r.oninput = edInput; r.onchange = edChange; r.onpointerdown = dragStart;
  r.removeEventListener('focusin', edFocus); r.addEventListener('focusin', edFocus);
}
/* ---------- 콘텐츠 ---------- */
function edF(path, label, attr, ph){ var v = u.getPath(S().cfg, path); return '<label class="fld"><span>' + label + '</span><input class="in" data-p="' + path + '" value="' + esc(v || '') + '"' + (attr || '') + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; }
function edT(path, label, ph){ var v = u.getPath(S().cfg, path); return '<label class="fld"><span>' + label + '</span><textarea class="in" rows="1" data-p="' + path + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(v || '') + '</textarea></label>'; }
function contentPane(c, k){
  var h = [];
  var po = ED.open.profile !== false;
  h.push('<div class="ce-blk' + (po ? ' open' : '') + '"><button class="ce-bh" data-open="profile">' + '<span class="ce-bi">' + ic('idcard') + '</span><span class="ce-bn">프로필<small>' + esc([c.name, k.name].filter(Boolean).join(', ') || '이름과 사진') + '</small></span>' + ic(po ? 'up' : 'down') + '</button><div class="ce-bb">');
  h.push('<div class="ce-ph"><label class="ce-phb">' + (k.photo ? '<img src="' + k.photo + '" alt="">' : ic('camera')) + '<input type="file" accept="image/*" data-photo hidden></label><div class="m"><b>프로필 사진</b><p class="hint" style="margin:2px 0 6px">얼굴이나 로고. 정사각형으로 잘립니다.</p>' + (k.photo ? '<button class="btn sm" data-a="nophoto">' + ic('trash') + '사진 빼기</button>' : '') + '</div></div>');
  h.push('<div class="ce-ph"><label class="ce-phb ce-cov">' + (k.cover ? '<img src="' + k.cover + '" alt="">' : ic('image')) + '<input type="file" accept="image/*" data-cover hidden></label><div class="m"><b>프로필 배경 이미지</b><p class="hint" style="margin:2px 0 6px">이름 위 띠에 깔립니다. 가로로 긴 현장, 매장 사진.</p>' + (k.cover ? '<button class="btn sm" data-a="nocover">' + ic('trash') + '배경 빼기</button>' : '') + '</div></div>');
  h.push(edF('company.name', '상호', '', '예: OO설비'));
  h.push('<div class="row">' + edF('card.name', '이름', ' autocomplete="name"', '예: 정우진') + edF('card.title', '직함', '', '예: 대표, 현장 실장') + '</div>');
  h.push(edT('card.intro', '한 줄 소개', '예: 도배, 장판, 욕실 리모델링을 직접 시공합니다.'));
  h.push('<div class="row">' + edF('company.mobile', '휴대폰', ' inputmode="tel"') + edF('company.phone', '대표 전화', ' inputmode="tel"') + '</div>');
  h.push(edF('card.kakao', '카카오톡 채널, 오픈채팅 주소', ' inputmode="url"', 'https://pf.kakao.com/...'));
  h.push('<div class="row">' + edF('company.email', '이메일', ' inputmode="email"') + edF('card.area', '서비스 지역', '', '예: 인천, 부천, 시흥') + '</div>');
  h.push('<details class="more"><summary>주소, 영업시간, 홈페이지, 계좌</summary>' + edT('company.address', '사업장 주소') + edT('card.hours', '영업시간', '예: 평일 08:00 - 19:00') + '<div class="row">' + edF('card.web', '홈페이지', ' inputmode="url"') + edF('card.insta', '인스타그램', ' inputmode="url"') + '</div>' + edT('company.account', '입금 계좌', '예: 농협 351-0000-0000-00 예금주 정우진') + '</details>');
  h.push('</div></div>');
  h.push('<div class="ce-lh"><b>블록</b><small>화살표나 손잡이로 순서를 바꾸고, 스위치로 숨깁니다</small></div><div class="ce-list" id="blist">');
  k.secs.forEach(function(b, i){ h.push(blockRow(b, i)); });
  h.push('</div><button class="ce-add" data-a="pick">' + ic('plus') + '블록 추가</button>');
  return h.join('');
}
function blockSummary(b){
  var k = S().cfg.card, c = S().cfg.company;
  switch (b.k){
    case 'request': return (k.kinds || []).join(', ');
    case 'docs': return '사장님에게만 보임';
    case 'services': return k.services.length ? k.services.length + '개' : '비어 있음';
    case 'gallery': return k.gallery.length + '/9장';
    case 'info': return k.hours ? line1(k.hours) : '영업시간, 주소를 넣어 주세요';
    case 'account': return c.account ? line1(c.account) : '계좌를 넣으면 보입니다';
    case 'biz': return c.bizNo || '회사 정보에서 채웁니다';
    case 'notice': var ns = itemsOf(b, true), n0 = ns[0] || {}; return n0.body ? line1(n0.body) + (n0.to ? ' (' + u.fmtDate(n0.to) + '까지)' : '') + (ns.length > 1 ? ' 외 ' + (ns.length - 1) + '개' : '') : '내용을 넣어 주세요';
    case 'text': var ts = itemsOf(b, true), t0 = ts[0] || {}; return (t0.title || line1(t0.body) || '내용을 넣어 주세요') + (ts.length > 1 ? ' 외 ' + (ts.length - 1) + '개' : '');
    case 'links': return (b.items || []).filter(function(x){ return x.label; }).map(function(x){ return x.label; }).join(', ') || '링크를 넣어 주세요';
    case 'video': return ytId(b.url) ? (b.title || '유튜브 영상') : '유튜브 주소를 넣어 주세요';
    case 'map': return line1(c.address) || '주소를 넣으면 보입니다';
    case 'space': return { s: '좁게', m: '보통', l: '넓게' }[b.size || 'm'];
  }
  return '';
}
function blockRow(b, i){
  var key = b.id || b.k, op = !!ED.open[key], n = S().cfg.card.secs.length;
  var nm = b.k === 'text' ? ((itemsOf(b, true)[0] || {}).title || SEC_NAME.text) : SEC_NAME[b.k];
  return '<div class="ce-blk' + (op ? ' open' : '') + (b.on ? '' : ' off') + '" data-bi="' + i + '">' +
    '<div class="ce-bh"><span class="ce-grip" data-drag="' + i + '" aria-label="끌어서 순서 바꾸기" role="button" tabindex="0">' + ic('grip') + '</span>' +
    '<button class="ce-bt" data-open="' + esc(key) + '"><span class="ce-bi">' + ic(SEC_ICON[b.k] || 'list') + '</span><span class="ce-bn">' + esc(nm) + '<small>' + esc(blockSummary(b)) + '</small></span></button>' +
    '<span class="ce-mv"><button class="ib" data-mv="' + i + '.-1" aria-label="위로 올리기"' + (i === 0 ? ' disabled' : '') + '>' + ic('up') + '</button><button class="ib" data-mv="' + i + '.1" aria-label="아래로 내리기"' + (i === n - 1 ? ' disabled' : '') + '>' + ic('down') + '</button></span>' +
    '<label class="sw" title="손님 화면에 보이기"><input type="checkbox" data-son="' + i + '"' + (b.on ? ' checked' : '') + ' aria-label="' + esc(SEC_NAME[b.k]) + ' 보이기"><i></i></label>' +
    '<button class="ib ce-chev" data-open="' + esc(key) + '" aria-label="펼치기">' + ic(op ? 'up' : 'down') + '</button></div>' +
    (op ? '<div class="ce-bb">' + blockBody(b, i) + '</div>' : '') + '</div>';
}
function blockBody(b, i){
  var k = S().cfg.card, h = [];
  var del = BUILTIN.indexOf(b.k) < 0 ? '<div class="ce-bf"><button class="btn sm" data-dup="' + i + '">' + ic('dup') + '복제</button><button class="btn sm" data-bdel="' + i + '">' + ic('trash') + '삭제</button></div>' : '';
  switch (b.k){
    case 'request':
      h.push('<label class="fld"><span>요청 버튼 (쉼표로 나눠 최대 4개, 첫 버튼이 강조됩니다)</span><input class="in" data-kinds value="' + esc(k.kinds.join(', ')) + '"></label>');
      h.push(edF('card.reqLead', '요청 안내 문구', '', '예: 현장 사진과 내용을 남겨 주시면 확인 후 연락드립니다.'));
      h.push(edF('card.reqPh', '요청 내용 입력칸 예시 (업종에 맞게)', '', '예: 욕실 수전 교체, 아파트 1곳'));
      break;
    case 'docs': h.push('<p class="hint" style="margin:0">손님에게는 보이지 않습니다. 내 명함 화면에서 서류를 바로 만들 때 씁니다.</p>'); break;
    case 'services':
      h.push('<div id="svcs">' + svcHTML() + '</div><div class="row"><button class="btn sm" data-a="addsvc">' + ic('plus') + '서비스 추가</button><button class="btn sm" data-a="fromlib">' + ic('star') + '품목에서 가져오기</button></div>');
      break;
    case 'gallery':
      h.push('<div class="photos" id="cgal">' + k.gallery.map(function(id, j){ return '<div class="ph"><img data-cg="' + esc(id) + '" alt=""><button class="x" data-gx="' + j + '" aria-label="삭제">' + ic('x') + '</button></div>'; }).join('') + (k.gallery.length < 9 ? '<label class="phadd">' + ic('camera') + '<span>사진 추가</span><input type="file" accept="image/*" multiple data-gadd hidden></label>' : '') + '</div>');
      break;
    case 'info':
      h.push(edT('card.hours', '영업시간', '예: 평일 08:00 - 19:00, 토요일 09:00 - 15:00, 일요일 휴무'));
      h.push('<div class="row">' + edF('card.area', '서비스 지역', '', '예: 인천, 부천, 시흥') + edF('company.phone', '대표 전화', ' inputmode="tel"', '예: 032-000-0000') + '</div>');
      h.push(edT('company.address', '사업장 주소', '예: 인천 연수구 송도과학로 00'));
      h.push('<div class="row">' + edF('company.email', '이메일', ' inputmode="email"') + edF('company.fax', '팩스', ' inputmode="tel"') + '</div>');
      h.push('<div class="row">' + edF('card.web', '홈페이지', ' inputmode="url"', 'https://') + edF('card.insta', '인스타그램', ' inputmode="url"', 'https://instagram.com/...') + '</div>');
      h.push('<p class="hint" style="margin:0">비워 둔 칸은 손님 화면에 나오지 않습니다.</p>');
      break;
    case 'account': h.push(edT('company.account', '입금 계좌', '예: 농협 351-0000-0000-00 예금주 정우진')); break;
    case 'biz': h.push('<p class="hint" style="margin:0">설정의 회사 정보(상호, 대표, 사업자등록번호, 업태, 종목)를 보여 줍니다. <a href="#/settings/company">회사 정보 고치기</a></p>'); break;
    case 'notice':
      var nits = itemsOf(b);
      nits.forEach(function(x, j){
        h.push('<div class="ce-it"><div class="ce-ith"><b>공지 ' + (j + 1) + '</b>' + (nits.length > 1 ? '<button class="ib" data-itx="' + i + '.' + j + '" aria-label="공지 ' + (j + 1) + ' 지우기">' + ic('x') + '</button>' : '') + '</div>');
        h.push('<div class="ce-wimg">' + imgCtl('it.' + i + '.' + j, x.img) + '<div>');
        h.push('<label class="fld"><span>공지 내용</span><textarea class="in" rows="2" data-it="' + i + '.' + j + '.body" placeholder="예: 12월 24일부터 26일까지 휴무입니다. 문자로 남겨 주세요.">' + esc(x.body || '') + '</textarea></label>');
        h.push('<div class="row"><label class="fld"><span>보이기 시작</span><input class="in" type="date" data-it="' + i + '.' + j + '.from" value="' + esc(x.from || '') + '"></label><label class="fld"><span>내리는 날</span><input class="in" type="date" data-it="' + i + '.' + j + '.to" value="' + esc(x.to || '') + '"></label></div></div></div></div>');
      });
      h.push('<p class="hint" style="margin:0 0 8px">날짜를 비우면 항상 보입니다.</p><button class="btn sm" data-itadd="' + i + '">' + ic('plus') + '공지 추가</button>');
      break;
    case 'text':
      var tits = itemsOf(b);
      tits.forEach(function(x, j){
        h.push('<div class="ce-it"><div class="ce-ith"><b>글 ' + (j + 1) + '</b>' + (tits.length > 1 ? '<button class="ib" data-itx="' + i + '.' + j + '" aria-label="글 ' + (j + 1) + ' 지우기">' + ic('x') + '</button>' : '') + '</div>');
        h.push('<div class="ce-wimg">' + imgCtl('it.' + i + '.' + j, x.img) + '<div>');
        h.push('<label class="fld"><span>제목</span><input class="in" data-it="' + i + '.' + j + '.title" value="' + esc(x.title || '') + '" placeholder="' + (j ? '예: 작업 방식' : '예: 시공 보증') + '"></label><label class="fld"><span>내용</span><textarea class="in" rows="3" data-it="' + i + '.' + j + '.body" placeholder="' + (j ? '예: 견적 전 현장을 직접 보고, 자재를 같이 고릅니다.' : '예: 도배는 1년, 욕실 방수는 2년 무상 보수합니다.') + '">' + esc(x.body || '') + '</textarea></label></div></div></div>');
      });
      h.push('<p class="hint" style="margin:0 0 8px">글마다 제목이 손님 화면의 소제목이 됩니다.</p><button class="btn sm" data-itadd="' + i + '">' + ic('plus') + '글 추가</button>');
      break;
    case 'links':
      h.push('<label class="fld"><span>제목 (선택)</span><input class="in" data-bf="' + i + '.title" value="' + esc(b.title || '') + '" placeholder="예: 더 보기"></label>');
      (b.items || []).forEach(function(x, j){ h.push('<div class="ce-wimg ce-lkw">' + imgCtl('it.' + i + '.' + j, x.img) + '<div class="ce-lk"><span class="ce-lkic" data-lkic="' + i + '.' + j + '" title="주소로 고른 아이콘">' + ic(linkIcon(safeUrl(x.url))) + '</span><input class="in" data-li="' + i + '.' + j + '.label" value="' + esc(x.label || '') + '" placeholder="버튼 글자"><input class="in" data-li="' + i + '.' + j + '.url" value="' + esc(x.url || '') + '" inputmode="url" placeholder="https://"><button class="ib" data-lx="' + i + '.' + j + '" aria-label="링크 삭제">' + ic('x') + '</button></div></div>'); });
      h.push('<p class="hint" style="margin:0 0 8px">주소를 보고 아이콘을 자동으로 고릅니다. 사진을 넣으면 사진 위에 흰 글자로 보입니다.</p>');
      h.push('<div class="row" style="align-items:center"><button class="btn sm" data-ladd="' + i + '">' + ic('plus') + '링크 추가</button><label class="tgl" style="border:0;padding:0;justify-content:flex-end"><span class="m" style="flex:none;font-size:13.5px">첫 링크 강조</span><span class="sw"><input type="checkbox" data-bmain="' + i + '"' + (b.main ? ' checked' : '') + '><i></i></span></label></div>');
      break;
    case 'video':
      h.push('<label class="fld"><span>유튜브 주소</span><input class="in" data-bf="' + i + '.url" value="' + esc(b.url || '') + '" inputmode="url" placeholder="https://youtu.be/..."></label><label class="fld"><span>제목 (선택)</span><input class="in" data-bf="' + i + '.title" value="' + esc(b.title || '') + '" placeholder="예: 욕실 리모델링 과정"></label>');
      if (b.url && !ytId(b.url)) h.push('<p class="hint" style="color:var(--bad);margin:-4px 0 0">유튜브 영상 주소를 확인해 주세요.</p>');
      break;
    case 'map':
      h.push('<label class="fld"><span>제목</span><input class="in" data-bf="' + i + '.title" value="' + esc(b.title || '') + '" placeholder="찾아오는 길"></label><p class="hint" style="margin:0">프로필의 사업장 주소로 지도를 그립니다.</p>');
      break;
    case 'space':
      h.push('<div class="seg">' + [['s', '좁게'], ['m', '보통'], ['l', '넓게']].map(function(x){ return '<button data-bsz="' + i + '.' + x[0] + '" class="' + ((b.size || 'm') === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>');
      break;
  }
  return h.join('') + del;
}
/* 항목 사진 칸: key = svc.i (서비스) / it.i.j (블록 i의 항목 j) */
function imgCtl(key, id){
  return '<div class="ce-img">' + (id ? '<img data-cg="' + esc(id) + '" alt=""><button class="x" data-imgx="' + key + '" aria-label="사진 빼기">' + ic('x') + '</button>' : '<label>' + ic('camera') + '<span>사진</span><input type="file" accept="image/*" data-imgadd="' + key + '" hidden></label>') + '</div>';
}
function imgTarget(key){ var q = key.split('.'), k = S().cfg.card; return q[0] === 'svc' ? k.services[+q[1]] : itemsOf(k.secs[+q[1]])[+q[2]]; }
/* 서버에 올릴 사진 목록: 작업 사진 + 서비스, 소개 글, 공지 사진 */
function photoIds(){
  var k = S().cfg.card, ids = k.gallery.slice();
  (k.services || []).forEach(function(x){ if (x && x.img) ids.push(x.img); });
  (k.secs || []).forEach(function(b){ if (b && (b.k === 'text' || b.k === 'notice' || b.k === 'links') && b.items) b.items.forEach(function(x){ if (x && x.img) ids.push(x.img); }); });
  return ids;
}
function svcHTML(){
  var list = S().cfg.card.services;
  if (!list.length) return '<p class="hint" style="margin:0 0 12px">대표 서비스와 가격을 넣으면 손님이 문의 전에 미리 봅니다.</p>';
  return list.map(function(s, i){ return '<div class="it ce-wimg">' + imgCtl('svc.' + i, s.img) + '<div><div class="hd"><input class="nm" data-sv="' + i + '.name" value="' + esc(s.name) + '" placeholder="서비스 이름"><button class="ib" data-sx="' + i + '" aria-label="삭제" style="width:32px;height:32px">' + ic('x') + '</button></div><div class="row" style="margin-top:8px"><input class="in" data-sv="' + i + '.price" value="' + esc(s.price) + '" placeholder="가격 (예: 평당 45,000원부터)"><input class="in" data-sv="' + i + '.desc" value="' + esc(s.desc) + '" placeholder="설명"></div></div></div>'; }).join('');
}
function pickSheet(){
  var have = {}; S().cfg.card.secs.forEach(function(b){ have[b.k] = 1; });
  ui.sheet('<h3>블록 추가</h3>' + PICK.map(function(g){ return '<div class="pk-g"><small>' + g[0] + '</small><div class="pk">' + g[1].map(function(x){ var dis = BUILTIN.indexOf(x[0]) >= 0 && have[x[0]]; return '<button data-add="' + x[0] + '"' + (dis ? ' disabled' : '') + '><span class="ce-bi">' + ic(SEC_ICON[x[0]]) + '</span><span><b>' + x[1] + '</b><small>' + (dis ? '이미 있음. 목록에서 켜고 끄세요' : x[2]) + '</small></span></button>'; }).join('') + '</div></div>'; }).join(''), function(el, close){
    el.onclick = function(e){
      var b = e.target.closest('[data-add]'); if (!b || b.disabled) return;
      var kk = b.dataset.add, k = S().cfg.card, nb = { k: kk, on: true, id: kk + u.uid(5) };
      if (kk === 'links') nb.items = [{ label: '', url: '' }];
      if (kk === 'space') nb.size = 'm';
      if (BUILTIN.indexOf(kk) >= 0) delete nb.id;
      k.secs.push(nb); ED.open[nb.id || nb.k] = true; BQ.saveCfg(); close(); cardEditor();
      setTimeout(function(){ var last = document.querySelector('#blist .ce-blk:last-child'); if (last){ last.scrollIntoView({ block: 'center', behavior: 'smooth' }); var inp = last.querySelector('.ce-bb input,.ce-bb textarea'); if (inp) inp.focus({ preventScroll: true }); } }, 60);
    };
  });
}
/* 손잡이로 끌어 순서 바꾸기 (마우스, 터치 모두) */
function dragStart(e){
  var g = e.target.closest('[data-drag]'); if (!g) return;
  e.preventDefault();
  var list = document.getElementById('blist'), row = g.closest('.ce-blk'); if (!list || !row) return;
  var startY = e.clientY, moved = false;
  row.classList.add('drag'); document.body.style.userSelect = 'none';
  function mv(ev){
    var dy = ev.clientY - startY; if (Math.abs(dy) > 3) moved = true;
    row.style.transform = 'translateY(' + dy + 'px)';
    var sib = Array.prototype.slice.call(list.children).filter(function(x){ return x !== row; });
    for (var j = 0; j < sib.length; j++){
      var rc = sib[j].getBoundingClientRect();
      if (ev.clientY < rc.top + rc.height / 2){ if (sib[j] !== row.nextSibling){ var before = row.getBoundingClientRect().top; list.insertBefore(row, sib[j]); startY += row.getBoundingClientRect().top - before; row.style.transform = 'translateY(' + (ev.clientY - startY) + 'px)'; } return; }
    }
    if (list.lastElementChild !== row){ var b0 = row.getBoundingClientRect().top; list.appendChild(row); startY += row.getBoundingClientRect().top - b0; row.style.transform = 'translateY(' + (ev.clientY - startY) + 'px)'; }
  }
  function up(){
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    document.body.style.userSelect = ''; row.classList.remove('drag'); row.style.transform = '';
    if (!moved) return;
    var k = S().cfg.card, old = k.secs.slice();
    k.secs = Array.prototype.map.call(list.children, function(x){ return old[+x.dataset.bi]; });
    BQ.saveCfg(); cardEditor();
  }
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
/* ---------- 디자인 ---------- */
function opt(name, key, list, cur){
  return '<div class="dz"><div class="dz-h">' + name + '</div><div class="dz-o dz-' + key + '">' + list.map(function(x){ return '<button data-dz="' + key + '.' + x[0] + '" class="' + (cur === x[0] ? 'on' : '') + '" aria-pressed="' + (cur === x[0]) + '">' + (x[2] || '') + '<span>' + x[1] + '</span></button>'; }).join('') + '</div></div>';
}
function designPane(c, k){
  var d = dz(k), h = [], col = c.color || '#24425f';
  /* 추천 조합 */
  h.push('<div class="dz"><div class="dz-h">추천 조합<span class="sp"></span>' + (ED.undo ? '<button class="btn ghost sm" data-a="undo">' + ic('undo') + '되돌리기</button>' : '') + '</div><div class="pre">' + PRESETS.map(function(p){
    var b = BG[p.d.bg], on = col.toLowerCase() === p.color && d.bg === p.d.bg && d.tex === p.d.tex && d.btn === p.d.btn && d.font === p.d.font && d.head === p.d.head && d.svc === p.d.svc;
    var br = { square: '3px', soft: '6px', pill: '20px' }[p.d.btn];
    var btn = p.d.fill === 'line' ? 'background:transparent;border:1.5px solid ' + p.color : (p.d.fill === 'tint' ? 'background:' + tint(p.color, .16) : 'background:' + p.color);
    var sh = p.d.shadow === 'hard' ? ';box-shadow:2px 2px 0 ' + b.ink + ';border:1.5px solid ' + b.ink : '';
    loadFont(p.d.font);
    var tx = texCSS(p.d.tex, b.ink);
    return '<button class="pre-c' + (on ? ' on' : '') + '" data-pre="' + p.id + '" aria-pressed="' + on + '"><span class="pre-v" style="background-color:' + b.page + (tx ? ';background-image:' + esc(tx) + ';background-size:' + TEX[p.d.tex].w + 'px ' + TEX[p.d.tex].h + 'px' : '') + ';font-family:' + FONTS[p.d.font].fam + '">' +
      (p.d.head === 'center' ? '' : '<i class="pv-band" style="background:' + p.color + (p.d.head === 'cover' ? ';height:34px' : '') + '"></i>') +
      '<i class="pv-ph" style="background:' + b.raised + ';' + (p.d.head === 'band' ? '' : 'border-radius:50%;') + (p.d.head === 'center' ? 'margin:12px auto 0' : '') + '"></i>' +
      '<b style="color:' + b.ink + (p.d.head === 'center' ? ';text-align:center' : '') + '">바로 견적</b>' +
      '<i class="pv-btn" style="' + btn + ';border-radius:' + br + sh + '"></i><i class="pv-btn" style="background:' + b.card + ';border:1px solid ' + b.line + ';border-radius:' + br + sh + '"></i></span>' +
      '<span class="pre-n">' + p.name + '<small>' + p.note + '</small></span></button>';
  }).join('') + '</div></div>');
  /* 배경 */
  h.push('<div class="dz"><div class="dz-h">배경</div><div class="dz-o dz-bg">' + Object.keys(BG).map(function(x){ return '<button data-dz="bg.' + x + '" class="' + (d.bg === x ? 'on' : '') + '" aria-pressed="' + (d.bg === x) + '"><i class="sw2" style="background:' + BG[x].page + ';box-shadow:inset 0 0 0 1px ' + BG[x].line + '"><i style="background:' + BG[x].card + '"></i></i><span>' + BG[x].name + '</span></button>'; }).join('') +
    '<label class="dz-cust' + (d.bg === 'custom' ? ' on' : '') + '"><input type="color" data-bgc value="' + esc(/^#[0-9a-f]{6}$/i.test(d.bgc) ? d.bgc : '#f1ece3') + '"><span>직접 고르기</span></label></div></div>');
  /* 배경 무늬 (고정) */
  var bk = d.bg === 'custom' ? null : BG[d.bg], ink0 = bk ? bk.ink : '#1f1b16', pg0 = bk ? bk.page : (d.bgc || '#f1ece3');
  h.push('<div class="dz"><div class="dz-h">배경 무늬<small>바탕에 고정되고 카드가 위로 지나갑니다</small></div><div class="dz-o dz-tex">' + Object.keys(TEX).filter(function(x){ return x !== 'photo'; }).map(function(x){ var tx = texCSS(x, ink0); return '<button data-dz="tex.' + x + '" class="' + (d.tex === x ? 'on' : '') + '" aria-pressed="' + (d.tex === x) + '"><i class="sw2" style="background-color:' + pg0 + (tx ? ';background-image:' + esc(tx) : '') + ';box-shadow:inset 0 0 0 1px rgba(31,27,22,.12)"></i><span>' + TEX[x].name + '</span></button>'; }).join('') +
    '<label class="dz-cust' + (d.tex === 'photo' ? ' on' : '') + '">' + (k.bgphoto ? '<i class="sw2" style="background:url(' + esc(k.bgphoto) + ') center/cover"></i>' : ic('image')) + '<input type="file" accept="image/*" data-bgphoto hidden><span>' + (k.bgphoto ? '사진 바꾸기' : '내 사진') + '</span></label></div>' +
    (d.tex === 'photo' && k.bgphoto ? '<div class="row" style="margin-top:8px;align-items:center"><p class="hint" style="margin:0;flex:1">글자가 잘 보이도록 사진 위를 바탕색으로 덮어 흐리게 보여 줍니다.</p><button class="btn sm" data-a="nobgphoto">' + ic('trash') + '사진 빼기</button></div>' : '') + '</div>');
  /* 대표색 */
  h.push('<div class="dz"><div class="dz-h">대표색<small>주 버튼, 머리 띠, 공지에 쓰입니다</small></div><div class="dz-o dz-col">' + ['#24425f', '#2f2a24', '#1f5a5a', '#3f5a3c', '#8a3b12', '#9a6a1f', '#d9a441', '#6b3e5e'].map(function(x){ return '<button data-col="' + x + '" class="' + (col.toLowerCase() === x ? 'on' : '') + '" aria-label="' + x + '"><i style="background:' + x + '"></i></button>'; }).join('') +
    '<label class="dz-cust"><input type="color" data-colc value="' + esc(col) + '"><span>직접</span></label></div>' + contrastNote(col, d) + '</div>');
  h.push(opt('버튼 모양', 'btn', [['square', '각지게', '<i class="bs" style="border-radius:3px"></i>'], ['soft', '둥글게', '<i class="bs" style="border-radius:8px"></i>'], ['pill', '알약', '<i class="bs" style="border-radius:20px"></i>']], d.btn));
  h.push(opt('주 버튼 채움', 'fill', [['solid', '채움', '<i class="bs" style="background:var(--c)"></i>'], ['tint', '연하게', '<i class="bs" style="background:var(--c2)"></i>'], ['line', '테두리', '<i class="bs" style="background:transparent;border:1.5px solid var(--c)"></i>']], d.fill));
  h.push(opt('버튼 그림자', 'shadow', [['none', '없음', '<i class="bs" style="background:#fff;border:1px solid var(--line)"></i>'], ['soft', '부드럽게', '<i class="bs" style="background:#fff;box-shadow:0 3px 8px rgba(0,0,0,.14)"></i>'], ['hard', '선명하게', '<i class="bs" style="background:#fff;border:1.5px solid var(--ink);box-shadow:3px 3px 0 var(--ink)"></i>']], d.shadow));
  h.push(opt('머리 모양', 'head', [['band', '색 띠', '<i class="hs"><i style="height:10px;background:var(--c)"></i><i class="o" style="border-radius:3px;margin:-6px 0 0 6px"></i></i>'], ['cover', '큰 사진', '<i class="hs"><i style="height:18px;background:#b9ad9a"></i><i class="o" style="border-radius:50%;margin:-6px 0 0 6px"></i></i>'], ['center', '가운데', '<i class="hs"><i class="o" style="border-radius:50%;margin:6px auto 0"></i></i>']], d.head));
  if (d.head === 'cover' && !k.cover) h.push('<div class="dz"><div class="dz-h">머리 사진<small>가로로 긴 현장 사진이 잘 어울립니다</small></div><div class="ce-ph"><label class="ce-phb" style="width:140px;height:64px;border-radius:10px">' + (k.cover ? '<img src="' + k.cover + '" alt="">' : ic('camera')) + '<input type="file" accept="image/*" data-cover hidden></label>' + (k.cover ? '<button class="btn sm" data-a="nocover">' + ic('trash') + '빼기</button>' : '<p class="hint" style="margin:0">사진이 없으면 대표색 띠로 보입니다.</p>') + '</div></div>');
  h.push(opt('카드 모양', 'card', [['flat', '면으로', '<i class="hs" style="background:#efebe3;padding:5px"><i style="height:20px;background:#fff;border-radius:5px"></i></i>'], ['line', '테두리', '<i class="hs" style="padding:5px"><i style="height:20px;border:1px solid #b9b0a1;border-radius:5px"></i></i>']], d.card || 'flat'));
  h.push(opt('사진 배치', 'media', [['left', '왼쪽 사진', '<i class="hs mx"><i class="o"></i><i class="l"></i></i>'], ['right', '오른쪽 사진', '<i class="hs mx r"><i class="o"></i><i class="l"></i></i>'], ['top', '위에 크게', '<i class="hs"><i style="height:16px;background:#b9ad9a"></i><i class="l"></i></i>']], d.media || 'left'));
  h.push(opt('서비스 보기', 'svc', [['list', '목록', '<i class="hs"><i class="l"></i><i class="l"></i><i class="l"></i></i>'], ['grid', '2열 카드', '<i class="hs g"><i></i><i></i><i></i><i></i></i>']], d.svc));
  /* 글꼴 */
  h.push('<div class="dz"><div class="dz-h">글꼴<small>모두 상업용으로 무료인 글꼴입니다</small></div><div class="dz-f">' + Object.keys(FONTS).map(function(x){ loadFont(x); return '<button data-dz="font.' + x + '" class="' + (d.font === x ? 'on' : '') + '" aria-pressed="' + (d.font === x) + '"><b style="font-family:' + FONTS[x].fam + '">안녕하세요</b><small>' + FONTS[x].name + ', ' + FONTS[x].kind + '</small></button>'; }).join('') + '</div></div>');
  /* 글자색 */
  h.push('<div class="dz"><div class="dz-h">글자색</div><div class="dz-o"><button data-dz="text.auto" class="' + (d.text === 'auto' ? 'on' : '') + '"><span>배경에 맞춰 자동</span></button><label class="dz-cust' + (d.text === 'custom' ? ' on' : '') + '"><input type="color" data-tc value="' + esc(/^#[0-9a-f]{6}$/i.test(d.tc) ? d.tc : '#1f1b16') + '"><span>직접 고르기</span></label></div></div>');
  return h.join('');
}
function contrastNote(col, d){
  var b = d.bg === 'custom' ? null : BG[d.bg];
  if (!b) return '';
  var a = lum(col), p = lum(b.page), r = (Math.max(a, p) + .05) / (Math.min(a, p) + .05);
  return r < 3 ? '<p class="hint" style="color:var(--warn);margin:8px 0 0">대표색이 배경과 비슷해 잘 안 보일 수 있습니다. 더 진하거나 밝은 색을 골라 보세요.</p>' : '';
}
function setDesign(fn){ var k = S().cfg.card; k.design = k.design || {}; fn(k.design); BQ.saveCfg(); }
/* ---------- 미리보기 ---------- */
var prevT = 0;
function drawPrev(){
  var box = document.getElementById('cprev'); if (!box) return;
  var D = mine(); box.innerHTML = cardHTML(D, { role: 'visitor', foot: false, noH1: true, edit: true });
  box.setAttribute('style', look(D.c, D.k).bg);
  box.querySelectorAll('img[data-gid]').forEach(function(img){ BQ.IDB.get('cg_' + img.dataset.gid).then(function(d){ if (d) img.src = d; }); });
  if (ED.fb != null) goPrev(ED.fb, true);
}
/* 편집 중인 블록으로 미리보기 이동: quiet면 화면 밖에 있을 때만 바로 맞춤 */
function goPrev(bi, quiet, sc){
  var box = sc ? sc.querySelector('.ce-sheetprev') : document.getElementById('cprev');
  sc = sc || (box && box.closest('.ce-prev'));
  if (!box || !sc || !sc.offsetParent) return;
  var el = bi === 'p' ? box.querySelector('.vc-hero') : box.querySelector('[data-sb="' + bi + '"]'); if (!el) return;
  var sr = sc.getBoundingClientRect(), er = el.getBoundingClientRect(), vt = er.top - sr.top;
  if (quiet && vt >= 0 && er.bottom - sr.top <= sc.clientHeight) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  sc.scrollTo({ top: Math.max(0, sc.scrollTop + vt - 16), behavior: quiet || reduce ? 'auto' : 'smooth' });
  if (!quiet){ el.classList.remove('vc-flash'); void el.offsetWidth; el.classList.add('vc-flash'); setTimeout(function(){ el.classList.remove('vc-flash'); }, 1400); }
}
function edFocus(e){
  var t = e.target; if (!t.matches || !t.matches('input,textarea,select')) return;
  var blk = t.closest('#blist .ce-blk'), bi = blk ? +blk.dataset.bi : (t.closest('.ce-form .ce-blk') ? 'p' : null);
  if (bi == null || bi === ED.fb) return; ED.fb = bi; goPrev(bi);
}
function loadGal(){ document.querySelectorAll('img[data-cg]').forEach(function(img){ BQ.IDB.get('cg_' + img.dataset.cg).then(function(d){ if (d) img.src = d; }); }); }
function saveSoon(){ clearTimeout(prevT); prevT = setTimeout(function(){ BQ.saveCfg(); drawPrev(); refreshSummaries(); svState(); }, 250); }
/* 저장 상태: 마지막으로 저장(손님 화면 반영)한 내용과 지금 편집 내용 비교 */
function snap(){ try { var t = JSON.stringify(pubData()), h1 = 5381, h2 = 52711; for (var i = 0; i < t.length; i++){ var ch = t.charCodeAt(i); h1 = (h1 * 33) ^ ch; h2 = (h2 * 33) ^ ch; } return t.length + '.' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36); } catch (x){ return ''; } }
function saveState(){ var last = BQ.LS.get('cardsaved', ''); if (!last) return S().cfg.card.cid || BQ.DEMO ? '저장 버튼을 누르면 손님 화면에 반영됩니다' : '아직 저장하지 않은 명함'; return last === snap() ? '저장됨. 손님 화면과 같습니다' : '저장하지 않은 변경이 있습니다'; }
function svState(){ var el = document.querySelector('[data-svst]'); if (el){ el.textContent = saveState(); el.classList.toggle('dirty', /않은 변경/.test(el.textContent)); } }
function saveCard(then){
  publishThen(function(){ BQ.LS.set('cardsaved', snap()); svState(); if (then) then(); else BQ.toast('저장했습니다. 손님 화면에 반영되었습니다'); });
}
function refreshSummaries(){ var k = S().cfg.card; document.querySelectorAll('#blist .ce-blk').forEach(function(el){ var b = k.secs[+el.dataset.bi], s = el.querySelector('.ce-bn small'); if (b && s) s.textContent = blockSummary(b); }); }
function previewSheet(){
  var D = mine(), L = look(D.c, D.k);
  ui.sheet('<div class="ce-sheetprev" style="' + esc(L.bg) + '">' + cardHTML(D, { role: 'visitor', foot: false, noH1: true, edit: true }) + '</div>', function(el){
    el.querySelectorAll('img[data-gid]').forEach(function(img){ BQ.IDB.get('cg_' + img.dataset.gid).then(function(d){ if (d) img.src = d; }); });
    if (ED.fb != null && ED.fb !== 'p') setTimeout(function(){ var sc = el.closest('.sheet') || el; goPrev(ED.fb, false, sc); }, 260);
    el.addEventListener('click', function(e){ if (e.target.closest('a,[data-req],[data-ca]')){ e.preventDefault(); BQ.toast('미리보기에서는 버튼이 동작하지 않습니다'); } }, true);
  });
}
function edInput(e){
  var t = e.target, d = t.dataset, cfg = S().cfg, k = cfg.card;
  if (d.p){ u.setPath(cfg, d.p, t.value); document.querySelectorAll('[data-p="' + d.p + '"]').forEach(function(x){ if (x !== t) x.value = t.value; }); saveSoon(); }
  else if (d.sv){ var p = d.sv.split('.'); k.services[+p[0]][p[1]] = t.value; saveSoon(); }
  else if (d.kinds != null){ k.kinds = t.value.split(',').map(function(x){ return x.trim(); }).filter(Boolean).slice(0, 4); saveSoon(); }
  else if (d.bf){ var q = d.bf.split('.'); k.secs[+q[0]][q[1]] = t.value; saveSoon(); }
  else if (d.it){ var it = d.it.split('.'); itemsOf(k.secs[+it[0]])[+it[1]][it[2]] = t.value; saveSoon(); }
  else if (d.li){ var w = d.li.split('.'); k.secs[+w[0]].items[+w[1]][w[2]] = t.value; if (w[2] === 'url'){ var li = document.querySelector('[data-lkic="' + w[0] + '.' + w[1] + '"]'); if (li) li.innerHTML = ic(linkIcon(safeUrl(t.value))); } saveSoon(); }
  else if (d.bgc != null){ setDesign(function(z){ z.bg = 'custom'; z.bgc = t.value; }); drawPrev(); }
  else if (d.tc != null){ setDesign(function(z){ z.text = 'custom'; z.tc = t.value; }); drawPrev(); }
  else if (d.colc != null){ cfg.company.color = t.value; BQ.saveCfg(); ui.setColor(t.value); drawPrev(); }
}
function edChange(e){
  var t = e.target, d = t.dataset, k = S().cfg.card;
  if (d.photo != null && t.files[0]){ BQ.shrinkImage(t.files[0], 420, 0.86).then(function(data){ k.photo = data; BQ.saveCfg(); cardEditor(); }); }
  if (d.imgadd && t.files[0]){
    var key = d.imgadd; BQ.toast('사진을 줄이는 중');
    BQ.shrinkImage(t.files[0], 900, 0.72).then(function(data){ var id = 'g' + u.uid(9); return BQ.IDB.put('cg_' + id, data).then(function(){ var o = imgTarget(key); if (!o) return; if (o.img) BQ.IDB.del('cg_' + o.img); o.img = id; BQ.saveCfg(); cardEditor(); }); });
  }
  if (d.bgphoto != null && t.files[0]){ BQ.shrinkImage(t.files[0], 1400, 0.7).then(function(data){ k.bgphoto = data; setDesign(function(z){ z.tex = 'photo'; }); cardEditor(); }); }
  if (d.cover != null && t.files[0]){ BQ.shrinkImage(t.files[0], 1200, 0.74).then(function(data){ k.cover = data; BQ.saveCfg(); cardEditor(); }); }
  if (d.gadd != null){
    var fs = Array.prototype.slice.call(t.files || [], 0, 9 - k.gallery.length); BQ.toast('사진을 줄이는 중');
    var chain = Promise.resolve();
    fs.forEach(function(f){ chain = chain.then(function(){ return BQ.shrinkImage(f, 1000, 0.7).then(function(data){ var id = 'g' + u.uid(9); return BQ.IDB.put('cg_' + id, data).then(function(){ k.gallery.push(id); }); }); }); });
    chain.then(function(){ BQ.saveCfg(); cardEditor(); });
  }
  if (d.son != null){
    var sb = k.secs[+d.son]; sb.on = t.checked; BQ.saveCfg(); t.closest('.ce-blk').classList.toggle('off', !t.checked); drawPrev(); svState();
    if (t.checked){ ED.fb = +d.son; goPrev(+d.son); }
    BQ.toast((SEC_NAME[sb.k] || '블록') + (t.checked ? ' 블록을 손님 화면에 보입니다' : ' 블록을 손님 화면에서 숨겼습니다') + '. 저장해야 손님 화면에 반영됩니다');
  }
  if (d.bmain != null){ k.secs[+d.bmain].main = t.checked; BQ.saveCfg(); drawPrev(); }
  if (d.colc != null || d.bgc != null || d.tc != null) cardEditor();
}
function edClick(e){
  var t = e.target.closest('[data-a],[data-tab],[data-sx],[data-gx],[data-col],[data-open],[data-dz],[data-pre],[data-dup],[data-bdel],[data-ladd],[data-lx],[data-bsz],[data-mv],[data-itadd],[data-itx],[data-imgx]'); if (!t || t.disabled) return;
  var d = t.dataset, cfg = S().cfg, k = cfg.card;
  if (d.tab){ ED.tab = d.tab; cardEditor(); window.scrollTo(0, 0); return; }
  if (d.open){ var key = d.open; if (key === 'profile') ED.open.profile = ED.open.profile === false; else ED.open[key] = !ED.open[key]; var ob = t.closest('.ce-blk'); ED.fb = ob && ob.dataset.bi != null ? +ob.dataset.bi : 'p'; cardEditor(); goPrev(ED.fb); return; }
  if (d.sx != null){ k.services.splice(+d.sx, 1); BQ.saveCfg(); document.getElementById('svcs').innerHTML = svcHTML(); drawPrev(); return; }
  if (d.gx != null){ var id = k.gallery.splice(+d.gx, 1)[0]; BQ.IDB.del('cg_' + id); BQ.saveCfg(); cardEditor(); return; }
  if (d.col){ cfg.company.color = d.col; BQ.saveCfg(); ui.setColor(d.col); cardEditor(); return; }
  if (d.dz){ var p = d.dz.split('.'); setDesign(function(z){ z[p[0]] = p[1]; }); cardEditor(); return; }
  if (d.pre){
    var pr = PRESETS.filter(function(x){ return x.id === d.pre; })[0]; if (!pr) return;
    ED.undo = { design: u.clone(k.design || {}), color: cfg.company.color };
    k.design = BQ.merge(u.clone(k.design || {}), u.clone(pr.d)); k.design.text = 'auto'; cfg.company.color = pr.color;
    BQ.saveCfg(); ui.setColor(pr.color); cardEditor(); BQ.toast(pr.name + ' 조합을 적용했습니다'); return;
  }
  if (d.dup != null){ var src = k.secs[+d.dup], cp = u.clone(src); cp.id = src.k + u.uid(5); k.secs.splice(+d.dup + 1, 0, cp); ED.open[cp.id] = true; BQ.saveCfg(); cardEditor(); return; }
  if (d.bdel != null){ ui.confirm('이 블록을 지울까요?', '지우기').then(function(ok){ if (!ok) return; k.secs.splice(+d.bdel, 1); BQ.saveCfg(); cardEditor(); }); return; }
  if (d.ladd != null){ var lb = k.secs[+d.ladd]; lb.items = (lb.items || []).concat([{ label: '', url: '' }]); BQ.saveCfg(); cardEditor(); return; }
  if (d.lx){ var a = d.lx.split('.'); k.secs[+a[0]].items.splice(+a[1], 1); BQ.saveCfg(); cardEditor(); return; }
  if (d.bsz){ var z = d.bsz.split('.'); k.secs[+z[0]].size = z[1]; BQ.saveCfg(); cardEditor(); return; }
  if (d.mv){
    var mv = d.mv.split('.'), from = +mv[0], to = from + (+mv[1]); if (to < 0 || to >= k.secs.length) return;
    k.secs.splice(to, 0, k.secs.splice(from, 1)[0]); BQ.saveCfg(); cardEditor();
    var row = document.querySelector('#blist .ce-blk[data-bi="' + to + '"]'), btn = row && row.querySelector('[data-mv="' + to + '.' + mv[1] + '"]');
    if (row) row.scrollIntoView({ block: 'nearest' }); if (btn && !btn.disabled) btn.focus({ preventScroll: true }); return;
  }
  if (d.itadd != null){ var ib = k.secs[+d.itadd], its = itemsOf(ib); its.push(ib.k === 'notice' ? { body: '', from: '', to: '' } : { title: '', body: '' }); BQ.saveCfg(); cardEditor(); var all = document.querySelectorAll('[data-it^="' + d.itadd + '.' + (its.length - 1) + '."]'); if (all[0]){ all[0].scrollIntoView({ block: 'center' }); all[0].focus({ preventScroll: true }); } return; }
  if (d.imgx){ var io = imgTarget(d.imgx); if (io && io.img){ BQ.IDB.del('cg_' + io.img); delete io.img; BQ.saveCfg(); cardEditor(); } return; }
  if (d.itx){ var ix = d.itx.split('.'); itemsOf(k.secs[+ix[0]]).splice(+ix[1], 1); BQ.saveCfg(); cardEditor(); return; }
  switch (d.a){
    case 'nophoto': k.photo = ''; BQ.saveCfg(); cardEditor(); break;
    case 'nocover': k.cover = ''; BQ.saveCfg(); cardEditor(); break;
    case 'nobgphoto': k.bgphoto = ''; setDesign(function(z){ if (z.tex === 'photo') z.tex = 'none'; }); cardEditor(); break;
    case 'pick': pickSheet(); break;
    case 'undo': if (ED.undo){ k.design = ED.undo.design; cfg.company.color = ED.undo.color; ED.undo = null; BQ.saveCfg(); ui.setColor(cfg.company.color); cardEditor(); BQ.toast('이전 디자인으로 되돌렸습니다'); } break;
    case 'addsvc': k.services.push({ name: '', price: '', desc: '' }); BQ.saveCfg(); document.getElementById('svcs').innerHTML = svcHTML(); var ins = document.querySelectorAll('#svcs .nm'); if (ins.length) ins[ins.length - 1].focus(); break;
    case 'fromlib':
      var favs = S().lib.items.filter(function(x){ return x.fav; }); if (!favs.length) favs = S().lib.items.slice(0, 6);
      favs.forEach(function(x){ if (!k.services.some(function(s){ return s.name === x.name; })) k.services.push({ name: x.name, price: (x.unit && x.unit !== '식' ? x.unit + '당 ' : '') + won(x.price) + '원부터', desc: x.spec || '' }); });
      BQ.saveCfg(); document.getElementById('svcs').innerHTML = svcHTML(); drawPrev(); BQ.toast('즐겨찾기 품목을 가져왔습니다. 가격 문구를 다듬어 주세요.'); break;
    case 'vtoggle': previewSheet(); break;
    case 'save': saveCard(BQ.DEMO ? function(){ BQ.toast('저장했습니다. 손님에게 보이는 모습입니다'); previewSheet(); } : null); break;
    case 'open':
      /* 편집을 마치고 손님이 보는 첫 화면으로 */
      saveCard(function(){
        if (BQ.DEMO){ S().admin = ''; BQ.LS.set('admin', ''); ui.go('#/'); BQ.toast('손님 화면입니다. 위 띠에서 관리자 화면으로 돌아갈 수 있습니다'); }
        else ui.go('#/view');
      });
      break;
    case 'publish': saveCard(function(){ shareMine(); }); break;
  }
}
ui.addCSS([
'.cedit{padding-bottom:120px}',
'.ce-tabs{position:sticky;top:56px;z-index:5;display:flex;gap:4px;padding:4px;margin:12px 0;background:var(--raised);border-radius:10px}',
'.ce-tabs button{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;height:40px;border:0;border-radius:8px;background:transparent;font-weight:500;color:var(--sub);cursor:pointer}',
'.ce-tabs button.on{background:#fff;color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.05)}',
'.ce-tabs svg{width:18px;height:18px}',
'.ce-blk{background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:8px;transition:box-shadow .15s var(--ease)}',
'.ce-blk.off .ce-bn,.ce-blk.off .ce-bi{opacity:.45}',
'.ce-lkw{grid-template-columns:64px minmax(0,1fr);margin-bottom:12px}.ce-lkw .ce-lk{margin:0;grid-template-columns:28px minmax(0,1fr) 36px}.ce-lkw .ce-lk>[data-li$=".url"]{grid-column:1/-1;grid-row:2}.ce-lkic{display:grid;place-items:center;align-self:center;color:var(--sub)}.ce-lkic svg{width:20px;height:20px}',
'.ce-blk.drag{position:relative;z-index:4;box-shadow:0 8px 24px rgba(0,0,0,.12);background:#fff}',
'.ce-bh{display:flex;align-items:center;gap:8px;width:100%;min-height:60px;padding:8px 8px 8px 4px;border:0;background:transparent;text-align:left;cursor:pointer;color:inherit;font:inherit}',
'button.ce-bh{padding-left:16px}',
'.ce-grip{display:grid;place-items:center;width:28px;height:44px;color:var(--mut);cursor:grab;touch-action:none;flex:none;border-radius:6px}.ce-grip:active{cursor:grabbing}.ce-grip svg{width:18px;height:18px;fill:currentColor}',
'.ce-bt{flex:1;display:flex;align-items:center;gap:12px;min-width:0;border:0;background:transparent;padding:4px 0;text-align:left;cursor:pointer;color:inherit;font:inherit}',
'.ce-bi{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--raised);color:var(--ink);flex:none}.ce-bi svg{width:18px;height:18px}',
'.ce-bn{flex:1;min-width:0;font-weight:500;font-size:15px}.ce-bn small{display:block;font-weight:400;font-size:12.5px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.ce-chev{width:36px;height:36px;flex:none}',
'.ce-mv{display:flex;flex:none}.ce-mv .ib{width:30px;height:36px;border-radius:6px;color:var(--sub)}.ce-mv .ib:disabled{opacity:.3;cursor:default}.ce-mv svg{width:16px;height:16px}',
'.ce-wimg{display:grid;grid-template-columns:64px minmax(0,1fr);gap:12px;align-items:start}',
'.ce-img{position:relative;width:64px;height:64px}.ce-img img{width:64px;height:64px;object-fit:cover;border-radius:10px;display:block;background:var(--line2)}',
'.ce-img label{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:64px;height:64px;border:1px dashed rgba(31,27,22,.3);border-radius:10px;color:var(--sub);font-size:11.5px;cursor:pointer}.ce-img label svg{width:18px;height:18px}',
'.ce-img .x{position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:0;background:var(--ink);color:#fff;display:grid;place-items:center;cursor:pointer}.ce-img .x svg{width:12px;height:12px}',
'.ce-it{padding:12px;border:1px solid var(--line2);border-radius:10px;margin-bottom:8px;background:var(--bg)}.ce-ith{display:flex;align-items:center;justify-content:space-between;min-height:32px;margin-bottom:4px}.ce-ith b{font-size:13px;font-weight:600;color:var(--sub)}.ce-ith .ib{width:32px;height:32px}',
'.ce-bb{padding:4px 16px 16px;border-top:1px solid var(--line2);padding-top:16px}',
'.ce-bf{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}',
'.ce-lh{display:flex;align-items:baseline;gap:8px;margin:24px 4px 8px}.ce-lh b{font-size:16px;font-weight:600}.ce-lh small{font-size:12.5px;color:var(--sub)}',
'.ce-add{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:52px;border:1.5px dashed rgba(31,27,22,.22);border-radius:12px;background:transparent;color:var(--ink);font-weight:500;cursor:pointer}.ce-add:hover{background:var(--card)}.ce-add svg{width:18px;height:18px}',
'.ce-lk{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) 36px;gap:8px;margin-bottom:8px}.ce-lk .ib{width:36px;height:44px}',
'.pk-g{margin-bottom:16px}.pk-g>small{display:block;font-size:12.5px;color:var(--sub);margin:0 0 8px}',
'.pk{display:grid;grid-template-columns:1fr;gap:8px}',
'.pk button{display:flex;gap:12px;align-items:center;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--card);text-align:left;cursor:pointer;color:inherit;font:inherit}.pk button:hover{background:#fff}',
'.pk button:disabled{opacity:.5;cursor:default}.pk b{display:block;font-weight:500}.pk small{display:block;font-size:12.5px;color:var(--sub)}',
'.dz{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:8px}',
'.dz-h{display:flex;align-items:baseline;gap:8px;font-weight:600;font-size:15px;margin-bottom:12px}.dz-h small{font-weight:400;font-size:12.5px;color:var(--sub)}.dz-h .sp{flex:1}',
'.dz-o{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:8px}',
'.dz-o>button,.dz-cust{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:72px;padding:8px;border:1px solid var(--line);border-radius:10px;background:#fff;font-size:13px;color:var(--ink);cursor:pointer;position:relative}',
'.dz-o>button.on,.dz-cust.on,.dz-f button.on,.pre-c.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}',
'.dz-cust input{width:32px;height:32px;padding:0;border:0;border-radius:50%;background:none;cursor:pointer}',
'.bs{display:block;width:56px;height:20px;background:#d9d2c6}',
'.hs{display:block;width:44px;height:32px;border:1px solid var(--line);border-radius:4px;overflow:hidden;background:#faf8f3}.hs>i{display:block}.hs .o{width:12px;height:12px;background:#9d9384}.hs .l{height:4px;margin:4px 5px;background:#cfc7b9;border-radius:2px}',
'.hs.mx{display:flex;align-items:center;gap:4px;padding:0 5px}.hs.mx .o{width:14px;height:14px;border-radius:3px}.hs.mx .l{flex:1;margin:0}.hs.mx.r{flex-direction:row-reverse}',
'.hs.g{display:grid;grid-template-columns:1fr 1fr;gap:3px;padding:4px}.hs.g i{background:#cfc7b9;border-radius:2px}',
'.sw2{display:block;width:40px;height:28px;border-radius:6px;position:relative}.sw2 i{position:absolute;left:8px;right:8px;top:7px;height:14px;border-radius:3px}',
'.dz-col{grid-template-columns:repeat(auto-fill,minmax(44px,1fr))}.dz-col>button,.dz-col .dz-cust{min-height:44px;padding:6px}.dz-col>button i{display:block;width:24px;height:24px;border-radius:50%}',
'.dz-col>button.on::after{content:"";position:absolute;inset:3px;border-radius:8px;box-shadow:inset 0 0 0 2px #fff}',
'.dz-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}',
'.dz-f button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:12px;border:1px solid var(--line);border-radius:10px;background:#fff;cursor:pointer;text-align:left;color:var(--ink)}',
'.dz-f b{font-size:18px;font-weight:500}.dz-f small{font-size:12px;color:var(--sub)}',
'.pre{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}',
'.pre-c{display:flex;flex-direction:column;gap:8px;padding:8px;border:1px solid var(--line);border-radius:12px;background:#fff;cursor:pointer;text-align:left;color:var(--ink)}',
'.pre-v{display:flex;flex-direction:column;gap:6px;height:132px;padding:0 10px 10px;border-radius:8px;overflow:hidden}',
'.pre-v .pv-band{display:block;height:22px;margin:0 -10px}.pre-v .pv-ph{display:block;width:26px;height:26px;border-radius:6px;margin-top:-12px}',
'.pre-v b{font-size:13px;font-weight:600}.pre-v .pv-btn{display:block;height:18px}',
'.pre-n{font-weight:500;font-size:14px;padding:0 4px 4px}.pre-n small{display:block;font-weight:400;font-size:12px;color:var(--sub)}',
'.ce-ph{display:flex;gap:16px;align-items:center;margin-bottom:16px}.ce-ph .m{flex:1}',
'.ce-phb{display:grid;place-items:center;width:84px;height:84px;border-radius:20px;background:var(--c2);color:var(--c);overflow:hidden;cursor:pointer;flex:none}',
'.ce-phb img{width:100%;height:100%;object-fit:cover}.ce-phb svg{width:28px;height:28px}',
'.ce-phb.ce-cov{width:112px;border-radius:10px}',
'.ce-prev{display:none}',
'.ce-phone{max-width:430px;margin:0 auto;padding:12px;border-radius:24px}',
'.ce-fab{position:fixed;left:16px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:31;display:flex;align-items:center;gap:6px;height:44px;padding:0 16px;border:0;border-radius:22px;background:var(--ink);color:#fff;font-weight:500;box-shadow:0 8px 24px rgba(0,0,0,.18);cursor:pointer}.ce-fab svg{width:18px;height:18px}',
'.ce-sheetprev{margin:0 -16px -16px;padding:12px;border-radius:12px}',
'.bar .pc{display:none}',
'@media (min-width:1000px){',
' .ce-grid{display:grid;grid-template-columns:minmax(0,1fr) 440px;gap:28px;align-items:start;padding-top:4px}',
' .ce-prev{display:block;position:sticky;top:72px;max-height:calc(100vh - 160px);overflow:auto;padding:16px;border-radius:28px;background:var(--raised)}',
' .ce-fab{display:none}.bar .pc{display:inline-flex}',
' .pk{grid-template-columns:1fr 1fr}',
'}'
].join('\n'));

/* ---------- 명함 올리기 (링크 만들기) ---------- */
function galData(){
  var ids = photoIds();
  return Promise.all(ids.map(function(id){ return BQ.IDB.get('cg_' + id); })).then(function(ds){ var m = {}; ids.forEach(function(id, i){ if (ds[i]) m[id] = ds[i]; }); return m; });
}
function publish(){
  var k = S().cfg.card;
  if (BQ.DEMO) return Promise.resolve(k.cid || 'main');
  if (!BQ.GAS) return Promise.reject(new Error('서버 주소가 설정되지 않았습니다'));
  var P = pubData();
  return BQ.api('card', { owner: S().ownerKey, cid: k.cid || '', card: P, photoIds: photoIds() }).then(function(r){
    k.cid = r.id; BQ.saveCfg();
    if (!r.need || !r.need.length) return r.id;
    return galData().then(function(m){
      var chain = Promise.resolve();
      r.need.forEach(function(pid){ if (m[pid]) chain = chain.then(function(){ return BQ.api('cphoto', { cid: r.id, owner: S().ownerKey, pid: pid, data: m[pid] }); }); });
      return chain.then(function(){ return r.id; });
    });
  }).then(function(cid){
    if (S().admin) return BQ.api('pubcard', { admin: S().admin, cid: cid, owner: S().ownerKey }).then(function(){ var pd = pubData(); BQ.LS.set('maincard', { c: pd.c, k: pd.k, v: pd.v }); return cid; });
    return cid;
  });
}
function publishThen(fn){
  var cfg = S().cfg;
  if (!cfg.company.name && !cfg.card.name){ BQ.toast('상호나 이름을 먼저 넣어 주세요'); return; }
  if (!cfg.company.mobile && !cfg.company.phone){ BQ.toast('손님이 연락할 전화번호를 넣어 주세요'); return; }
  if (!BQ.DEMO) BQ.toast('명함을 올리는 중…');
  publish().then(fn, function(e){ BQ.toast('명함을 올리지 못했습니다: ' + e.message); });
}
function shareMine(){
  var cid = S().cfg.card.cid, D = mine();
  var link = BQ.DEMO || S().admin ? BQ.SITE : BQ.SITE.replace(/\/?$/, '/') + '#c=' + cid;
  shareCard(D, { role: 'owner', cid: cid, link: link });
}

/* ---------- 손님이 여는 명함 (#c=) ---------- */
function cardView(cid){
  var r = ui.root();
  r.innerHTML = '<div class="empty" style="padding-top:80px">명함을 불러오는 중…</div>';
  BQ.api('cardview', { cid: cid }).then(function(res){ showPublic(res.card, { role: 'visitor', cid: res.cid || cid, two: true }); }).catch(function(e){ r.innerHTML = '<div class="wrap"><div class="card" style="margin-top:40px"><h2>명함을 열 수 없습니다</h2><p class="hint">' + esc(e.message) + '</p></div></div>'; });
}
function showPublic(card, ctx){
  var D = { c: card.c || {}, k: card.k || {}, gal: card.gal === undefined ? {} : card.gal };
  ui.setColor(D.c.color || '#24425f');
  if (ctx.title !== false && !BQ.DEMO) document.title = (D.c.name || D.k.name || '명함') + (D.k.name && D.c.name ? ' ' + D.k.name : '');
  var r = ui.root();
  var LK = look(D.c || {}, D.k || {});
  r.innerHTML = '<div class="vc-bgfix" aria-hidden="true" style="' + esc(LK.bg) + '"></div><div class="pubwrap">' + cardHTML(D, ctx) + '</div>' + (ctx.foot === false ? '' : ui.foot(D.c));
  bindCard(r.querySelector('.vc'), D, ctx);
  document.body.style.background = LK.page; document.body.classList.toggle('pg-dark', / d-dark/.test(LK.cls));
  if (BQ.track && ctx.role !== 'owner') BQ.track('pv', 'card');
}
function ownerView(){
  var P = pubData();
  showPublic({ c: P.c, k: P.k, gal: null }, { role: 'visitor', cid: 'main', two: true, local: true });
  var r = ui.root(), bar = document.createElement('div');
  bar.className = 'ovbar'; bar.innerHTML = '<span>손님에게 보이는 첫 화면입니다</span><a class="btn sm" href="#/card">' + ic('edit') + '편집으로</a><a class="btn sm" href="#/">' + ic('idcard') + '관리 홈</a>';
  r.insertBefore(bar, r.firstChild);
}
ui.addCSS('.ovbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--ink);color:#fff;font-size:13.5px}.ovbar span{flex:1}.ovbar .btn{height:34px;background:transparent;color:#fff;border-color:rgba(255,255,255,.3)}');
ui.addCSS('.ce-bar [data-svst].dirty{color:var(--warn);font-weight:500}@media (max-width:640px){.ce-bar .tt{display:none}.ce-bar .in2>.btn{flex:1;padding:0 6px;font-size:14px;gap:4px}}');
ui.addCSS('.vc-bgfix{position:fixed;inset:0;z-index:-1;pointer-events:none}.pubwrap{padding:12px 12px 40px}@media (min-width:960px){.pubwrap{padding:32px 24px 60px}.pubwrap .vc.two .vc-l{top:24px}}');

BQ.card = { STAGE: STAGE, stageOf: stageOf, chOf: chOf, phoneSheet: phoneSheet, DEMO: DEMO, html: cardHTML, bind: bindCard, mine: mine, hasMine: hasMine, share: shareCard, shareMine: shareMine, publish: publish, publishThen: publishThen, pull: pullInbox, reqToDoc: reqToDoc, view: cardView, showPublic: showPublic, zoom: zoom, qrSVG: qrSVG, pubData: pubData };
BQ.screens = BQ.screens || {};
BQ.screens.card = cardEditor; BQ.screens.inbox = inbox; BQ.screens.cardview = ownerView;
})();

/* 바로 견적 - 견적함, 작성 화면, 보내기 */
(function(){
'use strict';
var BQ = window.BQ, S = BQ.S, u = BQ.u, ui = BQ.ui, esc = u.esc, won = u.won, num = u.num, ic = ui.ic;

/* ================= 홈 (명함 + 서류) · 문서함 ================= */
function newDoc(type){ var q = BQ.newQuote(type); S.quotes.push(q); BQ.saveQuotes(); ui.go('#/q/' + q.id); }
/* 서류 만들기: 작성 방식(항목으로 입력 / 빈 양식에 작성)을 고른 뒤 서류를 고름. 고른 방식은 이 기기에 기억 */
function docMode(m){ if (m){ BQ.LS.set('docmode', m); return m; } return BQ.LS.get('docmode', 'field') === 'blank' ? 'blank' : 'field'; }
function pickDoc(type){ if (docMode() === 'blank') ui.go('#/blank/' + type); else newDoc(type); }
function docCards(){
  var m = docMode();
  return '<div class="dcards"><div class="seg dmode" role="tablist">' +
    '<button data-dmode="field" role="tab" aria-selected="' + (m === 'field') + '"' + (m === 'field' ? ' class="on"' : '') + '>' + ic('list') + '항목으로 입력</button>' +
    '<button data-dmode="blank" role="tab" aria-selected="' + (m === 'blank') + '"' + (m === 'blank' ? ' class="on"' : '') + '>' + ic('edit') + '빈 양식에 작성</button></div>' +
    '<div class="dlist">' + BQ.DOC_ORDER.map(function(k){ return '<button class="dli" data-new="' + k + '"><span class="di">' + ic('d_' + k) + '</span><b>' + BQ.DOCS[k].name + '</b>' + ic('right') + '</button>'; }).join('') + '</div></div>';
}
/* 작성 화면 위 탭: 항목으로 입력 <-> 빈 양식에 작성을 언제든 바꿈 */
function modeTabs(cur, type){
  return '<div class="seg dmode swmode" role="tablist">' +
    '<button data-swmode="field" data-swt="' + type + '" role="tab" aria-selected="' + (cur === 'field') + '"' + (cur === 'field' ? ' class="on"' : '') + '>' + ic('list') + '항목으로 입력</button>' +
    '<button data-swmode="blank" data-swt="' + type + '" role="tab" aria-selected="' + (cur === 'blank') + '"' + (cur === 'blank' ? ' class="on"' : '') + '>' + ic('edit') + '빈 양식에 작성</button></div>';
}
function toField(type){
  /* 빈 양식에서 넘어올 때 아직 쓰지 않은 같은 종류의 작성 중 서류가 있으면 그것을 다시 엶 */
  var last = BQ.LS.get('swq_' + type, ''), q = last && findQ(last);
  if (q && q.status === 'draft' && !q.share){ ui.go('#/q/' + q.id); return; }
  q = BQ.newQuote(type); S.quotes.push(q); BQ.saveQuotes(); BQ.LS.set('swq_' + type, q.id); ui.go('#/q/' + q.id);
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-swmode]'); if (!b) return;
  e.stopPropagation(); if (b.classList.contains('on')) return;
  var m = docMode(b.dataset.swmode), t = b.dataset.swt || 'quote';
  if (m === 'blank') ui.go('#/blank/' + t); else toField(t);
}, true);
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-dmode]'); if (!b) return;
  e.stopPropagation(); docMode(b.dataset.dmode);
  document.querySelectorAll('.dcards').forEach(function(x){ x.outerHTML = docCards(); });
}, true);
/* 빈 서식 미리보기: 저장하지 않고 번호도 쓰지 않음 */
function blankQ(type){
  var seq = u.clone(S.cfg.seq), q = BQ.newQuote(type);
  S.cfg.seq = seq; BQ.saveCfg();
  q.no = BQ.DOCS[q.type].pre + '-' + u.today().replace(/-/g, '') + '-000';
  return q;
}
/* 빈 양식 품목 줄 수 (3~30, 이 기기에 기억) */
function blankRows(n){ if (n != null){ n = Math.max(3, Math.min(30, n)); BQ.LS.set('blankrows', n); return n; } return +BQ.LS.get('blankrows', 14) || 14; }
/* 빈 양식에 바로 쓰기: 양식 칸을 눌러 쓰고, 품목 줄을 더하거나 빼고, 쓴 내용은 이 기기에 임시 저장 */
function fillPad(box, type, onRows){
  var q = blankQ(type), key = 'bfill_' + type, P = {};
  function doc(){ return box.querySelector('#bq-doc'); }
  function count(){ var d = doc(); return d ? d.querySelectorAll('tr[data-br]').length : blankRows(); }
  /* 양식 틀이 바뀌면(업데이트) 예전에 쓰던 임시 저장본은 버리고 새 틀로 엶 */
  function sig(){ var h = BQ.doc.html(q, S.cfg, { blank: true, rows: 3 }), n = 0; for (var i = 0; i < h.length; i++){ n = (n * 31 + h.charCodeAt(i)) | 0; } return String(n); }
  var SIG = sig();
  function save(){ var d = doc(); if (d) BQ.LS.set(key, { h: d.innerHTML, at: Date.now(), v: SIG }); }
  function arm(){
    var d = doc(); if (!d) return;
    /* 칸마다 따로 편집: 지우기를 계속 눌러도 그 칸을 벗어나지 않음 */
    d.removeAttribute('contenteditable'); d.setAttribute('spellcheck', 'false'); d.classList.add('fillable');
    d.querySelectorAll('[contenteditable]').forEach(function(x){ x.removeAttribute('contenteditable'); x.classList.remove('fc'); });
    if (!P.editing){ d.onclick = function(e){ if (e.target.closest('td, span')) BQ.toast('위의 「입력하기」를 누르면 칸에 쓸 수 있습니다'); }; if (onRows) onRows(count()); return; }
    d.onclick = null;
    d.querySelectorAll('td, span, div').forEach(function(x){
      if (x === d || x.closest('[data-credit]') || x.hasAttribute('data-noedit') || x.querySelector('img')) return;
      if (x.children.length && x.tagName !== 'TD') return;
      if (x.tagName === 'TD' && [].some.call(x.children, function(c){ return c.tagName !== 'BR'; })) return;
      if (x.style.display === 'inline-block' && x.style.width){ x.style.minWidth = x.style.width; x.style.width = ''; }
      x.setAttribute('contenteditable', 'true'); x.classList.add('fc');
    });
    d.oninput = function(){ clearTimeout(P.t); P.t = setTimeout(save, 400); };
    /* 입력은 「입력하기」를 누른 뒤에만: 화면을 밀다 칸에 닿아도 저절로 쓰기 상태가 되지 않게 */
    d.onkeydown = function(e){ var t = e.target; if (e.key === 'Enter' && t.tagName !== 'TD'){ e.preventDefault(); } };
    if (onRows) onRows(count());
  }
  P.draw = function(fresh){
    var sv = fresh ? null : BQ.LS.get(key, null);
    if (sv && sv.v !== SIG){ BQ.LS.del(key); sv = null; }
    BQ.doc.mount(box, BQ.doc.html(q, S.cfg, { blank: true, rows: blankRows() }));
    if (sv && sv.h) doc().innerHTML = sv.h;
    arm(); if (box._fit) box._fit();
  };
  P.rows = function(d){
    var el = doc(); if (!el) return;
    var list = el.querySelectorAll('tr[data-br]'), last = list[list.length - 1]; if (!last) return;
    if (d > 0){ for (var k = 0; k < d; k++){ var nr = last.cloneNode(true); nr.querySelectorAll('td').forEach(function(td){ td.innerHTML = ''; }); last.parentNode.insertBefore(nr, last.nextSibling); last = nr; } }
    else if (list.length > 3) last.parentNode.removeChild(last);
    else { BQ.toast('품목 줄은 3줄까지 줄일 수 있습니다'); return; }
    el.querySelectorAll('tr[data-br]').forEach(function(tr, i){ var c = tr.querySelector('[data-no]'); if (c) c.textContent = i + 1; });
    blankRows(count()); save(); if (box._fit) box._fit(); if (onRows) onRows(count());
  };
  P.html = function(){
    var d = doc(); if (!d) return BQ.doc.html(q, S.cfg, { blank: true, rows: blankRows() });
    var c = d.cloneNode(true); c.removeAttribute('contenteditable'); c.removeAttribute('spellcheck'); c.classList.remove('fillable'); c.querySelectorAll('[contenteditable]').forEach(function(x){ x.removeAttribute('contenteditable'); x.classList.remove('fc'); });
    return c.outerHTML;
  };
  P.reset = function(){ BQ.LS.del(key); P.draw(true); };
  P.zoom = function(){ box.classList.toggle('dzoom'); if (box._fit) box._fit(); return box.classList.contains('dzoom'); };
  P.editing = false;
  P.edit = function(on){
    P.editing = !!on; box.classList.toggle('editing', P.editing); arm();
    var bt = box.parentNode && box.parentNode.querySelector('[data-a="bedit"]');
    if (bt){ bt.setAttribute('aria-pressed', P.editing ? 'true' : 'false'); bt.classList.toggle('pri', !P.editing); var l = bt.querySelector('[data-el]'); if (l) l.textContent = P.editing ? '입력 끝내기' : '입력하기'; }
    if (P.editing && !box.classList.contains('dzoom')){
      var sc = box.querySelector('.doc-scale'), m = sc && /scale\(([\d.]+)\)/.exec(sc.style.transform);
      if (m && +m[1] < 0.75){ P.zoom(); P.onzoom && P.onzoom(true); }
    }
    if (!P.editing && document.activeElement && box.contains(document.activeElement)) document.activeElement.blur();
    return P.editing;
  };
  P.type = type; P.draw(); P.edit(false);
  return P;
}
function padTools(){
  return '<div class="blankedit"><button class="btn pri" data-a="bedit" aria-pressed="false">' + ic('edit') + '<span data-el>입력하기</span></button></div>' +
    '<div class="blankrows"><span>품목 줄</span><button class="ib" data-a="rowminus" aria-label="품목 줄 빼기">' + ic('minus') + '</button><b data-rows></b><button class="ib" data-a="rowplus" aria-label="품목 줄 더하기">' + ic('plus') + '</button>' +
    '<span class="sp"></span><button class="btn sm" data-a="bzoom">' + ic('search') + '<span data-zl>크게</span></button><button class="btn sm" data-a="breset">' + ic('undo') + '지우기</button></div>' +
    '<div class="blankoff"><span>파일 받기</span><button class="btn sm" data-a="bxls">엑셀</button><button class="btn sm" data-a="bhwp">한글</button><button class="btn sm" data-a="bdoc">워드</button></div>';
}
function padAct(a, pad, t, nm, dl){
  if (a === 'bedit'){ if (pad.edit && pad.edit(!pad.editing)) BQ.toast('칸을 눌러 입력하세요'); return true; }
  if (a === 'rowplus' || a === 'rowminus'){ pad.rows(a === 'rowplus' ? 1 : -1); return true; }
  if (a === 'bzoom'){ var z = pad.zoom(); var l = t.querySelector('[data-zl]'); if (l) l.textContent = z ? '한눈에' : '크게'; return true; }
  if (a === 'breset'){ ui.confirm('양식에 쓴 내용을 모두 지울까요?', '지우기').then(function(ok){ if (ok) pad.reset(); }); return true; }
  if (a === 'bprint'){ BQ.doc.print(pad.html(), nm); return true; }
  if (a === 'bxls' || a === 'bdoc' || a === 'bhwp'){ var fn = nm.replace(/ /g, '_') + (a === 'bhwp' ? '_한글용' : ''); BQ.doc.download(BQ.doc.office(pad.html(), a === 'bxls' ? 'xls' : 'doc', nm), fn + (a === 'bxls' ? '.xls' : '.doc')); BQ.toast(a === 'bhwp' ? '한글에서 열 수 있는 문서로 받았습니다' : '파일을 받았습니다'); return true; }
  if (a === 'bshare'){
    var pub = BQ.SITE ? BQ.SITE.replace(/\/?$/, '/') + '#/form/' + (pad.type || 'quote') : '';
    ui.sheet('<h3>' + esc(nm) + ' 보내기</h3>' +
      '<button class="opt" data-s="bimg"><span class="ico">' + ic('image') + '</span><span style="flex:1">이미지로 보내기<small>카카오톡 대화창에서 바로 보이는 한 장</small></span></button>' +
      '<button class="opt" data-s="bpdf"><span class="ico">' + ic('pdf') + '</span><span style="flex:1">PDF로 보내기<small>A4 인쇄용 파일</small></span></button>' +
      (pub ? '<button class="opt" data-s="link"><span class="ico">' + ic('copy') + '</span><span style="flex:1">양식 링크 보내기<small>받는 분이 양식을 바로 보고 저장합니다</small></span></button>' : ''), function(el, close){
      el.onclick = function(e){ var s = e.target.closest('[data-s]'); if (!s) return; close();
        if (s.dataset.s === 'link'){ if (navigator.share) navigator.share({ title: nm, url: pub }).catch(function(){}); else ui.copy(pub).then(function(){ BQ.toast('링크를 복사했습니다'); }); return; }
        BQ.toast(s.dataset.s === 'bpdf' ? 'PDF를 만드는 중' : '이미지를 만드는 중');
        (s.dataset.s === 'bpdf' ? BQ.doc.toPDF(pad.html()) : BQ.doc.toImage(pad.html())).then(function(bl){ return BQ.doc.share(bl, nm.replace(/ /g, '_') + (s.dataset.s === 'bpdf' ? '.pdf' : '.jpg'), nm); }).catch(function(er){ BQ.toast('만들지 못했습니다: ' + er.message); });
      };
    });
    return true;
  }
  if (a === 'bpdf' || a === 'bimg'){
    BQ.toast(a === 'bpdf' ? 'PDF를 만드는 중' : '이미지를 만드는 중');
    (a === 'bpdf' ? BQ.doc.toPDF(pad.html()) : BQ.doc.toImage(pad.html())).then(function(bl){ return dl(bl, nm.replace(/ /g, '_') + (a === 'bpdf' ? '.pdf' : '.jpg')); }).catch(function(er){ BQ.toast('만들지 못했습니다: ' + er.message); });
    return true;
  }
  return false;
}
function blank(type){
  if (!BQ.DOCS[type]) type = 'quote';
  var r = ui.root(), nm = BQ.DOCS[type].name;
  r.innerHTML = ui.top(nm + ' 양식', { back: true }) + '<div class="wrap">' + modeTabs('blank', type) + '<div class="seg blankseg" role="tablist">' + BQ.DOC_ORDER.map(function(k){ return '<button data-bt="' + k + '"' + (k === type ? ' class="on" aria-selected="true"' : '') + '>' + BQ.DOCS[k].name + '</button>'; }).join('') + '</div>' +
    padTools() + '<div id="pv"></div></div>' +
    '<div class="bar"><div class="in2"><button class="btn" data-a="bshare">' + ic('share') + '공유</button><button class="btn" data-a="bpdf">' + ic('pdf') + 'PDF</button><button class="btn" data-a="bimg">' + ic('image') + '이미지</button><button class="btn pri" style="flex:1" data-a="bprint">' + ic('print') + '인쇄</button></div></div>';
  var pad = fillPad(document.getElementById('pv'), type, function(n){ var b = r.querySelector('[data-rows]'); if (b) b.textContent = n; });
  pad.onzoom = function(z){ var l = r.querySelector('[data-zl]'); if (l) l.textContent = z ? '한눈에' : '크게'; };
  var on = r.querySelector('.blankseg .on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  r.oninput = r.onchange = null;
  r.onclick = function(e){
    var b = e.target.closest('[data-bt]'); if (b){ history.replaceState(history.state, '', location.href.split('#')[0] + '#/blank/' + b.dataset.bt); blank(b.dataset.bt); return; }
    var t = e.target.closest('[data-a]'); if (!t) return;
    if (t.dataset.a === 'bnew') return toField(type);
    padAct(t.dataset.a, pad, t, nm + ' 양식', function(bl, fn){ return BQ.doc.share(bl, fn, nm); });
  };
}
function docRow(q){
  var st = BQ.effStatus(q);
  return '<div class="li" data-open="' + q.id + '"><div class="m"><div class="t"><span class="dtype">' + BQ.docT(q).name + '</span>' + esc(q.cust.name || '이름 없음') + (q.title ? ' · ' + esc(q.title) : '') + '</div><div class="s"><span class="badge b-' + st + '">' + BQ.stLabel(q) + '</span> ' + u.fmtDate(q.date) + ' · ' + esc(q.no) + '</div></div><div class="r">' + won(qTotal(q)) + '</div></div>';
}
function monthStat(){
  var month = u.today().slice(0, 7), o = { cnt: 0, amt: 0, app: 0, sent: 0 };
  S.quotes.forEach(function(q){ if ((q.type || 'quote') !== 'quote') return; if (String(q.date).slice(0, 7) === month){ o.cnt++; var st = BQ.effStatus(q); if (st !== 'draft') o.sent++; if (st === 'approved'){ o.app++; o.amt += qTotal(q); } } });
  return o;
}
function homeClick(e){
  var t = e.target.closest('[data-go],[data-a],[data-open],[data-new]'); if (!t) return;
  if (t.closest('.vc') && !t.dataset.new && !t.dataset.go) return;
  if (t.dataset.go){ e.preventDefault(); ui.go(t.dataset.go); }
  else if (t.dataset.new) pickDoc(t.dataset.new);
  else if (t.dataset.open) ui.go('#/q/' + t.dataset.open);
  else if (t.dataset.a === 'sharecard') BQ.card.publishThen(function(){ BQ.card.shareMine(); });
  else if (t.dataset.a === 'refresh') refreshStatus(true);
  else if (t.dataset.a === 'phone') BQ.card.phoneSheet(null, function(){ ui.render(); });
}
function home(){
  if (!ui.owner()) return BQ.DEMO ? demoVisitor() : bizVisitor();
  var D = BQ.card.hasMine() ? BQ.card.mine() : (BQ.DEMO ? demoMine() : BQ.card.mine());
  var list = S.quotes.slice().sort(function(a, b){ return b.updated - a.updated; });
  var st = monthStat(), n = ui.unread();
  var open = S.inbox.filter(function(r){ var g = BQ.card.stageOf(r); return g === 'new' || g === 'called'; }).length;
  var h = [];
  h.push(ui.top('', { nav: 'home' }));
  h.push('<div class="wrap wide"><div class="hgrid"><aside class="hl">');
  h.push('<div class="vc-own"><a class="btn" href="#/card">' + ic('edit') + '명함 편집</a><button class="btn pri" data-a="sharecard">' + ic('share') + '명함 보내기</button></div>');
  h.push(BQ.card.html(D, { role: 'owner', foot: false }));
  h.push('</aside><main class="hr">');
  h.push('<div class="ohead"><h2>' + esc(D.c.name || D.k.name || '내 업체') + '<small>' + u.fmtDate(u.today()) + ' 기준</small></h2><a class="btn sm" href="#/admin">' + ic('chart') + '통계 자세히</a></div>');
  if (BQ.DEMO) h.push('<div class="card tour"><h2>' + ic('check') + '체험 순서</h2><ol><li>아래 <b>서류 만들기</b>에서 견적서를 씁니다</li><li><b>보내기</b>에서 링크를 내 휴대폰으로 보냅니다</li><li>받은 링크에서 <b>승인</b>하면 최근 서류에 승인으로 바뀝니다</li></ol><p class="hint" style="margin:10px 0 0">받는 분에게는 공급자가 바로 견적으로 보입니다. 입력한 내용은 이 기기에만 저장됩니다.</p><div class="row" style="margin-top:12px"><a class="btn pri" href="tel:' + esc(String(BQ.card.DEMO.c.mobile || '').replace(/[^0-9]/g, '')) + '">' + ic('phone') + '도입 상담 전화</a><a class="btn" href="#/new">' + ic('d_quote') + '견적서 써 보기</a></div></div>');
  h.push('<div class="kpis">' +
    '<a class="kpi' + (n ? ' hot' : '') + '" href="#/inbox"><small>' + ic('inbox') + '새 요청</small><b data-unread>' + n + '</b><em>확인하지 않은 요청</em></a>' +
    '<a class="kpi" href="#/inbox"><small>' + ic('clock') + '처리 대기</small><b>' + open + '</b><em>연락 전, 연락 후 견적 전</em></a>' +
    '<a class="kpi" href="#/admin"><small>' + ic('eye') + '오늘 명함 방문</small><b data-kv="today">-</b><em data-kv="todaycmp">어제와 비교</em></a>' +
    '<a class="kpi" href="#/docs"><small>' + ic('check') + '이번 달 승인</small><b>' + won(st.amt) + '</b><em>' + st.app + '건 / 보낸 견적 ' + st.sent + '건</em></a></div>');
  var rq = S.inbox.slice(0, 5);
  h.push('<div class="card"><h2>' + ic('inbox') + '받은 요청<span class="sp"></span><button class="btn sm" data-a="phone">' + ic('phone') + '전화 접수</button><a class="btn ghost sm" href="#/inbox">전체 보기</a></h2>');
  if (rq.length) h.push('<div class="list">' + rq.map(function(r){ var ph = BQ.card.chOf(r) === 'phone', g = BQ.card.stageOf(r), lbl = (BQ.card.STAGE.filter(function(x){ return x[0] === g; })[0] || [0, ''])[1]; return '<div class="li" data-go="#/inbox"><div class="m"><div class="t">' + (r.seen ? '' : '<span class="nb" style="margin-right:6px">N</span>') + '<span class="dtype">' + (ph ? '전화' : '명함') + '</span>' + esc(r.name || '이름 없음') + (r.addr ? ', ' + esc(r.addr) : '') + '</div><div class="s">' + esc(r.kind || '요청') + ', ' + esc(u.fmtAt(r.at).slice(5)) + '</div></div><div class="r"><span class="badge">' + lbl + '</span></div></div>'; }).join('') + '</div>');
  else h.push('<p class="hint" style="margin:0">아직 요청이 없습니다. 명함을 보내면 손님이 사진과 함께 견적을 요청할 수 있습니다.</p>');
  h.push('</div>');
  h.push('<section class="tools show"><div class="sh2"><h3>서류 만들기</h3></div>' + docCards() + '</section>');
  if (list.length){
    h.push('<div class="card"><h2>' + ic('folder') + '최근 서류<span class="sp"></span>' + (S.quotes.some(function(q){ return q.share; }) ? '<button class="btn ghost sm" data-a="refresh">' + ic('refresh') + '상태 확인</button>' : '') + '<a class="btn ghost sm" href="#/docs">전체 ' + list.length + '건</a></h2><div class="list">' + list.slice(0, 5).map(docRow).join('') + '</div></div>');
  }
  h.push('</main></div></div>' + ui.foot(D.c) + ui.tabbar('home'));
  var r = ui.root(); r.innerHTML = h.join('');
  BQ.card.bind(r.querySelector('.vc'), D, { role: 'owner', cid: S.cfg.card.cid, onShare: function(){ BQ.card.publishThen(function(){ BQ.card.shareMine(); }); } });
  r.onclick = homeClick; r.oninput = r.onchange = null;
  if (BQ.stats) BQ.stats.today().then(function(t){ var a = r.querySelector('[data-kv=today]'), b = r.querySelector('[data-kv=todaycmp]'); if (!a || !t) return; a.textContent = won(t.today); b.textContent = '어제 ' + won(t.yday) + '회'; }).catch(function(){});
  if (!home.checked){ home.checked = true; refreshStatus(false); BQ.card.pull(false).then(function(k){ if (k && (location.hash === '' || location.hash === '#/')) home(); }); }
}
/* 체험용 데모: 관리자 화면에서 아직 명함을 고치지 않았으면 예시 업체로 채움 */
function demoMine(){
  if (!BQ.card.hasMine()){
    var d = BQ.card.DEMO;
    S.cfg.company = BQ.merge(u.clone(S.cfg.company), u.clone(d.c));
    var k = u.clone(d.k); k.gallery = []; k.cid = '';
    S.cfg.card = BQ.merge(u.clone(S.cfg.card), k);
    BQ.saveCfg();
    /* 예시 작업 사진은 이 기기 사진함으로 복사 */
    d.k.gallery.forEach(function(id){ var nid = 'g' + u.uid(6); S.cfg.card.gallery.push(nid); BQ.IDB.put('cg_' + nid, d.gal[id]); });
    /* 예시 서비스 사진도 이 기기로 */
    (S.cfg.card.services || []).forEach(function(x){ if (x.img && d.gal[x.img]){ var sid = 'g' + u.uid(6); BQ.IDB.put('cg_' + sid, d.gal[x.img]); x.img = sid; } });
    BQ.saveCfg();
  }
  return BQ.card.mine();
}
function demoVisitor(){
  var D = BQ.card.hasMine() ? BQ.card.mine() : BQ.card.DEMO;
  BQ.card.showPublic(D, { role: 'demo', cid: 'demo', two: true });
}
/* 업체 사이트를 찾은 손님: 사장님 명함 */
function bizVisitor(){
  var cached = BQ.LS.get('maincard', null) || (BQ.SEED && BQ.SEED.card) || null;
  if (cached) BQ.card.showPublic(cached, { role: 'visitor', cid: 'main', two: true });
  else ui.root().innerHTML = '<div class="empty" style="padding-top:80px">명함을 불러오는 중</div>';
  BQ.api('cardview', { cid: 'main' }).then(function(res){
    if (!res || !res.card) return;
    var changed = JSON.stringify(res.card) !== JSON.stringify(cached);
    BQ.LS.set('maincard', res.card);
    if (changed && (location.hash === '' || location.hash === '#/')) BQ.card.showPublic(res.card, { role: 'visitor', cid: 'main', two: true });
  }).catch(function(e){ if (!cached) ui.root().innerHTML = '<div class="wrap"><div class="card" style="margin-top:40px"><h2>준비 중입니다</h2><p class="hint">' + esc(e.message) + '</p></div></div>'; });
}
function docs(){
  var f = docs.filter || 'all', tf = docs.type || 'all', qstr = docs.q || '';
  var list = S.quotes.slice().sort(function(a, b){ return b.updated - a.updated; });
  var types = BQ.DOC_ORDER.filter(function(k){ return list.some(function(q){ return (q.type || 'quote') === k; }); });
  var shown = list.filter(function(q){
    var st = BQ.effStatus(q);
    if (f !== 'all' && st !== f) return false;
    if (tf !== 'all' && (q.type || 'quote') !== tf) return false;
    if (qstr){ var s = (q.cust.name + ' ' + q.cust.phone + ' ' + q.title + ' ' + q.no + ' ' + BQ.docT(q).name).toLowerCase(); if (s.indexOf(qstr.toLowerCase()) < 0) return false; }
    return true;
  });
  var st = monthStat(), h = [];
  h.push(ui.top('', { nav: 'docs' }));
  h.push('<div class="wrap wide"><div class="dgrid2"><div>');
  h.push('<div class="pg-h"><h2>서류</h2><span class="sp"></span>' + (S.quotes.some(function(q){ return q.share; }) ? '<button class="btn sm" data-a="refresh">' + ic('refresh') + '상태 확인</button>' : '') + '<a class="btn sm pri" href="#/new">' + ic('plus') + '새 서류</a></div>');
  h.push('<div class="stat"><div><small>이번 달 견적</small><b>' + st.cnt + '건</b></div><div><small>승인</small><b>' + st.app + '/' + st.sent + '</b></div><div><small>승인 금액</small><b>' + won(st.amt) + '</b></div></div>');
  h.push('<div class="card"><div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg><input class="in" data-q placeholder="고객 · 건명 · 전화번호 · 서식 검색" value="' + esc(qstr) + '"></div>');
  if (types.length > 1) h.push('<div class="tchips" style="margin-top:8px"><button class="chip' + (tf === 'all' ? ' on' : '') + '" data-tf="all">모든 서식</button>' + types.map(function(k){ return '<button class="chip' + (tf === k ? ' on' : '') + '" data-tf="' + k + '">' + BQ.DOCS[k].name + '</button>'; }).join('') + '</div>');
  h.push('<div class="tabs" style="margin-top:8px">' + [['all', '전체'], ['draft', '작성 중'], ['sent', '보냄'], ['opened', '열람'], ['approved', '승인 · 확인'], ['change', '수정 요청'], ['expired', '만료']].map(function(t){ return '<button data-f="' + t[0] + '" class="' + (f === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>');
  if (!list.length) h.push('<div class="empty">아직 만든 서류가 없습니다. 오른쪽(아래)에서 서식을 골라 시작하세요.</div>');
  else if (!shown.length) h.push('<div class="empty">조건에 맞는 서류가 없습니다.</div>');
  else h.push('<div class="list">' + shown.map(docRow).join('') + '</div>');
  h.push('</div></div><div><div class="sh2" style="margin-top:18px"><h3>새 서류</h3></div>' + docCards() + '</div></div></div>' + ui.foot() + ui.tabbar('docs'));
  var r = ui.root(); r.innerHTML = h.join('');
  r.oninput = r.onchange = null;
  r.onclick = function(e){
    var t = e.target.closest('[data-f],[data-tf]');
    if (t){ if (t.dataset.f){ docs.filter = t.dataset.f; } else docs.type = t.dataset.tf; return docs(); }
    homeClick(e);
  };
  var si = r.querySelector('[data-q]');
  si.oninput = function(){ docs.q = si.value; clearTimeout(docs.t); docs.t = setTimeout(function(){ docs(); var x = ui.root().querySelector('[data-q]'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); };
}
function newPage(){
  var h = [ui.top('새 서류', { back: true }), '<div class="wrap"><div class="sh2" style="margin-top:8px"><h3>서류 만들기</h3></div>' + docCards()];
  var open = S.inbox.filter(function(r){ return !r.doc; });
  if (open.length) h.push('<div class="sh2"><h3>받은 요청으로 만들기</h3></div><div class="card"><div class="list">' + open.slice(0, 5).map(function(r){ var i = S.inbox.indexOf(r); return '<div class="li" data-rq="' + i + '"><div class="m"><div class="t">' + esc(r.name || '이름 없음') + ' · ' + esc(r.kind || '') + '</div><div class="s">' + esc(r.addr || '') + ' ' + esc((r.msg || '').slice(0, 30)) + '</div></div><div class="r">' + ic('right') + '</div></div>'; }).join('') + '</div></div>');
  h.push('</div>');
  var r = ui.root(); r.innerHTML = h.join('');
  r.oninput = r.onchange = null;
  r.onclick = function(e){ var t = e.target.closest('[data-rq]'); if (t) return BQ.card.reqToDoc(S.inbox[+t.dataset.rq]); homeClick(e); };
}
/* 승인된 견적은 고객이 고른 안·선택 항목 기준 금액 */
function qTotal(q){ var ch = q.status === 'approved' && q.share && q.share.resp && q.share.resp.choice; return ch ? BQ.calc(q, ch.plan || 0, ch.opt || {}).total : BQ.calc(q).total; }

/* 보낸 견적의 고객 반응 확인 */
function refreshStatus(loud){
  var ids = S.quotes.filter(function(q){ return q.share && q.share.id; }).map(function(q){ return q.share.id; });
  if (!ids.length || !BQ.GAS) return;
  if (loud) BQ.toast('상태를 확인하는 중…');
  BQ.api('status', { ids: ids.slice(-80), owner: S.ownerKey }).then(function(rows){
    var changed = 0, approvedNew = [];
    (rows || []).forEach(function(r){
      var q = S.quotes.filter(function(x){ return x.share && x.share.id === r.id; })[0]; if (!q) return;
      var map = { opened: 'opened', approved: 'approved', change: 'change', rejected: 'rejected', sent: 'sent' };
      var ns = map[r.status] || q.status;
      if (ns !== q.status && q.status !== 'draft'){ if (ns === 'approved') approvedNew.push(q.cust.name || q.no); q.status = ns; changed++; }
      q.share.opened = r.openedAt || q.share.opened; q.share.resp = r.resp || q.share.resp; q.share.views = r.views;
    });
    if (changed){ BQ.saveQuotes(); if (location.hash === '' || location.hash === '#/') home(); else if (location.hash === '#/docs') docs(); }
    if (approvedNew.length) BQ.toast(approvedNew.join(', ') + ' 님이 서류를 승인(확인)했습니다');
    else if (loud) BQ.toast(changed ? '상태가 바뀐 견적 ' + changed + '건' : '바뀐 상태가 없습니다');
  }).catch(function(e){ if (loud) BQ.toast(e.message); });
}

/* ================= 견적 작성 ================= */
var Q = null, saveT = null;
function findQ(id){ return S.quotes.filter(function(q){ return q.id === id; })[0]; }
var lpvT = 0;
function touch(){ Q.updated = Date.now(); clearTimeout(saveT); saveT = setTimeout(BQ.saveQuotes, 400); clearTimeout(lpvT); lpvT = setTimeout(livePreview, 600); }
/* PC: 오른쪽에 A4 실시간 미리보기 */
function livePreview(){
  var box = document.getElementById('lpv'); if (!box || !Q || window.innerWidth < 1100) return;
  var q = Q; photoMap(q).then(function(ph){ if (q === Q && document.getElementById('lpv')) BQ.doc.mount(box, BQ.doc.html(q, S.cfg, { photos: ph })); });
}

function editor(id){
  Q = findQ(id); if (!Q){ ui.go('#/'); return; }
  S.cur = Q;
  if (Q.status === 'approved') { readonlyNotice(); }
  var r = ui.root();
  r.innerHTML = ui.top(BQ.docT(Q).name + ' ' + Q.no, { back: true, wide: true, right: '<button class="ib" data-a="menu" aria-label="더보기">' + ic('dots') + '</button>' }) + '<div class="wrap wide"><div class="edg"><div id="ed"></div><aside class="lpv"><div class="lpv-h">' + ic('eye') + '실시간 미리보기<span class="sp"></span><button class="btn sm" data-a="pdf">' + ic('pdf') + 'PDF</button><button class="btn sm" data-a="img">' + ic('image') + '이미지</button></div><div id="lpv"></div></aside></div></div>' + barHTML();
  drawAll(); livePreview();
  r.onclick = onClick; r.oninput = onInput; r.onchange = onChange;
  updateTotals();
}
function readonlyNotice(){ setTimeout(function(){ BQ.toast(BQ.docT(Q).done + '된 서류입니다. 고치려면 더보기 > 복제하거나 다른 서류로 만드세요.'); }, 300); }
function barHTML(){
  return '<div class="bar"><div class="in2 wide"><div class="tt"><small data-k="vatlabel"></small><strong data-k="total">0</strong></div>' +
    '<button class="btn" data-a="preview">' + ic('eye') + '미리보기</button><button class="btn pri" data-a="send">' + ic('share') + '보내기</button></div></div>';
}
function plan(){ return Q.plans[Q.plan || 0]; }
function sh(){ return S.cfg.show; }

function drawAll(){
  var ed = document.getElementById('ed'); if (!ed) return;
  var h = [];
  var rs = Q.share && Q.share.resp;
  if (rs && (Q.status === 'change' || Q.status === 'approved' || Q.status === 'rejected')){
    var lbl = { approve: '승인', change: '수정 요청', reject: '거절' }[rs.type] || '';
    h.push('<div class="card" style="border-color:' + (rs.type === 'approve' ? 'var(--ok)' : 'var(--warn)') + '"><h2>고객 ' + lbl + '</h2><div class="kv"><dt>이름</dt><dd>' + esc(rs.name || '') + '</dd><dt>시각</dt><dd>' + esc(rs.at || '') + '</dd>' + (rs.message ? '<dt>요청 내용</dt><dd style="white-space:pre-wrap">' + esc(rs.message) + '</dd>' : '') + (rs.hash ? '<dt>문서 지문</dt><dd style="font-size:11.5px;word-break:break-all">' + esc(rs.hash) + '</dd>' : '') + '</div>' + (rs.type === 'change' ? '<p class="hint">견적을 고친 뒤 보내기 > 링크로 다시 보내면 같은 링크에 수정본(차수 표시)이 올라갑니다.</p>' : '') + '</div>');
  }
  var T = BQ.docT(Q), al = function(k){ return BQ.allow(Q, k); };
  // 서식
  var locked = Q.status !== 'draft' || Q.share;
  h.push(modeTabs('field', Q.type || 'quote'));
  h.push('<div class="tchips" style="margin-bottom:10px">' + BQ.DOC_ORDER.map(function(k){ var on = (Q.type || 'quote') === k; return '<button class="chip' + (on ? ' on' : '') + '" data-type="' + k + '"' + (locked && !on ? ' disabled style="opacity:.45"' : '') + '>' + BQ.DOCS[k].name + '</button>'; }).join('') + '</div>');
  // 받는 분
  Q.cust.bizNo = Q.cust.bizNo || ''; Q.cust.ceo = Q.cust.ceo || '';
  h.push('<div class="card"><h2>' + esc(T.youLbl) + '</h2>');
  h.push('<label class="fld"><span>' + (Q.type === 'order' ? '거래처 상호' : '고객 이름 또는 상호') + '</span><input class="in" data-b="cust.name" list="bq-custs" value="' + esc(Q.cust.name) + '" placeholder="' + (Q.type === 'order' ? '예: ○○자재상사' : '예: 김민수 고객님, ○○상사') + '"></label>');
  h.push('<datalist id="bq-custs">' + S.customers.map(function(c){ return '<option value="' + esc(c.name) + '">' + esc(c.phone || '') + '</option>'; }).join('') + '</datalist>');
  h.push('<div class="row"><label class="fld"><span>연락처</span><input class="in" data-b="cust.phone" inputmode="tel" value="' + esc(Q.cust.phone) + '" placeholder="010-0000-0000"></label><label class="fld"><span>이메일</span><input class="in" data-b="cust.email" inputmode="email" value="' + esc(Q.cust.email) + '"></label></div>');
  var bizOpen = T.two || Q.cust.bizNo || Q.cust.ceo;
  h.push('<details class="more"' + (bizOpen ? ' open' : '') + '><summary>' + (T.two ? '공급받는 자 사업자 정보' : '상대방 사업자 정보 (선택)') + '</summary><div class="row"><label class="fld"><span>대표자</span><input class="in" data-b="cust.ceo" value="' + esc(Q.cust.ceo) + '"></label><label class="fld"><span>사업자등록번호</span><input class="in" data-b="cust.bizNo" inputmode="numeric" value="' + esc(Q.cust.bizNo) + '" placeholder="000-00-00000"></label></div>' + (T.two ? '<div class="row"><label class="fld"><span>업태</span><input class="in" data-b="cust.bizType" value="' + esc(Q.cust.bizType || '') + '"></label><label class="fld"><span>종목</span><input class="in" data-b="cust.bizItem" value="' + esc(Q.cust.bizItem || '') + '"></label></div>' : '') + '<label class="fld"><span>' + (Q.type === 'order' ? '거래처 담당자' : '참조 (담당자)') + '</span><input class="in" data-b="cust.manager" value="' + esc(Q.cust.manager || '') + '" placeholder="예: 공무팀 박과장"></label>' + (!al('site') ? '<label class="fld"><span>주소</span><textarea class="in" rows="1" data-b="cust.address">' + esc(Q.cust.address) + '</textarea></label>' : '') + '</details>');
  h.push('<label class="fld"><span>건명 (무슨 일인지)</span><input class="in" data-b="title" value="' + esc(Q.title) + '" placeholder="' + (Q.type === 'order' ? '예: 12월 타일 자재 발주' : '예: 32평 아파트 욕실 리모델링') + '"></label>');
  if (al('site') && sh().site !== false) h.push('<label class="fld"><span>' + esc(T.place) + '</span><textarea class="in" rows="1" data-b="cust.address">' + esc(Q.cust.address) + '</textarea></label>');
  h.push('<div class="row"><label class="fld"><span>' + esc(T.date) + '</span><input class="in" type="date" data-b="date" value="' + esc(Q.date) + '"></label>' +
    (al('valid') ? '<label class="fld"><span>유효기간(일)</span><input class="in" inputmode="numeric" data-b="validDays" data-num value="' + esc(Q.validDays) + '"></label>' : '') +
    (al('due') ? '<label class="fld"><span>' + esc(T.due) + '</span><input class="in" type="date" data-b="due" value="' + esc(Q.due || '') + '"></label>' : '') + '</div>');
  h.push('</div>');
  // 품목
  h.push('<div class="card" id="items">' + itemsHTML() + '</div>');
  // 금액 조정
  h.push('<div class="card" id="adj">' + adjHTML() + '</div>');
  // 조건
  var ch = condHTML(); if (ch) h.push('<div class="card">' + ch + '</div>');
  // 사진
  if (al('photos') && sh().photos !== false) h.push('<div class="card" id="photos">' + photosHTML() + '</div>');
  h.push('<div class="card"><h2>합계</h2><div class="sum" data-k="sum"></div></div>');
  ed.innerHTML = h.join('');
  loadThumbs();
}

function itemsHTML(){
  var h = [], p = plan(), multi = sh().sections || p.sections.length > 1;
  h.push('<h2>품목<span class="sp"></span><button class="btn ghost sm" data-a="lib">' + ic('star') + '품목·묶음</button></h2>');
  if (Q.plans.length > 1 || Q.showPlans){
    h.push('<div class="tabs">' + Q.plans.map(function(pl, i){ return '<button data-plan="' + i + '" class="' + (i === (Q.plan || 0) ? 'on' : '') + '">' + esc(pl.name) + '</button>'; }).join('') + '<button data-a="addplan">+ 안 추가</button></div>');
    h.push('<div class="row" style="margin-bottom:8px"><input class="in" data-b="plans.' + (Q.plan || 0) + '.name" value="' + esc(p.name) + '" placeholder="안 이름"><button class="btn sm" style="flex:none" data-a="delplan">안 삭제</button></div>');
  }
  p.sections.forEach(function(sec, si){
    h.push('<div class="sec">');
    if (multi) h.push('<div class="sh"><input class="in" data-b="plans.' + (Q.plan || 0) + '.sections.' + si + '.name" value="' + esc(sec.name) + '" placeholder="구역 이름 (예: 자재비, 인건비, 거실)"><span class="muted" style="white-space:nowrap;font-size:13px" data-k="sec' + si + '"></span>' + (p.sections.length > 1 ? '<button class="ib" data-a="delsec" data-si="' + si + '" aria-label="구역 삭제">' + ic('trash') + '</button>' : '') + '</div>');
    sec.items.forEach(function(it, ii){ h.push(itemHTML(it, si, ii)); });
    h.push('<div class="add"><div class="search" style="position:relative"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg><input class="in" data-qa="' + si + '" placeholder="품목 검색 또는 새 품목 이름" autocomplete="off"><div class="sugg" data-sg="' + si + '" style="display:none;position:absolute;left:0;right:0;z-index:5"></div></div><button class="btn" data-a="additem" data-si="' + si + '" aria-label="품목 추가">' + ic('plus') + '</button><button class="btn" data-a="bundle" data-si="' + si + '" aria-label="묶음 넣기">' + ic('layers') + '</button></div>');
    h.push('</div>');
  });
  h.push('<div class="chips" style="margin-top:10px"><button class="chip" data-a="addsec">' + ic('plus') + '구역 나누기</button><button class="chip" data-a="addplan">' + ic('plus') + 'A/B안 만들기</button></div>');
  return h.join('');
}
function itemHTML(it, si, ii){
  var b = 'plans.' + (Q.plan || 0) + '.sections.' + si + '.items.' + ii + '.';
  var L = S.cfg.labels;
  var h = '<div class="it' + (it.opt && it.on === false ? ' off' : '') + (it._open ? ' open' : '') + '" data-it="' + si + '.' + ii + '">';
  h += '<div class="hd"><input class="nm" data-b="' + b + 'name" value="' + esc(it.name) + '" placeholder="' + esc(L.name) + ' 입력">';
  h += '<button class="ib" style="width:32px;height:32px" data-a="itmore" aria-label="자세히">' + ic(it._open ? 'up' : 'down') + '</button></div>';
  if (it.area){
    h += '<div class="ln" style="grid-template-columns:1fr 1fr 64px"><input class="in" inputmode="decimal" data-b="' + b + 'w" data-num value="' + esc(u.grp(it.w)) + '" placeholder="가로"><input class="in" inputmode="decimal" data-b="' + b + 'h" data-num value="' + esc(u.grp(it.h)) + '" placeholder="세로"><input class="in" inputmode="decimal" data-b="' + b + 'loss" data-num value="' + esc(it.loss || '') + '" placeholder="로스%"></div>';
  }
  h += '<div class="ln"><input class="in" inputmode="decimal" data-b="' + b + 'qty" data-num value="' + esc(u.grp(it.area && (num(it.w) || num(it.h)) ? BQ.itemQty(it) : it.qty)) + '" placeholder="' + esc(L.qty) + '"' + (it.area && (num(it.w) || num(it.h)) ? ' readonly' : '') + '><input class="in u" data-b="' + b + 'unit" value="' + esc(it.unit) + '" placeholder="' + esc(L.unit) + '"><input class="in" inputmode="numeric" data-b="' + b + 'price" data-num data-money value="' + (num(it.price) ? won(it.price) : '') + '" placeholder="' + esc(L.price) + '"></div>';
  h += '<div class="ft">' + (it.spec ? esc(it.spec) : '') + (it.opt ? ' <span class="badge b-sent">선택 항목</span>' : '') + '<span class="amt" data-amt="' + si + '.' + ii + '">' + won(BQ.itemAmt(it)) + '</span></div>';
  h += '<div class="more">';
  if (S.cfg.cols.spec !== false) h += '<label class="fld"><span>' + esc(L.spec) + '</span><input class="in" data-b="' + b + 'spec" value="' + esc(it.spec) + '"></label>';
  if (S.cfg.cols.note !== false) h += '<label class="fld"><span>' + esc(L.note) + '</span><input class="in" data-b="' + b + 'note" value="' + esc(it.note) + '"></label>';
  h += '<div class="tgl"><div class="m">치수로 계산 (가로×세로)<div class="hint">면적 품목: 치수와 로스율로 수량 자동 계산</div></div><label class="sw"><input type="checkbox" data-bc="' + b + 'area"' + (it.area ? ' checked' : '') + '><i></i></label></div>';
  h += '<div class="tgl"><div class="m">고객 선택 항목<div class="hint">고객이 견적 링크에서 넣고 뺄 수 있습니다</div></div><label class="sw"><input type="checkbox" data-bc="' + b + 'opt"' + (it.opt ? ' checked' : '') + '><i></i></label></div>';
  if (it.opt) h += '<div class="tgl"><div class="m">기본으로 포함</div><label class="sw"><input type="checkbox" data-bc="' + b + 'on"' + (it.on !== false ? ' checked' : '') + '><i></i></label></div>';
  h += '<div class="chips" style="margin-top:8px"><button class="chip" data-a="itsave">' + ic('star') + '품목으로 저장</button><button class="chip" data-a="itup">' + ic('up') + '위로</button><button class="chip" data-a="itdup">' + ic('dup') + '복제</button><button class="chip" data-a="itdel">' + ic('trash') + '삭제</button></div>';
  h += '</div></div>';
  return h;
}
function adjHTML(){
  var h = ['<h2>금액 조정</h2>'];
  h.push('<div class="fld"><span class="muted" style="font-size:13px">부가세</span><div class="seg" style="margin-top:4px">' + [['separate', '별도'], ['include', '포함'], ['exempt', '면세']].map(function(v){ return '<button data-vat="' + v[0] + '" class="' + (Q.vat === v[0] ? 'on' : '') + '">' + v[1] + '</button>'; }).join('') + '</div></div>');
  if (S.cfg.surcharges.length){
    h.push('<div class="fld"><span class="muted" style="font-size:13px">할증 (누르면 적용)</span><div class="chips" style="margin-top:4px">' + S.cfg.surcharges.map(function(s){ var on = (Q.surch || []).some(function(x){ return x.id === s.id; }); return '<button class="chip' + (on ? ' on' : '') + '" data-sur="' + s.id + '">' + esc(s.name) + ' ' + (s.type === 'pct' ? s.value + '%' : won(s.value) + '원') + '</button>'; }).join('') + '</div></div>');
  }
  h.push('<div class="fld"><span class="muted" style="font-size:13px">추가 비용</span><div class="chips" style="margin:4px 0">' + S.cfg.fees.map(function(f){ var on = (Q.fees || []).some(function(x){ return x.id === f.id; }); return '<button class="chip' + (on ? ' on' : '') + '" data-fee="' + f.id + '">' + esc(f.name) + '</button>'; }).join('') + '<button class="chip" data-a="addfee">' + ic('plus') + '직접 추가</button></div>');
  (Q.fees || []).forEach(function(f, i){ h.push('<div class="row" style="margin-top:6px"><input class="in" data-b="fees.' + i + '.name" value="' + esc(f.name) + '"><input class="in" inputmode="numeric" data-b="fees.' + i + '.value" data-num data-money value="' + won(f.value) + '" style="text-align:right"><button class="ib" style="flex:none" data-a="delfee" data-i="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>'); });
  h.push('</div>');
  h.push('<div class="fld"><span class="muted" style="font-size:13px">할인</span><div class="row" style="margin-top:4px"><div class="seg" style="flex:none;width:120px"><button data-dt="amt" class="' + (Q.disc.type !== 'pct' ? 'on' : '') + '">원</button><button data-dt="pct" class="' + (Q.disc.type === 'pct' ? 'on' : '') + '">%</button></div><input class="in" inputmode="numeric" data-b="disc.value" data-num' + (Q.disc.type !== 'pct' ? ' data-money' : '') + ' value="' + (num(Q.disc.value) ? (Q.disc.type === 'pct' ? Q.disc.value : won(Q.disc.value)) : '') + '" placeholder="0" style="text-align:right"></div></div>');
  if (sh().overhead){
    h.push('<div class="row"><label class="fld"><span>일반관리비 %</span><input class="in" inputmode="decimal" data-b="overhead" data-num value="' + esc(Q.overhead || '') + '"></label><label class="fld"><span>이윤 %</span><input class="in" inputmode="decimal" data-b="profit" data-num value="' + esc(Q.profit || '') + '"></label></div>');
  }
  h.push('<div class="fld"><span class="muted" style="font-size:13px">끝전 정리</span><div class="row" style="margin-top:4px"><select class="in" data-b="round" data-num>' + [[1, '안 함'], [10, '10원 단위'], [100, '100원 단위'], [1000, '1,000원 단위'], [10000, '1만원 단위']].map(function(o){ return '<option value="' + o[0] + '"' + (num(Q.round) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select><select class="in" data-b="roundMode"><option value="floor"' + (Q.roundMode !== 'round' ? ' selected' : '') + '>버림</option><option value="round"' + (Q.roundMode === 'round' ? ' selected' : '') + '>반올림</option></select></div></div>');
  return h.join('');
}
function condHTML(){
  var s = sh(), T = BQ.docT(Q), al = function(k){ return BQ.allow(Q, k); }, isQ = (Q.type || 'quote') === 'quote', h = [];
  function ta(path, label, ph){ return '<label class="fld"><span>' + label + '</span><textarea class="in" rows="1" data-b="' + path + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(u.getPath(Q, path) || '') + '</textarea></label>'; }
  if (al('period') && s.period !== false) h.push('<div class="row"><label class="fld"><span>착공 예정일</span><input class="in" type="date" data-b="period.start" value="' + esc(Q.period.start) + '"></label><label class="fld"><span>완료 예정일</span><input class="in" type="date" data-b="period.end" value="' + esc(Q.period.end) + '"></label></div><div class="row"><label class="fld"><span>작업 기간</span><input class="in" data-b="period.days" value="' + esc(Q.period.days) + '" placeholder="예: 5일"></label><label class="fld"><span>작업 인원</span><input class="in" data-b="period.workers" value="' + esc(Q.period.workers) + '" placeholder="예: 3명"></label></div>');
  if (al('payment') && s.payment !== false){
    if (isQ) h.push('<div class="row"><label class="fld"><span>계약금 %</span><input class="in" inputmode="numeric" data-b="pay.deposit" data-num value="' + esc(Q.pay.deposit) + '"></label><label class="fld"><span>중도금 %</span><input class="in" inputmode="numeric" data-b="pay.middle" data-num value="' + esc(Q.pay.middle) + '"></label><label class="fld"><span>잔금</span><input class="in" readonly data-k="balpct" value=""></label></div><div class="hint" data-k="paytxt" style="margin:-4px 0 10px"></div>');
    h.push(ta('pay.memo', isQ ? '결제 조건 메모' : '결제 조건', isQ ? '예: 잔금은 완료 확인 후 3일 이내' : (Q.type === 'order' ? '예: 납품 후 익월 말 현금 결제' : '예: 기한 내 계좌 이체')));
  }
  if (al('inspect')) h.push(ta('inspect', '검사 방법과 시기', '예: 납품 즉시 수량·외관 검사, 이상 시 3일 이내 통보'));
  if (al('warranty') && s.warranty !== false) h.push('<div class="row"><label class="fld" style="flex:.6"><span>하자보수 기간</span><input class="in" data-b="warranty.term" value="' + esc(Q.warranty.term) + '" placeholder="예: 1년"></label><div style="flex:1"></div></div>' + ta('warranty.scope', '하자보수 범위') + ta('warranty.excl', '하자보수 제외'));
  if (al('scope') && s.scope !== false){ h.push(ta('scopeIn', isQ ? '포함 사항' : '요구 사항', isQ ? '' : '예: 규격·색상 확인 후 납품, 파손분 교환')); if (isQ) h.push(ta('scopeOut', '제외 사항')); }
  if (al('materials') && s.materials) h.push(ta('materials', '자재 (등급·브랜드·고객 지급 여부)'));
  if (al('change') && s.change) h.push(ta('change', '추가·변경 공사 기준'));
  if (al('cancel') && s.cancel) h.push(ta('cancel', '취소·환불'));
  if (al('siteCond') && s.siteCond) h.push(ta('siteCond', '현장 여건 (주차·엘리베이터·소음)'));
  if (al('tax') && s.tax !== false) h.push(ta('tax', '증빙 (세금계산서·현금영수증)'));
  if (al('account') && s.account !== false) h.push('<div class="kvline"><span>입금 계좌</span><b>' + (S.cfg.company.account ? esc(S.cfg.company.account) : '<a href="#/settings">우리 회사에서 입력</a>') + '</b></div>');
  if (al('memo') && s.memo !== false) h.push(ta('memo', '특이사항'));
  if (!h.length) return '';
  return '<h2>' + esc(T.cond) + '<span class="sp"></span><button class="btn ghost sm" data-go="#/settings/form">항목 켜고 끄기</button></h2>' + h.join('');
}
function photosHTML(){
  var h = ['<h2>현장 사진<span class="sp"></span><span class="muted" style="font-size:13px">' + (Q.photos || []).length + '/12</span></h2><div class="photos">'];
  (Q.photos || []).forEach(function(p, i){ h.push('<div class="ph" data-pi="' + i + '"><img data-pid="' + p.id + '" alt="">' + (p.tag ? '<span class="tg">' + esc(p.tag) + '</span>' : '') + '<button class="x" data-a="phdel" data-i="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>'); });
  if ((Q.photos || []).length < 12) h.push('<label class="phadd">' + ic('camera') + '<span>사진 추가</span><input type="file" accept="image/*" multiple data-phadd hidden></label>');
  h.push('</div>');
  if ((Q.photos || []).length) h.push('<p class="hint">사진을 누르면 설명과 작업 전·후를 정할 수 있습니다. 위치정보는 자동으로 지워집니다.</p>');
  return h.join('');
}
function loadThumbs(){
  document.querySelectorAll('img[data-pid]').forEach(function(img){ BQ.IDB.get(img.dataset.pid).then(function(d){ if (d) img.src = d; }); });
}

function redraw(sel, fn){ var el = document.getElementById(sel); if (el){ el.innerHTML = fn(); } if (sel === 'photos') loadThumbs(); updateTotals(); }

function updateTotals(){
  if (!Q) return;
  var c = BQ.calc(Q), r = ui.root();
  var t = r.querySelector('[data-k=total]'); if (t) t.textContent = won(c.total) + '원';
  var v = r.querySelector('[data-k=vatlabel]'); if (v) v.textContent = Q.vat === 'include' ? '합계 (부가세 포함가)' : Q.vat === 'exempt' ? '합계 (면세)' : '합계 (공급가 ' + won(c.supply) + ' + 부가세)';
  c.secs.forEach(function(s, i){ var e = r.querySelector('[data-k=sec' + i + ']'); if (e) e.textContent = '소계 ' + won(s); });
  var sum = r.querySelector('[data-k=sum]');
  if (sum){
    var rows = [['품목 합계', c.items]];
    if (c.overhead) rows.push(['일반관리비', c.overhead]); if (c.profit) rows.push(['이윤', c.profit]);
    c.surchList.forEach(function(s){ rows.push([s.name, s.amt]); });
    (Q.fees || []).forEach(function(f){ if (num(f.value)) rows.push([f.name, num(f.value)]); });
    if (c.disc) rows.push(['할인', -c.disc]);
    rows.push(['공급가액', c.supply]); if (Q.vat !== 'exempt') rows.push(['부가세', c.vat]); if (c.adj) rows.push(['끝전 정리', c.adj]);
    sum.innerHTML = rows.map(function(x){ return '<span class="muted">' + esc(x[0]) + '</span><b>' + won(x[1]) + '</b>'; }).join('') + '<span class="tot">합계</span><b class="tot">' + won(c.total) + '원</b><span class="muted" style="grid-column:1/3;font-size:12.5px">일금 ' + u.korAmount(c.total) + '</span>';
  }
  var bp = r.querySelector('[data-k=balpct]'); if (bp) bp.value = (100 - num(Q.pay.deposit) - num(Q.pay.middle)) + '%';
  var pt = r.querySelector('[data-k=paytxt]'); if (pt) pt.textContent = '계약금 ' + won(c.pay.deposit) + (num(Q.pay.middle) ? ' · 중도금 ' + won(c.pay.middle) : '') + ' · 잔금 ' + won(c.pay.balance) + '원';
  plan().sections.forEach(function(sec, si){ sec.items.forEach(function(it, ii){ var a = r.querySelector('[data-amt="' + si + '.' + ii + '"]'); if (a) a.textContent = won(BQ.itemAmt(it)); }); });
}

function onInput(e){
  var t = e.target;
  if (t.dataset.b){
    var v = t.value;
    if (t.hasAttribute('data-money')){ var raw = v.replace(/[^0-9\-]/g, ''); var pos = t.value.length - t.selectionStart; t.value = raw ? won(raw) : ''; try { t.setSelectionRange(t.value.length - pos, t.value.length - pos); } catch (x){} v = num(raw); }
    else if (t.hasAttribute('data-num')) v = t.value === '' ? '' : num(t.value);
    if (Q.status === 'approved'){ return; }
    u.setPath(Q, t.dataset.b, v);
    if (/\.(w|h|loss)$/.test(t.dataset.b)){ var it = u.getPath(Q, t.dataset.b.replace(/\.(w|h|loss)$/, '')); var qi = t.closest('.it').querySelector('[data-b$=".qty"]'); if (qi) qi.value = u.grp(BQ.itemQty(it)); }
    touch(); updateTotals();
  } else if (t.dataset.qa != null){
    suggest(t);
  }
}
function onChange(e){
  var t = e.target;
  if (t.dataset.bc){ u.setPath(Q, t.dataset.bc, t.checked); touch(); redraw('items', itemsHTML); keepOpen(t.dataset.bc); }
  else if (t.dataset.phadd != null){ addPhotos(t.files); t.value = ''; }
  else if (t.dataset.b === 'cust.name'){ var c = S.customers.filter(function(x){ return x.name === t.value; })[0]; if (c){ Q.cust.phone = Q.cust.phone || c.phone || ''; Q.cust.email = Q.cust.email || c.email || ''; Q.cust.address = Q.cust.address || c.address || ''; touch(); drawAll(); updateTotals(); } }
}
function keepOpen(path){ var m = path.match(/sections\.(\d+)\.items\.(\d+)\./); if (m){ var it = plan().sections[+m[1]].items[+m[2]]; it._open = true; redraw('items', itemsHTML); } }

function itemAt(el){ var w = el.closest('[data-it]'); if (!w) return null; var p = w.dataset.it.split('.'); return { si: +p[0], ii: +p[1], list: plan().sections[+p[0]].items }; }

function onClick(e){
  var t = e.target.closest('[data-a],[data-type],[data-plan],[data-vat],[data-sur],[data-fee],[data-dt],[data-go],[data-pick],[data-pi]'); if (!t) return;
  var d = t.dataset;
  if (d.go){ ui.go(d.go); return; }
  if (d.a === 'pdf' || d.a === 'img'){ exportFile(d.a); return; }
  if (Q.status === 'approved' && ['preview', 'send', 'menu'].indexOf(d.a) < 0){ readonlyNotice(); return; }
  if (d.pick != null){ var si = +t.closest('[data-sg]').dataset.sg; pickSuggestion(si, d.pick); return; }
  if (d.type){ if (d.type === (Q.type || 'quote') || Q.status !== 'draft' || Q.share) return; setType(Q, d.type); touch(); BQ.saveQuotes(); editor(Q.id); return; }
  if (d.plan != null){ Q.plan = +d.plan; touch(); redraw('items', itemsHTML); return; }
  if (d.vat){ Q.vat = d.vat; touch(); redraw('adj', adjHTML); return; }
  if (d.dt){ Q.disc.type = d.dt; Q.disc.value = 0; touch(); redraw('adj', adjHTML); return; }
  if (d.sur){ var s = S.cfg.surcharges.filter(function(x){ return x.id === d.sur; })[0]; var has = Q.surch.some(function(x){ return x.id === d.sur; }); Q.surch = has ? Q.surch.filter(function(x){ return x.id !== d.sur; }) : Q.surch.concat([u.clone(s)]); touch(); redraw('adj', adjHTML); return; }
  if (d.fee){ var f = S.cfg.fees.filter(function(x){ return x.id === d.fee; })[0]; var hf = Q.fees.some(function(x){ return x.id === d.fee; }); Q.fees = hf ? Q.fees.filter(function(x){ return x.id !== d.fee; }) : Q.fees.concat([u.clone(f)]); touch(); redraw('adj', adjHTML); return; }
  if (d.pi != null && !e.target.closest('[data-a]')){ photoSheet(+d.pi); return; }
  var a = d.a, p = plan(), x;
  switch (a){
    case 'additem': addItem(+d.si); break;
    case 'bundle': bundleSheet(+d.si); break;
    case 'lib': ui.go('#/lib'); break;
    case 'addsec': p.sections.push({ name: '', items: [BQ.newItem()] }); S.cfg.show.sections = true; BQ.saveCfg(); if (p.sections.length === 2 && !p.sections[0].name) p.sections[0].name = '자재비'; touch(); redraw('items', itemsHTML); break;
    case 'delsec': ui.confirm('이 구역과 안의 품목을 지울까요?', '지우기').then(function(ok){ if (!ok) return; p.sections.splice(+d.si, 1); touch(); redraw('items', itemsHTML); }); break;
    case 'addplan': Q.showPlans = true; var np = u.clone(p); np.name = String.fromCharCode(65 + Q.plans.length) + '안'; if (Q.plans.length === 1 && Q.plans[0].name === '기본안') Q.plans[0].name = 'A안'; np.sections.forEach(function(s){ s.items.forEach(function(i){ i.id = u.uid(8); }); }); Q.plans.push(np); Q.plan = Q.plans.length - 1; touch(); redraw('items', itemsHTML); BQ.toast(np.name + '을 만들었습니다. 품목·수량을 바꿔 보세요.'); break;
    case 'delplan': if (Q.plans.length < 2){ Q.showPlans = false; redraw('items', itemsHTML); break; } ui.confirm(p.name + '을 지울까요?', '지우기').then(function(ok){ if (!ok) return; Q.plans.splice(Q.plan || 0, 1); Q.plan = 0; touch(); redraw('items', itemsHTML); }); break;
    case 'itmore': x = itemAt(t); x.list[x.ii]._open = !x.list[x.ii]._open; redraw('items', itemsHTML); break;
    case 'itdel': x = itemAt(t); x.list.splice(x.ii, 1); if (!x.list.length) x.list.push(BQ.newItem()); touch(); redraw('items', itemsHTML); break;
    case 'itdup': x = itemAt(t); var cp = u.clone(x.list[x.ii]); cp.id = u.uid(8); cp._open = false; x.list.splice(x.ii + 1, 0, cp); touch(); redraw('items', itemsHTML); break;
    case 'itup': x = itemAt(t); if (x.ii > 0){ var tmp = x.list[x.ii - 1]; x.list[x.ii - 1] = x.list[x.ii]; x.list[x.ii] = tmp; touch(); redraw('items', itemsHTML); } break;
    case 'itsave': x = itemAt(t); saveToLib(x.list[x.ii]); break;
    case 'addfee': Q.fees.push({ id: u.uid(6), name: '추가 비용', value: 0 }); touch(); redraw('adj', adjHTML); break;
    case 'delfee': Q.fees.splice(+d.i, 1); touch(); redraw('adj', adjHTML); break;
    case 'phdel': var ph = Q.photos.splice(+d.i, 1)[0]; if (ph) BQ.IDB.del(ph.id); touch(); redraw('photos', photosHTML); break;
    case 'preview': flushCustomer(); ui.go('#/q/' + Q.id + '/view'); break;
    case 'send': flushCustomer(); sendSheet(); break;
    case 'menu': menuSheet(); break;
  }
}

function addItem(si, src){
  var list = plan().sections[si].items;
  var last = list[list.length - 1];
  if (last && !last.name && !num(last.price)) list.pop();
  var it = BQ.newItem(src || {}); list.push(it);
  if (src && src.id){ var li = S.lib.items.filter(function(x){ return x.id === src.id; })[0]; if (li){ li.used = (li.used || 0) + 1; li.last = Date.now(); BQ.saveLib(); } }
  touch(); redraw('items', itemsHTML);
  var el = document.querySelector('[data-it="' + si + '.' + (list.length - 1) + '"] ' + (src ? '[data-b$=".qty"]' : '.nm'));
  if (el){ el.focus(); el.select && el.select(); }
}
function suggest(input){
  var si = +input.dataset.qa, box = document.querySelector('[data-sg="' + si + '"]'), v = input.value.trim();
  var items = S.lib.items.slice();
  var res = v ? items.filter(function(i){ return match(i.name + ' ' + (i.cat || '') + ' ' + (i.spec || ''), v); }) : items.filter(function(i){ return i.fav; }).concat(items.filter(function(i){ return !i.fav && i.used; }).sort(function(a, b){ return (b.last || 0) - (a.last || 0); }).slice(0, 5));
  var h = res.slice(0, 12).map(function(i){ return '<button data-pick="' + i.id + '">' + (i.fav ? '<span class="star">' + '★' + '</span>' : '') + '<span>' + esc(i.name) + (i.spec ? ' <span class="muted">' + esc(i.spec) + '</span>' : '') + '</span><span class="p">' + won(i.price) + '/' + esc(i.unit) + '</span></button>'; });
  if (v) h.push('<button data-pick="__new">' + ic('plus') + '<span>"' + esc(v) + '" 새 품목으로 추가</span></button>');
  box.innerHTML = h.join(''); box.style.display = h.length ? 'block' : 'none';
}
function match(text, q){
  text = text.toLowerCase(); q = q.toLowerCase();
  if (text.indexOf(q) >= 0) return true;
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  if (/^[ㄱ-ㅎ]+$/.test(q)){ var ch = ''; for (var i = 0; i < text.length; i++){ var c = text.charCodeAt(i) - 0xAC00; ch += (c >= 0 && c < 11172) ? CHO[Math.floor(c / 588)] : text[i]; } return ch.indexOf(q) >= 0; }
  return false;
}
function pickSuggestion(si, id){
  var input = document.querySelector('[data-qa="' + si + '"]'), v = input ? input.value.trim() : '';
  if (id === '__new') addItem(si, { name: v });
  else { var li = S.lib.items.filter(function(x){ return x.id === id; })[0]; addItem(si, li); }
}
document.addEventListener('click', function(e){ if (!e.target.closest('.add')) document.querySelectorAll('.sugg').forEach(function(b){ b.style.display = 'none'; }); });
document.addEventListener('focusin', function(e){ if (e.target.dataset && e.target.dataset.qa != null) suggest(e.target); if (e.target.matches && e.target.matches('input[data-num]:not([readonly])')) { var t = e.target; setTimeout(function(){ try { t.select(); } catch (x) {} }, 0); } });
document.addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target.dataset && e.target.dataset.qa != null){ e.preventDefault(); var v = e.target.value.trim(); if (v){ var si = +e.target.dataset.qa; var ex = S.lib.items.filter(function(i){ return i.name === v; })[0]; addItem(si, ex || { name: v }); } } });

function saveToLib(it){
  if (!it.name){ BQ.toast('품명을 먼저 입력하세요'); return; }
  var ex = S.lib.items.filter(function(x){ return x.name === it.name && (x.spec || '') === (it.spec || ''); })[0];
  if (ex){ ex.price = num(it.price); ex.unit = it.unit; ex.area = !!it.area; ex.fav = true; }
  else S.lib.items.push({ id: u.uid(8), name: it.name, spec: it.spec, unit: it.unit, price: num(it.price), cat: '', fav: true, area: !!it.area });
  BQ.saveLib(); BQ.toast('"' + it.name + '" 품목을 즐겨찾기에 저장했습니다');
}
function bundleSheet(si){
  var b = S.lib.bundles;
  ui.sheet('<h3>묶음 넣기</h3>' + (b.length ? b.map(function(x, i){ var tot = x.items.reduce(function(s, it){ return s + num(it.qty) * num(it.price); }, 0); return '<button class="opt" data-bi="' + i + '"><span class="ico">' + ic('layers') + '</span><span style="flex:1">' + esc(x.name) + '<small>품목 ' + x.items.length + '개 · ' + won(tot) + '원</small></span></button>'; }).join('') : '<div class="empty">저장한 묶음이 없습니다.</div>') +
    '<button class="btn full" style="margin-top:10px" data-save>지금 품목들을 묶음으로 저장</button>', function(el, close){
    el.onclick = function(e){
      var t = e.target.closest('[data-bi]');
      if (t){ var bd = b[+t.dataset.bi], list = plan().sections[si].items; if (list.length === 1 && !list[0].name) list.pop(); bd.items.forEach(function(it){ list.push(BQ.newItem(it)); list[list.length - 1].qty = it.qty; }); touch(); close(); redraw('items', itemsHTML); BQ.toast('"' + bd.name + '" 묶음을 넣었습니다. 수량·규격만 고치세요.'); }
      if (e.target.closest('[data-save]')){ close(); ui.prompt('묶음 이름', Q.title || '', '예: 욕실 기본').then(function(n){ if (!n) return; var its = []; plan().sections.forEach(function(s){ s.items.forEach(function(it){ if (it.name) its.push({ name: it.name, spec: it.spec, unit: it.unit, price: num(it.price), qty: BQ.itemQty(it), area: !!it.area }); }); }); S.lib.bundles.push({ id: u.uid(8), name: n, items: its }); BQ.saveLib(); BQ.toast('묶음을 저장했습니다'); }); }
    };
  });
}

/* ---------- 사진 ---------- */
function addPhotos(files){
  var arr = Array.prototype.slice.call(files || [], 0, 12 - Q.photos.length);
  if (!arr.length) return;
  BQ.toast('사진 ' + arr.length + '장을 줄이는 중…');
  var chain = Promise.resolve();
  arr.forEach(function(f){ chain = chain.then(function(){ return BQ.shrinkImage(f, 1280, 0.7).then(function(d){ var id = 'p' + u.uid(10); return BQ.IDB.put(id, d).then(function(){ Q.photos.push({ id: id, cap: '', tag: '' }); }); }); }); });
  chain.then(function(){ touch(); redraw('photos', photosHTML); }, function(e){ BQ.toast(e.message); });
}
function photoSheet(i){
  var p = Q.photos[i]; if (!p) return;
  ui.sheet('<h3>사진 설명</h3><div class="seg" style="margin-bottom:10px">' + ['', '작업 전', '작업 중', '작업 후'].map(function(t){ return '<button data-t="' + t + '" class="' + ((p.tag || '') === t ? 'on' : '') + '">' + (t || '구분 없음') + '</button>'; }).join('') + '</div><input class="in" data-c value="' + esc(p.cap) + '" placeholder="예: 욕실 바닥 누수 흔적"><div class="row" style="margin-top:12px"><button class="btn" data-l>앞으로</button><button class="btn pri" data-ok>확인</button></div>', function(el, close){
    el.onclick = function(e){
      var t = e.target.closest('[data-t]'); if (t){ p.tag = t.dataset.t; el.querySelectorAll('[data-t]').forEach(function(b){ b.classList.toggle('on', b === t); }); }
      if (e.target.closest('[data-l]') && i > 0){ Q.photos.splice(i - 1, 0, Q.photos.splice(i, 1)[0]); touch(); close(); redraw('photos', photosHTML); }
      if (e.target.closest('[data-ok]')){ p.cap = el.querySelector('[data-c]').value; touch(); close(); redraw('photos', photosHTML); }
    };
  });
}

function flushCustomer(){
  if (!Q.cust.name) return;
  var ex = S.customers.filter(function(c){ return c.name === Q.cust.name; })[0];
  if (ex){ ex.phone = Q.cust.phone; ex.email = Q.cust.email; ex.address = Q.cust.address; }
  else S.customers.push({ name: Q.cust.name, phone: Q.cust.phone, email: Q.cust.email, address: Q.cust.address });
  BQ.LS.set('customers', S.customers.slice(-300));
}

/* 서식 바꾸기: 번호 앞자리와 서식별 기본값만 바꿉니다 */
function setType(q, type){
  q.type = type;
  q.no = q.no.replace(/^[A-Z]+-/, BQ.DOCS[type].pre + '-');
  if (type !== 'quote') q.validDays = 0; else if (!q.validDays) q.validDays = S.cfg.def.validDays;
}
/* 다른 서류로 옮기기 (원본은 그대로) */
function copyDoc(src, type){
  var n = u.clone(src), ch = src.status === 'approved' && src.share && src.share.resp && src.share.resp.choice;
  n.id = u.uid(10); n.type = type; n.status = 'draft'; n.share = null; n.ver = 1; n.created = n.updated = Date.now(); n.date = u.today(); n.due = n.due || '';
  if (ch){ // 고객이 고른 안·선택 항목만 남깁니다
    n.plans = [u.clone(src.plans[ch.plan || 0] || src.plans[0])]; n.plan = 0; n.showPlans = false;
    n.plans[0].sections.forEach(function(sc){ sc.items = sc.items.filter(function(it){ return !it.opt || (ch.opt && ch.opt[it.id] != null ? ch.opt[it.id] : it.on !== false); }); sc.items.forEach(function(it){ it.opt = false; it.on = true; }); });
  }
  n.from = src.no; setType(n, type); n.no = BQ.nextNo(type);
  (n.photos || []).forEach(function(p){ var nid = 'p' + u.uid(10); BQ.IDB.get(p.id).then(function(d){ if (d) BQ.IDB.put(nid, d); }); p.id = nid; });
  S.quotes.push(n); BQ.saveQuotes(); return n;
}
function convSheet(){
  var cur = Q.type || 'quote';
  ui.sheet('<h3>다른 서류로 만들기</h3><p class="hint" style="margin:-6px 0 10px">' + (Q.status === 'approved' ? '고객이 고른 안과 선택 항목 기준으로 옮깁니다. ' : '') + '원본 ' + BQ.docT(Q).name + '는 그대로 남습니다.</p>' + BQ.DOC_ORDER.filter(function(k){ return k !== cur; }).map(function(k){ var T = BQ.DOCS[k]; return '<button class="opt" data-cv="' + k + '"><span class="ico">' + ic('d_' + k) + '</span><span style="flex:1">' + T.name + '<small>' + T.desc + '</small></span></button>'; }).join(''), function(el, close){
    el.onclick = function(e){ var t = e.target.closest('[data-cv]'); if (!t) return; close(); var n = copyDoc(Q, t.dataset.cv); ui.go('#/q/' + n.id); BQ.toast(BQ.DOCS[t.dataset.cv].name + '를 만들었습니다. 날짜와 내용을 확인하세요.'); };
  });
}
function menuSheet(){
  ui.sheet('<h3>' + esc(Q.no) + '</h3>' +
    '<button class="opt" data-m="conv"><span class="ico">' + ic('swap') + '</span><span>다른 서류로 만들기<small>거래처·품목·금액을 그대로 옮겨 발주서·명세서·청구서 등으로</small></span></button>' +
    '<button class="opt" data-m="dup"><span class="ico">' + ic('dup') + '</span><span>복제해서 새로 쓰기<small>비슷한 건을 빠르게</small></span></button>' +
    '<button class="opt" data-m="bundle"><span class="ico">' + ic('layers') + '</span><span>품목 전체를 묶음으로 저장</span></button>' +
    '<button class="opt" data-m="del"><span class="ico">' + ic('trash') + '</span><span>' + BQ.docT(Q).name + ' 삭제<small>이 휴대폰에서 지웁니다</small></span></button>', function(el, close){
    el.onclick = function(e){
      var m = e.target.closest('[data-m]'); if (!m) return; close();
      if (m.dataset.m === 'dup'){ var n = copyDoc(Q, Q.type || 'quote'); ui.go('#/q/' + n.id); BQ.toast('복제했습니다'); }
      if (m.dataset.m === 'conv') convSheet();
      if (m.dataset.m === 'bundle') bundleSheet(0);
      if (m.dataset.m === 'del') ui.confirm('이 ' + BQ.docT(Q).name + '를 지울까요?', '지우기').then(function(ok){ if (!ok) return; (Q.photos || []).forEach(function(p){ BQ.IDB.del(p.id); }); S.quotes = S.quotes.filter(function(x){ return x.id !== Q.id; }); BQ.saveQuotes(); ui.go('#/'); });
    };
  });
}

/* ================= 미리보기 ================= */
function photoMap(q){
  var out = {}; return Promise.all((q.photos || []).map(function(p){ return BQ.IDB.get(p.id).then(function(d){ if (d) out[p.id] = d; }); })).then(function(){ return out; });
}
function preview(id){
  Q = findQ(id); if (!Q){ ui.go('#/'); return; }
  var r = ui.root();
  r.innerHTML = ui.top('미리보기', { back: true }) + '<div class="wrap"><div id="pv"></div></div><div class="bar"><div class="in2"><button class="btn" data-a="pdf">' + ic('pdf') + 'PDF</button><button class="btn" data-a="img">' + ic('image') + '이미지</button><button class="btn pri" style="flex:1" data-a="send">' + ic('share') + '보내기</button></div></div>';
  photoMap(Q).then(function(ph){ BQ.doc.mount(document.getElementById('pv'), BQ.doc.html(Q, S.cfg, { photos: ph })); });
  r.onclick = function(e){ var t = e.target.closest('[data-a]'); if (!t) return; if (t.dataset.a === 'send') sendSheet(); else exportFile(t.dataset.a); };
  r.oninput = r.onchange = null;
}
function exportFile(kind){
  BQ.toast(kind === 'pdf' ? 'PDF를 만드는 중…' : '이미지를 만드는 중…');
  return photoMap(Q).then(function(ph){
    var html = BQ.doc.html(Q, S.cfg, { photos: ph });
    var dn = BQ.docT(Q).name, name = dn + '_' + (u.bare(Q.cust.name) || '') + '_' + Q.no;
    return (kind === 'pdf' ? BQ.doc.toPDF(html) : BQ.doc.toImage(html)).then(function(b){ return BQ.doc.share(b, name + (kind === 'pdf' ? '.pdf' : '.jpg'), dn); });
  }).then(function(){ markSent('file'); }, function(e){ BQ.toast('만들지 못했습니다: ' + e.message); });
}
function markSent(ch){ var old = Q.updated; if (Q.status === 'draft'){ Q.status = 'sent'; Q.sentAt = Date.now(); } Q.sentVia = ch; touch(); keepSig(old); }

/* ================= 보내기 ================= */
function sendSheet(){
  if (!Q.cust.name){ BQ.toast(BQ.docT(Q).youLbl.replace(/ \(.*\)/, '') + ' 이름을 먼저 넣어 주세요'); return; }
  var c = BQ.calc(Q);
  ui.sheet('<h3>보내기 · ' + won(c.total) + '원</h3>' +
    (BQ.DEMO ? '<p class="hint" style="margin:-4px 0 12px">체험판: 링크를 받는 분 화면에는 공급자가 <b>바로 견적</b>으로 보입니다. 내 휴대폰으로 보내 승인까지 해 보세요.</p>' : '') +
    '<button class="opt" data-s="link"><span class="ico">' + ic('share') + '</span><span style="flex:1">카카오톡·문자로 링크 보내기<small>상대방이 휴대폰으로 보고 바로 ' + BQ.docT(Q).done + '합니다 (30일 보관)</small></span></button>' +
    '<button class="opt" data-s="pdf"><span class="ico">' + ic('pdf') + '</span><span style="flex:1">PDF로 보내기<small>A4 ' + BQ.docT(Q).name + ' 파일</small></span></button>' +
    '<button class="opt" data-s="img"><span class="ico">' + ic('image') + '</span><span style="flex:1">이미지로 보내기<small>카톡 대화창에서 바로 보이는 한 장</small></span></button>' +
    '<button class="opt" data-s="text"><span class="ico">' + ic('copy') + '</span><span style="flex:1">내용 복사<small>품목·합계를 글자로 복사해 붙여 넣기</small></span></button>' +
    (Q.cust.phone ? '<button class="opt" data-s="sms"><span class="ico">' + ic('sms') + '</span><span style="flex:1">' + esc(Q.cust.phone) + '로 문자<small>문자 앱에 링크가 담겨 열립니다</small></span></button>' : '') +
    (Q.cust.email ? '<button class="opt" data-s="mail"><span class="ico">' + ic('mail') + '</span><span style="flex:1">이메일로 보내기<small>메일 앱에 링크가 담겨 열립니다</small></span></button>' : '') +
    '<label class="tgl" style="margin-top:6px"><span class="m">링크에 비밀번호 걸기<span class="hint" style="display:block">숫자 4자리 이상, 고객에게 따로 알려 주세요</span></span><span class="sw"><input type="checkbox" data-pwon><i></i></span></label><input class="in" data-pw inputmode="numeric" placeholder="비밀번호" style="display:none">', function(el, close){
    var pwOn = el.querySelector('[data-pwon]'), pw = el.querySelector('[data-pw]');
    pwOn.onchange = function(){ pw.style.display = pwOn.checked ? 'block' : 'none'; if (pwOn.checked) pw.focus(); };
    if (BQ.GAS) ensureLink('', true, true); /* 고르는 동안 링크를 미리 만들어 둠 */
    el.onclick = function(e){
      var s = e.target.closest('[data-s]'); if (!s) return;
      var k = s.dataset.s;
      if (pwOn.checked && pw.value.length < 4 && ['link', 'sms', 'mail'].indexOf(k) >= 0){ BQ.toast('비밀번호를 4자리 이상 넣어 주세요'); return; }
      close(); flushCustomer();
      if (k === 'pdf' || k === 'img') return exportFile(k);
      if (k === 'text') return ensureLink(pwOn.checked ? pw.value : '', true).then(function(link){ var txt = BQ.doc.text(Q, S.cfg, link); return ui.copy(txt).then(function(){ markSent('text'); BQ.toast('복사했습니다. 카톡이나 문자에 붙여 넣으세요.'); }); });
      var t0 = Date.now();
      ensureLink(pwOn.checked ? pw.value : '').then(function(link){
        if (!link) return;
        var dn = BQ.docT(Q).name, msg = (S.cfg.company.name ? '[' + S.cfg.company.name + '] ' : '') + (u.bare(Q.cust.name) || '') + ' 님, ' + dn + '를 보내드립니다.\n' + (Q.title ? Q.title + '\n' : '') + BQ.docT(Q).sum.replace(' 금액', '') + ' ' + won(c.total) + '원\n' + link + (pwOn.checked ? '\n(비밀번호는 따로 안내드립니다)' : '');
        if (k === 'sms'){ location.href = 'sms:' + Q.cust.phone.replace(/[^0-9]/g, '') + (/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?') + 'body=' + encodeURIComponent(msg); markSent('sms'); return; }
        if (k === 'mail'){ location.href = 'mailto:' + Q.cust.email + '?subject=' + encodeURIComponent('[' + dn + '] ' + (Q.title || Q.no)) + '&body=' + encodeURIComponent(msg); markSent('mail'); return; }
        var cp = function(){ ui.copy(msg).then(function(){ markSent('copy'); BQ.toast('링크와 안내문을 복사했습니다. 카톡에 붙여 넣으세요.'); }); };
        var go = function(){ if (navigator.share) navigator.share({ title: dn, text: msg }).then(function(){ markSent('share'); }, function(er){ if (er && er.name === 'NotAllowedError') ready(); }); else cp(); };
        var ready = function(){ ui.sheet('<h3>' + ic('check') + ' 링크가 준비됐습니다</h3><p class="hint" style="margin:-4px 0 12px;word-break:break-all">' + esc(link) + '</p><button class="btn pri full" data-go>' + ic('share') + '카카오톡·문자로 보내기</button><button class="btn full" style="margin-top:8px" data-cp>' + ic('copy') + '링크와 안내문 복사</button>', function(el2, close2){ el2.querySelector('[data-go]').onclick = function(){ close2(); go(); }; el2.querySelector('[data-cp]').onclick = function(){ close2(); cp(); }; }); };
        if (navigator.share && Date.now() - t0 > 2500) ready(); else go();
      });
    };
  });
}
/* 견적을 서버에 올려 고객용 링크를 만듭니다 */
var LK = {};
/* 서류 시각이 바뀌어도(보냄 표시 등) 내용이 그대로면 만든 링크를 계속 씀 */
function keepSig(old){ if (Q.share && Q.share.sig){ try { var s = JSON.parse(Q.share.sig); if (s[0] === old){ s[0] = Q.updated; Q.share.sig = JSON.stringify(s); } } catch (x){} } }
function ensureLink(pw, quiet, pre){
  if (!BQ.GAS){ if (!quiet) BQ.toast('링크 서버가 준비되지 않았습니다. PDF로 보내 주세요.'); return Promise.resolve(''); }
  var sig = JSON.stringify([Q.updated, pw]);
  if (Q.share && Q.share.sig === sig && Q.share.id) return Promise.resolve(linkOf(Q.share.id));
  if (!pre) BQ.toast('링크를 만드는 중…');
  if (LK.p && LK.sig === sig) return pre ? LK.p : LK.p.then(function(l){ return l || ensureLink(pw, quiet); });
  var lp = photoMap(Q).then(function(ph){
    var pub = u.clone(Q); delete pub.share; delete pub.showPlans;
    pub.plans.forEach(function(p){ p.sections.forEach(function(s){ s.items.forEach(function(i){ delete i._open; delete i.libId; }); }); });
    var kc = S.cfg.card, co = u.clone(S.cfg.company);
    var cfg = { company: co, labels: S.cfg.labels, cols: S.cfg.cols, show: S.cfg.show, card: { cid: BQ.MODE === 'biz' ? '' : (kc.cid || ''), link: BQ.MODE === 'biz' && kc.cid ? BQ.SITE : '', name: kc.name, title: kc.title, photo: kc.photo } };
    if (BQ.DEMO){ var dm = BQ.card.DEMO; cfg.company = u.clone(dm.c); cfg.card = { cid: '', link: BQ.SITE, name: dm.k.name, title: dm.k.title, photo: dm.k.photo || '' }; cfg.demo = 1; }
    var photos = (Q.photos || []).map(function(p){ return { id: p.id, data: ph[p.id] || '' }; }).filter(function(p){ return p.data; });
    return BQ.api('share', { sid: Q.share && Q.share.id || '', owner: S.ownerKey, pw: pw || '', quote: pub, cfg: cfg, photoIds: photos.map(function(p){ return p.id; }) }).then(function(r){
      var chain = Promise.resolve();
      (r.need || []).forEach(function(pid){ var p = photos.filter(function(x){ return x.id === pid; })[0]; if (p) chain = chain.then(function(){ return BQ.api('photo', { sid: r.id, owner: S.ownerKey, pid: pid, data: p.data }); }); });
      return chain.then(function(){
        if (Q.share && Q.share.id && Q.share.id === r.id && Q.status !== 'draft' && Q.share.sig) Q.ver = (Q.ver || 1) + (r.bumped ? 1 : 0);
        Q.share = { id: r.id, sig: sig, at: Date.now(), exp: r.exp, pw: !!pw };
        if (!pre && (Q.status === 'draft' || Q.status === 'change')) Q.status = 'sent';
        var old = Q.updated; touch(); keepSig(old); BQ.saveQuotes();
        return linkOf(r.id);
      });
    });
  }).catch(function(e){ if (!pre) BQ.toast('링크를 만들지 못했습니다: ' + e.message); return ''; });
  LK = { sig: sig, p: lp }; lp.then(function(){ if (LK.p === lp) LK = {}; });
  return lp;
}
function linkOf(id){ return BQ.SITE.replace(/\/?$/, '/') + '#v=' + id; }

BQ.screens = BQ.screens || {};
BQ.screens.blank = blank;
/* ---------- 블로그 글 (빈 양식 무료 내려받기) ----------
   글 본문의 <div class="bq-dl" data-type="quote"></div> 자리에 서식 미리보기, 줄 수 조절, 인쇄, PDF, 이미지를 붙인다 */
function dlWidget(el, type){
  if (!BQ.DOCS[type]) type = 'quote';
  var nm = BQ.DOCS[type].name, mode = BQ.LS.get('pmode', 'blank') === 'field' ? 'field' : 'blank', pad = null;
  el.innerHTML = '<div class="dlw"><div class="seg dmode" role="tablist"><button data-pm="field" role="tab">' + ic('list') + '항목으로 작성</button><button data-pm="blank" role="tab">' + ic('edit') + '빈 양식에 작성</button></div>' +
    '<div class="pf"></div>' + padTools() + '<div class="dlw-pv"></div>' +
    '<div class="dlw-b"><button class="btn pri" data-a="bpdf">' + ic('pdf') + 'PDF 내려받기</button><button class="btn" data-a="bshare">' + ic('share') + '공유</button><button class="btn" data-a="bimg">' + ic('image') + '이미지</button><button class="btn" data-a="bprint">' + ic('print') + '인쇄</button></div></div>';
  var w = el.firstChild, pv = el.querySelector('.dlw-pv'), form = el.querySelector('.pf');
  function setMode(m){
    mode = m; BQ.LS.set('pmode', m); w.classList.toggle('pf-on', m === 'field');
    w.querySelectorAll('[data-pm]').forEach(function(b){ var on = b.dataset.pm === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    pv.classList.remove('dzoom');
    if (m === 'field'){ pad = fieldPad(form, pv, type); return; }
    form.innerHTML = '';
    pad = fillPad(pv, type, function(n){ var b = el.querySelector('[data-rows]'); if (b) b.textContent = n; });
    pad.onzoom = function(z){ var l = el.querySelector('[data-zl]'); if (l) l.textContent = z ? '한눈에' : '크게'; };
  }
  setMode(mode);
  el.onclick = function(e){
    var p = e.target.closest('[data-pm]'); if (p){ if (p.dataset.pm !== mode) setMode(p.dataset.pm); return; }
    var t = e.target.closest('[data-a]'); if (!t) return;
    if (pad.act && pad.act(t.dataset.a, t)) return;
    if (BQ.track && /^b(pdf|img|print)$/.test(t.dataset.a)) BQ.track((mode === 'field' ? 'field_' : 'blank_') + t.dataset.a);
    padAct(t.dataset.a, pad, t, mode === 'field' ? nm : nm + ' 양식', function(bl, fn){ BQ.doc.download(bl, fn); });
  };
  el.redraw = function(){ pad.draw(); };
}
/* 글 안의 항목 입력: 받는 분·품목을 칸에 쓰면 오른쪽(아래) 서식이 바로 바뀜. 쓴 내용은 이 기기에 임시 저장 */
function fieldPad(form, pv, type){
  var key = 'pfield_' + type, co0 = S.cfg.company || {}, F = { type: type };
  var st = BQ.LS.get(key, null);
  function blankItem(){ return { name: '', spec: '', qty: '1', unit: '식', price: '' }; }
  if (!st || !st.items) st = { cust: '', title: '', date: u.today(), vat: S.cfg.def.vat || 'separate', memo: '', items: [blankItem(), blankItem(), blankItem()], co: { name: co0.name || '', ceo: co0.ceo || '', bizNo: co0.bizNo || '', phone: co0.phone || co0.mobile || '', address: co0.address || '' } };
  var q = blankQ(type); q.no = q.no.replace(/-000$/, '-001');
  function save(){ BQ.LS.set(key, st); }
  F.html = function(){
    q.cust.name = st.cust; q.title = st.title; q.date = st.date || u.today(); q.vat = st.vat; q.memo = st.memo;
    q.plans[0].sections[0].items = st.items.map(function(x){ return BQ.newItem({ name: x.name, spec: x.spec, qty: num(x.qty), unit: x.unit, price: num(x.price) }); });
    var cfg = u.clone(S.cfg); cfg.company = Object.assign({}, cfg.company, st.co);
    return BQ.doc.html(q, cfg);
  };
  F.draw = function(){ BQ.doc.mount(pv, F.html()); };
  function inp(lbl, k, v, attr){ return '<label class="fld"><span>' + lbl + '</span><input class="in" ' + k + ' value="' + esc(v || '') + '"' + (attr || '') + '></label>'; }
  function row(x, i){
    return '<div class="pf-it" data-i="' + i + '"><input class="in" data-k="name" placeholder="품명" aria-label="품명" value="' + esc(x.name) + '"><input class="in" data-k="spec" placeholder="규격" aria-label="규격" value="' + esc(x.spec) + '">' +
      '<button class="ib" data-a="pfdel" aria-label="품목 빼기">' + ic('minus') + '</button>' +
      '<input class="in" data-k="qty" inputmode="decimal" placeholder="수량" aria-label="수량" value="' + esc(x.qty) + '"><input class="in" data-k="unit" placeholder="단위" aria-label="단위" value="' + esc(x.unit) + '"><input class="in" data-k="price" inputmode="numeric" placeholder="단가" aria-label="단가" value="' + esc(x.price) + '"></div>';
  }
  function paint(){
    var T = BQ.docT(q);
    form.innerHTML = '<div class="pf-g">' + inp(T.youLbl || '받는 분', 'data-f="cust"', st.cust) + inp('건명', 'data-f="title"', st.title) + inp(T.date || '작성일', 'data-f="date"', st.date, ' type="date"') +
      '<label class="fld"><span>부가세</span><select class="in" data-f="vat">' + [['separate', '별도'], ['include', '포함'], ['exempt', '면세']].map(function(o){ return '<option value="' + o[0] + '"' + (st.vat === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="pf-h"><b>품목</b><span class="sp"></span><button class="btn sm" data-a="pfadd">' + ic('plus') + '품목 추가</button></div>' +
      '<div class="pf-items">' + st.items.map(row).join('') + '</div>' +
      '<label class="fld" style="margin-top:12px"><span>' + (type === 'quote' ? '특기사항' : '비고') + '</span><textarea class="in" rows="2" data-f="memo" style="height:auto;padding:10px 12px">' + esc(st.memo) + '</textarea></label>' +
      '<details class="pf-co"><summary>공급자 정보 (우리 업체)</summary><div class="pf-g">' + inp('상호', 'data-c="name"', st.co.name) + inp('대표자', 'data-c="ceo"', st.co.ceo) + inp('사업자등록번호', 'data-c="bizNo"', st.co.bizNo, ' inputmode="numeric"') + inp('연락처', 'data-c="phone"', st.co.phone, ' inputmode="tel"') + '</div>' + inp('사업장 주소', 'data-c="address"', st.co.address) + '</details>' +
      '<div class="pf-foot"><span class="hint" style="margin:0">쓴 내용은 이 기기에만 임시 저장됩니다</span><span class="sp"></span><button class="btn ghost sm" data-a="pfclear">' + ic('undo') + '모두 지우기</button></div>';
  }
  form.oninput = function(e){
    var t = e.target, it = t.closest('.pf-it');
    if (it && t.dataset.k) st.items[+it.dataset.i][t.dataset.k] = t.value;
    else if (t.dataset.f) st[t.dataset.f] = t.value;
    else if (t.dataset.c) st.co[t.dataset.c] = t.value;
    else return;
    save(); clearTimeout(F.t); F.t = setTimeout(F.draw, 250);
  };
  form.onchange = form.oninput;
  F.act = function(a, t){
    if (a === 'pfadd'){ st.items.push(blankItem()); save(); paint(); F.draw(); var l = form.querySelectorAll('.pf-it [data-k="name"]'); if (l.length) l[l.length - 1].focus(); return true; }
    if (a === 'pfdel'){ var i = +t.closest('.pf-it').dataset.i; if (st.items.length > 1) st.items.splice(i, 1); else st.items[0] = blankItem(); save(); paint(); F.draw(); return true; }
    if (a === 'pfclear'){ ui.confirm('항목에 쓴 내용을 모두 지울까요?', '지우기').then(function(ok){ if (!ok) return; BQ.LS.del(key); var n = fieldPad(form, pv, type); F.html = n.html; F.draw = n.draw; F.act = n.act; }); return true; }
    return false;
  };
  paint(); F.draw();
  return F;
}
function postMode(top){
  top.style.minHeight = '0'; top.style.padding = '0';
  /* 블로그가 글 본문을 그려 주지 않으면 글 피드에서 이 주소의 글을 찾아 그림 */
  var blog = document.getElementById('bq-blog');
  if (blog && !blog.querySelector('.post-body')){
    top.innerHTML = '';
    fetch('/feeds/posts/default?alt=json&max-results=150').then(function(r){ return r.json(); }).then(function(j){
      var here = location.pathname, e = ((j.feed || {}).entry || []).filter(function(x){ return (x.link || []).some(function(l){ return l.rel === 'alternate' && l.href.replace(/^https?:\/\/[^\/]+/, '') === here; }); })[0];
      if (!e) return;
      blog.innerHTML = '<article class="post"><h1 class="post-title"></h1><div class="post-body"></div></article>';
      blog.querySelector('.post-title').textContent = e.title.$t;
      blog.querySelector('.post-body').innerHTML = (e.content || e.summary || {}).$t || '';
      postMode(top);
    }).catch(function(){});
    return;
  }
  /* 글 제목을 페이지 제목(h1)으로: 블로그 기본 글 틀은 h3 */
  var pt = document.querySelector('#bq-blog .post-title');
  if (pt && pt.tagName !== 'H1'){ var h1 = document.createElement('h1'); h1.className = pt.className; h1.innerHTML = pt.innerHTML; pt.parentNode.replaceChild(h1, pt); }
  top.innerHTML = '<header class="pm-top"><a class="pm-logo" href="/">바로 견적</a><span class="pm-sp"></span><a class="btn sm" href="/">무료로 써 보기</a></header>';
  document.querySelectorAll('#bq-blog .bq-dl').forEach(function(el){ dlWidget(el, el.getAttribute('data-type')); });
  var blog = document.getElementById('bq-blog');
  var f = document.createElement('footer'); f.className = 'pm-foot';
  f.innerHTML = '<a href="/">바로 견적</a><span>현장 업체용 모바일 명함과 서류 7종</span><span class="pm-mk">제작 <a href="https://www.decisionlabx.com" target="_blank" rel="noopener"><b>디씨젼랩</b></a></span>';
  if (blog && blog.parentNode) blog.parentNode.insertBefore(f, blog.nextSibling);
}
BQ.postMode = postMode;
/* 받는 분이 여는 빈 양식 화면 (#/form/종류): 미리보기, 칸 채우기, PDF·이미지·인쇄·엑셀·한글·워드 */
function formView(type){
  if (!BQ.DOCS[type]) type = 'quote';
  var nm = BQ.DOCS[type].name, co = (BQ.DEMO && BQ.card && BQ.card.DEMO ? BQ.card.DEMO.c : S.cfg.company) || {}, r = ui.root();
  document.title = nm + ' 양식';
  r.innerHTML = ui.top(nm + ' 양식', {}) + '<div class="wrap"><h2 style="font-size:20px;margin:16px 2px 4px">' + esc(nm) + ' 양식</h2><p class="hint" style="margin:0 2px 4px">' + (co.name ? esc(co.name) + '에서 보낸 양식입니다. ' : '') + '칸을 눌러 바로 쓰고, PDF·이미지로 저장하거나 엑셀·한글·워드 파일로 받을 수 있습니다.</p><div class="bq-dl"></div>' +
    (BQ.DEMO ? '<a href="' + esc(BQ.SITE) + '" style="display:block;margin:12px 0 24px;padding:14px 16px;border-radius:14px;background:#f3efe7;border:1px solid #e3dac8;color:#1d3448;text-decoration:none;font-size:13px;line-height:1.55"><b style="display:block;font-size:14.5px">바로 견적으로 만든 양식입니다</b>견적서를 현장에서 쓰고 링크로 보내는 모바일 견적 사이트 · 우리 업체용 만들기 →</a>' : '') + '</div>';
  dlWidget(r.querySelector('.bq-dl'), type);
}
BQ.screens.form = formView;
ui.addCSS('.pm-top{position:sticky;top:0;z-index:10;display:flex;align-items:center;gap:12px;max-width:760px;margin:0 auto;padding:12px 20px;background:rgba(247,244,238,.94);backdrop-filter:blur(8px)}.pm-logo{font-weight:600;font-size:17px;color:var(--ink);text-decoration:none}.pm-sp{flex:1}' +
  '.dlw{margin:16px 0 8px;padding:16px;border-radius:16px;background:#efe9df}.dlw .blankrows{margin-bottom:12px}.dlw-pv{background:#fff;border-radius:8px;overflow:hidden}.dlw-b{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dlw-b .btn{flex:1;min-width:120px;height:48px}' +
  '.dlw>.dmode{margin-bottom:12px;background:#e2d9c8}.pf{display:none;margin:0 0 12px;padding:14px;border-radius:12px;background:var(--card)}.dlw.pf-on .pf{display:block}.dlw.pf-on .blankrows{display:none}.pf-g{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}.pf .fld{margin-bottom:10px;min-width:0}.pf .fld>span{font-size:13.5px;margin-bottom:4px}.pf-h{display:flex;align-items:center;gap:8px;margin:4px 0 6px}.pf-h b{font-weight:600;font-size:15px}.pf-h .sp,.pf-foot .sp{flex:1}.pf-it{display:grid;grid-template-columns:1fr 1fr 1fr 40px;gap:6px;padding:8px 0;border-top:1px solid var(--line2)}.pf-it [data-k=name],.pf-it [data-k=price]{grid-column:span 2}.pf-it .in{height:42px;min-width:0}.pf-it .ib{height:42px}.pf-co{margin-top:4px;border-top:1px solid var(--line2);padding-top:6px}.pf-co summary{cursor:pointer;font-size:14px;font-weight:500;color:var(--ink2);padding:6px 0}.pf-co[open] summary{margin-bottom:6px}.pf-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}@media (max-width:380px){.pf-g{grid-template-columns:1fr}}' +
  '.pm-foot{max-width:760px;margin:0 auto;padding:24px 20px 48px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--sub)}.pm-foot a{color:var(--ink);text-decoration:none;font-weight:500}.pm-mk{margin-left:auto}.pm-mk b{font-size:15px}');
BQ.screens.home = home; BQ.screens.editor = editor; BQ.screens.preview = preview; BQ.screens.docs = docs; BQ.screens.newDoc = newPage;
BQ.refreshStatus = refreshStatus;
})();

/* 바로 견적 - 품목·묶음, 우리 회사 설정, 백업 */
(function(){
'use strict';
var BQ = window.BQ, S = BQ.S, u = BQ.u, ui = BQ.ui, esc = u.esc, won = u.won, num = u.num, ic = ui.ic;

/* ================= 품목 · 묶음 ================= */
var TB = 'lib';
function lib(tab){ TB = '';
  tab = tab || 'items';
  var h = [ui.top('', { nav: 'lib' }), '<div class="wrap"><div class="pg-h"><h2>품목 · 묶음</h2></div>'];
  h.push('<div class="seg" style="margin-bottom:12px"><button data-t="items" class="' + (tab === 'items' ? 'on' : '') + '">품목 ' + S.lib.items.length + '</button><button data-t="bundles" class="' + (tab === 'bundles' ? 'on' : '') + '">묶음 ' + S.lib.bundles.length + '</button></div>');
  if (tab === 'items'){
    h.push('<div class="card"><p class="hint" style="margin:0 0 10px">자주 쓰는 품목을 저장해 두면 견적서에서 검색(초성 검색 가능)으로 바로 넣고 수량만 입력하면 됩니다. 별표 품목은 맨 위에 뜹니다.</p><button class="btn pri full" data-a="new">' + ic('plus') + '품목 추가</button></div>');
    var cats = {}; S.lib.items.forEach(function(i){ var c = i.cat || '기타'; (cats[c] = cats[c] || []).push(i); });
    Object.keys(cats).sort().forEach(function(c){
      h.push('<div class="card"><h2>' + esc(c) + '</h2><div class="list">');
      cats[c].forEach(function(i){ h.push('<div class="li" data-e="' + i.id + '"><button class="ib" data-fav="' + i.id + '" aria-label="즐겨찾기" style="color:' + (i.fav ? '#c9a227' : '#b7bfc8') + '">' + ic('star') + '</button><div class="m"><div class="t">' + esc(i.name) + '</div><div class="s">' + esc(i.spec || '') + (i.area ? ' · 치수 계산' : '') + '</div></div><div class="r">' + won(i.price) + '<span class="muted" style="font-weight:400">/' + esc(i.unit) + '</span></div></div>'); });
      h.push('</div></div>');
    });
  } else {
    h.push('<div class="card"><p class="hint" style="margin:0">묶음은 여러 품목을 한 번에 넣는 세트입니다. 견적서 품목 칸 옆의 묶음 버튼으로 넣거나, 견적서 더보기에서 지금 품목을 묶음으로 저장하세요.</p></div>');
    if (!S.lib.bundles.length) h.push('<div class="empty">저장한 묶음이 없습니다.</div>');
    S.lib.bundles.forEach(function(b, bi){
      var tot = b.items.reduce(function(s, it){ return s + num(it.qty) * num(it.price); }, 0);
      h.push('<div class="card"><h2>' + esc(b.name) + '<span class="sp"></span><button class="ib" data-rb="' + bi + '" aria-label="이름 바꾸기">' + ic('edit') + '</button><button class="ib" data-db="' + bi + '" aria-label="삭제">' + ic('trash') + '</button></h2><div class="sum">' + b.items.map(function(it){ return '<span>' + esc(it.name) + ' <span class="muted">' + num(it.qty) + esc(it.unit || '') + '</span></span><b>' + won(num(it.qty) * num(it.price)) + '</b>'; }).join('') + '<span class="tot">합계</span><b class="tot">' + won(tot) + '</b></div></div>');
    });
  }
  h.push('</div>');
  h.push(ui.tabbar(TB)); var r = ui.root(); r.innerHTML = h.join('');
  r.oninput = r.onchange = null;
  r.onclick = function(e){
    var t = e.target.closest('[data-t],[data-a],[data-fav],[data-e],[data-db],[data-rb]'); if (!t) return;
    var d = t.dataset;
    if (d.t) return lib(d.t);
    if (d.fav){ var it = S.lib.items.filter(function(x){ return x.id === d.fav; })[0]; it.fav = !it.fav; BQ.saveLib(); return lib('items'); }
    if (d.a === 'new') return itemSheet(null);
    if (d.e) return itemSheet(S.lib.items.filter(function(x){ return x.id === d.e; })[0]);
    if (d.db) return ui.confirm('이 묶음을 지울까요?', '지우기').then(function(ok){ if (ok){ S.lib.bundles.splice(+d.db, 1); BQ.saveLib(); lib('bundles'); } });
    if (d.rb) return ui.prompt('묶음 이름', S.lib.bundles[+d.rb].name).then(function(n){ if (n){ S.lib.bundles[+d.rb].name = n; BQ.saveLib(); lib('bundles'); } });
  };
}
function itemSheet(it){
  var isNew = !it; it = it || { id: u.uid(8), name: '', spec: '', unit: '식', price: 0, cat: '', fav: true, area: false };
  var cats = {}; S.lib.items.forEach(function(i){ if (i.cat) cats[i.cat] = 1; });
  ui.sheet('<h3>' + (isNew ? '품목 추가' : '품목 고치기') + '</h3>' +
    '<label class="fld"><span>품명</span><input class="in" data-f="name" value="' + esc(it.name) + '"></label>' +
    '<div class="row"><label class="fld"><span>규격</span><input class="in" data-f="spec" value="' + esc(it.spec) + '"></label><label class="fld" style="flex:.5"><span>단위</span><input class="in" data-f="unit" value="' + esc(it.unit) + '"></label></div>' +
    '<div class="row"><label class="fld"><span>기본 단가(원)</span><input class="in" inputmode="numeric" data-f="price" value="' + (num(it.price) ? won(it.price) : '') + '"></label><label class="fld"><span>분류</span><input class="in" data-f="cat" list="bq-cats" value="' + esc(it.cat) + '"></label></div>' +
    '<datalist id="bq-cats">' + Object.keys(cats).map(function(c){ return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' +
    '<div class="tgl"><div class="m">치수로 계산 (가로×세로)</div><label class="sw"><input type="checkbox" data-f="area"' + (it.area ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="tgl"><div class="m">즐겨찾기</div><label class="sw"><input type="checkbox" data-f="fav"' + (it.fav ? ' checked' : '') + '><i></i></label></div>' +
    '<div class="row" style="margin-top:12px">' + (isNew ? '' : '<button class="btn" data-del>삭제</button>') + '<button class="btn pri" data-ok>저장</button></div>', function(el, close){
    var pr = el.querySelector('[data-f=price]'); pr.oninput = function(){ var v = pr.value.replace(/[^0-9]/g, ''); pr.value = v ? won(v) : ''; };
    el.onclick = function(e){
      if (e.target.closest('[data-ok]')){
        el.querySelectorAll('[data-f]').forEach(function(i){ var k = i.dataset.f; it[k] = i.type === 'checkbox' ? i.checked : (k === 'price' ? num(i.value) : i.value.trim()); });
        if (!it.name){ BQ.toast('품명을 넣어 주세요'); return; }
        if (isNew) S.lib.items.push(it); BQ.saveLib(); close(); lib('items');
      }
      if (e.target.closest('[data-del]')){ S.lib.items = S.lib.items.filter(function(x){ return x.id !== it.id; }); BQ.saveLib(); close(); lib('items'); }
    };
  });
}

/* ================= 우리 회사 · 설정 ================= */
function settings(tab){ TB = 'settings';
  tab = tab || 'company';
  var c = S.cfg.company, h = [ui.top('', { nav: 'settings' }), '<div class="wrap"><div class="pg-h"><h2>설정</h2><span class="sp"></span><a class="btn sm" href="#/card">' + ic('idcard') + '내 명함 꾸미기</a></div>'];
  h.push('<div class="tabs">' + [['company', '회사 정보'], ['form', '양식·항목'], ['money', '할증·비용'], ['def', '기본값'], ['backup', '백업']].map(function(t){ return '<button data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>');
  if (tab === 'company'){
    h.push('<div class="card"><h2>공급자 정보</h2><p class="hint" style="margin:-6px 0 12px">모든 서류의 공급자(발주처·청구인) 칸에 들어갑니다. 비워 둔 칸은 서류에 나오지 않습니다. 이 휴대폰에만 저장됩니다.</p>');
    function cf(k, label, attr, ph){ return '<label class="fld"><span>' + label + '</span><input class="in" data-c="' + k + '" value="' + esc(c[k] || '') + '"' + (attr || '') + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; }
    function ct(k, label, ph){ return '<label class="fld"><span>' + label + '</span><textarea class="in" rows="1" data-c="' + k + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(c[k] || '') + '</textarea></label>'; }
    h.push(cf('name', '상호 (회사 이름)', '', '예: 바로인테리어'));
    h.push('<div class="row">' + cf('ceo', '대표자') + cf('bizNo', '사업자등록번호', ' inputmode="numeric" data-bizno', '000-00-00000') + '</div>');
    h.push('<div class="row">' + cf('bizType', '업태', '', '예: 건설업') + cf('bizItem', '종목', '', '예: 실내건축') + '</div>');
    h.push(ct('address', '사업장 주소'));
    h.push('<div class="row">' + cf('phone', '대표 전화', ' inputmode="tel"') + cf('mobile', '휴대폰', ' inputmode="tel"') + '</div>');
    h.push('<div class="row">' + cf('fax', '팩스', ' inputmode="tel"') + cf('email', '이메일', ' inputmode="email"') + '</div>');
    h.push(cf('manager', '담당자', '', '예: 김현장 실장 010-0000-0000'));
    h.push(ct('account', '입금 계좌 (은행·계좌번호·예금주)', '예: 국민 000000-00-000000 (예금주 홍길동)'));
    h.push('</div>');
    h.push('<div class="card"><h2>로고 · 도장</h2><div class="row">');
    h.push(imgBox('logo', '로고', c.logo)); h.push(imgBox('seal', '도장', c.seal));
    h.push('</div><button class="btn full" style="margin-top:10px" data-a="mkseal">' + ic('stamp') + '대표자 이름으로 도장 만들기</button><p class="hint">도장은 배경이 투명한 PNG가 좋습니다. 사진으로 찍은 도장도 됩니다.</p></div>');
    h.push('<div class="card"><h2>대표색</h2><div class="chips">' + ['#24425f', '#2f2a24', '#1f5a5a', '#3f5a3c', '#8a3b12', '#9a6a1f', '#6b3e5e'].map(function(col){ return '<button class="chip' + (c.color === col ? ' on' : '') + '" data-col="' + col + '" aria-label="' + col + '"><span class="swc" style="background:' + col + '"></span>' + (c.color === col ? ic('check') : '') + '</button>'; }).join('') + '<input type="color" data-colpick value="' + esc(c.color) + '" style="width:44px;height:34px;border:1px solid var(--line);border-radius:17px;padding:2px;background:#fff"></div></div>');
  }
  if (tab === 'form'){
    var L = S.cfg.labels, sh = S.cfg.show, cols = S.cfg.cols;
    h.push('<div class="card"><h2>품목 표 칸 이름</h2><p class="hint" style="margin:-6px 0 10px">업종에 맞는 말로 바꾸세요. 예: 품명 → 작업 내용, 규격 → 사양</p><div class="row">' + ['name', 'spec', 'qty'].map(function(k){ return '<label class="fld"><span>' + BQ.DEFAULT_CFG.labels[k] + '</span><input class="in" data-l="' + k + '" value="' + esc(L[k]) + '"></label>'; }).join('') + '</div><div class="row">' + ['unit', 'price', 'note'].map(function(k){ return '<label class="fld"><span>' + BQ.DEFAULT_CFG.labels[k] + '</span><input class="in" data-l="' + k + '" value="' + esc(L[k]) + '"></label>'; }).join('') + '</div>');
    [['spec', '규격 칸 보이기'], ['unit', '단위 칸 보이기'], ['note', '비고 칸 보이기']].forEach(function(r){ h.push(tg('cols.' + r[0], r[1], cols[r[0]] !== false)); });
    h.push('</div><div class="card"><h2>서류에 넣을 항목</h2><p class="hint" style="margin:-6px 0 10px">견적서 기준입니다. 발주서·거래명세서 등은 서식에 맞는 항목만 자동으로 나옵니다.</p>');
    [['site', '현장 주소'], ['sections', '구역 나누기 (자재비·인건비 등 소계)'], ['period', '작업 기간·인원'], ['payment', '결제 조건 (계약금·중도금·잔금)'], ['account', '입금 계좌'], ['tax', '증빙 (세금계산서·현금영수증)'], ['warranty', '하자보수 기간·범위'], ['scope', '포함·제외 사항'], ['materials', '자재 (등급·브랜드·고객 지급)'], ['change', '추가·변경 공사 기준'], ['cancel', '취소·환불 규정'], ['siteCond', '현장 여건 (주차·엘리베이터·소음)'], ['overhead', '일반관리비·이윤 %'], ['photos', '현장 사진'], ['korean', '한글 금액 (일금 ○○원정)'], ['memo', '특이사항']].forEach(function(r){ h.push(tg('show.' + r[0], r[1], r[0] === 'sections' || r[0] === 'materials' || r[0] === 'change' || r[0] === 'cancel' || r[0] === 'siteCond' || r[0] === 'overhead' ? !!sh[r[0]] : sh[r[0]] !== false)); });
    h.push('</div>');
  }
  if (tab === 'money'){
    h.push('<div class="card"><h2>할증 규칙</h2><p class="hint" style="margin:-6px 0 10px">견적서에서 칩을 누르면 바로 붙습니다. %는 품목 합계 기준입니다.</p>');
    S.cfg.surcharges.forEach(function(s, i){ h.push('<div class="row" style="margin-bottom:6px"><input class="in" data-s="' + i + '.name" value="' + esc(s.name) + '"><select class="in" data-s="' + i + '.type" style="flex:.45"><option value="pct"' + (s.type === 'pct' ? ' selected' : '') + '>%</option><option value="amt"' + (s.type === 'amt' ? ' selected' : '') + '>원</option></select><input class="in" inputmode="numeric" data-s="' + i + '.value" value="' + esc(s.value) + '" style="flex:.6;text-align:right"><button class="ib" style="flex:none" data-a="dels" data-i="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>'); });
    h.push('<button class="btn sm" data-a="adds">' + ic('plus') + '할증 추가</button></div>');
    h.push('<div class="card"><h2>추가 비용 (자주 붙는 비용)</h2>');
    S.cfg.fees.forEach(function(f, i){ h.push('<div class="row" style="margin-bottom:6px"><input class="in" data-fe="' + i + '.name" value="' + esc(f.name) + '"><input class="in" inputmode="numeric" data-fe="' + i + '.value" value="' + esc(f.value) + '" style="text-align:right"><button class="ib" style="flex:none" data-a="delf" data-i="' + i + '" aria-label="삭제">' + ic('x') + '</button></div>'); });
    h.push('<button class="btn sm" data-a="addf">' + ic('plus') + '비용 추가</button></div>');
  }
  if (tab === 'def'){
    var d = S.cfg.def;
    h.push('<div class="card"><h2>새 서류 기본값</h2>');
    h.push('<div class="row"><label class="fld"><span>유효기간(일)</span><input class="in" inputmode="numeric" data-d="validDays" data-n value="' + esc(d.validDays) + '"></label><label class="fld"><span>부가세</span><select class="in" data-d="vat"><option value="separate"' + (d.vat === 'separate' ? ' selected' : '') + '>별도</option><option value="include"' + (d.vat === 'include' ? ' selected' : '') + '>포함</option><option value="exempt"' + (d.vat === 'exempt' ? ' selected' : '') + '>면세</option></select></label></div>');
    h.push('<div class="row"><label class="fld"><span>계약금 %</span><input class="in" inputmode="numeric" data-d="deposit" data-n value="' + esc(d.deposit) + '"></label><label class="fld"><span>중도금 %</span><input class="in" inputmode="numeric" data-d="middle" data-n value="' + esc(d.middle) + '"></label></div>');
    h.push('<label class="fld"><span>결제 조건 메모</span><textarea class="in" rows="1" data-d="payMemo">' + esc(d.payMemo) + '</textarea></label>');
    h.push('<label class="fld"><span>하자보수 기간</span><input class="in" data-d="warranty" value="' + esc(d.warranty) + '"></label><label class="fld"><span>하자보수 범위</span><textarea class="in" rows="1" data-d="warrantyScope">' + esc(d.warrantyScope) + '</textarea></label>');
    h.push('<label class="fld"><span>하자보수 제외</span><textarea class="in" rows="1" data-d="warrantyExcl">' + esc(d.warrantyExcl) + '</textarea></label>');
    [['scopeIn', '포함 사항'], ['scopeOut', '제외 사항'], ['materials', '자재'], ['change', '추가·변경 공사 기준'], ['cancel', '취소·환불'], ['siteCond', '현장 여건'], ['tax', '증빙'], ['memo', '특이사항']].forEach(function(f){ h.push('<label class="fld"><span>' + f[1] + '</span><textarea class="in" rows="1" data-d="' + f[0] + '">' + esc(d[f[0]]) + '</textarea></label>'); });
    h.push('<div class="row"><label class="fld"><span>끝전 정리</span><select class="in" data-d="round" data-n>' + [[1, '안 함'], [10, '10원'], [100, '100원'], [1000, '1,000원'], [10000, '1만원']].map(function(o){ return '<option value="' + o[0] + '"' + (num(d.round) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label><label class="fld"><span>방식</span><select class="in" data-d="roundMode"><option value="floor"' + (d.roundMode !== 'round' ? ' selected' : '') + '>버림</option><option value="round"' + (d.roundMode === 'round' ? ' selected' : '') + '>반올림</option></select></label></div>');
    h.push('<div class="row"><label class="fld"><span>일반관리비 %</span><input class="in" inputmode="decimal" data-d="overhead" data-n value="' + esc(d.overhead) + '"></label><label class="fld"><span>이윤 %</span><input class="in" inputmode="decimal" data-d="profit" data-n value="' + esc(d.profit) + '"></label></div>');
    h.push('<p class="hint">새로 만드는 견적서부터 적용됩니다.</p></div>');
  }
  if (tab === 'backup'){
    h.push('<div class="card"><h2>백업 · 옮기기</h2><p class="hint" style="margin:-6px 0 12px">가입 없이 쓰는 대신 데이터가 이 휴대폰 브라우저에 저장됩니다. 기기를 바꾸거나 브라우저 데이터를 지우기 전에 백업 파일을 받아 두세요. 받은 파일을 새 기기에서 불러오면 그대로 옮겨집니다.</p>');
    h.push('<button class="btn pri full" data-a="export">' + ic('download') + '백업 파일 받기</button><label class="btn full" style="margin-top:8px">' + ic('upload') + '백업 파일 불러오기<input type="file" accept=".json,application/json" data-import hidden></label>');
    h.push('<p class="hint">서류 ' + S.quotes.length + '건 · 품목 ' + S.lib.items.length + '개 · 묶음 ' + S.lib.bundles.length + '개 · 거래처 ' + S.customers.length + '곳</p></div>');
  }
  h.push('</div>');
  h.push(ui.tabbar(TB)); var r = ui.root(); r.innerHTML = h.join('');
  r.onclick = function(e){
    var t = e.target.closest('[data-t],[data-a],[data-col]'); if (!t) return;
    var dd = t.dataset;
    if (dd.t) return ui.go('#/settings/' + dd.t);
    if (dd.col){ c.color = dd.col; BQ.saveCfg(); ui.setColor(c.color); return settings('company'); }
    switch (dd.a){
      case 'mkseal': makeSeal(); break;
      case 'clrimg': c[dd.k] = ''; BQ.saveCfg(); settings('company'); break;
      case 'adds': S.cfg.surcharges.push({ id: 's' + u.uid(5), name: '새 할증', type: 'pct', value: 10 }); BQ.saveCfg(); settings('money'); break;
      case 'dels': S.cfg.surcharges.splice(+dd.i, 1); BQ.saveCfg(); settings('money'); break;
      case 'addf': S.cfg.fees.push({ id: 'f' + u.uid(5), name: '새 비용', value: 0 }); BQ.saveCfg(); settings('money'); break;
      case 'delf': S.cfg.fees.splice(+dd.i, 1); BQ.saveCfg(); settings('money'); break;
      case 'export': exportBackup(); break;
    }
  };
  r.oninput = function(e){
    var t = e.target, d = t.dataset;
    if (d.c){ if (d.bizno != null){ var dg = t.value.replace(/[^0-9]/g, '').slice(0, 10); var fm = dg.length > 5 ? dg.slice(0, 3) + '-' + dg.slice(3, 5) + '-' + dg.slice(5) : dg.length > 3 ? dg.slice(0, 3) + '-' + dg.slice(3) : dg; if (fm !== t.value) t.value = fm; } c[d.c] = t.value; }
    else if (d.l){ S.cfg.labels[d.l] = t.value; }
    else if (d.s){ var p = d.s.split('.'); S.cfg.surcharges[+p[0]][p[1]] = p[1] === 'value' ? num(t.value) : t.value; }
    else if (d.fe){ var q = d.fe.split('.'); S.cfg.fees[+q[0]][q[1]] = q[1] === 'value' ? num(t.value) : t.value; }
    else if (d.d){ S.cfg.def[d.d] = d.n != null ? num(t.value) : t.value; }
    else if (t.dataset.colpick != null){ c.color = t.value; ui.setColor(c.color); }
    else return;
    clearTimeout(settings.t); settings.t = setTimeout(BQ.saveCfg, 300);
  };
  r.onchange = function(e){
    var t = e.target, d = t.dataset;
    if (d.tg){ u.setPath(S.cfg, d.tg, t.checked); BQ.saveCfg(); }
    if (d.img){ var f = t.files[0]; if (!f) return; BQ.shrinkImage(f, 480, 0.9, 'image/png').then(function(data){ c[d.img] = data; BQ.saveCfg(); settings('company'); }); }
    if (d.import != null){ importBackup(t.files[0]); }
    if (t.matches('select')) r.oninput(e);
  };
}
function tg(path, label, on){ return '<div class="tgl"><div class="m">' + esc(label) + '</div><label class="sw"><input type="checkbox" data-tg="' + path + '"' + (on ? ' checked' : '') + '><i></i></label></div>'; }
function imgBox(k, label, src){
  return '<div><div style="font-size:13px;color:var(--sub);margin-bottom:4px">' + label + '</div><label class="phadd" style="aspect-ratio:auto;height:110px;background:#fafbfc">' + (src ? '<img src="' + src + '" style="max-width:90%;max-height:96px">' : ic('upload') + '<span>' + label + ' 올리기</span>') + '<input type="file" accept="image/*" data-img="' + k + '" hidden></label>' + (src ? '<button class="btn ghost sm" data-a="clrimg" data-k="' + k + '">지우기</button>' : '') + '</div>';
}
/* 원형 도장 만들기 */
function makeSeal(){
  var name = (S.cfg.company.ceo || '').trim() || (S.cfg.company.name || '').trim();
  if (!name){ BQ.toast('대표자 이름을 먼저 넣어 주세요'); return; }
  var c = document.createElement('canvas'); c.width = c.height = 240; var x = c.getContext('2d');
  var red = '#d21f1f';
  x.strokeStyle = red; x.fillStyle = red; x.lineWidth = 12;
  x.beginPath(); x.arc(120, 120, 106, 0, Math.PI * 2); x.stroke();
  var t = name.length > 4 ? name.slice(0, 4) : name;
  var chars = (t + (t.length === 2 ? '인' : t.length === 3 ? '인' : '')).split('');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  if (chars.length <= 2){ x.font = '800 80px "Noto Serif KR",serif'; x.fillText(chars.join(''), 120, 124); }
  else {
    x.font = '800 68px "Noto Serif KR",serif';
    var pos = chars.length === 3 ? [[120, 74], [80, 160], [160, 160]] : [[160, 80], [160, 164], [80, 80], [80, 164]];
    chars.forEach(function(ch, i){ x.fillText(ch, pos[i][0], pos[i][1]); });
  }
  S.cfg.company.seal = c.toDataURL('image/png'); BQ.saveCfg(); BQ.toast('도장을 만들었습니다'); settings('company');
}
function exportBackup(){
  var ids = []; S.quotes.forEach(function(q){ (q.photos || []).forEach(function(p){ ids.push(p.id); }); });
  (S.cfg.card.gallery || []).forEach(function(id){ ids.push('cg_' + id); });
  var photos = {};
  Promise.all(ids.map(function(id){ return BQ.IDB.get(id).then(function(d){ if (d) photos[id] = d; }); })).then(function(){
    var data = { app: 'baroquote', v: 2, at: new Date().toISOString(), cfg: S.cfg, lib: S.lib, quotes: S.quotes, customers: S.customers, owner: S.ownerKey, admin: S.admin || '', inbox: S.inbox.map(function(r){ var x = u.clone(r); delete x.pids; return x; }), photos: photos };
    var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    BQ.doc.download(blob, '바로견적_백업_' + u.today() + '.json');
  });
}
function importBackup(f){
  if (!f) return;
  var fr = new FileReader();
  fr.onload = function(){
    try {
      var d = JSON.parse(fr.result); if (d.app !== 'baroquote') throw new Error('바로 견적 백업 파일이 아닙니다');
      ui.confirm('백업을 불러오면 지금 이 휴대폰의 데이터가 백업 내용으로 바뀝니다. 계속할까요?', '불러오기').then(function(ok){
        if (!ok) return;
        S.cfg = d.cfg; S.lib = d.lib; S.quotes = d.quotes || []; S.customers = d.customers || [];
        if (d.owner){ S.ownerKey = d.owner; BQ.LS.set('owner', d.owner); }
        if (d.admin){ S.admin = d.admin; BQ.LS.set('admin', d.admin); }
        if (d.inbox){ S.inbox = d.inbox; BQ.saveInbox(); }
        S.cfg = BQ.merge(u.clone(BQ.DEFAULT_CFG), S.cfg);
        BQ.saveCfg(); BQ.saveLib(); BQ.saveQuotes(); BQ.LS.set('customers', S.customers);
        var ps = d.photos || {}; Promise.all(Object.keys(ps).map(function(k){ return BQ.IDB.put(k, ps[k]); })).then(function(){ BQ.toast('불러왔습니다'); ui.setColor(S.cfg.company.color); ui.go('#/'); });
      });
    } catch (e){ BQ.toast(e.message || '파일을 읽지 못했습니다'); }
  };
  fr.readAsText(f);
}

BQ.screens.lib = lib; BQ.screens.settings = settings;
})();

/*BQ-INSTALL-START*/
/* 바로 견적 - 설치 마법사 (판매용 데모 사이트에서만 열림, 고객 사이트에는 들어가지 않음) */
(function(){
'use strict';
var BQ = window.BQ, u = BQ.u, ui = BQ.ui, esc = u.esc, ic = ui.ic;
window.BQ_GEN = {"gas": "/**\n * 바로 견적 - 공유 링크 서버 (Google Apps Script)\n * 데이터 저장: 블로그스팟 비공개(임시보관) 정적 페이지 + Blogger API\n * 무료 사용량 원칙: Firebase Storage·구글 드라이브를 쓰지 않음\n */\nvar SETUP = {\n  BLOG_URL: 'https://barogyeonjeok.blogspot.com/',\n  BLOG_ID: '1164279576863595726',\n  SHARE_DAYS: 30,\n  ADMIN: '',         /* 업체 사이트 관리자 코드 (설치 마법사가 채움) */\n  DEMO: true         /* 체험용 데모 서버: 방문 통계를 누구나 볼 수 있음. 고객 업체 서버는 false */\n};\nvar VER = '2.1.0';\nvar P = PropertiesService.getScriptProperties();\nvar API = 'https://www.googleapis.com/blogger/v3/blogs/';\n\n/* ---------------- 진입점 ---------------- */\nfunction doGet(e){\n  var a = e && e.parameter && e.parameter.a;\n  if (a === 'check'){\n    /* 설치 확인: 블로그 연결과 저장소 쓰기까지 */\n    try {\n      var b = bl_('GET', API + blogId_());\n      return json_({ ok: true, app: '바로 견적', ver: VER, blog: b ? { name: b.name, url: b.url } : null, admin: !!P.getProperty('ADMIN_CODE'), triggers: ScriptApp.getProjectTriggers().length });\n    } catch (err){ return json_({ ok: false, app: '바로 견적', ver: VER, error: String(err && err.message || err) }); }\n  }\n  return json_({ ok: true, app: '바로 견적', ver: VER, time: new Date().toISOString() });\n}\nfunction doPost(e){\n  var req;\n  try { req = JSON.parse(e.postData.contents); } catch (err){ return json_({ ok: false, error: '잘못된 요청입니다' }); }\n  try {\n    var fn = ACTIONS[req.action];\n    if (!fn) throw new Error('알 수 없는 요청입니다');\n    return json_({ ok: true, data: fn(req) });\n  } catch (err){\n    console.error(err && err.stack || err);\n    return json_({ ok: false, error: String(err && err.message || err) });\n  }\n}\nfunction json_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }\n\nvar ACTIONS = {\n  /* 견적 공유: 견적 본문 저장 → 필요한 사진 id 목록 반환 */\n  share: function(r){\n    if (!r.owner || String(r.owner).length \u003c 16) throw new Error('잘못된 요청입니다');\n    var q = r.quote; if (!q || !q.plans) throw new Error('견적 내용이 없습니다');\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      var sid = r.sid ? String(r.sid).replace(/[^a-z0-9]/gi, '') : '';\n      var rec = sid ? get_('S_' + sid) : null;\n      var ownerH = sha_(r.owner);\n      var bumped = false;\n      if (rec){\n        if (rec.own !== ownerH) throw new Error('이 링크를 고칠 권한이 없습니다');\n        if (rec.st === 'approved') throw new Error('승인된 견적은 고칠 수 없습니다. 복제해서 새 견적으로 보내 주세요.');\n        var oldCore = sha_(JSON.stringify(rec.q.plans) + JSON.stringify([rec.q.fees, rec.q.disc, rec.q.surch, rec.q.vat]));\n        var newCore = sha_(JSON.stringify(q.plans) + JSON.stringify([q.fees, q.disc, q.surch, q.vat]));\n        if (oldCore !== newCore){ bumped = true; rec.hist = rec.hist || []; rec.hist.push({ ver: rec.q.ver || 1, at: now_(), hash: sha_(JSON.stringify(rec.q)) }); if (rec.hist.length > 20) rec.hist.shift(); }\n      } else {\n        sid = rid_(14);\n        rec = { sid: sid, own: ownerH, created: now_(), st: 'sent', ev: [], views: 0 };\n      }\n      rec.q = q; rec.cfg = r.cfg || {}; rec.pw = r.pw ? sha_('pw:' + sid + ':' + r.pw) : '';\n      rec.exp = addDays_(SETUP.SHARE_DAYS);\n      rec.upd = now_();\n      if (rec.st === 'change') rec.st = 'sent';\n      rec.ph = rec.ph || {};\n      var need = (r.photoIds || []).filter(function(pid){ return !rec.ph[pid]; });\n      var hash = sha_(JSON.stringify(q));\n      rec.ev.push({ t: now_(), type: bumped ? 'resend' : (rec.ev.length ? 'update' : 'send'), hash: hash });\n      put_('S_' + sid, rec, 'BQ 견적 ' + sid);\n      log_(bumped ? 'resend' : 'send', sid, { hash: hash });\n      return { id: sid, exp: rec.exp, need: need, bumped: bumped };\n    } finally { lock.releaseLock(); }\n  },\n  /* 사진 1장 저장 (사진마다 비공개 페이지 1개) */\n  photo: function(r){\n    var sid = clean_(r.sid), rec = get_('S_' + sid);\n    if (!rec || rec.own !== sha_(r.owner)) throw new Error('권한이 없습니다');\n    var data = String(r.data || '');\n    if (!/^data:image\\/(jpeg|png|webp);base64,/.test(data)) throw new Error('이미지 형식이 아닙니다');\n    if (data.length > 900000) throw new Error('사진 용량이 너무 큽니다');\n    var pid = clean_(r.pid);\n    put_('I_' + pid, { d: data, sid: sid }, 'BQ 사진 ' + pid);\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try { rec = get_('S_' + sid); rec.ph = rec.ph || {}; rec.ph[pid] = 1; put_('S_' + sid, rec); } finally { lock.releaseLock(); }\n    return { pid: pid };\n  },\n  /* 고객: 견적 보기 */\n  view: function(r){\n    var sid = clean_(r.sid), rec = get_('S_' + sid);\n    if (!rec) throw new Error('견적서를 찾을 수 없습니다. 링크가 만료됐을 수 있습니다.');\n    if (rec.exp \u003c now_() && rec.st !== 'approved') throw new Error('공유 기간이 끝난 견적서입니다.');\n    if (rec.pw){ if (!r.pw) return { needPw: true }; if (sha_('pw:' + sid + ':' + r.pw) !== rec.pw) return { needPw: true, bad: true }; }\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      rec = get_('S_' + sid);\n      rec.views = (rec.views || 0) + 1;\n      if (!rec.opened){ rec.opened = now_(); rec.ev.push({ t: rec.opened, type: 'open' }); if (rec.st === 'sent') rec.st = 'opened'; log_('open', sid, {}); }\n      put_('S_' + sid, rec);\n    } finally { lock.releaseLock(); }\n    return { quote: rec.q, cfg: rec.cfg, status: rec.st, resp: rec.resp || null, exp: rec.exp };\n  },\n  /* 고객: 사진 보기 */\n  pphoto: function(r){\n    var sid = clean_(r.sid), rec = get_('S_' + sid);\n    if (!rec) throw new Error('없음');\n    if (rec.pw && sha_('pw:' + sid + ':' + (r.pw || '')) !== rec.pw) throw new Error('권한이 없습니다');\n    var pid = clean_(r.pid); if (!rec.ph || !rec.ph[pid]) throw new Error('없음');\n    var im = get_('I_' + pid); if (!im) throw new Error('없음');\n    return { data: im.d };\n  },\n  /* 고객: 승인·수정 요청·거절 */\n  respond: function(r){\n    var sid = clean_(r.sid);\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      var rec = get_('S_' + sid);\n      if (!rec) throw new Error('견적서를 찾을 수 없습니다');\n      if (rec.pw && sha_('pw:' + sid + ':' + (r.pw || '')) !== rec.pw) throw new Error('권한이 없습니다');\n      if (rec.st === 'approved') throw new Error('이미 승인된 견적입니다');\n      var type = ['approve', 'change', 'reject'].indexOf(r.type) >= 0 ? r.type : '';\n      if (!type) throw new Error('잘못된 요청입니다');\n      var name = String(r.name || '').slice(0, 40), at = kst_();\n      var resp = { type: type, name: name, at: at, message: String(r.message || '').slice(0, 1000), choice: r.choice || {}, ua: String(r.ua || '').slice(0, 200) };\n      if (type === 'approve'){\n        if (!name) throw new Error('성함을 넣어 주세요');\n        var snapshot = JSON.stringify({ sid: sid, quote: rec.q, choice: resp.choice, total: r.total, name: name, at: at });\n        resp.hash = sha_(snapshot);\n        resp.ots = ots_(resp.hash);\n        rec.st = 'approved';\n      } else rec.st = type === 'change' ? 'change' : 'rejected';\n      rec.resp = resp;\n      rec.exp = type === 'approve' ? addDays_(3650) : rec.exp;\n      rec.ev.push({ t: now_(), type: type, name: name, hash: resp.hash || '' });\n      put_('S_' + sid, rec);\n      log_(type, sid, { name: name, hash: resp.hash || '' });\n      var out = { type: type, name: name, at: at, hash: resp.hash || '', message: resp.message };\n      return out;\n    } finally { lock.releaseLock(); }\n  },\n  /* ---------- 모바일 명함 ---------- */\n  card: function(r){\n    if (!r.owner || String(r.owner).length \u003c 16) throw new Error('잘못된 요청입니다');\n    var c = r.card; if (!c || !c.c || !c.k) throw new Error('명함 내용이 없습니다');\n    if (JSON.stringify(c).length > 400000) throw new Error('명함 내용이 너무 큽니다. 사진을 줄여 주세요.');\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      var cid = r.cid ? clean_(r.cid) : '', rec = cid ? get_('C_' + cid) : null, oh = sha_(r.owner);\n      if (rec && rec.own !== oh) throw new Error('이 명함을 고칠 권한이 없습니다');\n      if (!rec){ cid = rid_(10); rec = { cid: cid, own: oh, created: now_(), ph: {} }; }\n      rec.card = c; rec.upd = now_();\n      var keep = {}; (r.photoIds || []).slice(0, 40).forEach(function(pid){ pid = clean_(pid); if (rec.ph[pid]) keep[pid] = 1; });\n      Object.keys(rec.ph).forEach(function(pid){ if (!keep[pid]) del_('I_' + pid); });\n      rec.ph = keep;\n      put_('C_' + cid, rec, 'BQ 명함 ' + cid);\n      return { id: cid, need: (r.photoIds || []).slice(0, 40).map(clean_).filter(function(pid){ return !rec.ph[pid]; }) };\n    } finally { lock.releaseLock(); }\n  },\n  cphoto: function(r){\n    var cid = clean_(r.cid), rec = get_('C_' + cid);\n    if (!rec || rec.own !== sha_(r.owner)) throw new Error('권한이 없습니다');\n    var data = String(r.data || '');\n    if (!/^data:image\\/(jpeg|png|webp);base64,/.test(data)) throw new Error('이미지 형식이 아닙니다');\n    if (data.length > 900000) throw new Error('사진 용량이 너무 큽니다');\n    var pid = clean_(r.pid);\n    put_('I_' + pid, { d: data, cid: cid }, 'BQ 명함사진 ' + pid);\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try { rec = get_('C_' + cid); rec.ph = rec.ph || {}; rec.ph[pid] = 1; put_('C_' + cid, rec); } finally { lock.releaseLock(); }\n    return { pid: pid };\n  },\n  cardview: function(r){\n    var cid = r.cid === 'main' ? (P.getProperty('MAIN_CID') || '') : clean_(r.cid);\n    var rec = cid ? get_('C_' + cid) : null;\n    if (!rec) throw new Error(r.cid === 'main' ? '아직 게시된 명함이 없습니다' : '명함을 찾을 수 없습니다');\n    return { card: rec.card, cid: cid, ph: Object.keys(rec.ph || {}) };\n  },\n  cpphoto: function(r){\n    var cid = r.cid === 'main' ? (P.getProperty('MAIN_CID') || '') : clean_(r.cid);\n    var rec = get_('C_' + cid), pid = clean_(r.pid);\n    if (!rec || !rec.ph || !rec.ph[pid]) throw new Error('없음');\n    var im = get_('I_' + pid); if (!im) throw new Error('없음');\n    return { data: im.d };\n  },\n  /* 업체 사이트 첫 화면 명함 지정 (사장님 기기) */\n  pubcard: function(r){\n    adminOk_(r.admin);\n    var cid = clean_(r.cid), rec = get_('C_' + cid);\n    if (!rec || rec.own !== sha_(r.owner || '')) throw new Error('권한이 없습니다');\n    P.setProperty('MAIN_CID', cid);\n    return { cid: cid };\n  },\n  admin: function(r){ adminOk_(r.code); return { ok: true }; },\n  /* ---------- 손님 견적 요청 → 요청함 ---------- */\n  request: function(r){\n    var to = r.to === 'main' ? (P.getProperty('MAIN_CID') || '') : clean_(r.to);\n    if (!to || !get_('C_' + to)) throw new Error('요청을 받을 명함이 없습니다');\n    var q = r.req || {}, phone = String(q.phone || '').replace(/[^0-9+\\-]/g, '').slice(0, 20);\n    if (phone.replace(/[^0-9]/g, '').length \u003c 8) throw new Error('연락처를 확인해 주세요');\n    var cc = CacheService.getScriptCache(), ck = 'RQN_' + to, n = +(cc.get(ck) || 0);\n    if (n > 30) throw new Error('요청이 많아 잠시 후 다시 보내 주세요');\n    cc.put(ck, String(n + 1), 600);\n    var photos = (q.photos || []).slice(0, 10).filter(function(d){ return /^data:image\\/(jpeg|png|webp);base64,/.test(d) && d.length \u003c 400000; });\n    var id = rid_(12), at = now_();\n    var meta = { id: id, at: at, kind: String(q.kind || '견적 요청').slice(0, 20), name: String(q.name || '').slice(0, 40), phone: phone, addr: String(q.addr || '').slice(0, 120), date: String(q.date || '').slice(0, 60), msg: String(q.msg || '').slice(0, 1500), np: photos.length };\n    /* 첨부 사진은 한 장씩 블로그 정적 페이지에 나눠 저장 (페이지 하나가 너무 커지지 않게) */\n    photos.forEach(function(d, i){ put_('RQ_' + id + '_' + i, { d: d, to: to }, 'BQ 요청 ' + id + ' 사진 ' + (i + 1)); });\n    if (photos.length) put_('RQ_' + id, { meta: meta, np: photos.length, to: to }, 'BQ 요청 ' + id);\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      var box = get_('R_' + to) || { list: [] };\n      box.list.unshift(meta); if (box.list.length > 300) box.list = box.list.slice(0, 300);\n      put_('R_' + to, box, 'BQ 요청함 ' + to);\n    } finally { lock.releaseLock(); }\n    log_('request', to, { id: id });\n    try { bump_({ ev: 'req' }); } catch (e){}\n    return { id: id };\n  },\n  inbox: function(r){\n    var to = inboxOwner_(r);\n    return ((get_('R_' + to) || {}).list || []).slice(0, 100);\n  },\n  rget: function(r){\n    var to = inboxOwner_(r), id = clean_(r.id), rec = get_('RQ_' + id);\n    if (!rec || rec.to !== to) return { photos: [] };\n    if (rec.photos) return { photos: rec.photos };\n    var out = [];\n    for (var i = 0; i \u003c Math.min(+rec.np || 0, 10); i++){ var p = get_('RQ_' + id + '_' + i); if (p && p.to === to && p.d) out.push(p.d); }\n    return { photos: out };\n  },\n  /* 사장님: 보낸 견적들의 상태 */\n  status: function(r){\n    var oh = sha_(r.owner || ''), out = [];\n    (r.ids || []).slice(0, 80).forEach(function(id){\n      var sid = clean_(id), rec = get_('S_' + sid);\n      if (!rec || rec.own !== oh) return;\n      out.push({ id: sid, status: rec.st, openedAt: rec.opened || '', views: rec.views || 0, resp: rec.resp ? { type: rec.resp.type, name: rec.resp.name, at: rec.resp.at, message: rec.resp.message, hash: rec.resp.hash || '', choice: rec.resp.choice || null } : null });\n    });\n    return out;\n  },\n  /* ---------- 방문 통계 (손님 기기에서 조용히 보냄, 개인 식별 정보 없음) ---------- */\n  hit: function(r){\n    var cc = CacheService.getScriptCache(), n = +(cc.get('HITN') || 0);\n    if (n > 600) return { skip: true };              /* 1분에 600건 넘으면 버림 */\n    cc.put('HITN', String(n + 1), 60);\n    bump_(r);\n    return { ok: true };\n  },\n  stats: function(r){\n    if (!SETUP.DEMO) adminOk_(r.admin);\n    var days = Math.min(400, Math.max(1, +r.days || 90)), out = [], props = P.getProperties();\n    for (var i = days - 1; i >= 0; i--){\n      var d = Utilities.formatDate(new Date(Date.now() - i * 86400000), 'Asia/Seoul', 'yyyyMMdd');\n      var v = props['ST_' + d]; out.push({ d: d, v: v ? JSON.parse(v) : null });\n    }\n    return { days: out, demo: !!SETUP.DEMO };\n  },\n  /* ---------- 사장님 데이터 동기화 (여러 기기) ---------- */\n  aget: function(r){\n    adminOk_(r.admin);\n    var keys = ['cfg', 'lib', 'quotes', 'customers', 'inbox'], out = {};\n    keys.forEach(function(k){ if (!r.keys || r.keys.indexOf(k) >= 0){ var v = get_('A_' + k); if (v) out[k] = v; } });\n    return out;\n  },\n  aput: function(r){\n    adminOk_(r.admin);\n    var k = String(r.key || '');\n    if (['cfg', 'lib', 'quotes', 'customers', 'inbox'].indexOf(k) \u003c 0) throw new Error('잘못된 항목입니다');\n    var body = JSON.stringify(r.data || null);\n    if (body.length > 1800000) throw new Error('저장할 내용이 너무 큽니다');\n    var lock = LockService.getScriptLock(); lock.waitLock(20000);\n    try {\n      var cur = get_('A_' + k);\n      if (cur && r.base && cur.t > r.base && !r.force) return { conflict: true, t: cur.t, data: cur.data };\n      var t = Date.now();\n      put_('A_' + k, { t: t, data: r.data }, 'BQ 데이터 ' + k);\n      return { t: t };\n    } finally { lock.releaseLock(); }\n  }\n};\n/* 하루 단위 방문 집계: Script Properties ST_yyyyMMdd (9KB 안쪽) */\nfunction bump_(r){\n  var d = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'), hr = +Utilities.formatDate(new Date(), 'Asia/Seoul', 'H');\n  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return;\n  try {\n    var k = 'ST_' + d, o = JSON.parse(P.getProperty(k) || '{}');\n    o.pv = o.pv || 0; o.uv = o.uv || 0; o.nv = o.nv || 0; o.ev = o.ev || {}; o.ref = o.ref || {}; o.dev = o.dev || {}; o.h = o.h || []; o.pg = o.pg || {};\n    var ev = String(r.ev || 'pv').replace(/[^a-z]/g, '').slice(0, 10);\n    if (ev === 'pv'){\n      o.pv++; if (r.u) o.uv++; if (r.nv) o.nv++;\n      var ref = String(r.ref || 'direct').replace(/[^a-z]/g, '').slice(0, 10) || 'direct'; o.ref[ref] = (o.ref[ref] || 0) + 1;\n      var dev = r.dev === 'p' ? 'p' : 'm'; o.dev[dev] = (o.dev[dev] || 0) + 1;\n      for (var i = o.h.length; i \u003c 24; i++) o.h.push(0); o.h[hr]++;\n      var pg = String(r.pg || 'card').replace(/[^a-z]/g, '').slice(0, 8); o.pg[pg] = (o.pg[pg] || 0) + 1;\n    } else o.ev[ev] = (o.ev[ev] || 0) + 1;\n    var keys = Object.keys(o.ref); if (keys.length > 20) keys.slice(20).forEach(function(x){ delete o.ref[x]; });\n    P.setProperty(k, JSON.stringify(o));\n  } finally { lock.releaseLock(); }\n}\n\nfunction adminOk_(code){\n  var a = P.getProperty('ADMIN_CODE') || SETUP.ADMIN;\n  if (!a || !code || String(code) !== a) throw new Error('관리자 코드가 맞지 않습니다');\n}\n/* 요청함 주인 확인: 명함을 올린 기기(owner) 또는 업체 사이트 관리자 */\nfunction inboxOwner_(r){\n  if (r.to === 'main'){ adminOk_(r.admin); var m = P.getProperty('MAIN_CID'); if (!m) throw new Error('게시된 명함이 없습니다'); return m; }\n  var to = clean_(r.to), rec = get_('C_' + to);\n  if (!rec || rec.own !== sha_(r.owner || '')) throw new Error('권한이 없습니다');\n  return to;\n}\n\n/* ---------------- 블로그스팟 정적 페이지 저장소 ---------------- */\nfunction blogId_(){\n  if (SETUP.BLOG_ID) return SETUP.BLOG_ID;\n  var id = P.getProperty('BLOG_ID');\n  if (id) return id;\n  var r = bl_('GET', 'https://www.googleapis.com/blogger/v3/blogs/byurl?url=' + encodeURIComponent(P.getProperty('BLOG_URL') || SETUP.BLOG_URL));\n  P.setProperty('BLOG_ID', r.id);\n  return r.id;\n}\nfunction bl_(method, url, body){\n  var o = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };\n  if (body){ o.contentType = 'application/json'; o.payload = JSON.stringify(body); }\n  var res = UrlFetchApp.fetch(url, o), code = res.getResponseCode(), t = res.getContentText();\n  if (code === 404) return null;\n  if (code >= 300) throw new Error('저장소 오류 ' + code + ': ' + t.slice(0, 200));\n  return t ? JSON.parse(t) : {};\n}\nfunction enc_(obj){ return '\u003cdiv>' + Utilities.base64Encode(JSON.stringify(obj), Utilities.Charset.UTF_8) + '\u003c\/div>'; }\nfunction dec_(content){\n  var s = String(content || '').replace(/\u003c[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, '').replace(/[^A-Za-z0-9+/=]/g, '');\n  if (!s) return null;\n  return JSON.parse(Utilities.newBlob(Utilities.base64Decode(s)).getDataAsString('UTF-8'));\n}\nfunction put_(key, obj, title){\n  var pid = P.getProperty('PG_' + key), base = API + blogId_() + '/pages';\n  var content = enc_(obj);\n  if (pid){\n    var r = bl_('PATCH', base + '/' + pid, { content: content });\n    if (r){ cache_(key, obj); return pid; }\n  }\n  var c = bl_('POST', base + '?isDraft=true', { title: title || ('BQ ' + key), content: content });\n  P.setProperty('PG_' + key, c.id);\n  cache_(key, obj);\n  return c.id;\n}\nfunction get_(key){\n  var hit = CacheService.getScriptCache().get('K_' + key);\n  if (hit) return JSON.parse(hit);\n  var pid = P.getProperty('PG_' + key); if (!pid) return null;\n  var r = bl_('GET', API + blogId_() + '/pages/' + pid + '?view=ADMIN');\n  if (!r) return null;\n  var obj = dec_(r.content);\n  cache_(key, obj);\n  return obj;\n}\nfunction del_(key){\n  var pid = P.getProperty('PG_' + key); if (!pid) return;\n  bl_('DELETE', API + blogId_() + '/pages/' + pid);\n  P.deleteProperty('PG_' + key); CacheService.getScriptCache().remove('K_' + key);\n}\nfunction cache_(key, obj){ try { var s = JSON.stringify(obj); if (s.length \u003c 90000) CacheService.getScriptCache().put('K_' + key, s, 600); else CacheService.getScriptCache().remove('K_' + key); } catch (e){} }\n\n/* ---------------- 증거: 해시 사슬 기록 + OpenTimestamps ---------------- */\nfunction log_(type, sid, data){\n  try {\n    var key = 'L_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMM');\n    var lg = get_(key) || { ev: [] };\n    var prev = P.getProperty('LOG_LAST') || '0';\n    var e = { t: now_(), type: type, sid: sid, data: data, prev: prev };\n    e.h = sha_(prev + JSON.stringify([e.t, e.type, e.sid, e.data]));\n    lg.ev.push(e);\n    put_(key, lg, 'BQ 기록 ' + key.slice(2));\n    P.setProperty('LOG_LAST', e.h);\n  } catch (err){ console.error('log fail', err); }\n}\nfunction ots_(hex){\n  var bytes = hexBytes_(hex);\n  var cals = ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org', 'https://a.pool.eternitywall.com'];\n  for (var i = 0; i \u003c cals.length; i++){\n    try {\n      var res = UrlFetchApp.fetch(cals[i] + '/digest', { method: 'post', payload: Utilities.newBlob(bytes, 'application/x-www-form-urlencoded'), muteHttpExceptions: true, headers: { Accept: 'application/vnd.opentimestamps.v1' } });\n      if (res.getResponseCode() === 200){\n        var head = [0x00, 0x4f, 0x70, 0x65, 0x6e, 0x54, 0x69, 0x6d, 0x65, 0x73, 0x74, 0x61, 0x6d, 0x70, 0x73, 0x00, 0x00, 0x50, 0x72, 0x6f, 0x6f, 0x66, 0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94, 0x01, 0x08];\n        var file = head.map(sb_).concat(bytes).concat(res.getContent());\n        return { cal: cals[i], at: now_(), file: Utilities.base64Encode(file) };\n      }\n    } catch (e){}\n  }\n  return null;\n}\n/* 매일 그날 마지막 기록 해시를 고정 */\nfunction dailyAnchor(){\n  var last = P.getProperty('LOG_LAST'); if (!last) return;\n  var r = ots_(last);\n  if (r) put_('A_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'), { hash: last, ots: r }, 'BQ 고정 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd'));\n}\n/* 공유 기간이 끝난(승인되지 않은) 견적 정리 */\nfunction cleanup(){\n  var props = P.getProperties(), n = 0;\n  var old = Utilities.formatDate(new Date(Date.now() - 400 * 86400000), 'Asia/Seoul', 'yyyyMMdd');\n  Object.keys(props).forEach(function(k){ if (k.indexOf('ST_') === 0 && k.slice(3) \u003c old) P.deleteProperty(k); });\n  Object.keys(props).forEach(function(k){\n    if (k.indexOf('PG_S_') !== 0 || n > 40) return;\n    var key = k.slice(3), rec = get_(key);\n    if (rec && rec.st !== 'approved' && rec.exp \u003c now_()){\n      Object.keys(rec.ph || {}).forEach(function(pid){ del_('I_' + pid); });\n      del_(key); n++;\n    }\n  });\n}\n\n/* ---------------- 설치 (편집기에서 한 번 실행) ---------------- */\nfunction setup(){\n  var id = blogId_();\n  ScriptApp.getProjectTriggers().forEach(function(t){ ScriptApp.deleteTrigger(t); });\n  ScriptApp.newTrigger('dailyAnchor').timeBased().everyDays(1).atHour(23).create();\n  ScriptApp.newTrigger('cleanup').timeBased().everyDays(1).atHour(4).create();\n  var test = put_('TEST', { hello: '바로 견적', at: now_() }, 'BQ 저장소 점검');\n  var back = get_('TEST');\n  if (SETUP.ADMIN) P.setProperty('ADMIN_CODE', SETUP.ADMIN);\n  else if (!P.getProperty('ADMIN_CODE')) P.setProperty('ADMIN_CODE', rid_(16));\n  P.setProperty('BLOG_URL', SETUP.BLOG_URL);\n  console.log('블로그 ID: ' + id + ' / 점검 페이지: ' + test + ' / 읽기: ' + JSON.stringify(back));\n  console.log('관리자 코드: ' + P.getProperty('ADMIN_CODE') + '  (사장님 휴대폰에서 블로그주소/#admin=코드 를 한 번 여세요)');\n  return id;\n}\n\n/* ---------------- 도구 ---------------- */\nfunction sha_(s){ return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8).map(function(b){ return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }\nfunction hexBytes_(h){ var a = []; for (var i = 0; i \u003c h.length; i += 2) a.push(sb_(parseInt(h.substr(i, 2), 16))); return a; }\nfunction sb_(v){ return v > 127 ? v - 256 : v; }\nfunction rid_(n){ var a = 'abcdefghijkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i \u003c n; i++) s += a.charAt(Math.floor(Math.random() * a.length)); return s; }\nfunction clean_(s){ return String(s || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 40); }\nfunction now_(){ return new Date().toISOString(); }\nfunction kst_(){ return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss') + ' (KST)'; }\nfunction addDays_(d){ return new Date(Date.now() + d * 86400000).toISOString(); }\n", "manifest": "{\n  \"timeZone\": \"Asia/Seoul\",\n  \"dependencies\": {},\n  \"exceptionLogging\": \"STACKDRIVER\",\n  \"runtimeVersion\": \"V8\",\n  \"oauthScopes\": [\n    \"https://www.googleapis.com/auth/blogger\",\n    \"https://www.googleapis.com/auth/script.external_request\",\n    \"https://www.googleapis.com/auth/script.scriptapp\"\n  ],\n  \"webapp\": {\n    \"executeAs\": \"USER_DEPLOYING\",\n    \"access\": \"ANYONE_ANONYMOUS\"\n  }\n}\n", "tpl": "\u003c?xml version=\"1.0\" encoding=\"UTF-8\" ?>\n\u003c!DOCTYPE html>\n\u003chtml b:css='false' b:defaultwidgetversion='2' b:layoutsVersion='3' b:responsive='true' b:templateVersion='1.0.0' expr:dir='data:blog.languageDirection' lang='ko' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>\n\u003chead>\n\u003cmeta charset='utf-8'/>\n\u003cmeta content='width=device-width, initial-scale=1, viewport-fit=cover' name='viewport'/>\n\u003cmeta content='%%COLOR%%' name='theme-color'/>\n\u003cb:if cond='data:view.isPost'>\n\u003ctitle>\u003cdata:view.title.escaped/>\u003c\/title>\n\u003cb:if cond='data:view.description'>\u003cmeta expr:content='data:view.description.escaped' name='description'/>\u003cmeta expr:content='data:view.description.escaped' property='og:description'/>\u003c\/b:if>\n\u003cmeta expr:content='data:view.title.escaped' property='og:title'/>\n\u003cmeta content='article' property='og:type'/>\n\u003cmeta expr:content='data:view.title.escaped' name='twitter:title'/>\n\u003cb:if cond='data:view.description'>\u003cmeta expr:content='data:view.description.escaped' name='twitter:description'/>\u003c\/b:if>\n\u003cb:if cond='data:view.featuredImage'>\u003cmeta expr:content='data:view.featuredImage' property='og:image'/>\u003cmeta content='summary_large_image' name='twitter:card'/>\u003cb:else/>\u003cmeta content='summary' name='twitter:card'/>\u003c\/b:if>\n\u003cb:else/>\n\u003ctitle>%%TITLE%%\u003c\/title>\n\u003cmeta content='%%DESC%%' name='description'/>\n\u003cmeta content='%%TITLE%%' property='og:title'/>\n\u003cmeta content='%%DESC%%' property='og:description'/>\n\u003cmeta content='website' property='og:type'/>\n\u003cmeta content='%%TITLE%%' name='twitter:title'/>\n\u003cmeta content='%%DESC%%' name='twitter:description'/>\n\u003c\/b:if>\n\u003cmeta content='ko_KR' property='og:locale'/>\n\u003cmeta content='%%SNAME%%' property='og:site_name'/>\n\u003cmeta expr:content='data:blog.canonicalUrl' property='og:url'/>\n\u003cb:if cond='data:view.isPage'>\u003cmeta content='noindex, nofollow' name='robots'/>\u003cb:elseif cond='data:view.isSearch or data:view.isArchive'/>\u003cmeta content='noindex, follow' name='robots'/>\u003cb:else/>\u003cmeta content='index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' name='robots'/>\u003c\/b:if>\n\u003cmeta content='telephone=yes' name='format-detection'/>\n\u003clink expr:href='data:blog.canonicalUrl' rel='canonical'/>\n\u003clink href='%%SITE%%feeds/posts/default' rel='alternate' title='%%SNAME%% - Atom' type='application/atom+xml'/>\n\u003clink href='%%SITE%%feeds/posts/default?alt=rss' rel='alternate' title='%%SNAME%% - RSS' type='application/rss+xml'/>\n\u003clink href='https://cdn.jsdelivr.net' rel='preconnect'/>\n\u003cscript>document.documentElement.className+=' bq-js'\u003c\/script>\n\u003cb:if cond='data:view.isHomepage'>%%HEAD%%\u003c\/b:if>\n\u003cb:skin>\u003c![CDATA[\nbody{margin:0;background:#f7f4ee}\n#bq-blog{display:none}\nhtml.bq-js #bq-seo{display:none}\n.bq-post #bq-blog{display:block;max-width:760px;margin:0 auto;padding:24px 20px 48px;font-family:Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#1f1b16;line-height:1.75;word-break:keep-all;overflow-wrap:break-word}\n.bq-post #bq-blog h1,.bq-post #bq-blog h3.post-title{font-size:28px;line-height:1.35;font-weight:600;margin:8px 0 16px;letter-spacing:-.01em}\n.bq-post #bq-blog h2{font-size:21px;font-weight:600;margin:40px 0 12px;line-height:1.4}\n.bq-post #bq-blog h3{font-size:17px;font-weight:600;margin:24px 0 8px}\n.bq-post #bq-blog p,.bq-post #bq-blog li{font-size:16px}\n.bq-post #bq-blog a{color:#24425f}\n.bq-post #bq-blog table{border-collapse:collapse;width:100%;font-size:14.5px}.bq-post #bq-blog th,.bq-post #bq-blog td{border:1px solid rgba(31,27,22,.14);padding:8px 10px;text-align:left;vertical-align:top}.bq-post #bq-blog th{background:#efe9df;font-weight:600}\n.bq-post #bq-blog .post-footer,.bq-post #bq-blog .comments,.bq-post #bq-blog .blog-pager,.bq-post #bq-blog .post-share-buttons,.bq-post #bq-blog .feed-links,.bq-post #bq-blog .post-header,.bq-post #bq-blog .byline{display:none}\n]]\u003e\u003c\/b:skin>\n\u003c\/head>\n\u003cbody>\n\u003cb:class cond='data:view.isPost' name='bq-post'/>\n\u003cdiv id='bq-app'>\u003cb:if cond='data:view.isHomepage'>\u003cdiv id='bq-seo'>%%BODY%%\u003c\/div>\u003c\/b:if>\u003c\/div>\n\u003cdiv id='bq-blog'>\n\u003cb:section class='main' id='main' showaddelement='yes'>\n\u003cb:widget id='Blog2' locked='true' title='블로그 게시물' type='Blog' version='2' visible='true'>\n\u003cb:includable id='main'>\n\u003cb:if cond='data:view.isPost'>\n\u003cb:loop values='data:posts' var='post'>\n\u003carticle class='post'>\n\u003ch1 class='post-title'>\u003cdata:post.title/>\u003c\/h1>\n\u003cdiv class='post-body'>\u003cdata:post.body/>\u003c\/div>\n\u003c\/article>\n\u003c\/b:loop>\n\u003cb:else/>\n\u003cul class='post-list'>\n\u003cb:loop values='data:posts' var='post'>\n\u003cli>\u003ca expr:href='data:post.url'>\u003cdata:post.title/>\u003c\/a>\u003c\/li>\n\u003c\/b:loop>\n\u003c\/ul>\n\u003c\/b:if>\n\u003c\/b:includable>\n\u003c\/b:widget>\n\u003c\/b:section>\n\u003c\/div>\n\u003cscript>//\u003c![CDATA[\n%%BOOT%%\n%%APP%%\n//]]\u003e\u003c\/script>\n\u003c\/body>\n\u003c\/html>\n"};
var GEN = window.BQ_GEN || {};

var I = null;
function load(){
  I = BQ.LS.get('inst', null) || {};
  if (!I.code) I.code = u.uid(16);
  if (!I.owner) I.owner = u.uid(24);
  save();
}
function save(){ BQ.LS.set('inst', I); }
function blogUrl(){
  var b = String(I.blog || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!b) return '';
  if (b.indexOf('.') < 0) b += '.blogspot.com';
  return 'https://' + b + '/';
}
function slug(){ return blogUrl().replace(/^https:\/\//, '').replace(/\/$/, '').replace(/\.blogspot\.com$/, ''); }
function clean(s){ return String(s || '').replace(/[·…'"<>&]/g, ' ').replace(/\s+/g, ' ').trim(); }

/* ---------- 만들어 주는 파일 ---------- */
function gasCode(){
  var src = GEN.gas || '';
  return src.replace(/BLOG_URL: '[^']*'/, "BLOG_URL: '" + blogUrl() + "'").replace(/BLOG_ID: '[^']*'/, "BLOG_ID: ''").replace(/ADMIN: '[^']*'/, "ADMIN: '" + I.code + "'").replace(/DEMO: true/, 'DEMO: false');
}
function appSource(){
  /* 지금 돌아가는 앱 코드에서 설치 마법사만 빼고 그대로 씀 */
  var get = BQ.SRC ? Promise.resolve(BQ.SRC) : BQ.SRC_URL ? fetch(BQ.SRC_URL).then(function(r){ return r.text(); }) : Promise.resolve('');
  return get.then(function(src){
    var a = src.indexOf('/*BQ-APP-START*/'), b = src.lastIndexOf('/*BQ-APP-END*/');
    if (a < 0 || b < a) throw new Error('앱 코드를 찾지 못했습니다');
    var app = src.slice(a, b + 14);
    var s = app.indexOf('/*BQ-INSTALL-START*/'), e = app.lastIndexOf('/*BQ-INSTALL-END*/');
    if (s >= 0 && e > s) app = app.slice(0, s) + app.slice(e + 18);
    app = app.replace(/var DEMO_IMG = \{[\s\S]*?\};/, 'var DEMO_IMG = {};'); /* 판매 사이트 데모 그림은 고객 테마에 넣지 않음 */
    return app;
  });
}
function seed(){
  var S = BQ.S, cfg = u.clone(S.cfg);
  delete cfg.company.seal;                          /* 도장은 공개 테마에 넣지 않음 */
  cfg.card.cid = ''; cfg.seq = { date: '', n: 0 };
  var pub = BQ.card.pubData(); pub.k.gallery = [];
  return { cfg: cfg, lib: S.lib, card: pub };
}
function themeXML(){
  return appSource().then(function(app){
    var sd = JSON.stringify(seed()).replace(/<\/(script)/gi, '<\\/$1').replace(/\]\]>/g, ']]\\u003e');
    var boot = 'window.BQ_BOOT = { gas: ' + JSON.stringify(I.gas || '') + ', site: ' + JSON.stringify(blogUrl()) + ', mode: \'biz\', seed: ' + sd + ' };';
    var c = BQ.S.cfg.company, k = BQ.S.cfg.card;
    var so = seo(c, k, blogUrl(), { naver: verifyCode(I.naver), google: verifyCode(I.google) });
    return (GEN.tpl || '').split('%%TITLE%%').join(attr(so.title)).split('%%DESC%%').join(attr(so.desc)).split('%%COLOR%%').join(esc(c.color || '#24425f')).split('%%SITE%%').join(attr(String(blogUrl()).replace(/\/?$/, '/'))).split('%%SNAME%%').join(attr(c.name || k.name || '모바일 명함')).split('%%HEAD%%').join(so.head).split('%%BODY%%').join(so.body).split('%%BOOT%%').join(boot).split('%%APP%%').join(app);
  });
}
/* ---------- 검색 최적화 (SEO, AEO, GEO): 구매자 업체 정보로 메타, 구조화 데이터, 크롤러용 본문 ----------
   블로그스팟이 기호를 문자코드로 바꾸지 않도록 모든 글자는 한글 그대로 두고,
   XML에서 문제가 되는 & < > 와 가운뎃점 같은 기호만 미리 평범한 글자로 바꾼다 */
function safeTxt(s){ return String(s || '').replace(/[·•∙ㆍ]/g, ', ').replace(/…/g, '...').replace(/[~∼〜]/g, '-').replace(/&/g, ' 및 ').replace(/[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ .,:;()\/+\-%!?@#\n]/g, ' ').replace(/[ \t]+/g, ' ').replace(/ ,/g, ',').trim(); }
function josa(w, a, b){ var ch = String(w || '').trim().slice(-1).charCodeAt(0); if (ch >= 0xAC00 && ch <= 0xD7A3) return w + ((ch - 0xAC00) % 28 ? a : b); return w + a + '(' + b + ')'; }
function one(s){ return safeTxt(String(s || '').replace(/([.!?])\s*\n+/g, '$1 ').replace(/\n+/g, ', ')); }
function jtxt(v){ return typeof v === 'string' ? one(v) : v; }
function cleanLD(o){
  if (Array.isArray(o)) return o.map(cleanLD).filter(function(x){ return x !== '' && x != null; });
  if (o && typeof o === 'object'){ var r = {}; for (var k in o){ if (o[k] === '' || o[k] == null) continue; var v = (k === 'url' || k === '@id' || k === '@context' || k === 'sameAs' || k === 'telephone' || k === 'email' || k === 'image' || k === 'logo' || k === 'primaryImageOfPage' || k === 'cssSelector') ? o[k] : cleanLD(o[k]); if (Array.isArray(v) && !v.length) continue; r[k] = v; } return r; }
  return jtxt(o);
}
function ldScript(o){ return "<script type='application/ld+json'>" + JSON.stringify(cleanLD(o)).replace(/</g, ' ').replace(/>/g, ' ').replace(/&/g, ' 및 ') + '<' + '/script>'; }
function httpUrl(s){ s = String(s || '').trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }
function attr(s){ return one(s).replace(/'/g, ' '); }

/* 업종 키워드로 schema.org 지역 사업체 세부 유형을 고름 */
var BIZ_TYPES = [
  [/배관|설비|누수|하수|보일러|수도|싱크/, 'Plumber'],
  [/전기|조명|배선|콘센트/, 'Electrician'],
  [/에어컨|냉난방|공조|환기|덕트/, 'HVACBusiness'],
  [/지붕|방수|옥상/, 'RoofingContractor'],
  [/페인트|도장|칠/, 'HousePainter'],
  [/열쇠|도어락|금고/, 'Locksmith'],
  [/이사|용달|짐/, 'MovingCompany'],
  [/자동차|정비|타이어|카센터/, 'AutoRepair'],
  [/자재|철물|공구|도매|유통/, 'HardwareStore'],
  [/도배|장판|인테리어|리모델링|시공|타일|목공|욕실|샷시|창호|건축|철거|건설/, 'GeneralContractor'],
  [/청소|방역|소독|줄눈|입주/, 'HomeAndConstructionBusiness']
];
function bizType(c, k){
  var hay = [c.name, c.bizItem, c.bizType, k.title, k.intro].concat((k.services || []).map(function(x){ return x && x.name; })).join(' ');
  var best = 'LocalBusiness', top = 0;
  BIZ_TYPES.forEach(function(t){ var n = (hay.match(new RegExp(t[0].source, 'g')) || []).length; if (n > top){ top = n; best = t[1]; } });
  return best;
}
/* 주소, 서비스 지역에서 시도 코드 (ISO 3166-2:KR) */
var REGIONS = [['서울', '11'], ['부산', '26'], ['대구', '27'], ['인천', '28'], ['광주', '29'], ['대전', '30'], ['울산', '31'], ['세종', '50'], ['경기', '41'], ['강원', '42'], ['충북', '43'], ['충청북', '43'], ['충남', '44'], ['충청남', '44'], ['전북', '45'], ['전라북', '45'], ['전남', '46'], ['전라남', '46'], ['경북', '47'], ['경상북', '47'], ['경남', '48'], ['경상남', '48'], ['제주', '49']];
var GG = /수원|성남|고양|용인|부천|안산|안양|남양주|화성|평택|의정부|시흥|파주|김포|광명|군포|하남|오산|이천|안성|의왕|양주|구리|포천|여주|동두천|과천|가평|양평|연천/;
function region(c, k){
  var s = String(c.address || '') + ' ' + String(k.area || '');
  for (var i = 0; i < REGIONS.length; i++) if (s.indexOf(REGIONS[i][0]) >= 0) return { code: 'KR-' + REGIONS[i][1], name: REGIONS[i][0] };
  if (GG.test(s)) return { code: 'KR-41', name: '경기' };
  return null;
}
function areas(k){ return String(k.area || '').split(/[,\/\n·]| 및 /).map(function(x){ return x.trim(); }).filter(Boolean); }
/* "평당 45,000원부터" -> 가격 정보 */
function priceSpec(p){
  var m = String(p || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(만)?\s*원/);
  if (!m) return null;
  var n = Math.round(parseFloat(m[1]) * (m[2] ? 10000 : 1));
  var unit = (String(p).match(/(평당|㎡당|m2당|개당|건당|시간당|일당|회당|1회|1평|세트당|미터당|m당)/) || [])[1] || '';
  var o = { '@type': 'UnitPriceSpecification', priceCurrency: 'KRW' };
  if (/부터|~|이상/.test(p)) o.minPrice = n; else o.price = n;
  if (unit) o.unitText = unit;
  return o;
}
/* "평일 08:00 ~ 19:00, 토요일 09:00 ~ 15:00, 일요일 휴무" -> 영업시간 */
var DAYS = { '월': ['Monday'], '화': ['Tuesday'], '수': ['Wednesday'], '목': ['Thursday'], '금': ['Friday'], '토': ['Saturday'], '일': ['Sunday'] };
var WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function hoursSpec(h){
  var out = [];
  String(h || '').split(/[\n,]/).forEach(function(seg){
    var t = seg.match(/(\d{1,2}):?(\d{2})?\s*[~\-–∼]\s*(\d{1,2}):?(\d{2})?/); if (!t || /휴무|휴일/.test(seg)) return;
    var days = [];
    if (/매일|연중무휴|365/.test(seg)) days = WEEK.slice();
    else if (/평일/.test(seg)) days = WEEK.slice(0, 5);
    else if (/주말/.test(seg)) days = WEEK.slice(5);
    else {
      var r = seg.match(/([월화수목금토일])\s*[~\-]\s*([월화수목금토일])/);
      if (r){ var a = '월화수목금토일'.indexOf(r[1]), b = '월화수목금토일'.indexOf(r[2]); for (var i = a; i <= b; i++) days.push(WEEK[i]); }
      else { var sg = seg.replace(/([월화수목금토일])요일/g, ' $1 '); (sg.match(/(^|[\s,\/])[월화수목금토일](?=[\s,\/]|$)/g) || []).forEach(function(d){ days = days.concat(DAYS[d.trim().replace(/[,\/]/g, '')]); }); }
    }
    if (!days.length) return;
    function hm(hh, mm){ return ('0' + hh).slice(-2) + ':' + (mm || '00'); }
    out.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: days, opens: hm(t[1], t[2]), closes: hm(t[3], t[4]) });
  });
  return out;
}
/* 서비스·가격 블록을 꺼 두면 검색용 글에도 넣지 않음 */
function svcOn(k){ var b = (k.secs || []).filter(function(x){ return x && x.k === 'services'; })[0]; if (b && !b.on) return []; return (k.services || []).filter(function(x){ return x && x.name; }); }
function seoMeta(c, k){
  var name = c.name || k.name || '모바일 명함';
  var ar = areas(k), svc = svcOn(k);
  var what = svc.length ? svc.slice(0, 2).map(function(x){ return x.name.replace(/\(.*?\)/g, '').trim(); }).join(', ') : (c.bizItem || '');
  var title = one(name + (ar.length || what ? ' - ' + [ar[0] || '', what].filter(Boolean).join(' ') + ' 견적' : ' 모바일 명함'));
  var intro = String(k.intro || '').split('\n')[0];
  var tel = c.phone || c.mobile || '';
  var desc = one([ar.length ? ar.join(', ') + '에서 ' : '', what ? what + ' 하는 ' : '', name + '. ', intro, intro && !/[.!?]$/.test(intro) ? '.' : '', tel ? ' 전화 ' + tel + ', ' : ' ', '사진으로 견적 요청'].join(''));
  if (desc.length > 150) desc = desc.slice(0, 148).replace(/[ ,.]+\S*$/, '') + '.';
  return { title: title, desc: desc };
}
function seo(c, k, url, opt){
  opt = opt || {};
  var name = c.name || k.name || '';
  var svc = svcOn(k);
  var tel = c.phone || c.mobile || '';
  var addr = String(c.address || '').replace(/\n/g, ' ');
  var reg = region(c, k), ar = areas(k), type = bizType(c, k), today = new Date().toISOString().slice(0, 10);
  var img = httpUrl(k.cover) || httpUrl(k.photo) || httpUrl(c.logo);
  var same = [k.kakao, k.web, k.insta, k.blog, k.youtube].map(httpUrl).filter(Boolean);
  var hours = hoursSpec(k.hours);
  var meta = seoMeta(c, k);
  var biz = { '@type': type, '@id': url + '#biz', name: name, url: url, description: k.intro, telephone: tel, email: c.email, image: img, logo: httpUrl(c.logo),
    taxID: c.bizNo, knowsAbout: svc.map(function(x){ return x.name; }).concat(String(c.bizItem || '').split(/[,\/]/).map(function(x){ return x.trim(); })).filter(Boolean),
    sameAs: same, currenciesAccepted: 'KRW', openingHoursSpecification: hours };
  if (addr) biz.address = { '@type': 'PostalAddress', streetAddress: addr, addressRegion: reg ? reg.name : '', addressCountry: 'KR' };
  if (ar.length) biz.areaServed = ar.map(function(x){ return { '@type': 'AdministrativeArea', name: x }; });
  if (tel) biz.contactPoint = { '@type': 'ContactPoint', telephone: tel, contactType: '견적 문의', areaServed: 'KR', availableLanguage: 'Korean' };
  if (k.name) biz.founder = { '@id': url + '#owner' };
  if (svc.length) biz.hasOfferCatalog = { '@type': 'OfferCatalog', name: '서비스와 가격', itemListElement: svc.map(function(x){
    var o = { '@type': 'Offer', itemOffered: { '@type': 'Service', name: x.name, description: x.desc, provider: { '@id': url + '#biz' }, areaServed: ar.join(', ') }, description: x.price };
    var ps = priceSpec(x.price); if (ps) o.priceSpecification = ps;
    return o; }) };
  var graph = [
    { '@type': 'WebSite', '@id': url + '#site', url: url, name: name, inLanguage: 'ko-KR', publisher: { '@id': url + '#biz' } },
    { '@type': 'WebPage', '@id': url + '#page', url: url, name: meta.title, description: meta.desc, inLanguage: 'ko-KR', isPartOf: { '@id': url + '#site' }, about: { '@id': url + '#biz' }, mainEntity: { '@id': url + '#biz' }, primaryImageOfPage: img, dateModified: today,
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#bq-sum', '#bq-faq'] } },
    biz
  ];
  if (k.name) graph.push({ '@type': 'Person', '@id': url + '#owner', name: k.name, jobTitle: k.title, worksFor: { '@id': url + '#biz' }, knowsAbout: svc.map(function(x){ return x.name; }) });

  /* 질문형 답변 (AEO): 손님이 실제로 묻는 말투로, 첫 문장에 바로 답 */
  var qa = [];
  if (k.intro || svc.length) qa.push([josa(name, '은', '는') + ' 어떤 일을 하나요?', [String(k.intro || '').replace(/\n/g, ' '), svc.length ? '주요 서비스는 ' + svc.map(function(x){ return x.name; }).join(', ') + '입니다.' : ''].filter(Boolean).join(' ')]);
  var priced = svc.filter(function(x){ return x.price; });
  if (priced.length) qa.push([name + ' 가격은 얼마인가요?', priced.map(function(x){ return x.name + ' ' + x.price; }).join(', ') + '. 현장 상태에 따라 달라질 수 있어 사진을 보고 정확한 견적을 드립니다.']);
  if (ar.length) qa.push([josa(name, '은', '는') + ' 어느 지역까지 오나요?', ar.join(', ') + ' 지역에서 작업합니다.']);
  if (k.hours) qa.push([name + ' 영업시간은 어떻게 되나요?', String(k.hours).replace(/\n/g, ', ')]);
  qa.push(['견적은 어떻게 받나요?', '이 페이지의 견적 요청 버튼에서 연락처와 현장 사진을 남기면 확인 후 연락드립니다.' + (tel ? ' 전화로 바로 문의하셔도 됩니다. 전화번호 ' + tel + '.' : '')]);
  if (addr) qa.push([name + ' 주소는 어디인가요?', addr]);
  if (c.bizNo || c.ceo) qa.push([name + ' 사업자 정보는?', [c.ceo ? '대표 ' + c.ceo : '', c.bizNo ? '사업자등록번호 ' + c.bizNo : '', c.bizType ? '업태 ' + c.bizType : '', c.bizItem ? '종목 ' + c.bizItem : ''].filter(Boolean).join(', ') + '.']);
  graph.push({ '@type': 'FAQPage', '@id': url + '#faq', isPartOf: { '@id': url + '#page' }, mainEntity: qa.map(function(x){ return { '@type': 'Question', name: x[0], acceptedAnswer: { '@type': 'Answer', text: x[1] } }; }) });

  /* 머리 메타 */
  var hd = [];
  if (reg){ hd.push("<meta content='" + reg.code + "' name='geo.region'/>"); hd.push("<meta content='" + attr(ar[0] || reg.name) + "' name='geo.placename'/>"); }
  if (img){ hd.push("<meta content='" + img + "' property='og:image'/>"); hd.push("<meta content='" + attr(name) + "' property='og:image:alt'/>"); }
  hd.push("<meta content='" + (img ? 'summary_large_image' : 'summary') + "' name='twitter:card'/>");
  if (c.ceo || k.name) hd.push("<meta content='" + attr(c.ceo || k.name) + "' name='author'/>");
  if (opt.naver) hd.push("<meta content='" + opt.naver + "' name='naver-site-verification'/>");
  if (opt.google) hd.push("<meta content='" + opt.google + "' name='google-site-verification'/>");
  hd.push(ldScript({ '@context': 'https://schema.org', '@graph': graph }));

  /* 크롤러용 본문 (GEO): 자바스크립트를 실행하지 않는 검색, AI 크롤러도 읽는 사실 위주 요약. 앱이 뜨면 이 자리를 대신함 */
  var facts = [['상호', name], ['대표', c.ceo || k.name], ['업종', [c.bizType, c.bizItem].filter(Boolean).join(', ')], ['서비스 지역', ar.join(', ')], ['영업시간', String(k.hours || '').replace(/\n/g, ', ')], ['전화', tel], ['주소', addr], ['사업자등록번호', c.bizNo]].filter(function(x){ return x[1]; });
  var work = svc.length ? svc.slice(0, 4).map(function(x){ return x.name.replace(/\s*\(.*?\)/g, ''); }).join(', ') : String(c.bizItem || '').replace(/\n/g, ', ');
  var sum = josa(name, '은', '는') + ' ' + (ar.length ? ar.join(', ') + ' 지역에서 ' : '') + (work ? josa(work, '을', '를') + ' 하는 업체입니다.' : '현장 업체입니다.') + (c.ceo || k.name ? ' 대표는 ' + (c.ceo || k.name) + '입니다.' : '') + (tel ? ' 문의 전화는 ' + tel + '입니다.' : '');
  var b = ["<main style='max-width:640px;margin:0 auto;padding:32px 16px;font-family:sans-serif;color:#3a332b;line-height:1.7'><article>"];
  b.push('<h1>' + safeTxt(name) + '</h1>');
  if (k.name && k.name !== name) b.push('<p>' + safeTxt(k.name) + (k.title ? ', ' + one(k.title) : '') + '</p>');
  b.push("<p id='bq-sum'>" + safeTxt(sum) + '</p>');
  if (k.intro) b.push('<p>' + one(k.intro) + '</p>');
  b.push('<h2>한눈에 보기</h2><dl>' + facts.map(function(x){ return '<dt>' + x[0] + '</dt><dd>' + (x[0] === '전화' ? "<a href='tel:" + tel.replace(/[^0-9+]/g, '') + "'>" + safeTxt(tel) + '</a>' : one(x[1])) + '</dd>'; }).join('') + '</dl>');
  if (svc.length) b.push('<h2>서비스와 가격</h2><ul>' + svc.map(function(x){ return '<li><strong>' + safeTxt(x.name) + '</strong>' + (x.price ? ': ' + safeTxt(x.price) : '') + (x.desc ? '. ' + one(x.desc) : '') + '</li>'; }).join('') + '</ul>');
  /* 사장님이 쓴 소개 글 블록도 섹션 제목(h2)과 함께 */
  (k.secs || []).forEach(function(sx){ if (!sx || !sx.on || sx.k !== 'text') return; var its = sx.items && sx.items.length ? sx.items : [{ title: sx.title, body: sx.body }]; its.forEach(function(x){ if (x && x.title && x.body) b.push('<h2>' + safeTxt(x.title) + '</h2><p>' + one(x.body) + '</p>'); }); });
  b.push("<section id='bq-faq'><h2>자주 묻는 질문</h2>" + qa.map(function(x){ return '<h3>' + safeTxt(x[0]) + '</h3><p>' + one(x[1]) + '</p>'; }).join('') + '</section>');
  b.push("<p><small>최종 수정 <time datetime='" + today + "'>" + today + '</time></small></p>');
  b.push('</article></main>');
  return { head: hd.join('\n'), body: b.join(''), title: meta.title, desc: meta.desc };
}
/* 블로그 설정 > 크롤러 및 색인 생성 > 맞춤 robots.txt (AI 검색 크롤러 포함 허용, 검색 결과 페이지 제외) */
function robotsTxt(){
  var u = blogUrl() || 'https://주소.blogspot.com/';
  return ['User-agent: *', 'Disallow: /search', 'Allow: /', '',
    'User-agent: Yeti', 'Allow: /', '', 'User-agent: Googlebot', 'Allow: /', '', 'User-agent: Google-Extended', 'Allow: /', '',
    'User-agent: OAI-SearchBot', 'Allow: /', '', 'User-agent: GPTBot', 'Allow: /', '', 'User-agent: ClaudeBot', 'Allow: /', '', 'User-agent: PerplexityBot', 'Allow: /', '',
    'Sitemap: ' + u + 'sitemap.xml'].join('\n');
}
function verifyCode(s){ var m = String(s || '').match(/content=["']?([^"'\s>]+)/i); return (m ? m[1] : String(s || '')).replace(/[^0-9A-Za-z_\-]/g, ''); }
function dl(text, name, type){ BQ.doc.download(new Blob([text], { type: type || 'text/plain;charset=utf-8' }), name); }

/* ---------- 확인 ---------- */
function checkBlog(){
  var url = blogUrl(); if (!url) return Promise.reject(new Error('블로그 주소를 넣어 주세요'));
  return new Promise(function(res, rej){
    var cb = 'bqchk' + u.uid(6), s = document.createElement('script'), t = setTimeout(function(){ done(); rej(new Error('블로그를 찾지 못했습니다. 주소를 확인하거나 블로그를 먼저 만드세요.')); }, 9000);
    function done(){ clearTimeout(t); delete window[cb]; s.remove(); }
    window[cb] = function(d){ done(); res({ title: d && d.feed && d.feed.title && d.feed.title.$t || '' }); };
    s.src = url + 'feeds/posts/summary?alt=json-in-script&max-results=0&callback=' + cb;
    s.onerror = function(){ done(); rej(new Error('블로그를 찾지 못했습니다. 주소를 확인하거나 블로그를 먼저 만드세요.')); };
    document.head.appendChild(s);
  });
}
function checkGas(){
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(I.gas || '')) return Promise.reject(new Error('웹 앱 주소는 https://script.google.com/macros/s/…/exec 형태입니다'));
  return fetch(I.gas + '?a=check').then(function(r){ return r.json(); }).then(function(j){ if (!j.ok) throw new Error(j.error || '서버 확인 실패'); return j; });
}
function capi(action, data){
  return fetch(I.gas, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action }, data)) }).then(function(r){ return r.json(); }).then(function(j){ if (!j.ok) throw new Error(j.error || '서버 오류'); return j.data; });
}
/* 이 기기의 명함을 고객 서버에 올리고 첫 화면으로 지정 */
function pushCard(){
  var k = BQ.S.cfg.card, P = BQ.card.pubData();
  return capi('card', { owner: I.owner, cid: I.cid || '', card: P, photoIds: k.gallery }).then(function(r){
    I.cid = r.id; save();
    var chain = Promise.resolve();
    (r.need || []).forEach(function(pid){ chain = chain.then(function(){ return BQ.IDB.get('cg_' + pid).then(function(d){ if (d) return capi('cphoto', { cid: r.id, owner: I.owner, pid: pid, data: d }); }); }); });
    return chain.then(function(){ return capi('pubcard', { admin: I.code, cid: r.id, owner: I.owner }); });
  });
}
function adminLink(){ return blogUrl() + '#admin=' + I.code + '.' + I.owner; }

/* ---------- Claude 에게 맡기는 글 ---------- */
function claudeText(){
  var c = BQ.S.cfg.company;
  return ['[바로 견적 업체 사이트 설치]',
    '고객 구글 계정: ' + (I.email || '(입력 필요)'),
    '블로그 주소: ' + (blogUrl() || '(입력 필요)'),
    '업체: ' + (c.name || '') + ' / 관리자 코드: ' + I.code,
    '',
    '브라우저로 아래를 끝까지 진행해 줘. 고객 계정 로그인과 비밀번호 입력은 내가 직접 한다.',
    '1. blogger.com 에서 위 주소로 블로그 만들기 (이미 있으면 건너뜀)',
    '2. script.new 로 새 Apps Script 프로젝트 "바로 견적 서버" 만들기. 설치 마법사 2단계의 Code.gs, appsscript.json 내용을 그대로 붙여 넣기 (프로젝트 설정에서 매니페스트 표시 켜기)',
    '3. console.cloud.google.com 에서 새 프로젝트 만들기 → Blogger API 사용 설정 → OAuth 동의 화면(외부, 앱 이름 바로 견적) 만들고 게시 → 프로젝트 번호 확인',
    '4. Apps Script 프로젝트 설정 > Google Cloud Platform 프로젝트 > 프로젝트 변경에 위 번호 넣기',
    '5. 편집기에서 setup 함수 실행 → 권한 허용',
    '6. 배포 > 새 배포 > 웹 앱 (실행: 나, 액세스: 모든 사용자) → 웹 앱 주소 복사',
    '7. 설치 마법사 3단계에 웹 앱 주소 넣고 연결 확인',
    '8. 4단계에서 테마 받기 → Blogger 테마 > HTML 편집에 통째로 붙여 넣고 저장 (기존 테마는 먼저 백업)',
    '9. 5단계 명함 게시 → 6단계 점검까지 확인',
    '10. 6단계 검색 등록: Blogger 설정에서 검색엔진 표시와 검색 설명 켜기, 맞춤 robots.txt 붙여 넣기. 네이버 서치어드바이저와 구글 서치 콘솔은 HTML 태그 코드를 받아 1단계에 넣고 테마를 다시 적용한 뒤 소유 확인, 사이트맵 sitemap.xml 제출. 끝나면 결과 알려 줘',
    '결제·카드 등록은 하지 말고 무료 사용량으로만 진행.'].join('\n');
}

/* ---------- 화면 ---------- */
function step(n, title, done, body){
  return '<section class="card ist' + (done ? ' ok' : '') + '"><h2><span class="sn">' + (done ? ic('check') : n) + '</span>' + title + '</h2>' + body + '</section>';
}
function install(){
  if (!BQ.DEMO){ ui.go('#/'); return; }
  load();
  var c = BQ.S.cfg.company, k = BQ.S.cfg.card, url = blogUrl(), h = [];
  h.push(ui.top('설치 마법사', { back: true }));
  h.push('<div class="wrap"><div class="pg-h" style="display:block"><h2>업체 사이트 설치 마법사</h2><p class="hint" style="margin:6px 0 0">고객 구글 계정에 <b>모바일 명함 + 견적 사이트</b>를 통째로 설치합니다. 이 기기에서 꾸민 명함 · 회사 정보 · 품목이 그대로 들어갑니다. 판매용 데모 사이트에서만 열리는 화면입니다.</p></div>');
  h.push('<div class="card ist-claude"><h2>' + ic('tool') + 'Claude에게 맡기기 (권장)</h2><p class="hint" style="margin:-6px 0 10px">1단계 정보를 넣은 뒤 아래 글을 Claude에게 붙여 넣으면 브라우저로 2 ~ 6단계를 진행합니다.</p><textarea class="in mono" rows="6" readonly data-ct>' + esc(claudeText()) + '</textarea><button class="btn pri full" style="margin-top:8px" data-a="copyclaude">' + ic('copy') + 'Claude용 글 복사</button></div>');
  /* 1 */
  h.push(step(1, '고객 · 업체 정보', !!(I.email && url && (c.name || k.name)),
    '<label class="fld"><span>고객 구글 계정</span><input class="in" data-i="email" inputmode="email" value="' + esc(I.email || '') + '" placeholder="customer@gmail.com"></label>' +
    '<label class="fld"><span>블로그 주소</span><div class="row"><input class="in" data-i="blog" value="' + esc(I.blog || '') + '" placeholder="예: oo-seolbi"><span class="suf">.blogspot.com</span></div></label>' +
    '<div class="kvline"><span>설치할 명함</span><b style="flex:1">' + esc(c.name || '(상호 없음)') + ' ' + esc(k.name || '') + '</b><a class="btn sm" href="#/card">꾸미기</a></div>' +
    '<div class="kvline"><span>품목 · 묶음</span><b style="flex:1">' + BQ.S.lib.items.length + '개 · ' + BQ.S.lib.bundles.length + '개</b><a class="btn sm" href="#/lib">편집</a></div>' +
    '<details class="seo-opt"' + (I.naver || I.google ? ' open' : '') + '><summary>검색 등록 확인 코드 (선택)</summary><p class="hint" style="margin:6px 0 8px">네이버 서치어드바이저와 구글 서치 콘솔에서 HTML 태그 방식으로 받은 코드를 넣으면 테마에 들어갑니다. 태그 전체를 붙여 넣어도 됩니다.</p>' +
    '<label class="fld"><span>네이버 서치어드바이저</span><input class="in mono" data-i="naver" value="' + esc(I.naver || '') + '" placeholder="naver-site-verification 값"></label>' +
    '<label class="fld"><span>구글 서치 콘솔</span><input class="in mono" data-i="google" value="' + esc(I.google || '') + '" placeholder="google-site-verification 값"></label></details>' +
    '<div class="kvline"><span>검색 노출 미리보기</span><b style="flex:1;font-weight:500;font-size:13.5px">' + esc(seoMeta(c, k).title) + '</b></div>' +
    '<div class="kvline"><span>관리자 코드</span><b style="flex:1" class="mono">' + esc(I.code) + '</b><button class="btn sm" data-a="newcode">새로 만들기</button></div>'));
  /* 2 */
  h.push(step(2, '블로그와 서버 만들기 (고객 계정)', !!I.gas,
    '<ol class="steps">' +
    '<li><b>블로그 만들기</b><span>고객 계정으로 <a href="https://www.blogger.com/" target="_blank" rel="noopener">blogger.com</a>에서 위 주소로 새 블로그를 만듭니다.</span><div class="row" style="margin-top:6px"><button class="btn sm" data-a="chkblog">' + ic('search') + '블로그 확인</button><span class="muted" data-r="blog" style="font-size:13px;align-self:center"></span></div></li>' +
    '<li><b>서버 코드 받기</b><span>이 블로그 주소와 관리자 코드가 미리 들어간 코드입니다.</span><div class="row" style="margin-top:6px"><button class="btn sm" data-a="dlgas">' + ic('download') + 'Code.gs</button><button class="btn sm" data-a="cpgas">' + ic('copy') + '코드 복사</button><button class="btn sm" data-a="dlman">' + ic('download') + 'appsscript.json</button></div></li>' +
    '<li><b>Apps Script 프로젝트</b><span><a href="https://script.new" target="_blank" rel="noopener">script.new</a> → 이름 "바로 견적 서버" → Code.gs 붙여 넣기 → 프로젝트 설정에서 매니페스트 표시 → appsscript.json 붙여 넣기</span></li>' +
    '<li><b>구글 클라우드 프로젝트</b><span><a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">새 프로젝트</a> → <a href="https://console.cloud.google.com/apis/library/blogger.googleapis.com" target="_blank" rel="noopener">Blogger API 사용</a> → <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noopener">OAuth 동의 화면</a> 만들고 <a href="https://console.cloud.google.com/auth/audience" target="_blank" rel="noopener">앱 게시</a> (테스트 상태로 두면 7일 뒤 연결이 끊깁니다) → 프로젝트 번호를 Apps Script 프로젝트 설정의 GCP 프로젝트에 넣기</span></li>' +
    '<li><b>setup 실행 → 웹 앱 배포</b><span>setup 함수를 실행해 권한을 허용하고, 배포 > 새 배포 > 웹 앱 (실행: 나, 액세스: 모든 사용자)</span></li></ol>'));
  /* 3 */
  h.push(step(3, '서버 연결 확인', !!I.gasOk,
    '<label class="fld"><span>웹 앱 주소</span><input class="in" data-i="gas" value="' + esc(I.gas || '') + '" placeholder="https://script.google.com/macros/s/.../exec"></label><button class="btn pri full" data-a="chkgas">' + ic('refresh') + '연결 확인</button><p class="hint" data-r="gas">' + (I.gasOk ? esc(I.gasOk) : '블로그 저장소 연결과 관리자 코드까지 확인합니다.') + '</p>'));
  /* 4 */
  h.push(step(4, '테마 적용', !!I.themeAt,
    '<p class="hint" style="margin:-6px 0 10px">명함 · 회사 정보 · 품목과 서버 주소가 들어간 완성 테마입니다. 고객 블로그 > 테마 > 맞춤설정 옆 메뉴 > 백업으로 기존 테마를 받아 둔 뒤, HTML 편집에 통째로 붙여 넣고 저장하세요.</p><div class="row"><button class="btn pri" data-a="dltheme">' + ic('download') + '테마 받기</button><button class="btn" data-a="cptheme">' + ic('copy') + '테마 복사</button></div>' + (url ? '<p class="hint"><a href="https://www.blogger.com/blog/themes/" target="_blank" rel="noopener">Blogger 테마 화면 열기</a></p>' : '')));
  /* 5 */
  h.push(step(5, '첫 화면 명함 게시 · 사장님 기기 등록', !!I.pubAt,
    '<button class="btn pri full" data-a="push">' + ic('upload') + '이 명함을 고객 사이트 첫 화면으로 게시</button><p class="hint" data-r="push">' + (I.pubAt ? '게시함 ' + esc(I.pubAt) : '작업 사진까지 고객 서버에 올립니다.') + '</p>' +
    '<div class="kvline" style="margin-top:10px"><span>사장님 링크</span><b style="flex:1;word-break:break-all;font-size:12.5px" class="mono">' + esc(url ? adminLink() : '블로그 주소를 먼저 넣으세요') + '</b></div><div class="qrbox" data-qr></div><p class="hint" style="text-align:center">사장님 휴대폰 카메라로 찍어 한 번 열면 그 휴대폰이 사장님 기기가 됩니다 (로그인 없음). 요청함 · 서류 만들기가 보입니다. 이 링크는 사장님께만 전하세요.</p><button class="btn full" data-a="cpadmin">' + ic('copy') + '사장님 링크 복사</button>'));
  /* 6 */
  h.push(step(6, '마무리 점검', false,
    '<ol class="steps"><li><b>손님 화면</b><span>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a>' : '블로그 주소') + '에서 명함이 바로 보이는지</span></li><li><b>견적 요청</b><span>손님 화면에서 견적 요청을 보내고, 사장님 휴대폰 요청함에 들어오는지</span></li><li><b>서류 링크</b><span>사장님 휴대폰에서 견적서를 링크로 보내고 승인까지 되는지</span></li><li><b>인계</b><span>고객에게 사장님 링크, 백업 방법(설정 > 백업)을 안내</span></li></ol><button class="btn full" data-a="reset">' + ic('trash') + '다음 고객 설치 준비 (입력값 지우기)</button>' +
    '<h3 class="seo-h">검색 등록</h3><ol class="steps">' +
    '<li><b>블로그 설정</b><span>설정 > 개인정보 보호에서 <b>검색엔진에 블로그 표시</b> 켜기, 설정 > 메타 태그에서 <b>검색 설명 사용</b> 켜고 아래 설명 넣기</span><div class="row" style="margin-top:6px"><button class="btn sm" data-a="cpdesc">' + ic('copy') + '검색 설명 복사</button></div></li>' +
    '<li><b>맞춤 robots.txt</b><span>설정 > 크롤러 및 색인 생성 > 맞춤 robots.txt 사용 켜고 붙여 넣기. 네이버, 구글, AI 검색 크롤러를 허용하고 검색 결과 페이지만 막습니다.</span><div class="row" style="margin-top:6px"><button class="btn sm" data-a="cprobots">' + ic('copy') + 'robots.txt 복사</button></div></li>' +
    '<li><b>네이버 서치어드바이저</b><span><a href="https://searchadvisor.naver.com/console/board" target="_blank" rel="noopener">사이트 등록</a> > HTML 태그 확인 (1단계에 코드 넣고 테마 다시 적용) > 요청 > 사이트맵 제출에 <span class="mono">sitemap.xml</span>, RSS 제출에 <span class="mono">' + esc((url || '') + 'feeds/posts/default?alt=rss') + '</span></span></li>' +
    '<li><b>구글 서치 콘솔</b><span><a href="https://search.google.com/search-console" target="_blank" rel="noopener">속성 추가</a> (URL 접두어) > HTML 태그 확인 > Sitemaps에 <span class="mono">sitemap.xml</span> 제출 > URL 검사에서 첫 화면 색인 요청</span></li>' +
    '<li><b>지도 등록</b><span>매장이나 사무실이 있으면 네이버 스마트플레이스, 구글 비즈니스 프로필에 같은 상호, 주소, 전화번호로 등록하고 홈페이지 칸에 이 블로그 주소를 넣습니다. 세 곳의 정보가 같아야 지역 검색과 AI 답변에 함께 잡힙니다.</span></li></ol>'));
  h.push('</div>');
  var r = ui.root(); r.innerHTML = h.join('');
  if (url) BQ.card.qrSVG(adminLink()).then(function(svg){ var q = r.querySelector('[data-qr]'); if (q) q.innerHTML = svg; }).catch(function(){});
  r.oninput = function(e){ var t = e.target; if (t.dataset.i){ I[t.dataset.i] = t.value.trim(); if (t.dataset.i === 'gas') I.gasOk = ''; save(); var ct = r.querySelector('[data-ct]'); if (ct) ct.value = claudeText(); } };
  r.onchange = function(e){
    if (e.target.dataset.i !== 'blog') return;
    /* 주소가 바뀌면 링크 · QR 을 다시 그림. 다음 칸으로 옮긴 포커스는 그대로 */
    setTimeout(function(){ var a = document.activeElement, k = a && a.dataset && a.dataset.i; install(); if (k){ var n = ui.root().querySelector('[data-i="' + k + '"]'); if (n){ n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (x){} } } }, 0);
  };
  r.onclick = function(e){
    var t = e.target.closest('[data-a]'); if (!t) return;
    function msg(k, s, bad){ var el = r.querySelector('[data-r="' + k + '"]'); if (el){ el.textContent = s; el.style.color = bad ? 'var(--bad)' : ''; } }
    switch (t.dataset.a){
      case 'copyclaude': ui.copy(claudeText()).then(function(){ BQ.toast('복사했습니다. Claude에게 붙여 넣으세요.'); }); break;
      case 'newcode': ui.confirm('관리자 코드를 새로 만들까요? 이미 설치한 서버가 있으면 Code.gs도 다시 넣어야 합니다.', '새로 만들기').then(function(ok){ if (ok){ I.code = u.uid(16); I.owner = u.uid(24); save(); install(); } }); break;
      case 'chkblog': msg('blog', '확인 중…'); checkBlog().then(function(b){ msg('blog', '찾았습니다: ' + (b.title || blogUrl())); }, function(er){ msg('blog', er.message, true); }); break;
      case 'dlgas': if (!blogUrl()) return BQ.toast('블로그 주소를 먼저 넣어 주세요'); dl(gasCode(), 'Code.gs'); break;
      case 'cpgas': if (!blogUrl()) return BQ.toast('블로그 주소를 먼저 넣어 주세요'); ui.copy(gasCode()).then(function(){ BQ.toast('Code.gs 내용을 복사했습니다'); }); break;
      case 'dlman': dl(GEN.manifest || '', 'appsscript.json', 'application/json'); break;
      case 'chkgas': msg('gas', '확인 중…'); checkGas().then(function(j){ var s = '연결됨 · 블로그: ' + (j.blog ? j.blog.name + ' (' + j.blog.url + ')' : '없음') + ' · 관리자 코드 ' + (j.admin ? '설정됨' : '없음 (setup 실행 필요)') + ' · 자동 작업 ' + j.triggers + '개'; I.gasOk = j.admin && j.blog ? s : ''; save(); msg('gas', s, !I.gasOk); if (I.gasOk) BQ.toast('서버 연결을 확인했습니다'); }, function(er){ msg('gas', er.message, true); }); break;
      case 'dltheme': case 'cptheme':
        if (!blogUrl() || !I.gas) return BQ.toast('블로그 주소와 웹 앱 주소를 먼저 넣어 주세요');
        themeXML().then(function(x){ I.themeAt = new Date().toLocaleString('ko-KR'); save(); if (t.dataset.a === 'dltheme') dl(x, 'theme-' + slug() + '.xml', 'text/xml;charset=utf-8'); else ui.copy(x).then(function(){ BQ.toast('테마를 복사했습니다 (' + Math.round(x.length / 1024) + 'KB)'); }); }, function(er){ BQ.toast(er.message); });
        break;
      case 'push':
        if (!I.gas) return BQ.toast('웹 앱 주소를 먼저 넣어 주세요');
        msg('push', '올리는 중…'); pushCard().then(function(){ I.pubAt = new Date().toLocaleString('ko-KR'); save(); msg('push', '게시했습니다. 고객 사이트 첫 화면에 이 명함이 나옵니다.'); }, function(er){ msg('push', er.message, true); });
        break;
      case 'cprobots': ui.copy(robotsTxt()).then(function(){ BQ.toast('robots.txt 내용을 복사했습니다'); }); break;
      case 'cpdesc': ui.copy(seoMeta(c, k).desc).then(function(){ BQ.toast('검색 설명을 복사했습니다'); }); break;
      case 'cpadmin': if (!blogUrl()) return; ui.copy(adminLink()).then(function(){ BQ.toast('사장님 링크를 복사했습니다'); }); break;
      case 'reset': ui.confirm('입력한 고객 정보와 코드를 지울까요? (이 기기의 명함 · 서류는 그대로)', '지우기').then(function(ok){ if (ok){ BQ.LS.del('inst'); install(); } }); break;
    }
  };
}
ui.addCSS([
'.ist h2 .sn{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:9px;background:var(--c2);color:var(--c);font-size:14px;font-weight:600}',
'.ist.ok h2 .sn{background:var(--ok);color:#fff}.ist.ok h2 .sn svg{width:16px;height:16px;stroke:#fff}',
'.ist-claude{background:#17202a;color:#fff;border-color:#17202a}.ist-claude .hint{color:#c9d1d9}.ist-claude .in{background:#0f151c;color:#e6ebf0;border-color:#2b3642}',
'.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}',
'.suf{flex:none!important;align-self:center;color:var(--sub);font-size:14px}',
'.qrbox:empty{display:none}',
'.seo-opt{margin:4px 0 10px}.seo-opt summary{cursor:pointer;color:var(--sub);font-size:14px;padding:6px 0}',
'.seo-h{font-size:15px;font-weight:600;margin:16px 0 6px}'
].join('\n'));

BQ.screens = BQ.screens || {};
BQ.screens.install = install;
BQ.install = { themeXML: function(){ load(); return themeXML(); }, gasCode: function(){ load(); return gasCode(); }, pushCard: function(){ load(); return pushCard(); }, adminLink: function(){ load(); return adminLink(); }, set: function(o){ load(); Object.assign(I, o); save(); } };
})();
/*BQ-INSTALL-END*/

/* 바로 견적 - 관리자: 접수·방문 통계 대시보드, 데이터 동기화, 실시간 요청 배지, 개인정보 처리방침, 이용 안내 */
(function(){
'use strict';
var BQ = window.BQ, S = BQ.S, u = BQ.u, ui = BQ.ui, esc = u.esc, won = u.won, num = u.num, ic = ui.ic;

/* ================= 방문 기록 (손님 기기, 개인 식별 정보 없음) ================= */
var sentPv = false;
function refCat(){
  try {
    if (/[?&]src=qr\b/.test(location.search)) return 'qr';
    var r = document.referrer; if (!r) return 'direct';
    var h = new URL(r).hostname;
    if (h === location.hostname) return 'direct';
    if (/naver\./.test(h)) return 'naver';
    if (/google\./.test(h)) return 'google';
    if (/daum\.|kakao/.test(h)) return 'kakao';
    if (/instagram|facebook|fb\.|threads/.test(h)) return 'sns';
    if (/youtube|youtu\.be/.test(h)) return 'youtube';
    if (/band\.us/.test(h)) return 'band';
    return 'other';
  } catch (e){ return 'other'; }
}
function beacon(body){
  if (!BQ.GAS) return;
  try { fetch(BQ.GAS, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) }); } catch (e){}
}
function track(ev, pg){
  if (ui.owner()) return;                       /* 사장님 기기는 세지 않음 */
  if (ev === 'pv'){
    if (sentPv) return; sentPv = true;
    var nv = !BQ.LS.get('vid', ''), day = u.today(), uv = BQ.LS.get('vday', '') !== day;
    if (nv) BQ.LS.set('vid', u.uid(10));
    BQ.LS.set('vday', day);
    beacon({ action: 'hit', ev: 'pv', nv: nv ? 1 : 0, u: uv ? 1 : 0, ref: refCat(), dev: window.matchMedia && window.matchMedia('(min-width:900px)').matches ? 'p' : 'm', pg: pg || 'card' });
    return;
  }
  beacon({ action: 'hit', ev: ev });
}
BQ.track = track;

/* ================= 통계 불러오기 ================= */
var statCache = null;
function loadStats(days){
  if (!BQ.GAS) return Promise.resolve({ days: [] });
  if (statCache && statCache.n >= days && Date.now() - statCache.at < 60000) return Promise.resolve(statCache.v);
  return BQ.api('stats', { admin: S.admin === 'demo' ? '' : S.admin, days: days }).then(function(v){ statCache = { n: days, at: Date.now(), v: v }; return v; });
}
BQ.stats = {
  load: loadStats,
  today: function(){ return loadStats(2).then(function(v){ var d = v.days || []; var t = d[d.length - 1], y = d[d.length - 2]; return { today: t && t.v ? t.v.pv : 0, yday: y && y.v ? y.v.pv : 0 }; }); }
};

/* ================= 사장님 데이터 동기화 (업체 사이트, 여러 기기) ================= */
var SYNC_KEYS = ['cfg', 'lib', 'quotes', 'customers', 'inbox'];
function canSync(){ return !BQ.DEMO && !!BQ.GAS && !!S.admin && S.admin !== 'demo'; }
var pushT = {}, applying = false;
function ver(){ return BQ.LS.get('sv', {}); }
function setVer(k, t){ var v = ver(); v[k] = t; BQ.LS.set('sv', v); }
function localData(k){ return k === 'cfg' ? S.cfg : k === 'lib' ? S.lib : k === 'quotes' ? S.quotes : k === 'customers' ? (BQ.LS.get('customers', []) || []) : S.inbox; }
function byId(a, b, key){
  var m = {}; (a || []).forEach(function(x){ m[x.id || x.name] = x; });
  (b || []).forEach(function(x){ var id = x.id || x.name, o = m[id]; if (!o || num(x[key]) > num(o[key])) m[id] = x; });
  return Object.keys(m).map(function(k){ return m[k]; });
}
function applyRemote(k, data){
  applying = true;
  try {
    if (k === 'cfg'){ var seq = S.cfg.seq; S.cfg = BQ.merge(u.clone(BQ.DEFAULT_CFG), data); if (seq && S.cfg.seq && seq.date === S.cfg.seq.date && seq.n > S.cfg.seq.n) S.cfg.seq = seq; BQ.saveCfg(); ui.setColor(S.cfg.company.color); }
    else if (k === 'lib'){ S.lib = data; BQ.saveLib(); }
    else if (k === 'quotes'){ S.quotes = byId(S.quotes, data, 'updated'); BQ.saveQuotes(); }
    else if (k === 'customers'){ S.customers = byId(S.customers, data, 'n'); BQ.LS.set('customers', S.customers); }
    else if (k === 'inbox'){
      var gone = S.gone || [];
      S.inbox = byId(S.inbox, data, 'mod').filter(function(r){ return gone.indexOf(r.id) < 0; });
      S.inbox.forEach(function(r){ var o = (data || []).filter(function(x){ return x.id === r.id; })[0]; if (o && o.seen) r.seen = true; });
      S.inbox.sort(function(a, b){ return String(b.at).localeCompare(String(a.at)); });
      BQ.saveInbox();
    }
  } finally { applying = false; }
}
function pull(){
  if (!canSync()) return Promise.resolve(false);
  return BQ.api('aget', { admin: S.admin }).then(function(all){
    var v = ver(), changed = false;
    SYNC_KEYS.forEach(function(k){
      var rec = all && all[k]; if (!rec) { if (!v[k]) schedule(k, 10); return; }
      if (num(rec.t) > num(v[k])){ applyRemote(k, rec.data); setVer(k, rec.t); changed = true; }
    });
    return changed;
  }).catch(function(){ return false; });
}
function push(k){
  if (!canSync()) return;
  var data = k === 'quotes' ? S.quotes.map(stripQ) : localData(k);
  BQ.api('aput', { admin: S.admin, key: k, data: data, base: ver()[k] || 0 }).then(function(r){
    if (r.conflict){ applyRemote(k, r.data); setVer(k, r.t); return BQ.api('aput', { admin: S.admin, key: k, data: k === 'quotes' ? S.quotes.map(stripQ) : localData(k), base: r.t, force: true }).then(function(x){ setVer(k, x.t); }); }
    setVer(k, r.t);
  }).catch(function(){ schedule(k, 30000); });
}
function stripQ(q){ return q; }
function schedule(k, ms){ clearTimeout(pushT[k]); pushT[k] = setTimeout(function(){ push(k); }, ms == null ? 2500 : ms); }
/* 저장할 때마다 서버로 (조용히) */
var lsSet = BQ.LS.set;
BQ.LS.set = function(k, v){ var ok = lsSet(k, v); if (!applying && SYNC_KEYS.indexOf(k) >= 0 && canSync()) schedule(k); return ok; };
BQ.sync = { pull: pull, push: push, can: canSync };

/* ================= 실시간 요청 배지 ================= */
function poll(){
  if (!ui.owner() || document.hidden) return;
  var p = canSync() ? pull() : Promise.resolve(false);
  p.then(function(ch){ return BQ.card.pull(false).then(function(n){ return n || ch; }); }).then(function(any){
    ui.badges();
    if (any && /^(#\/?|#\/inbox)?$/.test(location.hash)) ui.render();
  });
}
setInterval(poll, 45000);
document.addEventListener('visibilitychange', function(){ if (!document.hidden) poll(); });
window.addEventListener('storage', function(e){ if (e.key === 'bq_inbox'){ S.inbox = BQ.LS.get('inbox', []); ui.badges(); } });

/* ================= 관리자 확인 화면 ================= */
function gate(next){
  var r = ui.root(), h = [ui.top('관리자', { back: true }), '<div class="wrap">'];
  if (BQ.DEMO){
    h.push('<div class="card"><h2>' + ic('lock') + '관리자 화면</h2><p class="hint" style="margin:-4px 0 12px">체험용 데모에서는 누구나 관리자 화면을 열어 볼 수 있습니다. 입력한 내용은 이 기기에만 저장됩니다.</p><button class="btn pri full" data-demoadmin>관리자 화면 보기</button></div>');
  } else {
    h.push('<div class="card"><h2>' + ic('lock') + '관리자 기기 등록</h2><p class="hint" style="margin:-4px 0 12px">설치할 때 받은 관리자 등록 링크를 이 기기에서 한 번 열면 관리자 기기로 등록됩니다. 링크를 아래에 붙여 넣어도 됩니다.</p>' +
      '<label class="fld"><span>관리자 등록 링크</span><input class="in" data-ad placeholder="' + esc(BQ.SITE) + '#admin=..." autocomplete="off"></label><button class="btn pri full" data-reg>등록</button>' +
      '<p class="hint" style="margin-top:12px">링크를 잃어버렸다면 Apps Script 편집기에서 setup 함수를 실행하면 실행 기록에 관리자 코드가 다시 표시됩니다.</p></div>');
  }
  h.push('</div>' + ui.foot());
  r.innerHTML = h.join('');
  r.oninput = r.onchange = null;
  r.onclick = function(e){
    if (e.target.closest('[data-demoadmin]')){ S.admin = 'demo'; BQ.LS.set('admin', 'demo'); return next ? next() : ui.go('#/admin'); }
    if (e.target.closest('[data-reg]')){
      var v = r.querySelector('[data-ad]').value.trim(), m = v.match(/admin=([A-Za-z0-9]+)(?:\.([A-Za-z0-9]+))?/) || v.match(/^([A-Za-z0-9]{8,})$/);
      if (!m){ BQ.toast('링크를 확인해 주세요'); return; }
      location.hash = '#admin=' + m[1] + (m[2] ? '.' + m[2] : ''); location.reload();
    }
  };
}
function guard(fn){ return function(){ var a = arguments; if (!ui.owner()) return gate(function(){ fn.apply(null, a); }); return fn.apply(null, a); }; }
BQ.guard = guard;

/* ================= 대시보드 ================= */
var REF = { direct: '직접 방문 (링크, 저장한 명함)', qr: 'QR 코드', naver: '네이버', google: '구글', kakao: '카카오, 다음', sns: '인스타그램, 페이스북', youtube: '유튜브', band: '밴드', other: '기타 사이트' };
var EVN = { tel: '전화', sms: '문자', kakao: '카카오톡', mail: '이메일', map: '길찾기', vcf: '연락처 저장', share: '명함 공유', acc: '계좌 복사', reqopen: '요청 양식 열기' };
function day(iso){ return /T/.test(String(iso || '')) ? u.fmtAt(iso).slice(0, 10) : String(iso || '').slice(0, 10); }
function inRange(iso, from){ return day(iso) >= from; }
function ymd(d8){ return d8.slice(0, 4) + '-' + d8.slice(4, 6) + '-' + d8.slice(6, 8); }
function pct(a, b){ return b ? Math.round(a / b * 1000) / 10 : 0; }
function delta(cur, prev){
  if (!prev && !cur) return '<em class="dl">이전 기간과 같음</em>';
  if (!prev) return '<em class="dl up">이전 기간 0</em>';
  var p = Math.round((cur - prev) / prev * 100);
  return '<em class="dl' + (p > 0 ? ' up' : p < 0 ? ' dn' : '') + '">이전 ' + won(prev) + ' 대비 ' + (p > 0 ? '+' : '') + p + '%</em>';
}
function admin(){
  var days = admin.days || 30, r = ui.root();
  r.innerHTML = ui.top('', { nav: 'admin' }) + '<div class="wrap wide"><div class="pg-h"><h2>관리</h2><span class="sp"></span>' + periodSeg(days) + '</div>' +
    '<div class="asrch"><div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg><input class="in" type="search" data-aq placeholder="업체명, 건명, 문서번호, 전화번호" value="' + esc(admin.q || '') + '" autocomplete="off"></div><div data-ares></div></div><div data-dash><div class="empty">통계를 불러오는 중</div></div></div>' + ui.foot() + ui.tabbar('admin');
  r.onchange = null;
  r.oninput = function(e){ if (e.target.matches('[data-aq]')){ admin.q = e.target.value; findDocs(); } };
  findDocs();
  r.onclick = function(e){
    var t = e.target.closest('[data-days],[data-go],[data-a]'); if (!t) return;
    if (t.dataset.days){ admin.days = +t.dataset.days; return admin(); }
    if (t.dataset.go){ e.preventDefault(); return ui.go(t.dataset.go); }
    if (t.dataset.a === 'phone') return BQ.card.phoneSheet(null, admin);
  };
  loadStats(days * 2).catch(function(e){ return { days: [], err: e.message }; }).then(function(v){ drawDash(v, days); });
}
/* 발행한 서류 찾기: 업체(받는 분)·건명·문서번호·전화번호 */
function findDocs(){
  var box = ui.root().querySelector('[data-ares]'); if (!box) return;
  var q = String(admin.q || '').trim().toLowerCase().replace(/-/g, '');
  if (!q){ box.innerHTML = ''; return; }
  var hit = S.quotes.filter(function(d){
    var c = d.cust || {};
    return [c.name, c.manager, c.phone, c.bizNo, d.title, d.no, BQ.docT(d).name].join(' ').toLowerCase().replace(/-/g, '').indexOf(q) >= 0;
  }).sort(function(a, b){ return (b.updated || 0) - (a.updated || 0); });
  box.innerHTML = '<div class="ares-h">' + (hit.length ? '찾은 서류 ' + hit.length + '건' : '찾는 서류가 없습니다') + '</div>' + (hit.length ? '<div class="list ares">' + hit.slice(0, 30).map(function(d){
    return '<a class="li" href="#/q/' + d.id + '" data-go="#/q/' + d.id + '"><div class="m"><div class="t">' + esc((d.cust || {}).name || '이름 없음') + (d.title ? ' · ' + esc(d.title) : '') + '</div><div class="s"><span class="dtype">' + esc(BQ.docT(d).name) + '</span><span class="badge b-' + BQ.effStatus(d) + '">' + esc(BQ.stLabel(d)) + '</span> ' + u.fmtDate(d.date) + ' · ' + esc(d.no) + '</div></div><div class="r">' + won(BQ.calc(d).total) + '</div></a>';
  }).join('') + '</div>' + (hit.length > 30 ? '<a class="btn sm" href="#/docs" data-go="#/docs">서류함에서 모두 보기</a>' : '') : '');
}
function periodSeg(d){ return '<div class="seg" style="width:220px">' + [[7, '7일'], [30, '30일'], [90, '90일']].map(function(x){ return '<button data-days="' + x[0] + '" class="' + (d === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
function sumDays(list){
  var o = { pv: 0, uv: 0, nv: 0, ev: {}, ref: {}, dev: {}, h: [], pg: {} };
  for (var i = 0; i < 24; i++) o.h.push(0);
  list.forEach(function(x){ var v = x.v; if (!v) return; o.pv += v.pv || 0; o.uv += v.uv || 0; o.nv += v.nv || 0;
    ['ev', 'ref', 'dev', 'pg'].forEach(function(k){ var src = v[k] || {}; Object.keys(src).forEach(function(n){ o[k][n] = (o[k][n] || 0) + src[n]; }); });
    (v.h || []).forEach(function(n, i){ o.h[i] += n; }); });
  return o;
}
function drawDash(v, days){
  var box = ui.root().querySelector('[data-dash]'); if (!box) return;
  var all = (v && v.days) || [], cur = all.slice(-days), prev = all.slice(-days * 2, -days);
  var A = sumDays(cur), B = sumDays(prev);
  var from = cur.length ? ymd(cur[0].d) : u.addDays(u.today(), -days + 1), pfrom = u.addDays(from, -days);
  /* 요청 (명함·전화) */
  var rq = S.inbox.filter(function(x){ return inRange(x.at, from); }), rqp = S.inbox.filter(function(x){ return inRange(x.at, pfrom) && !inRange(x.at, from); });
  var card = rq.filter(function(x){ return BQ.card.chOf(x) === 'card'; }).length, phone = rq.length - card;
  var stg = {}; BQ.card.STAGE.forEach(function(s){ stg[s[0]] = 0; }); rq.forEach(function(x){ stg[BQ.card.stageOf(x)]++; });
  var resp = rq.filter(function(x){ return x.mod && x.stage && x.stage !== 'new'; }).map(function(x){ return (x.mod - new Date(x.at).getTime()) / 3600000; }).filter(function(hh){ return hh >= 0 && hh < 24 * 14; });
  var avgResp = resp.length ? resp.reduce(function(a, b){ return a + b; }, 0) / resp.length : null;
  /* 서류 */
  var qs = S.quotes.filter(function(q){ return inRange(q.date, from); });
  var quotes = qs.filter(function(q){ return (q.type || 'quote') === 'quote'; });
  var sent = quotes.filter(function(q){ return BQ.effStatus(q) !== 'draft'; }), appr = quotes.filter(function(q){ return q.status === 'approved'; });
  var apprAmt = appr.reduce(function(a, q){ return a + BQ.calc(q).total; }, 0);
  var inv = S.quotes.filter(function(q){ return q.type === 'invoice' && q.status !== 'draft'; });
  var paidNo = {}; S.quotes.filter(function(q){ return q.type === 'receipt'; }).forEach(function(q){ if (q.from) paidNo[q.from] = 1; });
  var unpaid = inv.filter(function(q){ return !q.paid && !paidNo[q.no]; }), unpaidAmt = unpaid.reduce(function(a, q){ return a + BQ.calc(q).total; }, 0);
  var rcpt = qs.filter(function(q){ return q.type === 'receipt'; }).reduce(function(a, q){ return a + BQ.calc(q).total; }, 0);
  var byType = {}; qs.forEach(function(q){ var t = q.type || 'quote'; byType[t] = (byType[t] || 0) + 1; });
  var contact = (A.ev.tel || 0) + (A.ev.sms || 0) + (A.ev.kakao || 0) + (A.ev.mail || 0), contactP = (B.ev.tel || 0) + (B.ev.sms || 0) + (B.ev.kakao || 0) + (B.ev.mail || 0);
  var reqServer = A.ev.req || 0;
  var h = [];
  if (v && v.err) h.push('<div class="card"><p class="hint" style="margin:0">방문 통계를 불러오지 못했습니다: ' + esc(v.err) + '. 요청과 서류 통계는 이 기기 기준으로 보여 드립니다.</p></div>');
  /* 핵심 숫자 */
  h.push('<div class="kpis k6">' +
    kpi('eye', '명함 방문', won(A.pv), delta(A.pv, B.pv)) +
    kpi('userplus', '방문자', won(A.uv), '<em class="dl">처음 온 방문자 ' + won(A.nv) + '명</em>') +
    kpi('phone', '연락 버튼', won(contact), delta(contact, contactP)) +
    kpi('inbox', '받은 요청', won(rq.length), '<em class="dl">명함 ' + card + '건, 전화 ' + phone + '건</em>', '#/inbox') +
    kpi('swap', '요청 전환율', pct(card, A.uv) + '%', '<em class="dl">방문자 중 명함으로 요청한 비율</em>') +
    kpi('check', '승인 금액', won(apprAmt), '<em class="dl">견적 ' + appr.length + '건 승인</em>', '#/docs') + '</div>');
  /* 방문 추이 */
  h.push('<div class="card"><h2>' + ic('chart') + '방문 추이<span class="sp"></span><span class="lg"><i class="l1"></i>방문</span><span class="lg"><i class="l2"></i>요청</span></h2>' + lineChart(cur, S.inbox) + '</div>');
  h.push('<div class="dash2">');
  /* 유입 경로 */
  var refs = Object.keys(A.ref).map(function(k){ return [REF[k] || k, A.ref[k]]; }).sort(function(a, b){ return b[1] - a[1]; });
  h.push('<div class="card"><h2>' + ic('globe') + '어디서 왔나요</h2>' + (refs.length ? bars(refs, A.pv) : '<p class="hint" style="margin:0">아직 방문 기록이 없습니다.</p>') + '</div>');
  /* 손님 행동 */
  var funnel = [['명함 방문', A.pv], ['연락 버튼 누름', contact], ['요청 양식 열기', A.ev.reqopen || 0], ['명함으로 요청 보냄', BQ.DEMO ? card : Math.max(card, reqServer)]];
  h.push('<div class="card"><h2>' + ic('arrowdown') + '방문에서 요청까지</h2>' + funnelHTML(funnel) + '</div>');
  /* 버튼별 */
  var evs = Object.keys(EVN).map(function(k){ return [EVN[k], A.ev[k] || 0]; }).filter(function(x){ return x[1]; }).sort(function(a, b){ return b[1] - a[1]; });
  h.push('<div class="card"><h2>' + ic('phone') + '많이 누른 버튼</h2>' + (evs.length ? bars(evs) : '<p class="hint" style="margin:0">아직 누른 기록이 없습니다.</p>') + '</div>');
  /* 기기·시간대 */
  var m = A.dev.m || 0, p = A.dev.p || 0;
  h.push('<div class="card"><h2>' + ic('clock') + '언제, 무엇으로 보나요</h2>' + (m + p ? '<div class="stack"><span style="width:' + pct(m, m + p) + '%"></span></div><div class="stk-l"><span>휴대폰 ' + pct(m, m + p) + '%</span><span>PC ' + pct(p, m + p) + '%</span></div>' : '') + hourChart(A.h) + '</div>');
  h.push('</div>');
  /* 요청 처리 */
  h.push('<div class="dash2">');
  h.push('<div class="card"><h2>' + ic('inbox') + '요청 처리 현황<span class="sp"></span><button class="btn sm" data-a="phone">' + ic('phone') + '전화 접수</button></h2>' +
    '<div class="tile2"><div><small>명함으로 받은 요청</small><b>' + card + '</b></div><div><small>전화로 받은 요청</small><b>' + phone + '</b></div><div><small>이전 기간 전체</small><b>' + rqp.length + '</b></div></div>' +
    bars(BQ.card.STAGE.map(function(s){ return [s[1], stg[s[0]]]; }), rq.length || 1) +
    '<p class="hint">' + (avgResp == null ? '연락한 요청에 단계를 표시하면 평균 응답 시간이 나옵니다.' : '요청부터 연락까지 평균 ' + (avgResp < 1 ? Math.round(avgResp * 60) + '분' : (Math.round(avgResp * 10) / 10) + '시간')) + '</p></div>');
  /* 서류·돈 */
  h.push('<div class="card"><h2>' + ic('folder') + '서류와 돈</h2><div class="tile2">' +
    '<div><small>보낸 견적</small><b>' + sent.length + '</b></div><div><small>승인율</small><b>' + pct(appr.length, sent.length) + '%</b></div><div><small>영수 금액</small><b>' + won(rcpt) + '</b></div></div>' +
    '<a class="due" href="#/docs"><span>' + ic('wallet') + '받을 돈 (보낸 청구서 중 영수증 없는 것)</span><b>' + won(unpaidAmt) + '원</b><small>' + unpaid.length + '건</small></a>' +
    (Object.keys(byType).length ? '<div class="hint" style="margin-top:12px">이 기간에 만든 서류: ' + BQ.DOC_ORDER.filter(function(t){ return byType[t]; }).map(function(t){ return BQ.DOCS[t].name + ' ' + byType[t]; }).join(', ') + '</div>' : '') + '</div>');
  h.push('</div>');
  /* 관리 바로가기 */
  h.push('<div class="sh2"><h3>관리</h3></div><div class="mgrid">' +
    mlink('#/card', 'idcard', '명함 편집', '사진, 소개, 서비스와 가격, 작업 사진') +
    mlink('#/settings/company', 'building', '회사 정보', '상호, 사업자번호, 계좌, 로고, 도장') +
    mlink('#/lib', 'box', '품목과 단가', '자주 쓰는 품목, 묶음') +
    mlink('#/settings/doc', 'd_quote', '서류 기본값', '유효기간, 결제 조건, 칸 이름') +
    mlink('#/settings/backup', 'download', '백업', '파일로 내려받기, 되살리기') +
    mlink('#/privacy', 'shield', '개인정보 처리방침', '손님에게 보이는 안내') + '</div>');
  h.push('<p class="hint" style="margin-top:16px">' + (BQ.DEMO ? '체험용 데모: 방문 통계는 실제 데모 사이트 방문 기록이고, 요청과 서류 통계는 이 기기에 저장된 내용입니다.' : '방문 통계는 손님 기기에서 이름, 전화번호 없이 숫자만 모읍니다. 사장님 기기의 방문은 세지 않습니다.') + '</p>');
  box.innerHTML = h.join('');
}
function kpi(i, t, val, sub, href){ return '<' + (href ? 'a href="' + href + '"' : 'div') + ' class="kpi"><small>' + ic(i) + t + '</small><b>' + val + '</b>' + sub + '</' + (href ? 'a' : 'div') + '>'; }
function mlink(href, i, t){ return '<a class="ml" href="' + href + '"><span class="di">' + ic(i) + '</span><b>' + t + '</b>' + ic('right') + '</a>'; }
function bars(rows, total){
  var max = Math.max.apply(null, rows.map(function(r){ return r[1]; }).concat([1]));
  return '<div class="bars">' + rows.map(function(r){ return '<div class="br"><span class="bl">' + esc(r[0]) + '</span><span class="bt"><i style="width:' + Math.round(r[1] / max * 100) + '%"></i></span><span class="bv">' + won(r[1]) + (total ? '<small>' + pct(r[1], total) + '%</small>' : '') + '</span></div>'; }).join('') + '</div>';
}
function funnelHTML(rows){
  var top = rows[0][1] || 1;
  return '<div class="fun">' + rows.map(function(r, i){ var w = Math.max(4, Math.round(r[1] / top * 100)); return '<div class="fr"><div class="fn-l"><span>' + esc(r[0]) + '</span><b>' + won(r[1]) + '</b>' + (i ? '<small>' + pct(r[1], rows[i - 1][1]) + '%</small>' : '') + '</div><div class="fn-t"><i style="width:' + w + '%"></i></div></div>'; }).join('') + '</div>';
}
function lineChart(days, inbox){
  var W = 1000, H = 240, L = 40, B = 24, T = 8, n = days.length || 1;
  var pv = days.map(function(x){ return x.v ? x.v.pv : 0; });
  var rq = days.map(function(x){ var d = ymd(x.d); return inbox.filter(function(r){ return day(r.at) === d; }).length; });
  var max = Math.max(4, Math.max.apply(null, pv.concat(rq)));
  var step = Math.pow(10, Math.floor(Math.log10(max))), nice = Math.ceil(max / step) * step;
  function X(i){ return L + (n === 1 ? (W - L) / 2 : i * (W - L - 8) / (n - 1)); }
  function Y(v){ return T + (H - T - B) * (1 - v / nice); }
  var g = [];
  for (var k = 0; k <= 4; k++){ var val = nice * k / 4, y = Y(val); g.push('<line x1="' + L + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="rgba(31,27,22,.08)"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#7b7266">' + won(val) + '</text>'); }
  var bw = Math.max(2, Math.min(12, (W - L) / n * 0.5));
  rq.forEach(function(v, i){ if (v) g.push('<rect x="' + (X(i) - bw / 2) + '" y="' + Y(v) + '" width="' + bw + '" height="' + (Y(0) - Y(v)) + '" rx="2" fill="#c9bfae"/>'); });
  g.push('<polyline fill="none" stroke="var(--c)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' + pv.map(function(v, i){ return X(i) + ',' + Y(v); }).join(' ') + '"/>');
  var lab = Math.max(1, Math.ceil(n / 7));
  days.forEach(function(x, i){ if (i % lab === 0 || i === n - 1) g.push('<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="' + (i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle') + '" font-size="11" fill="#7b7266">' + (+x.d.slice(4, 6)) + '/' + (+x.d.slice(6, 8)) + '</text>'); });
  var hot = days.map(function(x, i){ return '<rect x="' + (X(i) - (W - L) / n / 2) + '" y="0" width="' + ((W - L) / n) + '" height="' + (H - B) + '" fill="transparent"><title>' + (+x.d.slice(4, 6)) + '월 ' + (+x.d.slice(6, 8)) + '일: 방문 ' + pv[i] + ', 요청 ' + rq[i] + '</title></rect>'; }).join('');
  return '<svg class="lc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일별 방문과 요청">' + g.join('') + hot + '</svg>';
}
function hourChart(hs){
  var max = Math.max.apply(null, hs.concat([1])), top = hs.indexOf(max);
  return '<div class="hc" aria-label="시간대별 방문">' + hs.map(function(v, i){ return '<i title="' + i + '시: ' + v + '" style="height:' + Math.max(2, Math.round(v / max * 100)) + '%"' + (v && i === top ? ' class="on"' : '') + '></i>'; }).join('') + '</div><div class="hc-l"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>23시</span></div>' + (hs.some(Boolean) ? '<p class="hint">가장 많이 보는 시간: ' + top + '시대</p>' : '');
}
ui.addCSS([
'.kpis.k6{grid-template-columns:repeat(2,1fr)}',
'.kpi .dl{font-style:normal;font-size:12px;color:var(--mut)}.kpi .dl.up{color:var(--ok)}.kpi .dl.dn{color:var(--bad)}',
'.lc{width:100%;height:auto;display:block}.lc text{font-family:inherit}',
'.lg{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:400;color:var(--sub)}.lg i{display:inline-block;width:12px;height:3px;border-radius:2px;background:var(--c)}.lg i.l2{height:8px;width:8px;background:#c9bfae}',
'.dash2{display:grid;gap:0 12px}',
'.bars{display:grid;gap:8px}',
'.br{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,2fr) auto;gap:12px;align-items:center;font-size:15px}',
'.bl{overflow-wrap:anywhere;word-break:keep-all;line-height:1.35}',
'.bt{height:8px;border-radius:4px;background:var(--raised);overflow:hidden}.bt i{display:block;height:100%;background:#8f8576;border-radius:4px}',
'.br:first-child .bt i{background:var(--c)}',
'.bv{text-align:right;font-weight:500;white-space:nowrap}.bv small{margin-left:6px;color:var(--mut);font-weight:400;font-size:12px}',
'.fun{display:grid;gap:12px}',
'.fn-l{display:flex;align-items:baseline;gap:8px;font-size:13.5px}.fn-l span{flex:1}.fn-l b{font-weight:600}.fn-l small{color:var(--mut);font-size:12px;min-width:44px;text-align:right}',
'.fn-t{height:12px;margin-top:4px;border-radius:4px;background:var(--raised)}.fn-t i{display:block;height:100%;border-radius:4px;background:var(--c);opacity:.85}',
'.fr+.fr .fn-t i{opacity:.6}.fr+.fr+.fr .fn-t i{opacity:.45}',
'.stack{height:10px;border-radius:5px;background:#c9bfae;overflow:hidden}.stack span{display:block;height:100%;background:var(--c)}',
'.stk-l{display:flex;justify-content:space-between;font-size:12.5px;color:var(--sub);margin:6px 0 16px}',
'.hc{display:grid;grid-template-columns:repeat(24,1fr);gap:2px;align-items:end;height:80px}.hc i{display:block;background:#d6ccbc;border-radius:2px 2px 0 0}.hc i.on{background:var(--c)}',
'.hc-l{display:flex;justify-content:space-between;font-size:11px;color:var(--mut);margin-top:4px}',
'.tile2{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}.tile2 div{padding:12px;border-radius:8px;background:var(--raised)}.tile2 small{display:block;font-size:12px;color:var(--sub)}.tile2 b{font-size:20px;font-weight:600}',
'.due{display:grid;grid-template-columns:1fr auto;gap:2px 12px;align-items:center;padding:12px 16px;border:1px solid var(--line);border-radius:10px;color:var(--ink);text-decoration:none}.due span{display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--sub)}.due b{font-size:18px;font-weight:600}.due small{grid-column:2;text-align:right;color:var(--mut);font-size:12px}',
'.mgrid{display:grid;grid-template-columns:1fr;gap:8px}',
'.ml{display:flex;gap:12px;align-items:center;padding:12px 16px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);text-decoration:none;transition:background-color .15s var(--ease)}.ml:hover{background:#fff}',
'.ml{min-height:60px}.ml .di{color:var(--sub)}.ml b{flex:1;display:block;font-weight:500;font-size:16.5px}.ml>svg:last-child{width:18px;height:18px;color:var(--mut)}',
'.asrch{margin:0 0 16px}.asrch .search svg{top:16px;left:14px;width:20px;height:20px}.asrch .search .in{height:52px;font-size:16.5px;border-radius:14px;padding-left:44px}',
'.ares-h{margin:12px 2px 6px;font-size:14px;color:var(--sub)}.ares{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:0 12px}.ares .li{color:var(--ink);text-decoration:none}.ares .t{font-size:16px}.ares .s{font-size:13.5px}',
'@media (max-width:899px){.kpi small{font-size:14px}.kpi b{font-size:26px}.kpi em,.kpi .dl{font-size:13px}.card h2{font-size:17.5px}.fn-l{font-size:15px}.tile2 small{font-size:13px}.tile2 b{font-size:18px}.stk-l{font-size:14px}.hc-l{font-size:12.5px}.lg{font-size:13px}.pg-h{flex-wrap:wrap;gap:12px}.pg-h .seg{width:100%!important}}',
'.doc-page{max-width:760px}.doc-page h1{font-size:24px;font-weight:600;margin:20px 0 4px}.doc-page h2{font-size:17px;font-weight:600;margin:28px 0 8px}.doc-page p,.doc-page li{font-size:14.5px;line-height:1.8;color:var(--ink2)}.doc-page ul,.doc-page ol{padding-left:20px}',
'.doc-page table{width:100%;border-collapse:collapse;font-size:13.5px;margin:8px 0}.doc-page th,.doc-page td{border:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}.doc-page th{background:var(--raised);font-weight:500;white-space:nowrap}',
'@media (min-width:900px){.kpis.k6{grid-template-columns:repeat(6,1fr)}.dash2{grid-template-columns:1fr 1fr}.mgrid{grid-template-columns:repeat(3,1fr)}}'
].join('\n'));

/* ================= 개인정보 처리방침 (업체 기준) ================= */
function privacy(){
  var c = S.cfg.company, demoCard = !ui.owner() && !BQ.card.hasMine() && BQ.DEMO;
  if (demoCard || (!ui.owner() && BQ.MODE === 'biz' && !BQ.card.hasMine())){ var mc = BQ.LS.get('maincard', null) || (BQ.SEED && BQ.SEED.card) || null; c = demoCard ? BQ.card.DEMO.c : ((mc && mc.c) || c); }
  var name = c.name || '당사', who = c.ceo || '대표자', tel = c.phone || c.mobile || '', mail = c.email || '';
  var eff = S.cfg.policyDate || '2026-12-05';
  var h = [];
  h.push(ui.top('개인정보 처리방침', { back: true }));
  h.push('<div class="wrap"><article class="doc-page">');
  h.push('<h1>개인정보 처리방침</h1><p>' + esc(name) + '(이하 "업체")는 「개인정보 보호법」 제30조에 따라 손님의 개인정보를 어떻게 다루는지 알려 드리고, 관련 고충을 빠르게 처리하기 위해 이 처리방침을 둡니다.</p>');
  h.push('<h2>1. 처리하는 개인정보와 목적</h2><table><tr><th>구분</th><th>항목</th><th>목적</th></tr>' +
    '<tr><td>견적, 상담 요청</td><td>연락처(필수), 성함, 현장 주소, 희망 날짜, 요청 내용, 현장 사진(선택)</td><td>견적, 상담을 위한 연락과 견적서 작성</td></tr>' +
    '<tr><td>서류 확인, 승인</td><td>승인하신 분의 성함, 승인 시각, 서류 지문(위변조 확인 값)</td><td>견적서 등 서류 내용 확인과 거래 기록</td></tr>' +
    '<tr><td>방문 통계</td><td>방문 수, 유입 경로 종류, 기기 종류(휴대폰, PC), 버튼 클릭 수</td><td>명함 페이지 개선. 개인을 알아볼 수 없는 숫자만 모읍니다</td></tr></table>' +
    '<p>업체는 손님이 직접 입력하신 정보만 받습니다. 주민등록번호, 계좌 비밀번호 같은 정보는 받지 않습니다. 방문 통계를 위해 이 브라우저에 "이미 방문함" 표시와 방문 날짜만 저장하며, 이 값으로 개인을 알아보지 않습니다.</p>');
  h.push('<h2>2. 보유 기간과 파기</h2><p>견적, 상담 요청 정보는 상담이 끝난 날부터 1년이 지나면 지체 없이 파기합니다. 거래가 성사된 경우 관계 법령에서 보관을 정한 기록(계약, 대금 결제, 재화 공급 기록 등)은 그 법령이 정한 기간 동안 보관한 뒤 파기합니다. 전자 파일은 복구할 수 없는 방법으로 지웁니다.</p>');
  h.push('<h2>3. 제3자 제공</h2><p>업체는 손님의 개인정보를 제3자에게 제공하지 않습니다. 법령에 특별한 규정이 있는 경우에만 예외로 합니다.</p>');
  h.push('<h2>4. 처리 위탁과 국외 이전</h2><p>업체는 요청과 서류를 저장하기 위해 아래 서비스를 이용합니다.</p><table><tr><th>받는 곳</th><td>Google LLC (Blogger, Google Apps Script)</td></tr><tr><th>이전 국가</th><td>미국 등 Google 데이터센터 소재 국가</td></tr><tr><th>이전 항목</th><td>1번 표의 견적, 상담 요청 정보와 서류 정보</td></tr><tr><th>이전 시기와 방법</th><td>요청을 보내거나 서류를 확인할 때 암호화된 통신(HTTPS)으로 전송</td></tr><tr><th>목적과 보유 기간</th><td>데이터 저장. 2번의 보유 기간과 같음</td></tr></table><p>국외 이전을 원하지 않으시면 견적 요청 양식 대신 전화로 문의하실 수 있습니다.</p>');
  h.push('<h2>5. 손님의 권리</h2><p>손님은 언제든지 자신의 개인정보 열람, 정정, 삭제, 처리 정지를 요청할 수 있습니다. 아래 연락처로 요청하시면 지체 없이 처리하고 결과를 알려 드립니다.</p>');
  h.push('<h2>6. 안전성 확보 조치</h2><ul><li>관리자 화면은 등록한 관리자 기기에서만 열립니다.</li><li>서류 링크는 추측하기 어려운 주소를 쓰고, 필요하면 비밀번호를 걸 수 있습니다.</li><li>모든 전송은 암호화된 통신(HTTPS)으로 합니다.</li></ul>');
  h.push('<h2>7. 개인정보 보호책임자</h2><table><tr><th>책임자</th><td>' + esc(who) + '</td></tr>' + (tel ? '<tr><th>전화</th><td>' + esc(tel) + '</td></tr>' : '') + (mail ? '<tr><th>이메일</th><td>' + esc(mail) + '</td></tr>' : '') + (c.address ? '<tr><th>주소</th><td>' + esc(String(c.address).replace(/\n/g, ' ')) + '</td></tr>' : '') + '</table>');
  h.push('<h2>8. 권익 침해 구제</h2><p>개인정보 침해에 대한 신고나 상담이 필요하면 아래 기관에 문의하실 수 있습니다.</p><ul><li>개인정보분쟁조정위원회: (국번 없이) 1833-6972, www.kopico.go.kr</li><li>개인정보침해신고센터: (국번 없이) 118, privacy.kisa.or.kr</li><li>대검찰청: (국번 없이) 1301, www.spo.go.kr</li><li>경찰청: (국번 없이) 182, ecrm.police.go.kr</li></ul>');
  h.push('<h2>9. 처리방침 변경</h2><p>이 처리방침은 ' + u.fmtDate(eff) + '부터 적용됩니다. 내용이 바뀌면 이 페이지에서 바뀐 내용과 적용일을 알려 드립니다.</p>');
  if (ui.owner()) h.push('<p class="hint">사장님께: 이 내용은 회사 정보(설정 &gt; 회사 정보)로 자동으로 채워집니다. 업종에 따라 보관 기간이나 항목이 다르면 전문가와 확인한 뒤 고쳐 쓰세요.</p>');
  h.push('</article></div>' + ui.foot(c));
  var r = ui.root(); r.innerHTML = h.join(''); r.onclick = r.oninput = r.onchange = null;
}

/* ================= 이용 안내 ================= */
function guide(){
  var h = [ui.top('이용 안내', { back: true }), '<div class="wrap"><article class="doc-page"><h1>이용 안내</h1>'];
  h.push('<h2>손님께</h2><ol>' +
    '<li><b>견적 요청</b>: 명함의 견적 요청 버튼을 누르고 연락처와 현장 사진을 남기면 업체가 확인하고 연락드립니다. 전화로 바로 문의하셔도 됩니다.</li>' +
    '<li><b>서류 확인</b>: 카카오톡이나 문자로 받은 서류 링크를 열면 견적서, 거래명세서 등을 바로 볼 수 있습니다. 견적서는 링크에서 승인하거나 수정을 요청할 수 있고, 승인한 서류에는 확인 도장과 시각이 남습니다.</li>' +
    '<li><b>연락처 저장</b>: 명함의 연락처 저장 버튼을 누르면 휴대폰 연락처에 바로 추가됩니다.</li></ol>');
  h.push('<h2>사장님께</h2><ol>' +
    '<li><b>관리자 기기 등록</b>: 설치할 때 받은 관리자 등록 링크를 휴대폰과 PC에서 한 번씩 열면 두 기기 모두 관리자 화면이 열립니다.</li>' +
    '<li><b>명함 편집</b>: 바닥글의 명함 편집에서 사진, 소개, 서비스와 가격, 작업 사진, 버튼 순서를 언제든 바꿀 수 있습니다. 저장하면 바로 손님 화면에 반영됩니다.</li>' +
    '<li><b>요청 처리</b>: 새 요청이 오면 위쪽 요청함에 숫자가 뜹니다. 접수, 연락함, 견적 보냄, 계약, 보류 순서로 단계를 표시하고, 버튼 한 번으로 견적서를 만드세요.</li>' +
    '<li><b>전화 접수</b>: 전화로 받은 문의도 요청함의 전화 접수로 남기면 통계에 명함 요청과 나뉘어 잡힙니다.</li>' +
    '<li><b>서류 7종</b>: 견적서, 발주서, 납품서, 납품확인서, 거래명세서, 청구서, 영수증. 한 번 입력한 서류는 메뉴의 다른 서류로 바꾸기에서 바로 이어 만들 수 있습니다.</li>' +
    '<li><b>여러 기기</b>: 회사 정보, 품목, 서류, 요청 기록은 업체 서버에 저장되어 등록한 관리자 기기끼리 맞춰집니다. 서류에 넣은 사진은 찍은 기기에 저장되고, 링크로 보낸 사진은 서버에 함께 올라갑니다.</li>' +
    '<li><b>세금계산서</b>: 세금계산서는 국세청 홈택스에서 발행합니다. 거래명세서의 공급가액과 세액을 그대로 옮겨 적으면 됩니다.</li></ol>');
  h.push('</article></div>' + ui.foot());
  var r = ui.root(); r.innerHTML = h.join(''); r.onclick = r.oninput = r.onchange = null;
}

BQ.screens = BQ.screens || {};
BQ.screens.admin = guard(admin); BQ.screens.privacy = privacy; BQ.screens.guide = guide; BQ.screens.gate = gate;
})();

/* 바로 견적 - 고객 견적 보기·승인, 맞춤형 사이트 안내, 시작 */
(function(){
'use strict';
var BQ = window.BQ, S = BQ.S, u = BQ.u, ui = BQ.ui, esc = u.esc, bare = u.bare, won = u.won, num = u.num, ic = ui.ic;

/* ================= 고객이 보는 견적 ================= */
var V = null;
function view(sid){
  var r = ui.root();
  r.innerHTML = '<div class="wrap"><div class="empty">서류를 불러오는 중…</div></div>';
  load(sid, '');
}
function load(sid, pw){
  BQ.api('view', { sid: sid, pw: pw }).then(function(d){
    if (d.needPw) return askPw(sid, d.bad);
    document.title = BQ.docT(d.quote).name;
    if (BQ.track) BQ.track('pv', 'doc');
    V = { sid: sid, pw: pw, q: d.quote, cfg: d.cfg, status: d.status, resp: d.resp, exp: d.exp, plan: d.quote.plan || 0, opt: {}, photos: {} };
    if (d.resp && d.resp.choice){ V.plan = d.resp.choice.plan || 0; V.opt = d.resp.choice.opt || {}; }
    ui.setColor((d.cfg.company || {}).color);
    draw();
    (V.q.photos || []).forEach(function(p){ BQ.api('pphoto', { sid: sid, pid: p.id, pw: pw }).then(function(x){ V.photos[p.id] = x.data; var im = document.querySelector('img[data-vp="' + p.id + '"]'); if (im) im.src = x.data; vdoc(); }).catch(function(){}); });
  }).catch(function(e){
    ui.root().innerHTML = '<div class="wrap"><div class="card" style="margin-top:24px;text-align:center"><h2 style="justify-content:center">서류를 열 수 없습니다</h2><p class="hint">' + esc(e.message) + '</p><p class="hint">보낸 분께 링크를 다시 요청해 주세요.</p></div>' + makeOwn() + '</div>';
  });
}
function askPw(sid, bad){
  ui.root().innerHTML = '<div class="wrap"><div class="card" style="margin-top:24px"><h2>' + ic('lock') + '비밀번호가 걸린 서류</h2><p class="hint" style="margin:-6px 0 12px">보낸 분께 받은 비밀번호를 넣어 주세요.</p>' + (bad ? '<p style="color:var(--bad);font-size:14px;margin:0 0 8px">비밀번호가 맞지 않습니다.</p>' : '') + '<input class="in" data-pw inputmode="numeric" autocomplete="off"><button class="btn pri full" style="margin-top:10px" data-go>열기</button></div></div>';
  var i = ui.root().querySelector('[data-pw]'); i.focus();
  function go(){ load(sid, i.value); }
  ui.root().querySelector('[data-go]').onclick = go;
  i.onkeydown = function(e){ if (e.key === 'Enter') go(); };
}
function draw(){
  var q = V.q, cfg = V.cfg, co = cfg.company || {}, sh = cfg.show || {}, c = BQ.calc(q, V.plan, V.opt), p = q.plans[V.plan] || q.plans[0];
  var T = BQ.docT(q), al = function(k){ return BQ.allow(q, k); }, isQ = (q.type || 'quote') === 'quote';
  var done = V.status === 'approved', expired = al('valid') && q.validDays && u.addDays(q.date, q.validDays) < u.today() && !done;
  var h = [];
  var cd = cfg.card || {}, ph0 = cd.photo || co.logo, callNo = co.mobile || co.phone;
  h.push('<header class="top"><div class="ti n">' + (ph0 ? '<img src="' + esc(ph0) + '" style="width:32px;height:32px;border-radius:10px;object-fit:cover">' : '<span class="brand"><i>' + esc((co.name || '견적').slice(0, 2)) + '</i></span>') + '<h1>' + esc(co.name || T.name) + '</h1>' + (callNo ? '<a class="ib" href="tel:' + esc(callNo) + '" aria-label="전화">' + ic('phone') + '</a>' : '') + '</div></header>');
  h.push('<div class="wrap">');
  if (cfg.demo) h.push('<a href="' + esc(BQ.SITE) + '" target="_blank" rel="noopener" style="display:block;margin:12px 0;padding:14px 16px;border-radius:14px;background:#f3efe7;border:1px solid #e3dac8;color:#1d3448;text-decoration:none;font-size:13px;line-height:1.55"><b style="display:block;font-size:14.5px">바로 견적 체험판으로 만든 서류입니다</b>현장에서 견적서를 쓰고 링크로 보내는 모바일 견적 사이트 · 우리 업체용 만들기 →</a>');
  h.push('<div class="card"><div class="muted" style="font-size:13px">' + esc(q.no) + (q.ver > 1 ? ' · 수정 ' + q.ver + '차' : '') + ' · ' + u.fmtDate(q.date) + '</div><h2 style="font-size:20px;margin:4px 0 2px">' + esc(bare(q.cust.name)) + (bare(q.cust.name) ? ' 님 ' : '') + T.name + '</h2>' + (q.title ? '<div style="font-weight:600">' + esc(q.title) + '</div>' : '') + (q.cust.address ? '<div class="hint">' + esc(q.cust.address) + '</div>' : ''));
  h.push('<div style="margin-top:14px;padding:14px;border-radius:12px;background:var(--c2)"><div class="muted" style="font-size:13px">' + T.sum + (q.vat === 'exempt' ? ' (면세)' : ' (부가세 포함)') + '</div><div style="font-size:26px;font-weight:600;letter-spacing:-.5px" data-k="vt">' + won(c.total) + '원</div><div class="muted" style="font-size:12.5px" data-k="vk">일금 ' + u.korAmount(c.total) + '</div></div>');
  if (done) h.push('<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:#e2eddf;color:var(--ok);font-weight:600;font-size:14px">' + ic('check') + ' ' + esc(V.resp.name) + ' 님이 ' + esc(V.resp.at) + '에 ' + T.done + '한 ' + T.name + '입니다</div>');
  else if (V.status === 'change') h.push('<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:#f5e2d6;color:#8f3f12;font-size:14px">수정을 요청하셨습니다. 수정된 서류가 오면 이 링크에서 다시 확인할 수 있습니다.</div>');
  else if (expired) h.push('<div style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--raised);color:var(--sub);font-size:14px">유효기간(' + u.fmtDate(u.addDays(q.date, q.validDays)) + ')이 지난 견적입니다. 보낸 분께 확인해 주세요.</div>');
  else if (al('valid') && q.validDays) h.push('<p class="hint">' + u.fmtDate(u.addDays(q.date, q.validDays)) + '까지 유효한 견적입니다.</p>');
  else h.push('<p class="hint">' + T.date + ' ' + u.fmtDate(q.date) + (al('due') && q.due ? ' · ' + T.due + ' ' + u.fmtDate(q.due) : '') + '</p>');
  h.push('</div>');
  h.push('<div class="card"><h2>' + ic('pdf') + esc(T.name) + ' 양식으로 보기</h2><div id="vdoc"></div><div class="row" style="margin-top:10px;flex-wrap:wrap;gap:8px"><button class="btn sm" data-va="zoom">크게 보기</button><button class="btn sm" data-va="pdf">' + ic('pdf') + 'PDF 저장</button><button class="btn sm" data-va="img">' + ic('image') + '이미지 저장</button><button class="btn sm" data-va="print">' + ic('print') + '인쇄</button></div></div>');
  // 안 선택
  if (q.plans.length > 1){
    h.push('<div class="card"><h2>안 선택</h2><div class="seg">' + q.plans.map(function(pl, i){ var t = BQ.calc(q, i, V.opt).total; return '<button data-vplan="' + i + '" class="' + (i === V.plan ? 'on' : '') + '"' + (done ? ' disabled' : '') + '>' + esc(pl.name) + '<br><small style="font-weight:500">' + won(t) + '</small></button>'; }).join('') + '</div></div>');
  }
  // 품목
  h.push('<div class="card"><h2>' + (isQ ? '견적 내역' : '내역') + '</h2>');
  p.sections.forEach(function(sec, si){
    if (p.sections.length > 1 || sec.name) h.push('<div style="font-weight:600;margin:10px 0 4px;display:flex"><span style="flex:1">' + esc(sec.name || '구역 ' + (si + 1)) + '</span><span class="muted" style="font-size:13px" data-k="vs' + si + '">' + won(c.secs[si]) + '</span></div>');
    sec.items.forEach(function(it){
      if (!it.name && !num(it.price)) return;
      var on = it.opt ? (V.opt[it.id] != null ? !!V.opt[it.id] : it.on !== false) : true;
      h.push('<div class="it' + (on ? '' : ' off') + '" style="padding:10px 12px"><div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1;min-width:0"><div style="font-weight:600">' + esc(it.name) + '</div><div class="muted" style="font-size:13px">' + [it.spec, BQ.itemQty(it) + (it.unit || '') + ' × ' + won(it.price) + '원'].filter(Boolean).map(esc).join(' · ') + (it.note ? '<br>' + esc(it.note) : '') + '</div></div><div style="font-weight:600;white-space:nowrap">' + won(BQ.itemAmt(it)) + '</div></div>' +
        (it.opt ? '<label class="tgl" style="border:0;padding:6px 0 0"><span class="m" style="font-size:13px;color:var(--c);font-weight:600">선택 항목 · ' + (on ? '포함' : '빼기') + '</span><span class="sw"><input type="checkbox" data-vopt="' + it.id + '"' + (on ? ' checked' : '') + (done ? ' disabled' : '') + '><i></i></span></label>' : '') + '</div>');
    });
  });
  h.push('<div class="sum" data-k="vsum" style="margin-top:10px"></div></div>');
  // 조건
  var cond = [];
  if (al('period') && q.period && (q.period.start || q.period.end || q.period.days)) cond.push(['작업 기간', [q.period.start && u.fmtDate(q.period.start), q.period.end && '~ ' + u.fmtDate(q.period.end), q.period.days && '(' + q.period.days + ')', q.period.workers && '인원 ' + q.period.workers].filter(Boolean).join(' ')]);
  if (al('due') && q.due) cond.push([T.due, u.fmtDate(q.due)]);
  if (al('site') && q.cust.address && !isQ) cond.push([T.place, q.cust.address]);
  if (al('payment') && sh.payment !== false){
    if (isQ && (num(q.pay.deposit) || num(q.pay.middle) || q.pay.memo)) cond.push(['결제 조건', '계약금 ' + q.pay.deposit + '% (' + won(c.pay.deposit) + '원)' + (num(q.pay.middle) ? ', 중도금 ' + q.pay.middle + '% (' + won(c.pay.middle) + '원)' : '') + ', 잔금 ' + won(c.pay.balance) + '원' + (q.pay.memo ? '\n' + q.pay.memo : '')]);
    else if (!isQ && q.pay.memo) cond.push(['결제 조건', q.pay.memo]);
  }
  if (al('account') && sh.account !== false && co.account) cond.push(['입금 계좌', co.account]);
  if (al('warranty') && sh.warranty !== false && q.warranty && q.warranty.term) cond.push(['하자보수', q.warranty.term + (q.warranty.scope ? '\n범위: ' + q.warranty.scope : '') + (q.warranty.excl ? '\n제외: ' + q.warranty.excl : '')]);
  if (al('scope') && sh.scope !== false){ if (q.scopeIn) cond.push([isQ ? '포함 사항' : '요구 사항', q.scopeIn]); if (q.scopeOut && isQ) cond.push(['제외 사항', q.scopeOut]); }
  if (al('materials') && sh.materials && q.materials) cond.push(['자재', q.materials]);
  if (al('change') && sh.change && q.change) cond.push(['추가·변경', q.change]);
  if (al('cancel') && sh.cancel && q.cancel) cond.push(['취소·환불', q.cancel]);
  if (al('siteCond') && sh.siteCond && q.siteCond) cond.push(['현장 여건', q.siteCond]);
  if (al('tax') && sh.tax !== false && q.tax) cond.push(['증빙', q.tax]);
  if (al('memo') && sh.memo !== false && q.memo) cond.push(['특이사항', q.memo]);
  if (cond.length) h.push('<div class="card"><h2>' + esc(T.cond) + '</h2><dl class="kv">' + cond.map(function(x){ return '<dt>' + esc(x[0]) + '</dt><dd style="white-space:pre-wrap">' + esc(x[1]) + '</dd>'; }).join('') + '</dl></div>');
  if (al('photos') && (q.photos || []).length && sh.photos !== false) h.push('<div class="card"><h2>' + (isQ ? '현장 사진' : '사진') + '</h2><div class="photos">' + q.photos.map(function(ph){ return '<div><div class="ph"><img data-vp="' + ph.id + '" alt="">' + (ph.tag ? '<span class="tg">' + esc(ph.tag) + '</span>' : '') + '</div>' + (ph.cap ? '<div class="hint" style="font-size:12px">' + esc(ph.cap) + '</div>' : '') + '</div>'; }).join('') + '</div></div>');
  // 공급자
  h.push('<div class="card"><h2>보낸 곳 (' + esc(T.me) + ')</h2><dl class="kv">' + [['상호', co.name], ['대표자', co.ceo], ['사업자번호', co.bizNo], ['업태·종목', [co.bizType, co.bizItem].filter(Boolean).join(' / ')], ['전화', [co.phone, co.mobile].filter(Boolean).join(' · ')], ['팩스', co.fax], ['이메일', co.email], ['주소', co.address], ['담당자', co.manager]].filter(function(x){ return x[1]; }).map(function(x){ return '<dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>');
  h.push('<div class="row" style="margin-top:12px">' + (callNo ? '<a class="btn" href="tel:' + esc(callNo) + '">' + ic('phone') + '전화</a><a class="btn" href="sms:' + esc(co.mobile || co.phone) + '">' + ic('sms') + '문자</a>' : '') + '<button class="btn" data-va="pdf">' + ic('pdf') + 'PDF 저장</button></div>');
  if (cd.cid || cd.link) h.push('<a class="mini-card" href="' + esc(cd.link || (BQ.SITE.replace(/\/?$/, '/') + '#c=' + cd.cid)) + '" target="_blank" rel="noopener">' + (ph0 ? '<img src="' + esc(ph0) + '" alt="">' : '<i>' + esc((cd.name || co.name || '명').slice(0, 1)) + '</i>') + '<span><b>' + esc(cd.name || co.ceo || co.name || '') + (cd.title ? ' <small>' + esc(cd.title) + '</small>' : '') + '</b><small>모바일 명함 보기 · 연락처 저장</small></span>' + ic('right') + '</a>');
  h.push('</div>');
  if (done && V.resp.hash) h.push('<div class="card"><h2>' + T.done + ' 기록</h2><dl class="kv"><dt>' + T.done + '한 분</dt><dd>' + esc(V.resp.name) + '</dd><dt>시각</dt><dd>' + esc(V.resp.at) + '</dd><dt>선택 안</dt><dd>' + esc((q.plans[V.plan] || {}).name || '') + '</dd><dt>문서 지문</dt><dd style="font-size:11.5px;word-break:break-all">' + esc(V.resp.hash) + '</dd></dl><p class="hint">' + T.done + '한 서류 내용의 SHA-256 지문입니다. 내용이 한 글자라도 바뀌면 지문이 달라집니다.</p></div>');
  if (isQ) h.push('<p class="hint" style="text-align:center">견적서는 계약서가 아닙니다. 승인 후 세부 계약은 보낸 분과 따로 진행됩니다.</p>');
  h.push(ui.foot(co));
  h.push('</div>');
  if (!done && !expired) h.push('<div class="bar"><div class="in2"><button class="btn" data-va="change">수정 요청</button><button class="btn pri" style="flex:1" data-va="approve">' + ic('check') + T.actBtn + '</button></div></div>');
  var r = ui.root(); r.innerHTML = h.join('');
  (q.photos || []).forEach(function(ph){ if (V.photos[ph.id]){ var im = r.querySelector('img[data-vp="' + ph.id + '"]'); if (im) im.src = V.photos[ph.id]; } });
  vsum(); vdoc();
  r.onclick = vclick; r.onchange = function(e){ var t = e.target; if (t.dataset.vopt){ V.opt[t.dataset.vopt] = t.checked; t.closest('.it').classList.toggle('off', !t.checked); t.closest('.tgl').querySelector('.m').textContent = '선택 항목 · ' + (t.checked ? '포함' : '빼기'); vsum(); vdoc(); } };
  r.oninput = null;
}
function vhtml(){ return BQ.doc.html(V.q, V.cfg, { plan: V.plan, optSel: V.opt, photos: V.photos, approval: V.status === 'approved' ? V.resp : null }); }
function vdoc(){ var b = document.getElementById('vdoc'); if (b) BQ.doc.mount(b, vhtml()); }
function vsum(){
  var q = V.q, c = BQ.calc(q, V.plan, V.opt), r = ui.root();
  var rows = [['품목 합계', c.items]];
  if (c.overhead) rows.push(['일반관리비', c.overhead]); if (c.profit) rows.push(['이윤', c.profit]);
  c.surchList.forEach(function(s){ rows.push([s.name, s.amt]); });
  (q.fees || []).forEach(function(f){ if (num(f.value)) rows.push([f.name, num(f.value)]); });
  if (c.disc) rows.push(['할인', -c.disc]);
  rows.push(['공급가액', c.supply]); if (q.vat !== 'exempt') rows.push(['부가세', c.vat]); if (c.adj) rows.push(['끝전 정리', c.adj]);
  var s = r.querySelector('[data-k=vsum]'); if (s) s.innerHTML = rows.map(function(x){ return '<span class="muted">' + esc(x[0]) + '</span><b>' + won(x[1]) + '</b>'; }).join('') + '<span class="tot">합계</span><b class="tot">' + won(c.total) + '원</b>';
  var t = r.querySelector('[data-k=vt]'); if (t) t.textContent = won(c.total) + '원';
  var k = r.querySelector('[data-k=vk]'); if (k) k.textContent = '일금 ' + u.korAmount(c.total);
  c.secs.forEach(function(v, i){ var e = r.querySelector('[data-k=vs' + i + ']'); if (e) e.textContent = won(v); });
}
function vclick(e){
  var t = e.target.closest('[data-vplan],[data-va]'); if (!t) return;
  if (t.dataset.vplan != null){ V.plan = +t.dataset.vplan; draw(); return; }
  var a = t.dataset.va;
  var vfn = BQ.docT(V.q).name + '_' + V.q.no;
  if (a === 'zoom'){ var vb = document.getElementById('vdoc'); if (vb){ vb.classList.toggle('dzoom'); if (vb._fit) vb._fit(); t.textContent = vb.classList.contains('dzoom') ? '한눈에 보기' : '크게 보기'; } return; }
  if (a === 'print'){ BQ.doc.print(vhtml(), vfn); return; }
  if (a === 'img'){ BQ.toast('이미지를 만드는 중…'); BQ.doc.toImage(vhtml()).then(function(b){ return BQ.doc.share(b, vfn + '.jpg', BQ.docT(V.q).name); }, function(er){ BQ.toast(er.message); }); return; }
  if (a === 'pdf'){
    BQ.toast('PDF를 만드는 중…');
    var html = vhtml();
    BQ.doc.toPDF(html).then(function(b){ return BQ.doc.share(b, BQ.docT(V.q).name + '_' + V.q.no + '.pdf', BQ.docT(V.q).name); }, function(er){ BQ.toast(er.message); });
  }
  if (a === 'approve'){
    var c = BQ.calc(V.q, V.plan, V.opt), T2 = BQ.docT(V.q);
    ui.sheet('<h3>' + T2.name + ' ' + T2.done + '</h3><div class="card" style="background:var(--c2);border:0"><div class="muted" style="font-size:13px">' + esc((V.q.plans[V.plan] || {}).name || '') + '</div><div style="font-size:22px;font-weight:600">' + won(c.total) + '원</div></div>' +
      '<label class="fld"><span>' + T2.done + '하시는 분 성함</span><input class="in" data-n value="' + esc(V.q.cust.name.replace(/\s*(고객님|님)$/, '')) + '"></label>' +
      '<label class="tgl"><span class="m" style="font-size:14px">' + T2.agree + '</span><span class="sw"><input type="checkbox" data-ag><i></i></span></label>' +
      '<button class="btn pri full" style="margin-top:12px" data-ok>' + T2.done + '하기</button><p class="hint">' + T2.done + ' 시각과 서류 내용의 지문이 기록되어 양쪽에 같은 내용이 남습니다.</p>', function(el, close){
      el.querySelector('[data-ok]').onclick = function(){
        var n = el.querySelector('[data-n]').value.trim(), ag = el.querySelector('[data-ag]').checked;
        if (!n){ BQ.toast('성함을 넣어 주세요'); return; } if (!ag){ BQ.toast('확인란에 체크해 주세요'); return; }
        this.disabled = true; this.textContent = '기록하는 중…';
        BQ.api('respond', { sid: V.sid, pw: V.pw, type: 'approve', name: n, choice: { plan: V.plan, opt: V.opt }, total: c.total, ua: navigator.userAgent.slice(0, 180) }).then(function(r){
          close(); V.status = 'approved'; V.resp = r; draw(); BQ.toast(T2.done + '했습니다. 보낸 분께 전달됩니다.');
        }, function(er){ close(); BQ.toast(er.message); });
      };
    });
  }
  if (a === 'change'){
    ui.sheet('<h3>수정 요청</h3><label class="fld"><span>성함</span><input class="in" data-n value="' + esc(V.q.cust.name) + '"></label><label class="fld"><span>요청 내용</span><textarea class="in" data-m rows="4" placeholder="예: 수량이나 단가를 다시 확인해 주세요"></textarea></label><button class="btn pri full" data-ok>보내기</button>', function(el, close){
      el.querySelector('[data-ok]').onclick = function(){
        var m = el.querySelector('[data-m]').value.trim(); if (!m){ BQ.toast('요청 내용을 넣어 주세요'); return; }
        BQ.api('respond', { sid: V.sid, pw: V.pw, type: 'change', name: el.querySelector('[data-n]').value.trim(), message: m, choice: { plan: V.plan, opt: V.opt } }).then(function(r){ close(); V.status = 'change'; V.resp = r; draw(); BQ.toast('수정 요청을 보냈습니다'); }, function(er){ BQ.toast(er.message); });
      };
    });
  }
}
/* ================= 시작 ================= */
function boot(){
  var el = document.getElementById('bq-app') || document.getElementById('bq');
  if (!el){ el = document.createElement('div'); document.body.appendChild(el); }
  el.id = 'bq';
  BQ.ui.injectBase();
  var h = location.hash || '';
  var mv = h.match(/^#v=([A-Za-z0-9]+)/), mc = h.match(/^#c=([A-Za-z0-9]+)/);
  if (mv){ document.title = '서류 보기'; view(mv[1]); window.addEventListener('hashchange', function(){ location.reload(); }); return; }
  if (mc){ document.title = '명함'; BQ.loadAll(); BQ.card.view(mc[1]); window.addEventListener('hashchange', function(){ location.reload(); }); return; }
  BQ.loadAll();
  /* 블로그 글 화면: 글은 그대로 두고 머리, 내려받기 자리, 아래쪽만 붙임 */
  if (document.body.classList.contains('bq-post') && BQ.postMode){ BQ.postMode(el); return; }
  BQ.ui.setColor(S.cfg.company.color);
  /* 업체 사이트: 사장님 기기 등록 (#admin=코드.기기키) */
  var ma = h.match(/^#admin=([A-Za-z0-9]+)(?:\.([A-Za-z0-9]+))?/);
  if (ma && !BQ.DEMO){
    history.replaceState(null, '', location.pathname + '#/');
    BQ.api('admin', { code: ma[1] }).then(function(){
      S.admin = ma[1]; BQ.LS.set('admin', ma[1]);
      if (ma[2]){ S.ownerKey = ma[2]; BQ.LS.set('owner', ma[2]); }
      return BQ.api('cardview', { cid: 'main' }).then(function(r){ if (r && r.cid){ S.cfg.card.cid = r.cid; BQ.saveCfg(); } }, function(){});
    }).then(function(){ return BQ.sync.pull(); }).then(function(){ BQ.toast('이 기기를 관리자 기기로 등록했습니다'); BQ.ui.render(); }, function(e){ BQ.toast(e.message); });
  } else if (BQ.sync && BQ.sync.can()){
    BQ.sync.pull().then(function(ch){ if (ch) BQ.ui.render(); });
  }
  /* 설치 마법사는 체험용 데모(판매 사이트)에만 있음 */
  if (BQ.DEMO && /\/p\/install/.test(location.pathname) && BQ.screens.install){ if (!/^#\/install/.test(h)) history.replaceState(null, '', location.pathname + '#/install'); }
  /* 체험용 데모: 검색엔진이 읽는 바로 견적 소개 글은 그대로 두고 손님 첫 화면 아래에 접어서 보여 줌 (방문자가 바꾼 내용은 이 기기에만 저장) */
  var seo = document.getElementById('bq-seo'), about = null;
  /* 고객 사이트: 숨겨 둔 크롤러용 소개 글의 h1을 h2로 (화면 h1은 명함 상호 하나만) */
  if (seo && !BQ.DEMO) seo.innerHTML = seo.innerHTML.replace(/<(\/?)h1\b/g, '<$1h2');
  if (seo && BQ.DEMO){
    about = document.createElement('details'); about.id = 'bq-about'; about.className = 'bq-about';
    about.innerHTML = '<summary>바로 견적 소개</summary>' + seo.innerHTML.replace(/<(\/?)h1\b/g, '<$1h2'); /* 화면 h1은 명함의 상호 하나만 */ seo.remove();
    el.parentNode.insertBefore(about, el.nextSibling);
    BQ.ui.addCSS('.bq-about{max-width:640px;margin:8px auto 96px;padding:0 16px;font-size:14.5px;color:var(--sub);line-height:1.7}.bq-about summary{cursor:pointer;padding:12px 0;font-size:15px;font-weight:500;color:var(--ink2)}.bq-about main{padding:0!important;max-width:none!important;color:inherit!important;font-family:inherit!important}.bq-about h1{font-size:20px;font-weight:600;color:var(--ink)}.bq-about h2{font-size:16px;font-weight:600;color:var(--ink);margin-top:20px}.bq-about h3{font-size:15px;font-weight:500;color:var(--ink2);margin:14px 0 2px}.bq-about a{color:var(--c)}');
  }
  var showAbout = function(){ if (about) about.hidden = !(/^#?\/?$/.test(location.hash) && !BQ.ui.owner()); };
  window.addEventListener('hashchange', showAbout);
  if (about && window.MutationObserver) new MutationObserver(showAbout).observe(el, { childList: true });
  var R = BQ.ui.route, sc = BQ.screens, G = BQ.guard;
  R(/^#\/?$/, sc.home);
  R(/^#\/docs$/, G(sc.docs));
  R(/^#\/new$/, G(sc.newDoc));
  R(/^#\/inbox$/, G(sc.inbox));
  R(/^#\/card$/, G(sc.card));
  R(/^#\/view$/, G(sc.cardview));
  R(/^#\/admin$/, sc.admin);
  R(/^#\/privacy$/, sc.privacy);
  R(/^#\/guide$/, sc.guide);
  if (sc.install && BQ.DEMO) R(/^#\/install$/, sc.install);
  R(/^#\/blank\/(\w+)$/, G(sc.blank));
  if (sc.form) R(/^#\/form\/(\w+)$/, sc.form);
  R(/^#\/q\/([a-z0-9]+)\/view$/, G(sc.preview));
  R(/^#\/q\/([a-z0-9]+)$/, G(sc.editor));
  R(/^#\/lib$/, G(function(){ sc.lib('items'); }));
  R(/^#\/settings\/?(\w*)$/, G(function(t){ sc.settings(t || 'company'); }));
  window.addEventListener('hashchange', function(){ if (/^#[vc]=/.test(location.hash)) { location.reload(); return; } BQ.ui.render(); });
  BQ.ui.anchorHome();
  BQ.ui.render(); showAbout();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/*BQ-APP-END*/
