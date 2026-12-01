"""편집기 실검증: python3 tests/editor_test.py  (로컬 서버 127.0.0.1:8765 필요)
Firebase 로그인·GAS 저장은 가짜 응답으로 흉내 내고, 편집기는 실제 코드 그대로 실행."""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:8765/preview/editor.html'
results = []
def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('  ✓ ' if ok else '  ✗ ') + name + (('  — ' + str(detail)[:300]) if detail and not ok else ''))

saves, whoami, claims = [], [], []
CREDS = {'01012345678@miipick.card': '123456'}

async def fb(route):
    body = json.loads(route.request.post_data or '{}')
    if CREDS.get(body.get('email')) == body.get('password'):
        await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
            body=json.dumps({'localId': 'UID1', 'idToken': 'T1', 'refreshToken': 'R1', 'expiresIn': '3600'}))
    else:
        await route.fulfill(status=400, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
            body=json.dumps({'error': {'message': 'INVALID_LOGIN_CREDENTIALS'}}))

async def gas(route):
    req = json.loads(route.request.post_data or '{}')
    if req.get('a') == 'whoami':
        whoami.append(req)
        out = {'ok': True, 'owner': req.get('idToken') == 'T1'}
    elif req.get('a') == 'claim':
        claims.append(req)
        if req.get('code') == '246810':
            CREDS[req['phone'] + '@miipick.card'] = req['pin']; out = {'ok': True}
        else: out = {'ok': False, 'code': 'BAD_CODE', 'msg': '초대 코드가 맞지 않아요. (4번 남음)'}
    elif req.get('a') == 'save':
        saves.append(req)
        card = req['card']
        for k in (req.get('uploads') or {}):
            if k in card['media']: card['media'][k]['post'] = '7777777'
        card['rev'] = req['baseRev'] + 1
        out = {'ok': True, 'rev': card['rev'], 'card': card}
    else:
        out = {'ok': False, 'code': 'BAD_ACTION'}
    await route.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps(out))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        jpg = open('tools/shots/ph0.jpg', 'rb').read()
        await ctx.route('**/firebasestorage.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='image/jpeg', body=jpg))
        await ctx.route('https://identitytoolkit.googleapis.com/**', fb)
        await ctx.route('https://script.google.com/**', gas)
        page = await ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
        dialogs = []
        async def on_dialog(d):
            dialogs.append(d.message); await d.accept()
        page.on('dialog', lambda d: asyncio.ensure_future(on_dialog(d)))

        await page.goto(BASE); await page.wait_for_function('window.__ready')
        name0 = await page.evaluate('MP.current.card().profile.name')

        # 1. 편집 열기 → 로그인
        await page.click('.mp-foot .edit')
        await page.wait_for_selector('.mpe-login', timeout=5000)
        check('[내 명함 고치기] → 로그인 화면', True)
        check('편집 막대 표시', await page.is_visible('.mpe-top') and await page.is_visible('.mpe-bar'))
        await page.fill('.mpe-login input[type=tel]', '010-1234-5678')
        await page.fill('.mpe-login input[type=password]', '111111')
        await page.click('.mpe-go')
        await page.wait_for_function("document.querySelector('.mpe-err').textContent.length > 0")
        check('틀린 비밀번호 → 안내 문구', '맞지 않아요' in await page.text_content('.mpe-err'))
        await page.fill('.mpe-login input[type=password]', '123456')
        await page.click('.mpe-go')
        await page.wait_for_selector('.mpe-login', state='detached', timeout=5000)
        check('맞는 비밀번호 → 로그인 완료', len(whoami) >= 1 and whoami[-1]['page'] == '9000001')
        check('하단 연락 바 숨김', not await page.is_visible('.mp-dock'))

        # 2. 대문 누르기 → 기본 정보 → 이름 바꾸기 → 바로 반영
        await page.click('.mp-hero', position={'x': 30, 'y': 30})
        await page.wait_for_selector('.mpe-sheet.in')
        check('대문 누르면 [기본 정보] 열림', '기본 정보' in await page.text_content('.mpe-sh-head b'))
        inp = page.locator('.mpe-sheet input[type=text]').first
        await inp.fill('새이름 테스트')
        await page.wait_for_timeout(400)
        check('이름이 명함에 바로 반영', '새이름 테스트' in await page.text_content('.mp-hero'))
        check('저장 버튼 켜짐', await page.is_enabled('.mpe-save') and (await page.text_content('.mpe-save')) == '저장')

        # 3. 사진 바꾸기 → 사진 맞추기 → 완료
        async with page.expect_file_chooser() as fc:
            await page.click('.mpe-pbtns .pri >> nth=0')
        await (await fc.value).set_files('tools/shots/ph1.jpg')
        await page.wait_for_selector('.mp-crop', timeout=8000)
        check('새 사진 → 사진 맞추기 화면', True)
        await page.click('.mp-crop .cbar .ok')
        await page.wait_for_selector('.mp-crop', state='detached')
        await page.wait_for_timeout(400)
        st = await page.evaluate("""(() => { const s = MP.Editor._state(); const P = s.draft.profile; const ph = MP.frameFor(s.draft.style.layout, 'photo') ? P.photo : P.cover;
          return { id: ph && ph.id, crop: ph && ph.crop, pend: Object.keys(s.pending), src: (document.querySelector('.mp-hero img')||{}).src || '' }; })()""")
        check('새 사진 id·맞춤 영역 저장', st['id'] and st['id'].startswith('n') and st['crop'] and len(list(st['crop'].values())[0]) == 4, st)
        check('명함에 새 사진 미리보기 (blob)', st['src'].startswith('blob:'), st['src'])
        pend = await page.evaluate("(() => { const s = MP.Editor._state(); const k = Object.keys(s.pending)[0]; const u = s.pending[k]; return { fmt: u.fmt, w: u.w, h: u.h, fl: u.f.length, tl: u.t.length }; })()")
        check('사진 압축 (긴 변 ≤1280, 작은 사진 있음)', max(pend['w'], pend['h']) <= 1280 and pend['tl'] < pend['fl'] and pend['fmt'] in ('w', 'j'), pend)
        await page.click('.mpe-sh-head .done')

        # 4. 꾸미기 → 대문 모양 커버, 색
        await page.click('.mpe-bar button >> nth=3')
        await page.wait_for_selector('.mpe-sheet.in')
        await page.click('.mpe-seg button:has-text("커버")')
        await page.wait_for_timeout(200)
        check('대문 모양 바꾸면 바로 반영', await page.evaluate("!!document.querySelector('.mp-hero.cover')"))
        await page.click('.mpe-colors .sw[data-c="#e03131"]')
        await page.wait_for_timeout(200)
        check('대표 색 반영', (await page.evaluate("getComputedStyle(document.getElementById('card')).getPropertyValue('--c')")).strip() == '#e03131')
        await page.click('.mpe-sh-head .done')

        # 5. 연락 버튼 추가
        n0 = await page.evaluate('MP.Editor._state().draft.actions.length')
        await page.click('.mpe-bar button >> nth=1'); await page.wait_for_selector('.mpe-sheet.in')
        await page.click('.mpe-sheet .mpe-add')
        await page.locator('.mpe-sheet .mpe-row').last.locator('select').select_option('sms')
        await page.locator('.mpe-sheet .mpe-row').last.locator('input[inputmode=tel]').fill('010-1111-2222')
        n1 = await page.evaluate('MP.Editor._state().draft.actions.length')
        last = await page.evaluate('MP.Editor._state().draft.actions.slice(-1)[0]')
        check('연락 버튼 추가·종류·번호', n1 == n0 + 1 and last['type'] == 'sms' and last['value'] == '010-1111-2222', last)
        # 순서 위로
        await page.locator('.mpe-sheet .mpe-row').last.locator('button[aria-label="위로"]').click()
        moved = await page.evaluate('MP.Editor._state().draft.actions.slice(-2)[0].type')
        check('순서 바꾸기', moved == 'sms')
        await page.click('.mpe-sh-head .done')

        # 6. 칸 추가 (자주 묻는 질문)
        b0 = await page.evaluate('MP.Editor._state().draft.blocks.length')
        await page.click('.mpe-bar button >> nth=4'); await page.wait_for_selector('.mpe-sheet.in')
        await page.click('.mpe-sheet .mpe-add:has-text("새 칸 추가")')
        await page.click('.mpe-types button:has-text("자주 묻는 질문")')
        await page.wait_for_selector('.mpe-sh-head b:has-text("자주 묻는 질문 칸 고치기")')
        rows = page.locator('.mpe-sheet .mpe-row').first
        await rows.locator('input[type=text]').fill('주차 되나요?')
        await rows.locator('textarea').fill('건물 뒤 무료 주차장이 있어요.')
        await page.wait_for_timeout(400)
        check('새 칸 추가 → 명함에 보임', await page.evaluate('MP.Editor._state().draft.blocks.length') == b0 + 1
              and '주차 되나요?' in await page.text_content('#card'))
        await page.click('.mpe-sh-head .done')

        # 7. 사진첩: 여러 장 한번에
        gi = await page.evaluate("MP.Editor._state().draft.blocks.findIndex(b => b.type === 'gallery')")
        if gi >= 0:
            g0 = await page.evaluate(f'MP.Editor._state().draft.blocks[{gi}].items.length')
            await page.evaluate(f"document.querySelector('[data-edit=\"blocks.{gi}\"]').scrollIntoView()")
            await page.click(f'[data-edit="blocks.{gi}"]', position={'x': 20, 'y': 10})
            await page.wait_for_selector('.mpe-add.big')
            async with page.expect_file_chooser() as fc:
                await page.click('.mpe-add.big')
            await (await fc.value).set_files(['tools/shots/ph0.jpg', 'tools/shots/ph2.jpg'])
            await page.wait_for_function(f'MP.Editor._state().draft.blocks[{gi}].items.length >= {g0 + 2}', timeout=10000)
            check('사진첩 칸 눌러 열기 + 사진 2장 한번에', True)
            await page.click('.mpe-sh-head .done')
        else:
            check('사진첩 칸 있음', False)

        # 8. 저장
        await page.click('.mpe-save')
        await page.wait_for_function("document.querySelector('.mpe-save').textContent === '저장됨'", timeout=10000)
        s = saves[-1]
        check('저장 요청: 주인 토큰·페이지·기준 rev', s['idToken'] == 'T1' and s['page'] == '9000001' and s['baseRev'] == 0, {k: s[k] for k in ('idToken', 'page', 'baseRev')})
        check('저장 요청: 고친 이름·색·대문', s['card']['profile']['name'] == '새이름 테스트' and s['card']['style']['color'] == '#e03131' and s['card']['style']['layout'] == 'cover')
        up = s.get('uploads') or {}
        check('저장 요청: 새 사진 4장(프로필 1 + 사진첩 2 … 만 포함)', len(up) == 3 and all(u['f'] and u['t'] for u in up.values()), list(up))
        check('저장 요청: 쓰지 않는 사진은 보내지 않음', all(k in s['card']['media'] for k in up))
        cached = await page.evaluate("JSON.parse(localStorage.getItem('mp:data:9000001') || 'null')")
        check('저장 후 기기 캐시 갱신', cached and cached['rev'] == 1 and cached['profile']['name'] == '새이름 테스트')
        check('저장 후 rev 갱신', await page.evaluate('MP.Editor._state().orig.rev') == 1)

        # 9. 고치고 닫기 → 되돌림 확인
        await page.click('.mpe-bar button >> nth=0'); await page.wait_for_selector('.mpe-sheet.in')
        await page.locator('.mpe-sheet input[type=text]').first.fill('저장 안 할 이름')
        await page.wait_for_timeout(300)
        await page.click('.mpe-x')
        await page.wait_for_timeout(300)
        check('저장 안 하고 닫으면 묻기', any('저장하지 않은' in d for d in dialogs))
        check('닫으면 저장된 내용으로 되돌림', '새이름 테스트' in await page.text_content('.mp-hero') and '저장 안 할 이름' not in await page.text_content('#card'))
        check('닫으면 편집 막대 사라짐·주소 정리', not await page.is_visible('.mpe-top') and await page.evaluate('location.hash') == '')
        check('닫은 뒤 하단 연락 바 다시 사용', await page.evaluate("getComputedStyle(document.querySelector('.mp-dock')).display !== 'none'"))

        # 10. 다시 열기 → 로그인 기억 (바로 편집)
        await page.click('.mp-foot .edit')
        await page.wait_for_selector('.mpe-top')
        await page.wait_for_timeout(800)
        check('다시 열면 로그인 없이 바로', not await page.is_visible('.mpe-login'))
        await page.click('.mpe-x')

        # 11. 주인이 아닌 번호
        await page.evaluate("localStorage.setItem('mp:auth', JSON.stringify({uid:'X', id:'OTHER', rt:'R', exp: Date.now()+3600000}))")
        await page.click('.mp-foot .edit')
        await page.wait_for_selector('.mpe-login', timeout=5000)
        check('주인 아닌 계정 → 다시 로그인 + 안내', '주인이 아니' in await page.text_content('.mpe-err'))
        await page.click('.mpe-sh-head .done')
        await page.wait_for_timeout(400)
        check('로그인에서 나가기 → 편집 닫힘', not await page.is_visible('.mpe-top'))

        # 12. 보안: 편집 중 입력한 글이 HTML 로 실행되지 않음
        await page.evaluate("localStorage.setItem('mp:auth', JSON.stringify({uid:'UID1', id:'T1', rt:'R1', exp: Date.now()+3600000}))")
        await page.click('.mp-foot .edit'); await page.wait_for_selector('.mpe-top'); await page.wait_for_timeout(500)
        await page.click('.mpe-bar button >> nth=0'); await page.wait_for_selector('.mpe-sheet.in')
        await page.locator('.mpe-sheet input[type=text]').first.fill('<img src=x onerror="window.__xss=1">')
        await page.wait_for_timeout(500)
        check('입력한 HTML 은 글자로만 표시', not await page.evaluate('window.__xss') and await page.evaluate("!document.querySelector('.mp-hero img[src=\"x\"]')"))
        await page.evaluate("MP.Editor.close(true)")

        # 13. 처음 설정 (초대 코드)
        await page.evaluate("localStorage.removeItem('mp:auth')")
        await page.click('.mp-foot .edit'); await page.wait_for_selector('.mpe-login')
        await page.click('.mpe-first')
        await page.wait_for_selector('.mpe-sh-head b:has-text("처음 설정하기")')
        f = page.locator('.mpe-sheet form')
        await f.locator('input').nth(0).fill('111111')
        await f.locator('input').nth(1).fill('010-5555-6666')
        await f.locator('input').nth(2).fill('123456'); await f.locator('input').nth(3).fill('123456')
        await f.locator('.mpe-go').click()
        check('쉬운 비밀번호(123456) 막음', '쉬운 번호' in await f.locator('.mpe-err').text_content())
        await f.locator('input').nth(2).fill('582039'); await f.locator('input').nth(3).fill('582038')
        await f.locator('.mpe-go').click()
        check('비밀번호 확인 불일치 안내', '서로 달라요' in await f.locator('.mpe-err').text_content())
        await f.locator('input').nth(3).fill('582039')
        await f.locator('.mpe-go').click()
        await page.wait_for_function("document.querySelector('.mpe-sheet .mpe-err') && document.querySelector('.mpe-sheet .mpe-err').textContent.includes('맞지 않아요')")
        check('틀린 초대 코드 → 서버 안내 표시', True)
        await f.locator('input').nth(0).fill('246810')
        await f.locator('.mpe-go').click()
        await page.wait_for_selector('.mpe-login', state='detached', timeout=8000)
        c = claims[-1]
        check('초대 코드 설정 → 자동 로그인·편집 시작', c['phone'] == '01055556666' and c['pin'] == '582039' and c['page'] == '9000001' and await page.is_visible('.mpe-bar'))
        auth = await page.evaluate("JSON.parse(localStorage.getItem('mp:auth'))")
        check('로그인 기억 (새 번호)', auth and auth['phone'] == '01055556666')
        await page.evaluate("MP.Editor.close(true)")

        # 14. 가로 넘침·오류
        check('가로 넘침 없음', await page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'))
        errs = [e for e in errors if 'Failed to load resource' not in e]
        check('오류 없음', not errs, errs)

        await page.screenshot(path='/tmp/ed-final.png')
        await b.close()
    bad = [r for r in results if not r[1]]
    print('\n결과: %d 통과 / %d 실패' % (len(results) - len(bad), len(bad)))
    sys.exit(1 if bad else 0)

asyncio.run(main())
