const CACHE="frecuencia107-shell-1.3.1";
const ROOT=new URL("./",self.location.href);
const FILES=["index.html","styles.css?v=1.3.1","app.mjs?v=1.3.1","core.mjs?v=1.3.1","media.mjs?v=1.3.1","galaxy.mjs?v=1.3.1","galaxy-core.mjs?v=1.3.1","galaxy.css?v=1.3.1","psi-data.mjs?v=1.3.1","tone.mjs?v=1.3.1","vault.mjs?v=1.3.1","vault-config.mjs?v=1.3.1","vault.css?v=1.3.1","cosmos.mjs?v=1.3.1","plasma-core.mjs?v=1.3.1","plasma.mjs?v=1.3.1","plasma.css?v=1.3.1","bowls.mjs?v=1.3.1","background-music.mjs?v=1.3.1","assets/music/orbita-107.mp3","assets/cosmos/cliffs.webp","assets/cosmos/pillars.webp","assets/cosmos/tarantula.webp","assets/cosmos/orion.svg","assets/avatar-107.svg","assets/sound/ocean.mp3","assets/sound/rain.mp3","assets/sound/wind.mp3","manifest.webmanifest","assets/portal.webp","assets/icon.svg","assets/icon-192.png","assets/icon-512.png"];
const BOWLS=[174,285,396,417,528,639,741,852,963].map(hz=>`assets/bowls/cuenco-${hz}.mp3`);
const allowed=new Set([...FILES,...BOWLS].map(p=>new URL(p,ROOT).href));
self.addEventListener("install",event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);for(const file of FILES){const url=new URL(file,ROOT);const res=await fetch(url,{cache:"reload",credentials:"same-origin",redirect:"error"});if(!res.ok)throw Error("shell unavailable");if(file==="index.html"&&!(await res.clone().text()).includes('id="compassForm"'))throw Error("not app shell");if(url.pathname.endsWith(".mjs")&&!(res.headers.get("content-type")||"").match(/javascript|ecmascript/))throw Error("invalid JS asset");await cache.put(url,res)}await self.skipWaiting()})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith("frecuencia107-shell-")&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener("fetch",event=>{const url=new URL(event.request.url);if(event.request.method!=="GET"||url.origin!==ROOT.origin)return;
 if(event.request.mode==="navigate"&&(url.pathname===ROOT.pathname||url.pathname===new URL("index.html",ROOT).pathname)){event.respondWith(fetch(event.request).catch(()=>caches.match(new URL("index.html",ROOT))));return}
 if(allowed.has(url.href)){event.respondWith((async()=>{
 const cached=await caches.match(url);if(!cached)return fetch(event.request);
 const range=event.request.headers.get("Range");
 if(!range)return cached;
 // Safari/iOS native audio requests byte ranges, including a 0–1 probe.
 const bytes=await cached.arrayBuffer(),size=bytes.byteLength,match=/^bytes=(\d*)-(\d*)$/.exec(range);
 let start,end;
 if(match){if(!match[1]){start=Math.max(0,size-Number(match[2]));end=size-1}else{start=Number(match[1]);end=match[2]?Math.min(size-1,Number(match[2])):size-1}}
 if(!match||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return new Response(null,{status:416,headers:{"Content-Range":`bytes */${size}`}});
 return new Response(bytes.slice(start,end+1),{status:206,headers:{"Content-Type":cached.headers.get("Content-Type")||"audio/mpeg","Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":String(end-start+1),"Accept-Ranges":"bytes"}});
 })())}
});
