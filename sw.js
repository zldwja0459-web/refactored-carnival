// 앱 화면의 정적 파일만 저장합니다. 편성표/인증/Firestore 데이터는 저장하지 않습니다.
const CACHE='dispatch-shell-v3';
const SHELL=['./','./index.html','./style.css','./app.js','./xlsx.js','./roster-model.js','./firebase-config.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dispatch-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!SHELL.some(p=>new URL(p,self.registration.scope).href===u.href))return;e.respondWith(fetch(e.request).then(async res=>{if(res.ok)(await caches.open(CACHE)).put(e.request,res.clone());return res;}).catch(()=>caches.match(e.request)));});
