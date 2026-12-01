import asyncio, itertools, os
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
import glob
ROOT = os.path.abspath(os.path.dirname(__file__) + '/..')
PH = [open(f'{ROOT}/tools/shots/ph{i}.jpg','rb').read() for i in range(3)]
cnt = itertools.count()
GROUPS = [
 ('대문 모양 7종', [('classic','클래식 (기본)'),('cover','커버'),('photo','사진 가득'),('portrait','세로 인물'),('bento','타일'),('paper','종이 명함'),('type','글자 중심')], lambda v: f'layout={v}'),
 ('사진 모양 3종', [('rounded','둥근 정사각 (기본)'),('circle','원'),('square','사각')], lambda v: f'layout=classic&shape={v}'),
 ('버튼 배치 × 버튼 모양', [('grid&btn=rounded','격자 · 둥근'),('list&btn=pill','목록 · 알약'),('tile&btn=square','타일 · 각진')], lambda v: f'layout=classic&buttons={v}'),
 ('카드 표면 × 바탕', [('line&bg=white','얇은 선 · 흰색 (기본)'),('shadow&bg=gray','그림자 · 회색'),('fill&bg=tint','채움 · 연한 색'),('line&bg=white&mode=dark','다크')], lambda v: f'layout=classic&surface={v}'),
]
async def main():
    shots = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True)
        async def fake(route): await route.fulfill(status=200, content_type='image/jpeg', body=PH[next(cnt)%3])
        await ctx.route('**/firebasestorage.googleapis.com/**', fake)
        errs = []
        for title, items, qs in GROUPS:
            row = []
            for v, label in items:
                page = await ctx.new_page()
                page.on('pageerror', lambda e: errs.append(str(e)))
                await page.goto(f'http://127.0.0.1:8765/preview/index.html?{qs(v)}')
                await page.wait_for_function('window.__ready'); await page.wait_for_timeout(700)
                if 'buttons' in qs(v) or 'surface' in qs(v):
                    await page.evaluate("window.scrollTo(0, document.querySelector('.mp-actions').offsetTop - 160)"); await page.wait_for_timeout(300)
                path = f'{ROOT}/out/g-{len(shots)}-{len(row)}.png'
                await page.screenshot(path=path); row.append((path, label)); await page.close()
            shots.append((title, row))
        # 가이드 화면
        page = await ctx.new_page()
        await page.goto('http://127.0.0.1:8765/preview/crop-test.html'); await page.wait_for_function('window.__ready')
        gl = []
        for ratio, hint, label in [('1:1','','가이드: 프로필 1:1'),('4:5','fade','가이드: 사진 가득형'),('16:9','avatar','가이드: 커버형')]:
            await page.evaluate(f'MP.openCropper({{src:"fixtures/grid.jpg", ratio:"{ratio}", shape:"rounded", hint:"{hint}", role:"{"photo" if ratio=="1:1" else "cover"}"}}); 0')
            await page.wait_for_function('document.querySelector(".mp-crop") && document.querySelector(".mp-crop").__crop.ready()')
            await page.evaluate('document.querySelector(".mp-crop").__crop.zoom(1.4)')
            path = f'{ROOT}/out/g-crop-{ratio.replace(":","x")}.png'
            await page.screenshot(path=path); gl.append((path, label))
            await page.click('.mp-crop .cbar button')
        shots.append(('사진 맞추기 가이드', gl))
        await b.close()
    print('errors:', errs or 'none')
    fs = glob.glob('/usr/share/fonts/**/*CJK*Regular*.*', recursive=True) + glob.glob('/usr/share/fonts/**/*Nanum*Bold*.ttf', recursive=True) + glob.glob('/usr/share/fonts/**/*.tt[cf]', recursive=True)
    ft = ImageFont.truetype(fs[0], 30); fl = ImageFont.truetype(fs[0], 20)
    W, H = 300, 650
    for gi, (title, row) in enumerate(shots):
        cw = len(row) * (W + 16) + 32
        c = Image.new('RGB', (max(cw, 700), H + 110), (238, 240, 244)); d = ImageDraw.Draw(c)
        d.text((24, 18), title, fill=(20, 22, 28), font=ft)
        for i, (path, label) in enumerate(row):
            im = Image.open(path).resize((W, H)); x = 24 + i * (W + 16)
            d.text((x, 62), label, fill=(60, 64, 72), font=fl); c.paste(im, (x, 96))
        c.save(f'{ROOT}/out/styles-{gi+1}.png', optimize=True)
        print(f'styles-{gi+1}.png', c.size)
asyncio.run(main())
