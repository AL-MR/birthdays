import {readFile} from 'node:fs/promises';
import {test,expect,person,born,names,rowOf,edit,addPerson,fillPerson,choose,keep,saved,savedPeople,setLanguage,watchClipboard,copiedText,copiedPeople} from './helpers.mjs';

// The everyday way through the app, from an empty phone to a second one.
test('a first person is added, corrected, removed and brought back',async({page})=>{
 await page.goto('./');await addPerson(page,'Release Test');
 expect(page.url()).toMatch(/\/#k1[rz]/);await page.reload();await expect(names(page)).toHaveText(['Release Test']);
 await names(page).click();await page.locator('#person-edit').click();
 await page.locator('[data-calendar="h"]').click();await expect(page.locator('#date-preview')).toContainText('18 April 1991');
 await page.locator('[data-calendar="g"]').click();await expect(page.locator('#birth-year')).toHaveValue('1991');await expect(page.locator('#birth-day')).toHaveValue('18');
 await page.locator('#person-name').fill('Updated Test');await page.locator('#save-person').click();
 await expect(page.locator('#modal')).toBeHidden();await expect(names(page)).toHaveText(['Updated Test']);
 await names(page).click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await expect(page.locator('#modal-body')).toContainText('Updated Test');
 // Whoever came here by mistake goes back to the form.
 await page.locator('#keep-person').click();await expect(page.locator('#person-name')).toHaveValue('Updated Test');
 await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();
 await expect(names(page)).toHaveCount(0);await expect(page.locator('#first-person')).toBeVisible();
 await page.locator('#toast-action').click();await expect(names(page)).toHaveText(['Updated Test']);
});

test('Arabic, its digits and its direction do not change the family link',async({page})=>{
 await page.goto('./');await page.locator('#language-button').click();await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await addPerson(page,'آمنة تجريبية',{day:'١٨',month:'4',year:'١٩٩١'});
 const link=page.url(),fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 await expect(page.locator('#results-summary')).toHaveText('فرد واحد');expect(await fits()).toBe(true);
 await page.locator('#tools-tab').click();await page.locator('[data-language="en"]').click();await expect(page.locator('html')).toHaveAttribute('dir','ltr');
 await page.locator('#people-tab').click();expect(page.url()).toBe(link);await expect(names(page)).toHaveText(['آمنة تجريبية']);expect(await fits()).toBe(true);
});

test('a link for chosen people and a copy of everybody both open in a fresh browser',async({page,browser,baseURL})=>{
 await watchClipboard(page);await keep(page,[person(1,'Selected Test',born(1991,4,18)),person(2,'Excluded Test',born(1962,1,3))]);
 await page.locator('#share-button').click();await expect(page.locator('#qr')).toBeVisible();
 await choose(page,{only:['Selected Test']});await expect(page.locator('.selection-count')).toHaveText('1 of 2 people');
 await page.locator('#copy-share').click();await expect(page.locator('#toast-text')).toHaveText('Link copied. Paste it into a message.');
 const link=await copiedText(page);expect((await copiedPeople(page)).map(p=>p.name)).toEqual(['Selected Test']);
 await page.locator('#close-modal').click();await page.locator('#tools-tab').click();
 const pending=page.waitForEvent('download');await page.locator('#backup-button').click();const file=await pending;
 expect(file.suggestedFilename()).toMatch(/^kul-aam-family-\d{4}-\d\d-\d\d\.json$/);
 const backup=JSON.parse(await readFile(await file.path(),'utf8'));expect(backup.format).toBe('kin-family');expect(backup.data).toBe(await saved(page));
 // Both in clean contexts, so that nothing can come from the data of this browser.
 const other=()=>browser.newContext({locale:'en-US'});
 const relative=await other();
 try{const guest=await relative.newPage();await guest.goto(link);await guest.locator('#view-link').click();await expect(names(guest)).toHaveText(['Selected Test'])}finally{await relative.close()}
 const phone=await other();
 try{
  const fresh=await phone.newPage();await fresh.goto(baseURL);await fresh.locator('#have-link').click();await fresh.locator('#backup-file').setInputFiles(await file.path());
  await expect(fresh.locator('.merge-person')).toHaveCount(2);await fresh.locator('#confirm-merge').click();await expect(names(fresh)).toHaveText(['Excluded Test','Selected Test']);
 }finally{await phone.close()}
});

test('reminders are a calendar file for the chosen people, with the chosen time',async({page})=>{
 await keep(page,[person(1,'Release Test',born(1991,4,18)),person(2,'Leap Test',born(2000,2,29)),person(3,'Hijri Test',born(1400,9,1,'h'),'h')]);
 const file=async()=>{const pending=page.waitForEvent('download');await page.locator('#download-calendar').click();const file=await pending;expect(file.suggestedFilename()).toBe('kul-aam-birthdays.ics');return readFile(await file.path(),'utf8')};
 await page.locator('#birthdays-tab').click();await page.locator('#ics-open').click();
 await expect(page.locator('#modal-title')).toHaveText('Birthday reminders');await expect(page.locator('#calendar-reminder')).toHaveValue('day');
 await expect(page.locator('.selection-count')).toHaveText('Everyone (3)');await expect(page.locator('#modal .steps li').first()).toBeVisible();
 const notes=page.locator('#calendar-notes');await expect(notes).toContainText('29 February');await expect(notes).toContainText('for the next 10 years');
 await choose(page,{only:['Release Test']});await expect(notes).not.toContainText('29 February');await expect(notes).toContainText('10 years');
 await page.locator('#calendar-birthdays').selectOption('g');await expect(notes).toBeEmpty();
 const yearly=await file();
 expect(yearly).toContain('BEGIN:VCALENDAR\r\n');expect(yearly.match(/BEGIN:VEVENT/g)).toHaveLength(1);expect(yearly).toContain('RRULE:FREQ=YEARLY;BYMONTH=4;BYMONTHDAY=18\r\n');
 expect(yearly).toContain('SUMMARY:Release Test’s birthday\r\n');expect(yearly).toContain('TRIGGER:PT9H\r\n');expect(yearly).not.toMatch(/Leap Test|Hijri Test/);
 await expect(page.locator('#toast-text')).toHaveText('The file is downloading. Open it to finish.');
 await page.locator('#close-modal').click();await expect(page.locator('#ics-open')).toBeFocused();
 // A Hijri birthday moves every year, so each of them is written down.
 await page.locator('#ics-open').click();await page.locator('#calendar-reminder').selectOption('week');await page.locator('#calendar-birthdays').selectOption('h');await choose(page,{only:['Hijri Test']});
 const dated=await file();expect(dated).not.toContain('RRULE:');expect(dated.match(/BEGIN:VEVENT/g).length).toBeGreaterThanOrEqual(10);expect(dated.match(/TRIGGER:-P6DT15H/g)).toHaveLength(dated.match(/BEGIN:VEVENT/g).length);
 await page.locator('#close-modal').click();await page.locator('#ics-open').click();await expect(page.locator('#calendar-reminder')).toHaveValue('week');
 await choose(page,{only:[]});await expect(page.locator('.selection-count')).toHaveText('Nobody');await expect(page.locator('#download-calendar')).toBeDisabled();
});

test('impossible dates are refused, and nothing typed is lost by closing',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();await fillPerson(page,'Draft Test',{day:'31',month:'2',year:'2001'});
 await page.locator('#save-person').click();await expect(page.locator('#form-error')).not.toBeEmpty();expect(await saved(page)).toBeNull();
 page.once('dialog',dialog=>dialog.dismiss());await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeVisible();await expect(page.locator('#person-name')).toHaveValue('Draft Test');
 page.once('dialog',dialog=>dialog.accept());await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden();expect(await saved(page)).toBeNull();
});

test('the app works offline once it has been opened',async({page,context})=>{
 await keep(page,[person(1,'Offline Test',born(1991,4,18))]);await page.locator('#tools-tab').click();
 await expect(page.locator('#app-facts')).toContainText('Works without internet too.',{timeout:30000});
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))});
 await context.setOffline(true);await page.reload();await expect(names(page)).toHaveText(['Offline Test']);await page.locator('#people-tab').click();
 await addPerson(page,'Saved Offline',{year:'2001'});await page.reload();await expect(names(page)).toHaveText(['Offline Test','Saved Offline']);
 await page.locator('#tools-tab').click();await expect(page.locator('#app-facts')).toContainText('Works without internet too.');
});

test('people added in two tabs at the same moment are both kept',async({page,context,baseURL})=>{
 await keep(page,[person(1,'Original Person',born(1970,1,1))]);const other=await context.newPage();await other.goto(baseURL);await expect(names(other)).toHaveCount(1);
 for(const [tab,name] of [[page,'First Draft'],[other,'Second Draft']]){await tab.locator('#add-button').click();await fillPerson(tab,name)}
 await page.evaluate(()=>{window.testLock=navigator.locks.request('kin.family.v1:'+location.pathname,()=>new Promise(resolve=>{window.releaseTestLock=resolve}))});
 await expect.poll(()=>page.evaluate(()=>typeof window.releaseTestLock)).toBe('function');
 await Promise.all([page.locator('#save-person').click(),other.locator('#save-person').click()]);
 for(const tab of [page,other])await expect(tab.locator('#save-person')).toBeDisabled();
 await expect(page.locator('#save-person')).toHaveText('Saving…');await expect(page.locator('#save-person')).toHaveAttribute('aria-busy','true');
 await page.evaluate(()=>window.releaseTestLock());
 for(const tab of [page,other]){await expect(tab.locator('#modal')).toBeHidden();await expect(names(tab)).toHaveCount(3)}
 expect(page.url()).toBe(other.url());expect((await savedPeople(page)).map(p=>p.name).sort()).toEqual(['First Draft','Original Person','Second Draft']);
});

test('a person changed in two tabs is never overwritten silently',async({page,context,baseURL})=>{
 const original=person(1,'Original Person',born(1970,1,1));await keep(page,[original]);const other=await context.newPage();await other.goto(baseURL);
 for(const [tab,name] of [[page,'Name From First Tab'],[other,'Name From Second Tab']]){await edit(tab,original);await tab.locator('#person-name').fill(name)}
 await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();
 await other.locator('#save-person').click();await expect(other.locator('#dialog-feedback')).toContainText('This person was changed in your other tab.');await expect(other.locator('#person-name')).toHaveValue('Name From Second Tab');
 // Closing the form brings in what the other tab saved.
 other.once('dialog',dialog=>dialog.accept());await other.locator('#close-modal').click();await expect(names(other)).toHaveText(['Name From First Tab']);
 await other.reload();await expect(names(other)).toHaveText(['Name From First Tab']);
});

test('a browser that saves nothing leaves the family in its link',async({page,context})=>{
 await context.addInitScript(()=>{
  Storage.prototype.getItem=()=>{throw new DOMException('Blocked','SecurityError')};Storage.prototype.setItem=()=>{throw new DOMException('Blocked','SecurityError')};
  Object.defineProperty(navigator,'locks',{value:{request:()=>Promise.reject(new DOMException('Blocked','SecurityError'))}});
 });
 await page.goto('./');await addPerson(page,'URL Recovery');expect(page.url()).toContain('#k1');
 await expect(page.locator('#notice')).toContainText('This browser is not saving on this device. Your family is only in this link');
 await page.locator('#tools-tab').click();await expect(page.locator('#data-status')).toHaveText('Your family is not saved on this device. Save a copy before closing.');
 await page.reload();await page.locator('#view-link').click();await expect(names(page)).toHaveText(['URL Recovery']);
});

test('damaged links cannot replace a saved family',async({page,baseURL})=>{
 await keep(page,[person(1,'Preserved Person',born(1991,4,18))]);await page.goto(baseURL+'#k1rBROKEN');
 await expect(page.locator('#notice')).toContainText('Your saved family has not changed.');await expect(names(page)).toHaveText(['Preserved Person']);
 await page.locator('#notice button').click();expect(page.url()).not.toContain('BROKEN');expect((await savedPeople(page)).map(p=>p.name)).toEqual(['Preserved Person']);
});

test('names are only ever text, and a first visit asks for no update',async({page})=>{
 await page.goto('./');await page.locator('#tools-tab').click();await expect(page.locator('#app-facts')).toContainText('Works without internet too.',{timeout:30000});await expect(page.locator('#update-notice')).toBeHidden();
 const name='<img src=x onerror=alert(1)>',other=person(2,'Omar',born(2010,9,22));await page.locator('#people-tab').click();await addPerson(page,name);await addPerson(page,other.name,{year:'2010'});
 await expect(names(page).first()).toHaveText(name);await expect(page.locator('#main-content img')).toHaveCount(0);
 await page.locator('#share-button').click();await choose(page);await expect(page.locator('.check-list bdi').first()).toHaveText(name);await expect(page.locator('#modal img')).toHaveCount(0);
 await page.locator('#close-modal').click();await names(page).first().click();await expect(page.locator('#modal-title')).toHaveText(name);await page.locator('#compare summary').click();await expect(page.locator('#comparison')).toContainText(name);await expect(page.locator('#modal img')).toHaveCount(0);
});

test('the form names the part of a date that is missing or impossible',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();await page.locator('#person-name').fill('Salma');
 const says=async(text,field)=>{await page.locator('#save-person').click();await expect(page.locator('#form-error')).toHaveText(text);await expect(page.locator(field)).toBeFocused();await expect(page.locator(field)).toHaveAttribute('aria-invalid','true')};
 await says('Enter a day from 1 to 31.','#birth-day');
 // Of many grandparents only the year is known.
 await page.locator('#birth-year').fill('1945');await says('Enter a day from 1 to 31. If you only know the year, enter 1 January.','#birth-day');
 await page.locator('[data-calendar="h"]').click();await page.locator('#birth-year').fill('1364');await says('Enter a day from 1 to 30. If you only know the year, enter 1 Muharram.','#birth-day');await page.locator('[data-calendar="g"]').click();
 await page.locator('#birth-day').fill('30');await page.locator('#birth-year').fill('1958');await says('Choose a month.','#birth-month');
 // Whoever knows the month as well needs no such advice.
 await page.locator('#birth-month').selectOption('2');await page.locator('#birth-day').fill('');await says('Enter a day from 1 to 31.','#birth-day');await page.locator('#birth-day').fill('30');await says('This date does not exist. Please check the day, month and year.','#birth-day');
 for(const year of ['','9999']){await page.locator('#birth-year').fill(year);await says(`Enter a year from 1900 to ${new Date().getFullYear()}.`,'#birth-year')}
 await page.locator('[data-calendar="h"]').click();await page.locator('#birth-day').fill('');await says('Enter a day from 1 to 30.','#birth-day');
 // The same for a part that cannot be right, in the reader's own digits.
 await page.locator('#birth-day').fill('31');await says('Enter a day from 1 to 30.','#birth-day');
 await page.locator('#birth-day').fill('30');await page.locator('#birth-year').fill('75');await page.locator('#save-person').click();await expect(page.locator('#form-error')).toHaveText(/^Enter a year from 1317 to 14\d\d\.$/);
 page.once('dialog',dialog=>dialog.accept());await page.locator('#close-modal').click();
 await setLanguage(page,'ar');await page.locator('#first-person').click();await fillPerson(page,'سلمى',{day:'٣',month:'2',year:'٧٥'});
 await says(`أدخل سنة من ١٩٠٠ إلى ${new Date().getFullYear().toLocaleString('ar-u-nu-arab',{useGrouping:false})}.`,'#birth-year');
 page.once('dialog',dialog=>dialog.accept());await page.locator('#close-modal').click();
});

test('the keyboard can skip to the family without touching its link',async({page})=>{
 await keep(page,[person(1,'Release Test',born(1991,4,18))]);const link=page.url();await page.reload();
 // The app starts a moment after the page, so wait for it to be there.
 await expect(page.locator('#skip-content')).toBeVisible();await page.keyboard.press('Tab');await expect(page.locator('#skip-content')).toBeFocused();
 await page.keyboard.press('Enter');await expect(page.locator('#main-content')).toBeFocused();expect(page.url()).toBe(link);
});

test('a save that hangs gives up, keeps what was typed and can be tried again',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();await fillPerson(page,'Retry Draft');
 await page.evaluate(()=>{window.testLock=navigator.locks.request('kin.family.v1:'+location.pathname,()=>new Promise(resolve=>{window.releaseTestLock=resolve}))});
 await expect.poll(()=>page.evaluate(()=>typeof window.releaseTestLock)).toBe('function');await page.clock.install();
 await page.locator('#save-person').click();await expect(page.locator('#close-modal')).toBeDisabled();await page.clock.fastForward(10001);
 const save=page.locator('#save-person');await expect(save).toBeEnabled();await expect(save).toHaveText('Save');await expect(save).not.toHaveAttribute('aria-busy','true');
 await expect(page.locator('#person-name')).toHaveValue('Retry Draft');await expect(page.locator('#dialog-feedback')).toBeVisible();await expect(names(page)).toHaveCount(0);
 await page.evaluate(()=>window.releaseTestLock());await page.clock.resume();await save.click();
 await expect(page.locator('#modal')).toBeHidden();await expect(names(page)).toHaveText(['Retry Draft']);
});

test('several people are added one after the other',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();await page.locator('[data-calendar="h"]').click();await fillPerson(page,'Ibrahim',{day:'12',month:'9',year:'1377'});
 await page.locator('#save-another').click();await expect(page.locator('#just-added')).toHaveText('Ibrahim is saved. Who is next?');
 // The empty form is ready for the next name, in the calendar that was used last.
 await expect(page.locator('#person-name')).toHaveValue('');await expect(page.locator('#person-name')).toBeFocused();await expect(page.locator('[data-calendar="h"]')).toHaveAttribute('aria-pressed','true');expect(await savedPeople(page)).toHaveLength(1);
 await fillPerson(page,'Salma',{day:'30',month:'11',year:'1962',calendar:'g'});await page.locator('#save-another').click();await expect(page.locator('#just-added')).toHaveText('Salma is saved. Who is next?');
 await page.locator('#close-modal').click();await expect(names(page)).toHaveText(['Ibrahim','Salma']);
 // Whoever is corrected has no next person.
 await rowOf(page,(await savedPeople(page))[0]).click();await page.locator('#person-edit').click();await expect(page.locator('#save-another')).toHaveCount(0);
});
