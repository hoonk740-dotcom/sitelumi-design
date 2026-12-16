import json,subprocess,sys
from playwright.sync_api import sync_playwright
S=json.loads(subprocess.check_output(['node','-e','console.log(JSON.stringify(require("./samples.js")))']))
srv=subprocess.Popen(['python3','-m','http.server','8123'],stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
import time;time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    pg.clock.install(time='2026-12-16T05:00:00Z')
    for k,c in S.items():
        pg.goto('http://localhost:8123/view.html'); pg.evaluate("c=>{MP.render(document.getElementById('mp-root'),MP.normalize(c),{pageUrl:'https://miipick-lab.blogspot.com/'})}",c)
        pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500); pg.screenshot(path=f'shots/{k}.png')
    b.close()
srv.kill()
