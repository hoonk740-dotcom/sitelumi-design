#!/bin/sh
# 미픽 v2 빌드: src → deploy/raw (압축본) → deploy/1-gas/*.html (GAS 붙여넣기용 MPB64)
set -e
cd "$(dirname "$0")/.."
R=deploy/raw; G=deploy/1-gas; mkdir -p $R /tmp/mpb
cat src/schema.js src/render.js src/boot.js > /tmp/mpb/core.js
cat src/cropper.js src/editor.js > /tmp/mpb/editor.js
npx --yes terser /tmp/mpb/core.js -c -m -o $R/core_js.txt
npx --yes terser /tmp/mpb/editor.js -c -m -o $R/editor_js.txt
[ -f $R/core_css.txt ] && [ $R/core_css.txt -nt src/style.css ] || npx --yes lightningcss-cli --minify --targets ">= 0.5%" src/style.css -o $R/core_css.txt
npx --yes lightningcss-cli --minify --targets '>= 0.5%' src/editor.css -o $R/editor_css.txt
cp vendor/qrcode.min.js $R/qrcode_js.txt
for f in core_js core_css editor_js editor_css qrcode_js card_json; do
  [ -f $R/$f.txt ] || continue
  python3 - "$R/$f.txt" "$G/$f.html" <<'PY'
import base64, sys
d = open(sys.argv[1], 'rb').read(); b = base64.b64encode(d).decode()
open(sys.argv[2], 'w').write('MPB64:' + '\n'.join(b[i:i+100] for i in range(0, len(b), 100)) + '\n')
s = ''.join(open(sys.argv[2]).read().split()); assert base64.b64decode(s[6:]) == d
PY
  printf '%-10s %6s bytes\n' $f $(wc -c < $R/$f.txt)
done
