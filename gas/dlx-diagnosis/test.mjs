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
  const oa = R.aiParseJson_('chatgpt', { output: [{ type: 'message', content: [{ type: 'output_text', text: txt, annotations: [{ type: 'url_citation', url: 'https://www.imweb.me/x' }] }] }] });
  const ge = R.aiParseJson_('gemini', { candidates: [{ content: { parts: [{ text: '1. **Wix**\n2. **아임웹**' }] }, groundingMetadata: { groundingChunks: [{ web: { title: 'kmong.com', uri: 'https://vertexaisearch/x' } }] } }] });
  assert.deepEqual(oa.cites, ['imweb.me']); assert.deepEqual(ge.cites, ['kmong.com']);
  const eng = [{ id: 'chatgpt', name: 'ChatGPT' }, { id: 'gemini', name: 'Gemini' }];
  const s = R.aiScore_([{ ...oa, engine: 'chatgpt', qi: 0 }, { ...ge, engine: 'gemini', qi: 0 }, { err: 'x', engine: 'gemini', qi: 1 }], ['디씨젼랩'], 'decisionlabx.com', ['q1', 'q2'], eng);
  assert.equal(s.answered, 2); assert.equal(s.rows[0].cells[0].rank, 2); assert.equal(s.rows[0].cells[1].hit, false);
  assert.equal(s.score, 43); assert.equal(s.competitors[0].name, '아임웹'); assert.equal(s.rows[1].cells[0].err, 'x');
  console.log('ai ok', s.score, s.grade);
}
