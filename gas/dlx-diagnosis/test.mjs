// 진단 채점 자가 검사: 실제 페이지 두 곳 + robots 규칙
import { createRequire } from 'node:module'; import assert from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
writeFileSync('code.cjs', readFileSync('Code.gs', 'utf8'));
const { analyze, botBlocked_, normUrl_ } = createRequire(import.meta.url)('./code.cjs');
assert.equal(botBlocked_('User-agent: *\nDisallow: /search', 'GPTBot'), false);
assert.equal(botBlocked_('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /', 'GPTBot'), true);
assert.equal(botBlocked_('User-agent: *\nDisallow: /', 'ClaudeBot'), true);
assert.equal(normUrl_('localhost:8080'), ''); assert.equal(normUrl_('decisionlabx.com'), 'https://decisionlabx.com/');
for (const u of ['https://www.decisionlabx.com/', 'https://web100.icrm.co.kr/']) {
  const o = new URL(u).origin, g = async p => { const r = await fetch(o + p); const t = await r.text(); return r.ok && !/<html/i.test(t.slice(0, 400)) ? t : ''; };
  const t0 = Date.now(), r = await fetch(u), html = await r.text();
  const res = analyze(html, { url: u, https: true, ms: Date.now() - t0, bytes: html.length, robots: await g('/robots.txt'), llms: await g('/llms.txt'), sitemap: /<(urlset|sitemapindex)/.test(await g('/sitemap.xml')) });
  assert.ok(res.ok && res.items.length > 20);
  console.log(u, res.grade, res.score, JSON.stringify(res.cats.map(c => c.cat + ' ' + c.score)));
  res.items.filter(i => i.st !== 'pass').forEach(i => console.log('   ', i.st, i.name, '|', i.now));
}
console.log('ok');
