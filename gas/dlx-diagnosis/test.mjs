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
