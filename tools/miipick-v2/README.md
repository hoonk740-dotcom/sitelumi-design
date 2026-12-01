# 미픽 v2 · Phase 1-A: 데이터 구조 + 변환기

| 파일 | 내용 |
|---|---|
| `src/schema.js` | v2 데이터 구조 정의 + `MP.normalize()` (모든 저장·표시는 이 함수를 거침) |
| `src/convert-v1.js` | v1(Firebase RTDB) → v2 변환기 |
| `tools/run-convert.js` | 변환 실행: `node tools/run-convert.js input/rtdb-export.json out/` |
| `tests/test.js` | 자동 테스트 22개: `node tests/test.js` |
| `out/card.v2.json` | 현재 miipick 명함을 v2로 변환한 결과 (이미지는 아직 원래 주소) |
| `out/system.v2.json` | 중앙 공지·광고 |
| `out/migration-report.md` | 옮긴 것 / 버린 것 / 확인할 것 / 옮길 이미지 |

`schema.js`, `convert-v1.js` 는 브라우저·GAS·Node 어디서나 그대로 동작합니다 (외부 라이브러리 없음).

---

## v2 명함 데이터 한눈에 보기

```js
{
  v: 2, id: 'k7m2qx', plan: 'free' | 'indie' | 'managed', industry: 'cafe', rev: 12,

  profile: { name, title, org, intro, slogan, showSlogan, photo: {id}, cover: {id}, monogram },
  style:   { layout: 'photo'|'cover'|'bento'|'type'|'portrait', color: '#9970ff',
             mode: 'light'|'dark'|'auto', buttons: 'grid'|'list'|'tile' },

  contact: [ { key: 'mobile'|'tel'|'fax'|'email'|'addr'|'web'|'custom', label, value, show, vcard } ],
  actions: [ { type: 'tel'|'sms'|'kakao'|'link'|'map'|'email'|'save'|'share'|'pay', label, value, show } ],
  topbar:  { text, show },                                   // 상단 한 줄 띠 공지

  blocks: [                                                  // 화면 순서 = 배열 순서 (한 페이지 스크롤)
    { id: 'b1', type: 'notice'|'about'|'menu'|'gallery'|'links'|'custom'|'event'|'faq'|'hours'|'video'|'form'|'info',
      title: '상품', show: true, items: [ … 블록 종류별 항목 … ] }
  ],

  share: { save, qr, copy, homescreen, appName, appShort, appIcon: {id} },
  seo:   { index: false },

  media: { 'i3_menu': { post: 'p1', w, h, fmt: 'webp', thumb: true, lqip } }   // 이미지 색인
}
```

- **이미지**: 데이터에는 `{id}` 만 있고, 실제 사진은 `media[id].post` 가 가리키는 사진 글에 들어 있습니다.
  사진을 바꾸면 그 사진이 있는 글 하나만 수정합니다.
- **정규화 규칙**: 모르는 필드 버림 · 빠진 필드 기본값 · 길이 제한 · 위험 링크(`javascript:` 등) 차단 ·
  빈 항목/빈 칸 제거 · 끊어진 이미지 참조 제거 · 두 번 정규화해도 결과 동일.
- **글자 안전**: 데이터에는 입력한 글자를 그대로 저장하고, 화면에는 항상 "글자"로만 출력합니다
  (HTML로 해석하지 않음 → 따옴표·꺾쇠가 들어가도 깨지지 않음).

---

# Phase 1-B: 공용 렌더러

| 파일 | 내용 |
|---|---|
| `src/render.js` | `MP.render(요소, 명함데이터, 옵션)` → 방문자 화면을 그림. 편집기(Phase 3)도 같은 렌더러 위에서 동작 |
| `src/style.css` | 명함 화면 스타일 (모든 규칙이 `.mp` 안으로 한정 → 블로그 테마와 충돌 없음) |
| `vendor/qrcode.min.js` | QR 생성 (MIT, Kazuhiko Arase) — QR 볼 때만 불러옴 |
| `preview/index.html` | 로컬 미리보기 (`?layout=cover&mode=dark&color=e8590c&nophoto=1`) |
| `tests/browser_test.py` | 실제 브라우저 검증 32개 |
| `out/preview-screens.png` | 화면 캡처 모음 |

**들어간 기능**: 대문 5종(photo·cover·bento·type·portrait) · 라이트/다크/자동 · 색 하나로 전체 팔레트 자동 계산(글자 대비 자동 보정) ·
연락 버튼(격자/목록/타일) · 연락처(누르면 전화·메일·지도 선택·복사) · 바로가기 칩(현재 위치 표시) ·
칸 11종(공지·소개·상품·갤러리·링크·카드·이벤트·FAQ·영업시간·영상·정보) · 더보기 접기/펼치기 · 본문 속 주소 자동 링크 ·
사진 크게 보기(좌우 넘기기·스와이프) · 공유 시트(카톡·문자 공유/주소 복사/연락처 저장/QR/홈 화면 추가) ·
연락처 저장(vCard: 숨긴 정보 제외·특수문자 처리·인앱 브라우저 대응) · 영업중 표시 · 하단 고정 바(스크롤 시 등장)

**사진 불러오기**: `media[id].post`(Blogspot 사진 글) 가 있으면 글을 한 번만 읽어 여러 사진에 나눠 쓰고, 이전 전이면 원래 주소를 사용.
화면 근처에 올 때만 불러오고, 깨진 사진은 조용히 빈 자리로 둠.

**검증**
```
node tests/test.js                 # 데이터·변환 22개
python3 -m http.server 8765 &      # 프로젝트 폴더에서
python3 tests/browser_test.py      # 브라우저 32개 (악성 입력·빈 데이터·레이아웃 10종 포함)
```

---

# Phase 1-C: 모던·심플 디자인 + 스타일 옵션 + 사진 맞추기 가이드

**기본값이 카드멜로처럼 가벼워짐**: 흰 바탕 · 얇은 선 카드 · 넉넉한 여백 · 가운데 정렬 클래식 대문 · 모서리 둥근 정사각 사진

| 옵션 (`style.*`) | 선택지 |
|---|---|
| `layout` 대문 | classic(기본) · cover · photo · portrait · bento · paper(종이 명함) · type |
| `photoShape` 사진 모양 | rounded 둥근 정사각(기본) · circle 원 · square 사각 |
| `buttons` 버튼 배치 | grid 격자 · list 목록 · tile 타일 |
| `buttonShape` 버튼 모양 | rounded · pill 알약 · square 각진 |
| `surface` 카드 표면 | line 얇은 선(기본) · shadow 그림자 · fill 채움 |
| `bg` 바탕 | white(기본) · gray · tint 연한 테마색 |
| `mode` | light · dark · auto |

**사진 맞추기 가이드** (`src/cropper.js`, `MP.openCropper`)
- 틀 = 명함 사진 틀과 **같은 CSS 클래스·비율·모서리**(`MP.FRAMES` 하나에서 결정)
- 결과 영역 `[x,y,w,h]` 을 명함은 `MP.cropStyle()` 로 그대로 배치 → 가이드에서 본 그대로 표시
- 끌기 · 두 손가락 확대 · 막대/± 버튼 · 방향키 · "처음으로" · 화면 회전 시 영역 유지
- 사진이 틀 밖으로 빠져 빈 공간이 생기지 않게 제한
- 사진 가득형은 "이름이 들어가는 자리", 커버형은 "프로필 사진이 겹치는 자리"를 가이드에 미리 표시

**검증 추가**
```
python3 tests/crop_test.py    # 가이드 화면 ↔ 명함 사진 픽셀 비교 (5가지 틀 + 대조군)  8/8
python3 tests/shape_test.py   # 모서리 모양 가이드 = 명함, 세로 틀 찌그러짐 없음       10/10
```
