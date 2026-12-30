import {readFile} from 'node:fs/promises';
import {fingerprint,today} from '../dist/core.js';
import {createBackup} from '../dist/backup.js';
import {test,expect,encode,decode,calendars,person,crowd,store,keep,saved,savedPeople,device,edit,names as nameCells,still,watchClipboard,copiedText,copiedPeople} from './helpers.mjs';

// Whatever goes wrong, nobody's family may disappear, and the app says what to do next.
const amina=person(1,'Amina',calendars.g.toDay(1990,4,18)),omar=person(2,'Omar',calendars.g.toDay(2010,9,22),'h'),layla=person(3,'Layla',calendars.g.toDay(2015,2,3));
const damaged='#k1rDAMAGED';
const names=page=>nameCells(page).allTextContents();
const fill=async(page,name)=>{await page.locator('#person-name').fill(name);await page.locator('#birth-day').fill('3');await page.locator('#birth-month').selectOption('2');await page.locator('#birth-year').fill('2015');await page.locator('#save-person').click()};
const secondTab=async(page,context,count)=>{const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(count);return other};
const inside=async page=>(await savedPeople(page)).map(p=>p.name).sort();
// Groups were part of earlier versions. Nobody sees them now, but they stay in the storage.
const keepWithGroup=(page,rows)=>keep(page,rows,{groups:[{id:'g1',name:'Cousins',members:[rows[0].id]}]});
const groups=async page=>(await device(page))?.groups?.map(g=>g.name).sort()??null;
const copied=async page=>(await copiedPeople(page)).map(p=>p.name);

test('a saved family that cannot be opened is explained, kept and replaced only by a real one',async({page,baseURL})=>{
 await store(page,damaged);
 await expect(page.locator('.recovery')).toContainText('Your saved family could not be opened');
 await expect(page.locator('#add-button')).toBeHidden();await expect(page.locator('#birthdays-tab')).toBeHidden();
 const pending=page.waitForEvent('download');await page.locator('#save-unreadable').click();
 expect(await readFile(await (await pending).path(),'utf8')).toBe(damaged);
 await page.locator('#retry-family').click();await expect(page.locator('.recovery')).toBeVisible();expect(await saved(page)).toBe(damaged);
 // Looking at somebody else's family is still possible and changes nothing.
 await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Layla']);
 await page.locator('#return-family').click();await expect(page.locator('.recovery')).toBeVisible();expect(await saved(page)).toBe(damaged);
 await page.locator('#have-link').click();await page.locator('#import-url').fill(baseURL+encode([amina,omar]));await page.locator('#review-import').click();await page.locator('#confirm-merge').click();
 await expect(page.locator('.person-row')).toHaveCount(2);expect(await saved(page)).toBe(encode([amina,omar]));expect(await saved(page,':unreadable')).toBe(damaged);
});

test('starting a new family beside an unreadable one is a deliberate choice',async({page})=>{
 await store(page,damaged);await page.locator('#new-family').click();await expect(page.locator('#modal-title')).toHaveText('Start with an empty list');
 await page.locator('#keep-waiting').click();await expect(page.locator('.recovery')).toBeVisible();expect(await saved(page)).toBe(damaged);
 await page.locator('#new-family').click();await page.locator('#confirm-new').click();await expect(page.locator('#person-form')).toBeVisible();expect(await saved(page)).toBe(damaged);
 await page.locator('#person-name').fill('First');await page.locator('#birth-day').fill('1');await page.locator('#birth-month').selectOption('2');await page.locator('#birth-year').fill('2003');await page.locator('#save-person').click();
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['First']);expect(await saved(page,':unreadable')).toBe(damaged);await page.reload();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['First']);
});

test('a family erased from the browser while the app is open can be saved again',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(2);
 await other.evaluate(()=>localStorage.clear());
 await expect(page.locator('#notice')).toContainText('The copy saved on this device was erased.');await expect(page.locator('.person-row')).toHaveCount(2);
 // Every place says the same: this family is not saved here.
 await expect(page.locator('#data-status')).toContainText('Your family is not saved on this device.');await expect(page.locator('#backup-reminder')).toBeHidden();
 await page.locator('#tools-tab').click();await expect(page.locator('#data-status')).toHaveText('Your family is not saved on this device. Save a copy before closing.');
 await page.locator('#notice button').first().click();await expect(page.locator('#notice')).toBeHidden();await expect(page.locator('#data-status')).toContainText('Saved on this device only.');
 // Saved again by the other tab, with the same people: that is known here too.
 await other.evaluate(()=>localStorage.clear());await expect(page.locator('#data-status')).toContainText('Your family is not saved on this device.');await page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode([amina,omar]));
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#notice')).toBeHidden();expect(await saved(page)).toBe(encode([amina,omar]));
});

test('an erasure is told where it can be seen',async({page,context})=>{
 const many=[amina,omar,...Array.from({length:12},(_,i)=>person(70+i,'Relative '+i,amina.day+i*400))];
 await page.setViewportSize({width:390,height:800});await keep(page,many);const other=await secondTab(page,context,many.length);
 // Far down in a long list the notice at the top would not be noticed.
 const low=()=>page.evaluate(()=>scrollTo(0,document.body.scrollHeight)),message=page.locator('#toast-text');
 await low();await other.evaluate(()=>localStorage.clear());await expect(message).toContainText('was erased');await expect(message).toBeInViewport();
 await page.locator('#toast-action').click();await expect(message).toHaveText('Saved.');expect(decode(await saved(page))).toHaveLength(many.length);await expect(page.locator('#notice')).toBeHidden();
 // It goes away when the other tab has saved everybody again.
 await low();await other.evaluate(()=>localStorage.clear());await expect(message).toContainText('was erased');await other.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await other.locator('#notice button').first().click();
 await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#toast')).toBeHidden();await expect(page.locator('#notice')).toBeHidden();
 // On a phone held sideways the notice lies below the screen, even at the top of the page.
 await page.setViewportSize({width:740,height:360});await page.evaluate(()=>scrollTo(0,0));await other.evaluate(()=>localStorage.clear());await expect(message).toContainText('was erased');await expect(message).toBeInViewport();
});

test('an erasure is told while somebody else’s family is on screen',async({page,context,baseURL})=>{
 await keep(page,[amina,omar]);const other=await secondTab(page,context,2);await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('#notice')).toContainText('Your own family has not changed.');
 const only='Your own family is only in this tab, so return to it before closing.';
 await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText(only);expect(await names(page)).toEqual(['Layla']);
 // The other tab saves the same people again: then this one is safe as well.
 await page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode([amina,omar]));await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await expect(page.locator('#notice')).toContainText('Your own family has not changed.');
 // Erased again. Looking at one more family does not hide it, and the way back leads to "Save it again".
 await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText(only);await page.evaluate(hash=>{location.hash=hash},encode([person(60,'Guest',amina.day)]));await page.locator('#view-link').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Guest']);await expect(page.locator('#notice')).toContainText(only);
 await page.locator('#return-family').click();await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#notice')).toContainText('was erased');await page.locator('#notice button').first().click();await expect(page.locator('#toast-text')).toHaveText('Saved.');expect(await inside(page)).toEqual(['Amina','Omar']);
});

test('an erasure is told below a long family of somebody else, until the own one is saved again',async({page,context,baseURL})=>{
 const guests=Array.from({length:14},(_,i)=>person(80+i,'Guest '+i,amina.day+i*400)),message=page.locator('#toast-text'),wake=()=>page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
 await page.setViewportSize({width:390,height:800});await keep(page,[amina,omar]);const other=await context.newPage(),save=rows=>other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode(rows)),erase=()=>other.evaluate(()=>localStorage.clear());await other.goto('./icon.svg');
 await page.goto(baseURL+encode(guests));await page.locator('#view-link').click();await expect(page.locator('.person-row')).toHaveCount(14);await expect(page.locator('#modal')).toBeHidden();
 const low=()=>page.evaluate(()=>scrollTo(0,document.body.scrollHeight));
 // Dismissed once, it does not come back each time the app is shown again.
 await low();await erase();await expect(message).toContainText('was erased');await expect(message).toBeInViewport();await page.locator('#toast-dismiss').click();await wake();await page.waitForTimeout(250);await expect(page.locator('#toast')).toBeHidden();
 // Saved again by another tab, together with somebody new: then nothing is missing.
 await save([amina,omar,layla]);await expect(page.locator('#notice')).toContainText('Your own family has not changed.');
 await erase();await expect(message).toContainText('was erased');await save([amina,omar,layla]);await expect(page.locator('#toast')).toBeHidden();
 await erase();await page.locator('#toast-action').click();await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#notice')).toContainText('was erased');
});

test('a question that another tab has answered is not asked again',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await secondTab(page,context,2);await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText('was erased');
 const third=await context.newPage();await third.goto('./');await third.locator('#first-person').click();await fill(third,'Layla');await expect(third.locator('.person-row')).toHaveCount(1);
 await expect(page.locator('#modal-body')).toContainText('Another tab saved a different list.');await expect(page.locator('#modal-body')).toContainText('Anyone left unticked will be deleted.');await expect(other.locator('#modal-body')).toContainText('Another tab saved a different list.');
 await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);await other.locator('#close-modal').click();
 await expect(other.locator('.person-row')).toHaveCount(3);await expect(other.locator('#notice')).toBeHidden();expect(decode(new URL(other.url()).hash)).toHaveLength(3);
});

test('Undo is still offered after another tab has saved',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(2);
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#toast-action')).toHaveText('Undo');
 await expect(other.locator('.person-row')).toHaveCount(1);await other.locator('#add-button').click();await other.locator('#person-name').fill('Layla');await other.locator('#birth-day').fill('3');await other.locator('#birth-month').selectOption('2');await other.locator('#birth-year').fill('2015');await other.locator('#save-person').click();
 await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#toast-text')).toHaveText('Person removed.');await page.locator('#toast-action').click();
 await expect(page.locator('.person-row')).toHaveCount(3);expect(decode(await saved(page)).map(p=>p.name).sort()).toEqual(['Amina','Layla','Omar']);
});

test('a page brought back by Back, or woken up, shows the newest family',async({page})=>{
 await keep(page,[amina]);
 // The same page changes the storage here, so that no report arrives.
 const behindItsBack=rows=>page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode(rows));
 await behindItsBack([amina,omar]);await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));await expect(page.locator('.person-row')).toHaveCount(2);
 await behindItsBack([amina,omar,layla]);await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await expect(page.locator('.person-row')).toHaveCount(3);
 expect(new URL(page.url()).hash).toBe(encode([amina,omar,layla]));
});

test('a family this browser cannot save is still there after looking at another one',async({page,baseURL})=>{
 await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 const open=rows=>page.evaluate(hash=>{location.hash=hash},encode(rows)),notice=page.locator('#notice');
 await page.goto(baseURL+encode([amina,omar]));await page.locator('#confirm-merge').click();await expect(notice).toContainText('Your family is only in this link');await expect(page.locator('#modal')).toBeHidden();
 await open([layla]);await page.locator('#view-link').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Layla']);await expect(notice).toContainText('Your own family is only in this tab, so return to it before closing.');
 // Adding from here adds to the own family, not to nothing.
 await notice.getByRole('button',{name:'Add to my family'}).click();await expect(page.locator('#modal-body')).toContainText('Nobody is removed from your family.');await page.locator('#close-modal').click();
 await page.locator('#return-family').click();await expect(page.locator('.person-row')).toHaveCount(2);await expect(notice).toContainText('Your family is only in this link');expect(new URL(page.url()).hash).toBe(encode([amina,omar]));
 await open([layla]);await page.locator('#view-link').click();await notice.getByRole('button',{name:'Add to my family'}).click();await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);
});

test('messages of a long window appear beside its buttons, in view',async({page,baseURL})=>{
 const many=Array.from({length:30},(_,i)=>person(100+i,'Person '+String(i+1).padStart(2,'0'),calendars.g.toDay(1970+i,1+i%12,5)));
 const inView=async selector=>{const el=page.locator(selector);await expect(el).toBeVisible();await expect.poll(()=>el.evaluate(el=>{const r=el.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!top&&(el===top||el.contains(top))}),selector).toBe(true)};
 for(const size of [{width:393,height:760},{width:1200,height:760}]){
  await page.setViewportSize(size);await keep(page,many);
  await page.locator('#birthdays-tab').click();await page.locator('#ics-open').click();await inView('#download-calendar');
  const pending=page.waitForEvent('download');await page.locator('#download-calendar').click();await pending;await inView('#dialog-feedback');await expect(page.locator('#dialog-feedback')).toContainText('The file is downloading.');await page.locator('#close-modal').click();
  await page.evaluate(hash=>{location.hash=hash},encode(many.map(p=>({...p,day:p.day+1}))));await page.locator('#confirm-merge').click();await expect(page.locator('#merge-error')).toHaveText('Choose which details to keep for each person.');await inView('#merge-error');await inView('#confirm-merge');
  await page.locator('#close-modal').click();
 }
});

test('a message moves no button away and never lands out of sight, whatever the text size',async({page,context,browserName})=>{
 if(browserName==='chromium')await context.grantPermissions(['clipboard-read','clipboard-write']);
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}}));
 const many=Array.from({length:12},(_,i)=>person(200+i,'Person '+(i+1),calendars.g.toDay(1970+i,1+i%12,5)));
 const place=selector=>page.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect(),d=document.querySelector('#modal').getBoundingClientRect();return {top:r.top,inside:r.top>=d.top-1&&r.bottom<=d.bottom+1}});
 await page.setViewportSize({width:393,height:760});await keep(page,many);
 await page.locator('#share-button').click();await expect(page.locator('#copy-share')).toBeEnabled();
 // The window glides into place first.
 await page.locator('#modal').evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));const before=await place('#copy-share');
 await page.evaluate(()=>document.querySelector('#copy-share').click());await expect(page.locator('#dialog-feedback')).toContainText('Link copied');
 expect(Math.abs((await place('#copy-share')).top-before.top)).toBeLessThan(2);expect((await place('#dialog-feedback')).inside).toBe(true);await page.locator('#close-modal').click();
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');const scrolled=await page.evaluate(()=>scrollY);
 await page.evaluate(()=>{document.querySelector('#birthdays-tab').click();document.querySelector('#ics-open').click()});const pending=page.waitForEvent('download');await page.locator('#download-calendar').click();await pending;
 await expect(page.locator('#dialog-feedback')).toContainText('The file is downloading.');expect((await place('#dialog-feedback')).inside).toBe(true);expect(await page.evaluate(()=>scrollY)).toBeLessThanOrEqual(scrolled+1);
 // The longest message begins on the screen, and what does not fit can be scrolled.
 await page.locator('#close-modal').click();await page.setViewportSize({width:360,height:640});const link=encode(many.map((p,i)=>i?p:{...p,day:p.day+1}));
 for(let time=0;time<3;time++){await page.evaluate(hash=>{location.hash=hash},link);if(time<2){await page.locator('#close-modal').click();await expect.poll(()=>page.url()).not.toContain(link)}}
 await expect(page.locator('#toast-text')).toContainText('Some details in the link are different.');expect((await page.locator('#toast').boundingBox()).y).toBeGreaterThanOrEqual(0);await page.locator('#toast-action').click();await expect(page.locator('.conflict')).toHaveCount(1);
});

test('a choice that is still open is shown above the buttons',async({page})=>{
 const own=Array.from({length:24},(_,i)=>person(200+i,'Person '+(i+1),calendars.g.toDay(1970+i,1+i%12,5)));
 for(const [width,height] of [[390,844],[360,740],[1366,768]]){
  await page.setViewportSize({width,height});await keep(page,own);await page.evaluate(hash=>{location.hash=hash},encode(own.map((p,i)=>i%2?{...p,day:p.day+400+width}:p)));await expect(page.locator('.conflict')).toHaveCount(12);
  for(let chosen=0;chosen<6;chosen++){
   await page.locator('#modal').evaluate(el=>{el.scrollTop=0});await page.locator('#confirm-merge').click();await expect(page.locator('#merge-error')).toHaveText('Choose which details to keep for each person.');
   const open=page.locator('.conflict').nth(chosen);await expect(open.locator('input').first()).toBeFocused();const [row,bar,head]=[await open.boundingBox(),await page.locator('#modal .dialog-actions').boundingBox(),await page.locator('#modal .dialog-head').boundingBox()];
   expect(row.y+row.height,`${width} x ${height}, choice ${chosen+1}`).toBeLessThanOrEqual(bar.y+1);expect(row.y).toBeGreaterThanOrEqual(head.y+head.height-1);await page.locator('.conflict').nth(chosen).locator('.keep-conflict').check();
  }
  await page.locator('#close-modal').click();
 }
});

test('a form that lost the race to another tab shows the newest family when it closes',async({page})=>{
 await keep(page,[amina,omar]);await edit(page,amina);await page.locator('#person-name').fill('Mine');
 // Browsers report what another tab saved a little later. Here the report never comes.
 await page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode([{...amina,name:'Theirs'},omar]));
 await page.locator('#save-person').click();await expect(page.locator('#dialog-feedback')).toContainText('This person was changed in your other tab.');
 page.once('dialog',dialog=>dialog.accept());await page.locator('#close-modal').click();await expect.poll(async()=>(await names(page)).sort()).toEqual(['Omar','Theirs']);
 expect(await saved(page)).toBe(encode([{...amina,name:'Theirs'},omar]));
});

test('a copy holds everyone, whatever is being browsed, and only a complete one ends the reminder',async({page,browserName})=>{
 await watchClipboard(page);const family=[amina,omar,layla,...crowd(11)],reminder=page.locator('#backup-reminder'),row=page.locator('.person-row');await keep(page,family);await expect(reminder).toContainText(browserName==='webkit'?'This browser may clear saved data after a week without a visit.':'Your family is saved on this device only.');
 await page.locator('#family-search').fill('Omar');await expect(row).toHaveCount(1);
 // A link without somebody is no copy of the family.
 await page.locator('#share-button').click();await page.locator('#share-selection summary').click();await page.locator('#share-selection .selection-person[value="'+layla.id+'"]').uncheck();await page.locator('#copy-share').click();expect(await copied(page)).toHaveLength(13);await page.locator('#close-modal').click();await expect(reminder).toBeVisible();
 const download=async button=>{const pending=page.waitForEvent('download');await button.click();const file=await pending;expect(file.suggestedFilename()).toMatch(/^kul-aam-family-\d{4}-\d{2}-\d{2}\.json$/);return decode(JSON.parse(await readFile(await file.path(),'utf8')).data)};
 await page.locator('#tools-tab').click();expect(await download(page.locator('#backup-button'))).toEqual(family);await expect(page.locator('#toast-text')).toHaveText('The copy is downloading. The file is still on this device, so send it to yourself too.');
 await page.locator('#people-tab').click();await expect(row).toHaveCount(1);await expect(reminder).toBeHidden();
 // From then on it only says who is missing in that copy.
 await page.locator('#add-button').click();await fill(page,'Huda');await expect(row).toHaveCount(15);await expect(reminder).toContainText('New or changed, and saved on this device only: Huda.');await page.locator('#send-link').click();await page.locator('#copy-share').click();expect(await copied(page)).toHaveLength(15);await page.locator('#close-modal').click();await expect(reminder).toBeHidden();
 // Whoever was removed is still in it.
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(row).toHaveCount(14);await expect(reminder).toBeHidden();
 await edit(page,amina);await page.locator('#person-name').fill('Amina Hassan');await page.locator('#save-person').click();await expect(reminder).toContainText('New or changed, and saved on this device only: Amina Hassan.');
 await page.locator('#dismiss-reminder').click();await expect(reminder).toBeHidden();await page.reload();await expect(row).toHaveCount(14);await expect(reminder).toBeHidden();
});

test('a family link is found inside a pasted message, and other text is explained',async({page,baseURL})=>{
 const link=baseURL+encode([amina,omar]);await page.goto('./');await page.locator('#have-link').click();
 for(const [text,message] of [['Hello, how are you?','Paste the whole family link.'],[link.slice(0,-9),'This link is damaged or incomplete. Ask for the whole link again, or for a saved copy.'],['#k9future','Paste the whole family link.']]){
  await page.locator('#import-url').fill(text);await page.locator('#review-import').click();
  await expect(page.locator('#import-error')).toHaveText(message);await expect(page.locator('#import-url')).toBeFocused();
 }
 // Where the link leads does not matter. Links from the first address of the app are in many chats.
 await page.locator('#import-url').fill(`السلام عليكم، هذه عائلتنا:\n${link.replace(baseURL,'https://m7snlibya-lab.github.io/kin/')}، احفظوه.`);await page.locator('#review-import').click();
 await expect(page.locator('.merge-person')).toHaveCount(2);await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(2);
});

test('different details are never chosen for the person',async({page,baseURL})=>{
 await keep(page,[amina,omar]);const received={name:'family.json',mimeType:'application/json',buffer:Buffer.from(createBackup([{...amina,name:'Amina Hassan'},layla]))};
 const open=async()=>{await page.locator('#tools-tab').click();await page.locator('#import-button').click();await page.locator('#backup-file').setInputFiles(received)};
 await open();await expect(page.locator('.conflict')).toHaveCount(1);await expect(page.locator('.conflict input:checked')).toHaveCount(0);
 await expect(page.locator('#modal-body')).toContainText('Nobody is removed from your family.');await expect(page.locator('#modal-body')).not.toContainText('Already in your family');
 await page.locator('#confirm-merge').click();await expect(page.locator('#merge-error')).toHaveText('Choose which details to keep for each person.');await expect(page.locator('.conflict input').first()).toBeFocused();expect(await saved(page)).toBe(encode([amina,omar]));
 await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1. Updated: 1.');
 expect((await names(page)).sort()).toEqual(['Amina Hassan','Layla','Omar']);
 // The same file again brings nothing new, so there is nothing to press but the cross.
 await open();await expect(page.locator('#modal-body')).toHaveText('Nothing new here. Your family already has everyone in it.');await expect(page.locator('#modal button')).toHaveText(['Close']);await page.locator('#close-modal').click();
 // Opening the family's own link is not an import at all.
 const own=await saved(page);await page.goto('about:blank');await page.goto(baseURL+own);await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#modal')).toBeHidden();
});

test('the example family is never saved, linked or mixed with a real one',async({page})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(page.locator('.person-row')).toHaveCount(6);await expect(page.locator('#notice')).toHaveText(/^These people are not saved\./);
 expect(await saved(page)).toBeNull();expect(new URL(page.url()).hash).toBe('');await expect(page.locator('#share-button')).toBeHidden();await expect(page.locator('#add-button')).toBeHidden();
 await page.locator('#tools-tab').click();await expect(page.locator('#backup-button')).toBeHidden();await expect(page.locator('#import-button')).toBeHidden();
 await page.locator('#notice button').first().click();await page.locator('#person-name').fill('Real Person');await page.locator('#birth-day').fill('5');await page.locator('#birth-month').selectOption('5');await page.locator('#birth-year').fill('1985');await page.locator('#save-person').click();
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Real Person']);expect(decode(await saved(page))).toHaveLength(1);
});

test('a family link opened beside the example is kept apart from it',async({page})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(page.locator('.person-row')).toHaveCount(6);
 await page.evaluate(hash=>{location.hash=hash},encode([layla]));await expect(page.locator('#modal-title')).toHaveText('Open a shared family');
 // Closing the window leaves the way out of the example in place.
 await page.locator('#close-modal').click();await expect(page.locator('#notice button')).toHaveText('Add my own family');
 await page.evaluate(()=>{location.hash=''});await page.evaluate(hash=>{location.hash=hash},encode([layla]));
 await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(1);await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Layla']);expect(await saved(page)).toBe(encode([layla]));
});

test('a baby born today further east can be opened here',async({page,baseURL})=>{
 const newborn=person(4,'Newborn',today()+1);await page.goto(baseURL+encode([newborn]));await page.locator('#confirm-merge').click();
 await expect(page.locator('.person-row')).toContainText('Not born yet');await page.reload();await expect(page.locator('.person-row')).toHaveCount(1);
 await page.locator('#birthdays-tab').click();await expect(page.locator('.birthday-row').first()).toContainText('Turning 1');await page.locator('#people-tab').click();
 await edit(page,newborn);await page.locator('#person-name').fill('Noor');await page.locator('#save-person').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Noor']);
});

test('people who knew the app as Kin are told its new name once, and new people never',async({page})=>{
 const notice=page.locator('#notice');
 await page.goto('./');await page.locator('#first-person').waitFor();await expect(notice).toBeHidden();
 await page.goto('about:blank');await page.goto('./'+encode([amina]));await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(1);await page.reload();await expect(page.locator('.person-row')).toHaveCount(1);await expect(notice).toBeHidden();
 // The same family, kept by an earlier version.
 await page.evaluate(()=>localStorage.removeItem('kin.device.v1:'+location.pathname));await page.reload();
 await expect(notice).toContainText('Now it is called Kul Aam');await expect(page.locator('.person-row')).toHaveCount(1);await page.locator('#notice button').click();await expect(notice).toBeHidden();
 await page.reload();await expect(page.locator('.person-row')).toHaveCount(1);await expect(notice).toBeHidden();
});

test('families saved at /index.html move to the normal address',async({page,baseURL})=>{
 const old=value=>page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace(/index\.html$/,'')+'index.html',value),value);
 await page.goto('./');await old(encode([amina]));await page.goto('about:blank');await page.goto(baseURL+'index.html');
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Amina']);expect(page.url()).toBe(baseURL+encode([amina]));expect(await saved(page)).toBe(encode([amina]));expect(await saved(page,'index.html')).toBeNull();
 // Two different families: the older one is offered, never mixed in silently.
 await old(encode([omar]));await page.goto('about:blank');await page.goto('./');await expect(page.locator('.person-row')).toHaveCount(1);
 await page.locator('#notice button').first().click();await expect(page.locator('#modal-body')).toContainText('Omar');await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(2);expect(await saved(page,'index.html')).toBeNull();
});

test('a second saved family stays where it is until its people have arrived',async({page})=>{
 const old=value=>page.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname+'index.html',value),value),open=async()=>{await page.goto('about:blank');await page.goto('./');await expect(page.locator('.person-row').first()).toBeVisible()};
 await keep(page,[amina]);await old(encode([omar,layla]));await open();
 // Looking and closing the window is not an answer.
 await page.locator('#notice button').first().click();await expect(page.locator('.merge-person')).toHaveCount(2);await expect(page.locator('#modal-body')).toContainText('Anyone left unticked will be deleted.');await page.locator('#close-modal').click();
 await expect(page.locator('#notice')).toContainText('an older address');expect(await saved(page,'index.html')).toBe(encode([omar,layla]));await open();await expect(page.locator('#notice')).toContainText('an older address');
 // Somebody there may be here already under another spelling. Unticked means deleted, so nobody is
 // unticked beforehand. Whoever unticks everybody has answered as well.
 await old(encode([person(61,'Aminah',amina.day)]));await open();await page.locator('#notice button').first().click();await expect(page.locator('.merge-person:checked')).toHaveCount(1);await expect(page.locator('.check-row')).toContainText('Perhaps already in your family: Amina (18 April 1990).');await expect(page.locator('.check-row')).not.toContainText('Tick only');
 await page.locator('.merge-person').uncheck();await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden();expect(await saved(page,'index.html')).toBeNull();expect(await saved(page)).toBe(encode([amina]));
 // A list without anybody in it is not offered at all, and changes no setting.
 await page.evaluate(()=>localStorage.setItem('kin.device.v1:'+location.pathname+'index.html',JSON.stringify({version:1,groups:[],preferences:{layout:'table'}})));await old(encode([]));await open();await expect(page.locator('#notice')).toBeHidden();expect(await saved(page,'index.html')).toBeNull();
 // Nor is a list that cannot be read thrown away.
 await old(damaged);await open();await expect(page.locator('#notice')).toBeHidden();expect(await saved(page,'index.html')).toBe(damaged);expect(await saved(page)).toBe(encode([amina]));
});

test('groups of an earlier version move along with a family from /index.html',async({page,baseURL})=>{
 const old=(rows,groups)=>page.evaluate(([family,device])=>{const path=location.pathname.replace(/index\.html$/,'')+'index.html';localStorage.setItem('kin.family.v1:'+path,family);localStorage.setItem('kin.device.v1:'+path,device)},[encode(rows),JSON.stringify({version:1,groups,preferences:{layout:'table'}})]);
 await page.goto('./');await old([omar,layla],[{id:'g1',name:'Cousins',members:[omar.id]}]);await page.goto('about:blank');await page.goto(baseURL+'index.html');
 await expect(page.locator('.person-row')).toHaveCount(2);expect(await groups(page)).toEqual(['Cousins']);
 await old([amina],[{id:'g2',name:'Aunts',members:[amina.id]}]);await page.goto('about:blank');await page.goto('./');await page.locator('#notice button').filter({hasText:'Look at it'}).click();await page.locator('#confirm-merge').click();
 await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#modal')).toBeHidden();expect(await groups(page)).toEqual(['Aunts','Cousins']);expect(await saved(page,'index.html')).toBeNull();
});

test('a new family begun in another tab never replaces the last copy of the old one',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(2);
 await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText('was erased');await other.goto('about:blank');await other.goto('./');
 await other.locator('#first-person').click();await other.locator('#person-name').fill('Layla');await other.locator('#birth-day').fill('3');await other.locator('#birth-month').selectOption('2');await other.locator('#birth-year').fill('2015');await other.locator('#save-person').click();await expect(other.locator('.person-row')).toHaveCount(1);
 await expect(page.locator('#modal-body')).toContainText('Another tab saved a different list. In this tab: 2 people. Saved now: 1 person.');
 // Hiding this message would delete them, so there is only the way to the question.
 await page.locator('#close-modal').click();await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.');await expect(page.locator('#notice button')).toHaveText(['See what is not saved']);
 // Neither another change nor somebody else's family makes the question go away.
 await other.locator('#add-button').click();await fill(other,'Sami');await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.');
 await page.locator('#add-button').click();await fill(page,'Huda');await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.');
 // The address still carries the two, so a page that is loaded again asks again.
 for(let i=0;i<2;i++){await page.reload();await expect(page.locator('.merge-person')).toHaveCount(2);await expect(page.locator('#modal-body')).toContainText('Another tab saved a different list. In this tab: 2 people. Saved now: 3 people.');await page.locator('#close-modal').click();await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.')}
 await page.locator('#notice button').click();await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(5);
 expect(await inside(page)).toEqual(['Amina','Huda','Layla','Omar','Sami']);await expect(other.locator('.person-row')).toHaveCount(5);
});

test('after an erasure the newer details of another tab are kept, and the rest is asked',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await secondTab(page,context,2),rename=async(tab,name)=>{await edit(tab,amina);await tab.locator('#person-name').fill(name);await tab.locator('#save-person').click();await expect(tab.locator('#modal')).toBeHidden()};
 // A form is open here while the data is erased and the other tab saves a correction.
 await page.locator('#add-button').click();await page.locator('#person-name').fill('Layla');await other.evaluate(()=>localStorage.clear());await rename(other,'Amina Hassan');
 await fill(page,'Layla');await expect(page.locator('.person-row')).toHaveCount(3);expect(await inside(page)).toEqual(['Amina Hassan','Layla','Omar']);
 await page.locator('#notice button').first().click();await expect(page.locator('.conflict')).toContainText('Saved now: Amina Hassan');await expect(page.locator('.conflict')).toContainText('In this tab: Amina');
 await page.locator('.keep-conflict').check();await page.locator('#confirm-merge').click();await expect(page.locator('#notice')).toBeHidden();expect(await inside(page)).toEqual(['Amina Hassan','Layla','Omar']);await expect(page.locator('#data-status')).toContainText('Saved on this device only.');
 // The same while somebody else's family is on screen here.
 await page.goto(page.url().replace(/#.*/,'')+encode([person(60,'Guest',amina.day)]));await page.locator('#view-link').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Guest']);
 await other.evaluate(()=>localStorage.clear());await rename(other,'Amina Saleh');await page.locator('#return-family').click();
 await expect(page.locator('#modal-body')).toContainText('Another tab saved a different list.');await expect(page.locator('.conflict')).toContainText('Saved now: Amina Saleh');expect(await inside(page)).toEqual(['Amina Saleh','Layla','Omar']);
});

test('Undo brings back one of two entries for the same person',async({page})=>{
 await keep(page,[amina,omar,{...omar,id:person(61,'x',0).id,calendar:'g'}]);await edit(page,person(61,'x',0));await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('.person-row')).toHaveCount(2);
 await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');await expect(page.locator('.person-row')).toHaveCount(3);expect(decode(await saved(page)).map(p=>p.calendar)).toEqual([amina.calendar,'h','g']);
});

test('a link that another tab has kept is not called unsaved',async({page,context,baseURL})=>{
 const link=baseURL+encode([amina,omar]),other=await context.newPage();
 await page.goto(link);await expect(page.locator('#confirm-merge')).toBeVisible();await other.goto(link);await other.locator('#confirm-merge').click();await expect(other.locator('.person-row')).toHaveCount(2);
 await page.locator('#close-modal').click();await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#notice')).toBeHidden();
 // Another family, looked at here before any was saved.
 await other.goto('./icon.svg');await other.evaluate(()=>localStorage.clear());await page.goto('about:blank');await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('#notice')).toContainText('This family is not saved on this device.');await expect(page.locator('#notice button')).toHaveText(['Keep this family','Add my own family']);
 await other.goto(link);await other.locator('#confirm-merge').click();await expect(page.locator('#notice')).toContainText('Your own family has not changed.');await expect(page.locator('#notice button')).toHaveText(['Add to my family','Return to my family']);
});

test('somebody who was just removed is not asked about',async({page,context})=>{
 await keep(page,[amina,omar,layla]);const other=await secondTab(page,context,3);
 // The question about removing Omar is open here while the data is erased and an older list is saved.
 await edit(page,omar);await page.locator('#remove-person').click();await other.evaluate(()=>localStorage.clear());
 await other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode([{...amina,name:'Amina Before'},omar,layla]));await page.locator('#confirm-remove').click();
 await expect(page.locator('.person-row')).toHaveCount(2);await page.locator('#notice button').click();await expect(page.locator('.conflict')).toHaveCount(1);await expect(page.locator('.merge-person')).toHaveCount(0);await page.locator('#close-modal').click();
 await page.reload();await expect(page.locator('.conflict')).toHaveCount(1);await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();await expect(page.locator('#notice')).toBeHidden();expect(await inside(page)).toEqual(['Amina','Layla']);
 // The same with somebody who was just added: the address carries everybody meanwhile.
 await page.locator('#add-button').click();await other.evaluate(()=>localStorage.clear());await other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname,value),encode([{...amina,name:'Amina Before'},layla]));await fill(page,'Huda');
 await expect(page.locator('.person-row')).toHaveCount(3);expect(decode(new URL(page.url()).hash).map(p=>p.name).sort()).toEqual(['Amina','Huda','Layla']);await page.reload();await expect(page.locator('#modal-body')).toContainText('In this tab: 3 people. Saved now: 3 people.');await expect(page.locator('.conflict')).toHaveCount(1);
});

test('changes that could not be saved win over older ones, and nothing is asked without need',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(2);
 // This tab may read but not write, as when the storage is full.
 await page.evaluate(()=>{window.realSetItem=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 await edit(page,amina);await page.locator('#person-name').fill('Amina Hassan');await page.locator('#save-person').click();await expect(page.locator('#toast-text')).toContainText('Not saved on this device.');expect(decode(await saved(page))[0].name).toBe('Amina');
 // The other tab saves somebody else, and both versions of Amina are shown here.
 const add=async(tab,name)=>{await tab.locator('#add-button').click();await tab.locator('#person-name').fill(name);await tab.locator('#birth-day').fill('3');await tab.locator('#birth-month').selectOption('2');await tab.locator('#birth-year').fill('2015');await tab.locator('#save-person').click()};
 await add(other,'Layla');await expect(page.locator('.conflict')).toContainText('Amina Hassan');
 await page.evaluate(()=>{Storage.prototype.setItem=window.realSetItem});await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();
 await expect(page.locator('#modal')).toBeHidden();expect(decode(await saved(page)).map(p=>p.name).sort()).toEqual(['Amina Hassan','Layla','Omar']);
 // From here on both tabs agree, so another change only shows a short message.
 await add(other,'Sami');await expect(page.locator('.person-row')).toHaveCount(4);await expect(page.locator('#modal')).toBeHidden();
});

test('groups survive an erasure, also when another tab was opened before saving again',async({page,context})=>{
 await keepWithGroup(page,[amina,omar]);
 const other=await context.newPage();await other.goto('about:blank');await other.goto(page.url());await expect(other.locator('.person-row')).toHaveCount(2);await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText('was erased');
 // Opening the app again already writes an empty list of groups.
 await other.goto('about:blank');await other.goto('./');await expect(other.locator('#first-person')).toBeVisible();await other.evaluate(()=>localStorage.setItem('kin.device.v1:'+location.pathname,JSON.stringify({version:1,groups:[],preferences:{}})));
 await page.locator('#notice button').first().click();await expect(page.locator('#notice')).toBeHidden();await page.reload();await expect(page.locator('.person-row')).toHaveCount(2);expect(await groups(page)).toEqual(['Cousins']);
});

test('whatever saves the family again after an erasure also saves the groups',async({page,context})=>{
 await keepWithGroup(page,[amina,omar]);
 const other=await context.newPage();await other.goto('./icon.svg');await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText('was erased');
 await page.locator('#add-button').click();await fill(page,'Layla');await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#notice')).toBeHidden();
 await page.reload();await expect(page.locator('.person-row')).toHaveCount(3);expect(await groups(page)).toEqual(['Cousins']);
});

test('whoever is in question stays so when the data is erased a second time',async({page,context})=>{
 await keep(page,[amina,omar,layla]);const other=await context.newPage(),save=rows=>other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode(rows)),erase=()=>other.evaluate(()=>localStorage.clear());
 await other.goto('./icon.svg');await erase();await save([amina,omar]);await expect(page.locator('.merge-person')).toHaveCount(1);await page.locator('#close-modal').click();
 await erase();await expect(page.locator('#notice')).toContainText('was erased');await save([amina]);
 await expect(page.locator('#modal-body')).toContainText('In this tab: 3 people. Saved now: 1 person.');await expect(page.locator('.merge-person')).toHaveCount(2);await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#notice')).toBeHidden();
 expect(await inside(page)).toEqual(['Amina','Layla','Omar']);
});

test('nobody is lost when the data is erased while there is a question',async({page,context})=>{
 await keepWithGroup(page,[amina,omar]);const other=await context.newPage(),save=rows=>other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode(rows)),erase=()=>other.evaluate(()=>localStorage.clear());await other.goto('./icon.svg');
 await erase();await save([layla]);await expect(page.locator('.merge-person')).toHaveCount(2);await page.locator('#close-modal').click();await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.');expect(await names(page)).toEqual(['Layla']);
 // The groups are kept at once, not only after the answer.
 await expect.poll(()=>other.evaluate(()=>localStorage.getItem('kin.device.v1:'+location.pathname.replace('icon.svg','')))).toContain('Cousins');
 // While somebody else's family is on screen, the message still says so.
 await page.evaluate(hash=>{location.hash=hash},encode([person(60,'Guest',amina.day)]));await page.locator('#view-link').click();await expect(page.locator('#notice')).toContainText('Not everything in your own family is saved, so return to it before closing.');await page.locator('#return-family').click();await expect(page.locator('#notice')).toContainText('Not everything in this tab is saved.');
 // Now nobody is saved any more, so the address carries everyone.
 const address=()=>decode(new URL(page.url()).hash).map(p=>p.name).sort();
 await erase();await expect(page.locator('#data-status')).toContainText('Your family is not saved on this device.');expect(address()).toEqual(['Amina','Layla','Omar']);
 // The page before was made when fewer people were in question. Saving comes first there
 // too, and a form that somebody gives up with Back is closed.
 page.once('dialog',dialog=>dialog.accept());await edit(page,layla);await page.locator('#person-name').fill('Laila');
 await page.goBack();await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#notice')).toContainText('was erased');await expect.poll(address).toEqual(['Amina','Layla','Omar']);
 await page.reload();await expect(page.locator('.merge-person')).toHaveCount(3);await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);expect(await inside(page)).toEqual(['Amina','Layla','Omar']);
});

test('a question comes again after a reload, whatever another tab remembers',async({page,context,baseURL})=>{
 await page.goto(baseURL+encode([amina,omar]));await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#modal')).toBeHidden();
 // Both tabs know this family. The saved copy is erased, and one tab then removes somebody.
 const other=await secondTab(page,context,2);await other.evaluate(()=>{localStorage.clear();window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))});await expect(other.locator('#notice')).toContainText('was erased');
 await edit(other,omar);await other.locator('#remove-person').click();await other.locator('#confirm-remove').click();await expect(other.locator('.person-row')).toHaveCount(1);
 await expect(page.locator('.merge-person')).toHaveCount(1);await page.reload();await expect(page.locator('.merge-person')).toHaveCount(1);
 await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(2);expect(await inside(page)).toEqual(['Amina','Omar']);
});

test('Back asks about people in question until somebody has decided, and never after that',async({page,context})=>{
 const guest=encode([person(60,'Guest',amina.day)]),question=page.locator('.merge-person'),notice=page.locator('#notice'),open=async()=>{await page.evaluate(hash=>{location.hash=hash},guest);await expect(page.locator('#view-link')).toBeVisible()};
 await keep(page,[amina,omar,layla]);const other=await context.newPage();await other.goto('./icon.svg');
 await other.evaluate(()=>localStorage.clear());await other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode([amina,omar]));
 await expect(question).toHaveCount(1);await page.locator('#close-modal').click();await expect(notice).toContainText('Not everything in this tab is saved.');
 // A relative's page in between, loaded again. Another tab may write that it knows this family.
 await open();await page.locator('#view-link').click();await expect(notice).toContainText('Not everything in your own family is saved');
 await other.evaluate(mark=>{const key='kin.device.v1:'+location.pathname.replace('icon.svg','');localStorage.setItem(key,JSON.stringify({version:1,groups:[],preferences:{},...JSON.parse(localStorage.getItem(key)||'{}'),links:[mark]}))},fingerprint([amina,omar,layla]));
 await page.reload();await page.locator('#view-link').click();await page.locator('#share-button').click();await expect(page.locator('#copy-share')).toBeVisible();
 await page.goBack();await expect(page.locator('#modal-body')).toContainText('Another tab saved a different list.');await expect(question).toHaveCount(1);await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden();
 // Another page, with a shorter list, is where somebody decides. The one before belongs to the same question.
 await open();await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden();
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('.person-row')).toHaveCount(1);
 await notice.locator('button').click();await question.uncheck();await page.locator('#confirm-merge').click();await expect(notice).toBeHidden();await expect(page.locator('#modal')).toBeHidden();
 await page.goBack();await expect(page.locator('#toast-text')).toContainText('You have opened this link before.');await expect(page.locator('#modal')).toBeHidden();await expect(notice).toBeHidden();expect(await inside(page)).toEqual(['Amina']);
});

test('an erasure behind an open window loses nobody, even when the page is loaded again',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage(),erase=()=>other.evaluate(()=>localStorage.clear()),save=rows=>other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode(rows)),address=()=>decode(new URL(page.url()).hash).map(p=>p.name).sort();await other.goto('./icon.svg');
 // The window with a relative's link.
 await page.evaluate(hash=>{location.hash=hash},encode([layla]));await expect(page.locator('#view-link')).toBeVisible();await erase();await expect.poll(address).toEqual(['Amina','Omar']);
 await page.reload();await expect(page.locator('.merge-person')).toHaveCount(2);await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#modal')).toBeHidden();
 // The window with the question about people who are only in this tab.
 await erase();await save([layla]);await expect(page.locator('.merge-person')).toHaveCount(2);await erase();await expect.poll(address).toEqual(['Amina','Layla','Omar']);
 await page.reload();await expect(page.locator('.merge-person')).toHaveCount(3);await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);expect(await inside(page)).toEqual(['Amina','Layla','Omar']);
});

test('Undo of a removal also brings back the question about that person',async({page,context})=>{
 await keep(page,[amina,omar]);const other=await context.newPage(),notice=page.locator('#notice'),newer={...omar,day:omar.day+40};await other.goto('./icon.svg');
 await other.evaluate(()=>localStorage.clear());await other.evaluate(value=>localStorage.setItem('kin.family.v1:'+location.pathname.replace('icon.svg',''),value),encode([amina,newer]));
 await expect(page.locator('.conflict')).toHaveCount(1);await page.locator('#close-modal').click();await expect(notice).toContainText('Not everything in this tab is saved.');
 for(let i=0;i<2;i++){
  await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('.person-row')).toHaveCount(1);await expect(notice).toBeHidden();
  await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');await expect(notice).toContainText('Not everything in this tab is saved.');
 }
 // A relative's link in between makes another page in the history. Once somebody has decided, Back does not ask again.
 await page.evaluate(hash=>{location.hash=hash},encode([layla]));await expect(page.locator('.merge-person')).toHaveCount(1);await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden();
 await notice.locator('button').click();await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();await expect(notice).toBeHidden();expect(decode(await saved(page))).toEqual([amina,omar]);
 await page.goBack();await expect(page.locator('#toast-text')).toContainText('You have opened this link before.');await expect(page.locator('#modal')).toBeHidden();await expect(notice).toBeHidden();
});

test('groups are saved again when another tab brings the family back',async({page,context})=>{
 await keepWithGroup(page,[amina,omar]);
 const other=await context.newPage(),link=page.url();await other.goto('./icon.svg');await other.evaluate(()=>localStorage.clear());await expect(page.locator('#notice')).toContainText('was erased');
 await other.goto(link);await other.locator('#confirm-merge').click();await expect(other.locator('.person-row')).toHaveCount(2);await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#notice')).toBeHidden();
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('kin.device.v1:'+location.pathname))).toContain('Cousins');await page.reload();await expect(page.locator('.person-row')).toHaveCount(2);expect(await groups(page)).toEqual(['Cousins']);
});

test('the own family stays when the browser has erased it without a word',async({page,baseURL})=>{
 // Firefox and Safari do not tell a page that its data is erased. This page has it still.
 await keep(page,[amina,omar],{language:'ar',digits:'arab',preferences:{linkDismissed:1}});await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('.person-row')).toHaveCount(1);
 await page.evaluate(()=>localStorage.clear());const ask=page.locator('#notice button').first();
 // Whoever closes the window again reads what is true now.
 await ask.click();await expect(page.locator('#modal-title')).toHaveText('إضافة إلى عائلتك');await page.keyboard.press('Escape');await expect(page.locator('#notice')).toContainText('عائلتك موجودة في علامة التبويب هذه فقط');
 await ask.click();await page.locator('#confirm-merge').click();
 await expect(page.locator('.person-row')).toHaveCount(3);expect(await savedPeople(page)).toEqual([amina,omar,layla]);
 await page.goto('about:blank');await page.goto(baseURL);await expect(page.locator('.person-row')).toHaveCount(3);
});

test('an erasure that nobody has told the page about is told once the window of a link is closed',async({page})=>{
 await keep(page,[amina,omar]);await page.evaluate(()=>localStorage.clear());await page.evaluate(hash=>{location.hash=hash},encode([layla]));await expect(page.locator('#confirm-merge')).toBeVisible();
 await page.locator('#close-modal').click();await expect(page.locator('#notice')).toContainText('was erased');await page.locator('#notice button').first().click();await expect(page.locator('#notice')).toBeHidden();expect(await savedPeople(page)).toEqual([amina,omar]);
 // Whoever keeps the received people has saved everybody with that, so there is nothing to tell.
 await page.evaluate(()=>localStorage.clear());await page.evaluate(hash=>{location.hash=hash},encode([layla]));await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#modal')).toBeHidden();
 await page.waitForTimeout(400);await expect(page.locator('#notice')).toBeHidden();expect(await savedPeople(page)).toEqual([amina,omar,layla]);
});

test('a browser that saves nothing can still begin a family after looking at one',async({page,baseURL})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('Blocked','SecurityError')}}));
 await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('.person-row')).toHaveCount(1);
 await page.locator('#notice button').filter({hasText:'Add my own family'}).click();await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('.person-row')).toHaveCount(0);expect(new URL(page.url()).hash).toBe('');
 await page.locator('#first-person').click();await page.locator('#person-name').fill('Amina');await page.locator('#birth-day').fill('18');await page.locator('#birth-month').selectOption('4');await page.locator('#birth-year').fill('1990');await page.locator('#save-person').click();
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Amina']);await expect(page.locator('#toast-text')).toContainText('Not saved on this device.');expect(decode(new URL(page.url()).hash)).toHaveLength(1);
});

test('somebody who may already be in the family is pointed out and not added unasked',async({page,baseURL})=>{
 const mother=person(5,'أمي هدى',calendars.g.toDay(1961,3,9)),ahmad=person(6,'أحمد',calendars.g.toDay(1988,7,2));await keep(page,[mother,ahmad]);
 const row=name=>page.locator('.check-list .check-row').filter({hasText:name}),question=page.locator('.conflict'),add=page.locator('#confirm-merge'),chosen=question.locator('label:has(input:checked)');
 await page.goto(baseURL+encode([person(7,'أمي هدى',mother.day+1),person(8,'حمودي',ahmad.day),layla]));
 await expect(row('Layla').locator('input')).toBeChecked();
 await expect(page.locator('#modal-body')).toContainText('Nobody is removed from your family.');await expect(page.locator('#modal-body')).not.toContainText('Already in your family');
 // Another name on the same day.
 await expect(row('حمودي').locator('input')).not.toBeChecked();await expect(row('حمودي')).toContainText('Perhaps already in your family');await expect(row('حمودي')).toContainText('Tick only if this is someone else.');
 // The same name one day later. The own date stays, unless somebody says otherwise.
 await expect(question).toHaveCount(1);await expect(question.locator('label')).toHaveText(['Keep mine: 9 March 1961 · 21 Ramadan 1380 AH','Use the received one: 10 March 1961 · 22 Ramadan 1380 AH','Keep both: two different people']);await expect(chosen).toContainText('Keep mine: 9 March 1961');
 await add.click();await expect(page.locator('.person-row')).toHaveCount(3);expect(await savedPeople(page)).toEqual([mother,ahmad,layla]);
 // A relative has the right date.
 await page.goto(baseURL+encode([person(7,'أمي هدى',mother.day+1),omar]));await question.getByText('Use the received one').click();await add.click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1. Updated: 1.');expect(await savedPeople(page)).toEqual([{...mother,day:mother.day+1},ahmad,layla,omar]);
 // Three days is still a date that is a little off. A grandfather with that name is simply new.
 await page.goto(baseURL+encode([person(9,'أحمد',ahmad.day+3),person(10,'أحمد',ahmad.day-20000)]));await expect(page.locator('.merge-person')).toHaveCount(1);await expect(row('أحمد')).not.toContainText('Perhaps');await expect(row('أحمد').locator('input')).toBeChecked();await expect(chosen).toHaveText('Keep mine: 2 July 1988 · 18 Dhu al-Qa’dah 1408 AH');
 // Whoever really is somebody else is one press away.
 await question.getByText('Keep both').click();await add.click();await expect(page.locator('.person-row')).toHaveCount(6);
});

test('a tap on a row with a box counts everywhere, also right at the edge of a name',async({page,baseURL})=>{
 // Fingers and scaled screens hit places between two pixels.
 await keep(page,[amina]);await page.goto(baseURL+encode([person(7,'Grandma Huda',amina.day)]));const box=page.locator('.merge-person'),row=page.locator('.check-list .check-row');await expect(row).toContainText('Perhaps already in your family');await still(page);
 const spots=await row.evaluate(el=>{const {left,top}=el.getBoundingClientRect();return [...el.querySelectorAll('bdi,.meta')].flatMap(part=>{const rect=part.getClientRects()[0];return [rect.top,rect.bottom].flatMap(y=>[-.6,-.2,.2,.6].map(off=>[rect.left+Math.min(rect.width/2,40),y+off]))})});
 expect(spots.length).toBeGreaterThan(20);
 for(const [x,y] of spots){await page.keyboard.press('Shift');const before=await box.isChecked();await page.mouse.click(x,y);expect(await box.isChecked(),x+' '+y).toBe(!before)}
});

test('a relative who has somebody twice does not pass that on',async({page,baseURL})=>{
 // Version 1 added everybody whose name or date differed a little, so such lists are about.
 const born=(...ymd)=>calendars.g.toDay(...ymd),mother=person(5,'أمي هدى',born(1961,3,9)),ahmad=person(6,'أحمد السيد',born(1988,7,2)),karim=person(40,'كريم',born(1994,1,20)),list=encode([person(41,'احمد السيد',ahmad.day),person(42,'أمي هدى',mother.day+1),karim,mother,ahmad]);
 await keep(page,[mother,ahmad]);await page.goto(baseURL+list);
 await expect(page.locator('#modal-body')).toContainText('Already in your family: 2 people.');await expect(page.locator('.conflict')).toHaveCount(2);await expect(page.locator('.conflict .keep-conflict:checked')).toHaveCount(2);
 await expect(page.locator('.conflict legend')).toHaveText(['أحمد السيد','أمي هدى']);
 await page.locator('#confirm-merge').click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1.');expect(await savedPeople(page)).toEqual([mother,ahmad,karim]);
});

test('a cousin with the same name is asked about and never left out silently',async({page,baseURL})=>{
 const own=person(6,'Ahmad',calendars.g.toDay(1988,7,2)),other=person(9,'Ahmad',own.day+90),question=page.locator('.conflict'),add=page.locator('#confirm-merge');await keep(page,[own,omar]);
 const open=async(...people)=>{await page.goto('about:blank');await page.goto(baseURL+encode(people));await expect(question.first()).toBeVisible()};
 const undo=async()=>{await page.locator('#toast-action').click();await expect(page.locator('.person-row')).toHaveCount(2);expect(await savedPeople(page)).toEqual([own,omar])};
 await open(other,layla);await expect(page.locator('.merge-person')).toHaveCount(1);await expect(question.locator('label')).toHaveText(['Keep mine: 2 July 1988 · 18 Dhu al-Qa’dah 1408 AH','Use the received one: 30 September 1988 · 18 Safar 1409 AH','Keep both: two different people']);
 // Nothing is chosen beforehand, and nothing is added before there is an answer.
 await expect(question.locator('input:checked')).toHaveCount(0);await add.click();await expect(page.locator('#merge-error')).toHaveText('Choose which details to keep for each person.');expect(await savedPeople(page)).toEqual([own,omar]);
 await question.getByText('Keep mine').click();await add.click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1.');expect(await savedPeople(page)).toEqual([own,omar,layla]);await undo();
 await open(other,layla);await question.getByText('Use the received one').click();await add.click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1. Updated: 1.');expect(await savedPeople(page)).toEqual([{...own,day:other.day},omar,layla]);await undo();
 await open(other,layla);await question.getByText('Keep both').click();await add.click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 2.');expect(await savedPeople(page)).toEqual([own,omar,other,layla]);await undo();
 // Two of them cannot both be the one in the list. Nobody is lost over it.
 const third=person(11,'Ahmad',own.day-120);await open(other,third);await expect(question).toHaveCount(2);for(const one of await question.all())await one.getByText('Use the received one').click();
 await add.click();await expect(page.locator('.person-row')).toHaveCount(3);expect((await savedPeople(page)).filter(p=>p.name==='Ahmad').map(p=>p.day).sort((a,b)=>a-b)).toEqual([third.day,other.day]);
});

test('another spelling of the same person is not a new person, but twins are two',async({page,baseURL})=>{
 const day=n=>calendars.g.toDay(1988,7,n),own=[person(20,'أحمد',day(2)),person(21,'فاطمة الزهراء',day(3)),person(22,'Sara Al-Sayed',day(4)),person(23,'ليلى',day(5)),person(24,'🌸',day(6))];await keep(page,own);
 await page.goto(baseURL+encode([person(30,'احمد',day(2)),person(31,'فاطمه الزهراء',day(3)),person(32,'sara al sayed',day(4))]));
 await expect(page.locator('#modal-body')).toHaveText('Nothing new here. Your family already has everyone in it.');await page.locator('#close-modal').click();
 // Neither is somebody whose birth date was typed in the other calendar, on this phone or on another one.
 await page.goto(baseURL+encode([person(20,'أحمد',day(2),'h'),person(38,'فاطمة الزهراء',day(3),'h')]));await expect(page.locator('#modal-body')).toHaveText('Nothing new here. Your family already has everyone in it.');await page.locator('#close-modal').click();
 // Layla and Lily, born on one day. The list has both, so neither is dropped. A name without letters proves nothing.
 await page.goto(baseURL+encode([person(33,'ليلى',day(5)),person(34,'ليلي',day(5)),person(35,'🌷',day(6))]));
 await expect(page.locator('#modal-body')).toContainText('Already in your family: 1 person.');await expect(page.locator('.merge-person')).toHaveCount(1);await expect(page.locator('.merge-person')).not.toBeChecked();await expect(page.locator('.conflict legend')).toHaveText('ليلى');
 await page.locator('.check-list .check-row').click();await page.locator('.conflict').getByText('Keep both').click();await expect(page.locator('.merge-person')).toBeChecked();await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(7);await expect(page.locator('#modal')).toBeHidden();
 // Ola and Alaa are two names, although a search for one also shows the other.
 await page.goto(baseURL+encode([person(36,'علاء',day(8))]));await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(8);await expect(page.locator('#modal')).toBeHidden();
 await page.goto(baseURL+encode([person(37,'علا',day(8))]));await expect(page.locator('.check-row')).toHaveCount(1);await expect(page.locator('.check-row')).toContainText('Perhaps already in your family');
});

test('a link or bookmark used before opens the family as it is now, without asking again',async({page,baseURL})=>{
 const rows=()=>page.locator('.person-row'),box=page.locator('#modal'),visit=async hash=>{await page.waitForFunction(()=>!document.querySelector('#modal')?.onclose);await page.goto('about:blank');await page.goto(baseURL+hash)};
 await keep(page,[amina,omar]);const bookmark=new URL(page.url()).hash;expect(bookmark).toBe(encode([amina,omar]));
 await page.locator('#add-button').click();await page.locator('#person-name').fill('Sami');await page.locator('#birth-day').fill('3');await page.locator('#birth-month').selectOption('2');await page.locator('#birth-year').fill('2012');await page.locator('#save-person').click();await expect(rows()).toHaveCount(3);
 await visit(bookmark);await expect(rows()).toHaveCount(3);await expect(box).toBeHidden();await expect(page.locator('#toast-text')).toHaveText('You have opened this link before. This is your family as it is now.');expect(decode(new URL(page.url()).hash)).toHaveLength(3);
 // Somebody who was removed by mistake can still be brought back from it.
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(rows()).toHaveCount(2);
 await visit(bookmark);await expect(rows()).toHaveCount(2);await page.locator('#toast-action').click();await expect(page.locator('.merge-person')).toHaveCount(1);await expect(page.locator('#modal-body')).toContainText('Already in your family: 1 person.');await page.locator('#confirm-merge').click();await expect(rows()).toHaveCount(3);
 // The same message in a chat, opened every time. One with something new still asks.
 await visit(encode([layla]));await page.locator('#confirm-merge').click();await expect(rows()).toHaveCount(4);await visit(encode([layla]));await expect(rows()).toHaveCount(4);await expect(box).toBeHidden();
 await visit(encode([layla,person(40,'Nour',calendars.g.toDay(2001,1,1))]));await expect(page.locator('.merge-person')).toHaveCount(1);await expect(page.locator('#modal-body')).toContainText('Already in your family: 1 person.');await page.locator('#close-modal').click();
 // Somebody may have closed it to answer later. The second time is an answer, and "Open it" still leads back to the question.
 const nour=encode([layla,person(40,'Nour',calendars.g.toDay(2001,1,1))]);await visit(nour);await expect(page.locator('#confirm-merge')).toBeEnabled();await page.keyboard.press('Escape');await expect(box).toBeHidden();
 await visit(nour);await expect(rows()).toHaveCount(4);await expect(box).toBeHidden();await expect(page.locator('#toast-text')).toHaveText('You have opened this link before. This is your family as it is now. Someone in the link is not in your family.');await page.locator('#toast-action').click();await expect(page.locator('#confirm-merge')).toBeEnabled();await page.locator('#close-modal').click();
 // The offline worker may open a tab again with the address it had when it was first opened.
 await page.goto('about:blank');await page.goto(baseURL+'?new'+encode([amina,{...omar,name:'Old name'}]));await expect(rows()).toHaveCount(4);await expect(box).toBeHidden();await expect(page.locator('#toast-action')).toHaveText('Open it');expect(new URL(page.url()).search).toBe('');
 // Somebody may have sent the right details again, so a difference is mentioned.
 await expect(page.locator('#toast-text')).toHaveText('You have opened this link before. This is your family as it is now. Some details in the link are different.');
 // With nobody left, a link is the way back, so it asks as on a new device.
 await page.evaluate(()=>localStorage.removeItem('kin.family.v1:'+location.pathname));await visit(bookmark);await expect(page.locator('#confirm-merge')).toHaveText('Keep this family');
});

test('a link that is opened just when a window closes is not lost',async({page})=>{
 const window=page.locator('#modal'),told=()=>window.dispatchEvent('close');
 await keep(page,[amina]);await page.evaluate(hash=>{location.hash=hash},encode([omar]));await expect(window).toContainText('Omar');
 // The browser tells a moment later that a window has closed. Here the next link is there first,
 await page.evaluate(hash=>{location.hash=hash;document.querySelector('#close-modal').click();document.querySelector('#modal').dispatchEvent(new Event('close'))},encode([layla]));
 await expect(window).toContainText('Layla');await expect(window).not.toContainText('Omar');
 // and here also its window.
 await told();expect(page.url()).toContain(encode([layla]));await page.locator('#confirm-merge').click();await expect(window).toBeHidden();expect(await inside(page)).toEqual(['Amina','Layla']);
});

test('Back leads from somebody else’s family to the own one, also when that has changed meanwhile',async({page,context,baseURL})=>{
 await keep(page,[amina,omar]);const other=await secondTab(page,context,2);await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('.person-row')).toHaveCount(1);
 await other.locator('#add-button').click();await fill(other,'Sami');await expect(other.locator('.person-row')).toHaveCount(3);
 await page.evaluate(hash=>{location.hash=hash},encode([amina,omar]));await expect(page.locator('.person-row')).toHaveCount(3);await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#notice')).toBeHidden();
});

test('a browser that saves nothing never says that the saved family is safe',async({page,baseURL})=>{
 await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 await page.goto(baseURL+encode([amina]));await page.locator('#confirm-merge').click();await expect(page.locator('#notice')).toContainText('This browser is not saving on this device.');await expect(page.locator('#modal')).toBeHidden();
 await page.evaluate(()=>{location.hash='#k1rBROKEN'});await expect(page.locator('#notice')).toContainText('This link is damaged');await expect(page.locator('#notice')).not.toContainText('saved family');
 await page.locator('#notice button').first().click();await expect(page.locator('#notice')).toContainText('This browser is not saving on this device.');expect(await names(page)).toEqual(['Amina']);
});

test('people who could not be saved are found on the page before',async({page,baseURL})=>{
 await keep(page,[amina]);await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 // An old tab shows two people. After an update the offline worker opens it again, with the address it had at first.
 await page.goto('about:blank');await page.goto(baseURL+encode([amina,omar]));await expect(page.locator('#confirm-merge')).toBeVisible();await page.goto(baseURL+'?new'+encode([amina]));
 await expect(page.locator('#notice')).toContainText('Anyone you added here before the update is on the previous page.');expect(await names(page)).toEqual(['Amina']);expect(new URL(page.url()).search).toBe('');
 await page.locator('#notice button').first().click();await expect(page.locator('.merge-person')).toHaveCount(1);await expect(page.locator('#modal-body')).toContainText('Omar');await page.locator('#confirm-merge').click();
 await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#notice')).toContainText('Your family is only in this link');
});

test('the page before is mentioned first where nothing was ever saved',async({page,baseURL})=>{
 await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 await page.goto(baseURL+encode([amina,omar]));await expect(page.locator('#confirm-merge')).toBeVisible();await page.goto(baseURL+'?new'+encode([amina]));
 await expect(page.locator('#notice')).toContainText('is on the previous page.');await expect(page.locator('#modal')).toBeHidden();await page.locator('#notice button').first().click();await expect(page.locator('#modal-body')).toContainText('Omar');
});

test('adding a shared family can be undone',async({page,baseURL})=>{
 const corrected={...omar,day:omar.day+40};await keep(page,[amina,omar]);
 await page.goto(baseURL+encode([corrected,layla]));await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();
 await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1. Updated: 1.');expect(decode(await saved(page))).toEqual([amina,corrected,layla]);
 await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Undone. Your family is as it was before.');await expect(page.locator('.person-row')).toHaveCount(2);expect(decode(await saved(page))).toEqual([amina,omar]);
 // The link is new again.
 await page.goto('about:blank');await page.goto(baseURL+encode([corrected,layla]));await expect(page.locator('#confirm-merge')).toBeVisible();
});

test('Undo takes back only what this tab has added',async({page,context,baseURL})=>{
 await keep(page,[amina]);const other=await secondTab(page,context,1),link=baseURL+encode([omar,layla]);
 // The same link is open in two tabs, and both are answered.
 for(const tab of [page,other]){await tab.goto('about:blank');await tab.goto(link);await expect(tab.locator('.merge-person')).toHaveCount(2)}
 await page.locator('#confirm-merge').click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 2.');
 await other.locator('#confirm-merge').click();await expect(other.locator('#toast-text')).toHaveText('Saved.');await expect(other.locator('#toast-action')).toBeHidden();
 await expect(other.locator('.person-row')).toHaveCount(3);await page.locator('#toast-action').click();await expect(page.locator('.person-row')).toHaveCount(1);expect(await inside(page)).toEqual(['Amina']);
});

test('a correction that equals the earlier family can still be opened',async({page,baseURL})=>{
 const wrong={...omar,day:omar.day+40};await keep(page,[amina,omar]);
 await page.goto('about:blank');await page.goto(baseURL+encode([amina,wrong]));await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden();expect(decode(await saved(page))).toEqual([amina,wrong]);
 // The own bookmark is this same link. So nothing is asked, but the difference is mentioned.
 await page.goto('about:blank');await page.goto(baseURL+encode([amina,omar]));await expect(page.locator('#toast-text')).toHaveText('You have opened this link before. This is your family as it is now. Some details in the link are different.');await expect(page.locator('#modal')).toBeHidden();expect(decode(await saved(page))).toEqual([amina,wrong]);
 await page.locator('#toast-action').click();await expect(page.locator('.conflict')).toContainText('Omar');await page.locator('.resolve-conflict').check();await page.locator('#confirm-merge').click();await expect(page.locator('#modal')).toBeHidden();expect(decode(await saved(page))).toEqual([amina,omar]);
});

test('no Undo is offered where it would lead to an empty family',async({page,baseURL})=>{
 await store(page,damaged);await page.goto(baseURL+encode([amina]));await page.locator('#confirm-merge').click();await expect(page.locator('#toast-text')).toHaveText('Family saved.');await expect(page.locator('#toast-action')).toBeHidden();expect(await saved(page,':unreadable')).toBe(damaged);
});

test('Undo of a removal does not double somebody who was entered again',async({page,context})=>{
 await keep(page,[amina,layla]);const other=await secondTab(page,context,2);
 await edit(page,layla);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(other.locator('.person-row')).toHaveCount(1);
 await other.locator('#add-button').click();await fill(other,'Layla');await expect(page.locator('.person-row')).toHaveCount(2);await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');expect(await inside(page)).toEqual(['Amina','Layla']);
});

test('Undo of a removal brings back the newest details',async({page,context})=>{
 await keep(page,[amina,omar,layla]);const other=await secondTab(page,context,3);
 await edit(page,omar);await expect(page.locator('#remove-person')).toBeVisible();
 await edit(other,omar);await other.locator('#person-name').fill('Omar Hassan');await other.locator('#save-person').click();await expect(other.locator('#modal')).toBeHidden();
 await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('.person-row')).toHaveCount(2);await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');
 expect(decode(await saved(page)).map(p=>p.name)).toEqual(['Amina','Omar Hassan','Layla']);
});

test('a full storage does not matter when the saved family is the one on screen',async({page})=>{
 await keep(page,[amina,omar]);await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#toast-text')).toContainText('this change is not saved');await expect(page.locator('#data-status')).toContainText('Your family is not saved on this device.');
 await page.locator('#toast-action').click();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');await expect(page.locator('#data-status')).toContainText('Saved on this device only.');await expect(page.locator('#notice')).toBeHidden();
});

test('the example leaves nothing behind for the own family',async({page})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(page.locator('.person-row')).toHaveCount(6);await page.locator('#birthdays-tab').click();await expect(page.locator('.birthday-row').first()).toBeVisible();
 await expect(page.locator('#ics-open')).toBeHidden();
 await page.locator('#notice').getByRole('button',{name:'Add my own family'}).click();await fill(page,'Huda');
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Huda']);await expect(page.locator('#people-tab')).toHaveAttribute('aria-selected','true');await expect(page.locator('#toast-text')).toHaveText('Saved.');await expect(page.locator('#notice')).toBeHidden();
 await page.locator('#birthdays-tab').click();await expect(page.locator('.birthday-month:not(.recent) .birthday-row')).toHaveCount(2);await expect(page.locator('#reminder-due')).toBeHidden();expect(await inside(page)).toEqual(['Huda']);
});

test('a family begun in another tab replaces the example',async({page,context})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(page.locator('.person-row')).toHaveCount(6);
 const other=await context.newPage();await other.goto(page.url());await other.locator('#first-person').click();await fill(other,'Huda');
 await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Huda']);await expect(page.locator('#notice')).toBeHidden();
});

test('"Everyone" during a search leaves people who are out of sight alone',async({page})=>{
 await watchClipboard(page);await keep(page,[amina,omar,layla,...crowd(7)]);await page.locator('#share-button').click();
 const box=page.locator('#share-selection'),all=box.locator('.selection-all'),label=box.locator('.check-all'),count=box.locator('.selection-count'),chosen=async()=>{await page.locator('#copy-share').click();await expect(page.locator('#dialog-feedback')).toContainText('Link copied');return copied(page)};
 await expect(count).toHaveText('Everyone (10)');await expect(all).toBeHidden();await box.locator('summary').click();
 await all.uncheck();await expect(count).toHaveText('Nobody');
 await box.locator('.selection-search').fill('la');await expect(label).toHaveText('Everyone found');await expect(box.locator('.selection-person:visible')).toHaveCount(8);await box.locator('.selection-search').fill('lay');await expect(all).not.toBeChecked();
 await all.check();await expect(count).toHaveText('1 of 10 people');expect(await chosen()).toEqual(['Layla']);
 await box.locator('.selection-search').fill('xyz');await expect(all).toBeDisabled();await expect(box).toContainText('Nobody with this name');
 await box.locator('.selection-search').fill('');await expect(label).toHaveText('Everyone');await expect(all).toHaveJSProperty('indeterminate',true);await all.check();expect(await chosen()).toHaveLength(10);
});

// The address of the page has the family in it, so it is not for showing the app to a stranger.
test('with nobody ticked the link only opens the app, and says so',async({page,browser})=>{
 await watchClipboard(page);await keep(page,[amina,omar,layla]);expect(page.url()).toContain('#k1');await page.locator('#share-button').click();
 const box=page.locator('#share-selection'),app=page.locator('.of-app'),family=page.locator('.of-family'),qr=()=>page.locator('#qr').evaluate(canvas=>canvas.toDataURL()),whole=await qr();
 await expect(app).toBeHidden();await expect(family).toHaveCount(2);await box.locator('summary').click();const {y}=await box.boundingBox();await box.locator('.selection-all').uncheck();
 await expect(app).toHaveText('This link only opens the app, without your family.');await expect(app).toBeVisible();for(const text of await family.all())await expect(text).toBeHidden();
 expect((await box.boundingBox()).y).toBeCloseTo(y,0);expect(await qr()).not.toBe(whole);await expect(page.locator('#modal .said')).toHaveText(await app.textContent());
 // Whoever gets it finds an empty app, and the own family is not yet anywhere else.
 await page.locator('#copy-share').click();await expect(page.locator('#dialog-feedback')).toHaveText('Link copied. It only opens the app, without your family.');const link=await copiedText(page);expect(link).toBe(page.url().split('#')[0]);expect((await device(page))?.keptHash??'').toBe('');
 const friend=await browser.newContext(),other=await friend.newPage();await other.goto(link);await expect(other.locator('#first-person')).toBeVisible();await expect(other.locator('#modal')).toBeHidden();await friend.close();
 await box.locator('.selection-all').check();await expect(app).toBeHidden();for(const text of await family.all())await expect(text).toBeVisible();expect(await qr()).toBe(whole);
 await page.waitForTimeout(700);await page.locator('#copy-share').click();expect(await copiedPeople(page)).toHaveLength(3);expect((await device(page)).keptHash).not.toBe('');
 // Whoever changes their mind at once does not hear what is no longer true.
 await expect(page.locator('#modal .said')).toHaveText(/copied/);await box.locator('.selection-all').evaluate(input=>{input.click();input.click()});await page.waitForTimeout(500);await expect(page.locator('#modal .said')).toHaveText('');await expect(app).toBeHidden();
});

test('whoever is the only one here can also show the app without themselves',async({page})=>{
 await watchClipboard(page);await keep(page,[amina]);await page.locator('#share-button').click();const box=page.locator('#share-selection');
 await expect(box.locator('.selection-count')).toHaveText('Everyone (1)');await box.locator('summary').click();await expect(box.getByRole('checkbox')).toHaveCount(1);await box.getByRole('checkbox').uncheck();
 await expect(page.locator('.of-app')).toBeVisible();await page.locator('#copy-share').click();expect(await copiedText(page)).toBe(page.url().split('#')[0]);await page.locator('#close-modal').click();
 // Elsewhere there is nothing to choose.
 for(const [open,list] of [['#ics-open','#calendar-selection'],['#print-open','#print-selection']]){await page.locator('#birthdays-tab').click();await page.locator(open).click();await expect(page.locator('#modal-title')).toBeVisible();await expect(page.locator(list)).toBeHidden();await page.locator('#close-modal').click()}
});

test('a list without anybody in it is said to be empty',async({page,baseURL})=>{
 await page.goto('./');await page.locator('#have-link').click();await page.locator('#import-url').fill(baseURL+encode([]));await page.locator('#review-import').click();await expect(page.locator('#import-error')).toHaveText('There is nobody in this list.');
 await page.goto('about:blank');await page.goto(baseURL+encode([]));await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('#modal')).toBeHidden();
});

test('removing a person can be undone, also after changing the language',async({page})=>{
 await keep(page,[amina,omar,layla]);await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();
 await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#toast-action')).toBeFocused();
 await page.locator('#tools-tab').click();await page.locator('[data-language="ar"]').click();await expect(page.locator('#toast-action')).toHaveText('تراجع');await page.locator('#toast-action').click();
 await page.locator('#people-tab').click();await expect(page.locator('.person-row')).toHaveCount(3);expect(await saved(page)).toBe(encode([amina,omar,layla]));
});

test('somebody added during a search is not hidden by it',async({page})=>{
 await keep(page,[amina,omar,...crowd(12)]);await page.locator('#family-search').fill('Omar');await expect(page.locator('.person-row')).toHaveCount(1);await page.locator('#add-button').click();await fill(page,'Layla');
 await expect(page.locator('.person-row')).toHaveCount(15);await expect(page.locator('#family-search')).toHaveValue('');await expect(page.locator('#toast-text')).toHaveText('Saved.');
 // The new row is lit for a moment, and the keyboard goes on from there.
 const row=page.locator('.person-row').filter({hasText:'Layla'});await expect(row).toBeFocused();await expect(row).toHaveClass(/is-new/);await expect(row).toBeInViewport();
});

// Safari and the Home Screen keep separate data. Real devices still need a
// check by hand; this covers what the app does on either side.
test.describe('iPhone Home Screen',()=>{
 test.use({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',viewport:{width:390,height:844},serviceWorkers:'block'});
 const device=standalone=>[standalone=>{
  Object.defineProperty(Navigator.prototype,'vendor',{get:()=>'Apple Computer, Inc.',configurable:true});
  Object.defineProperty(Navigator.prototype,'standalone',{get:()=>standalone,configurable:true});
 },standalone];
 test('the icon can carry the family, and the steps say how',async({page,context,baseURL})=>{
  await context.addInitScript(...device(false));await page.goto(baseURL+encode([amina,omar,layla]));await page.locator('#confirm-merge').click();
  // A manifest would open the icon without the link that holds the family.
  await expect(page.locator('link[rel=manifest]')).toHaveCount(0);expect(page.url()).toBe(baseURL+encode([amina,omar,layla]));
  // Their link is still in the message it came with. The reminder waits until something is not in it.
  await expect(page.locator('#toast-text')).toHaveText('Family saved.');await expect(page.locator('#backup-reminder')).toBeHidden();await page.locator('#add-button').click();await fill(page,'Huda');await expect(page.locator('#backup-reminder')).toContainText('New or changed, and saved on this device only: Huda.');await page.locator('#install-reminder').click();
  await expect(page.locator('#modal .steps')).toContainText('Add to Home Screen');await expect(page.locator('#modal .steps')).toContainText('Keep this family');await expect(page.locator('#modal-body')).toContainText('separate from Safari');await expect(page.locator('#copy-install-link')).toBeVisible();
 });
 test('the installed app asks once and then keeps its own family',async({page,context,baseURL})=>{
  await context.addInitScript(...device(true));const icon=baseURL+encode([amina]);
  await page.goto(icon);await expect(page.locator('#modal-title')).toHaveText('Open a shared family');await page.locator('#confirm-merge').click();
  await expect(page.locator('#backup-reminder')).not.toContainText('after a week');
  await page.locator('#add-button').click();await page.locator('#person-name').fill('Layla');await page.locator('#birth-day').fill('3');await page.locator('#birth-month').selectOption('2');await page.locator('#birth-year').fill('2015');await page.locator('#save-person').click();await expect(page.locator('.person-row')).toHaveCount(2);
  const family=await saved(page);await page.goto('about:blank');await page.goto(icon);
  await expect(page.locator('.person-row')).toHaveCount(2);await expect(page.locator('#modal')).toBeHidden();expect(page.url()).toBe(baseURL+family);expect(await saved(page)).toBe(family);
  await page.locator('#tools-tab').click();await expect(page.locator('#install-button')).toBeHidden();
 });
 test('the icon is never made from somebody else’s family',async({page,context,baseURL})=>{
  await context.addInitScript(...device(false));await page.goto(baseURL+encode([amina]));await page.locator('#confirm-merge').click();await expect(page.locator('.person-row')).toHaveCount(1);
  await page.goto('about:blank');await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Layla']);
  await page.locator('#tools-tab').click();await page.locator('#install-button').click();await expect(page.locator('#modal-body')).toContainText('Somebody else’s family is on screen.');
  await page.locator('#return-first').click();await expect(page.locator('#modal .steps')).toContainText('Add to Home Screen');await expect(page.locator('.person-row .row-name bdi')).toHaveText(['Amina']);expect(page.url()).toBe(baseURL+encode([amina]));
 });
 test('an empty installed app starts with the family link',async({page,context})=>{
  await context.addInitScript(...device(true));await page.goto('./');await expect(page.locator('.empty')).toContainText('The installed app keeps its own copy.');await expect(page.locator('.empty .primary')).toHaveText('I have a family link or copy');
 });
});
