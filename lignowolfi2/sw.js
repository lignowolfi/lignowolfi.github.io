// LignoWolfi 2 (iPhone) – App startet immer sofort aus dem Speicher; neue Fassung wird im Hintergrund geholt (gilt ab dem nächsten Start)
const V='lw2-3';const DATEIEN=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','vgl.js','vgl-worker.js','dendro.js','foto.js','sym_normal.png','sym_umgekehrt.png','pfeil_tafel.jpg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(DATEIEN.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
function mitFrist(p,ms){return new Promise((ok,nein)=>{const t=setTimeout(()=>nein(new Error('Zeit')),ms);p.then(r=>{clearTimeout(t);ok(r)},e=>{clearTimeout(t);nein(e)})})}
self.addEventListener('fetch',e=>{const rq=e.request;if(rq.method!=='GET')return;const u=new URL(rq.url);if(u.origin!==location.origin)return;if(/\.lwdb$/.test(u.pathname))return;
 const key=rq.mode==='navigate'?'index.html':rq;
 e.respondWith(caches.open(V).then(async c=>{const alt=await c.match(key,{ignoreSearch:true});
  const neu=mitFrist(fetch(rq,{cache:'no-cache'}),4000).then(r=>{if(r&&r.ok)c.put(key,r.clone());return r});
  if(alt){e.waitUntil(neu.catch(()=>{}));return alt}
  return neu.catch(()=>c.match('index.html'))}))});
