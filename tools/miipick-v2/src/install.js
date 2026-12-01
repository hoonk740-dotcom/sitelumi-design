/**
 * 미픽 v2 · 판매자 전용 명함 설치 마법사
 * ------------------------------------------------------------
 * 판매자 블로그(miipick-lab 등)에서만 열림: 코어에 MP.INSTALL 이 있고 주소가 판매자 블로그일 때.
 * 고객 블로그 코어에는 MP.INSTALL 이 없으므로 이 화면도, 설치 탭도 나타나지 않음.
 * 고객 정보는 이 기기(localStorage)에만 저장. 키·비밀번호·전화번호는 받지 않음.
 */
(function (root) {
  'use strict';
  var MP = root.MP;
  if (!MP) return;
  var doc = root.document, KEY = 'mp:install:jobs', SKILL = 'miipick-setup';

  function h(tag, a, kids) {
    var el = doc.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return el;
  }
  var ICON = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  function icon(n) {
    var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'mpi-ic');
    s.innerHTML = ICON[n] || ''; return s;
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch (e) { return []; } }
  function save(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }
  function rid() { return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function blogHost(u) { return String(u || '').trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }

  /* ───────── 단계 정의 ───────── */
  function base(j) {
    return '미픽 세팅 ' + (j.account || '(고객 구글 계정)');
  }
  var STEPS = [
    {
      id: 'info', title: '고객 정보', short: '정보',
      lead: '이 고객의 명함을 어디에, 어떤 이름으로 만들지 정합니다. 여기 적은 내용이 다음 단계의 Claude 요청에 그대로 들어갑니다.',
      form: true
    },
    {
      id: 'start', title: 'Claude에 세팅 맡기기', short: '시작',
      lead: 'Claude 대화창에 아래 요청을 보내면 미픽 세팅 스킬이 시작됩니다. Claude가 기존 명함 내용을 가져오고 설치 파일을 만듭니다.',
      me: ['아래 [Claude에서 열기]를 누르거나, 복사해서 Claude 대화창에 붙여넣기', 'Claude가 묻는 항목에 답하기'],
      claude: ['기존 v1 명함 데이터 가져오기', '고객용 GAS 파일·테마 만들기', '미리보기로 내용 확인'],
      prompt: function (j) {
        if (j.intake) return j.intake;   /* 디씨젼랩 접수 블록을 그대로 (명함 내용·사진 주소·할 일 포함) */
        return base(j) + '\n' + [
          '- 명함 이름: ' + (j.name || ''),
          '- 홈 화면 이름: ' + (j.short || j.name || ''),
          '- 고객 블로그: ' + (j.blog ? 'https://' + blogHost(j.blog) : '(새 블로그 만들기)'),
          '- 기존 명함: ' + (j.kind === 'v1' ? 'v1 미픽(Firebase) 사용 중 · 프로젝트 ' + (j.fb || '확인 필요') : '없음 (새로 만들기)'),
          '- [전화] 버튼: ' + (j.tel === 'office' ? '대표번호' : '휴대폰 번호'),
          j.memo ? '- 메모: ' + j.memo : ''
        ].filter(Boolean).join('\n') + '\n\n' + SKILL + ' 스킬로 1단계(접수·설치 파일 만들기)부터 진행해 줘. 고객 로그인이 필요한 단계가 되면 멈추고 알려 줘.';
      },
      checks: ['Claude가 설치 파일을 만들었다고 알림', '미리보기에서 이름·연락처·사진 확인']
    },
    {
      id: 'login', title: '고객 계정 로그인', short: '로그인',
      lead: 'GAS·Firebase·블로그를 모두 고객 계정으로 만들어야 합니다. 고객이 Claude 데스크톱 앱의 내장 브라우저에 직접 로그인합니다. 비밀번호는 판매자도 Claude도 입력하지 않습니다.',
      me: ['고객과 통화하거나 함께 앉아 Claude 데스크톱 앱을 열기', '앱 오른쪽 브라우저(지구본 버튼)에서 고객이 구글 로그인', '로그인되면 Claude에 알리기'],
      claude: ['로그인된 계정이 고객 계정인지 확인', '다음 단계 준비'],
      prompt: function (j) { return base(j) + '\n고객이 내장 브라우저에 ' + (j.account || '고객 계정') + '으로 로그인했어. 로그인 계정을 확인하고 다음 단계로 넘어가 줘.'; },
      links: function (j) { return [['구글 로그인 화면', 'https://accounts.google.com/']]; },
      checks: ['내장 브라우저에 고객 계정으로 로그인됨', 'Claude가 계정을 확인함']
    },
    {
      id: 'cloud', title: 'Firebase·Cloud 설정', short: 'Firebase',
      lead: '고객 로그인과 비밀번호 6자리 로그인, 블로그 읽기·쓰기가 되도록 고객 Firebase 프로젝트를 설정합니다.',
      me: ['권한 승인 창이 뜨면 고객이 직접 [허용] 누르기'],
      claude: ['이메일/비밀번호 로그인 켜기', 'Blogger API·Identity Toolkit API 켜기', 'OAuth 동의 화면 만들기', '웹 키 허용 주소에 고객 블로그 넣기', '프로젝트 번호 확인'],
      prompt: function (j) { return base(j) + '\nFirebase·Google Cloud 설정 단계를 진행해 줘. 승인 창이 뜨면 멈추고 고객이 누를 곳을 알려 줘.'; },
      links: function (j) {
        var p = j.fb ? encodeURIComponent(j.fb) : '';
        return [['Firebase 콘솔', p ? 'https://console.firebase.google.com/project/' + p + '/authentication/providers' : 'https://console.firebase.google.com/'],
          ['Google Cloud API', p ? 'https://console.cloud.google.com/apis/library?project=' + p : 'https://console.cloud.google.com/apis/library']];
      },
      checks: ['이메일/비밀번호 로그인 사용 중', 'API 2개 사용 중', '웹 키에 고객 블로그 주소 허용']
    },
    {
      id: 'gas', title: 'GAS 만들기·배포', short: 'GAS',
      lead: '명함 저장과 연락처 파일을 맡을 Apps Script를 고객 계정에 만들고, Firebase 프로젝트와 연결해 웹 앱으로 배포합니다.',
      me: ['스크립트 권한 승인 창에서 고객이 [허용] 누르기'],
      claude: ['고객 계정에 GAS 프로젝트 만들기·파일 올리기', 'Firebase GCP 프로젝트 연결', '웹 앱 배포 후 주소를 설정에 넣기'],
      prompt: function (j) { return base(j) + '\nGAS 만들기·업로드·GCP 연결·웹 앱 배포 단계를 진행해 줘.'; },
      links: function () { return [['Apps Script', 'https://script.google.com/home']]; },
      checks: ['GAS 프로젝트 소유자가 고객 계정', '웹 앱 주소가 설정에 들어감']
    },
    {
      id: 'move', title: '코드 배포·데이터 이전', short: '이전',
      lead: '명함 화면 코드를 고객 블로그에 배포하고, 기존 명함의 글과 사진을 옮깁니다. 사진이 많으면 1~2분 걸립니다.',
      me: ['기다리기'],
      claude: ['STEP1 연결 확인', 'STEP2 코드 배포', 'STEP3 데이터·사진 이전', 'STEP5 설정값 만들기'],
      prompt: function (j) { return base(j) + '\nSTEP1 확인 → STEP2 코드 배포 → STEP3 데이터·사진 이전 → STEP5 설정값 순서로 실행하고, 실패한 항목이 있으면 원인과 함께 알려 줘.'; },
      checks: ['STEP1·2·3 모두 통과', '받지 못한 사진 없음 (있으면 목록 받기)']
    },
    {
      id: 'theme', title: '테마 교체', short: '테마',
      lead: '고객 블로그의 지금 테마를 백업한 뒤, 페이지 번호가 들어간 새 테마로 바꿉니다. 백업이 있어야 언제든 되돌릴 수 있습니다.',
      me: ['Claude가 백업 파일을 보냈는지 확인'],
      claude: ['기존 테마 백업', '새 테마 적용', 'STEP4 전체 점검'],
      prompt: function (j) { return base(j) + '\n고객 블로그 테마를 먼저 백업해서 나에게 보내 주고, 새 테마로 교체한 뒤 STEP4 점검 결과를 알려 줘.'; },
      links: function (j) { return j.blog ? [['고객 블로그', 'https://' + blogHost(j.blog) + '/']] : []; },
      checks: ['기존 테마 백업 파일 받음', 'STEP4 모두 통과']
    },
    {
      id: 'handoff', title: '확인·고객 전달', short: '전달',
      lead: '휴대폰으로 명함을 열어 확인하고, 고객이 직접 편집할 수 있게 초대 코드를 만들어 전달합니다.',
      me: ['휴대폰에서 명함·사진·연락처 저장 확인', '초대 코드를 고객에게 전달 (아래 안내문 복사)'],
      claude: ['STEP6 초대 코드 만들기 (7일 유효)', '모바일 화면 점검'],
      prompt: function (j) { return base(j) + '\nSTEP6 초대 코드를 만들고, 모바일 화면(375px)에서 탭 메뉴·사진·하단 바를 점검해 줘.'; },
      message: function (j) {
        var url = j.blog ? 'https://' + blogHost(j.blog) + '/' : '(명함 주소)';
        return (j.name ? j.name + ' 님, ' : '') + '새 모바일 명함 준비가 끝났습니다.\n\n명함 주소: ' + url +
          '\n\n직접 고치는 방법\n1. 명함 맨 아래 [내 명함 고치기]를 누릅니다.\n2. [처음이에요]를 누르고 초대 코드 6자리를 넣습니다.\n3. 휴대폰 번호와 비밀번호 6자리를 정하면 다음부터 그 번호로 들어갑니다.\n\n초대 코드: (받은 코드)\n초대 코드는 7일 동안 쓸 수 있습니다.';
      },
      checks: ['휴대폰에서 명함 정상 표시', '연락처 저장 동작', '초대 코드 전달']
    }
  ];

  /* ───────── 디씨젼랩 접수 블록 읽기 (관리자 모드 「세팅 요청 복사」) ───────── */
  function parseIntake(text) {
    var t = String(text || '').replace(/\r/g, '').trim();
    if (!/^미픽 세팅/m.test(t)) return null;
    var o = {}, get = function (label) {
      var m = t.match(new RegExp('^' + label.replace(/[\[\]]/g, '\\$&') + ':\\s*(.+)$', 'm'));
      return m ? m[1].trim() : '';
    };
    var no = t.match(/^\[미픽 접수\]\s*(\S+)/m);
    o.no = no ? no[1] : '';
    o.product = /풀케어/.test(get('상품')) ? 'care' : (/셀프/.test(get('상품')) ? 'self' : '');
    o.name = get('명함 이름'); o.short = get('홈 화면 이름'); o.account = get('고객 구글 계정');
    o.kind = /v1/.test(get('기존 명함')) ? 'v1' : 'new';
    o.blog = blogHost(get('고객 블로그'));
    o.tel = /대표/.test(get('[전화] 버튼')) ? 'office' : 'mobile';
    o.intake = t;
    return o.account ? o : null;
  }

  /* ───────── 화면 ───────── */
  var S = null;
  function close() {
    if (!S) return;
    doc.removeEventListener('keydown', S.onKey);
    S.el.classList.add('out');
    var el = S.el; S = null;
    setTimeout(function () { el.remove(); doc.documentElement.classList.remove('mpi-lock'); }, 220);
    if (root.location.hash === '#install') { try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) {} }
  }
  function toast(msg) {
    var t = h('div', { class: 'mpi-toast', role: 'status', text: msg });
    S && S.el.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 1800);
  }
  function copy(text, label) {
    function ok() { toast(label || '복사했어요'); }
    if (root.navigator.clipboard && root.isSecureContext) return root.navigator.clipboard.writeText(text).then(ok, fallback);
    fallback();
    function fallback() {
      var ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = text; doc.body.appendChild(ta);
      ta.select(); try { doc.execCommand('copy'); ok(); } catch (e) { root.prompt('복사해서 쓰세요', text); } ta.remove();
    }
  }
  function claudeUrl(text) { return 'https://claude.ai/new?q=' + encodeURIComponent(text); }

  function job() { return S.jobs.filter(function (x) { return x.id === S.cur; })[0]; }
  function persist() { save(S.jobs); }
  function doneCount(j) { return STEPS.filter(function (st) { return j.done && j.done[st.id]; }).length; }

  function render() {
    var j = job(), body = S.body;
    body.textContent = '';
    S.jobsEl.textContent = '';
    S.jobs.forEach(function (x) {
      var n = doneCount(x);
      S.jobsEl.appendChild(h('button', { type: 'button', class: 'mpi-job' + (x.id === S.cur ? ' on' : ''), 'aria-pressed': String(x.id === S.cur),
        onclick: function () { S.cur = x.id; S.step = firstOpen(x); render(); } },
        [h('b', { text: x.name || '이름 없는 고객' }), h('small', { text: (x.product === 'self' ? '셀프 ' : x.product === 'care' ? '풀케어 ' : '') + (n === STEPS.length ? '완료' : n + ' / ' + STEPS.length) })]));
    });
    S.jobsEl.appendChild(h('button', { type: 'button', class: 'mpi-job add', onclick: addJob }, [icon('plus'), h('b', { text: '새 고객' })]));
    if (!j) { body.appendChild(empty()); S.rail.textContent = ''; return; }

    /* 진행 막대: 단계가 순서대로 이어지므로 번호를 붙임 */
    S.rail.textContent = '';
    STEPS.forEach(function (st, i) {
      var d = j.done && j.done[st.id];
      S.rail.appendChild(h('button', { type: 'button', class: 'mpi-seg' + (d ? ' done' : '') + (i === S.step ? ' on' : ''),
        'aria-current': i === S.step ? 'step' : null, 'aria-label': (i + 1) + '단계 ' + st.title + (d ? ' (완료)' : ''),
        onclick: function () { S.step = i; render(); } },
        [h('span', { class: 'n' }, [d ? icon('check') : (i + 1) + '']), h('span', { class: 't', text: st.short })]));
    });

    var st = STEPS[S.step];
    var panel = h('section', { class: 'mpi-panel', 'aria-labelledby': 'mpi-h' });
    panel.appendChild(h('p', { class: 'mpi-count', text: (S.step + 1) + ' / ' + STEPS.length + '단계' }));
    panel.appendChild(h('h2', { id: 'mpi-h', text: st.title }));
    panel.appendChild(h('p', { class: 'mpi-lead', text: st.lead }));
    if (st.form) panel.appendChild(form(j));
    if (st.me || st.claude) panel.appendChild(h('div', { class: 'mpi-who' }, [
      st.me ? h('div', { class: 'mpi-col me' }, [h('h3', { text: '내가 할 일' }), h('ul', null, st.me.map(function (t) { return h('li', { text: t }); }))]) : null,
      st.claude ? h('div', { class: 'mpi-col cl' }, [h('h3', { text: 'Claude가 하는 일' }), h('ul', null, st.claude.map(function (t) { return h('li', { text: t }); }))]) : null
    ]));
    if (st.prompt) {
      var text = st.prompt(j), missing = !j.account;
      var pre = h('pre', { class: 'mpi-prompt', tabindex: '0', text: text });
      panel.appendChild(h('div', { class: 'mpi-send' }, [
        h('h3', { text: 'Claude에 보낼 요청' }),
        pre,
        missing ? h('p', { class: 'mpi-warn', text: '1단계에서 고객 구글 계정을 먼저 적어 주세요.' }) : null,
        h('div', { class: 'mpi-btns' }, [
          h('a', { class: 'mpi-btn pri', href: claudeUrl(text), target: '_blank', rel: 'noopener', 'aria-disabled': missing ? 'true' : null }, [icon('open'), h('span', { text: 'Claude에서 열기' })]),
          h('button', { type: 'button', class: 'mpi-btn', onclick: function () { copy(text, '요청을 복사했어요'); } }, [icon('copy'), h('span', { text: '요청 복사' })])
        ])
      ]));
    }
    if (st.message) {
      var msg = st.message(j);
      panel.appendChild(h('div', { class: 'mpi-send soft' }, [
        h('h3', { text: '고객에게 보낼 안내문' }),
        h('pre', { class: 'mpi-prompt light', tabindex: '0', text: msg }),
        h('div', { class: 'mpi-btns' }, [h('button', { type: 'button', class: 'mpi-btn', onclick: function () { copy(msg, '안내문을 복사했어요'); } }, [icon('copy'), h('span', { text: '안내문 복사' })])])
      ]));
    }
    var links = st.links ? st.links(j) : [];
    if (links.length) panel.appendChild(h('div', { class: 'mpi-links' }, links.map(function (l) {
      return h('a', { href: l[1], target: '_blank', rel: 'noopener', class: 'mpi-link' }, [icon('link'), h('span', { text: l[0] })]);
    })));
    if (st.checks) {
      j.checks = j.checks || {};
      panel.appendChild(h('div', { class: 'mpi-checks' }, [h('h3', { text: '끝났는지 확인' })].concat(st.checks.map(function (c, k) {
        var id = st.id + '.' + k, cb = h('input', { type: 'checkbox' });
        cb.checked = !!j.checks[id];
        cb.addEventListener('change', function () { j.checks[id] = cb.checked; persist(); });
        return h('label', { class: 'mpi-check' }, [cb, h('span', { text: c })]);
      }))));
    }
    var isDone = j.done && j.done[st.id];
    panel.appendChild(h('div', { class: 'mpi-nav' }, [
      S.step > 0 ? h('button', { type: 'button', class: 'mpi-btn ghost', onclick: function () { S.step--; render(); } }, [icon('left'), h('span', { text: '이전' })]) : h('span'),
      h('button', { type: 'button', class: 'mpi-btn pri', onclick: function () {
        if (st.form && !j.account) { toast('고객 구글 계정을 적어 주세요'); return; }
        j.done = j.done || {}; j.done[st.id] = true; j.at = new Date().toISOString(); persist();
        if (S.step < STEPS.length - 1) S.step++;
        render(); S.body.scrollTop = 0;
        if (doneCount(j) === STEPS.length) toast('설치를 모두 마쳤어요');
      } }, [h('span', { text: isDone ? (S.step < STEPS.length - 1 ? '다음 단계' : '완료됨') : (S.step < STEPS.length - 1 ? '완료하고 다음' : '설치 완료') }), icon('right')])
    ]));
    if (S.step === 0) panel.appendChild(h('button', { type: 'button', class: 'mpi-del', onclick: function () {
      if (!root.confirm('이 고객의 설치 기록을 이 기기에서 지울까요?')) return;
      S.jobs = S.jobs.filter(function (x) { return x.id !== j.id; }); S.cur = S.jobs[0] && S.jobs[0].id; S.step = 0; persist(); render();
    } }, [icon('trash'), h('span', { text: '이 고객 기록 지우기' })]));
    body.appendChild(panel);
  }

  function firstOpen(j) { for (var i = 0; i < STEPS.length; i++) if (!(j.done && j.done[STEPS[i].id])) return i; return STEPS.length - 1; }

  function empty() {
    return h('section', { class: 'mpi-panel mpi-empty' }, [
      h('h2', { text: '설치할 고객을 추가하세요' }),
      h('p', { class: 'mpi-lead', text: '고객 한 명마다 진행 상황이 따로 저장됩니다. 고객 구글 계정과 블로그 주소만 있으면 나머지는 단계마다 Claude에 맡기면 됩니다.' }),
      h('button', { type: 'button', class: 'mpi-btn pri', onclick: addJob }, [icon('plus'), h('span', { text: '새 고객 추가' })])
    ]);
  }
  function addJob() {
    var j = { id: rid(), name: '', short: '', account: '', blog: '', kind: 'v1', fb: '', tel: 'mobile', memo: '', done: {}, checks: {} };
    S.jobs.unshift(j); S.cur = j.id; S.step = 0; persist(); render();
    var f = S.body.querySelector('input'); if (f) f.focus();
  }

  function form(j) {
    function fld(label, key, o) {
      o = o || {};
      var inp = o.multi ? h('textarea', { rows: '2', class: 'grow' }) : h('input', { type: o.type || 'text', autocomplete: 'off', spellcheck: 'false' });
      inp.value = j[key] || '';
      if (o.ph) inp.placeholder = o.ph;
      if (o.mode) inp.setAttribute('inputmode', o.mode);
      inp.addEventListener('input', function () { j[key] = inp.value.trim(); persist(); if (o.re) refreshJobs(); });
      return h('label', { class: 'mpi-f' }, [h('span', { class: 'l', text: label }), inp, o.help ? h('small', { text: o.help }) : null]);
    }
    function pick(label, key, opts) {
      var wrap = h('div', { class: 'mpi-pick', role: 'radiogroup', 'aria-label': label });
      opts.forEach(function (op) {
        var b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(j[key] === op[0]), class: j[key] === op[0] ? 'on' : '' }, [h('b', { text: op[1] }), op[2] ? h('small', { text: op[2] }) : null]);
        b.addEventListener('click', function () { j[key] = op[0]; persist(); render(); });
        wrap.appendChild(b);
      });
      return h('div', { class: 'mpi-f' }, [h('span', { class: 'l', text: label }), wrap]);
    }
    var paste = h('textarea', { rows: '3', class: 'grow', placeholder: '관리자 모드 접수 글의 [세팅 요청 복사] 내용을 붙여 넣으세요' });
    var pasteBtn = h('button', { type: 'button', class: 'mpi-btn pri', onclick: function () {
      var o = parseIntake(paste.value);
      if (!o) { toast('접수 블록을 찾지 못했어요. 「미픽 세팅」으로 시작하는 내용 전체를 붙여 넣어 주세요'); return; }
      ['no', 'product', 'name', 'short', 'account', 'kind', 'blog', 'tel', 'intake'].forEach(function (k) { if (o[k]) j[k] = o[k]; });
      persist(); render(); toast('접수 내용을 채웠어요');
    } }, [icon('check'), h('span', { text: '접수 내용 채우기' })]);
    var intakeBox = h('div', { class: 'mpi-send soft mpi-intake' }, [
      h('h3', { text: j.intake ? '디씨젼랩 접수 ' + (j.no || '') + ' 연결됨' : '디씨젼랩 접수 붙여넣기' }),
      h('p', { class: 'mpi-note', text: j.intake ? (j.product === 'self' ? '셀프 스타터 접수입니다. 2단계에서 받은 설치 파일과 설명서를 고객에게 보내면 끝납니다. 3단계부터는 고객이 직접 합니다.' : '풀케어 대행 접수입니다. 2단계 요청에 명함 내용·사진 주소가 모두 들어갑니다.') : '미픽 셀프 스타터·풀케어 대행 접수를 붙여 넣으면 아래 칸이 자동으로 채워지고, Claude 요청에 접수 내용 전체가 들어갑니다.' }),
      paste, h('div', { class: 'mpi-btns' }, [pasteBtn].concat(j.intake ? [h('button', { type: 'button', class: 'mpi-btn', onclick: function () { delete j.intake; delete j.no; delete j.product; persist(); render(); } }, [icon('close'), h('span', { text: '연결 해제' })])] : []))
    ]);
    var kids = [
      intakeBox,
      fld('명함 이름', 'name', { ph: '예: 이정화 심리상담연구소', re: true }),
      fld('홈 화면 이름 (12자 이하)', 'short', { ph: '비우면 명함 이름 사용' }),
      fld('고객 구글 계정', 'account', { type: 'email', mode: 'email', ph: 'customer@gmail.com', help: 'GAS·Firebase·블로그를 모두 이 계정으로 만듭니다.' }),
      fld('고객 블로그 주소', 'blog', { mode: 'url', ph: 'example.blogspot.com', help: '아직 없으면 비워 두세요. Claude가 만드는 과정을 안내합니다.' }),
      pick('기존 명함', 'kind', [['v1', '미픽 v1 사용 중', '내용·사진 옮김'], ['new', '새로 만들기', '빈 명함에서 시작']])
    ];
    if (j.kind === 'v1') kids.push(fld('v1 Firebase 프로젝트 ID (아는 경우)', 'fb', { ph: '예: my-card-xxxxx', help: '모르면 비워 두세요. Claude가 기존 테마에서 찾습니다.' }));
    kids.push(pick('[전화] 버튼 번호', 'tel', [['mobile', '휴대폰'], ['office', '대표번호']]));
    kids.push(fld('메모 (선택)', 'memo', { multi: true, ph: '고객 요청 사항 등. 전화번호는 적지 마세요.' }));
    var f = h('div', { class: 'mpi-form' }, kids);
    setTimeout(function () { f.querySelectorAll('textarea.grow').forEach(grow); }, 0);
    return f;
  }
  function grow(ta) {
    if (root.CSS && CSS.supports && CSS.supports('field-sizing', 'content')) return;
    function fit() { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }
    ta.addEventListener('input', fit); fit();
  }
  function refreshJobs() {
    var j = job(), b = S.jobsEl.querySelector('.mpi-job.on b');
    if (b && j) b.textContent = j.name || '이름 없는 고객';
  }

  function open() {
    if (S) return;
    doc.documentElement.classList.add('mpi-lock');
    var jobs = load();
    S = { jobs: jobs, cur: jobs[0] && jobs[0].id, step: 0 };
    if (jobs[0]) S.step = firstOpen(jobs[0]);
    S.jobsEl = h('div', { class: 'mpi-jobs', role: 'group', 'aria-label': '설치 중인 고객' });
    S.rail = h('nav', { class: 'mpi-rail', 'aria-label': '설치 단계' });
    S.body = h('div', { class: 'mpi-body' });
    var head = h('header', { class: 'mpi-head' }, [
      h('div', { class: 'mpi-title' }, [h('h1', { text: '명함 설치' }), h('p', { text: '판매자 전용 화면입니다. 고객 계정에 미픽 명함을 세팅합니다.' })]),
      h('button', { type: 'button', class: 'mpi-x', 'aria-label': '닫기', onclick: close }, [icon('close')])
    ]);
    S.el = h('div', { class: 'mpi', role: 'dialog', 'aria-modal': 'true', 'aria-label': '명함 설치' }, [
      h('div', { class: 'mpi-in' }, [head, S.jobsEl, S.rail, S.body])
    ]);
    S.onKey = function (e) { if (e.key === 'Escape') close(); };
    doc.addEventListener('keydown', S.onKey);
    doc.body.appendChild(S.el);
    render();
    var x = S.el.querySelector('.mpi-x'); if (x) x.focus({ preventScroll: true });
  }

  MP.Installer = { open: open, close: close, isOpen: function () { return !!S; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
