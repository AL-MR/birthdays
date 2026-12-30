import {createReleaseServer} from '../scripts/serve.mjs';
import {test,expect,encode,person,born,names} from './helpers.mjs';

const records=[person(1,'Amina',born(1990,4,18))];
// The page "More" says which version this is, and that it works offline as soon as it does.
const version=async page=>{await page.locator('#tools-tab').click();const text=await page.locator('#app-facts').textContent();await page.locator('#people-tab').click();return text};
const offlineReady=page=>expect(page.locator('#app-facts')).toContainText('Works without internet too.',{timeout:30000});

test('a new release waits for consent and then reaches every open tab',async({page,context})=>{
 // The same address, before and after a release that changed one file.
 let next='';const server=createReleaseServer((path,content)=>!next?content:path==='sw.js'?content.toString().replace(/const CONTENT='[^']*'/,`const CONTENT='${next}'`):path==='help.js'?content.toString().replace(/VERSION='[^']*'/,"VERSION='99.0.0'"):content,'max-age=600');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const address=`http://127.0.0.1:${server.address().port}/kin/`;
 try{
  await page.goto(address+encode(records));await page.locator('#confirm-merge').click();await offlineReady(page);await expect(page.locator('#update-notice')).toBeHidden();
  const other=await context.newPage();await other.goto(address);await expect(names(other)).toHaveCount(1);await other.locator('#add-button').click();await other.locator('#person-name').fill('Half finished');
  next='a'.repeat(64);await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
  await expect(page.locator('#update-notice')).toContainText('A new version is ready.',{timeout:30000});await expect(page.locator('body>.said')).toContainText('A new version is ready.');
  // Nothing changes until the person agrees, also in parts that load later.
  expect(await page.evaluate(async()=>[!!(await navigator.serviceWorker.getRegistration()).waiting,(await (await fetch('./help.js')).text()).includes('99.0.0')])).toEqual([true,false]);
  expect(await version(page)).not.toContain('99.0.0');
  await Promise.all([page.waitForEvent('load'),page.locator('#update-notice button').click()]);
  await expect(names(page)).toHaveText(['Amina']);await expect(page.locator('#update-notice')).toBeHidden();
  expect(await version(page)).toContain('Version 99.0.0');
  expect(await page.evaluate(()=>caches.keys())).toEqual([expect.stringMatching(/^kin-shell-\/kin\/-.+-a{12}$/)]);
  // The other tab keeps its unfinished form, and offers the update when it suits.
  await expect(other.locator('#person-name')).toHaveValue('Half finished');other.once('dialog',dialog=>dialog.accept());await other.locator('#close-modal').click();
  await expect(other.locator('#update-notice')).toBeVisible();await Promise.all([other.waitForEvent('load'),other.locator('#update-notice button').click()]);
  await expect(names(other)).toHaveText(['Amina']);await expect(other.locator('#update-notice')).toBeHidden();
  expect(await version(other)).toContain('Version 99.0.0');
  // The new release is complete, so it opens without any connection.
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});await page.reload();await expect(names(page)).toHaveText(['Amina']);
 }finally{server.closeAllConnections();server.close()}
});

test('a broken offline copy is replaced and the family stays',async({page})=>{
 let next='';const server=createReleaseServer((path,content)=>next&&path==='sw.js'?content.toString().replace(/const CONTENT='[^']*'/,`const CONTENT='${next}'`):content);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const address=`http://127.0.0.1:${server.address().port}/kin/`;
 try{
  await page.goto(address+encode(records));await page.locator('#confirm-merge').click();await expect(names(page)).toHaveCount(1);await offlineReady(page);await page.reload();await expect(names(page)).toHaveCount(1);
  const again=page.locator('#startup-recovery button'),damage=()=>page.evaluate(async()=>{for(const name of await caches.keys())await (await caches.open(name)).put(new URL('./views.js',location.href).href,new Response('export const nothing=1;',{headers:{'Content-Type':'text/javascript'}}))});
  await damage();await page.goto('about:blank');await page.goto(address);
  // The first press only loads the page again. If that does not help, the copy is replaced.
  await expect(again).toHaveText('Try again');await Promise.all([page.waitForEvent('load'),again.click()]);await expect(again).toHaveText('Try again');await again.click();
  await expect(names(page)).toHaveText(['Amina'],{timeout:30000});await expect(page.locator('#startup-recovery')).toHaveCount(0);await offlineReady(page);
  // With the next version already here, that one is used, even without internet.
  await damage();next='b'.repeat(64);await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();const arriving=registration.installing;if(arriving)await new Promise(resolve=>arriving.addEventListener('statechange',()=>{if(arriving.state!=='installing')resolve()}))});
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()});await page.reload();await expect(again).toHaveText('Try again');await again.click();
  await expect(names(page)).toHaveText(['Amina'],{timeout:30000});expect(await page.evaluate(()=>caches.keys())).toEqual([expect.stringMatching(/^kin-shell-\/kin\/-.+-b{12}$/)]);
 }finally{server.closeAllConnections();server.close()}
});

test('a browser that is too old says so instead of staying blank',async({browser,baseURL})=>{
 for(const [locale,message] of [['en-US','This browser is too old for this app.'],['ar','هذا المتصفح قديم ولا يستطيع تشغيل التطبيق.']]){
  const context=await browser.newContext({locale,serviceWorkers:'block'}),page=await context.newPage();
  try{
   await context.addInitScript(()=>{delete HTMLDialogElement.prototype.showModal});await page.goto(baseURL+encode(records));
   await expect(page.locator('#startup-recovery')).toContainText(message);await expect(page.locator('#startup-recovery')).toBeVisible();await expect(page.locator('#startup-status')).toHaveCount(0);
   expect(page.url()).toBe(baseURL+encode(records));expect(await page.evaluate(()=>localStorage.length)).toBe(0);
  }finally{await context.close()}
 }
});

test('the installed app has a name and icon in the language of the device',async({page,browser,baseURL,browserName})=>{
 await page.goto('./');await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveCount(1);await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content','Kul Aam');
 const context=await browser.newContext({locale:'ar'}),arabic=await context.newPage();
 try{
  await arabic.goto(baseURL);await expect(arabic.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content','كل عام');await expect(arabic).toHaveTitle(/^كل عام/);
  // Safari must not see a manifest: see the iPhone tests.
  if(browserName==='webkit')await expect(arabic.locator('link[rel=manifest]')).toHaveCount(0);
  else for(const [view,file,name] of [[page,'manifest.webmanifest','Kul Aam'],[arabic,'manifest-ar.webmanifest','كل عام']]){
   const href=await view.locator('link[rel=manifest]').evaluate(link=>link.href);expect(href).toBe(baseURL+file);
   const manifest=await (await view.request.get(href)).json();expect(manifest.short_name).toBe(name);for(const icon of manifest.icons)expect((await view.request.get(new URL(icon.src,href).href)).ok()).toBe(true);
  }
 }finally{await context.close()}
});
