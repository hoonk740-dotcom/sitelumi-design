/**
 * 미픽 v2 · 사진 맞추기 가이드
 * ------------------------------------------------------------
 * MP.openCropper({ src, ratio, shape, title, rect, hint }) → Promise<{ rect, w, h } | null(취소)>
 *   role  : 'photo'(프로필 사진, 모양 적용) | 'cover'(대문 사진, 사각)
 *   hint  : 'fade'(사진 가득형 대문) | 'avatar'(커버형 대문) — 명함에서 사진 위에 겹치는 요소 미리 표시
 *   src   : 사진 주소 (Blob URL 등)
 *   ratio : 틀 비율 — 반드시 MP.frameFor(대문, 'photo'|'cover') 값을 넘김
 *   shape : 'rounded' | 'circle' | 'square'  (명함의 data-shape 와 같은 값)
 *   rect  : 이전에 맞춘 영역 [x,y,w,h] (다시 맞출 때)
 *
 * 정확히 일치하는 이유
 *   1) 가이드 틀 = 명함 사진 틀과 같은 CSS 클래스(.mp-img.mp-ph + data-ratio + data-shape)
 *      → 비율·모서리(cqi 단위라 크기와 무관하게 같은 모양)가 동일
 *   2) 결과 영역 rect 를 명함은 MP.cropStyle(rect) 로 그대로 배치
 *   3) 사진은 항상 틀을 빈틈없이 덮도록 제한 (빈 공간이 생길 수 없음)
 */
(function (root) {
  'use strict';
  var MP = root.MP;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function openCropper(o) {
    o = o || {};
    var ratio = o.ratio || '1:1', A = MP.ratioNum(ratio), tall = ratio !== '1:1' && A < 1;
    return new Promise(function (resolve) {
      var doc = document;
      var wrap = doc.createElement('div');
      wrap.className = 'mp mp-crop';
      wrap.setAttribute('data-shape', o.shape || 'rounded');
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', o.title || '사진 맞추기');

      var bar = doc.createElement('div'); bar.className = 'cbar';
      var cancel = doc.createElement('button'); cancel.type = 'button'; cancel.textContent = '취소';
      var ttl = doc.createElement('b'); ttl.textContent = o.title || '사진 맞추기';
      var done = doc.createElement('button'); done.type = 'button'; done.className = 'ok'; done.textContent = '완료';
      bar.appendChild(cancel); bar.appendChild(ttl); bar.appendChild(done);

      var stage = doc.createElement('div'); stage.className = 'cstage';
      var img = doc.createElement('img'); img.className = 'cimg'; img.alt = ''; img.draggable = false;
      var frame = doc.createElement('div');
      var isPhoto = (o.role || 'photo') === 'photo';
      /* ← 명함과 같은 클래스: 프로필 사진만 모양(mp-ph)을 적용, 대문(커버) 사진은 명함처럼 사각 */
      frame.className = 'mp-img cframe' + (isPhoto ? ' mp-ph' + (tall ? ' tall' : '') : ' cover');
      frame.setAttribute('data-ratio', ratio);
      stage.appendChild(img); stage.appendChild(frame);
      /* 명함에서 사진 위에 겹치는 것 미리 표시: 'fade' = 이름이 들어가는 아래쪽 어둡게, 'avatar' = 프로필 사진이 겹치는 자리 */
      if (o.hint === 'fade') {
        var fd = doc.createElement('div'); fd.className = 'chint fade';
        var nm = doc.createElement('span'); nm.textContent = o.hintText || '이름이 들어가는 자리';
        fd.appendChild(nm); frame.appendChild(fd);
      } else if (o.hint === 'avatar') {
        var av = doc.createElement('div'); av.className = 'chint avatar';
        frame.appendChild(av);
      }

      var foot = doc.createElement('div'); foot.className = 'cfoot';
      var hint = doc.createElement('p'); hint.textContent = '사진을 끌어서 위치를, 아래 막대로 크기를 맞추세요';
      var zoomRow = doc.createElement('div'); zoomRow.className = 'czoom';
      var minus = doc.createElement('button'); minus.type = 'button'; minus.textContent = '−'; minus.setAttribute('aria-label', '작게');
      var range = doc.createElement('input'); range.type = 'range'; range.min = '0'; range.max = '1000'; range.value = '0'; range.setAttribute('aria-label', '사진 크기');
      var plus = doc.createElement('button'); plus.type = 'button'; plus.textContent = '+'; plus.setAttribute('aria-label', '크게');
      var reset = doc.createElement('button'); reset.type = 'button'; reset.className = 'creset'; reset.textContent = '처음으로';
      zoomRow.appendChild(minus); zoomRow.appendChild(range); zoomRow.appendChild(plus);
      foot.appendChild(hint); foot.appendChild(zoomRow); foot.appendChild(reset);

      wrap.appendChild(bar); wrap.appendChild(stage); wrap.appendChild(foot);
      doc.body.appendChild(wrap);
      var prevOverflow = doc.body.style.overflow;
      doc.body.style.overflow = 'hidden';

      /* 상태 */
      var iw = 0, ih = 0, fw = 0, fh = 0, fx = 0, fy = 0;
      var s = 1, s0 = 1, sMax = 1, ox = 0, oy = 0;

      function layoutFrame() {
        var sw = stage.clientWidth, sh = stage.clientHeight;
        var maxW = Math.min(sw - 48, 360), maxH = sh - 48;
        fw = maxW; fh = fw / A;
        if (fh > maxH) { fh = maxH; fw = fh * A; }
        fw = Math.round(fw); fh = Math.round(fw / A);
        fx = Math.round((sw - fw) / 2); fy = Math.round((sh - fh) / 2);
        frame.style.width = fw + 'px';
        frame.style.left = fx + 'px'; frame.style.top = fy + 'px';
      }
      function constrain() {
        s = clamp(s, s0, sMax);
        ox = clamp(ox, fw - iw * s, 0);
        oy = clamp(oy, fh - ih * s, 0);
      }
      function paint() {
        constrain();
        img.style.width = (iw * s) + 'px';
        img.style.transform = 'translate(' + (fx + ox) + 'px,' + (fy + oy) + 'px)';
        range.value = String(Math.round((s - s0) / (sMax - s0 || 1) * 1000));
      }
      function setRect(r) {                      /* rect → 화면 상태 */
        s = fw / (r[2] * iw);
        ox = -r[0] * iw * s; oy = -r[1] * ih * s;
        paint();
      }
      function getRect() {                       /* 화면 상태 → rect (명함이 쓰는 값) */
        var W = iw * s, H = ih * s;
        var r = [-ox / W, -oy / H, fw / W, fh / H];
        return MP.cropMap({ '1:1': r })['1:1'] || MP.centerCrop(iw, ih, ratio);   /* 범위 정리만 (키 이름은 형식용) */
      }
      function zoomAt(ns, cx, cy) {              /* (cx,cy): 틀 기준 좌표를 중심으로 확대 */
        ns = clamp(ns, s0, sMax);
        ox = cx - (cx - ox) * (ns / s);
        oy = cy - (cy - oy) * (ns / s);
        s = ns; paint();
      }
      function init() {
        layoutFrame();
        s0 = Math.max(fw / iw, fh / ih);
        sMax = Math.max(s0 * 6, s0 * 1.01);
        var start = o.rect && o.rect.length === 4 ? MP.cropMap({ '1:1': o.rect })['1:1'] : null;
        setRect(start || MP.centerCrop(iw, ih, ratio));
        initial = getRect();
      }
      var initial = null;

      /* 끌기·두 손가락 확대 */
      var ptrs = {}, last = null, pinch = null;
      function pts() { return Object.keys(ptrs).map(function (k) { return ptrs[k]; }); }
      stage.addEventListener('pointerdown', function (e) {
        stage.setPointerCapture(e.pointerId);
        ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
        var p = pts();
        if (p.length === 1) last = { x: e.clientX, y: e.clientY };
        if (p.length === 2) pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: s };
      });
      stage.addEventListener('pointermove', function (e) {
        if (!ptrs[e.pointerId]) return;
        ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
        var p = pts();
        if (p.length >= 2 && pinch) {
          var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          var rc = stage.getBoundingClientRect();
          zoomAt(pinch.s * d / pinch.d, (p[0].x + p[1].x) / 2 - rc.left - fx, (p[0].y + p[1].y) / 2 - rc.top - fy);
        } else if (last) {
          ox += e.clientX - last.x; oy += e.clientY - last.y;
          last = { x: e.clientX, y: e.clientY };
          paint();
        }
      });
      function up(e) {
        delete ptrs[e.pointerId];
        var p = pts();
        pinch = null;
        last = p.length === 1 ? { x: p[0].x, y: p[0].y } : null;
      }
      stage.addEventListener('pointerup', up);
      stage.addEventListener('pointercancel', up);
      stage.addEventListener('wheel', function (e) {
        e.preventDefault();
        var rc = stage.getBoundingClientRect();
        zoomAt(s * Math.exp(-e.deltaY * 0.0015), e.clientX - rc.left - fx, e.clientY - rc.top - fy);
      }, { passive: false });
      range.addEventListener('input', function () { zoomAt(s0 + (sMax - s0) * (+range.value / 1000), fw / 2, fh / 2); });
      minus.addEventListener('click', function () { zoomAt(s / 1.15, fw / 2, fh / 2); });
      plus.addEventListener('click', function () { zoomAt(s * 1.15, fw / 2, fh / 2); });
      reset.addEventListener('click', function () { setRect(MP.centerCrop(iw, ih, ratio)); });
      wrap.addEventListener('keydown', function (e) {
        var step = e.shiftKey ? 20 : 4;
        if (e.key === 'Escape') finish(null);
        else if (e.key === 'Enter') finish(getRect());
        else if (e.key === 'ArrowLeft') { ox += step; paint(); }
        else if (e.key === 'ArrowRight') { ox -= step; paint(); }
        else if (e.key === 'ArrowUp') { oy += step; paint(); }
        else if (e.key === 'ArrowDown') { oy -= step; paint(); }
        else return;
        e.preventDefault();
      });

      function onResize() {                     /* 화면 회전 시 같은 영역 유지 */
        if (!iw) return;
        var r = getRect(); layoutFrame();
        s0 = Math.max(fw / iw, fh / ih); sMax = Math.max(s0 * 6, s0 * 1.01);
        setRect(r);
      }
      root.addEventListener('resize', onResize);

      function finish(result) {
        root.removeEventListener('resize', onResize);
        doc.body.style.overflow = prevOverflow;
        wrap.remove();
        resolve(result ? { rect: result, w: iw, h: ih } : null);
      }
      cancel.addEventListener('click', function () { finish(null); });
      done.addEventListener('click', function () { finish(getRect()); });

      img.onload = function () {
        iw = img.naturalWidth; ih = img.naturalHeight;
        if (!iw || !ih) { finish(null); return; }
        init();
        wrap.tabIndex = -1; wrap.focus({ preventScroll: true });
      };
      img.onerror = function () { finish(null); };
      img.src = o.src;

      /* 테스트·편집기용 조작 핸들 */
      wrap.__crop = {
        getRect: getRect, setRect: function (r) { setRect(r); },
        pan: function (dx, dy) { ox += dx; oy += dy; paint(); },
        zoom: function (k) { zoomAt(s * k, fw / 2, fh / 2); },
        frame: frame, ready: function () { return iw > 0; }
      };
    });
  }

  MP.openCropper = openCropper;
})(typeof globalThis !== 'undefined' ? globalThis : this);
