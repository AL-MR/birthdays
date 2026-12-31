// Keeps the whole app on the device, so it opens without internet.
// VERSION is the release, CONTENT a fingerprint of the files listed below, and
// PRINTS a short one of each. "npm run release:stamp" writes the last two: any
// change makes a new, complete copy.
const VERSION='2.1.0';
const CONTENT='bf44af7142028714a91bbe52daa2618917a337d07fe6a066735c7f51e9b472f0';
const SCOPE=new URL('./',self.location.href);
// Other apps on this site share the same cache storage, so only ever touch
// names that start like this. "kin" was the app's first name; keep it, or
// copies saved by earlier releases would never be removed.
const PREFIX='kin-shell-'+SCOPE.pathname+'-';
const CACHE=PREFIX+VERSION+'-'+CONTENT.slice(0,12);
const FILES=[
 './','./index.html','./startup.js','./bootstrap.js','./style.css',
 './manifest.webmanifest','./manifest-ar.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./apple-touch-icon.png',
 './app.js','./state.js','./core.js','./hijri-data.js','./domain.js','./birthdays.js','./backup.js','./family-store.js','./device.js','./address.js','./platform.js',
 './i18n.js','./arabic.js','./help.js','./ui.js','./icons.js','./moon.js','./views.js','./settings.js','./date-fields.js','./date-page.js','./person-page.js','./person-form.js','./sharing.js','./calendar-export.js','./install.js','./offline.js',
 './documents.js','./document-ui.js','./vendor/pdf-lib.min.js','./vendor/pako.min.js','./vendor/qr.js','./code.js',
 './fonts/IBMPlexSansArabic-Regular.woff2','./fonts/IBMPlexSansArabic-Medium.woff2','./fonts/IBMPlexSansArabic-SemiBold.woff2',
 './fonts/OFL-Plex.txt','./vendor/lucide-LICENSE.txt','./vendor/pako-LICENSE.txt','./vendor/pdf-lib-LICENSE.txt','./vendor/qr-LICENSE.txt'
];
const PRINTS={'address.js':'55a768e91409','app.js':'2491f8cd4a39','apple-touch-icon.png':'834467103a8a','arabic.js':'f0952b902a0c','backup.js':'3d69cc959de4','birthdays.js':'a5ca755bd00e','bootstrap.js':'d4cc1bc75a74','calendar-export.js':'6c0da3a7527c','code.js':'2ea9b7ce2890','core.js':'d7b3fe722427','date-fields.js':'11b263cbe47e','date-page.js':'d39a2636b9c2','device.js':'8fd2026d00f0','document-ui.js':'ff813059891d','documents.js':'7b361b3fa08e','domain.js':'5503849cd1b4','family-store.js':'4455d31b544e','fonts/IBMPlexSansArabic-Medium.woff2':'c72f6986f50d','fonts/IBMPlexSansArabic-Regular.woff2':'74112e1b7bf2','fonts/IBMPlexSansArabic-SemiBold.woff2':'869b2acd0a96','fonts/OFL-Plex.txt':'37784b44044a','help.js':'dc5b39386b3d','hijri-data.js':'0cde2cbfba4b','i18n.js':'f360f136b378','icon-192.png':'dc6ec903775e','icon-512.png':'e049286d8f54','icon-maskable-512.png':'2cef150a8a5d','icon.svg':'ca191a0d6734','icons.js':'fc3af99ea0ee','index.html':'109c44a38dda','install.js':'10cf78381650','manifest-ar.webmanifest':'a8a45fb11a59','manifest.webmanifest':'84ba587f1291','moon.js':'8f86b26101e8','offline.js':'cf16db3e31a8','person-form.js':'7678b8971037','person-page.js':'db6f27bf7efa','platform.js':'930bc126a45f','settings.js':'3fcac1cd05a5','sharing.js':'00fd181800f0','startup.js':'1f5a3123c2cf','state.js':'38626c6478a5','style.css':'df120287ed12','ui.js':'56addd230eb5','vendor/lucide-LICENSE.txt':'b495047bd93a','vendor/pako-LICENSE.txt':'a04665b3b2de','vendor/pako.min.js':'29cfa0542b98','vendor/pdf-lib-LICENSE.txt':'f2c9fc00fdb6','vendor/pdf-lib.min.js':'0f9a5cad0794','vendor/qr-LICENSE.txt':'c02e2031837d','vendor/qr.js':'2624cfc31aee','views.js':'a2520096a08d'};
const HOME=new URL('./index.html',SCOPE).href,LISTED=new Set(FILES.map(path=>new URL(path,SCOPE).href));
const print=async answer=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await answer.clone().arrayBuffer())).slice(0,6)].map(n=>n.toString(16).padStart(2,'0')).join('');
// Ask the server whether each file has changed; unchanged files cost no data.
// A cache on the way may still answer with a file of the last release, and two
// releases must never mix. An address it has not seen before gets past it.
async function store(urls){
 const cache=await caches.open(CACHE);
 await Promise.all(urls.map(async url=>{
  const expected=PRINTS[url.slice(SCOPE.href.length)||'index.html'];
  let answer=await fetch(url,{cache:'no-cache'});
  if(answer.ok&&await print(answer)!==expected)answer=await fetch(url+'?'+expected,{cache:'no-cache'});
  if(!answer.ok)throw Error(answer.status+' '+url);
  // Browsers refuse to open a page from an answer that was redirected, so make a
  // new one. Safari would also go on using a file from its memory after an update,
  // for as long as the server allowed. Make it ask this worker every time.
  const headers=new Headers(answer.headers);headers.set('Cache-Control','no-cache');
  await cache.put(url,new Response(answer.body,{headers}));
 }));
}

// A release is kept only when every file has arrived. The first one starts by
// itself; an update waits until the person presses "Update app". If only this
// file was published again, the copy in use has the same name and must stay.
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const inUse=(await caches.keys()).includes(CACHE);
 try{await store([...LISTED])}catch(error){if(!inUse)await caches.delete(CACHE);throw error}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
// Fetch again whatever the browser has removed to save space. A page asks for
// many files at the same time, so do this only once for all of them.
let completing=null;
function complete(){
 return completing??=(async()=>{
  const cache=await caches.open(CACHE),missing=[];
  for(const url of LISTED)if(!await cache.match(url))missing.push(url);
  if(missing.length)await store(missing);
 })().finally(()=>{completing=null});
}
// Another tab of version 1 has already started this release, and that version
// then waits for something that has happened before. Open the page again.
async function reopen(tab){
 const page=new URL(tab.url);page.search='?new';await tab.navigate(page.href).catch(()=>{});
}
self.addEventListener('message',event=>{
 if(event.origin!==SCOPE.origin||event.source?.type!=='window')return;
 try{const sender=new URL(event.source.url);if(sender.origin!==SCOPE.origin||!sender.pathname.startsWith(SCOPE.pathname))return}catch{return}
 if(event.data?.type==='SKIP_WAITING')event.waitUntil(self.registration.waiting?self.skipWaiting():reopen(event.source));
 // The page says that it works without internet only after this answer. If a saved file is
 // wrong and the app cannot start, the page asks for every file again.
 if(event.data?.type==='COMPLETE')event.waitUntil((event.data.again?store([...LISTED]):complete()).then(()=>true,()=>false).then(ready=>event.ports[0]?.postMessage(ready)));
});
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==SCOPE.origin||!url.pathname.startsWith(SCOPE.pathname))return;
 url.search=url.hash='';
 const opening=request.mode==='navigate',address=opening&&url.href===SCOPE.href?HOME:url.href;
 // Any other address below the app opens the app. A family link after # stays, also when
 // another program has written that # as %23.
 if(opening&&!LISTED.has(address)){
  const [,family]=/^%23(k1.*)/i.exec(url.pathname.slice(SCOPE.pathname.length))??[];
  event.respondWith(Response.redirect(SCOPE.href+(family?'#'+family:'')));return;
 }
 event.respondWith((async()=>{
  try{const hit=await (await caches.open(CACHE)).match(address);if(hit)return hit}catch{/* The cache cannot be opened: use the network. */}
  if(LISTED.has(address))event.waitUntil(complete().catch(()=>{}));
  return fetch(request);
 })());
});
