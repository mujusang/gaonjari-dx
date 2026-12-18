/* 가온자리 진단툴 — 앱 로직 (4차) */
(function(){
'use strict';
/* 진단 표시용 자기 점검(화면에는 보이지 않음) */
window.__gaonDiag = {errors:[], renders:0, ready:false};
window.addEventListener('error', function(e){ window.__gaonDiag.errors.push(String(e.message||e.error)); });
window.addEventListener('unhandledrejection', function(e){ window.__gaonDiag.errors.push('promise:'+String(e.reason)); });

/* ═══════════════════════════════════════════════════════════════
   0. 근거 데이터 (1차 시안 그대로)
   ═══════════════════════════════════════════════════════════════ */
var __dxInert = (function(){
  var I;
  I = new Proxy(function(){}, {
    get: function (t, k) {
      if (k === 'length') return 0;
      if (k === 'items') return [];
      if (k === Symbol.iterator) return function () { return { next: function () { return { done: true }; } }; };
      if (k === 'toJSON') return function () { return {}; };
      return I;
    },
    set: function () { return true; },
    apply: function () { return I; },
    has: function () { return false; },
    ownKeys: function () { return ['length', 'name', 'arguments', 'caller', 'prototype']; }
  });
  return I;
})();

const F = __dxInert;

/* 선택지 — v:내부값 / d:원장님 화면 / p:환자 화면 / h:짧은 보기 */
const OPT = __dxInert;
/* ═══════════════════════════════════════════════════════════════
   0-b. 주증상 카탈로그 — 다중선택 · 심한 순위 · 통증 0~10
   ═══════════════════════════════════════════════════════════════ */
const SXP = __dxInert;
/* 증상 → 처방 초안 (문진 장 표를 증상 이름으로 묶은 1차 초안 · 원장님 검토 필요) */
const SXMAP = __dxInert;

/* ═══════════════════════════════════════════════════════════════
   0-c. 복진 상세 항목 (부위·소견) — 0~5 강도, 위치 직접 추가 가능
   ═══════════════════════════════════════════════════════════════ */
const ABD = __dxInert;
const ABDG = __dxInert;
const ABD_MAP = ABD.reduce(function(o,x){o[x.k]=x;return o;}, {});

/* ═══════════════════════════════════════════════════════════════
   0-d. 판정 규칙
   ═══════════════════════════════════════════════════════════════ */
const R = __dxInert;
/* 문진 그룹 */
const G = __dxInert;
const GNAME = __dxInert;
const PULSEL = __dxInert;

/* ═══════════════════════════════════════════════════════════════
   1. 상태 — 모든 문진은 배열(다중선택), 복진 소견은 0~5 강도
   ═══════════════════════════════════════════════════════════════ */
const NORMAL = new Set(['정상','양호','없음','해당없음','보통']);
const fresh = () => ({
  meta:{mode:'quick', photo:null, memo:'', patientId:null, hab:null},
  pt:{name:'',sex:'',birth:'',realBirth:'',birthSrc:'',age:'',rrn6:'',cent:'',phone:'',addr:'',email:'',ht:'',wt:'',bp:'',meds:'',hx:'',blood:'',chief:'',onset:'',aggr:'',relief:'',cal:'양',hourTime:'',saju:'',preg:'',lunarBirth:'',pastHx:'',blon:'',bplace:''},
  sx:[],
  body:{build:null,skinColor:[],skinHeat:[],skinThick:null,skinTurgor:null},
  abd:{elast:null,chestReject:null,chestAccept:null,
       jeongjae:null,bokryang:null,jungwan:null,bitGyeon:null,subun:null,rectus:null,waterSound:null,
       leftUmb:null,gyeryeong:null,lowerNotIn:null,lowerGugeup:null,lowerHyeongeup:null,
       lowerJongbi:null,lowerGeupgyeol:null,lowerPain:null,lowerBlood:null,
       hypoHeat:null,hypoDef:null,hypoHeui:null,kiDong:null,hypoWater:null,lowerBokdong:null,custom:[]},
  tongue:{color:[],coat:[],dry:[]},
  pulse:[],
  inq:{appetite:[],digestion:[],mouth:[],urine:[],stool:[],sleep:[],sweat:[],edema:[],tan:[],vomit:[],
       spirit:[],coldheat:[],head:[],throat:[],een:[],chest:[],abpain:[],muscle:[],mens:[]},
  x11:{cal:'양',ldate:'',leap:'',hour:'',hourKnown:'',m:{},mpre:{},g:{},ss:'',useSaju:'',past:'',tang:'',tangMemo:'',pane:'now',
       gwae:{l:['','','','','',''],manual:''},gi:{date:'',time:'',manual:''},johManual:'',yongManual:''}
});
let S = fresh();
const PATHNUM = new Set(['body.build','body.skinThick','body.skinTurgor','abd.elast','abd.chestReject','abd.chestAccept']
  .concat(ABD.map(x=>'abd.'+x.k)));
const get = p => p.split('.').reduce((o,k)=>o?o[k]:undefined, S);
/* 맥(S.pulse)은 문진 묶음(S.inq) 밖의 최상위 배열입니다. 규칙이 inc('pulse','현')처럼
   문진 방식으로 물어도 읽히도록 여기서 받아 줍니다 — 15차까지 맥을 보는 판정 규칙 15개가
   조용히 발동하지 않았습니다(현맥·침맥·결맥·촉맥·부맥 …). 2026-12-04 */
const inc = (k,v) => { const a = (k === 'pulse') ? S.pulse : S.inq[k]; return Array.isArray(a) ? a.includes(v) : a===v; };
const has = (p,v) => { const x = get(p); return Array.isArray(x) ? x.includes(v) : x===v; };
const num = (p,d) => { const v = get(p); return (v===null||v===undefined||v==='') ? d : Number(v); };

function setVal(path, raw, multi){
  const parts = path.split('.'), key = parts[parts.length-1];
  let o = S; for(let i=0;i<parts.length-1;i++) o = o[parts[i]];
  if(multi){
    const arr = Array.isArray(o[key]) ? o[key].slice() : [];
    const i = arr.indexOf(raw);
    if(i>=0){ arr.splice(i,1); }
    else {
      let base = arr.filter(x=>!NORMAL.has(x));
      if(NORMAL.has(raw)) base = [];
      base.push(raw);
      arr.length = 0; base.forEach(x=>arr.push(x));
    }
    o[key] = arr;
  } else if(PATHNUM.has(path)){
    const n = Number(raw);
    o[key] = (o[key]===n) ? null : n;
  } else {
    o[key] = (o[key]===raw) ? '' : raw;
  }
  renderResults();
}

/* 만 나이 · BMI */
function ageFromBirth(b){
  if(!b) return '';
  const d = new Date(b + 'T00:00:00');
  if(isNaN(d.getTime())) return '';
  const n = new Date(); let a = n.getFullYear() - d.getFullYear();
  const m = n.getMonth() - d.getMonth();
  if(m < 0 || (m === 0 && n.getDate() < d.getDate())) a--;
  return (a >= 0 && a < 130) ? a : '';
}
function fmtBirth(v){
  const d = String(v||'').replace(/[^0-9]/g,'').slice(0,8);
  if(d.length<=4) return d;
  if(d.length<=6) return d.slice(0,4)+'-'+d.slice(4);
  return d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6);
}
function syncAge(){
  const a = ageFromBirth(S.pt.birth);
  S.pt.age = (a===''?'':String(a));
  const el = document.getElementById('age-out');
  if(el) el.textContent = (a===''?'만 나이 자동':'만 '+a+'세');
  const el2 = document.getElementById('age-out-p');
  if(el2) el2.textContent = (a===''?'만 나이 자동':'만 '+a+'세');
  const lg = document.getElementById('rrn-legend');
  if(lg) lg.innerHTML = rrnLegendHTML();
}
function bmiOf(ht, wt){
  const h = parseFloat(String(ht||'').replace(/[^0-9.]/g,''));
  const w = parseFloat(String(wt||'').replace(/[^0-9.]/g,''));
  if(!h || !w || h < 80 || h > 230 || w < 10 || w > 300) return null;
  return Math.round(w / Math.pow(h/100, 2) * 10) / 10;
}
function bmiLabel(b){
  if(b===null) return '';
  if(b < 18.5) return '저체중';
  if(b < 23) return '정상';
  if(b < 25) return '비만 전단계';
  if(b < 30) return '1단계 비만';
  return '2단계 비만';
}
function syncBmi(){
  const b = bmiOf(S.pt.ht, S.pt.wt);
  ['bmi-out','bmi-out-p'].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.textContent = b===null ? 'BMI 자동' : 'BMI '+b.toFixed(1)+' · '+bmiLabel(b);
  });
  const note = document.getElementById('bmi-note');
  if(note) note.textContent = b===null ? '키(cm)와 몸무게(kg)를 넣으면 자동 계산합니다.' :
    '키 '+S.pt.ht+'cm · '+S.pt.wt+'kg — 체질량지수 '+b.toFixed(1)+' ('+bmiLabel(b)+').';
}

/* ═══════════════════════════════════════════════════════════════
   1-2. 만세력 — 사주(연주·월주·일주)와 오운육기 (10차 · 2026-12-01)
   · 연주: 입춘 기준   · 월주: 절기(節) 기준   · 일주: JDN + 49 (60갑자)
   · 절입 시각: 태양 황경을 천문 계산(Meeus 저정밀)해 한국 표준시로 (±10분)
   · 오운: 연간 → 토·금·수·목·화, 양간 태과 / 음간 불급
   · 육기: 연지 → 사천(司天) · 재천(在泉)
   모두 참고값입니다 — 변증은 복진·문진·설맥을 먼저 봅니다.
   ═══════════════════════════════════════════════════════════════ */
var GAN=['갑','을','병','정','무','기','경','신','임','계'];
var GANH=['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
var JI=['자','축','인','묘','진','사','오','미','신','유','술','해'];
var JIH=['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
var OH_ORDER=['목','화','토','금','수'];
var OH_HAN={목:'木',화:'火',토:'土',금:'金',수:'水'};
var GAN_OH=['목','목','화','화','토','토','금','금','수','수'];
var JI_OH=['수','토','목','목','토','화','화','토','금','금','토','수'];
var WOON_EL=['토','금','수','목','화'];                 /* 갑기 토 · 을경 금 · 병신 수 · 정임 목 · 무계 화 */
var YUK_SACHEON=['소음군화','태음습토','소양상화','양명조금','태양한수','궐음풍목'];
var YUK_JAECHEON=['양명조금','태양한수','궐음풍목','소음군화','태음습토','소양상화'];
var YUK_HAN=__dxInert;
var WOON_HAN={토:'土運',금:'金運',수:'水運',목:'木運',화:'火運'};

var ILGAN_TXT=__dxInert;
var OH_TXT=__dxInert;
var WOON_TXT=__dxInert;
var YUK_TXT=__dxInert;
var BT_TXT=__dxInert;

function jdnOf(y,m,d){
  var a=Math.floor((14-m)/12), yy=y+4800-a, mm=m+12*a-3;
  return d+Math.floor((153*mm+2)/5)+365*yy+Math.floor(yy/4)-Math.floor(yy/100)+Math.floor(yy/400)-32045;
}
function sunLong(jd){
  var T=(jd-2451545.0)/36525.0;
  var L0=280.46646+36000.76983*T+0.0003032*T*T;
  var M=357.52911+35999.05029*T-0.0001537*T*T;
  var Mr=M*Math.PI/180;
  var C=(1.914602-0.004817*T-0.000014*T*T)*Math.sin(Mr)
       +(0.019993-0.000101*T)*Math.sin(2*Mr)+0.000289*Math.sin(3*Mr);
  var app=L0+C-0.00569-0.00478*Math.sin((125.04-1934.136*T)*Math.PI/180);
  app=app%360; if(app<0) app+=360;
  return app;
}
function termJd(year,deg){
  var lo=jdnOf(year,1,1)-2, hi=jdnOf(year+1,1,1)+2, step=0.5;
  function f(t){ var v=(sunLong(t)-deg)%360; if(v<0) v+=360; return v; }
  var prev=lo, fp=f(lo), t=lo+step;
  while(t<hi){
    var fc=f(t);
    if(fp>300 && fc<60){
      var a=prev, b=t;
      for(var i=0;i<40;i++){ var mid=(a+b)/2; if(f(mid)>180) a=mid; else b=mid; }
      return (a+b)/2;
    }
    prev=t; fp=fc; t+=step;
  }
  return null;
}
var _TERM_CACHE={};
function mTerms(y){
  if(_TERM_CACHE[y]) return _TERM_CACHE[y];
  var defs=[['소한',285,1],['입춘',315,2],['경칩',345,3],['청명',15,4],['입하',45,5],['망종',75,6],
            ['소서',105,7],['입추',135,8],['백로',165,9],['한로',195,10],['입동',225,11],['대설',255,0]];
  var arr=defs.map(function(d){
    var jd=termJd(y,d[1]);
    if(jd===null) return null;
    var dt=new Date(Math.round((jd-2440587.5)*86400000)+9*3600000);
    var p={n:d[0], ji:d[2], y:dt.getUTCFullYear(), m:dt.getUTCMonth()+1, d:dt.getUTCDate(),
           hh:dt.getUTCHours(), mi:dt.getUTCMinutes()};
    p.t=Date.UTC(p.y,p.m-1,p.d,p.hh,p.mi);   /* 한국 표준시 눈금 */
    p.u=Math.round((jd-2440587.5)*86400000); /* 절입의 세계시(UTC) 순간 */
    p.txt=p.m+'/'+p.d+' '+pad2(p.hh)+':'+pad2(p.mi);
    return p;
  });
  _TERM_CACHE[y]=arr;
  return arr;
}
function pad2(n){ return (n<10?'0':'')+n; }
function pillarOf(i){ i=((i%60)+60)%60; return GAN[i%10]+JI[i%12]; }
function woonOf(gan,ji){
  var el=WOON_EL[gan%5], tai=(gan%2===0)?'태과':'불급';
  return {el:el, tai:tai, sc:YUK_SACHEON[ji%6], jc:YUK_JAECHEON[ji%6]};
}
function sajuOf(birth){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth||''));
  if(!m) return null;
  var y=+m[1], mo=+m[2], d=+m[3];
  if(y<1900||y>2100||mo<1||mo>12||d<1||d>31) return null;
  var T=mTerms(y);
  if(!T[1]) return null;
  /* 절입은 세계시(UTC)로 견줍니다 — 출생지 타임존만큼 옮긴 시각으로 비교 */
  var bt=x11TermTs(y,mo,d,12,0);
  var yIdx=(y-(bt>=T[1].t?4:5));
  yIdx=((yIdx%60)+60)%60;
  var mJi=0, passed=null, sameDay=null;
  for(var i=0;i<T.length;i++){
    if(!T[i]) continue;
    if(bt>=T[i].t){ mJi=T[i].ji; passed=T[i]; }
    if(T[i].y===y && T[i].m===mo && T[i].d===d) sameDay=T[i];
  }
  /* 1월 초순 출생 — 소한 전이면 지난해 대설(子월)이 마지막 절 */
  if(!passed){ var pv=mTerms(y-1); passed=pv[11]; mJi=0; }
  var inStem=((yIdx%10)*2+2)%10;
  var off=((mJi-2)+12)%12;
  var mGan=(inStem+off)%10;
  var dIdx=(jdnOf(y,mo,d)+49)%60;
  var oh={목:0,화:0,토:0,금:0,수:0};
  [yIdx%10, mGan, dIdx%10].forEach(function(g){ oh[GAN_OH[g]]++; });
  [yIdx%12, mJi, dIdx%12].forEach(function(j){ oh[JI_OH[j]]++; });
  var yw=woonOf(yIdx%10, yIdx%12);
  var now=new Date();
  var nowT=mTerms(now.getFullYear());
  var nIdx=((now.getFullYear()-4)%60+60)%60;
  var nw=woonOf(nIdx%10, nIdx%12);
  return {
    y:pillarOf(yIdx), yHan:GANH[yIdx%10]+JIH[yIdx%12], yGan:yIdx%10, yJi:yIdx%12,
    m:GAN[mGan]+JI[mJi], mHan:GANH[mGan]+JIH[mJi], mGan:mGan, mJi:mJi,
    d:pillarOf(dIdx), dHan:GANH[dIdx%10]+JIH[dIdx%12], dGan:dIdx%10, dJi:dIdx%12,
    ilgan:GAN[dIdx%10], oh:oh, woon:yw,
    now:pillarOf(nIdx), nowWoon:nw, nowYear:now.getFullYear(),
    term:passed?passed.n:'', termTxt:passed?passed.txt:'',
    sameDay:sameDay?sameDay:null, ipchun:T[1]
  };
}
function ohLine(oh){
  var max=0, min=9, maxK='', minK='';
  OH_ORDER.forEach(function(k){ if(oh[k]>max){max=oh[k];maxK=k;} if(oh[k]<min){min=oh[k];minK=k;} });
  var head=OH_ORDER.map(function(k){ return OH_HAN[k]+oh[k]; }).join(' ');
  if(max-min<=1) return {head:head, txt:'오행이 고루 퍼져 있어 한 곳에 치우친 병은 덜합니다.'};
  return {head:head, txt:OH_HAN[maxK]+'旺 '+OH_HAN[minK]+(min?'弱':'無')+' — '+OH_TXT[maxK]};
}
function sajuText(s){ return null; }
/* 주민앞 6자리 → 생년월일 (세기 자동 · 토글) */
function rrnBirth(rrn6, cent){ return null; }
function rrnCentText(rrn6){ return null; }
/* ── 사주·운기 패널 ── */
function sajuBodyHTML(){ return null; }
function btChipsOnly(){ return null; }
function btHTML(){ return null; }
function syncSaju(){
  var box=document.getElementById('saju-panel');
  if(box) box.innerHTML=sajuBodyHTML();
  var lg=document.getElementById('rrn-legend');
  if(lg) lg.innerHTML=rrnLegendHTML();
  /* 11차 명리·역학 패널도 같은 생년월일로 다시 그립니다 */
  try{ if(typeof x11Refresh==='function') x11Refresh('all'); }catch(e){}
}
function rrnLegendHTML(){ return null; }
/* ── 3단계 진료 흐름 ── */
function stageRail(){
  var on1=(S.pt.name||S.pt.rrn6||S.pt.chief)?1:0;
  var st=habState();
  var on2=(habOn(st).length||cusHerbsActive().order.length)?1:0;
  var on3=habLastCalc()?1:0;
  return '<div class="stage-rail" role="tablist" aria-label="진료 단계">'+
    '<button type="button" data-stage="1" data-on="'+(on1?1:0)+'"><span class="n">1</span><span class="tx"><b>환자·기록</b><span>'+(on1?'기록 중':'이름·주소증')+'</span></span></button>'+
    '<span class="arw">›</span>'+
    '<button type="button" data-stage="2" data-on="'+(on2?1:0)+'"><span class="n">2</span><span class="tx"><b>처방 선택</b><span>'+(on2?'고른 처방 있음':'토글·제안')+'</span></span></button>'+
    '<span class="arw">›</span>'+
    '<button type="button" data-stage="3" data-on="'+(on3?1:0)+'"><span class="n">3</span><span class="tx"><b>확정·합방</b><span>'+(on3?'조제지 준비':'인쇄·전달')+'</span></span></button></div>';
}
function syncRail(){
  var r=document.querySelector('.stage-rail');
  if(r) r.outerHTML=stageRail();
}
function stageHd2(){
  return '<div class="stage-hd"><span class="stn">2</span><div><b>2단계 · 처방 선택 & 제안·검토</b><span>소견에 맞춰 토글로 켜고, 고전사전·적용·감별·주의약재·궁합을 바로 봅니다</span></div></div>';
}
function stageHd3(){
  return '<div class="stage-hd"><span class="stn">3</span><div><b>3단계 · 최종 확정 → 표준 합방기</b><span>조제지 인쇄 · 복약지도 · 합방기 열기까지 한 번에</span></div></div>';
}

/* 주증상 */
function sxHas(k){ return S.sx.some(x=>x.k===k); }
function sxToggle(k, pain){
  if(sxHas(k)) S.sx = S.sx.filter(x=>x.k!==k);
  else S.sx.push({k:k, pain: pain?1:0, vas: null});
}
function sxMove(k, dir){
  const i = S.sx.findIndex(x=>x.k===k); if(i<0) return;
  if(dir==='up' && i>0){ const a=S.sx.splice(i,1)[0]; S.sx.splice(i-1,0,a); }
  if(dir==='down' && i<S.sx.length-1){ const a=S.sx.splice(i,1)[0]; S.sx.splice(i+1,0,a); }
  if(dir==='top' && i>0){ const a=S.sx.splice(i,1)[0]; S.sx.unshift(a); }
  if(dir==='del'){ S.sx.splice(i,1); }
  if(dir==='pain'){ S.sx[i].pain = S.sx[i].pain?0:1; if(!S.sx[i].pain) S.sx[i].vas = null; }
}
const RANKW = __dxInert;
const rankW = i => RANKW[Math.min(i,3)];

/* ═══════════════════════════════════════════════════════════════
   2. 판정 엔진
   ═══════════════════════════════════════════════════════════════ */
/* 거안(心熱) 단독에서 세우지 않는 음병·온보(裏寒) 처방.
   원장님 기준(p.102) — 흉부 거안이면 心熱(黃連·瀉心湯類)이 90%, 희안이면 心虛(人蔘湯·苓桂·四逆湯類)가 10%.
  苓桂類(영계출감탕·영계미감탕·영계감조탕·영강출감탕)와 계지가용골모려탕은 水飮·瘀血 축에서도
   쓰이므로 이 목록에 넣지 않았습니다. (2026-12-04) */
var RXC_HEART_COLD = __dxInert;
function coldHeatGuard(n){ return null; }
function assess(){ return null; }

/* 복진 소견 문장 */
function abdFindings(){ return null; }

function gradeOf(x){ return null; }
const ACU_PART = {
  jeongjae:{t:'정재심하(명치)',p:['중완(CV12)','거궐(CV14)','내관(PC6)','공손(SP4)']},
  jungwan:{t:'중완',p:['중완(CV12)','상완(CV13)','족삼리(ST36)','내관(PC6)']},
  subun:{t:'수분혈·수독',p:['수분(CV9)','음릉천(SP9)','삼음교(SP6)','복류(KI7)']},
  leftUmb:{t:'배꼽 좌측(어혈)',p:['천추(ST25)','대거(ST27)','혈해(SP10)','차료(BL32)']},
  rectus:{t:'복직근 구련',p:['중완(CV12)','천추(ST25)','족삼리(ST36)','양릉천(GB34)']},
  hypoch:{t:'흉협(간)',p:['기문(LR14)','장문(LR13)','양릉천(GB34)','태충(LR3)','지구(SJ6)']},
  lower:{t:'소복',p:['관원(CV4)','기해(CV6)','중극(CV3)','삼음교(SP6)']},
  chest:{t:'흉부(심)',p:['단중(CV17)','거궐(CV14)','내관(PC6)','신문(HT7)']}
};
const ACU_YUK = {
  태양:['풍지(GB20)','대추(GV14)','합곡(LI4)','풍문(BL12)'],
  양명:['합곡(LI4)','곡지(LI11)','내정(ST44)','천추(ST25)'],
  소양:['양릉천(GB34)','태충(LR3)','외관(SJ5)','기문(LR14)'],
  태음:['태백(SP3)','음릉천(SP9)','족삼리(ST36)','중완(CV12)'],
  소음:['태계(KI3)','조해(KI6)','관원(CV4)','신수(BL23)'],
  궐음:['태충(LR3)','행간(LR2)','내관(PC6)','단중(CV17)']
};
/* ═══════════════════════════════════════════════════════════════
   3. 화면 그리기
   ═══════════════════════════════════════════════════════════════ */
const $ = id => document.getElementById(id);
const L = () => S.meta.mode==='patient' ? 'p' : 'd';
function esc(v){ return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function chips(path, key, cls){ return null; }
function chipsRaw(path, items, multi){ return null; }
function seg(path, max, labels, cls, from){ return null; }
function scaleHint(a,b){ return '<div class="scale-hint"><span>'+a+'</span><span>'+b+'</span></div>'; }

/* 복부 지도 */
function abdMap(){ return null; }

/* 인적 사항 */
function idCard(){ return null; }

/* 주증상 카드 */
function sxPickHTML(){ return null; }
function sxRowsHTML(){ return null; }
function sxCard(){ return null; }

/* 체형·피부 */
function bodyCard(){ return null; }

/* 복진 카드 */
function abdCell(k){ return null; }
function customList(){
  const cs = S.abd.custom||[];
  if(!cs.length) return '';
  return '<div class="cust">'+cs.map(function(c,i){
    return '<span class="c">'+esc(c.nm)+(c.loc?' · '+esc(c.loc):'')+(c.sev!==''&&c.sev!==null?' · '+esc(c.sev):'')+
      '<button type="button" data-custdel="'+i+'" aria-label="지우기" title="지우기">×</button></span>';
  }).join('')+'</div>';
}
function abdCard(){ return null; }

/* 설·맥·신 */
function tmCard(){ return null; }

/* 문진 */
function inqCard(){ return null; }

function panelDoctor(){ return null; }

/* ── 환자 문진표 ── */
function panelPatient(){ return null; }

/* ── 사진 탭 수동 보정 ── */
function panelPhoto(){
  const done = !!num('abd.elast',0);
  let h = '<div class="steps">'+
   '<div class="step done"><i>✓</i>사진 올리기</div>'+
   '<div class="step'+(done?' done':'')+'"><i>'+(done?'✓':'2')+'</i>핵심 항목 옮겨 적기</div>'+
   '<div class="step'+(done?' done':'')+'"><i>'+(done?'✓':'3')+'</i>오른쪽 판정 확인</div></div>';
  h += '<div class="grid2" style="margin-bottom:10px">'+
   '<label class="field"><span class="flabel">이름</span><input class="inp" data-t="pt.name" value="'+esc(S.pt.name)+'" placeholder="환자명"></label>'+
   '<label class="field"><span class="flabel">생년월일 <b class="ageout" id="age-out">'+(S.pt.age===''?'만 나이 자동':'만 '+S.pt.age+'세')+'</b></span><input class="inp" type="text" inputmode="numeric" maxlength="10" autocomplete="bday" data-t="pt.birth" value="'+esc(S.pt.birth)+'" placeholder="1945-08-15"></label>'+
   '</div>';
  h += sxPickHTML();
  h += '<div class="field"><div class="flabel">복탄력 <span class="req">필수</span></div>'+seg('abd.elast',5,['아주 무름','무름','기준(3)','단단','아주 단단'],'warm')+'</div>';
  h += '<div class="grid2">'+
   '<div class="field"><div class="flabel">흉부 거안</div>'+seg('abd.chestReject',5,null,'',0)+'</div>'+
   '<div class="field"><div class="flabel">흉부 희안</div>'+seg('abd.chestAccept',5,null,'',0)+'</div></div>';
  h += '<div class="abd-grid">'+['jeongjae','bokryang','bitGyeon','jungwan','subun','rectus','leftUmb','gyeryeong','lowerHyeongeup','lowerJongbi','lowerGeupgyeol','lowerPain'].map(function(k){ return abdCell(k); }).join('')+'</div>';
  h += '<div class="grid2" style="margin-top:10px">'+
   '<div class="field"><div class="flabel">소변</div>'+chips('inq.urine','urine')+'</div>'+
   '<div class="field"><div class="flabel">대변</div>'+chips('inq.stool','stool')+'</div></div>';
  h += '<div class="grid3">'+
   '<div class="field"><div class="flabel">설색</div>'+chipsRaw('tongue.color',[{v:'담',l:'담백'},{v:'홍',l:'홍'},{v:'자',l:'자암'}],true)+'</div>'+
   '<div class="field"><div class="flabel">설태</div>'+chipsRaw('tongue.coat',[{v:'백',l:'백태'},{v:'황',l:'황태'},{v:'후',l:'후'}],true)+'</div>'+
   '<div class="field"><div class="flabel">맥</div>'+chipsRaw('pulse',PULSEL,true)+'</div></div>';
  h += '<div class="field"><div class="flabel">주소증</div><input class="inp" data-t="pt.chief" value="'+esc(S.pt.chief)+'" placeholder="문진표에 적힌 주된 불편"></div>';
  return h;
}

/* ── 결과 패널 ── */
function emptyHTML(extra){
  return '<div class="res"><div class="res-card qc-empty"><div class="res-title">변증 판정 요약<span class="badge off">대기</span></div>'+
  '<div class="empty"><b class="t">질문창에서 시작하십시오</b>이름과 오늘의 증상·복진 변화를 적으면 <b>여기에 변증과 처방 후보</b>가 나옵니다.<br>직접 넣으실 때는 복진의 <b>복탄력</b>과 <b>흉부 거안·희안</b> 두 가지만으로도 첫 판정이 나옵니다.</div></div>'+
  '<details class="fold" style="margin-bottom:9px"><summary>읽는 순서 — 복진부터 차례로 보는 법</summary><div class="fold-body"><div class="legend">'+
   '<p style="margin:0 0 8px"><b>1. 복진 먼저</b> — 복탄력 3을 기준으로 3 미만은 內虛(乾薑), 3 초과는 內實(大黃).</p>'+
   '<p style="margin:0 0 8px"><b>2. 흉부 압진</b> — 거안은 心熱(黃連·瀉心劑), 희안은 心虛(苓桂·人蔘).</p>'+
   '<p style="margin:0 0 8px"><b>3. 부위</b> — 정재심하·복량(伏梁)·중완·수분혈·협하·소복 순으로 짚습니다.</p>'+
   '<p style="margin:0"><b>4. 문진으로 겸증 확정</b> — 같은 설사도 복탄력과 거안·희안 조합으로 少陽·太陰·陽明이 갈립니다.</p>'+
  '</div></div></details></div>';
}

function sxResCard(){
  if(!S.sx.length) return '';
  let h = '<div class="res-card"><div class="res-title">주증상 순위<span class="badge">'+S.sx.length+'개</span></div><div class="sxres">';
  S.sx.forEach(function(x,i){
    h += '<div class="sxres-row'+(i===0?' first':'')+'"><span class="rk">'+(i+1)+'</span><div><b>'+esc(x.k)+'</b>'+
      (x.pain&&x.vas!=null?' <span style="color:var(--warn);font-weight:800">VAS '+x.vas+'</span>':'')+
      (x.pain&&x.vas!=null?'<div class="vasbar"><i style="width:'+(x.vas*10)+'%"></i></div>':'')+
      '</div></div>';
  });
  return h+'</div><div class="legend" style="margin-top:9px">순위 가중 — 1순위 100% · 2순위 70% · 3순위 50% · 4순위 이하 35%. 통증 VAS 7 이상은 같은 방향 처방에 무게를 더합니다.</div></div>';
}

function verdictCard(a){ return null; }
function yukText(k){ return null; }

function rxCard(a){ return null; }

function combos(topN, a){ return null; }

function acuCard(a){ return null; }

function hasAnyInput(){
  const a = S.abd;
  const anyAbd = num('abd.elast',0)||num('abd.chestReject',0)||num('abd.chestAccept',0)||
    ABD.some(function(x){ return num('abd.'+x.k,0)>0; }) || (a.custom||[]).length;
  return !!(S.pt.chief || S.pt.name || S.pt.birth || anyAbd || S.sx.length ||
    S.inq.appetite.length || S.inq.urine.length || S.inq.stool.length || S.inq.sweat.length ||
    S.inq.edema.length || S.inq.tan.length || S.inq.mouth.length || S.inq.sleep.length ||
    S.inq.coldheat.length || S.inq.chest.length || S.inq.head.length || S.inq.een.length ||
    S.inq.muscle.length || S.inq.mens.length || S.inq.spirit.length || S.inq.digestion.length ||
    S.inq.abpain.length || S.inq.throat.length ||
    S.pulse.length || S.tongue.color.length || S.tongue.coat.length || S.body.build);
}
function needMoreCard(){ return null; }
/* 결과 — 환자 표시 · 처방 근거 · 메모/저장 */
function patBanner(){
  if(PAT.mode === 'locked'){
    return '<div class="res-card pban off"><div class="res-title">환자 기록 잠김<span class="badge off">개인 잠금</span></div>'+
      '<div class="legend">환자 기록이 개인 비밀번호로 잠겨 있습니다 — <b>환자 관리 탭</b>에서 잠금을 풀어야 기록을 저장할 수 있습니다. 처방 계산은 그대로 됩니다.</div></div>';
  }
  var p = curPat();
  if(!p) return '<div class="res-card pban off"><div class="res-title">환자 미지정<span class="badge off">저장 전</span></div><div class="legend">기록을 남기려면 <b>이름</b>을 넣고 결과 맨 아래 <b>진료 기록 저장</b>을 누르십시오.</div></div>';
  return '<div class="res-card pban"><div class="res-title">진료 중<span class="badge">'+esc(p.visits.length)+'회 기록</span></div>'+
    '<div class="pb-name">'+esc(patLabel(p))+(ageOf(p)?' <small>'+ageOf(p)+'</small>':'')+'</div>'+
    '<div class="legend">'+esc([p.sex,p.phone,p.addr].filter(Boolean).join(' · ')||'연락처 미등록')+'</div></div>';
}
var EVI_TRAP = __dxInert;
function rxEvidence(n, i){ return null; }

function dataCard(){ return null; }
function summaryText(){
  const a = assess();
  const main = a.yukSorted[0][1]>0 ? a.yukSorted[0][0] : '';
  const top = a.list.filter(function(x){ return x.eff>=1.5; }).slice(0,3);
  const L = [];
  if(S.pt.name) L.push('환자: '+S.pt.name+(S.pt.sex?' ('+S.pt.sex+')':'')+(S.pt.age?' · 만 '+S.pt.age+'세':''));
  if(S.pt.birth) L.push('생년월일: '+S.pt.birth+(S.pt.age?' (만 '+S.pt.age+'세)':''));
  if(S.pt.phone||S.pt.email) L.push('연락처: '+[S.pt.phone,S.pt.email].filter(Boolean).join(' / '));
  if(S.pt.addr) L.push('주소: '+S.pt.addr);
  if(S.pt.ht||S.pt.wt){
    const b = bmiOf(S.pt.ht,S.pt.wt);
    L.push('신체: '+[S.pt.ht?S.pt.ht+'cm':'',S.pt.wt?S.pt.wt+'kg':'',b!==null?('BMI '+b.toFixed(1)+' '+bmiLabel(b)):''].filter(Boolean).join(' · '));
  }
  if(S.pt.bp) L.push('혈압: '+S.pt.bp);
  if(S.pt.blood) L.push('혈액형: '+S.pt.blood+'형');
  if(S.pt.chief) L.push('주소증: '+S.pt.chief);
  if(S.pt.hx) L.push('현병력: '+S.pt.hx);
  if(S.pt.meds) L.push('복약 기록: '+S.pt.meds);
  try{ var sj=sajuOf(S.pt.birth); if(sj) L.push(sajuText(sj)); }catch(e){}
  if(S.pt.onset||S.pt.aggr||S.pt.relief) L.push('경과: '+[S.pt.onset?'언제부터 '+S.pt.onset:'',S.pt.aggr?'심할 때 '+S.pt.aggr:'',S.pt.relief?'나을 때 '+S.pt.relief:''].filter(Boolean).join(' · '));
  if(S.sx.length) L.push('주증상: '+S.sx.map(function(x,i){ return (i+1)+')'+x.k+(x.pain&&x.vas!=null?' VAS '+x.vas:'')+(x.pain&&x.vas==null?' (통증)':''); }).join(' '));
  L.push('변증: '+(main?main+'병':'미정')+(a.heat-a.cold>=4?' · 열(陽)':a.cold-a.heat>=4?' · 한(陰)':' · 한열착잡')+' · '+a.heosil);
  if(num('abd.elast',0)||num('abd.chestReject',0)||num('abd.chestAccept',0)){
    L.push('복진: 복탄력 '+(num('abd.elast',0)||'-')+(num('abd.chestReject',0)?' · 흉부 거안 '+num('abd.chestReject',0):'')+(num('abd.chestAccept',0)?' · 흉부 희안 '+num('abd.chestAccept',0):''));
  }
  const af = abdFindings(); if(af.length) L.push('복진 소견: '+af.map(function(x){ return x.k+' '+x.v; }).join(' / '));
  if(S.pulse.length) L.push('맥: '+S.pulse.join('·'));
  if(S.tongue.color.length||S.tongue.coat.length) L.push('설: '+(S.tongue.color.join('·')||'-')+' / '+(S.tongue.coat.join('·')||'-'));
  if(top.length) L.push('처방: '+top.map(function(x,i){ return (i+1)+')'+x.n+'('+gradeOf(x)+')'; }).join(' '));
  return L.join('\n');
}
function updateBar(a){
  const t = $('mbar-title'), s = $('mbar-sub');
  if(!t||!s) return;
  if(!a||!a.any){
    if(hasAnyInput()){ t.textContent='근거가 더 필요합니다'; s.textContent='복탄력·흉부 압진을 넣어 주십시오'; }
    else { t.textContent='아직 입력이 없습니다'; s.textContent='복진부터 넣으면 판정이 나옵니다'; }
    return;
  }
  const main = a.yukSorted[0][1]>0 ? a.yukSorted[0][0] : '';
  const top = a.list.filter(function(x){ return x.eff>=1.5; })[0];
  t.textContent = (main?main+'병 · ':'')+a.heosil+(S.sx.length?' · '+S.sx[0].k+' 외 '+(S.sx.length-1)+'건':'');
  s.textContent = top ? top.n+' ('+gradeOf(top)+')' : '근거가 더 필요합니다';
}
/* ── 3단계 · 최종 확정 → 합방기·인쇄·전달 ── */
function step3Card(a){ return null; }
function copyStep3(){
  var st = habState(), c = habLastCalc();
  if(!c){ toast('먼저 처방을 켜고 [확인 · 합방기 적용]을 눌러 주십시오'); return; }
  var wt = parseFloat(st.wt) || parseFloat(S.pt.wt) || '';
  var txt = habRxText(habOn(st)) + '\n' + c.days + '일분 · ' + (wt?('체중 '+wt+'kg · '):'') + c.chub + '첩 · 팩당 ' + c.cc + 'cc';
  if(navigator.clipboard) navigator.clipboard.writeText(txt).then(function(){ toast('복사했습니다 — 합방기 처방 칸에 붙여 넣으십시오'); }).catch(function(){ fallbackCopy(txt); toast('복사했습니다'); });
  else { fallbackCopy(txt); toast('복사했습니다'); }
}
function renderResults(){
  window.__gaonDiag.renders++;
  const a = assess();
  const box = $('results');
  if(!box) return;
  if(!a.any){
    box.innerHTML = hasAnyInput() ? '<div class="res">'+patBanner()+sxResCard()+warnHTML(a)+stageHd2()+verdictCard(a)+needMoreCard()+habCard(a)+stageHd3()+step3Card(a)+x11ResultsCard(a)+resFootHTML()+'</div>' : emptyHTML(habCard(a)+x11ResultsCard(a));
    updateBar(a); try{ syncRail(); }catch(e){} return;
  }
  box.innerHTML = '<div class="res">'+patBanner()+sxResCard()+warnHTML(a)+stageHd2()+verdictCard(a)+sudokCard(a)+rxCard(a)+habCard(a)+habPlanCard(a)+acuCard(a)+stageHd3()+step3Card(a)+x11ResultsCard(a)+dataCard()+resFootHTML()+'</div>';
  updateBar(a);
  try{ syncRail(); }catch(e){}
  try{ window.__gaonDiag.summary = summaryText(); }catch(e){ window.__gaonDiag.errors.push('summary:'+e.message); }
}

/* ═══════════════════════════════════════════════════════════════
   4. 이벤트
   ═══════════════════════════════════════════════════════════════ */
function keepOpen(fn){
  var sel = '#panel-quick details';
  var list = Array.prototype.slice.call(document.querySelectorAll(sel));
  var st = list.map(function(d){ return d.open; });
  var secSt = {};
  document.querySelectorAll('details.sec').forEach(function(d){ if(d.id) secSt[d.id] = d.open; });
  fn();
  var list2 = Array.prototype.slice.call(document.querySelectorAll(sel));
  if(list2.length === list.length){ list2.forEach(function(d,i){ d.open = st[i]; }); }
  document.querySelectorAll('details.sec').forEach(function(d){ if(d.id && secSt[d.id] !== undefined) d.open = secSt[d.id]; });
}
function renderPanels(){
  const m = S.meta.mode;  if(m==='doctor'){ const d=$('panel-doctor'); if(d) d.innerHTML = panelDoctor(); }
  if(m==='quick'){ const q=$('panel-quick'); if(q) q.innerHTML = panelQuick(); }
  if(m==='patient'){ const p=$('panel-patient'); if(p) p.innerHTML = panelPatient(); }
  if(m==='patients'){ const pa=$('panel-patients'); if(pa) pa.innerHTML = panelPatients(); }
  if(m==='dict'){ const di=$('panel-dict'); if(di) di.innerHTML = panelDict(); }
  if(m==='saju'){ const sa=$('panel-saju'); if(sa) sa.innerHTML = panelSaju(); }
  if(m==='photo'){ const ph=$('panel-photo-body'); if(ph) ph.innerHTML = panelPhoto(); }
  if(m==='case'){ const ca=$('panel-case'); if(ca) ca.innerHTML = panelCase(); }
  syncAge(); syncBmi();
  renderResults();
}

document.addEventListener('click', function(ev){
  /* 3단계 레일 — 해당 단계로 이동 */
  const stg = ev.target.closest('[data-stage]');
  if(stg){
    const n = stg.getAttribute('data-stage');
    /* 접어 둔 단계도 눌러서 바로 열립니다 */
    const sec = document.getElementById(n==='1' ? 'sec-dx1' : n==='2' ? 'sec-dx2' : 'sec-dx3');
    if(sec) sec.open = true;
    if(n==='2'){ const tx = document.getElementById('tx-link'); if(tx && tx.scrollIntoView){ tx.scrollIntoView({behavior:'smooth', block:'start'}); return; } }
    const tgt = n==='1' ? document.getElementById('step1') : n==='2' ? (document.getElementById('hab-card')||document.getElementById('step1')) : (document.getElementById('step3')||document.getElementById('hab-card'));
    if(tgt) tgt.scrollIntoView({behavior:'smooth', block:'start'});
    return;
  }
  /* 세기 토글 (주민앞 6자리 1900/2000년대) */
  const rc = ev.target.closest('[data-rrncent]');
  if(rc){
    S.pt.cent = rc.getAttribute('data-rrncent');
    const b = rrnBirth(S.pt.rrn6, S.pt.cent);
    if(b){ S.pt.birth = b; syncAge(); }
    keepOpen(renderPanels);
    return;
  }
  /* 3단계 버튼 */
  if(ev.target.closest('#s3-print')){ habPrint(); return; }
  if(ev.target.closest('#s3-med')){ openMedNote(); return; }
  if(ev.target.closest('#s3-hab')){ window.open('https://mujusang.github.io/habbang/','_blank','noopener'); toast('표준 합방기를 새 탭으로 열었습니다'); return; }
  if(ev.target.closest('#s3-copy')){ copyStep3(); return; }
  if(ev.target.closest('#s3-save')){ saveCurrentVisit(false); return; }
  /* 복부 지도 */
  const cyc = ev.target.closest('[data-cyc]');
  if(cyc){
    const p = cyc.getAttribute('data-cyc');
    const cur = num(p,0)||0, nxt = cur>=5?0:cur+1;
    setVal(p, String(nxt), false);
    const map = cyc.closest('.abd-map');
    if(map){
      const tmp = document.createElement('div'); tmp.innerHTML = abdMap();
      map.replaceWith(tmp.firstChild);
    }
    return;
  }
  /* 증상 칩 */
  const st = ev.target.closest('[data-sxt]');
  if(st){
    sxToggle(st.getAttribute('data-sxt'), st.getAttribute('data-spain')==='1');
    keepOpen(renderPanels);
    return;
  }
  /* 순위·통증 도구 */
  const mv = ev.target.closest('[data-mv]');
  if(mv){
    sxMove(mv.getAttribute('data-sxk'), mv.getAttribute('data-mv'));
    keepOpen(renderPanels);
    return;
  }
  /* 추가 소견 삭제 */
  const cd = ev.target.closest('[data-custdel]');
  if(cd){
    S.abd.custom.splice(Number(cd.getAttribute('data-custdel')),1);
    keepOpen(renderPanels);
    return;
  }
  /* 증상 직접 추가 */
  if(ev.target.closest('#sx-add-go')){
    const inp = $('sx-add'); if(!inp) return;
    const v = (inp.value||'').trim();
    if(!v) { inp.focus(); return; }
    if(!sxHas(v)) S.sx.push({k:v, pain: ($('sx-add-pain')&&$('sx-add-pain').checked)?1:0, vas:null});
    inp.value = ''; if($('sx-add-pain')) $('sx-add-pain').checked = false;
    keepOpen(renderPanels);
    return;
  }
  /* 복진 위치·소견 직접 추가 */
  if(ev.target.closest('#abd-add-go')){
    const nm = ($('abd-add-nm')&&$('abd-add-nm').value||'').trim();
    if(!nm){ if($('abd-add-nm')) $('abd-add-nm').focus(); return; }
    S.abd.custom.push({nm:nm, loc:($('abd-add-loc')||{}).value||'기타', sev:Number(($('abd-add-sev')||{}).value||0)});
    keepOpen(renderPanels);
    return;
  }
  /* 맥 설명 보기 — ? 를 누르면 그 맥의 뜻·손끝·감별·임상이 나오고, 가려져 있으면 화면을 맞춥니다 */
  const pdescBtn = ev.target.closest('[data-pdesc]');
  if(pdescBtn){
    const pdb = document.getElementById('pulse-desc');
    if(pdb){
      pdb.innerHTML = pulseDescHTML(pdescBtn.getAttribute('data-pdesc'));
      const box = pdb.getBoundingClientRect ? pdb.getBoundingClientRect() : null;
      const hd = document.querySelector('.app-head');
      if(box && hd && hd.getBoundingClientRect){
        const off = Math.round(hd.getBoundingClientRect().height) + 10;
        pdb.style.scrollMarginTop = off + 'px';
        if(box.top < off || box.bottom > (window.innerHeight || 0) - 8){
          try{ pdb.scrollIntoView({block:'start', behavior:'smooth'}); }catch(e){ pdb.scrollIntoView(); }
        }
      }
    }
    return;
  }
  if(ev.target.closest('[data-pdesc-close]')){
    const pdc = document.getElementById('pulse-desc');
    if(pdc) pdc.innerHTML = '';
    return;
  }
  /* 일반 칩·세그 */
  const el = ev.target.closest('[data-k]');
  if(!el) return;
  const path = el.getAttribute('data-k'), v = el.getAttribute('data-v'), multi = el.getAttribute('data-m')==='1';
  setVal(path, v, multi);
  if(multi){
    /* 같은 항목의 다른 칩까지 상태에 맞춰 다시 칠함 (정상·없음을 고르면 나머지가 풀림) */
    const arr = get(path)||[];
    Array.prototype.forEach.call(el.parentElement.children, function(c){
      if(c.hasAttribute && c.hasAttribute('data-k') && c.getAttribute('data-k')===path){
        c.setAttribute('aria-pressed', arr.indexOf(c.getAttribute('data-v'))>=0?'true':'false');
      }
    });
    refreshCounts();
  } else {
    const box = el.parentElement;
    Array.prototype.forEach.call(box.children, function(c){
      if(c.hasAttribute && c.hasAttribute('data-k')) c.setAttribute('aria-pressed','false');
    });
    const now = get(path);
    if(!(PATHNUM.has(path) ? (now===null||now===undefined) : now==='')) el.setAttribute('aria-pressed','true');
    if(path.indexOf('inq.')===0 || PATHNUM.has(path)) refreshCounts();
  }
  if(path==='pt.blood' || path==='pt.sex') syncSaju();
});

document.addEventListener('input', function(ev){
  /* 통증 강도 */
  const vs = ev.target.closest('[data-vas]');
  if(vs){
    const k = vs.getAttribute('data-vas');
    const it = S.sx.filter(function(x){ return x.k===k; })[0];
    if(it){ it.vas = Number(vs.value); }
    const wrap = vs.closest('.vas-wrap');
    const out = wrap && wrap.querySelector('.vasv');
    if(out) out.textContent = vs.value+' / 10';
    renderResults();
    return;
  }
  /* 글자 입력 */
  const t = ev.target.closest('[data-t]');
  if(!t) return;
  const path = t.getAttribute('data-t').split('.'); let o = S;
  for(let i=0;i<path.length-1;i++) o = o[path[i]];
  o[path[path.length-1]] = t.value;
  if(t.getAttribute('data-t')==='pt.birth'){
    const f = fmtBirth(t.value);
    if(f !== t.value){ t.value = f; o[path[path.length-1]] = f; }
    S.pt._birthTyped = '1';
    syncAge(); syncSaju();
  }
  if(t.getAttribute('data-t')==='pt.rrn6'){
    const v = String(t.value||'').replace(/[^0-9]/g,'').slice(0,6);
    if(v !== t.value) t.value = v;
    S.pt.rrn6 = v;
    if(v.length===6){
      const b = rrnBirth(v, S.pt.cent);
      if(b){ S.pt.birth = b; }
      syncAge(); syncSaju();
      const bi = document.querySelector('[data-t="pt.birth"]');
      if(bi) bi.value = S.pt.birth || '';
    } else { syncSaju(); }
  }
  if(t.getAttribute('data-t')==='pt.ht'||t.getAttribute('data-t')==='pt.wt') syncBmi();
  renderResults();
});

function refreshCounts(){
  document.querySelectorAll('.grp').forEach(function(g){
    const cnt = g.querySelector('.cnt'); if(!cnt) return;
    let n = 0;
    Array.prototype.forEach.call(g.querySelectorAll('[aria-pressed="true"]'), function(){ n++; });
    cnt.textContent = n||'';
  });
}

/* 탭 */
document.querySelectorAll('.tabs button').forEach(function(b){
  b.addEventListener('click', function(){ setMode(b.getAttribute('data-mode')); });
});

/* 예시 */
const EX = [
 {name:'예시 1 — 마른 체형 · 불면 · 가슴 답답', s:{
   pt:{name:'예시1',sex:'여',birth:'1978-04-12',age:'',phone:'010-0000-1111',addr:'부산 동래구 온천동',email:'',ht:'163',wt:'51',bp:'118/74',meds:'',chief:'두 달 전부터 잠을 못 자고 가슴이 답답하다',onset:'2개월 전',aggr:'밤에',relief:'눕거나 따뜻하게'},
   sx:[{k:'불면',pain:0,vas:null},{k:'심번',pain:0,vas:null},{k:'두통',pain:1,vas:6}],
   body:{build:2,skinColor:['백'],skinHeat:['건'],skinThick:2,skinTurgor:3},
   abd:{elast:3,chestReject:4,chestAccept:0,jeongjae:2,bokryang:3,jungwan:2,bitGyeon:0,subun:0,rectus:0,waterSound:0,
        leftUmb:0,gyeryeong:0,lowerNotIn:0,lowerGugeup:0,lowerHyeongeup:0,lowerJongbi:0,lowerGeupgyeol:0,lowerPain:0,lowerBlood:0,
        hypoHeat:2,hypoDef:0,hypoHeui:0,kiDong:0,custom:[]},
   tongue:{color:['홍'],coat:['황'],dry:['건']},pulse:['현','삭'],
   inq:{appetite:[],digestion:[],mouth:['구창','구고'],urine:[],stool:['변비'],sleep:['불면','심번'],sweat:[],edema:[],tan:[],spirit:['불안'],coldheat:[],head:[],throat:[],een:[],chest:['답답'],abpain:[],muscle:[],mens:[]}}},
 {name:'예시 2 — 복탄력 강 · 변비 · 대갈', s:{
   pt:{name:'예시2',sex:'남',birth:'1971-09-03',age:'',phone:'010-0000-2222',addr:'부산 동래구 사직동',email:'',ht:'175',wt:'82',bp:'138/88',meds:'혈압약 장기',chief:'변이 굳고 목이 마르며 얼굴이 화끈하다',onset:'6개월',aggr:'식후',relief:'찬물'},
   sx:[{k:'변비',pain:0,vas:null},{k:'상열감',pain:0,vas:null},{k:'두통',pain:1,vas:7}],
   body:{build:4,skinColor:['적'],skinHeat:['열'],skinThick:4,skinTurgor:4},
   abd:{elast:5,chestReject:4,chestAccept:0,jeongjae:3,bokryang:2,jungwan:3,bitGyeon:0,subun:0,rectus:1,waterSound:0,
        leftUmb:0,gyeryeong:0,lowerNotIn:0,lowerGugeup:0,lowerHyeongeup:0,lowerJongbi:0,lowerGeupgyeol:0,lowerPain:0,lowerBlood:0,
        hypoHeat:3,hypoDef:0,hypoHeui:0,kiDong:0,custom:[]},
   tongue:{color:['홍'],coat:['황'],dry:['건']},pulse:['홍','삭'],
   inq:{appetite:['항진'],digestion:[],mouth:['구갈'],urine:['황'],stool:['변비'],sleep:[],sweat:['자한'],edema:[],tan:[],spirit:['강단'],coldheat:['대갈발열'],head:[],throat:[],een:[],chest:[],abpain:[],muscle:[],mens:['해당없음']}}},
 {name:'예시 3 — 희안 · 복냉 · 설사 · 소복현급', s:{
   pt:{name:'예시3',sex:'여',birth:'1964-01-28',age:'',phone:'010-0000-3333',addr:'부산 부산진구 전포동',email:'',ht:'158',wt:'58',bp:'126/78',meds:'',chief:'묽은 변을 자주 보고 아랫배가 당기며 어지럽다',onset:'1년',aggr:'아침',relief:'따뜻하게'},
   sx:[{k:'설사',pain:0,vas:null},{k:'어지럼·현훈',pain:0,vas:null},{k:'복통',pain:1,vas:5}],
   body:{build:3,skinColor:['백'],skinHeat:[],skinThick:3,skinTurgor:2},
   abd:{elast:2,chestReject:0,chestAccept:3,jeongjae:0,bokryang:1,jungwan:1,bitGyeon:0,subun:3,rectus:2,waterSound:2,
        leftUmb:0,gyeryeong:0,lowerNotIn:2,lowerGugeup:3,lowerHyeongeup:4,lowerJongbi:0,lowerGeupgyeol:0,lowerPain:0,lowerBlood:0,
        hypoHeat:0,hypoDef:0,hypoHeui:0,kiDong:0,custom:[{nm:'좌 협하 압통',loc:'흉협',sev:2}]},
   tongue:{color:['담'],coat:['백'],dry:['습']},pulse:['침','지'],
   inq:{appetite:['없음'],digestion:['불량'],mouth:[],urine:['불리'],stool:['설사'],sleep:['다면'],sweat:[],edema:['하체'],tan:['물소리'],spirit:['허약'],coldheat:['수족냉'],head:['현훈'],throat:[],een:[],chest:[],abpain:['희안'],muscle:[],mens:['해당없음']}}}
];
function deepMerge(base, add){
  for(const k in add){
    const v = add[k];
    if(v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k]==='object' && !Array.isArray(base[k])){
      deepMerge(base[k], v);
    } else { base[k] = Array.isArray(v) ? v.slice() : v; }
  }
  return base;
}
let exIdx = -1;
document.addEventListener('click', function(ev){
  if(ev.target.closest('#btn-example')){
    exIdx = (exIdx+1) % EX.length;
    const mode = document.querySelector('.tabs button[aria-selected="true"]').getAttribute('data-mode');
    S = deepMerge(fresh(), JSON.parse(JSON.stringify(EX[exIdx].s))); S.meta.mode = mode;
    if(!S.abd.custom) S.abd.custom = [];
    renderPanels();
    return;
  }
  if(ev.target.closest('#btn-reset')){
    if(!confirm('입력한 내용을 모두 지웁니다. 계속할까요?')) return;
    const m = S.meta.mode, pid = S.meta.patientId; S = fresh(); S.meta.mode = m; S.meta.patientId = pid;
    if(pid){ var pp = findPat(pid); if(pp){ S.pt.name=pp.name; S.pt.rrn6=pp.rrn6||''; S.pt.birth=pp.birth||''; S.pt.sex=pp.sex||''; S.pt.phone=pp.phone||''; S.pt.addr=pp.addr||''; S.pt.hx=pp.hx||''; S.pt.meds=pp.meds||''; S.pt.blood=pp.blood||''; } }
    renderPanels();
    return;
  }
  if(ev.target.closest('#btn-print')){ window.print(); return; }
  if(ev.target.closest('#mbar-go')){
    const c = document.querySelector('.col-out'); if(c) c.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  if(ev.target.closest('#btn-copy')){
    const txt = summaryText();
    if(navigator.clipboard) navigator.clipboard.writeText(txt).then(function(){
      const b = document.getElementById('btn-copy'); if(!b) return;
      b.textContent = '복사되었습니다'; setTimeout(function(){ b.textContent = '차트 요약 복사'; },1600);
    }).catch(function(){ fallbackCopy(txt); });
    else fallbackCopy(txt);
    return;
  }
  if(ev.target.closest('#btn-json')){
    const o = document.getElementById('json-out'); if(o) o.style.display = o.style.display==='none'?'block':'none';
    return;
  }
});
function fallbackCopy(t){
  const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
  try{ document.execCommand('copy'); }catch(e){} ta.remove();
}

/* 사진 */
const drop = $('drop'), pin = $('photo-input');
if(drop && pin){
  ['dragover','dragenter'].forEach(function(e){ drop.addEventListener(e, function(ev){ ev.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave','drop'].forEach(function(e){ drop.addEventListener(e, function(ev){ ev.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function(ev){ const f = ev.dataTransfer.files && ev.dataTransfer.files[0]; if(f) showPhoto(f); });
  pin.addEventListener('change', function(){ if(pin.files[0]) showPhoto(pin.files[0]); });
}
function showPhoto(file){
  const r = new FileReader();
  r.onload = function(){
    const img = $('preview-img'), pv = $('preview'), meta = $('preview-meta');
    if(img) img.src = r.result;
    if(pv) pv.classList.add('on');
    if(meta) meta.innerHTML = '<b>'+esc(file.name)+'</b><br>'+(file.size/1024).toFixed(0)+' KB · '+new Date().toLocaleTimeString('ko-KR')+'<br><span style="color:#a1441d">판독 미연동 — 아래 수동 보정으로 입력합니다</span>';
  };
  r.readAsDataURL(file);
}

/* ═══════════════════════════════════════════════════════════════
   4차 — 처방 확장 · 11-26 임상 규칙 · 빠른 처방 · OK차트 분석 · 환자 관리
   ═══════════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════════
   5차 — 합방 처방 계획 · 표준 합방기 연동 (2026-11-30)
   · 추천 처방을 與(함께)·宜(더하기)·主(주증) 순서 블록으로
   · 블록 토글·×1~×4 배수 (백인=석고·지모만, 포방기=방기만)
   · [확인 · 합방기 적용] → 표준 합방기와 같은 약재·용량표
   · [조제지 인쇄] → window.print()
   규칙은 라이브 표준 합방기(https://mujusang.github.io/habbang/)에서
   2026-11-30 추출한 HAB_DB(549처방)·HAB_ALIAS 를 그대로 따릅니다.
   ═══════════════════════════════════════════════════════════════ */
var HDB = window.HAB_DB || {};
var HALIAS = window.HAB_ALIAS || {};
/* 9차 — 옥천당 방제사전 탕제 전체 (2026-11-30)
   표준 합방기 549방(중경방)은 그대로 두고, 옥천당 공동탕전실 방제사전의 탕제 4,845방을
   같은 계산기·조제지·복약지도에 붙입니다. 1첩 용량은 옥천당 데이터 그대로(1돈 = 4 g),
   약재 이름은 표준 합방기 표기로 맞춰(감초→자감초, 대조→대추, 백작약→작약, 일당귀→당귀,
   진피→귤피 …) 겹치는 약재가 MAX 합방에서 한 키로 비교됩니다.
   8차의 동의보감·방약합편 50방(1돈 3.75 g)은 이 데이터와 겹치므로 쓰지 않습니다 — 옥천당 기준으로 통일. */
var OKD = window.OKD || [];
var OKH = window.OKD_H || [];
var OKM = {}, OK_CACHE = {}, OK_IDX = null;
OKD.forEach(function(e){ OKM[e.n] = e; });
function okItem(n){ return OKM[n] || null; }
function okHerbs(n){
  if(OK_CACHE[n]) return OK_CACHE[n];
  var e = OKM[n]; if(!e || !e.x) return null;
  var h = {};
  e.x.forEach(function(p){ var k = OKH[p[0]]; if(!k) return; h[k] = (h[k]||0) + p[1]; });
  OK_CACHE[n] = h;
  return h;
}
function okDisp(n){ var e = OKM[n]; return e ? (e.m || e.n) : n; }
function okSrc(n){ var e = OKM[n]; if(!e) return ''; return e.b + (e.c ? ' ' + e.c : '') + (e.k ? ' ' + e.k : ''); }
function okTot(n){ var h = okHerbs(n); if(!h) return 0; var t = 0; for(var k in h) t += h[k]; return Math.round(t*10)/10; }
var DDB = {};    /* 8차 DEB_DB(동의보감·방약합편 50방, 1돈 3.75 g) 자리 — 옥천당 탕제로 대체했습니다 */
var DALIAS = {};
function habHerbDB(n){ return null; }
function habIsDeb(n){ return !HDB[n] && !!OKM[n]; }
function habSrcOf(n){ return OKM[n] ? okSrc(n) : '중경방'; }
var HAB_ROLE = __dxInert;

function habHas(n){ return !!(HDB[n] || OKM[n]); }
function habCanon(n){ return null; }
function habIsPo(n){ return null; }
function habIsBaek(n){ return null; }

/* 처방 하나 + 배수 → 약재·용량 (표준 합방기 parseSingleToken 과 같은 규칙) */
function habHerbsOf(n, m){ return null; }

/* 여러 블록 합치기 — 표준 합방기와 같이 중복 약재는 큰 용량(최대값)을 쓴다 */
function habMix(blocks){ return null; }
/* 중경 원전 10일분 첩수 — 14미 이하 1.0 · 15~19미 0.75 · 20미 이상 0.5, 체중 45kg 기준 */
function habChub(days, count, wt){ return null; }
function hbR1(x){ return Math.round((x||0)*10)/10; }

/* ── 상태 ── */
function habState(){
  if(!S.meta.hab || typeof S.meta.hab!=='object'){
    S.meta.hab = {blk:{}, rm:{}, seq:0, days:'10', wt:'', cc:'80', chub:'', memo:'', calc:null, q:''};
  }
  var st = S.meta.hab;
  if(!st.blk) st.blk = {};
  if(!st.rm) st.rm = {};
  if(!st.seq) st.seq = 0;
  if(st.days===undefined) st.days = '10';
  return st;
}
/* 지금 판정에서 블록 초안 — 與는 규칙이 함께 쓰라고 한 처방, 主는 변증 1순위 */
function habRecs(a){ return null; }
function habBlocks(a){ return null; }
function habList(st){ return null; }
function habOn(st){ return null; }
function habSig(on){ return null; }
function habDirty(){ var st = habState(); if(st.calc) st.calc.sig = '__dirty'; }
function hbLab(b){ return null; }
function habAdd(n, role, why){ return null; }

/* ═══ ⭐ 내 상용방 — 원장님 개인 상용 처방 ═══════════════════════════════
   각 원장님이 자기만의 자주 쓰는 처방 조합(합방 세트)이나 직접 만든 약재·용량
   조성을 이 기기에 등록해 두고, 토글 그리드에서 다른 처방과 똑같이 한 번 눌러
   켜고 끕니다. 저장은 이 기기의 localStorage('gaonjari_dx_custom_rx_v1')에만
   하고, 환자 기록(gaonjari_dx_patients_v4 / _enc_v1)과는 다른 칸이라 환자 암호화·
   내보내기·가져오기와 섞이지 않습니다.
   ═══════════════════════════════════════════════════════════════════ */
var CUS_KEY = 'gaonjari_dx_custom_rx_v1';
var CUS = {v:1, list:[]};
var CUS_LOADED = false;
var CUS_ON = {};      /* 지금 켜 둔 상용방 {id:{marks:{처방이름:{m,created}}}} — 등록은 남고 켜짐은 새로고침에 꺼집니다 */
var CUS_UI = null;    /* 등록·수정 중인 초안 */
var CUS_HERBSET = null;

function cusLoad(){
  if(CUS_LOADED) return CUS;
  CUS_LOADED = true;
  try{
    var o = JSON.parse(localStorage.getItem(CUS_KEY)||'null');
    if(o && Array.isArray(o.list)){
      CUS.list = o.list.map(function(x, i){
        if(!x || !x.name) return null;
        return {
          id: x.id || ('c'+i+'_'+Math.random().toString(36).slice(2,6)),
          name: String(x.name).slice(0,40),
          kind: x.kind==='herb' ? 'herb' : 'rx',
          rx: String(x.rx||''),
          herbs: String(x.herbs||''),
          note: String(x.note||'').slice(0,200),
          alias: String(x.alias||'').slice(0,160),
          at: x.at || ''
        };
      }).filter(Boolean);
    }
  }catch(e){ CUS.list = []; }
  return CUS;
}
/* 별칭 — “시모당작불면”처럼 다른 이름으로 물어도 같은 상용방을 찾게 합니다 */
function cusAliasOf(c){
  if(!c) return [];
  return String(c.alias||'').split('|').map(function(s){ return s.trim(); }).filter(Boolean);
}
function cusSave(){
  try{ localStorage.setItem(CUS_KEY, JSON.stringify({v:1, list:CUS.list})); RXQ_IDX = null; syAuto(); return true; }
  catch(e){ toast('상용방을 저장하지 못했습니다 — 이 브라우저의 저장 공간을 확인해 주십시오'); return false; }
}
function cusById(id){
  cusLoad();
  for(var i=0;i<CUS.list.length;i++) if(CUS.list[i].id===id) return CUS.list[i];
  return null;
}
function cusNewId(){ return 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,5); }
/* 약재·용량 문자열 — '황기 12, 당귀 8' 꼴을 읽습니다 */
function cusHerbParse(text){
  var res = {}, order = [], bad = [];
  String(text||'').split(/[,\n;\/·，、]+/).forEach(function(chunk){
    chunk = chunk.trim(); if(!chunk) return;
    var mm = chunk.match(/^(.+?)\s*([0-9]+(?:\.[0-9]+)?)\s*(?:g|그램|錢|钱)?$/i);
    if(!mm){ bad.push(chunk); return; }
    var h = mm[1].trim(), v = parseFloat(mm[2]);
    if(!h || !(v>0)){ bad.push(chunk); return; }
    if(!(h in res)){ res[h] = 0; order.push(h); }
    res[h] = Math.round((res[h]+v)*100)/100;
  });
  return {herbs:res, order:order, bad:bad};
}
/* 표준 합방기 549처방과 옥천당 탕제에 나오는 약재 이름 — 오타를 짚어 주려고 모아 둡니다 */
function cusHerbSet(){
  if(CUS_HERBSET) return CUS_HERBSET;
  var s = {};
  Object.keys(HDB||{}).forEach(function(n){
    var h = HDB[n]||{};
    Object.keys(h).forEach(function(k){ s[k] = 1; });
  });
  OKH.forEach(function(k){ s[k] = 1; });
  CUS_HERBSET = s;
  return s;
}
function cusMatchName(t){
  cusLoad();
  var q = String(t||'').replace(/^⭐\s*/,'').trim();
  if(!q) return null;
  var q2 = q.replace(/\s+/g,'');
  for(var i=0;i<CUS.list.length;i++){
    var c = CUS.list[i];
    if(c.name===q || c.name.replace(/\s+/g,'')===q2) return c;
  }
  for(var j=0;j<CUS.list.length;j++){
    var c2 = CUS.list[j], al = cusAliasOf(c2);
    for(var k=0;k<al.length;k++){
      if(al[k]===q || al[k].replace(/\s+/g,'')===q2) return c2;
    }
  }
  return null;
}
/* 처방 조합 문자열 — 처방 입력칸과 같은 규칙으로 나눕니다 */
function cusTokens(text){
  var out = [];
  String(text||'').split(/[,\n;\/·，、]+/).forEach(function(chunk){
    chunk = chunk.trim(); if(!chunk) return;
    var cc = cusMatchName(chunk);
    if(cc){ out.push({cus:cc}); return; }
    var mm = chunk.match(/^(.+?)\s*[*xX×]?\s*(\d+)\s*배?$/);
    if(mm && mm[1].indexOf(' ')<=0) out.push({t:mm[1].trim(), m:Math.min(4, Math.max(1, parseInt(mm[2],10)||1))});
    else chunk.split(/\s+/).forEach(function(x){ if(x) out.push({t:x, m:1}); });
  });
  return out;
}
function cusIsOn(id){ return !!CUS_ON[id]; }
function cusOnCustoms(){
  cusLoad();
  return CUS.list.filter(function(c){ return !!CUS_ON[c.id]; });
}
/* 상용방을 켜면 그 조합·배수 그대로 처방 블록을 켭니다(처방형) */
function cusOn(id){
  var c = cusById(id); if(!c) return false;
  var st = habState(), marks = {};
  if(c.kind==='rx'){
    cusTokens(c.rx).forEach(function(it){
      if(!it.t) return;
      var n = habRxResolve(it.t); if(!n) return;
      var b = habFindBlk(st, n);
      if(!b){
        st.blk[n] = {n:n, m:it.m, on:true, role:'宜', why:'상용방 · '+c.name, u:1, ord:(st.seq=(st.seq||0)+1)};
        delete st.rm[n]; b = st.blk[n];
        b.cus = id;
        marks[b.n] = {m:it.m, created:1};
      }else{
        b.on = true; b.u = 1; b.m = it.m; b.cus = id;
        marks[b.n] = {m:it.m, created:0};
      }
    });
  }
  CUS_ON[id] = {marks:marks};
  return true;
}
function cusOff(id){
  var st = habState(), rec = CUS_ON[id], marks = (rec && rec.marks) || {};
  Object.keys(marks).forEach(function(n){
    var b = habFindBlk(st, n) || st.blk[n];
    if(!b || b.cus!==id) return;
    delete b.cus;
    if(marks[n].created) delete st.blk[n];
    else { b.on = false; b.u = 1; }
  });
  delete CUS_ON[id];
}
/* 상용방의 처방이 모두 켜져 있는가 — 하나라도 끄면 입력칸에는 개별 처방으로 보입니다 */
function cusFullyOn(id){
  var rec = CUS_ON[id]; if(!rec) return false;
  var c = cusById(id); if(!c || c.kind==='herb') return true;
  var st = habState(), ks = Object.keys(rec.marks||{});
  if(!ks.length) return true;
  return ks.every(function(n){ var b = habFindBlk(st, n) || st.blk[n]; return !!(b && b.on); });
}
/* 약재 직접 조성형 상용방이 지금 더하는 약재 */
function cusHerbsActive(){
  var out = {herbs:{}, order:[], labels:[]};
  cusOnCustoms().forEach(function(c){
    if(c.kind!=='herb') return;
    var p = cusHerbParse(c.herbs);
    p.order.forEach(function(k){
      if(!(k in out.herbs)){ out.herbs[k] = 0; out.order.push(k); }
      out.herbs[k] = Math.round((out.herbs[k]+p.herbs[k])*100)/100;   /* 직접 조성은 가미 — 서로 더한다 */
    });
    out.labels.push(c.name);
  });
  return out;
}
function cusSig(){
  return cusOnCustoms().map(function(c){
    return c.id+':'+(c.kind==='herb' ? c.herbs.replace(/\s+/g,'') : c.rx.replace(/\s+/g,''));
  }).join('+');
}
function cusToggle(id){
  cusLoad();
  if(CUS_ON[id]) cusOff(id); else cusOn(id);
  habTouch(); renderResults();
}
function cusBlur(){
  /* 확인창을 닫은 뒤 포커스가 결과 칸 안 버튼에 남아 있으면, 결과 칸을 다시 그릴 때
     브라우저가 노드를 옮기며 NotFoundError를 낼 수 있습니다. 먼저 포커스를 뽑습니다. */
  try{ if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); }catch(e){}
}
function cusEdit(id){
  var c = cusById(id); if(!c) return;
  CUS_UI = {id:c.id, name:c.name, kind:c.kind, rx:c.rx, herbs:c.herbs, note:c.note||''};
  renderResults();
  setTimeout(function(){ var el = document.getElementById('cus-name'); if(el){ el.focus(); try{ el.setSelectionRange(el.value.length, el.value.length); }catch(e){} } }, 40);
}
function cusDelete(id, btn){
  cusLoad();
  var c = cusById(id); if(!c) return;
  if(!window.__GAON_MINI){
    if(!confirm('상용방 「'+c.name+'」을 이 기기에서 지울까요?\n환자 기록과는 상관없고, 등록만 지워집니다.')) return;
  } else if(btn && btn.getAttribute('data-armed') !== '1'){
    /* 미니앱은 confirm() 창이 뜨지 않습니다 — 버튼을 한 번 더 누르면 지우는 방식으로 */
    btn.setAttribute('data-armed', '1');
    if(btn.id === 'cus-del2') btn.textContent = '정말 지울까요?';
    else btn.style.color = 'var(--warn)';
    toast('한 번 더 누르면 「'+c.name+'」 등록을 지웁니다');
    setTimeout(function(){
      try{
        if(btn.getAttribute('data-armed') === '1'){
          btn.setAttribute('data-armed', ''); btn.style.color = '';
          if(btn.id === 'cus-del2') btn.textContent = '삭제';
        }
      }catch(e){}
    }, 5000);
    return;
  }
  cusBlur();
  if(CUS_ON[id]) cusOff(id);
  CUS.list = CUS.list.filter(function(x){ return x.id!==id; });
  if(CUS_UI && CUS_UI.id===id) CUS_UI = null;
  cusSave(); habTouch(); renderResults(); toast('상용방을 지웠습니다');
}
function cusNowText(){
  var st = habState(), arr = [];
  habOn(st).forEach(function(b){ arr.push(hbLab(b)); });   /* 상용방으로 켜진 처방도 그대로 담아 새 상용방에 쓸 수 있게 */
  return arr.join(', ');
}
/* 등록·수정 저장 — 이름은 필수, 처방형은 549방에서 찾은 이름만, 약재형은 약재+용량만 */
function cusSaveForm(){
  var f = CUS_UI; if(!f) return;
  var name = String(f.name||'').trim();
  if(!name){
    toast('상용방 이름을 넣어 주십시오');
    var el = document.getElementById('cus-name'); if(el) el.focus();
    return;
  }
  var rec;
  if(f.kind==='herb'){
    var p = cusHerbParse(f.herbs);
    if(!p.order.length){ toast('약재와 용량을 넣어 주십시오 — 예: 황기 12, 당귀 8'); return; }
    rec = {kind:'herb', rx:'', herbs:p.order.map(function(k){ return k+' '+p.herbs[k]; }).join(', ')};
  }else{
    var ok = [];
    cusTokens(f.rx).forEach(function(it){
      if(it.cus) return;
      var n = habRxResolve(it.t);
      if(n) ok.push({n:n, m:it.m});
    });
    if(!ok.length){ toast('처방 이름을 표준 합방기 549방에서 찾지 못했습니다'); return; }
    rec = {kind:'rx', rx: ok.map(function(x){ return x.n+(x.m>1?x.m:''); }).join(', '), herbs:''};
  }
  rec.note = String(f.note||'').slice(0,120);
  var same = CUS.list.filter(function(c){ return c.name===name && c.id!==f.id; })[0];
  if(same){
    if(!confirm('같은 이름 「'+name+'」의 상용방이 있습니다. 이 내용으로 바꿀까요?')) return;
    cusBlur();
    same.kind = rec.kind; same.rx = rec.rx; same.herbs = rec.herbs; same.note = rec.note; same.at = new Date().toISOString();
    var wasOn = !!CUS_ON[same.id];
    if(wasOn){ cusOff(same.id); cusOn(same.id); }
    CUS_UI = null; cusSave(); habTouch(); renderResults();
    toast('상용방 「'+name+'」을 바꿨습니다');
    return;
  }
  var id = f.id || cusNewId();
  var c0 = cusById(f.id);
  if(c0){
    var on0 = !!CUS_ON[c0.id];
    if(on0) cusOff(c0.id);
    c0.name = name; c0.kind = rec.kind; c0.rx = rec.rx; c0.herbs = rec.herbs; c0.note = rec.note; c0.at = new Date().toISOString();
    if(on0) cusOn(c0.id);
  }else{
    CUS.list.push({id:id, name:name, kind:rec.kind, rx:rec.rx, herbs:rec.herbs, note:rec.note, alias:'', at:new Date().toISOString()});
  }
  CUS_UI = null; cusSave(); habTouch(); renderResults();
  toast((c0 ? '상용방을 고쳤습니다 — ' : '상용방을 등록했습니다 — ') + name);
}
/* 화면 */
function cusPrevHTML(f){
  f = f || CUS_UI || {};
  if(f.kind==='herb'){
    var p = cusHerbParse(f.herbs);
    if(!p.order.length) return '<span class="hab-cusph">약재와 용량을 넣으면 여기서 확인합니다 — 예: 황기 12, 당귀 8, 백출 8</span>';
    var set = cusHerbSet(), tot = 0;
    p.order.forEach(function(k){ tot += p.herbs[k]; });
    var h = '<div class="hab-cusres"><b>'+p.order.length+'미 · 1첩 '+(Math.round(tot*10)/10)+'g</b> '+
      p.order.map(function(k){ return '<span class="hab-cusherb'+(set[k]?'':' unk')+'">'+esc(k)+' '+p.herbs[k]+'g</span>'; }).join(' ');
    if(p.bad.length) h += '<div class="hab-cusbad">읽지 못한 칸 — '+p.bad.slice(0,4).map(esc).join(', ')+'</div>';
    var unk = p.order.filter(function(k){ return !set[k]; });
    if(unk.length) h += '<div class="hab-cusbad">표준 합방기에 없는 약재 이름 — '+unk.slice(0,4).map(esc).join(', ')+' (그대로 넣습니다)</div>';
    return h+'</div>';
  }
  var toks = cusTokens(f.rx), ok = [], bad = [];
  toks.forEach(function(it){
    if(it.cus){ bad.push('⭐'+it.cus.name); return; }
    var n = habRxResolve(it.t);
    if(n) ok.push(n+(it.m>1?it.m:''));
    else bad.push(it.t);
  });
  if(!toks.length) return '<span class="hab-cusph">처방 이름을 넣으면 여기서 확인합니다 — 예: 시함박, 계령, 포방기2</span>';
  var h2 = '<div class="hab-cusres"><b>'+ok.length+'방</b> '+(ok.length?'<span class="hab-cusok">'+ok.map(esc).join(' · ')+'</span>':'');
  if(bad.length) h2 += '<div class="hab-cusbad">찾지 못한 이름 — '+bad.slice(0,4).map(esc).join(', ')+(toks.some(function(x){ return x.cus; })?' (상용방 안에 다른 상용방은 넣지 않습니다)':'')+'</div>';
  return h2+'</div>';
}
function cusChipHTML(c){
  var on = !!CUS_ON[c.id];
  var cnt = '';
  if(c.kind==='herb'){
    var p = cusHerbParse(c.herbs);
    if(p.order.length) cnt = '<em>'+p.order.length+'미</em>';
  }
  var t = (c.kind==='herb' ? '직접 조성 — '+c.herbs : c.rx) + ' · 눌러서 ' + (on?'끄기':'켜기');
  return '<span class="hab-cuswrap">'+
    '<button type="button" class="hab-chip hab-cuschip'+(on?' on':'')+'" data-hab-cus="'+esc(c.id)+'" aria-pressed="'+(on?'true':'false')+'" title="'+esc(t)+'">'+
      (on?'<i>✓</i>':'<b class="cusstar">⭐</b>')+esc(c.name)+(on?cnt:'')+'</button>'+
    '<button type="button" class="hab-cusedit" data-hab-cusedit="'+esc(c.id)+'" title="'+esc(c.name)+' 수정" aria-label="수정">✎</button>'+
    '<button type="button" class="hab-cusdel" data-hab-cusdel="'+esc(c.id)+'" title="'+esc(c.name)+' 삭제" aria-label="삭제">✕</button>'+
  '</span>';
}
function cusFormHTML(){
  var f = CUS_UI; if(!f) return '';
  var isEdit = !!f.id && !!cusById(f.id);
  var h = '<div class="hab-cusform" id="hab-cusform">';
  h += '<div class="hab-cusfhd"><b>'+(isEdit?'상용방 수정':'새 상용방')+'</b><span>이 기기에만 저장됩니다 · 환자 기록과 섞이지 않습니다</span></div>';
  h += '<label class="hab-cusf"><span>이름</span><input class="inp" id="cus-name" maxlength="40" autocomplete="off" placeholder="예: 소화불량 기본 · 감기 초기" value="'+esc(f.name||'')+'"></label>';
  h += '<div class="hab-custabs">'+
    '<button type="button" class="hab-custab'+(f.kind!=='herb'?' on':'')+'" data-cus-kind="rx">처방 조합</button>'+
    '<button type="button" class="hab-custab'+(f.kind==='herb'?' on':'')+'" data-cus-kind="herb">약재 직접</button>'+
  '</div>';
  if(f.kind==='herb'){
    h += '<label class="hab-cusf"><span>약재·용량</span><textarea class="inp" id="cus-herbs" rows="2" placeholder="예: 황기 12, 당귀 8, 백출 8">'+esc(f.herbs||'')+'</textarea></label>';
  }else{
    h += '<label class="hab-cusf"><span>처방</span><input class="inp" id="cus-rx" autocomplete="off" spellcheck="false" placeholder="예: 시함박, 계령, 포방기2" value="'+esc(f.rx||'')+'"></label>';
    h += '<div class="hab-cusnow"><button type="button" class="btn mini" id="cus-now">지금 켜진 조합 넣기</button><i>지금 토글에 켜 둔 처방을 배수까지 그대로 담습니다</i></div>';
  }
  h += '<div class="hab-cusprev" id="cus-prev">'+cusPrevHTML(f)+'</div>';
  h += '<label class="hab-cusf"><span>메모·적응증 <span class="k">선택</span></span><input class="inp" id="cus-note" maxlength="120" autocomplete="off" placeholder="예: 불면 · 흉부 거안 강할 때" value="'+esc(f.note||'')+'"></label>';
  h += '<div class="hab-cusacts">'+
    '<button type="button" class="btn primary mini" id="cus-save">'+(isEdit?'저장':'등록')+'</button>'+
    '<button type="button" class="btn mini" id="cus-cancel">취소</button>'+
    (isEdit?'<button type="button" class="btn mini" id="cus-del2">삭제</button>':'')+
  '</div>';
  h += '</div>';
  return h;
}
function cusHTML(){
  cusLoad();
  var h = '<div class="hab-grow hab-cusrow" id="hab-cus">';
  h += '<div class="hab-glab"><b>⭐ 내 상용방</b><i>개인</i></div>';
  h += '<div class="hab-gchips">';
  if(!CUS.list.length) h += '<span class="hab-cusempty">자주 쓰는 조합을 등록해 두면 여기서 한 번에 켜고 끕니다.</span>';
  CUS.list.forEach(function(c){ h += cusChipHTML(c); });
  h += '<button type="button" class="hab-cusadd" id="hab-cus-add">+ 상용방 등록</button>';
  h += '</div></div>';
  h += cusFormHTML();
  return h;
}

/* ── 화면 ── */
/* OK차트식 처방 토글 그리드 — 표준 합방기 549방 가운데 빈출 처방을 분류별로 모았습니다.
   버튼을 누르면 바로 켜지고, 다시 누르면 꺼집니다. 켜진 것은 아래 '고른 처방'과
   '처방 입력' 칸에 그대로 모여 약재량·조제지에 바로 반영됩니다. */
var HAB_GRID = __dxInert;

/* 약재 구성 서명 — 이름이 달라도 같은 처방이면 같은 블록으로 봅니다(계령=계지복령환 중복 블록 방지) */
var HAB_SIGC = {};
function habSig1(n){
  if(HAB_SIGC[n]!==undefined) return HAB_SIGC[n];
  var h = habHerbsOf(n, 1);
  var c = h ? h.order.map(function(k){ return k+':'+h.herbs[k]; }).sort().join(',') : '';
  HAB_SIGC[n] = c;
  return c;
}
function habFindBlk(st, n){
  if(st.blk[n]) return st.blk[n];
  var s = habSig1(n); if(!s) return null;
  var ks = Object.keys(st.blk);
  for(var i=0;i<ks.length;i++){ if(habSig1(ks[i])===s) return st.blk[ks[i]]; }
  return null;
}
function habChipHTML(st, n){
  var b = habFindBlk(st, n), on = !!(b && b.on), m = b ? (b.m||1) : 1;
  var p = null; try{ p = presOf(n); }catch(e){}
  var t = (p && p.han ? p.han+' — ' : '') + (on ? '눌러서 빼기' : '눌러서 넣기');
  return '<button type="button" class="hab-chip'+(on?' on':'')+'" data-hab-chip="'+esc(n)+'" aria-pressed="'+(on?'true':'false')+'" title="'+esc(t)+'">'+
    (on?'<i>✓</i>':'')+esc(n)+(on && m>1 ? '<em>×'+m+'</em>' : '')+'</button>';
}
function habGridHTML(st){ return null; }

/* 처방 입력 — 토글과 같은 값을 보여 주고, 고쳐서 Enter 치면 그대로 맞춥니다 */
function habRxText(on){ return null; }
function habRxResolve(tok){ return null; }
function habRxApply(text){ return null; }

function habBlockHTML(b){
  var r = HAB_ROLE[b.role] || HAB_ROLE['宜'];
  var h = '<div class="hab-blk'+(b.on?'':' off')+'" data-hab-n="'+esc(b.n)+'">';
  h += '<div class="hab-top">';
  h += '<button type="button" class="hab-tg" data-hab-tg="'+esc(b.n)+'" aria-pressed="'+(b.on?'true':'false')+'" title="눌러서 빼거나 더하기">'+(b.on?'✓':'−')+'</button>';
  h += '<span class="hab-role r-'+r.cls+'">'+b.role+'</span>';
  var oe = OKM[b.n], onm = oe ? okDisp(b.n) : b.n, ometa = '';
  if(oe){
    ometa = '<span class="hab-src">'+esc((oe.j?oe.j+' · ':'') + okSrc(b.n))+'</span>'+
            '<span class="hab-srcd">'+((oe.x&&oe.x.length)||0)+'미 · 1첩 '+okTot(b.n)+'g'+(oe.w?' · <b>용량 확인</b>':'')+'</span>';
  }
  h += '<div class="hab-nm"><b>'+esc(onm)+'</b>'+(b.why?'<span class="hab-why">'+esc(b.why)+'</span>':'')+ometa+'</div>';
  h += '<button type="button" class="hab-del" data-hab-del="'+esc(b.n)+'" title="목록에서 지우기">✕</button>';
  h += '</div>';
  if(b.on){
    var spKind = habIsPo(b.n) ? '방기만' : habIsBaek(b.n) ? '석고·지모만' : '';
    var special = spKind ? (b.m>1 ? spKind+' ×'+b.m : spKind) : '';
    h += '<div class="hab-mrow"><span class="hab-mlb">배수</span>';
    [1,2,3,4].forEach(function(m){
      h += '<button type="button" class="hab-mb'+(b.m===m?' on':'')+'" data-hab-m="'+m+'" data-hab-nm="'+esc(b.n)+'">×'+m+'</button>';
    });
    h += special ? '<span class="hab-sp">'+special+'</span>' : '';
    h += '</div>';
  }
  h += '</div>';
  return h;
}

function habCard(a){ return null; }

/* 처방 제안·문의 상자 — 앱 안의 소견·고전사전·고전자료만으로 답합니다(외부 API 없음) */
function habAskHTML(a, st){ return null; }


/* 255방·합방기 DB 검색 */
function habNameList(){ return null; }
var HAB_NAMES = null;
/* 옥천당 탕제 찾기 — 처방명·한자명·출전(처방집)·목차·코드 어느 것으로든 맞춥니다 */
function okText(e){
  if(e.__t) return e.__t;
  e.__t = (e.m || e.n || '') + ' ' + (e.b||'') + ' ' + (e.c||'') + ' ' + (e.k||'') + ' ' + (e.j||'') + (e.o ? ' ' + e.o.join(' ') : '');
  return e.__t;
}
function okAll(hay, q){
  var parts = q.split(/\s+/); var n = 0;
  for(var i=0;i<parts.length;i++){
    var p = parts[i].replace(/[()（）]/g, '');
    if(!p) continue;
    if(hay.indexOf(p) < 0) return false;
    n++;
  }
  return n > 0;
}
function okSearch(q, limit){
  q = String(q||'').trim();
  if(!q) return [];
  var qq = q.replace(/\s+/g, '');
  var out = [];
  for(var i=0;i<OKD.length;i++){
    var e = OKD[i], nm = e.m || e.n, sc = 0;
    if(e.n === q || nm === q) sc = 100;
    else if(nm.indexOf(q) === 0 || e.n.indexOf(qq) === 0) sc = 90;
    else if(e.k && e.k === q) sc = 86;
    else if(nm.indexOf(q) >= 0 || e.n.indexOf(qq) >= 0) sc = 70;
    else if(e.j && e.j.indexOf(q) >= 0) sc = 62;
    else if(okAll(okText(e), q)) sc = 45;
    if(sc) out.push([sc, i]);
  }
  out.sort(function(a,b){ return b[0]-a[0] || (a[1]-b[1]); });
  return out.slice(0, limit || 10).map(function(x){ return OKD[x[1]]; });
}
function okHitHTML(e){
  var disp = e.m || e.n, han = e.j || '', src = (e.b||'') + (e.c ? ' ' + e.c : '') + (e.k ? ' ' + e.k : '');
  var n = (e.x && e.x.length) || 0, t = okTot(e.n);
  return '<button type="button" class="hab-qb ok" data-hab-add="'+esc(e.n)+'">'+
    '<b>'+esc(disp)+'</b>'+(han?' <small>'+esc(han)+'</small>':'')+
    '<i>'+esc(src)+'</i>'+
    '<em>'+n+'미 '+(t>0?(Math.round(t*10)/10)+'g':'')+(e.w?' · 용량 확인':'')+'</em></button>';
}
function habQSuggestHTML(q){ return null; }

/* ── 계산 결과 · 조제지 ── */
function habLastCalc(){
  var st = habState();
  if(!st.calc) return null;
  var on = habOn(st);
  if(habSig(on) !== st.calc.sig) return null;
  return st.calc;
}
function habResultHTML(st){ return null; }
function habSheetHTML(c, screen){ return null; }

/* ══════════════════════════════════════════════════════════════
   주의 약재 경고 — 합방 결과 맨 위 배지 (2026-11-30)
   마황·부자·대황·세신·반하·감초 등 용량·체질 주의 약재가 들어가거나
   1일 기준 권장 상한에 가까우면 바로 보이게 띄웁니다.
   1일량 = 1첩량 × (첩수 ÷ 일수) — 10일 10첩이면 1첩 = 1일입니다.
   ══════════════════════════════════════════════════════════════ */
function habWarns(c){ return null; }
function habWarnHTML(c){ return null; }

/* ══════════════════════════════════════════════════════════════
   환자용 복약지도·생활관리 — 확정된 합방에서 한 번에 만듭니다 (2026-11-30)
   · 처방 구성과 변증(한열·수독·담음·허실)에 맞춰 복용법·주의 음식·특이 안내를 자동으로
   · 카톡 복붙용 순수 텍스트 / 환자용 A4 인쇄
   ══════════════════════════════════════════════════════════════ */
function medNoteData(){ return null; }
function medNoteText(){ return null; }
function medNoteHTML(){ return null; }
function openMedNote(){ return null; }
function medNotePrint(){
  var sh = document.getElementById('sheet-mednote');
  if(!sh || sh.hidden) return;
  document.body.classList.add('med-print');
  setTimeout(function(){ window.print(); }, 80);
  setTimeout(function(){ document.body.classList.remove('med-print'); }, 8000);
}
if(!window.__medAfterPrint){
  window.__medAfterPrint = 1;
  window.addEventListener('afterprint', function(){ document.body.classList.remove('med-print'); });
}

/* ── 계산 — 토글·배수·조건이 바뀌면 바로 다시 계산해 조제지에 반영합니다 ── */
function habCalcNow(){ return null; }
function habTouch(){ return null; }
function habApply(){ return null; }
function habPrint(){
  var c = habLastCalc();
  if(!c){ toast('먼저 [확인 · 합방기 적용]을 눌러 주십시오'); return; }
  document.body.classList.add('hab-print');
  setTimeout(function(){ window.print(); }, 80);
  setTimeout(function(){ document.body.classList.remove('hab-print'); }, 8000);
}
if(!window.__habAfterPrint){
  window.__habAfterPrint = 1;
  window.addEventListener('afterprint', function(){ document.body.classList.remove('hab-print'); });
}

/* ── 경과 변화별 처방 계획 ── */
function habPlans(a, on){ return null; }
function hbbPo(m){ return 8*m; }    /* 포방기 1첩 방기 = 네 방 중 큰 값 8g × 배수(중복은 큰 용량) */

function habPlanCard(a){ return null; }

/* ═══════════════════════════════════════════════════════════════
   7차 — 처방 제안·문의 (2026-11-30)
   · 외부 API·유료 키 없이, 앱 안의 소견(S) · 고전사전 255방 사전(PRES)
     · 고전자료 90편 색인(occ·nt·cs·case·trap) · 확정 임상 규칙으로 답합니다.
   · ① 적응·복진 확증 ② 지금 소견과의 궁합 ③ 금기·함정·합방 변화
   ═══════════════════════════════════════════════════════════════ */
var HAB_EVI = __dxInert;

function habEvi(n){ return null; }
function habF(n){ return null; }
function habTraps(n){ return null; }
function habCut(s, n){ s = String(s||''); return s.length > n ? s.slice(0, n) + '…' : s; }
function habAskClean(q){ return String(q||'').replace(/[?？!！~。.,、]/g, ' ').replace(/\s+/g, ' ').trim(); }

/* 질문에서 처방 이름 찾기 — 긴 이름 우선, 겹치는 짧은 이름은 버립니다 */
function habAskNames(q){ return null; }
function habAskMult(q, n){ return null; }

/* 지금 소견 한 줄 */
function habAskStateLine(a){ return null; }

/* ② 궁합 — 복탄력 밴드·육경·복진 지표·설맥·증상을 처방 근거와 견줍니다 */
function habAskFit(n, a){ return null; }

/* ③ 금기·함정 · 합방 변화 */
function habAskRules(n, a, m){ return null; }
function habAskCombo(n, m){ return null; }
function habAskSwap(fromN, toN){ return null; }

/* ①~③ 묶음 */
function habRowHTML(r){ return '<li class="' + r[0] + '">' + esc(r[1]) + '</li>'; }
function habAnswerHTML(q, a){ return null; }

/* 처방 이름을 못 찾았을 때 — 지금 조합을 정리하거나 가까운 이름을 제안 */
function habAskNear(q){
  if(!HAB_NAMES) HAB_NAMES = habNameList();
  var qq = String(q).replace(/[^가-힣]/g, '');
  var best = [];
  HAB_NAMES.forEach(function(x){
    var n = x.n, L = 0;
    for(var i = 0; i < qq.length; i++){
      for(var j = qq.length - i; j >= 2; j--){
        if(n.indexOf(qq.slice(i, i + j)) >= 0){ L = j; break; }
      }
      if(L) break;
    }
    if(L >= 2) best.push({n:n, L:L});
  });
  best.sort(function(a,b){ return b.L - a.L || a.n.length - b.n.length; });
  return best.slice(0,4);
}
function habAskNoName(q, a){
  var on = habOn(habState());
  var gen = /지금|현재|조합|전체|처방/.test(q);
  var h = '<div class="aa"><div class="aa-h"><b>' + (gen ? '지금 조합' : '처방 이름 확인') + '</b><span>' + esc(habAskStateLine(a)) +
    '</span><em class="aa-v ' + (on.length ? 'ok' : 'hold') + '">' + (on.length ? on.length + '방' : '비어 있음') + '</em></div>';
  if(!on.length){
    h += '<div class="aa-lead">아직 켜진 처방이 없습니다. 위 그리드에서 처방을 누르거나, 처방 이름을 넣어 물으십시오 — 예) “백인은 어때?”</div>';
  } else {
    var mix = habMix(on);
    h += '<div class="aa-lead">' + esc(on.map(hbLab).join(' · ')) + ' — ' + on.length + '방</div>';
    h += '<div class="aa-s"><h4>지금 조합 점검</h4><ul class="aa-rows">';
    h += '<li class="info">' + mix.count + '미 · 1첩 ' + mix.total.toFixed(1) + 'g · 중복 약재는 큰 용량(최대값)을 썼습니다.</li>';
    on.forEach(function(b){
      var t = habTraps(b.n)[0];
      if(t) h += '<li class="warn">' + esc(b.n) + ' — ' + esc(t) + '</li>';
    });
    var ch = habChub(parseInt(habState().days, 10) || 10, mix.count, parseFloat(S.pt.wt) || 45);
    h += '<li class="info">10일분 첩수 ' + ch.chub + '첩 (' + ch.rule + ').</li>';
    if(a.sihoWarn) h += '<li class="warn">' + esc(a.sihoWarn.names.join('·')) + '이(가) 후보에 있는데 흉협고만이 확인되지 않았습니다 — 시호제 전 확인 필수.</li>';
    h += '</ul></div>';
  }
  if(!gen){
    var near = habAskNear(q);
    if(near.length) h += '<div class="aa-s"><h4>이 이름인가요?</h4><div class="aa-near">' +
      near.map(function(x){ return '<button type="button" class="btn mini" data-hab-ask="' + esc(x.n) + '은 어때?">' + esc(x.n) + '</button>'; }).join('') + '</div></div>';
    else h += '<div class="aa-s"><p>『' + esc(q) + '』에 맞는 처방을 고전사전 255방·표준 합방기 549방에서 찾지 못했습니다. 처방 이름을 넣어 다시 물어 주십시오.</p></div>';
  }
  h += '</div>';
  return h;
}

/* ── 이벤트 ── */
function habAskGo(q){
  var st = habState();
  q = String(q||'').trim();
  if(!q){ toast('물어볼 처방이나 조합을 적어 주십시오 — 예: 백인은 어때?'); return; }
  st.ask = q; st.draft = q;
  renderResults();
  setTimeout(function(){ var o = document.getElementById('hab-ask-out'); if(o) o.scrollIntoView({behavior:'smooth',block:'center'}); }, 40);
}
var RX_GOING = false;
function habRxGo(){
  /* Enter로 적용하면 포커스가 남은 입력칸을 결과 칸 다시 그리기가 걷어 내면서
     브라우저가 change 이벤트를 도중에 올려 NotFoundError를 냅니다. 한 번만 처리하고,
     그리기 전에 포커스를 먼저 뺍니다. */
  if(RX_GOING) return;
  RX_GOING = true;
  try{
    var el = document.getElementById('hab-rxtext');
    var v = el ? el.value : '';
    cusBlur();
    var r = habRxApply(v);
    renderResults();
    if(r.bad.length) toast('“'+r.bad.slice(0,3).join(', ')+'” — 표준 합방기에서 찾지 못했습니다');
    else toast('처방 '+r.added+'방을 입력창 그대로 맞췄습니다');
  } finally { RX_GOING = false; }
}

document.addEventListener('click', function(ev){
  var el;
  /* ⭐ 내 상용방 — 켜기·끄기, 등록·수정·삭제 */
  if((el = ev.target.closest('[data-hab-cus]'))){
    cusToggle(el.getAttribute('data-hab-cus'));
    return;
  }
  if((el = ev.target.closest('[data-hab-cusedit]'))){
    cusEdit(el.getAttribute('data-hab-cusedit'));
    return;
  }
  if((el = ev.target.closest('[data-hab-cusdel]'))){
    cusDelete(el.getAttribute('data-hab-cusdel'), el);
    return;
  }
  if(ev.target.closest('#hab-cus-add')){
    CUS_UI = {id:'', name:'', kind:'rx', rx:cusNowText(), herbs:''};
    renderResults();
    setTimeout(function(){ var n = document.getElementById('cus-name'); if(n){ n.focus(); if(!CUS_UI || !CUS_UI.name) try{ n.setSelectionRange(0,0); }catch(e){} } }, 40);
    return;
  }
  if((el = ev.target.closest('[data-cus-kind]'))){
    if(!CUS_UI) return;
    CUS_UI.kind = el.getAttribute('data-cus-kind')==='herb' ? 'herb' : 'rx';
    renderResults();
    return;
  }
  if(ev.target.closest('#cus-now')){
    if(!CUS_UI) return;
    var nowT = cusNowText();
    CUS_UI.rx = nowT;
    var rxEl = document.getElementById('cus-rx'); if(rxEl) rxEl.value = nowT;
    var pv = document.getElementById('cus-prev'); if(pv) pv.innerHTML = cusPrevHTML(CUS_UI);
    if(!nowT) toast('지금 켜 둔 처방이 없습니다 — 처방 이름을 직접 넣어 주십시오');
    return;
  }
  if(ev.target.closest('#cus-save')){ cusSaveForm(); return; }
  if(ev.target.closest('#cus-cancel')){ CUS_UI = null; renderResults(); return; }
  if(ev.target.closest('#cus-del2')){ if(CUS_UI && CUS_UI.id) cusDelete(CUS_UI.id, ev.target.closest('#cus-del2')); return; }
  /* 처방 토글 그리드 · 답변 속 처방 버튼 */
  if((el = ev.target.closest('[data-hab-chip]'))){
    var gst = habState(), gn = el.getAttribute('data-hab-chip');
    var gb = habFindBlk(gst, gn);
    if(gb){ gb.on = !gb.on; gb.u = 1; }
    else if(!habAdd(gn, '宜', '직접 선택')){ toast('표준 합방기에 용량이 없는 처방입니다'); return; }
    habTouch(); renderResults();
    return;
  }
  if((el = ev.target.closest('[data-hab-tg]'))){
    var st = habState(), n = el.getAttribute('data-hab-tg'), b = habFindBlk(st, n) || st.blk[n];
    if(b){ b.on = !b.on; b.u = 1; habTouch(); renderResults(); }
    return;
  }
  if((el = ev.target.closest('[data-hab-m]'))){
    var st2 = habState(), nm = el.getAttribute('data-hab-nm'), m = parseInt(el.getAttribute('data-hab-m'),10)||1;
    var b2 = habFindBlk(st2, nm) || st2.blk[nm];
    if(b2){ b2.m = m; b2.on = true; b2.u = 1; habTouch(); renderResults(); }
    return;
  }
  if((el = ev.target.closest('[data-hab-del]'))){
    var st3 = habState(), n3 = el.getAttribute('data-hab-del');
    delete st3.blk[n3]; st3.rm[n3] = 1; habTouch(); renderResults();
    return;
  }
  if((el = ev.target.closest('[data-hab-add]'))){
    var n4 = el.getAttribute('data-hab-add'), st4 = habState();
    var q = document.getElementById('hab-q');
    st4.q = q ? q.value : '';
    if(habAdd(n4, '宜', '직접 추가')){
      habTouch(); renderResults();
      var q2 = document.getElementById('hab-q');
      if(q2){ q2.focus(); try{ q2.setSelectionRange(q2.value.length, q2.value.length); }catch(e){} }
    }
    return;
  }
  if((el = ev.target.closest('[data-hab-ask]'))){ habAskGo(el.getAttribute('data-hab-ask')); return; }
  if(ev.target.closest('#hab-ask-go')){
    var ai = document.getElementById('hab-ask');
    habAskGo(ai ? ai.value : ''); return;
  }
  if(ev.target.closest('#hab-rxgo')){ habRxGo(); return; }
  if(ev.target.closest('#hab-apply')){ habApply(); return; }
  if(ev.target.closest('#hab-print')){ habPrint(); return; }
  if(ev.target.closest('#hab-mednote')){ openMedNote(); return; }
  if(ev.target.closest('#mn-print')){ medNotePrint(); return; }
  if(ev.target.closest('#mn-copy')){
    var mnT = medNoteText();
    if(!mnT) return;
    var done = function(){ toast('복약지도 문구를 복사했습니다 — 카톡에 그대로 붙여 넣으십시오'); };
    if(navigator.clipboard) navigator.clipboard.writeText(mnT).then(done).catch(function(){ fallbackCopy(mnT); done(); });
    else { fallbackCopy(mnT); done(); }
    return;
  }
  if(ev.target.closest('#hab-reset')){
    var st5 = habState();
    st5.blk = {}; st5.rm = {}; st5.calc = null; st5.chub = ''; st5.q = '';
    CUS_ON = {}; CUS_UI = null;
    habTouch(); renderResults(); toast('추천 블록으로 되돌렸습니다');
    return;
  }
});
document.addEventListener('keydown', function(ev){
  if(ev.key!=='Enter') return;
  var id = ev.target && ev.target.id;
  if(id==='hab-ask'){ ev.preventDefault(); habAskGo(ev.target.value); }
  else if(id==='hab-rxtext'){ ev.preventDefault(); habRxGo(); }
});
document.addEventListener('input', function(ev){
  if(ev.target.id==='hab-q'){
    var st = habState(); st.q = ev.target.value;
    var out = document.getElementById('hab-q-out');
    if(out) out.innerHTML = habQSuggestHTML(ev.target.value);
  }
  if(ev.target.id==='hab-ask'){ habState().draft = ev.target.value; }
  if(ev.target.id && /^rxq-(name|rx|herbs|note)-/.test(ev.target.id)){
    var rid = ev.target.id.replace(/^rxq-(name|rx|herbs|note)-/, '');
    var rt1 = QT.turns.filter(function(x){ return x.id === rid; })[0];
    if(rt1){
      if(ev.target.id.indexOf('rxq-name-') === 0){ rt1.rxq = rt1.rxq || {}; rt1.rxq.draft = ev.target.value; }
      else if(ev.target.id.indexOf('rxq-rx-') === 0) rt1.rxRx = ev.target.value;
      else if(ev.target.id.indexOf('rxq-herbs-') === 0) rt1.rxHerbs = ev.target.value;
      else rt1.rxNote = ev.target.value;
      var pv1 = document.getElementById('rxq-prev-' + rid);
      if(pv1) pv1.innerHTML = rxqFormPrevHTML(rt1);
    }
  }
  if(CUS_UI){
    if(ev.target.id==='cus-name'){ CUS_UI.name = ev.target.value; }
    else if(ev.target.id==='cus-note'){ CUS_UI.note = ev.target.value; }
    else if(ev.target.id==='cus-rx'){
      CUS_UI.rx = ev.target.value;
      var cp = document.getElementById('cus-prev'); if(cp) cp.innerHTML = cusPrevHTML(CUS_UI);
    }
    else if(ev.target.id==='cus-herbs'){
      CUS_UI.herbs = ev.target.value;
      var cp2 = document.getElementById('cus-prev'); if(cp2) cp2.innerHTML = cusPrevHTML(CUS_UI);
    }
  }
});
document.addEventListener('change', function(ev){
  var st = habState(), id = ev.target.id;
  if(id==='hab-days'){ st.days = ev.target.value || '10'; habTouch(); renderResults(); }
  else if(id==='hab-wt'){ st.wt = ev.target.value; habTouch(); renderResults(); }
  else if(id==='hab-chub'){ st.chub = ev.target.value; habTouch(); renderResults(); }
  else if(id==='hab-cc'){ st.cc = ev.target.value; habTouch(); renderResults(); }
  else if(id==='hab-memo'){
    st.memo = ev.target.value; habTouch();
    var rr = document.getElementById('hab-result'); if(rr) rr.innerHTML = habResultHTML(st);
  }
  else if(id==='hab-rxtext'){ habRxGo(); }
});


/* ── 고전사전 255방 사전 연결 ── */
var PRES = __dxInert, PORDER = __dxInert;
var PALIAS = __dxInert;
function presOf(n){ return null; }
function pname(n){ return null; }

/* ── 새로 넣는 처방 (고전사전 255방 가운데 판정에 참여하는 방) ── */
var F4 = __dxInert;
Object.assign(F, F4);

/* 3차까지의 복탄력 밴드 정정 — 고전사전 특집(백인은 복탄 3 이하, 백호는 3 이상) */
if(F['백호가인삼탕']) F['백호가인삼탕'].band = [1,3];
if(F['백호가계지탕']) F['백호가계지탕'].band = [3,5];

/* ── 문진 선택지 보강 ── */
OPT.urine.items.push({v:'백',d:'맑고 흰 소변',p:'소변이 맑고 희다'});
OPT.stool.items.push({v:'농혈',d:'농혈·점액변',p:'변이 끈적하고 피나 고름이 섞인다'});
OPT.stool.items.push({v:'청수',d:'맑은 물 설사(自利淸水)',p:'맑은 물 같은 설사를 한다'});
OPT.vomit = {multi:true,items:[
 {v:'오심',d:'구역·오심',p:'속이 울렁거린다'},
 {v:'구토',d:'구토',p:'먹은 것을 토한다'},
 {v:'트림',d:'트림(噯氣)',p:'트림이 자주 나온다'},
 {v:'기역',d:'기역(음식 냄새 트림)',p:'먹은 음식 냄새가 나는 트림이 난다'}]};
OPT.chest.items.push({v:'정충',d:'심계·정충',p:'가슴이 두근거려 불안하다'});
PULSEL.push({v:'촉',l:'촉(促)'});

/* ── 복진 항목 보강 ── */
ABD.push({g:'흉협',k:'hypoWater',nm:'협하유수기',pg:'고전사전 50쪽',hint:'협하가 뻑뻑하고 물이 걸린 느낌 — 생강물',say:'협하유수기 · 生薑 8g 이상에서 걸림 — 시호·오수유 판정을 가림'});
ABD.push({g:'배꼽·소복',k:'lowerBokdong',nm:'소복 박동(분돈)',pg:'고전사전 2쪽',hint:'아랫배 복대동맥이 두근거림',say:'소복 박동 · 氣從少腹上衝 — 桂枝加桂湯·苓桂甘棗湯'});
ABD_MAP.hypoWater = ABD[ABD.length-2];
ABD_MAP.lowerBokdong = ABD[ABD.length-1];

/* ── 수치 경로 보강 ── */
PATHNUM.add('abd.hypoWater'); PATHNUM.add('abd.lowerBokdong');

/* ═══════════════════════════════════════════════════════════════
   4차 판정 규칙 — 고전사전 255방 · 11-26 확정 기준
   ═══════════════════════════════════════════════════════════════ */
var R4 = __dxInert;
Array.prototype.push.apply(R, R4);

/* ── 수독 스펙트럼 · 함정 경고 ── */
var SUDOK = __dxInert;
function sudokStage(){ return null; }
function trapWarns(a){ return null; }
var SIHO_ALL = __dxInert;

/* ═══════════════════════════════════════════════════════════════
   OK차트 복붙 분석기 — 인적사항·복진·맥·설·증상 자동 인식
   ═══════════════════════════════════════════════════════════════ */
var PULSE_ALL = __dxInert;
var PULSE_HAN = __dxInert;
var ADDR_SIDO = '서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주';
var SYMPT_KW = __dxInert;
var INQ_KW = __dxInert;
var ABD_KW = __dxInert;

function normTxt(t){
  return String(t||'').replace(/\r/g,'').replace(/\u00a0/g,' ')
    .replace(/[：]/g,':').replace(/[－–―]/g,'-').replace(/[ \t]+/g,' ');
}
function sevFrom(tail){
  var m = tail.match(/^\s*[:：]?\s*([0-5])\s*(?:점|도)?/);
  if(m) return Number(m[1]);
  var p = tail.match(/^\s*[:：]?\s*\(\s*(\+{1,4})\s*\)/);
  if(p) return Math.min(5, p[1].length + 1);
  if(/^\s*[:：]?\s*(?:아주\s*강|강함|강)/.test(tail)) return 4;
  if(/^\s*[:：]?\s*(?:중등|중)/.test(tail)) return 3;
  if(/^\s*[:：]?\s*(?:미약|약함|약)/.test(tail)) return 1;
  return 2;
}
function birthFromRrn6(r, sexDigit){
  var yy = Number(String(r).slice(0,2)), mm = String(r).slice(2,4), dd = String(r).slice(4,6);
  var cent = 1900;
  if(sexDigit){ cent = ('1256'.indexOf(String(sexDigit))>=0) ? 1900 : 2000; }
  else { var now = new Date().getFullYear()%100; cent = (yy <= now) ? 2000 : 1900; }
  return cent + yy + '-' + mm + '-' + dd;
}
function parseChart(raw){ return null; }
function cleanAddr(a){
  return String(a||'').split(/\s{2,}/)[0]
    .replace(/(연락처|전화|휴대폰|핸드폰|TEL|Tel|tel)\s*[:：]?.*$/,'')
    .replace(/\s*(주소|성명|이름)\s*[:：].*$/,'')
    .replace(/[\s,;·]+$/,'').trim().slice(0,70);
}
function applyParsed(p){ return null; }

/* ═══════════════════════════════════════════════════════════════
   환자 관리 — 이 기기의 브라우저에만 저장 (서버 전송 없음)
   · 기본: localStorage 평문(gaonjari_dx_patients_v4)
   · 개인 잠금을 켜면: 원장님 개인 비밀번호로 PBKDF2+AES-GCM 암호화해
     gaonjari_dx_patients_enc_v1 에만 저장하고 평문은 지웁니다.
     열쇠는 브라우저 메모리에만 있고 어디에도 저장하지 않습니다.
   ═══════════════════════════════════════════════════════════════ */
var PK = 'gaonjari_dx_patients_v4';
var PKE = 'gaonjari_dx_patients_enc_v1';
var PAT_ITER = 250000;
var PAT_AAD = 'gaonjari-dx-patients-v1';
var PS = {v:4, list:[]};
var PAT_SORT = 'recent', PAT_Q = '';
var PAT = {mode:'plain', key:null, salt:'', iter:PAT_ITER, msg:'', queue:Promise.resolve()};

function patSubtle(){ return !!(window.crypto && window.crypto.subtle && window.crypto.subtle.encrypt); }
function patBytes(b64){ var bin=atob(b64), out=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++) out[i]=bin.charCodeAt(i); return out; }
function patB64(bytes){ var bin='', ch=0x8000; for(var i=0;i<bytes.length;i+=ch){ bin+=String.fromCharCode.apply(null, bytes.subarray(i,i+ch)); } return btoa(bin); }
function patEncStr(t){ return new TextEncoder().encode(t); }
function patDecStr(b){ return new TextDecoder('utf-8').decode(b); }
function patNewSalt(){ var a=new Uint8Array(16); window.crypto.getRandomValues(a); return patB64(a); }
function patDerive(pw, salt, iter){
  var c = window.crypto.subtle;
  return c.importKey('raw', patEncStr(pw), 'PBKDF2', false, ['deriveKey']).then(function(base){
    return c.deriveKey({name:'PBKDF2', salt:patBytes(salt), iterations:(iter||PAT_ITER), hash:'SHA-256'},
      base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  });
}
function patSeal(text, key, salt, iter){
  var iv = new Uint8Array(12); window.crypto.getRandomValues(iv);
  return window.crypto.subtle.encrypt(
    {name:'AES-GCM', iv:iv, additionalData:patEncStr(PAT_AAD), tagLength:128}, key, patEncStr(text)
  ).then(function(ct){
    return {v:1, kdf:'PBKDF2-SHA256', iter:(iter||PAT_ITER), salt:salt,
            iv:patB64(iv), ct:patB64(new Uint8Array(ct)), at:new Date().toISOString()};
  });
}
function patOpenRec(rec, key){
  return window.crypto.subtle.decrypt(
    {name:'AES-GCM', iv:patBytes(rec.iv), additionalData:patEncStr(PAT_AAD), tagLength:128}, key, patBytes(rec.ct)
  ).then(function(buf){ return JSON.parse(patDecStr(buf)); });
}
function patEncRecord(){
  try{
    var o = JSON.parse(localStorage.getItem(PKE) || 'null');
    if(o && o.ct && o.salt && o.iv) return o;
  }catch(e){}
  return null;
}
function loadPS(){
  var rec = patEncRecord();
  if(rec){
    PAT.mode = 'locked'; PAT.key = null; PAT.salt = rec.salt || ''; PAT.iter = rec.iter || PAT_ITER;
    PS = {v:4, list:[]};
    return;
  }
  PAT.mode = 'plain'; PAT.key = null; PAT.salt = '';
  try{
    var o = JSON.parse(localStorage.getItem(PK) || 'null');
    if(o && Array.isArray(o.list)) PS = o;
  }catch(e){ PS = {v:4, list:[]}; }
}
function savePS(){
  if(PAT.mode === 'plain'){
    try{ localStorage.setItem(PK, JSON.stringify(PS)); syAuto(); return true; }
    catch(e){ toast('저장 공간이 부족합니다 — 내보내기로 백업해 주십시오'); return false; }
  }
  if(PAT.mode === 'unlocked'){ patPersist(); syAuto(); return true; }
  return false;   /* 잠긴 동안에는 저장하지 않습니다 */
}
function patPersist(){
  if(!PAT.key) return Promise.resolve(false);
  var snapshot = JSON.stringify(PS);
  var key = PAT.key, salt = PAT.salt, iter = PAT.iter;
  PAT.queue = PAT.queue.then(function(){
    return patSeal(snapshot, key, salt, iter).then(function(rec){
      try{ localStorage.setItem(PKE, JSON.stringify(rec)); }
      catch(e){ toast('암호화한 환자 기록을 저장하지 못했습니다 — 저장 공간을 확인해 주십시오'); }
    });
  }).catch(function(){ toast('암호화 저장에 실패했습니다 — 잠시 후 다시 시도해 주십시오'); });
  return PAT.queue;
}
function patFlash(text, err){
  PAT.msg = text || '';
  var el = document.getElementById('pat-lock-msg');
  if(el){ el.textContent = PAT.msg; el.className = 'plock-msg' + (err ? ' err' : ''); }
  else renderPanels();
}
function patSetPassword(pw){
  if(!patSubtle()){ patFlash('이 브라우저에서는 암호화를 쓸 수 없습니다 — https로 열어 주십시오.', true); return; }
  var salt = patNewSalt();
  patDerive(pw, salt, PAT_ITER).then(function(k){
    return patSeal(JSON.stringify(PS), k, salt, PAT_ITER).then(function(rec){
      localStorage.setItem(PKE, JSON.stringify(rec));
      try{ localStorage.removeItem(PK); }catch(e){}
      PAT.mode = 'unlocked'; PAT.key = k; PAT.salt = salt; PAT.iter = PAT_ITER; PAT.msg = '';
      renderPanels(); syncCurPatChip();
      try{ srEnsure(); srOnPatientUnlock(); }catch(e){}
      try{ qtMigrate(); }catch(e){}
      toast('개인 잠금을 켰습니다 — 환자 ' + PS.list.length + '명을 암호화했습니다');
    });
  }).catch(function(){ patFlash('암호화하지 못했습니다 — 잠시 후 다시 시도해 주십시오.', true); });
}
function patChangePassword(pw){
  if(!patSubtle()){ patFlash('이 브라우저에서는 암호화를 쓸 수 없습니다 — https로 열어 주십시오.', true); return; }
  if(PAT.mode !== 'unlocked'){ patFlash('비밀번호를 바꾸려면 먼저 잠금을 풀어 주십시오.', true); return; }
  var salt = patNewSalt();
  patDerive(pw, salt, PAT_ITER).then(function(k){
    return patSeal(JSON.stringify(PS), k, salt, PAT_ITER).then(function(rec){
      localStorage.setItem(PKE, JSON.stringify(rec));
      PAT.key = k; PAT.salt = salt; PAT.iter = PAT_ITER; PAT.msg = '';
      try{ srEnsure(); if(SR.mode !== 'locked') srSave(); }catch(e){}   /* 사주 명단도 새 열쇠로 다시 잠금 */
      renderPanels();
      toast('개인 비밀번호를 바꿨습니다');
    });
  }).catch(function(){ patFlash('비밀번호를 바꾸지 못했습니다 — 잠시 후 다시 시도해 주십시오.', true); });
}
function patUnlock(pw){
  var rec = patEncRecord();
  if(!rec){ loadPS(); renderPanels(); return; }
  if(!patSubtle()){ patFlash('이 브라우저에서는 열 수 없습니다 — https로 열어 주십시오.', true); return; }
  patDerive(pw, rec.salt, rec.iter || PAT_ITER).then(function(k){
    return patOpenRec(rec, k).then(function(o){
      PS = (o && Array.isArray(o.list)) ? o : {v:4, list:[]};
      PAT.mode = 'unlocked'; PAT.key = k; PAT.salt = rec.salt; PAT.iter = rec.iter || PAT_ITER; PAT.msg = '';
      renderPanels(); syncCurPatChip();
      try{ srEnsure(); srOnPatientUnlock(); }catch(e){}
      try{ qtOpenEnc(); }catch(e){}
      toast('환자 기록 잠금을 풀었습니다 — ' + PS.list.length + '명');
    });
  }).catch(function(err){
    var n = err && err.name;
    patFlash((n === 'OperationError' || n === 'DataError')
      ? '비밀번호가 맞지 않습니다. 다시 확인해 주십시오.'
      : '열지 못했습니다 — 잠시 후 다시 시도해 주십시오.', true);
  });
}
function patLockNow(){
  if(PAT.mode !== 'unlocked') return;
  PAT.queue.then(function(){
    PAT.key = null; PAT.salt = ''; PAT.mode = 'locked'; PAT.msg = '';
    PS = {v:4, list:[]}; PAT_Q = ''; S.meta.patientId = null;
    try{ srOnPatientLock(); }catch(e){}
    renderPanels(); syncCurPatChip();
    toast('환자 기록을 잠갔습니다 — 개인 비밀번호로 다시 열 수 있습니다');
  });
}
function patRevertPlain(){
  if(PAT.mode !== 'unlocked') return;
  if(!confirm('개인 잠금을 끄고 환자 기록을 이 브라우저의 평문으로 되돌립니다.\n이 기기를 쓰는 사람이면 누구나 볼 수 있게 됩니다. 계속할까요?')) return;
  PAT.queue.then(function(){
    try{ localStorage.setItem(PK, JSON.stringify(PS)); }
    catch(e){ toast('저장하지 못했습니다 — 저장 공간을 확인해 주십시오'); return; }
    try{ localStorage.removeItem(PKE); }catch(e){}
    PAT.mode = 'plain'; PAT.key = null; PAT.salt = ''; PAT.msg = '';
    try{ srOnPatientPlain(); }catch(e){}
    try{ localStorage.removeItem(QT_KEY_ENC); }catch(e){}
    try{ qtSave(); }catch(e){}
    renderPanels(); syncCurPatChip();
    toast('개인 잠금을 껐습니다 — 평문으로 저장했습니다');
  });
}
function patResetAll(){
  if(PAT.mode !== 'locked') return;
  if(!confirm('암호화된 환자 기록을 이 브라우저에서 지웁니다.\n비밀번호를 잊은 경우에만 쓰십시오. 되돌릴 수 없습니다. 계속할까요?')) return;
  if(!confirm('마지막 확인입니다 — 모든 환자 기록을 지웁니다. 계속할까요?')) return;
  try{ localStorage.removeItem(PKE); }catch(e){}
  try{ localStorage.removeItem(PK); }catch(e){}
  PS = {v:4, list:[]};
  PAT.mode = 'plain'; PAT.key = null; PAT.salt = ''; PAT.iter = PAT_ITER; PAT.msg = '';
  PAT.queue = Promise.resolve();
  PAT_Q = ''; S.meta.patientId = null;
  renderPanels(); syncCurPatChip();
  toast('모든 환자 기록을 지웠습니다');
}
function patLockCard(){
  if(PAT.mode === 'locked'){
    return '<div class="card" id="pat-lock-card" style="border-color:var(--warn-line)">'+
      '<h2><span class="no">🔒</span>환자 기록이 잠겨 있습니다<span class="src">개인 비밀번호</span></h2>'+
      '<p class="card-sub">환자 목록·검색·신규 등록·PDF 환자 등록은 <b>개인 비밀번호를 넣어야</b> 열립니다. 진단·처방 계산은 잠금과 상관없이 그대로 됩니다.</p>'+
      '<form class="plock-row" id="pat-unlock-form" autocomplete="off">'+
        '<input class="inp" id="pat-unlock-pw" type="password" placeholder="개인 비밀번호" autocomplete="current-password" aria-label="개인 비밀번호">'+
        '<button class="btn primary" type="submit">잠금 해제</button>'+
      '</form>'+
      '<div class="plock-msg'+(PAT.msg?' err':'')+'" id="pat-lock-msg">'+esc(PAT.msg||'')+'</div>'+
      '<div class="legend" style="margin-top:8px">비밀번호를 잊으면 복구할 수 없습니다. 그래도 열어야 한다면 아래 초기화로 기록을 지우고 새로 시작하십시오.</div>'+
      '<div class="plock-row"><button class="btn mini" type="button" id="pat-reset-all">모든 환자 기록 초기화</button></div>'+
      '</div>';
  }
  if(PAT.mode === 'unlocked'){
    return '<div class="card live" id="pat-lock-card">'+
      '<h2><span class="no">🔓</span>환자 기록 개인 잠금 켜짐<span class="src">이 브라우저에서 잠금 해제됨</span></h2>'+
      '<p class="card-sub">기록은 개인 비밀번호로 암호화되어 저장됩니다. 새로고침하거나 <b>환자 잠그기</b>를 누르면 다시 잠깁니다. 열쇠는 이 브라우저 메모리에만 있습니다.</p>'+
      '<div class="plock-row">'+
        '<button class="btn mini" type="button" id="pat-lock-now">🔒 환자 잠그기</button>'+
        '<button class="btn mini" type="button" id="pat-change-toggle">비밀번호 변경</button>'+
        '<button class="btn mini" type="button" id="pat-revert-plain">평문 저장으로 되돌리기</button>'+
      '</div>'+
      '<form class="plock-row" id="pat-change-form" hidden autocomplete="off">'+
        '<input class="inp" id="pat-chpw" type="password" placeholder="새 개인 비밀번호" autocomplete="new-password" aria-label="새 개인 비밀번호">'+
        '<input class="inp" id="pat-chpw2" type="password" placeholder="한 번 더" autocomplete="new-password" aria-label="새 개인 비밀번호 확인">'+
        '<button class="btn primary" type="submit">바꾸기</button>'+
      '</form>'+
      '<div class="plock-msg'+(PAT.msg?' err':'')+'" id="pat-lock-msg">'+esc(PAT.msg||'')+'</div>'+
      '</div>';
  }
  return '<div class="card" id="pat-lock-card">'+
    '<h2><span class="no">🔐</span>환자 기록 개인 잠금<span class="src">이 기기 안 암호화</span></h2>'+
    '<p class="card-sub">개인 비밀번호를 정하면 환자 기록을 <b>이 브라우저 안에서 암호화</b>해 저장합니다. 비밀번호는 서버에도 코드에도 남지 않고 이 기기 브라우저 메모리에만 머뭅니다.</p>'+
    '<form class="plock-row" id="pat-setpw-form" autocomplete="off">'+
      '<input class="inp" id="pat-newpw" type="password" placeholder="개인 비밀번호" autocomplete="new-password" aria-label="개인 비밀번호">'+
      '<input class="inp" id="pat-newpw2" type="password" placeholder="한 번 더" autocomplete="new-password" aria-label="개인 비밀번호 확인">'+
      '<button class="btn primary" type="submit">개인 비밀번호 설정</button>'+
    '</form>'+
    '<div class="plock-msg'+(PAT.msg?' err':'')+'" id="pat-lock-msg">'+esc(PAT.msg||'')+'</div>'+
    '<div class="legend" style="margin-top:8px">지금 저장된 환자 <b>'+PS.list.length+'명</b>이 함께 암호화됩니다. 비밀번호를 잊으면 복구할 수 없으니 꼭 기억해 두십시오.</div>'+
    '</div>';
}
function patLockedNotice(){
  return '<div class="card" style="border-color:var(--warn-line)">'+
    '<div class="notice warn" style="margin:0"><b>환자 기록이 개인 비밀번호로 잠겨 있습니다</b> (환자 관리 탭에서 잠금 해제) — 처방 계산은 그대로 됩니다.</div>'+
    '<div class="plock-row"><button class="btn mini" type="button" id="go-patients">환자 관리 탭 열기</button></div></div>';
}
function uid(){ return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }
function nowISO(){ return new Date().toISOString(); }
function fmtDT(iso){
  if(!iso) return '—';
  var d = new Date(iso);
  var p = function(n){ return (n<10?'0':'')+n; };
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());
}
function ageOf(p){
  if(!p || !p.birth) return '';
  var a = ageFromBirth(p.birth);
  return a===''?'':('만 '+a+'세');
}
function findPat(id){ for(var i=0;i<PS.list.length;i++){ if(PS.list[i].id===id) return PS.list[i]; } return null; }
function curPat(){ return S.meta.patientId ? findPat(S.meta.patientId) : null; }
function patLabel(p){
  if(!p) return '';
  return p.name + (p.rrn6 ? ' ('+p.rrn6+')' : '');
}
/* ── 실제 생일 우선 ────────────────────────────────────────────────────
   환자 기록의 생년월일은 세 갈래로 들어옵니다.
     ① 실제 생일(realBirth, 양력·음력·생시·출생지) — 사주에 그대로 연동, 언제나 1순위
     ② 예전에 넣은 생년월일(birth) — 실제 생일이 없을 때 그대로 씁니다(기존 기록 100% 호환)
     ③ 주민번호 앞 6자리(rrn6) — 위 둘이 없을 때만 쓰는 fallback
   실제 생일을 고치면 ②보다 항상 우선합니다. */
function patBirthOf(p){
  if(!p) return '';
  if(p.realBirth) return p.realBirth;
  if(p.birth) return p.birth;
  if(p.rrn6) return rrnBirth(p.rrn6, p.cent) || '';
  return '';
}
function patBirthSrcText(p){
  if(!p) return '';
  if(p.realBirth) return '실제 생일';
  if(p.birth) return (p.birthSrc === 'rrn' ? '주민앞 6자리' : '생년월일');
  if(p.rrn6) return '주민앞 6자리';
  return '';
}
function latestVisit(p){
  if(!p || !p.visits || !p.visits.length) return null;
  return p.visits.slice().sort(function(a,b){ return (b.at||'').localeCompare(a.at||''); })[0];
}
function upsertPatient(data){
  var p = data.id ? findPat(data.id) : null;
  if(!p){
    p = {id:uid(), created:nowISO(), visits:[], memo:''};
    PS.list.push(p);
  }
  ['name','rrn6','sex','birth','realBirth','birthSrc','lunarBirth','cal','hourTime','saju','blood','preg','phone','addr','chief','hx','pastHx','meds','ht','wt','bp','blon','bplace'].forEach(function(k){ if(data[k]!==undefined) p[k]=data[k]; });
  if(data.memo!==undefined) p.memo = data.memo;
  p.updated = nowISO();
  return p;
}
function addVisit(pid){
  var p = findPat(pid); if(!p) return null;
  var a = __dxLastAssess();
  var top = a.list.filter(function(x){ return x.eff>=1.5; }).slice(0,3);
  var main = a.yukSorted[0][1]>0 ? a.yukSorted[0][0] : '';
  var v = {
    at: nowISO(),
    chief: S.pt.chief || '',
    sx: S.sx.map(function(x){ return x.k; }),
    abd: {},
    pulse: S.pulse.slice(),
    tongue: {color:S.tongue.color.slice(),coat:S.tongue.coat.slice(),dry:S.tongue.dry.slice()},
    rx: top.map(function(x){ return {n:x.n, g:gradeOf(x), e:x.eff}; }),
    main: main, heosil: a.heosil,
    memo: S.meta.memo || '',
    saju8: (function(){ try{ return sajuPaljaOf(S.pt); }catch(e){ return ''; } })(),
    snap: JSON.parse(JSON.stringify({pt:S.pt,sx:S.sx,body:S.body,abd:S.abd,tongue:S.tongue,pulse:S.pulse,inq:S.inq,memo:S.meta.memo,hab:S.meta.hab,x11:S.x11}))
  };
  Object.assign(v.abd, (window.__DX_LAST||{}).abdrec||{});
  if(num('abd.elast',0)) v.abd['복탄력'] = num('abd.elast',0);
  if(num('abd.chestReject',0)) v.abd['흉부 거안'] = num('abd.chestReject',0);
  if(num('abd.chestAccept',0)) v.abd['흉부 희안'] = num('abd.chestAccept',0);
  p.visits.push(v);
  p.updated = nowISO();
  if(!p.name && S.pt.name) p.name = S.pt.name;
  savePS();
  return v;
}
function loadVisit(pid, at){
  var p = findPat(pid); if(!p) return false;
  var v = p.visits.filter(function(x){ return x.at===at; })[0] || latestVisit(p);
  if(!v || !v.snap) return false;
  S = deepMerge(fresh(), JSON.parse(JSON.stringify(v.snap)));
  S.meta.patientId = pid;
  S.meta.memo = v.memo || S.meta.memo || '';
  /* 저장 뒤에 실제 생일을 새로 넣었을 수 있으니 환자 기록 쪽 값을 다시 얹습니다 */
  if(p.realBirth){ S.pt.realBirth = p.realBirth; S.pt.birth = p.realBirth; S.pt.birthSrc = 'real'; }
  return true;
}
/* ══════════════════════════════════════════════════════════════
   환자 경과 비교 — 저장한 진료 기록 + OK차트 경과를 날짜순으로 나란히 (2026-11-30)
   복탄력·흉부 거안/희안·맥·주증상·처방을 회차별로 놓고, 직전 회차와의 변화를 표시합니다.
   OK차트 경과는 메모 글에서 복탄·거안·희안·맥을 골라 냅니다(숫자 없이 적힌 것은 추정값).
   ══════════════════════════════════════════════════════════════ */
function patTrendRows(p){
  var rows = [];
  (p.visits || []).forEach(function(v){
    var ab = v.abd || {};
    rows.push({
      date: String(v.at || '').slice(0, 10), sort: v.at || '', src: '기록',
      elast: (ab['복탄력'] != null ? ab['복탄력'] : null),
      rej: (ab['흉부 거안'] != null ? ab['흉부 거안'] : null),
      acc: (ab['흉부 희안'] != null ? ab['흉부 희안'] : null),
      pulse: (v.pulse || []).join('·'),
      sx: (v.sx || []).join('·'),
      main: v.main || '',
      rx: (v.rx || []).map(function(r){ return r.n + (r.g && r.g !== '宜' ? '(' + r.g + ')' : ''); }).join(' · ') || '처방 없음',
      memo: v.chief || ''
    });
  });
  (p.pdfHistory || []).forEach(function(h){
    var memo = h.memo || '', d = h.date || '';
    var el = elastOf(memo, d), rj = chestOf('거안', memo, d), ac = chestOf('희안', memo, d), pl = pulseOf(memo, d);
    rows.push({
      date: d, sort: d, src: '차트',
      elast: el ? el.v : null, elastGuess: !!(el && el.how === '표현(추정)'),
      rej: rj ? rj.v : null, acc: ac ? ac.v : null,
      pulse: pl ? pl.v.join('·') : '',
      sx: memo.slice(0, 46), main: '',
      rx: h.rx || '처방 없음', memo: memo
    });
  });
  rows.sort(function(a, b){ return String(a.sort).localeCompare(String(b.sort)); });
  return rows;
}
function trendDelta(cur, prev, key){
  var a = cur[key], b = prev ? prev[key] : null;
  if(a == null || b == null) return '';
  var d = a - b;
  if(!d) return '<span class="td flat">그대로</span>';
  var up = d > 0;
  return '<span class="td ' + (up ? 'up' : 'down') + '">' + (up ? '▲' : '▼') + Math.abs(d) + '</span>';
}
function patTrendHTML(pid){
  var p = findPat(pid);
  if(!p) return '<div class="notice warn">환자를 찾지 못했습니다.</div>';
  var rows = patTrendRows(p);
  if(!rows.length) return '<div class="notice info">이 환자에는 아직 진료 기록이 없습니다.</div>';
  var first = rows[0], last = rows[rows.length - 1];
  var h = '<div class="tr-head"><b>' + esc(patLabel(p)) + '</b> ' + (ageOf(p) ? '· ' + ageOf(p) : '') +
    '<span>' + rows.length + '회 · ' + esc(first.date || '—') + ' ~ ' + esc(last.date || '—') + '</span></div>';
  if(rows.length < 2){
    h += '<div class="notice info">비교하려면 진료 기록이 두 번 이상이어야 합니다. OK차트 진료기록부 PDF를 올리거나 [이번 진료 기록 저장]을 한 번 더 눌러 주십시오.</div>';
  } else {
    var s = [];
    if(first.elast != null && last.elast != null){
      var de = last.elast - first.elast;
      s.push('복탄력 ' + first.elast + ' → ' + last.elast + (de < 0 ? ' (좋아짐)' : de > 0 ? ' (나빠짐)' : ' (같음)'));
    }
    if(first.rej != null && last.rej != null){
      var dr = last.rej - first.rej;
      s.push('흉부 거안 ' + first.rej + ' → ' + last.rej + (dr < 0 ? ' (줄어듦)' : dr > 0 ? ' (늘어남)' : ' (같음)'));
    }
    if(first.pulse && last.pulse && first.pulse !== last.pulse) s.push('맥 ' + first.pulse + ' → ' + last.pulse);
    if(first.rx !== last.rx) s.push('처방 ' + first.rx + ' → ' + last.rx);
    h += '<div class="tr-sum"><b>초진 대비</b><ul>' + s.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  }
  h += '<div class="tr-list">';
  rows.forEach(function(r, i){
    var prev = i > 0 ? rows[i - 1] : null;
    h += '<article class="tr-row">';
    h += '<div class="tr-date"><b>' + esc(r.date || '—') + '</b><span class="tr-src">' + esc(r.src) + '</span></div>';
    h += '<div class="tr-metrics">';
    h += '<div class="tr-m"><i>복탄</i><b>' + (r.elast != null ? r.elast + (r.elastGuess ? '*' : '') : '—') + '</b>' + trendDelta(r, prev, 'elast') + '</div>';
    h += '<div class="tr-m"><i>거안</i><b>' + (r.rej != null ? r.rej : '—') + '</b>' + trendDelta(r, prev, 'rej') + '</div>';
    h += '<div class="tr-m"><i>희안</i><b>' + (r.acc != null ? r.acc : '—') + '</b>' + trendDelta(r, prev, 'acc') + '</div>';
    h += '<div class="tr-m wide"><i>맥</i><b>' + esc(r.pulse || '—') + '</b></div>';
    h += '</div>';
    if(r.sx) h += '<div class="tr-line"><i>증상</i><span>' + esc(r.sx) + '</span></div>';
    if(r.main) h += '<div class="tr-line"><i>변증</i><span>' + esc(r.main) + '</span></div>';
    h += '<div class="tr-line rx"><i>처방</i><span>' + esc(r.rx) + '</span></div>';
    h += '</article>';
  });
  h += '</div><div class="legend" style="margin-top:8px">* 표시는 메모 글에서 읽어 낸 추정값입니다. 화면에서 확인해 고쳐 주십시오. ‘차트’는 OK차트 진료기록부 PDF에서 읽은 회차, ‘기록’은 이 화면에서 저장한 회차입니다.</div>';
  h += '<div class="mn-acts"><button type="button" class="btn" id="tr-copy" data-pid="' + esc(pid) + '">경과 요약 복사</button>' +
       '<button type="button" class="btn mini" data-sheet-close="trend">닫기</button></div>';
  return h;
}
function openTrend(pid){
  var box = document.getElementById('trend-body');
  if(!box) return;
  box.innerHTML = patTrendHTML(pid);
  box.setAttribute('data-pid', pid);
  var sh = document.getElementById('sheet-trend');
  if(sh) sh.hidden = false;
}
function patTrendText(pid){
  var p = findPat(pid); if(!p) return '';
  var rows = patTrendRows(p);
  var L = [patLabel(p) + (ageOf(p) ? ' (' + ageOf(p) + ')' : ''), '경과 ' + rows.length + '회'];
  rows.forEach(function(r){
    var bits = [r.date, '복탄 ' + (r.elast != null ? r.elast : '-'), '거안 ' + (r.rej != null ? r.rej : '-')];
    if(r.pulse) bits.push('맥 ' + r.pulse);
    if(r.rx) bits.push('처방 ' + r.rx);
    L.push(bits.join(' · '));
  });
  return L.join('\n');
}
function patSearchText(p){
  var t = [p.name,p.rrn6,p.phone,p.addr,p.memo,p.sex,ageOf(p)].join(' ');
  (p.visits||[]).forEach(function(v){
    t += ' ' + [v.chief,v.main,v.heosil,v.memo,(v.sx||[]).join(' '),(v.pulse||[]).join(' '),
      (v.rx||[]).map(function(r){ return r.n; }).join(' '),
      Object.keys(v.abd||{}).join(' ')].join(' ');
  });
  (p.pdfHistory||[]).forEach(function(h){ t += ' ' + [h.date,h.memo,h.rx].join(' '); });
  return t.replace(/\s+/g,' ');
}
function patMatch(p, q){
  if(!q) return true;
  var qq = q.trim().toLowerCase();
  var hay = patSearchText(p).toLowerCase();
  var hayd = hay.replace(/[^0-9]/g,'');
  var qd = qq.replace(/[^0-9]/g,'');
  if(hay.indexOf(qq)>=0) return true;
  if(qd.length>=2 && hayd.indexOf(qd)>=0) return true;
  var parts = qq.split(/\s+/).filter(Boolean);
  return parts.length>1 && parts.every(function(x){ return hay.indexOf(x)>=0; });
}
function sortedPats(){
  var arr = PS.list.filter(function(p){ return patMatch(p, PAT_Q); });
  arr.sort(function(a,b){
    if(PAT_SORT==='name'){ return (a.name||'').localeCompare(b.name||'','ko'); }
    if(PAT_SORT==='created'){ return (a.created||'').localeCompare(b.created||''); }
    var av = (latestVisit(a)||{}).at || a.created || '';
    var bv = (latestVisit(b)||{}).at || b.created || '';
    return bv.localeCompare(av);
  });
  return arr;
}
function exportPS(){
  var blob = new Blob([JSON.stringify(PS,null,1)], {type:'application/json'});
  var d = new Date(), p = function(n){ return (n<10?'0':'')+n; };
  var name = '가온자리-환자기록-'+d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'.json';
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 800);
  toast('내보냈습니다 — '+PS.list.length+'명');
}
function importPS(file){
  var r = new FileReader();
  r.onload = function(){
    try{
      var o = JSON.parse(String(r.result||'{}'));
      var list = Array.isArray(o) ? o : (Array.isArray(o.list) ? o.list : null);
      if(!list) throw new Error('형식이 다릅니다');
      var add=0, merge=0;
      list.forEach(function(np){
        if(!np || !np.name) return;
        var ex = np.id ? findPat(np.id) : PS.list.filter(function(x){ return x.name===np.name && (x.rrn6||'')===(np.rrn6||''); })[0];
        if(ex){
          var seen = {}; (ex.visits||[]).forEach(function(v){ seen[v.at]=1; });
          (np.visits||[]).forEach(function(v){ if(!seen[v.at]){ ex.visits.push(v); merge++; } });
          ['phone','addr','rrn6','birth','sex','memo','hx','meds','blood'].forEach(function(k){ if(!ex[k] && np[k]) ex[k]=np[k]; });
        } else {
          np.id = np.id || uid(); np.visits = np.visits || [];
          PS.list.push(np); add++;
        }
      });
      savePS(); renderPatList(); toast('가져왔습니다 — 새 환자 '+add+'명 · 기록 '+merge+'건 합침');
    }catch(e){ toast('가져오지 못했습니다 — JSON 파일을 확인해 주십시오'); }
  };
  r.readAsText(file);
}

/* ── 환자 화면 ── */
function panelPatients(){
  if(PAT.mode === 'locked'){
    return patLockCard() +
      '<div class="card"><div class="notice calm" style="margin:0">잠금을 풀면 <b>환자 목록·검색·신규 등록·PDF 환자 등록</b>이 다시 나타납니다. 위 칸에 개인 비밀번호를 넣어 주십시오.</div></div>' + syCard();
  }
  var p = curPat();
  var h = patLockCard() + '<div class="card"><h2><span class="no">+</span>환자 추가<span class="src">이 기기에만 저장</span></h2>'+
    '<p class="card-sub">이름 뒤 <b>실제 생일</b>을 넣으면 사주가 바로 붙습니다 — <b>주민번호 앞 6자리보다 실제 생일이 우선</b>하고, 실제 생일이 없을 때만 주민앞 6자리를 씁니다. 주민번호 <b>뒷자리는 받지도 저장하지도 않습니다.</b> 태어난 시·출생지·사주·혈액형·임신·수유까지 적어 두면 진료를 시작할 때 명리·안전망에 그대로 들어갑니다.</p>'+
    '<div class="smart-block" style="margin-bottom:10px">'+
      '<label class="field" style="margin:0"><span class="flabel">📋 차트·카톡 내용 한 번에 붙여넣기 <span class="k">이름·생년월일·사주·혈액형·임신·복약·검사까지 자동 채우기</span></span>'+
      '<textarea class="inp paste-box" id="smart-form" rows="3" placeholder="예)&#10;성명: 홍길동 (450815-1******) 남&#10;생년월일 1945-08-15 양력 · 태어난 시 오전 9시&#10;사주 계축 임술 무자 기미 · 혈액형 O형 · 임신 해당 없음&#10;연락처 010-1234-5678 · 부산 동래구 중앙대로1325번길 29&#10;복용약: 와파린, 혈압약(암로디핀) / 기왕력: 2019 담낭절제, 고혈압&#10;혈압 130/85 / 공복혈당 118 / 키 172 몸무게 68&#10;주소증: 두 달 전부터 잠을 못 자고 가슴이 답답함&#10;현병력: 9월부터 업무량이 늘며 증상 시작"></textarea></label>'+
      '<div class="paste-row"><button class="btn mini primary" data-smart-go="form">📋 자동으로 채우기</button>'+
        '<button class="btn mini" data-smart-sample="form">예시 넣어 보기</button>'+
        '<button class="btn mini" data-smart-clear="form">칸 비우기</button>'+
        '<span class="pw">붙여넣은 글은 이 브라우저에서만 처리되고 서버로 가지 않습니다</span></div>'+
      '<div id="smart-out-form"></div>'+
    '</div>'+
    '<div class="grid4" style="margin-bottom:8px">'+
      '<label class="field"><span class="flabel">이름</span><input class="inp" id="pf-name" placeholder="홍길동"></label>'+
      '<label class="field"><span class="flabel">실제 생일 <span class="k">사주에 바로 연동</span></span><input class="inp" id="pf-birth" placeholder="1945-08-15"></label>'+
      '<div class="field"><div class="flabel">양력 · 음력</div><div class="chips">'+
        ['양','음'].map(function(x){ return '<button type="button" class="chip" data-newcal="'+x+'" aria-pressed="'+((S.pt._newcal||'양')===x)+'">'+x+'력</button>'; }).join('')+'</div></div>'+
      '<label class="field"><span class="flabel">주민번호 앞 6자리 <span class="k">생일 없을 때만</span></span><input class="inp" id="pf-rrn" inputmode="numeric" maxlength="6" placeholder="900101"></label>'+
    '</div>'+
    '<div class="grid4" style="margin-bottom:8px">'+
   '<div class="field"><div class="flabel">성별</div><div class="chips">'+['남','여'].map(function(x){ return '<button type="button" class="chip" data-newsex="'+x+'" aria-pressed="'+(S.pt._newsex===x)+'">'+x+'</button>'; }).join('')+'</div></div>'+
      '<label class="field"><span class="flabel">전화번호</span><input class="inp" id="pf-phone" inputmode="tel" placeholder="010-0000-0000"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">태어난 시 <span class="k">24시간·분</span></span><div style="display:flex;gap:4px">'+
        '<select class="inp" id="pf-hour" style="flex:1;min-width:0"><option value="">모름</option>'+hourOptions()+'</select>'+
        '<input class="inp" id="pf-hourmin" inputmode="numeric" maxlength="2" style="width:56px;flex:none" placeholder="분" aria-label="태어난 분"></div></label>'+
      '<label class="field" style="margin:0"><span class="flabel">태어난 곳 <span class="k">진태양시 경도</span></span><select class="inp" id="pf-place">'+x11PlaceOptions('')+'</select></label>'+
    '</div>'+
    '<div class="grid4" style="margin-bottom:8px">'+
      '<label class="field" style="margin:0"><span class="flabel">경도 직접 <span class="k">°E · 비우면 127.5</span></span><input class="inp" id="pf-lon" inputmode="decimal" placeholder="127.5"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">사주 8글자 직접 입력 <span class="k">예: 계축 임술 무자 기미</span></span><input class="inp" id="pf-saju" placeholder="계축 임술 무자 기미"></label>'+
      '<div class="field" style="margin:0"><div class="flabel">혈액형</div><div class="chips">'+
        ['A','B','O','AB'].map(function(x){ return '<button type="button" class="chip" data-newblood="'+x+'" aria-pressed="'+(S.pt._newblood===x)+'">'+x+'</button>'; }).join('')+'</div></div>'+
      '<div class="field" style="margin:0"><div class="flabel">임신 · 수유</div><div class="chips">'+
        [['','해당 없음'],['임신','임신 중'],['수유','수유 중']].map(function(x){ return '<button type="button" class="chip" data-newpreg="'+x[0]+'" aria-pressed="'+((S.pt._newpreg||'')===x[0])+'">'+x[1]+'</button>'; }).join('')+'</div></div>'+
    '</div>'+
    '<div class="grid3" style="margin-bottom:8px">'+
      '<label class="field" style="margin:0"><span class="flabel">키(cm)</span><input class="inp" id="pf-ht" inputmode="decimal" placeholder="172"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">몸무게(kg)</span><input class="inp" id="pf-wt" inputmode="decimal" placeholder="68"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">혈압</span><input class="inp" id="pf-bp" placeholder="130/85"></label>'+
    '</div>'+
    '<label class="field"><span class="flabel">주소</span><input class="inp" id="pf-addr" placeholder="부산 동래구 중앙대로1325번길 29"></label>'+
    '<div class="rec-row" style="margin-bottom:8px">'+
      '<label class="field" style="margin:0"><span class="flabel">주소증 <span class="k">환자 말 그대로</span></span><textarea class="inp hx" id="pf-chief" rows="2" placeholder="예) 두 달 전부터 잠을 못 자고 가슴이 답답함"></textarea></label>'+
      '<label class="field" style="margin:0"><span class="flabel">현병력 <span class="k">언제부터 어떻게</span></span><textarea class="inp hx" id="pf-hx" rows="2" placeholder="예) 9월부터 업무량이 늘며 잠이 깨고 밤에 가슴이 답답"></textarea></label>'+
      '<label class="field" style="margin:0"><span class="flabel">기왕력 <span class="k">수술·앓아 온 병</span></span><textarea class="inp hx" id="pf-pasthx" rows="2" placeholder="예) 2019 담낭절제, 고혈압 10년, 갑상선약 복용"></textarea></label>'+
      '<label class="field" style="margin:0"><span class="flabel">복용약 <span class="k">안전망 자동 대조</span></span><textarea class="inp hx" id="pf-meds" rows="2" placeholder="예) 와파린, 혈압약(암로디핀), 당뇨약(메트포르민)"></textarea></label>'+
    '</div>'+
    '<div class="addrow n3" style="grid-template-columns:minmax(0,1fr) auto auto">'+
      '<input class="inp" id="pf-memo" placeholder="메모 (체질·주의사항)">'+
      '<button class="btn mini primary" id="pf-add">+ 환자 추가</button>'+
      '<button class="btn mini" id="pf-add-go">추가하고 진료 시작</button>'+
    '</div></div>' + pdfCard('p');
  if(p){
    h += '<div class="card live"><h2><span class="no">●</span>진료 중<span class="src">'+fmtDT(new Date().toISOString())+'</span></h2>'+
      '<div class="curline"><b>'+esc(patLabel(p))+'</b> '+(ageOf(p)?'· '+ageOf(p):'')+
      '<button class="btn mini" id="cur-save">이번 진료 기록 저장</button>'+
      ((((p.visits||[]).length + ((p.pdfHistory||[]).length)) >= 2) ? '<button class="btn mini" id="cur-trend">🕒 경과 비교</button>' : '')+
      '<button class="btn mini" id="cur-new">진료 비우기</button></div>'+
      (p.phone||p.addr?'<div class="legend">'+esc([p.phone,p.addr].filter(Boolean).join(' · '))+'</div>':'')+'</div>';
  }
  h += '<div class="card"><h2><span class="no">≡</span>환자 목록<span class="src">검색 · 정렬</span></h2>'+
    '<div class="pat-tools">'+
      '<input class="inp" id="pat-q" placeholder="이름 · 주민앞 6자리 · 전화(뒷자리) · 주소 · 증상 · 처방으로 검색" value="'+esc(PAT_Q)+'">'+
      '<select class="inp" id="pat-sort">'+
        '<option value="recent"'+(PAT_SORT==='recent'?' selected':'')+'>최근 진료순</option>'+
        '<option value="name"'+(PAT_SORT==='name'?' selected':'')+'>이름 가나다순</option>'+
        '<option value="created"'+(PAT_SORT==='created'?' selected':'')+'>등록순</option>'+
      '</select>'+
    '</div>'+
    '<div class="pat-io">'+
      '<button class="btn mini" id="pat-export">JSON 내보내기</button>'+
      '<button class="btn mini" id="pat-import-btn">JSON 가져오기</button>'+
      '<input type="file" id="pat-import" accept="application/json,.json" hidden>'+
      '<span class="pw">환자 '+PS.list.length+'명 · 모든 기록은 이 브라우저(localStorage)에만 있고 서버로 보내지 않습니다</span>'+
    '</div>'+
    '<div id="pat-list">'+patListHTML()+'</div></div>' + syCard();
  return h;
}
function patListHTML(){
  var arr = sortedPats();
  if(!arr.length){
    return '<div class="notice calm" style="margin-top:10px">'+(PAT_Q?'검색 결과가 없습니다.':'아직 등록된 환자가 없습니다. 위에서 <b>+ 환자 추가</b>로 시작하십시오.')+'</div>';
  }
  var h = '<div class="pat-cards">';
  arr.forEach(function(p){
    var lv = latestVisit(p);
    var rxs = lv ? (lv.rx||[]).map(function(r){ return r.n; }).join(' · ') : '';
    h += '<article class="pat-card" data-pid="'+p.id+'">'+
      '<div class="pc-top"><b>'+esc(patLabel(p))+'</b>'+
        '<span class="pc-meta">'+esc([p.sex,ageOf(p)].filter(Boolean).join(' · '))+'</span>'+
        '<span class="pc-cnt">'+(p.visits||[]).length+'회</span></div>'+
      '<div class="pc-line">'+esc(p.phone||'전화 미등록')+(p.addr?' · '+esc(p.addr):'')+'</div>'+
      (lv?'<div class="pc-line">최근 진료 '+fmtDT(lv.at)+(lv.chief?' · '+esc(lv.chief):'')+'</div>':'<div class="pc-line">진료 기록 없음</div>')+
      (rxs?'<div class="pc-rx">'+esc(rxs)+'</div>':'')+
      ((p.pdfHistory&&p.pdfHistory.length)?'<details class="pc-hist"><summary>차트 경과 '+p.pdfHistory.length+'건'+(p.pdf?' · '+esc(p.pdf.from||'')+'~'+esc(p.pdf.to||''):'')+'</summary>'+
        p.pdfHistory.slice().reverse().map(function(h){
          return '<div class="hist-row"><span>'+esc(h.date)+'</span><span>'+esc([h.memo,(h.rx?'처방: '+h.rx:'')].filter(Boolean).join(' · ').slice(0,90))+'</span></div>';
        }).join('')+'</details>':'')+
      (p.visits&&p.visits.length? visitTimelineHTML(p, false) : '')+
      '<div class="pc-acts">'+
        '<button class="btn mini primary" data-pact="load" data-pid="'+p.id+'">불러와 진료</button>'+
        '<button class="btn mini" data-pact="save" data-pid="'+p.id+'">현재 입력을 기록으로</button>'+
        (((p.visits||[]).length + ((p.pdfHistory||[]).length)) >= 2 ? '<button class="btn mini" data-pact="trend" data-pid="'+p.id+'">🕒 경과 비교</button>' : '')+
        '<button class="btn mini" data-pact="del" data-pid="'+p.id+'">삭제</button>'+
      '</div>'+ patEditHTML(p) + '</article>';
  });
  return h + '</div><div class="legend" style="margin-top:8px">'+arr.length+'명 표시'+(PAT_Q?' · "'+esc(PAT_Q)+'" 검색':'')+'</div>';
}
function renderPatList(){
  var box = document.getElementById('pat-list');
  if(box) box.innerHTML = patListHTML();
}
/* 환자 정보 고치기 — 인적·체질·임신 값을 카드에서 바로 고칩니다 */
var PEDIT = {};
function patEditHTML(p){
  var e = PEDIT[p.id] || {};
  var cal = e.cal !== undefined ? e.cal : (p.cal || '양');
  var bl = e.blood !== undefined ? e.blood : (p.blood || '');
  var pg = e.preg !== undefined ? e.preg : (p.preg || '');
  function chip(f, v, label, cur){
    return '<button type="button" class="chip" data-pedit-chip="' + f + '" data-pedit-pid="' + p.id + '" data-pedit-v="' + v + '" aria-pressed="' + (String(cur) === String(v)) + '">' + label + '</button>';
  }
  return '<details class="pc-hist"><summary>✏️ 인적·체질 정보 고치기 <span class="k">생년월일시·사주·혈액형·임신</span></summary>' +
    '<div class="grid3" style="margin:6px 0">' +
      '<label class="field" style="margin:0"><span class="flabel">실제 생일 <span class="k">사주에 우선 적용</span></span><input class="inp" data-pedit-birth="' + p.id + '" value="' + esc(patBirthOf(p) || '') + '" placeholder="1945-08-15"></label>' +
      '<label class="field" style="margin:0"><span class="flabel">태어난 시 <span class="k">분까지</span></span><div style="display:flex;gap:4px">' +
        '<select class="inp" data-pedit-hour="' + p.id + '" style="flex:1;min-width:0"><option value="">모름</option>' + hourOptions(p.hourTime) + '</select>' +
        '<input class="inp" data-pedit-hourmin="' + p.id + '" inputmode="numeric" maxlength="2" style="width:52px;flex:none" placeholder="분" value="' + esc(String(p.hourTime || '').indexOf(':') > 0 ? String(p.hourTime).split(':')[1].slice(0,2) : '') + '"></div></label>' +
      '<label class="field" style="margin:0"><span class="flabel">태어난 곳 <span class="k">경도</span></span><select class="inp" data-pedit-place="' + p.id + '">' + x11PlaceOptions(p.bplace || '') + '</select></label>' +
      '<div class="field" style="margin:0"><div class="flabel">양력·음력</div><div class="chips">' + chip('cal','양','양력',cal) + chip('cal','음','음력',cal) + '</div></div>' +
    '</div>' +
    '<div class="grid3" style="margin:0 0 6px">' +
      '<label class="field" style="margin:0"><span class="flabel">경도 직접 <span class="k">°E</span></span><input class="inp" data-pedit-lon="' + p.id + '" inputmode="decimal" value="' + esc(p.blon || '') + '" placeholder="127.5"></label>' +
      '<label class="field" style="margin:0"><span class="flabel">사주 8글자</span><input class="inp" data-pedit-saju="' + p.id + '" value="' + esc(p.saju || '') + '" placeholder="계축 임술 무자 기미"></label>' +
      '<div class="field" style="margin:0"><div class="flabel">혈액형</div><div class="chips">' + chip('blood','A','A',bl) + chip('blood','B','B',bl) + chip('blood','O','O',bl) + chip('blood','AB','AB',bl) + '</div></div>' +
      '<div class="field" style="margin:0"><div class="flabel">임신·수유</div><div class="chips">' + chip('preg','','해당 없음',pg) + chip('preg','임신','임신 중',pg) + chip('preg','수유','수유 중',pg) + '</div></div>' +
    '</div>' +
    '<div class="rec-row" style="margin:0 0 6px">' +
      '<label class="field" style="margin:0"><span class="flabel">주소증</span><textarea class="inp hx" rows="2" data-pedit-chief="' + p.id + '" placeholder="환자 말 그대로">' + esc(p.chief || '') + '</textarea></label>' +
      '<label class="field" style="margin:0"><span class="flabel">현병력</span><textarea class="inp hx" rows="2" data-pedit-hx="' + p.id + '" placeholder="언제부터 어떻게">' + esc(p.hx || '') + '</textarea></label>' +
      '<label class="field" style="margin:0"><span class="flabel">기왕력</span><textarea class="inp hx" rows="2" data-pedit-pasthx="' + p.id + '" placeholder="수술·앓아 온 병">' + esc(p.pastHx || '') + '</textarea></label>' +
      '<label class="field" style="margin:0"><span class="flabel">복용약</span><textarea class="inp hx" rows="2" data-pedit-meds="' + p.id + '" placeholder="지금 먹는 약">' + esc(p.meds || '') + '</textarea></label>' +
    '</div>' +
    '<button class="btn mini primary" data-pedit-save="' + p.id + '">저장</button></details>';
}

/* ═══════════════════════════════════════════════════════════════
   4차 화면 — 빠른 처방 · OK차트 붙여넣기 · 처방 255 · 결과 확장
   ═══════════════════════════════════════════════════════════════ */
function toast(msg){
  var t = document.getElementById('toast');
  if(!t){ t = document.createElement('div'); t.id='toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(t._tm); t._tm = setTimeout(function(){ t.classList.remove('on'); }, 2600);
}
function syncCurPatChip(){
  var el = document.getElementById('cur-pat');
  if(!el) return;
  if(PAT.mode === 'locked'){ el.hidden = false; el.textContent = '🔒 환자 기록 잠김'; return; }
  var p = curPat();
  if(p){ el.hidden=false; el.innerHTML='👤 <b>'+esc(patLabel(p))+'</b>'+(ageOf(p)?' · '+ageOf(p):''); }
  else { el.hidden=true; el.textContent=''; }
}
function rrn6birth(v){
  var d = String(v||'').replace(/[^0-9]/g,'').slice(0,6);
  return d;
}
function normDate(v){
  var s = String(v||'').trim();
  var m = /^(19\d{2}|20\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/.exec(s);
  if(!m){ var d8 = s.replace(/[^0-9]/g,''); if(/^(19\d{2}|20\d{2})\d{4}$/.test(d8)) m = [d8, d8.slice(0,4), d8.slice(4,6), d8.slice(6,8)]; }
  if(!m) return '';
  var y = +m[1], mo = +m[2], d = +m[3];
  if(y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return y + '-' + x11Pad(mo) + '-' + x11Pad(d);
}
function hourOptions(sel){
  var cur = parseInt(String(sel||'').slice(0,2), 10);
  var o = '';
  for(var i=0;i<24;i++){
    o += '<option value="' + i + '"' + (cur===i?' selected':'') + '>' + x11Pad(i) + '시</option>';
  }
  return o;
}
/* 환자 기록의 생시 — 'HH' 또는 'HH:MM' 을 모두 받습니다 */
function hourTimeStr(hh, mm){
  var h = parseInt(String(hh||''), 10);
  if(!(h >= 0 && h <= 23)) return '';
  var m = parseInt(String(mm||'').replace(/[^0-9]/g,''), 10);
  if(!(m >= 0 && m <= 59)) m = 0;
  return x11Pad(h) + ':' + x11Pad(m);
}
/* 환자 기록의 인적·체질 값를 진료 상태(S)와 명리·안전망에 그대로 옮깁니다 */
function applyDemog(p){
  if(!p) return;
  var cal = (p.cal === '음') ? '음' : '양';
  S.pt.cal = cal;
  S.pt.hourTime = p.hourTime || '';
  S.pt.saju = p.saju || '';
  S.pt.preg = p.preg || '';
  if(p.blood) S.pt.blood = p.blood;
  ['chief','hx','pastHx','meds','ht','wt','bp'].forEach(function(k){ S.pt[k] = p[k] || ''; });
  S.x11.cal = cal;
  S.x11.ldate = (cal === '음') ? (p.lunarBirth || p.birth || '') : '';
  S.x11.hourKnown = p.hourTime ? '1' : '';
  S.x11.hour = p.hourTime ? String(parseInt(p.hourTime, 10)) : '';
  S.x11.min = (p.hourTime && String(p.hourTime).indexOf(':') > 0) ? String(p.hourTime).split(':')[1].slice(0,2) : '';
  S.x11.blon = p.blon || '';
  S.x11.bplace = p.bplace || '';
  S.x11.sajuManual = (p.saju || '');
  if(!S.x11.g) S.x11.g = {};
  S.x11.g.preg = p.preg || '';
  /* 실제 생일이 있으면 주민앞 6자리에서 만든 생년월일보다 우선합니다 */
  S.pt.realBirth = p.realBirth || '';
  S.pt.birthSrc = p.birthSrc || (p.realBirth ? 'real' : '');
  var _pb = patBirthOf(p);
  if(_pb) S.pt.birth = _pb;
}

/* ── 1단계 · 환자 정보 & 진료 기록 (10차) ── */
function quickPtCard(){
  var b = bmiOf(S.pt.ht, S.pt.wt);
  var h = '<div class="card live" id="step1">'+
   '<h2><span class="no">1</span>환자 정보 & 진료 기록<span class="src">1단계 · 대화하면서 기록</span></h2>'+
   '<details class="fold" id="smart-fold" style="margin:2px 0 10px"><summary>📋 차트·카톡 내용 한 번에 붙여넣기 <span class="k" style="font-weight:600">자동 채우기 — 생년월일시·사주·혈액형·임신·복약·검사</span></summary><div class="fold-body">' + smartCard('exam') + '</div></details>'+
   '<div class="s1-grid">'+
    '<div>'+
     '<div class="grid2" style="margin-bottom:8px">'+
      '<label class="field" style="margin:0"><span class="flabel">이름</span><input class="inp" data-t="pt.name" value="'+esc(S.pt.name)+'" placeholder="홍길동"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">실제 생일 <span class="k">사주 바로 연동 · 양력</span></span><input class="inp" type="text" inputmode="numeric" maxlength="10" data-t="pt.birth" value="'+esc(S.pt.birth)+'" placeholder="1945-08-15"></label>'+
     '</div>'+
     '<div class="grid3" style="margin-bottom:8px">'+
      '<label class="field" style="margin:0"><span class="flabel">주민앞 6자리 <span class="k">생일 없을 때만</span></span><input class="inp" data-t="pt.rrn6" inputmode="numeric" maxlength="6" value="'+esc(S.pt.rrn6||'')+'" placeholder="450815"></label>'+
      '<div class="field" style="margin:0"><div class="flabel">성별</div>'+chipsRaw('pt.sex',[{v:'남',l:'남'},{v:'여',l:'여'}],false)+'</div>'+
      '<label class="field" style="margin:0"><span class="flabel">전화번호</span><input class="inp" type="tel" inputmode="tel" data-t="pt.phone" value="'+esc(S.pt.phone)+'" placeholder="010-0000-0000"></label>'+
     '</div>'+
     '<label class="field" style="margin-bottom:8px"><span class="flabel">주소</span><input class="inp" data-t="pt.addr" value="'+esc(S.pt.addr)+'" placeholder="부산 동래구 중앙대로1325번길 29"></label>'+
     '<div class="grid3" style="margin-bottom:6px">'+
      '<label class="field" style="margin:0"><span class="flabel">키(cm)</span><input class="inp" inputmode="decimal" data-t="pt.ht" value="'+esc(S.pt.ht)+'" placeholder="172"></label>'+
      '<label class="field" style="margin:0"><span class="flabel">몸무게(kg)</span><input class="inp" inputmode="decimal" data-t="pt.wt" value="'+esc(S.pt.wt)+'" placeholder="68"></label>'+
      '<div class="field" style="margin:0"><div class="flabel">체질량지수</div><b class="bmiout" id="bmi-out" style="display:inline-block;margin:2px 0 0">'+(b===null?'BMI 자동':'BMI '+b.toFixed(1)+' · '+bmiLabel(b))+'</b></div>'+
     '</div>'+
     '<div class="legend" id="rrn-legend" style="font-size:11.5px">'+rrnLegendHTML()+'</div>'+
     '<details class="fold" style="margin-top:7px"><summary>생일 원본 · 혈압 · 이메일</summary><div class="fold-body">'+
       '<div class="grid3">'+
        '<label class="field" style="margin:0"><span class="flabel">음력 생일 <span class="k">음력으로 넣었을 때</span></span><input class="inp" type="text" inputmode="numeric" maxlength="10" data-t="pt.lunarBirth" value="'+esc(S.pt.lunarBirth||'')+'" placeholder="1974-01-21"></label>'+
        '<label class="field" style="margin:0"><span class="flabel">혈압</span><input class="inp" data-t="pt.bp" value="'+esc(S.pt.bp)+'" placeholder="120/80"></label>'+
        '<label class="field" style="margin:0"><span class="flabel">이메일</span><input class="inp" type="email" inputmode="email" data-t="pt.email" value="'+esc(S.pt.email)+'" placeholder="name@example.com"></label>'+
       '</div><div class="hint" style="margin-top:5px">음력 생일은 양력으로 환산해 사주를 냅니다 — 위 실제 생일은 늘 양력 기준으로 넣으십시오.</div></div></details>'+
    '</div>'+
    '<div class="saju" id="saju-panel">'+sajuBodyHTML()+'</div>'+
   '</div>'+
   '<div class="rec-row" style="margin-top:11px">'+
    '<label class="field" style="margin:0"><span class="flabel">주소증 <span class="k">환자 말 그대로</span></span><textarea class="inp hx" data-t="pt.chief" placeholder="예) 두 달 전부터 잠을 못 자고 가슴이 답답함">'+esc(S.pt.chief)+'</textarea></label>'+
    '<label class="field" style="margin:0"><span class="flabel">현병력 <span class="k">언제부터 어떻게</span></span><textarea class="inp hx" data-t="pt.hx" placeholder="예) 9월부터 업무량이 늘며 잠이 깨고, 밤에 가슴이 답답. 10월 위내시경 정상. 한약 두 달 복용 후 별무변화">'+esc(S.pt.hx)+'</textarea></label>'+
    '<label class="field" style="margin:0"><span class="flabel">기왕력 <span class="k">수술·앓아 온 병</span></span><textarea class="inp hx" data-t="pt.pastHx" placeholder="예) 2019 담낭절제, 고혈압 10년, 갑상선약 복용">'+esc(S.pt.pastHx||'')+'</textarea></label>'+
    '<label class="field" style="margin:0"><span class="flabel">복용약 <span class="k">지금 먹는 약</span></span><textarea class="inp hx" data-t="pt.meds" placeholder="예) 혈압약(암로디핀), 와파린, 소화제 간헐">'+esc(S.pt.meds)+'</textarea></label>'+
   '</div>'+
   '<div class="grid3" style="margin-top:9px">'+
    '<label class="field" style="margin:0"><span class="flabel">언제부터</span><input class="inp" data-t="pt.onset" value="'+esc(S.pt.onset)+'" placeholder="2개월 전"></label>'+
    '<label class="field" style="margin:0"><span class="flabel">언제 심한가</span><input class="inp" data-t="pt.aggr" value="'+esc(S.pt.aggr)+'" placeholder="밤에, 식후"></label>'+
    '<label class="field" style="margin:0"><span class="flabel">어떻게 하면 낫나</span><input class="inp" data-t="pt.relief" value="'+esc(S.pt.relief)+'" placeholder="눕거나 따뜻하게"></label>'+
   '</div>'+
   '</div>';
  return h;
}
/* OK차트 PDF·복붙·한 줄 — 필요할 때만 펼치는 compact 바 */
function toolsFold(){
  return '<details class="fold" id="tools-fold"><summary>📋 OK차트 PDF · 복붙 · 한 줄 입력 <span class="k" style="font-weight:600;color:var(--ink3)">인적사항·복진·맥·설·증상을 한 번에</span></summary><div class="fold-body">'+
   '<div class="toolbar-compact" style="margin:2px 0 9px"><span class="pw" style="font-size:11.5px;color:var(--ink3)">PDF·붙여넣은 글은 이 브라우저에서만 처리되고 서버로 가지 않습니다 · 주민번호 뒷자리는 읽는 즉시 버립니다</span></div>'+
   pdfCard('q') + pasteCard('q') + oneLineCard() + '</div></details>';
}

/* ── OK차트 붙여넣기 ── */
function pasteCard(pre){ return null; }
var PASTE_SAMPLE = '성명: 홍길동  (900101-1******)  남\n연락처: 010-1234-5678\n주소: 부산 동래구 중앙대로1325번길 29 4층\n주소증: 두 달 전부터 잠을 못 자고 가슴이 답답함\n복진: 복탄력 2, 흉부 거안 4, 흉협고만 3, 계령괴 좌 2, 정재심하 압통 2, 심하비 3, 천추혈 압통 2, 복만 4\n맥: 부현세\n설: 홍, 황태, 건조\n불면, 구고, 변비, 손발 참';

function analyzePaste(pre){ return null; }

/* ═══════════════════════════════════════════════════════════════════════
   스마트 붙여넣기 — 차트·카톡 글에서 인적·체질·임신·검사·복약까지 한 번에 (2026-12-01)
   · 환자 추가 폼과 1단계 진료 흐름에서 같은 파서를 씁니다.
   · OK차트 복붙 분석(parseChart)은 복진·맥·설·증상을, 이 파서는 생년월일시·
     사주 8글자·혈액형·임신·수유·복용약·혈압·혈당·체온·키·몸무게를 맡습니다.
   ═══════════════════════════════════════════════════════════════════════ */
var SMART_SAMPLE = '성명: 홍길동 (450815-1******) 남\n생년월일 1945-08-15 양력 · 태어난 시 오전 9시\n사주 계축 임술 무자 기미 · 혈액형 O형 · 임신 해당 없음\n연락처: 010-1234-5678\n주소: 부산 동래구 중앙대로1325번길 29 4층\n복용약: 와파린, 혈압약(암로디핀)\n기왕력: 2019 담낭절제, 고혈압 10년\n혈압 130/85 / 공복혈당 118 / 키 172 몸무게 68\n주소증: 두 달 전부터 잠을 못 자고 가슴이 답답함\n현병력: 9월부터 업무량이 늘며 증상 시작';
var SMART_MEDS = ['와파린','아스피린','클로피도그렐','항응고제','혈압약','암로디핀','로사르탄','노바스크','아테놀롤','당뇨약','메트포르민','인슐린','글리메피리드','스타틴','아토르바스타틴','로수바스타틴','갑상선약','씬지로이드','스테로이드','소염진통제','이부프로펜','아세트아미노펜','우울증약','수면제','피임약','오메가','비타민','한약'];
var SMART_DX = ['고혈압','당뇨','갑상선','고지혈증','심장병','부정맥','신장병','간질환','위염','위궤양','역류성식도염','천식','통풍','빈혈','우울증','불면증','골다공증','유방암','위암','폐암','간암','대장암','갑상선암','자궁암','전립선암','암\s*(?:진단|수술|치료)'];
var SMART_JI_H = {자:0, 축:1, 인:3, 묘:5, 진:7, 사:9, 오:11, 미:13, 신:15, 유:17, 술:19, 해:21};

function smartParse(raw){ return null; }
function smartApplyExam(o){ return null; }
function smartApplyForm(o){ return null; }
function smartOutHTML(o){ return null; }
function smartGo(pre){ return null; }
function smartCard(pre){ return null; }

/* ── 빠른 복진 ── */
var QUICK_ABD = ['jeongjae','bokryang','bitGyeon','subun','gyeryeong','hypoHeat','hypoHeui','hypoWater','lowerPain','lowerHyeongeup','rectus','waterSound'];
function quickAbdCard(){ return null; }
/* ═══════════════════════════════════════════════════════════════════════
   맥진 — 기본 8맥(부·침 / 지·삭 / 활·삽 / 현·완) + 나머지 28맥 펼치기 + 맥 설명 (2026-12-01)
   ═══════════════════════════════════════════════════════════════════════ */
var PULSE_CORE = __dxInert;
var PULSE_EXTRA = __dxInert;
var PULSE_INFO = __dxInert;
function pulseLabelOf(v){
  var it = PULSEL.filter(function(x){ return x.v === v; })[0];
  if(it) return it.l;
  var info = PULSE_INFO[v];
  return v + (info && info.han ? '(' + info.han + ')' : '');
}
function pulseChipHTML(v){
  var on = S.pulse.indexOf(v) >= 0;
  return '<button type="button" class="chip" data-k="pulse" data-v="' + esc(v) + '" data-m="1" aria-pressed="' + on + '">' + esc(pulseLabelOf(v)) + '</button>' +
    '<button type="button" class="pbtn" data-pdesc="' + esc(v) + '" title="' + esc(v) + '맥 설명" aria-label="' + esc(v) + '맥 설명">?</button>';
}
function pulseCoreHTML(){
  return '<div class="pulse-pairs">' + PULSE_CORE.map(function(pair){
    return '<div class="pulse-pair">' + pair.map(function(v){ return pulseChipHTML(v); }).join('') + '</div>';
  }).join('') + '</div>';
}
function pulseExtraHTML(){
  var picked = PULSE_EXTRA.filter(function(v){ return S.pulse.indexOf(v) >= 0; });
  return '<details class="grp"' + (picked.length ? ' open' : '') + '><summary>➕ 나머지 20맥 추가 <span class="cnt">' + (picked.length ? picked.length : '') + '</span></summary>' +
    '<div class="grp-body"><div class="chips sm">' + PULSE_EXTRA.map(function(v){
      return '<span class="pulse-cell">' + pulseChipHTML(v) + '</span>';
    }).join('') + '</div>' +
    '<div class="legend" style="margin-top:6px">기본 8맥에 이 20맥을 더하면 28맥이 됩니다. 필요할 때만 골라 더하십시오. ' +
    '? 를 누르면 그 맥의 <b>뜻 · 손끝 감각 · 감별 포인트 · 임상 의의</b>가 나옵니다.</div></div></details>';
}
function pulseRich(txt){
  return esc(String(txt || '')).replace(/&lt;b&gt;/g, '<b>').replace(/&lt;\/b&gt;/g, '</b>');
}
/* 맥 설명 — 뜻 · 손끝 감각 · 감별 포인트 · 임상 의의 네 줄 (2026-12-01 보강) */
function pulseRowHTML(label, txt, cls){
  if(!txt) return '';
  return '<div class="prow' + (cls ? ' ' + cls : '') + '"><span class="pl">' + label + '</span>' +
    '<div class="pt">' + pulseRich(txt) + '</div></div>';
}
function pulseDescHTML(v){
  var info = PULSE_INFO[v] || {};
  var lab = pulseLabelOf(v);
  var body = pulseRowHTML('뜻', info.def) + pulseRowHTML('손끝', info.feel) +
             pulseRowHTML('감별', info.diff, 'diff') + pulseRowHTML('임상', info.mean);
  if(!body) body = '<div class="pt pv-none">이 맥의 설명이 아직 준비되지 않았습니다.</div>';
  return '<div class="pdesc"><div class="phd">' +
    '<b>' + esc(lab) + '맥' + (info.han && lab.indexOf('(') < 0 ? ' ・ ' + esc(info.han) : '') + '</b>' +
    '<button type="button" class="px" data-pdesc-close="1" aria-label="닫기">✕</button></div>' + body + '</div>';
}
function quickTmCard(){ return null; }
function quickSxCard(){ return null; }
function oneLineCard(){ return null; }
function panelQuick(){ return null; }
/* ↑ 분류표로 돌아가기 — 토글을 열어 상세로 들어간 뒤 스크롤 없이 질문창·분류표로 (14차) */
function secBackHTML(n, label){
  return '<div class="sec-foot"><button class="btn mini sec-back" type="button" data-sec-back="'+n+'">↑ '+(label||'분류표로 돌아가기')+'</button></div>';
}

/* ═══════════════════════════════════════════════════════════════
   13차 — ① 빠른 진료 질문창 (2026-12-03 원장님 지시)
   “환자 차트를 불러오거나, 환자이름을 언급하면서 오늘 증상 변화·복진 변화를
    말하고 어떤 처방이 좋을지 묻는 창이 제일 먼저” → 이름 매칭(동명이인 선택)
    → 최근 기록에 오늘 변화를 겹쳐 제안 → 날짜별 차트에 기록.
   ═══════════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════════
   14차 — ① 대화형 진료 질문창 (2026-12-03 원장님 지시)
   “환자 차트 없어도 김옥순님 복진과 증상 넣으면 바로 아래에 대답이 뜨도록
    해서 그 대화가 이어나갈 수 있게 해주고 그 결과를 임시 저장하고 다음에
    챠트 정식으로 만들 수 있도록 하자”
   “김옥순님 이야기 하고 다른 이야기 하고 쭉 이어나가도 나중에 각각 인식해서
    환자 챠트도 생성할 수 있고 챠트가 있으면 거기에 날자별로 추가되도록”
   → 적은 글을 이름별로 갈라 대화 턴으로 쌓고(이 기기에 자동 임시 저장),
     턴마다 변증·처방을 질문창 바로 아래에 바로 내며, [환자별 차트 반영]에서
     새 환자 차트를 만들거나 기존 차트에 날짜별 기록으로 옮깁니다.
   ═══════════════════════════════════════════════════════════════ */
var QC = {txt:'', openFull:false, msg:'', clearAt:0};
var QT_KEY = 'gaonjari_dx_qthread_v1';
var QT_KEY_ENC = 'gaonjari_dx_qthread_enc_v1';
var QT = {v:2, turns:[], saved:''};
var QT_SEX = {};
var QT_STOP = ['오늘','어제','내일','지난','이번','다음','환자','그분','이분','저분','방금','지금','아까','금일','이름','생일','복진','증상','처방','맥','설','그럼','그러면','다시','계속','위와','같이','좀'];
function todayStr(){ var d=new Date(), p=function(n){ return (n<10?'0':'')+n; }; return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
function timeStr(){ var d=new Date(), p=function(n){ return (n<10?'0':'')+n; }; return p(d.getHours())+':'+p(d.getMinutes()); }

/* ── 임시 저장 (이 기기) ─────────────────────────────────────────── */
function qtSave(){
  QT.saved = timeStr();
  var txt;
  try{ txt = JSON.stringify(QT); }catch(e){ return; }
  if(PAT.mode === 'plain'){ try{ localStorage.setItem(QT_KEY, txt); }catch(e){} return; }
  if(PAT.mode === 'unlocked' && PAT.key){
    var key = PAT.key, salt = PAT.salt, iter = PAT.iter;
    try{
      patSeal(txt, key, salt, iter).then(function(rec){
        try{ localStorage.setItem(QT_KEY_ENC, JSON.stringify(rec)); }catch(e){}
      }).catch(function(){});
    }catch(e){}
  }
}
function qtLoad(){
  QT = {v:2, turns:[], saved:''};
  try{
    var raw = localStorage.getItem(QT_KEY);
    if(raw){
      var o = JSON.parse(raw);
      if(o && Array.isArray(o.turns)) QT = {v:2, turns:o.turns, saved:o.saved||''};
    }
  }catch(e){ QT = {v:2, turns:[], saved:''}; }
  if(PAT.mode === 'unlocked' && !QT.turns.length) qtOpenEnc();
}
function qtOpenEnc(){
  try{
    var raw = localStorage.getItem(QT_KEY_ENC);
    if(!raw || !PAT.key) return;
    var rec = JSON.parse(raw);
    patOpenRec(rec, PAT.key).then(function(o){
      if(o && Array.isArray(o.turns) && o.turns.length){ QT = {v:2, turns:o.turns, saved:o.saved||''}; renderPanels(); }
    }).catch(function(){});
  }catch(e){}
}
function qtMigrate(){
  if(PAT.mode === 'unlocked'){
    try{ localStorage.removeItem(QT_KEY); }catch(e){}
    try{ localStorage.removeItem(QT_KEY_ENC); }catch(e){}
    qtSave();
  }
}

/* ── 소견 누적 ─────────────────────────────────────────────────── */
function qtEmptyFind(){ return null; }
function qtMerge(dst, src){ return null; }

/* ── 이름 읽기 — 저장된 환자 이름이 먼저, 없으면 “○○님·○○ 환자” ── */
function qtCandsOf(name){ return null; }
function qtFindPatient(name){ return null; }
function qtNamesIn(txt){ return null; }

/* ── 그 턴까지의 상태 (환자 최근 차트 + 이 대화 누적 소견) ───────── */
function qtStateOf(t){ return null; }
function qtAssess(st){ return null; }
function qtAnswerTurn(t){ return null; }

/* ═══════════════════════════════════════════════════════════════
   15차 — ① 질문창의 처방 질문 · ② 모르는 처방의 내 고유처방 등록
   (2026-12-03 원장님 지시)
   “반하사심탕 처방을 알아?” “백인은 어때?” “시모당작불면 처방을 알아?”
   — 처방 자체를 묻는 말은 복진·증상 기록이 아닙니다. 직전 환자의
     진단을 그대로 되풀이하지 않고, 그 처방의 정식 명칭·구성·1첩
     용량·적응증·복진 기준을 카드로 내고, 대화 중인 환자가 있으면
     그 소견과의 궁합만 덧붙입니다.
   — 합방기 549 · 고전사전 255 · 옥천당 탕제 · ⭐ 내 고유처방 어디에도
     없으면 모른다고 밝히고, 그 자리에서 내 고유처방으로 등록하는
     폼을 엽니다(이 기기 localStorage, 기존 상용방 저장 키 그대로).
   ═══════════════════════════════════════════════════════════════ */
var RXQ_INTENT = /(처방|알아|아나|아세요|아십니까|어때|어떤가|어떻|뭐야|무엇|설명|해설|구성|약재|알려|궁금|써도|쓸까|쓰면|쓰나|되나|되는지|적응|효능|언제|어디에)/;
var RXQ_STOP = ['어떤','무슨','이거','그거','저거','이것','그것','무엇','어느','좋을','좋은','이게','그게','우리','환자','선생','원장','처방','약재','그럼','그러면','이런','저런','그런'];
var RXQ_IDX = null;
function rxqNormName(s){ return null; }

/* 처방 이름 색인 — ⭐ 내 고유처방(이름·별칭) · 합방기 549 · 고전사전 255 · 옥천당 탕제 */
function rxqIndex(){ return null; }

/* 글 안에서 아는 처방 이름 찾기 — 긴 이름이 먼저.
   이름에 조사가 붙은 것은 같은 이름으로 보고, 더 긴 낯선 토막이면
   (‘시모당작불면’ 안의 ‘당작’처럼) 아는 처방으로 우기지 않고 모르는 이름으로 돌립니다. */
var RXQ_PARTICLE = /^(은|는|이|가|을|를|의|에|로|으로|도|만|과|와|랑|이랑|이란|라는|인가|요|좀|은요|는요|이요|입니다|인데|이고|처방|처방은|처방이|처방을|처방에|구성|약재|설명)$/;
function rxqFindKnown(rest){ return null; }
/* 환자 이름만 걷어냄 — ‘백인은’ 같은 말을 이름으로 잡지 않게 */
function rxqStripNames(txt){ return null; }
function rxqCleanCand(s){ return null; }
/* 모르는 처방 이름 뽑기 — “○○ 처방을 알아?” 꼴에서만 */
function rxqFindUnknown(rest){ return null; }
/* 모르는 이름 안에 걸리는 약어 — 힌트 한 줄로만 (같은 약어는 하나로) */
function rxqHints(cand){ return null; }
/* 이 글이 처방 질문인가 → {name, found, asked, raw, hint} | null */
function rxqParse(txt){ return null; }
function rxqHasFinding(txt){ return null; }

/* 이름 → 처방 자료 (내 고유처방 → 합방기 → 옥천당 → 고전사전 순) */
function rxqResolve(name){ return null; }

/* 대화 중 그 환자의 상태 (직전 환자 턴의 누적 소견) */
function rxqCtxState(t){ return null; }
function rxqStateLine(st){ return null; }

/* 구성 · 1첩 용량 */
function rxqCompHTML(d){ return null; }
/* 적응증 · 복진 기준 */
function rxqInfoHTML(d){ return null; }
/* 지금 소견과의 궁합 — 합방기 ‘처방에 물어보기’의 궁합 계산을 그대로 씁니다 */
function rxqFitBlockHTML(t, d){ return null; }

/* 답변 카드 */
function rxqAnsHTML(t){ return null; }

/* 등록 폼 — ① 처방 조합 ② 약재 직접 + ③ 메모·적응증 */
function rxqFormHTML(t){ return null; }
function rxqFormPrevHTML(t){ return null; }
/* 등록 저장 — 기존 ⭐ 내 상용방 저장소(gaonjari_dx_custom_rx_v1)에 그대로 들어갑니다 */
function rxqRegister(tid){ return null; }
/* 처방 카드에서 분류표로 켜기 */
function rxqAdd(name){ return null; }

/* ── 묻기 ──────────────────────────────────────────────────────── */
function qcAsk(){ return null; }
function qcTurn(txt){ return null; }
function qcLoadPatient(p, turn){ return null; }

/* ── 화면 ──────────────────────────────────────────────────────── */
function qcCard(){
  return '<div class="card live qc-card" id="qc-card">'+
    '<h2><span class="no">🩺</span>만능 질문창 — 먼저 물으십시오<span class="src">이름·오늘 변화 → 바로 답 → 차트</span></h2>'+
    '<p class="card-sub">환자 <b>이름과 오늘의 복진·증상</b>을 말하듯 적으십시오. 차트가 없어도 <b>바로 아래에 대답이 뜨고</b>, 이어서 적으면 <b>같은 대화로 쌓입니다</b>. 대화는 이 기기에 <b>자동 임시 저장</b>되고, 나중에 <b>환자별 차트</b>로 옮깁니다.</p>'+
    '<div class="qc-in"><textarea class="inp" id="qc-text" rows="2" placeholder="예) 김옥순 오늘 어지럽고 복탄력 2 흉부 거안 3 현맥인데 어떤 처방이 좋을까요?">'+esc(QC.txt)+'</textarea>'+
    '<button class="btn primary qc-go" type="button" id="qc-go">묻기</button></div>'+
    '<div class="qc-hint">복진은 <b>복탄력 2 · 거안 3</b>처럼 숫자로, 증상은 이름으로 읽습니다. 이름을 다시 적지 않아도 <b>직전 환자 이야기로 이어집니다</b>.</div>'+
    qtBarHTML()+
    '<div id="qc-out" class="qc-thread">'+qcThreadHTML()+'</div></div>';
}
function qtBarHTML(){
  var n = QT.turns.length;
  var h = '<div class="qt-bar">';
  h += '<span class="qt-n">'+(n ? ('대화 <b>'+n+'</b>턴 · 이 기기에 임시 저장'+(QT.saved?' ('+esc(QT.saved)+')':'')) : '아직 대화가 없습니다 — 한 줄이면 답이 나옵니다')+'</span>';
  if(n){
    h += '<button class="btn mini" type="button" data-qt-clear="1">'+(QC.clearAt ? '정말 새 대화로 지우기' : '새 대화')+'</button>';
    if(QC.clearAt) h += '<button class="btn mini" type="button" data-qt-clear="0">그만두기</button>';
  }
  h += '</div>';
  return h;
}
function qcThreadHTML(){
  if(!QT.turns.length) return qcWelcomeHTML();
  var h = '';
  QT.turns.forEach(function(t, i){ h += qcTurnHTML(t, i); });
  h += qtPatPanelHTML();
  return h;
}
function qcWelcomeHTML(){ return null; }
function qcTurnHTML(t, i){ return null; }
function qtFindText(t){ return null; }
function qtFlagsText(A){ return null; }
function qtSajuRec(p){ return null; }
function qtSajuHTML(p){ return null; }
function qtNaraText(t){ return null; }
function qtNaraBtn(t){
  var txt = qtNaraText(t);
  if(window.__GAON_MINI) return '<a class="btn mini qt-nara" href="prompt:'+esc(txt)+'">💬 나래에게 더 묻기</a>';
  return '<button class="btn mini qt-nara" type="button" data-qt-nara="'+esc(txt)+'">💬 나래에게 더 묻기</button>';
}
function qcAnsHTML(t){ return null; }

/* ── 환자별 차트 반영 ───────────────────────────────────────────── */
function qtGroups(){ return null; }
function qtPatPanelHTML(){ return null; }
function qtGroupHTML(g){ return null; }

/* ── 차트 쓰기 ─────────────────────────────────────────────────── */
function qtVisitOf(st, t, A, sel, dt, asks){ return null; }
function qtWriteChart(g, dt, sel){ return null; }
function qtRecordTurn(tid){ return null; }
function qtRecordGroup(ix){ return null; }

/* ── 날짜별 처방·진료 기록 (환자 차트 타임라인) ─────────────────── */
function visitTimelineHTML(p, open){
  var vs = (p && p.visits ? p.visits.slice() : []).sort(function(a,b){ return String(b.at||'').localeCompare(String(a.at||'')); });
  if(!vs.length) return '<div class="qc-note">아직 날짜별 기록이 없습니다.</div>';
  var h = '<details class="qc-tl"'+(open?' open':'')+'><summary>📅 날짜별 처방·진료 기록 <span class="k">'+vs.length+'회</span></summary><div class="qc-tlbody">';
  vs.forEach(function(v){
    var rx = (v.rx||[]).map(function(r){ return r.n+(r.g?'('+r.g+')':''); }).join(' · ') || '처방 없음';
    var ab = v.abd || {};
    var abdT = ['복탄력','흉부 거안','흉부 희안'].map(function(k){ return ab[k]!=null ? k.replace('흉부 ','')+' '+ab[k] : ''; }).filter(Boolean).join(' · ');
    var hb = v.snap && v.snap.hab && v.snap.hab.calc;
    var habT = '';
    if(hb){
      var herbs = (hb.order||[]).slice(0,6).map(function(n){ return n+(hb.herbs&&hb.herbs[n]!=null?' '+hb.herbs[n]:''); }).join(' · ');
      habT = [(hb.days?hb.days+'일분':''),(hb.chub?hb.chub+'첩':''),(hb.count?'약재 '+hb.count+'종':''),(hb.total?'총 '+hb.total+'g':'')].filter(Boolean).join(' · ')+(herbs?' — '+herbs:'');
    }
    var sj8 = v.saju8 || sajuPaljaOf(v.snap && v.snap.pt);
    h += '<div class="tl-row"><div class="tl-d"><b>'+esc(String(v.at||'').slice(0,10))+'</b><span>'+esc(String(v.at||'').slice(11,16))+'</span></div><div class="tl-b">'+
      '<div class="tl-rx">'+esc(rx)+'</div>'+
      '<div class="tl-sub">'+[v.main?esc(v.main+'병'):'', abdT?esc(abdT):'', (v.pulse&&v.pulse.length)?'맥 '+esc(v.pulse.join('·')):''].filter(Boolean).join(' · ')+'</div>'+
      (habT?'<div class="tl-hab">합방 '+esc(habT)+'</div>':'')+
      (sj8?'<div class="tl-saju">사주 '+esc(sj8)+'</div>':'')+
      (v.chief?'<div class="tl-chief">'+esc(String(v.chief).slice(0,120))+'</div>':'')+
      (v.ask?'<div class="tl-ask">물음: '+esc(String(v.ask).slice(0,100))+'</div>':'')+
      '<div class="tl-acts"><button class="btn mini" type="button" data-visit-load="'+esc(v.at)+'" data-pid="'+p.id+'">이 기록 열기</button>'+
        '<details class="tl-edit"><summary>고치기·지우기</summary><div class="tl-editbody">'+
          '<label class="field" style="margin:0"><span class="flabel">진료일</span><input class="inp" type="date" data-visit-date="'+esc(v.at)+'" data-pid="'+p.id+'" value="'+esc(String(v.at||'').slice(0,10))+'"></label>'+
          '<label class="field" style="margin:0"><span class="flabel">처방 <span class="k">· 로 나누어</span></span><input class="inp" data-visit-rx="'+esc(v.at)+'" data-pid="'+p.id+'" value="'+esc((v.rx||[]).map(function(r){ return r.n; }).join(' · '))+'" placeholder="시함흉탕 · 반하사심탕"></label>'+
          '<label class="field" style="margin:0"><span class="flabel">메모</span><textarea class="inp" rows="2" data-visit-memo="'+esc(v.at)+'" data-pid="'+p.id+'">'+esc(v.memo||'')+'</textarea></label>'+
          '<div class="tl-acts"><button class="btn mini primary" type="button" data-visit-save="'+esc(v.at)+'" data-pid="'+p.id+'">저장</button>'+
          '<button class="btn mini" type="button" data-visit-del="'+esc(v.at)+'" data-pid="'+p.id+'">삭제</button></div>'+
        '</div></details></div></div></div>';
  });
  return h + '</div></details>';
}
function visitSave(pid, at){
  var p = findPat(pid); if(!p) return;
  var v = (p.visits||[]).filter(function(x){ return x.at===at; })[0];
  if(!v){ toast('기록을 찾지 못했습니다'); return; }
  var qd = document.querySelector('[data-visit-date="'+at+'"][data-pid="'+pid+'"]');
  var qr = document.querySelector('[data-visit-rx="'+at+'"][data-pid="'+pid+'"]');
  var qm = document.querySelector('[data-visit-memo="'+at+'"][data-pid="'+pid+'"]');
  var nd = normDate(qd ? qd.value : '');
  if(nd){ var tm = String(at||'').slice(10) || 'T09:00:00'; v.at = nd + tm; }
  if(qr){
    var prev = {};
    (v.rx||[]).forEach(function(r){ prev[r.n]=r; });
    v.rx = String(qr.value||'').split(/[·,\/\n]/).map(function(s){ return s.trim(); }).filter(Boolean).map(function(n){
      return prev[n] || { n:n, g:'宜', e:0 };
    });
  }
  if(qm) v.memo = qm.value;
  p.updated = nowISO(); savePS();
  renderPatList(); renderPanels();
  toast('기록을 고쳤습니다');
}
function visitDelete(pid, at, btn){
  var p = findPat(pid); if(!p) return;
  /* 미니앱은 confirm() 창이 뜨지 않습니다 — 버튼을 한 번 더 누르면 지우는 방식으로 */
  if(btn && btn.getAttribute('data-armed') !== '1'){
    btn.setAttribute('data-armed', '1');
    btn.textContent = '정말 지울까요?';
    btn.classList.add('danger');
    setTimeout(function(){
      try{ if(btn.getAttribute('data-armed') === '1'){ btn.setAttribute('data-armed', ''); btn.textContent = '삭제'; btn.classList.remove('danger'); } }catch(e){}
    }, 5000);
    return;
  }
  p.visits = (p.visits||[]).filter(function(x){ return x.at!==at; });
  p.updated = nowISO(); savePS();
  renderPatList(); renderPanels(); syncCurPatChip();
  toast('기록을 지웠습니다');
}
function visitLoad(pid, at){
  var p = findPat(pid); if(!p) return;
  if(!loadVisit(pid, at)){ toast('이 기록에는 되살릴 내용이 없습니다'); return; }
  applyDemog(p);
  setMode('quick');
  toast(patLabel(p)+' — '+String(at||'').slice(0,10)+' 기록을 열었습니다');
}
/* ── 사주 모듈 카드 · 실제 생일 우선 ─────────────────────────────── */
function sajuRecNow(){ return null; }
var SM_MEMO = {k:'', v:null};
function sajuPaljaOf(pt){ return null; }
function sajuBriefNow(rec){ return null; }
function sajuModCard(){ return null; }
function smApplyBirth(){ return null; }
/* 사주 3축 참고 — 생년월일시가 든 환자면 치료 단계에도 같은 엔진의 한 줄을 붙입니다.
   (17차 연동 · 복진·처방 판정은 그대로 1순위, 사주는 보조) */
function txSajuLine(){ return null; }
/* 2단계 치료로 잇는 짧은 카드 */
function treatmentLinkCard(){
  var a = __dxLastAssess();
  var main = (a.yukSorted && a.yukSorted[0][1]>0) ? a.yukSorted[0][0] : '';
  var top = a.list.filter(function(x){ return x.eff>=1.5; }).slice(0,3);
  return '<div class="card tx-link" id="tx-link">'+
    '<h2><span class="no">2</span>치료 — 처방·합방<span class="src">진단 결과가 오른쪽·아래 결과로 이어집니다</span></h2>'+
    '<p class="card-sub">복진·문진으로 잡힌 육경병에 맞춰 처방 후보를 켜고, 합방기로 약재·용량을 내고 조제지로 인쇄합니다.</p>'+
    '<div class="tx-line"><b>'+(main?main+'병':'변증 미정')+'</b> <span>'+esc(a.heosil||'')+'</span></div>'+
    (top.length?'<ul class="tx-rx">'+top.map(function(x){ return '<li><b>'+esc(x.n)+'</b> <i>'+gradeOf(x)+'</i></li>'; }).join('')+'</ul>':'<div class="qc-note">처방 후보가 나오려면 복진이나 주증상이 더 필요합니다.</div>')+
    txSajuLine()+
    '<div class="tx-acts"><button class="btn primary" type="button" data-goto-results>2·3단계 결과 열기</button>'+
    '<button class="btn mini" type="button" data-hab-open>표준 합방기</button></div></div>';
}

/* ── 처방 255 사전 ── */
var DICT_Q = '', DICT_FAM = '전체';
function dictCard(n){ return null; }
function dictResults(){ return null; }
function panelDict(){ return null; }

/* ── 결과 확장 ── */
function warnHTML(a){ return null; }
function sudokCard(a){ return null; }

/* ═══════════════════════════════════════════════════════════════
   4차 이벤트 · 초기화
   ═══════════════════════════════════════════════════════════════ */
function newPatientFromForm(goExam){
  var nm = (document.getElementById('pf-name')||{}).value||'';
  nm = nm.trim();
  if(!nm){ toast('이름을 넣어 주십시오'); document.getElementById('pf-name').focus(); return; }
  var rrn = rrn6birth((document.getElementById('pf-rrn')||{}).value||'');
  var ph = ((document.getElementById('pf-phone')||{}).value||'').trim();
  var ad = ((document.getElementById('pf-addr')||{}).value||'').trim();
  var me = ((document.getElementById('pf-memo')||{}).value||'').trim();
  var chiefT = ((document.getElementById('pf-chief')||{}).value||'').trim();
  var hxT = ((document.getElementById('pf-hx')||{}).value||'').trim();
  var pastT = ((document.getElementById('pf-pasthx')||{}).value||'').trim();
  var medsT = ((document.getElementById('pf-meds')||{}).value||'').trim();
  var htT = ((document.getElementById('pf-ht')||{}).value||'').trim();
  var wtT = ((document.getElementById('pf-wt')||{}).value||'').trim();
  var bpT = ((document.getElementById('pf-bp')||{}).value||'').trim();
  var sex = S.pt._newsex || '';
  var cal = S.pt._newcal || '양';
  var bdRaw = normDate((document.getElementById('pf-birth')||{}).value||'');
  var realRaw = normDate((document.getElementById('pf-real')||{}).value||'') || bdRaw;
  var hourT = hourTimeStr((document.getElementById('pf-hour')||{}).value||'', (document.getElementById('pf-hourmin')||{}).value||'');
  var blon = String((document.getElementById('pf-lon')||{}).value||'').replace(',', '.').trim();
  var bplace = String((document.getElementById('pf-place')||{}).value||'');
  if(!blon && bplace){ var _pl = x11PlaceLon(bplace); blon = (_pl===null?'':String(_pl)); }
  var sj = String((document.getElementById('pf-saju')||{}).value||'').replace(/[^가-힣]/g,'').slice(0,8);
  var bl = S.pt._newblood || '';
  var pg = S.pt._newpreg || '';
  var birth = bdRaw || (rrn ? birthFromRrn6(rrn, '') : '');
  var lunar = '';
  if(cal === '음' && bdRaw){
    lunar = bdRaw;
    var sol = x11LunarToSolar(+bdRaw.slice(0,4), +bdRaw.slice(5,7), +bdRaw.slice(8,10), false);
    if(sol) birth = sol;
  }
  /* 실제 생일이 있으면 주민앞 6자리에서 만든 생년월일을 덮어씁니다 */
  var realBirth = '';
  if(realRaw){ realBirth = realRaw; birth = realRaw; }
  var birthSrc = realBirth ? 'real' : (rrn && birth ? 'rrn' : '');
  var dup = PS.list.filter(function(x){ return x.name===nm && (x.rrn6||'')===rrn; });
  if(dup.length && !rrn){ toast('같은 이름이 있습니다 — 주민앞 6자리나 실제 생일로 구분해 주십시오'); }
  var p = upsertPatient({name:nm, rrn6:rrn, phone:ph, addr:ad, memo:me, sex:sex,
    birth:birth, realBirth:realBirth, birthSrc:birthSrc, lunarBirth:lunar, cal:cal, hourTime:hourT, saju:sj, blood:bl, preg:pg, blon:blon, bplace:bplace,
    chief:chiefT, hx:hxT, pastHx:pastT, meds:medsT, ht:htT, wt:wtT, bp:bpT});
  if(PDFP.p && PDFP.p.pt && PDFP.p.pt.name === nm && PDFP.p.visits && PDFP.p.visits.length){
    attachPdfHistory(p, PDFP.p);
  }
  savePS();
  delete S.pt._newsex; delete S.pt._newcal; delete S.pt._newblood; delete S.pt._newpreg;
  if(goExam){
    S = fresh();
    S.meta.patientId = p.id;
    S.pt.name = p.name; S.pt.rrn6 = p.rrn6||''; S.pt.birth = p.birth||''; S.pt.sex = p.sex||'';
    S.pt.phone = p.phone||''; S.pt.addr = p.addr||''; S.pt.hx = p.hx||''; S.pt.meds = p.meds||''; S.pt.blood = p.blood||'';
    S.pt.chief = p.chief||''; S.pt.pastHx = p.pastHx||'';
    applyDemog(p);
    setMode('quick');
    toast(patLabel(p)+' — 진료를 시작합니다');
  } else {
    renderPatList();
    toast(patLabel(p)+' 추가했습니다');
    ['pf-name','pf-rrn','pf-real','pf-phone','pf-addr','pf-memo','pf-birth','pf-saju','pf-chief','pf-hx','pf-pasthx','pf-meds','pf-ht','pf-wt','pf-bp','pf-hourmin','pf-lon'].forEach(function(id){ var el=document.getElementById(id); if(el) el.value=''; });
    var hsel = document.getElementById('pf-hour'); if(hsel) hsel.value = '';
    var psel = document.getElementById('pf-place'); if(psel) psel.value = '';
    renderPanels();
  }
  syncCurPatChip();
  renderPanels();
}
function saveCurrentVisit(forceNew){
  if(PAT.mode === 'locked'){
    toast('환자 기록이 잠겨 있습니다 — 환자 관리 탭에서 잠금을 먼저 풀어 주십시오');
    return;
  }
  /* 명리 카드·객관 지표에서 고친 값을 환자 기록으로 모음 */
  if(S.x11){
    S.pt.cal = S.x11.cal || S.pt.cal || '양';
    S.pt.hourTime = S.x11.hourKnown ? hourTimeStr(S.x11.hour, S.x11.min) : '';
    S.pt.blon = S.x11.blon || '';
    S.pt.bplace = S.x11.bplace || '';
    try{ S.pt.saju = x11SajuRaw(); }catch(e){}
    if(S.x11.g && S.x11.g.preg) S.pt.preg = S.x11.g.preg;
  }
  var a = __dxLastAssess();
  var top = a.list.filter(function(x){ return x.eff>=1.5; }).slice(0,3);
  var p = forceNew ? null : curPat();
  /* 실제 생일 칸에 직접 넣은 값만 '실제 생일'로 남깁니다 — 주민앞 6자리에서 만든 값은 fallback 그대로 */
  if(S.pt._birthTyped && S.pt.birth){ S.pt.realBirth = S.pt.birth; S.pt.birthSrc = 'real'; }
  else if(S.pt.realBirth){ S.pt.birth = S.pt.realBirth; S.pt.birthSrc = 'real'; }
  else if(!S.pt.birth && S.pt.rrn6){ S.pt.birth = rrnBirth(S.pt.rrn6, S.pt.cent) || ''; S.pt.birthSrc = 'rrn'; }
  delete S.pt._birthTyped;
  if(!p){
    if(!S.pt.name){ toast('환자 이름을 먼저 넣어 주십시오'); setMode('quick'); return; }
    var same = PS.list.filter(function(x){ return x.name===S.pt.name && (x.rrn6||'')===(S.pt.rrn6||''); })[0];
    p = same || upsertPatient({name:S.pt.name, rrn6:S.pt.rrn6||'', sex:S.pt.sex||'', birth:S.pt.birth||'',
      realBirth:S.pt.realBirth||'', birthSrc:S.pt.birthSrc||'',
      lunarBirth:S.pt.lunarBirth||'', cal:S.pt.cal||'양', hourTime:S.pt.hourTime||'', saju:S.pt.saju||'', preg:S.pt.preg||'',
      blon:S.pt.blon||'', bplace:S.pt.bplace||'',
      phone:S.pt.phone||'', addr:S.pt.addr||'', hx:S.pt.hx||'', meds:S.pt.meds||'', blood:S.pt.blood||'', memo:''});
    S.meta.patientId = p.id;
  } else {
    ['name','rrn6','sex','birth','realBirth','birthSrc','lunarBirth','cal','hourTime','saju','blood','preg','phone','addr','chief','hx','pastHx','meds','ht','wt','bp','blon','bplace'].forEach(function(k){ if(S.pt[k]) p[k]=S.pt[k]; });
  }
  var v = addVisit(p.id);
  syncCurPatChip();
  renderResults();
  toast(patLabel(p)+' — 진료 기록 저장 ('+(v&&v.rx.length?v.rx[0].n+' 외 '+Math.max(0,v.rx.length-1)+'건':'처방 없음')+')');
}
function setMode(m){
  if(m==='saju' && trkPub()){ m = 'quick'; toast('사주명리는 개인용에서만 열립니다 — 헤더의 🔀 로 개인용으로 바꾸십시오'); }
  if(m==='saju'){ try{ srEnsure(); }catch(e){} }
  S.meta.mode = m;
  if(m==='case'){ try{ cjRefresh(); }catch(e){} }
  document.querySelectorAll('.tabs button').forEach(function(x){ x.setAttribute('aria-selected', x.getAttribute('data-mode')===m?'true':'false'); });
  ['quick','doctor','patient','patients','dict','saju','case','photo'].forEach(function(k){
    var p = document.getElementById('panel-'+k); if(p) p.hidden = (k!==m);
  });
  var root = document.getElementById('app-root');
  if(root) root.classList.toggle('saju-only', m === 'saju');
  renderPanels();
}

/* 클릭 */
document.addEventListener('click', function(ev){
  var g;
  if((g=ev.target.closest('[data-smart-go]'))){ smartGo(g.getAttribute('data-smart-go')); return; }
  if((g=ev.target.closest('[data-smart-sample]'))){
    var spre=g.getAttribute('data-smart-sample'), sbox=document.getElementById('smart-'+spre);
    if(sbox){ sbox.value = SMART_SAMPLE; sbox.focus(); } return;
  }
  if((g=ev.target.closest('[data-smart-clear]'))){
    var spre2=g.getAttribute('data-smart-clear');
    var sbox2=document.getElementById('smart-'+spre2); if(sbox2) sbox2.value='';
    var sout2=document.getElementById('smart-out-'+spre2); if(sout2) sout2.innerHTML='';
    return;
  }
  if((g=ev.target.closest('[data-paste-go]'))){ analyzePaste(g.getAttribute('data-paste-go')); return; }
  if((g=ev.target.closest('[data-paste-sample]'))){
    var pre=g.getAttribute('data-paste-sample'), box=document.getElementById('paste-'+pre);
    if(box){ box.value = PASTE_SAMPLE; box.focus(); } return;
  }
  if((g=ev.target.closest('[data-paste-clear]'))){
    var pre2=g.getAttribute('data-paste-clear');
    var b2=document.getElementById('paste-'+pre2); if(b2) b2.value='';
    var o2=document.getElementById('paste-out-'+pre2); if(o2) o2.innerHTML='';
    return;
  }
  if(ev.target.closest('#oneline-go')){
    var el = document.getElementById('oneline'); if(!el) return;
    var t = (el.value||'').trim(); if(!t){ el.focus(); return; }
    var p = parseChart(t); applyParsed(p); el.value='';
    renderPanels(); toast('한 줄 분석 — '+p.hits.length+'건 반영');
    return;
  }
  if(ev.target.closest('#sx-clear')){ S.sx = []; renderPanels(); return; }

  /* 환자 추가 폼 — 성별 */
  if((g=ev.target.closest('[data-newsex]'))){
    var v = g.getAttribute('data-newsex');
    S.pt._newsex = (S.pt._newsex===v) ? '' : v;
    g.parentElement.querySelectorAll('[data-newsex]').forEach(function(x){ x.setAttribute('aria-pressed', x.getAttribute('data-newsex')===S.pt._newsex?'true':'false'); });
    return;
  }
  if((g=ev.target.closest('[data-newcal]'))){
    var vc = g.getAttribute('data-newcal');
    S.pt._newcal = vc;
    g.parentElement.querySelectorAll('[data-newcal]').forEach(function(x){ x.setAttribute('aria-pressed', x.getAttribute('data-newcal')===vc?'true':'false'); });
    return;
  }
  if((g=ev.target.closest('[data-newblood]'))){
    var vb = g.getAttribute('data-newblood');
    S.pt._newblood = (S.pt._newblood===vb) ? '' : vb;
    g.parentElement.querySelectorAll('[data-newblood]').forEach(function(x){ x.setAttribute('aria-pressed', x.getAttribute('data-newblood')===S.pt._newblood?'true':'false'); });
    return;
  }
  if((g=ev.target.closest('[data-newpreg]'))){
    var vp = g.getAttribute('data-newpreg');
    S.pt._newpreg = vp;
    g.parentElement.querySelectorAll('[data-newpreg]').forEach(function(x){ x.setAttribute('aria-pressed', x.getAttribute('data-newpreg')===vp?'true':'false'); });
    return;
  }
  if(ev.target.closest('#pf-add')){ newPatientFromForm(false); return; }
  if(ev.target.closest('#pf-add-go')){ newPatientFromForm(true); return; }
  if((g=ev.target.closest('[data-pedit-chip]'))){
    var eid = g.getAttribute('data-pedit-pid'), ekey = g.getAttribute('data-pedit-chip'), eval2 = g.getAttribute('data-pedit-v');
    PEDIT[eid] = PEDIT[eid] || {};
    PEDIT[eid][ekey] = eval2;
    g.parentElement.querySelectorAll('[data-pedit-chip]').forEach(function(x){
      if(x.getAttribute('data-pedit-chip') === ekey) x.setAttribute('aria-pressed', x.getAttribute('data-pedit-v') === eval2 ? 'true' : 'false');
    });
    return;
  }
  if((g=ev.target.closest('[data-pedit-save]'))){
    var spid = g.getAttribute('data-pedit-save');
    var pp2 = findPat(spid); if(!pp2) return;
    var qb = document.querySelector('[data-pedit-birth="' + spid + '"]');
    var qh = document.querySelector('[data-pedit-hour="' + spid + '"]');
    var qhmin = document.querySelector('[data-pedit-hourmin="' + spid + '"]');
    var qplc = document.querySelector('[data-pedit-place="' + spid + '"]');
    var qlon = document.querySelector('[data-pedit-lon="' + spid + '"]');
    var qs = document.querySelector('[data-pedit-saju="' + spid + '"]');
    var bd2 = normDate(qb ? qb.value : '');
    var hr2 = hourTimeStr(qh ? qh.value : '', qhmin ? qhmin.value : '');
    var blon2 = String(qlon ? qlon.value : '').replace(',', '.').trim();
    var bplc2 = String(qplc ? qplc.value : '');
    if(!blon2 && bplc2){ var _pl2 = x11PlaceLon(bplc2); blon2 = (_pl2===null?'':String(_pl2)); }
    var sj2 = String(qs ? qs.value : '').replace(/[^가-힣]/g, '').slice(0, 8);
    var e2 = PEDIT[spid] || {};
    var cal2 = e2.cal !== undefined ? e2.cal : (pp2.cal || '양');
    var birth2 = bd2 || pp2.birth || '';
    var realBirth2 = bd2 || pp2.realBirth || '';
    var lunar2 = '';
    if(cal2 === '음' && bd2){
      lunar2 = bd2;
      var sol2 = null;
      try{ sol2 = x11LunarToSolar(+bd2.slice(0,4), +bd2.slice(5,7), +bd2.slice(8,10), false); }catch(e){}
      if(sol2) birth2 = sol2;
    }
    var qc = document.querySelector('[data-pedit-chief="' + spid + '"]');
    var qx = document.querySelector('[data-pedit-hx="' + spid + '"]');
    var qp = document.querySelector('[data-pedit-pasthx="' + spid + '"]');
    var qm = document.querySelector('[data-pedit-meds="' + spid + '"]');
    upsertPatient({id:spid, birth:birth2, realBirth:realBirth2, birthSrc:(bd2?'real':(pp2.birthSrc||'')), lunarBirth:lunar2, cal:cal2, hourTime:hr2, saju:sj2,
      blon:blon2, bplace:bplc2,
      chief:(qc ? qc.value.trim() : (pp2.chief || '')),
      hx:(qx ? qx.value.trim() : (pp2.hx || '')),
      pastHx:(qp ? qp.value.trim() : (pp2.pastHx || '')),
      meds:(qm ? qm.value.trim() : (pp2.meds || '')),
      blood:(e2.blood !== undefined ? e2.blood : (pp2.blood || '')),
      preg:(e2.preg !== undefined ? e2.preg : (pp2.preg || ''))});
    savePS(); delete PEDIT[spid]; renderPatList();
    toast(patLabel(pp2) + ' — 저장했습니다');
    return;
  }

  /* 환자 카드 동작 */
  if((g=ev.target.closest('[data-pact]'))){
    var act = g.getAttribute('data-pact'), pid = g.getAttribute('data-pid');
    var p = findPat(pid); if(!p) return;
    if(act==='trend'){ openTrend(pid); return; }
    if(act==='load'){
      if(!p.visits.length){
        S = fresh(); S.meta.patientId = p.id;
        S.pt.name=p.name; S.pt.rrn6=p.rrn6||''; S.pt.birth=p.birth||''; S.pt.sex=p.sex||''; S.pt.phone=p.phone||''; S.pt.addr=p.addr||'';
        S.pt.hx=p.hx||''; S.pt.meds=p.meds||''; S.pt.blood=p.blood||''; S.pt.chief=p.chief||''; S.pt.pastHx=p.pastHx||'';
        applyDemog(p);
        setMode('quick'); toast(patLabel(p)+' — 새 진료로 시작합니다');
      } else if(loadVisit(pid)){
        applyDemog(p);
        setMode('quick'); toast(patLabel(p)+' — 최근 기록을 불러왔습니다');
      }
      syncCurPatChip(); return;
    }
    if(act==='save'){
      S.meta.patientId = pid;
      var vv = addVisit(pid);
      syncCurPatChip(); renderPatList(); renderResults();
      toast(patLabel(p)+' — 저장 ('+(vv&&vv.rx[0]?vv.rx[0].n:'처방 없음')+')');
      return;
    }
    if(act==='del'){
      if(!confirm(patLabel(p)+' 환자와 기록 '+p.visits.length+'건을 지웁니다. 되돌릴 수 없습니다. 계속할까요?')) return;
      PS.list = PS.list.filter(function(x){ return x.id!==pid; });
      if(S.meta.patientId===pid) S.meta.patientId = null;
      savePS(); renderPatList(); syncCurPatChip(); toast('삭제했습니다');
      return;
    }
  }
  if(ev.target.closest('#tr-copy')){
    var tb = ev.target.closest('#tr-copy');
    var tpid = tb.getAttribute('data-pid') || ((document.getElementById('trend-body')||{}).getAttribute ? document.getElementById('trend-body').getAttribute('data-pid') : '');
    var tt = patTrendText(tpid);
    if(!tt) return;
    if(navigator.clipboard) navigator.clipboard.writeText(tt).then(function(){ toast('경과 요약을 복사했습니다'); }).catch(function(){ fallbackCopy(tt); toast('복사했습니다'); });
    else { fallbackCopy(tt); toast('복사했습니다'); }
    return;
  }
  if(ev.target.closest('#cur-trend')){
    var cp = curPat(); if(cp) openTrend(cp.id);
    return;
  }
  if(ev.target.closest('#cur-new')){
    var id = S.meta.patientId; S = fresh(); S.meta.patientId = id;
    var pp = findPat(id);
    if(pp){ S.pt.name=pp.name; S.pt.rrn6=pp.rrn6||''; S.pt.birth=pp.birth||''; S.pt.sex=pp.sex||''; S.pt.phone=pp.phone||''; S.pt.addr=pp.addr||'';
      S.pt.hx=pp.hx||''; S.pt.meds=pp.meds||''; S.pt.blood=pp.blood||''; S.pt.chief=pp.chief||''; S.pt.pastHx=pp.pastHx||''; applyDemog(pp); }
    setMode('quick'); toast('새 진료를 시작합니다'); return;
  }
  if(ev.target.closest('#btn-save-visit')){ saveCurrentVisit(false); return; }
  if(ev.target.closest('#btn-save-newpat')){ saveCurrentVisit(true); return; }
  if(ev.target.closest('#pat-lock-now')){ patLockNow(); return; }
  if(ev.target.closest('#pat-revert-plain')){ patRevertPlain(); return; }
  if(ev.target.closest('#pat-reset-all')){ patResetAll(); return; }
  if(ev.target.closest('#go-patients')){ setMode('patients'); return; }
  if(ev.target.closest('#pat-change-toggle')){
    var cf = document.getElementById('pat-change-form');
    if(cf) cf.hidden = !cf.hidden;
    return;
  }
  if(ev.target.closest('#pat-export')){ exportPS(); return; }
  if(ev.target.closest('#pat-import-btn')){ var fi=document.getElementById('pat-import'); if(fi) fi.click(); return; }
});
/* 개인 잠금 폼 */
document.addEventListener('submit', function(ev){
  var f = ev.target;
  if(!f || !f.id) return;
  if(f.id === 'pat-setpw-form' || f.id === 'pat-change-form'){
    ev.preventDefault();
    var ins = f.querySelectorAll('input[type=password]');
    var a = ins[0] ? ins[0].value : '', b = ins[1] ? ins[1].value : '';
    if(a.length < 4){ patFlash('개인 비밀번호는 4자 이상으로 정해 주십시오.', true); return; }
    if(a !== b){ patFlash('두 번 넣은 비밀번호가 다릅니다. 다시 확인해 주십시오.', true); return; }
    if(f.id === 'pat-setpw-form') patSetPassword(a); else patChangePassword(a);
    return;
  }
  if(f.id === 'pat-unlock-form'){
    ev.preventDefault();
    var u = f.querySelector('input[type=password]');
    var pw = u ? u.value : '';
    if(!pw){ patFlash('개인 비밀번호를 넣어 주십시오.', true); return; }
    patUnlock(pw);
    return;
  }
});

/* 입력 */
document.addEventListener('input', function(ev){
  var id = ev.target.id;
  if(id==='pat-q'){ PAT_Q = ev.target.value; renderPatList(); return; }
  if(id==='dict-q'){ DICT_Q = ev.target.value; var dl=document.getElementById('dict-list'); if(dl) dl.innerHTML = dictResults().html; return; }
  if(id==='memo-out'){ S.meta.memo = ev.target.value; return; }
  if(ev.target.getAttribute && ev.target.getAttribute('data-t')==='pt.rrn6'){
    var d = rrn6birth(ev.target.value);
    if(ev.target.value!==d) ev.target.value = d;
    S.pt.rrn6 = d;
    if(d.length===6){
      var sd = (S.pt.sex==='남'?'1':'2');
      S.pt.birth = birthFromRrn6(d, sd);
      syncAge();
      var lg = document.getElementById('rrn-legend');
      if(lg) lg.innerHTML = '생년월일 '+S.pt.birth+' · 만 '+ageFromBirth(S.pt.birth)+'세'+(S.pt.sex?' ('+S.pt.sex+')':'');
    }
    return;
  }
});
/* 선택 */
document.addEventListener('change', function(ev){
  var id = ev.target.id;
  if(id==='pat-sort'){ PAT_SORT = ev.target.value; renderPatList(); return; }
  if(id==='dict-fam'){ DICT_FAM = ev.target.value; var dl=document.getElementById('dict-list'); if(dl) dl.innerHTML = dictResults().html; return; }
  if(id==='pat-import'){ if(ev.target.files && ev.target.files[0]) importPS(ev.target.files[0]); ev.target.value=''; return; }
  /* 태어난 곳을 고르면 경도 칸을 그 값으로 채웁니다 (진태양시) */
  if(id==='pf-place'){
    var lonEl = document.getElementById('pf-lon');
    var lonV = x11PlaceLon(ev.target.value);
    if(lonEl) lonEl.value = (ev.target.value === '' || lonV === null) ? '' : String(lonV);
    return;
  }
  var ped = ev.target.closest ? ev.target.closest('[data-pedit-place]') : null;
  if(ped){
    var pid2 = ped.getAttribute('data-pedit-place');
    var lonEl2 = document.querySelector('[data-pedit-lon="' + pid2 + '"]');
    var lonV2 = x11PlaceLon(ped.value);
    if(lonEl2) lonEl2.value = (ped.value === '' || lonV2 === null) ? '' : String(lonV2);
    return;
  }
});


/* ═══════════════════════════════════════════════════════════════
   5차 — OK차트 「진료 기록부」 PDF 불러오기
   · pdf.js를 CDN에서 받아 브라우저 안에서만 글자를 뽑습니다 (서버 전송 0)
   · 1쪽 기본정보 표에서 성명·성별·주민앞 6자리·휴대전화·주소
   · 2쪽부터 년/월/일 · 구분 · 증상 및 치료내용을 날짜별로 묶어 진료메모 추출
   · 주민번호 뒷자리는 읽는 즉시 버리고 저장·표시하지 않습니다
   ═══════════════════════════════════════════════════════════════ */
var PDF_CDN = [
  {lib:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
   worker:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'},
  {lib:'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
   worker:'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'},
  {lib:'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js',
   worker:'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js'}
];
var PDFP = {};              /* pre → 파싱 결과 (화면 상태) */
var _pdfLibPromise = null;

function loadScriptOnce(src){
  return new Promise(function(resolve, reject){
    var s = document.createElement('script');
    s.src = src; s.async = true;
    s.onload = function(){ resolve(true); };
    s.onerror = function(){ reject(new Error('script:' + src)); };
    document.head.appendChild(s);
  });
}
function loadPdfLib(){
  if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if(_pdfLibPromise) return _pdfLibPromise;
  var chain = Promise.reject(new Error('start'));
  PDF_CDN.forEach(function(c){
    chain = chain.catch(function(){
      return loadScriptOnce(c.lib).then(function(){
        if(!window.pdfjsLib) throw new Error('pdfjs not ready');
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = c.worker;
        return window.pdfjsLib;
      });
    });
  });
  _pdfLibPromise = chain.catch(function(){
    _pdfLibPromise = null;
    throw new Error('PDF 라이브러리를 불러오지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 올려 주십시오');
  });
  return _pdfLibPromise;
}
function readPdf(lib, file){
  var doc = null;
  return file.arrayBuffer().then(function(buf){
    return lib.getDocument({data:new Uint8Array(buf)}).promise;
  }).then(function(d){
    doc = d;
    var jobs = [];
    for(var i = 1; i <= doc.numPages; i++){
      jobs.push((function(n){
        return doc.getPage(n).then(function(pg){
          return pg.getTextContent().then(function(tc){
            var items = [];
            for(var k = 0; k < tc.items.length; k++){
              var it = tc.items[k], tr = it.transform || [1,0,0,1,0,0];
              var str = String(it.str || '').replace(/\u00a0/g, ' ');
              if(!str.trim()) continue;
              items.push({s:str, x:tr[4], y:tr[5], w:it.width || 0, h:it.height || Math.abs(tr[3]) || 10});
            }
            return {no:n, items:items};
          });
        });
      })(i));
    }
    return Promise.all(jobs);
  }).then(function(pages){
    if(doc && doc.destroy) { try{ doc.destroy(); }catch(e){} }
    return pages;
  });
}

/* ── 글자 배치 읽기 ── */
function squashPdf(s){ return String(s || '').replace(/\s+/g, '').replace(/[：:]/g, ''); }
function pad2n(n){ n = String(n); return n.length < 2 ? '0' + n : n; }
function joinRun(items){
  var out = '', prevRight = null;
  items.forEach(function(it){
    if(prevRight === null) out = it.s;
    else out += ((it.x - prevRight) > 2.5 ? ' ' : '') + it.s;
    prevRight = it.x + (it.w || (it.s.length * (it.h || 10) * 0.55));
  });
  return out.replace(/\s+/g, ' ').trim();
}
function quoteAt(txt, idx, len){
  var q = String(txt || '').slice(Math.max(0, idx), Math.max(0, idx) + (len || 26)).replace(/\s+/g, ' ').trim();
  q = q.split(/[.。]/)[0].trim();
  return q;
}

/* ── 1쪽 기본정보 표 — 글자가 낱자로 쪼개져도 읽도록 줄 단위로 모아 정규식으로 뽑는다 ── */
function page1Rows(pg){ return null; }
function p1Extract(pg, pt){ return null; }

/* ── 2쪽부터: 날짜 · 구분 · 증상 및 치료내용 ── */
var PDF_SEC = {'진료메모':'memo', '보험진료':'ins', '비급여진료':'nopay'};
function visitsExtract(pages){ return null; }
function parseRecordPdf(pages){ return null; }

/* ── 메모 갈래: (1) 증상 · (2) 처방 ── */
function memoParts(v){ return null; }
function diagOf(v){ return null; }
var RX_EXTRA = __dxInert;
function rxNames(txt){ return null; }
function visitDigest(v){ return null; }
function pdfDigestText(res){ return null; }

/* ── 복진·맥·설: 메모에 적힌 최근 소견을 거슬러 찾기 ── */
function elastOf(txt, date){ return null; }
function chestOf(label, txt, date){ return null; }
function pulseOf(txt, date){ return null; }
function examFromVisits(visits){ return null; }

/* ── 분석 → 화면(S)에 반영 + 처방 계산 ── */
function pdfAnalyze(res){ return null; }

/* ── 화면 ── */
function pdfCard(pre){
  return '<div class="card" id="pdf-card-' + pre + '">' +
    '<h2><span class="no">📄</span>OK차트 PDF 불러오기<span class="src">진료 기록부 · 브라우저 안에서만</span></h2>' +
    '<p class="card-sub">OK차트에서 <b>진료 기록부</b>를 PDF로 내려받아 올리면 <b>성명·성별·주민앞 6자리·휴대전화·주소</b>와 <b>날짜별 진료메모</b>를 읽습니다. 최근 메모에서 복진·맥·설·증상을 골라 채우고 처방 후보를 냅니다.</p>' +
    '<label class="drop pdfdrop" id="pdf-drop-' + pre + '" data-pdf-pre="' + pre + '" for="pdf-input-' + pre + '">' +
      '<b>📄 진료 기록부 PDF를 여기로 끌어오거나 눌러서 선택</b>' +
      '<span>PDF는 이 브라우저 안에서만 열립니다 — 주민번호 뒷자리는 읽자마자 버립니다</span>' +
      '<input type="file" id="pdf-input-' + pre + '" accept="application/pdf,.pdf" hidden>' +
    '</label>' +
    '<div id="pdf-out-' + pre + '">' + pdfOutHTML(pre) + '</div>' +
  '</div>';
}
function poRow(c, v){
  return '<div class="po-row"><span class="po-c">' + c + '</span><span class="po-v">' + v + '</span></div>';
}
function pdfOutHTML(pre){ return null; }
function pdfHandleFile(pre, file){
  if(!file) return;
  if(!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf'){ toast('PDF 파일만 올릴 수 있습니다'); return; }
  var out = document.getElementById('pdf-out-' + pre);
  if(out) out.innerHTML = '<div class="notice info" style="margin-top:10px"><b>PDF를 읽는 중입니다…</b> 파일은 이 브라우저 밖으로 나가지 않습니다.</div>';
  loadPdfLib().then(function(lib){
    return readPdf(lib, file);
  }).then(function(pages){
    var res = parseRecordPdf(pages);
    if(!res.visits.length && !res.pt.name) throw new Error('OK차트 「진료 기록부」 형식이 아닙니다 — 진료 기록부를 PDF로 저장해 올려 주십시오');
    res.file = file.name;
    res.analysis = pdfAnalyze(res);
    PDFP[pre] = res;
    renderPanels();
    if(S.meta.mode === 'patients') pdfFillForm(pre);
    var box = document.getElementById('paste-' + pre);
    if(box && res.analysis && res.analysis.latestText) box.value = res.analysis.latestText;
    toast('PDF 분석 완료 — ' + (res.pt.name || '환자') + ' · 진료 ' + res.visits.length + '회');
  }).catch(function(err){
    var o = document.getElementById('pdf-out-' + pre);
    var msg = (err && err.message) ? err.message : String(err);
    if(o) o.innerHTML = '<div class="notice warn" style="margin-top:10px"><b>읽지 못했습니다.</b> ' + esc(msg) + '</div>';
    window.__gaonDiag.errors.push('pdf:' + msg);
  });
}

/* ── 환자 등록·연결 ── */
function attachPdfHistory(p, r){
  if(!p || !r) return p;
  p.pdfHistory = (r.visits || []).map(function(v){
    var mp = memoParts(v);
    return {date:v.date, memo:mp.sym.join(' ').replace(/\s+/g, ' ').trim(), rx:rxNames(mp.rx.join(' ')).join(', ')};
  });
  p.pdf = {at:nowISO(), src:'OK차트 진료기록부 PDF', from:((r.visits[0] || {}).date || ''), to:((r.visits[r.visits.length - 1] || {}).date || '')};
  var digest = pdfDigestText(r);
  if(digest && String(p.memo || '').indexOf(digest.slice(0, 30)) < 0) p.memo = (p.memo ? p.memo + '\n' : '') + digest;
  return p;
}
function pdfRegister(pre){
  if(PAT.mode === 'locked'){
    toast('환자 기록이 잠겨 있습니다 — 환자 관리 탭에서 잠금을 먼저 풀어 주십시오');
    return;
  }
  var r = PDFP[pre];
  if(!r || !r.pt || !r.pt.name){ toast('성명을 읽지 못했습니다 — 이름을 직접 넣어 주십시오'); return; }
  var pt = r.pt;
  var ex = PS.list.filter(function(x){ return x.name === pt.name && (x.rrn6 || '') === (pt.rrn6 || ''); })[0];
  var p = upsertPatient({id: ex ? ex.id : null, name:pt.name, rrn6:pt.rrn6 || '', sex:pt.sex || '', birth:pt.birth || '',
    phone:pt.phone || '', addr:pt.addr || '', memo:pdfDigestText(r)});
  attachPdfHistory(p, r);
  savePS();
  S.meta.patientId = p.id;
  syncCurPatChip();
  if(S.meta.mode === 'patients') renderPatList();
  toast(patLabel(p) + ' — 등록했습니다 (차트 경과 ' + (p.pdfHistory || []).length + '건)');
}
function pdfFillForm(pre){ return null; }

/* ── PDF 이벤트 ── */
document.addEventListener('change', function(ev){
  var id = ev.target.id || '';
  var m = id.match(/^pdf-input-(q|p|f)$/);
  if(m && ev.target.files && ev.target.files[0]){
    pdfHandleFile(m[1], ev.target.files[0]);
    ev.target.value = '';
  }
});
document.addEventListener('dragover', function(ev){
  var d = ev.target.closest && ev.target.closest('.pdfdrop');
  if(!d) return;
  ev.preventDefault();
  if(ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
  d.classList.add('over');
});
document.addEventListener('dragleave', function(ev){
  var d = ev.target.closest && ev.target.closest('.pdfdrop');
  if(d) d.classList.remove('over');
});
document.addEventListener('drop', function(ev){
  var d = ev.target.closest && ev.target.closest('.pdfdrop');
  if(!d) return;
  ev.preventDefault();
  d.classList.remove('over');
  var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
  var pre = d.getAttribute('data-pdf-pre') || 'q';
  if(f) pdfHandleFile(pre, f);
});
document.addEventListener('click', function(ev){
  var g = ev.target.closest ? ev.target.closest('[data-pdf-act]') : null;
  if(!g) return;
  var act = g.getAttribute('data-pdf-act'), pre = g.getAttribute('data-pdf-pre') || 'q';
  if(act === 'register'){ pdfRegister(pre); return; }
  if(act === 'save'){ saveCurrentVisit(false); return; }
  if(act === 'clear'){ delete PDFP[pre]; renderPanels(); return; }
  if(act === 'memo'){
    var r = PDFP[pre]; if(!r) return;
    var txt = pdfDigestText(r);
    if(navigator.clipboard) navigator.clipboard.writeText(txt).then(function(){ toast('경과 메모 ' + r.visits.length + '건을 복사했습니다'); }).catch(function(){ fallbackCopy(txt); toast('복사했습니다'); });
    else { fallbackCopy(txt); toast('복사했습니다'); }
    return;
  }
});

/* ═══════════════════════════════════════════════════════════════
   6차 — 🤝 협진·케이스 (2026-11-30)
   익명 케이스 공유 · 처방 제안 댓글 · 내리기 · SCIE 전후 양식 ·
   텔레그램 단톡방 연결 · CSV 내보내기
   ═══════════════════════════════════════════════════════════════ */
var CASE_CFG_KEY = 'gaonjari_dx_case_cfg_v1';
var CASE_LOCAL_KEY = 'gaonjari_dx_case_local_v1';
var CASE_OPEN = '진행중', CASE_DONE = '완료';
var CASE_BOARD = 'https://mujusang.github.io/gaonjari-dx/';
var CJ = {
  cfg:{url:'', tg:'', author:''},
  cases:[], comments:[], at:'', err:'', busy:false,
  filter:'open', cmtOpen:'', closeOpen:'', formOpen:false, cfgOpen:false,
  msg:'', msgErr:false, testing:null
};

var CJ_IB = [['wt','체중','kg',1],['sm','골격근량','kg',1],['bf','체지방률','%',1],
             ['ecw','부종지수 ECW/TBW','',1],['vfl','내장지방 레벨','',1]];
var CJ_LB = [['hba1c','HbA1c','%',1],['glu','공복혈당','mg/dL',1],['bp','혈압','mmHg',0],['etc','기타 지표','',0]];
var CJ_SC = [['vas','통증·불편 VAS','/10',1],['bowel','배변','',0],['sleep','수면','',0]];
var CJ_GOOD = {wt:-1, sm:1, bf:-1, ecw:-1, vfl:-1, hba1c:-1, glu:-1, vas:-1};
var CJ_UNIT = {wt:'kg', sm:'kg', bf:'%', ecw:'', vfl:'', hba1c:'%', glu:'', bp:'', etc:'', vas:'', bowel:'', sleep:''};
var CJ_LABEL = {wt:'체중', sm:'골격근량', bf:'체지방률', ecw:'부종지수', vfl:'내장지방', hba1c:'HbA1c',
  glu:'공복혈당', bp:'혈압', etc:'기타', vas:'VAS', bowel:'배변', sleep:'수면'};

/* ── 작은 도구 ── */
function cjPad(n){ return (n<10?'0':'')+n; }
function cjStamp(){ var d=new Date(); return ''+d.getFullYear()+cjPad(d.getMonth()+1)+cjPad(d.getDate()); }
function cjNowText(){ var d=new Date(); return d.getFullYear()+'-'+cjPad(d.getMonth()+1)+'-'+cjPad(d.getDate())+' '+cjPad(d.getHours())+':'+cjPad(d.getMinutes()); }
function cjWhen(s){ return String(s==null?'':s).replace('T',' ').slice(0,16); }
function cjHas(v){ return v!==null && v!==undefined && String(v).trim()!==''; }
function cjNum(v){ if(!cjHas(v)) return null; var n=parseFloat(String(v).replace(/[^0-9.\-]/g,'')); return isFinite(n)?n:null; }
function cjVal(id){ var el=document.getElementById(id); return el? String(el.value||'').trim() : ''; }
function cjSetVal(id,v){ var el=document.getElementById(id); if(el) el.value = (v==null?'':v); }
function cjRemote(){ return !!CJ.cfg.url; }

function cjObj(v){
  if(!v) return {};
  if(typeof v==='object') return v;
  var s=String(v).trim();
  if(s.charAt(0)==='{'){ try{ var o=JSON.parse(s); return (o&&typeof o==='object')?o:{}; }catch(e){} }
  return {etc:s};
}
function cjNorm(o){
  o = o || {};
  var c = {
    caseId:o.caseId||'', status:o.status||CASE_OPEN, author:o.author||'', createdAt:o.createdAt||'',
    ageGroup:o.ageGroup||'', sex:o.sex||'', duration:o.duration||'', concomitantMeds:o.concomitantMeds||'',
    chief:o.chief||'', abdPulseTongue:o.abdPulseTongue||'', rxSummary:o.rxSummary||'',
    outcome:o.outcome||'', adverseEvents:o.adverseEvents||'', memo:o.memo||'',
    inbodyPre:cjObj(o.inbodyPre), inbodyPost:cjObj(o.inbodyPost),
    labPre:cjObj(o.labPre), labPost:cjObj(o.labPost),
    scalePre:cjObj(o.scalePre), scalePost:cjObj(o.scalePost)
  };
  if(o.passHash) c.passHash = o.passHash;   /* 로컬 모드 비번 검증용 — 화면·전송에는 쓰지 않음 */
  return c;
}

/* ── 저장·설정 ── */
function cjLoadCfg(){
  try{
    var c = JSON.parse(localStorage.getItem(CASE_CFG_KEY)||'null');
    if(c && typeof c==='object') CJ.cfg = {url:String(c.url||''), tg:String(c.tg||''), author:String(c.author||'')};
  }catch(e){}
  cjLocalRead();
}
function cjSaveCfg(){
  try{ localStorage.setItem(CASE_CFG_KEY, JSON.stringify(CJ.cfg)); }catch(e){}
}
function cjLocalData(){
  try{ var d=JSON.parse(localStorage.getItem(CASE_LOCAL_KEY)||'null'); if(d && d.cases) return d; }catch(e){}
  return {cases:[], comments:[]};
}
function cjLocalWrite(d){ try{ localStorage.setItem(CASE_LOCAL_KEY, JSON.stringify(d)); }catch(e){} }
function cjLocalRead(){
  if(cjRemote()) return;
  var d = cjLocalData();
  CJ.cases = (d.cases||[]).map(cjNorm);
  CJ.comments = d.comments||[];
  CJ.at = CJ.cases.length ? cjWhen(CJ.cases[0].createdAt) : '';
}

/* ── 서버 ── */
function cjFetch(url, opt){
  if(!window.fetch) return Promise.reject(new Error('이 브라우저에서는 연결을 쓸 수 없습니다'));
  return fetch(url, opt||{});
}
function cjRefresh(done){
  if(!cjRemote()){ cjLocalRead(); CJ.err=''; cjPaint(); if(typeof done==='function') done(true); return; }
  CJ.busy = true; cjPaintBanner();
  var url = CJ.cfg.url + (CJ.cfg.url.indexOf('?')>=0 ? '&' : '?') + 'action=list&t=' + Date.now();
  cjFetch(url, {method:'GET', redirect:'follow', cache:'no-store'})
    .then(function(r){ return r.text(); })
    .then(function(t){
      var d; try{ d=JSON.parse(t); }catch(e){ throw new Error('응답을 읽지 못했습니다 — 주소가 /exec 로 끝나는지 확인해 주십시오'); }
      if(!d || d.ok!==true) throw new Error((d && d.error) || '서버가 거절했습니다');
      CJ.cases = (d.cases||[]).map(cjNorm);
      CJ.comments = d.comments||[];
      CJ.at = d.at || '';
      CJ.err=''; CJ.busy=false; cjPaint();
      if(typeof done==='function') done(true);
    })
    .catch(function(e){
      CJ.busy=false; CJ.err = String((e && e.message) || e); cjPaint();
      if(typeof done==='function') done(false);
    });
}
function cjPost(payload){
  return cjFetch(CJ.cfg.url, {
    method:'POST', redirect:'follow', cache:'no-store',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(payload)
  }).then(function(r){ return r.text(); }).then(function(t){
    var d; try{ d=JSON.parse(t); }catch(e){ throw new Error('서버 응답을 읽지 못했습니다'); }
    if(!d || d.ok!==true) throw new Error((d && d.error) || '서버가 거절했습니다');
    return d;
  });
}

/* ── 비밀번호 → SHA-256 ── */
function cjHash(txt){
  if(window.crypto && window.crypto.subtle && window.crypto.subtle.digest){
    return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)).then(function(buf){
      var a = new Uint8Array(buf), s = '';
      for(var i=0;i<a.length;i++) s += ('0'+a[i].toString(16)).slice(-2);
      return s;
    });
  }
  return Promise.resolve('plain:' + txt);
}

/* ── 시각·나이 도구 ── */
function cjAgeGroup(age){
  var n = parseInt(age,10);
  if(!isFinite(n) || n<=0) return '';
  return (Math.floor(n/10)*10) + '대 ' + (n%10>=5 ? '후반' : '전반');
}
function cjExamText(){
  var o = [], af = abdFindings();
  af.forEach(function(x){ if(x.k.indexOf('복탄력')===0) o.push(x.k); });
  af.forEach(function(x){ if(x.k.indexOf('복탄력')!==0) o.push(x.k); });
  var L = o.length ? '복진: ' + o.join(' · ') : '';
  if(S.pulse.length){ L += (L?'\n':'') + '맥: ' + S.pulse.join('·'); }
  var t = [];
  if(S.tongue.color.length) t.push(S.tongue.color.join('·'));
  if(S.tongue.coat.length) t.push(S.tongue.coat.join('·') + '태');
  if(S.tongue.dry.length) t.push(S.tongue.dry.join('·'));
  if(t.length){ L += (L?'\n':'') + '설: ' + t.join(' · '); }
  return L;
}
function cjRxText(){
  try{
    var st = habState(), on = habOn(st);
    if(on.length) return on.map(function(b){ return b.n + (b.m>1 ? ' ×'+b.m : ''); }).join(' · ');
  }catch(e){}
  var a = __dxLastAssess();
  var top = a.list.filter(function(x){ return x.eff>=1.5; }).slice(0,2);
  return top.map(function(x){ return x.n; }).join(' · ');
}
function cjChiefText(){
  if(S.pt.chief) return S.pt.chief;
  if(S.sx.length) return S.sx.map(function(x){ return x.k; }).join(', ') + (S.pt.onset ? ' — ' + S.pt.onset + '부터' : '');
  return '';
}

/* ── SCIE 표 ── */
function cjSciRows(c){
  var map = {ib:['inbodyPre','inbodyPost'], lb:['labPre','labPost'], sc:['scalePre','scalePost']};
  var out = [];
  [['ib',CJ_IB],['lb',CJ_LB],['sc',CJ_SC]].forEach(function(pair){
    var g = map[pair[0]];
    pair[1].forEach(function(r){
      var a = c[g[0]] ? c[g[0]][r[0]] : '', b = c[g[1]] ? c[g[1]][r[0]] : '';
      if(!cjHas(a) && !cjHas(b)) return;
      var d = '', cls = 'same';
      var pure = function(v){ return /^-?\d+(\.\d+)?$/.test(String(v==null?'':v).trim()); };
      var na = cjNum(a), nb = cjNum(b);
      if(CJ_GOOD[r[0]]!==undefined && pure(a) && pure(b) && na!==null && nb!==null){
        var dif = nb - na;
        d = (dif>0?'+':'') + (Math.round(dif*100)/100) + (CJ_UNIT[r[0]]||'');
        var dir = CJ_GOOD[r[0]];
        if(dir){ cls = (dif===0) ? 'same' : ((dir>0) === (dif>0) ? 'up' : 'dn'); }
      }
      out.push({k:r[0], label:CJ_LABEL[r[0]], unit:CJ_UNIT[r[0]]||'', pre:a, post:b, delta:d, cls:cls});
    });
  });
  return out;
}
function cjSciTable(c){
  var rows = cjSciRows(c);
  if(!rows.length) return '';
  var h = '<table class="sci-tbl"><thead><tr><th>SCIE 지표</th><th>치료 전</th><th>치료 후</th><th>변화</th></tr></thead><tbody>';
  rows.forEach(function(r){
    h += '<tr><td>' + esc(r.label) + '</td><td>' + esc(r.pre||'—') + '</td><td>' + esc(r.post||'—') + '</td>' +
         '<td class="' + r.cls + '">' + esc(r.delta||'') + '</td></tr>';
  });
  h += '</tbody></table>';
  return h;
}
function cjSciOneLine(c){
  var rows = cjSciRows(c);
  if(!rows.length) return '';
  return rows.map(function(r){ return r.label + ' ' + (r.pre||'?') + '→' + (r.post||'?') + r.unit; }).join(' · ');
}

/* ── 목록 ── */
function cjCommentsOf(id){
  return CJ.comments.filter(function(m){ return String(m.caseId)===String(id); })
    .sort(function(a,b){ return String(a.createdAt||'').localeCompare(String(b.createdAt||'')); });
}
function cjFiltered(){
  var list = CJ.cases.slice().sort(function(a,b){
    var da = (a.status===CASE_DONE) ? 1 : 0, db = (b.status===CASE_DONE) ? 1 : 0;
    if(da!==db) return da-db;
    return String(b.createdAt||'').localeCompare(String(a.createdAt||''));
  });
  if(CJ.filter==='open') list = list.filter(function(c){ return c.status!==CASE_DONE; });
  if(CJ.filter==='done') list = list.filter(function(c){ return c.status===CASE_DONE; });
  return list;
}
function cjCounts(){
  var open = CJ.cases.filter(function(c){ return c.status!==CASE_DONE; }).length;
  return {open:open, done:CJ.cases.length-open, all:CJ.cases.length};
}
function cjBanner(){
  var n = cjCounts();
  if(cjRemote() && CJ.err){
    return '<div class="case-banner err" id="case-banner"><span class="dots"></span><span><b>공용 게시판에 연결하지 못했습니다.</b> ' + esc(CJ.err) +
      ' — 🔗 연결 설정에서 주소를 확인해 주십시오. (케이스 ' + n.all + '건)</span></div>';
  }
  if(cjRemote()){
    return '<div class="case-banner on" id="case-banner"><span class="dots"></span><span><b>공용 게시판 연결됨</b> — 진행중 ' + n.open + '건 · 내린 케이스 ' + n.done + '건' +
      (CJ.busy ? ' · 불러오는 중…' : (CJ.at ? ' · ' + esc(cjWhen(CJ.at)) + ' 기준' : '')) + '</span></div>';
  }
  return '<div class="case-banner off" id="case-banner"><span class="dots"></span><span><b>공용 게시판 미연결(로컬 미리보기 중)</b> — 올린 케이스가 <b>이 브라우저에만</b> 쌓이고 다른 원장님께 보이지 않습니다. ' +
    '<b>🔗 연결 설정</b>에서 Apps Script 주소를 넣으면 공유됩니다. (이 기기 기록 ' + n.all + '건)</span></div>';
}
function cjListHTML(){
  var list = cjFiltered();
  if(!list.length){
    var c = cjCounts();
    var msg = CJ.filter==='done' ? '내린 케이스가 아직 없습니다.' :
      (c.all ? '진행중인 케이스가 없습니다 — 「완료」로 바꿔 보십시오.' : '아직 올린 케이스가 없습니다.');
    return '<div class="case-empty"><b>' + msg + '</b><br>' +
      (c.all ? '' : '<b>[＋ 새 케이스 올리기]</b>로 첫 케이스를 익명으로 올려 보십시오. 이름·전화·주민번호 칸은 없습니다.') + '</div>';
  }
  return list.map(cjCardHTML).join('');
}
function cjTagFor(outcome){
  if(!outcome) return '';
  var cls = (outcome.indexOf('완전')===0 || outcome.indexOf('뚜렷')===0) ? 'good' :
            outcome.indexOf('부분')===0 ? 'mid' :
            outcome.indexOf('악화')===0 ? 'bad' : 'gray';
  return '<span class="cc-tag ' + cls + '">호전도 ' + esc(outcome) + '</span>';
}
function cjCardHTML(c){
  var done = c.status===CASE_DONE;
  var cmts = cjCommentsOf(c.caseId);
  var h = '<div class="case-card' + (done?' done':'') + '" id="case-' + esc(c.caseId) + '">';
  h += '<div class="cc-top"><span class="cc-id">' + esc(c.caseId) + '</span>' +
       '<span class="cc-st ' + (done?'done':'open') + '">' + esc(c.status||CASE_OPEN) + '</span>' +
       '<span class="cc-meta">' + esc([c.ageGroup, c.sex, c.duration].filter(Boolean).join(' · ') || '익명') + '</span>' +
       '<span class="cc-who">' + esc(c.author||'익명') + ' · ' + esc(cjWhen(c.createdAt)) + '</span></div>';
  if(c.chief) h += '<div class="cc-chief">' + esc(c.chief) + '</div>';
  if(c.abdPulseTongue) h += '<div class="cc-sub"><i>복진·맥·설</i><span>' + esc(c.abdPulseTongue) + '</span></div>';
  if(c.rxSummary) h += '<div class="cc-sub"><i>원 처방</i><span>' + esc(c.rxSummary) + '</span></div>';
  if(c.concomitantMeds) h += '<div class="cc-sub"><i>병행약물</i><span>' + esc(c.concomitantMeds) + '</span></div>';
  h += cjSciTable(c);
  var tail = [];
  if(c.outcome) tail.push(cjTagFor(c.outcome));
  if(c.adverseEvents) tail.push('<span class="cc-tag ' + (c.adverseEvents==='없음'?'gray':'bad') + '">이상반응 ' + esc(c.adverseEvents) + '</span>');
  if(tail.length) h += '<div class="cc-out">' + tail.join('') + '</div>';
  if(c.memo) h += '<div class="cc-sub" style="margin-top:7px"><i>메모</i><span>' + esc(c.memo) + '</span></div>';

  h += '<div class="cc-cmts">';
  h += '<div class="cc-none">처방 제안 · 의견 ' + cmts.length + '건</div>';
  cmts.forEach(function(m){
    h += '<div class="cc-cmt"><div class="h">' + esc(m.author||'익명') + ' <span>' + esc(cjWhen(m.createdAt)) + '</span></div>' +
      (m.suggestedRx ? '<div class="rx">추천 ' + esc(m.suggestedRx) + '</div>' : '') +
      '<div class="m">' + esc(m.message) + '</div></div>';
  });
  if(CJ.cmtOpen===c.caseId){
    h += '<div class="cc-form">' +
      '<div class="row"><input class="inp" id="cmt-author" placeholder="원장님 이름·닉네임" value="' + esc(CJ.cfg.author) + '" style="flex:1 1 130px">' +
      '<input class="inp" id="cmt-rx" placeholder="추천 처방·배수 (예: 소시호탕 ×2)" style="flex:1 1 170px"></div>' +
      '<textarea class="inp" id="cmt-msg" rows="2" placeholder="의견 — 복진 소견·감별·용량 등"></textarea>' +
      '<div class="row"><button class="btn primary mini" data-cj="cmt-send" data-id="' + esc(c.caseId) + '">제안 등록</button>' +
      '<button class="btn mini" data-cj="cmt-cancel">닫기</button><span class="cf-msg" id="cmt-msg-out"></span></div></div>';
  }
  if(CJ.closeOpen===c.caseId){
    h += '<div class="cc-close"><input class="inp" type="password" id="close-pass" placeholder="올릴 때 정한 비밀번호">' +
      '<button class="btn mini" data-cj="close-go" data-id="' + esc(c.caseId) + '">내리기</button>' +
      '<button class="btn mini" data-cj="close-cancel">취소</button><span class="msg" id="close-msg"></span></div>';
  }
  h += '</div>';

  h += '<div class="cc-acts">' +
    '<button class="btn mini" data-cj="copy" data-id="' + esc(c.caseId) + '">📋 단톡방용 복사</button>' +
    '<button class="btn mini" data-cj="cmt" data-id="' + esc(c.caseId) + '">💬 처방 제안 달기</button>' +
    (done ? '' : '<button class="btn mini" data-cj="close" data-id="' + esc(c.caseId) + '">🔒 내리기(완료)</button>') +
    '</div>';
  h += '</div>';
  return h;
}

/* ── 올리기 양식 ── */
function cjGridRows(rows){
  var h = '<div class="cf-grid-head"><span></span><span>치료 전</span><span>치료 후</span></div>';
  rows.forEach(function(r){
    h += '<div class="cf-row"><div class="lb">' + esc(r[1]) + (r[2] ? ' <i>' + esc(r[2]) + '</i>' : '') + '</div>' +
      '<input class="inp" id="cf-pre-' + r[0] + '" ' + (r[3] ? 'inputmode="decimal"' : '') + ' placeholder="전">' +
      '<input class="inp" id="cf-post-' + r[0] + '" ' + (r[3] ? 'inputmode="decimal"' : '') + ' placeholder="후">' +
      '</div>';
  });
  return h;
}
function cjChipSet(key, items, cur){
  return '<div class="chips">' + items.map(function(v){
    return '<button type="button" class="chip" data-cjset="' + key + '" data-v="' + esc(v) + '" aria-pressed="' + (cur===v?'true':'false') + '">' + esc(v) + '</button>';
  }).join('') + '</div>';
}
function cjFormHTML(){
  var sex = CJ.formOpen && CJ.formOpen.sex ? CJ.formOpen.sex : '';
  var out = CJ.formOpen && CJ.formOpen.outcome ? CJ.formOpen.outcome : '뚜렷한 호전';
  var adv = CJ.formOpen && CJ.formOpen.adv ? CJ.formOpen.adv : '없음';
  var h = '<div class="sheet" id="sheet-case-form"><div class="sheet-card wide" role="dialog" aria-modal="true" aria-labelledby="case-form-title">';
  h += '<div class="sheet-head"><h2 id="case-form-title">🤝 새 협진 케이스 올리기</h2>' +
       '<button class="sheet-x" type="button" data-cj="form-close" aria-label="닫기">✕</button></div>';
  h += '<p class="sheet-lead">이름·주민번호·전화번호·주소 칸은 <b>두지 않습니다</b>. 연령대·성별·유병기간만으로 익명 케이스를 올리고, ' +
       '인바디·혈액·증상 척도는 <b>치료 전·후</b>로 적으십시오. 적은 값은 그대로 <b>SCIE 논문 표</b>와 <b>CSV</b>가 됩니다.</p>';

  h += '<div class="cf-sec"><h3><b>1</b>익명 기본정보<em>비식별</em></h3>';
  h += '<p class="cf-sub">나이 대신 <b>연령대</b>를 씁니다. 예: 40대 후반</p>';
  h += '<div class="cf-2"><div class="field"><div class="flabel">연령대</div><input class="inp" id="cf-age" placeholder="예: 40대 후반"></div>' +
       '<div class="field"><div class="flabel">유병기간</div><input class="inp" id="cf-dur" placeholder="예: 3개월 · 2년"></div></div>';
  h += '<div class="field"><div class="flabel">성별</div>' + cjChipSet('sex', ['여','남','기타'], sex) + '</div>';
  h += '<div class="field"><div class="flabel">병행약물 <span class="k">선택</span></div><input class="inp" id="cf-meds" placeholder="예: 혈압약 · 당뇨약 · 없음"></div>';
  h += '</div>';

  h += '<div class="cf-sec"><h3><b>2</b>주소증 · 진단<em>현재 진단 불러오기</em></h3>';
  h += '<div class="field"><div class="flabel">주소증 <span class="req">필수</span></div><textarea class="inp" id="cf-chief" rows="2" placeholder="예: 두 달 전부터 잠을 못 자고 가슴이 답답하다"></textarea></div>';
  h += '<div class="field"><div class="flabel">복진 · 맥 · 설</div><textarea class="inp" id="cf-abd" rows="3" placeholder="예: 복진: 복탄력 3 · 흉협고만 2 · 계령괴 좌 2 / 맥: 부현세 / 설: 홍 · 황태"></textarea></div>';
  h += '<div class="case-tools"><button class="btn mini primary" data-cj="fill">↧ 현재 진단 내용 불러오기</button>' +
       '<span class="cf-note" style="margin:0">빠른 처방에 넣어 둔 복진·맥·설·증상과 합방 처방(배수 포함)이 채워집니다.</span></div>';
  h += '<div class="field"><div class="flabel">원 처방 <span class="k">합방·배수</span></div><textarea class="inp" id="cf-rx" rows="2" placeholder="예: 소시호탕 ×1 · 계지복령환 ×1 (겸)"></textarea></div>';
  h += '</div>';

  h += '<div class="cf-sec"><h3><b>3</b>인바디 — 치료 전 · 후<em>SCIE</em></h3>' + cjGridRows(CJ_IB) + '</div>';
  h += '<div class="cf-sec"><h3><b>4</b>혈액 · 임상 지표<em>SCIE</em></h3>' + cjGridRows(CJ_LB) + '</div>';
  h += '<div class="cf-sec"><h3><b>5</b>증상 척도<em>SCIE</em></h3>' + cjGridRows(CJ_SC) +
       '<p class="cf-note">VAS는 0~10, 배변은 횟수·브리스톨, 수면은 시간·ISI/PSQI처럼 적어 주십시오.</p></div>';

  h += '<div class="cf-sec"><h3><b>6</b>경과 · 결과<em>SCIE</em></h3>';
  h += '<div class="field"><div class="flabel">호전도</div>' + cjChipSet('outcome', ['완전호전','뚜렷한 호전','부분호전','변화없음','악화'], out) + '</div>';
  h += '<div class="field"><div class="flabel">이상반응</div>' + cjChipSet('adv', ['없음','있음'], adv) + '</div>';
  h += '<div class="field"><div class="flabel">이상반응 내용 <span class="k">있을 때만</span></div><input class="inp" id="cf-adv" placeholder="예: 3일째 무른 대변 — 감량 후 소실"></div>';
  h += '<div class="field"><div class="flabel">메모 <span class="k">선택</span></div><textarea class="inp" id="cf-memo" rows="2" placeholder="복약 순응도·생활 조정·검사 시점 등"></textarea></div>';
  h += '</div>';

  h += '<div class="cf-sec"><h3><b>7</b>작성자 · 내리기 비밀번호</h3>';
  h += '<p class="cf-sub">비밀번호는 브라우저에서 <b>SHA-256</b>으로 바꾼 값만 저장됩니다. 잊으면 내릴 수 없으니 적어 두십시오.</p>';
  h += '<div class="field"><div class="flabel">작성자 이름·닉네임 <span class="req">필수</span></div><input class="inp" id="cf-author" placeholder="예: 박종익 원장" value="' + esc(CJ.cfg.author) + '"></div>';
  h += '<div class="cf-pass"><div class="field"><div class="flabel">비밀번호 <span class="req">4자 이상</span></div><input class="inp" id="cf-pass" type="password" autocomplete="new-password"></div>' +
       '<div class="field"><div class="flabel">비밀번호 확인</div><input class="inp" id="cf-pass2" type="password" autocomplete="new-password"></div></div>';
  h += '</div>';

  h += '<div class="cf-msg" id="cf-msg"></div>';
  h += '<div class="sheet-acts"><button class="btn primary" data-cj="form-submit">케이스 올리기</button>' +
       '<button class="btn mini" data-cj="form-close">취소</button><span class="sp"></span>' +
       '<span style="font-size:11.5px;color:var(--ink3)">' + (cjRemote() ? '공용 게시판에 올라갑니다' : '지금은 이 브라우저에만 저장됩니다') + '</span></div>';
  h += '</div></div>';
  return h;
}
function cjFormClose(){
  CJ.formOpen = false;
  renderPanels();
}
function cjFillCurrent(){
  if(!CJ.formOpen) return;
  var age = S.pt.age || '';
  if(!age && S.pt.birth) age = ageFromBirth(S.pt.birth);
  var ag = cjAgeGroup(age);
  if(ag) cjSetVal('cf-age', ag);
  if(S.pt.sex){
    var btns = document.querySelectorAll('[data-cjset="sex"]');
    Array.prototype.forEach.call(btns, function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-v')===S.pt.sex ? 'true':'false'); });
  }
  if(S.pt.onset) cjSetVal('cf-dur', S.pt.onset);
  if(S.pt.meds) cjSetVal('cf-meds', S.pt.meds);
  var ch = cjChiefText(); if(ch) cjSetVal('cf-chief', ch);
  var ex = cjExamText(); if(ex) cjSetVal('cf-abd', ex);
  var rx = cjRxText(); if(rx) cjSetVal('cf-rx', rx);
  if(S.pt.wt) cjSetVal('cf-pre-wt', S.pt.wt);
  if(S.pt.bp) cjSetVal('cf-pre-bp', S.pt.bp);
  toast('현재 진단에서 채웠습니다 — 올리기 전에 확인해 주십시오');
}
function cjPick(key){
  var b = document.querySelector('[data-cjset="' + key + '"][aria-pressed="true"]');
  return b ? b.getAttribute('data-v') : '';
}
function cjPickGroup(rows, when){
  var o = {};
  rows.forEach(function(r){
    var v = cjVal('cf-' + when + '-' + r[0]);
    if(v) o[r[0]] = v;
  });
  return o;
}
function cjFormData(){
  return {
    ageGroup:cjVal('cf-age'), sex:cjPick('sex'), duration:cjVal('cf-dur'), meds:cjVal('cf-meds'),
    chief:cjVal('cf-chief'), abd:cjVal('cf-abd'), rx:cjVal('cf-rx'), memo:cjVal('cf-memo'),
    author:cjVal('cf-author'), pass:cjVal('cf-pass'), pass2:cjVal('cf-pass2'),
    ibPre:cjPickGroup(CJ_IB,'pre'), ibPost:cjPickGroup(CJ_IB,'post'),
    lbPre:cjPickGroup(CJ_LB,'pre'), lbPost:cjPickGroup(CJ_LB,'post'),
    scPre:cjPickGroup(CJ_SC,'pre'), scPost:cjPickGroup(CJ_SC,'post'),
    outcome:cjPick('outcome'), adv:cjPick('adv'), advText:cjVal('cf-adv')
  };
}
function cjFormMsg(t, err){
  var el = document.getElementById('cf-msg');
  if(el){ el.className = 'cf-msg' + (err ? ' err' : ' ok'); el.textContent = t; }
}
function cjSubmit(){
  var f = cjFormData();
  if(!f.ageGroup) return cjFormMsg('연령대를 넣어 주십시오 (예: 40대 후반)', true);
  if(!f.sex) return cjFormMsg('성별을 골라 주십시오', true);
  if(!f.chief) return cjFormMsg('주소증을 넣어 주십시오', true);
  if(!f.author) return cjFormMsg('작성자 이름·닉네임을 넣어 주십시오', true);
  if(!f.pass || f.pass.length<4) return cjFormMsg('내리기 비밀번호를 4자 이상 정해 주십시오', true);
  if(f.pass !== f.pass2) return cjFormMsg('비밀번호 두 칸이 다릅니다', true);
  cjFormMsg('올리는 중…', false);
  var payload = {action:'createCase', passHash:'', case:{
    author:f.author, ageGroup:f.ageGroup, sex:f.sex, duration:f.duration, concomitantMeds:f.meds,
    chief:f.chief, abdPulseTongue:f.abd, inbodyPre:f.ibPre, inbodyPost:f.ibPost,
    labPre:f.lbPre, labPost:f.lbPost, scalePre:f.scPre, scalePost:f.scPost,
    rxSummary:f.rx, outcome:f.outcome,
    adverseEvents: (f.adv==='있음') ? (f.advText || '있음') : '없음',
    memo:f.memo
  }};
  var finish = function(ok, id){
    if(!ok) return;
    CJ.cfg.author = f.author; cjSaveCfg();
    CJ.formOpen = false;
    renderPanels();
    toast('케이스를 올렸습니다' + (id ? ' — ' + id : '') + (cjRemote() ? ' · 텔레그램 알림 발송' : ' · 이 기기에만 저장'));
    cjRefresh();
  };
  cjHash(f.pass).then(function(h){
    payload.passHash = h;
    if(!cjRemote()){
      var d = cjLocalData();
      var id = 'C' + cjStamp() + '-' + Math.random().toString(36).slice(2,6).toUpperCase();
      var c = cjNorm(Object.assign({}, payload.case, {caseId:id, status:CASE_OPEN, createdAt:cjNowText()}));
      c.passHash = h;
      d.cases = d.cases || []; d.cases.unshift(c);
      cjLocalWrite(d); cjLocalRead();
      finish(true, id);
      return;
    }
    cjPost(payload).then(function(d){ finish(true, d.caseId); })
      .catch(function(e){ cjFormMsg('올리지 못했습니다 — ' + String((e&&e.message)||e), true); });
  });
}

/* ── 댓글 ── */
function cjSendComment(caseId){
  var author = cjVal('cmt-author') || CJ.cfg.author || '익명';
  var rx = cjVal('cmt-rx'), msg = cjVal('cmt-msg');
  var out = document.getElementById('cmt-msg-out');
  if(!msg){ if(out) out.textContent = '의견을 적어 주십시오'; return; }
  if(out) out.textContent = '보내는 중…';
  var c = {caseId:caseId, author:author, suggestedRx:rx, message:msg};
  var after = function(){
    CJ.cfg.author = author; cjSaveCfg();
    CJ.cmtOpen = '';
    cjPaint();
    toast('처방 제안을 올렸습니다');
  };
  if(!cjRemote()){
    var d = cjLocalData();
    d.comments = d.comments || [];
    d.comments.push({commentId:'M'+cjStamp()+Math.random().toString(36).slice(2,5), caseId:caseId, createdAt:cjNowText(),
      author:author, suggestedRx:rx, message:msg});
    cjLocalWrite(d); cjLocalRead(); after();
    return;
  }
  cjPost({action:'addComment', comment:c}).then(function(){ cjRefresh(); after(); })
    .catch(function(e){ if(out) out.textContent = '보내지 못했습니다 — ' + String((e&&e.message)||e); });
}

/* ── 내리기 ── */
function cjClose(caseId){
  var pw = cjVal('close-pass');
  var out = document.getElementById('close-msg');
  if(!pw){ if(out) out.textContent = '비밀번호를 넣어 주십시오'; return; }
  if(out) out.textContent = '확인 중…';
  cjHash(pw).then(function(h){
    if(!cjRemote()){
      var d = cjLocalData(), hit = false;
      (d.cases||[]).forEach(function(c){ if(c.caseId===caseId && String(c.passHash||'')===h){ c.status = CASE_DONE; hit = true; } });
      if(!hit){ if(out) out.textContent = '비밀번호가 맞지 않습니다'; return; }
      cjLocalWrite(d); cjLocalRead();
      CJ.closeOpen=''; cjPaint(); toast('케이스를 내렸습니다(완료)');
      return;
    }
    cjPost({action:'closeCase', caseId:caseId, passHash:h}).then(function(){
      CJ.closeOpen=''; cjRefresh(); toast('케이스를 내렸습니다(완료)');
    }).catch(function(e){ if(out) out.textContent = String((e&&e.message)||e); });
  });
}

/* ── 복사 · CSV · 텔레그램 ── */
function cjCopyText(c){
  var L = [];
  L.push('🤝 협진 케이스 ' + c.caseId + ' (' + ([c.ageGroup, c.sex, c.duration].filter(Boolean).join(' · ') || '익명') + ')');
  if(c.chief) L.push('주소증: ' + c.chief);
  if(c.abdPulseTongue) L.push('복진·맥·설: ' + String(c.abdPulseTongue).replace(/\n+/g, ' / '));
  if(c.rxSummary) L.push('원 처방: ' + c.rxSummary);
  var sci = cjSciOneLine(c);
  if(sci) L.push('SCIE 전후: ' + sci);
  if(c.outcome) L.push('호전도: ' + c.outcome);
  if(c.adverseEvents) L.push('이상반응: ' + c.adverseEvents);
  L.push('게시판: ' + CASE_BOARD + ' (🤝 협진·케이스)');
  return L.join('\n');
}
function cjCopy(caseId){
  var c = CJ.cases.filter(function(x){ return x.caseId===caseId; })[0];
  if(!c) return;
  var txt = cjCopyText(c);
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(txt).then(function(){ toast('단톡방에 붙여넣을 내용을 복사했습니다'); })
      .catch(function(){ fallbackCopy(txt); toast('복사했습니다'); });
  } else { fallbackCopy(txt); toast('복사했습니다'); }
}
function cjCsvAll(){
  var list = CJ.cases.slice().sort(function(a,b){
    return String(b.createdAt||'').localeCompare(String(a.createdAt||''));
  });
  return list;
}
function cjCsv(){
  var list = cjCsvAll();
  if(!list.length){ toast('내보낼 케이스가 없습니다'); return; }
  var q = function(v){ return '"' + String(v==null?'':v).replace(/"/g,'""') + '"'; };
  var head = ['케이스ID','상태','작성자','작성일','연령대','성별','유병기간','병행약물','주소증','복진·맥·설','원처방','호전도','이상반응','메모',
    '체중전(kg)','체중후(kg)','골격근전(kg)','골격근후(kg)','체지방률전(%)','체지방률후(%)','부종지수전','부종지수후','내장지방전','내장지방후',
    'HbA1c전(%)','HbA1c후(%)','공복혈당전','공복혈당후','혈압전','혈압후','기타지표전','기타지표후',
    'VAS전','VAS후','배변전','배변후','수면전','수면후','제안수','제안요약'];
  var rows = list.map(function(c){
    var g = function(o,k){ var v = (o||{})[k]; return cjHas(v) ? v : ''; };
    var sug = cjCommentsOf(c.caseId).map(function(m){ return (m.author||'익명') + ':' + (m.suggestedRx||'') + ' ' + (m.message||''); }).join(' | ');
    return [c.caseId, c.status, c.author, cjWhen(c.createdAt), c.ageGroup, c.sex, c.duration, c.concomitantMeds,
      c.chief, c.abdPulseTongue, c.rxSummary, c.outcome, c.adverseEvents, c.memo,
      g(c.inbodyPre,'wt'), g(c.inbodyPost,'wt'), g(c.inbodyPre,'sm'), g(c.inbodyPost,'sm'),
      g(c.inbodyPre,'bf'), g(c.inbodyPost,'bf'), g(c.inbodyPre,'ecw'), g(c.inbodyPost,'ecw'),
      g(c.inbodyPre,'vfl'), g(c.inbodyPost,'vfl'),
      g(c.labPre,'hba1c'), g(c.labPost,'hba1c'), g(c.labPre,'glu'), g(c.labPost,'glu'),
      g(c.labPre,'bp'), g(c.labPost,'bp'), g(c.labPre,'etc'), g(c.labPost,'etc'),
      g(c.scalePre,'vas'), g(c.scalePost,'vas'), g(c.scalePre,'bowel'), g(c.scalePost,'bowel'),
      g(c.scalePre,'sleep'), g(c.scalePost,'sleep'), cjCommentsOf(c.caseId).length, sug];
  });
  var csv = '\ufeff' + [head].concat(rows).map(function(r){ return r.map(q).join(','); }).join('\r\n');
  var blob = new Blob([csv], {type:'text/csv;charset=utf-8'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = '가온자리_협진케이스_SCIE_' + cjStamp() + '.csv';
  document.body.appendChild(a); a.click();
  setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  toast('CSV ' + list.length + '건을 내려받았습니다');
}
function cjTelegram(){
  if(!CJ.cfg.tg){ toast('🔗 연결 설정에서 텔레그램 단톡방 초대 링크를 먼저 넣어 주십시오'); cjCfgOpen(true); return; }
  window.open(CJ.cfg.tg, '_blank', 'noopener');
}

/* ── 연결 설정 ── */
function cjCfgOpen(on){
  CJ.cfgOpen = (on!==false);
  var box = document.getElementById('sheet-case-cfg');
  if(box) box.hidden = !CJ.cfgOpen;
  if(CJ.cfgOpen && box){ cjSetVal('cfg-url', CJ.cfg.url); cjSetVal('cfg-tg', CJ.cfg.tg); cjSetVal('cfg-author', CJ.cfg.author); }
}
function cjCfgSave(test){
  var url = cjVal('cfg-url'), tg = cjVal('cfg-tg'), author = cjVal('cfg-author');
  if(url && !/^https:\/\/script\.google\.com\/macros\/s\/[^\/]+\/exec/.test(url)){
    if(!/^https:\/\/script\.google\.com\/.*\/exec/.test(url)){
      cjCfgMsg('Apps Script 웹 앱 주소(/exec)를 넣어 주십시오', true); return;
    }
  }
  CJ.cfg.url = url; CJ.cfg.tg = tg; CJ.cfg.author = author;
  cjSaveCfg();
  cjPaint();
  if(!test && url) cjRefresh();
  cjCfgMsg('저장했습니다' + (test ? ' — 연결을 시험합니다…' : ''), false);
  if(test){
    CJ.testing = true;
    cjRefresh(function(ok){
      CJ.testing = false;
      if(ok) cjCfgMsg(url ? ('연결되었습니다 — 케이스 ' + CJ.cases.length + '건 · 댓글 ' + CJ.comments.length + '건') : '로컬 모드로 두었습니다 (이 기기에만 저장)', false);
      else cjCfgMsg('연결하지 못했습니다 — ' + (CJ.err||'주소를 확인해 주십시오'), true);
    });
  }
}
function cjCfgMsg(t, err){
  var el = document.getElementById('cfg-msg');
  if(el){ el.className = 'cf-msg' + (err?' err':' ok'); el.textContent = t; }
}
function cjCfgSheetHTML(){
  var h = '<div class="sheet" id="sheet-case-cfg"' + (CJ.cfgOpen?'':' hidden') + '><div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="cfg-title">';
  h += '<div class="sheet-head"><h2 id="cfg-title">🔗 공용 게시판 · 텔레그램 연결</h2>' +
       '<button class="sheet-x" type="button" data-cj="cfg-close" aria-label="닫기">✕</button></div>';
  h += '<p class="sheet-lead">한 번 넣으면 <b>이 브라우저</b>에 저장됩니다. 다른 기기에서는 같은 주소를 한 번 더 넣어 주십시오. ' +
       '처음 설치하실 때는 <b>_build/apps_script/설치안내.md</b>를 따라 하십시오.</p>';
  h += '<div class="field"><div class="flabel">Apps Script 웹 앱 URL <span class="k">/exec</span></div>' +
       '<input class="inp" id="cfg-url" placeholder="https://script.google.com/macros/s/AKfy…/exec"></div>';
  h += '<div class="field"><div class="flabel">텔레그램 단톡방 초대 링크 <span class="k">선택</span></div>' +
       '<input class="inp" id="cfg-tg" placeholder="https://t.me/+… 또는 https://t.me/…"></div>';
  h += '<div class="field"><div class="flabel">기본 작성자 이름 <span class="k">매번 쓰지 않도록</span></div>' +
       '<input class="inp" id="cfg-author" placeholder="예: 박종익 원장"></div>';
  h += '<div class="cf-msg" id="cfg-msg"></div>';
  h += '<div class="sheet-acts"><button class="btn primary" data-cj="cfg-save">저장</button>' +
       '<button class="btn mini" data-cj="cfg-test">저장하고 연결 시험</button>' +
       '<button class="btn mini" data-cj="cfg-close">닫기</button><span class="sp"></span>' +
       '<button class="btn mini" data-cj="cfg-clear" title="이 브라우저에만 쌓인 미리보기 기록을 지웁니다">이 기기 기록 지우기</button></div>';
  h += '<p class="sheet-foot">주소를 비우고 저장하면 <b>로컬 미리보기</b>로 돌아갑니다. 텔레그램 <b>자동 알림</b>은 Apps Script 쪽 스크립트 속성에 봇 토큰·방 ID를 넣어야 켜집니다.</p>';
  h += '</div></div>';
  return h;
}

/* ── 화면 ── */
function cjPaintBanner(){
  var el = document.getElementById('case-banner');
  if(el && el.parentNode){
    var tmp = document.createElement('div'); tmp.innerHTML = cjBanner();
    el.parentNode.replaceChild(tmp.firstChild, el);
  }
}
function cjPaint(){
  cjPaintBanner();
  var l = document.getElementById('case-list'); if(l) l.innerHTML = cjListHTML();
  var c = document.getElementById('case-count');
  if(c){ var n = cjCounts(); c.textContent = '(진행중 ' + n.open + ' · 완료 ' + n.done + ')'; }
}
function panelCase(){
  var n = cjCounts();
  var h = '<div class="card live" id="case-tool">';
  h += '<h2><span class="no">🤝</span>협진·케이스 공유<span class="src">익명 · SCIE 논문 양식</span></h2>';
  h += '<p class="card-sub">이름·주민번호·전화·주소 칸은 <b>없습니다</b>. 연령대·성별·유병기간만으로 <b>익명 케이스</b>를 올리고, ' +
       '인바디·혈액·증상 척도를 <b>치료 전·후</b>로 적으면 그대로 <b>SCIE 논문 표</b>와 CSV가 됩니다. 다른 원장님은 처방 제안을 달고, 올린 분이 <b>비밀번호</b>로 내립니다.</p>';
  h += cjBanner();
  h += '<div class="case-tools">' +
    '<button class="btn primary" data-cj="new">＋ 새 케이스 올리기</button>' +
    '<button class="btn mini" data-cj="tg">💬 텔레그램 단톡방 열기</button>' +
    '<button class="btn mini" data-cj="cfg">🔗 공용 게시판 연결 설정</button>' +
    '<button class="btn mini" data-cj="csv">📊 SCIE 논문용 CSV 내보내기</button>' +
    '<button class="btn mini" data-cj="refresh">↻ 새로고침</button>' +
    '</div>';
  h += '<div class="case-filters"><b style="font-size:12.5px;color:var(--ink2)">보기</b> <span id="case-count">(진행중 ' + n.open + ' · 완료 ' + n.done + ')</span> ' +
    [['open','진행중'],['done','완료(내림)'],['all','전체']].map(function(f){
      return '<button class="chip" data-cj="filter" data-f="' + f[0] + '" aria-pressed="' + (CJ.filter===f[0]?'true':'false') + '">' + f[1] + '</button>';
    }).join('') + '</div>';
  h += '</div>';
  h += '<div class="case-list" id="case-list">' + cjListHTML() + '</div>';
  h += '<div id="case-form-host">' + (CJ.formOpen ? cjFormHTML() : '') + '</div>';
  h += cjCfgSheetHTML();
  return h;
}

/* ── 이벤트 ── */
document.addEventListener('click', function(ev){
  var g = ev.target.closest ? ev.target.closest('[data-cj]') : null;
  if(g){
    var act = g.getAttribute('data-cj'), id = g.getAttribute('data-id') || '';
    if(act==='new'){ CJ.formOpen = {}; renderPanels(); return; }
    if(act==='form-close'){ cjFormClose(); return; }
    if(act==='form-submit'){ cjSubmit(); return; }
    if(act==='fill'){ cjFillCurrent(); return; }
    if(act==='refresh'){ cjRefresh(); toast('새로고침했습니다'); return; }
    if(act==='filter'){ CJ.filter = g.getAttribute('data-f')||'open'; cjPaint();
      Array.prototype.forEach.call(document.querySelectorAll('[data-cj="filter"]'), function(b){
        b.setAttribute('aria-pressed', b.getAttribute('data-f')===CJ.filter?'true':'false'); });
      return; }
    if(act==='copy'){ cjCopy(id); return; }
    if(act==='csv'){ cjCsv(); return; }
    if(act==='tg'){ cjTelegram(); return; }
    if(act==='cfg'){ cjCfgOpen(true); return; }
    if(act==='cfg-close'){ cjCfgOpen(false); return; }
    if(act==='cfg-clear'){
      var n = cjCounts();
      if(!confirm('이 브라우저에만 쌓인 협진 케이스 ' + n.all + '건과 댓글을 지웁니다. 공용 게시판(구글 시트)의 기록은 그대로입니다. 계속할까요?')) return;
      cjLocalWrite({cases:[], comments:[]});
      cjLocalRead(); cjPaint();
      cjCfgMsg('이 기기의 미리보기 기록을 지웠습니다', false);
      return;
    }
    if(act==='cfg-save'){ cjCfgSave(false); return; }
    if(act==='cfg-test'){ cjCfgSave(true); return; }
    if(act==='cmt'){ CJ.cmtOpen = (CJ.cmtOpen===id) ? '' : id; CJ.closeOpen=''; cjPaint(); return; }
    if(act==='cmt-cancel'){ CJ.cmtOpen=''; cjPaint(); return; }
    if(act==='cmt-send'){ cjSendComment(id); return; }
    if(act==='close'){ CJ.closeOpen = (CJ.closeOpen===id) ? '' : id; CJ.cmtOpen=''; cjPaint(); return; }
    if(act==='close-cancel'){ CJ.closeOpen=''; cjPaint(); return; }
    if(act==='close-go'){ cjClose(id); return; }
    return;
  }
  var cs = ev.target.closest ? ev.target.closest('[data-cjset]') : null;
  if(cs){
    var key = cs.getAttribute('data-cjset');
    Array.prototype.forEach.call(document.querySelectorAll('[data-cjset="' + key + '"]'), function(b){
      b.setAttribute('aria-pressed', b===cs ? 'true' : 'false');
    });
    return;
  }
});
document.addEventListener('keydown', function(ev){
  if(ev.key==='Escape'){
    if(CJ.cfgOpen){ cjCfgOpen(false); return; }
    if(CJ.formOpen){ cjFormClose(); return; }
  }
});

/* 시작 */
cjLoadCfg();

function initV4(){
  loadPS();
  if(!S.meta.patientId && curPat()==null) S.meta.patientId = null;
  syncCurPatChip();
  try{ qtLoad(); }catch(e){}
  window.__gaonDiag.v4 = {pres:Object.keys(PRES).length, rules:R4.length, patients:PS.list.length};
  window.__gaonDiag.pdf = {ready:!!window.pdfjsLib, parsed:Object.keys(PDFP).length};
}


/* ═══════════════════════════════════════════════════════════════════════
   ☁️ 내 구글 동기화 — 원장님 개인 비공개 구글 시트(Apps Script 웹앱)
   ───────────────────────────────────────────────────────────────────────
   · 환자 기록(PS)과 ⭐ 내 상용방(CUS.list)을 이 브라우저에서 AES-GCM(256)으로
     잠근 암호문만 개인 시트에 올립니다. 시트에는 평문이 남지 않습니다.
   · 열쇠는 원장님이 정한 「동기화 암호」에서만 나옵니다 —
     PBKDF2(250,000회, SHA-256) → AES-GCM. 암호 자체는 어디에도 저장하지 않습니다.
   · 웹앱 주소·기기 이름·열쇠·자동 백업 설정은 모두 이 브라우저에만 있습니다.
     그래서 같은 링크를 다른 원장님이 열어도 원장님 기록·상용방·시트 주소가
     보이지 않고, 그분의 화면에는 자기 기록만 남습니다(서로 섞이지 않음).
   · 서버(Apps Script)는 auth_hash 만 확인하고 암호문을 그대로 넣고 꺼냅니다.
   ═══════════════════════════════════════════════════════════════════════ */
var SYNC_CFG_KEY = 'gaonjari_dx_sync_cfg_v1';
var SYNC_KEY_KEY = 'gaonjari_dx_sync_key_v1';
var SYNC_AAD = 'gaonjari-dx-sync-v1';
var SYNC_ITER = 250000;
var SY = {
  cfg:{url:'', device:'', auto:true},
  key:null, salt:'', hash:'',
  open:false, busy:false, msg:'', err:false,
  mode:'merge', last:null, timer:null
};

function syDevice(){
  var ua = (navigator && navigator.userAgent) || '';
  if(/iPad/.test(ua)) return '아이패드';
  if(/iPhone/.test(ua)) return '아이폰';
  if(/Android/.test(ua)) return '안드로이드';
  if(/Macintosh/.test(ua)) return '맥';
  if(/Windows/.test(ua)) return '윈도 PC';
  return '이 기기';
}
function syNowText(){
  var d = new Date(), p = function(n){ return (n<10?'0':'')+n; };
  return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes());
}
function syWhen(v){
  var s = String(v||'').replace('T',' ');
  return s.length >= 16 ? s.slice(5,16) : (s||'—');
}
function syVal(id){ var el = document.getElementById(id); return el ? String(el.value||'').trim() : ''; }
function sySetVal(id, v){ var el = document.getElementById(id); if(el) el.value = (v==null?'':v); }
function syHex(buf){
  var a = new Uint8Array(buf), s = '';
  for(var i=0;i<a.length;i++) s += ('0'+a[i].toString(16)).slice(-2);
  return s;
}
function sySha(text){ return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); }

/* ── 설정·열쇠 (이 브라우저에만) ── */
function sySaveCfg(){
  try{ localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(SY.cfg)); }catch(e){}
}
function syLoad(){
  try{
    var c = JSON.parse(localStorage.getItem(SYNC_CFG_KEY)||'null');
    if(c && typeof c==='object'){
      SY.cfg.url = String(c.url||'');
      SY.cfg.device = String(c.device||'');
      SY.cfg.auto = (c.auto===undefined) ? true : !!c.auto;
      if(c.mode) SY.mode = (c.mode==='replace') ? 'replace' : 'merge';
    }
  }catch(e){}
  try{
    var k = JSON.parse(localStorage.getItem(SYNC_KEY_KEY)||'null');
    if(k && k.k){
      SY.salt = String(k.salt||''); SY.hash = String(k.hash||'');
      window.crypto.subtle.importKey('raw', patBytes(k.k), {name:'AES-GCM'}, true, ['encrypt','decrypt'])
        .then(function(key){ SY.key = key; })
        .catch(function(){ SY.key = null; });
    }
  }catch(e){}
}
function syKeyWith(pw, salt){
  return window.crypto.subtle.importKey('raw', patEncStr(pw), 'PBKDF2', false, ['deriveKey']).then(function(base){
    return window.crypto.subtle.deriveKey(
      {name:'PBKDF2', salt:patBytes(salt), iterations:SYNC_ITER, hash:'SHA-256'},
      base, {name:'AES-GCM', length:256}, true, ['encrypt','decrypt']);
  });
}
function syKeyFor(pw){
  if(!patSubtle()) return Promise.reject(new Error('이 브라우저에서는 암호화를 쓸 수 없습니다 — https로 열어 주십시오'));
  if(!String(pw||'')) return Promise.reject(new Error('동기화 암호를 넣어 주십시오'));
  return sySha('gaonjari-dx-sync-auth-v1|' + pw).then(function(b){
    var hash = syHex(b);
    return sySha('gaonjari-dx-sync-salt-v1|' + hash).then(function(sb){
      var salt = patB64(new Uint8Array(sb).slice(0,16));
      return syKeyWith(pw, salt).then(function(key){
        SY.key = key; SY.salt = salt; SY.hash = hash;
        return window.crypto.subtle.exportKey('raw', key).then(function(raw){
          try{
            localStorage.setItem(SYNC_KEY_KEY, JSON.stringify({
              v:1, k:patB64(new Uint8Array(raw)), salt:salt, hash:hash, at:new Date().toISOString()
            }));
          }catch(e){}
          return key;
        });
      });
    });
  });
}
function syEnsureKey(pw){
  if(SY.key && SY.hash) return Promise.resolve(SY.key);
  return syKeyFor(pw);
}
function syForget(){
  SY.key = null; SY.salt = ''; SY.hash = '';
  try{ localStorage.removeItem(SYNC_KEY_KEY); }catch(e){}
}

/* ── 잠그기·풀기 (base64 문자열만 시트로) ── */
function sySeal(obj){
  if(!SY.key) return Promise.reject(new Error('동기화 암호를 먼저 넣어 주십시오'));
  var iv = new Uint8Array(12); window.crypto.getRandomValues(iv);
  var txt = JSON.stringify(obj);
  return window.crypto.subtle.encrypt(
    {name:'AES-GCM', iv:iv, additionalData:patEncStr(SYNC_AAD), tagLength:128}, SY.key, patEncStr(txt)
  ).then(function(ct){
    var env = {v:1, kdf:'PBKDF2-SHA256', iter:SYNC_ITER, salt:SY.salt,
               iv:patB64(iv), ct:patB64(new Uint8Array(ct)),
               at:new Date().toISOString(), device:(SY.cfg.device||syDevice())};
    return patB64(patEncStr(JSON.stringify(env)));
  });
}
function syOpenPayload(b64, pw){
  var env;
  try{ env = JSON.parse(patDecStr(patBytes(String(b64||'')))); }catch(e){ return Promise.reject(new Error('암호문 형식이 다릅니다')); }
  if(!env || !env.iv || !env.ct) return Promise.reject(new Error('암호문이 비어 있습니다'));
  var keyP;
  if(SY.key && (!env.salt || env.salt === SY.salt)) keyP = Promise.resolve(SY.key);
  else if(pw) keyP = syKeyWith(pw, env.salt || SY.salt);
  else return Promise.reject(new Error('동기화 암호가 필요합니다 — 암호를 넣고 다시 시도해 주십시오'));
  return keyP.then(function(k){
    return window.crypto.subtle.decrypt(
      {name:'AES-GCM', iv:patBytes(env.iv), additionalData:patEncStr(SYNC_AAD), tagLength:128}, k, patBytes(env.ct));
  }).then(function(buf){ return JSON.parse(patDecStr(buf)); });
}

/* ── 서버 ── */
function syGet(params){
  if(!SY.cfg.url) return Promise.reject(new Error('웹앱 주소(/exec)를 먼저 넣어 주십시오'));
  var q = [];
  Object.keys(params).forEach(function(k){ q.push(encodeURIComponent(k)+'='+encodeURIComponent(params[k])); });
  var url = SY.cfg.url + (SY.cfg.url.indexOf('?')>=0 ? '&' : '?') + q.join('&') + '&t=' + Date.now();
  return fetch(url, {method:'GET', redirect:'follow', cache:'no-store', credentials:'omit'})
    .then(function(r){ return r.text(); })
    .then(function(t){
      var d; try{ d = JSON.parse(t); }catch(e){ throw new Error('응답을 읽지 못했습니다 — 주소가 /exec 로 끝나는지 확인해 주십시오'); }
      if(!d || d.ok !== true) throw new Error((d && d.error) || '시트가 거절했습니다');
      return d;
    });
}
function syPost(payload){
  if(!SY.cfg.url) return Promise.reject(new Error('웹앱 주소(/exec)를 먼저 넣어 주십시오'));
  return fetch(SY.cfg.url, {
    method:'POST', redirect:'follow', cache:'no-store', credentials:'omit',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(payload)
  }).then(function(r){ return r.text(); }).then(function(t){
    var d; try{ d = JSON.parse(t); }catch(e){ throw new Error('응답을 읽지 못했습니다 — 주소와 배포 상태를 확인해 주십시오'); }
    if(!d || d.ok !== true) throw new Error((d && d.error) || '시트가 거절했습니다');
    return d;
  });
}

/* ── 올리기 ── */
function syPush(opts){
  opts = opts || {};
  if(SY.busy) return Promise.resolve(null);
  if(!SY.cfg.url) return Promise.reject(new Error('웹앱 주소(/exec)를 먼저 넣어 주십시오'));
  SY.busy = true;
  var body = {action:'put', device:(SY.cfg.device || syDevice()), at:''};
  var patReady = (PAT.mode === 'plain' || PAT.mode === 'unlocked');
  return syEnsureKey(opts.pw || '').then(function(){
    body.auth_hash = SY.hash;
    var jobs = [];
    if(patReady){
      if(PS.list.length){
        jobs.push(sySeal({v:4, list:PS.list, at:new Date().toISOString()}).then(function(p){ body.patients = {payload:p}; }));
      }
    }
    cusLoad();
    if(CUS.list.length){
      jobs.push(sySeal({v:1, list:CUS.list, at:new Date().toISOString()}).then(function(p){ body.presets = {payload:p}; }));
    }
    /* ☯ 사주명리 명단 — 환자·상용방과 다른 시트 탭(saju_sync)으로 올립니다.
       배포·판매용이거나 잠겨 있을 때는 올리지 않습니다(개인 사주 명단 보호). */
    try{
      var srl = (typeof srRosterForSync === 'function') ? srRosterForSync() : [];
      if(srl.length){
        jobs.push(sySeal({v:1, list:srl, at:new Date().toISOString()}).then(function(p){ body.saju = {payload:p}; }));
      }
    }catch(e){}
    return Promise.all(jobs);
  }).then(function(){
    if(!body.patients && !body.presets && !body.saju){
      throw new Error(PAT.mode === 'locked'
        ? '환자 기록이 잠겨 있습니다 — 환자 관리에서 개인 비밀번호로 잠금을 풀면 함께 올라갑니다'
        : '올릴 기록이 아직 없습니다');
    }
    return syPost(body);
  }).then(function(d){
    SY.busy = false;
    SY.last = {at:d.at, patients:(d.patients||null), presets:(d.presets||null), saju:(d.saju||null)};
    /* 옛 웹앱(Apps Script 재배포 전)은 saju 칸을 모릅니다 — 그 사실을 숨기지 않습니다 */
    if(body.saju && !d.saju) SY.sajuNote = '사주 명단은 시트 앱(Apps Script)을 다시 배포해야 올라갑니다 — 지금은 이 기기에만 저장됩니다';
    else if(body.saju && d.saju) SY.sajuNote = '';
    if(!opts.silent) toast('☁️ 올렸습니다 — ' + (d.patients ? '환자 '+PS.list.length+'명 ' : '') + (d.presets ? (d.patients?'· ':'')+'상용방 '+CUS.list.length+'개 ' : '') + (d.saju ? '· 사주 '+srRosterForSync().length+'명' : ''));
    return d;
  }).catch(function(e){ SY.busy = false; throw e; });
}

/* ── 내려받기 ── */
function syApplyPatients(o, mode){
  var list = (o && Array.isArray(o.list)) ? o.list : null;
  if(!list || !list.length) return {none:true};
  if(mode === 'replace'){
    PS = {v:4, list:list};
    savePS();
    return {mode:'replace', n:list.length};
  }
  var add = 0, rec = 0;
  list.forEach(function(np){
    if(!np || !np.id) return;
    var ex = findPat(np.id);
    if(!ex){
      ex = PS.list.filter(function(x){ return x.name === np.name && (x.rrn6||'') === (np.rrn6||''); })[0];
    }
    if(ex){
      var seen = {}; (ex.visits||[]).forEach(function(v){ if(v && v.at) seen[v.at] = 1; });
      (np.visits||[]).forEach(function(v){ if(v && v.at && !seen[v.at]){ ex.visits = ex.visits||[]; ex.visits.push(v); seen[v.at]=1; rec++; } });
      var seenP = {}; (ex.pdfHistory||[]).forEach(function(h){ seenP[(h&&h.date||'')+'|'+(h&&h.memo||'').slice(0,40)] = 1; });
      (np.pdfHistory||[]).forEach(function(h){
        var k = (h&&h.date||'')+'|'+(h&&h.memo||'').slice(0,40);
        if(!seenP[k]){ ex.pdfHistory = ex.pdfHistory||[]; ex.pdfHistory.push(h); seenP[k]=1; }
      });
      ['phone','addr','rrn6','birth','sex','memo','hx','meds','blood','name'].forEach(function(kk){ if(!ex[kk] && np[kk]) ex[kk] = np[kk]; });
      if((np.updated||'') > (ex.updated||'')) ex.updated = np.updated;
    } else {
      np.id = np.id || uid(); np.visits = np.visits || [];
      PS.list.push(np); add++;
    }
  });
  savePS();
  return {mode:'merge', add:add, rec:rec};
}
function syApplyPresets(o, mode){
  var list = (o && Array.isArray(o.list)) ? o.list : null;
  if(!list || !list.length) return {none:true};
  cusLoad();
  if(mode === 'replace'){
    CUS.list = list.map(function(x, i){
      return {id:x.id||('c'+i+'_'+Math.random().toString(36).slice(2,6)), name:String(x.name||'').slice(0,40),
              kind:(x.kind==='herb'?'herb':'rx'), rx:String(x.rx||''), herbs:String(x.herbs||''),
              note:String(x.note||'').slice(0,200), alias:String(x.alias||'').slice(0,160), at:x.at||''};
    }).filter(function(x){ return x.name; });
    cusSave();
    return {mode:'replace', n:CUS.list.length};
  }
  var add = 0, upd = 0;
  list.forEach(function(x){
    if(!x || !x.name) return;
    var ex = CUS.list.filter(function(y){ return y.name === x.name; })[0];
    if(ex){
      if(String(x.at||'') > String(ex.at||'')){ ex.kind = (x.kind==='herb'?'herb':'rx'); ex.rx = String(x.rx||''); ex.herbs = String(x.herbs||'');
        ex.note = String(x.note||'').slice(0,200); ex.alias = String(x.alias||'').slice(0,160); ex.at = x.at||''; upd++; }
    } else {
      CUS.list.push({id:x.id||cusNewId(), name:String(x.name).slice(0,40), kind:(x.kind==='herb'?'herb':'rx'),
                     rx:String(x.rx||''), herbs:String(x.herbs||''), note:String(x.note||'').slice(0,200),
                     alias:String(x.alias||'').slice(0,160), at:x.at||''}); add++;
    }
  });
  cusSave();
  return {mode:'merge', add:add, upd:upd};
}
function syPull(opts){
  opts = opts || {};
  var mode = opts.mode || SY.mode;
  if(!SY.cfg.url) return Promise.reject(new Error('웹앱 주소(/exec)를 먼저 넣어 주십시오'));
  return syEnsureKey(opts.pw || '').then(function(){
    return syGet({action:'get', auth_hash:SY.hash});
  }).then(function(d){
    var jobs = [];
    var out = {at:d.at||'', patients:null, presets:null, saju:null, patErr:'', preErr:'', sajErr:'', src:{}};
    if(d.patients && d.patients.payload){
      out.src.patients = {at:d.patients.updated_at, device:d.patients.device};
      jobs.push(syOpenPayload(d.patients.payload, opts.pw||'').then(function(o){ out.patients = o; })
        .catch(function(e){ out.patErr = String((e&&e.message)||e); }));
    }
    if(d.presets && d.presets.payload){
      out.src.presets = {at:d.presets.updated_at, device:d.presets.device};
      jobs.push(syOpenPayload(d.presets.payload, opts.pw||'').then(function(o){ out.presets = o; })
        .catch(function(e){ out.preErr = String((e&&e.message)||e); }));
    }
    if(d.saju && d.saju.payload){
      out.src.saju = {at:d.saju.updated_at, device:d.saju.device};
      jobs.push(syOpenPayload(d.saju.payload, opts.pw||'').then(function(o){ out.saju = o; })
        .catch(function(e){ out.sajErr = String((e&&e.message)||e); }));
    }
    return Promise.all(jobs).then(function(){ return out; });
  });
}

/* ── 자동 백업 (저장할 때만 · 이 기기의 변화를 올립니다) ── */
function syAuto(){
  if(!SY.cfg.url || !SY.cfg.auto || !SY.key) return;
  if(SY.timer) clearTimeout(SY.timer);
  SY.timer = setTimeout(function(){
    SY.timer = null;
    syPush({silent:true}).then(function(){
      syMsg('저장과 함께 ☁️ 자동 백업했습니다 — ' + syWhen(syNowText()), false);
    }).catch(function(){ /* 조용히 넘어갑니다 — 다음 저장 때 다시 시도합니다 */ });
  }, 4000);
}

/* ── 화면 ── */
function syMsg(text, err){
  SY.msg = text || ''; SY.err = !!err;
  var el = document.getElementById('sync-msg');
  if(el){ el.textContent = SY.msg; el.className = 'plock-msg' + (err ? ' err' : ''); }
}
function syStatusLine(){
  if(!SY.cfg.url) return '아직 연결하지 않았습니다 — 「⚙ 설정」에서 주소와 암호를 한 번만 넣으시면 됩니다';
  var bits = ['연결됨', SY.cfg.device || syDevice()];
  bits.push(SY.key ? '열쇠 이 기기에 있음' : '암호를 넣으면 바로 올립니다');
  bits.push(SY.cfg.auto ? '자동 백업 켜짐' : '자동 백업 꺼짐');
  if(SY.last && SY.last.at) bits.push('마지막 올림 ' + syWhen(SY.last.at));
  return bits.join(' · ');
}
function syCard(){
  var h = '<div class="card" id="sync-card">';
  h += '<h2><span class="no">☁️</span>내 구글 동기화<span class="src">개인 비공개 시트 · 암호문만</span></h2>';
  h += '<p class="card-sub">PC·아이폰·한의원 어디서 열어도 <b>환자 기록과 ⭐ 내 상용방</b>이 같아집니다. 올라가는 것은 <b>이 브라우저에서 암호로 잠근 암호문</b>뿐이라, 본인 개인 구글 시트에도 평문이 남지 않습니다.</p>';
  h += '<div class="pat-io" style="margin-bottom:6px">';
  h += '<button class="btn mini" type="button" data-sync="open">⚙ 설정·동기화</button>';
  h += '<button class="btn mini" type="button" data-sync="push">⬆ 지금 저장</button>';
  h += '<button class="btn mini" type="button" data-sync="pull">⬇ 불러오기</button>';
  h += '<span class="pw" id="sync-line">' + esc(syStatusLine()) + '</span>';
  h += '</div>';
  h += '<div class="legend">이 칸(주소·열쇠·자동 백업)은 <b>이 브라우저에만</b> 저장됩니다. 다른 기기나 다른 분이 같은 주소를 열어도 이 기록·상용방·시트 주소는 보이지 않고, 그쪽 기록도 이리로 오지 않습니다.</div>';
  h += '</div>';
  return h;
}
function sySheetHTML(){
  var chip = function(v, t){
    return '<button class="chip" type="button" data-sync-mode="' + v + '" aria-pressed="' + (SY.mode === v ? 'true' : 'false') + '">' + t + '</button>';
  };
  var h = '<div class="sheet" id="sheet-sync"' + (SY.open ? '' : ' hidden') + '><div class="sheet-card" role="dialog" aria-modal="true" aria-labelledby="sync-title">';
  h += '<div class="sheet-head"><h2 id="sync-title">☁️ 내 구글 동기화</h2>' +
       '<button class="sheet-x" type="button" data-sync="close" aria-label="닫기">✕</button></div>';
  h += '<p class="sheet-lead">원장님 <b>개인 구글 시트</b>에 환자 기록과 ⭐ 내 상용방을 <b>AES-GCM 암호문</b>으로만 올립니다. 아래 칸은 <b>이 브라우저에만</b> 저장되므로, 링크를 받은 다른 원장님 화면에는 나타나지 않습니다.</p>';
  h += '<div class="field"><div class="flabel">웹앱 주소 <span class="k">/exec</span></div>' +
       '<input class="inp" id="sync-url" placeholder="https://script.google.com/macros/s/AKfy…/exec" autocomplete="off"></div>';
  h += '<div class="field"><div class="flabel">기기 이름 <span class="k">어디서 올렸는지</span></div>' +
       '<input class="inp" id="sync-device" placeholder="예: 진료실 PC · 아이폰" autocomplete="off"></div>';
  h += '<div class="field"><div class="flabel">동기화 암호 <span class="k">모든 기기에서 같은 값</span></div>' +
       '<input class="inp" id="sync-pw" type="password" placeholder="개인 비밀번호와 같게 두면 편합니다" autocomplete="off"></div>';
  h += '<div class="field"><div class="flabel">불러올 때 <span class="k">기존 기록과</span></div><div class="chips" id="sync-mode">' +
       chip('merge','병합 (없는 것만 더하기)') + chip('replace','덮어쓰기') + '</div></div>';
  h += '<label class="field" style="display:flex;gap:8px;align-items:center;cursor:pointer">' +
       '<input type="checkbox" id="sync-auto"' + (SY.cfg.auto ? ' checked' : '') + ' style="width:16px;height:16px">' +
       '<span class="flabel" style="margin:0">저장할 때 자동으로 올리기 (자동 백업)</span></label>';
  h += '<div class="plock-msg' + (SY.err ? ' err' : '') + '" id="sync-msg">' + esc(SY.msg || '') + '</div>';
  h += '<div class="sheet-acts">' +
       '<button class="btn primary" type="button" data-sync="save">연결 확인·저장</button>' +
       '<button class="btn mini" type="button" data-sync="push">⬆ 지금 저장</button>' +
       '<button class="btn mini" type="button" data-sync="pull">⬇ 불러오기</button>' +
       '<span class="sp"></span>' +
       '<button class="btn mini" type="button" data-sync="forget">이 기기 연결 끊기</button>' +
       '<button class="btn mini" type="button" data-sync="close">닫기</button></div>';
  h += '<p class="sheet-foot">처음 연결한 기기의 암호가 시트에 묶입니다. 암호를 바꾸시려면 Apps Script <b>[프로젝트 설정] → [스크립트 속성]</b>에서 <b>SYNC_AUTH_HASH</b>를 지우고 새 기기에서 한 번 연결하십시오. 자동 백업은 <b>이 기기에서 기록을 저장할 때</b>만 올립니다(켜 둔 채로 다른 기기 기록을 덮어쓰지 않게).</p>';
  h += '</div></div>';
  return h;
}
function syMount(){
  var host = document.getElementById('sync-sheet-host');
  if(!host) return null;
  host.innerHTML = sySheetHTML();
  return host;
}
function syPaint(){
  var line = document.getElementById('sync-line');
  if(line) line.innerHTML = esc(syStatusLine());
  var wrap = document.getElementById('sync-mode');
  if(wrap){
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-sync-mode]'), function(b){
      b.setAttribute('aria-pressed', b.getAttribute('data-sync-mode') === SY.mode ? 'true' : 'false');
    });
  }
  var a = document.getElementById('sync-auto');
  if(a) a.checked = !!SY.cfg.auto;
}
function syOpen(on){
  SY.open = (on !== false);
  var host = document.getElementById('sync-sheet-host');
  if(!host) return;
  syMount();
  var box = document.getElementById('sheet-sync');
  if(box) box.hidden = !SY.open;
  if(!SY.open) return;
  sySetVal('sync-url', SY.cfg.url);
  sySetVal('sync-device', SY.cfg.device || syDevice());
  sySetVal('sync-pw', '');
  syPaint();
  var urlEl = document.getElementById('sync-url');
  if(urlEl){ try{ urlEl.focus({preventScroll:true}); }catch(e){} }
}
function sySaveCfgUI(test){
  var url = syVal('sync-url');
  var dev = syVal('sync-device') || syDevice();
  var pw = syVal('sync-pw');
  if(url && !/^https:\/\/script\.google\.com\/macros\/s\/[^\/]+\/exec/.test(url)){
    syMsg('Apps Script 웹앱 주소(/exec)를 넣어 주십시오 — 주소 끝이 /exec 이어야 합니다', true);
    return;
  }
  SY.cfg.url = url; SY.cfg.device = dev;
  var a = document.getElementById('sync-auto');
  SY.cfg.auto = a ? !!a.checked : SY.cfg.auto;
  sySaveCfg();
  if(!url){
    syForget();
    syMsg('연결을 끊었습니다 — 이 기기에서만 쓰는 상태입니다(이 기기 기록은 그대로입니다)', false);
    syPaint();
    return;
  }
  if(!pw && !SY.key){ syMsg('동기화 암호를 넣어 주십시오', true); return; }
  syMsg('연결을 확인하는 중…', false);
  syEnsureKey(pw).then(function(){
    return syGet({action:'ping', auth_hash:SY.hash});
  }).then(function(d){
    var bits = [];
    if(d.patients) bits.push('환자 ' + syWhen(d.patients.updated_at) + ' · ' + (d.patients.device || '이름 없음'));
    if(d.presets) bits.push('상용방 ' + syWhen(d.presets.updated_at));
    syMsg(bits.length ? ('연결되었습니다 — 시트 마지막 기록: ' + bits.join(' / ')) : '연결되었습니다 — 시트가 비어 있습니다. [⬆ 지금 저장]으로 처음 올리십시오.', false);
    sySetVal('sync-pw', '');
    syPaint();
  }).catch(function(e){
    syMsg('연결하지 못했습니다 — ' + ((e && e.message) || e), true);
  });
}
function syPushUI(){
  if(!SY.cfg.url){ syOpen(true); syMsg('먼저 웹앱 주소와 동기화 암호를 넣어 주십시오', true); return; }
  var pw = syVal('sync-pw');
  syMsg('올리는 중…', false);
  syPush({pw:pw}).then(function(d){
    var bits = [];
    if(d.patients) bits.push('환자 기록 ' + d.patients.parts + '칸');
    if(d.presets) bits.push('상용방 ' + CUS.list.length + '개');
    syMsg('올렸습니다 — ' + (bits.join(' · ') || '내용 없음') + ' · ' + syWhen(d.at), false);
    sySetVal('sync-pw', '');
    syPaint();
  }).catch(function(e){
    syMsg('올리지 못했습니다 — ' + ((e && e.message) || e), true);
  });
}
function syPullUI(){
  if(!SY.cfg.url){ syOpen(true); syMsg('먼저 웹앱 주소와 동기화 암호를 넣어 주십시오', true); return; }
  if(PAT.mode === 'locked'){
    syMsg('환자 기록이 잠겨 있습니다 — 👥 환자 관리에서 개인 비밀번호로 잠금을 풀면 함께 불러옵니다', true);
    return;
  }
  if(SY.mode === 'replace' && !confirm('시트의 내용으로 이 기기의 환자 기록과 ⭐ 내 상용방을 덮어씁니다.\n이 기기에만 있던 기록은 사라집니다. 계속할까요?')) return;
  var pw = syVal('sync-pw');
  syMsg('불러오는 중…', false);
  syPull({pw:pw, mode:SY.mode}).then(function(out){
    var bits = [];
    if(out.patients){
      var r = syApplyPatients(out.patients, SY.mode);
      bits.push('환자 ' + (r.none ? '변화 없음' : (r.mode === 'replace' ? (r.n + '명으로 덮어씀') : ('새로 ' + r.add + '명 · 기록 ' + r.rec + '건 합침'))));
    }
    if(out.presets){
      var p = syApplyPresets(out.presets, SY.mode);
      bits.push('상용방 ' + (p.none ? '변화 없음' : (p.mode === 'replace' ? (p.n + '개로 덮어씀') : ('새로 ' + p.add + '개 · 고침 ' + p.upd + '개'))));
    }
    if(out.saju){
      try{
        var s = srApplySync(out.saju, SY.mode);
        bits.push('사주 명단 ' + (s.none ? '변화 없음' : (s.mode === 'replace' ? (s.n + '명으로 덮어씀') : ('새로 ' + s.add + '명 · 고침 ' + s.upd + '명'))));
      }catch(e){ bits.push('사주 명단은 열지 못했습니다 — ' + ((e && e.message) || e)); }
    }
    if(out.patErr) bits.push('환자 기록은 열지 못했습니다 — ' + out.patErr);
    if(out.preErr) bits.push('상용방은 열지 못했습니다 — ' + out.preErr);
    if(out.sajErr) bits.push('사주 명단은 열지 못했습니다 — ' + out.sajErr);
    if(!bits.length) bits.push('시트에 올린 기록이 아직 없습니다');
    syMsg('불러왔습니다 — ' + bits.join(' / '), !!out.patErr);
    sySetVal('sync-pw', '');
    renderPanels(); renderPatList(); renderResults();
    toast('☁️ ' + bits.join(' · '));
  }).catch(function(e){
    syMsg('불러오지 못했습니다 — ' + ((e && e.message) || e), true);
  });
}

/* ── 이벤트 ── */
document.addEventListener('click', function(ev){
  var t = ev.target.closest ? ev.target.closest('[data-sync]') : null;
  if(t){
    var act = t.getAttribute('data-sync');
    if(act === 'open'){ syOpen(true); return; }
    if(act === 'close'){ syOpen(false); return; }
    if(act === 'save'){ sySaveCfgUI(true); return; }
    if(act === 'push'){ syPushUI(); return; }
    if(act === 'pull'){ syPullUI(); return; }
    if(act === 'forget'){
      if(!confirm('이 기기에서 ☁️ 동기화 연결을 끊습니다. 이 기기에 저장된 환자 기록·상용방은 그대로 남고, 시트의 기록도 그대로입니다. 계속할까요?')) return;
      SY.cfg.url = ''; sySaveCfg(); syForget();
      sySetVal('sync-url', ''); syMsg('연결을 끊었습니다 — 이 기기에 저장된 기록은 그대로입니다', false); syPaint();
      return;
    }
    return;
  }
  var ch = ev.target.closest ? ev.target.closest('[data-sync-mode]') : null;
  if(ch){
    SY.mode = (ch.getAttribute('data-sync-mode') === 'replace') ? 'replace' : 'merge';
    sySaveCfg(); syPaint();
    return;
  }
});
document.addEventListener('keydown', function(ev){
  if(ev.key === 'Escape' && SY.open) syOpen(false);
});

/* 시작 — 이 브라우저에 저장된 설정·열쇠를 읽어 둡니다 */
try{ syLoad(); }catch(e){}

/* ── 11차 모듈 ───────────────────────────────────────────────────────── */
/* ═══════════════════════════════════════════════════════════════════════
   11차 — ① 명리·역학 코어 (2026-12-01)

   [대원칙] 원장님 복진이 1순위 중심축이고, 이 파일의 명리·기문·육효·
   객관 지표는 복진을 흔들지 않는 보조 레이어입니다.
   [재연성] 누가 돌려도 같은 순서로 같은 답이 나오도록 아래 고정 산식을 씁니다.
     ① 1순위 계절 조후 — 궁통보감 120격 조문(window.GT)
     ② 2순위 합·탐생망극 충 해소(야청 선생님 룰) → 통관·억부 용신
     ③ 3순위 월령 격국과 기신(경계 오행) 분리
     ④ 대운·세운(조후 기준 / 통관 기준 길흉 분리) + 과거 연도 역산 검증
   [저작권] 개인용(원장님 전용)에서는 강의·를 그대로 참조하고,
   배포·판매용에서는 고전 원문(강평상한론·황제내경·동의보감·사상처방)과
   객관 지표만 표기합니다 — trkPub() 로 갈립니다.
   ═══════════════════════════════════════════════════════════════════════ */

/* ── 0. 상태 ─────────────────────────────────────────────────────────── */
function x11Fresh(){ return null; }
/* ── 사주명리 단독 탭(☯)이 다른 사람의 사주를 같은 산식으로 계산할 때 끼우는 문맥 ──
   X11_CTX 가 있으면 x11()·생년월일·성별·과거 메모가 그 사람 것으로 바뀝니다.
   환자 진료 화면에서는 X11_CTX 가 null 이라 지금까지와 똑같이 S.x11 / S.pt 를 봅니다.
   → dx11a.js 산식(만세력·조후·용신·대운·세운)을 한 줄도 고치지 않고 그대로 재사용합니다. */
var X11_CTX = null;
function x11CtxRun(ctx, fn){ return null; }
function x11BirthOf(){ return null; }
function x11SexOf(){ return null; }
function x11(){ return null; }

/* 투트랙 — 개인용 / 배포·판매용 */
var TRK = {mode:'personal'};
var TRK_KEY = 'gaonjari_dx_track_v1';
function trkLoad(){ try{ var o=JSON.parse(localStorage.getItem(TRK_KEY)||'null'); if(o && o.mode==='pub') TRK.mode='pub'; }catch(e){} }
function trkSave(){ try{ localStorage.setItem(TRK_KEY, JSON.stringify({mode:TRK.mode})); }catch(e){} }
function trkPub(){ return TRK.mode==='pub'; }

/* ── 1. 생년월일·시각 ────────────────────────────────────────────────── */
function x11Pad(n){ return null; }
function x11HourNum(){ return null; }
/* 생시 — 시와 분을 함께 (분을 비우면 00분) */
function x11HourMinute(){ return null; }
/* 음력 → 양력 (한국천문연구원 기준 표 · korean-lunar-calendar) */
function x11LunarToSolar(y,mo,d,leap){ return null; }
function x11EffBirth(){ return null; }
function x11BirthNote(){ return null; }

/* ── 2. 사주 네 기둥 (연·월·일·시) ───────────────────────────────────── */
/* 사주 8글자 직접 입력 — 만세력 계산을 건너뛰고 적어 준 간지를 그대로 씁니다.
   예: '계축 임술 무자 기미' · '계축임술무자기미' · 환자 기록의 사주 칸이 여기로 옵니다. */
var X11_JI_HOUR = {자:0, 축:1, 인:3, 묘:5, 진:7, 사:9, 오:11, 미:13, 신:15, 유:17, 술:19, 해:21};
function x11SajuRaw(){ return null; }
function x11SajuManual(){ return null; }
function x11SajuFull(){ return null; }
/* 시주 간지는 연·월·일 간지 조합표(60갑자)로 다시 계산합니다 */
function x11PillarH(hGan, hJi){ return null; }

/* ── 3. 지장간 · 십성 ────────────────────────────────────────────────── */
var X11_JANG = __dxInert;
var X11_SAENG = {목:'화', 화:'토', 토:'금', 금:'수', 수:'목'};
var X11_GEUK  = {목:'토', 화:'금', 토:'수', 금:'목', 수:'화'};
function x11Rel(myEl, myPolar, el, polar){ return null; }
function x11SipSung(ilgan, gan){ return null; }
var X11_SIP_HAN = {비견:'比肩', 겁재:'劫財', 식신:'食神', 상관:'傷官', 편재:'偏財', 정재:'正財',
  편관:'偏官', 정관:'正官', 편인:'偏印', 정인:'正印'};
var X11_SIP_TXT = __dxInert;

/* ── 4. 합·충·형·해·파 — 합을 먼저 보고 충을 봅니다 (야청 룰) ──────────── */
var X11_YUKHAP = {자:'축', 축:'자', 인:'해', 해:'인', 묘:'술', 술:'묘', 진:'유', 유:'진', 사:'신', 신:'사', 오:'미', 미:'오'};
var X11_CHUNG  = {자:'오', 오:'자', 축:'미', 미:'축', 인:'신', 신:'인', 묘:'유', 유:'묘', 진:'술', 술:'진', 사:'해', 해:'사'};
var X11_HAE    = {자:'미', 미:'자', 축:'오', 오:'축', 인:'사', 사:'인', 묘:'진', 진:'묘', 신:'해', 해:'신', 유:'술', 술:'유'};
var X11_PA     = {자:'유', 유:'자', 축:'진', 진:'축', 인:'해', 해:'인', 묘:'오', 오:'묘', 사:'신', 신:'사', 술:'미', 미:'술'};
var X11_SAMHAP = [['신','자','진','수'], ['해','묘','미','목'], ['인','오','술','화'], ['사','유','축','금']];
var X11_BANGHAP= [['인','묘','진','목'], ['사','오','미','화'], ['신','유','술','금'], ['해','자','축','수']];
var X11_HYUNG = [['인','사','신'], ['축','술','미'], ['자','묘']];
function x11HasJi(jis, j){ return jis.indexOf(j) >= 0; }
function x11Relations(jis){ return null; }

/* ── 5. 격국 · 신강신약 · 용신(3단) · 기신 ───────────────────────────── */
function x11Gyeok(sj){ return null; }
function x11Support(sj){ return null; }
function x11Johu(sj){ return null; }
function x11YongSin(sj, sup, joh){ return null; }

/* ── 6. 대운 · 세운 · 과거 역산 ─────────────────────────────────────── */
function x11Daewoon(sj){ return null; }
function x11Seun(year, sj){ return null; }
function x11DaeOfYear(dw, sj, year){ return null; }
function x11Judge(oh, ys){ return null; }
function x11PastCheck(sj, dw, ys){ return null; }

/* ── 7. 신살 — 보조 태그만 ──────────────────────────────────────────── */
var X11_CHEONUL = {갑:['축','미'], 무:['축','미'], 경:['축','미'], 을:['자','신'], 기:['자','신'],
  병:['해','유'], 정:['해','유'], 신:['인','오'], 임:['묘','사'], 계:['묘','사']};
var X11_MUNCHANG = {갑:'사', 을:'오', 병:'신', 정:'유', 무:'신', 기:'유', 경:'해', 신:'자', 임:'인', 계:'묘'};
var X11_YANGIN = {갑:'묘', 병:'오', 무:'오', 경:'유', 임:'자'};
var X11_GUNROK = {갑:'인', 을:'묘', 병:'사', 정:'오', 무:'사', 기:'오', 경:'신', 신:'유', 임:'해', 계:'자'};
function x11Sinsal(sj){ return null; }

/* ── 8. 공망 (일주 기준) ─────────────────────────────────────────────── */
var X11_GONGMANG = [['술','해'], ['신','유'], ['오','미'], ['진','사'], ['인','묘'], ['자','축']];
function x11Gongmang(idx60){ return null; }

/* ── 9. 주역·육효 ───────────────────────────────────────────────────── */
var X11_NAJIA = {
  '111':['갑자','갑인','갑진','임오','임신','임술'], '000':['을미','을사','을묘','계축','계해','계유'],
  '100':['경자','경인','경진','경오','경신','경술'], '011':['신축','신해','신유','신미','신사','신묘'],
  '010':['무인','무진','무오','무신','무술','무자'], '101':['기묘','기축','기해','기유','기미','기사'],
  '001':['병진','병오','병신','병술','병자','병인'], '110':['정사','정묘','정축','정해','정유','정미']
};
var X11_PALACE = [
  {g:'乾', kor:'건', oh:'금', bin:'111111'}, {g:'兌', kor:'태', oh:'금', bin:'110110'},
  {g:'離', kor:'리', oh:'화', bin:'101101'}, {g:'震', kor:'진', oh:'목', bin:'100100'},
  {g:'巽', kor:'손', oh:'목', bin:'011011'}, {g:'坎', kor:'감', oh:'수', bin:'010010'},
  {g:'艮', kor:'간', oh:'토', bin:'001001'}, {g:'坤', kor:'곤', oh:'토', bin:'000000'}
];
function x11PalaceOf(bin){ return null; }
function x11LiuQin(gongOh, ji){ return null; }
function x11GwaeCast(){ return null; }
function x11HexOf(bin){ return null; }

/* ── 10. 기문둔갑 (홍국 규식) ────────────────────────────────────────── */
var X11_JIE = [['동지',270],['소한',285],['대한',300],['입춘',315],['우수',330],['경칩',345],
  ['춘분',0],['청명',15],['곡우',30],['입하',45],['소만',60],['망종',75],
  ['하지',90],['소서',105],['대서',120],['입추',135],['처서',150],['백로',165],
  ['추분',180],['한로',195],['상강',210],['입동',225],['소설',240],['대설',255]];
/* 양둔(동지~망종) / 음둔(하지~대설) 국수 — 상원·중원·하원 */
var X11_GI_GUK = {
  '동지':[1,7,4], '소한':[2,8,5], '대한':[3,9,6], '입춘':[8,5,2], '우수':[9,6,3], '경칩':[1,7,4],
  '춘분':[3,9,6], '청명':[4,1,7], '곡우':[5,2,8], '입하':[4,1,7], '소만':[5,2,8], '망종':[6,3,9],
  '하지':[9,3,6], '소서':[8,2,5], '대서':[7,1,4], '입추':[2,5,8], '처서':[1,4,7], '백로':[9,3,6],
  '추분':[7,1,4], '한로':[6,9,3], '상강':[5,8,2], '입동':[6,9,3], '소설':[5,8,2], '대설':[4,7,1]
};
var X11_GI_YANG = {'동지':1,'소한':1,'대한':1,'입춘':1,'우수':1,'경칩':1,'춘분':1,'청명':1,'곡우':1,'입하':1,'소만':1,'망종':1};
var X11_GU = {1:'북',2:'남서',3:'동',4:'남동',5:'중앙',6:'북서',7:'서',8:'북동',9:'남'};
var X11_STAR9 = ['천봉','천예','천충','천보','천금','천심','천주','천임','천영'];  /* 蓬芮衝輔禽心柱任英 */
var X11_MEN8 = {1:'휴문',8:'생문',3:'상문',4:'두문',9:'경문(景)',2:'사문',7:'경문(驚)',6:'개문'};
var X11_SHEN8 = ['직부','등사','태음','육합','백호','현무','구지','구천'];
function x11GiPan(){ return null; }


/* ═══════════════════════════════════════════════════════════════════════
   11차 보강 — 진태양시(眞太陽時) 보정 (2026-12-01)
   원장님 지시: "생시는 오시 11:30~13:30 기준으로 해야 하지 않나 — 서머타임은
   연도를 기록하면 자동 계산될 테니, 경도를 고려하려면 태어난 곳도 넣을 수 있어야."

   ① 역사 표준자오선 — 우리나라는 1954-03-21 ~ 1961-08-09 만 127.5°E(동경 127도 30분),
      그 밖의 기간은 135.0°E 기준 시계를 썼습니다.
   ② 서머타임(일광절약시간) — 아래 기간 출생은 시계가 1시간 빨랐으므로 −60분.
   ③ 경도 보정 — (출생지 경도 − 당시 표준자오선) × 4분.
   ④ 보정한 진태양시로 시지(時支)를 정하고, 23:00 이후(표준시 23:30 이후)면
      일주를 다음 날로 잡습니다(조자시설). 야자시설 일주도 함께 보여 줍니다.

   표준시(시계) 기준 시진 경계는 한국 기본 127.5°E 에서
   자시 23:30~01:30 · 오시 11:30~13:30 이 됩니다.
   절입(월주)·대운수는 실제 시각(표준시)으로 견주고, 시주만 진태양시로 봅니다.
   ═══════════════════════════════════════════════════════════════════════ */

var X11_LON_DEFAULT = 127.5;
/* 주요 지역 — [이름, 경도(°E), IANA 타임존, 언어권]
   도시를 고르면 경도와 타임존이 함께 채워지고, 그 타임존의 표준시·서머타임으로
   진태양시와 절입(월주)을 계산합니다. 언어권(lang)은 🌐 언어를 바꿀 때
   그 나라 도시를 드롭다운 위쪽에 두고 기본 출생지로 삼는 데 씁니다. */
var X11_PLACES = __dxInert;
/* 언어권 대표 도시 — 🌐 언어를 바꾸면 아직 출생지를 고르지 않은 새 입력의
   기본 출생지가 그 나라 도시로 맞춰집니다. ko 는 예전 그대로
   '모름 · 한국 기본'(127.5°E)을 지켜 한국 출생자 계산을 한 줄도 바꾸지 않습니다. */
var X11_LANG_CITY = {ko: '', en: '뉴욕', ja: '도쿄', 'zh-CN': '베이징', 'zh-TW': '타이베이',
  vi: '하노이', es: '마드리드', fr: '파리'};
/* 타임존 직접 입력을 도와주는 목록 (브라우저 datalist) */
var X11_TZ_LIST = ['Asia/Seoul', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Taipei', 'Asia/Hong_Kong',
  'Asia/Ho_Chi_Minh', 'Asia/Bangkok', 'Asia/Singapore', 'Asia/Kolkata', 'Asia/Dubai',
  'Europe/London', 'Europe/Paris', 'Europe/Madrid', 'Europe/Berlin', 'Europe/Rome', 'Europe/Moscow',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
  'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo', 'America/Argentina/Buenos_Aires',
  'Australia/Sydney', 'Pacific/Auckland', 'UTC'];
/* 한국 서머타임 — 이 기간은 시계가 1시간 빨랐습니다 */
var X11_DST = [
  ['1948-06-01', '1948-09-12'], ['1949-04-03', '1949-09-10'], ['1950-04-01', '1950-09-09'],
  ['1951-05-06', '1951-09-08'], ['1955-05-05', '1955-09-08'], ['1956-05-20', '1956-09-29'],
  ['1957-05-05', '1957-09-21'], ['1958-05-04', '1958-09-20'], ['1959-05-03', '1959-09-19'],
  ['1960-05-01', '1960-09-17'], ['1987-05-10', '1987-10-11'], ['1988-05-08', '1988-10-09']
];

function x11PlaceLon(name){ return null; }
/* ── 세계 표준시 · 서머타임 ──────────────────────────────────────────
   브라우저에 들어 있는 IANA 타임존 자료(Intl)로 그 출생 시점의
   표준 오프셋과 서머타임을 계산합니다.
     · 표준 오프셋 = 그 해 열두 달 중 가장 낮은 오프셋(서머타임이 없는 값)
     · 서머타임 = 실제 오프셋 − 표준 오프셋 (보통 60분)
     · 표준 자오선 = 표준 오프셋(시간) × 15°
   한국은 아래 X11_DST 역사 표와 127.5°E 예외를 그대로 먼저 씁니다 —
   한국 출생자의 계산 결과가 예전과 한 글자도 달라지지 않게 하기 위해서입니다. */
var X11_TZ_DEFAULT = 'Asia/Seoul';
var _X11_TZ_CACHE = {};
/* 중국 서머타임(1986~1991) — 브라우저 자료가 빠뜨렸을 때를 위한 보강 */
var X11_CN_DST = [['1986-05-04', '1986-09-14'], ['1987-04-12', '1987-09-13'],
  ['1988-04-17', '1988-09-11'], ['1989-04-16', '1989-09-17'],
  ['1990-04-15', '1990-09-16'], ['1991-04-14', '1991-09-15']];
var X11_CN_TZ = ['Asia/Shanghai', 'Asia/Chongqing', 'Asia/Harbin', 'Asia/Urumqi', 'PRC'];
function x11TzKnown(tz){
  if(!tz) return false;
  try{ new Intl.DateTimeFormat('en-US', {timeZone: tz}); return true; }catch(e){ return false; }
}
/* 그 순간(UTC ms)의 UTC 오프셋 — 분, 동쪽이 + */
function x11TzOffsetMin(tz, utcMs){
  if(typeof Intl === 'undefined' || !Intl.DateTimeFormat) return null;
  try{
    var p = {}, parts = new Intl.DateTimeFormat('en-US', {timeZone: tz, year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'}).formatToParts(new Date(utcMs));
    for(var i = 0; i < parts.length; i++){ if(parts[i].type !== 'literal') p[parts[i].type] = parts[i].value; }
    var wall = Date.UTC(+p.year, +p.month - 1, +p.day, (+p.hour) % 24, +p.minute, +p.second);
    return Math.round((wall - Math.floor(utcMs / 1000) * 1000) / 60000);
  }catch(e){ return null; }
}
/* 벽시계 시각(y-mo-d hh:mi) → 그 지역의 실제 오프셋 (서머타임 포함) */
function x11TzWallOffset(tz, y, mo, d, hh, mi){
  var wall = Date.UTC(y, mo - 1, d, hh || 0, mi || 0);
  var off = x11TzOffsetMin(tz, wall);
  if(off === null) return null;
  var off2 = x11TzOffsetMin(tz, wall - off * 60000);
  if(off2 !== null && off2 !== off){
    var off3 = x11TzOffsetMin(tz, wall - off2 * 60000);
    off = (off3 === null) ? off2 : off3;
  }
  return off;
}
/* 그 해의 표준 오프셋 — 열두 달을 견주어 가장 낮은 값 */
function x11TzStdOffset(tz, y){ return null; }
/* 그 출생 시점의 타임존 정보 — 표준·서머타임·표준 자오선 */
function x11TzInfo(birth, hh, mi){ return null; }
/* 출생지 벽시계 → 절기 비교용 시각(한국 표준시 눈금)
   절기 표(mTerms)는 한국 표준시 눈금으로 들어 있으므로, 출생지가 해외면
   그 지역 오프셋만큼 옮겨 '같은 순간'으로 견줍니다. 한국은 그대로입니다. */
function x11TermTs(y, mo, d, hh, mi){
  hh = (hh === undefined || hh === null || hh < 0) ? 12 : hh;
  var wall = Date.UTC(y, mo - 1, d, hh, mi || 0);
  var ds = String(y) + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
  var ti = x11TzInfo(ds, hh, mi);
  if(ti.kst || !ti.ok) return wall;
  return wall - (ti.act - 540) * 60000;
}
/* 지금 화면의 언어권 — 진단툴처럼 언어 개념이 없는 곳은 한국어 */
function x11UiLang(){ return null; }
/* 언어권 기본 출생지 (ko 는 예전 기본값 그대로) */
function x11DefPlace(){ return null; }
function x11PlaceRow(name){ return null; }
/* 그 도시의 IANA 타임존 */
function x11PlaceTz(name){ return null; }
/* 출생지 드롭다운 — 지금 언어권 도시를 위에, 다음에 한국, 그다음 다른 나라 */
function x11PlaceOptions(sel){ return null; }
/* 출생지 경도 — 직접 입력(blon)이 있으면 그것, 없으면 고른 곳, 그것도 없으면 127.5° */
function x11LonVal(){ return null; }
/* 출생지 타임존 — 직접 적은 값이 IANA 이름이면 그것, 아니면 고른 도시의 타임존,
   그것도 없으면 Asia/Seoul */
function x11TzVal(){ return null; }
/* 타임존 안내 — 오프셋을 사람이 읽는 UTC±h 로 */
function x11TzUtcText(min){
  if(min === null || min === undefined) return '';
  var s = (min < 0) ? '−' : '+', a = Math.abs(min);
  return 'UTC' + s + Math.floor(a / 60) + (a % 60 ? ':' + pad2(a % 60) : '');
}
/* 음수 부호는 뺌셈표(−)로 — 서경 자오선이 마이너스로 보이게 */
function x11NumText(v){
  if(v === null || v === undefined) return '';
  return (v < 0) ? '−' + Math.abs(v) : String(v);
}
function x11MeridianOf(dateStr){
  return (dateStr >= '1954-03-21' && dateStr <= '1961-08-09') ? 127.5 : 135.0;
}
function x11DstOf(dateStr, hh, mi){ return null; }
function x11DateShift(y, mo, d, delta){
  if(!delta) return [y, mo, d];
  var t = new Date(Date.UTC(y, mo - 1, d));
  t.setUTCDate(t.getUTCDate() + delta);
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}
/* 균시차(equation of time) — 지구 궤도 이심률과 자전축 기울기 때문에 생기는
   태양시와 평균태양시의 차이입니다. 연중 −14분~+16분 사이에서 움직입니다.
   B = 360°×(N−81)/364, EoT = 9.87·sin2B − 7.53·cosB − 1.5·sinB (분) */
function x11EotMin(dateStr){
  var s = String(dateStr || '');
  var y = +s.slice(0, 4), mo = +s.slice(5, 7), d = +s.slice(8, 10);
  if(!y || !mo || !d) return 0;
  var N = Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
  var B = 2 * Math.PI * (N - 81) / 364;
  return Math.round((9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) * 10) / 10;
}
/* 진태양시 보정 — 표준시 hh:mi 와 출생지 경도·타임존으로 계산합니다.
   출생지의 표준 자오선과 서머타임은 그 도시의 IANA 타임존에서 자동으로 구합니다. */
function x11SolarFix(birth, hh, mi, lon){ return null; }
/* 분 단위를 HH:MM 으로 */
function x11MinText(m){
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return x11Pad(Math.floor(m / 60)) + ':' + x11Pad(m % 60);
}
/* 그 시지가 표준시(시계)로는 몇 시부터 몇 시까지인지 */
function x11JinText(ji, offsetMin){
  var s = ((ji * 120 - 60) - (offsetMin || 0)) % 1440;
  if(s < 0) s += 1440;
  return JI[ji] + '시 ' + x11MinText(s) + '~' + x11MinText(s + 120);
}
/* 보정 내역 한 줄 — 화면·인쇄에 그대로 씁니다 */
function x11SolarTextFix(fix){
  if(!fix) return '';
  var bits = [];
  bits.push('생시 ' + x11MinText(fix.clockMin) + ' → 진태양시 ' + x11MinText(fix.trueMin) +
    (fix.dayShift ? ' (' + (fix.dayShift < 0 ? '전날' : '다음날') + ')' : ''));
  bits.push('경도 ' + fix.lon + '° − 표준자오선 ' + x11NumText(fix.meridian) + '° = ' + (fix.lonMin > 0 ? '+' : '') + fix.lonMin + '분');
  if(fix.dstMin) bits.push('서머타임 −' + fix.tzDst + '분' +
    (fix.dst ? ' (' + fix.dst[0] + '~' + fix.dst[1] + ')' : ' (' + fix.tz + ')'));
  if(fix.eotMin) bits.push('균시차 ' + (fix.eotMin > 0 ? '+' : '') + fix.eotMin + '분');
  bits.push(x11JinText(fix.ji, fix.offsetMin));
  if(fix.foreign) bits.push('타임존 ' + fix.tz + ' (' + x11TzUtcText(fix.tzStd) + ')');
  return bits.join(' · ');
}
function x11SolarText(birth, hh, mi){
  return x11SolarTextFix(x11SolarFix(birth, hh, mi, x11LonVal()));
}
/* 사주 카드 안에서는 짧게 — 시주 + 진태양시 + 시진 경계 */
function x11SolarShortFix(fix){
  if(!fix) return '';
  return '진태양시 ' + x11MinText(fix.trueMin) + (fix.dayShift ? ' (' + (fix.dayShift < 0 ? '전날' : '다음날') + ')' : '') +
    ' · ' + x11JinText(fix.ji, fix.offsetMin) + (fix.dstMin ? ' · 서머타임 −' + fix.tzDst + '분' : '') +
    (fix.foreign ? ' · ' + fix.tz : '');
}
/* 사주 카드의 진태양시 줄 — 이미 계산해 둔 sj.solar 를 그대로 씁니다.
   (카드 밖에서 다시 계산하면 그 사람의 출생지·타임존을 놓쳤습니다) */
function x11SolarShort(birth, hh, mi){ return null; }

/* ═══════════════════════════════════════════════════════════════════════
   11차 — ② 객관 지표 · 안전망 · 3대 탕약·침법 · 탕전실 · 8축 라이프
   ═══════════════════════════════════════════════════════════════════════ */

/* ── 11. 객관 지표 ───────────────────────────────────────────────────── */
var X11_M = [
  {g:'신체·활력', items:[['temp','체온','℃'], ['sbp','수축기','mmHg'], ['dbp','이완기','mmHg'], ['hr','맥박','/분']]},
  {g:'혈당', items:[['gluF','공복혈당','mg/dL'], ['gluP','식후2시간','mg/dL'], ['hba1c','HbA1c','%']]},
  {g:'간·신장·요산·혈액', items:[['ast','AST','IU/L'], ['alt','ALT','IU/L'], ['ggt','GGT','IU/L'], ['bun','BUN','mg/dL'], ['cr','Cr','mg/dL'], ['egfr','eGFR','mL/min'], ['ua','요산','mg/dL'], ['hb','Hb','g/dL']]},
  {g:'지질·갑상선·염증', items:[['tc','총콜레스테롤','mg/dL'], ['tg','중성지방','mg/dL'], ['hdl','HDL','mg/dL'], ['ldl','LDL','mg/dL'], ['tsh','TSH','mIU/L'], ['ft4','free T4','ng/dL'], ['crp','CRP','mg/dL'], ['esr','ESR','mm/hr']]},
  {g:'인바디', items:[['sm','골격근량','kg'], ['bf','체지방률','%'], ['ecw','ECW/TBW',''], ['vfl','내장지방','레벨'], ['bmr','기초대사량','kcal']]}
];
var X11_G = [['mbti','MBTI','예: ISFJ'], ['eeg','뇌파 기록','예: 좌전두 알파 저하'], ['iris','홍채 소견','예: 6시 방향 짙은 반점'],
  ['xray','X-ray 소견',''], ['ct','CT 소견',''], ['mri','MRI 소견',''], ['stoolN','대변 횟수','예: 1일 2회'], ['bristol','브리스톨','1~7'],
  ['noct','야간뇨','회/밤'], ['romC','경추 ROM','굴곡+신전 각도'], ['romS','견관절 ROM','굴곡 각도'], ['romL','요추 ROM','굴곡 각도'],
  ['lnmp','최종 생리일','YYYY-MM-DD'], ['cycle','주기','일']];
function x11v(path){ return null; }
function x11set(path, val){ return null; }
function x11Met(key){ return null; }
function x11MetRaw(key){ return null; }

/* 지표 이상 플래그 — 검사 참고 범위 */
function x11Flags(){ return null; }

/* ── 12. 안전망 — 약재·양약·병명·임신·도핑 ──────────────────────────── */
var X11_HERB = {
  마황:{tags:['고혈압','심장','불면','도핑'], note:'혈압 상승·심계항진·불면. 고혈압·협심증·부정맥·전립선비대·불면에는 신중히. 에페드린류는 경기 도핑 금지 성분입니다.'},
  부자:{tags:['임신','심장','도핑'], note:'아코니틴 심독. 임신 금기, 심질환·허약자는 감량, 반드시 오래 끓입니다(구감). 히게나민 성분은 도핑 규정 확인 대상입니다.'},
  오두:{tags:['임신','심장','도핑'], note:'아코니틴 — 임신 금기·심독. 법제와 선전이 필수입니다.'},
  천오:{tags:['임신','심장'], note:'임신 금기·심독 — 법제 후 소량.'},
  대황:{tags:['임신','신장','수유'], note:'임신부·신기능 저하·수유부 주의(유아 설사). 장기 연용은 변비 반동.'},
  망초:{tags:['임신','신장'], note:'임신 금기·신기능 저하 주의. 탈수에 유의.'},
  세신:{tags:['도핑','간'], note:'마황 대체로 쓰지만 도핑 규정 확인 대상입니다. 과량은 간·신경 독성 보고.'},
  감초:{tags:['고혈압','부종','심장'], note:'가성 알도스테론증 — 부종·혈압 상승·칼륨 저하. 고혈압·심부전·부종에는 감량.'},
  반하:{tags:['임신'], note:'생반하는 임신 금기, 법제(강반하)는 주의해 사용합니다.'},
  홍화:{tags:['임신','출혈'], note:'활혈 — 임신 금기, 항응고제와 병용 시 출혈.'},
  도인:{tags:['임신','출혈'], note:'활혈 — 임신 금기, 출혈 경향에 주의.'},
  우슬:{tags:['임신'], note:'임신 금기(하행 작용).'},
  삼릉:{tags:['임신','출혈'], note:'파혈 — 임신 금기.'},
  아출:{tags:['임신','출혈'], note:'파혈 — 임신 금기.'},
  수질:{tags:['임신','출혈'], note:'파혈 — 임신 금기, 출혈 경향 주의.'},
  하고초:{tags:['임신'], note:'임신 중 대량 복용 주의.'},
  하수오:{tags:['간'], note:'부적절한 제조(주증) 하수오의 간손상 보고가 있습니다 — 간수치를 봅니다.'},
  방기:{tags:['신장'], note:'신기능 저하에서 장기 고용량 주의.'},
  목통:{tags:['신장'], note:'관목통(마두령산) 신독성 보고 — 신기능 저하에 주의.'},
  은행:{tags:['출혈'], note:'항응고·항혈소판제와 병용 시 출혈 — 수술 전 중지.'},
  단삼:{tags:['출혈'], note:'항응고제와 병용 시 출혈 — 수술 전 중지.'},
  당귀:{tags:['출혈'], note:'활혈 — 항응고제와 병용 시 멍·출혈을 살핍니다.'},
  인삼:{tags:['출혈','당뇨'], note:'항응고제와 병용 시 출혈 보고, 당뇨약과 병용 시 혈당 변동.'},
  계지:{tags:['출혈','임신'], note:'과량에서 출혈 경향, 임신 중 대량 주의.'},
  황기:{tags:['당뇨'], note:'혈당을 낮추는 방향 — 당뇨약과 병용 시 저혈당을 살핍니다.'},
  맥문동:{tags:['당뇨'], note:'양음 — 당뇨약과 병용 시 저혈당을 살핍니다.'},
  목향:{tags:['임신'], note:'임신 중 과량 주의.'},
  향부자:{tags:['임신'], note:'임신 중 과량 주의.'}
};
var X11_DRUG = [
  {re:/와파린|쿠마딘|항응고|아스피린|플라빅스|클로피도그렐|엘리퀴스|자렐토|프라닥사/i, tag:'출혈',
   herbs:['당귀','단삼','인삼','은행','홍화','도인','계지','천궁','모란피'], note:'항응고·항혈소판제와 활혈 약재 — 멍·잇몸 출혈·코피를 살피고 필요하면 감량합니다.'},
  {re:/혈압|암로디핀|노바스크|로사르탄|코자|에날라프릴|베아제|아테놀롤|하이드로클로로|디오반|미카르디스/i, tag:'고혈압',
   herbs:['마황','감초'], note:'혈압약과 마황(상승)·감초(가성 알도스테론) — 혈압을 재며 쓰십시오.'},
  {re:/당뇨|메트포르민|글리메피리드|아마릴|인슐린|자누비아|포시가|다파글리플로진/i, tag:'당뇨',
   herbs:['인삼','황기','맥문동','지황','하수오'], note:'당뇨약과 보기·양음 약재 — 식은땀·떨림(저혈당)을 살피십시오.'},
  {re:/갑상선|씬지로이드|메티마졸|레보티록신|안티로이드/i, tag:'갑상선',
   herbs:['마황','감초'], note:'갑상선약과 마황 — 두근거림·불면·체중 변화를 살피십시오.'},
  {re:/스테로이드|프레드니솔론|덱사메타손|소론도/i, tag:'스테로이드',
   herbs:['감초','인삼'], note:'스테로이드와 감초 — 부종·혈압 상승·칼륨 저하를 살피십시오.'},
  {re:/이뇨|푸로세미드|라식스|스피로놀락톤|알닥톤/i, tag:'이뇨',
   herbs:['감초','대황','망초'], note:'이뇨제와 감초 — 칼륨 저하·부종 반동, 탈수에 유의합니다.'},
  {re:/디곡신|리튬|와파린/, tag:'치료역', herbs:['감초','대황','망초'], note:'치료역이 좁은 약 — 설사·탈수로 혈중농도가 흔들립니다.'}
];
var X11_COND = [
  {re:/간경화|간염|지방간|간수치/, herbs:['하수오','대황','황련','황백','고삼'], note:'간질환 — 간수치를 보며 대사 부담이 큰 약재를 줄입니다.', tag:'간'},
  {re:/신부전|투석|신장|사구체|단백뇨/, herbs:['대황','망초','방기','목통','감초'], note:'신질환 — 신배설 약재를 줄이고 수분·전해질을 봅니다.', tag:'신장'},
  {re:/심부전|협심증|부정맥|심근경색|스텐트/, herbs:['마황','감초','부자'], note:'심질환 — 마황(자극)·감초(부종)를 피하고 부자는 감량합니다.', tag:'심장'},
  {re:/위궤양|위출혈|장출혈|헬리코박터/, herbs:['대황','망초','계지','홍화'], note:'소화관 출혈 위험 — 자극·활혈 약재를 줄입니다.', tag:'출혈'},
  {re:/천식|COPD|폐기종/, herbs:['마황'], note:'천식·COPD — 마황은 기관지 확장에 쓰지만 심계항진을 살핍니다.', tag:'호흡기'},
  {re:/녹내장/, herbs:['마황','부자','오두'], note:'녹내장 — 항콜린·교감 자극 약재를 피합니다.', tag:'안과'},
  {re:/전립선|배뇨장애|잔뇨/, herbs:['마황'], note:'전립선비대 — 마황이 배뇨를 막을 수 있습니다.', tag:'비뇨기'},
  {re:/암|항암|방사선|수술/, herbs:['부자','오두','천오','마황'], note:'항암·수술력 — 자극성 약재를 줄이고 수술 전 활혈 약재를 중지합니다.', tag:'수술·항암'}
];
var X11_PREG_BAN = ['부자','오두','천오','대황','망초','홍화','도인','우슬','삼릉','아출','수질','맹충','반하','세신','목향','향부자','계지','하고초'];

function x11RxHerbs(){
  var c = habLastCalc();
  var h = {};
  if(c && c.herbs){ c.herbs = c.herbs; h = c.herbs; }
  return h;
}
function x11Safety(){ return null; }
/* 오미(五味) 요약 — 흔한 약재만 */
var X11_OMI = {감초:'감',대추:'감',황기:'감',인삼:'감',당귀:'감·신',천궁:'신',작약:'산·고',계지:'신·감',생강:'신',
  마황:'신·고',행인:'고',석고:'감·신',지모:'고',황금:'고',황련:'고',황백:'고',시호:'고',반하:'신',진피:'신·고',
  복령:'담',백출:'고·감',창출:'신·고',택사:'감',저령:'감',방기:'고',목단피:'신·고',도인:'고·감',홍화:'신',
  숙지황:'감',지황:'감·고',맥문동:'감·고',오미자:'산',산수유:'산·삽',복분자:'감·산',구기자:'감',두충:'감',
  우슬:'산·고',택란:'신',향부자:'신·고·감',목향:'신·고',사인:'신',곽향:'신',후박:'고',지실:'고·산',
  대황:'고',망초:'감·고',부자:'신·감',건강:'신',오수유:'신·고',세신:'신',형개:'신',방풍:'신·감'};
function x11Omi(){ return null; }

/* ── 12b. 중증 신경·정신과 척도 · 문진 (2026-12-01) ────────────────────
   치매(MMSE-K·CDR) · 중풍(NIHSS·mRS·후유증) · 파킨슨(H&Y·운동/비운동) ·
   정신과 문진(GAD-7·PHQ-9·ISI) — 문항을 누르면 총점과 중증도가 바로 나옵니다.
   치료 전(초점)과 지금 값을 함께 넣으면 전/후 비교표에 그대로 붙습니다. */
var X11_GAD7 = ['긴장되거나 초조함', '멈출 수 없이 걱정', '걱정을 너무 많이 함', '마음 편히 쉬기 어려움', '너무 안절부절못함', '쉽게 짜증·화남', '무서운 일이 생길 것 같아 두려움'];
var X11_PHQ9 = ['기분이 가라앉고 우울함', '흥미·즐거움 거의 없음', '잠들기 어렵거나 자꾸 깸/너무 많이 잠', '피곤하고 기력 없음', '식욕 부진 또는 과식', '내가 나쁜 사람 같음·실패자라는 느낌', '집중하기 어려움(신문·TV)', '말·행동이 느려짐 또는 안절부절', '죽는 게 낫겠다·자해 생각'];
var X11_ISI = ['잠들기까지 걸리는 시간', '자다가 깨는 것', '너무 일찍 깨는 것', '현재 수면 양상에 대한 만족', '수면 문제가 일상생활에 방해', '수면 문제가 남에게 보이는 정도', '현재 수면 문제에 대한 걱정'];
var X11_CDR_L = [['0','0 정상'], ['0.5','0.5 경계(의심)'], ['1','1 경도'], ['2','2 중등도'], ['3','3 중증']];
var X11_NIHSS_L = [['','미입력'], ['0','0 정상']];
var X11_HY_L = [['1','1 한쪽 증상만'], ['2','2 양측·자세 반사 소실'], ['3','3 자세 균형 잡히나 보행 장애'], ['4','4 걸어도 도움 필요'], ['5','5 휠체어·와상']];
var X11_MRS_L = [['0','0 증상 없음'], ['1','1 증상 있으나 장애 없음'], ['2','2 경미한 장애'], ['3','3 중등도 장애·걷기 도움'], ['4','4 중증 장애·부축 필요'], ['5','5 완전 의존']];
var X11_SEQ = ['편마비', '구음장애', '연하곤란', '안면마비', '실어증', '시야장애', '감각저하', '보행장애', '실금'];
var X11_PD_SIGN = ['안정시 진전', '경직(강직)', '서동(느림)', '자세 불안정'];
var X11_PD_NON = ['수면행동장애(RBD)', '변비', '후각 저하', '우울', '기립성 저혈압', '인지 저하'];

function x11NPKey(){ return null; }
function x11NP(){ return null; }
function x11NPScore(o){
  o = o || x11NP();
  function sum(g, n){ var s = 0, c = 0; for(var i=0;i<n;i++){ var v = parseInt(o[g] && o[g][i], 10); if(isFinite(v)){ s += v; c++; } } return {s:s, c:c}; }
  var gad = sum('gad', 7), phq = sum('phq', 9), isi = sum('isi', 7);
  var phq9 = parseInt(o.phq && o.phq[8], 10);
  var r = {gad:null, phq:null, isi:null, mmse:null, nihss:null, cdr:null, mrs:null, hy:null, risk:false};
  if(gad.c === 7) r.gad = {s:gad.s, t: gad.s<=4 ? '최소(정상)' : gad.s<=9 ? '경증' : gad.s<=14 ? '중등도' : '중증'};
  if(phq.c === 9) r.phq = {s:phq.s, t: phq.s<=4 ? '없음/최소' : phq.s<=9 ? '경증' : phq.s<=14 ? '중등도' : phq.s<=19 ? '중등도~중증' : '중증'};
  if(isi.c === 7) r.isi = {s:isi.s, t: isi.s<=7 ? '임상 불면 없음' : isi.s<=14 ? '준임상 불면' : isi.s<=21 ? '중등도 임상 불면' : '중증 임상 불면'};
  if(phq9 > 0) r.risk = true;
  var mm = parseInt(o.mmse, 10);
  if(isFinite(mm)) r.mmse = {s:mm, t: mm>=24 ? '정상 범위' : mm>=18 ? '경도인지장애 의심' : '치매 의심'};
  var nh = parseInt(o.nihss, 10);
  if(isFinite(nh)) r.nihss = {s:nh, t: nh===0 ? '정상' : nh<=4 ? '경증' : nh<=15 ? '중등도' : nh<=20 ? '중등도~중증' : '중증'};
  ['cdr','mrs','hy'].forEach(function(k){ var v = o[k]; if(v !== undefined && v !== '') r[k] = {s:v, t:''}; });
  return r;
}
function x11NPSumHTML(){
  var r = x11NPScore(), rows = [];
  function line(n, o){ if(!o) return; rows.push('<span class="x11-flag' + (/중증|의심|자해/.test(o.t) ? ' hi' : '') + '">' + n + ' ' + esc(String(o.s)) + (o.t ? ' · ' + esc(o.t) : '') + '</span>'); }
  line('GAD-7', r.gad); line('PHQ-9', r.phq); line('ISI', r.isi);
  line('MMSE-K', r.mmse); line('NIHSS', r.nihss);
  if(r.cdr) rows.push('<span class="x11-flag">CDR ' + esc(String(r.cdr.s)) + '</span>');
  if(r.mrs) rows.push('<span class="x11-flag">mRS ' + esc(String(r.mrs.s)) + '</span>');
  if(r.hy) rows.push('<span class="x11-flag">H&Y ' + esc(String(r.hy.s)) + '</span>');
  var h = rows.length ? rows.join(' ') : '<span class="k">문항을 누르면 총점과 중증도가 자동으로 나옵니다.</span>';
  if(r.risk) h += '<div class="x11-warn hi" style="margin-top:6px"><b>PHQ-9 9번 응답 있음</b> — 자해·자살 사고 문항입니다. 안전 확인과 정신건강의학과 협진을 함께 보십시오.</div>';
  return h;
}
function x11NPRadio(path, items, cur){
  return '<div class="chips sm">' + items.map(function(it){
    return '<button type="button" class="chip" data-x11set="' + path + '" data-x11v="' + esc(it[0]) + '" aria-pressed="' + (String(cur) === String(it[0])) + '">' + esc(it[1]) + '</button>';
  }).join('') + '</div>';
}
function x11NPQ4(path, i, cur){
  var opts = [['0','0 없음'], ['1','1 며칠'], ['2','2 절반 이상'], ['3','3 거의 매일']];
  return '<div class="chips sm">' + opts.map(function(o){
    return '<button type="button" class="chip" data-x11set="' + path + '.' + i + '" data-x11v="' + o[0] + '" aria-pressed="' + (String(cur) === o[0]) + '">' + esc(o[1]) + '</button>';
  }).join('') + '</div>';
}
function x11NPBody(){ return null; }
function x11NPRefresh(){
  var b = document.getElementById('x11-np-body');
  if(b) b.innerHTML = x11NPBody();
  var s = document.getElementById('x11-np-sum');
  if(s) s.innerHTML = x11NPSumHTML();
  var d = document.getElementById('x11-delta');
  if(d) d.innerHTML = x11DeltaHTML();
}
function x11NPRows(){ return null; }
function x11NPText(){
  var r = x11NPScore(), o = x11NP(), out = [];
  if(r.mmse) out.push('MMSE-K ' + r.mmse.s + '(' + r.mmse.t + ')');
  if(r.cdr) out.push('CDR ' + r.cdr.s);
  if(r.nihss) out.push('NIHSS ' + r.nihss.s + '(' + r.nihss.t + ')');
  if(r.mrs) out.push('mRS ' + r.mrs.s);
  if(r.hy) out.push('H&Y ' + r.hy.s);
  if(o.seq && o.seq.length) out.push('중풍 후유증: ' + o.seq.join('·'));
  if(o.pd && o.pd.length) out.push('파킨슨 운동증상: ' + o.pd.join('·'));
  if(o.non && o.non.length) out.push('비운동증상: ' + o.non.join('·'));
  if(r.gad) out.push('GAD-7 ' + r.gad.s + '(' + r.gad.t + ')');
  if(r.phq) out.push('PHQ-9 ' + r.phq.s + '(' + r.phq.t + ')' + (r.risk ? ' [자해문항 응답]' : ''));
  if(r.isi) out.push('ISI ' + r.isi.s + '(' + r.isi.t + ')');
  return out.join(' · ');
}

/* ── 12c. 요통·관절·근골격 평가 (2026-12-01) ────────────────────────────
   통증 NRS(부위별) · ODI(요통) · NDI(경부) · WOMAC(무릎) + 부위별 이학적 검사
   + 적색신호(Red Flag) 안전망. 치료 전/후 비교와 SCIE 내보내기에 함께 실립니다. */
var X11_MS_NRS = [['lowBack','요추'], ['neck','경추'], ['shoulder','견관절'], ['knee','슬관절'], ['ankle','발목']];
var X11_MS_RED = ['마미증후군 의심(대소변 장애·회음부 감각저하)', '진행하는 근력 마비', '고열을 동반한 요통', '외상 후 골절 의심'];
var X11_MS_SIGN = {
  lowBack:[['slr','SLR 양성(하지직거상)'], ['slr30','SLR 30도 이내 양성'], ['weakL4','L4 근력 저하(무릎 신전)'], ['weakL5','L5 근력 저하(엄지배굴)'], ['weakS1','S1 근력 저하(발목 저굴)'], ['radioL4','L4 방사통·감각저하'], ['radioL5','L5 방사통·감각저하'], ['radioS1','S1 방사통·감각저하'], ['bowel','대소변 장애']],
  neck:[['spurling','Spurling 양성'], ['radioArm','상지 방사통'], ['numbHand','수부 저림·감각저하'], ['weakArm','상지 근력 저하']],
  shoulder:[['neer','Neer 충돌 징후'], ['hawkins','Hawkins 충돌 징후'], ['abdROM','외전 제한'], ['erROM','외회전 제한'], ['irROM','내회전 제한']],
  knee:[['effusion','부종·삼출'], ['mcmurray','맥머레이 양성'], ['stair','계단 오르내리기 통증'], ['gait','보행 시 통증·절뚝임']]
};
var X11_MS_L = {odi:[['','미입력'],['0','0~20% 최소'],['1','21~40% 중등도'],['2','41~60% 중증'],['3','61~80% 심한 장애'],['4','81~100% 침상']],
  ndi:[['','미입력'],['0','0~8% 장애 없음'],['1','10~28% 경증'],['2','30~48% 중등도'],['3','50~68% 중증'],['4','72% 이상 완전']],
  womac:[['','미입력'],['0','0~24% 경증'],['1','25~49% 중등도'],['2','50~74% 중증'],['3','75% 이상 매우 중증']]};
function x11MSKey(){ return null; }
function x11MS(){ return null; }
function x11MSRed(o){ return null; }
function x11MSSumHTML(){ return null; }
function x11MSBody(){ return null; }
function x11MSRefresh(){
  var b = document.getElementById('x11-ms-body');
  if(b) b.innerHTML = x11MSBody();
  var s = document.getElementById('x11-ms-sum');
  if(s) s.innerHTML = x11MSSumHTML();
  var d = document.getElementById('x11-delta');
  if(d) d.innerHTML = x11DeltaHTML();
}
function x11MSRows(){ return null; }
function x11MSText(){ return null; }

/* ── 13. 3대 탕약 — 상한 · 동의보감 · 사상 ──────────────────────────── */
var X11_SASANG = {
  태양인:{key:'태양', feat:'머리와 목이 크고 허리가 가는 편 · 오르는 기운이 세다',
    sym:'상초가 실하고 하초가 허해 얼굴 붉힘·두통·변비·소변 불리', rx:['오가피장척탕'],
    note:'태양인은 드물어 처방이 적습니다 — 원문·원장님 경험을 함께 보십시오.'},
  소양인:{key:'소양', feat:'가슴이 넓고 엉덩이가 작은 편 · 위가 강하고 아래가 약하다',
    sym:'비대·변비·구갈·상열, 열이 위로 몰림', rx:['형방지황탕','양격산화탕','독삼탕','형방사백산','형방패독산'],
    note:''},
  태음인:{key:'태음', feat:'살집이 있고 뼈대가 굵은 편 · 간이 크고 폐가 작다',
    sym:'습담·변비·부종·기침·땀이 많음', rx:['태음조위탕','청폐사간탕','열다한소탕'],
    note:''},
  소음인:{key:'소음', feat:'엉덩이가 크고 가슴이 좁은 편 · 비위가 약하다',
    sym:'소화력 저하·복냉·설사·손발 참·기력 저하', rx:['인삼양위탕','곽향정기산','보중익기탕','인삼양영탕'],
    note:''}
};
function x11RxOf(n){ return null; }
function x11OkdOf(n){ return null; }
function x11SasangHTML(){ return null; }
function x11RxTracksHTML(){ return null; }

/* ── 14. 3대 침법 + 수기법 ───────────────────────────────────────────── */
var X11_O5 = {
  폐:{정:'소상',형:'어제',수:'태연',경:'경거',합:'척택',el:'금',yin:true},
  대장:{정:'상양',형:'이간',수:'삼간',경:'양계',합:'곡지',el:'금',yin:false},
  위:{정:'여태',형:'내정',수:'함곡',경:'해계',합:'족삼리',el:'토',yin:false},
  비:{정:'은백',형:'대도',수:'태백',경:'상구',합:'음릉천',el:'토',yin:true},
  심:{정:'소충',형:'소부',수:'신문',경:'영도',합:'소해',el:'화',yin:true},
  소장:{정:'소택',형:'전곡',수:'후계',경:'양곡',합:'소해',el:'화',yin:false},
  방광:{정:'지음',형:'족통곡',수:'속골',경:'곤륜',합:'위중',el:'수',yin:false},
  신:{정:'용천',형:'연곡',수:'태계',경:'복류',합:'음곡',el:'수',yin:true},
  심포:{정:'중충',형:'노궁',수:'대릉',경:'간사',합:'곡택',el:'화',yin:true},
  삼초:{정:'관충',형:'액문',수:'중저',경:'지구',합:'천정',el:'화',yin:false},
  담:{정:'규음',형:'협계',수:'족임읍',경:'양보',합:'양릉천',el:'목',yin:false},
  간:{정:'대돈',형:'행간',수:'태충',경:'중봉',합:'곡천',el:'목',yin:true}
};
var X11_O5_EL_YIN = {정:'목', 형:'화', 수:'토', 경:'금', 합:'수'};   /* 음경: 井木滎火輸土經金合水 */
var X11_O5_EL_YANG = {정:'금', 형:'수', 수:'목', 경:'화', 합:'토'};  /* 양경: 井金滎水輸木經火合土 */
var X11_YUK_GANGS = {태양:['방광','소장'], 양명:['위','대장'], 소양:['담','삼초'], 태음:['비','폐'], 소음:['신','심'], 궐음:['간','심포']};
function x11O5Point(mer, el){ return null; }
function x11SamePolarMer(el, yin){ return null; }
function x11Saram(mer){ return null; }
var X11_TUNG = [
  {k:'견비통', pts:'영골(靈骨) · 대백(大白) + 견중(肩中)', how:'건측에 자침, 견관절을 움직이며 得氣'},
  {k:'요통', pts:'중백(中白) · 하백(下白) · 신관(腎關)', how:'요추 통증 부위에 따라 좌우를 가려 자침'},
  {k:'신허·피로·부종', pts:'천황(天皇) · 지황(地皇) · 신관(腎關)', how:'보법 위주, 온구를 함께'},
  {k:'치통·안면통', pts:'측삼리(側三里) · 측하삼리(側下三里)', how:'환측에 자침, 입을 벌렸다 다물며 得氣'},
  {k:'손가락 통증', pts:'오호혈(五虎穴)', how:'환측 손가락에 대응하는 위치에 사자(斜刺)'}
];
var X11_BYUKAM = [
  {k:'두통', pts:'합곡 · 태충 · 풍지 · 백회'},
  {k:'불면·심번', pts:'신문 · 삼음교 · 안면 · 신맥'},
  {k:'소화불량·복만', pts:'중완 · 족삼리 · 내관 · 공손'},
  {k:'요통·좌골통', pts:'신수 · 위중 · 곤륜 · 대장수'},
  {k:'견통·오십견', pts:'견우 · 견료 · 곡지 · 외관'},
  {k:'생리통·월경불순', pts:'관원 · 삼음교 · 혈해 · 자궁'},
  {k:'기침·천식', pts:'폐수 · 천돌 · 합곡 · 정천'},
  {k:'현훈·이명', pts:'백회 · 풍지 · 태계 · 청회'}
];
var X11_SUGI = '보사 수기 — <b>염전보사</b>는 좌전 9회를 보, 우전 6회를 사로 봅니다. <b>제삽보사</b>는 천천히 깊이 넣고 급히 빼면 보, 급히 넣고 천천히 빼면 사입니다. <b>영수보사</b>는 경맥 흐름을 따라 향하면 보, 거슬러 향하면 사로 봅니다. 유침은 15~20분, 보법은 5분마다 경자극(輕刺)으로 기를 모읍니다.';
function x11AcuHTML(a){
  var yuk = a && a.yukSorted && a.yukSorted[0][1] > 0 ? a.yukSorted[0][0] : '';
  var mers = X11_YUK_GANGS[yuk] || ['간','비'];
  var h = '<div class="x11-sec"><div class="x11-sh">🪡 3대 침법 <span class="k">동씨 · 사암 오행 · 벽암 체침</span></div>';
  /* 동씨 */
  var sxKeys = (S.sx||[]).map(function(x){ return x.k; }).join(' ');
  var picked = X11_TUNG.filter(function(t){ return sxKeys.indexOf(t.k) >= 0; });
  var noSx = !picked.length;
  if(noSx) picked = X11_TUNG.slice(0, 2);
  h += '<div class="x11-sub">① 동씨침 — 증상·병명별 기혈' + (noSx ? ' <span class="k">(주증상을 고르면 그 증상이 먼저 붙습니다)</span>' : '') + '</div><ul class="x11-li">' +
    picked.map(function(t){ return '<li><b>' + esc(t.k) + '</b> ' + esc(t.pts) + ' <span class="k">' + esc(t.how) + '</span></li>'; }).join('') + '</ul>';
  /* 사암 오행침 */
  var sa = mers.map(function(m){
    var r = x11Saram(m); if(!r) return null;
    return '<li><b>' + m + '경(' + OH_HAN[r.el] + ')</b> — 정격 補 ' + r.jeong.bo.mer + ' ' + r.jeong.bo.pt + ' · 瀉 ' + r.jeong.sa.mer + ' ' + r.jeong.sa.pt +
      '<span class="k"> / 승격 補 ' + r.seung.bo.pt + ' · 瀉 ' + r.seung.sa.pt + '</span></li>';
  }).filter(Boolean).join('');
  h += '<div class="x11-sub">② 사암 오행침 — ' + (yuk?yuk+'병 → '+mers.join('·')+'경':'육경 미정 — 간·비경 기본') + '</div><ul class="x11-li">' + sa + '</ul>';
  /* 벽암 */
  var by = X11_BYUKAM.filter(function(t){ return sxKeys.indexOf(t.k.split('·')[0]) >= 0; });
  if(!by.length) by = X11_BYUKAM.slice(0,3);
  h += '<div class="x11-sub">③ 벽암 스타일 체침 — 증상별 배혈</div><ul class="x11-li">' +
    by.map(function(t){ return '<li><b>' + esc(t.k) + '</b> ' + esc(t.pts) + '</li>'; }).join('') + '</ul>';
  h += '<div class="x11-hint">' + X11_SUGI + '</div>';
  h += '<div class="x11-hint">사암 정격·승격은 오수혈 배속(음경 井木·滎火·輸土·經金·合水 / 양경 井金·滎水·輸木·經火·合土)으로 자동 산출한 초안입니다. 혈위·자침 깊이는 원장님이 대면 진찰로 확정하십시오.</div>';
  h += '</div>';
  return h;
}

/* ── 15. 탕전실 멀티 커넥터 ──────────────────────────────────────────── */
function x11TangText(){ return null; }
function x11TangHTML(){ return null; }

/* ── 16. 8축 라이프 처방전 — 육경병 1순위 + 사주체질(선택) ────────────── */
/* 사주(오행) 레이어 — 직업·색·방위·음악·주파수는 사주를 함께 반영할 때만 씁니다 */
var X11_OH_LIFE = {
  목:{food:'신맛(레몬·매실·식초) · 녹색 채소(시금치·부추·브로콜리) · 콩·닭고기', bad:'과한 술과 기름진 육류 — 간을 막습니다',
      ex:'스트레칭 · 요가 · 산책 (관절 가동범위 위주)', life:'밤 11시 전 취침, 눈을 자주 쉬게', mind:'결론을 미루지 말고 펴서 말하기',
      job:'기획 · 교육 · 법 · 상담 · 글쓰기', color:'청록·연두', dir:'동쪽', music:'각(角) — 목관·현악의 낮은 울림', hz:'432 Hz · 528 Hz'},
  화:{food:'쓴맛(녹두·연근·상추) · 붉은색(토마토·팥·대추) · 메밀', bad:'과한 술·양념·커피 — 열을 더합니다',
      ex:'빠른 걷기 · 계단 · 짧고 땀나는 유산소', life:'낮잠 15분, 더운 시간대 피하기', mind:'흥분을 30초 늦추기',
      job:'말 · 영업 · 방송 · 요리 · 공연', color:'붉은색·자주', dir:'남쪽', music:'치(徵) — 밝은 현악', hz:'528 Hz · 639 Hz'},
  토:{food:'단맛(쌀·참마·고구마·대추) · 노란색(호박·율무·기장) · 죽·된장', bad:'찬 음료·생채소 과다·밀가루 과다 — 습을 만듭니다',
      ex:'식후 10분 걷기 · 복부 호흡', life:'식사 시간을 규칙으로, 배를 따뜻하게', mind:'걱정을 종이에 옮겨 적기',
      job:'관리 · 회계 · 행정 · 유통 · 농업', color:'노란색·베이지', dir:'중앙·남서', music:'궁(宮) — 낮고 둥근 소리', hz:'396 Hz · 528 Hz'},
  금:{food:'매운맛(무·도라지·배·생강·파) · 흰색(버섯·연근·마) · 두부', bad:'마른 과자·튀김·찬 것 — 폐를 상하게 합니다',
      ex:'호흡 운동 · 수영 · 가벼운 근력', life:'환기와 가습, 목을 따뜻하게', mind:'완벽을 80%에서 내려놓기',
      job:'의료 · 법률 · 정밀기술 · 금속 · 군경', color:'흰색·회색', dir:'서쪽', music:'상(商) — 금관의 맑은 소리', hz:'741 Hz'},
  수:{food:'짠맛(미역·김·검은콩·검은깨, 소금은 적게) · 검은색(흑미·가지·오디) · 견과', bad:'찬 음식·얼음 음료·과한 커피 — 신정을 소모합니다',
      ex:'근력 운동 · 온욕 · 발목·허리 강화', life:'허리와 발을 따뜻하게, 밤 물 과다 피하기', mind:'쉬는 것을 죄로 여기지 않기',
      job:'연구 · 전문직 · 수산 · 무역 · 야간 근무', color:'검정·남색', dir:'북쪽', music:'우(羽) — 낮은 물소리 같은 울림', hz:'174 Hz · 852 Hz'}
};

/* 육경병 레이어 — 복진·맥·설이 1순위. 표리·한열·허실은 assess()가 잡습니다 */
var X11_YUK_LIFE = __dxInert;
var X11_HC_LIFE = {
  heat:{food:'열이 있으니 찬 성질(녹두·배·오이)을 조금 더', ex:'땀을 적게, 서늘한 시간대로 옮겨서',
        life:'오후에 열이 오르는 때를 피하고 미지근한 물'},
  cold:{food:'찬 기운이 있으니 생강차·따뜻한 물을 곁들여', ex:'몸을 데우는 쪽으로, 땀 흘린 뒤 바로 씻지 않기',
        life:'배와 발을 따뜻하게, 찬 음료는 금지'}
};
var X11_FLAG_LIFE = {
  수독:'국물·찬물을 줄이고 미역·팥을 조금',
  어혈:'붉은색 식품과 따뜻한 찜질',
  담음:'단것·유제품·밀가루를 줄이기',
  기울:'가슴을 펴는 스트레칭과 깊은 호흡'
};
function x11YukAxis(){ return null; }
function x11HasSaju(){ try{ return !!x11SajuFull(); }catch(e){ return false; } }
function x11Life(){ return null; }
function x11LifeRows(P){ return null; }
function x11LifeHTML(){ return null; }
function x11Josa(word, pair){
  var s = String(word==null?'':word).replace(/[\s)\]}>\u300D\u300F]+$/, '').trim();
  var c = s.charCodeAt(s.length-1);
  var has = (c>=0xAC00 && c<=0xD7A3) ? (((c-0xAC00)%28) !== 0) : false;
  var map = {'을를':['을','를'], '은는':['은','는'], '이가':['이','가'], '과와':['과','와'], '으로로':['으로','로']};
  var p = map[pair] || ['',''];
  return s + p[has?0:1];
}
function x11Life4(){
  var P = x11Life();
  if(!P) return ['', '', '', ''];
  var ax = P.ax, Y = ax.Y, SJ = P.SJ;
  var nowTxt = S.sx.length ? (S.sx.slice(0,3).map(function(x){ return x.k; }).join('·') + ' 같은 상황') : '몸의 흐름이 흐트러진 상황';
  var hc = ax.heat ? '열이 위로 오르고' : ax.cold ? '한이 안에 머물고' : '한열이 크게 기울지 않고';
  var hsil = /實/.test(ax.heosil) ? '실한 쪽' : /虛/.test(ax.heosil) ? '허한 쪽' : '허실이 반반인 쪽';
  var s1;
  if(Y){
    s1 = '지금 복진·맥·설로 보면 ' + Y.pyo + '의 ' + ax.yuk + '병(' + (ax.heat || ax.cold || '한열 평탄') + ' · ' + hsil + ') 국면이라 ' + nowTxt + '입니다.';
  } else {
    s1 = '육경병은 아직 한 쪽으로 잡히지 않았고(' + hc + ' ' + hsil + '), ' + nowTxt + '입니다.';
  }
  if(SJ) s1 += ' 사주로는 ' + GAN[SJ.ilgan] + '일간 ' + (SJ.sup.weak ? '신약' : '신강') + '에 ' + SJ.yong + '(' + OH_HAN[SJ.yong] + ') 기운을 보태는 쪽이 겹칩니다.';
  var s2, j = null;
  if(SJ){
    var calc = null; try{ calc = x11Calc(); }catch(e){ calc = null; }
    if(calc && calc.sj){
      var se = x11Seun((new Date()).getFullYear(), calc.sj);
      j = x11Judge(GAN_OH[se.idx%10], calc.ys);
      var dae = x11DaeOfYear(calc.dw, calc.sj, (new Date()).getFullYear());
      var flow = (j.k==='bad') ? '기신이 든 때' : (j.k==='good' || j.k==='good2') ? '용신이 든 때' : '무난한 때';
      s2 = '마침 ' + (dae ? (dae.s + ' 대운(' + dae.age + '~' + (dae.age+9) + '세)과 ') : '') + (new Date()).getFullYear() + '년 ' + se.s + ' 세운이 ' + flow + '라, ' +
        (j.k==='bad' ? '피로와 통증이 도질 가능성이 많습니다.' : '치료가 잘 듣는 가능성이 많습니다.');
    } else { s2 = '사주는 생년월일을 넣어야 대운·세운이 잡힙니다 — 지금은 육경병 국면을 따라갑니다.'; }
  } else {
    s2 = '이번 국면은 ' + (ax.heat ? '열을 내려 진액을 지키고' : ax.cold ? '찬 기운을 풀어 양기를 지키고' : '한열을 고르게 하고') +
      ' 허실을 맞추는 것이 먼저라, 보름 단위로 복진이 풀리는지를 보며 강도를 조정하십시오.';
  }
  var goodFood = (Y ? String(Y.food).split(' · ')[0] : (SJ ? String(SJ.L.food).split(' · ')[0] : '따뜻한 죽'));
  var badFood = (Y ? String(Y.bad).split(' — ')[0] : (SJ && SJ.B ? String(SJ.B.bad).split(' — ')[0] : '과한 술과 찬 음식'));
  var exTxt = (Y ? String(Y.ex).split(',')[0] : (SJ ? SJ.L.ex : '가벼운 걷기'));
  var s3 = '이런 상황에서 ' + goodFood + ' 같은 것을 챙기고, ' + x11Josa(badFood, '을를') + ' 멀리하는 것이 좋습니다. ' + x11Josa(exTxt, '을를') + ' 함께 하십시오.';
  var thisYear, tenYear;
  if(SJ){
    thisYear = (j && j.k==='bad') ? '무리하지 않고 잠을 지키는 것' : (ax.heat ? '열을 내려 머리를 맑게 하는 것' : '기를 세워 기반을 다지는 것');
    tenYear = SJ.sup.weak ? '기반을 채우는 것' : '막힌 것을 풀어 순환시키는 것';
  } else {
    thisYear = ax.cold ? '배와 발을 따뜻하게 지키는 것' : ax.heat ? '열을 내려 진액을 지키는 것' : '규칙적인 식사와 잠으로 리듬을 되찾는 것';
    tenYear = /虛/.test(ax.heosil) ? '기반을 채우는 것' : '막힌 것을 풀어 순환시키는 것';
  }
  var mindTxt = (Y ? Y.mind : (SJ ? SJ.L.mind : '쉬는 것을 죄로 여기지 않기'));
  var s4 = '올해는 ' + x11Josa(thisYear, '을를') + ', 10년은 ' + x11Josa(tenYear, '을를') + ', 평생은 ‘' + mindTxt + '’를 마음에 두는 목표로 하는 것이 좋습니다.';
  return [s1, s2, s3, s4];
}
function x11LifeText(){ return null; }

/* ── 17. 계산 캐시 ───────────────────────────────────────────────────── */
function x11Calc(){ return null; }


/* ═══════════════════════════════════════════════════════════════════════
   11차 — ③ 화면 카드 · 이벤트 · 내보내기
   ═══════════════════════════════════════════════════════════════════════ */
function x11In(p, ph, extra){
  return '<input class="inp x11n" inputmode="decimal" data-x11t="' + p + '" value="' + esc(x11v(p)) + '" placeholder="' + esc(ph||'') + '"' + (extra||'') + '>';
}
function x11InT(p, ph){
  return '<input class="inp" data-x11t="' + p + '" value="' + esc(x11v(p)) + '" placeholder="' + esc(ph||'') + '">';
}
function x11Chips(path, items, cur){
  return '<div class="chips sm">' + items.map(function(it){
    return '<button type="button" class="chip" data-x11set="' + path + '" data-x11v="' + esc(it[0]) + '" aria-pressed="' + (String(cur)===String(it[0])) + '">' + esc(it[1]) + '</button>';
  }).join('') + '</div>';
}

/* 진태양시 안내줄 — 시·분·경도를 고칠 때마다 그 자리에서 갱신합니다 (화면을 다시 그리지 않아 입력이 끊기지 않음) */
function x11SolarNoteHTML(){ return null; }
function x11SolarNoteSync(){
  var el = document.getElementById('x11-solar-note');
  if(!el) return;
  var txt = x11SolarNoteHTML();
  el.innerHTML = txt;
  el.className = 'x11-solar' + (txt.indexOf('태어난 시를 넣으면') === 0 ? ' muted' : '');
}

/* ── 명리·역학 카드 (1단계 패널 안, 접이식) ─────────────────────────── */
function x11SajuCard(){ return null; }
function x11SajuBodyHTML(){ return null; }
function x11PastHTML(calc){ return null; }
/* ── 주역·육효 ───────────────────────────────────────────────────────── */
function x11GwaeHTML(){ return null; }
/* ── 기문둔갑 ────────────────────────────────────────────────────────── */
function x11GiHTML(){ return null; }

/* ── 객관 지표 카드 ──────────────────────────────────────────────────── */
function x11MetSumHTML(){ return null; }
function x11MetCard(){ return null; }
function x11DeltaHTML(){ return null; }

/* ── 안전망 ──────────────────────────────────────────────────────────── */
function x11SafetyHTML(){ return null; }

/* ── 결과 묶음 ───────────────────────────────────────────────────────── */
function x11ResultHTML(a){
  return x11SafetyHTML() + x11RxTracksHTML() + x11AcuHTML(a) + x11TangHTML() + x11LifeHTML();
}
function x11ResultsCard(a){ return null; }
function x11Keep(fn, root){
  var scope = root || document;
  var st = Array.prototype.map.call(scope.querySelectorAll('details.x11d'), function(d){ return d.open; });
  fn();
  var ds = scope.querySelectorAll('details.x11d');
  Array.prototype.forEach.call(ds, function(d, i){ if(st[i] !== undefined) d.open = st[i]; });
}
function x11Refresh(only){
  try{
    var host = document.getElementById('x11-host');
    var met = document.getElementById('x11-met-sum');
    var del = document.getElementById('x11-delta');
    if(only === 'past'){ var pa = document.getElementById('x11-past'); if(pa) pa.innerHTML = x11PastHTML(x11Calc()); return; }
    if(only === 'tang'){ var tb = document.querySelector('.x11-tangbox'); if(tb) tb.value = x11TangText(); return; }
    if(only === 'met'){
      if(met) met.innerHTML = x11MetSumHTML();
      if(del) del.innerHTML = x11DeltaHTML();
      if(host) host.innerHTML = x11ResultHTML(assess());
      return;
    }
    if(only === 'gi' || only === 'gwae'){
      var sj = document.getElementById('x11-sj'); if(sj) sj.innerHTML = x11SajuBodyHTML();
      return;
    }
    if(met) met.innerHTML = x11MetSumHTML();
    if(del) del.innerHTML = x11DeltaHTML();
    if(host) host.innerHTML = x11ResultHTML(assess());
    var sj2 = document.getElementById('x11-sj'); if(sj2) sj2.innerHTML = x11SajuBodyHTML();
    x11SolarNoteSync();
  }catch(e){ try{ window.__gaonDiag.errors.push('x11:'+e.message); }catch(e2){} }
}

/* ── 인쇄 · 복사 ─────────────────────────────────────────────────────── */
function x11Copy(text, msg){ return null; }
function x11Sheet(html, title){ return null; }
function x11SheetClose(){ return null; }
function x11PrintArea(){ return null; }
function x11LifeSheet(){
  var P = x11Life(); if(!P) return;
  var t4 = x11Life4();
  var ax = P.ax, Y = ax.Y, SJ = P.SJ;
  var c = habLastCalc();
  var h = '<div class="x11-ph"><div class="x11-ph-hd"><b>가온자리한의원</b><span>생활 처방전</span></div>' +
    '<div class="x11-ph-row"><span>성명 <b>' + esc(S.pt.name||'') + '</b></span><span>일자 <b>' + (new Date()).toLocaleDateString('ko-KR') + '</b></span></div>';
  if(c) h += '<div class="x11-ph-row"><span>처방 <b>' + esc(c.title) + '</b></span><span>' + c.days + '일분 · ' + c.chub + '첩</span></div>';
  h += '<div class="x11-ph-row"><span>기준 <b>' + (Y ? (Y.pyo + ' · ' + ax.yuk + '병 (' + (ax.heat||ax.cold||'한열 평탄') + ')') : '육경병 미정') + '</b></span><span>' + (SJ ? '사주 ' + SJ.yong + ' 보강' : '육경병 기준') + '</span></div>';
  h += '<ol class="x11-ph-4">' + t4.map(function(s){ return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
  h += '<table class="x11-tb">' + x11LifeRows(P).map(function(r){ return '<tr><th>' + esc(r[0]) + '</th><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
  h += '<div class="x11-ph-foot">이 안내는 진찰을 대신하지 않습니다. 복약·생활에서 달라지는 것이 있으면 진료실로 알려 주십시오.</div></div>';
  x11Sheet(h, '생활 처방전');
}
function x11DeltaSheet(){
  var html = '<div class="x11-ph"><div class="x11-ph-hd"><b>가온자리한의원</b><span>치료 전/후 비교</span></div>' +
    '<div class="x11-ph-row"><span>성명 <b>' + esc(S.pt.name||'') + '</b></span><span>일자 <b>' + (new Date()).toLocaleDateString('ko-KR') + '</b></span></div>' +
    x11DeltaHTML() + '</div>';
  x11Sheet(html, '치료 전/후 비교');
}
/* SCIE 케이스로 넘기기 — 6차 🤝 협진·케이스 양식에 값을 채웁니다 */
function x11ToCase(){ return null; }

/* ── 이벤트 ──────────────────────────────────────────────────────────── */
document.addEventListener('input', function(ev){
  var t = ev.target.closest ? ev.target.closest('[data-x11t]') : null;
  if(!t) return;
  var path = t.getAttribute('data-x11t');
  x11set(path, t.value);
  if(path === 'past'){ x11Refresh('past'); return; }
  if(path === 'tangMemo'){ x11Refresh('tang'); return; }
  if(/^m\.|^mpre\.|^g\./.test(path)){ x11Refresh('met'); return; }
  if(/^np\.|^npPre\./.test(path)){ x11NPRefresh(); return; }
  if(/^ms\.|^msPre\./.test(path)){ x11MSRefresh(); return; }
  if(/^gi\./.test(path)){ x11Refresh('gi'); return; }
  x11Refresh('all');
});
document.addEventListener('change', function(ev){
  var s = ev.target.closest ? ev.target.closest('[data-x11sel="hour"]') : null;
  if(s){
    var v = s.value; var x = x11();
    if(v === ''){ x.hourKnown = ''; x.hour = ''; }
    else { x.hourKnown = '1'; x.hour = v; }
    x11Refresh(); return;
  }
  var bp = ev.target.closest ? ev.target.closest('[data-x11sel="bplace"]') : null;
  if(bp){
    var xn = x11();
    xn.bplace = bp.value;
    var pl = x11PlaceLon(bp.value);
    xn.blon = (bp.value === '' || pl === null) ? '' : String(pl);
    renderPanels(); return;
  }
  var g = ev.target.closest ? ev.target.closest('[data-x11gw]') : null;
  if(g){
    var i = +g.getAttribute('data-x11gw');
    x11().gwae.l[i] = g.value;
    x11Refresh('gwae'); return;
  }
});
document.addEventListener('click', function(ev){
  var t = ev.target.closest ? ev.target : null; if(!t || !t.closest) return;
  /* 값 지정 (chips·seg) */
  var setb = t.closest('[data-x11set]');
  if(setb){
    var path = setb.getAttribute('data-x11set'), val = setb.getAttribute('data-x11v');
    if(path==='pane'){ x11().pane = val; keepOpen(renderPanels); return; }
    if(path==='ss'){ x11set(path, val); keepOpen(renderPanels); return; }
    if(/^np\.|^npPre\./.test(path)){ x11set(path, val); x11NPRefresh(); return; }
    if(/^ms\.|^msPre\./.test(path)){ x11set(path, val); x11MSRefresh(); return; }
    var tog = setb.getAttribute('data-x11tog');
    if(tog){
      var arrp = String(tog).split('.'), oo = x11();
      for(var qi=0; qi<arrp.length-1; qi++){ if(!oo[arrp[qi]] || typeof oo[arrp[qi]] !== 'object') oo[arrp[qi]] = {}; oo = oo[arrp[qi]]; }
      var kk = arrp[arrp.length-1], cval = setb.getAttribute('data-x11v');
      var arr0 = Array.isArray(oo[kk]) ? oo[kk] : [];
      var idx = arr0.indexOf(cval);
      if(idx >= 0) arr0.splice(idx, 1); else arr0.push(cval);
      oo[kk] = arr0;
      setb.setAttribute('aria-pressed', arr0.indexOf(cval) >= 0 ? 'true' : 'false');
      if(/^ms/.test(tog)) x11MSRefresh(); else x11NPRefresh();
      return;
    }
    x11set(path, val); x11Refresh();
    if(path==='cal') keepOpen(renderPanels);
    return;
  }
  var tang = t.closest('[data-x11tang]');
  if(tang){ x11().tang = tang.getAttribute('data-x11tang'); x11Refresh(); return; }
  var rx = t.closest('[data-x11rx]');
  if(rx){
    var nm = rx.getAttribute('data-x11rx');
    try{ habAdd(nm, '宜', '사상체질 연계'); renderResults(); toast(nm + ' 을(를) 켰습니다 — 2단계에서 확인하십시오'); }
    catch(e){ toast('처방을 켜지 못했습니다'); }
    return;
  }
  var trk = t.closest('[data-x11trk]');
  if(trk){
    TRK.mode = (TRK.mode==='pub') ? 'personal' : 'pub';
    trkSave(); x11PaintTrk(); keepOpen(renderPanels); renderResults();
    toast(TRK.mode==='pub' ? '외부용 — 고전 원문과 객관 지표만 표기합니다' : '개인용 — 강의· 참조를 함께 엽니다');
    return;
  }
  var act = t.closest('[data-x11act]');
  if(!act) return;
  var a = act.getAttribute('data-x11act');
  if(a==='cast'){
    var w = [6,7,7,7,8,8,8,9], L = [];
    for(var i=0;i<6;i++) L.push(String(w[Math.floor(Math.random()*8)]));
    x11().gwae.l = L; x11Refresh('gwae'); toast('동전을 던졌습니다 — 본괘·변괘를 보십시오'); return;
  }
  if(a==='castclear'){ x11().gwae.l = ['','','','','','']; x11Refresh('gwae'); return; }
  if(a==='ginext'){
    var d = new Date();
    x11().gi.date = d.getFullYear()+'-'+x11Pad(d.getMonth()+1)+'-'+x11Pad(d.getDate());
    x11().gi.time = x11Pad(d.getHours())+':'+x11Pad(d.getMinutes());
    x11Refresh('gi'); return;
  }
  if(a==='delta'){ x11Refresh(); var dd = document.getElementById('x11-delta'); if(dd) dd.scrollIntoView({behavior:'smooth',block:'center'}); return; }
  if(a==='scie'){ x11ToCase(); return; }
  if(a==='print'){ habPrint(); return; }
  if(a==='tangcopy'){ x11Copy(x11TangText(), '탕전실 의뢰 문안을 복사했습니다'); return; }
  if(a==='tangprint'){
    var c = habLastCalc();
    x11Sheet('<div class="x11-ph"><div class="x11-ph-hd"><b>가온자리한의원</b><span>탕제 의뢰서</span></div><pre class="x11-pre">' + esc(x11TangText()) + '</pre></div>', '탕제 의뢰서');
    return;
  }
  if(a==='lifecopy'){ x11Copy(x11LifeText(), '환자 안내 4단을 복사했습니다'); return; }
  if(a==='lifeprint' || a==='lifesheet'){ x11LifeSheet(); return; }
  if(a==='sajuclear'){ x11().sajuManual = ''; if(S.pt) S.pt.saju = ''; x11Refresh(); keepOpen(renderPanels); return; }
  if(a==='sheetprint'){ x11PrintArea(); return; }
  if(a==='sheetclose'){ x11SheetClose(); return; }
});

/* ── 투트랙 표시 ─────────────────────────────────────────────────────── */
function x11PaintTrk(){ return null; }
/* 배포·판매용에서는 강의· 인용을 걷어내고 고전 조문만 남깁니다 */
function x11PubEvidence(n, i){ return null; }

/* ── 시작 시 ─────────────────────────────────────────────────────────── */
try{ trkLoad(); }catch(e){}
try{ setTimeout(function(){ x11PaintTrk(); }, 0); }catch(e){}







/* ═══════════════════════════════════════════════════════════════════════
   12차 — ☯ 사주명리 (진료·처방과 완전히 분리된 단독 사주 탭)
   ═══════════════════════════════════════════════════════════════════════

   [원칙]
   ① 진료와 분리 — 환자 DB(gaonjari_dx_patients_v4 / _enc_v1)와 다른 저장소
      (gaonjari_saju_roster_v1 / _enc_v1)만 씁니다. 사주만 본 가족·지인·상담자가
      환자 목록에 섞이지 않고, 이 명단이 처방 계산에 끼어들지도 않습니다.
   ② 산식은 그대로 — 만세력(진태양시·서머타임·음양력·조자시/야자시)·지장간·십성·
      궁통보감 120격 조후·합충·통관·억부 용신·대운·세운은 dx11a.js 의 고정 산식을
      x11CtxRun() 으로 그 사람의 값에 물려 계산합니다(복사·재구현 없음).
   ③ 근거를 숨기지 않음 — 용신·기신 이름만 찍지 않고, 왜 그렇게 나왔는지를
      조문·관계 판정·십성 개수·대운수까지 숫자로 함께 적습니다.
   ④ 개인용 전용 — 배포·판매용(trkPub)에서는 탭 자체가 숨습니다.

   [고정 판정 규칙 — 이 파일의 모든 풀이는 아래 규칙만 씁니다]
   · 조후 시급도
       0 조후 없음 → '온화'      1 → '보통'      2 → '급함'      3 → '매우 급함'
       월지 한열 지수(고정): 자−6 축−5 인−1 묘1 진3 사6 오8 미6 신2 유0 술2 해−4
       조후가 식힘 계열(수·금: 해열·자윤·윤습)이고 지수 ≥6 → 3, ≥3 → 2, 그 밖 1
       조후가 데움 계열(화·목: 보온·해빙)이고 지수 ≤−4 → 3, ≤0 → 2, 그 밖 1
   · 합·충의 작용 분류
       합화 — 삼합·방합 완성 또는 육합이 조후 용신을 생할 때 → 그 오행으로 화함
       기반 — 육합이 충을 묶어 충이 서지 못할 때(야청 룰) → 힘이 묶여 머무름
       충발 — 충이 매개 오행 없이 성립할 때 → 그 지지가 쓰는 오행이 열려 흔들림
       해소 — 합이 이미 성립한 지지에 충이 붙었을 때 → 충이 해소됨
   · 용신 3단
       1순위 조후(궁통보감 조문에서 뽑힌 약재 오행) → 2순위 통관(가장 많은 두 오행이
       상극일 때 사이를 잇는 오행) → 3순위 억부(신약이면 인성·비겁, 신강이면 식상·
       재성·관성 중 가장 적은 것). 최종 용신 = 1순위가 있으면 1순위.
       희신 = 용신을 생하는 오행. 기신 = 용신을 극하는 오행 + 조후의 반대쪽.
   · 십성 다섯 묶음 개수 = 천간 4자 + 지지 정기의 십성 (dx11a 와 같은 셈)
   · 신강/신약 = dx11a x11Support 점수 3.2 미만이면 신약
   · 배우자성 = 남자는 재성, 여자는 관성 / 배우자궁 = 일지
   · 길흉 = x11Judge(그 간지의 오행, 용신/기신) — 용신=좋음, 생용신=서서히,
     기신=나쁨, 그 밖=무난
   ═══════════════════════════════════════════════════════════════════════ */

/* ── 0. 저장소 — 환자 DB와 완전히 다른 칸 ─────────────────────────────── */
var SR_KEY = 'gaonjari_saju_roster_v1';
var SR_ENC_KEY = 'gaonjari_saju_roster_enc_v1';
var SR_AAD = 'gaonjari-dx-saju-v1';
var SR_RELS = ['가족', '지인', '상담', '직원', '기타'];
var SR = {
  list: [], loaded: false, mode: 'plain',
  sel: '', cmp: '', q: '', rel: '', view: 'view', edit: '',
  dw: null, seun: null, month: null, msg: '', form: null, placeManual: false
};

function srUid(){ return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function srNow(){ return new Date().toISOString(); }
function srToast(t, err){
  SR.msg = t || '';
  var el = document.getElementById('sr-msg');
  if(el && !err){ el.textContent = SR.msg; el.className = 'sr-msg'; }
  if(typeof toast === 'function') toast(t);
}
function srNorm(o){
  o = o || {};
  var hr = String(o.hour == null ? '' : o.hour).replace(/[^0-9]/g, '');
  var h = hr === '' ? '' : String(Math.max(0, Math.min(23, parseInt(hr, 10))));
  var mi = String(o.min == null ? '' : o.min).replace(/[^0-9]/g, '').slice(0, 2);
  return {
    id: String(o.id || srUid()),
    name: String(o.name || '').slice(0, 40),
    rel: SR_RELS.indexOf(o.rel) >= 0 ? o.rel : '지인',
    sex: (o.sex === '남' || o.sex === '여') ? o.sex : '',
    cal: (o.cal === '음') ? '음' : '양',
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(o.date || '')) ? o.date : '',
    leap: (o.leap === '윤') ? '윤' : '',
    hour: h,
    min: (mi === '' || h === '') ? '' : String(Math.min(59, parseInt(mi || '0', 10))),
    bplace: String(o.bplace || ''),
    blon: String(o.blon || ''),
    btz: String(o.btz || ''),
    sajuManual: String(o.sajuManual || '').replace(/[\s,·ㆍ.\-]+/g, ''),
    memo: String(o.memo || ''),
    events: String(o.events || ''),
    at: o.at || srNow(),
    updated: o.updated || o.at || srNow()
  };
}
/* 잠금 상태는 환자 기록 잠금(👥 환자 관리 → 🔐 개인 잠금)을 그대로 따릅니다.
   잠그지 않았으면 이 칸만 평문, 잠그면 이 칸도 같은 비밀번호로 AES-GCM 암호문. */
function srEncRecord(){ return null; }
function srSealText(txt){ return null; }
function srOpenText(rec, key){ return null; }
function srLoad(){ return null; }
function srFixSel(){ return null; }
function srEnsure(){ return null; }
function srSave(){ return null; }
function srFind(id){
  for(var i = 0; i < SR.list.length; i++) if(SR.list[i].id === id) return SR.list[i];
  return null;
}
function srAdd(o){ return null; }
function srUpdate(id, patch){ return null; }
function srDelete(id){ return null; }
/* 잠금을 켜고 끌 때 명단도 따라 움직입니다 (환자 관리 잠금과 같은 비밀번호) */
function srOnPatientUnlock(){
  if(!SR.loaded) return;
  if(SR.mode === 'locked'){
    srLoad(); return;
  }
  if(SR.mode === 'plain' && SR.list.length) srSave();
}
function srOnPatientLock(){ return null; }
function srOnPatientPlain(){ return null; }

/* ── 1. 그 사람의 사주로 계산 (dx11a 고정 산식 재사용) ─────────────────── */
function srCtx(e, hourOverride){
  var hour = (hourOverride === undefined) ? e.hour : hourOverride;
  var x = {
    cal: (e.cal === '음') ? '음' : '양', ldate: '', leap: e.leap || '',
    hour: '', hourKnown: '', min: '', blon: e.blon || '', bplace: e.bplace || '', btz: e.btz || '',
    sajuManual: (e.sajuManual || ''), past: String(e.events || ''),
    johManual: '', yongManual: '', m: {}, mpre: {}, g: {}, ss: '', useSaju: '',
    tang: '', tangMemo: '', pane: 'now', gwae: {l: [], manual: ''}, gi: {date: '', time: ''}
  };
  var birth = '';
  if(x.cal === '음' && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || ''))){
    x.ldate = e.date;
    var p = e.date.split('-');
    birth = x11LunarToSolar(+p[0], +p[1], +p[2], e.leap === '윤') || '';
  } else {
    birth = String(e.date || '');
  }
  if(hour !== '' && hour !== null && hour !== undefined && String(hour).length){
    x.hourKnown = '1'; x.hour = String(hour); x.min = String(e.min || '');
  }
  return {x: x, birth: birth, sex: (e.sex === '남' || e.sex === '여') ? e.sex : '', past: String(e.events || '')};
}
function srCalc(e, hourOverride){ return null; }

/* ── 2. 작은 표기 도우미 ─────────────────────────────────────────────── */
var SR_OH_CLS = {목: 'mok', 화: 'hwa', 토: 'to', 금: 'geum', 수: 'su'};
function srOhHtml(el, txt){ return null; }
function srGan(el){ return srOhHtml(el, el + '(' + OH_HAN[el] + ')'); }
function srSipChips(sipCount){
  var keys = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
  return '<div class="sr-chips">' + keys.map(function(k){
    var n = sipCount[k] || 0;
    return '<span class="sr-chip' + (n ? ' on' : '') + '">' + k + ' <b>' + n + '</b></span>';
  }).join('') + '</div>';
}
function srGroupCount(sipCount){
  var g = {비겁: 0, 식상: 0, 재성: 0, 관성: 0, 인성: 0};
  g.비겁 = (sipCount.비견 || 0) + (sipCount.겁재 || 0);
  g.식상 = (sipCount.식신 || 0) + (sipCount.상관 || 0);
  g.재성 = (sipCount.편재 || 0) + (sipCount.정재 || 0);
  g.관성 = (sipCount.편관 || 0) + (sipCount.정관 || 0);
  g.인성 = (sipCount.편인 || 0) + (sipCount.정인 || 0);
  return g;
}
/* 12운성 — 일간 기준, 양간 순행·음간 역행 (고정) */
var SR_UN = ['장생', '목욕', '관대', '건록', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
var SR_UN_SAENG = {갑:'해', 병:'인', 무:'인', 경:'사', 임:'신', 을:'오', 정:'유', 기:'유', 신:'자', 계:'묘'};
function sr12un(sj){ return null; }
function srIdx60(sj){
  for(var q = 0; q < 60; q++){ if(q % 10 === sj.gans[2] && q % 12 === sj.jis[2]) return q; }
  return 0;
}
function srGongmang(sj){ return x11Gongmang(srIdx60(sj)); }
function srAgeOf(e){
  var b = srCtx(e).birth;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b || ''));
  if(!m) return null;
  var now = new Date(), y = now.getFullYear(), mo = now.getMonth() + 1, d = now.getDate();
  var age = y - (+m[1]) - ((mo < +m[2] || (mo === +m[2] && d < +m[3])) ? 1 : 0);
  return (age >= 0 && age < 130) ? age : null;
}
function srBirthLabel(e){
  var b = e.date;
  if(!b) return '생년월일 없음';
  var s = e.cal + ' ' + b + (e.leap === '윤' ? ' (윤달)' : '');
  if(e.hour !== '') s += ' ' + x11Pad(parseInt(e.hour, 10)) + ':' + (e.min === '' ? '00' : x11Pad(parseInt(e.min, 10)));
  else s += ' 시 모름';
  var age = srAgeOf(e);
  if(age !== null) s += ' · 만 ' + age + '세';
  return s;
}

/* ── 2-2. 지장간 — 숨은 글자(여기·중기·정기)·투간·개고 ─────────────────
   · 표 순서는 dx11a 의 X11_JANG 그대로 = [정기, 중기, 여기] (힘의 크기 순)
   · 투간 = 그 지장간의 천간이 원국 천간(년·월·일·시)에 그대로 올라와 있는 것
   · 개고 = 진(辰)·술(戌)·축(丑)·미(未) 四庫가 충(沖) 또는 형(刑)을 만나
            안에 갇힌 오행이 밖으로 나오는 것 (진→수, 술→화, 축→금, 미→목) */
var SR_POS = ['년지', '월지', '일지', '시지'];
var SR_GO = {진: '수', 술: '화', 축: '금', 미: '목'};
function srSipGrp(s){
  if(!s) return '';
  if(s === '비견' || s === '겁재') return '비겁';
  if(s === '식신' || s === '상관') return '식상';
  if(s === '편재' || s === '정재') return '재성';
  if(s === '편관' || s === '정관') return '관성';
  if(s === '편인' || s === '정인') return '인성';
  return '';
}
/* 오행 → 십성 묶음 (편·정 구분 없이) */
function srElGrp(ilgan, el){ return null; }
function srPillarHidden(sj){ return null; }
function srHidden(calc){
  var sj = calc.sj, ph = srPillarHidden(sj);
  var by = {비겁: [], 식상: [], 재성: [], 관성: [], 인성: []};
  ph.forEach(function(list, pi){
    list.forEach(function(x){
      if(!x.grp) return;
      by[x.grp].push({pi: pi, g: x.g, sipp: x.sipp, role: x.role, tou: x.tou, el: x.el, ji: sj.jiNames[pi]});
    });
  });
  return {ph: ph, by: by};
}
/* 투간한 지장간이 정하는 격국 — 월지 지장간 가운데 천간에 올라온 것을 정기→중기→여기 순으로 */
function srGyeokTou(calc){ return null; }
/* 개고 — 四庫가 충·형을 만나 안의 오행이 열리는 자리 */
function srOpening(calc){ return null; }
function srJangBadge(x){ return null; }

/* ── 3. 원국 명식표 ──────────────────────────────────────────────── */
/* 타임존·서머타임 안내 — 어느 표준시로 잡았는지 한 줄로 */
function srTzNote(e, sj){
  var fix = sj && sj.solar;
  if(!fix) return '';
  var bits = [];
  if(e && e.bplace) bits.push('출생지 <b>' + esc(e.bplace) + '</b>');
  bits.push('타임존 <b>' + esc(fix.tz) + '</b> (' + x11TzUtcText(fix.tzStd) + ' 기준)');
  bits.push('표준 자오선 <b>' + x11NumText(fix.meridian) + '°</b>');
  if(fix.tzDst) bits.push('서머타임 <b>−' + fix.tzDst + '분</b>' +
    (fix.dst ? ' (' + esc(fix.dst[0]) + '~' + esc(fix.dst[1]) + ')' : ' (' + esc(fix.tz) + ' 여름 시간)'));
  else bits.push('서머타임 없음');
  return bits.join(' · ');
}
function srChartHTML(calc, e){ return null; }

/* ── 4. 조후 시급도 (고정 규칙) ─────────────────────────────────────── */
var SR_TEMP = {자: -6, 축: -5, 인: -1, 묘: 1, 진: 3, 사: 6, 오: 8, 미: 6, 신: 2, 유: 0, 술: 2, 해: -4};
function srJohuLevel(joh, sj){ return null; }

/* ── 5. ① 조후 · ② 합충 · ③ 격국 · ④ 용신 근거 ───────────────────────── */
function srRelType(r, ys){
  /* 합·충의 작용을 고정 규칙으로 분류합니다 */
  if(r.t === '육합' || r.t === '삼합' || r.t === '방합'){
    var el = r.el && r.el !== '합화' ? r.el : '';
    if(el){
      var isYong = (ys && (ys.yong === el || (ys.johu && ys.johu.oh === el)));
      return {kind: '합화', txt: '합이 ' + OH_HAN[el] + '(' + el + ')로 화함' + (isYong ? ' — 조후·용신을 도와 <b>기반</b>이 됩니다' : ' — 그 오행으로 힘이 쏠립니다')};
    }
    return {kind: '기반', txt: '육합으로 묶여 힘이 머뭅니다(합이 되면 충이 서지 않음)'};
  }
  if(r.t === '충'){
    if(r.state && r.state.indexOf('합에 묶여') === 0) return {kind: '해소', txt: '합이 먼저 성립해 충이 <b>해소</b>되었습니다'};
    if(r.med) return {kind: '통관', txt: '매개 <b>' + esc(r.med) + '</b>가 사이를 이어 상생 순환합니다(충이 곧 통관)'};
    return {kind: '충발', txt: '합이 없어 충이 <b>성립</b> — 두 지지가 쓰는 오행이 열려 흔들립니다'};
  }
  if(r.t === '형') return {kind: '형', txt: '형은 다툼·수술·과로로 나타나는 자리입니다'};
  if(r.t === '해') return {kind: '해', txt: '해는 겉으로 드러나지 않는 소모·배신으로 나타납니다'};
  if(r.t === '파') return {kind: '파', txt: '파는 이미 맺어진 것을 다시 흔드는 자리입니다'};
  return {kind: r.t, txt: ''};
}
function srBasisHTML(calc, e){ return null; }

/* ── 6. 대운 → 세운 → 월운 ───────────────────────────────────────────── */
function srSeunJudge(se, ys){ return null; }
function srMonthWord(t){
  return String(t || '').replace(/해/g, '달').replace(/그 달 병/g, '그 달 병');
}
function srMonthPillar(year, month){
  var T = mTerms(year), t = T[month - 1];
  if(!t) return null;
  var ybase = (month === 1) ? (year - 1) : year;
  var yIdx = ((ybase - 4) % 60 + 60) % 60;
  var inStem = ((yIdx % 10) * 2 + 2) % 10;
  var mGan = (inStem + ((t.ji - 2) + 12) % 12) % 10;
  return {s: pillarOf(((mGan % 10) * 1) + 0) && (GAN[mGan] + JI[t.ji]), g: mGan, j: t.ji, term: t.n, from: t.txt};
}
function srFlowHTML(calc, e){ return null; }

/* ── 7. 과거 사건 역산 검증 ─────────────────────────────────────────── */
function srPastRows(calc, e){
  var rows = [];
  var raw = String(e.events || '').trim();
  if(!raw) return rows;
  var ys = calc.ys, sj = calc.sj, dw = calc.dw;
  raw.split(/[\n,;]+/).forEach(function(line){
    var m = /(19|20)\d{2}/.exec(line);
    if(!m) return;
    var yr = +m[0];
    var note = line.replace(String(yr), '').replace(/^[\s:\-–]+/, '').trim() || '기록';
    var se = x11Seun(yr, sj);
    var dae = x11DaeOfYear(dw, sj, yr);
    var j = srSeunJudge(se, ys);
    var j2 = dae ? x11Judge(dae.oh, ys) : {k: 'mid', t: ''};
    rows.push({yr: yr, note: note, seun: se, dae: dae, j: j, j2: j2,
      hit: (j.k === 'bad' || j2.k === 'bad')});
  });
  return rows;
}
function srPastHTML(calc, e){
  var rows = srPastRows(calc, e);
  if(!rows.length) return '<div class="x11-hint">과거 발병·수술·이사·사업 연도를 한 줄에 하나씩 넣으면 그 해 세운·대운과 용신/기신을 대조해 <b>역산 검증</b>을 해 드립니다(예: <b>2019 발병</b>).</div>';
  var hit = rows.filter(function(r){ return r.hit; }).length;
  var h = '<table class="x11-tb sr-tb"><tr><th>연도</th><th>세운</th><th>대운</th><th>판정</th></tr>';
  rows.forEach(function(r){
    h += '<tr><td><b>' + r.yr + '</b><div class="k">' + esc(r.note) + '</div></td>' +
      '<td>' + r.seun.s + '</td><td class="k">' + (r.dae ? r.dae.s + ' (' + r.dae.age + '~' + (r.dae.age + 9) + ')' : '—') + '</td>' +
      '<td><span class="x11-jd ' + r.j.k + '">' + esc(r.j.t) + '</span>' + (r.j2.t ? '<div class="k">대운 ' + esc(r.j2.t) + '</div>' : '') + '</td></tr>';
  });
  h += '</table><div class="x11-hint">' + rows.length + '건 가운데 <b>' + hit + '건</b>이 기신 해·기신 대운과 겹칩니다. ' +
    (hit >= Math.ceil(rows.length / 2) ? '용신 판정이 실제 병력과 상당히 맞습니다.' : '맞지 않는 항목이 있습니다 — 태어난 시각을 아래 도우미로 다시 대조해 보십시오.') + '</div>';
  return h;
}

/* ── 8. 시주 경계 · 시주 추론 도우미 ─────────────────────────────────── */
function srCandList(e){
  if(e.hour !== ''){
    var h = parseInt(e.hour, 10);
    var cand = [[h - 2, '앞 시진'], [h, '입력한 시'], [h + 2, '뒤 시진']];
    return cand.filter(function(c){ return c[0] >= 0 && c[0] <= 23; }).map(function(c, i){
      return {hour: c[0], label: c[1], key: 'h' + c[0]};
    });
  }
  var out = [];
  for(var ji = 0; ji < 12; ji++) out.push({hour: (ji * 2 + 23) % 24, label: JI[ji] + '시', key: 'h' + ji});
  return out;
}
function srHourHTML(calc, e){ return null; }

/* ── 9. 두 사람 비교 ─────────────────────────────────────────────────── */
var X11_GANHAP = {갑:'기', 기:'갑', 을:'경', 경:'을', 병:'신', 신:'병', 정:'임', 임:'정', 무:'계', 계:'무'};
var X11_GANCHUNG = {갑:'경', 경:'갑', 을:'신', 신:'을', 병:'임', 임:'병', 정:'계', 계:'정'};
function srCmpHTML(a, ca, b, cb){ return null; }

/* ── 10. 5대 영역 + 건강 — 고정 산식 종합 간명 ───────────────────────── */
var SR_JOB = {
  '정관격': '조직·공직·행정·관리 — 규율과 직책이 힘이 되는 자리',
  '편관격': '전문·기술·법조·의료·군경 — 압박과 책임을 다루는 자리',
  '정재격': '재무·회계·실업·유통 — 숫자와 약속을 지키는 자리',
  '편재격': '영업·사업·투자·무역 — 사람과 판을 돌리는 자리',
  '정인격': '교육·연구·문서·자격 — 배우고 가르치는 자리',
  '편인격': '특수기술·비법·상담·조사 — 남다른 눈으로 파고드는 자리',
  '식신격': '요식·서비스·교육·복지 — 베풀고 먹이는 자리',
  '상관격': '창작·언론·마케팅·강의 — 드러내고 알리는 자리',
  '건록격': '자립·전문직·1인 사업 — 스스로 서는 자리',
  '양인격': '승부직 — 의료·법조·운동·영업, 강한 압박을 버티는 자리'
};
var SR_JANG = {목: '간·담', 화: '심·소장', 토: '비·위', 금: '폐·대장', 수: '신·방광'};
function srNowDw(calc, e){
  if(!calc.dw || !calc.sj) return null;
  var by = +String(calc.sj.birth || '').slice(0, 4), nowY = (new Date()).getFullYear();
  var pick = null;
  calc.dw.list.forEach(function(d){ if(nowY >= by + d.age - 1) pick = d; });
  return pick;
}
function srDomains(calc, e){ return null; }

function srReportHTML(calc, e){
  var dom = srDomains(calc, e);
  if(!dom.length) return '<div class="x11-hint">생년월일을 넣으면 여섯 영역 종합 간명이 나옵니다.</div>';
  var E = srEngine(calc, e), jg = E ? srJonggyeok(E, calc) : null;
  var h = srJgBannerHTML(calc, e, jg);
  h += '<div class="sr-dom">' + dom.map(function(d){
    return '<div class="sr-domc"><b>' + esc(d.k) + '</b><p>' + d.t + '</p><em>왜 — ' + d.r + '</em></div>';
  }).join('') + '</div>';
  h += '<div class="x11-hint">이 여섯 영역은 ① 일간 중심 거리 가중(자리계수) ② 월령 왕상휴수사 ③ 궁통보감 조후 ④ 합충·개고(투간·암장) ⑤ 격국(투출건) ⑥ 용신·희신·기신 ⑦ 일지와 배우자성 ⑧ 종격 판정 ⑨ 지금 대운·세운 — 아홉 가지 고정 산식만으로 씁니다. 같은 사주면 언제 돌려도 같은 문장이 나옵니다.</div>';
  return h;
}
function srReportText(calc, e){ return null; }

/* ── 11. 명단 · 입력 폼 ─────────────────────────────────────────────── */
function srFiltered(){
  var q = String(SR.q || '').trim().toLowerCase();
  return SR.list.filter(function(e){
    if(SR.rel && e.rel !== SR.rel) return false;
    if(!q) return true;
    return (e.name || '').toLowerCase().indexOf(q) >= 0 ||
      (e.memo || '').toLowerCase().indexOf(q) >= 0 ||
      (e.rel || '').toLowerCase().indexOf(q) >= 0 ||
      (e.date || '').indexOf(q) >= 0;
  }).sort(function(a, b){ return String(b.updated || '').localeCompare(String(a.updated || '')); });
}
function srBriefLine(e){ return null; }
function srListHTML(){ return null; }
function srFormPlace(v){
  /* 아직 출생지를 직접 고른 적이 없는 새 입력이면 🌐 언어권 대표 도시를 기본으로.
     저장된 사람(고치기)이나 직접 고른 값은 그대로 둡니다. */
  return v('bplace') || x11DefPlace();
}
function srFormTz(v){ return null; }
/* 그 사람의 타임존 — 따로 적지 않았으면 고른 도시의 타임존 */
function srTzOf(e){
  if(!e) return '';
  return e.btz || (e.bplace ? (x11PlaceTz(e.bplace) || '') : '');
}
function srFormHTML(){ return null; }

/* ── 12. 선택한 사람 상세 ───────────────────────────────────────────── */
function srCaptureMemo(){ return null; }
function srDetailHTML(){ return null; }

/* ── 13. 탭 전체 ─────────────────────────────────────────────────────── */
function panelSaju(){ return null; }
function srPaint(){ return null; }
function srPaintList(){ return null; }
function srPaintDetail(){ return null; }

/* ── 14. 이벤트 ─────────────────────────────────────────────────────── */
function srFormValues(){ return null; }
function srSaveForm(){ return null; }
function srExport(){ return null; }
function srImportFile(file){ return null; }
function srClick(ev){ return null; }
document.addEventListener('click', srClick);
document.addEventListener('input', function(ev){
  var t = ev.target;
  if(t && t.id === 'sr-q'){ SR.q = String(t.value || ''); srPaintList(); }
});
document.addEventListener('change', function(ev){
  var t = ev.target;
  if(t && t.id === 'sr-f-place'){
    /* 도시를 고르면 경도와 타임존이 함께 따라갑니다 (직접 고른 값은 그대로) */
    SR.placeManual = true;
    var row = x11PlaceRow(t.value);
    if(row){
      var le = document.getElementById('sr-f-lon'), te = document.getElementById('sr-f-tz');
      if(le) le.value = String(row[1]);
      if(te) te.value = row[2] || X11_TZ_DEFAULT;
    }
    return;
  }
  if(t && t.id === 'sr-f-tz'){ SR.placeManual = true; return; }
  if(t && t.id === 'sr-file'){ srImportFile(t.files && t.files[0]); t.value = ''; return; }
  if(t && t.id === 'sr-memo-ta'){
    var e = srFind(SR.sel);
    if(e && String(t.value || '') !== String(e.memo || '')){ srUpdate(e.id, {memo: t.value}); }
  }
});

/* ── 15. 동기화(☁️ 내 구글 동기화) 연결 ───────────────────────────────── */
/* 시트에는 saju_sync 라는 별도 탭으로 들어갑니다 — 환자·상용방 암호문과 섞이지 않습니다.
   Apps Script 를 다시 배포하지 않은 옛 웹앱은 이 칸을 무시하므로, 그때는
   로컬 저장·JSON 백업만 쓰이고 화면에 그 사실을 알립니다. */
function srRosterForSync(){ return null; }
function srApplySync(o, mode){ return null; }


/* ═══════════════════════════════════════════════════════════════════════
   12차 — ② 야청식 힘의 역학 엔진 (일간 중심 · 거리 가중 · 동적 재산정 · 종격)

   원장님이 전하신 야청(황정원) 선생의 원리 —
   "일간을 중심으로 나머지 7자와 사회생활을 하는 것과 같다. 같은 글자라도 바로
    옆에 있는 것과 멀리 있는 것의 차이가 있고, 대운에 따라 각각의 기운 변동이
    있으니 일간과의 힘의 균형도 달라지고, 지장간의 성쇠에 따라서도 그 기운의
    성쇠가 있어 상호 힘의 역학이 미묘하게 바뀐다. 종강·종약은 일반 사주 풀이와
    다르다."

   [고정 산식 — 이 파일의 모든 숫자는 아래 계수만 씁니다]
   ① 자리(거리) 계수 W — 일간을 1로 둔 직접 작용력
        년간 0.40 · 년지 0.35 · 월간 0.90 · 월지 1.00 · 일지 1.10 · 시간 0.85 · 시지 0.55
        · 월지는 여기에 더해 '월령'으로서 계절 판정의 기준이 됩니다(따로 계산).
        · 지장간은 그 지지의 계수에 정기 0.45 · 중기 0.25 · 여기 0.12 를 곱합니다.
   ② 작용 계수 — 일간에 대해 무엇을 하는가
        생아(인성) +1.0 · 비화(비겁) +0.8 · 설기(식상) −0.7 · 아극(재성) −0.7 · 극아(관성) −1.0
   ③ 성쇠 계수 — 월령 계절 기준 왕상휴수사
        왕 1.40 · 상 1.20 · 휴 0.85 · 수 0.70 · 사 0.55
        (왕=계절과 같은 오행, 상=계절이 생하는 오행, 휴=계절을 생한 오행,
         수=계절을 극하는 오행, 사=계절이 극하는 오행)
        · 지장간은 투간 ×1.20 · 개고 ×1.30 · 월지 소속 ×1.15 를 더 곱합니다.
   ④ 합·충의 묶임 — 인접 주(연-월·월-일·일-시) 1.0, 원격 0.6 계수
        · 합이 성립한 지지의 작용력 ×0.60 (묶임)
        · 충이 성립한 지지의 작용력 ×0.85 (동요) — 四庫면 개고로 지장간 ×1.30
   ⑤ 힘 지수 = Σ(작용계수 × 자리계수 × 성쇠계수) ÷ Σ(자리계수)
        +0.12 초과 신강 · −0.12 미만 신약 · 그 사이 중화
        100점 환산 = 50 + 지수×50 (일간 힘의 균형 눈금)
   ⑥ 대운·세운·월운을 얹을 때
        대운 천간 0.85 · 대운 지지 1.00 · 세운 천간 0.70 · 세운 지지 0.80 ·
        월운 천간 0.55 · 월운 지지 0.65 의 자리계수로 같은 식에 더합니다.
        계절은 대운 지지가 30%, 세운 지지가 15% 비중으로 원국 계절에 겹칩니다
        (성쇠계수 = 원국성쇠×(1−w) + 운성쇠×w).
   ⑦ 종격(從格) — 개수 세기가 아니라 조력/소모의 비율과 뿌리로 판정
        종강(从强): 지수 ≥ +0.55 이고 소모(식상·재성·관성) 지수가 조력의 30% 미만
        종약(从弱): 지수 ≤ −0.55 이고 조력(비겁·인성) 지수가 소모의 20% 미만
        진종: 지지 지장간에 일간을 돕는 글자(비겁·인성)가 하나도 없고 월령도 못 얻음
        가종: 그 글자가 1~2개 남아 '종하는 척' — 운에서 뿌리를 만나면 깨짐
        용신 — 종왕·종강은 비겁·인성, 종재는 재성, 종관은 관성, 종아는 식상.
               희신은 용신을 생하는 오행, 기신은 일간을 돕는(약종) 또는 극하는(강종) 오행.
   ═══════════════════════════════════════════════════════════════════════ */

var SR_W = {0: 0.40, 1: 0.35, 2: 0.90, 3: 1.00, 5: 1.10, 6: 0.85, 7: 0.55};
var SR_POSN = {0: '년간', 1: '년지', 2: '월간', 3: '월지', 5: '일지', 6: '시간', 7: '시지'};
var SR_SHIN = {왕: 1.40, 상: 1.20, 휴: 0.85, 수: 0.70, 사: 0.55};
var SR_HIDW = [0.30, 0.15, 0.08];      /* 정기 · 중기 · 여기 */

function srShinOf(seasonEl, el){ return null; }
function srKindOf(ilEl, el){ return null; }
/* 인접 주 — 연(0)·월(1)·일(2)·시(3) 기둥 사이의 거리. 같은 기둥(同柱)은 1.0 */
function srNear(p1, p2){ return (p1 === p2) ? 1.0 : (Math.abs(p1 - p2) === 1 ? 1.0 : 0.6); }

function srEngine(calc, e, opt){ return null; }
function srScore(E){
  var sumW = 0, sumC = 0, supC = 0, drainC = 0, supW = 0, drainW = 0;
  var add = function(w, c){
    sumW += w; sumC += c * w;
    if(c > 0){ supC += c * w; supW += w; } else { drainC += c * w; drainW += w; }
  };
  E.chars.forEach(function(c){ add(c.w, c.c * c.f); });
  E.hidden.forEach(function(x){ add(x.w, x.c * x.f); });
  E.sumW = sumW; E.sumC = sumC;
  E.index = (sumW > 0) ? (sumC / sumW) : 0;
  E.sup = supC; E.drain = drainC;
  E.label = (E.index > 0.18) ? '신강' : (E.index < -0.18 ? '신약' : '중화');
  E.edge = (Math.abs(E.index) >= 0.12 && Math.abs(E.index) <= 0.26);
  E.score100 = Math.round(50 + E.index * 50);
  return E;
}
/* 지장간 목록을 성쇠 순으로 — 영역별 풀이에 쓰는 '숨은 글자' 통계 */
function srHiddenStat(E){
  var out = {비겁: [], 식상: [], 재성: [], 관성: [], 인성: []};
  E.hidden.forEach(function(x){ if(out[x.grp]) out[x.grp].push(x); });
  out.strong = E.hidden.slice().sort(function(a, b){ return b.f * b.w - a.f * a.w; });
  return out;
}

/* ── 종격 판정 ──────────────────────────────────────────────────────── */
function srJonggyeok(E, calc){ return null; }

/* ── 관계도 — 일간 가운데, 7자가 방사형 ─────────────────────────────── */
function srRelMapHTML(E){
  if(!E) return '';
  var W = 360, H = 340, cx = 180, cy = 178;
  var slots = [
    {pos: 2, ang: 90, r: 74},    /* 월간 — 위 */
    {pos: 5, ang: 270, r: 74},   /* 일지 — 아래 */
    {pos: 6, ang: 0, r: 74},     /* 시간 — 오른쪽 */
    {pos: 3, ang: 150, r: 140},  /* 월지 — 왼쪽 위 */
    {pos: 0, ang: 196, r: 140},  /* 년간 — 왼쪽 */
    {pos: 1, ang: 236, r: 140},  /* 년지 — 왼쪽 아래 */
    {pos: 7, ang: 320, r: 140}   /* 시지 — 오른쪽 아래 */
  ];
  var col = {생아: '#2b8a6e', 비화: '#1a6785', 설기: '#946310', 아극: '#a1441d', 극아: '#8b1e3f'};
  var svg = '<svg class="sr-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일간 중심 관계도">';
  var nodes = [];
  slots.forEach(function(s){
    var c = null;
    for(var i = 0; i < E.chars.length; i++){ if(E.chars[i].pos === s.pos) c = E.chars[i]; }
    if(!c) return;
    var rad = s.ang * Math.PI / 180;
    var x = cx + s.r * Math.cos(rad), y = cy - s.r * Math.sin(rad);
    nodes.push({c: c, x: x, y: y});
  });
  nodes.forEach(function(n){
    var c = n.c, wid = Math.max(1.6, c.w * 5);
    svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + n.x.toFixed(1) + '" y2="' + n.y.toFixed(1) +
      '" stroke="' + (col[c.kind] || '#c9d3ce') + '" stroke-width="' + wid.toFixed(1) + '" stroke-opacity=".32" stroke-linecap="round"/>';
  });
  svg += '<circle cx="' + cx + '" cy="' + cy + '" r="34" fill="#e7f2ed" stroke="#2b8a6e" stroke-width="1.6"/>' +
    '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="20" font-weight="700" fill="#14624f">' + E.il + '</text>' +
    '<text x="' + cx + '" y="' + (cy + 15) + '" text-anchor="middle" font-size="10.5" fill="#4d5c54">' + OH_HAN[E.ilEl] + ' 일간</text>';
  nodes.forEach(function(n){
    var c = n.c;
    svg += '<circle cx="' + n.x.toFixed(1) + '" cy="' + n.y.toFixed(1) + '" r="21" fill="#fff" stroke="' + (col[c.kind] || '#c9d3ce') + '" stroke-width="1.4"/>' +
      '<text x="' + n.x.toFixed(1) + '" y="' + (n.y - 3).toFixed(1) + '" text-anchor="middle" font-size="15" font-weight="700" fill="#16241e">' + esc(c.g) + '</text>' +
      '<text x="' + n.x.toFixed(1) + '" y="' + (n.y + 12).toFixed(1) + '" text-anchor="middle" font-size="9.5" fill="#4d5c54">' + esc(c.sip || '') + '</text>' +
      '<text x="' + n.x.toFixed(1) + '" y="' + (n.y + (n.y > cy ? 34 : -26)).toFixed(1) + '" text-anchor="middle" font-size="9.5" fill="#7b8a82">' + esc(c.posName) + ' · ' + c.w.toFixed(2) + '</text>';
  });
  svg += '</svg>';
  return '<div class="sr-mapwrap">' + svg +
    '<div class="sr-maplegend">' +
    ['생아', '비화', '설기', '아극', '극아'].map(function(k){
      return '<span><i style="background:' + col[k] + '"></i>' + k + '</span>';
    }).join('') +
    '</div><div class="x11-hint">선의 굵기 = 일간에 대한 작용력(자리계수 × 성쇠). 가운데 <b>' + E.il + '</b>가 나, 둘레 7자가 사회·환경입니다. 안쪽 세 글자가 바로 옆(월간·일지·시간), 바깥 네 글자가 월지·년지·시지입니다.</div></div>';
}

/* ── 가종(假從)의 대운 반격 3분기 ────────────────────────────────────
   [규칙] 원국이 가종(뿌리 1~2개 남음)일 때, 대운마다 셋으로 나눕니다.
     · 순응 길운 — 대운 오행이 종하는 편(용신·희신)과 같거나 비껴감
     · 반격 득세 — 기신(일간을 돕는 비겁·인성)이 들어왔는데,
          대운 지지가 그 오행에 통근(같은 오행 지지 또는 지장간)하고
          다시 계산한 힘 지수가 −0.05 이상으로 회복 → 억부 반격 성공(가종 해제)
     · 어설픈 반격 주의 — 기신이 떴으나 통근을 못하고, 지수가 −0.12보다
          낮게 남거나, 대운 지지가 원국 대세(월지)와 충을 맞아 뒤집히지 못함
   → 순응은 무탈, 득세는 그 10년에 판을 바꾸고, 어설픈 반격은 대세에 역습당합니다. */
function srJgTimeline(calc, e){ return null; }
function srJgBadge(status){
  var map = {gain: ['반격 득세', 'gain'], risk: ['어설픈 반격', 'risk'], ok: ['순응', 'ok'], mid: ['', '']};
  var m = map[status];
  return (m && m[0]) ? '<em class="sr-jgb ' + m[1] + '">' + m[0] + '</em>' : '';
}
/* 종격 배너(가종의 대운 3분기까지 함께) */
function srJgBannerHTML(calc, e, jg){
  if(!jg || !jg.on) return '';
  var h = '<div class="sr-jgbanner top"><b>' + esc(jg.kind) + ' — 이 사주는 종격으로 봅니다. 억부 용신 적용 주의</b>' +
    '<div class="k">' + jg.warn + '</div>' +
    '<div class="k">' + esc(jg.diff) + '</div>' +
    '<div class="k">' + jg.branches.map(function(b){ return '<b>' + esc(b.k) + '</b> ' + b.t; }).join(' · ') + '</div>';
  var tl = srJgTimeline(calc, e);
  if(tl && tl.rows && tl.rows.length){
    var gain = tl.rows.filter(function(r){ return r.status === 'gain'; });
    var risk = tl.rows.filter(function(r){ return r.status === 'risk'; });
    var ok = tl.rows.filter(function(r){ return r.status === 'ok'; });
    h += '<div class="k">대운 3분기 — ' +
      (ok.length ? '<b class="ok">순응 길운</b> ' + ok.map(function(r){ return r.s + '(' + r.age + '~' + (r.age + 9) + ')'; }).join(' · ') + ' / ' : '') +
      (gain.length ? '<b class="gain">반격 득세</b> ' + gain.map(function(r){ return r.s + '(' + r.age + '~' + (r.age + 9) + ')'; }).join(' · ') + ' / ' : '') +
      (risk.length ? '<b class="risk">어설픈 반격</b> ' + risk.map(function(r){ return r.s + '(' + r.age + '~' + (r.age + 9) + ')'; }).join(' · ') : '') + '</div>';
    if(risk.length){
      h += '<div class="k risk"><b>⚠ 어설픈 반격 — ' + risk.map(function(r){ return r.s + '(' + r.age + '~' + (r.age + 9) + '세)'; }).join('·') + '</b> : ' + esc(risk[0].why) + '</div>';
    }
  }
  h += '</div>';
  return h;
}

function srPowerHTML(calc, E, jg){ return null; }

/* ── 대운·세운·월운에 따른 동적 재산정 ──────────────────────────────── */
function srSim(calc, e, opt){ return null; }
function srSimHTML(calc, e){ return null; }


/* ═══════════════════════════════════════════════════════════════════════
   17차 — ☯ 사주 단일 정본 연동 (진단툴 전용 모듈)
   ═══════════════════════════════════════════════════════════════════════

   [왜 이 파일이 따로 있나]
   · 사주 단독 앱(work/saju)의 빌드 스크립트(_build/build.py)는 진단툴의
     dx11a·dx12a·dx12b 모듈과 index.html 을 원본으로 삼아 saju.js·index.html 을 만듭니다.
     그래서 dx12a.js 를 고치면 **사주 앱 화면까지 함께 바뀝니다**(빌드 패치가 깨지기도 합니다).
   · 그래서 진단툴에서만 필요한 17차 변경은 공유 모듈에 넣지 않고 여기에 모읍니다.
     이 파일은 join12.py 가 dx-app.js 의 12차 구간 **뒤에** 붙이므로, 같은 이름의
     함수 선언(srCalc · srFormValues)은 이 파일 것이 이깁니다(끝에 선언된 쪽이 이김).
     화면 함수(srChartHTML · srBasisHTML)는 선언을 바꾸지 않고 **감싸서** 덧붙입니다.
   · 사주 앱에는 이 파일이 들어가지 않으므로, 앱 화면·산식은 29차 그대로입니다.

   [하는 일]
   ① srCalc — 사주 앱 엔진(window.SajuEngine)을 먼저 쓰고, 못 읽을 때만 dx11a 고정 산식
   ② srFormValues — 여덟 글자 칸의 영문 로마자(K-사주)를 한글 간지로 바꿔 저장
   ③ srChartHTML 뒤 — K-사주 영문 표기 줄과 엔진 표지
   ④ srBasisHTML 의 ④ 용신 칸 — 적천수·궁통보감·자평진전 3축 표와 엔진 안내
   ═══════════════════════════════════════════════════════════════════════ */

/* ── 0. 이 모듈이 쓰는 스타일 — 진단툴 전용이라 코드에 함께 싣습니다 ─────────
   (index.html·app.html 의 CSS 는 사주 앱 빌드에도 그대로 들어가므로 건드리지 않습니다) */
var SR17_CSS = '<style>' +
  '.sr-eng{display:inline-block;font-size:10.5px;font-weight:700;border-radius:999px;padding:1px 7px;margin-left:6px;border:1px solid #a9dcc2;background:#effaf3;color:#14624f;vertical-align:middle}' +
  '.sr-ax3{width:100%;border-collapse:collapse;margin:4px 0 8px;font-size:11.5px;line-height:1.6}' +
  '.sr-ax3 th{width:84px;text-align:left;vertical-align:top;padding:6px 6px 6px 0;border-top:1px solid var(--line2);font-size:11.5px;color:var(--ink)}' +
  '.sr-ax3 th em{display:block;font-style:normal;font-weight:600;font-size:9.5px;color:var(--ink3)}' +
  '.sr-ax3 td{padding:6px 0;border-top:1px solid var(--line2);color:var(--ink2);vertical-align:top}' +
  '.sr-rom{background:var(--soft2);border-radius:8px;padding:5px 8px}' +
  '.sm-tx-hd{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:3px;flex-wrap:wrap}' +
  '.sm-tx-hd b{font-size:12px}.sm-tx-hd span{font-size:10.5px;color:var(--ink3);font-weight:600}' +
  '.sm-tx-l{font-size:11.5px;line-height:1.55;color:var(--ink2);margin-top:3px}' +
  '.sm-tx-l i{display:inline-block;font-style:normal;font-weight:800;font-size:10px;color:var(--brand);background:#fff;border:1px solid var(--line);border-radius:5px;padding:0 4px;margin-right:5px}' +
  '.sm-tx-l b{color:var(--ink)}.sm-tx-n{font-size:10.5px;color:var(--ink3);margin-top:5px}' +
  '.tx-saju{margin-top:7px;font-size:11.5px;line-height:1.55;color:var(--ink2);background:var(--soft2);border-radius:8px;padding:5px 8px}' +
  '.tx-saju b{color:var(--brand);font-size:11px;margin-right:4px}' +
  '</style>';

/* ── ① 계산 — 사주 단독 앱(단일 정본) 엔진을 먼저 ─────────────────────── */
function srCalc(e, hourOverride){ return null; }

/* 엔진 표지 — 「☯ 사주 앱 엔진 · 표지 50fbdc7a」 */
function srEngLabel(){ return null; }

/* K-사주 표준(한국어 로마자) — 사주 앱 29차와 같은 표기로 여덟 글자를 적습니다 */
function srRoman(sj){ return null; }

/* ── ② 저장 — 영문 여덟 글자도 읽습니다 ─────────────────────────────────── */
function srFormValues(){ return null; }

/* ── ③④ 화면 — 공유 모듈(dx12a)의 srChartHTML·srBasisHTML 을 진단툴용으로 ─────
   dx12a.js 는 사주 앱 빌드의 원본이기도 해서 고칠 수 없습니다(앱 화면이 함께 바뀝니다).
   그래서 17차에 필요한 부분만 여기서 다시 정의합니다 — 뒤에 선언된 쪽이 이깁니다. */
function srAxesTableHTML(calc, ys){
  var sj = calc.sj, ilgan = sj.ilgan;
  var ilEl = GAN_OH[ilgan];
  var gise = ys.gise ? ('기세 — 일간 ' + GAN[ilgan] + '(' + OH_HAN[ilEl] + ')' +
    (ys.gise.season ? ' · 월령 <b>' + esc(ys.gise.season) + '</b>' + (ys.gise.season === '왕' || ys.gise.season === '상' ? ' 득령(得令)' : ' 실령(失令)') : '') +
    ' · 힘 지수 <b>' + ys.gise.score + '</b> → <b>' + esc(ys.gise.label) + '</b>') : '';
  var rows = [];
  rows.push('<tr><th>① 적천수<br><em>병약·통관·기세</em></th><td>' + (ys.byung
    ? '<b>병(病)</b> — ' + esc(ys.byung.why) + '. <b>약(藥)</b> — 통관 <b>' + ys.yak.oh + '(' + (OH_HAN[ys.yak.oh] || '') + ')</b>' +
      (ys.yak.n ? '(원국 ' + ys.yak.n + '개)' : '(원국에 없음)') + '. ' + (gise ? gise + '.' : '')
    : '강한 두 오행이 상극으로 맞서지 않아 통관할 자리가 없습니다 — 병약보다 억부·격국으로 봅니다. ' + (gise ? gise + '.' : '')) + '</td></tr>');
  rows.push('<tr><th>② 궁통보감<br><em>계절 조후</em></th><td>' + (ys.johu
    ? '조후 약재 <b>' + esc(ys.johu.g) + '(' + OH_HAN[ys.johu.oh] + ' · ' + esc(ys.johu.why) + ')</b>' +
      (ys.johu.name ? ', 시급도 <b>' + esc(ys.johu.name) + '</b>' : '') +
      (ys.johu.oh === ys.yong ? ' — 주용신과 같은 오행이라 조후와 격을 한 번에 채웁니다.'
        : ' — 주용신(' + (ys.yong || '—') + ')과 다른 오행이라 조후 희신 축으로 따로 둡니다.') +
      (ys.johu.limited ? ' <b>' + esc(ys.johu.limitWhy) + '</b>' : '')
    : '이 달 조문에서 조후 약재가 잡히지 않아 계절 조후는 크게 작용하지 않습니다.') + '</td></tr>');
  rows.push('<tr><th>③ 자평진전<br><em>격국·상신</em></th><td>' + (ys.sangsin
    ? '격국 <b>' + esc(ys.sangsin.name) + '</b> — 상신은 <b>' + esc(ys.sangsin.need) + '(' + (OH_HAN[ys.sangsin.oh] || '') + ')</b>, ' +
      esc(ys.sangsin.where || '') + ' → <b>' + esc(ys.sangsin.lvl) + '</b>. ' + esc(ys.sangsin.why || '')
    : '월령에서 격국을 잡지 못해 상신 판정을 건너뜁니다.') + '</td></tr>');
  var h = SR17_CSS + '<div class="sr-sub2">3축 — 적천수 · 궁통보감 · 자평진전 <span class="sr-eng">' + srEngLabel() + '</span></div>';
  h += '<table class="sr-ax3">' + rows.join('') + '</table>';
  h += '<div class="x11-hint">사주 단독 앱과 같은 엔진이 낸 그대로입니다 — 사주 앱 「자세히 보기 · 3대 고전」과 같은 답입니다.</div>';
  return h;
}

function srBasisHTML(calc, e){ return null; }

/* ③ 명식표 뒤 — K-사주 영문 표기 줄 (공유 모듈은 그대로 두고 여기서 감쌉니다) */
(function(){
  var chartBase = srChartHTML;
  srChartHTML = function(calc, e){
    var h = chartBase(calc, e);
    try{
      if(calc && calc.sj && calc.__eng === 'saju'){
        var rom = srRoman(calc.sj);
        if(rom) h += SR17_CSS + '<div class="x11-hint sr-rom">영문 표기(K-사주 표준) — <b>' + esc(rom) + '</b> · 寅은 음(陰)의 Yin과 헷갈리지 않게 <b>In</b>으로 적습니다. <span class="sr-eng">' + srEngLabel() + '</span></div>';
      } else if(calc && calc.sj){
        h += '<div class="notice warn" style="margin-top:8px">사주 앱 엔진을 읽지 못해 <b>진단툴 고정 산식(안전망)</b>으로 계산했습니다 — <code>python3 _build/sync_saju.py</code> 로 엔진을 다시 넣어 주십시오.</div>';
      }
    }catch(err){}
    return h;
  };
})();

/* ═══════════════════════════════════════════════════════════════
   14차 — 대화형 질문 스레드 · 복귀 버튼 · 가로 보기 이벤트
   ═══════════════════════════════════════════════════════════════ */
/* ↑ 목록으로 / ↑ 분류표로 — 스크롤 없이 한 번에 돌아옵니다 */
function goTop(smooth){
  var tgt = document.getElementById('qc-card') || document.querySelector('.wrap');
  if(!tgt) return;
  try{ tgt.scrollIntoView({behavior: smooth === false ? 'auto' : 'smooth', block:'start'}); }
  catch(e){ tgt.scrollIntoView(); }
  var box = document.getElementById('qc-text');
  if(box){ try{ box.focus({preventScroll:true}); }catch(e){} }
}
function flashEl(el){
  if(!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  setTimeout(function(){ try{ el.classList.remove('flash'); }catch(e){} }, 1400);
}
function syncBackFab(){
  var f = document.getElementById('back-fab');
  if(!f) return;
  var se = document.scrollingElement || document.documentElement;
  var y = Math.max(window.pageYOffset || 0, se ? (se.scrollTop || 0) : 0, document.body ? (document.body.scrollTop || 0) : 0);
  if(y > 420) f.classList.add('on'); else f.classList.remove('on');
}
document.addEventListener('scroll', syncBackFab, {passive:true, capture:true});
/* ↔ 가로 보기 — 앱이 화면을 돌리지 못하는 웹뷰(피클 미니앱)에서 한 손으로 전환 */
function rotSet(on){
  try{ document.documentElement.classList.toggle('force-land', !!on); }catch(e){}
  try{ localStorage.setItem('gaonjari_dx_force_land', on ? '1' : '0'); }catch(e){}
  var b = document.getElementById('btn-rot');
  if(b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  setTimeout(function(){ try{ syncBackFab(); }catch(e){} }, 120);
}
function rotSync(){
  var on = false;
  try{ on = localStorage.getItem('gaonjari_dx_force_land') === '1'; }catch(e){}
  if(on){
    try{ document.documentElement.classList.add('force-land'); }catch(e){}
    var b = document.getElementById('btn-rot');
    if(b) b.setAttribute('aria-pressed', 'true');
  }
}
document.addEventListener('click', function(ev){
  var g;
  /* 15차 — 처방 질문 카드 · 내 고유처방 등록 폼 */
  if((g = ev.target.closest('[data-rxq-open]'))){
    var rq0 = QT.turns.filter(function(x){ return x.id === g.getAttribute('data-rxq-open'); })[0];
    if(rq0){
      rq0.rxOpen = true; rq0.rxKind = rq0.rxKind || 'rx';
      renderPanels();
      setTimeout(function(){ var el0 = document.getElementById('rxq-rx-' + rq0.id) || document.getElementById('rxq-herbs-' + rq0.id); if(el0){ try{ el0.focus({preventScroll:true}); }catch(e){} } }, 40);
    }
    return;
  }
  if((g = ev.target.closest('[data-rxq-kind]'))){
    var rq1 = QT.turns.filter(function(x){ return x.id === g.getAttribute('data-rxq-turn'); })[0];
    if(rq1){
      rq1.rxKind = (g.getAttribute('data-rxq-kind') === 'herb') ? 'herb' : 'rx';
      renderPanels();
      setTimeout(function(){ var el1 = document.getElementById('rxq-rx-' + rq1.id) || document.getElementById('rxq-herbs-' + rq1.id); if(el1){ try{ el1.focus({preventScroll:true}); }catch(e){} } }, 40);
    }
    return;
  }
  if((g = ev.target.closest('[data-rxq-save]'))){ rxqRegister(g.getAttribute('data-rxq-save')); return; }
  if((g = ev.target.closest('[data-rxq-cancel]'))){
    var rq2 = QT.turns.filter(function(x){ return x.id === g.getAttribute('data-rxq-cancel'); })[0];
    if(rq2){ rq2.rxOpen = false; renderPanels(); }
    return;
  }
  if((g = ev.target.closest('[data-rxq-add]'))){ rxqAdd(g.getAttribute('data-rxq-add')); return; }
  if((g = ev.target.closest('#qc-go'))){ qcAsk(); return; }
  if(ev.target.closest('[id="back-fab"]') || ev.target.closest('[data-back-top]')){ goTop(true); return; }
  if(ev.target.closest('#btn-rot')){ rotSet(!document.documentElement.classList.contains('force-land')); return; }
  if((g = ev.target.closest('[data-sec-back]'))){
    var sn = g.getAttribute('data-sec-back');
    var sec = document.getElementById('sec-dx' + sn);
    if(sec) sec.open = false;
    /* 접히면서 문서 높이가 줄어든 뒤에 올라가야 질문창이 화면 맨 위에 옵니다.
       한 번에 올려 주어야 문서가 길 때도 부드러운 스크롤이 중간에 멈추지 않습니다(2026-12-04) */
    if(window.requestAnimationFrame) requestAnimationFrame(function(){ goTop(false); });
    else goTop(false);
    return;
  }
  if(ev.target.closest('[data-hab-back]')){
    var gridd = document.getElementById('hab-grid');
    if(gridd){ try{ gridd.scrollIntoView({behavior:'smooth', block:'start'}); }catch(e){ gridd.scrollIntoView(); } flashEl(gridd); }
    return;
  }
  if((g = ev.target.closest('[data-qt-ex]'))){
    var exb = document.getElementById('qc-text');
    if(exb){ exb.value = g.getAttribute('data-qt-ex'); try{ exb.focus({preventScroll:true}); }catch(e){} }
    return;
  }
  if((g = ev.target.closest('[data-qt-clear]'))){
    var want = g.getAttribute('data-qt-clear') === '1';
    if(want && QC.clearAt){ QT = {v:2, turns:[], saved:''}; QC.clearAt = 0; qtSave(); renderPanels(); toast('대화를 지우고 새로 시작합니다'); return; }
    QC.clearAt = want ? Date.now() : 0;
    renderPanels();
    return;
  }
  if((g = ev.target.closest('[data-qt-rec]'))){ qtRecordTurn(g.getAttribute('data-qt-rec')); return; }
  if((g = ev.target.closest('[data-qt-grec]'))){ qtRecordGroup(parseInt(g.getAttribute('data-qt-grec'),10)); return; }
  if((g = ev.target.closest('[data-qt-again]'))){
    var t2 = QT.turns.filter(function(x){ return x.id === g.getAttribute('data-qt-again'); })[0];
    var tb = document.getElementById('qc-text');
    if(tb){ if(t2 && t2.who) tb.value = t2.who + ' '; try{ tb.focus({preventScroll:true}); }catch(e){} }
    toast('이어서 적으십시오 — 같은 환자로 이어집니다');
    return;
  }
  if((g = ev.target.closest('[data-qt-nara]'))){
    var nt = g.getAttribute('data-qt-nara');
    var done = function(){ toast('복사했습니다 — 나래에게 붙여 넣으십시오'); };
    if(navigator.clipboard) navigator.clipboard.writeText(nt).then(done).catch(function(){ fallbackCopy(nt); done(); });
    else { fallbackCopy(nt); done(); }
    return;
  }
  if((g = ev.target.closest('[data-qt-sex]'))){
    var ix = parseInt(g.getAttribute('data-qt-g'),10), sv = g.getAttribute('data-qt-sex');
    QT_SEX[ix] = (QT_SEX[ix] === sv) ? '' : sv;
    var par = g.parentElement;
    if(par) Array.prototype.forEach.call(par.querySelectorAll('[data-qt-sex]'), function(x){
      x.setAttribute('aria-pressed', x.getAttribute('data-qt-sex') === QT_SEX[ix] ? 'true' : 'false');
    });
    return;
  }
  if((g = ev.target.closest('[data-qt-namego]'))){
    var nx2 = parseInt(g.getAttribute('data-qt-namego'),10);
    var inp = document.getElementById('qt-name-' + nx2);
    var nm = String(inp ? inp.value : '').trim();
    if(!nm){ toast('이름을 적어 주십시오'); if(inp) inp.focus(); return; }
    var gs0 = qtGroups().filter(function(x){ return x.ix === nx2; })[0];
    if(gs0) gs0.turns.forEach(function(x){ x.who = nm; x.pid = ''; });
    qtSave(); renderPanels();
    toast(nm + ' — 이름을 붙였습니다');
    return;
  }
  if((g = ev.target.closest('[data-qt-setpid]'))){
    var ix2 = parseInt(g.getAttribute('data-qt-g'),10), pid2 = g.getAttribute('data-qt-setpid');
    var gs2 = qtGroups().filter(function(x){ return x.ix === ix2; })[0];
    if(gs2) gs2.turns.forEach(function(x){ x.pid = pid2; });
    qtSave(); renderPanels();
    return;
  }
  if((g = ev.target.closest('[data-qc-open]'))){
    var op = findPat(g.getAttribute('data-qc-open'));
    if(op){ PAT_Q = op.name; setMode('patients'); }
    return;
  }
  if((g = ev.target.closest('[data-sm-cal]'))){
    S.pt._smCal = g.getAttribute('data-sm-cal');
    g.parentElement.querySelectorAll('[data-sm-cal]').forEach(function(x){
      x.setAttribute('aria-pressed', x.getAttribute('data-sm-cal') === S.pt._smCal ? 'true' : 'false');
    });
    return;
  }
  if(ev.target.closest('[data-sm-apply]')){ smApplyBirth(); return; }
  if(ev.target.closest('[data-sm-full]')){
    QC.openFull = !QC.openFull;
    renderPanels();
    if(QC.openFull){ var full = document.getElementById('sm-full'); if(full){ try{ full.scrollIntoView({behavior:'smooth', block:'start'}); }catch(e){} } }
    return;
  }
  if((g = ev.target.closest('[data-visit-load]'))){ visitLoad(g.getAttribute('data-pid'), g.getAttribute('data-visit-load')); return; }
  if((g = ev.target.closest('[data-visit-save]'))){ visitSave(g.getAttribute('data-pid'), g.getAttribute('data-visit-save')); return; }
  if((g = ev.target.closest('[data-visit-del]'))){ visitDelete(g.getAttribute('data-pid'), g.getAttribute('data-visit-del'), g); return; }
  if(ev.target.closest('[data-goto-results]')){
    var res = document.getElementById('results');
    if(res){ try{ res.scrollIntoView({behavior:'smooth', block:'start'}); }catch(e){ res.scrollIntoView(); } }
    return;
  }
  if(ev.target.closest('[data-hab-open]')){
    window.open('https://mujusang.github.io/habbang/', '_blank', 'noopener');
    toast('표준 합방기를 새 창으로 열었습니다');
    return;
  }
});
document.addEventListener('keydown', function(ev){
  if(ev.target && ev.target.id === 'qc-text' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing){
    ev.preventDefault(); qcAsk();
  }
});
/* 대화 답변의 처방 체크 — 턴(환자)별로 고른 처방을 기억합니다 */
document.addEventListener('change', function(ev){
  var c = ev.target;
  if(!c || !c.getAttribute) return;
  var n = c.getAttribute('data-qt-rx') || c.getAttribute('data-qt-grx');
  var tid = c.getAttribute('data-qt-turn');
  if(!n || !tid) return;
  var t = QT.turns.filter(function(x){ return x.id === tid; })[0];
  if(!t) return;
  t.sel = t.sel || [];
  var i = t.sel.indexOf(n);
  if(c.checked && i < 0) t.sel.push(n);
  if(!c.checked && i >= 0) t.sel.splice(i, 1);
  qtSave();
  /* 같은 턴의 다른 자리(답변·환자 패널) 체크도 맞춰 칠합니다 */
  document.querySelectorAll('[data-qt-turn="' + tid + '"]').forEach(function(x){
    var nn = x.getAttribute('data-qt-rx') || x.getAttribute('data-qt-grx');
    if(nn) x.checked = t.sel.indexOf(nn) >= 0;
  });
});
function resFootHTML(){
  return '<div class="res-foot"><button type="button" class="btn mini" data-back-top="1">↑ 질문창 — 환자별 분류표로</button></div>';
}

/* ☯ 사주 모듈 연결 — 진단툴 본체 함수는 env 로만 건네고, 사주 화면은 saju-mod.js 가 맡습니다 */
window.SajuMod = (typeof window.SajuModFactory === 'function')
  ? window.SajuModFactory({
      calc: function(ctx){ return x11CtxRun(ctx, function(){ return x11Calc(); }); },
      fresh: x11Fresh, esc: esc,
      GAN: GAN, GANH: (typeof GANH !== 'undefined' ? GANH : []), JI: JI,
      OH_HAN: OH_HAN, GAN_OH: GAN_OH,
      judge: x11Judge, seun: x11Seun, solarShort: x11SolarShort, pad: x11Pad,
      ageFromBirth: ageFromBirth,
      engine: (window.SajuEngine && window.SajuEngine.calc) ? window.SajuEngine : null
    })
  : { version:'off', brief:function(){ return {ok:false, reason:'off'}; }, cardHTML:function(){ return '<div class="sm-empty">사주 모듈을 불러오지 못했습니다.</div>'; } };

/* ═══════════════════════════════════════════════════════════════════════
   앞문 다리 — 브라우저는 입력만 들고, 판정·처방·합방·지식 화면은 서울 서버가
   만들어 줍니다(functions/dx). 이 파일은 원본 dx-app.js 안쪽에 붙습니다.
   ═══════════════════════════════════════════════════════════════════════ */
console.log('[dx] bridge start', typeof renderPanels, typeof S);
var DXAPI = {
  url: window.__DX_API || 'https://tygoqtirwodclwdnyfaw.supabase.co/functions/v1/dx',
  token: '',
  mini: !!window.__GAON_DX_MINI,
  role: '',
  seq: 0,
  ready: false,
  busy: 0,
  timer: 0,
  sv: 0
};
try { DXAPI.token = localStorage.getItem('gaonjari_dx_token_v1') || ''; } catch (e) {}

function dxUrl() { return DXAPI.mini ? 'api/dx' : DXAPI.url; }

/* Supabase 함수 문지기(verify_jwt)를 지나는 공개 키 — 앱에 넣어도 되는 키입니다 */
var DX_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR5Z29xdGlyd29kY2x3ZG55ZmF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMjE2ODgsImV4cCI6MjExMTg5NzY4OH0.VM9iyzUWnbA4oTAc_wBpgUtYV1e4ph-zdME3ECsSXII';

function dxHeaders() {
  var h = { 'Content-Type': 'application/json' };
  if (!DXAPI.mini) { h['apikey'] = DX_ANON; h['Authorization'] = 'Bearer ' + DX_ANON; }
  if (DXAPI.token) h['x-dx-token'] = DXAPI.token;
  if (window.__DX_MINI_KEY) h['x-dx-key'] = window.__DX_MINI_KEY;
  return h;
}

function dxPost(body, cb, fail, ms) {
  var ctl = (window.AbortController) ? new AbortController() : null;
  var to = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 20000);
  fetch(dxUrl(), { method: 'POST', headers: dxHeaders(), body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined })
    .then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); })
    .then(function (j) { clearTimeout(to); if (j && j.ok) { cb(j); } else { (fail || dxFail)(j); } })
    .catch(function (e) { clearTimeout(to); (fail || dxFail)({ ok: false, error: { code: 'net', message: String(e && e.message || e) } }); });
}

function dxFail(j) {
  var code = (j && j.error && j.error.code) || 'error';
  if (code === 'locked') { window.__dxLocked && window.__dxLocked(); return; }
  if (code === 'rate_limited') { toast('잠시 뒤에 다시 시도해 주십시오.'); return; }
  toast('서울 서버에 잇지 못했습니다 — 인터넷을 확인하고 다시 시도해 주십시오.');
  var box = document.getElementById('results');
  if (box && !box.innerHTML) box.innerHTML = '<div class="res"><div class="notice warn">서버에 이어지지 않았습니다. 잠시 뒤 다시 시도해 주십시오.</div></div>';
}

/* 보낼 때 사진(주소가 긴 dataURL)은 뺍니다 — 입력 상태만 갑니다 */
function dxSession() {
  var s = S;
  var keepPhoto = s.meta && s.meta.photo;
  if (keepPhoto) { try { s.meta.photo = null; } catch (e2) {} }
  var out = {
    S: s,
    SR: { list: SR.list, sel: SR.sel, cmp: SR.cmp, q: SR.q, rel: SR.rel, view: SR.view, edit: SR.edit,
      dw: SR.dw, seun: SR.seun, month: SR.month, form: SR.form },
    CUS: CUS,
    CUS_ON: CUS_ON,
    QT: { turns: QT.turns },
    TRK: TRK,
    dict: { q: DICT_Q, fam: DICT_FAM },
    qc: { txt: QC.txt, openFull: QC.openFull },
    cusUI: CUS_UI,
    pat: (PS && PS.list ? PS.list.slice(0, 300).map(function (p) {
      var lv = null; try { var l = latestVisit(p); lv = l ? l.at : ''; } catch (e) {}
      return { id: p.id, name: p.name, sex: p.sex || '', birth: p.birth || '', realBirth: p.realBirth || '',
        rrn6: p.rrn6 || '', phone: p.phone || '', lv: lv || '', nv: (p.visits || []).length };
    }) : [])
  };
  if (keepPhoto) { try { s.meta.photo = keepPhoto; } catch (e3) {} }
  return out;
}

function dxAdopt(r) {
  if (!r || !r.session) return;
  var ses = r.session;
  var keepPhoto = S.meta && S.meta.photo;
  var keepPat = S.meta && S.meta.patientId;
  var keepBirth = S.pt && (S.pt._birthTyped || S.pt._newsex || S.pt._newcal || S.pt._newblood || S.pt._newpreg || S.pt._smCal);
  S = ses.S;
  if (keepPhoto) S.meta.photo = keepPhoto;
  if (keepPat) S.meta.patientId = keepPat;
  if (keepBirth) { ['_birthTyped', '_newsex', '_newcal', '_newblood', '_newpreg', '_smCal'].forEach(function (k) { if (keepBirth === S.pt._birthTyped && k === '_birthTyped') S.pt[k] = keepBirth; }); }
  var prevSrJson = JSON.stringify(SR.list || []);
  var prevCusJson = JSON.stringify(CUS.list || []);
  var prevQtJson = JSON.stringify(QT.turns || []);
  var sr = ses.SR;
  SR.list = sr.list; SR.sel = sr.sel; SR.cmp = sr.cmp; SR.q = sr.q; SR.rel = sr.rel;
  SR.view = sr.view; SR.edit = sr.edit; SR.dw = sr.dw; SR.seun = sr.seun; SR.month = sr.month;
  if (sr.form) SR.form = sr.form;
  SR.loaded = true;
  if (ses.CUS) {
    CUS.list = ses.CUS.list;
    if (JSON.stringify(CUS.list || []) !== prevCusJson) dxSaveCUS();
  }
  if (ses.SR && JSON.stringify(SR.list || []) !== prevSrJson) dxSaveSR();
  if (ses.CUS_ON) { Object.keys(CUS_ON).forEach(function (k) { delete CUS_ON[k]; }); Object.assign(CUS_ON, ses.CUS_ON); }
  if (ses.QT) {
    QT.turns = ses.QT.turns;
    if (JSON.stringify(QT.turns || []) !== prevQtJson) { try { qtSave(); } catch (e) {} }
  }
  if (ses.TRK) { TRK.mode = ses.TRK.mode === 'pub' ? 'pub' : 'personal'; dxPaintTrkLabel(); }
  if (ses.dict) {
    /* 지금 처방 사전 검색칸을 치고 있으면 서버가 돌려준 옛 검색어로 덮지 않습니다 */
    if (!dxDictTyping()) { DICT_Q = ses.dict.q || ''; DICT_FAM = ses.dict.fam || '전체'; }
  }
  if (ses.qc) { QC.txt = ses.qc.txt || ''; QC.openFull = !!ses.qc.openFull; }
  if (ses.cusUI !== undefined) CUS_UI = ses.cusUI;
  window.__DX_LAST = r.meta || window.__DX_LAST;
  if (r.meta && r.meta.rx) window.__DX_LAST_RX = r.meta.rx;
}

/* 서버가 준 판정 요약 — 환자 기록 저장이 씁니다(클라이언트에 규칙 없음) */
function __dxLastAssess() {
  var m = window.__DX_LAST || {};
  var list = (m.rx || []).map(function (r) {
    return { n: r.n, eff: r.eff || 0, p: r.p || 0, f: { han: r.han || '', yuk: r.yuk || '' }, why: [] };
  });
  return { any: !!m.any, list: list, yukSorted: m.yuk && m.yuk.length ? m.yuk : [['', 0]],
    heosil: m.heosil || '', flags: m.flags || {}, sihoWarn: !!m.sihoWarn, traps: [] };
}
window.__dxLastAssess = __dxLastAssess;
window.__dxS = function () { return S; };
/* 상용방 약재 파싱은 서버 몫 — 화면 코드가 null 을 받지 않게 빈 결과를 돌려줍니다 */
cusHerbParse = function () { return { herbs: {}, order: [], bad: [] }; };
/* 서버 몫 함수가 화면 코드에서 불려도 null 로 터지지 않게 — 빈 결과를 돌려줍니다 */
try { habRxApply = function () { return { added: 0, bad: [] }; }; } catch (e) {}
try { habRxResolve = function () { return null; }; } catch (e) {}
try { rxqParse = function () { return null; }; } catch (e) {}
try { habAskNames = function () { return []; }; } catch (e) {}
cusHerbSet = function () { return {}; };
window.__dxMeta = function () { return window.__DX_LAST; };

function dxScrollKeep() {
  var y = window.scrollY || 0;
  var det = [];
  document.querySelectorAll('#panel-' + S.meta.mode + ' details').forEach(function (d, i) { det.push(!!d.open); });
  return { y: y, det: det };
}
function dxScrollBack(k) {
  if (!k) return;
  var list = document.querySelectorAll('#panel-' + S.meta.mode + ' details');
  k.det.forEach(function (v, i) { if (list[i] && list[i].open !== v) list[i].open = v; });
  try { window.scrollTo(0, k.y); } catch (e) {}
}

function dxKeepInputs() {
  var box = document.getElementById('results');
  var out = {};
  if (!box) return out;
  box.querySelectorAll('input, textarea, select').forEach(function (el) {
    if (!el.id) return;
    var v = el.value;
    var attr = el.getAttribute('value');
    if (v !== null && v !== '' && String(v) !== String(attr === null ? '' : attr)) out[el.id] = v;
  });
  return out;
}
function dxRestoreInputs(snap) {
  var box = document.getElementById('results');
  if (!box) return;
  Object.keys(snap || {}).forEach(function (id) {
    var el = document.getElementById(id);
    if (el && el.value !== snap[id]) el.value = snap[id];
  });
}

function dxDictTyping() {
  try {
    var q = document.getElementById('dict-q');
    return !!(q && document.activeElement === q);
  } catch (e) { return false; }
}
/* 처방 사전 머리의 '255방 찾음…' — 검색 결과에 맞춰 실제 건수로 고칩니다.
   서버는 목록(dict-list)만 내려주고 이 글자는 첫 화면 것이라 그대로 남아 있었습니다.
   검색어가 비면 서버가 준 첫 글자(전체 255방)로 돌립니다. */
var DX_DICT_LEG = '';
function dxDictCount() {
  var lg = document.querySelector('#panel-dict .card .legend');
  if (!lg) return;
  if (!DX_DICT_LEG) DX_DICT_LEG = String(lg.textContent || '');
  var q = String(DICT_Q || '').trim();
  if (!q) { if (DX_DICT_LEG) lg.textContent = DX_DICT_LEG; return; }
  var box = document.getElementById('dict-list');
  var n = box ? box.querySelectorAll('article.dict-card').length : 0;
  lg.textContent = n === 0
    ? '찾는 처방이 없습니다 — 처방명·증상 말을 바꿔 다시 검색해 보십시오'
    : (n >= 80 ? '80방 넘게 찾음 — 앞 80방만 표시, 검색으로 좁히십시오' : n + '방 찾음');
}

function dxApply(r) {
  if (r.panel) {
    var el = document.getElementById('panel-' + r.panel.tab);
    if (el) el.innerHTML = r.panel.html;
    if (r.panel.tab === 'dict') { DX_DICT_LEG = ''; dxDictCount(); }
  }
  if (r.results !== undefined) {
    var box = document.getElementById('results');
    var keepIn = dxKeepInputs();
    if (box) box.innerHTML = r.results;
    dxRestoreInputs(keepIn);
  }
  if (r.hab !== undefined) {
    var hb = document.getElementById('hab-result');
    if (hb) hb.innerHTML = r.hab;
  }
  if (r.list !== undefined) {
    var dl = document.getElementById('dict-list');
    if (dl) dl.innerHTML = r.list;
    var dq = document.getElementById('dict-q');
    /* 입력창을 서버 응답으로 되돌리지 않습니다 — 2026-12-08.
       두 번째 검색어를 치는 도중 앞 검색의 응답이 늦게 닿으면 dictq(옛 검색어)로
       입력창을 덮어써 글자가 지워졌습니다. 지금 치고 있는 칸이면 서버 값을 쓰지 않고,
       보낸 검색어(DICT_Q)와 서버가 돌려준 dictq 가 같을 때만 맞춥니다. */
    if (dq && r.dictq !== undefined && !dxDictTyping() && String(r.dictq) === String(DICT_Q)
        && dq.value !== String(r.dictq)) dq.value = String(r.dictq);
    dxDictCount();
  }
  if (r.bar) {
    var t = document.getElementById('mbar-title'), s2 = document.getElementById('mbar-sub');
    if (t && r.bar.title !== undefined) t.textContent = r.bar.title;
    if (s2 && r.bar.sub !== undefined) s2.textContent = r.bar.sub;
  }
  if (r.patch) {
    Object.keys(r.patch).forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.innerHTML = r.patch[id];
    });
  }
  if (r.toast) toast(r.toast);
  if (r.text && (r.__copy)) copyText(r.text);
  if (r.print) {
    var body = document.body;
    body.classList.add('hab-print');
    setTimeout(function () { try { window.print(); } catch (e) {} }, 80);
    setTimeout(function () { body.classList.remove('hab-print'); }, 8000);
  }
  if (r.out) {
    var o = document.getElementById('paste-out-f') || document.getElementById('paste-out-q') ||
      document.getElementById('smart-out-f') || document.getElementById('smart-out-q');
    if (o) o.innerHTML = r.out;
  }
}

function copyText(t) {
  if (!t) return;
  if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { toast('복사했습니다'); }).catch(function () { fallbackCopy(t); toast('복사했습니다'); });
  else { fallbackCopy(t); toast('복사했습니다'); }
}

/* ── 서버에 묻기 ───────────────────────────────────────────────────────
   한 번에 하나씩 보냅니다. 화면 함수가 되감기듯 여러 번 불러도(예: 판정 → 전체 그리기)
   앞엣것의 답을 반영한 뒤 다음 것을 보내야 원본 앱과 같은 상태가 됩니다. */
var DXQ = { busy: false, q: [] };

function dxQueue(job) {
  DXQ.q.push(job);
  if (DXQ.busy) return;
  DXQ.busy = true;
  var step = function () {
    var j = DXQ.q.shift();
    if (!j) { DXQ.busy = false; return; }
    j(step);
  };
  step();
}

function dxRender(want, keep) {
  if (!DXAPI.ready) return;
  dxQueue(function (done) {
    var k = keep === false ? null : dxScrollKeep();
    var sv = DXAPI.sv;
    DXAPI.busy++;
    dxPost({ op: 'render', tab: S.meta.mode, want: want || ['panel', 'results'], session: dxSession() }, function (r) {
      DXAPI.busy--;
      if (sv !== DXAPI.sv) { done(); dxRender(want, false); return; }   /* 보내는 사이에 손댔으면 새 상태로 다시 */
      dxAdopt(r); dxApply(r); if (k) dxScrollBack(k);
      done();
    }, function (j) { DXAPI.busy--; dxFail(j); done(); });
  });
}

function dxAct(a, opt) {
  opt = opt || {};
  dxQueue(function (done) {
    var k = opt.keep === false ? null : dxScrollKeep();
    var sv = DXAPI.sv;
    dxPost({ op: 'act', tab: a.tab || S.meta.mode, a: a, session: dxSession() }, function (r) {
      if (sv !== DXAPI.sv) { dxAdopt(r); done(); return; }   /* 상태는 받되 화면은 새로 그립니다 */
      dxAdopt(r); dxApply(r); if (k) dxScrollBack(k);
      if (opt.then) { try { opt.then(r); } catch (e) {} }
      done();
    }, function (j) { dxFail(j); done(); });
  });
}

function dxExtra(kind, cb) {
  dxQueue(function (done) {
    dxPost({ op: 'extra', kind: kind, tab: S.meta.mode, session: dxSession() }, function (r) {
      dxAdopt(r); if (cb) cb(r); done();
    }, function (j) { dxFail(j); done(); });
  });
}


/* ── 41차 만능 질문창 — ask op (의도 판별 + 정본 근거 답) ─────────────────
   질문 하나를 서울 서버로 보내면 서버가 의도를 가려 카드 한 턴을 만들어 돌려줍니다.
   · 증상·복진 → 규칙 엔진 처방 카드 · 처방 조합 → 합방 카드 · 처방 설명 → 처방 카드
   · 원전·침자리·복감별 → Gemini Flash 근거 답(근거·출처·면책 표시)
   정본 근거 답은 30초 가까이 걸릴 수 있어 이 요청만 55초를 기다립니다. */
function dxAsk() {
  var box = document.getElementById('qc-text');
  var txt = String(box ? box.value : (typeof QC !== 'undefined' ? QC.txt : '') || '').trim();
  if (!txt) { if (box) box.focus(); return; }
  var btn = document.getElementById('qc-go');
  if (btn) { btn.disabled = true; btn.textContent = '찾는 중…'; }
  dxQueue(function (done) {
    dxPost({ op: 'ask', tab: 'quick', q: txt, session: dxSession() }, function (r) {
      if (btn) { btn.disabled = false; btn.textContent = '묻기'; }
      dxAdopt(r); dxApply(r);
      /* 보낸 글은 입력칸에서 비웁니다 — 서버 세션이 방금 글을 textarea 값으로 되돌리지 않게 */
      QC.txt = '';
      var bx = document.getElementById('qc-text'); if (bx) bx.value = '';
      var turns = (r.session && r.session.QT && r.session.QT.turns) || [];
      var lastName = turns.length ? turns[turns.length - 1].id : '';
      var te = lastName ? document.getElementById('qt-' + lastName) : null;
      if (te && te.scrollIntoView) { try { te.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { te.scrollIntoView(); } }
      done();
    }, function (j) {
      if (btn) { btn.disabled = false; btn.textContent = '묻기'; }
      var code = j && j.error && j.error.code;
      if (code === 'ask_busy') {
        toast((j.error && j.error.message) || '지금은 잠시 답이 지연됩니다. 잠시 뒤 다시 물어 주십시오.');
        if (box) { box.value = txt; QC.txt = txt; }
      } else if (code === 'ask_empty') { if (box) box.focus(); }
      else dxFail(j);
      done();
    }, 55000);
  });
}

/* 질문창의 처방 확정 → 이 기기 환자 차트에 진료 기록 한 건 저장.
   진료 기록 내용은 서울 서버가 만들고(qtvisit), 저장은 이 브라우저(localStorage)가 합니다. */
function dxQtRecord(opt) {
  opt = opt || {};
  var body = { t: 'qtvisit' };
  if (opt.tid) body.tid = opt.tid;
  if (opt.gix !== undefined) {
    body.gix = opt.gix;
    var dEl = document.getElementById('qt-date-' + opt.gix);
    if (dEl && dEl.value) body.dt = dEl.value;
    var bEl = document.getElementById('qt-birth-' + opt.gix);
    opt.birth = bEl ? normDate(bEl.value) : '';
    opt.sex = QT_SEX[opt.gix] || '';
  }
  dxQueue(function (done) {
    dxPost({ op: 'act', tab: 'quick', a: body, session: dxSession() }, function (r) {
      if (!r.visit) {
        dxAdopt(r); dxApply(r);
        toast(r.toast || '기록을 만들지 못했습니다');
        done(); return;
      }
      var v = r.visit, p = r.pid ? findPat(r.pid) : null;
      if (!p) {
        var cands = PS.list.filter(function (x) { return x.name === r.who; });
        if (cands.length === 1) p = cands[0];
      }
      if (!p) {
        if (PAT.mode === 'locked') { toast('환자 기록이 잠겨 있습니다 — 환자 관리 탭에서 잠금을 먼저 풀어 주십시오'); done(); return; }
        p = upsertPatient({ name: r.who, birth: opt.birth || '', realBirth: opt.birth || '', birthSrc: opt.birth ? 'real' : '', sex: opt.sex || '' });
      }
      if (!p) { toast('환자를 만들지 못했습니다'); done(); return; }
      p.visits = p.visits || [];
      p.visits.push(v);
      p.updated = nowISO();
      if (!p.name && r.who) p.name = r.who;
      if (!savePS()) { done(); return; }
      var ids = r.turnIds || [];
      if (!ids.length && opt.tid) ids = [opt.tid];
      QT.turns.forEach(function (t) { if (ids.indexOf(t.id) >= 0) { t.pid = p.id; t.rec = { at: v.at, pid: p.id }; } });
      qtSave();
      try { renderPatList(); } catch (e) {}
      toast(patLabel(p) + ' — ' + String(v.at || '').slice(0, 10) + ' 차트에 기록했습니다' + (r.sel && r.sel.length ? ' (' + r.sel.join(' · ') + ')' : ''));
      done();
      dxRender(['panel', 'results']);
    }, function (j) { dxFail(j); done(); });
  });
}

/* ── 원본 그리기 함수를 서버로 바꿔 답니다 ────────────────────────── */
var __dxOrigPanels = renderPanels;
var __dxOrigResults = renderResults;

renderPanels = function () {
  if (!DXAPI.ready) return;
  var m = S.meta.mode;
  /* 환자 관리·협진·사진 — 이 기기의 기록만 쓰는 화면이라 브라우저가 그립니다 */
  if (m === 'patients' || m === 'case' || m === 'photo') { __dxOrigPanels(); return; }
  dxRender(['panel', 'results']);
};

console.log('[dx] overrides set', typeof renderPanels);

renderResults = function () {
  if (!DXAPI.ready) return;
  dxRender(['results']);
};

/* 숫자 칸(복진 0~5)을 알아보게 — 화면에 그려진 data-k 에서 채웁니다 */
function dxPatchPathnum() {
  document.querySelectorAll('[data-k]').forEach(function (el) {
    var k = el.getAttribute('data-k') || '';
    var v = el.getAttribute('data-v');
    if (k.indexOf('abd.') === 0 && v !== null && v !== '' && !isNaN(Number(v))) { try { PATHNUM.add(k); } catch (e) {} }
  });
}

/* ── 잠금 ──────────────────────────────────────────────────────────── */
function dxShowLock(msg) {
  var l = document.getElementById('lock');
  if (l) { l.hidden = false; l.setAttribute('aria-hidden', 'false'); }
  document.body.classList.add('locked');
  var m = document.getElementById('lockMsg');
  if (m) { m.textContent = msg || ''; m.className = 'lock-msg'; }
  var b = document.getElementById('lockOpen');
  if (b) { b.disabled = false; b.textContent = '확인'; }
  var pw = document.getElementById('lockPw');
  if (pw) { try { pw.focus({ preventScroll: true }); } catch (e) {} }
}
function dxHideLock() {
  var l = document.getElementById('lock');
  if (l) { l.hidden = true; l.setAttribute('aria-hidden', 'true'); }
  document.body.classList.remove('locked');
  if (DXAPI.role) document.body.classList.add('role-' + DXAPI.role);
}
window.__dxLocked = function () {
  try { localStorage.removeItem('gaonjari_dx_token_v1'); } catch (e) {}
  DXAPI.token = '';
  dxShowLock('다시 열어 주십시오.');
};

function dxBoot() {
  DXAPI.ready = true;
  /* 이 기기에 저장해 둔 상용방을 먼저 읽습니다 — 읽지 않은 빈 목록을 서버에 보내면
     돌아온 빈 목록으로 저장분이 지워지므로, 첫 그림 전에 반드시 불러 둡니다. */
  try { cusLoad(); } catch (e) {}
  /* 주소 # 뒤에 담긴 상용방이 있으면 이 기기 저장소에 먼저 넣고 그립니다 */
  var imp = null;
  try { imp = dxImportHashCustoms(); } catch (e) {}
  try { dxLoadSR(); } catch (e) {}
  dxPatchPathnum();
  if (imp && imp.saved) setTimeout(function () { toast('내 상용방 ' + imp.saved + '개를 이 기기에 저장했습니다'); }, 900);
  if (imp && imp.bad && imp.bad.length) setTimeout(function () { toast('가져오지 못한 상용방: ' + imp.bad.join(', ')); }, 2200);
  dxApplyRole();
  dxRender(['panel', 'results']);
  try { firstRunHelp(); } catch (e) {}
}

/* ── 트랙(개인용/외부용)에 맞춰 화면 다듬기 ─────────────────────────
   판정·근거는 전부 서버가 가립니다. 여기서는 원장님 전용 단추와 탭을
   보이거나 숨기고, 원장님에게만  이력·참조를 받아 답니다. */
var dxInternalLoaded = false;
function dxPaintTrkLabel() {
  var b = document.getElementById('btn-trk');
  if (!b) return;
  var sp = b.querySelector('span');
  if (sp) sp.textContent = (TRK && TRK.mode === 'pub') ? '배포용' : '개인용';
  b.classList.toggle('pub', !!(TRK && TRK.mode === 'pub'));
}
function dxApplyRole() {
  var owner = DXAPI.role === 'owner';
  var b = document.getElementById('btn-trk');
  if (b) b.hidden = !owner;
  var st = document.querySelector('.tabs button[data-mode="saju"]');
  if (st) st.hidden = !owner;
  var host = document.getElementById('app-root');
  if (host) host.classList.toggle('trk-pub', !owner);
  dxPaintTrkLabel();
  if (owner) dxLoadInternal();
}
function dxLoadInternal() {
  if (dxInternalLoaded) return;
  dxInternalLoaded = true;
  dxPost({ op: 'extra', kind: 'internal', tab: (S.meta && S.meta.mode) || 'quick', session: dxSession() }, function (r) {
    var box = document.getElementById('help-internal');
    if (box && r && r.html) { box.innerHTML = r.html; box.hidden = false; }
  }, function () { dxInternalLoaded = false; });
}

/* ── 화면 조작을 서버로 넘기기 ─────────────────────────────────────── */
function dxAttr(el, k) { return el && el.getAttribute ? el.getAttribute(k) : null; }

function dxClickCapture(ev) {
  if (!DXAPI.ready) return;
  DXAPI.sv++;
  var t = ev.target;
  if (!t || !t.closest) return;
  var g;

  /* 처방 토글·합방기 */
  if ((g = t.closest('[data-hab-chip]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'hab', op: 'toggle', n: dxAttr(g, 'data-hab-chip') }); return; }
  if ((g = t.closest('[data-hab-tg]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'hab', op: 'toggle', n: dxAttr(g, 'data-hab-tg') }); return; }
  if ((g = t.closest('[data-hab-m]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'hab', op: 'mult', n: dxAttr(g, 'data-hab-nm'), m: dxAttr(g, 'data-hab-m') }); return; }
  if ((g = t.closest('[data-hab-del]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'hab', op: 'del', n: dxAttr(g, 'data-hab-del') }); return; }
  if ((g = t.closest('[data-hab-add]'))) { ev.stopImmediatePropagation(); var qh = document.getElementById('hab-q'); dxAct({ t: 'hab', op: 'add', n: dxAttr(g, 'data-hab-add'), q: qh ? qh.value : '' }); return; }
  if ((g = t.closest('[data-hab-back]'))) { ev.stopImmediatePropagation(); var st0 = document.getElementById('hab-q'); dxAct({ t: 'habset', q: '' }); return; }
  if (t.closest('#hab-reset')) { ev.stopImmediatePropagation(); dxAct({ t: 'hab', op: 'reset' }); return; }
  if (t.closest('#hab-apply')) { ev.stopImmediatePropagation(); dxAct({ t: 'habapply' }); return; }
  if (t.closest('#hab-rxgo')) { ev.stopImmediatePropagation(); var rx = document.getElementById('hab-rxtext'); dxRxGo(rx ? rx.value : ''); return; }
  if ((g = t.closest('[data-hab-ask]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'habask', q: dxAttr(g, 'data-hab-ask') }); return; }
  if (t.closest('#hab-ask-go')) { ev.stopImmediatePropagation(); var ai = document.getElementById('hab-ask'); dxAct({ t: 'habask', q: ai ? ai.value : '' }); return; }

  /* 처방 문의·상용방 */
  if (t.closest('#hab-cus-add')) { ev.stopImmediatePropagation(); dxAct({ t: 'cus', a: 'new' }); return; }
  if ((g = t.closest('[data-cus-kind]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'cus', a: 'kind', v: dxAttr(g, 'data-cus-kind') }); return; }
  if (t.closest('#cus-cancel')) { ev.stopImmediatePropagation(); dxAct({ t: 'cus', a: 'cancel' }); return; }
  if (t.closest('#cus-del2')) { ev.stopImmediatePropagation(); dxAct({ t: 'cus', a: 'del', id: (CUS_UI && CUS_UI.id) || '' }); return; }
  if (t.closest('#cus-save')) {
    ev.stopImmediatePropagation();
    var cn = document.getElementById('cus-name'), cr = document.getElementById('cus-rx'),
        chh = document.getElementById('cus-herbs'), cno = document.getElementById('cus-note');
    dxAct({ t: 'cus', a: 'save', id: (CUS_UI && CUS_UI.id) || '', kind: (CUS_UI && CUS_UI.kind) || 'rx',
      name: cn ? cn.value : (CUS_UI ? CUS_UI.name : ''), rx: cr ? cr.value : '', herbs: chh ? chh.value : '', note: cno ? cno.value : '' });
    return;
  }
  if ((g = t.closest('[data-hab-cus]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'cus', a: 'toggle', id: dxAttr(g, 'data-hab-cus') }); return; }
  if (t.closest('#cus-now')) {
    ev.stopImmediatePropagation();
    var gi = document.getElementById('cus-rx');
    if (gi) gi.value = (window.__DX_LAST && window.__DX_LAST.on ? window.__DX_LAST.on.join(', ') : '');
    return;
  }

  /* 맥 설명 */
  if ((g = t.closest('[data-pdesc]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'pdesc', v: dxAttr(g, 'data-pdesc') }, { keep: false }); return; }
  if (t.closest('[data-pdesc-close]')) { ev.stopImmediatePropagation(); var pd = document.getElementById('pulse-desc'); if (pd) pd.innerHTML = ''; return; }

  /* 붙여넣기·스마트·한 줄 */
  if ((g = t.closest('[data-paste-go]'))) {
    ev.stopImmediatePropagation();
    var box = document.getElementById('paste-' + dxAttr(g, 'data-paste-go'));
    dxAct({ t: 'paste', pre: dxAttr(g, 'data-paste-go'), text: box ? box.value : '' });
    return;
  }
  if ((g = t.closest('[data-paste-sample]'))) {
    ev.stopImmediatePropagation();
    var b2 = document.getElementById('paste-' + dxAttr(g, 'data-paste-sample'));
    if (b2) { b2.value = PASTE_SAMPLE; b2.focus(); }
    return;
  }
  if ((g = t.closest('[data-paste-clear]'))) {
    ev.stopImmediatePropagation();
    var b3 = document.getElementById('paste-' + dxAttr(g, 'data-paste-clear'));
    if (b3) b3.value = '';
    var o3 = document.getElementById('paste-out-' + dxAttr(g, 'data-paste-clear'));
    if (o3) o3.innerHTML = '';
    return;
  }
  if ((g = t.closest('[data-smart-go]'))) {
    ev.stopImmediatePropagation();
    var sb = document.getElementById('smart-' + dxAttr(g, 'data-smart-go'));
    dxAct({ t: 'smart', pre: dxAttr(g, 'data-smart-go'), text: sb ? sb.value : '' });
    return;
  }
  if ((g = t.closest('[data-smart-sample]'))) {
    ev.stopImmediatePropagation();
    var s4 = document.getElementById('smart-' + dxAttr(g, 'data-smart-sample'));
    if (s4) { s4.value = SMART_SAMPLE; s4.focus(); }
    return;
  }
  if ((g = t.closest('[data-smart-clear]'))) {
    ev.stopImmediatePropagation();
    var s5 = document.getElementById('smart-' + dxAttr(g, 'data-smart-clear'));
    if (s5) s5.value = '';
    var so = document.getElementById('smart-out-' + dxAttr(g, 'data-smart-clear'));
    if (so) so.innerHTML = '';
    return;
  }
  if (t.closest('#oneline-go')) {
    ev.stopImmediatePropagation();
    var ol = document.getElementById('oneline');
    var tx = ol ? String(ol.value || '').trim() : '';
    if (!tx) { if (ol) ol.focus(); return; }
    dxAct({ t: 'oneline', text: tx });
    if (ol) ol.value = '';
    return;
  }

  /* 빠른 대화 */
  if (t.closest('#qc-go')) {
    ev.stopImmediatePropagation();
    dxAsk();
    return;
  }
  /* 41차 만능 질문창 — 정본 근거 답 카드 · 합방 카드 · 대화 조작 */
  if ((g = t.closest('[data-qai-again]'))) {
    ev.stopImmediatePropagation();
    var agb = document.getElementById('qc-text');
    if (agb) { try { agb.focus({ preventScroll: true }); } catch (e) { agb.focus(); } }
    return;
  }
  if ((g = t.closest('[data-qai-ask]'))) {
    ev.stopImmediatePropagation();
    var aqb = document.getElementById('qc-text');
    if (aqb) { aqb.value = dxAttr(g, 'data-qai-ask') || ''; QC.txt = aqb.value; try { aqb.focus({ preventScroll: true }); } catch (e) { aqb.focus(); } }
    return;
  }
  if ((g = t.closest('[data-qai-hab]'))) {
    ev.stopImmediatePropagation();
    dxAct({ t: 'hab', op: 'add', n: dxAttr(g, 'data-qai-hab') || '', q: '' });
    return;
  }
  /* 45차 — 질문창에서 체크한 처방들을 합방기로 한 번에 담기 */
  if ((g = t.closest('[data-qai-habsel]'))) {
    ev.stopImmediatePropagation();
    var htid = dxAttr(g, 'data-qai-habsel') || '';
    var htt = (QT.turns || []).filter(function (x) { return x.id === htid; })[0];
    var hnames = (htt && htt.sel && htt.sel.length) ? htt.sel.slice() : [];
    if (!hnames.length) { toast('합방기로 담을 처방을 먼저 체크해 주십시오'); return; }
    dxAct({ t: 'hab', op: 'addmany', names: hnames }, { keep: false, then: function () {
      var hb = document.getElementById('hab-card') || document.getElementById('hab-result');
      if (hb && hb.scrollIntoView) { try { hb.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {} }
      toast(hnames.length + '방을 합방기에 담았습니다 — [확인 · 합방기 적용]을 누르십시오');
    } });
    return;
  }
  /* 45차 — 탕전실 열기/전송: owner=옥천당, guest=본사 탕전실(문안 복사 + 공동탕전실 jkmed.co.kr/tang 열기) */
  if ((g = t.closest('[data-tang-open]'))) {
    ev.stopImmediatePropagation();
    var tk = dxAttr(g, 'data-tang-open') || '';
    if (tk === 'okd') {
      if (DXAPI.mini) dxOpenLink('https://www.okchundang.com/', '옥천당 탕전실을 열었습니다', '옥천당: www.okchundang.com — 의뢰 문안을 복사해 붙여 넣으십시오');
      else { try { window.open('https://www.okchundang.com/', '_blank', 'noopener'); } catch (e) {} toast('옥천당 탕전실을 열었습니다'); }
    } else if (tk === 'hq') {
      dxExtra('tang', function (r) {
        if (!(r && r.text)) { toast('먼저 합방을 확정해 주십시오'); return; }
        copyText(r.text);
        if (DXAPI.mini) dxOpenLink('http://jkmed.co.kr/tang', '전송 문안을 복사했습니다 — 열린 공동탕전실에 붙여 넣으십시오', '전송 문안을 복사했습니다 — 공동탕전실(jkmed.co.kr/tang)에 접속해 붙여 넣으십시오');
        else { try { window.open('http://jkmed.co.kr/tang', '_blank', 'noopener'); } catch (e) {} toast('전송 문안을 복사했습니다 — 공동탕전실(jkmed.co.kr/tang)에 붙여 넣으십시오'); }
      });
    } else {
      dxExtra('tang', function (r) {
        if (r && r.text) { copyText(r.text); toast('본사 탕전실 전송 문안을 복사했습니다'); }
        else toast('먼저 합방을 확정해 주십시오');
      });
    }
    return;
  }
  if (t.closest('[data-qc-print]')) { ev.stopImmediatePropagation(); dxDoPrint(); return; }
  if ((g = t.closest('[data-qt-clear]'))) {
    ev.stopImmediatePropagation();
    dxAct({ t: 'qc', qtclear: 1 });
    return;
  }
  if ((g = t.closest('[data-qt-rec]'))) { ev.stopImmediatePropagation(); dxQtRecord({ tid: dxAttr(g, 'data-qt-rec') }); return; }
  if ((g = t.closest('[data-qt-grec]'))) { ev.stopImmediatePropagation(); dxQtRecord({ gix: parseInt(dxAttr(g, 'data-qt-grec'), 10) }); return; }
  if ((g = t.closest('[data-qt-again]'))) {
    ev.stopImmediatePropagation();
    var tnb = document.getElementById('qc-text');
    if (tnb) {
      var lt = QT.turns.length ? QT.turns[QT.turns.length - 1] : null;
      if (!tnb.value && lt && lt.who) tnb.value = lt.who + ' ';
      try { tnb.focus({ preventScroll: true }); } catch (e) { tnb.focus(); }
    }
    return;
  }
  if ((g = t.closest('[data-qt-nara]'))) { ev.stopImmediatePropagation(); copyText(dxAttr(g, 'data-qt-nara')); return; }
  if ((g = t.closest('[data-qt-sex]'))) {
    ev.stopImmediatePropagation();
    var ix = parseInt(dxAttr(g, 'data-qt-g'), 10), sv = dxAttr(g, 'data-qt-sex');
    QT_SEX[ix] = (QT_SEX[ix] === sv) ? '' : sv;
    var par = g.parentElement;
    if (par) Array.prototype.forEach.call(par.querySelectorAll('[data-qt-sex]'), function (x) {
      x.setAttribute('aria-pressed', x.getAttribute('data-qt-sex') === QT_SEX[ix] ? 'true' : 'false');
    });
    return;
  }
  if ((g = t.closest('[data-qt-namego]'))) {
    ev.stopImmediatePropagation();
    var nx = parseInt(dxAttr(g, 'data-qt-namego'), 10);
    var inp = document.getElementById('qt-name-' + nx);
    var nm = String(inp ? inp.value : '').trim();
    if (!nm) { toast('이름을 적어 주십시오'); if (inp) inp.focus(); return; }
    dxAct({ t: 'qc', text: '', qtname: { ix: nx, name: nm } });
    return;
  }
  if ((g = t.closest('[data-qt-setpid]'))) {
    ev.stopImmediatePropagation();
    dxAct({ t: 'qc', text: '', qtpid: { ix: parseInt(dxAttr(g, 'data-qt-g'), 10), pid: dxAttr(g, 'data-qt-setpid') } });
    return;
  }

  /* 사주명리 탭 */
  if ((g = t.closest('[data-sr]'))) {
    ev.stopImmediatePropagation();
    var sract = dxAttr(g, 'data-sr');
    if (sract === 'exp') { dxSrExport(); return; }
    if (sract === 'imp') { var fi = document.getElementById('sr-file'); if (fi) fi.click(); return; }
    if (sract === 'memosave') {
      var ta = document.getElementById('sr-memo-ta');
      dxAct({ t: 'sr', act: 'memosave', id: dxAttr(g, 'data-id'), memo: ta ? ta.value : '' });
      return;
    }
    if (sract === 'save') {
      var f = {};
      ['name', 'rel', 'sex', 'cal', 'date', 'leap', 'hour', 'min', 'bplace', 'blon', 'btz', 'sajuManual', 'memo', 'events'].forEach(function (k) {
        var id = { name: 'sr-f-name', rel: 'sr-f-rel', sex: 'sr-f-sex', cal: 'sr-f-cal', date: 'sr-f-date', leap: 'sr-f-leap',
          hour: 'sr-f-hour', min: 'sr-f-min', bplace: 'sr-f-place', blon: 'sr-f-lon', btz: 'sr-f-tz',
          sajuManual: 'sr-f-saju', memo: 'sr-f-memo', events: 'sr-f-events' }[k];
        var e = document.getElementById(id);
        f[k] = e ? String(e.value || '').trim() : '';
      });
      SR.form = f;
      dxAct({ t: 'srsave' });
      return;
    }
    dxAct({ t: 'sr', act: sract, id: dxAttr(g, 'data-id'), v: dxAttr(g, 'data-v'), n: dxAttr(g, 'data-n'),
      y: dxAttr(g, 'data-y'), m: dxAttr(g, 'data-m'), h: dxAttr(g, 'data-h') });
    return;
  }

  /* 11차 사주·객관 지표·기문둔갑 */
  if ((g = t.closest('[data-x11set]'))) {
    ev.stopImmediatePropagation();
    if (dxAttr(g, 'data-x11tog')) dxAct({ t: 'x11tog', p: dxAttr(g, 'data-x11tog'), v: dxAttr(g, 'data-x11v') });
    else dxAct({ t: 'x11set', p: dxAttr(g, 'data-x11set'), v: dxAttr(g, 'data-x11v') });
    return;
  }
  if ((g = t.closest('[data-x11tang]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'x11set', p: 'tang', v: dxAttr(g, 'data-x11tang') }); return; }
  if ((g = t.closest('[data-x11rx]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'x11rx', n: dxAttr(g, 'data-x11rx') }); return; }
  if ((g = t.closest('[data-x11trk]'))) { ev.stopImmediatePropagation(); dxAct({ t: 'trk' }); return; }
  if ((g = t.closest('[data-x11act]'))) {
    ev.stopImmediatePropagation();
    var xa = dxAttr(g, 'data-x11act');
    if (xa === 'print') { dxDoPrint(); return; }
    if (xa === 'tangcopy' || xa === 'lifecopy') { dxExtra(xa === 'tangcopy' ? 'tang' : 'life', function (r) { copyText(r.text); }); return; }
    if (xa === 'tangprint') { dxExtra('tang', function (r) { dxPrintText(r.text, '탕제 의뢰서'); }); return; }
    if (xa === 'lifeprint' || xa === 'lifesheet') { dxExtra('life', function (r) { dxPrintText(r.text, '환자 안내'); }); return; }
    dxAct({ t: 'x11act', a: xa });
    return;
  }

  /* 처방 사전 */
  if (t.closest('#dict-rx')) { /* 사전 안 버튼은 서버 화면 그대로 */ }

  /* 인쇄·복약지도·복사 */
  if (t.closest('#hab-print') || t.closest('#s3-print')) { ev.stopImmediatePropagation(); dxDoPrint(); return; }
  if (t.closest('#s3-med') || t.closest('#hab-mednote')) {
    ev.stopImmediatePropagation();
    dxExtra('mednote', function (r) {
      var box = document.getElementById('mednote-body');
      if (box) box.innerHTML = r.html || '';
      var sh = document.getElementById('sheet-mednote');
      if (sh) sh.hidden = false;
    });
    return;
  }
  if (t.closest('#s3-copy')) {
    ev.stopImmediatePropagation();
    dxExtra('copy', function (r) {
      var st = S.meta.hab || {}, c = st.calc || {};
      var txt = (window.__DX_LAST && window.__DX_LAST.on ? window.__DX_LAST.on.join(', ') : '') + '\n' +
        (c.days || st.days || '') + '일분 · ' + (c.chub || '') + '첩 · 팩당 ' + (c.cc || st.cc || '') + 'cc';
      copyText(txt);
    });
    return;
  }
  if (t.closest('#mn-copy')) {
    ev.stopImmediatePropagation();
    dxExtra('mednote', function (r) { copyText(r.text || ''); });
    return;
  }
  if (t.closest('#mn-print')) { ev.stopImmediatePropagation(); medNotePrint(); return; }
  if (t.closest('#s3-hab') || t.closest('[data-hab-open]')) return;
  if (t.closest('#btn-save-visit')) { ev.stopImmediatePropagation(); saveCurrentVisit(false); return; }
  if (t.closest('#btn-save-newpat')) { ev.stopImmediatePropagation(); saveCurrentVisit(true); return; }
}

/* ── 입력·선택을 서버로 ───────────────────────────────────────────── */
function dxInputCapture(ev) {
  if (!DXAPI.ready) return;
  DXAPI.sv++;
  var t = ev.target;
  if (!t || !t.getAttribute) return;
  var id = t.id || '';
  if (id === 'dict-q') { DICT_Q = t.value; clearTimeout(DXAPI.timer); DXAPI.timer = setTimeout(function () { dxAct({ t: 'dict', q: DICT_Q, fam: DICT_FAM }, { keep: false }); }, 260); ev.stopImmediatePropagation(); return; }
  if (id === 'hab-days' || id === 'hab-wt' || id === 'hab-chub' || id === 'hab-memo' || id === 'hab-q' || id === 'hab-ask') {
    ev.stopImmediatePropagation();
    var body = { t: 'habset' };
    var d = document.getElementById('hab-days'), w = document.getElementById('hab-wt'), c = document.getElementById('hab-chub'),
        cc = document.getElementById('hab-cc'), mm = document.getElementById('hab-memo'), qq = document.getElementById('hab-q');
    if (d) body.days = d.value;
    if (w) body.wt = w.value;
    if (c) body.chub = c.value;
    if (cc) body.cc = cc.value;
    if (mm) body.memo = mm.value;
    if (qq) body.q = qq.value;
    clearTimeout(DXAPI.timer);
    DXAPI.timer = setTimeout(function () { dxAct(body, { keep: false }); }, 350);
    return;
  }
  if (id === 'sr-q') { SR.q = t.value; clearTimeout(DXAPI.timer); DXAPI.timer = setTimeout(function () { dxAct({ t: 'sr', act: 'q' }, { keep: false }); }, 300); ev.stopImmediatePropagation(); return; }
  if (id === 'qc-text') { QC.txt = t.value; return; }
  var x11t = t.getAttribute('data-x11t');
  if (x11t) {
    ev.stopImmediatePropagation();
    clearTimeout(DXAPI.timer);
    DXAPI.timer = setTimeout(function () { dxAct({ t: 'x11t', p: x11t, v: t.value }); }, 300);
    return;
  }
}

function dxChangeCapture(ev) {
  if (!DXAPI.ready) return;
  var t = ev.target;
  if (!t || !t.getAttribute) return;
  var id = t.id || '';
  if (id === 'hab-cc') { ev.stopImmediatePropagation(); dxAct({ t: 'habset', cc: t.value }, { keep: false }); return; }
  if (id === 'dict-fam') { DICT_FAM = t.value; dxAct({ t: 'dict', q: DICT_Q, fam: DICT_FAM }, { keep: false }); ev.stopImmediatePropagation(); return; }
  if (id === 'sr-file') {
    ev.stopImmediatePropagation();
    var f = t.files && t.files[0];
    if (f) {
      var fr = new FileReader();
      fr.onload = function () {
        var o = null;
        try { o = JSON.parse(String(fr.result || '')); } catch (e) { toast('JSON을 읽지 못했습니다'); return; }
        var list = (o && Array.isArray(o.list)) ? o.list : (Array.isArray(o) ? o : []);
        var add = 0;
        list.forEach(function (x) {
          if (!x || !x.name) return;
          var ex = SR.list.filter(function (y) { return y.name === x.name && y.date === x.date; })[0];
          if (!ex) { SR.list.push(x); add++; }
        });
        dxAct({ t: 'sr', act: 'imported' });
        toast(add + '명을 가져왔습니다');
      };
      fr.readAsText(f);
      t.value = '';
    }
    return;
  }
  var sel = t.getAttribute('data-x11sel');
  if (sel) { ev.stopImmediatePropagation(); dxAct({ t: 'x11sel', kind: sel, v: t.value }); return; }
  var gw = t.getAttribute('data-x11gw');
  if (gw) { ev.stopImmediatePropagation(); dxAct({ t: 'x11sel', kind: 'gwae', i: gw, v: t.value }); return; }
}

function dxKeyCapture(ev) {
  if (!DXAPI.ready) return;
  if (ev.key !== 'Enter') return;
  var id = ev.target && ev.target.id;
  if (id === 'qc-text' && !ev.shiftKey && !ev.isComposing) {
    ev.preventDefault(); ev.stopImmediatePropagation();
    dxAsk();
    return;
  }
  if (id === 'hab-ask') { ev.preventDefault(); ev.stopImmediatePropagation(); dxAct({ t: 'habask', q: ev.target.value }); return; }
  if (id === 'hab-rxtext') { ev.preventDefault(); ev.stopImmediatePropagation(); dxRxGo(ev.target.value); return; }
  if (id === 'hab-q') { ev.preventDefault(); ev.stopImmediatePropagation(); dxAct({ t: 'habset', q: ev.target.value }, { keep: false }); return; }
  if (id === 'oneline') { ev.preventDefault(); ev.stopImmediatePropagation(); dxAct({ t: 'oneline', text: ev.target.value }); ev.target.value = ''; return; }
}

/* ── 인쇄 도우미 ──────────────────────────────────────────────────── */
function dxDoPrint() {
  var body = document.body;
  body.classList.add('hab-print');
  setTimeout(function () { try { window.print(); } catch (e) {} }, 80);
  setTimeout(function () { body.classList.remove('hab-print'); }, 8000);
}
function dxPrintText(txt, title) {
  var w = window.open('', '_blank');
  if (!w) { copyText(txt); return; }
  w.document.write('<meta charset="utf-8"><title>' + (title || '인쇄') + '</title><pre style="font:13px/1.7 \'Apple SD Gothic Neo\',sans-serif;white-space:pre-wrap;padding:18px">' +
    String(txt || '').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</pre>');
  w.document.close();
  setTimeout(function () { try { w.print(); } catch (e) {} }, 200);
}
function dxSrExport() {
  var data = { kind: 'gaonjari-saju-roster', v: 1, list: SR.list };
  var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  var a = document.createElement('a');
  var d = new Date();
  a.href = URL.createObjectURL(blob);
  a.download = '가온자리-사주명단-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json';
  document.body.appendChild(a); a.click();
  setTimeout(function () { try { URL.revokeObjectURL(a.href); a.remove(); } catch (e) {} }, 1200);
  toast('사주 명단 ' + SR.list.length + '명을 JSON으로 내보냈습니다');
}

/* ── 이 기기에 남는 것: 상용방(CUS)·사주 명단(SR) ─────────────────────
   서버는 계산만 하고, 저장은 예전처럼 이 브라우저가 합니다(키도 그대로). */
var SR_KEY = 'gaonjari_saju_roster_v1';
var SR_ENC_KEY = 'gaonjari_saju_roster_enc_v1';
var SR_AAD = 'gaonjari-dx-saju-v1';

function dxLoadSR() {
  try {
    var o = JSON.parse(localStorage.getItem(SR_KEY) || 'null');
    if (o && Array.isArray(o.list)) { SR.list = o.list; }
  } catch (e) {}
  SR.loaded = true;
  /* 개인 잠금으로 암호화해 둔 명단은 잠금을 풀면 함께 열립니다 */
  var rec = null;
  try { rec = JSON.parse(localStorage.getItem(SR_ENC_KEY) || 'null'); } catch (e) {}
  if (rec && window.crypto && window.crypto.subtle && typeof PAT !== 'undefined' && PAT.key && typeof patBytes === 'function') {
    window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: patBytes(rec.iv), additionalData: new TextEncoder().encode(SR_AAD), tagLength: 128 },
      PAT.key, patBytes(rec.ct)
    ).then(function (buf) {
      var o = JSON.parse(new TextDecoder().decode(buf));
      if (o && Array.isArray(o.list)) { SR.list = o.list; SR.loaded = true; }
    }).catch(function () {});
  }
}
function dxSaveSR() {
  try {
    localStorage.setItem(SR_KEY, JSON.stringify({ v: 1, list: SR.list, at: new Date().toISOString() }));
    localStorage.removeItem(SR_ENC_KEY);
  } catch (e) {}
}
function dxSaveCUS() {
  try { localStorage.setItem('gaonjari_dx_custom_rx_v1', JSON.stringify(CUS)); } catch (e) {}
}

/* ── 처방 입력 칸에 상용방 이름을 적었을 때 ──────────────────────────
   예: “내가 등록해 둔 이름”처럼 상용방 이름·별칭 하나만 적고 적용하면,
   그 상용방을 먼저 켜고 이어서 입력칸 규칙대로 다른 처방을 정리합니다.
   (표준 합방기 549방에 없는 이름이라 그냥 넘기면 아무 일도 일어나지 않습니다) */
function dxRxCustomOnly(text) {
  var parts = String(text || '').split(/[,\n;\/·，、]+/).map(function (x) { return x.trim(); }).filter(Boolean);
  if (parts.length !== 1) return null;
  try { return cusMatchName(parts[0]); } catch (e) { return null; }
}
function dxRxGo(text) {
  var c = dxRxCustomOnly(text);
  if (c && !cusIsOn(c.id)) dxAct({ t: 'cus', a: 'toggle', id: c.id });
  dxAct({ t: 'habrx', text: String(text || '') });
}

/* ── ⭐ 내 상용방 가져오기 링크(#rx=…) ───────────────────────────────
   등록해 둔 상용방 묶음을 주소의 # 뒤에 담아 옮깁니다. 기기마다 링크를 한 번
   열면 그 기기의 브라우저 저장소(상용방 키 그대로)에 들어가고, # 뒤는 서버로
   보내지 않으므로 서버도 다른 화면도 이 내용을 받지 않습니다. 링크를 열 때마다
   같은 내용으로 다시 저장되니, 저장이 지워져도 링크만 다시 열면 돌아옵니다.
   담는 형식 — JSON을 URL-safe base64로:
     [{ id, name, kind:'herb'|'rx', herbs:'약재 용량, …', rx:'처방 조합, …', note, alias:'별칭|별칭' }]
   들어온 묶음은 상용방 저장소에만 들어가고, 화면 코드·서버 코드·저장소 파일에는
   남지 않습니다(계산할 때 지금처럼 이 기기의 목록이 그때그때 서버로 갑니다). */
function dxB64Text(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  var bin = atob(s), bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  try { return new TextDecoder('utf-8').decode(bytes); } catch (e) { return bin; }
}
function dxImportHashCustoms() {
  var m = String(location.hash || '').match(/[#&]rx=([^&]+)/);
  if (!m) return { saved: 0, bad: [] };
  var list = null;
  try { list = JSON.parse(dxB64Text(decodeURIComponent(m[1]))); } catch (e) { return { saved: 0, bad: [] }; }
  if (!list || !list.length) return { saved: 0, bad: [] };
  cusLoad();
  var saved = 0, bad = [];
  list.forEach(function (it) {
    if (!it || !it.name) return;
    var name = String(it.name).slice(0, 40);
    var kind = it.kind === 'rx' ? 'rx' : 'herb';
    var rx = String(it.rx || '').slice(0, 200);
    var herbs = String(it.herbs || '').slice(0, 1200);
    if (kind === 'rx' ? !rx : !herbs) { bad.push(name); return; }
    var id = it.id ? String(it.id).slice(0, 40) : cusNewId();
    var rec = {
      id: id, name: name, kind: kind, rx: kind === 'rx' ? rx : '', herbs: kind === 'herb' ? herbs : '',
      note: String(it.note || '').slice(0, 120), alias: String(it.alias || '').slice(0, 300),
      at: new Date().toISOString()
    };
    var prev = cusById(id);
    if (prev && prev.name === rec.name && prev.kind === rec.kind && prev.rx === rec.rx && prev.herbs === rec.herbs) return;
    if (prev) {
      delete CUS_ON[id];
      prev.name = rec.name; prev.kind = rec.kind; prev.rx = rec.rx; prev.herbs = rec.herbs;
      prev.note = rec.note || prev.note; prev.alias = rec.alias || prev.alias; prev.at = rec.at;
    } else {
      CUS.list.push(rec);
    }
    saved++;
  });
  if (saved) cusSave();
  return { saved: saved, bad: bad };
}

/* IT 로컬 저장(환자 기록·상용방·대화)은 원본 그대로 이 기기에 남깁니다 */
document.addEventListener('click', dxClickCapture, true);
document.addEventListener('input', dxInputCapture, true);
document.addEventListener('change', dxChangeCapture, true);
document.addEventListener('keydown', dxKeyCapture, true);

/* 바깥 주소 열기 — 새 창이 막히면 주소를 안내 토스트로 보여 줍니다 */
function dxOpenLink(url, okMsg, altMsg){
  var w = null;
  try { w = window.open(url, '_blank'); } catch (e) {}
  if (w) { try { w.opener = null; } catch (e) {} toast(okMsg); } else { toast(altMsg); }
  return w;
}

/* ── 시작 — 잠금 확인 ─────────────────────────────────────────────── */
(function dxStart() {
  function ready() {
    dxHideLock();
    dxBoot();
  }
  if (DXAPI.mini) { DXAPI.role = 'owner'; ready(); return; }

  var form = document.getElementById('lockForm');
  var pw = document.getElementById('lockPw');
  if (!form || !pw) { if (DXAPI.token) { ready(); } else { window.__dxLocked(); } return; }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var b = document.getElementById('lockOpen');
    var m = document.getElementById('lockMsg');
    var v = String(pw.value || '');
    if (!v) { if (m) { m.textContent = '비밀번호를 입력해 주십시오.'; m.className = 'lock-msg'; } return; }
    if (b) { b.disabled = true; b.textContent = '확인 중…'; }
    if (m) { m.textContent = ''; m.className = 'lock-msg'; }
    fetch(dxUrl(), { method: 'POST', headers: dxHeaders(), body: JSON.stringify({ op: 'auth', pw: v }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error && j.error.message) || '실패');
        DXAPI.token = j.token;
        DXAPI.role = j.role === 'guest' ? 'guest' : 'owner';
        try { localStorage.setItem('gaonjari_dx_token_v1', j.token); } catch (e) {}
        ready();
      })
      .catch(function () {
        if (b) { b.disabled = false; b.textContent = '확인'; }
        if (m) { m.textContent = '비밀번호가 맞지 않거나 서버에 잇지 못했습니다.'; m.className = 'lock-msg'; }
        var card = document.getElementById('lockForm');
        if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
      });
  });

  if (DXAPI.token) {
    /* 저장해 둔 열쇠가 아직 살아 있는지 서버에 물어보고 바로 엽니다 */
    dxPost({ op: 'boot' }, function (t) { DXAPI.role = (t && t.role === 'guest') ? 'guest' : 'owner'; ready(); }, function (j) {
      if (j && j.error && j.error.code === 'locked') { DXAPI.token = ''; try { localStorage.removeItem('gaonjari_dx_token_v1'); } catch (e) {} }
      dxShowLock('');
    });
  } else {
    dxShowLock('');
  }
})();

/* ── 사용법·피드백 시트 · 잠그기 (예전 lock.js 가 하던 일) ─────────────── */
(function dxSheets() {
  var FB = { type: '오류·문제' };
  var FB_ENDPOINT = 'https://docs.google.com/forms/d/e/1FAIpQLSeu64cwQ37Tj9WaqzvJ3xMsE-wR0gxz6wpY_5u8IH_lnlDScQ/formResponse';
  var FB_ENTRY = { type: 'entry.231345639', body: 'entry.179037371', contact: 'entry.1297452395' };
  var FB_MAIL = 'mujusang@gmail.com';

  function sheet(name) { return document.getElementById('sheet-' + name); }
  function openSheet(name) {
    var el = sheet(name);
    if (!el) return;
    el.hidden = false;
    if (name === 'fb') { var m = document.getElementById('fb-msg'); if (m) { m.textContent = ''; m.className = ''; } }
    var first = el.querySelector('textarea, input, button');
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeSheet(name) { var el = sheet(name); if (el) el.hidden = true; }
  function closeAll() { ['help', 'fb'].forEach(closeSheet); }

  function setFbType(v) {
    FB.type = v;
    var wrap = document.getElementById('fb-type');
    if (!wrap) return;
    Array.prototype.forEach.call(wrap.querySelectorAll('[data-fb-type]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-fb-type') === v ? 'true' : 'false');
    });
  }
  function fbMsg(text, err) {
    var m = document.getElementById('fb-msg');
    if (!m) return;
    m.className = err ? 'err' : '';
    m.textContent = text || '';
  }
  function sendFeedback() {
    var bodyEl = document.getElementById('fb-body'), conEl = document.getElementById('fb-contact');
    var body = bodyEl ? bodyEl.value : '', contact = conEl ? conEl.value : '';
    var btn = document.getElementById('fb-send');
    if (String(body).trim().length < 5) { fbMsg('내용을 조금 더 적어 주십시오 (5자 이상).', true); if (bodyEl) bodyEl.focus(); return; }
    if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
    var data = new URLSearchParams();
    data.append(FB_ENTRY.type, FB.type);
    data.append(FB_ENTRY.body, String(body).trim());
    if (String(contact).trim()) data.append(FB_ENTRY.contact, String(contact).trim());
    fetch(FB_ENDPOINT, { method: 'POST', mode: 'no-cors', body: data, keepalive: true })
      .then(function () {
        fbMsg('보냈습니다. 고맙습니다 — 바로 살펴보겠습니다.');
        if (bodyEl) bodyEl.value = '';
        if (conEl) conEl.value = '';
        setTimeout(function () { closeSheet('fb'); }, 1500);
      })
      .catch(function () { fbMsg('바로 보내지 못했습니다 — ' + FB_MAIL + ' 로 메일을 보내 주십시오.', true); })
      .then(function () { if (btn) { btn.disabled = false; btn.textContent = '보내기'; } });
  }

  window.GDXLock = {
    isUnlocked: function () { return DXAPI.ready; },
    lock: function () {
      try { localStorage.removeItem('gaonjari_dx_token_v1'); } catch (e) {}
      DXAPI.ready = false;
      window.location.reload();
    },
    openSheet: openSheet
  };
  window.__dxOpenSheet = openSheet;

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest('#btn-lock-app')) { window.GDXLock.lock(); return; }
    if (t.closest('#btn-help')) { openSheet('help'); return; }
    if (t.closest('#btn-fb') || t.closest('#btn-fb2')) { openSheet('fb'); return; }
    var x = t.closest('[data-sheet-close]');
    if (x) { closeSheet(x.getAttribute('data-sheet-close')); return; }
    var ty = t.closest('[data-fb-type]');
    if (ty) { setFbType(ty.getAttribute('data-fb-type')); return; }
    var sh = t.closest('.sheet');
    if (sh && t === sh) { sh.hidden = true; return; }
  }, false);
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeAll(); });
  document.addEventListener('submit', function (ev) {
    if (ev.target && ev.target.id === 'fb-form') { ev.preventDefault(); sendFeedback(); }
  });

  window.__dxFirstRunHelp = function () {
    try {
      if (localStorage.getItem('gaonjari_dx_help_seen')) return;
      localStorage.setItem('gaonjari_dx_help_seen', '1');
      setTimeout(function () { openSheet('help'); }, 400);
    } catch (e) {}
  };
})();

function firstRunHelp() { if (window.__dxFirstRunHelp) window.__dxFirstRunHelp(); }

/* 시작 */
initV4();
renderPanels();
try{ rotSync(); }catch(e){}
try{ syncBackFab(); }catch(e){}
window.__gaonDiag.ready = true;
})();
