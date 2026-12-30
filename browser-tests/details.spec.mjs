import {test,expect,encode,calendars,person,born,crowd,store,keep,names,rowOf,tab,edit,savedPeople,addPerson,fillPerson,choose,still,largeText} from './helpers.mjs';
import {age,today} from '../dist/core.js';
import {quantity,date} from '../dist/i18n.js';

const family=[person(1,'Amina',born(1990,4,18)),person(2,'Omar',born(2010,9,22),'h')];
const phone=(page,width=390,height=844)=>page.setViewportSize({width,height});
const close=page=>page.locator('#close-modal').click();
// Every window with a list of people to choose from, and the page it is opened from.
const pickers={share:['people','#share-button'],reminders:['birthdays','#ics-open'],print:['birthdays','#print-open']};
const drawn=async page=>{await expect(page.locator('#document-preview canvas')).toBeVisible();await expect(page.locator('[data-save]').first()).toBeEnabled();await still(page);await page.waitForTimeout(100)};
const openPicker=async(page,name)=>{const [tab,button]=pickers[name];await page.locator(`#${tab}-tab`).click();await page.locator(button).click();if(name==='print')await drawn(page);await still(page)};

test('babies are counted in months and days, never as zero years',async({page})=>{
 const now=today(),babies=[person(1,'Amina',now),person(2,'Yusuf',now-12),person(3,'Layla',now-200),person(4,'Omar',now-500)];await keep(page,babies);
 const zero=/\b0 (years?|months?|days?)\b/,parts=(baby,c)=>{const a=age(baby.day,now,c);return [[a.years,'year'],[a.months,'month'],[a.days,'day']].filter(([n])=>n).map(([n,unit])=>quantity(n,unit))};
 for(const baby of babies)for(const c of ['g','h'])await expect(rowOf(page,baby).locator('.age-'+c+' .row-value')).toHaveText(parts(baby,c)[0]??'Day of birth');
 await expect(page.locator('#people')).not.toContainText(zero);
 for(const baby of babies){
  await rowOf(page,baby).click();
  for(const c of ['g','h']){await expect(page.locator('.fact.age-'+c+' .fact-age')).toHaveText(parts(baby,c)[0]??'Day of birth');const rest=parts(baby,c).slice(1);if(rest.length)await expect(page.locator('.fact.age-'+c+' .fact-rest')).toHaveText(rest.join(' · '))}
  await page.locator('#compare summary').click();await expect(page.locator('#modal-body')).not.toContainText(zero);await close(page);
 }
});

test('an app that stays open moves on at midnight',async({page})=>{
 await page.clock.install({time:new Date('2026-03-09T23:59:00+03:00')});const amina=person(1,'Amina',born(1990,3,10));await keep(page,[amina]);
 const day=page.locator('#today .date-g bdi'),age=rowOf(page,amina).locator('.age-g .row-value');
 await expect(day).toHaveText('9 March 2026');await expect(page.locator('#next-birthday')).toContainText('Tomorrow');await expect(age).toHaveText('35 years');
 await page.clock.fastForward(90000);
 await expect(day).toHaveText('10 March 2026');await expect(page.locator('.next-today')).toContainText('Amina');await expect(age).toHaveText('36 years');
});

test('a year typed in the wrong calendar can be corrected in one tap',async({page})=>{
 await page.goto('./');await page.locator('#first-person').click();await fillPerson(page,'Layla',{day:'15',month:'8',year:'1410'});
 const other=page.locator('#switch-calendar');await expect(other).toHaveText('Is this a Hijri date? Switch to Hijri');await other.click();await expect(page.locator('[data-calendar="h"]')).toHaveAttribute('aria-pressed','true');await expect(other).toBeHidden();
 for(const [field,value] of [['#birth-day','15'],['#birth-month','8'],['#birth-year','1410']])await expect(page.locator(field)).toHaveValue(value);
 await page.locator('#save-person').click();await expect(names(page)).toHaveCount(1);expect((await savedPeople(page))[0]).toMatchObject({calendar:'h',day:born(1410,8,15,'h')});
 // An incomplete date keeps its numbers as well; a complete one is converted.
 await page.locator('#add-button').click();await page.locator('#birth-day').fill('7');await page.locator('[data-calendar="g"]').click();await expect(page.locator('#birth-day')).toHaveValue('7');
 await page.locator('#birth-month').selectOption('2');await page.locator('#birth-year').fill('2015');await page.locator('[data-calendar="h"]').click();
 const [y,m,d]=calendars.h.parts(born(2015,2,7));for(const [field,value] of [['#birth-year',y],['#birth-month',m],['#birth-day',d]])await expect(page.locator(field)).toHaveValue(String(value));
 page.once('dialog',dialog=>dialog.accept());await close(page);
 // The other way round, no Hijri year is as late as 1981 yet.
 await page.locator('#add-button').click();await expect(page.locator('[data-calendar="h"]')).toHaveAttribute('aria-pressed','true');await fillPerson(page,'Salem',{day:'23',month:'4',year:'1981'});
 await expect(other).toHaveText('Is this a Gregorian date? Switch to Gregorian');await other.click();await expect(page.locator('[data-calendar="g"]')).toHaveAttribute('aria-pressed','true');await expect(other).toBeHidden();
 await page.locator('#save-person').click();await expect(names(page)).toHaveCount(2);expect((await savedPeople(page)).find(p=>p.name==='Salem')).toMatchObject({calendar:'g',day:born(1981,4,23)});
});

test('messages have room for their words, and their buttons stay together',async({page,baseURL})=>{
 const amina=person(1,'Amina',born(1991,4,18)),khaled=person(2,'Khaled Mustafa Al-Sayed',born(2001,12,31)),layla=person(3,'Layla',born(2025,10,28)),box=(page,selector)=>page.locator(selector).evaluate(el=>{const {left,right,top,bottom}=el.getBoundingClientRect(),{paddingLeft,paddingRight}=getComputedStyle(el);return {left:left+parseFloat(paddingLeft),right:right-parseFloat(paddingRight),top,bottom}});
 for(const [language,width] of [['en',320],['ar',320],['ar',390],['en',390]]){
  await page.setViewportSize({width,height:800});await keep(page,[amina,khaled],{language});
  await tab(page,'family');await edit(page,khaled);await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#toast-action')).toBeVisible();
  const [undo,dismiss]=[await box(page,'#toast-action'),await box(page,'#toast-dismiss')];expect(Math.abs(undo.top-dismiss.top)).toBeLessThan(1);
  // A notice of more than one line has the whole width as well, and its buttons come below.
  await page.goto(baseURL+encode([layla]));await page.locator('#view-link').click();await tab(page,'birthdays');const [notice,text,first,last]=[await box(page,'#notice'),await box(page,'#notice-text'),await box(page,'#notice button >> nth=0'),await box(page,'#notice button >> nth=1')];
  expect(text.left-notice.left).toBeLessThan(1);expect(notice.right-text.right).toBeLessThan(1);expect(first.top).toBeGreaterThanOrEqual(text.bottom);if(width===390)expect(Math.abs(first.top-last.top)).toBeLessThan(1);
  await page.locator('#return-family').click();await expect(names(page)).toHaveText(['Amina']);await page.evaluate(()=>localStorage.clear());await store(page,null,{language});await page.locator('#demo-button').click();
  for(const place of ['family','birthdays']){
   await tab(page,place);const [notice,text]=[await box(page,'#notice'),await box(page,'#notice-text')],lines=await page.locator('#notice-text').evaluate(el=>Math.round(el.offsetHeight/parseFloat(getComputedStyle(el).lineHeight)));
   if(lines>1){expect(text.left-notice.left).toBeLessThan(1);expect(notice.right-text.right).toBeLessThan(1)}
  }
 }
});

test('Arabic can be read with either kind of digits, on every page and in every window',async({page})=>{
 await keep(page,family);await page.locator('#tools-tab').click();await expect(page.locator('#digits-preference')).toBeHidden();
 await page.locator('[data-language="ar"]').click();await expect(page.locator('[data-digits="arab"]')).toHaveAttribute('aria-pressed','true');
 const day=page.locator('#today .date-g bdi');await page.locator('#people-tab').click();await expect(day).toHaveText(date(today(),'g',false,'ar'));
 await page.locator('#tools-tab').click();await page.locator('[data-digits="latn"]').click();await expect(page.locator('[data-digits="latn"]')).toHaveAttribute('aria-pressed','true');
 const eastern=()=>page.evaluate(()=>{const copy=document.querySelector('main').cloneNode(true),dialog=document.querySelector('#modal').cloneNode(true);copy.querySelector('#digits-preference').remove();return (copy.textContent+dialog.textContent).match(/.{0,20}[٠-٩].{0,20}/g)??[]});
 await page.reload();await expect(names(page).first()).toBeAttached();await expect(day).toContainText(String(calendars.g.parts(today())[0]));
 const x='#close-modal';
 for(const step of ['#people-tab','#today',x,'.person-row','#compare summary','#person-greeting',x,'#share-button',x,'#add-button',x,'#birthdays-tab','#ics-open',x,'#print-open',x,'#tools-tab','#about-button',x,'#install-button',x]){
  await page.locator(step).first().click();if(['#print-open','#person-greeting'].includes(step))await expect(page.locator('#document-preview canvas')).toBeVisible({timeout:20000});
  expect(await eastern(),step).toEqual([]);
 }
 await page.locator('#people-tab').click();expect(await savedPeople(page)).toEqual(family);
});

test('with very large text only the tabs stay over the family, and nothing over a window',async({page})=>{
 test.setTimeout(120000);await phone(page,375,667);
 const pinned=async(inside,scroll)=>{
  await page.evaluate(([inside,scroll])=>{const box=inside==='body'?document.scrollingElement:document.querySelector(inside);box.scrollTop=scroll},[inside,scroll]);await page.waitForTimeout(50);
  return page.locator(inside).evaluate((root,inside)=>[...root.querySelectorAll('*')].filter(el=>{
   if(inside==='body'&&el.closest('dialog')||!el.getClientRects().length||!['fixed','sticky'].includes(getComputedStyle(el).position))return false;
   const {top,bottom}=el.getBoundingClientRect();return bottom>0&&top<innerHeight;
  }).map(el=>el.id||el.className),inside);
 };
 for(const language of ['en','ar']){
  await keep(page,crowd(14),{language});await largeText(page);
  for(const tab of ['people','birthdays','tools']){await page.locator(`#${tab}-tab`).click();expect(await pinned('body',2400),language+' '+tab).toEqual(['view-tabs'])}
  for(const [tab,open] of [['people','#share-button'],['people','#add-button'],['people','#today'],['people','.person-row'],['birthdays','#print-open'],['birthdays','#ics-open'],['tools','#import-button']]){
   await page.evaluate(()=>scrollTo(0,0));await page.locator(`#${tab}-tab`).click();await page.locator(open).first().click();await expect(page.locator('#modal')).toBeVisible();
   expect(await pinned('#modal',500),language+' '+open).toEqual([]);await page.locator('#modal').evaluate(el=>el.scrollTop=0);await close(page);
  }
 }
});

test('on a phone all names in the birthday list start at the same place',async({page})=>{
 // Days with one and two digits, short and long weekdays, short and long names.
 const people=Array.from({length:9},(_,i)=>person(20+i,i%2?'Bo':'Abdulrahman ibn Abdullah Al-Sayed',born(1970+i*4,1+i,1+i*3)));
 for(const width of [360,412])for(const language of ['en','ar']){
  await phone(page,width,800);await keep(page,people,{language});await page.locator('#birthdays-tab').click();await expect(page.locator('.birthday-row').nth(8)).toBeVisible();
  const starts=await page.locator('.birthday-row .birthday-who').evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return Math.round(document.dir==='rtl'?innerWidth-r.right:r.left)}));
  expect(starts.length).toBeGreaterThan(8);expect(new Set(starts).size,width+' px, starts at '+starts).toBe(1);
 }
});

test('a second tap on "Send…" is not an error, and a refused one is',async({page})=>{
 // Stands in for the phone's own window: only one at a time, as the standard says.
 await page.addInitScript(()=>{
  globalThis.shares=0;let open=false;
  Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{
   if(globalThis.refuse)throw new DOMException('Not allowed','NotAllowedError');
   if(open)throw new DOMException('An earlier share has not yet completed','InvalidStateError');
   open=true;await new Promise(done=>setTimeout(done,600));open=false;globalThis.shares++;
  }});
 });
 await keep(page,family);await page.locator('#share-button').click();await page.locator('#native-share').dblclick();
 await expect.poll(()=>page.evaluate(()=>globalThis.shares)).toBe(1);await expect(page.locator('#toast')).toBeHidden();
 await page.evaluate(()=>globalThis.refuse=true);await page.locator('#native-share').click();await expect(page.locator('#dialog-feedback')).toHaveText('Sending is not possible here. Use Copy link.');
 // The page has no "Copy link", so the message goes with the window.
 await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden();await expect(page.locator('#toast')).toBeHidden();
});

test('the browser is asked to keep the family, but not where that puts a question on the screen',async({page,browserName})=>{
 await page.addInitScript(()=>{globalThis.asked=0;Object.assign(StorageManager.prototype,{persisted:async()=>false,persist:async()=>{globalThis.asked++;return true}})});
 await page.goto('./');await page.locator('#demo-button').click();await expect(names(page).first()).toBeVisible();expect(await page.evaluate(()=>globalThis.asked)).toBe(0);
 await page.goto('./');await addPerson(page,'Huda',{year:'1990'});await addPerson(page,'Tariq',{year:'1988'});
 expect(await page.evaluate(()=>globalThis.asked)).toBe(browserName==='firefox'?0:1);
});

for(const name of Object.keys(pickers))test(`a tap on a name moves nothing, so the next tap cannot hit another one: ${name}`,async({page})=>{
 test.setTimeout(120000);await phone(page);await keep(page,crowd(14));await openPicker(page,name);await choose(page);await page.waitForTimeout(250);
 // "Everyone" and some names, each at another height of the screen, twice: off and on again.
 let tried=0;
 for(const [index,height] of [[0,300],[0,620],[2,330],[4,480],[3,640],[2,700],[5,740]])for(let time=0;time<2;time++){
  const at=await page.evaluate(([index,height,time])=>{
   document.activeElement?.blur();const box=document.querySelector('#modal'),row=box.querySelectorAll('.choose .check-row')[index];if(!time)box.scrollTop+=row.getBoundingClientRect().top-height;
   const r=row.getBoundingClientRect(),x=r.left+60,y=r.top+r.height/2;return {x,y,top:r.top,free:row.contains(document.elementFromPoint(x,y))};
  },[index,height,time]);
  if(!at.free)continue;tried++;
  await page.mouse.click(at.x,at.y);await page.waitForTimeout(220);
  const now=await page.evaluate(index=>document.querySelectorAll('#modal .choose .check-row')[index].getBoundingClientRect().top,index);
  expect(Math.abs(now-at.top),`row ${index} at ${Math.round(at.top)} px`).toBeLessThan(4);
 }
 expect(tried).toBeGreaterThan(8);
});

test('the print window opens at its top and keeps still while people or a year are chosen',async({page})=>{
 test.setTimeout(120000);await keep(page,crowd(12));const top=selector=>page.locator(selector).first().evaluate(el=>el.getBoundingClientRect().top);
 for(const [width,height] of [[390,844],[768,1024]])for(const layout of ['annual','monthly']){
  const at=`${width} x ${height}, ${layout}`;await phone(page,width,height);await openPicker(page,'print');await page.locator('#print-layout').selectOption(layout);await drawn(page);await close(page);
  await openPicker(page,'print');await expect(page.locator('#print-layout')).toHaveValue(layout);expect(await page.locator('#modal').evaluate(el=>el.scrollTop),at).toBe(0);
  const year=await top('#print-year');for(const index of [1,2]){await page.locator('#print-year').selectOption({index});await drawn(page);expect(Math.abs(await top('#print-year')-year),at).toBeLessThan(2)}
  // Nobody is chosen for a moment, and then one person.
  await choose(page);await page.locator('.selection-all').evaluate(el=>{const box=document.querySelector('#modal');box.scrollTop+=el.getBoundingClientRect().top-330});const list=await top('.selection-all');
  await page.locator('.selection-all').uncheck();await expect(page.locator('#document-status')).toHaveText('Select at least one person.');await page.waitForTimeout(60);expect(Math.abs(await top('.selection-all')-list),at).toBeLessThan(2);
  await page.locator('.selection-person').nth(1).check();await drawn(page);expect(Math.abs(await top('.selection-all')-list),at).toBeLessThan(2);await close(page);
 }
});

test('names keep still when a link becomes short enough for a code',async({page,baseURL})=>{
 const people=[],name=i=>'Q'+Math.abs(Math.sin(i+1)).toString(36).slice(3,13);while(!people.length||baseURL.length+encode(people).length<2015){const i=people.length;people.push(person(300+i,name(i),born(1950+i%70,1+i%12,1+i%28)))}
 await phone(page,820,1180);await keep(page,people);await openPicker(page,'share');await expect(page.locator('#share-long')).toBeVisible();await expect(page.locator('#share-qr')).toBeHidden();await choose(page);
 const list=page.locator('.selection-person'),top=()=>list.first().evaluate(el=>el.getBoundingClientRect().top),before=await top();
 for(let i=0;i<4;i++){await list.nth(i).uncheck();await page.waitForTimeout(40);expect(Math.abs(await top()-before),'after name '+(i+1)).toBeLessThan(2)}
 await expect(page.locator('#share-long')).toBeHidden();await expect(page.locator('#share-qr')).toBeVisible();
});

test('the code is large enough for a camera, and fits on the screen',async({page})=>{
 // The more people, the finer the pattern. The smallest square is what a camera must see.
 for(const count of [2,20,95]){
  await keep(page,crowd(count));
  for(const [width,height,least] of [[1280,800,2.2],[390,844,2],[844,390,1.8],[320,568,1.6]]){
   await phone(page,width,height);await openPicker(page,'share');const qr=page.locator('#qr');await expect(qr).toBeVisible();
   const box=await qr.boundingBox(),squares=await qr.evaluate(canvas=>{const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),row=[...Array(canvas.width).keys()].map(x=>data[((canvas.width*Math.floor(canvas.height/2)+x)*4)]<128);let least=Infinity,run=1;for(let x=1;x<row.length;x++){if(row[x]===row[x-1])run++;else{least=Math.min(least,run);run=1}}return canvas.width/least});
   const at=`${count} people, ${width} x ${height}`;expect(box.width/squares,at).toBeGreaterThanOrEqual(least);expect(box.height,at).toBeLessThanOrEqual(height*.82);expect(Math.abs(box.width-box.height),at).toBeLessThanOrEqual(1);
   await close(page);
  }
 }
});

for(const language of ['en','ar'])test('enlarged text wraps between words, not inside them: '+language,async({page})=>{
 test.setTimeout(120000);await phone(page,320,850);
 // A word on two lines has two boxes at different heights.
 const split=()=>page.evaluate(()=>{
  const found=new Set(),walker=document.createTreeWalker(document.querySelector('#modal').open?document.querySelector('#modal'):document.body,NodeFilter.SHOW_TEXT),range=document.createRange();
  for(let node;node=walker.nextNode();){
   const parent=node.parentElement;if(parent.closest('script,style,noscript,option,canvas,.sr-only,textarea')||!parent.getClientRects().length)continue;
   for(const {0:word,index} of node.data.matchAll(/[\p{L}\p{M}\p{N}’]+/gu)){
    if(word.length>13)continue;
    range.setStart(node,index);range.setEnd(node,index+word.length);const tops=new Set([...range.getClientRects()].filter(r=>r.width>0).map(r=>Math.round(r.top)));
    if(tops.size>1)found.add(word+' in '+(parent.id||parent.className||parent.tagName));
   }
  }
  return [...found];
 });
 await keep(page,family,{language});await largeText(page);const x='#close-modal';
 for(const step of ['#people-tab','#today',x,'.person-row','#compare summary','#person-greeting',x,'#share-button','.choose summary',x,'#add-button',x,'#birthdays-tab','#ics-open',x,'#print-open',x,'#tools-tab','#import-button',x,'#about-button',x,'#install-button',x]){
  await page.locator(step).first().click();expect(await split(),step).toEqual([]);if(['#print-open','#person-greeting'].includes(step))await drawn(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('#modal').scrollWidth<=document.querySelector('#modal').clientWidth+1),step).toBe(true);
 }
});

test('nothing fixed to the screen sits inside a query container',async({page})=>{
 // Before Chrome 129, Safari 18.4 and Firefox 133 a query container also holds
 // position:fixed, which put the tabs at the end of a long page.
 await phone(page,390,800);await keep(page,crowd(12));
 const inside=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>getComputedStyle(e).position==='fixed'&&!(e instanceof HTMLDialogElement)).filter(e=>{for(let p=e.parentElement;p;p=p.parentElement)if(getComputedStyle(p).containerType!=='normal')return true;return false}).map(e=>e.id||e.className));
 expect(inside).toEqual([]);expect(await page.locator('.view-tabs').evaluate(e=>Math.round(innerHeight-e.getBoundingClientRect().bottom))).toBe(0);
});
