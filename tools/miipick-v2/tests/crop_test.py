"""사진 맞추기 가이드 = 명함 사진 (픽셀 비교). python3 tests/crop_test.py"""
import asyncio, io, sys
from PIL import Image, ImageChops, ImageStat
from playwright.async_api import async_playwright
URL = 'http://127.0.0.1:8765/preview/crop-test.html'
res = []
def inner(png, size=240, keep=0.72):
    im = Image.open(io.BytesIO(png)).convert('RGB').resize((size, int(size * Image.open(io.BytesIO(png)).height / Image.open(io.BytesIO(png)).width)))
    w, h = im.size; m = (1 - keep) / 2
    return im.crop((int(w * m), int(h * m), int(w * (1 - m)), int(h * (1 - m))))
def diff(a, b):
    if a.size != b.size: b = b.resize(a.size)
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3
async def case(page, layout, ratio, shape, ops, sel):
    hint = 'fade' if layout == 'photo' else ('avatar' if layout == 'cover' else '')
    await page.evaluate(f'MP.openCropper({{src:"fixtures/grid.jpg", ratio:"{ratio}", shape:"{shape}", hint:"{hint}", role:"{"cover" if layout in ("cover","photo") else "photo"}"}}).then(r => window.__res = r); window.__res = undefined;')
    await page.wait_for_function('document.querySelector(".mp-crop") && document.querySelector(".mp-crop").__crop.ready()')
    for op in ops: await page.evaluate(f'document.querySelector(".mp-crop").__crop.{op}')
    await page.wait_for_timeout(150)
    hint_present = await page.evaluate('!!document.querySelector(".mp-crop .chint")')
    await page.add_style_tag(content='.mp-crop .chint{display:none!important}')
    guide = await page.locator('.mp-crop .cframe').screenshot()
    rect = await page.evaluate('document.querySelector(".mp-crop").__crop.getRect()')
    await page.click('.mp-crop .ok')
    await page.wait_for_function('window.__res !== undefined')
    out = await page.evaluate('window.__res.rect')
    await page.evaluate(f'window.__renderWith("{layout}", "{shape}", {out}, "{ratio}")')
    await page.wait_for_function(f'(() => {{ const i = document.querySelector("{sel} img"); return i && i.complete && i.naturalWidth > 0; }})()')
    await page.add_style_tag(content='.mp-hero .mp-head{visibility:hidden!important} .mp-hero.photo .mp-cover::after{display:none!important} .mp-hero.cover .mp-ph{visibility:hidden!important}')
    await page.wait_for_timeout(400)
    cardshot = await page.locator(sel).first.screenshot()
    d = diff(inner(guide), inner(cardshot))
    g = Image.open(io.BytesIO(guide)); c = Image.open(io.BytesIO(cardshot))
    ar = abs(g.width / g.height - c.width / c.height)
    return d, ar, rect, out, hint_present
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(URL); await page.wait_for_function('window.__ready')
        plans = [
          ('classic', '1:1', 'rounded', ['pan(-60, 30)', 'zoom(1.7)', 'pan(40, -25)'], '.mp-hero .mp-ph'),
          ('classic', '1:1', 'circle', ['zoom(2.4)', 'pan(-120, -80)'], '.mp-hero .mp-ph'),
          ('portrait', '3:4', 'rounded', ['zoom(1.3)', 'pan(70, 0)'], '.mp-hero .mp-ph'),
          ('cover', '16:9', 'rounded', ['zoom(1.5)', 'pan(-30, 20)'], '.mp-hero .mp-cover'),
          ('photo', '4:5', 'square', ['zoom(1.2)', 'pan(-200, 0)'], '.mp-hero .mp-cover'),
          ('classic', '1:1', 'rounded', ['pan(9999, 9999)'], '.mp-hero .mp-ph'),        # 끝까지 끌어도 틀 밖 빈 공간 없음
        ]
        for layout, ratio, shape, ops, sel in plans:
            d, ar, rect, out, hp = await case(page, layout, ratio, shape, ops, sel)
            ok = d < 7 and ar < 0.02 and rect == out and (hp == (layout in ('photo', 'cover')))
            res.append(ok)
            print(('  ✓ ' if ok else '  ✗ ') + f'{layout} {ratio} {shape}: 픽셀 차이 {d:.2f} (기준 <7), 비율 차 {ar:.4f}, 결과 영역 {[round(v,3) for v in out]}' + ('  · 겹침 미리보기 표시' if hp else ''))
        # 대조군: 다른 영역이면 차이가 크게 나야 함 (비교가 실제로 의미 있는지 확인)
        await page.evaluate('window.__open("1:1", "rounded")')
        await page.wait_for_function('document.querySelector(".mp-crop") && document.querySelector(".mp-crop").__crop.ready()')
        await page.evaluate('document.querySelector(".mp-crop").__crop.zoom(2)')
        guide = await page.locator('.mp-crop .cframe').screenshot()
        await page.click('.mp-crop .cbar button')
        await page.evaluate('window.__renderWith("classic", "rounded", [0,0,0.5,0.75], "1:1")')
        await page.wait_for_timeout(500)
        cs = await page.locator('.mp-hero .mp-ph').screenshot()
        dd = diff(inner(guide), inner(cs))
        res.append(dd > 25); print(('  ✓ ' if dd > 25 else '  ✗ ') + f'대조군(다른 영역)은 차이 큼: {dd:.1f}')
        res.append(not errs); print(('  ✓ ' if not errs else '  ✗ ') + f'페이지 오류 {len(errs)}개 {errs}')
        await b.close()
    print(f'\n결과: {sum(res)} 통과 / {len(res) - sum(res)} 실패')
    sys.exit(0 if all(res) else 1)
asyncio.run(main())
