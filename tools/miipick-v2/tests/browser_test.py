"""브라우저 실검증: python3 tests/browser_test.py  (로컬 서버 127.0.0.1:8765 필요)"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = 'http://127.0.0.1:8765/preview/index.html'
results = []

def check(name, ok, detail=''):
    results.append((name, bool(ok), detail))
    print(('  ✓ ' if ok else '  ✗ ') + name + (('  — ' + str(detail)) if detail and not ok else ''))

EVIL = {
  "id": "evil", "plan": "free",
  "profile": {"name": "<img src=x onerror=alert(1)>\"홍&길동'", "org": "</style><script>alert(2)</script>", "intro": "줄1\n줄2"},
  "style": {"layout": "cover", "color": "red;background:url(javascript:alert(3))"},
  "contact": [
    {"key": "mobile", "value": "010-1111-2222", "show": False},
    {"key": "email", "value": "a@b.co", "show": True},
    {"key": "web", "value": "javascript:alert(4)", "show": True},
    {"key": "custom", "label": "<b>라벨</b>", "value": "<i>값</i>", "show": True}
  ],
  "actions": [
    {"type": "tel", "value": "010-3333-4444", "show": True},
    {"type": "link", "label": "x", "value": "javascript:alert(5)", "show": True},
    {"type": "save", "show": True}
  ],
  "blocks": [
    {"type": "notice", "title": "<script>alert(6)</script>", "items": [{"title": "t", "text": "본문 https://example.com/a?b=1 끝 javascript:alert(7)", "url": "javascript:alert(8)"}]},
    {"type": "links", "title": "링크", "items": [{"title": "나쁜링크", "url": "javascript:alert(9)"}, {"title": "좋은링크", "url": "https://example.com"}]},
    {"type": "faq", "title": "FAQ", "items": [{"q": "<b>q</b>", "a": "a\nb"}]},
    {"type": "hours", "title": "영업시간", "items": [{"days": [0,1,2,3,4,5,6], "open": "09:00", "close": "18:00"}]},
    {"type": "video", "title": "영상", "items": [{"url": "https://www.youtube.com/watch?v=mpG9ngV9XXQ"}]}
  ]
}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        await ctx.route('**/firebasestorage.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='image/jpeg', body=open('tools/shots/ph0.jpg','rb').read()))
        await ctx.route('**/i.ytimg.com/**', lambda r: r.fulfill(status=404, body=''))

        print('\n[A] 실제 명함')
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await page.goto(BASE); await page.wait_for_function('window.__ready')
        await page.wait_for_timeout(500)
        check('콘솔/스크립트 오류 0개', not errs, errs)
        n_blocks = await page.eval_on_selector_all('.mp-block', 'e => e.length')
        check('보이는 칸 6개 (숨김 2개 제외)', n_blocks == 6, n_blocks)
        vc = await page.evaluate('window.__mp.vcard()')
        check('vCard: 연락처 이름 "최 훈구" 사용', 'FN:최 훈구' in vc, vc[:120])
        check('vCard: 회사·휴대폰·이메일·주소·팩스 포함', all(x in vc for x in ['ORG:디씨젼랩 최훈구', 'TEL;TYPE=CELL:01012345678', 'EMAIL;TYPE=INTERNET:hoonk9@naver.com', 'ADR;TYPE=WORK', 'TEL;TYPE=WORK,FAX:05056863000']))
        check('vCard: 줄바꿈 CRLF, BEGIN/END', vc.startswith('BEGIN:VCARD\r\n') and vc.endswith('END:VCARD'))
        ext = await page.eval_on_selector_all('a[target=_blank]', 'e => e.filter(a => a.rel !== "noopener").length')
        check('새 창 링크 모두 rel=noopener', ext == 0, ext)
        bad = await page.eval_on_selector_all('a[href]', 'e => e.map(a => a.getAttribute("href")).filter(h => !/^(https?:|tel:|sms:|mailto:|data:)/.test(h))')
        check('모든 링크가 허용된 형식', not bad, bad)
        # 칩 클릭 → 해당 칸으로 이동
        await page.click('.mp-chip:nth-child(4)')
        await page.wait_for_timeout(900)
        top = await page.evaluate('document.querySelector("#mp-" + document.querySelector(".mp-chip:nth-child(4)").dataset.for.slice(3)).getBoundingClientRect().top')
        check('바로가기 칩 → 해당 칸으로 스크롤', 0 <= top < 140, top)
        dock = await page.evaluate('document.querySelector(".mp-dock").classList.contains("show")')
        check('스크롤 후 하단 바 나타남', dock)
        # 더보기 펼치기
        more = await page.query_selector('.mp-more:not([hidden])')
        await more.click()
        expanded = await page.evaluate('!document.querySelector(".mp-more:not([hidden])").previousElementSibling.classList.contains("mp-clamp")')
        check('더보기 → 전체 글 펼침', expanded)
        # Esc 로 시트 닫기
        await page.click('.mp-dock .a3'); await page.wait_for_timeout(200)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(200)
        check('Esc로 공유 시트 닫힘', await page.query_selector('.mp-layer') is None)
        await page.close()

        print('\n[B] 악성 입력 방어')
        page = await ctx.new_page()
        alerts = []
        page.on('dialog', lambda d: (alerts.append(d.message), asyncio.ensure_future(d.dismiss())))
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE + '?src=fixtures/evil.json'); await page.wait_for_function('window.__ready')
        await page.wait_for_timeout(800)
        check('스크립트 실행 0건 (alert 없음)', not alerts, alerts)
        check('페이지 오류 0개', not errs, errs)
        name = await page.text_content('.mp-name')
        check('이름은 글자 그대로 표시', name == "<img src=x onerror=alert(1)>\"홍&길동'", name)
        check('주입된 태그가 DOM에 생기지 않음', await page.query_selector('.mp img[src="x"], .mp script') is None)
        hrefs = await page.eval_on_selector_all('a[href]', 'e => e.map(a => a.getAttribute("href"))')
        check('javascript: 링크 0개', not any('javascript' in h.lower() for h in hrefs), hrefs)
        color = await page.evaluate('getComputedStyle(document.querySelector(".mp")).getPropertyValue("--c").trim()')
        check('잘못된 색상값 → 기본색', color == '#3b5bdb', color)
        vc = await page.evaluate('window.__mp.vcard()')
        check('vCard: 숨긴 휴대폰 번호 제외', '01011112222' not in vc, vc)
        auto = await page.eval_on_selector_all('.mp-b-notice .mp-text a', 'e => e.map(a => a.href)')
        check('본문 속 https 주소만 자동 링크', auto == ['https://example.com/a?b=1'], auto)
        st = await page.text_content('.mp-open')
        check('영업중 표시 계산', st is not None and ('영업' in st), st)
        await page.close()

        print('\n[C] 빈 명함')
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto(BASE + '?src=fixtures/empty.json'); await page.wait_for_function('window.__ready')
        check('빈 데이터도 오류 없이 표시', not errs, errs)
        check('이름 자리 안내 문구', (await page.text_content('.mp-name')) == '이름을 넣어주세요')
        await page.close()

        print('\n[D] 레이아웃 5종 × 라이트/다크 오류 없음')
        for layout in ['photo', 'cover', 'bento', 'type', 'portrait']:
            for mode in ['light', 'dark']:
                page = await ctx.new_page()
                errs = []
                page.on('pageerror', lambda e: errs.append(str(e)))
                await page.goto(f'{BASE}?layout={layout}&mode={mode}'); await page.wait_for_function('window.__ready')
                w = await page.evaluate('document.documentElement.scrollWidth')
                check(f'{layout}/{mode}: 오류 없음 · 가로 넘침 없음', not errs and w <= 390, (errs, w))
                await page.close()
        await b.close()

    ok = sum(1 for r in results if r[1]); bad = len(results) - ok
    print(f'\n결과: {ok} 통과 / {bad} 실패')
    sys.exit(1 if bad else 0)

asyncio.run(main())
