import {test,expect,person,born,encode,crowd,keep,saved,savedPeople,device,rowOf,names,tab,edit,addPerson,fillPerson,choose,still,largeText,onTheDay} from './helpers.mjs';

// What people really do: press everything twice, lose patience, leave the app open overnight,
// use it in two tabs, change their mind, and print from the browser's own menu.
const omar=person(1,'Omar',born(1960,7,2)),amina=person(2,'Amina',born(1991,4,18)),huda=person(3,'Huda',born(1377,9,12,'h'),'h'),yusuf=person(4,'Yusuf',born(1999,6,10));
const title=page=>page.locator('#modal-title'),form=page=>page.locator('#person-form');
const twice=async(page,selector)=>{const target=page.locator(selector).first();await target.click({trial:true});const {x,y,width,height}=await target.boundingBox();await page.mouse.dblclick(x+width/2,y+height/2)};
// The next press comes from somebody who has seen what happened.
const look=page=>page.waitForTimeout(600);

test.describe('pressing twice does the same as pressing once',()=>{
 test('windows stay open, and nothing is saved or removed',async({page})=>{
  const files=[];page.on('download',file=>files.push(file.suggestedFilename()));await keep(page,[omar,amina,huda]);const before=await saved(page);
  const opens=async(selector,heading)=>{await twice(page,selector);await expect(title(page)).toHaveText(heading);await look(page);await expect(page.locator('#modal')).toBeVisible();await expect(title(page)).toHaveText(heading)};
  const close=async()=>{await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden()};
  await opens('#add-button','Add person');await expect(page.locator('#person-name')).toBeFocused();await expect(page.locator('#form-error')).toBeEmpty();await close();
  await opens('#share-button','Share family');await close();await opens('#today','Another date');await close();
  await opens('.person-row[data-person="'+amina.id+'"]','Amina');await opens('#person-edit','Edit person');await opens('#remove-person','Remove person');await close();
  await opens('#next-birthday button','Huda');await opens('#person-greeting','Birthday greeting');await close();
  await tab(page,'birthdays');await opens('#ics-open','Birthday reminders');await close();await opens('#print-open','Print a calendar');await close();
  await tab(page,'more');await opens('#import-button','Open a family link or copy');await close();await opens('#about-button','Help');
  expect(files).toEqual([]);expect(await saved(page)).toBe(before);
 });
 test('whoever holds Enter a little too long has pressed it once',async({page})=>{
  await keep(page,[omar,amina,huda]);const hold=async selector=>{await page.locator(selector).focus();for(let n=0;n<12;n++){await page.keyboard.down('Enter');await page.waitForTimeout(40)}await page.keyboard.up('Enter')};
  await hold('#add-button');await expect(title(page)).toHaveText('Add person');await expect(page.locator('#form-error')).toBeEmpty();await page.keyboard.press('Escape');
  // Undo is the next button, and has the keyboard at once.
  await edit(page,omar);await page.locator('#remove-person').click();await hold('#confirm-remove');await expect(page.locator('#toast-action')).toBeFocused();await look(page);await expect(names(page)).toHaveText(['Huda','Amina']);
  await hold('#toast-action');await expect(names(page)).toHaveCount(3);
  // A field for text goes on like everywhere else.
  await tab(page,'more');await page.locator('#import-button').click();await hold('#import-url');expect((await page.locator('#import-url').inputValue()).split('\n').length).toBeGreaterThan(5);
 });
 test('what comes up under the finger is not pressed as well',async({page})=>{
  await keep(page,[omar,amina,huda]);
  // Closing a window, and saving in one, must not open whoever is in the list behind it.
  await rowOf(page,omar).click();await look(page);await twice(page,'#close-modal');await look(page);await expect(page.locator('#modal')).toBeHidden();
  await page.locator('#add-button').click();await fillPerson(page,'Salma');await twice(page,'#save-person');await expect(names(page)).toHaveCount(4);await look(page);await expect(page.locator('#modal')).toBeHidden();
  // A list that folds out stays open.
  await rowOf(page,omar).click();await look(page);await twice(page,'#compare summary');await look(page);await expect(page.locator('#comparison')).toBeVisible();await expect(title(page)).toHaveText('Omar');
  await page.keyboard.press('Escape');await tab(page,'more');
  // The page changes sides, and with it the two languages.
  await twice(page,'[data-language="ar"]');await look(page);await expect(page.locator('html')).toHaveAttribute('lang','ar');await twice(page,'[data-language="en"]');await look(page);await expect(page.locator('html')).toHaveAttribute('lang','en');
 });
 test('an unsteady hand that presses twice, a little beside the first time, is no different',async({page})=>{
  await keep(page,[omar,amina]);const {x,y,width,height}=await page.locator('#add-button').boundingBox();
  await page.evaluate(([x,y])=>{const press=(x,y)=>document.elementFromPoint(x,y).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:x,clientY:y}));press(x,y);press(x+12,y+6)},[x+width/2,y+height/2]);
  await look(page);await expect(form(page)).toBeVisible();
 });
 test('on a slow phone an impatient second press does not close what has just come up',async({page})=>{
  await keep(page,[omar,amina]);const {x,y,width,height}=await page.locator('#add-button').boundingBox();
  // The window needs 700 milliseconds, and the second press comes shortly after it.
  await page.evaluate(([x,y])=>new Promise(done=>{
   const show=HTMLDialogElement.prototype.showModal;HTMLDialogElement.prototype.showModal=function(){const end=performance.now()+700;while(performance.now()<end);return show.call(this)};
   const press=()=>document.elementFromPoint(x,y).dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX:x,clientY:y}));
   press();requestAnimationFrame(()=>setTimeout(()=>{press();done()},150));
  }),[x+width/2,y+height/2]);
  await look(page);await expect(form(page)).toBeVisible();
 });
 test('two quick presses on a button that stays both count',async({page})=>{
  await keep(page,[omar,amina]);await tab(page,'birthdays');await page.locator('#print-open').click();await page.locator('#print-layout').selectOption('monthly');await expect(page.locator('#page-count')).toHaveText('Page 1 of 12');
  await twice(page,'#next-page');await expect(page.locator('#page-count')).toHaveText('Page 3 of 12');
 });
});

test.describe('a slow or broken connection',()=>{
 test.use({serviceWorkers:'block'});
 test('a window that loads slowly never replaces what somebody has opened meanwhile',async({page})=>{
  // Safari on a real iPhone or Mac gives no focus to a button that is pressed.
  await page.addInitScript(()=>document.addEventListener('mousedown',event=>{if(event.target.closest?.('button'))event.preventDefault()},true));
  await keep(page,[omar,amina]);let go;const gate=new Promise(done=>{go=done});await page.route('**/document-ui.js',async route=>{await gate;await route.continue()});
  await tab(page,'birthdays');const print=page.locator('#print-open');await print.click();await expect(print).toHaveText('Loading…');await expect(print).toBeDisabled();
  await tab(page,'family');await page.locator('#add-button').click();await page.locator('#person-name').fill('Half a name');
  const loaded=page.waitForResponse('**/document-ui.js');go();await loaded;await expect(print).toBeEnabled();await look(page);
  await expect(form(page)).toBeVisible();await expect(page.locator('#person-name')).toHaveValue('Half a name');page.once('dialog',question=>question.accept());await page.keyboard.press('Escape');
  await tab(page,'birthdays');await expect(print).toHaveText('Print');await print.click();await expect(title(page)).toHaveText('Print a calendar');
 });
 for(const file of ['documents.js','document-ui.js'])test('after '+file+' did not arrive, the next press opens the window',async({page})=>{
  await keep(page,[omar,amina]);let missing=true;await page.route('**/'+file,route=>missing?route.abort():route.continue());
  await rowOf(page,amina).click();const greeting=page.locator('#person-greeting');await greeting.click();await expect(page.locator('#toast')).toContainText('This could not be opened. Check your connection and try again.');await expect(greeting).toBeEnabled();
  missing=false;await look(page);await greeting.click();await expect(title(page)).toHaveText('Birthday greeting');await expect(page.locator('#document-preview canvas')).toBeVisible();
  // It could be opened after all, so nothing says any more that it could not.
  await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#toast')).toBeHidden();
 });
});

test('a window that stays open overnight shows the new day',async({page})=>{
 await page.clock.install({time:new Date('2027-04-17T23:57:00+03:00')});await keep(page,[omar,amina]);
 await rowOf(page,amina).click();const age=page.locator('.fact.age-g .fact-age'),next=page.locator('.age-g .fact-next');await expect(age).toHaveText('35 years');await expect(next).toContainText('Tomorrow');
 await page.clock.runFor('05:00');await expect(age).toHaveText('36 years');await expect(next).toContainText('Today!');await expect(page.locator('.fact-next.is-today')).toHaveCount(1);await expect(title(page)).toHaveText('Amina');
 await page.keyboard.press('Escape');await expect(page.locator('.next-today')).toContainText('Amina');
 // A date that somebody looks at keeps its place, and is one day nearer.
 await page.locator('#today').click();await page.locator('#other-day').fill('25');await expect(page.locator('#other-date')).toContainText('in 7 days');await page.clock.runFor('24:00:00');await expect(page.locator('#other-date')).toContainText('in 6 days');await expect(page.locator('#other-day')).toHaveValue('25');
});

test('a choice made in one tab is not undone by another one',async({page})=>{
 await keep(page,[omar,amina]);const other=await page.context().newPage();await other.goto('./');
 await tab(other,'birthdays');await other.locator('#ics-open').click();await other.locator('#calendar-reminder').selectOption('week');const file=other.waitForEvent('download');await other.locator('#download-calendar').click();await file;await other.keyboard.press('Escape');
 await addPerson(page,'Salma');expect((await device(page)).preferences.calendarReminder).toBe('week');await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(page.locator('#calendar-reminder')).toHaveValue('week');await expect(page.locator('.selection-person:checked+*')).toHaveText(['Salma']);
 await other.reload();await other.locator('#ics-open').click();await expect(other.locator('#calendar-reminder')).toHaveValue('week');await expect(other.locator('.birthday-month:not(.recent) .birthday-row')).toHaveCount(6);await other.close();
});

test('whoever presses Gregorian gets Gregorian, whatever another tab has chosen',async({page})=>{
 await keep(page,[omar,amina],{preferences:{birthdayCalendar:'g'}});const other=await page.context().newPage(),answer=(at,which)=>at.locator('[data-birthdays="'+which+'"]'),choose=async(at,which)=>{await tab(at,'birthdays');await answer(at,which).click();await expect(answer(at,which)).toHaveAttribute('aria-pressed','true')};
 await other.goto('./');await choose(other,'h');await choose(page,'g');await expect(page.locator('.birthday-row')).toHaveCount(2);expect((await device(page)).preferences.birthdayCalendar).toBe('g');
 // This tab goes on showing what was chosen here, and its windows begin with that.
 await choose(other,'h');await page.locator('#ics-open').click();await expect(page.locator('#calendar-birthdays')).toHaveValue('g');await page.keyboard.press('Escape');await expect(answer(page,'g')).toHaveAttribute('aria-pressed','true');
 await page.locator('#print-open').click();await expect(page.locator('#print-birthdays')).toHaveValue('g');await page.keyboard.press('Escape');await other.close();
});

test('a birth date that is corrected, and corrected back, does not make the reminders wrong',async({page})=>{
 await keep(page,[omar,amina,huda]);await tab(page,'birthdays');const due=page.locator('#reminder-due');
 const both=async days=>{for(const [i,who] of [omar,amina].entries()){await tab(page,'family');await edit(page,who);await page.locator('#birth-day').fill(days[i]);await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden()}await tab(page,'birthdays');await expect(page.locator('.birthday-row').first()).toBeVisible()};
 const add=async()=>{const file=page.waitForEvent('download');await page.locator('#download-calendar').click();await file;await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden()};
 await page.locator('#ics-open').click();await add();await expect(due).toBeHidden();
 await both(['3','19']);await expect(due).toContainText('Omar, Amina');await page.locator('#leave-late').click();await expect(due).toBeHidden();
 // The calendar app still has the birthdays of before.
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toHaveText('These birthdays have changed: Omar, Amina. Delete the old ones in your calendar app first.');await page.keyboard.press('Escape');
 await both(['2','18']);await expect(due).toBeHidden();await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toContainText('Nobody is new since the last file.');await page.keyboard.press('Escape');
 // Somebody who was not wanted is not asked about again, only whoever comes later.
 await tab(page,'family');await addPerson(page,'Salma');await tab(page,'birthdays');await expect(due).toContainText('Salma');await page.locator('#leave-late').click();await page.reload();await expect(due).toBeHidden();
 await tab(page,'family');await addPerson(page,'Idris',{year:'1985'});await tab(page,'birthdays');await expect(due).toContainText('Idris');await expect(due).not.toContainText('Salma');
 await page.locator('#remind-late').click();await expect(page.locator('.selection-person:checked+*')).toHaveText(['Idris']);await add();await expect(due).toBeHidden();
});

test('nobody who is missing on paper seems to be forgotten',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-10-15T12:00:00+03:00'));await keep(page,[huda,yusuf,amina]);await tab(page,'birthdays');await page.locator('#print-open').click();
 const usual='Open the file to print it, or take it to a print shop.',note=page.locator('#print-note'),paper=page.locator('#document-text'),year=page.locator('#print-year');await expect(paper).toContainText('Yusuf');await expect(note).toHaveText(usual);
 // This Hijri year ends on 5 June 2027, before the birthday on 10 June. His Hijri birthday is in it.
 await year.selectOption('h-1448');await expect(page.locator('#document-text h3')).toContainText('1448');await expect(paper).toContainText('Yusuf');await expect(note).toHaveText(usual);
 await page.locator('#print-birthdays').selectOption('g');await expect(paper).toContainText('Amina');await expect(paper).not.toContainText('Yusuf');await expect(note).toHaveText('No birthday in this year: Yusuf.');
 await choose(page,{only:['Huda']});await expect(note).toHaveText(usual);await choose(page,{only:['Yusuf']});await expect(note).toHaveText('No birthday in this year: Yusuf.');await choose(page,{only:[]});await expect(note).toHaveText(usual);await expect(page.locator('#document-status')).toHaveText('Select at least one person.');
});

test('whoever is corrected during a search stays on the screen',async({page})=>{
 await keep(page,[amina,...crowd(13)]);await page.locator('#family-search').fill('Amina');await expect(names(page)).toHaveCount(1);
 await edit(page,amina);await page.locator('#person-name').fill('Amena');await page.locator('#save-person').click();
 await expect(rowOf(page,amina)).toContainText('Amena');await expect(names(page)).toHaveCount(14);await expect(page.locator('#family-search')).toHaveValue('');expect((await savedPeople(page)).some(p=>p.name==='Amena')).toBe(true);
 await page.locator('#family-search').fill('Amen');await edit(page,amina);await page.locator('#person-name').fill('Amena Ali');await page.locator('#save-person').click();await expect(names(page)).toHaveText(['Amena Ali']);
});

test('a page that is loaded again stays where it was, and a new one begins with the family',async({page})=>{
 await keep(page,[omar,amina]);
 for(const [name,panel] of [['birthdays','#birthday-panel'],['more','#tools-panel']]){await tab(page,name);await page.reload();await expect(page.locator(panel)).toBeVisible();await expect(page.locator('#people-panel')).toBeHidden()}
 const other=await page.context().newPage();await other.goto('./');await expect(names(other)).toHaveCount(2);await expect(other.locator('#people-panel')).toBeVisible();await other.close();
 // Without people there are no birthdays to come back to.
 await tab(page,'birthdays');await page.evaluate(()=>localStorage.clear());await page.goto('./icon.svg');await page.goto('./');await expect(page.locator('#first-person')).toBeVisible();
});

test('whoever closes a window comes back to that row, and not to the band above it',async({page})=>{
 // The next birthday is the one of somebody far down in the list.
 await onTheDay(page);await page.setViewportSize({width:390,height:640});const family=crowd(40),next=family[27],row=rowOf(page,next),soon=page.locator('.next-soon');await keep(page,family,{preferences:{}});await expect(soon.locator('.next-names')).toHaveText(next.name);
 const y=()=>page.evaluate(()=>Math.round(scrollY)),closed=()=>expect(page.locator('#modal')).toBeHidden();await row.evaluate(el=>el.scrollIntoView({block:'center'}));const before=await y();expect(before).toBeGreaterThan(600);
 const same=async()=>{await closed();await expect(row).toBeFocused();expect(Math.abs(await y()-before)).toBeLessThanOrEqual(1)};
 await row.click();await page.keyboard.press('Escape');await same();
 // Meanwhile another tab has saved. That is drawn once the window is closed, and then every row is a new one.
 await row.click();const other=await page.context().newPage();await other.goto('./');await edit(other,family[3]);await other.locator('#person-name').fill('Layla');await other.locator('#save-person').click();await expect(other.locator('#modal')).toBeHidden();await other.close();
 await page.keyboard.press('Escape');await expect(rowOf(page,family[3])).toContainText('Layla');await same();
 await edit(page,next);await page.locator('#person-name').fill('Huda');await page.locator('#save-person').click();await expect(row).toContainText('Huda');await same();
 // Whoever has pressed in the band comes back to the band.
 await page.evaluate(()=>scrollTo(0,0));await soon.click();await page.keyboard.press('Escape');await closed();await expect(soon).toBeFocused();
});

test('what is drawn anew keeps its place on the screen',async({page})=>{
 await page.setViewportSize({width:390,height:560});const family=crowd(40),y=()=>page.evaluate(()=>Math.round(scrollY));await keep(page,family,{language:'ar',preferences:{}});
 // Another tab saves while somebody is reading further down.
 for(const name of ['family','birthdays']){
  await tab(page,name);await page.evaluate(()=>scrollTo(0,900));await expect.poll(y).toBe(900);
  const other=await page.context().newPage();await other.goto('./');await edit(other,family[3]);await other.locator('#person-name').fill('Changed for '+name);await other.locator('#save-person').click();await expect(other.locator('#modal')).toBeHidden();await other.close();
  await expect(page.locator('#toast-text')).toHaveText('تم التحديث بالتغييرات من علامة التبويب الأخرى.');expect(await y()).toBe(900);
 }
 // A button that changes everything stays under the finger.
 await tab(page,'more');await largeText(page,'190%');const digits=page.locator('[data-digits="latn"]'),top=field=>field.evaluate(el=>Math.round(el.getBoundingClientRect().top));
 await digits.evaluate(el=>el.scrollIntoView({block:'center'}));const before=await top(digits);await digits.evaluate(el=>el.click());await expect(digits).toHaveAttribute('aria-pressed','true');expect(Math.abs(await top(digits)-before)).toBeLessThanOrEqual(1);await largeText(page,'100%');
 await tab(page,'birthdays');await page.evaluate(()=>scrollTo(0,60));const answer=page.locator('[data-birthdays="h"]'),spot=await top(answer);await answer.focus();await page.keyboard.press('Enter');await expect(answer).toHaveAttribute('aria-pressed','true');await expect(answer).toBeFocused();expect(Math.abs(await top(answer)-spot)).toBeLessThanOrEqual(1);
 // So does a window.
 await tab(page,'family');await page.evaluate(()=>scrollTo(0,0));await page.locator('#today').click();await still(page);await page.locator('#modal').evaluate(el=>el.scrollTo(0,150));const year=page.locator('#other-year'),place=await top(year);
 await year.evaluate(el=>{el.value='2030';el.dispatchEvent(new Event('input',{bubbles:true}))});await expect(page.locator('#other-date')).toContainText('2030');expect(await top(year)).toBe(place);
});

test('on Android the Back button leads from the other pages to the family, after it has closed a window',async({page})=>{
 // Chrome on a computer treats the Escape key like that button.
 await page.addInitScript(()=>{if(!('CloseWatcher' in window))return;const Watcher=window.CloseWatcher;window.watching=0;window.CloseWatcher=class extends Watcher{constructor(){super();window.watching++;this.addEventListener('close',()=>window.watching--)}destroy(){window.watching--;super.destroy()}}});
 await keep(page,[omar,amina]);const android=await page.evaluate(()=>/Android/.test(navigator.userAgent)&&'CloseWatcher' in window),family=page.locator('#people-panel'),watching=()=>page.evaluate(()=>window.watching??0);
 if(!android){await tab(page,'birthdays');await page.keyboard.press('Escape');await expect(page.locator('#birthday-panel')).toBeVisible();return expect(await watching()).toBe(0)}
 for(const name of ['birthdays','more']){await tab(page,name);await expect(family).toBeHidden();expect(await watching()).toBe(1);await page.keyboard.press('Escape');await expect(family).toBeVisible();await expect(page.locator('#people-tab')).toHaveAttribute('aria-selected','true');expect(await watching()).toBe(0)}
 // From one page to another there is still only one step back, also when the page is loaded again.
 await tab(page,'birthdays');await tab(page,'more');expect(await watching()).toBe(1);await page.reload();await expect(page.locator('#tools-panel')).toBeVisible();expect(await watching()).toBe(1);
 await page.locator('#about-button').click();await expect(page.locator('#modal')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#tools-panel')).toBeVisible();
 await page.keyboard.press('Escape');await expect(family).toBeVisible();
 // Whoever has gone back with the button at the bottom leaves the app with the next step, as always.
 await tab(page,'birthdays');await tab(page,'family');expect(await watching()).toBe(0);
});

test('a page printed from the menu of the browser has everybody on it, and nothing else',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-10-15T12:00:00+03:00'));await keep(page,crowd(14),{preferences:{birthdayCalendar:'g'}});await page.emulateMedia({media:'print',colorScheme:'dark'});
 // Ages are only right together with the day they were printed.
 await expect(page.locator('#today .date-g')).toContainText('15 October 2026');
 const covers=()=>page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>['fixed','sticky'].includes(getComputedStyle(el).position)&&el.getClientRects().length).map(el=>el.id||el.className));
 const paper=()=>page.evaluate(()=>[['html','body','.hero','.page'].map(at=>getComputedStyle(document.querySelector(at))).filter(at=>at.backgroundImage!=='none'||!['rgb(255, 255, 255)','rgba(0, 0, 0, 0)'].includes(at.backgroundColor)).length,...[...document.querySelectorAll('.person-row,.birthday-row')].filter(el=>el.getClientRects().length).map(el=>getComputedStyle(el).breakInside)]);
 for(const [name,row] of [['family','.person-row'],['birthdays','.birthday-row']]){
  await page.emulateMedia({media:'screen'});await tab(page,name);await page.emulateMedia({media:'print'});
  await expect(page.locator(row+':visible')).toHaveCount(14);await expect(page.locator('.site-header')).toBeHidden();await expect(page.locator('#next-birthday,#family-search').filter({visible:true})).toHaveCount(0);expect(await covers()).toEqual([]);
  await expect(page.locator('#birthday-choice,#both-line').filter({visible:true})).toHaveCount(0);const [coloured,...rows]=await paper();expect(coloured).toBe(0);expect(new Set(rows)).toEqual(new Set(['avoid']));
 }
});

test('whoever cannot see the list hears what a search has found',async({page})=>{
 await keep(page,[amina,omar,...crowd(12)]);const heard=page.locator('#search-status'),search=page.locator('#family-search');await expect(heard).toHaveAttribute('aria-live','polite');await expect(heard).toBeEmpty();
 // The line itself has to stay. One that is made anew is often not read out.
 await heard.evaluate(el=>{el.same=true});await search.fill('Am');await expect(heard).toHaveText('1 of 14 people');await search.fill('zzz');await expect(heard).toHaveText('Nobody with this name');await search.fill('');await expect(heard).toBeEmpty();expect(await heard.evaluate(el=>el.same)).toBe(true);
});

test('whoever used an old version or comes with a link is asked about birthdays in the calendar app, until there is a file from here',async({page})=>{
 const hint='Added birthdays before? Delete the old ones in your calendar app first',notes=page.locator('#calendar-notes'),open=async()=>{await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(page.locator('#calendar-times')).toBeVisible()};
 await keep(page,[omar,amina]);await open();await expect(notes).not.toContainText(hint);
 // This choice was always stored until 2.0.0, and exists no longer.
 await keep(page,[omar,amina],{preferences:{sort:'name'}});await open();await expect(notes).toContainText(hint);
 const add=async()=>{const file=page.waitForEvent('download');await page.locator('#download-calendar').click();await file;await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden();await open();await expect(notes).not.toContainText(hint)};await add();
 // The old version was at another address. From there a family comes with its link, and its
 // reminders have been in the calendar app for a long time.
 await page.evaluate(()=>localStorage.clear());await page.goto('about:blank');await page.goto('./'+encode([omar,amina]));await page.locator('#confirm-merge').click();await expect(names(page)).toHaveCount(2);await open();await expect(notes).toContainText(hint);await page.keyboard.press('Escape');
 await page.reload();await expect(names(page)).toHaveCount(2);await open();await expect(notes).toContainText(hint);await add();
});

test('people from another tab are mentioned while a whole family is being entered',async({page})=>{
 // This tab was asleep and heard nothing of the other one.
 await page.addInitScript(()=>window.addEventListener('storage',event=>event.stopImmediatePropagation()));
 await keep(page,[omar]);const other=await page.context().newPage();await other.goto('./');await expect(names(other)).toHaveCount(1);
 await page.locator('#add-button').click();await fillPerson(page,'Salma');
 await addPerson(other,'Idris',{year:'1985'});await page.locator('#save-another').click();await expect(page.locator('#just-added')).toHaveText('Salma is saved. Who is next? Updated with the changes from your other tab.');
 await expect.poll(async()=>(await savedPeople(page)).map(p=>p.name).sort()).toEqual(['Idris','Omar','Salma']);await expect(page.locator('#person-name')).toBeFocused();await other.close();
});

test('whoever was left out of the reminders is never said to be in the calendar app',async({page})=>{
 await keep(page,[omar,amina,huda]);const due=page.locator('#reminder-due'),before=page.locator('#calendar-before'),chosen=page.locator('.selection-person:checked+*');
 const open=async()=>{await tab(page,'birthdays');await page.locator('#ics-open').click();await expect(page.locator('#modal')).toBeVisible()},add=async()=>{const file=page.waitForEvent('download');await page.locator('#download-calendar').click();await file;await page.keyboard.press('Escape');await expect(page.locator('#modal')).toBeHidden()};
 const correct=async(who,day)=>{await tab(page,'family');await edit(page,who);await page.locator('#birth-day').fill(day);await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden()};
 await open();await choose(page,{only:['Omar','Huda']});await add();
 // The next time begins with the same people.
 await open();await expect(before).toContainText('Nobody is new since the last file.');await expect(chosen).toHaveText(['Huda','Omar']);await page.keyboard.press('Escape');
 // Amina was not wanted, so nothing has to be deleted, and nobody asks.
 await correct(amina,'19');await tab(page,'birthdays');await expect(due).toBeHidden();
 await correct(omar,'3');await tab(page,'birthdays');await expect(due).toContainText('Omar');await expect(due).not.toContainText('Amina');
 await page.locator('#remind-late').click();await expect(before).toHaveText('These birthdays have changed: Omar. Delete the old ones in your calendar app first.');await expect(chosen).toHaveText(['Omar']);await add();await expect(due).toBeHidden();
 await page.reload();await expect(names(page)).toHaveCount(3);await open();await expect(chosen).toHaveText(['Huda','Omar']);
});

test('emptying the search never loses the place of the keyboard',async({page})=>{
 await keep(page,crowd(14));const search=page.locator('#family-search'),gone=async()=>{await expect(names(page)).toHaveCount(12);await expect(search).toBeHidden();await expect(page.locator('#people-tab')).toBeFocused()};
 const removeFound=async name=>{await search.fill(name);await expect(names(page)).toHaveCount(1);await page.locator('.person-row').click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#clear-search')).toBeVisible()};
 await removeFound('Relative 05');await page.locator('#clear-search').click();await expect(names(page)).toHaveCount(13);await expect(search).toBeFocused();
 // With twelve people nobody needs the field any more, however it was emptied.
 for(const [i,empty] of [()=>page.locator('#clear-search').click(),()=>search.press('Escape'),()=>search.fill('')].entries()){await removeFound('Relative 0'+(6+i));await empty();await gone();await addPerson(page,'Somebody '+i);await expect(names(page)).toHaveCount(13)}
});

test('after a correction the same row is there again, also when somebody is in the list twice',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-10-15T12:00:00+03:00'));const recent=person(5,'Yusuf',born(1999,10,12));await keep(page,[omar,recent]);await tab(page,'birthdays');
 const rows=page.locator('.birthday-row[data-person="'+recent.id+'"]');await expect(rows).toHaveCount(2);await expect(rows.first()).toContainText('Turned 27');await expect(rows.last()).toContainText('Turning 28 (Hijri)');
 for(const [i,name] of ['Yousef','Yosef'].entries()){await rows.nth(i).click();await page.locator('#person-edit').click();await page.locator('#person-name').fill(name);await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();await expect(rows.nth(i)).toContainText(name);await expect(rows.nth(i)).toBeFocused()}
});
