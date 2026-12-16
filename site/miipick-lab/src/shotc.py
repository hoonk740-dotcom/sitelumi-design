from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1080,'height':900},device_scale_factor=1.5); pg.goto('file:///home/claude/w/cards2.html'); pg.wait_for_timeout(600)
    for i in ['f1','b1','f2','m1','m2','f3']: pg.locator('#'+i).screenshot(path=f'shots/c_{i}.png')
