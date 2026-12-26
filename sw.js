const CACHE="medias-web-v2";
const ASSETS=["./","./index.html","./style.css","./app.js","./store.js","./manifest.webmanifest",
  "./vendor/sql-wasm.js","./vendor/sql-wasm.wasm","./vendor/fflate.js",
  "./icons/icon-180.png","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("medias-web-") && k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
  const request=event.request, url=new URL(request.url);
  if(request.method!=="GET" || url.origin!==self.location.origin || !url.pathname.startsWith(new URL("./",self.location.href).pathname)) return;
  if(request.mode==="navigate") {
    event.respondWith(fetch(request).catch(()=>caches.match("./index.html")));return;
  }
  event.respondWith(caches.match(request).then(hit=>hit || fetch(request)));
});
