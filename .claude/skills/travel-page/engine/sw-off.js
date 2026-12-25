/* build.js가 만든다(trip.js의 offline:false). 예전에 이 기기에 둔 페이지와 사진을 지우고 물러난다 */
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",ev=>ev.waitUntil((async()=>{await caches.delete({{CACHE}});await self.registration.unregister()})()));
