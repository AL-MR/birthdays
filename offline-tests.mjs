import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// Runs the real worker with a simulated browser around it.
const code=fs.readFileSync('dist/sw.js','utf8');
const version=code.match(/const VERSION='([^']+)'/)[1],content=code.match(/const CONTENT='([^']*)'/)[1];
assert.match(content,/^[a-f0-9]{64}$/,'Run "npm run release:stamp"');
const cacheName=`kin-shell-/family/-${version}-${content.slice(0,12)}`;
const files=[...new Set([...code.match(/const FILES=\[([^\]]+)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map(([,path])=>path||'index.html'))].length+1; // "./" and "index.html" are two addresses.
const text=path=>fs.readFileSync('dist/'+path).toString().replaceAll('\r\n','\n');
const file=path=>/\.(png|woff2)$/.test(path)?fs.readFileSync('dist/'+path):text(path);
// "stale" files come from a cache on the way, "altered" ones from a host that
// changes what it sends, and "redirected" ones from a host that moves addresses.
function environment({failInstall=false,failCacheRead=false,networkAvailable=false,source=code,stale={},altered={},redirected=[]}={}){
 const handlers={},stores=new Map([['kin-shell-/family/-old',new Map()],['kin-shell-/other/-old',new Map()],['unrelated-cache',new Map()]]);let skips=0,claims=0,networkCalls=0;const asked=[];
 const key=request=>{const u=new URL(typeof request==='string'?request:request.url);u.search='';u.hash='';return u.href};
 const caches={async open(name){if(!stores.has(name))stores.set(name,new Map());const entries=stores.get(name);return {
  async put(request,response){entries.set(key(request),new Response(await response.arrayBuffer(),{headers:{redirected:String(response.redirected),'cache-control':response.headers.get('cache-control')}}))},
  async match(request){if(failCacheRead)throw Error('Cache unavailable');return entries.get(key(request))?.clone()}}},
  async keys(){return [...stores.keys()]},async delete(name){return stores.delete(name)}};
 async function fetchFile(address,init){
  if(failInstall)throw Error('Network failure');
  assert.equal(init?.cache,'no-cache','Never store a file without asking the server whether it changed');
  const url=new URL(address),path=url.pathname.replace('/family/','')||'index.html';assert.ok(fs.existsSync('dist/'+path),path);asked.push(path+url.search);
  const response=new Response(altered[path]??(url.search?undefined:stale[path])??file(path));
  if(redirected.includes(path))Object.defineProperty(response,'redirected',{value:true});return response;
 }
 const registration={waiting:{}};
 const self={registration,location:new URL('https://family.test/family/sw.js'),addEventListener(name,handler){handlers[name]=handler},async skipWaiting(){skips++},clients:{async claim(){claims++}}};
 vm.runInNewContext(source,{self,caches,crypto,URL,Response,Headers,fetch:async(request,init)=>{if(typeof request==='string')return fetchFile(request,init);networkCalls++;if(networkAvailable)return new Response('network recovery');throw Error('Offline')}});
 return {stores,asked,registration,failInstall(value){failInstall=value},get skips(){return skips},get claims(){return claims},get networkCalls(){return networkCalls},
  async dispatch(type,extra={}){let result,handled=false;const waits=[];handlers[type]({...extra,waitUntil(p){waits.push(p)},respondWith(p){handled=true;result=p}});const value=await result;await Promise.all(waits);return {handled,result:value}}};
}
const page=(path='',mode='navigate')=>({request:{method:'GET',url:'https://family.test/family/'+path,mode}});
const ownWindow={origin:'https://family.test',source:{type:'window',url:'https://family.test/family/'}};

const e=environment();await e.dispatch('install');assert.equal(e.skips,0,'An update must not replace an open editor automatically');assert.equal(e.claims,0);assert.equal(e.stores.get(cacheName).size,files);
assert.equal(e.asked.length,files);assert.ok(e.asked.every(path=>!path.includes('?')),'An unchanged file is asked for once, so that it costs no data');
let r=await e.dispatch('fetch',page('#k1rDATA'));assert.equal(await r.result.text(),text('index.html'));
r=await e.dispatch('fetch',page('?utm_source=chat#k1rDATA'));assert.equal(await r.result.text(),text('index.html'),'Messaging apps add text to links');
for(const path of ['app.js','birthdays.js','backup.js','i18n.js','arabic.js','help.js','core.js','vendor/pako.min.js','vendor/qr.js','manifest.webmanifest','manifest-ar.webmanifest','icon-192.png','style.css']){r=await e.dispatch('fetch',page(path+'?v=3','cors'));assert.equal(await r.result.text(),Buffer.from(file(path)).toString())}
assert.equal(e.networkCalls,0,'Offline shell must not contact network');
// An address below the app that does not exist opens the app instead of an error page.
r=await e.dispatch('fetch',page('old-page'));assert.equal(r.result.status,302);assert.equal(r.result.headers.get('location'),'https://family.test/family/');
// Some programs write the # of a family link as %23.
r=await e.dispatch('fetch',page('%23k1rDATA-_9?x=1'));assert.equal(r.result.headers.get('location'),'https://family.test/family/#k1rDATA-_9');
r=await e.dispatch('fetch',page('%23else'));assert.equal(r.result.headers.get('location'),'https://family.test/family/');
assert.equal((await e.dispatch('fetch',{request:{method:'POST',url:'https://family.test/family/'}})).handled,false);assert.equal((await e.dispatch('fetch',{request:{method:'GET',url:'https://external.test/a'}})).handled,false);
assert.equal((await e.dispatch('fetch',{request:{method:'GET',url:'https://family.test/other/index.html',mode:'navigate'}})).handled,false,'Ignore navigation outside this app');

// Only the app's own windows may give orders.
await e.dispatch('message',{data:{type:'UNKNOWN'}});assert.equal(e.skips,0);
const strangers=[{},{origin:'https://external.test',source:{type:'window',url:'https://external.test/family/'}},{origin:'https://family.test',source:{type:'window',url:'https://family.test/other/'}},{origin:'https://family.test',source:{type:'worker',url:'https://family.test/family/'}}];
for(const sender of strangers)await e.dispatch('message',{data:{type:'SKIP_WAITING'},...sender});
assert.equal(e.skips,0,'Only an in-scope window may activate an update');
await e.dispatch('message',{...ownWindow,data:{type:'SKIP_WAITING'}});assert.equal(e.skips,1);
// A second tab of version 1 asks after the first one has started this release.
const reopened=[];e.registration.waiting=null;
await e.dispatch('message',{...ownWindow,source:{...ownWindow.source,url:ownWindow.source.url+'#k1rDATA',navigate:async url=>{reopened.push(url)}},data:{type:'SKIP_WAITING'}});
assert.equal(e.skips,1);assert.deepEqual(reopened,['https://family.test/family/?new#k1rDATA'],'A new address, or the browser would only jump within the page');
await e.dispatch('activate');assert.equal(e.claims,1);assert.ok(!e.stores.has('kin-shell-/family/-old'),'Copies saved under the first name are removed');assert.ok(e.stores.has('unrelated-cache'));assert.ok(e.stores.has('kin-shell-/other/-old'),'Do not evict another installation');

// "Ready for offline" is only reported when every file is there. Files that
// the browser removed to save space are fetched again.
async function complete(env,sender=ownWindow){const answers=[];await env.dispatch('message',{...sender,data:{type:'COMPLETE'},ports:[{postMessage:value=>answers.push(value)}]});return answers}
const saved=e.stores.get(cacheName),lost='https://family.test/family/arabic.js';
assert.deepEqual(await complete(e),[true]);saved.delete(lost);
assert.deepEqual(await complete(e,strangers[2]),[]);assert.ok(!saved.has(lost));
e.failInstall(true);assert.deepEqual(await complete(e),[false],'Say so when a file is still missing');
e.failInstall(false);assert.deepEqual(await complete(e),[true]);assert.ok(saved.has(lost));

const failed=environment({failInstall:true});await assert.rejects(failed.dispatch('install'),/Network failure/);assert.equal(failed.skips,0);assert.equal(failed.claims,0);assert.ok(!failed.stores.has(cacheName),'Half a release is not kept');
// The same release published again, with a connection that breaks: the copy in use stays.
e.failInstall(true);await assert.rejects(e.dispatch('install'),/Network failure/);assert.equal(e.stores.get(cacheName).size,files,'The app still opens without internet');e.failInstall(false);
const recovery=environment({failCacheRead:true,networkAvailable:true});await recovery.dispatch('install');const recovered=await recovery.dispatch('fetch',page('style.css','cors'));assert.equal(await recovered.result.text(),'network recovery');

// A cache between here and the server still holds two files of the last release.
const kept=async(env,path)=>env.stores.get(cacheName).get('https://family.test/family/'+path);
const mixed=environment({stale:{'core.js':'old core','index.html':'old page'}});await mixed.dispatch('install');
for(const path of ['core.js','index.html',''])assert.equal(await (await kept(mixed,path)).text(),text(path||'index.html'),'Two releases must never mix');
assert.equal(mixed.asked.filter(path=>/^core\.js\?[a-f0-9]{12}$/.test(path)).length,1);assert.equal(mixed.asked.length,files+3);
// A host that rewrites files, or answers index.html with a redirect, still works.
const host=environment({altered:{'style.css':'/* smaller */'},redirected:['index.html']});await host.dispatch('install');
assert.equal(await (await kept(host,'style.css')).text(),'/* smaller */');assert.equal((await kept(host,'index.html')).headers.get('redirected'),'false','Browsers refuse to open a page from a redirected answer');
assert.equal((await kept(host,'app.js')).headers.get('cache-control'),'no-cache','After an update no tab goes on with old files from memory');

// Another fingerprint is another copy, so a release never mixes old and new files.
const next=environment({source:code.replace(content,'f'.repeat(64))});await next.dispatch('install');assert.ok(next.stores.has(`kin-shell-/family/-${version}-ffffffffffff`));assert.ok(!next.stores.has(cacheName));
console.log('PASS: offline navigation and assets, query handling, unknown addresses, non-GET/external isolation, atomic install failure, a release published again, stale and rewritten files, redirects, explicit update activation, tabs of version 1, completeness reports and repair, cache cleanup. This is a service-worker simulation, not a device/browser installation test.');
