// usage: node render.js h|v [--stills 1,3.5,...] [--video out.mp4]
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const o = process.argv[2] || 'h';
const args = process.argv.slice(3);
const get = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const FPS = 30, DUR = 30;
(async () => {
  const W = o === 'h' ? 1920 : 1080, H = o === 'h' ? 1080 : 1920;
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--disable-web-security'] });
  const pg = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await pg.goto('file:///home/claude/prod/timeline.html?o=' + o);
  const q = JSON.parse(fs.readFileSync('/home/claude/prod/assets/quads.json'));
  await pg.evaluate(q => window.__init(q), q);
  await pg.waitForTimeout(500);
  const stills = get('--stills');
  if (stills) {
    fs.mkdirSync('/home/claude/prod/out', { recursive: true });
    for (const t of stills.split(',').map(Number)) {
      await pg.evaluate(t => window.__seek(t), t);
      await pg.screenshot({ path: `/home/claude/prod/out/${o}_${String(t).replace('.', '_')}.jpg`, type: 'jpeg', quality: 88 });
    }
  }
  const video = get('--video');
  if (video) {
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
      '-map', '0:v', '-map', '1:a', '-t', String(DUR),
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-b:v', '26M', '-maxrate', '34M', '-bufsize', '52M',
      '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-movflags', '+faststart', video]);
    let err = ''; ff.stderr.on('data', d => err += d);
    const done = new Promise((res, rej) => ff.on('close', c => c ? rej(new Error(err)) : res()));
    const N = FPS * DUR;
    for (let i = 0; i < N; i++) {
      await pg.evaluate(t => window.__seek(t), i / FPS);
      const buf = await pg.screenshot({ type: 'jpeg', quality: 94 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (i % 90 === 0) console.log(o, 'frame', i, '/', N, new Date().toISOString());
    }
    ff.stdin.end(); await done; console.log('DONE', video);
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
