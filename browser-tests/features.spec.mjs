import {readFile} from 'node:fs/promises';
import {PDFDocument,PDFName} from 'pdf-lib';
import {readBackup} from '../dist/backup.js';
import {messages} from '../dist/i18n.js';
import {helpSections} from '../dist/help.js';
import {createCalendarDocument} from '../dist/documents.js';
import {test,expect,encode,decode,calendars,person,born,crowd,store,keep,saved,savedPeople,device,rowOf,names,tab,edit,showBirthdays,enterIn,addPerson,choose,setLanguage,watchClipboard,copiedText,scan,scanPart} from './helpers.mjs';

// What the app makes and says: reminders, greetings, paper, copies and messages.

// Days that never change: 12 May 2026 is 25 Dhu al-Qa'dah 1447.
const NOW=born(2026,5,12),at=(page,day=NOW)=>page.clock.setFixedTime(new Date(day*86400000+7*3600000));
const plain=text=>text.replace(/[\u200e\u200f]/g,'').replaceAll('\u00a0',' ');
async function download(page,button){const pending=page.waitForEvent('download');await page.locator(button).click();const file=await pending;return {name:file.suggestedFilename(),bytes:await readFile(await file.path())}}
const closeWindow=async page=>{await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden()};
const ticked=page=>page.locator('.check-row:has(.selection-person:checked) bdi');
// Every text that is drawn on a page or a card, with the place it takes, its letters
// and how large the picture is.
const watchDrawing=page=>page.addInitScript(()=>{
 window.drawn=[];const {fillText}=CanvasRenderingContext2D.prototype;
 CanvasRenderingContext2D.prototype.fillText=function(text,x,y){
  const {width}=this.measureText(text),left=this.textAlign==='center'?x-width/2:this.textAlign==='right'?x-width:x;
  window.drawn.push({text,left,right:left+width,y,font:this.font,scale:this.getTransform().a});return fillText.call(this,text,x,y);
 };
});
const drawn=async page=>(await page.evaluate(()=>window.drawn)).map(d=>({...d,text:plain(d.text)}));
// The colour of the paper, or of the sky on a card.
const corner=page=>page.locator('#document-preview canvas').evaluate(canvas=>[...canvas.getContext('2d').getImageData(4,4,1,1).data]);
// The picture is ready when it is on screen and can be saved.
const ready=async page=>{await expect(page.locator('#document-preview canvas')).toBeVisible({timeout:20000});await expect(page.locator('#document-preview')).not.toHaveAttribute('aria-busy');await expect(page.locator('[data-save]').first()).toBeEnabled()};
const print=async page=>{await tab(page,'birthdays');await page.locator('#print-open').click();await ready(page)};
const greet=async(page,who)=>{await rowOf(page,who).click();await page.locator('#person-greeting').click();await ready(page)};
const paper=page=>page.locator('#document-text');
// The picture that fills a page of a PDF.
const picture=page=>{const [ref]=page.node.Resources().lookup(PDFName.of('XObject'))?.values()??[];return page.doc.context.lookup(ref)};
// The lines on it. Names have invisible marks beside them, for their direction.
const lines=page=>expect.poll(async()=>(await paper(page).locator('li').allTextContents()).map(plain));
// A phone that can send files. What is sent is kept, or refused with an error of this name.
const canSend=page=>page.addInitScript(()=>{
 window.sent=[];window.refuse='';window.refused=0;
 Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
 Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{if(window.refuse&&++window.refused)throw new DOMException('No',window.refuse);window.sent.push({text:data.text,url:data.url,files:(data.files??[]).map(f=>[f.name,f.type,f.size>1000])})}});
});

const amina=person(1,'Amina',born(1991,4,18)),omar=person(2,'Omar',born(1400,9,1,'h'),'h'),layla=person(3,'Layla',born(2000,2,29));

/* Reminders */
test('people with the same name can be told apart where they are chosen, and in the calendar app',async({page})=>{
 // One of them is written with a vowel mark. That does not tell them apart.
 const [elder,middle,young]=[['محمد',1367,4,21,'h'],['مُحمد',1975,1,4],['محمد',2009,1,20]].map(([name,y,m,d,c='g'],i)=>person(20+i,name,born(y,m,d,c),c)),rows=box=>page.locator(box+' .check-list .check-row');
 await at(page);await keep(page,[elder,middle,young,layla]);
 const all=['محمد21 Rabi II 1367 AH','مُحمد4 January 1975','Layla','محمد20 January 2009'];
 for(const [open,box] of [['#share-button','#share-selection'],['#print-open','#print-selection'],['#ics-open','#calendar-selection']]){
  if(open!=='#share-button')await tab(page,'birthdays');await page.locator(open).click();await page.locator(box+' summary').click();expect((await rows(box).allTextContents()).map(text=>plain(text).trim())).toEqual(all);await closeWindow(page);
 }
 const titles=async()=>[...new Set((await makeReminders(page)).map(e=>plain(e.title)))].sort();
 const both=names=>names.flatMap(name=>[name+'’s birthday',name+'’s birthday (Hijri)']).sort();
 expect(await titles()).toEqual(both(['Layla','محمد (1367 AH)','محمد (2009)','مُحمد (1975)']));
 // The space stays beside the name, also in a line that runs from right to left.
 expect((await makeReminders(page)).map(e=>e.title)).toContain('محمد \u200e(2009)’s birthday');
 // A name of one's own needs nothing beside it.
 await tab(page,'family');for(const who of [elder,young]){await rowOf(page,who).click();await page.locator('#person-edit').click();await page.locator('#person-name').fill(who===elder?'الجد محمد':'محمد الصغير');await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden()}
 expect(await titles()).toEqual(both(['Layla','الجد محمد','محمد الصغير','مُحمد']));
});
async function makeReminders(page,{only,reminder,which}={}){
 await tab(page,'birthdays');await page.locator('#ics-open').click();if(only)await choose(page,{only});if(which)await page.locator('#calendar-birthdays').selectOption(which);if(reminder)await page.locator('#calendar-reminder').selectOption(reminder);
 const file=await download(page,'#download-calendar');expect(file.name).toBe('aam-birthdays.ics');await closeWindow(page);
 return file.bytes.toString().replaceAll('\r\n ','').split('BEGIN:VEVENT').slice(1).map(event=>({name:event.match(/SUMMARY:(.*?)’s/)[1],title:event.match(/SUMMARY:(.*)\r/)[1],about:plain(event.match(/DESCRIPTION:(.*)\r/)[1]),day:event.match(/DTSTART;VALUE=DATE:(\d+)/)[1],rule:event.match(/RRULE:(.*)\r/)?.[1]??null,alarm:event.match(/TRIGGER:(.*)\r/)[1],id:event.match(/UID:(.*)\r/)[1]}));
}
const code=day=>new Date(day*86400000).toISOString().slice(0,10).replaceAll('-','');
// Ten years of one Hijri birthday.
const hijriDays=({day})=>{const [,month,date]=calendars.h.parts(day);return Array.from({length:12},(_,i)=>calendars.h.toDay(1447+i,month,Math.min(date,calendars.h.days(1447+i,month)))).filter(d=>d>=NOW&&d<=NOW+3653).map(code)};

test('a reminder file holds both birthdays of everybody, or those of one calendar',async({page})=>{
 await at(page);await keep(page,[amina,omar,layla]);const kinds=page.locator('#calendar-birthdays');
 const yearly=[[amina,born(2027,4,18),'FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=18'],[omar,born(2026,7,14),'FREQ=YEARLY;BYMONTH=7;BYMONTHDAY=14'],[layla,born(2027,2,28),'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1']];
 const check=(events,which)=>{
  expect(new Set(events.map(e=>e.id)).size).toBe(events.length);
  for(const [who,day,rule] of yearly){
   const own=events.filter(e=>e.name===who.name);expect(own.filter(e=>e.rule).map(e=>[e.day,e.rule])).toEqual(which.includes('g')?[[code(day),rule]]:[]);expect(own.filter(e=>!e.rule).map(e=>e.day)).toEqual(which.includes('h')?hijriDays(who):[]);
  }
 };
 const all=await makeReminders(page,{reminder:'before'});check(all,'gh');expect(all.every(e=>e.alarm==='-PT15H')).toBe(true);
 // What the calendar app shows on those days.
 const [yearlyOne,hijriOne]=[true,false].map(rule=>all.find(e=>e.name==='Omar'&&!!e.rule===rule)),dates=String.raw`Birth date: 14 July 1980 · 1 Ramadan 1400 AH\nAdded from Aam.`;
 expect([yearlyOne.title,yearlyOne.about]).toEqual(['Omar’s birthday',dates]);expect([hijriOne.title,hijriOne.about]).toEqual(['Omar’s birthday (Hijri)',String.raw`1 Ramadan 1448 AH\nTurning 48 (Hijri)\n`+dates]);
 // It begins with the birthdays that are in the calendar app already, also after a reload.
 check(await makeReminders(page,{which:'h'}),'h');await showBirthdays(page,'both');await page.reload();await expect(page.locator('.birthday-row').first()).toBeVisible();
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-reminder')).toHaveValue('before');await expect(kinds).toHaveValue('both');await expect(page.locator('#calendar-notes')).toContainText('Hijri birthdays are added for the next 10 years');
 await kinds.selectOption('g');await expect(page.locator('#calendar-notes')).not.toContainText('Hijri');await closeWindow(page);check(await makeReminders(page,{which:'g'}),'g');
 // When the page shows the birthdays of one calendar only, it begins with those.
 await showBirthdays(page,'h');await page.locator('#ics-open').click();await expect(kinds).toHaveValue('h');await closeWindow(page);
 // But whoever is new gets what the others have.
 await tab(page,'family');await addPerson(page,'Salem',{year:'1988'});await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(kinds).toHaveValue('both');
});

test('after a reminder file only new people and corrected birth dates are mentioned',async({page})=>{
 await at(page);await keep(page,[amina,omar,layla]);const due=page.locator('#reminder-due'),birthdays=async()=>{await tab(page,'birthdays');await expect(page.locator('.birthday-row').first()).toBeVisible()};
 await birthdays();await expect(due).toBeHidden();await makeReminders(page);await expect(due).toBeHidden();
 // Another spelling of a name does not move a birthday.
 await tab(page,'family');await edit(page,layla);await page.locator('#person-name').fill('Laila');await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();await birthdays();await expect(due).toBeHidden();
 await tab(page,'family');await addPerson(page,'Huda');await edit(page,amina);await page.locator('#birth-day').fill('19');await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();
 await birthdays();await expect(due.locator('span').first()).toHaveText('New or changed since you last added reminders: Amina, Huda.');
 await page.locator('#remind-late').click();await expect(ticked(page)).toHaveText(['Huda','Amina']);await expect(page.locator('#calendar-before')).toHaveText('These birthdays have changed: Amina. Delete the old ones in your calendar app first.');
 const file=(await download(page,'#download-calendar')).bytes.toString();expect([...new Set(file.match(/SUMMARY:.*/g).map(s=>s.trim()))].sort()).toEqual(['Amina','Huda'].flatMap(name=>['SUMMARY:'+name+'’s birthday','SUMMARY:'+name+'’s birthday (Hijri)']));await closeWindow(page);
 // The question is answered at once, not only when the page is opened again.
 await expect(due).toBeHidden();
 await tab(page,'family');await addPerson(page,'Salem',{year:'1988'});await birthdays();await expect(due).toContainText('Salem');await page.locator('#ics-open').click();await expect(ticked(page)).toHaveText(['Salem']);await expect(page.locator('#calendar-before')).toHaveText('These birthdays were not in a file yet, so nothing has to be deleted.');await closeWindow(page);
 await page.locator('#leave-late').click();await expect(due).toBeHidden();await page.reload();await expect(names(page)).toHaveCount(5);await birthdays();await expect(due).toBeHidden();
 // "No, thanks" does not put anybody into the calendar app, so the window still knows who is missing there.
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toContainText('not in a file yet');await expect(ticked(page)).toHaveText(['Salem']);await download(page,'#download-calendar');await closeWindow(page);
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toContainText('Nobody is new since the last file.');await expect(page.locator('.selection-count')).toHaveText('Everyone (5)');
});

test('looking at other birthdays, or entering a date in the other calendar, asks for no new reminder',async({page})=>{
 await at(page);await keep(page,[amina,omar,layla]);const due=page.locator('#reminder-due');
 await makeReminders(page,{only:['Omar','Layla'],which:'g'});await page.reload();await expect(names(page)).toHaveCount(3);
 for(const which of ['h','both','g']){await showBirthdays(page,which);await expect(page.locator('.birthday-row').first()).toBeVisible();await expect(due).toBeHidden()}
 for(const who of [layla,amina]){await enterIn(page,who,'h');await tab(page,'birthdays');await expect(page.locator('.birthday-row').first()).toBeVisible();await expect(due).toBeHidden()}
 expect((await savedPeople(page)).map(p=>[p.day,p.calendar])).toEqual([[amina.day,'h'],[omar.day,'h'],[layla.day,'h']]);await page.locator('#ics-open').click();const before=page.locator('#calendar-before');await expect(before).toContainText('Nobody is new since the last file.');await expect(ticked(page)).toHaveText(['Omar','Layla']);
 // Only Gregorian birthdays were in the file. Whoever adds the Hijri ones now has nothing to delete, but the next time they do.
 await page.locator('#calendar-birthdays').selectOption('h');await expect(before).toHaveText('These birthdays were not in a file yet, so nothing has to be deleted.');await page.locator('#calendar-birthdays').selectOption('both');await expect(before).toHaveText('Nobody is new since the last file. These birthdays were in a file already: Omar, Layla. Before you add them again, delete the old ones in your calendar app.');
 await closeWindow(page);await makeReminders(page,{which:'h'});await page.locator('#ics-open').click();for(const [which,words] of [['h','These Hijri birthdays were in a file already: Omar, Layla.'],['g','These Gregorian birthdays were in a file already: Omar, Layla.']]){await page.locator('#calendar-birthdays').selectOption(which);await expect(before).toContainText(words)}await closeWindow(page);
});

// Something changes in the family, and the line on Birthdays is followed.
const late=async(page,change)=>{await tab(page,'family');await change();await expect(page.locator('#modal')).toBeHidden();await tab(page,'birthdays');await page.locator('#remind-late').click()};
const correct=(page,who,day)=>late(page,async()=>{await edit(page,who);await page.locator('#birth-day').fill(day);await page.locator('#save-person').click()});
const titles=async page=>{const file=(await download(page,'#download-calendar')).bytes.toString();await closeWindow(page);return [...new Set(file.match(/SUMMARY:.*/g).map(s=>s.trim().slice(8)))].sort()};
test('a corrected date and somebody new get the reminders that the calendar app has already',async({page})=>{
 // First the Gregorian birthdays of everybody and later the Hijri ones: they have both.
 await at(page);await keep(page,[amina,omar,layla]);await makeReminders(page,{which:'g'});await makeReminders(page,{which:'h'});const kinds=page.locator('#calendar-birthdays');
 await correct(page,amina,'19');await expect(ticked(page)).toHaveText(['Amina']);await expect(kinds).toHaveValue('both');expect(await titles(page)).toEqual(['Amina’s birthday','Amina’s birthday (Hijri)']);
 await late(page,()=>addPerson(page,'Salem',{year:'1988'}));await expect(kinds).toHaveValue('both');
});

test('where some celebrate by one calendar and others by the other, everybody keeps the right reminders',async({page})=>{
 await at(page);await keep(page,[amina,omar,layla]);const kinds=page.locator('#calendar-birthdays'),before=page.locator('#calendar-before');
 await makeReminders(page,{only:['Omar'],which:'h'});await makeReminders(page,{only:['Amina','Layla'],which:'g'});
 await correct(page,omar,'2');await expect(kinds).toHaveValue('h');await expect(before).toHaveText('These birthdays have changed: Omar. Delete the old ones in your calendar app first.');expect(await titles(page)).toEqual(['Omar’s birthday (Hijri)']);
 await correct(page,amina,'19');await expect(kinds).toHaveValue('g');expect(await titles(page)).toEqual(['Amina’s birthday']);
 // What has to be deleted depends on who is ticked, and for which calendar.
 await page.locator('#ics-open').click();await expect(before).toHaveText('Nobody is new since the last file. These birthdays were in a file already: Amina, Omar, Layla. Before you add them again, delete the old ones in your calendar app.');
 await kinds.selectOption('h');await expect(before).toHaveText('Nobody is new since the last file. These Hijri birthdays were in a file already: Omar. Before you add them again, delete the old ones in your calendar app.');
 await choose(page,{only:['Amina','Layla']});await expect(before).toHaveText('These birthdays were not in a file yet, so nothing has to be deleted.');await closeWindow(page);
 // Somebody new beside a corrected person gets the reminders of the whole family.
 await tab(page,'family');await addPerson(page,'Salem',{year:'1988'});await correct(page,omar,'3');await expect(ticked(page)).toHaveText(['Omar','Salem']);await expect(kinds).toHaveValue('both');
});

test('a corrected birthday that is left out of a file is mentioned until it is in one, or nobody wants it',async({page})=>{
 await at(page);await keep(page,[amina,omar]);await makeReminders(page);const due=page.locator('#reminder-due'),line=due.locator('span').first(),again=async()=>{await page.reload();await expect(names(page)).toHaveCount(3);await tab(page,'birthdays');await expect(page.locator('.birthday-row').first()).toBeVisible()};
 await tab(page,'family');await addPerson(page,'Huda');await correct(page,amina,'19');await expect(ticked(page)).toHaveText(['Huda','Amina']);
 // The calendar app has the wrong day of Amina. That of Huda is missing there, and whoever leaves her out wants it so.
 await choose(page,{only:['Huda']});expect(await titles(page)).toEqual(['Huda’s birthday','Huda’s birthday (Hijri)']);await expect(line).toHaveText('New or changed since you last added reminders: Amina.');await again();await expect(line).toHaveText('New or changed since you last added reminders: Amina.');
 await page.locator('#leave-late').click();await expect(due).toBeHidden();await again();await expect(due).toBeHidden();
 // Whoever has said "No, thanks" is not asked again after the next file either.
 await page.locator('#ics-open').click();await choose(page,{only:['Omar']});await titles(page);await expect(due).toBeHidden();
 await correct(page,amina,'20');await choose(page,{only:['Amina']});await titles(page);await expect(due).toBeHidden();await again();await expect(due).toBeHidden();
});

test('a tab that has slept knows about the reminder files of another one',async({page})=>{
 await page.addInitScript(()=>window.addEventListener('storage',event=>event.stopImmediatePropagation()));await at(page);await keep(page,[amina,omar,layla]);const other=await page.context().newPage();await other.clock.setFixedTime(new Date(NOW*86400000+7*3600000));await other.goto('./');await expect(names(other)).toHaveCount(3);
 await tab(page,'birthdays');await tab(other,'birthdays');await makeReminders(other,{which:'g'});await page.locator('#ics-open').click();await expect(page.locator('#calendar-birthdays')).toHaveValue('g');await expect(page.locator('#calendar-before')).toContainText('These Gregorian birthdays were in a file already: Amina, Omar, Layla.');await other.close();
});

test('looking at somebody else’s family leaves the own reminders alone',async({page,baseURL})=>{
 await at(page);await keep(page,[amina,omar]);await makeReminders(page);const marks=(await device(page)).preferences.reminded;expect(Object.keys(marks)).toHaveLength(2);
 await page.goto(baseURL+encode([{...amina,day:amina.day+1},layla]));await page.locator('#view-link').click();await expect(page.locator('html')).toHaveAttribute('data-shared');
 await tab(page,'birthdays');await expect(page.locator('.birthday-row')).toHaveCount(4);await expect(page.locator('#reminder-due')).toBeHidden();
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toHaveCount(0);await expect(page.locator('.selection-count')).toHaveText('Everyone (2)');await closeWindow(page);await makeReminders(page);
 await page.locator('#return-family').click();await expect(page.locator('html')).not.toHaveAttribute('data-shared');await tab(page,'birthdays');await expect(page.locator('.birthday-row')).toHaveCount(4);await expect(page.locator('#reminder-due')).toBeHidden();
 expect((await device(page)).preferences.reminded).toEqual(marks);
});

test('removing somebody mentions the calendar app only after a reminder file',async({page})=>{
 await at(page);await keep(page,[amina,omar]);const text=page.locator('#modal-body'),hint='If this person’s birthdays are in your calendar app, delete them there too.';
 const remove=async()=>{await tab(page,'family');await edit(page,omar);await page.locator('#remove-person').click();await expect(text).toContainText('Remove Omar')};
 await remove();await expect(text).not.toContainText(hint);await closeWindow(page);await makeReminders(page);await remove();await expect(text).toContainText(hint);
});

test('somebody who was removed and comes back with a link is new for the reminders, but not after an Undo',async({page,baseURL})=>{
 await at(page);await keep(page,[amina,omar,layla]);const due=page.locator('#reminder-due'),birthdays=async count=>{await tab(page,'birthdays');await expect(page.locator('.birthday-row')).toHaveCount(count)},marks=async()=>{const {reminded,reminderKinds,declined}=(await device(page)).preferences;return [reminded,reminderKinds,declined]};
 await makeReminders(page,{which:'g'});const before=await marks(),remove=async()=>{await tab(page,'family');await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(names(page)).toHaveText(['Amina','Layla']);
  // This message comes when everything is saved, a moment after the list.
  await expect(page.locator('#toast-action')).toHaveText('Undo')};
 await remove();for(const mark of await marks())expect(Object.keys(mark)).toEqual([amina.id,layla.id]);
 await page.locator('#toast-action').click();await expect(names(page)).toHaveCount(3);const again=await marks();for(const [i,mark] of again.entries())expect(mark).toEqual(before[i]);await birthdays(6);await expect(due).toBeHidden();
 // The window has said to delete these birthdays from the calendar app as well.
 await remove();await page.goto('about:blank');await page.goto(baseURL+encode([amina,omar,layla]));await page.getByRole('button',{name:'Open it'}).click();await page.locator('#confirm-merge').click();await expect(names(page)).toHaveCount(3);
 await birthdays(6);await expect(due.locator('span').first()).toHaveText('New or changed since you last added reminders: Omar.');await page.locator('#remind-late').click();await expect(ticked(page)).toHaveText(['Omar']);await expect(page.locator('#calendar-before')).toHaveText('These birthdays were not in a file yet, so nothing has to be deleted.');
});

test('a second file from the same window says what the first one had, and which of two people with one name',async({page})=>{
 const [elder,young]=[1950,2015].map((year,i)=>person(20+i,'محمد',born(year,3,3)));await at(page);await keep(page,[elder,young,omar]);const kinds=page.locator('#calendar-birthdays'),before=page.locator('#calendar-before'),said=async()=>plain(await before.textContent());
 await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(before).toBeEmpty();await kinds.selectOption('g');await expect(before).toBeEmpty();
 // Right after the file it would sound as if something had to be deleted now. It is said as soon
 // as another file is wanted, for example with another time.
 await download(page,'#download-calendar');await expect(before).toBeEmpty();
 await page.locator('#calendar-reminder').selectOption('before');await expect.poll(said).toBe('Nobody is new since the last file. These Gregorian birthdays were in a file already: محمد (1950), محمد (2015), Omar. Before you add them again, delete the old ones in your calendar app.');
 await kinds.selectOption('h');await expect(before).toHaveText('These birthdays were not in a file yet, so nothing has to be deleted.');
 await kinds.selectOption('both');await expect.poll(said).toBe('Nobody is new since the last file. These birthdays were in a file already: محمد (1950), محمد (2015), Omar. Before you add them again, delete the old ones in your calendar app.');await closeWindow(page);
 // The same as in the calendar app, where the names have the year beside them.
 await correct(page,elder,'4');await expect.poll(said).toBe('These birthdays have changed: محمد (1950). Delete the old ones in your calendar app first.');
});

/* Greetings */
test('a greeting is for today’s birthday, for one of the last days, or for the next one',async({page})=>{
 await at(page);const today=person(1,'Yusuf',born(2001,5,12)),recent=person(2,'Mariam',born(1990,5,10)),past=person(3,'Khaled',born(1980,5,4)),hijri=person(4,'Ibrahim',born(1377,12,1,'h'),'h');
 await keep(page,[recent,today,past,hijri]);const date=page.locator('#document-text li').last();
 await page.locator('.next-today [data-greet]').click();await ready(page);await expect(page.locator('#modal-title')).toHaveText('Birthday greeting');await expect(page.locator('#greeting-name')).toHaveValue('Yusuf');await expect(date).toHaveText('12 May 2026');await closeWindow(page);
 for(const [who,text] of [[recent,'10 May 2026'],[past,'19 Jumada II 1448 AH'],[hijri,'1 Dhu al-Hijjah 1447 AH']]){await greet(page,who);await expect(page.locator('#greeting-name')).toHaveValue(who.name);await expect(date).toHaveText(text);await closeWindow(page)}
 // Whoever comes from one of the two birthdays gets the card for that one. Its age says which years they are.
 await tab(page,'birthdays');for(const [c,text,words] of [['h','18 Safar 1448 AH','Happy 26th Hijri birthday!'],['g','12 May 2026','Happy 25th birthday!']]){
  await page.locator('.birthday-row[data-event-key^="'+today.id+':'+c+'"]').first().click();await page.locator('#person-greeting').click();await ready(page);await expect(date).toHaveText(text);await page.locator('#greeting-age').check();await expect(paper(page)).toContainText(words);await closeWindow(page);
 }
});

test('a greeting asks for which birthday it is when both are near',async({page})=>{
 // Rania was born on 17 May 1993, 25 Dhu al-Qa’dah 1413. The Hijri birthday is today, the Gregorian one in five days.
 await at(page);await watchClipboard(page);const rania=person(1,'Rania',born(1993,5,17)),far=person(2,'Khaled',born(1980,5,12));await keep(page,[rania,far]);
 const date=page.locator('#document-text li').last(),either=page.locator('[data-event]'),pressed=c=>expect(page.locator('[data-event="'+c+'"]')).toHaveAttribute('aria-pressed','true');
 await greet(page,far);await expect(date).toHaveText('12 May 2026');await expect(either).toHaveCount(0);await closeWindow(page);
 await greet(page,rania);await expect(either).toHaveText(['17 May','25 Dhu al-Qa’dah']);await expect(page.getByRole('group',{name:'For which birthday?'})).toBeVisible();await pressed('h');await expect(date).toHaveText('25 Dhu al-Qa’dah 1447 AH');
 await page.locator('#greeting-age').check();await expect(paper(page)).toContainText('Happy 34th Hijri birthday!');await page.locator('#copy-greeting').click();await expect.poll(()=>copiedText(page)).toBe('Happy 34th Hijri birthday, Rania!');await either.first().click();await pressed('g');await expect(date).toHaveText('17 May 2026');await expect(paper(page)).toContainText('Happy 33rd birthday!');await closeWindow(page);
 // Whoever comes from one of the two in the list has said it already.
 await tab(page,'birthdays');await page.locator('.birthday-row[data-event-key^="'+rania.id+':g"]').click();await page.locator('#person-greeting').click();await ready(page);await pressed('g');await expect(date).toHaveText('17 May 2026');
});

test('the words on a card are chosen for the card and never change the person',async({page})=>{
 await at(page);await watchClipboard(page);await watchDrawing(page);const ahmed=person(1,'Ahmed Al-Sayed',born(1960,5,12));await keep(page,[ahmed]);
 const name=page.locator('#greeting-name'),age=page.locator('#greeting-age'),copy=async()=>{const before=await page.evaluate(()=>window.copied.length);await page.locator('#copy-greeting').click();await expect.poll(()=>page.evaluate(()=>window.copied.length)).toBe(before+1);return copiedText(page)};
 await greet(page,ahmed);await expect(paper(page).locator('h3')).toHaveText('Ahmed Al-Sayed');await expect(age).not.toBeChecked();await expect(paper(page)).not.toContainText('66');expect(await copy()).toBe('Happy birthday, Ahmed Al-Sayed!');
 await name.fill('Dad');await expect(paper(page).locator('h3')).toHaveText('Dad');await age.check();await expect(paper(page)).toContainText('Happy 66th birthday!');expect(await copy()).toBe('Happy 66th birthday, Dad!');
 // For somebody who reads the other language. The app itself keeps its own.
 await name.fill('أبي');await page.locator('#modal [data-locale="ar"]').click();await expect(paper(page)).toHaveAttribute('dir','rtl');await expect(paper(page)).toContainText('كل عام وأنت بخير!');await expect(paper(page)).toContainText('١٢ مايو ٢٠٢٦');expect(await copy()).toBe('أبي، كل عام وأنت بخير! أتممت ٦٦ سنة.');await expect(page.locator('html')).toHaveAttribute('lang','en');
 await name.fill('');await expect(paper(page).locator('h3')).toHaveText('Ahmed Al-Sayed');await ready(page);
 const texts=(await drawn(page)).map(d=>d.text);expect(texts).toEqual(expect.arrayContaining(['Dad','أبي','Happy 66th birthday!','٦٦ سنة']));expect(texts.join(' ')).not.toMatch(/Aam|تطبيق/);
 await closeWindow(page);expect(await savedPeople(page)).toEqual([ahmed]);await page.reload();await expect(names(page)).toHaveText(['Ahmed Al-Sayed']);
 await greet(page,ahmed);await expect(name).toHaveValue('Ahmed Al-Sayed');await expect(age).toBeChecked();await expect(paper(page)).toHaveAttribute('dir','ltr');
});

test('a card is a square picture, and any name fits on it',async({page})=>{
 await at(page);await watchDrawing(page);await keep(page,[amina]);await greet(page,amina);
 const [red,green,blue,solid]=await corner(page);expect(red+green+blue).toBeLessThan(250);expect(solid).toBe(255);
 const {name,bytes}=await download(page,'#save-image');expect(name).toMatch(/^aam-birthday-2027-03-11\.png$/);expect(bytes.subarray(1,4).toString()).toBe('PNG');expect([bytes.readUInt32BE(16),bytes.readUInt32BE(20)]).toEqual([1080,1080]);
 // Whoever types a name and saves at once gets that name. A saved picture is larger than the one on screen.
 await ready(page);await page.evaluate(()=>{window.drawn=[]});await page.locator('#greeting-name').fill('Teta');await download(page,'#save-image');expect((await drawn(page)).filter(d=>d.scale===2).map(d=>d.text)).toContain('Teta');await ready(page);
 await page.locator('#modal [data-locale="ar"]').click();await page.locator('#greeting-age').check();
 for(const long of ['عبد الرحمن بن عبد العزيز بن محمد المصطفى الورفلي الطرابلسي الأندلسي','عبدالرحمن'.repeat(9).slice(0,80),'WOLFGANG MOHAMMED '.repeat(5).slice(0,80).trim()]){
  await page.evaluate(()=>{window.drawn=[]});await page.locator('#greeting-name').fill(long);await expect(paper(page).locator('h3')).toHaveText(long);await ready(page);
  const lines=await drawn(page);expect(lines.map(d=>d.text).join('').replaceAll(' ','')).toContain(long.replaceAll(' ',''));
  for(const line of lines){expect(line.left,line.text).toBeGreaterThanOrEqual(30);expect(line.right,line.text).toBeLessThanOrEqual(510);expect(line.y,line.text).toBeLessThanOrEqual(520)}
 }
});

test('pictures and calendars can be sent, and are saved instead where sending is refused',async({page})=>{
 await at(page);await canSend(page);await keep(page,[amina,omar]);const sent=()=>page.evaluate(()=>window.sent.at(-1)),refuse=name=>page.evaluate(name=>{window.refuse=name},name);
 let downloads=0;page.on('download',()=>downloads++);
 await greet(page,amina);await page.locator('#share-image').click();await expect.poll(sent).toEqual({text:'Happy birthday, Amina!',files:[['aam-birthday-2027-03-11.png','image/png',true]]});
 // Whoever closes the phone's own window did not ask for a file.
 await refuse('AbortError');await page.locator('#share-image').click();await expect.poll(()=>page.evaluate(()=>window.refused)).toBe(1);await expect(page.locator('#share-image')).toBeEnabled();await expect(page.locator('#document-status')).toBeEmpty();expect(downloads).toBe(0);
 await refuse('NotAllowedError');expect((await download(page,'#share-image')).name).toBe('aam-birthday-2027-03-11.png');await expect(page.locator('#document-status')).toHaveText('Download started.');await closeWindow(page);
 await refuse('');await print(page);await page.locator('#share-pdf').click();await expect.poll(async()=>(await sent()).files).toEqual([['aam-birthdays-2026.pdf','application/pdf',true]]);
 // Twelve pages can take a slow phone so long that the browser no longer lets the page send them.
 // Then the finished file waits, and the next press sends it without drawing anything again.
 const status=page.locator('#document-status'),count=()=>page.evaluate(()=>window.sent.length),awake=yes=>page.evaluate(yes=>Object.defineProperty(navigator,'userActivation',{configurable:true,value:{isActive:yes}}),yes);
 await page.locator('#print-layout').selectOption('monthly');await ready(page);const before=await count(),files=downloads;await refuse('NotAllowedError');await awake(false);
 await page.locator('#share-pdf').click();await expect(status).toHaveText('The file is ready. Press “Send…” again.',{timeout:30000});expect(downloads).toBe(files);expect(await count()).toBe(before);
 await refuse('');await awake(true);await page.evaluate(()=>{window.pages=0;const {toBlob}=HTMLCanvasElement.prototype;HTMLCanvasElement.prototype.toBlob=function(...all){window.pages++;return toBlob.apply(this,all)}});
 await page.locator('#share-pdf').click();await expect.poll(count).toBe(before+1);expect((await sent()).files).toEqual([['aam-birthdays-2026.pdf','application/pdf',true]]);expect(await page.evaluate(()=>window.pages)).toBe(0);await expect(status).toBeEmpty();
 // After another choice it is a new file.
 await page.locator('#print-layout').selectOption('annual');await ready(page);await page.locator('#share-pdf').click();await expect.poll(count).toBe(before+2);expect(await page.evaluate(()=>window.pages)).toBe(1);
});

/* Paper */
test('near the end of a year the calendar for the next one is suggested',async({page})=>{
 const year=page.locator('#print-year'),open=async(day,calendar)=>{await at(page,day);await store(page,encode([amina,omar]),{preferences:calendar?{export:{calendar}}:{}});await expect(names(page)).toHaveCount(2);await print(page)};
 await open(NOW);await expect(year).toHaveValue('g-2026');await expect(year.locator('option')).toHaveText(['2026','2027','1447 AH','1448 AH']);
 await open(born(2026,10,31),'g');await expect(year).toHaveValue('g-2026');await open(born(2026,11,1));await expect(year).toHaveValue('g-2027');await expect(paper(page).locator('h3')).toHaveText('Our family birthdays — 2027');
 // Whoever has printed a Hijri year before gets one again.
 await year.selectOption({index:3});await ready(page);await closeWindow(page);await print(page);await expect(year).toHaveValue(/^h-/);
 await open(born(1447,10,29,'h'),'h');await expect(year).toHaveValue('h-1447');await open(born(1447,11,1,'h'),'h');await expect(year).toHaveValue('h-1448');await expect(paper(page).locator('h3')).toHaveText('Our family birthdays — 1448 AH');
});

test('the print window begins with what the page shows, and remembers only what somebody chose',async({page})=>{
 await at(page);await keep(page,[amina,omar]);const year=page.locator('#print-year'),kinds=page.locator('#print-birthdays');
 await showBirthdays(page,'h');await print(page);await expect(year).toHaveValue('h-1448');await expect(kinds).toHaveValue('h');await closeWindow(page);
 await showBirthdays(page,'both');await print(page);await expect(year).toHaveValue('g-2026');await expect(kinds).toHaveValue('both');
 await page.locator('#print-layout').selectOption('monthly');await ready(page);await closeWindow(page);await showBirthdays(page,'h');await print(page);await expect(page.locator('#print-layout')).toHaveValue('monthly');await expect(kinds).toHaveValue('h');await closeWindow(page);
 await showBirthdays(page,'both');await print(page);await expect(kinds).toHaveValue('both');await kinds.selectOption('g');await ready(page);await closeWindow(page);await print(page);await expect(kinds).toHaveValue('g');expect((await device(page)).preferences.export).toEqual({layout:'monthly',birthdays:'g'});await closeWindow(page);
 // What the page shows comes before what was printed the last time.
 await showBirthdays(page,'h');await print(page);await expect(kinds).toHaveValue('h');
});

test('a year of birthdays is one A4 page, or a page for each month',async({page})=>{
 test.slow();await at(page);await watchDrawing(page);await keep(page,[amina,omar,layla]);await print(page);
 // Each page is one sharp picture, 300 dots to the inch. It is a JPEG, because the file takes
 // that as it is: with any other, a phone does not answer for many seconds.
 const about=({dict})=>['Width','Height','Filter'].map(key=>String(dict.get(PDFName.of(key))));
 const corners=({contents})=>page.evaluate(async bytes=>{
  const image=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/jpeg'})),{width:w,height:h}=image,canvas=Object.assign(document.createElement('canvas'),{width:w,height:h}),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  return [[0,0],[w-1,0],[0,h-1],[w-1,h-1]].map(([x,y])=>[...ctx.getImageData(x,y,1,1).data].join());
 },[...contents]);
 const pdf=async pages=>{const {name,bytes}=await download(page,'#save-pdf'),file=await PDFDocument.load(bytes);expect(name).toBe('aam-birthdays-2026.pdf');expect(file.getPageCount()).toBe(pages);for(const p of file.getPages()){expect(p.getWidth()).toBeCloseTo(841.89,1);expect(p.getHeight()).toBeCloseTo(595.28,1);expect(about(picture(p))).toEqual(['3508','2480','/DCTDecode'])}expect(await corners(picture(file.getPage(0)))).toEqual(Array(4).fill('255,255,255,255'));await ready(page)};
 const year=['6 birthdays','18 February · Omar · 1 Ramadan','28 February · Layla','22 March · Amina · 3 Shawwal','18 April · Amina','10 May · Layla · 23 Dhu al-Qa’dah','14 July · Omar'];await lines(page).toEqual(year);
 // English begins on the left: the window with the year, then the months. The edge of the paper is white.
 expect(await corner(page)).toEqual([255,255,255,255]);const sheet=await drawn(page),of=text=>sheet.find(d=>d.text===text);expect(of('2026').right).toBeLessThan(of('January').left);expect(of('January').right).toBeLessThan(of('February').left);
 await expect(page.locator('#next-page')).toBeHidden();await pdf(1);
 await page.locator('#print-ages').check();await lines(page).toEqual(year.map((line,i)=>line+['',' · Turning 47 (Hijri)',' · Turning 26',' · Turning 36 (Hijri)',' · Turning 35',' · Turning 27 (Hijri)',' · Turning 46'][i]));
 await page.locator('#print-layout').selectOption('monthly');const title=paper(page).locator('h3'),count=page.locator('#page-count');await expect(title).toHaveText('January 2026');await expect(count).toHaveText('Page 1 of 12');await expect(page.locator('#previous-page')).toBeDisabled();await lines(page).toEqual(['Rajab – Sha’ban 1447 AH','No birthdays this month']);
 for(const month of ['February','March','April']){await page.locator('#next-page').click();await expect(title).toHaveText(month+' 2026')}
 await lines(page).toContain('18 April · Amina · Turning 35');await page.locator('#previous-page').click();await expect(title).toHaveText('March 2026');await expect(count).toHaveText('Page 3 of 12');
 await page.evaluate(()=>{window.drawn=[]});await pdf(12);const texts=(await drawn(page)).map(d=>d.text);for(const {name} of [amina,omar,layla])expect(texts).toContain(name);for(const month of calendars.g.months)expect(texts).toContain(month);
 // Both choices are made once. The language follows the app every time.
 await page.locator('#modal [data-locale="ar"]').click();await expect(title).toHaveText('مارس ٢٠٢٦');await expect(page.locator('#modal-title')).toHaveText('Print a calendar');
 // From the middle of the year back to one page.
 await page.locator('#print-layout').selectOption('annual');await expect(title).toHaveText('أعياد ميلاد عائلتنا — ٢٠٢٦');await expect(page.locator('#next-page')).toBeHidden();await page.locator('#print-layout').selectOption('monthly');await expect(title).toHaveText('يناير ٢٠٢٦');await closeWindow(page);await page.reload();await expect(names(page)).toHaveCount(3);await print(page);
 await expect(page.locator('#print-layout')).toHaveValue('monthly');await expect(page.locator('#print-ages')).toBeChecked();await expect(title).toHaveText('January 2026');
});

test('people can be left off the paper, but not everybody',async({page})=>{
 await at(page);await keep(page,[amina,omar,layla]);await print(page);await choose(page,{only:['Amina']});await lines(page).toEqual(['2 birthdays','22 March · Amina · 3 Shawwal','18 April · Amina']);
 await choose(page,{only:[]});await expect(page.locator('#document-status')).toHaveText('Select at least one person.');await expect(page.locator('#save-pdf')).toBeDisabled();await expect(page.locator('#document-preview canvas')).toHaveCount(0);
 await choose(page,{all:true});await ready(page);await expect(page.locator('#document-status')).toBeEmpty();await expect(paper(page)).toContainText('Layla');
});

test('a QR code on paper opens the people who are on it, and nobody else',async({page,baseURL})=>{
 test.slow();await at(page);await keep(page,[amina,omar,layla]);await print(page);const tick=page.locator('#print-code'),note=page.locator('#code-note');
 // The code is read from the finished file, as it comes out of a printer.
 const holds=async(people,sheets,layout='annual')=>{
  const link=baseURL+encode(people),file=await PDFDocument.load((await download(page,'#save-pdf')).bytes),{pages}=createCalendarDocument(people,{layout,year:2026,link});expect(file.getPageCount()).toBe(pages.length);await ready(page);
  for(const at of sheets){const {x,y,width}=pages[at].ops.find(op=>op.type==='code'),read=()=>scanPart(page,picture(file.getPage(at)).contents,[x,y,width].map(points=>Math.round(points/72*300)));if(await tick.isChecked())expect(await read(),`page ${at+1}`).toBe(link);else expect(await read()).toBeNull()}
 };
 await expect(tick).not.toBeChecked();await expect(note).toBeEmpty();await expect(paper(page)).not.toContainText('Scan to open');await holds([amina,omar,layla],[0]);
 // Whoever hangs it on a wall should know who can read it. It is said right below the tick, also
 // on a small phone.
 await page.setViewportSize({width:360,height:640});const top=()=>tick.evaluate(el=>el.getBoundingClientRect().top);await tick.scrollIntoViewIfNeeded();const place=await top();
 await tick.check();await ready(page);await expect(paper(page)).toContainText('Scan to open our family');await expect(note).toHaveText('Whoever scans the QR code can see the names and birth dates of the people chosen here.');
 expect(Math.abs(await top()-place)).toBeLessThan(1);expect(await note.evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('#modal .dialog-actions').getBoundingClientRect().top)).toBe(true);await expect(page.locator('#print-note')).toHaveText('Open the file to print it, or take it to a print shop.');
 await holds([amina,omar,layla],[0]);await choose(page,{only:['Amina']});await ready(page);await holds([amina],[0]);
 // It is on every month, and it is remembered.
 await page.locator('#print-layout').selectOption('monthly');await ready(page);await holds([amina],[0,1,11],'monthly');await page.locator('#next-page').click();await ready(page);await expect(paper(page)).toContainText('Scan to open our family');
 await closeWindow(page);await print(page);await expect(tick).toBeChecked();await closeWindow(page);
 // Too many people for a code that a phone can read from paper: the calendar comes without it.
 const many=crowd(150).map((one,i)=>({...one,name:one.name+' '+(i*48271%2147483).toString(36)+(i*16807%2147483).toString(36)}));await store(page,encode(many),{preferences:{export:{code:true}}});await expect(names(page)).toHaveCount(150);await print(page);await expect(tick).toBeChecked();await expect(note).toHaveText('These are too many people for one QR code. Choose fewer.');await expect(paper(page)).not.toContainText('Scan to open');
 // Such a code would be on a last page of its own. So there are as many pages as without the tick.
 const count=page.locator('#page-count'),pages=await count.textContent();await tick.uncheck();await ready(page);await expect(count).toHaveText(pages);
});

test('a crowded year continues on more pages, and closing the window stops a long file',async({page})=>{
 test.slow();await at(page);await watchDrawing(page);const family=crowd(150);await keep(page,family,{language:'ar'});await print(page);
 const count=async()=>Number((await PDFDocument.load((await download(page,'#save-pdf')).bytes)).getPageCount());await page.evaluate(()=>{window.drawn=[]});
 const pages=await count();expect(pages).toBeGreaterThan(1);const all=(await drawn(page)).map(d=>d.text).join('\n');for(const {name} of family)expect(all).toContain(name);await ready(page);
 // Hold the third page until the window is closed, however fast the computer is.
 await page.locator('#print-layout').selectOption('monthly');await ready(page);
 await page.evaluate(()=>{const {toBlob}=HTMLCanvasElement.prototype,held=new Promise(resolve=>{window.release=resolve});window.made=0;HTMLCanvasElement.prototype.toBlob=function(...args){if(++window.made<3)toBlob.apply(this,args);else held.then(()=>toBlob.apply(this,args))}});
 let downloads=0;page.on('download',()=>downloads++);await page.locator('#save-pdf').click();await expect(page.locator('#document-status')).toHaveText(/^جارٍ إنشاء الصفحة ٣ من \S+…$/);await expect.poll(()=>page.evaluate(()=>window.made)).toBe(3);
 await closeWindow(page);await page.evaluate(()=>window.release());await print(page);expect(await page.evaluate(()=>window.made)).toBe(3);expect(downloads).toBe(0);
 expect(await count()).toBeGreaterThanOrEqual(12);
});

test('a preview shows that it is being made, and recovers when that went wrong',async({page})=>{
 await at(page);await keep(page,[amina,omar]);
 await page.evaluate(()=>{const {load}=FontFaceSet.prototype,held=new Promise(resolve=>{window.release=resolve});FontFaceSet.prototype.load=function(...args){return held.then(()=>load.apply(this,args))}});
 await tab(page,'birthdays');await page.locator('#print-open').click();const preview=page.locator('#document-preview');await expect(preview).toHaveAttribute('aria-busy','true');
 // The empty sheet has its size already, so nothing below it moves.
 const before=await preview.evaluate(el=>el.offsetHeight);expect(before).toBeGreaterThan(100);await page.evaluate(()=>window.release());await ready(page);expect(Math.abs(await preview.evaluate(el=>el.offsetHeight)-before)).toBeLessThanOrEqual(2);
 await expect(preview.locator('canvas')).toHaveAttribute('aria-label','Preview of page 1 of 1');
 await page.evaluate(()=>{const {getContext}=HTMLCanvasElement.prototype;window.repair=()=>{HTMLCanvasElement.prototype.getContext=getContext};HTMLCanvasElement.prototype.getContext=()=>{throw Error('No memory')}});
 await page.locator('#print-ages').check();await expect(page.locator('#document-status')).toHaveText('This page could not be made. Try again.');await expect(page.locator('#save-pdf')).toBeDisabled();await expect(preview.locator('canvas')).toHaveCount(0);
 await page.evaluate(()=>window.repair());await page.locator('#print-ages').uncheck();await ready(page);await expect(page.locator('#document-status')).toBeEmpty();
 // Letters that never arrive are replaced by those of the device after a few seconds.
 await page.evaluate(()=>{FontFaceSet.prototype.load=()=>new Promise(()=>{})});await page.locator('#modal [data-locale="ar"]').click();await ready(page);await expect(paper(page)).toHaveAttribute('dir','rtl');
});

test.describe(()=>{
 // Without the copy that is kept for offline, so that a file can really be missing.
 test.use({serviceWorkers:'block'});
 test('when a part of the app cannot be loaded it says so, and works at the next try',async({page})=>{
  let missing=true;for(const file of ['document-ui.js','pdf-lib.min.js'])await page.route('**/'+file,route=>missing?route.abort():route.continue());
  await at(page);await keep(page,[amina,omar]);await tab(page,'birthdays');await page.locator('#print-open').click();await expect(page.locator('#toast-text')).toHaveText('This could not be opened. Check your connection and try again.');await expect(page.locator('#modal')).toBeHidden();
  missing=false;await page.locator('#print-open').click();await ready(page);
  missing=true;await page.locator('#save-pdf').click();await expect(page.locator('#document-status')).toHaveText('This page could not be made. Try again.');
  missing=false;expect((await download(page,'#save-pdf')).name).toBe('aam-birthdays-2026.pdf');
 });
});

test('printing and greetings work offline, in Arabic and by the Hijri calendar',async({page,context})=>{
 await watchDrawing(page);await keep(page,[person(1,'آمنة',born(1991,4,18),'h'),person(2,'عمر',born(1400,9,1,'h'),'h')],{language:'ar',preferences:{export:{calendar:'h'}}});
 await tab(page,'more');await expect(page.locator('#app-facts')).toContainText(messages['Works without internet too.'],{timeout:30000});
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))});
 await context.setOffline(true);await page.reload();await expect(names(page)).toHaveCount(2);await print(page);
 await expect(page.locator('#print-year')).toHaveValue(/^h-/);await expect(paper(page)).toHaveAttribute('dir','rtl');await expect(paper(page).locator('h3')).toHaveText(/^أعياد ميلاد عائلتنا — [٠-٩]+\sهـ$/);await lines(page).toContain('١ رمضان، عمر');
 // Arabic begins on the right: the window with the year, and the first month of the year.
 const sheet=await drawn(page),of=text=>sheet.find(d=>d.text===text);expect(of('أعياد ميلاد').left).toBeGreaterThan(of('محرّم').right);expect(of('محرّم').left).toBeGreaterThan(of('صفر').right);
 // The app's own letters, not those of the device.
 expect(sheet.filter(d=>!/App Plex"?,/.test(d.font))).toEqual([]);
 expect(await page.evaluate(()=>[...document.fonts].filter(f=>f.family.replaceAll('"','')==='App Plex'&&f.status==='loaded').map(f=>f.weight).sort())).toEqual(expect.arrayContaining(['400','600 900']));
 const {name,bytes}=await download(page,'#save-pdf');expect(name).toMatch(/^aam-birthdays-14\d\d-hijri\.pdf$/);expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);await closeWindow(page);
 await tab(page,'family');await names(page).first().click();await page.locator('#person-greeting').click();await ready(page);expect((await download(page,'#save-image')).name).toMatch(/\.png$/);
});

/* The copy that is kept somewhere else */
// Safari clears what a site saved after a week without a visit, so there the words are others.
const fresh=names=>`New or changed, and saved on this device only: ${names}. Send yourself the new family link, in case the device is lost.`;
const inSafari=(page,safari)=>page.addInitScript(vendor=>Object.defineProperty(Navigator.prototype,'vendor',{configurable:true,get:()=>vendor}),safari?'Apple Computer, Inc.':'Google Inc.');
test('the reminder to send the link names who is new, and rests after a link, a copy or "Not now"',async({page})=>{
 await at(page);await inSafari(page,false);await watchClipboard(page);await canSend(page);const reminder=page.locator('#backup-reminder'),text=reminder.locator('span').first();
 // With one or two people somebody is still beginning.
 await keep(page,[amina,omar]);await expect(reminder).toBeHidden();await addPerson(page,'Huda');const alone='Your family is saved on this device only. Send yourself the family link, in case the device is lost.';await expect(text).toHaveText(alone);
 await page.locator('#send-link').click();await expect(page.locator('#modal-title')).toHaveText('Share family');await page.locator('#copy-share').click();await expect(page.locator('#toast-text')).toContainText('Link copied.');await closeWindow(page);await expect(reminder).toBeHidden();
 // Typing a birth date in the other calendar changes no birthday.
 for(const calendar of ['h','g']){await enterIn(page,omar,calendar);expect((await savedPeople(page))[1].calendar).toBe(calendar);await expect(reminder).toBeHidden()}
 // Names say more, as long as they are not most of the family.
 for(const [name,year] of [['Salem','1980'],['Noor','1981'],['Khaled','1982']])await addPerson(page,name,{year});await expect(text).toHaveText(fresh('Salem, Noor, Khaled'));await addPerson(page,'Mona',{year:'1983'});await expect(text).toHaveText(alone);
 // A file with everybody in it does the same as a link.
 await tab(page,'more');const {name,bytes}=await download(page,'#backup-button');expect(name).toBe('aam-family-2026-05-12.json');expect(readBackup(bytes.toString())).toEqual(await savedPeople(page));await expect(page.locator('#toast-text')).toHaveText('The copy is downloading. The file is still on this device, so send it to yourself too.');await tab(page,'family');await expect(reminder).toBeHidden();
 await addPerson(page,'Sami',{year:'1984'});await expect(text).toHaveText(fresh('Sami'));await page.locator('#dismiss-reminder').click();await expect(reminder).toBeHidden();
 await at(page,NOW+29);await page.reload();await expect(names(page)).toHaveCount(8);await addPerson(page,'Rania',{year:'1985'});await expect(reminder).toBeHidden();
 await at(page,NOW+30);await page.reload();await expect(text).toHaveText(fresh('Sami, Rania'));
 // So is one that was really sent.
 const send=async()=>{await page.locator('#share-button').click();await page.locator('#native-share').click()};
 await page.evaluate(()=>{window.refuse='AbortError'});await send();await expect.poll(()=>page.evaluate(()=>window.refused)).toBe(1);await closeWindow(page);await expect(reminder).toBeVisible();
 // But not the app alone. Then there is also no word about a family.
 const sent=()=>page.evaluate(()=>window.sent);await page.evaluate(()=>{window.refuse=''});
 await page.locator('#share-button').click();await page.locator('#share-selection summary').click();await page.locator('.selection-all').uncheck();await page.locator('#native-share').click();await expect.poll(sent).toEqual([{url:page.url().split('#')[0],files:[]}]);await closeWindow(page);await expect(reminder).toBeVisible();
 await send();await expect.poll(async()=>(await sent()).length).toBe(2);await closeWindow(page);await expect(reminder).toBeHidden();
 const [,family]=await sent();expect(family.text).toBe('Our family birthdays. Open this link to see everyone:');expect(decode(new URL(family.url).hash)).toEqual(await savedPeople(page));
});

test('whoever has just received a family is not told to send it, only who has been added since',async({page})=>{
 await at(page);await inSafari(page,false);const reminder=page.locator('#backup-reminder');
 await page.goto('./'+encode([amina,omar,layla]));await page.locator('#confirm-merge').click();await expect(names(page)).toHaveCount(3);await expect(reminder).toBeHidden();
 await addPerson(page,'Huda');await expect(reminder).toContainText(fresh('Huda'));
});

test('in Safari the reminder is there from the first person on, and rests only for a day',async({page})=>{
 await at(page);await inSafari(page,true);await watchClipboard(page);await keep(page,[amina]);const reminder=page.locator('#backup-reminder'),later=async(day,people)=>{await at(page,day);await page.reload();await expect(names(page)).toHaveCount(people)};
 await expect(reminder).toContainText('This browser may clear saved data after a week without a visit.');await page.locator('#dismiss-reminder').click();await expect(reminder).toBeHidden();
 await addPerson(page,'Huda');await expect(reminder).toBeHidden();await later(NOW+1,2);await expect(reminder).toBeVisible();
 // Whoever has said "Not now" about these people is not asked again until somebody is new.
 await page.locator('#dismiss-reminder').click();await later(NOW+20,2);await expect(reminder).toBeHidden();await addPerson(page,'Salem',{year:'1980'});await expect(reminder).toBeVisible();
 // After a link it names whoever is new, as everywhere else.
 await page.locator('#send-link').click();await page.locator('#copy-share').click();await closeWindow(page);await expect(reminder).toBeHidden();await addPerson(page,'Noor',{year:'1981'});await expect(reminder).toContainText(fresh('Noor'));
});

test('a browser that keeps no settings still answers every press',async({page})=>{
 await at(page);await page.addInitScript(()=>{for(const name of ['getItem','setItem']){const real=Storage.prototype[name];Storage.prototype[name]=function(key,...rest){if(key.startsWith('kin.device.'))throw new DOMException('Blocked','SecurityError');return real.call(this,key,...rest)}}});
 await keep(page,[amina,omar,layla]);await page.locator('#dismiss-reminder').click();await expect(page.locator('#backup-reminder')).toBeHidden();
 await makeReminders(page);await print(page);await page.locator('#print-ages').check();await expect(paper(page)).toContainText('Turning 35');await closeWindow(page);await tab(page,'family');await expect(page.locator('#backup-reminder')).toBeHidden();
});

test('where a browser refuses to copy, the words are there to be copied by hand',async({page})=>{
 await watchClipboard(page);await keep(page,[amina]);await page.evaluate(()=>{navigator.clipboard.writeText=()=>Promise.reject(new DOMException('No','NotAllowedError'))});
 await greet(page,amina);await page.locator('#copy-greeting').click();const field=page.locator('#manual-copy');await expect(field).toHaveValue('Happy birthday, Amina!');
 await expect(field).toBeFocused();expect(await field.evaluate(el=>[el.selectionStart,el.selectionEnd===el.value.length])).toEqual([0,true]);await closeWindow(page);
 await page.locator('#share-button').click();await page.locator('#copy-share').click();await expect(field).toHaveValue(new RegExp(encode([amina])+'$'));
});

/* What the app says */
test('the example speaks the reader’s language, is never saved and has one way out',async({page})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(names(page)).toHaveText(['Ibrahim','Salma','Omar','Amina','Yusuf','Layla']);await expect(page.locator('#backup-reminder')).toBeHidden();
 await page.locator('#language-button').click();await expect(names(page)).toHaveText(['إبراهيم','سلمى','عمر','آمنة','يوسف','ليلى']);await names(page).first().click();await expect(page.locator('#modal-title')).toHaveText('إبراهيم');await expect(page.locator('#person-edit')).toHaveCount(0);await closeWindow(page);
 const notice=page.locator('#notice');await expect(notice).toContainText(messages['These people are not saved.']);await expect(notice.locator('button')).toHaveCount(1);
 // Everybody has both birthdays here too. Nothing of this goes into a calendar app.
 await tab(page,'birthdays');await expect(page.locator('.birthday-row').filter({hasText:'إبراهيم'})).toHaveText([/١٢ رمضان/,/٢ أبريل/]);await expect(page.locator('#ics-open')).toBeHidden();await expect(page.locator('#print-open')).toBeVisible();
 expect(await saved(page)).toBeNull();expect(new URL(page.url()).hash).toBe('');expect((await device(page))?.preferences.reminded).toBeUndefined();
 await notice.locator('button').click();await expect(page.locator('#person-form')).toBeVisible();await closeWindow(page);await expect(page.locator('#first-person')).toBeVisible();await expect(names(page)).toHaveCount(0);
});

test('whoever comes from the old version is told once what is different for them',async({page,baseURL})=>{
 const notice=page.locator('#notice'),group=(...members)=>[{id:'g1',name:'Cousins',members}],gone='The app no longer has groups.';
 for(const [preferences,groups,says,silent] of [
  [{},group(amina.id),[gone],[]],[{},group(),[],[gone]],[{birthdayCalendar:'both'},[],[],[gone]],[{birthdayCalendar:'h'},group(omar.id),[gone],[]]
 ]){
  await keep(page,[amina,omar,layla],{preferences:{renamed:false,...preferences},groups});await expect(notice).toContainText('Now it is called Aam, and it looks new. Your family has not changed: 3 people.');
  for(const text of says)await expect(notice).toContainText(text);for(const text of silent)await expect(notice).not.toContainText(text);
  await page.reload();await expect(names(page)).toHaveCount(3);await expect(notice).toBeHidden();expect((await device(page)).groups).toEqual(groups);
 }
 // A link that was opened comes first. The note then waits for the next visit.
 await keep(page,[amina,omar],{preferences:{renamed:true}});await page.evaluate(()=>localStorage.removeItem('kin.device.v1:'+location.pathname));await page.goto('./icon.svg');await page.goto(baseURL+encode([amina,layla]));
 await expect(page.locator('#confirm-merge')).toBeVisible();await expect(notice).toBeHidden();await closeWindow(page);await expect.poll(()=>new URL(page.url()).hash).toBe(encode([amina,omar]));await page.reload();await expect(notice).toContainText('Your family has not changed: 2 people.');
 await tab(page,'more');await page.locator('[data-language="ar"]').click();await expect(notice).toContainText('عائلتك كما هي: فردان.');
});

test('every question in the help has an answer, in both languages',async({page})=>{
 await page.goto('./');
 for(const language of ['en','ar']){
  await setLanguage(page,language);await tab(page,'more');await page.locator('#about-button').click();
  const parts=await page.locator('#modal .prose > *').evaluateAll(all=>all.map(el=>[el.tagName,el.textContent]));expect(parts).toHaveLength(helpSections.length);
  parts.forEach(([tag,text],i)=>{expect(text.length).toBeGreaterThan(5);if(tag==='H3'){expect(text).toMatch(/[?؟]$/);expect(parts[i+1]?.[0],text).toBe('P')}if(language==='ar')expect(text).not.toMatch(/[A-Za-z]{4}/)});await closeWindow(page);
 }
});

test('the steps to install the app and to add reminders fit the device',async({browser,baseURL})=>{
 for(const [agent,vendor,touch,install,reminder,separate] of [
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Version/18.5 Mobile/15E148 Safari/604.1','Apple Computer, Inc.',5,'Add to Home Screen','choose Add All',true],
  // An iPad calls itself a Mac. Only its screen tells them apart.
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15','Apple Computer, Inc.',5,'Add to Home Screen','choose Add All',true],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15','Apple Computer, Inc.',0,'Add to Dock','For Google Calendar, go to',true],
  ['Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36','Google Inc.',5,'Open your browser menu','If that does not work, import it at calendar.google.com',false],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36','Google Inc.',0,'install icon in the address bar','For Google Calendar, go to',false]
 ]){
  const context=await browser.newContext({locale:'en-US',userAgent:agent});
  try{
   await context.addInitScript(([vendor,touch])=>{for(const [key,value] of Object.entries({vendor,maxTouchPoints:touch}))Object.defineProperty(Navigator.prototype,key,{configurable:true,get:()=>value})},[vendor,touch]);
   const page=await context.newPage(),body=page.locator('#modal-body');await page.goto(baseURL+encode([amina]));await page.locator('#confirm-merge').click();await expect(names(page)).toHaveCount(1);
   await tab(page,'more');await page.locator('#install-button').click();await expect(body).toContainText(install);await expect(body).toContainText(separate?'separate from Safari':'shows the family that is saved in this browser');await expect(page.locator('#copy-install-link')).toHaveCount(separate?1:0);await closeWindow(page);
   await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(body.locator('.steps')).toContainText(reminder);
  }finally{await context.close()}
 }
});

test('a browser that offers to install the app itself is asked, and no window opens',async({page})=>{
 await page.goto('./');await tab(page,'more');await page.evaluate(()=>{const event=new Event('beforeinstallprompt',{cancelable:true});window.asked=0;event.prompt=async()=>{window.asked++};window.dispatchEvent(event)});
 await page.locator('#install-button').click();await expect.poll(()=>page.evaluate(()=>window.asked)).toBe(1);await expect(page.locator('#modal')).toBeHidden();
 await page.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));await page.locator('#install-button').click();await expect(page.locator('#modal-title')).toHaveText('Install app');
});

test('a QR code on paper is read in Arabic and for large families too, and nothing comes close to it',async({page,baseURL})=>{
 test.slow();await at(page);
 // A month, the year on one sheet, the same with a finer code, and a code on a page of its own.
 for(const [count,language,layout] of [[8,'ar','monthly'],[20,'ar','annual'],[30,'en','annual'],[60,'ar','annual']]){
  const people=crowd(count).map((one,i)=>count<60?one:{...one,name:one.name+' '+(i*48271%2147483).toString(36)}),link=baseURL+encode(people),what=`${count} people, ${language}, ${layout}`;
  await keep(page,people,{language,preferences:{export:{code:true,layout}}});await print(page);const file=await PDFDocument.load((await download(page,'#save-pdf')).bytes);
  const codes=await page.evaluate(async([people,options])=>{const {createCalendarDocument,createMeasure}=await import('./documents.js');return createCalendarDocument(people,options,createMeasure()).pages.map(page=>page.ops.filter(op=>op.type==='code').map(({x,y,width,code})=>({x,y,width,squares:code.rows.length+8}))[0])},[people,{layout,year:2026,locale:language,showAges:false,link}]);
  expect(file.getPageCount(),what).toBe(codes.length);const sheet=codes.findLastIndex(Boolean),{x,y,width,squares}=codes[sheet],part=[x,y,width].map(points=>Math.round(points/72*300)),jpeg=picture(file.getPage(sheet)).contents;
  expect(await scanPart(page,jpeg,part),what).toBe(link);
  // The four squares around it are white on every side. The corners are nearly black, because a
  // printer without colours makes everything lighter of small dots.
  const [white,corners]=await page.evaluate(async([jpeg,[x,y,width],step])=>{
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(jpeg),c=>c.charCodeAt())],{type:'image/jpeg'})),canvas=Object.assign(document.createElement('canvas'),{width,height:width}),ctx=canvas.getContext('2d');ctx.drawImage(image,-x,-y);
   const {data}=ctx.getImageData(0,0,width,width),light=(x,y)=>{const at=(Math.floor(y)*width+Math.floor(x))*4;return .3*data[at]+.59*data[at+1]+.11*data[at+2]},sides=[255,255,255,255];
   for(let along=width*.1;along<width*.9;along++)for(let deep=.4*step;deep<3.5*step;deep++)[[along,deep],[width-deep,along],[along,width-deep],[deep,along]].forEach(([x,y],i)=>{sides[i]=Math.min(sides[i],light(x,y))});
   return [sides,[[7.5,7.5],[width/step-7.5,7.5],[7.5,width/step-7.5]].map(([x,y])=>light(x*step,y*step))];
  },[Buffer.from(jpeg).toString('base64'),part,part[2]/squares]);
  for(const side of white)expect(side,what).toBeGreaterThan(225);for(const corner of corners)expect(corner,what).toBeLessThan(50);await closeWindow(page);
 }
});

test('the emblem of a code keeps to its place, with the sun in the middle and a dark ring around it',async({page})=>{
 await page.goto('./');
 const wrong=await page.evaluate(async()=>{
  const {drawCode}=await import('./code.js'),step=20,wrong=[];
  for(let hole=5;hole<=31;hole+=2){
   const n=hole+20,size=n*step,canvas=Object.assign(document.createElement('canvas'),{width:size,height:size}),ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);drawCode(ctx,{rows:Array(n).fill('0'.repeat(n)),hole},size);
   const {data}=ctx.getImageData(0,0,size,size),light=(x,y)=>{const at=(Math.floor(size/2+y*step)*size+Math.floor(size/2+x*step))*4;return .3*data[at]+.59*data[at+1]+.11*data[at+2]};
   // The sun is three squares wide, and wider in a large emblem.
   const ring=Math.max(1.5,.165*(hole-1.4))+.3;
   for(let turn=0;turn<2*Math.PI;turn+=Math.PI/12){const x=Math.cos(turn),y=Math.sin(turn);if(light(1.3*x,1.3*y)<150)wrong.push(`${hole}: no sun`);if(light(ring*x,ring*y)>100)wrong.push(`${hole}: no ring`)}
   for(let along=-hole/2-1;along<=hole/2+1;along+=.25)for(const [x,y] of [[along,hole/2+.3],[along,-hole/2-.3],[hole/2+.3,along],[-hole/2-.3,along]])if(light(x,y)<250)wrong.push(`${hole}: too wide`);
  }
  return [...new Set(wrong)];
 });
 expect(wrong).toEqual([]);
});

test('the code to scan is the family link of whoever is chosen, and a long link becomes a file',async({page,baseURL})=>{
 const code=page.locator('#qr'),matches=people=>expect.poll(()=>scan(code)).toBe(baseURL+encode(people));
 await keep(page,[amina,omar,layla]);await page.locator('#share-button').click();await expect(page.locator('#share-qr')).toBeVisible();await expect(page.locator('#share-long')).toBeHidden();await matches([amina,omar,layla]);
 // It is drawn for this app: the colours of the sun and the moon in two of its corners, the emblem in the middle, and white all around.
 // The dots in the corners are soft squares. In round ones, the fourth and the fifth place here would be white.
 const colours=await code.evaluate(async canvas=>{const {codeFor}=await import('./code.js'),n=codeFor(location.href,600).rows.length,at=(x,y)=>'#'+[...canvas.getContext('2d').getImageData(...[x,y].map(square=>Math.floor((square+4)*canvas.width/(n+8))),1,1).data].slice(0,3).map(part=>part.toString(16).padStart(2,'0')).join('');return [at(3.5,3.5),at(n-3.5,3.5),at(3.5,n-3.5),at(2.3,2.3),at(n-2.3,2.3),at(n/2,n/2),at(-1,-1),at(n+1,n/2),at(n-.5,n+3)]});
 expect(colours).toEqual(['#8a5a12','#2c6955','#2a1f3e','#8a5a12','#2c6955','#f2c27a','#ffffff','#ffffff','#ffffff']);
 // Every other square stands as the code has it, and nothing is in the white around it. The
 // program that reads it forgives some faults, but they would use up what a phone needs.
 expect(await code.evaluate(async(canvas,link)=>{
  const {codeFor}=await import('./code.js'),{rows,hole}=codeFor(link,600),n=rows.length,step=canvas.width/(n+8),{data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),wrong=[];
  for(let y=-4;y<n+4;y++)for(let x=-4;x<n+4;x++){
   const inside=x>=0&&y>=0&&x<n&&y<n,corner=inside&&((x<7||x>n-8)&&y<7||x<7&&y>n-8);if(corner||Math.max(Math.abs(x+.5-n/2),Math.abs(y+.5-n/2))<hole/2)continue;
   const dark=data[(Math.floor((y+4.5)*step)*canvas.width+Math.floor((x+4.5)*step))*4]<128;if(dark!==(inside&&rows[y][x]==='1'))wrong.push(x+' '+y);
  }
  return wrong;
 },baseURL+encode([amina,omar,layla]))).toEqual([]);
 await choose(page,{only:['Omar']});await matches([omar]);await closeWindow(page);
 const many=crowd(120).map((p,i)=>({...p,name:p.name+' '+String(Math.sin(i+1)).slice(3,15)}));expect((baseURL+encode(many)).length).toBeGreaterThan(2000);await keep(page,many);const reminder=page.locator('#backup-reminder');await expect(reminder).toBeVisible();await page.locator('#share-button').click();await expect(page.locator('#share-long')).toBeVisible();await expect(page.locator('#share-qr')).toBeHidden();
 const {name,bytes}=await download(page,'#share-file');expect(name).toMatch(/^aam-family-.*\.json$/);expect(readBackup(bytes.toString())).toEqual(many);
 await choose(page,{only:['Relative 07']});await expect(page.locator('#share-long')).toBeHidden();await expect(page.locator('#share-qr')).toBeVisible();await matches([many[6]]);
 // That file held everybody, so it is a copy as well.
 await closeWindow(page);await expect(reminder).toBeHidden();
});

test('Undo stays for twenty seconds, and as long as somebody is on it',async({page})=>{
 await page.clock.install();await keep(page,[amina,omar,layla]);const toast=page.locator('#toast');
 const remove=async who=>{await edit(page,who);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#toast-action')).toHaveText('Undo');await expect(toast).toBeVisible()};
 // The keyboard is not on it, and neither is the pointer.
 const leave=async()=>{await page.mouse.move(5,300);await page.locator('#people-tab').evaluate(el=>el.focus())};
 await remove(omar);await leave();await page.clock.fastForward(15000);await expect(toast).toBeVisible();await page.clock.fastForward(6000);await expect(toast).toBeHidden();
 await remove(layla);await page.locator('#toast-text').hover();for(let i=0;i<3;i++)await page.clock.fastForward(21000);await expect(toast).toBeVisible();
 await leave();await page.keyboard.press('Tab');await page.locator('#toast-action').focus();for(let i=0;i<3;i++)await page.clock.fastForward(21000);await expect(toast).toBeVisible();
 await page.keyboard.press('Enter');await expect(names(page)).toHaveText(['Amina','Layla']);
 // A message without anything to press is gone sooner.
 await expect(toast).toHaveText(/Removal undone\./);await leave();await page.clock.fastForward(5000);await expect(toast).toBeHidden();
});
