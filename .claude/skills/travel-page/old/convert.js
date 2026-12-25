/* 옛 방식 페이지(이스탄불 · 해남)의 데이터와 사진을 새 방식 폴더(trip.js · cards.js · photos/)로 옮긴 초안을 만든다.
   쓰는 법: node .claude/skills/travel-page/old/convert.js istanbul <새 폴더 경로> [--auto]
            node .claude/skills/travel-page/build.js <새 폴더 경로>
   옛 페이지의 시각을 그대로 옮긴다. --auto를 붙이면 머무는 시간과 이동 시간으로 다시 계산하게 둔다.
   옮긴 뒤 할 일: photo-credits.md를 보고 photos.json의 credit · license를 채우고, place.js로 장소 위치를 넣고, check.js의 경고를 고친다. */
const fs=require('fs'),path=require('path');
const L=require('../lib.js');
const chromium=require('../browser.js')();
const trip=process.argv[2],out=path.resolve(process.argv[3]||''),keepLeave=!process.argv.includes('--auto');
if(!['istanbul','haenam'].includes(trip)||!process.argv[3]||fs.existsSync(path.join(out,'index.html'))){console.log('쓰는 법: node .claude/skills/travel-page/old/convert.js istanbul <새 폴더 경로> (이미 페이지가 있는 폴더에는 쓰지 않는다)');process.exit(1)}
(async()=>{
  const b=await chromium.launch(),p=await b.newPage();
  await p.goto('file://'+path.join(L.ROOT,trip,'index.html'));await p.waitForTimeout(1500);
  const old=await p.evaluate(isIst=>{
    if(isIst)return{entries:ENTRIES,imgs:IMGS,hotel:HOTEL,groups:RESTAURANT_REGION_GROUPS.map(g=>[g.name,g.note]),info:INFO_IDS,tips:TIP_IDS,guide:GUIDE_FIRST,stopOwn:DAYS.map(d=>d.blocks[0].i.map(stop=>{const ids=(stop.rel||[]).filter(id=>BY[id]);return stop.q&&stop.placeId&&BY[stop.placeId]?stop.placeId:(stop.q?ids.find(id=>LOCAL[id]===stop.q):null)})),stopMap:DAYS.map(d=>d.blocks[0].i.map(s=>s.q?(s.map||gmap(s.q)):''))};
    return{entries:ENTRIES,imgs:IMGS,hotel:HOTEL,img:IMG,check:CHECK,pt:PT,kakao:DAYS.map(d=>d.stops.map(s=>s.n?kakao(s.n):''))};
  },trip==='istanbul');
  await b.close();
  fs.mkdirSync(out+'/photos',{recursive:true});
  const photos={},srcName={};
  const put=(name,src,alt,tall)=>{ // data:,N → 파일
    const n=+String(src).replace('data:,',''),raw=old.imgs[n];if(!raw)return null;
    if(!srcName[src]){srcName[src]=name;const m=raw.match(/^data:image\/(\w+);base64,(.*)$/s);fs.writeFileSync(`${out}/photos/${name}.webp`,Buffer.from(m[2],'base64'))}
    photos[name]=photos[name]||{alt,credit:'',license:'',...(tall?{tall:1}:{})};
    if(srcName[src]!==name&&!fs.existsSync(`${out}/photos/${name}.webp`))fs.copyFileSync(`${out}/photos/${srcName[src]}.webp`,`${out}/photos/${name}.webp`);
    return name;
  };
  const goOf=m=>String(m||'').replace(/^\d{1,2}:\d{2} 출발 · /,'').replace(/약 /g,'');
  const conv=b=>b.t==='rows'?{...(b.h?{h:b.h}:{}),rows:b.i}:b.t==='p'?{...(b.h?{h:b.h}:{}),p:b.x}:b.t==='ul'||b.t==='ol'?{...(b.h?{h:b.h}:{}),[b.t]:b.i}:b.t==='table'?{...(b.h?{h:b.h}:{}),table:[b.head,...b.i]}:b.t==='links'?(b.source?null:{...(b.h?{h:b.h}:{}),links:b.i}):b.t==='tk'?{ticket:b.h,date:b.d,rows:b.r,note:b.n}:null;
  const cards=[],skipped=[];
  old.entries.filter(e=>e.tab!=='일정').forEach(e=>{
    const tab=e.tab==='팁'||e.tab==='준비'?'정보':e.tab,c={id:e.id.toLowerCase().replace(/[^a-z0-9-]/g,'-'),tab,title:e.title};
    if(e.group&&tab!=='정보')c.group=e.group;
    if(trip==='istanbul'&&tab==='정보'){c.group=old.info.includes(e.id)?'여행 정보':old.tips.includes(e.id)?'여행 팁':undefined;if(!c.group)c.tab='이동'}
    if(e.sub!=null)c.sub=e.sub;
    if(old.guide&&old.guide.includes(e.id))c.guide=true;
    const ph=(e.blocks||[]).find(b=>b.t==='photo');if(ph)put(c.id,ph.src,ph.alt,ph.cls==='portrait');
    const bl=(e.blocks||[]).filter(b=>b.t!=='photo'&&b.t!=='actions');
    if(c.tab==='음식'){c.local=e.local;c.about=(bl.find(b=>b.t==='p'&&!b.h)||{}).x;c.where=(bl.find(b=>b.h==='먹는 곳')||{}).x;c.memo=(bl.find(b=>/참고/.test(b.h||''))||{}).x;c.price=(bl.find(b=>b.h==='가격')||{}).x}
    else if(c.tab==='장소'||c.tab==='맛집'){
      const about=bl.find(b=>b.t==='p'&&(b.h==='어떤 곳'||!b.h)),memo=bl.find(b=>b.h==='메모'),info=bl.find(b=>b.h==='정보'),cau=bl.find(b=>b.h==='주의할 점');
      if(about)c.about=about.x;if(memo)c.memo=memo.i||[].concat(memo.x);if(info){const M={'현지 이름':'local','주소':'address','운영':'hours','영업시간':'hours','전화':'phone','가격대':'price','입장료':'price','입장':'price','요금':'price','가는 법':'how'};info.i.forEach(r=>{const k=M[r[0]];if(k&&!c[k]&&!r[2])c[k]=r[1];else if(!(k==='phone'&&c.phone))(c.rows=c.rows||[]).push(r)})}if(cau)c.caution=cau.i;
      const rest=bl.filter(b=>![about,memo,info,cau].includes(b)).map(conv).filter(Boolean);if(rest.length)c.blocks=rest;
    } else c.blocks=bl.map(conv).filter(Boolean);
    if(e.map)c.map=e.map;
    if(e.tel&&!c.phone)c.phone=e.tel.replace('tel:','');
    if(e.t&&old.pt&&old.pt[e.t])c.pos=[old.pt[e.t][1],old.pt[e.t][0]];
    cards.push(c);
  });
  const lc=x=>x.toLowerCase().replace(/[^a-z0-9-]/g,'-');
  const days=old.entries.filter(e=>e.tab==='일정').map((e,di)=>{
    const stops=(e.stops||e.blocks[0].i),[y,m]=e.date.ym.split('.');
    const list=stops.map((s,si)=>{
      const o={},hm=String(s.time).match(/^\d{1,2}:\d{2}/);o.at=hm?hm[0].padStart(5,'0'):s.time;o.title=s.title;
      if(s.stay&&L.parseMin(s.stay)!=null)o.stay=s.stay;
      if(s.move&&si){const g=goOf(s.move);if(!L.parseGo(g).bad.length)o.go=g;else skipped.push(y+'-'+m+'-'+e.date.d+' '+s.title+' ← '+s.move)}
      const own=old.stopOwn?old.stopOwn[di][si]:(s.rel||[]).find(id=>{const x=old.entries.find(z=>z.id===id);return x&&s.n&&x.map&&x.map===old.kakao[di][si]});
      if(own)o.place=lc(own);
      const rel=[...(s.placeId&&s.placeId!==own?[s.placeId]:[]),...(s.rel||[])].filter(x=>x!==own&&old.entries.some(z=>z.id===x)).map(lc);if(rel.length)o.rel=rel;
      if(s.key)o.key=[].concat(s.key);
      const map=old.stopMap?old.stopMap[di][si]:old.kakao[di][si];if(map)o.map=map;
      if(s.t&&old.pt&&old.pt[s.t])o.pos=[old.pt[s.t][1],old.pt[s.t][0]];
      if(s.links)o.links=s.links;
      if(s.photos&&s.photos.length)o.photo=s.photos.map((ph,k)=>put(`${e.id}-${si}-${k}`,ph.src,ph.alt));
      else if(s.img)o.photo=put(`${e.id}-${si}`,old.img[s.img],s.title);
      else if(s.noPhoto||old.img)o.photo=false;
      o.tbd=false;
      return o;
    });
    if(keepLeave)stops.forEach((s,si)=>{const n=stops[si+1];if(!n)return;const dep=(String(n.moveAt||n.move||'').match(/\d{1,2}:\d{2}/)||[])[0];if(dep){list[si].leave=dep.padStart(5,'0');}});
    else list.forEach((o,si)=>{if(si&&o.go&&!/비행기/.test(o.go)&&list[si-1].stay)delete o.at});
    return{date:`${y}-${m}-${String(e.date.d).padStart(2,'0')}`,title:e.title,stops:list};
  });
  const cfg=trip==='istanbul'?{title:'이스탄불',kind:'long',map:'google',lang:'tr',tz:'Europe/Istanbul',base:'호텔',hotel:old.hotel,groups:{"맛집":Object.fromEntries(old.groups)},days}:{title:'해남',kind:'short',map:'kakao',lang:'ko',tz:'Asia/Seoul',phone:true,nav:true,hotel:old.hotel,check:old.check.map(g=>({title:`${g.n} · ${g.w}`,items:g.i.map(x=>x.slice(1))})),days};
  fs.writeFileSync(out+'/trip.js','module.exports = '+JSON.stringify(cfg,null,1)+';\n');
  fs.writeFileSync(out+'/cards.js','module.exports = [\n'+cards.map(c=>JSON.stringify(c)).join(',\n')+'\n];\n');
  fs.writeFileSync(out+'/photos/photos.json',JSON.stringify(photos,null,1));
  fs.copyFileSync(path.join(L.ROOT,trip,'icon.svg'),out+'/icon.svg');
  if(skipped.length)console.log('숫자가 없어 옮기지 않은 이동 글 '+skipped.length+'개\n  '+skipped.join('\n  '));
  console.log(trip,'날짜',days.length,'카드',cards.length,'사진',Object.keys(photos).length);
})();
