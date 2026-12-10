// usage: node render.js h|v [--stills 1,3.5] [--video out/silent_h.mp4]  (4K: css 1920x1080 @2x)
const NM = require('path').join(__dirname, '..', 'songhaeon-adrecruit', 'node_modules');
const { chromium } = require(NM + '/playwright');
const FF = require(NM + '/ffmpeg-static');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { pathToFileURL } = require('url');
const o = process.argv[2] || 'h', args = process.argv.slice(3);
const get = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FPS = 30, DUR = 30;
(async () => {
  const W = o === 'h' ? 1920 : 1080, H = o === 'h' ? 1080 : 1920;
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  pg.on('pageerror', e => console.error('PAGE', e.message));
  await pg.goto(pathToFileURL(path.join(__dirname, get('--page') || 'film.html')).href + '?o=' + o);
  await pg.evaluate(() => window.__ready);
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(500);
  console.log('GL', await pg.evaluate(() => { const g = document.getElementById('c').getContext('webgl'); const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?'; }));
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  const bad = new Set();
  const check = async t => { (await pg.evaluate(() => window.__overlap())).forEach(x => bad.add(t.toFixed(2) + ' ' + x)); };
  const stills = get('--stills');
  if (stills) for (const t of stills.split(',').map(Number)) {
    await pg.evaluate(t => window.__seek(t), t); await check(t);
    await pg.screenshot({ path: path.join(__dirname, 'out', `${o}_${String(t).replace('.', '_')}.jpg`), type: 'jpeg', quality: 92 });
  }
  const video = get('--video');
  if (video) {
    const ff = spawn(FF, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-t', String(DUR), '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '12',
      '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS), video]);
    let err = ''; ff.stderr.on('data', d => err += d);
    const done = new Promise((res, rej) => ff.on('close', c => c ? rej(new Error(err)) : res()));
    for (let i = 0; i < FPS * DUR; i++) {
      await pg.evaluate(t => window.__seek(t), i / FPS);
      if (i % 15 === 0) await check(i / FPS);
      const buf = await pg.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 150 === 0) console.log(o, 'frame', i, new Date().toISOString());
    }
    ff.stdin.end(); await done; console.log('DONE', video);
  }
  console.log('SAFE-AREA', bad.size ? [...bad].join('\n') : 'ok');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
