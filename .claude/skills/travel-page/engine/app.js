/* 모든 여행 페이지가 함께 쓰는 앱 코드. 여행마다 따로 고치지 않는다.
   데이터(DATA)는 build.js가 그 여행의 trip.js · cards.js · photos/ 로 만들어 이 앞에 넣는다. 시각 계산도 build.js가 끝내서 온다. */
(()=>{
const T=DATA.trip,DAYS=DATA.days,CARDS=DATA.cards,CHECK=DATA.check,SHORT=T.kind==="short";
const BY=Object.fromEntries([...CARDS,...DAYS].map(e=>[e.id,e]));
const main=document.getElementById("main"),nav=document.getElementById("nav"),searchPanel=document.getElementById("search-panel"),qEl=document.getElementById("q"),qx=document.getElementById("qx");
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
/* 숙소 이름은 글 속에서도 강조색 */
const HOTELS=T.hotel.length?new RegExp(T.hotel.map(h=>esc(h).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|"),"g"):null;
const rich=s=>HOTELS?esc(s).replace(HOTELS,m=>`<span class="hotel">${m}</span>`):esc(s);

/* ---------- 이 기기에 기억하는 것: 마지막 탭 · 서브 탭 · 체크 표시 ---------- */
const box=(area,name)=>{const key=T.id+"."+name;return{
  get(fallback){try{const raw=area().getItem(key);return raw==null?fallback:JSON.parse(raw)}catch(_){return fallback}},
  set(value){try{area().setItem(key,JSON.stringify(value))}catch(_){}},
  clear(){try{area().removeItem(key)}catch(_){}}}};
const saved=name=>box(()=>localStorage,name),session=name=>box(()=>sessionStorage,name);
const isMap=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const TAB=saved("tab"),SUB=saved("sub"),CHECKS=saved("checks"),RESUME=session("resume"),TRIED=session("tried");

/* ---------- 아이콘 ---------- */
const svgIcon=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const CAL='<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>';
const PIN='<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>';
const CAL_ICON=svgIcon(CAL),MAP_ICON=svgIcon(PIN);
const NAV_ICON=svgIcon('<path d="M4 15l1.7-5.2A2 2 0 017.6 8.4h8.8a2 2 0 011.9 1.4L20 15"/><rect x="3" y="15" width="18" height="4" rx="1.5"/><path d="M6 19v2M18 19v2M7 12h10"/>');
const PHONE_ICON=svgIcon('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>');
/* 일정 카드 아래 ＋ 줄 이름 앞에 붙는 종류 아이콘 */
const KIND_ICONS={
  "맛집":svgIcon('<path d="M6 3v7a2 2 0 0 0 4 0V3M8 3v18M18 21V3c-2.4 1.3-3.5 3.7-3.5 7V14H18"/>'),
  "음식":svgIcon('<path d="M3 11h18a9 9 0 0 1-18 0zM8 7c0-1.5 1-2 1-3.5M13 7c0-1.5 1-2 1-3.5"/>'),
  "명소":svgIcon('<path d="M3 21h18M5 21V10M19 21V10M9 21v-8M15 21v-8M12 3l9 5H3z"/>'),
  "쇼핑":svgIcon('<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>'),
  "이동":svgIcon('<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 10h16M7 21l1-4M17 21l-1-4"/>'),
  "정보":svgIcon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.5 1 1.2 1 2.1h5c0-.9.3-1.6 1-2.1A6 6 0 0 0 12 3z"/>')
};
const kindOf=e=>e.tab==="장소"?(e.g==="쇼핑"?"쇼핑":"명소"):e.tab;
const kindHTML=e=>{const k=kindOf(e);return `<span class="kind" role="img" aria-label="${k}" title="${k}">${KIND_ICONS[k]}</span>`};

/* ---------- 탭 ----------
   긴 여행: 일정 · 장소 · 맛집 · 정보. 짧은 여행: 첫째날 · 둘째날 … · 체크리스트(날짜가 곧 탭이고 정보는 모두 일정 카드 아래에 붙는다) */
const CHECK_TAB={k:"체크리스트",svg:'<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 12l3 3 5-6"/>'};
const has=(...tabs)=>CARDS.some(e=>tabs.includes(e.tab));
const TABS=[
  ...(SHORT?DAYS.map((d,i)=>({k:["첫째날","둘째날","셋째날","넷째날","다섯째날"][i]||d.md,day:d.id,svg:CAL}))
  :[{k:"일정",svg:CAL},
    ...(has("장소")?[{k:"장소",svg:PIN}]:[]),
    ...(has("맛집")?[{k:"맛집",svg:'<path d="M4 10h16l-1-6H5l-1 6zM6 10v10h12V10M9 20v-6h6v6"/><path d="M4 10c0 2 3 2 4 0 1 2 3 2 4 0 1 2 3 2 4 0 1 2 4 2 4 0"/>'}]:[]),
    ...(has("정보","음식")?[{k:"정보",svg:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>'}]:[])]),
  ...(CHECK.length?[CHECK_TAB]:[])
];
const NAMES=[...new Set(TABS.map(t=>t.day?"일정":t.k))];
/* 서브 탭 묶음: 순서와 설명은 build.js가 정해서 온다 */
const GROUPS=Object.fromEntries(Object.entries(DATA.groups).map(([name,list])=>[name,list.map(g=>({...g,items:CARDS.filter(e=>e.g===g.k&&(name==="정보"?e.tab==="정보"||e.tab==="음식":e.tab===name))})).filter(g=>g.items.length)]));

/* ---------- 상태 ---------- */
/* 일정은 열 때마다 이 기기의 오늘 날짜를 연다. 여행 전이면 첫날, 여행이 끝났으면 마지막 날 */
function todayId(){
  const n=new Date(),today=[n.getFullYear(),String(n.getMonth()+1).padStart(2,"0"),String(n.getDate()).padStart(2,"0")].join("-"),hit=DAYS.find(d=>d.date===today);
  return hit?hit.id:(today>DAYS[DAYS.length-1].date?DAYS[DAYS.length-1].id:DAYS[0].id);
}
let tab=TAB.get("일정"),dayId=todayId(),subByTab=isMap(SUB.get({})),checks=isMap(CHECKS.get({}));
if(!NAMES.includes(tab))tab="일정";
const queries={"장소":"","맛집":"","정보":""},scrollByView={},openRows=new Set();

/* ---------- 펼친 내용 ---------- */
const newTab=href=>/^https?:/.test(href)?' target="_blank" rel="noopener noreferrer"':"";
const iconLink=(href,label,icon)=>`<a class="icon-btn" href="${esc(href)}"${newTab(href)} aria-label="${label}" title="${label}">${icon}</a>`;
const mapBtn=href=>iconLink(href,"지도",MAP_ICON);
/* 내비는 티맵 앱을 연다. 아이폰과 안드로이드는 주소 모양이 다르다 */
const navBtn=n=>iconLink(/iPad|iPhone|iPod/.test(navigator.userAgent)?`tmap://route?rGoName=${encodeURIComponent(n[0])}&rGoX=${n[2]}&rGoY=${n[1]}`:`tmap://route?goalname=${encodeURIComponent(n[0])}&goalx=${n[2]}&goaly=${n[1]}`,"내비",NAV_ICON);
const linksHTML=list=>`<div class="act-row">${list.map(([label,href])=>`<a class="text-link" href="${esc(href)}"${newTab(href)}>${esc(label)}</a>`).join("")}</div>`;
const telOf=s=>{const m=String(s).match(/\+?\d[\d\s-]{6,}\d/);return m?"tel:"+m[0].replace(/[\s-]/g,""):""};
function rowValue(r){
  if(r[2])return `<a href="${esc(r[2])}"${newTab(r[2])}>${esc(r[1])}</a>`;
  if(/전화|문의|연락/.test(r[0])){const tel=telOf(r[1]);if(tel)return `<a href="${esc(tel)}">${esc(r[1])}</a>`}
  return rich(r[1]);
}
/* 현지어로 쓴 칸은 글자 모양이 어긋나지 않게 언어를 표시한다 */
const langOf=(name,b)=>(b.l||T.lang)!=="ko"&&/^(주소|현지 이름)$/.test(name)?` lang="${esc(b.l||T.lang)}"`:"";
const photoHTML=(p,cls)=>`<img class="${cls}" src="${esc(p.s)}" alt="${esc(p.a)}" loading="lazy" decoding="async">`;
function blockHTML(b){
  switch(b.t){
    case "photo":return photoHTML(b.p,"ph"+(b.tall?" portrait":""));
    case "ul":return `<ul class="b">${b.i.map(x=>`<li>${rich(x)}</li>`).join("")}</ul>`;
    case "ol":return `<ol class="b">${b.i.map(x=>`<li>${rich(x)}</li>`).join("")}</ol>`;
    case "p":return b.i.map(x=>`<p class="x">${rich(x)}</p>`).join("");
    case "order":return `<p class="order-text" lang="${esc(b.l||T.lang)}">${esc(b.i)}</p>`; /* 주문할 때 보여주는 현지어 */
    case "rows":return `<dl class="kv">${b.i.map(r=>`<div><dt>${esc(r[0])}</dt><dd${langOf(r[0],b)}>${rowValue(r)}</dd></div>`).join("")}</dl>`;
    case "table":return `<div class="table-wrap"><table><thead><tr>${b.i[0].map(x=>`<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${b.i.slice(1).map(r=>`<tr>${r.map(c=>`<td>${rich(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    case "links":return linksHTML(b.i);
    case "ticket":return `<section class="tk"><div class="tkh"><h3>${esc(b.n)}</h3><span>${esc(b.d||"")}</span></div>${b.i.map(r=>`<div class="tkr"><time>${esc(r[0])}</time><span>${esc(r[1])}</span></div>`).join("")}${b.x?`<p class="tkn">${esc(b.x)}</p>`:""}</section>`;
  }
  return "";
}
/* 아이콘 줄: 전화 → 내비 → 일정 날짜 → 지도(항상 맨 오른쪽).
   ctx s: 일정 카드 안이라 날짜 버튼은 모두 뺀다 · m: 카드 자신의 장소라 내비·지도가 카드에 이미 있다 · p: 사진이 카드에 이미 있다 */
function actionsHTML(e,ctx){
  const own=ctx.includes("m"),items=[
    ...(e.tel?[iconLink(e.tel,"전화 걸기",PHONE_ICON)]:[]),
    ...(e.nav&&!own?[navBtn(e.nav)]:[]),
    ...(ctx.includes("s")?[]:e.dates.map(([md,id,st])=>`<button type="button" class="date-btn" data-day="${id}" data-st="${st}" aria-label="${md} 일정으로">${CAL_ICON}${md}</button>`)),
    ...(e.map&&!own?[mapBtn(e.map)]:[])
  ];
  return items.length?`<div class="act-row end">${items.join("")}</div>`:"";
}
/* 펼치면 안쪽 ＋ 줄 없이 한 번에 다 보인다: 사진 → 제목 붙은 덩어리(어떤 곳 · 메모 · 정보 · 주의할 점) → 아이콘 */
function entryBody(e,ctx=""){
  return (e.ph&&!ctx.includes("p")?photoHTML(e.ph,"ph"+(e.ph.tall?" portrait":"")):"")+e.b.map(b=>(b.h?`<h4 class="sec">${esc(b.h)}</h4>`:"")+blockHTML(b)).join("")+actionsHTML(e,ctx);
}

/* ---------- 카드 = 머리 + ＋ 줄 ---------- */
function rowHTML(e,o={}){
  /* 날짜가 여럿이면 한 줄에 하나씩 쌓는다. 일정 카드 안에서는 날짜 대신 종류 아이콘 */
  const key=(o.at||"")+e.id,open=openRows.has(key),dates=o.at?[]:e.dates.map(d=>d[0]);
  return `<div class="fold${open?" open":""}" data-fold="${esc(key)}"${o.ctx?` data-ctx="${o.ctx}"`:""}><button type="button" class="row-head" data-row="${esc(e.id)}" aria-expanded="${open}"><span class="row-copy"><span class="row-title">${o.at?kindHTML(e):""}${rich(e.title)}</span>${e.sub?`<span class="row-sub">${esc(e.sub)}</span>`:""}</span><span class="row-side">${dates.length?`<span class="row-date">${[...new Set(dates)].join("<br>")}</span>`:""}<span class="plus" aria-hidden="true"></span></span></button><div class="fold-body"${open?"":" hidden"}>${open?entryBody(e,o.ctx):""}</div></div>`;
}
const cardHTML=(title,badge,summary,rows)=>`<section class="fold-card"><div class="fold-head"><div class="fold-title"><h2>${esc(title)}</h2>${badge?`<span class="card-badge">${esc(badge)}</span>`:""}</div>${summary?`<p>${rich(summary)}</p>`:""}</div>${rows}</section>`;
const pillsHTML=(groups,cur)=>groups.length>1?`<div class="chip-tabs" role="tablist">${groups.map(g=>`<button type="button" role="tab" class="chip-tab${g.k===cur?" on":""}" data-sub="${esc(g.k)}" aria-selected="${g.k===cur}">${esc(g.k)}</button>`).join("")}</div>`:"";
const unitOf=name=>name==="장소"||name==="맛집"?"곳":"가지";
function currentSub(name){const groups=GROUPS[name],k=subByTab[name];return groups.some(g=>g.k===k)?k:groups[0].k}

/* ---------- 장소 · 맛집 · 정보 ---------- */
function viewGroups(name){
  const cur=currentSub(name),g=GROUPS[name].find(x=>x.k===cur),terms=termsOf(queries[name]);
  return{search:true,pills:pillsHTML(GROUPS[name],cur),body:terms.length?searchAll(terms):cardHTML(g.k,g.items.length+unitOf(name),g.n,g.items.map(e=>rowHTML(e)).join(""))};
}
/* 세 탭의 검색창은 모두 통합 검색이다: 일정 · 장소 · 맛집 · 음식 · 이동 · 정보를 한 번에 찾는다 */
const termsOf=q=>q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const flat=v=>Array.isArray(v)?v.map(flat).join(" "):v==null?"":String(v);
CARDS.forEach(e=>{e.find=[e.title,e.sub,...e.b.map(b=>b.t==="links"?"":flat([b.h,b.n,b.i,b.x]))].join(" ").toLowerCase()});
DAYS.forEach(d=>d.stops.forEach(st=>{st.find=[st.t,st.title,flat(st.key),st.go].join(" ").toLowerCase()}));
function searchAll(terms){
  const hit=text=>terms.every(t=>text.includes(t)),cards=[];
  const line=(d,si,title)=>`<div class="fold"><button type="button" class="row-head" data-day="${d.id}"${si<0?"":` data-st="${si}"`}><span class="row-copy"><span class="row-title">${rich(title)}</span></span><span class="row-side"><span class="row-date">${d.md}</span><span class="go-mark" aria-hidden="true">›</span></span></button></div>`;
  const stops=DAYS.flatMap(d=>{const found=d.stops.map((st,si)=>[st,si]).filter(([st])=>hit(st.find));return found.length?found.map(([st,si])=>line(d,si,st.t+" "+st.title)):hit((d.md+" "+d.title).toLowerCase())?[line(d,-1,d.title)]:[]});
  if(stops.length)cards.push(cardHTML("일정",stops.length+"건","",stops.join("")));
  ["장소","맛집","음식","이동","정보"].forEach(kind=>{const found=CARDS.filter(e=>e.tab===kind&&hit(e.find));if(found.length)cards.push(cardHTML(kind,found.length+unitOf(kind),"",found.map(e=>rowHTML(e)).join("")))});
  return cards.join("")||cardHTML("검색 결과","","",'<p class="empty">찾는 내용이 없습니다</p>');
}

/* ---------- 체크리스트: 배지는 체크한 수/전체 ---------- */
function viewCheck(){
  const row=it=>{const on=!!checks[it[0]];return `<label class="check-row${on?" done":""}"><input type="checkbox" data-check="${esc(it[0])}"${on?" checked":""}><span class="check-box" aria-hidden="true"></span><span class="check-text">${rich(it[1])}${it[2]?`<span class="check-note">${esc(it[2])}</span>`:""}</span></label>`};
  return{body:CHECK.map(g=>cardHTML(g.n,`${g.i.filter(it=>checks[it[0]]).length}/${g.i.length}`,"",g.i.map(row).join(""))).join("")};
}

/* ---------- 일정 ---------- */
function stopHTML(st,si){
  const media=st.ph.length?`<div class="stop-media ${["","one","two","three"][Math.min(st.ph.length,3)]}">${st.ph.slice(0,3).map(p=>photoHTML(p,"stop-photo")).join("")}</div>`:"";
  const icons=(st.nav?navBtn(st.nav):"")+(st.map?mapBtn(st.map):"");
  /* 이 카드에 붙은 장소 · 맛집 · 음식 · 이동 · 정보는 카드 맨 아래 ＋ 줄로 붙여 그 자리에서 펼친다 */
  const mark=p=>p.s.split("?v=")[1],shown=new Set(st.ph.map(mark)),ctxOf=e=>"s"+(e.ph&&shown.has(mark(e.ph))?"p":"")+(e.id===st.own?"m":"");
  const more=st.more.map(id=>BY[id]).filter(e=>entryBody(e,ctxOf(e)));
  return `<article class="stop"><div class="hd"><time class="tm">${esc(st.t)}</time><h3${st.tbd?' class="tbd"':""}>${rich(st.title)}</h3></div>${st.key.length?`<ul class="b stop-key">${st.key.map(x=>`<li>${rich(x)}</li>`).join("")}</ul>`:""}${st.links?linksHTML(st.links):""}${media}${st.stay||icons?`<div class="stop-foot"><span class="stay">${st.stay?"체류 "+esc(st.stay):""}</span>${icons?`<span class="stop-actions">${icons}</span>`:""}</div>`:""}${more.length?`<div class="stop-more fold-list">${more.map(e=>rowHTML(e,{at:`${dayId}-${si}:`,ctx:ctxOf(e)})).join("")}</div>`:""}</article>`;
}
/* 이동 글: 첫 줄 출발 시각(굵게), 둘째 줄부터 회색 설명. 하루는 항상 카드로 시작해 첫 카드 위에는 두지 않는다. 같은 곳에서 이어지면 점선만 */
const journey=st=>`<div class="journey">${st.go?`<p>${st.dep?`<strong>${st.dep} 출발</strong>`:""}${esc(st.go)}</p>`:""}</div>`;
function viewSchedule(){
  const d=BY[dayId],i=DAYS.indexOf(d),prev=DAYS[i-1],next=DAYS[i+1];
  const strip=SHORT||DAYS.length<2?"":`<div class="day-strip" role="tablist" aria-label="날짜 바로 선택" style="--cols:${Math.min(DAYS.length,7)};--cols-wide:${Math.min(DAYS.length,14)}">${DAYS.map(x=>`<button type="button" role="tab" aria-selected="${x===d}" class="${x===d?"on ":""}${/[토일]/.test(x.w)?"weekend":""}" data-day="${x.id}"><span class="day-weekday">${x.w}</span><strong class="day-number">${Number(x.date.slice(8))}</strong></button>`).join("")}</div>`;
  const head=SHORT?`<p class="dayhead one"><span class="day-date">${d.md} ${d.w}</span> · ${esc(d.title)}</p>`:`<div class="dayhead"><p class="day-date">${d.md.replace(".","월 ")}일 ${d.w}요일</p><p class="day-title">${esc(d.title)}</p></div>`;
  const go=(x,text)=>x?`<button type="button" data-day="${x.id}">${text}</button>`:"<span></span>";
  return{body:strip+head+`<div class="tl">${d.stops.map((st,si)=>(si?journey(st):"")+stopHTML(st,si)).join("")}</div><div class="pn">${go(prev,"‹ "+(prev||{}).md)}${go(next,(next||{}).md+" ›")}</div>`};
}

/* ---------- 그리기 ---------- */
const VIEWS={"일정":viewSchedule,"장소":()=>viewGroups("장소"),"맛집":()=>viewGroups("맛집"),"정보":()=>viewGroups("정보"),"체크리스트":viewCheck};
const viewKey=()=>tab==="일정"?tab+":"+dayId:GROUPS[tab]?tab+":"+currentSub(tab)+(queries[tab]?":q":""):tab;
function render(restore=true,storeScroll=true){
  if(storeScroll)scrollByView[viewKey()]=window.scrollY;
  const v=VIEWS[tab]();
  main.innerHTML=`<header class="brand"><h1>${esc(T.title)}</h1></header>${v.search?'<div id="search-slot"></div>':""}${v.pills||""}<div id="view-body">${v.body}</div>`;
  if(v.search){if(qEl.value!==queries[tab])qEl.value=queries[tab];qx.hidden=!qEl.value;main.querySelector("#search-slot").replaceWith(searchPanel);searchPanel.hidden=false}else searchPanel.hidden=true;
  nav.innerHTML=TABS.map(t=>{const on=t.day?tab==="일정"&&t.day===dayId:t.k===tab;return `<button type="button" ${t.day?`data-day="${t.day}"`:`data-tab="${t.k}"`} class="${on?"on":""}" aria-current="${on?"page":"false"}">${svgIcon(t.svg)}<span>${t.k}</span></button>`}).join("");
  TAB.set(tab);
  if(restore)requestAnimationFrame(()=>window.scrollTo(0,scrollByView[viewKey()]||0));
}
function renderBody(){const body=document.getElementById("view-body");if(body)body.innerHTML=VIEWS[tab]().body;qx.hidden=!qEl.value}
/* 펼친 제목을 눌러 접으면 화면이 제목 자리로 돌아온다 */
function toggleRow(button){
  const row=button.closest(".fold"),body=row.querySelector(":scope > .fold-body"),key=row.dataset.fold,opening=!row.classList.contains("open");
  if(opening){body.innerHTML=entryBody(BY[button.dataset.row],row.dataset.ctx||"");body.hidden=false;openRows.add(key)}
  else{
    const top=row.getBoundingClientRect().top,stick=parseFloat(getComputedStyle(button).top)||0;
    if(top<stick)window.scrollTo(0,top+window.scrollY-stick);
    body.hidden=true;body.innerHTML="";openRows.delete(key);
  }
  row.classList.toggle("open",opening);button.setAttribute("aria-expanded",String(opening));
}

/* ---------- 뒤로 가기 ----------
   탭 · 서브 탭 · 날짜를 옮길 때마다 브라우저 기록을 한 칸 쌓아, 휴대폰의 뒤로 가기가 앞 화면(검색어 · 보던 자리까지)으로 돌아간다. 돌아갈 곳이 없으면 사이트를 나간다.
   화면을 옮기는 버튼을 새로 만들면 꼭 step을 거친다 */
const here=()=>({tab,dayId,sub:GROUPS[tab]?currentSub(tab):"",q:queries[tab]||"",y:window.scrollY});
function step(move){
  const from=here();scrollByView[viewKey()]=from.y;move();const to=here();
  if(["tab","dayId","sub","q"].every(k=>from[k]===to[k]))return;
  to.y=null; /* 앞으로 가기로 다시 오면 그 화면에서 마지막에 보던 자리 */
  try{history.replaceState({app:from},"");history.pushState({app:to},"")}catch(_){}
}
function show(s){
  tab=s.tab;if(BY[s.dayId])dayId=s.dayId;
  if(s.sub){subByTab[tab]=s.sub;SUB.set(subByTab)}
  if(tab in queries)queries[tab]=s.q||"";
  render(false,false);
  requestAnimationFrame(()=>window.scrollTo(0,s.y==null?scrollByView[viewKey()]||0:s.y));
}
window.addEventListener("popstate",ev=>{const s=ev.state&&ev.state.app;if(s&&NAMES.includes(s.tab))show(s)});
/* 장소 · 맛집의 날짜 버튼이나 검색 결과로 일정에 가면 그 카드로 내려가 잠깐 테두리로 알린다 */
function flash(si){requestAnimationFrame(()=>requestAnimationFrame(()=>{const a=main.querySelectorAll("article.stop")[si];if(!a)return;window.scrollTo(0,a.getBoundingClientRect().top+window.scrollY-12);a.classList.add("hit");setTimeout(()=>a.classList.remove("hit"),1600)}))}
document.addEventListener("click",ev=>{
  const at=sel=>ev.target.closest(sel);let el;
  if(el=at("[data-row]"))return toggleRow(el);
  if(el=at("[data-sub]"))return step(()=>{subByTab[tab]=el.dataset.sub;SUB.set(subByTab);queries[tab]="";render(true,false)});
  if(el=at("[data-day]")){step(()=>{dayId=el.dataset.day;tab="일정";render(true,false)});if(el.dataset.st!==undefined)flash(Number(el.dataset.st));return}
  if(el=at("[data-tab]"))step(()=>{tab=el.dataset.tab;render(true,false)});
});
document.addEventListener("change",ev=>{const c=ev.target.closest("input[data-check]");if(!c)return;if(c.checked)checks[c.dataset.check]=true;else delete checks[c.dataset.check];CHECKS.set(checks);renderBody()});
qEl.addEventListener("input",()=>{queries[tab]=qEl.value;renderBody()});
qx.addEventListener("click",()=>{qEl.value="";queries[tab]="";renderBody();qEl.focus()});
window.addEventListener("scroll",()=>{scrollByView[viewKey()]=window.scrollY},{passive:true});
/* 받지 못한 사진은 깨진 그림 대신 빈칸으로 둔다 */
document.addEventListener("error",ev=>{if(ev.target.tagName==="IMG")ev.target.style.visibility="hidden"},true);

/* ---------- 처음 그리기 ---------- */
/* 새 일정을 받느라 다시 연 것이면 보던 자리 그대로, 아니면 오늘 일정 */
const back=RESUME.get(null);RESUME.clear();
if(back&&Date.now()-back.at<20000&&NAMES.includes(back.s.tab)){back.open.forEach(k=>openRows.add(k));show(back.s)}else render(false);

/* ---------- 새 일정 받기 ----------
   일정을 고쳐 올리면 다음에 열거나 돌아왔을 때 저절로 새 일정으로 바뀐다. 읽는 도중이면 바꾸지 않고 '새 일정 보기' 단추를 띄운다 */
let touched=false,shownToday=todayId(),hiddenAt=0;
["pointerdown","touchmove","wheel","keydown"].forEach(t=>window.addEventListener(t,()=>{touched=true},{passive:true}));
function reopen(version){TRIED.set(version);RESUME.set({at:Date.now(),s:here(),open:[...openRows]});location.reload()}
async function checkNew(){
  if(!/^https?:$/.test(location.protocol))return;
  try{
    const url=location.pathname.replace(/index\.html$/,""),res=await fetch(url,{cache:"no-cache"});
    if(!res.ok)return;
    const html=await res.text(),version=(html.match(/<meta name="version" content="([^"]+)"/)||[])[1];
    if(!version||version===T.version)return;
    if(window.caches&&T.offline)await (await caches.open(T.cache)).put(url,new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8"}}));
    if(!touched&&TRIED.get("")!==version)return reopen(version);
    if(document.querySelector(".fresh"))return;
    const b=document.createElement("button");b.type="button";b.className="fresh";b.textContent="새 일정 보기";b.onclick=()=>reopen(version);document.body.append(b);
  }catch(_){}
}
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){hiddenAt=Date.now();return}
  if(Date.now()-hiddenAt<30000)return; /* 지도만 잠깐 보고 온 것은 그대로 둔다 */
  const today=todayId();
  if(today!==shownToday){shownToday=today;if(tab==="일정")step(()=>{dayId=today;render(true,false)})}
  touched=false;checkNew();
});
window.addEventListener("load",()=>{
  checkNew();
  /* 한 번 열면 인터넷이 없어도 열린다: sw.js가 페이지와 사진을 이 기기에 둔다 */
  if("serviceWorker" in navigator&&/^https?:$/.test(location.protocol))navigator.serviceWorker.register("sw.js").then(()=>navigator.serviceWorker.ready).then(reg=>{
    if(T.offline&&!(navigator.connection&&navigator.connection.saveData))setTimeout(()=>reg.active&&reg.active.postMessage("photos"),3000);
  }).catch(()=>{});
});
})();
