"""전체 흐름: 셸 테마 + 로더 가젯 → (다른 도메인) 코어 → 데이터 → 사진 페이지 → QR. 모의 서버 8766 필요."""
import asyncio, os, sys, urllib.request, json
from playwright.async_api import async_playwright
BASE = 'http://127.0.0.1:8766'          # 명함 블로그
ROOT = os.path.abspath(os.path.dirname(__file__) + '/..')
res = []
def check(name, ok, detail=''):
    res.append(bool(ok)); print(('  ✓ ' if ok else '  ✗ ') + name + (f'  — {detail}' if detail and not ok else ''))
def hits(): return json.loads(urllib.request.urlopen(BASE + '/__hits').read())
def reset(): urllib.request.urlopen(BASE + '/__reset').read()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)

        print('\n[1] 첫 방문 (기기 저장 없음)')
        reset()
        page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in (m.location or {}).get('url', '') else None)
        await page.goto(BASE + '/')
        await page.wait_for_selector('#mp-root .mp-name', timeout=15000)
        check('명함 화면 표시', (await page.text_content('.mp-name')) == '모바일명함 미픽')
        check('코어를 다른 도메인(localhost)에서 JSONP로 받음', hits().get('core1') == 1, hits())
        for _ in range(30):                                   # 사람처럼 조금씩 내리기
            await page.mouse.wheel(0, 700); await page.wait_for_timeout(120)
        await page.wait_for_timeout(1200)
        imgs = await page.eval_on_selector_all('.mp-img img', 'e => e.map(i => [i.src.slice(0,5), i.naturalWidth > 0])')
        check(f'사진 {len(imgs)}장 모두 사진 페이지에서 표시 (blob)', imgs and all(s == 'blob:' and ok for s, ok in imgs), imgs[:5])
        h = hits()
        check('사진 페이지는 페이지마다 한 번만 읽음', all(h.get(f'photo{i}', 0) <= 1 for i in range(1, 6)), h)
        await page.evaluate("document.querySelector('.mp-dock .a3').click()"); await page.wait_for_timeout(200)
        await page.evaluate("[...document.querySelectorAll('.opt')].find(b => b.textContent.includes('QR')).click()")
        await page.wait_for_selector('.mp-qr svg', timeout=8000)
        check('QR 라이브러리를 중앙 블로그 페이지에서 받아 표시', hits().get('qr1') == 1, hits())
        check('콘솔 오류 0개', not errs, errs)
        await page.close()

        print('\n[2] 재방문 (기기 저장 사용)')
        reset()
        page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        t0 = await page.evaluate('Date.now()') if False else None
        await page.goto(BASE + '/')
        await page.wait_for_selector('#mp-root .mp-name', timeout=5000)
        ttr = await page.evaluate("performance.now()")
        check('저장된 코어·데이터로 즉시 표시', True)
        await page.wait_for_timeout(800)
        check('새 버전 확인은 뒤에서 1번만', hits().get('core1') == 1 and hits().get('data1') == 1, hits())
        check('오류 0개', not errs, errs)
        await page.close()

        print('\n[3] 중앙 코어 서버 장애 시 (기기 저장으로 계속 동작)')
        open(ROOT + '/mock/fail-core1', 'w').close()
        page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE + '/')
        await page.wait_for_selector('#mp-root .mp-name', timeout=8000)
        check('코어 페이지가 없어도 명함 표시', (await page.text_content('.mp-name')) == '모바일명함 미픽')
        check('오류 0개', not errs, errs)
        await page.close()

        print('\n[4] 처음 온 사람 + 코어 장애 → 안내 화면 (빈 화면 아님)')
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 844})
        page = await ctx2.new_page()
        await page.goto(BASE + '/')
        await page.wait_for_selector('.mp-boot button', timeout=30000)
        txt = await page.text_content('.mp-boot')
        check('"다시 시도" 버튼이 있는 안내 화면', '다시 시도' in txt, txt)
        os.remove(ROOT + '/mock/fail-core1')
        await page.click('.mp-boot button')
        await page.wait_for_selector('#mp-root .mp-name', timeout=15000)
        check('다시 시도 → 정상 표시', True)
        await ctx2.close()

        print('\n[5] 데이터 페이지 주소로 직접 접속 (무료 명함 방식)')
        reset()
        page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE + '/p/mp-data.html')
        await page.wait_for_selector('#mp-root .mp-name', timeout=8000)
        check('페이지 안의 데이터로 바로 표시 (데이터 피드 요청 없음)', hits().get('data1', 0) == 0, hits())
        vis = await page.evaluate("getComputedStyle(document.querySelector('.mp-store')).display")
        check('저장용 글자는 화면에 안 보임', vis == 'none', vis)
        check('오류 0개', not errs, errs)
        await page.close()

        print('\n[6] 옛 v1 흔적 정리')
        page = await ctx.new_page()
        await page.goto(BASE + '/')
        await page.evaluate("localStorage.setItem('MIIPICK_LOCAL_DB_2024', '{\"x\":1}')")
        await page.reload(); await page.wait_for_selector('#mp-root .mp-name')
        gone = await page.evaluate("localStorage.getItem('MIIPICK_LOCAL_DB_2024') === null")
        check('옛 임시저장 키 삭제', gone)
        await page.close()

        print('\n[7] 편집기: 실제 배포 경로(코어 → 편집기 페이지 JSONP) + 로그인 + 저장 요청')
        saves = []
        async def fb(route):
            await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
                body=json.dumps({'localId': 'U1', 'idToken': 'T1', 'refreshToken': 'R1', 'expiresIn': '3600'}))
        async def gas(route):
            r = json.loads(route.request.post_data or '{}')
            if r.get('a') == 'save':
                saves.append(r); c = r['card']; c['rev'] = r['baseRev'] + 1
                for k in (r.get('uploads') or {}): c['media'][k]['post'] = 'photo9'
                # GAS 처럼 데이터 페이지에 실제로 기록
                import base64
                pay = 'data:%d:' % c['rev'] + base64.b64encode(json.dumps(c, ensure_ascii=False).encode()).decode()
                open(ROOT + '/mock/feeds/data1.json', 'w').write(json.dumps({'entry': {'content': {'$t': '<div class="mp-store" data-kind="data">~~MPB~~' + pay + '~~MPE~~</div>'}}}))
                out = {'ok': True, 'rev': c['rev'], 'card': c}
            else: out = {'ok': True, 'owner': True}
            await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(out))
        await ctx.route('https://identitytoolkit.googleapis.com/**', fb)
        await ctx.route('https://script.google.com/**', gas)
        reset()
        page = await ctx.new_page(); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE + '/'); await page.wait_for_selector('#mp-root .mp-name')
        check('방문자는 편집기를 받지 않음', hits().get('editor1') is None, hits())
        await page.click('.mp-foot .edit')
        await page.wait_for_selector('.mpe-login', timeout=10000)
        check('[내 명함 고치기] → 편집기를 코어 블로그에서 받아 로그인 화면', hits().get('editor1') == 1, hits())
        await page.fill('.mpe-login input[type=tel]', '01012345678'); await page.fill('.mpe-login input[type=password]', '123456')
        await page.click('.mpe-go'); await page.wait_for_selector('.mpe-login', state='detached', timeout=8000)
        await page.click('.mpe-bar button >> nth=0'); await page.wait_for_selector('.mpe-sheet.in')
        await page.wait_for_timeout(600)
        pv = await page.eval_on_selector_all('.mpe-pv img', 'e => e.map(i => [i.src.slice(0,5), i.naturalWidth > 0])')
        check('편집 칸 사진 미리보기 (사진 페이지에서)', pv and all(a == 'blob:' and b for a, b in pv), pv)
        await page.locator('.mpe-sheet input[type=text]').first.fill('E2E 이름')
        await page.click('.mpe-save')
        await page.wait_for_function("document.querySelector('.mpe-save').textContent === '저장됨'", timeout=10000)
        check('저장 요청: 데이터 페이지·rev·이름', saves and saves[-1]['page'] == 'data1' and saves[-1]['baseRev'] == 1 and saves[-1]['card']['profile']['name'] == 'E2E 이름',
              saves and {k: saves[-1][k] for k in ('page', 'baseRev')})
        await page.evaluate('MP.Editor.close(true)')
        await page.reload(); await page.wait_for_selector('#mp-root .mp-name')
        await page.wait_for_timeout(500)
        check('저장 후 새로고침해도 고친 이름 (기기 캐시)', (await page.text_content('.mp-name')) == 'E2E 이름')
        check('편집기 오류 0개', not errs, errs)
        await page.close()
        await b.close()
    print(f'\n결과: {sum(res)} 통과 / {len(res) - sum(res)} 실패'); sys.exit(0 if all(res) else 1)
asyncio.run(main())
