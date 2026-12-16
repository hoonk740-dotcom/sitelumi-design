const base=(o)=>Object.assign({v:2,plan:'managed',contact:[{key:'mobile',value:'010-0000-0000'},{key:'addr',value:o.addr}],share:{},blocks:[]},o);
const A=(k,l)=>({type:k,label:l,value:k==='map'||k==='link'?'https://example.com':'01000000000'});
module.exports={
 interior:base({profile:{name:'바른손 인테리어',title:'대표 김견본',intro:'아파트 부분 공사부터 상가까지 직접 시공합니다.',monogram:'바른'},style:{layout:'paper',color:'#1f4d3f',surface:'fill'},addr:'인천 연수구 견본로 12',
  actions:[A('tel','전화'),A('sms','문자'),A('map','길찾기'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'menu',title:'시공 단가',items:[{name:'욕실 전체',price:'280만 원부터',text:'철거, 방수, 타일, 도기 포함. 공사 4일'},{name:'도배·장판',price:'평당 6만 원부터',text:'실크 벽지 기준'}]}]}),
 cafe:base({profile:{name:'오후네시 커피',title:'매일 11:00 - 21:00',intro:'주문이 들어오면 원두를 갈아 내립니다.',monogram:'네시'},style:{layout:'cover',color:'#5a3a2a',surface:'fill'},addr:'인천 남동구 견본길 4',
  actions:[A('tel','전화'),A('map','길찾기'),A('link','인스타그램'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'menu',title:'메뉴',items:[{name:'핸드드립',price:'5,500원',text:'에티오피아, 콜롬비아 중 선택'},{name:'아메리카노',price:'4,000원'},{name:'바닐라 라테',price:'5,000원'}]}]}),
 realtor:base({profile:{name:'이견본',title:'공인중개사',org:'송도 하늘부동산',intro:'송도동 아파트와 상가를 12년째 중개합니다.'},style:{layout:'type',color:'#1b3f8b',surface:'fill'},addr:'인천 연수구 송도동 견본빌딩 1층',
  actions:[A('tel','전화'),A('sms','문자'),A('map','길찾기'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'info',title:'추천 매물',items:[{label:'전세',value:'84㎡ 4억 2천'},{label:'월세',value:'59㎡ 3천/120'},{label:'상가',value:'1층 33㎡ 2천/150'}]}]}),
 hair:base({profile:{name:'머리하는 집',title:'원장 박견본',intro:'예약한 손님 한 분만 봅니다.',monogram:'머리'},style:{layout:'classic',color:'#111318',surface:'fill'},addr:'인천 연수구 견본동 2층',
  actions:[A('tel','예약 전화'),A('link','네이버 예약'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'menu',title:'시술 가격',items:[{name:'여성 커트',price:'25,000원'},{name:'뿌리 염색',price:'50,000원'}]}]}),
 insure:base({profile:{name:'정견본',title:'보험설계사',org:'한결 파이낸셜',intro:'가입보다 보장 점검을 먼저 해 드립니다.',monogram:'정'},style:{layout:'bento',color:'#b3261e',surface:'fill'},addr:'인천 부평구 견본대로 88',
  actions:[A('tel','전화'),A('sms','문자'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'faq',title:'자주 묻는 질문',items:[{q:'상담 비용이 있나요?',a:'없습니다.'},{q:'기존 보험도 봐 주시나요?',a:'네'},{q:'방문 상담이 되나요?',a:'네'}]}]}),
 academy:base({profile:{name:'견본수학학원',title:'초5 - 고2',intro:'한 반 여섯 명, 오답은 그날 다시 풉니다.',monogram:'수학'},style:{layout:'cover',color:'#0b6b8a',surface:'fill'},addr:'인천 연수구 견본프라자 5층',
  actions:[A('tel','상담 전화'),A('map','길찾기'),{type:'save',label:'연락처 저장'}],
  blocks:[{type:'hours',title:'수업 시간',items:[{days:[1,3,5],open:'16:00',close:'22:00'},{days:[2,4],open:'17:00',close:'22:00'}]}]}),
};
