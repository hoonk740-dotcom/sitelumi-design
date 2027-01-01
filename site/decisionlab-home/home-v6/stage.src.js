// 디씨젼랩 3D 무대: 로고 「D」가 앞장서고 사례 큐브가 뱀처럼 뒤따름. 픽셀 단위 카메라(1 = 1px)
import { WebGLRenderer, Scene, PerspectiveCamera, BoxGeometry, Mesh, MeshStandardMaterial, PMREMGenerator, Shape, Path, ExtrudeGeometry, TextureLoader, DirectionalLight, AmbientLight, Group, SRGBColorSpace, EquirectangularReflectionMapping } from 'three';
const W = window, D = document, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, seg = (v, a, b) => cl((v - a) / (b - a)), sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const FINE = W.matchMedia('(hover: hover) and (pointer: fine)').matches, cfg = W.dlStage || {};
const cv = D.querySelector('.st'), hx = D.querySelector('.hx'), fin = D.querySelector('.fin'), g3 = D.querySelector('.g3');
function start() {
  const gl = new WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const scene = new Scene(), cam = new PerspectiveCamera(34, 1, 10, 9000);
  let w = 0, h = 0, small = false, path = [], docH = 0;
  /* 경로: 쪽 전체 높이를 따라 좌우로 굽이치는 선을 길이로 나눠 둠 */
  function track() {
    docH = D.documentElement.scrollHeight; path = []; let px = 0, py = 0, s = 0;
    for (let u = -h * 2; u < docH + h; u += 8) {
      const a = u / (h * (small ? 0.4 : 0.44)), x = w * (small ? 0.44 : 0.4) * Math.sin(a) + w * 0.05 * Math.sin(a * 2.3 + 1);
      if (path.length) s += Math.hypot(x - px, u - py); path.push([s, x, u]); px = x; py = u;
    }
  }
  const at = s => { let a = 0, b = path.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (path[m][0] < s) a = m; else b = m; } const p = path[a], q = path[b], t = cl((s - p[0]) / ((q[0] - p[0]) || 1)); return [mix(p[1], q[1], t), mix(p[2], q[2], t)]; };
  const sAt = u => path[Math.max(0, Math.min(path.length - 1, Math.round((u + h * 2) / 8)))][0];
  function size() {
    w = cv.clientWidth; h = cv.clientHeight; small = w < 768;
    gl.setPixelRatio(Math.min(W.devicePixelRatio || 1, 1.5, Math.sqrt(3.4e6 / (w * h)))); gl.setSize(w, h, false);
    cam.aspect = w / h; cam.position.z = h / 2 / Math.tan(17 * Math.PI / 180); cam.updateProjectionMatrix(); track();
  }
  /* 로고 D (안쪽은 커서 모양) */
  const sh = new Shape(); sh.moveTo(-42, 44); sh.lineTo(0, 44); sh.absarc(0, 0, 44, Math.PI / 2, -Math.PI / 2, true); sh.lineTo(-42, -44); sh.closePath();
  const ho = new Path(); ho.moveTo(-18, 24); ho.lineTo(17, -11); ho.lineTo(-4.5, -11); ho.lineTo(-18, -25); ho.closePath(); sh.holes.push(ho);
  const geo = new ExtrudeGeometry(sh, { depth: 26, bevelEnabled: true, bevelThickness: 2.4, bevelSize: 2.2, bevelSegments: 4, curveSegments: 40 }); geo.center(); geo.scale(0.01, 0.01, 0.01);
  const face = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.13 }), side = new MeshStandardMaterial({ color: 0x55555a, metalness: 1, roughness: 0.24 });
  /* 앞면은 평평해서 한 색만 비치므로, 반사 방향을 볼록하게 휘어 사례 화면이 표면에 흐르게 함 */
  face.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = mat3(modelViewMatrix) * vec3(position.xy, 0.0) / length(modelViewMatrix[0].xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vO * 1.5);');
  };
  const logo = new Mesh(geo, [face, side]); scene.add(logo);
  const sun = new DirectionalLight(0xffffff, 2.4); sun.position.set(-600, 900, 1200); scene.add(sun, new AmbientLight(0xffffff, 1.1));
  /* 지금 화면의 사진을 로고가 비춤: dlStage.tone 이 바뀌면 그 사진으로 주변빛을 다시 구움 */
  const envs = {}, pm = new PMREMGenerator(gl); let tone = ''; scene.environmentIntensity = 1.9;
  function bake(k, then) { if (envs[k]) return then && then(); new TextureLoader().load(cfg.img + k + '-e.webp', t => { t.colorSpace = SRGBColorSpace; t.mapping = EquirectangularReflectionMapping; envs[k] = pm.fromEquirectangular(t).texture; t.dispose(); then && then(); }); }
  function light() { const k = cfg.tone; if (k === tone) return; tone = k; bake(k, () => { if (tone === k) { scene.environment = envs[k]; wake(); } }); }
  /* 나머지 사진은 쉬는 시간에 하나씩 미리 구워 스크롤 중에 걸리지 않게 함 */
  const rest = [...new Set([...D.querySelectorAll('[data-k]')].map(e => e.getAttribute('data-k')))], idle = W.requestIdleCallback || (f => setTimeout(f, 300));
  const warm = () => { const k = rest.shift(); if (k) bake(k, () => idle(warm)); }; setTimeout(() => idle(warm), 600);
  const zones = [...D.querySelectorAll('.tt,.tri-l')];
  const cubes = [], N = W.innerWidth < 768 ? 9 : 15;
  new TextureLoader().load(cfg.img + 'atlas.webp', t => {
    t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
    const m = new MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.35 });
    for (let i = 0; i < N; i++) {
      const g = new BoxGeometry(1, 1, 1), uv = g.attributes.uv, a = i % 12, side = [(a + 5) % 12, i % 3 ? 14 : 13, 15, 14, a, i % 2 ? 12 : (a + 7) % 12];   // 면 순서: 오른쪽 왼쪽 위 아래 앞 뒤
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const n = f * 4 + k, c = side[f]; uv.setXY(n, (c % 4 + 0.008 + uv.getX(n) * 0.984) / 4, 1 - (Math.floor(c / 4) + 1 - 0.008 - uv.getY(n) * 0.984) / 4); }
      const c = new Mesh(g, m); c.userData = { x: 0, y: 0 }; scene.add(c); cubes.push(c);
    }
    gl.initTexture(t); gl.compile(scene, cam);   // 스크롤 중 처음 나타날 때 걸리지 않게 미리 준비
    wake(); cv.classList.add('on');
  });
  /* 장면 */
  let y = W.pageYOffset, mx = 0, my = 0, gx = 0, gy = 0, on = false, t0 = performance.now(), calm = 0, lastTrack = 0, zone = 0; const circ = D.querySelector('.fin-c');
  /* 정보 정리 장면(.g3): 흩어짐 → 줄(SEO) → 짝(AEO) → 로고 둘레(GEO). [x, y, z, 기울기] 는 큐브 크기 단위 */
  const rnd = (i, n) => { const v = Math.sin(i * 91.7 + n * 47.3) * 43758.5; return (v - Math.floor(v)) * 2 - 1; };
  function form(i, n, step, R, T) {
    if (step === 0) return [rnd(i, 1) * 3.1, rnd(i, 2) * (small ? 2.3 : 2.9), rnd(i, 3) * 1.6, 1];
    if (step === 1) { const c = small ? 3 : 5, rows = Math.ceil(n / c); return [(i % c - (c - 1) / 2) * 1.16, ((rows - 1) / 2 - Math.floor(i / c)) * 1.16, 0, 0]; }
    if (step === 2) { const pc = small ? 1 : 2, all = Math.floor(n / 2), k = Math.floor(i / 2), rows = Math.ceil(all / pc); return i >= all * 2 ? [0, 0, -3, 0] : [(k % pc - (pc - 1) / 2) * 3 + (i % 2 ? 1 : -1) * (small ? 0.95 : 0.6), ((rows - 1) / 2 - Math.floor(k / pc)) * (small ? 1.18 : 1.4), i % 2 ? 0.35 : 0, 0.12]; }
    const a = i / n * 6.2832 + T * 0.25; return [Math.cos(a) * R, Math.sin(a) * R * 0.34, -Math.sin(a) * R * 0.8, 0.5];
  }
  const pose = (x, yy, s, ry) => ({ x, y: yy, s, ry });
  function draw(t) {
    const Y = W.pageYOffset; if (Math.abs(Y - y) > h * 2) y = Y - Math.sign(Y - y) * h * 0.3;   // 멀리 건너뛰면 꼬리를 끌지 않음
    const dy = Y - y; y += dy * (FINE ? 0.11 : 0.16); if (Math.abs(dy) < 0.3) y = Y; mx += (gx - mx) * 0.06; my += (gy - my) * 0.06;
    if (t - lastTrack > 900) { lastTrack = t; if (Math.abs(D.documentElement.scrollHeight - docH) > 40) track(); }
    light();
    const T = (t - t0) / 1000, hr = hx.getBoundingClientRect(), end = hr.height - h, p = cl(y / Math.max(1, end)), fr = fin.getBoundingClientRect(), fk = sm(seg(h - fr.top, h * 0.35, h * 0.95));
    const unit = small ? Math.min(w * 0.13, 54) : Math.min(h * 0.092, 90), head = sAt(y + h * 0.66);
    zone += ((zones.some(z => { const r = z.getBoundingClientRect(); return r.top < h * 0.6 && r.bottom > h * 0.35; }) ? 1 : 0) - zone) * 0.08;
    const perch = sm(seg(p, 0.66, 1)), intro = 1 - Math.pow(1 - cl(T / 1.5), 4);
    const a = small ? pose(0, h * 0.14, w * 0.27, 0) : pose(0, 0, h * 0.2, 0), b = small ? pose(0, -h * 0.3, 0.01, 1) : pose(w / 2 - 78, -h / 2 + 78, 66, 1);
    const qr = g3.getBoundingClientRect(), gp = cl(-qr.top / (qr.height - h)), gk = sm(seg(h - qr.top, h * 0.25, h)) * sm(seg(qr.bottom, h * 0.35, h * 0.95)), gO = qr.top > 0 ? -qr.top : qr.bottom < h ? h - qr.bottom : 0;
    const g1 = sm(seg(gp, 0.1, 0.26)), g2 = sm(seg(gp, 0.38, 0.52)), g4 = sm(seg(gp, 0.64, 0.8)), gU = small ? w * 0.155 : Math.min(h * 0.145, w * 0.078), gx0 = small ? 0 : w * 0.2, gy0 = gO + (small ? h * 0.07 : h * -0.01), gR = small ? 2.5 : 2.7, spin = Math.sin(T * 0.5) * 0.22 + gx * 0.5 - (small ? 0 : 0.35) * (1 - g4);
    const fc = circ.getBoundingClientRect(), cy = h / 2 - (fc.top + fc.height * 0.42 + Y - y), fs = fc.width * 0.34;
    const lk = gk * g4, x = mix(mix(mix(a.x, b.x, perch), gx0, lk), 0, fk), yy = mix(mix(mix(a.y, b.y, perch), gy0, lk), cy, fk), s = mix(mix(mix(a.s, b.s, perch), gU * 1.9, lk), fs, fk);
    logo.position.set(x, yy, 0); logo.scale.setScalar(s * 1.08 * (0.6 + 0.4 * intro));
    logo.rotation.set(my * 0.5 + Math.sin(T * 0.7) * 0.05 + 0.06, mx * 0.9 - 0.42 + (1 - intro) * -3 + perch * Math.PI * 2 + y / 700 * perch * (1 - fk) * (1 - lk) + Math.sin(T * 0.5) * 0.2, dy * -0.0006);
    for (let i = 0; i < cubes.length; i++) {
      const c = cubes[i], k = Math.max(fk, gk, sm(seg(zone * 1.9 - i * 0.06, 0, 1))), r = at(head - unit * 1.75 - i * unit * 1.5), th = i / cubes.length * 6.2832 + y / 900 + T * 0.14, R = small ? w * 0.56 : Math.min(w * 0.36, h * 0.74);
      let px = r[0], py = h / 2 - (r[1] - y), pz = -40 - (i % 3) * 30;
      px = mix(px, Math.cos(th) * R, fk); py = mix(py, cy + Math.sin(th) * R * 0.15 + Math.cos(th) * R * 0.1, fk); pz = mix(pz, Math.sin(th) * -R * 0.7, fk);
      let tilt = 1;
      if (gk > 0.001) {
        const A = form(i, cubes.length, 0, gR, T), B = form(i, cubes.length, 1, gR, T), C = form(i, cubes.length, 2, gR, T), E = form(i, cubes.length, 3, gR, T), m = n => mix(mix(mix(A[n], B[n], g1), C[n], g2), E[n], g4), X = m(0) * gU, Z = m(2) * gU, cs = Math.cos(spin), sn = Math.sin(spin); tilt = mix(1, m(3), gk);
        px = mix(px, gx0 + X * cs + Z * sn, gk); py = mix(py, gy0 + m(1) * gU, gk); pz = mix(pz, Z * cs - X * sn, gk);
      }
      const u = c.userData, ex = px - gx * w, ey = py + gy * h, dd = Math.hypot(ex, ey), f = FINE && dd < 170 ? (1 - dd / 170) * 90 : 0; u.x += (ex / (dd || 1) * f - u.x) * 0.1; u.y += (ey / (dd || 1) * f - u.y) * 0.1;   // 커서가 다가가면 비켜남
      c.position.set(px + u.x, py + u.y + Math.sin(T * 1.1 + i) * 3, pz); c.scale.setScalar(mix(unit * (1 - i * 0.012) * (1 - 0.12 * fk), gU * mix(1, 0.72, g4) * (i >= cubes.length - 1 ? 1 - g2 * (1 - g4) : 1), gk) * k);
      const ro = y / 520 - i * 0.34; c.rotation.set((Math.sin(ro) * 0.75 + 0.2) * tilt, (Math.sin(ro * 0.8 + i) * 0.85) * tilt + u.x * 0.01 + spin * gk * (1 - tilt), Math.sin(ro * 0.6) * 0.35 * tilt); c.visible = k > 0.02 && Math.abs(py) < h * 0.5 + unit * 1.6;
    }
    gl.render(scene, cam);
    return Math.abs(Y - y) > 0.3 || T < 2.2 || (zone > 0.01 && zone < 0.99) || (gk > 0.01 && Math.abs(Y - y) > 0.1);
  }
  function loop(t) { const busy = draw(t); calm = busy ? 0 : calm + 1; if (!D.hidden && (FINE || calm < 20)) requestAnimationFrame(loop); else on = false; }   // 터치 화면은 멈추면 그리기도 멈춤
  function wake() { calm = 0; if (!on) { on = true; requestAnimationFrame(loop); } }
  cfg.wake = wake; size(); let rw = w; W.addEventListener('resize', () => { if (FINE || W.innerWidth !== rw) { rw = W.innerWidth; size(); wake(); } }); W.addEventListener('scroll', wake, { passive: true }); D.addEventListener('visibilitychange', wake);
  cv.addEventListener('webglcontextlost', () => cv.classList.remove('on'));
  if (FINE) W.addEventListener('pointermove', e => { gx = e.clientX / W.innerWidth - 0.5; gy = e.clientY / W.innerHeight - 0.5; }, { passive: true });
}
try { if (cv && hx && fin) start(); } catch (e) { D.documentElement.classList.add('no-gl'); }
