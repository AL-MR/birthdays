import {createBackup} from '../dist/backup.js';
import {test,expect,encode,person,born,names,rowOf,choose,device,watchClipboard,copiedText} from './helpers.mjs';

const name='<img src=x onerror=alert(1)>',somebody=person(1,name,born(2000,1,1)),records=[somebody,person(2,'Omar',born(2010,9,22))];
const hash=encode(records);
async function receive(page){await page.goto('./'+hash);await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden()}

test('release server sends anti-framing and privacy headers',async({request,baseURL})=>{
 // GitHub Pages does not support custom response headers. Its fallback is tested below.
 test.skip(new URL(baseURL).hostname!=='127.0.0.1','Header configuration belongs to the local/static server');
 const response=await request.get('./');expect(response.headers()['x-frame-options']).toBe('DENY');expect(response.headers()['referrer-policy']).toBe('no-referrer');expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
});

test('embedded Pages fallback never loads app code or reads device storage',async({page,baseURL})=>{
 const target=new URL('./',baseURL).href,parent=new URL(baseURL).protocol+'//embedding.test/',requests=[];
 await page.addInitScript(()=>{
  window.securityStorageReads=0;const original=Storage.prototype.getItem;
  Storage.prototype.getItem=function(...args){window.securityStorageReads++;return original.apply(this,args)};
 });
 // Simulate the public host, which has meta CSP but no framing response headers.
 await page.route(target,async route=>{const response=await route.fetch(),headers={...response.headers()};delete headers['x-frame-options'];delete headers['content-security-policy'];await route.fulfill({response,headers})});
 page.on('request',request=>requests.push(new URL(request.url()).pathname));
 await page.route(parent,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><iframe src="${target}"></iframe><iframe sandbox="allow-scripts" src="${target}"></iframe>`}));
 await page.goto(parent,{waitUntil:'domcontentloaded'});
 const ordinary=page.frameLocator('iframe').nth(0),sandboxed=page.frameLocator('iframe').nth(1);
 await expect(ordinary.locator('#embedded-notice')).toBeVisible();await expect(ordinary.locator('#add-button')).toHaveCount(0);
 await expect(ordinary.getByRole('link',{name:'Open Kul Aam'})).toHaveAttribute('rel','noopener noreferrer');
 // Chromium blocks ALL 'self' scripts/styles in an opaque-origin sandbox;
 // Firefox can run the safe notice. Both paths must expose no family data.
 expect((await sandboxed.locator('#today').allTextContents()).join('')).toBe('');await expect(sandboxed.locator('.person-row')).toHaveCount(0);
 for(const frame of page.frames().slice(1))expect(await frame.evaluate(()=>window.securityStorageReads)).toBe(0);
 expect(requests.some(path=>path.endsWith('/app.js')||path.endsWith('/sw.js'))).toBe(false);
});

test('names from others stay text in the review, the list, the birthdays and every window',async({page})=>{
 const dialogs=[];page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss()});
 const literal=async box=>{await expect(page.locator(box)).toContainText(name);expect(await page.locator('main img,#modal img').count(),box).toBe(0)};
 await page.goto('./'+hash);await literal('#modal-body');await page.locator('#confirm-merge').click();await expect(names(page)).toHaveText([name,'Omar']);
 await literal('#people');await literal('#next-birthday');await page.locator('#today').click();await literal('#other-date');await page.locator('#close-modal').click();
 await rowOf(page,somebody).click();await literal('#modal-title');await page.locator('#person-greeting').click();await expect(page.locator('#document-preview canvas')).toBeVisible();await literal('#document-text');await expect(page.locator('#greeting-name')).toHaveValue(name);await page.locator('#close-modal').click();
 await rowOf(page,somebody).click();await page.locator('#person-edit').click();await expect(page.locator('#person-name')).toHaveValue(name);await page.locator('#remove-person').click();await literal('#modal-body');await page.locator('#close-modal').click();
 await page.locator('#birthdays-tab').click();await literal('#birthday-list');
 expect(dialogs).toEqual([]);
});

test('family data never leaves in HTTP requests or referrers',async({page,baseURL})=>{
 const requests=[];page.on('request',request=>requests.push({url:request.url(),referrer:request.headers().referer||'',method:request.method(),body:request.postData()}));
 await watchClipboard(page);await receive(page);await page.locator('#share-button').click();await page.locator('#copy-share').click();await expect.poll(()=>copiedText(page)).toBe(new URL('./',baseURL).href+hash);
 await page.locator('#close-modal').click();await page.locator('#birthdays-tab').click();await page.locator('#print-open').click();await expect(page.locator('#document-preview canvas')).toBeVisible();
 expect(requests.length).toBeGreaterThan(0);
 const publicReferrers=['',new URL('style.css',baseURL).href];
 for(const request of requests){
  expect(new URL(request.url).origin).toBe(new URL(baseURL).origin);
  expect(decodeURIComponent(request.url)).not.toContain('#k1');expect(request.referrer).not.toContain('#k1');
  expect(['GET','HEAD']).toContain(request.method);expect(request.body).toBeNull();
  // A CSS-initiated font request can name its public stylesheet on Pages,
  // where only the document (not the CSS response) has no-referrer policy.
  expect(publicReferrers).toContain(request.referrer);
 }
});

test('damaged settings cannot break the first page or what another tab saves',async({page})=>{
 await page.addInitScript(()=>{if(!sessionStorage.damaged){sessionStorage.damaged=1;localStorage.setItem('kin.device.v1:'+location.pathname,'{"version":1,"groups":[{"id":"bad","name":"Broken","members":null}],"preferences":{"__proto__":{"polluted":true},"calendarReminder":"<b>","export":[]}}')}});
 const reminder=page.locator('#calendar-reminder');await receive(page);await page.locator('#birthdays-tab').click();await page.locator('#print-open').click();await expect(page.locator('#document-preview canvas')).toBeVisible();await page.locator('#close-modal').click();await page.locator('#ics-open').click();await expect(reminder).toHaveValue('day');
 await page.evaluate(()=>localStorage.setItem('kin.device.v1:'+location.pathname,'{"version":1,"groups":[{"id":"bad","name":12}],"preferences":{"constructor":{},"entryCalendar":"g"}}'));
 await reminder.selectOption('week');const file=page.waitForEvent('download');await page.locator('#download-calendar').click();await file;await expect(page.locator('#birthday-list')).toContainText(name);
 const {groups,preferences}=await device(page);expect(groups).toEqual([]);expect(preferences.calendarReminder).toBe('week');expect(Object.hasOwn(preferences,'constructor')).toBe(false);
});

// These tests deliberately bypass CSP ONLY in isolated test contexts. Escaping
// must hold on its own; a blocked inline handler is not proof of safe rendering.
test.describe('XSS defenses independently of CSP',()=>{
 test.use({bypassCSP:true,serviceWorkers:'block'});
 const payloads=[
  '<img src=x onerror=globalThis.__kinXss++>',
  '"><svg onload=globalThis.__kinXss++>',
  '</option><img src=x onerror=globalThis.__kinXss++>',
  '</textarea><svg onload=globalThis.__kinXss++>',
  '<a href="javascript:globalThis.__kinXss++">tap</a>',
  '&lt;img src=x onerror=globalThis.__kinXss++&gt;',
  '<math><mtext><img src=x onerror=globalThis.__kinXss++>',
  '" autofocus onfocus="globalThis.__kinXss++',
  '</script><script>globalThis.__kinXss++</script>',
  '<iframe srcdoc="<script>parent.__kinXss++</script>">',
  '<form id=modal><input name=close>',
  '${globalThis.__kinXss++}',
  '{{constructor.constructor("globalThis.__kinXss++")()}}'
 ];
 const hostile=payloads.map((name,i)=>({id:Buffer.from('x'+String(i).padStart(5,'0')).toString('base64url'),name,calendar:i%2?'h':'g',day:born(1980+i,1+i%12,1)}));
 async function safe(page){
  expect(await page.evaluate(()=>({
   executions:globalThis.__kinXss,
   handlers:[...document.querySelectorAll('*')].flatMap(el=>[...el.attributes].filter(a=>/^on/i.test(a.name)).map(a=>a.name)),
   injected:document.querySelectorAll('iframe,object,embed,script:not([src]),main img,#modal-body img,a[href^="javascript:"]').length,
   dialogs:document.querySelectorAll('#modal').length
  }))).toEqual({executions:0,handlers:[],injected:0,dialogs:1});
 }
 async function namesAt(page,selector){
  const text=await page.locator(selector).textContent();for(const name of payloads)expect(text).toContain(name);await safe(page);
 }
 // Long names can need more than one sheet of paper.
 async function namesOnPaper(page){
  const read=new Set();await expect.poll(async()=>{read.add(await page.locator('#document-text').textContent());await page.locator('#next-page').click({force:true});return payloads.filter(name=>![...read].some(text=>text.includes(name)))}).toEqual([]);await safe(page);
 }
 async function locale(page,value){await page.evaluate(value=>localStorage.setItem('kin.language',value),value)}
 test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{globalThis.__kinXss=0});
  await page.goto('./');await expect(page.locator('#today .day-date')).toHaveCount(2);
  // Positive control: prove an unescaped handler really executes in this context.
  expect(await page.evaluate(()=>new Promise(resolve=>{
   const img=document.createElement('img');img.setAttribute('onerror','globalThis.__kinXss++');
   img.addEventListener('error',()=>queueMicrotask(()=>{img.remove();resolve(globalThis.__kinXss);globalThis.__kinXss=0}),{once:true});
   img.src='data:,';document.body.append(img);
  }))).toBe(1);
 });
 test.afterEach(async({page})=>safe(page));

 test('received and saved names stay text on every page and in every window',async({page})=>{
  test.setTimeout(120000);const started=()=>expect(page.locator('#today .day-date')).toHaveCount(2),closed=()=>page.locator('#close-modal').click();
  for(const language of ['en','ar']){
   await locale(page,language);await page.goto('./'+encode(hostile));await page.reload();await started();
   if(await page.locator('#confirm-merge').isVisible()){await namesAt(page,'#modal-body');await page.locator('#confirm-merge').click()}
   await page.locator('#people-tab').click();await namesAt(page,'#people');await page.locator('#today').click();await namesAt(page,'#other-date');await closed();
   await rowOf(page,hostile[0]).click();await expect(page.locator('#modal-title')).toHaveText(payloads[0]);await page.locator('#compare summary').click();await expect(page.locator('#comparison')).toContainText(payloads[1]);await safe(page);
   await page.locator('#person-edit').click();await expect(page.locator('#person-name')).toHaveValue(payloads[0]);await safe(page);await page.locator('#remove-person').click();await expect(page.locator('#modal-body')).toContainText(payloads[0]);await safe(page);await closed();
   await page.locator('#share-button').click();await choose(page);await namesAt(page,'#share-selection');await closed();
   await page.locator('#birthdays-tab').click();await namesAt(page,'#birthday-list');
   await page.locator('#ics-open').click();await choose(page);await namesAt(page,'#modal-body');await closed();
   await page.locator('#print-open').click();await expect(page.locator('#document-preview canvas')).toBeVisible();await choose(page);await namesAt(page,'#print-selection');await namesOnPaper(page);await closed();
   await page.locator('#people-tab').click();await rowOf(page,hostile[7]).click();await page.locator('#person-greeting').click();await expect(page.locator('#document-preview canvas')).toBeVisible();await expect(page.locator('#greeting-name')).toHaveValue(payloads[7]);await safe(page);await closed();
   await page.reload();await started();await safe(page);
  }
 });

 test('a copy with other details, old groups and the search cannot add markup or reach controls',async({page})=>{
  test.setTimeout(120000);const accept=()=>page.locator('.resolve-conflict').evaluateAll(inputs=>inputs.forEach(input=>{input.checked=true}));
  for(const language of ['en','ar']){
   await locale(page,language);
   // Groups were part of earlier versions, and their names came from people as well.
   await page.evaluate(([people,names])=>localStorage.setItem('kin.device.v1:'+location.pathname,JSON.stringify({version:1,groups:names.map((name,i)=>({id:i?'group'+i:'"><svg onload=globalThis.__kinXss++>',name,members:people})),preferences:{}})),[hostile.map(p=>p.id),payloads]);
   const original=hostile.map(p=>({...p,name:'Safe '+language+' '+p.id}));await page.goto('./'+encode(original));await page.reload();
   await expect(page.locator('#confirm-merge')).toBeVisible();await accept();await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden();
   await page.locator('#people-tab').click();await expect(names(page).filter({hasText:original[0].name})).toHaveCount(1);await safe(page);
   await page.locator('#tools-tab').click();await page.locator('#import-button').click();
   await page.locator('#backup-file').setInputFiles({name:'synthetic-xss.json',mimeType:'application/json',buffer:Buffer.from(createBackup(hostile))});
   await expect(page.locator('.conflict')).toHaveCount(hostile.length);await namesAt(page,'#modal-body');await accept();
   await page.locator('#confirm-merge').click();await page.locator('#people-tab').click();await namesAt(page,'#people');
   for(const query of payloads){await page.locator('#family-search').fill(query);await expect(names(page).filter({hasText:query})).toHaveCount(payloads.filter(name=>name.includes(query)).length);await safe(page)}
   await page.locator('#family-search').fill('');await page.reload();await expect(page.locator('#today .day-date')).toHaveCount(2);await namesAt(page,'#people');
  }
 });
});
