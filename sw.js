// Keeps a copy of the app itself on the phone so it opens without internet. It never sees or stores health records.
const V='mhr-6',FILES=['./','index.html','app.css','fit.js','phone.js','read.js','app.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','lib/claude.js','lib/jszip.min.js','lib/pdf.min.js','lib/pdf.worker.min.js',...['text-latin-400','text-latin-500','text-latin-700','display-latin-500','display-latin-700'].map(f=>`fonts/red-hat-${f}-normal.woff2`)];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mhr-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('message',e=>{if(e.data==='go')skipWaiting()});
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;e.respondWith(caches.open(V).then(c=>c.match(e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
