"""사진 모양: 가이드 틀과 명함 틀의 모서리 비율이 같은지 + 세 모양이 서로 다른지. python3 tests/shape_test.py"""
import asyncio, sys
from playwright.async_api import async_playwright
JS = """async ([layout, shape, ratio]) => {
  window.__renderWith(layout, shape, null, ratio);
  const card = document.querySelector('.mp-hero .mp-ph');
  MP.openCropper({ src: 'fixtures/grid.jpg', ratio, shape, role: 'photo' }); 
  await new Promise(r => setTimeout(r, 300));
  const guide = document.querySelector('.mp-crop .cframe');
  /* 모서리 반지름을 '틀 너비 대비 비율'로 환산 (가로 반지름, 세로 반지름). % 는 가로=너비 기준, 세로=높이 기준 */
  function rel(el) {
    const cs = getComputedStyle(el), b = el.getBoundingClientRect(), w = b.width, h = b.height;
    const parts = cs.borderTopLeftRadius.split(' '); if (parts.length === 1) parts.push(parts[0]);
    const px = (v, base) => v.trim().endsWith('%') ? parseFloat(v) / 100 * base : parseFloat(v);
    let rx = px(parts[0], w), ry = px(parts[1], h);
    const f = Math.min(1, w / (rx * 2) || 1, h / (ry * 2) || 1);          /* 브라우저의 반지름 겹침 보정과 동일 */
    rx *= f; ry *= f;
    return [rx / w, ry / w].map(v => Math.round(v * 1000) / 1000);
  }
  const out = { card: rel(card), guide: rel(guide) };
  document.querySelector('.mp-crop .cbar button').click();
  return out;
}"""
async def main():
    ok_all = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = await b.new_page(viewport={'width': 390, 'height': 844})
        await page.goto('http://127.0.0.1:8765/preview/crop-test.html'); await page.wait_for_function('window.__ready')
        seen = {}
        for layout, ratio in [('classic', '1:1'), ('paper', '1:1'), ('portrait', '3:4')]:
            for shape in ['rounded', 'circle', 'square']:
                r = await page.evaluate(JS, [layout, shape, ratio])
                same = r['card'] == r['guide']
                circular = abs(r['card'][0] - r['card'][1]) < 0.002          # 모서리가 찌그러지지 않음(가로=세로)
                ok = same and circular
                ok_all.append(ok); seen[(layout, shape)] = r['card'][0]
                print(('  ✓ ' if ok else '  ✗ ') + f'{layout} {ratio} {shape}: 명함 {r["card"]} / 가이드 {r["guide"]}')
        distinct = len({seen[('classic', s)] for s in ['rounded', 'circle', 'square']}) == 3
        ok_all.append(distinct); print(('  ✓ ' if distinct else '  ✗ ') + f'세 모양이 서로 다름: {[seen[("classic", s)] for s in ["rounded","circle","square"]]}')
        await b.close()
    print(f'\n결과: {sum(ok_all)} 통과 / {len(ok_all) - sum(ok_all)} 실패'); sys.exit(0 if all(ok_all) else 1)
asyncio.run(main())
