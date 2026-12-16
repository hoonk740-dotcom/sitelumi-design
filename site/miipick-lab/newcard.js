const I=(id,alt,ratio)=>({id,alt,ratio:ratio||'1:1'});
module.exports=function(old){
 const c=JSON.parse(JSON.stringify(old)), by=t=>old.blocks.find(b=>b.type===t);
 c.profile={...old.profile,name:'미픽',vname:'최 훈구',title:'',org:'디씨젼랩 최훈구',slogan:'모바일 명함 미니홈피',showSlogan:true,intro:'연락처 저장, 가게 소개, 가격표를 링크 하나로 보냅니다. 종이 명함에는 QR로 넣습니다.',photo:{id:'i1_profile',ratio:'1:1',alt:'미픽 로고'},cover:I('n1_cover','종이 명함의 QR과 휴대폰에 열린 미픽 명함','16:9')};
 c.style={...old.style,layout:'cover',color:'#ff5330',surface:'fill',bg:'white',mode:'light',buttons:'grid',photoShape:'rounded',buttonShape:'rounded'};
 c.contact=old.contact.filter(x=>x.key!=='custom').map(x=>x.key==='addr'?{...x,value:'인천광역시 남동구 논고개로403 4층'}:x.key==='web'?{...x,value:'https://www.decisionlabx.com'}:x);
 c.actions=old.actions.map(a=>a.type==='kakao'?{...a,label:'카톡 상담'}:a);
 const g=(k,t,x)=>({img:I('n_'+k,t+' 견본 명함'),title:t,text:x+'\n상호와 연락처는 견본입니다.'});
 c.blocks=[
 {id:'b2',type:'about',title:'미픽은 이런 명함입니다',items:[{text:'받는 사람은 앱을 깔지 않습니다. 링크나 QR을 열면 명함이 바로 보이고, 버튼 하나로 연락처가 주소록에 저장됩니다.\n\n주소나 가격이 바뀌면 휴대폰에서 고치세요. 이미 나눠 준 종이 명함의 QR에도 바뀐 내용이 그대로 나옵니다.'}]},
 {id:'b4',type:'gallery',title:'업종별 견본',ratio:'1:1',items:[g('interior','인테리어','시공 단가를 명함에서 바로 보여 줍니다.'),g('cafe','카페','메뉴와 가격, 길찾기를 앞에 둡니다.'),g('realtor','공인중개사','추천 매물을 명함에 함께 올립니다.'),g('hair','미용실','예약 전화와 시술 가격을 먼저 보여 줍니다.'),g('insure','보험설계사','자주 받는 질문의 답을 미리 적어 둡니다.'),g('academy','학원','수업 시간과 상담 전화를 한 화면에 둡니다.')]},
 {id:'b3',type:'menu',title:'상품과 가격',ratio:'1:1',items:[
  {name:'미픽 셀프 스타터',price:'100,000원',text:'내용과 사진을 넣은 설치 파일과 설명서를 받아 내 구글 계정에 직접 설치합니다.',img:I('n3_self','휴대폰에 열린 카페 견본 명함')},
  {name:'미픽 풀케어 대행',price:'150,000원',text:'구글 로그인만 해 주시면 끝까지 세팅합니다. 쓰시던 미픽 명함 이전도 포함합니다.',img:I('n4_full','휴대폰 명함과 종이 명함')}]},
 {id:'b9',type:'faq',title:'자주 묻는 질문',items:[
  {q:'매달 내는 비용이 있나요?',a:'없습니다. 셀프 스타터와 풀케어 대행 모두 제작비를 한 번만 냅니다.'},
  {q:'무엇을 준비하면 되나요?',a:'구글 계정 하나와 상호, 연락처, 주소, 소개, 가격표, 사진을 준비해 주세요. 비밀번호는 저희에게 알려 주지 않고 직접 입력하시면 됩니다.'},
  {q:'내용은 어떻게 고치나요?',a:'명함 맨 아래 [내 명함 고치기]를 누르고 휴대폰 번호와 비밀번호로 로그인합니다. 글과 사진을 바꿔 저장하면 같은 주소에 반영됩니다.'},
  {q:'종이 명함에는 어떻게 넣나요?',a:'명함의 공유 버튼에서 QR을 열어 종이 명함 시안에 넣으면 됩니다. 나중에 내용을 고쳐도 QR은 다시 만들지 않습니다.'},
  {q:'명함과 사진은 누구 것인가요?',a:'모두 고객님 구글 계정에 저장되고 고객님이 소유합니다.'}]},
 {id:'ba',type:'menu',title:'함께 쓰는 디씨젼랩 상품',items:[
  {name:'사이트루미 홈페이지',price:'0원부터',text:'직접 설치 0원, 기본 99,000원, 표준 199,000원, 프리미엄 299,000원, 맞춤형 549,000원. 월 이용료는 없습니다.',url:'https://www.decisionlabx.com/p/sitelumi.html'},
  {name:'관리형 홈페이지',price:'월 500,000원',text:'홈페이지 무료 제작, 콘텐츠 월 10건 작성과 발행, 유지보수와 디자인 수정까지 맡깁니다.\n기본 계약 6개월, 부가세 별도',url:'https://www.decisionlabx.com/'},
  {name:'바로 견적 맞춤형',price:'199,000원',text:'우리 회사 단가표와 서식, 도장을 넣은 견적·발주 서류 사이트입니다.',url:'https://www.decisionlabx.com/p/barogyeonjeok.html'}]},
 {id:'b6',type:'custom',title:'인쇄소, 디자인 업체 제휴',ratio:'4:3',items:[{img:I('n6_partner','QR을 넣은 종이 명함 묶음','4:3'),title:'종이 명함에 미픽 QR을 함께 넣어 보세요',text:'제작하시는 명함 시안에 맞춰 모바일 명함을 만들고 인쇄용 QR을 드립니다. 파트너 수수료는 상담할 때 안내해 드립니다.',url:'https://open.kakao.com/o/shIzTubi'}]},
 {...by('links'),title:'디씨젼랩이 운영하는 사이트',items:by('links').items.filter(x=>!/kakao|decisionlabx/.test(x.url)).map(x=>({...x,title:x.title.replace(/ 웹사이트 관리$/,'')}))},
 by('video'),by('event')];
 c.share={...old.share,appName:'미픽 모바일 명함',appShort:'미픽'};
 c.rev=(old.rev||0)+1; c.updatedAt=new Date().toISOString();
 return c;
};
module.exports.IMG={n1_cover:'cover',n_interior:'g_interior',n_cafe:'g_cafe',n_realtor:'g_realtor',n_hair:'g_hair',n_insure:'g_insure',n_academy:'g_academy',n3_self:'self',n4_full:'full',n6_partner:'partner'};
