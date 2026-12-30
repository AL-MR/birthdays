import {readFile} from 'node:fs/promises';
import {test,expect,encode,person,born,crowd,store,keep,saved,savedPeople,device,rowOf,names,tab,edit,showBirthdays,addPerson,fillPerson,choose,still,setLanguage,largeText,watchClipboard,onTheDay} from './helpers.mjs';

// Using the app: finding, reading and correcting people, their birthdays, and where every action lives.
// Most tests stand on one day, Thursday 15 October 2026 (4 Jumada I 1448 AH), so that every age and
// date below can be written out. The Hijri dates agree with the calendar of the browser.
const ibrahim=person(1,'Ibrahim',born(1377,9,12,'h'),'h'),salma=person(2,'Salma',born(1962,11,30)),omar=person(3,'Omar',born(1988,7,2)),amina=person(4,'Amina',born(1991,4,18));
const huda=person(5,'Huda',born(1996,10,15)),yusuf=person(6,'Yusuf',born(2018,10,12)),layla=person(7,'Layla',born(2025,10,28)),noor=person(8,'Noor',born(1448,1,5,'h'),'h');
const guest=person(90,'Guest',born(1421,11,9,'h'),'h');
const title=page=>page.locator('#modal-title'),close=page=>page.locator('#close-modal').click();
const birthdays=page=>page.locator('.birthday-row'),birthdayOf=(page,{id},calendar='g')=>page.locator('.birthday-month:not(.recent) .birthday-row[data-event-key^="'+id+':'+calendar+':"]');
// For the tests in which the second birthday of everybody would only be in the way.
const gregorian={preferences:{birthdayCalendar:'g'}};
const openLink=(page,people)=>page.evaluate(hash=>{location.hash=hash},encode(people));
const download=async(page,button)=>{const pending=page.waitForEvent('download');await page.locator(button).click();return readFile(await (await pending).path(),'utf8')};

test('the browser and these tests agree which day it is around midnight',async({page})=>{
 const instants=['2026-10-14T20:59:00Z','2026-10-14T21:01:00Z'],days=values=>values.map(value=>{const d=new Date(value);return [d.getFullYear(),d.getMonth()+1,d.getDate()]});
 expect(days(instants)).toEqual([[2026,10,14],[2026,10,15]]);expect(await page.evaluate(days,instants)).toEqual(days(instants));
});

test('both ages are in the list, and everything about a person is one tap away',async({page})=>{
 await onTheDay(page);await keep(page,[ibrahim,amina,noor]);
 for(const [who,g,h] of [[ibrahim,'68 years','70 years'],[amina,'35 years','36 years'],[noor,'3 months','3 months']])for(const [c,age] of [['g',g],['h',h]]){const cell=rowOf(page,who).locator('.age-'+c+' .row-value');await expect(cell).toBeVisible();await expect(cell).toHaveText(age)}
 for(const [who,facts,line,birthdays] of [
  [ibrahim,{g:['68 years','6 months · 13 days','2 April 1958'],h:['70 years','7 months · 22 days','12 Ramadan 1377 AH']},'Born on a Wednesday',{g:['in 169 days','Friday 2 April'],h:['in 127 days','12 Ramadan','falls on Friday 19 February']}],
  [amina,{g:['35 years','5 months · 27 days','18 April 1991'],h:['36 years','7 months · 1 day','3 Shawwal 1411 AH']},'Born on a Thursday',{g:['in 185 days','Sunday 18 April'],h:['in 147 days','3 Shawwal','falls on Thursday 11 March']}]
 ]){
  await rowOf(page,who).click();await expect(title(page)).toHaveText(who.name);await expect(page.locator('.fact-line')).toHaveText(line);
  for(const c of ['g','h']){
   const fact=page.locator('.fact.age-'+c),[age,rest,birth]=facts[c];
   await expect(fact.locator('.fact-age')).toHaveText(age);await expect(fact.locator('.fact-rest')).toHaveText(rest);await expect(fact.locator('.fact-born')).toHaveText('Born '+birth);
  }
  // Each calendar has its own next birthday. The Hijri one also says which day that is for everybody.
  for(const [c,lines] of Object.entries(birthdays))await expect(page.locator('.fact.age-'+c+' .fact-next>*')).toHaveText(['Next birthday',...lines]);
  await close(page);
 }
});

test('the list runs from the oldest to the youngest, whatever changes',async({page})=>{
 await keep(page,[layla,amina,ibrahim]);await expect(names(page)).toHaveText(['Ibrahim','Amina','Layla']);await expect(page.locator('#results-summary')).toHaveText('3 people');
 await addPerson(page,'Salma',{day:'30',month:'11',year:'1962'});await expect(names(page)).toHaveText(['Ibrahim','Salma','Amina','Layla']);
 await edit(page,layla);await page.locator('#birth-year').fill('1950');await page.locator('#save-person').click();await expect(names(page)).toHaveText(['Layla','Ibrahim','Salma','Amina']);
 await expect(rowOf(page,layla)).toBeFocused();await expect(rowOf(page,layla)).toHaveClass(/is-new/);
 await tab(page,'more');await page.locator('[data-language="ar"]').click();await tab(page,'family');await expect(names(page)).toHaveText(['Layla','Ibrahim','Salma','Amina']);
});

test('a large family has a search that finds people and changes nothing else',async({page})=>{
 await onTheDay(page);const family=[omar,...crowd(11)],search=page.locator('#family-search');await keep(page,family,gregorian);await expect(search).toBeHidden();
 await addPerson(page,'Omar Hassan');await expect(names(page)).toHaveCount(13);await expect(search).toBeVisible();
 const link=page.url(),kept=await saved(page),band=await page.locator('#next-birthday').innerText();
 await search.fill('omar');await expect(names(page)).toHaveText(['Omar','Omar Hassan']);await expect(page.locator('#results-summary')).toHaveText('2 of 13 people');
 expect(await page.locator('#next-birthday').innerText()).toBe(band);
 // Birthdays are still everybody's, and the search waits on its page, in either language.
 await tab(page,'birthdays');await expect(birthdays(page)).toHaveCount(13);await tab(page,'more');for(const language of ['ar','en'])await page.locator('[data-language="'+language+'"]').click();await tab(page,'family');await expect(names(page)).toHaveCount(2);
 await search.fill('Nobody like this');await expect(page.locator('#people')).toContainText('Nobody with this name');
 await page.locator('#clear-search').click();await expect(names(page)).toHaveCount(13);await expect(search).toHaveValue('');await expect(search).toBeFocused();
 await search.fill('omar');await expect(names(page)).toHaveCount(2);await search.press('Escape');await expect(names(page)).toHaveCount(13);await expect(search).toHaveValue('');await expect(search).toBeFocused();
 expect(page.url()).toBe(link);expect(await saved(page)).toBe(kept);
});

test('somebody found by a search can be corrected there, and a new person is never hidden by it',async({page})=>{
 await keep(page,[omar,amina,...crowd(11)]);const search=page.locator('#family-search');await search.fill('Omar');await expect(names(page)).toHaveCount(1);
 await edit(page,omar);await page.locator('#person-name').fill('Omar Hassan');await page.locator('#save-person').click();
 await expect(names(page)).toHaveText(['Omar Hassan']);await expect(search).toHaveValue('Omar');await expect(rowOf(page,omar)).toBeFocused();expect(await savedPeople(page)).toHaveLength(13);
 // Whoever was not found still belongs to the family.
 await rowOf(page,omar).click();await page.locator('#compare summary').click();await expect(page.locator('#comparison .person-row')).toHaveCount(12);await close(page);
 await addPerson(page,'Zaynab');await expect(search).toHaveValue('');await expect(names(page)).toHaveCount(14);await expect(names(page).filter({hasText:'Zaynab'})).toBeInViewport();
 // Twelve people need no search, but one that is in use stays until it is emptied.
 const gone=async who=>{await edit(page,who);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(rowOf(page,who)).toHaveCount(0)};
 await gone(amina);await search.fill('Zaynab');await gone((await savedPeople(page)).find(p=>p.name==='Zaynab'));
 await expect(page.locator('#people')).toContainText('Nobody with this name');await expect(search).toBeVisible();await search.press('Escape');await expect(names(page)).toHaveCount(12);await expect(search).toBeHidden();
});

test('settings of earlier versions do no harm',async({page})=>{
 const groups=[{id:'g1',name:'Cousins',members:[omar.id]}],old={view:'timeline',layout:'table',sort:'name',primaryCalendar:'h',birthdayView:'months',birthdayMonthCalendar:'g',birthdayRange:30,timelineMode:'birthdays',largeText:true,month:'9'};
 for(const birthdayCalendar of ['both','h','g']){
  await keep(page,[noor,omar,amina],{preferences:{...old,birthdayCalendar},groups});
  await expect(page.locator('#people-tab')).toHaveAttribute('aria-selected','true');await expect(names(page)).toHaveText(['Omar','Amina','Noor']);await expect(page.locator('body')).not.toContainText('Cousins');
  // Which birthdays somebody wanted to see then is still what they see now.
  await tab(page,'birthdays');await expect(page.locator('[data-birthdays="'+birthdayCalendar+'"]')).toHaveAttribute('aria-pressed','true');
  for(const c of ['g','h'])for(const who of [noor,omar,amina])await expect(birthdayOf(page,who,c)).toHaveCount([c,'both'].includes(birthdayCalendar)?1:0);
  await expect(page.locator('#birthday-panel select')).toHaveCount(0);await tab(page,'family');
 }
 // The groups stay in the storage untouched.
 await addPerson(page,'Huda');expect((await device(page)).groups).toEqual(groups);
});

test('a birthday opened anywhere returns to its place, also after a correction',async({page})=>{
 await onTheDay(page);await keep(page,[salma,amina,ibrahim]);
 for(const [place,name] of [['.next-soon','Salma'],['.next-line >> nth=0','Ibrahim'],['.next-line >> nth=1','Amina']]){
  await page.locator(place).click();await expect(title(page)).toHaveText(name);await close(page);await expect(page.locator(place)).toBeFocused();
 }
 await tab(page,'birthdays');const row=birthdayOf(page,amina);await expect(birthdays(page).locator('.birthday-who>bdi')).toHaveText(['Salma','Salma','Ibrahim','Amina','Ibrahim','Amina']);
 await row.click();await expect(title(page)).toHaveText('Amina');await page.keyboard.press('Escape');await expect(row).toBeFocused();
 await row.click();await page.locator('#person-edit').click();await page.locator('#person-name').fill('Amina Hassan');await page.locator('#save-person').click();
 await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#birthday-panel')).toBeVisible();await expect(row.locator('bdi').first()).toHaveText('Amina Hassan');await expect(row).toBeFocused();await expect(row).toHaveClass(/is-new/);
 // With another date the birthday moves, and the focus goes along.
 await row.click();await page.locator('#person-edit').click();await page.locator('#birth-month').selectOption('12');await page.locator('#save-person').click();
 await expect(birthdays(page).locator('.birthday-who>bdi')).toHaveText(['Amina Hassan','Salma','Salma','Amina Hassan','Ibrahim','Ibrahim']);await expect(row).toBeFocused();await expect(row.locator('.birthday-when')).toHaveText('in 64 days');
});

test('somebody removed on the Birthdays page can be brought back there',async({page})=>{
 const family=[salma,amina,ibrahim];await onTheDay(page);await keep(page,family);await tab(page,'birthdays');
 await birthdayOf(page,amina).click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();
 await expect(birthdays(page)).toHaveCount(4);await expect(birthdayOf(page,amina)).toHaveCount(0);await expect(page.locator('#birthday-panel')).toBeVisible();expect(await savedPeople(page)).toEqual([salma,ibrahim]);
 await expect(page.locator('#toast-action')).toBeFocused();await page.keyboard.press('Enter');
 await expect(birthdays(page)).toHaveCount(6);await expect(page.locator('#birthday-panel')).toBeVisible();await expect(page.locator('#toast-text')).toHaveText('Removal undone.');expect(await savedPeople(page)).toEqual(family);
 // Without the last person there are no birthdays, so the welcome page is there instead of an empty one.
 for(const who of family){await birthdayOf(page,who).click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(birthdayOf(page,who)).toBeHidden()}
 await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('#birthdays-tab')).toBeHidden();await expect(page.locator('#people-tab')).toHaveAttribute('aria-selected','true');
 await page.locator('#toast-action').click();await expect(names(page)).toHaveText(['Ibrahim']);
});

test('both birthdays of everybody stand in the months of the year, or those of one calendar in its own months',async({page})=>{
 await onTheDay(page);await keep(page,[ibrahim,salma,amina,noor]);await tab(page,'birthdays');
 // The month with the months of the other calendar, and for each row the day of the month,
 // the name, the age, the date in the other calendar where it helps, and how long it still is.
 const list=()=>page.locator('.birthday-month').evaluateAll(months=>months.map(month=>[[...month.querySelectorAll('h2>*')].map(el=>el.textContent).join(' = '),...[...month.querySelectorAll('.birthday-row')].map(row=>['.birthday-day b','.birthday-who>bdi','.birthday-turns','.birthday-own','.birthday-when'].map(part=>row.querySelector(part)?.textContent).filter(Boolean).join(' '))].map(text=>text.replaceAll('\u00a0',' '))));
 const both=[['November 2026 = Jumada I – Jumada II 1448 AH','30 Salma Turning 64 in 46 days'],['December 2026 = Jumada II – Rajab 1448 AH','12 Salma Turning 66 (Hijri) 3 Rajab in 58 days'],['February 2027 = Sha’ban – Ramadan 1448 AH','19 Ibrahim Turning 71 (Hijri) 12 Ramadan in 127 days'],['March 2027 = Ramadan – Shawwal 1448 AH','11 Amina Turning 37 (Hijri) 3 Shawwal in 147 days'],
  ['April 2027 = Shawwal – Dhu al-Qa’dah 1448 AH','2 Ibrahim Turning 69 in 169 days','18 Amina Turning 36 in 185 days'],['June 2027 = Dhu al-Hijjah 1448 AH – Muharram 1449 AH','10 Noor Turning 1 (Hijri) 5 Muharram in 238 days','20 Noor Turning 1 in 248 days']];
 await expect.poll(list).toEqual(both);
 const why=page.locator('#both-line');await expect(why).toHaveText('Everyone has a Gregorian and a Hijri birthday.');
 // Only one of them: the Hijri ones stand in Hijri months, and say which day that is for everybody else.
 await showBirthdays(page,'h');await expect(why).toBeHidden();await expect.poll(list).toEqual([['Rajab 1448 AH','3 Salma Turning 66 (Hijri) 12 December in 58 days'],['Ramadan 1448 AH','12 Ibrahim Turning 71 (Hijri) 19 February in 127 days'],['Shawwal 1448 AH','3 Amina Turning 37 (Hijri) 11 March in 147 days'],['Muharram 1449 AH','5 Noor Turning 1 (Hijri) 10 June in 238 days']]);
 await showBirthdays(page,'g');await expect.poll(list).toEqual(both.map(([month,...rows])=>[month.split(' = ')[0],...rows.filter(row=>!row.includes('(Hijri)'))]).filter(rows=>rows.length>1));
 // The choice is made once. It is still there when the app is opened again, and in the other language.
 await page.reload();await expect(birthdays(page)).toHaveCount(4);await expect(page.locator('[data-birthdays="g"]')).toHaveAttribute('aria-pressed','true');expect((await device(page)).preferences.birthdayCalendar).toBe('g');
 await setLanguage(page,'ar');await showBirthdays(page,'h');const month=page.locator('.birthday-month h2').first();await expect(month).toHaveText('رجب ١٤٤٨ هـ');
 await showBirthdays(page,'both');await expect(month.locator('span')).toHaveText('نوفمبر ٢٠٢٦');await expect(month.locator('small')).toHaveText('جمادى الأولى – جمادى الآخرة ١٤٤٨ هـ');await expect(birthdays(page)).toHaveCount(8);
});

test('a birthday of this month next year stands in a month of its own',async({page})=>{
 await onTheDay(page);await keep(page,[huda,yusuf,person(25,'Rami',born(1990,10,1))],gregorian);await tab(page,'birthdays');await expect(page.locator('.birthday-month h2')).toHaveText(['Just passed','October 2026','October 2027']);
 // Whoever has just had a birthday is not in the list once more.
 await expect(page.locator('.birthday-who>bdi')).toHaveText(['Yusuf','Huda','Rami']);
});

test('the choice of birthdays is for that page, and nobody misses a birthday because of it',async({page})=>{
 // Kareem was born on 4 Jumada I, which is today by the Hijri calendar. Huda has her birthday by the other one.
 const kareem=person(22,'Kareem',born(1400,5,4,'h'));await onTheDay(page);await keep(page,[huda,kareem]);const listed=page.locator('.is-today .birthday-who>bdi'),party=page.locator('.next-today');
 for(const [which,who] of [['both',['Huda','Kareem']],['g',['Huda']],['h',['Kareem']]]){
  await showBirthdays(page,which);await expect(listed).toHaveText(who);await expect(birthdays(page)).toHaveCount(which==='both'?4:2);
  // Reminders and paper begin with the same birthdays, and can have others.
  await page.locator('#ics-open').click();await expect(page.locator('#calendar-birthdays')).toHaveValue(which);await close(page);
  await page.locator('#print-open').click();await expect(page.locator('#print-birthdays')).toHaveValue(which);await expect(page.locator('#print-year')).toHaveValue(which==='h'?'h-1448':'g-2026');await close(page);
  // Family has both, and so has the window of a person.
  await tab(page,'family');await expect(party.locator('.next-names')).toHaveText(['Huda','Kareem']);await expect(party).toContainText('Turning 30');await expect(party).toContainText('Turning 48 (Hijri)');
  await rowOf(page,huda).click();await expect(page.locator('.fact-next strong')).toHaveText(['Today!','in 28 days']);await close(page);
 }
 // Whoever comes from a day on Family finds everybody of that day, and the choice is still there the next time.
 const pressed=which=>expect(page.locator('[data-birthdays="'+which+'"]')).toHaveAttribute('aria-pressed','true');
 await keep(page,[huda,kareem,person(23,'Rania',born(1998,10,15)),person(24,'Sami',born(2003,10,15)),person(26,'Nadia',born(1415,5,1,'h'))],{preferences:{birthdayCalendar:'g'}});
 // Family has both birthdays, also of those that have just passed.
 await expect(page.locator('.next-missed .next-line')).toHaveText([/Nadia.*3 days ago/]);
 await page.locator('#all-today').click();await pressed('both');await expect(listed).toHaveCount(4);await page.locator('[data-birthdays="g"]').click();await pressed('g');await expect(listed).toHaveCount(3);
 await tab(page,'family');await tab(page,'birthdays');await pressed('g');await expect(listed).toHaveText(['Huda','Rania','Sami']);
});

test('today’s birthdays, those just passed and special ones stand out',async({page})=>{
 const zayn=person(20,'Zayn',born(2000,10,8)),adam=person(21,'Adam',born(1999,10,7));await onTheDay(page);await keep(page,[huda,yusuf,layla,salma,zayn,adam],gregorian);
 const band=page.locator('#next-birthday');await expect(band.locator('.next-today')).toContainText('Huda');await expect(band.locator('.next-today')).toContainText('Turning 30');await expect(band.locator('.next-soon .next-names')).toHaveText('Layla');await expect(band.locator('.next-soon')).toContainText('in 2 days');await expect(band.locator('.next-rest:not(.next-missed) .next-line')).toHaveText([/Salma.*in 46 days/]);await expect(band.locator('.next-missed .next-line')).toHaveText([/Yusuf.*3 days ago/,/Zayn.*7 days ago/]);
 // Today's birthday, and one that somebody has just missed, can still be greeted.
 await band.locator('[data-greet]').click();await expect(page.locator('#greeting-name')).toHaveValue('Huda');await expect(page.locator('#document-text')).toContainText('15 October 2026');await close(page);await expect(band.locator('[data-greet]')).toBeFocused();
 await band.locator('.next-missed .next-line').first().click();await page.locator('#person-greeting').click();await expect(page.locator('#document-text')).toContainText('12 October 2026');await close(page);
 await tab(page,'birthdays');const recent=page.locator('.birthday-month.recent');
 // A week is remembered, and not a day more.
 await expect(recent.locator('h2')).toHaveText('Just passed');await expect(recent.locator('.birthday-who>bdi')).toHaveText(['Yusuf','Zayn']);await expect(recent.locator('.birthday-turns').first()).toContainText('Turned 8');await expect(recent.locator('.birthday-when')).toHaveText(['3 days ago','7 days ago']);
 await expect(page.locator('.is-today')).toHaveCount(1);await expect(birthdayOf(page,huda)).toHaveClass(/is-today/);await expect(birthdayOf(page,huda).locator('.birthday-when')).toHaveText('Today!');
 // Only today has a colour of its own. A first birthday in two weeks looks like any other.
 await expect(birthdayOf(page,layla)).toContainText('Turning 1');const painted=row=>row.evaluate(el=>[el,...el.querySelectorAll('.birthday-who *')].filter(e=>getComputedStyle(e).backgroundColor!=='rgba(0, 0, 0, 0)').length);
 expect(await painted(birthdayOf(page,huda))).toBe(1);expect(await painted(birthdayOf(page,layla))).toBe(0);
});

test('several people with the same next birthday are named together and lead to the list',async({page})=>{
 const twins=['Hasan','Husain','Zahra','Zaynab'].map((name,i)=>person(30+i,name,born(2018,10,28)));await onTheDay(page);await keep(page,[...twins,omar].reverse(),gregorian);await expect(names(page)).toHaveText(['Omar','Hasan','Husain','Zahra','Zaynab']);
 const soon=page.locator('.next-soon');await expect(soon.locator('.next-names')).toHaveText('Hasan, Husain, Zahra, Zaynab');await expect(soon).toContainText('in 13 days');await expect(soon).toContainText('Wednesday 28 October');await expect(soon).not.toContainText('Turning');await expect(page.locator('.next-line')).toHaveText([/Omar/]);
 await soon.click();await expect(page.locator('#birthday-panel')).toBeVisible();await expect(page.locator('#birthdays-tab')).toBeFocused();
 await expect(page.locator('.birthday-month').first().locator('.birthday-who>bdi')).toHaveText(['Hasan','Husain','Zahra','Zaynab']);
 // On the day itself each of the first three has a greeting.
 await page.clock.setFixedTime(new Date('2026-10-28T12:00:00+03:00'));await page.reload();await tab(page,'family');const greetings=page.locator('.next-today [data-greet]');await expect(greetings).toHaveText(['Greeting','Greeting','Greeting']);for(const [i,name] of ['Hasan','Husain','Zahra'].entries())await expect(greetings.nth(i)).toHaveAccessibleName('Greeting for '+name);
 // The name above it opens the person, as everywhere else.
 await page.locator('.next-today .next-person').nth(2).click();await expect(title(page)).toHaveText('Zahra');await close(page);await expect(page.locator('.next-today .next-person').nth(2)).toBeFocused();
 await expect(soon.locator('.next-names')).toHaveText('Omar');
 await page.locator('.next-today [data-greet]').nth(1).click();await expect(page.locator('#greeting-name')).toHaveValue('Husain');
});

test('a person is compared with everybody older, younger and born on the same day',async({page})=>{
 const hassan=person(40,'Hassan',omar.day);await keep(page,[yusuf,salma,hassan,omar,ibrahim]);
 const comparison=page.locator('#comparison'),part=heading=>comparison.locator('section').filter({has:page.getByRole('heading',{name:heading,exact:true})});
 const says=async(heading,list)=>expect(await part(heading).locator('.person-row').evaluateAll(rows=>rows.map(row=>[row.querySelector('.row-name').textContent,...[...row.querySelectorAll('.row-value,.row-more')].map(el=>el.textContent)]))).toEqual(list);
 await rowOf(page,omar).click();await expect(comparison).toBeHidden();await page.locator('#compare summary').click();await expect(comparison.locator('h3')).toHaveText(['Their ages when Omar was born','Omar’s age when they were born']);
 await says('Their ages when Omar was born',[['Ibrahim','30 years','3 months','31 years','2 months'],['Salma','25 years','7 months','26 years','4 months']]);
 await says('Omar’s age when they were born',[['Yusuf','30 years','3 months','31 years','2 months']]);await expect(comparison).toContainText('Born on the same day: Hassan.');await expect(comparison).not.toContainText('Not born yet');
 // The oldest has only younger people, and the youngest only older ones.
 for(const [who,heading] of [[ibrahim,'Ibrahim’s age when they were born'],[yusuf,'Their ages when Yusuf was born']]){await close(page);await rowOf(page,who).click();await page.locator('#compare summary').click();await expect(comparison.locator('h3')).toHaveText([heading]);await expect(comparison.locator('.person-row')).toHaveCount(4);await expect(comparison).not.toContainText('Born on the same day')}
});

test('two people are compared too, and one person alone with nobody',async({page})=>{
 const hassan=person(40,'Hassan',omar.day);await keep(page,[omar,hassan]);await rowOf(page,omar).click();await page.locator('#compare summary').click();await expect(page.locator('#comparison')).toHaveText('Born on the same day: Hassan.');
 await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(names(page)).toHaveText(['Hassan']);
 await rowOf(page,hassan).click();await expect(page.locator('.fact')).toHaveCount(2);await expect(page.locator('#compare')).toHaveCount(0);
});

test('another date shows both calendars and everybody’s age then, and changes nothing',async({page})=>{
 await onTheDay(page);await keep(page,[layla,omar,ibrahim]);const before=[page.url(),await saved(page),JSON.stringify(await device(page)),await page.locator('.page').innerText()];
 const other=page.locator('#other-date'),field=part=>page.locator('#other-'+part),ages=c=>other.locator('.person-row .age-'+c+' .row-value');
 const go=async(day,month,year)=>{await field('day').fill(day);await field('month').selectOption(month);await field('year').fill(year)};
 await page.locator('#today').click();await expect(title(page)).toHaveText('Another date');await expect(other.locator('.date-g')).toContainText('15 October 2026');await expect(other.locator('.date-h')).toContainText('4 Jumada I 1448 AH');await expect(ages('g')).toHaveText(['68 years','38 years','11 months']);
 await go('2','7','1988');await expect(other.locator('.day-weekday')).toHaveText('Saturday');await expect(other.locator('.date-h')).toContainText('18 Dhu al-Qa’dah 1408 AH');await expect(other.locator('.moon')).toBeVisible();await expect(other.locator('>div').first()).not.toContainText('ago');
 await expect(ages('g')).toHaveText(['30 years','Day of birth','Not born yet']);await expect(ages('h')).toHaveText(['31 years','Day of birth','Not born yet']);
 await go('2','7','2027');await expect(other).toContainText('in 260 days');await expect(ages('g')).toHaveText(['69 years','39 years','1 year']);
 // The other calendar shows the same day. Numbers that are no date yet stay as they were typed.
 await page.locator('#modal [data-calendar="h"]').click();for(const [part,value] of [['day','27'],['month','1'],['year','1449']])await expect(field(part)).toHaveValue(value);await expect(other.locator('.date-g')).toContainText('2 July 2027');
 await field('year').fill('');await expect(other).toContainText('2 July 2027');await page.locator('#modal [data-calendar="g"]').click();for(const [part,value] of [['day','27'],['month','1'],['year','']])await expect(field(part)).toHaveValue(value);
 await close(page);await expect(page.locator('#today')).toBeFocused();expect([page.url(),await saved(page),JSON.stringify(await device(page)),await page.locator('.page').innerText()]).toEqual(before);
 // People are again as old as they are today, and so is the window.
 await rowOf(page,omar).click();await expect(page.locator('.fact.age-g .fact-age')).toHaveText('38 years');await close(page);await page.locator('#today').click();await expect(field('year')).toHaveValue('2026');await close(page);
});

test('another date says which part is wrong and keeps what was typed',async({page})=>{
 await onTheDay(page);await keep(page,[omar]);await page.locator('#today').click();
 const error=page.locator('#other-error'),other=page.locator('#other-date'),day=page.locator('#other-day'),year=page.locator('#other-year');
 // Nothing is wrong while somebody is still typing, and nothing moves under their finger.
 const place=()=>year.evaluate(el=>[el,document.querySelector('#modal')].map(e=>{const {top,height}=e.getBoundingClientRect();return [top,height].map(Math.round)})),before=await still(page).then(place);
 await year.click();for(const typed of ['2','20','203','2030']){await page.keyboard.type(typed.at(-1));await expect(year).toHaveValue(typed);expect(await place()).toEqual(before);await expect(error).toBeEmpty();await expect(other).toContainText(typed==='2030'?'15 October 2030':'15 October 2026')}
 // Nobody can picture 1,461 days.
 await expect(other.locator('>div').first()).not.toContainText('days');
 await year.fill('1800');await expect(error).toHaveText('Enter a year from 1900 to 2174.');await expect(other).toBeHidden();await expect(day).toHaveValue('15');await expect(year).toHaveValue('1800');
 await year.fill('2000');await day.fill('32');await expect(error).toHaveText('Enter a day from 1 to 31.');await expect(day).toHaveValue('32');await expect(year).toHaveValue('2000');
 await day.fill('29');await page.locator('#other-month').selectOption('2');await expect(error).toBeEmpty();await expect(other).toBeVisible();await expect(other).toContainText('29 February 2000');
 await year.fill('2001');await expect(error).toHaveText('This date does not exist. Please check the day, month and year.');await expect(other).toBeHidden();await expect(day).toHaveValue('29');await close(page);
 await setLanguage(page,'ar');await page.locator('#today').click();await page.locator('#modal [data-calendar="h"]').click();
 await day.fill('٣١');await expect(error).toHaveText('أدخل يومًا من ١ إلى ٣٠.');await day.fill('٣٠');await year.fill('١٧٠٠');await expect(error).toHaveText('أدخل سنة من ١٣١٧ إلى ١٦٠٠.');await expect(day).toHaveValue('٣٠');
});

/* Every action has one home. */
// What somebody can press on the page, in its order. People are only counted.
const PERSON='(a person)';
const controls=page=>page.evaluate(PERSON=>[...document.querySelectorAll('button,a[href],select,input,summary')].filter(el=>el.id!=='skip-content'&&el.getClientRects().length).map(el=>{
 if(el.matches('[data-person],[data-goto]'))return PERSON;
 const words=(el.matches('select,input')?el.closest('label').querySelector('span'):el.querySelector('.day-more')??el).cloneNode(true);words.querySelectorAll('small,svg').forEach(part=>part.remove());return words.textContent.trim();
}),PERSON);
const shows=async(page,expected,people=0)=>{await expect.poll(async()=>(await controls(page)).filter(text=>text!==PERSON)).toEqual(expected);expect((await controls(page)).filter(text=>text===PERSON)).toHaveLength(people);expect(new Set(expected).size).toBe(expected.length)};
const TABS=['Kul Aam','Family','Birthdays','More'],WHICH=['Both','Gregorian','Hijri'];

test('every action has one home, and no page offers the same thing twice',async({page,browserName})=>{
 await onTheDay(page);await keep(page,[ibrahim,salma,omar],{preferences:{}});
 // Three birthdays in the band and three people in the list. Safari may clear what is
 // saved, so the reminder there also offers to install the app.
 await shows(page,[...TABS,'Share','Add','Another date',...(browserName==='webkit'?['Install app']:[]),'Send the link','Not now'],6);
 // Once the reminder has been answered it is gone.
 await page.locator('#dismiss-reminder').click();await shows(page,[...TABS,'Share','Add','Another date'],6);
 await tab(page,'birthdays');await shows(page,[...TABS,'Print','Remind me',...WHICH],6);
 await tab(page,'more');await shows(page,[...TABS,'Open a family link or copy','Save a copy','العربية','English','Install app','Help']);
 await page.locator('[data-language="ar"]').click();await expect(page.locator('#digits-preference')).toBeVisible();const arabic=await controls(page);expect(arabic).toHaveLength(12);expect(new Set(arabic).size).toBe(12);
 // The name of the app leads back to the family.
 await page.locator('[data-language="en"]').click();await page.locator('.brand').click();await expect(page.locator('#people-panel')).toBeVisible();await expect(names(page)).toHaveCount(3);
 // A person has everything in one window.
 await rowOf(page,omar).click();await expect(page.locator('#modal :is(button,summary):visible')).toHaveText(['Close','Compare with the family','Birthday greeting','Edit']);
});

test('the welcome page, the example and a shared family offer only what makes sense there',async({page})=>{
 const person=async()=>{await names(page).first().click();await expect(page.locator('#person-greeting')).toBeVisible();await expect(page.locator('#person-edit')).toHaveCount(0);await close(page)};
 await onTheDay(page);await page.goto('./');await expect(page.locator('#first-person')).toBeVisible();
 await shows(page,['Kul Aam','Family','More','العربية','Another date','Add the first person','I have a family link or copy','See an example']);
 await tab(page,'more');await shows(page,['Kul Aam','Family','More','Open a family link or copy','العربية','English','Install app','Help']);await tab(page,'family');
 // The example has one way out, on every page.
 await page.locator('#demo-button').click();await expect(names(page)).toHaveCount(6);await shows(page,[...TABS,'العربية','Another date','Add my own family'],7);await person();
 for(const place of ['birthdays','more']){await tab(page,place);await expect(page.locator('#notice button')).toHaveText(['Add my own family']);await expect(page.locator('#share-button,#add-button')).toHaveCount(2);await expect(page.locator('#share-button:visible,#add-button:visible,#data-menu:visible')).toHaveCount(0)}
 await shows(page,[...TABS,'Add my own family','العربية','English','Install app','Help']);await tab(page,'birthdays');await shows(page,[...TABS,'Print',...WHICH,'Add my own family'],(await page.locator('.birthday-row').count()));
 // It leads to the form, and whoever closes that begins at the beginning.
 await page.locator('#notice button').click();await expect(title(page)).toHaveText('Add person');await close(page);await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('#notice')).toBeHidden();
 // Somebody else's family can be kept, passed on and printed, but not changed.
 await openLink(page,[omar,guest]);await page.locator('#view-link').click();await expect(names(page)).toHaveText(['Omar','Guest']);await expect(page.locator('html')).toHaveAttribute('data-shared','');
 await shows(page,[...TABS,'العربية','Share','Another date','Keep this family','Add my own family'],3);await person();
 await tab(page,'birthdays');await shows(page,[...TABS,'Print','Remind me',...WHICH,'Keep this family','Add my own family'],4);
 await tab(page,'more');await expect(page.locator('#data-menu')).toBeHidden();
 // The name of the app leads to the first page and does not lose a family that is only looked at.
 await page.locator('.brand').click();await expect(names(page)).toHaveText(['Omar','Guest']);await expect(page.locator('#modal')).toBeHidden();
});

test('every page opens at its top',async({page})=>{
 // On a phone the tabs are always at hand, also far down in a long list.
 await page.setViewportSize({width:393,height:851});await keep(page,crowd(60));const low=()=>page.evaluate(()=>scrollTo(0,document.body.scrollHeight)),y=()=>page.evaluate(()=>scrollY);
 for(const place of ['birthdays','more','family']){await low();if(place!=='family')await expect.poll(y).toBeGreaterThan(0);await tab(page,place);await expect.poll(y).toBe(0)}
});

test('one place says where the family is saved, and it is always true',async({page})=>{
 const status=page.locator('#data-status'),says=async text=>{await tab(page,'more');await expect(status).toBeVisible();await expect(status).toHaveText(text);await tab(page,'family');await expect(status).toBeHidden()};
 // About the example and a shared family the notice says it, on every page. Whose family it is
 // stands in the title of the first page, and is not said twice there.
 const told=async(whose,text)=>{await tab(page,'more');await expect(page.locator('#notice-text')).toHaveText(whose+' '+text);await expect(status).toBeEmpty();await tab(page,'family');await expect(page.locator('#notice-text')).toHaveText(text)};
 await page.goto('./');await says('No account needed. Everything stays on your device.');
 await page.locator('#demo-button').click();await told('This is an example family.','These people are not saved.');
 await openLink(page,[guest]);await page.locator('#view-link').click();await told('You are viewing a family someone shared.','This family is not saved on this device.');
 await page.locator('#return-family').click();await addPerson(page,'Omar');await says('Saved on this device only. Nothing is stored online.');await expect(page.locator('body')).not.toContainText('Saved on this device only.',{useInnerText:true});
 await page.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});
 await addPerson(page,'Amina');await says('Your family is not saved on this device. Save a copy before closing.');
 await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet});await addPerson(page,'Huda');await says('Saved on this device only. Nothing is stored online.');expect(await savedPeople(page)).toHaveLength(3);
});

/* Families of others. */
test('a shared link is never saved silently, and the example cannot leak into it',async({page})=>{
 await page.goto('./');await page.locator('#demo-button').click();await expect(names(page)).toHaveCount(6);
 await openLink(page,[omar,guest]);await expect(page.locator('.merge-person')).toHaveCount(2);await expect(page.locator('#modal-body')).toContainText('Nothing is saved until you choose.');
 await page.locator('#view-link').click();await expect(names(page)).toHaveText(['Omar','Guest']);expect(await saved(page)).toBeNull();
 // Loading the page again asks again.
 await page.reload();await expect(title(page)).toHaveText('Open a shared family');expect(await saved(page)).toBeNull();
 await page.locator('#view-link').click();await page.locator('#notice button').filter({hasText:'Keep this family'}).click();expect(await saved(page)).toBeNull();await page.locator('#confirm-merge').click();
 await expect(page.locator('#toast-text')).toHaveText('Family saved.');await expect(page.locator('#add-button')).toBeVisible();await expect(page.locator('#notice')).toBeHidden();expect(await savedPeople(page)).toEqual([omar,guest]);
});

test('looking at a shared family leads safely back to the own one, as it was left',async({page})=>{
 const family=[omar,amina,...crowd(11)];await keep(page,family);const link=page.url(),search=page.locator('#family-search');await search.fill('Omar');await expect(names(page)).toHaveCount(1);
 await openLink(page,[guest]);await page.locator('#view-link').click();await expect(names(page)).toHaveText(['Guest']);await expect(search).toBeHidden();const shared=page.url();
 // Messages that follow within a moment are spoken together, so wait until this one was heard,
 // alone or after the one with which the page begins.
 await expect(said(page)).toHaveText([/Your own family has not changed\.$/]);
 // Changing one's mind about adding them changes nothing.
 await page.locator('#notice button').filter({hasText:'Add to my family'}).click();await page.locator('#close-modal').click();await expect(names(page)).toHaveText(['Guest']);
 // When the own family cannot be read, nobody is shown an empty one.
 await page.evaluate(()=>{window.originalGet=Storage.prototype.getItem;Storage.prototype.getItem=function(key){if(key.startsWith('kin.family.'))throw new DOMException('Blocked','SecurityError');return window.originalGet.call(this,key)}});
 await page.locator('#return-family').click();await expect(page.locator('#toast-text')).toHaveText('The family saved on this device could not be opened. Try again.');await expect(said(page)).toHaveText(['The family saved on this device could not be opened. Try again.']);await expect(names(page)).toHaveText(['Guest']);expect(page.url()).toBe(shared);
 await page.evaluate(()=>{Storage.prototype.getItem=window.originalGet});await page.locator('#return-family').click();
 await expect(names(page)).toHaveText(['Omar']);await expect(search).toHaveValue('Omar');await expect(page.locator('#page-title')).toBeFocused();await expect(page.locator('html')).not.toHaveAttribute('data-shared');expect(page.url()).toBe(link);expect(await savedPeople(page)).toEqual(family);
});

test('only a family that has just arrived can also be looked at first',async({page})=>{
 const offered=page.locator('#modal button:visible');await keep(page,[omar]);
 await openLink(page,[guest]);await expect(offered).toHaveText(['Close','Add to my family','View only']);await page.locator('#view-link').click();await expect(names(page)).toHaveText(['Guest']);
 await page.locator('#notice button').filter({hasText:'Add to my family'}).click();await expect(offered).toHaveText(['Close','Add to my family']);await close(page);
 // Another link is another family, also while this one is on the screen.
 await openLink(page,[noor,guest]);await expect(offered).toHaveText(['Close','Add to my family','View only']);await page.locator('#view-link').click();await expect(names(page)).toHaveText(['Guest','Noor']);await page.locator('#return-family').click();
 // Where nobody is new there is nothing to decide.
 await openLink(page,[person(99,'Omar',omar.day)]);await expect(page.locator('#modal-body')).toHaveText('Nothing new here. Your family already has everyone in it.');await expect(offered).toHaveText(['Close']);
});

test('reminders for a shared family leave the marks of the own one alone',async({page})=>{
 const due=page.locator('#reminder-due');await onTheDay(page);await keep(page,[omar,amina]);await tab(page,'birthdays');await page.locator('#ics-open').click();await download(page,'#download-calendar');await close(page);await expect(due).toBeHidden();
 await tab(page,'family');await addPerson(page,'Huda');await tab(page,'birthdays');await expect(due).toContainText('New or changed since you last added reminders: Huda.');const marks=(await device(page)).preferences.reminded;
 await openLink(page,[guest]);await page.locator('#view-link').click();await tab(page,'birthdays');await expect(due).toBeHidden();
 await birthdays(page).last().click();await expect(page.locator('#person-edit')).toHaveCount(0);await close(page);await expect(birthdays(page).last()).toBeFocused();
 await page.locator('#ics-open').click();await expect(page.locator('#calendar-before')).toHaveCount(0);expect(await download(page,'#download-calendar')).toContain('SUMMARY:Guest');await close(page);expect((await device(page)).preferences.reminded).toEqual(marks);
 // Back at home Huda is still missing, and only she is ticked in the window.
 await page.locator('#return-family').click();await expect(due).toContainText('Huda');await page.locator('#remind-late').click();await expect(page.locator('.selection-count')).toHaveText('1 of 3 people');
});

test('a first shared family can be kept in part, looked at, or left',async({page,baseURL})=>{
 await store(page,null);await expect(page.locator('#first-person')).toBeVisible();await page.goto('about:blank');await page.goto(baseURL+encode([omar,guest]));
 await expect(title(page)).toHaveText('Open a shared family');await expect(page.locator('#modal-body')).not.toContainText('Already in your family');
 const people=page.locator('.merge-person'),keepThem=page.locator('#confirm-merge');for(const box of await people.all())await box.uncheck();await expect(keepThem).toBeDisabled();
 // Leaving is told, with a way to change one's mind.
 await page.locator('#close-modal').click();await expect(page.locator('#notice')).toContainText('The shared family was not saved.');await expect(page.locator('#first-person')).toBeVisible();
 await page.locator('#notice button').filter({hasText:'Open it again'}).click();await page.locator('#view-link').click();await expect(names(page)).toHaveCount(2);
 await page.locator('#return-family').click();await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('#notice')).toBeHidden();expect(new URL(page.url()).hash).toBe('');expect(await saved(page)).toBeNull();
 await openLink(page,[omar,guest]);await people.first().uncheck();await keepThem.click();await expect(names(page)).toHaveText(['Guest']);expect(await savedPeople(page)).toEqual([guest]);
});

/* Entering, saving and messages. */
test('whoever gets a family link first can read it in the other language at once',async({page})=>{
 const other=page.locator('#other-language'),html=page.locator('html');
 await page.goto('./'+encode([ibrahim,amina]));await expect(title(page)).toHaveText('Open a shared family');await expect(other).toHaveText('العربية');await other.click();
 await expect(title(page)).toHaveText('فتح عائلة وصلتك');await expect(title(page)).toBeFocused();await expect(html).toHaveAttribute('dir','rtl');await expect(other).toHaveText('English');
 // It is still the same question, with the answers given so far, and the next one keeps the language.
 const left=page.locator('.merge-person[value="'+amina.id+'"]'),all=page.locator('.merge-person');await left.uncheck();await other.click();await expect(title(page)).toHaveText('Open a shared family');await expect(left).not.toBeChecked();
 await all.first().uncheck();await expect(page.locator('#confirm-merge')).toBeDisabled();await page.waitForTimeout(600);await other.click();await expect(title(page)).toHaveText('فتح عائلة وصلتك');await expect(page.locator('#confirm-merge')).toBeDisabled();
 for(const box of await all.all())await expect(box).not.toBeChecked();await page.locator('.merge-person[value="'+ibrahim.id+'"]').check();await page.locator('#confirm-merge').click();await expect(names(page)).toHaveText(['Ibrahim']);await page.reload();await expect(names(page)).toHaveCount(1);await expect(html).toHaveAttribute('lang','ar');
 // Whoever has a family here has also found the language.
 await openLink(page,[guest]);await expect(page.locator('#confirm-merge')).toBeVisible();await expect(other).toHaveCount(0);
});

test('the calendar used last is ready for the next person, and nobody else changes',async({page})=>{
 await keep(page,[amina]);await page.locator('#add-button').click();await expect(page.locator('[data-calendar="g"]')).toHaveAttribute('aria-pressed','true');
 await fillPerson(page,'Noor',{day:'1',month:'9',year:'1420',calendar:'h'});await page.locator('#save-person').click();await expect(names(page)).toHaveText(['Amina','Noor']);await page.reload();
 await page.locator('#add-button').click();await expect(page.locator('[data-calendar="h"]')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#birth-year')).toHaveValue('');await close(page);
 await edit(page,amina);await expect(page.locator('[data-calendar="g"]')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#birth-year')).toHaveValue('1991');expect((await savedPeople(page))[0]).toEqual(amina);
});

test('Enter after the name goes on to the date, and saves when nothing is missing',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();const name=page.locator('#person-name'),day=page.locator('#birth-day'),error=page.locator('#form-error');
 await name.press('Enter');await expect(error).toHaveText('Please enter a name.');
 await name.fill('Layla');await name.press('Enter');await expect(day).toBeFocused();await expect(error).toBeEmpty();
 // Whoever has begun with the date is told what is still missing.
 await day.fill('7');await name.press('Enter');await expect(error).toHaveText('Choose a month.');
 await fillPerson(page,'Layla');await name.press('Enter');await expect(names(page)).toHaveText(['Layla']);expect(await savedPeople(page)).toHaveLength(1);
});

test('a number that is typed into a date replaces the one before',async({page})=>{
 await keep(page,[amina]);await edit(page,amina);const day=page.locator('#birth-day'),year=page.locator('#birth-year'),marked=field=>field.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd));
 // People tap the field and type. They do not delete the old number first.
 for(const [field,typed] of [[day,'3'],[year,'1978']]){await field.click();await expect.poll(()=>marked(field)).toBe(await field.inputValue());await page.keyboard.type(typed);await expect(field).toHaveValue(typed)}
 // That was the wrong year. The field is full, and still another tap and the right one are enough.
 await year.click();await expect.poll(()=>marked(year)).toBe('1978');await page.keyboard.type('1989');await expect(year).toHaveValue('1989');
 // Whoever marks one digit changes only that one.
 await year.evaluate(el=>{el.setSelectionRange(3,4);el.click()});expect(await marked(year)).toBe('9');await page.keyboard.type('8');await expect(year).toHaveValue('1988');
 await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();expect(await savedPeople(page)).toEqual([{...amina,day:born(1988,4,3)}]);
 // Whoever types at once loses no digit, also when the device is slow to select.
 await page.locator('#add-button').click();await year.evaluate(el=>{el.focus();document.execCommand('insertText',false,'1')});await page.keyboard.type('990');await expect(year).toHaveValue('1990');
});

test('what is wrong stands directly below its field, in view on a small phone and with large text',async({page})=>{
 await page.setViewportSize({width:360,height:640});await keep(page,[amina]);
 const told=async(field,text)=>{
  await expect(page.locator('#form-error')).toHaveText(text);await expect(page.locator(field)).toBeFocused();await expect(page.locator(field)).toHaveAttribute('aria-invalid','true');
  await expect.poll(()=>page.evaluate(field=>{
   const box=el=>el.getBoundingClientRect(),line=box(document.querySelector('#form-error')),row=box(document.querySelector(field).closest('.form-field,.date-fields')),on=document.elementFromPoint(line.left+4,(line.top+line.bottom)/2);
   return line.top>=row.bottom&&line.top-row.bottom<line.height&&on?.id==='form-error';
  },field)).toBe(true);
 };
 for(const [language,size] of [['en','100%'],['en','150%'],['ar','100%'],['ar','150%'],['ar','200%'],['en','200%']]){
  const arabic=language==='ar';await setLanguage(page,language);await largeText(page,size);await page.locator('#add-button').click();
  await page.locator('#save-person').click();await told('#person-name',arabic?'يرجى إدخال الاسم.':'Please enter a name.');
  await fillPerson(page,'Amina',{day:'31',month:'2'});await page.locator('#save-person').click();await told('#birth-day',arabic?'هذا التاريخ غير موجود. تحقق من اليوم والشهر والسنة.':'This date does not exist. Please check the day, month and year.');
  await fillPerson(page,'Amina');await page.locator('#save-person').click();await told('#person-name',arabic?'هذا الفرد موجود بالفعل في عائلتك.':'This person is already in your family.');
  // The line is gone as soon as somebody corrects it.
  await page.locator('#person-name').fill('Omar');await expect(page.locator('#form-error')).toBeEmpty();await expect(page.locator('[aria-invalid]')).toHaveCount(0);
  page.once('dialog',question=>question.accept());await close(page);await expect(page.locator('#modal')).toBeHidden();
 }
});

test('a save that failed is told until it is tried again or dismissed',async({page})=>{
 await page.clock.install();await keep(page,[amina]);const locks=value=>page.evaluate(works=>Object.defineProperty(navigator,'locks',{configurable:true,value:works?undefined:{request:()=>Promise.reject(new Error('Unavailable'))}}),value);
 const feedback=page.locator('#dialog-feedback'),fail=async name=>{await page.locator('#add-button').click();await fillPerson(page,name);await locks(false);await page.locator('#save-person').click();await expect(feedback).toHaveText('Could not save right now. Try again or copy your current family link.');await page.clock.runFor(400);await expect(page.locator('#modal .said')).toHaveText('Could not save right now. Try again or copy your current family link.')};
 await fail('Omar');await page.clock.runFor(60000);await expect(feedback).toBeVisible();await expect(page.locator('#person-name')).toHaveValue('Omar');expect(await savedPeople(page)).toEqual([amina]);
 await locks(true);await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();await expect(names(page)).toHaveText(['Amina','Omar']);await expect(page.locator('#toast-text')).toHaveText('Saved.');
 // Whoever gives up still sees it on the page, where it is not read out once more.
 await fail('Huda');await page.clock.runFor(11000);await expect(said(page)).toHaveCount(0);page.once('dialog',dialog=>dialog.accept());await close(page);await page.clock.runFor(60000);await expect(page.locator('#toast')).toBeVisible();await expect(page.locator('#toast')).not.toHaveAttribute('role');await expect(said(page)).toHaveCount(0);
 await page.locator('#toast-dismiss').click();await expect(page.locator('#toast')).toBeHidden();await expect(names(page)).toHaveCount(2);
});

test('a message appears inside the window that is open',async({page})=>{
 await watchClipboard(page);await keep(page,[amina,omar]);const feedback=page.locator('#modal #dialog-feedback');
 await page.locator('#share-button').click();await page.locator('#copy-share').click();await expect(feedback).toHaveText('Link copied. Paste it into a message.');await expect(feedback).not.toHaveAttribute('role');await expect(feedback).toBeInViewport();
 await close(page);await rowOf(page,amina).click();await expect(feedback).toHaveCount(0);await page.locator('#person-greeting').click();await page.locator('#copy-greeting').click();await expect(feedback).toHaveText('Copied.');await expect(feedback).toBeInViewport();
 expect(await page.evaluate(()=>window.copied.at(-1))).toBe('Happy birthday, Amina!');
});

test('a message behind a window waits until somebody can read and answer it',async({page})=>{
 await page.clock.install();await keep(page,[amina,omar]);const box=page.locator('#toast');
 await edit(page,omar);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(box).toBeVisible();
 await rowOf(page,amina).click();await expect(title(page)).toHaveText('Amina');await expect(box).toBeHidden();await page.clock.runFor(60000);
 await close(page);await expect(box).toBeVisible();await page.locator('#toast-action').click();await expect(names(page)).toHaveCount(2);
 // What needs no answer goes by itself, so there is no button for that.
 await expect(page.locator('#toast-text')).toHaveText('Removal undone.');await expect(page.locator('#toast button:visible')).toHaveCount(0);await page.mouse.move(5,5);await page.clock.runFor(60000);await expect(box).toBeHidden();
});

test('every window leads back to where it was opened',async({page})=>{
 const visit=async(opener,heading,leave=close)=>{await page.locator(opener).click();await expect(title(page)).toHaveText(heading);await leave(page);await expect(page.locator('#modal')).toBeHidden();await expect(page.locator(opener)).toBeFocused()};
 const escape=()=>page.keyboard.press('Escape'),row='.person-row[data-person="'+omar.id+'"]';
 await page.goto('./');await visit('#first-person','Add person');await visit('#have-link','Open a family link or copy',escape);
 await keep(page,[omar,amina]);await visit('#today','Another date',escape);await visit('#add-button','Add person',escape);await visit('#share-button','Share family');await visit(row,'Omar',escape);
 // A window that was reached through another one leads to the same place.
 await visit(row,'Omar',async()=>{await page.locator('#person-edit').click();await expect(title(page)).toHaveText('Edit person');await close(page)});
 await visit(row,'Omar',async()=>{await page.locator('#person-greeting').click();await expect(title(page)).toHaveText('Birthday greeting');await escape()});
 await tab(page,'birthdays');await visit('#print-open','Print a calendar');await visit('#ics-open','Birthday reminders',escape);
 await tab(page,'more');await visit('#import-button','Open a family link or copy');await visit('#about-button','Help',escape);await visit('#install-button','Install app');
 // A press beside a window closes it like the cross does.
 await visit('#about-button','Help',async()=>{await still(page);await page.mouse.click(5,5)});
});

/* Without a mouse, or without seeing the screen. */
const said=page=>page.locator('.said').filter({hasText:/./});
const press=async(page,selector)=>{const button=page.locator(selector).first();await button.focus();await page.keyboard.press('Enter')};

test('after a button that goes away the keyboard goes on from its place',async({page})=>{
 const title=page.locator('#page-title');
 // Another family begins at its title. Whoever holds Enter a little too long presses nothing else.
 await page.goto('./');await press(page,'#demo-button');await expect(title).toBeFocused();await expect(title).toHaveText('Example family');await page.keyboard.press('Enter');await page.keyboard.press('Enter');await expect(page.locator('#modal')).toBeHidden();await expect(names(page)).toHaveCount(6);
 await page.keyboard.press('Tab');await expect(page.locator('#today')).toBeFocused();
 await keep(page,[omar,amina,salma]);await openLink(page,[guest]);await press(page,'#view-link');await expect(title).toBeFocused();await expect(title).toHaveText('Shared family');await expect(title).toBeInViewport();
 await press(page,'#return-family');await expect(names(page)).toHaveCount(3);await expect(title).toBeFocused();
 // What is before and after a note is still one step away when the note is gone.
 await press(page,'#dismiss-reminder');await expect(page.locator('#backup-reminder')).toBeHidden();await page.keyboard.press('Shift+Tab');await expect(rowOf(page,amina)).toBeFocused();
 await tab(page,'birthdays');await page.locator('#ics-open').click();await download(page,'#download-calendar');await close(page);await tab(page,'family');await addPerson(page,'Huda');await tab(page,'birthdays');
 await press(page,'#leave-late');await expect(page.locator('#reminder-due')).toBeHidden();await page.keyboard.press('Tab');await expect(birthdays(page).first()).toBeFocused();
 await tab(page,'family');await page.evaluate(()=>{location.hash='#k1rDAMAGED'});await expect(page.locator('#notice button')).toHaveText('Dismiss');await press(page,'#notice button');await expect(page.locator('#notice')).toBeHidden();await page.keyboard.press('Tab');await expect(names(page).first().locator('xpath=ancestor::button')).toBeFocused();
 // A button that rests while a file is made has the keyboard again afterwards.
 await rowOf(page,omar).click();await page.locator('#person-greeting').click();await expect(page.locator('#save-image')).toBeEnabled();
 for(const [button,opener] of [['#save-image'],['#save-pdf','#print-open']]){
  if(opener){await close(page);await tab(page,'birthdays');await page.locator(opener).click();await expect(page.locator(button)).toBeEnabled()}
  const file=page.waitForEvent('download');await press(page,button);await file;await expect(page.locator(button)).toBeEnabled();await expect(page.locator(button)).toBeFocused();
 }
 // Whoever holds Enter on "Next" stops at the last page, and does not begin again.
 await page.locator('#print-layout').selectOption('monthly');const count=page.locator('#page-count');await expect(count).toHaveText('Page 1 of 12');
 for(const [button,last] of [['#next-page','Page 12 of 12'],['#previous-page','Page 1 of 12']]){await page.locator(button).focus();for(let n=0;n<14;n++)await page.keyboard.press('Enter');await expect(count).toHaveText(last);await expect(page.locator(button)).toBeDisabled();await expect(page.locator(button)).toBeFocused()}
});

test('what is drawn anew keeps the keyboard, and Undo leads to whoever is back',async({page})=>{
 await keep(page,[omar,amina,salma]);const other=await page.context().newPage();await other.goto('./');await expect(names(other)).toHaveCount(3);
 await rowOf(page,amina).focus();await addPerson(other,'Huda');await expect(names(page)).toHaveCount(4);await expect(rowOf(page,amina)).toBeFocused();
 await page.locator('#send-link').focus();await addPerson(other,'Idris',{year:'1985'});await expect(names(page)).toHaveCount(5);await expect(page.locator('#send-link')).toBeFocused();await other.close();
 const remove=async()=>{await press(page,'.person-row[data-person="'+amina.id+'"]');await press(page,'#person-edit');await press(page,'#remove-person');await press(page,'#confirm-remove');await expect(names(page)).toHaveCount(4)},undo=page.locator('#toast-action');
 await remove();await expect(undo).toBeFocused();await expect(undo).toHaveText('Undo');await page.keyboard.press('Enter');await expect(names(page)).toHaveCount(5);await expect(rowOf(page,amina)).toBeFocused();await expect(rowOf(page,amina)).toBeInViewport({ratio:1});
 // The message may lie over what somebody wants to see. Escape puts it away.
 await remove();await expect(undo).toBeFocused();await page.keyboard.press('Escape');await expect(page.locator('#toast')).toBeHidden();await expect(names(page)).toHaveCount(4);
 // A note that comes once more while somebody is on its button.
 const eraser=await page.context().newPage(),again=page.locator('#notice button').first(),erase=()=>eraser.evaluate(()=>{localStorage.setItem('something','1');localStorage.clear()});
 await eraser.goto('./');await erase();await expect(again).toBeVisible();await again.focus();await again.evaluate(el=>{el.old=true});
 await erase();await expect.poll(()=>again.evaluate(el=>!el.old)).toBe(true);await expect(again).toBeFocused();
});

test('whoever cannot see the screen hears what happens, once',async({page})=>{
 await onTheDay(page);await watchClipboard(page);
 // It is all said in one place on the page and one in every window. Both are there from the beginning and
 // empty, or a screen reader says nothing. Nothing else speaks at the same time.
 const quiet=async()=>{await expect(page.locator('.said')).toHaveCount(2);await expect(said(page)).toHaveCount(0)},hears=async text=>{await expect(said(page)).toHaveText([text]);await expect(said(page)).toHaveAttribute('aria-live','polite');expect(await page.locator('#toast[role],#notice[role],#dialog-feedback[role]').count()).toBe(0)};
 await page.goto('./');await quiet();await page.evaluate(()=>document.querySelectorAll('.said').forEach(el=>{el.same=true}));
 await page.locator('#demo-button').click();await hears('These people are not saved.');
 await expect(page.locator('#notice button')).toHaveAccessibleDescription('These people are not saved.');
 await page.locator('#notice button').click();await quiet();await fillPerson(page,'Omar');await page.locator('#save-person').click();await hears('Saved.');
 await names(page).first().click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await hears('Person removed.');
 await page.locator('#toast-action').click();await hears('Removal undone.');
 await page.locator('#share-button').click();await page.locator('#copy-share').click();await hears('Link copied. Paste it into a message.');await expect(page.locator('#modal .said')).toHaveText(/copied/);
 // The next window does not begin with what was said in the last one.
 await close(page);await names(page).first().click();await expect(page.locator('#modal')).toBeVisible();expect(await page.locator('#modal .said').textContent()).toBe('');await close(page);
 await openLink(page,[guest]);await page.locator('#view-link').click();await hears('Your own family has not changed.');
 await tab(page,'birthdays');await page.locator('[data-birthdays="h"]').click();await hears('1 birthday');await page.locator('[data-birthdays="both"]').click();await hears('2 birthdays');await tab(page,'family');
 expect(await page.locator('.said').evaluateAll(all=>all.map(el=>el.same))).toEqual([true,true]);
 // That a message has a button is said as well, unless the keyboard is on it already, as after "Remove person".
 await page.locator('#notice button').first().click();await page.locator('#confirm-merge').click();await hears('Saved. Added: 1. Undo.');
 // Two things at the same moment are both said: here an old bookmark, on the first visit since the app has its name.
 await keep(page,[omar,amina]);await addPerson(page,'Huda');await page.evaluate(()=>{const key='kin.device.v1:'+location.pathname,device=JSON.parse(localStorage.getItem(key));device.preferences.renamed=false;localStorage.setItem(key,JSON.stringify(device))});
 await page.goto('./icon.svg');await page.goto('./'+encode([omar,amina]));await expect(said(page)).toHaveText(/You have opened this link before\..* Open it\. This app used to be called Kin\./);
});

// Everything that is said from now on.
const listen=page=>page.evaluate(()=>{window.heard=[];for(const line of document.querySelectorAll('.said'))new MutationObserver(()=>{if(line.textContent)window.heard.push(line.textContent)}).observe(line,{childList:true})});
const heard=page=>page.evaluate(()=>window.heard);

test('when a message goes, the keyboard is still somewhere on the screen',async({page})=>{
 await page.clock.install();await watchClipboard(page);await keep(page,crowd(14));const toast=page.locator('#toast'),undo=page.locator('#toast-action'),rows=page.locator('.person-row');
 const somewhere=()=>expect.poll(()=>page.evaluate(()=>{const el=document.activeElement,{top,bottom}=el.getBoundingClientRect();return el.matches('.page button')&&top<innerHeight&&bottom>0?'on the screen':el.outerHTML.slice(0,80)})).toBe('on the screen');
 const remove=async()=>{const left=await rows.count()-1;await rows.last().click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(rows).toHaveCount(left);await expect(undo).toBeFocused()};
 await remove();await page.keyboard.press('Escape');await expect(toast).toBeHidden();await somewhere();
 await remove();await press(page,'#toast-dismiss');await expect(toast).toBeHidden();await somewhere();
 // Nobody is led away from what they are reading when it goes by itself.
 await remove();await page.clock.runFor(21000);await expect(toast).toBeHidden();await page.clock.runFor(1000);expect(await page.evaluate(()=>document.activeElement.matches('.page *'))).toBe(false);
 // Whoever has only looked at the message goes on from where they were.
 await openLink(page,[guest]);await page.locator('#confirm-merge').click();await expect(page.locator('#toast-text')).toHaveText('Saved. Added: 1.');await rows.nth(3).focus();await undo.focus();await page.keyboard.press('Escape');await expect(toast).toBeHidden();await expect(rows.nth(3)).toBeFocused();
 // What a message offers is done, and leads nowhere else.
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});await addPerson(page,'Karim');await expect(undo).toHaveText('Copy family link');await rows.nth(2).focus();
 await press(page,'#toast-action');await expect(page.locator('#toast-text')).toHaveText('Link copied. Keep it somewhere safe.');await expect(rows.nth(2)).toBeFocused();
});

test('what is wrong is read with its own field, and again as long as it stays wrong',async({page})=>{
 await keep(page,[omar,amina],{preferences:{}});await listen(page);const wrong=page.locator('#modal [aria-invalid=true]');
 // The fields with an explanation that is not empty.
 const explained=()=>page.locator('#modal [aria-describedby$="error"]').evaluateAll(all=>all.filter(el=>document.getElementById(el.getAttribute('aria-describedby')).textContent).map(el=>el.id));
 const only=async(field,text)=>{await expect(wrong).toHaveCount(1);await expect(wrong).toHaveAttribute('id',field);await expect.poll(explained).toEqual([field]);await expect(wrong).toHaveAccessibleDescription(text);if(field!=='other-day')await expect(wrong).toBeFocused()};
 const times=async(text,count)=>{const said=async()=>(await heard(page)).filter(line=>line===text).length;await expect.poll(said).toBe(count);await page.waitForTimeout(700);expect(await said()).toBe(count)};
 await page.locator('#add-button').click();expect(await explained()).toEqual([]);
 // The keyboard is in the field already, so that nothing would be read when it stays there.
 for(const count of [1,2]){await page.keyboard.press('Enter');await only('person-name','Please enter a name.');await times('Please enter a name.',count)}
 const never='This date does not exist. Please check the day, month and year.';await fillPerson(page,'Huda',{day:'31',month:'2'});await expect(wrong).toHaveCount(0);await page.locator('#save-person').click();await only('birth-day',never);
 await times(never,0);await page.locator('#birth-day').press('Enter');await times(never,1);await expect(page.locator('#person-name')).toHaveAccessibleDescription('');
 page.once('dialog',question=>question.accept());await close(page);
 await page.locator('#today').click();await page.locator('#other-day').fill('31');await page.locator('#other-month').selectOption('2');await only('other-day',never);await times(never,2);await page.locator('#other-day').fill('3');await expect(wrong).toHaveCount(0);await close(page);
 // A link and a file that are not a family.
 await tab(page,'more');await page.locator('#import-button').click();await page.locator('#review-import').click();await only('import-url','Paste the whole family link.');await page.locator('#import-url').fill('x');await expect(wrong).toHaveCount(0);await page.locator('#review-import').click();await only('import-url','Paste the whole family link.');
 const file=name=>({name,mimeType:'application/json',buffer:Buffer.from('nothing')});await page.locator('#backup-file').focus();
 for(const name of ['one.json','one.json','two.json']){await page.locator('#backup-file').setInputFiles(file(name));await only('backup-file','This file is not a copy of a family.');await expect(page.locator('#import-url')).toHaveAccessibleDescription('')}
});

test('what stands there already is not said again',async({page})=>{
 await page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError')}});await page.goto('./');await expect(page.locator('#first-person')).toBeVisible();await listen(page);
 // The example says what it is, but not again after every press in "More".
 await page.locator('#demo-button').click();await expect.poll(()=>heard(page)).toEqual(['These people are not saved.']);await tab(page,'more');
 for(const choice of ['[data-language="ar"]','[data-digits="latn"]','[data-digits="arab"]','[data-language="en"]'])await page.locator(choice).click();await page.waitForTimeout(700);expect(await heard(page)).toHaveLength(1);
 await tab(page,'family');await page.locator('#notice button').click();await close(page);
 // Neither does a browser that cannot save, after every save.
 const last=async(name,about)=>{const before=(await heard(page)).length;await addPerson(page,name);await expect.poll(async()=>(await heard(page)).length).toBe(before+1);expect((await heard(page)).at(-1)).toMatch(about)};
 await last('Omar',/^This browser is not saving on this device\. Your family is only in this link, .* Not saved on this device\. .* Copy family link\.$/);
 await last('Amina',/^Not saved on this device\. Copy your family link to keep this change\. Copy family link\.$/);
});

test('a message comes and goes without moving anything, also for whoever uses the keyboard now and then',async({page})=>{
 await page.clock.install();await keep(page,crowd(14));const rows=page.locator('.person-row'),last=rows.last(),toast=page.locator('#toast'),top=()=>last.evaluate(el=>Math.round(el.getBoundingClientRect().top));
 await rows.nth(2).click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(rows).toHaveCount(13);await expect(toast).toBeVisible();
 // The page has room below the last person now. It was taken away again in the moment of a press, which then hit somebody else.
 await page.keyboard.press('Tab');await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));const before=await top(),{x,y,width,height}=await last.boundingBox();
 await page.mouse.move(x+width/2,y+height/2);await page.mouse.down();expect(await top()).toBe(before);await page.mouse.up();await expect(title(page)).toHaveText(await names(page).last().textContent());await close(page);
 await expect(toast).toBeVisible();const still=await top();await page.clock.runFor(21000);await expect(toast).toBeHidden();expect(await top()).toBe(still);
 // Here it comes while somebody only uses the keyboard.
 await last.focus();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab');await expect(last).toBeFocused();const here=await top();
 await page.keyboard.press('Enter');await press(page,'#person-edit');await page.locator('#person-name').fill('Zaid');await page.keyboard.press('Enter');await expect(toast).toContainText('Saved.');await expect(last).toBeFocused();await expect(names(page).last()).toHaveText('Zaid');expect(await top()).toBe(here);
});

test('the keyboard gets its place back once, however late the browser tells that a window has closed',async({page})=>{
 await keep(page,crowd(14));const rows=page.locator('.person-row');await rows.nth(1).click();await close(page);await expect(page.locator('#modal')).toBeHidden();await expect(rows.nth(1)).toBeFocused();
 await rows.last().focus();const place=await page.evaluate(()=>scrollY);expect(place).toBeGreaterThan(0);await page.locator('#modal').evaluate(el=>{el.dispatchEvent(new Event('close'))});
 await expect(rows.last()).toBeFocused();expect(await page.evaluate(()=>scrollY)).toBe(place);
 // When the browser closes a window by itself, that is how the app hears of it.
 await rows.last().click();await expect(title(page)).toBeFocused();await page.locator('#modal').evaluate(el=>el.close());await expect(rows.last()).toBeFocused();
});

test('a second damaged link is told like the first one',async({page})=>{
 await keep(page,[amina],{preferences:{}});await listen(page);
 for(const [i,link] of ['#k1zAAAA','#k1zBBBB'].entries()){await page.evaluate(link=>{location.hash=link},link);await expect.poll(async()=>(await heard(page)).length).toBe(i+1)}
 const all=await heard(page);expect(all[0]).toContain('Your saved family has not changed.');expect(all[1]).toBe(all[0]);
});

test('whoever cannot see the screen hears in a window what changes in it, and nothing that is not true',async({page})=>{
 await onTheDay(page);await keep(page,[omar,amina]);
 const lives=async(selector,text)=>{const place=page.locator(selector);await expect(place).toHaveAttribute('aria-live','polite');await expect(place).toHaveAttribute('aria-atomic','true');if(text!==undefined)await expect(place).toHaveText(text)};
 // An untouched form has nothing wrong in it yet.
 await page.locator('#add-button').click();await expect(page.locator('#person-form :invalid')).toHaveCount(0);await expect(page.locator('#person-form [aria-invalid]')).toHaveCount(0);await expect(page.locator('#person-form [aria-required="true"]')).toHaveCount(4);
 await expect(page.getByRole('group',{name:'Birth date'})).toHaveCount(1);await lives('#date-preview','');await fillPerson(page,'Salma');await lives('#date-preview',/^Thursday\s·\s3 Shawwal 1411\sAH\s*Age: 35 years$/);
 // The name field is where somebody goes on, and it says who has just been saved.
 await page.locator('#save-another').click();await expect(page.locator('#person-name')).toBeFocused();await expect(page.locator('#person-name')).toHaveAccessibleDescription('Salma is saved. Who is next?');await close(page);
 // Another date tells the whole day in one sentence, once nobody types any more, and nothing before
 // somebody has chosen one. The ages of everybody would be too much, and can be read below it.
 const told=page.locator('#modal .said');await page.evaluate(()=>{window.heard=[];new MutationObserver(()=>{const text=document.querySelector('#modal .said').textContent;if(text)window.heard.push(text)}).observe(document.querySelector('#modal .said'),{childList:true})});
 await page.locator('#today').click();await expect(page.locator('#other-date')).toContainText('15 October 2026');await page.waitForTimeout(1200);await page.locator('#other-day').fill('');await page.locator('#other-day').pressSequentially('12');
 await expect(told).toHaveText(/^Monday, 12 October 2026, 1 Jumada I 1448\sAH, 3 days ago$/);await expect(page.locator('#other-date')).toContainText('Omar');
 // A year is only one when all of it is there, and what is wrong is said instead of a day.
 await page.locator('#other-year').fill('');await page.locator('#other-year').pressSequentially('1990');await expect(told).toHaveText(/^Friday, 12 October 1990, 22 Rabi I 1411\sAH$/);
 await page.locator('#other-day').fill('31');await page.locator('#other-month').selectOption('2');await expect(page.locator('#other-error')).not.toBeEmpty();await page.waitForTimeout(1200);
 const all=await page.evaluate(()=>window.heard);expect(all).toHaveLength(3);expect(all[2]).toBe('This date does not exist. Please check the day, month and year.');
 // Nothing is said about a window that is closed.
 await page.locator('#other-day').fill('3');await close(page);await page.waitForTimeout(1200);await expect(page.locator('body>.said')).toHaveText('');
 await tab(page,'birthdays');await page.locator('#print-open').click();await expect(page.locator('#save-pdf')).toBeEnabled();await lives('#document-status','');await lives('#page-count');await lives('#print-note');await lives('#code-note','');await lives('.selection-count','Everyone (3)');await lives('.selection-empty','');
 await expect(page.getByRole('img',{name:'Preview of page 1 of 1'})).toBeVisible();await close(page);
 await tab(page,'family');await rowOf(page,omar).click();await page.locator('#person-greeting').click();await expect(page.getByRole('img',{name:'Picture of the card'})).toBeVisible();
});
