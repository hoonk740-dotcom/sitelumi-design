"""모의 Blogger: 셸 테마 + 로더 가젯 + 페이지 피드(JSONP). python3 tools/mock_server.py 8766"""
import http.server, json, os, re, sys, urllib.parse
ROOT = os.path.abspath(os.path.dirname(__file__) + '/..')
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
HITS = {}
def page(body_extra=''):
    theme = open(f'{ROOT}/deploy/2-theme/shell-theme.xml', encoding='utf8').read()
    skin = re.search(r'<b:skin><!\[CDATA\[(.*?)\]\]></b:skin>', theme, re.S).group(1)
    # 실제 테마 본문의 명함 영역(로더 포함)을 그대로 사용
    gadget = re.search(r"<div id='mp-shell'>(.*?)\n</div>\n\n<!-- 블로그 글", theme, re.S).group(1)
    cfg = {"coreBlog": f"http://localhost:{PORT}", "store": "pages", "corePage": "core1", "qrPage": "qr1", "dataPage": "data1", "fbKey": "x"}
    gadget = re.sub(r'window\.MP_CONFIG = \{.*?\};', 'window.MP_CONFIG = ' + json.dumps(cfg) + ';', gadget, flags=re.S)
    return f'''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>테스트</title><style>{skin}</style></head><body class="is-card">
<div id="mp-shell">{gadget}</div>
<div id="mp-blog"><div class="post-body">{body_extra}</div></div></body></html>'''
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype):
        b = body.encode('utf8'); self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path); q = urllib.parse.parse_qs(u.query)
        if u.path == '/__hits':
            return self.send(200, json.dumps(HITS), 'application/json')
        if u.path == '/__reset':
            HITS.clear(); return self.send(200, '{}', 'application/json')
        m = re.match(r'^/feeds/pages/default/([A-Za-z0-9]+)$', u.path)
        if m:
            pid = m.group(1); HITS[pid] = HITS.get(pid, 0) + 1
            if os.path.exists(f'{ROOT}/mock/fail-{pid}'): return self.send(404, 'nope', 'text/plain')
            f = f'{ROOT}/mock/feeds/{pid}.json'
            if not os.path.exists(f): return self.send(404, 'nope', 'text/plain')
            if 'callback' not in q:                       # alt=json (같은 도메인 fetch)
                return self.send(200, open(f, encoding='utf8').read(), 'application/json; charset=UTF-8')
            cb = q.get('callback', ['cb'])[0]
            return self.send(200, f'// API callback\n{cb}({open(f, encoding="utf8").read()});', 'text/javascript; charset=UTF-8')
        if u.path == '/':
            return self.send(200, page(), 'text/html; charset=utf-8')
        if u.path == '/p/mp-data.html':
            return self.send(200, page(open(f'{ROOT}/mock/data-page-body.html', encoding='utf8').read()), 'text/html; charset=utf-8')
        self.send(404, 'not found', 'text/plain')
http.server.ThreadingHTTPServer(('0.0.0.0', PORT), H).serve_forever()
