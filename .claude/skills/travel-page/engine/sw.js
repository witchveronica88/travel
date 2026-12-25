/* build.js가 만든다. 한 번 연 여행 페이지가 인터넷 없이도 열리게 페이지와 사진을 이 기기에 둔다 */
const CACHE={{CACHE}},PHOTOS={{PHOTOS}},HOME=new URL("./",self.location).href;
self.addEventListener("install",ev=>{
  self.skipWaiting();
  ev.waitUntil(caches.open(CACHE).then(c=>c.add(new Request(HOME,{cache:"no-cache"}))).catch(()=>{}));
});
self.addEventListener("activate",ev=>ev.waitUntil((async()=>{
  /* 지운 사진은 치운다 */
  const keep=new Set(PHOTOS.map(p=>new URL(p,HOME).href)),c=await caches.open(CACHE);
  for(const r of await c.keys())if(r.url.startsWith(HOME+"photos/")&&!keep.has(r.url))await c.delete(r);
  await self.clients.claim();
})()));
/* 첫 화면이 다 뜬 뒤 나머지 사진을 한 장씩 받아 둔다 */
self.addEventListener("message",ev=>{if(ev.data==="photos")ev.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  for(const p of PHOTOS){
    const url=new URL(p,HOME).href;
    try{if(!await c.match(url)){const r=await fetch(url);if(r.ok)await c.put(url,r)}}catch(_){return}
  }
})())});
/* 페이지: 새것을 받되 1초가 넘게 걸리면 기기에 둔 것을 먼저 보여 준다(새것은 뒤에서 마저 받아, 앱 코드가 바꿔 준다) */
async function page(ev){
  const c=await caches.open(CACHE),old=await c.match(HOME);
  const fresh=fetch(HOME,{cache:"no-cache"}).then(async r=>{if(r.ok)await c.put(HOME,r.clone());return r});
  if(!old)return fresh;
  ev.waitUntil(fresh.catch(()=>{}));
  return Promise.race([fresh.then(r=>r.ok?r:old,()=>old),new Promise(done=>setTimeout(done,1000,old))]);
}
/* 사진 · 글꼴: 기기에 있으면 그것을, 없으면 받아서 둔다 */
async function stored(req){
  const c=await caches.open(CACHE),old=await c.match(req.url);
  if(old)return old;
  const r=await fetch(req);
  if(r.ok)await c.put(req.url,r.clone());
  return r;
}
self.addEventListener("fetch",ev=>{
  const req=ev.request,url=req.url.split("#")[0];
  if(req.method!=="GET")return;
  if(req.mode==="navigate"){if(url.split("?")[0].replace(/index\.html$/,"")===HOME)ev.respondWith(page(ev));return}
  if(url.startsWith(HOME+"photos/")||url.startsWith("https://cdn.jsdelivr.net/gh/orioncactus/pretendard"))ev.respondWith(stored(req));
});
