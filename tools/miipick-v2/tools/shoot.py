import asyncio, sys, os, itertools
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.dirname(__file__) + '/..')
PH = [open(f'{ROOT}/tools/shots/ph{i}.jpg','rb').read() for i in range(3)]
cnt = itertools.count()
async def main(cases):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR')
        async def fake(route):
            await route.fulfill(status=200, content_type='image/jpeg', body=PH[next(cnt)%3])
        await ctx.route('**/firebasestorage.googleapis.com/**', fake)
        await ctx.route('**/i.ytimg.com/**', fake)
        errors = []
        for name, qs, full, action in cases:
            page = await ctx.new_page()
            page.on('console', lambda m: errors.append(f'{name}: {m.text}') if m.type=='error' else None)
            page.on('pageerror', lambda e: errors.append(f'{name}: PAGEERROR {e}'))
            await page.goto(f'http://127.0.0.1:8765/preview/index.html?{qs}')
            await page.wait_for_function('window.__ready === true')
            await page.wait_for_timeout(900)
            if action:
                await page.evaluate(action); await page.wait_for_timeout(700)
            await page.screenshot(path=f'{ROOT}/out/shot-{name}.png', full_page=full)
            await page.close()
        await b.close()
        print('ERRORS:', errors if errors else 'none')
cases = [
  ('photo-top','',False,None),
  ('photo-full','',True,None),
  ('cover','layout=cover',False,None),
  ('bento','layout=bento',False,None),
  ('portrait','layout=portrait',False,None),
  ('type','layout=type',False,None),
  ('dark','mode=dark&layout=cover',False,None),
  ('nophoto','layout=cover&nophoto=1&color=e8590c',False,None),
  ('share','', False, "document.querySelector('.mp-dock .a3').click()"),
  ('qr','', False, "document.querySelector('.mp-dock .a3').click(); setTimeout(()=>[...document.querySelectorAll('.opt')].find(b=>b.textContent.includes('QR')).click(),100)"),
  ('lightbox','', False, "document.querySelector('.mp-gal button').click()"),
  ('map','', False, "[...document.querySelectorAll('.mp-row')].find(r=>r.textContent.includes('주소')).click()"),
  ('s-menu','', False, "document.querySelector('.mp-b-menu').scrollIntoView()"),
  ('s-gallery','', False, "document.querySelector('.mp-b-gallery').scrollIntoView()"),
  ('s-links','', False, "document.querySelector('.mp-b-links').scrollIntoView()"),
  ('s-custom','', False, "document.querySelector('.mp-b-custom').scrollIntoView()"),
]
asyncio.run(main(cases))
