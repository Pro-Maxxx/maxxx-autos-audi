const CACHE='maxxx-audi-v18';
const base=self.registration.scope;
const urls=['./','index.html','app.js','audi.js','fleet.js','journal.js','resume.js','theme.js','theme.css','order.js','ocr/fra.traineddata','dossier.js','faults.js','sport.css','occasion.js','design.css','scan.js','ocr/tesseract.min.js','ocr/worker.min.js','ocr/tesseract-core-lstm.wasm.js','ocr/eng.traineddata','vehicles.js','folders.js','style.css','conceptc.jpg','activesphere.jpg','grandsphere.jpg','gallery.js',"catalog.zip","contours.zip","maxxx.css","show/54.jpg","show/4.jpg","show/67.jpg","show/48.jpg","show/29.jpg","show/60.jpg","show/13.jpg","show/94.jpg","show/84.jpg","show/25.jpg","show/8.jpg","show/71.jpg","show/98.jpg","show/77.jpg","show/35.jpg","show/80.jpg","show/46.jpg","show/72.jpg","show/31.jpg","show/52.jpg",'icon.svg','rings.svg','zip.js','manifest.webmanifest','audi-192.png','audi-512.png','logos/audi.png','logos/odis.svg'].map(f=>new URL(f,base).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('maxxx-audi-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&urls.includes(e.request.url))e.respondWith(caches.open(CACHE).then(async c=>await c.match(e.request)||fetch(e.request)))
});

