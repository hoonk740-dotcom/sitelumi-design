# 디씨젼랩 상품 신청서 (화면 원본)

- decisionlabx.com/p/order.html 이 이 파일을 jsDelivr 로 받아 그 자리에서 그립니다.
- GAS(디씨젼 관리자 모드)는 값만 줍니다: `?a=boot&...` (BOOT·order·pre·from·blog), 저장은 doPost `{a:'run', fn, args}` (intakeStart·intakePhotos·intakeSubmit·askSubmit 만).
- `<?!= ... ?>` 자리는 order 페이지가 boot 값으로 바꿉니다. `google.script.run` 은 order 페이지가 넣는 대역이 GAS 로 보냅니다.
- GAS 프로젝트 안의 IntakeForm.html·AskForm.html 은 예전 GAS 주소용 사본입니다. 고칠 때는 여기를 고치고 order 페이지의 커밋 번호를 올립니다.
