// 진단 v2 자가 검사: robots 규칙 + 실제 사이트 (네트워크 값은 노드에서 직접 가져와 env로 넣음)
import { createRequire } from 'node:module'; import assert from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
writeFileSync('code.cjs', readFileSync('Code.gs', 'utf8'));
const { analyze, botBlocked_, normUrl_, total_ } = createRequire(import.meta.url)('./code.cjs');
assert.equal(botBlocked_('User-agent: *\nDisallow: /search', 'GPTBot'), false);
assert.equal(botBlocked_('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /', 'GPTBot'), true);
assert.equal(normUrl_('172.20.1.1'), ''); assert.equal(normUrl_('decisionlabx.com'), 'https://decisionlabx.com/');
assert.equal(total_([{ score: 100, w: 1 }, { score: null, w: 5 }, { score: 50, w: 1 }]), 75);
const sites = process.argv.slice(2).length ? process.argv.slice(2) : ['https://www.songhaeon.co.kr/', 'https://www.decisionlabx.com/'];
for (const u of sites) {
  const o = new URL(u).origin, g = async p => { const r = await fetch(o + p); const t = await r.text(); return r.ok && !/<html/i.test(t.slice(0, 400)) ? t : ''; };
  const html = await (await fetch(u)).text();
  const res = analyze(html, { url: u, bytes: html.length, robots: await g('/robots.txt'), llms: await g('/llms.txt'), llmsFull: await g('/llms-full.txt'), sitemap: await g('/sitemap.xml') });
  assert.ok(res.ok && res.items.length >= 40, 'items ' + res.items.length);
  assert.ok(res.areas.every(a => a.score === null || (a.score >= 0 && a.score <= 100)));
  console.log('\n' + u, res.grade, res.score, res.siteName, JSON.stringify(res.counts));
  console.log('  ' + res.areas.map(a => a.name + ':' + a.score).join(' | '));
  res.items.filter(i => i.st === 'fail' || i.st === 'warn').forEach(i => console.log('   ', i.st, '[' + i.area + ']', i.name, '|', String(i.now).slice(0, 90)));
}
console.log('ok');
// 자체 속도 측정 (노드에서 리소스를 직접 받아 같은 계산)
{
  const { measure_, perfItems_ } = createRequire(import.meta.url)('./code.cjs');
  for (const u of sites) {
    const t0 = Date.now(), r = await fetch(u), html = await r.text(), ms = Date.now() - t0;
    const get = async urls => Promise.all(urls.map(async x => { try { const q = await fetch(x); const b = await q.arrayBuffer(); return { code: q.status, bytes: +q.headers.get('content-length') || b.byteLength, enc: q.headers.get('content-encoding') || '', cache: q.headers.get('cache-control') || '' }; } catch { return { code: 0 }; } }));
    let urls = []; measure_(html, u, ms, html.length, 'gzip', a => { urls = a; return []; });
    const got = await get(urls);
    const s = measure_(html, u, ms, Buffer.byteLength(html), r.headers.get('content-encoding') || 'gzip', () => got);
    assert.ok(s.lcp >= s.fcp && s.totalKB > 0);
    console.log('\nspeed', u, JSON.stringify({ lcp: s.lcp, fcp: s.fcp, server: s.server, totalKB: s.totalKB, imgKB: s.imgKB, blocking: s.blocking, count: s.count, heroKB: s.heroKB }));
    perfItems_(s, null).forEach(i => console.log('   ', i.st, i.name, '|', i.now));
  }
  console.log('speed ok');
}

// 학습 로봇만 막으면 AI 검색 로봇 허용은 통과, 검색 로봇을 막으면 감점
{
  const base = '<html lang="ko"><head><title>t</title></head><body><h1>x</h1></body></html>';
  const st = (robots) => analyze(base, { url: 'https://a.com/', robots }).items.find((i) => i.id === 'aibots').st;
  assert.equal(st('User-agent: GPTBot\nDisallow: /\n\nUser-agent: Google-Extended\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /'), 'pass');
  assert.notEqual(st('User-agent: OAI-SearchBot\nDisallow: /'), 'pass');
  assert.equal(analyze(base, { url: 'https://a.com/', robots: '' }).items.find((i) => i.id === 'llms').area, 'ref');
  console.log('bots ok');
}

// ProfessionalService는 LocalBusiness 하위 유형 → 로컬 스키마 통과
{
  const h = '<html lang="ko"><head><title>t</title><script type="application/ld+json">{"@context":"https://schema.org","@type":"ProfessionalService","name":"a"}</script></head><body><h1>x</h1></body></html>';
  assert.equal(analyze(h, { url: 'https://a.com/' }).items.find((i) => i.id === 'lb').st, 'pass');
  console.log('lb ok');
}

// 핵심어 일관성 + AI 노출 진단 (네트워크 없이 파싱·채점만)
{
  const R = createRequire(import.meta.url)('./code.cjs');
  const k = R.keywords_('홈페이지 제작 홈페이지를 만듭니다 홈페이지 제작 비용 제작 상담 AI AI AI', '홈페이지 제작 | 디씨젼랩', '', '');
  assert.equal(k[0].w, '홈페이지'); assert.ok(k[0].title && k.find(x => x.w === 'ai'));
  assert.equal(R.aiQuestions_('치과', '인천', []).length, 5);
  assert.deepEqual(R.aiQuestions_('치과', '', ['내 질문 하나']), ['내 질문 하나']);
  const txt = '추천 업체입니다.\n\n1. **아임웹** - 쉬움\n   - 장점: 템플릿\n2. **디씨젼랩**: AI 추천\n### 3. 카페24 (cafe24)\n- 가격: 무료';
  assert.deepEqual(R.aiNames_(txt), ['아임웹', '디씨젼랩', '카페24']);
  const oa = R.aiParse_({ output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: txt, annotations: [{ type: 'url_citation', url: 'https://www.imweb.me/x' }, { type: 'url_citation', url: 'javascript:alert(1)' }] }] }] });
  assert.deepEqual(oa.src, [{ d: 'imweb.me', url: 'https://www.imweb.me/x' }]); assert.ok(R.aiParse_({ status: 'incomplete', output: [] }).err);
  const eng = [{ id: 'chatgpt', name: 'ChatGPT' }];
  const s = R.aiScore_([{ ...oa, engine: 'chatgpt', qi: 0 }, { text: '1. **Wix**\n2. **아임웹**', src: [], engine: 'chatgpt', qi: 1 }, { err: 401, engine: 'chatgpt', qi: 2 }], ['디씨젼랩'], 'decisionlabx.com', ['q1', 'q2', 'q3'], eng);
  assert.equal(s.answered, 2); assert.equal(s.asked, 3); assert.equal(s.rows[0].cells[0].rank, 2); assert.equal(s.rows[1].cells[0].hit, false);
  assert.equal(s.score, 43); assert.equal(s.competitors[0].name, '아임웹'); assert.equal(s.rows[2].cells[0].err, true);
  console.log('ai ok', s.score, s.grade);
}

// 정확성 회귀 검사: 실패를 모아 한 번에 보여 준다
{
  const R = createRequire(import.meta.url)('./code.cjs'), E = [{ id: 'chatgpt', name: 'ChatGPT' }], bad = [];
  const t = (n, f) => { try { f(); } catch (e) { bad.push(n + ': ' + String(e.message).split('\n')[0]); } };
  const ans = (text, cites = []) => [{ engine: 'chatgpt', qi: 0, text, src: cites.map((d) => ({ d, url: 'https://' + d })) }];
  const words = (s) => R.keywords_(s, '', '', '').map((k) => k.w);
  t('치과·속도·성형외과를 조사로 자르지 않음', () => assert.deepEqual(words('치과 치과 치과 속도 속도 속도 성형외과 성형외과 성형외과').sort(), ['성형외과', '속도', '치과']));
  t('조사는 뗌', () => assert.deepEqual(words('홈페이지 홈페이지를 홈페이지가'), ['홈페이지']));
  t('AI가 detail에 걸리지 않음', () => assert.equal(R.keywords_('AI AI AI', 'detail page', '', '')[0].title, false));
  t('비슷한 도메인은 남', () => assert.equal(R.aiScore_(ans('1. 아임웹', ['notdecisionlabx.com']), ['디씨젼랩'], 'decisionlabx.com', ['q'], E).score, 0));
  t('하위 도메인은 우리', () => assert.equal(R.aiScore_(ans('1. 아임웹', ['blog.decisionlabx.com']), ['디씨젼랩'], 'decisionlabx.com', ['q'], E).score, 60));
  t('영문 이름은 낱말 단위', () => assert.equal(R.aiScore_(ans('1. 아임웹 information'), ['form'], 'x.com', ['q'], E).score, 0));
  t('링크 달린 이름', () => assert.deepEqual(R.aiNames_('1. [아임웹](https://imweb.me) - 쉬움\n2. **[카페24](https://www.cafe24.com/very/long/path/aaaaaaaaaaaa)**'), ['아임웹', '카페24']));
  t('표 안의 이름', () => assert.deepEqual(R.aiNames_('| 업체 | 가격 |\n|---|---|\n| **아임웹** | 1 |\n| 카페24 | 2 |'), ['아임웹', '카페24']));
  t('소제목·설명 글머리는 이름 아님', () => assert.deepEqual(R.aiNames_('## 업체 선택 기준\n1. 아임웹\n- 빠른 상담\n- 무료 견적'), ['아임웹']));
  t('업종명 제목은 업체 이름 아님', () => assert.deepEqual(R.aiBrands_('<title>홈페이지 제작 | 디씨젼랩</title><meta content="DecisionLab" property="og:site_name">', 'decisionlabx.com', '', ['인천 홈페이지 제작 추천해줘']), ['DecisionLab', 'decisionlabx']));
  t('JSON-LD 이름·별칭', () => assert.deepEqual(R.aiBrands_('<script type="application/ld+json">{"@type":"ProfessionalService","name":"디씨젼랩","alternateName":["DecisionLAB"]}</script>', 'decisionlabx.com', '', ['q']), ['디씨젼랩', 'DecisionLAB', 'decisionlabx']));
  t('공용 플랫폼 주소는 이름 아님', () => assert.deepEqual(R.aiBrands_('<title>네이버 블로그</title>', 'blog.naver.com', '송해온', ['q']), ['송해온']));
  t('업체.플랫폼 주소', () => assert.deepEqual(R.aiBrands_('<title>홈</title>', 'songhaeon.imweb.me', '', ['q']), ['songhaeon']));
  t('co.kr·하위 도메인', () => assert.deepEqual(R.aiBrands_('', 'shop.mybrand.co.kr', '', ['q']), ['mybrand']));
  t('띄어 쓴 이름', () => assert.equal(R.aiScore_(ans('1. 디씨젼 랩'), ['디씨젼랩'], 'x.com', ['q'], E).score, 100));
  t('짧은 이름이 다른 말에 묻히지 않음', () => assert.equal(R.aiScore_(ans('1. 두리온정형외과'), ['온정'], 'x.com', ['q'], E).score, 0));
  t('인용 링크 주소만으로 언급 처리 안 함', () => assert.equal(R.aiScore_(ans('좋은 곳 ([a.com](https://a.com/디씨젼랩))'), ['디씨젼랩'], 'x.com', ['q'], E).score, 0));
  t('굵은 번호', () => assert.deepEqual(R.aiNames_('**1. 아임웹**\n설명\n**2. 카페24**'), ['아임웹', '카페24']));
  t('캐시 초과해도 멈추지 않음', () => R.cachePut_({ put() { throw new Error('too large'); } }, 'k', 's'));
  t('질문이 업종마다 자연스러움', () => assert.ok(R.aiQuestions_('치과', '인천', []).every((q) => q.includes('인천 치과'))));
  console.log(bad.length ? 'FAIL ' + bad.length + '\n' + bad.join('\n') : 'accuracy ok');
  if (bad.length) process.exitCode = 1;
}
