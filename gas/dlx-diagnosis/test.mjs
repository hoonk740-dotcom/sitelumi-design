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
