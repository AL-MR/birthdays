import {test,expect,person,born,encode,calendars,store,keep,saved,crowd,names,rowOf,still,largeText,setLanguage,fillPerson,choose} from './helpers.mjs';
import {date,months,weekday,calendarName} from '../dist/i18n.js';

/* Reading the app and reaching everything in it: on every page and in every window. */

// Wednesday 22 September 2049 is 24 Dhu al-Hijjah 1471. No day has longer names in both calendars.
const NOW=new Date('2049-09-22T12:00:00+03:00'),TODAY=born(2049,9,22);
const birthdayIn=(days,age)=>{const [year,month,day]=calendars.g.parts(TODAY+days);return born(year-age,month,day)};
const DAYS=[birthdayIn(0,70),birthdayIn(0,41),birthdayIn(-2,38),birthdayIn(1,30),birthdayIn(9,12),birthdayIn(40,10),born(1348,12,29,'h'),born(1977,12,20),born(1985,2,28),born(1990,11,30),born(1999,7,4),born(2004,2,29),TODAY-40,TODAY];
const family=list=>list.map((name,i)=>person(i+1,name,DAYS[i],i%3===1||i===6?'h':'g'));
const ENGLISH='Salma,Omar,Huda,Yusuf,Layla,Tariq,Ibrahim,Maryam,Khaled,Amina,Bilal,Noura,Zayn,Sara'.split(','),ARABIC='سلمى,عمر,هدى,يوسف,ليلى,طارق,إبراهيم,مريم,خالد,آمنة,بلال,نورة,زين,سارة'.split(',');
// As long as a name can be, with and without spaces.
const LONG=['عبد الرحمن بن عبد العزيز بن محمد المصراتي الطرابلسي الورفلي','Alexanderthegreatandhislongnamewithoutanyspaces','Maryam Elizabeth Al-Sayed Montgomery-Featherstone of Tripoli','عبدالرحمنعبدالعزيزعبدالمهيمنعبدالوهاب'];
const longNames=[LONG[0],LONG[1],LONG[2],LONG[3],...ENGLISH.slice(4,6),LONG[0].slice(0,-8),...ENGLISH.slice(7)];
// What a relative sends: new people, one with other details, and one who is perhaps here already.
const received=list=>[person(1,list[0],DAYS[0]-400),person(50,list[2],DAYS[2]-1),person(51,list[3],TODAY-9000,'h'),person(52,list[1],TODAY-12000),person(2,list[1],DAYS[1],'h')];
// Names that do not repeat make a link too long for a code.
const many=letters=>Array.from({length:100},(_,i)=>person(100+i,[i+1,i+500].map(n=>String(Math.sin(n)).slice(3,16).replace(/\d/g,d=>letters[d])).join(' '),born(1950+i%60,1+i%12,1+i%28)));

/* The way through all pages and windows. Each stop begins with what must be on the screen
   there, then what to press, or do, to get there. A stop that goes on inside an open
   window presses "#modal …". */
const row='.person-row >> nth=0',picture=async page=>{await expect(page.locator('#document-preview canvas')).toBeVisible();await expect(page.locator('#document-preview')).not.toHaveAttribute('aria-busy');await expect(page.locator('#document-status')).toBeEmpty()};
const link=people=>async page=>{await page.goto('./'+encode(people));await expect(page.locator('#modal')).toBeVisible()};
const scenes=list=>[
 [null,['#first-person'],['#person-form','#first-person'],['#import-form','#have-link'],['#tools-panel','#tools-tab']],
 [null,['#notice','#demo-button'],['#person-greeting','.person-row >> nth=2'],['#birthday-list','#birthdays-tab'],['#tools-panel','#tools-tab']],
 [family(list),['.people-list'],
  ['#clear-search',page=>page.locator('#family-search').fill('zzz')],
  ['#comparison','#clear-search','.person-row >> nth=5','#modal #compare summary'],
  ['#person-form',row,'#modal #person-edit'],['#confirm-remove','#modal #remove-person'],
  ['#form-error','#add-button',page=>fillPerson(page,list[0],{day:'31',month:'2',year:'1420',calendar:'g'}),'#modal #save-person'],
  ['#date-preview','#add-button',page=>fillPerson(page,list[0],{day:'20',month:'9',year:'1957'})],
  ['#other-date','#today'],
  ['#qr','#share-button'],['.check-list','#share-button','#modal summary'],
  ['#reminder-due','#birthdays-tab'],['#calendar-notes','#ics-open'],
  ['#save-pdf','#print-open',picture],['#next-page',page=>page.locator('#modal #print-layout').selectOption('monthly'),picture],
  ['#save-image','.birthday-row >> nth=1','#modal #person-greeting',picture],
  ['#tools-panel','#tools-tab'],
  ['#import-error','#import-button',page=>page.locator('#modal #import-url').fill('https://example.com/'),'#modal #review-import'],
  ['.prose','#about-button'],['#modal .form-preview','#install-button'],
  ['#toast-action','#people-tab','.person-row >> nth=3','#modal #person-edit','#modal #remove-person','#modal #confirm-remove']],
 [family(list),['.conflict',link(received(list))],['#return-family','#modal #view-link'],['#person-greeting',row],['#birthday-list','#birthdays-tab'],['#tools-panel','#tools-tab']],
 [null,['#view-link',link(received(list))],['#return-family','#modal #view-link'],['#language-button'],['#tools-panel','#tools-tab']],
 [many(/\w/.test(list[1])?'abcdefghij':'ابتجدرسعفك'),['#share-long','#share-button']],
 ['#k1.damaged',['#retry-family'],['#confirm-new','#new-family']]
];
async function tour(page,look,{language='en',list=language==='ar'?ARABIC:ENGLISH}={}){
 test.setTimeout(300000);page.on('dialog',dialog=>dialog.accept());await page.clock.setFixedTime(NOW);
 await page.setViewportSize({width:390,height:800});await page.emulateMedia({reducedMotion:'reduce'});
 for(const [people,...stops] of scenes(list)){
  // Somebody has changed since the last reminders.
  await page.goto('./icon.svg');await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});await store(page,Array.isArray(people)?encode(people):people,{language,preferences:{reminded:{[person(1).id]:'oldg'}}});
  for(const [there,...steps] of stops){
   if(!String(steps[0]).includes('#modal')&&await page.locator('#modal').isVisible()){await page.locator('#close-modal').click();await expect(page.locator('#modal')).toBeHidden()}
   for(const step of steps)await(typeof step==='string'?page.locator(step).click():step(page));
   await expect(page.locator(there).first()).toBeVisible();await page.evaluate(()=>document.fonts.ready);
   await look(there+(people?'':' (own family empty)'));
  }
 }
}
// Everything that is wrong is collected, so that one look at the result shows all of it.
async function inspect(page,flaws,options){
 const found=new Map();
 await tour(page,async place=>{for(const flaw of await flaws(place))found.set(flaw,[...found.get(flaw)??[],place])},options);
 expect([...found].map(([flaw,places])=>flaw+' — in '+places.slice(0,3).join(', '))).toEqual([]);
}

/* What is wrong with the page or the open window. These functions run in the browser. */
// Every text on screen. Only the birth dates need a wide list, and only a narrow one names the calendar on each line.
const textsInView=()=>[...document.querySelectorAll(document.querySelector('#modal').open?'#modal *':'body *')].filter(el=>el.getClientRects().length&&!el.closest('.sr-only,.row-born,.row-calendar,.head-calendar'))
 .flatMap(el=>[...el.childNodes].filter(node=>node.nodeType===3&&node.data.trim()).map(node=>node.data.trim()));
const layoutFlaws=()=>{
 const modal=document.querySelector('#modal'),root=modal.open?modal:document.documentElement,flaws=new Set(),items=[],place=root.getBoundingClientRect();
 // A list of names scrolls by itself. Unfold it, to look at everybody in it.
 const lists=[...root.querySelectorAll('.check-list')];lists.forEach(el=>el.style.maxHeight='none');
 const name=el=>(el.id&&'#'+el.id||typeof el.className==='string'&&el.className&&'.'+el.className.split(' ')[0]||el.tagName+' in .'+el.parentElement.className)+' "'+el.textContent.trim().replace(/\s+/g,' ').slice(0,25)+'"';
 const shown=el=>{if(!el.getClientRects().length||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;for(let e=el;e;e=e.parentElement)if(/^inset\((50|100)%/.test(getComputedStyle(e).clipPath))return false;return !el.closest('.skip-link')};
 // What a text stands on: a button, or anything with a colour or a line of its own.
 const ground=el=>{for(let e=el;e!==root;e=e.parentElement){const s=getComputedStyle(e);if(e.matches('button')||s.backgroundImage!=='none'||!/^rgba\(.*, 0\)$/.test(s.backgroundColor)||parseFloat(s.borderLeftWidth))return e}return root};
 // Bars that stay in view lie over what is scrolled, and may.
 const bar=el=>{for(let e=el;e&&e!==root;e=e.parentElement)if(['fixed','sticky'].includes(getComputedStyle(e).position))return true;return false};
 if(modal.open&&(place.top<-1||place.bottom>innerHeight+1))flaws.add('the window is higher than the screen');
 for(const el of [root,...root.querySelectorAll('body *,#modal *')]){
  if(el!==root&&(modal.open?false:el.closest('dialog'))||el.closest('svg')&&!el.matches('svg')||!shown(el))continue;
  const style=getComputedStyle(el),box=el.getBoundingClientRect(),field=el.matches('input,select,textarea'),control=field||el.matches('button,a,summary,label.check-row');
  if(box.left<Math.max(0,place.left)-1||box.right>Math.min(document.documentElement.clientWidth,place.right)+1)flaws.add('wider than the screen: '+name(el));
  if((el===root||['hidden','clip','auto'].includes(style.overflowX))&&!field&&el.scrollWidth>el.clientWidth+1)flaws.add('does not fit across: '+name(el));
  if(!field&&['hidden','clip'].includes(style.overflowY)&&el.scrollHeight>el.clientHeight+1&&!el.matches('html,body'))flaws.add('cut off below: '+name(el));
  // What is chosen or typed must be seen as a whole. A name or a web address may be longer than its field.
  if(el.matches('select,[inputmode=numeric]')){
   const pen=document.createElement('canvas').getContext('2d'),text=el.matches('select')?el.selectedOptions[0].text:el.value||el.placeholder;pen.font=`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
   if(pen.measureText(text).width>box.width-['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((sum,side)=>sum+parseFloat(style[side]),0)+1)flaws.add('cut off in its field: '+name(el).split(' ')[0]+' "'+text+'"');
  }
  if(control||el.matches('svg'))items.push({el,box,bar:bar(el)});
  for(const node of el.childNodes){
   if(node.nodeType!==3||!node.data.trim()||field)continue;
   const range=document.createRange();range.selectNodeContents(node);const around=ground(el),b=around.getBoundingClientRect();
   // The box of a line is higher than its letters, and in Firefox a little more.
   for(const r of range.getClientRects()){
    if(r.width<1)continue;
    if(r.left<b.left-1||r.right>b.right+1||around!==root&&(r.top<b.top-Math.max(3,r.height*.07)||r.bottom>b.bottom+Math.max(3,r.height*.07)))flaws.add('text leaves its place: '+name(el));
    items.push({el,text:true,bar:bar(el),box:{left:r.left,right:r.right,top:r.top+r.height/4,bottom:r.bottom-r.height/4}});
   }
  }
 }
 items.forEach((a,i)=>{for(const b of items.slice(i+1)){
  if(a.bar!==b.bar||!a.text&&!b.text&&(a.el.contains(b.el)||b.el.contains(a.el))||a.text!==b.text&&(a.text?b.el.contains(a.el):a.el.contains(b.el)))continue;
  // The sign for searching is inside its field.
  if([a,b].some(x=>x.el.matches('svg'))&&[a,b].some(x=>x.el.matches('input')))continue;
  if(Math.min(a.box.right,b.box.right)-Math.max(a.box.left,b.box.left)>1.5&&Math.min(a.box.bottom,b.box.bottom)-Math.max(a.box.top,b.box.top)>1.5)flaws.add(name(a.el)+' covers '+name(b.el));
 }});
 lists.forEach(el=>el.style.maxHeight='');return [...flaws];
};
const sizeFlaws=()=>{
 const flaws=new Set(),name=el=>(el.id?'#'+el.id:'.'+el.className)+' "'+el.textContent.trim().slice(0,25)+'"',root=document.querySelector('#modal[open]')??document.body;
 for(const el of root.querySelectorAll('*')){
  if(!el.getClientRects().length||el.closest('.sr-only,dialog:not([open])'))continue;
  if([...el.childNodes].some(node=>node.nodeType===3&&node.data.trim())||el.matches('input,select,textarea')){const size=parseFloat(getComputedStyle(el).fontSize);if(size<14)flaws.add(name(el)+' has letters of '+size)}
  if(!el.matches('button,a,select,input,textarea,summary'))continue;
  // A box to tick is pressed anywhere on its line.
  const {width,height}=(el.matches('[type=checkbox],[type=radio]')&&el.closest('label')||el).getBoundingClientRect();
  if(width<44||height<44)flaws.add(name(el)+` is ${Math.round(width)} x ${Math.round(height)}`);
 }
 return [...flaws];
};
const contrastFlaws=pressed=>{
 const flaws=new Set(),root=document.querySelector('#modal[open]')??document.body;
 // Under a finger or the pointer a button has other colours: give them to all buttons at once.
 if(!document.adoptedStyleSheets.length){const sheet=new CSSStyleSheet();sheet.replaceSync([...document.styleSheets[0].cssRules].filter(rule=>!(rule instanceof CSSFontFaceRule)).map(rule=>rule.cssText).join('\n').replace(/:hover|:active/g,'.pressed'));document.adoptedStyleSheets=[sheet]}
 for(const el of document.querySelectorAll('button,summary'))el.classList.toggle('pressed',pressed);
 const colour=text=>text.match(/[\d.]+/g).map(Number),over=([r,g,b,a=1],under)=>[r,g,b].map((v,i)=>v*a+under[i]*(1-a));
 const light=c=>c.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>{const [x,y]=[light(a),light(b)].sort((x,y)=>y-x);return (x+.05)/(y+.05)};
 // The colour behind something at a height of the page. The gradients here go from top to bottom.
 const behind=(el,y)=>{
  if(!el)return [255,255,255];
  const style=getComputedStyle(el),[from,to]=[...style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map(([text])=>colour(text)),base=over(colour(style.backgroundColor),behind(el.parentElement,y));
  if(!to)return base;
  const {top,height}=el.getBoundingClientRect(),part=Math.min(1,Math.max(0,(y-top)/height));return over(from.map((v,i)=>v+(to[i]-v)*part),base);
 };
 for(const el of root.querySelectorAll('*')){
  const field=el.matches('input:not([type=checkbox],[type=radio],[type=file]),select,textarea'),sign=el.matches('svg.ui-icon');
  if(!el.getClientRects().length||el.closest('.sr-only,.skip-link,:disabled,[aria-disabled=true],dialog:not([open])')||!field&&!sign&&![...el.childNodes].some(node=>node.nodeType===3&&node.data.trim()))continue;
  let shown=1;for(let e=el;e;e=e.parentElement)shown*=getComputedStyle(e).opacity;
  const style=getComputedStyle(el),size=parseFloat(style.fontSize),need=sign||size>=24||size>=18.66&&style.fontWeight>=700?3:4.5;
  const {top,bottom}=el.getBoundingClientRect(),inks=[style.color,...el.placeholder?[getComputedStyle(el,'::placeholder').color]:[]];
  for(const ink of inks){
   const [r,g,b,a=1]=colour(ink),least=Math.min(...[top,bottom].map(y=>behind(el,y)).map(under=>contrast(over([r,g,b,a*shown],under),under)));
   if(least<need)flaws.add(`${(el.id||el.getAttribute('class')||el.parentElement.className)} "${el.textContent.trim().slice(0,25)}" ${ink}: ${least.toFixed(2)}`);
  }
  // The search above the family stands out by its shadow.
  if(field&&!el.closest('.search-field')&&contrast(colour(style.borderTopColor),behind(el.parentElement,top))<3)flaws.add('the edge of a field is hard to see: '+el.id);
 }
 const look=el=>{const s=getComputedStyle(el);return s.color+s.backgroundColor+s.fontWeight};
 for(const el of root.querySelectorAll('[aria-pressed=true],[aria-selected=true]'))for(const other of el.parentElement.querySelectorAll('[aria-pressed=false],[aria-selected=false]'))if(el.getClientRects().length&&look(el)===look(other))flaws.add('looks chosen like the others: '+el.textContent);
 return [...flaws];
};
const wordFlaws=language=>{
 const flaws=new Set(),root=document.querySelector('#modal[open]')??document.body,foreign=language==='ar'?/[A-Za-z]{2,}|[0-9]/:/[\u0600-\u06ff]/,known=/https?:\S*|calendar\.google\.com|Google|Dock|PDF|QR|\d+\.\d+\.\d+/g;
 const read=(text,el)=>{if(foreign.test((text??'').replace(known,'')))flaws.add((el.id||el.className||el.tagName)+': '+text.trim().slice(0,60))};
 read(document.title,document.documentElement);
 for(const el of root.querySelectorAll('*')){
  // Each language is called by its own name.
  if(!el.getClientRects().length&&!el.matches('option')||el.closest('dialog:not([open]),[data-language],[data-locale],[data-digits],#language-button,#other-language'))continue;
  read([...el.childNodes].map(node=>node.nodeType===3?node.data:'').join(''),el);
  // Arabic begins at the right, so no text may be fixed to the other side.
  if(!el.matches('input,textarea')&&getComputedStyle(el).textAlign===(language==='ar'?'left':'right'))flaws.add('begins at the wrong side: '+(el.id||el.className||el.tagName));
  for(const attribute of ['aria-label','placeholder','title','alt'])read(el.getAttribute(attribute),el);
 }
 return [...flaws];
};

const SCREENS=[[320,568],[360,740],[390,800],[768,1024],[1280,800],[844,390],[1000,700]];
for(const language of ['en','ar'])for(const text of ['100%','200%'])test(`everything fits and nothing is cut off or covered, from small phones to computers, also with long names: ${language}, text at ${text}`,async({page})=>{
 await inspect(page,async()=>{
  const flaws=[],usual=await page.evaluate(textsInView);
  // Nobody's name is shortened.
  flaws.push(...await page.evaluate(list=>[...document.querySelectorAll('bdi')].map(el=>el.textContent).filter(text=>list.some(name=>text.startsWith(name.slice(0,9)))&&!list.includes(text)).map(text=>'not the whole name: '+text),longNames));
  for(const [width,height] of SCREENS){
   await largeText(page,text==='100%'?'':text);await page.setViewportSize({width,height});await page.waitForFunction(width=>Math.abs(document.documentElement.clientWidth-width)<20,width);
   // Safari does not always measure again after a change of the width.
   await page.evaluate(()=>{const {style}=document.body;style.display='none';document.body.getClientRects();style.display=''});
   flaws.push(...(await page.evaluate(layoutFlaws)).map(flaw=>width+': '+flaw));
   const now=new Set(await page.evaluate(textsInView));flaws.push(...usual.filter(text=>!now.has(text)).map(text=>width+': gone from the screen: '+text));
  }
  await largeText(page,'');await page.setViewportSize({width:390,height:800});return flaws;
 },{language,list:longNames});
});

test('letters are large enough to read and controls large enough to press',async({page})=>{
 await inspect(page,async()=>{
  const flaws=[];
  for(const [width,height] of [SCREENS[4],SCREENS[0],SCREENS[2]]){await page.setViewportSize({width,height});flaws.push(...await page.evaluate(sizeFlaws))}
  return flaws;
 });
});

test('all text stands out from what is behind it, also on a pressed button, in the light and the dark look',async({page})=>{
 await inspect(page,async()=>{
  const flaws=[];
  for(const colorScheme of ['dark','light'])for(const pressed of [true,false]){await page.emulateMedia({colorScheme});flaws.push(...(await page.evaluate(contrastFlaws,pressed)).map(flaw=>colorScheme+(pressed?', pressed: ':': ')+flaw))}
  return flaws;
 });
});

for(const language of ['ar','en'])test(`no page and no window mixes the languages, their digits or their direction: ${language}`,async({page})=>{
 await inspect(page,()=>page.evaluate(wordFlaws,language),{language});
});

test('a screen reader hears headings in order, a name for every control, and no decoration',async({page})=>{
 await inspect(page,async()=>{
  const open=await page.locator('#modal').isVisible(),heard=await page.locator(open?'#modal':'body').ariaSnapshot(),flaws=[];
  const levels=[...heard.matchAll(/- '?heading .*\[level=(\d)\]/g)].map(([,level])=>+level);
  if(!levels.length||levels.some((level,i)=>level>(levels[i-1]??(open?1:0))+1))flaws.push('headings: '+levels.join(' '));
  for(const [line] of heard.matchAll(/^\s*- '?(button|link|textbox|searchbox|combobox|checkbox|radio|tab|img|tablist|tabpanel|dialog)\b(?! ").*$/gm))flaws.push('no name: '+line.trim());
  flaws.push(...await page.evaluate(()=>[...document.querySelectorAll('svg')].filter(svg=>!svg.closest('[aria-hidden=true]')).map(svg=>'decoration is read out: '+svg.getAttribute('class'))));
  return flaws;
 });
});

test('on a phone the main buttons of a window are in view at once and Close at any time, and both leave room when the screen is low',async({page})=>{
 await inspect(page,async()=>{
  if(!await page.locator('#modal').isVisible())return [];
  const flaws=await page.locator('#modal').evaluate(modal=>['.dialog-actions .button','#close-modal'].flatMap((wanted,scroll)=>{
   modal.scrollTop=scroll*modal.scrollHeight;const button=modal.querySelector(wanted);if(!button)return [];
   const {left,width,top,bottom}=button.getBoundingClientRect();return [top+3,bottom-3].every(y=>button.contains(document.elementFromPoint(left+width/2,y)))?[]:['not in view: #'+button.id];
  }));
  await page.setViewportSize({width:800,height:390});
  flaws.push(...await page.locator('#modal *').evaluateAll(all=>all.filter(el=>el.getClientRects().length&&['fixed','sticky'].includes(getComputedStyle(el).position)).map(el=>'stays over a low window: '+el.className)));
  await page.setViewportSize({width:390,height:800});return flaws;
 });
});

test('on a laptop every choice about a printed calendar is in view at once, beside the picture',async({page,isMobile})=>{
 test.skip(isMobile,'A phone has the choices above the picture');
 for(const language of ['en','ar'])for(const [width,height] of [[1366,660],[1024,700]]){
  await page.setViewportSize({width,height});await store(page,encode([person(1,'Amina',born(1991,4,18)),person(2,'Omar',born(1400,9,1,'h'),'h')]),{language,preferences:{export:{code:true}}});await page.locator('#birthdays-tab').click();await page.locator('#print-open').click();await expect(page.locator('#document-preview canvas')).toBeVisible();await expect(page.locator('#code-note')).not.toBeEmpty();
  const [end,picture,...places]=await page.evaluate(()=>['#modal .dialog-actions','#document-preview','#print-year','#print-layout','#print-birthdays','#modal [data-locale]','#print-ages','#print-code','#code-note','#print-selection'].map(s=>{const {left,right,top,bottom}=document.querySelector(s).getBoundingClientRect();return {s,left,right,top,bottom}}));
  for(const {s,left,right,bottom} of places){expect(bottom,`${s} ${language} ${width}`).toBeLessThanOrEqual(end.top+1);expect(language==='ar'?right<=picture.left:left>=picture.right,s+' beside the picture').toBe(true)}
  expect(picture.right-picture.left).toBeGreaterThan(480);await page.locator('#close-modal').click();
 }
});

test('whatever the keyboard reaches is in view, never behind a bar, and has a ring around it',async({page})=>{
 test.setTimeout(180000);await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:390,height:640});await keep(page,crowd(16));
 const walk=async(what,start,key='Tab')=>{
  await page.locator(start).focus();await page.evaluate(()=>{window.reached=new Set()});let count=0;
  for(let i=0;i<80;i++){
   await page.keyboard.press(key);
   const at=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>{
    const el=document.activeElement;if(!el||el===document.body)return done(null);
    // Firefox also stops at a list that scrolls.
    const {left,width,top,height}=el.getBoundingClientRect(),owner=el.closest('label')??el,sees=y=>owner.contains(document.elementFromPoint(left+width/2,y));
    // Of a box to tick the whole row has to be seen, or the ring around the box is cut off.
    const row=owner.getBoundingClientRect(),whole=!owner.matches('.check-row')||sees(row.top+3)&&sees(row.bottom-3);
    const again=window.reached.has(el);window.reached.add(el);
    const ring=getComputedStyle(el.matches('[type=file]')?el.parentElement:el);done({again,ring:el.matches('.check-list')||ring.outlineStyle==='auto'||ring.outlineStyle!=='none'&&parseFloat(ring.outlineWidth)>=2,id:el.id||el.textContent.trim().slice(0,30)||el.value,seen:el.matches('.check-list')||whole&&sees(top+height/4)&&sees(top+height*3/4)});
   })));
   if(!at)continue;if(at.again)break;count++;expect({seen:at.seen,ring:at.ring},`${what}: ${at.id}`).toEqual({seen:true,ring:true});
  }
  return count;
 };
 expect(await walk('family','#people-tab')).toBeGreaterThan(18);
 await page.locator('#birthdays-tab').click();expect(await walk('birthdays','#birthdays-tab')).toBeGreaterThan(16);
 for(const [open,least] of [['#ics-open',17],['#print-open',22]]){
  await page.locator(open).click();await expect(page.locator('#modal')).toBeVisible();await choose(page);await still(page);expect(await walk(open,'#modal-title'),open).toBeGreaterThan(least);expect(await walk(open+' backwards','#modal .dialog-actions .button','Shift+Tab'),open).toBeGreaterThan(least-3);await page.locator('#close-modal').click();
 }
 await page.locator('#people-tab').click();await page.locator('#share-button').click();await choose(page);expect(await walk('share','#modal-title')).toBeGreaterThan(17);await page.locator('#close-modal').click();
 // A message lies over the end of the page, which then goes on far enough. Also with large text.
 for(const [size,height] of [['100%',640],['200%',844]]){
  await page.setViewportSize({width:390,height});await largeText(page,size);await page.locator('.person-row').last().click();await page.locator('#person-edit').click();await page.locator('#remove-person').click();await page.locator('#confirm-remove').click();await expect(page.locator('#toast-action')).toBeFocused();
  expect(await walk('behind a message, '+size,'#toast-action','Shift+Tab')).toBeGreaterThan(18);await page.keyboard.press('Escape');await expect(page.locator('#toast')).toBeHidden();
 }
});

test('on phones the three pages are always at the thumb, and nothing ends up behind them',async({page})=>{
 await page.clock.setFixedTime(NOW);await keep(page,family(longNames));
 const covered=()=>page.evaluate(()=>{
  const bar=document.querySelector('.view-tabs').getBoundingClientRect(),tabs=[...document.querySelectorAll('[role=tab]')],flaws=[];
  if(Math.abs(bar.bottom-innerHeight)>1)flaws.push('the bar is not at the bottom');
  for(const tab of tabs){const {left,width,top,height}=tab.getBoundingClientRect();if(!tab.contains(document.elementFromPoint(left+width/2,top+height/2)))flaws.push('covered: '+tab.id)}
  return flaws;
 });
 for(const [width,height,size] of [[320,568,''],[390,800,''],[390,800,'200%'],[768,1024,'']]){
  await page.setViewportSize({width,height});await largeText(page,size);
  for(const tab of ['people','birthdays','tools']){
   await page.locator(`#${tab}-tab`).click();const where=[tab,width,size].join(' ');
   for(const part of [0,.5,1]){await page.evaluate(part=>scrollTo(0,part*document.documentElement.scrollHeight),part);expect(await covered(),where).toEqual([])}
   const room=await page.evaluate(()=>document.querySelector('.view-tabs').getBoundingClientRect().top-Math.max(...[...document.querySelectorAll('.page *')].filter(el=>el.getClientRects().length&&!el.closest('.sr-only')).map(el=>el.getBoundingClientRect().bottom)));
   expect(room,where).toBeGreaterThanOrEqual(0);
  }
 }
 await largeText(page,'');await page.setViewportSize({width:1280,height:800});expect((await page.locator('.view-tabs').boundingBox()).y).toBeLessThan(80);
});

test('the first person is on the first screen of a phone, with the next birthdays and the last one above',async({page})=>{
 await page.clock.setFixedTime(NOW);await page.setViewportSize({width:390,height:800});
 for(const [language,list] of [['en',ENGLISH],['ar',ARABIC]]){
  await keep(page,[[1,40],[9,12],[40,10],[-2,38],[120,71],[200,66]].map(([days,age],i)=>person(i+1,list[i],birthdayIn(days,age))),{language,preferences:{}});await expect(page.locator('.next-line')).toHaveCount(3);
  const [first,tabs]=[await page.locator('.person-row').first().boundingBox(),await page.locator('.view-tabs').boundingBox()];expect(first.y+first.height,language).toBeLessThanOrEqual(tabs.y);
 }
});

test('the two calendars look equal and have the same sign and name everywhere',async({page})=>{
 test.setTimeout(120000);await page.clock.setFixedTime(NOW);await page.emulateMedia({reducedMotion:'reduce'});await keep(page,family(ENGLISH));const signs={g:new Set(),h:new Set()};
 // Pairs of the same thing, one for each calendar. Only the colour may differ.
 const equal=async(place,pairs)=>{
  for(const pair of pairs){
   const [g,h]=await Promise.all(['g','h'].map(c=>page.locator(pair.replaceAll('*',c)).first().evaluate(el=>{const s=getComputedStyle(el);return el.matches('svg')?[s.width,s.height]:[s.fontSize,s.fontWeight,s.lineHeight,s.display]})));
   expect(g,place+' '+pair).toEqual(h);
  }
  const root=page.locator(await page.locator('#modal').isVisible()?'#modal':'#main-content');
  for(const c of ['g','h'])for(const sign of await root.locator(`:is(.age-${c},.date-${c},[data-calendar="${c}"]) .ui-icon`).evaluateAll(all=>all.map(el=>el.innerHTML)))signs[c].add(sign);
 };
 for(const [language,width] of [['en',390],['ar',1280],['ar',390]]){
  await page.setViewportSize({width,height:800});await setLanguage(page,language);const called=['g','h'].map(c=>calendarName(c,language));
  await equal('family',['.date-* bdi','.date-* .ui-icon','.people-head .age-* span','.person-row .age-* .ui-icon','.person-row .age-* .age-value','.person-row .age-* .age-unit']);
  // Whoever cannot see the signs and the columns hears the names.
  for(const heard of [page.locator('#today'),rowOf(page,person(1))])await expect(heard).toHaveAccessibleName(new RegExp(called.join('.*')));
  await page.locator(row).click();await equal('person',['.fact.age-* .ui-icon','.fact.age-* .fact-age .age-value','.fact.age-* .fact-rest','.fact.age-* .fact-born']);await expect(page.locator('.fact h3')).toHaveText(called);
  const [g,h]=await Promise.all(['g','h'].map(c=>page.locator('.fact.age-'+c).boundingBox()));expect([g.width,g.height,g.y]).toEqual([h.width,h.height,h.y]);
  await page.locator('#person-edit').click();await equal('form',['[data-calendar="*"] .ui-icon']);await expect(page.locator('[data-calendar]')).toHaveText(called);
  await page.locator('#close-modal').click();await page.locator('#today').click();await equal('another date',['#other-date .date-* bdi','#other-date .age-* .age-value']);await page.locator('#close-modal').click();
  await page.locator('#birthdays-tab').click();
  for(const [sun,sign,text] of await page.locator('.birthday-turns').evaluateAll(all=>all.map(el=>[!!el.querySelector('.icon-sun'),el.querySelector('.ui-icon').innerHTML,el.textContent]))){signs[sun?'g':'h'].add(sign);expect(/Hijri|هجري/.test(text)).toBe(!sun)}
  await page.locator('#people-tab').click();
 }
 expect([signs.g.size,signs.h.size]).toEqual([1,1]);expect([...signs.g]).not.toEqual([...signs.h]);
});

test('the chosen language and today’s date in both calendars stay after a reload, with the same link',async({page})=>{
 await page.clock.setFixedTime(NOW);await keep(page,family(ENGLISH));const link=page.url();
 for(const language of ['ar','en']){
  await page.locator('#tools-tab').click();await page.locator(`[data-language="${language}"]`).click();await expect(page.locator('html')).toHaveAttribute('lang',language);expect(page.url()).toBe(link);await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang',language);await expect(page.locator('html')).toHaveAttribute('dir',language==='ar'?'rtl':'ltr');
  await expect(page.locator('#today .day-weekday')).toHaveText(weekday(TODAY,language));await expect(page.locator('#today bdi')).toHaveText(['g','h'].map(c=>date(TODAY,c,false,language)));
  expect(page.url()).toBe(link);
 }
});

test('arrows on screen and on the keyboard point the way the language is read',async({page})=>{
 await keep(page,[person(1,'Amina',born(1990,4,18))]);
 for(const [language,on,back] of [['en','ArrowRight','ArrowLeft'],['ar','ArrowLeft','ArrowRight']]){
  await setLanguage(page,language);expect(await page.locator('#today .icon-next').evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)).toBe(language==='ar'?-1:1);await page.locator('#people-tab').focus();
  for(const [key,tab] of [[on,'birthdays'],[on,'tools'],[back,'birthdays'],[back,'people'],['End','tools'],['Home','people']]){
   await page.keyboard.press(key);await expect(page.locator(`#${tab}-tab`)).toBeFocused();await expect(page.locator(`#${tab}-tab`)).toHaveAttribute('aria-selected','true');await expect(page.locator('[role=tabpanel]:visible')).toHaveAttribute('aria-labelledby',tab+'-tab');
  }
 }
});

test('Arabic digits in a form are only another way to write the same date',async({page})=>{
 const amina=person(1,'آمنة',born(1990,4,18));await keep(page,[amina],{language:'ar'});const link=page.url(),before=await saved(page);
 await rowOf(page,amina).click();await page.locator('#person-edit').click();await expect(page.locator('#birth-day')).toHaveValue('١٨');await expect(page.locator('#birth-year')).toHaveValue('١٩٩٠');
 for(const [day,year,as] of [['١٧','١٩٨٩',born(1989,4,17)],['18','1990',amina.day]]){await page.locator('#birth-day').fill(day);await page.locator('#birth-year').fill(year);await expect(page.locator('#date-preview')).toContainText(date(as,'h',false,'ar'))}
 await page.locator('#save-person').click();
 await expect(page.locator('#modal')).toBeHidden();expect(await saved(page)).toBe(before);expect(page.url()).toBe(link);
});

test('month names are not cut off in the date fields',async({page})=>{
 test.slow();await keep(page,[person(1,'Amina',born(1990,4,18))]);
 const cut=()=>page.locator('#birth-month').evaluate(el=>{const s=getComputedStyle(el),pen=document.createElement('canvas').getContext('2d');pen.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;const room=el.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);return [...el.options].filter(o=>o.value&&pen.measureText(o.text).width>room).map(o=>o.text)});
 for(const [language,widths,text] of [['en',[320,360,390,1280],'100%'],['ar',[320,360,390,1280],'100%'],['en',[360,390],'130%'],['ar',[360,390],'130%'],['en',[320,412],'200%'],['ar',[320,412],'200%']])for(const width of widths){
  await page.setViewportSize({width,height:800});await setLanguage(page,language);await page.evaluate(()=>document.fonts.ready);await largeText(page,text==='100%'?'':text);await page.locator('#add-button').click();
  for(const calendar of ['g','h']){
   await page.locator(`[data-calendar="${calendar}"]`).click();await expect(page.locator('#birth-month option').nth(12)).toContainText(months(calendar,language)[11]);
   expect(await cut(),`${language} ${width} ${calendar} ${text}`).toEqual([]);
  }
 }
});

test('the page cannot be zoomed with two fingers, and follows the text size of the device',async({page})=>{
 await keep(page,[person(1,'Amina',born(1990,4,18))]);
 await expect(page.locator('meta[name=viewport]')).toHaveAttribute('content',/maximum-scale=1,user-scalable=no/);
 // The size set in an iPhone cannot be changed here, so look for the rule that follows it.
 expect(await page.evaluate(()=>{const s=getComputedStyle(document.documentElement);return s.webkitTextSizeAdjust||s.textSizeAdjust})).not.toBe('none');
 const rules=await page.evaluate(async()=>(await fetch('./style.css')).text());expect(rules).not.toMatch(/font(-size)?:[^;}]*\dpx/);expect(rules).toMatch(/pointer:coarse\) \{\s*html,html\[dir=rtl\] \{ font:-apple-system-body; \}/);
 const sizes=()=>page.evaluate(()=>['.row-name','.age-value','.age-unit','#today bdi','#add-button','.people-head'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize)));
 const normal=await sizes();await largeText(page);for(const [i,size] of (await sizes()).entries())expect(size/normal[i]).toBeGreaterThan(1.8);
});

test('less movement and high contrast leave everything usable',async({page,browserName})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await keep(page,family(ENGLISH));
 const moving=()=>page.evaluate(()=>document.getAnimations().length);
 await page.locator('#add-button').click();expect(await moving()).toBe(0);await fillPerson(page,'Karim');await page.locator('#save-person').click();await expect(page.locator('.is-new')).toBeVisible();
 // The new row has its colour for a moment. That is all, and nothing moves.
 expect(await page.evaluate(()=>document.getAnimations().map(({animationName,effect})=>[animationName,effect.target.className,...new Set(effect.getKeyframes().flatMap(frame=>Object.keys(frame)))].filter(name=>!/^(offset|computedOffset|easing|composite|background[A-Z]\w+)$/.test(name))))).toEqual([['arrived','person-row is-new']]);
 expect(await page.locator('.is-new').evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe(await page.locator('.person-row:not(.is-new)').first().evaluate(el=>getComputedStyle(el).backgroundColor));
 if(browserName==='webkit')return; // Safari has no such mode.
 await page.emulateMedia({forcedColors:'active'});
 const look=selector=>page.locator(selector).evaluate(el=>{const s=getComputedStyle(el);return {back:s.backgroundColor,line:s.borderTopWidth+' '+s.borderTopStyle}});
 const [chosen,other]=[await look('#people-tab'),await look('#tools-tab')];expect(chosen.back).not.toBe(other.back);expect(other.line).toBe('1px solid');
 // The answer on Birthdays looks like the chosen page, and the signs in the band can be seen.
 await page.locator('#birthdays-tab').click();expect((await look('[data-birthdays="both"]')).back).toBe(chosen.back);await page.locator('#people-tab').click();expect(await page.locator('.next-line .ui-icon').first().evaluate(el=>getComputedStyle(el).color)).toBe(await page.locator('.next-line').first().evaluate(el=>{const text=document.createElement('i');text.style.color='CanvasText';el.append(text);const {color}=getComputedStyle(text);text.remove();return color}));
 await page.locator('#add-button').click();const [on,off]=[await look('[data-calendar="g"]'),await look('[data-calendar="h"]')];expect(on.back).not.toBe(off.back);expect((await look('#save-person')).line).toBe('1px solid');
});

/* Before the app is there, and when it cannot come. */
test('the right language is there before the app itself',async({browser,baseURL})=>{
 for(const [chosen,locale,dir,wait,heading] of [['ar','en-US','rtl','جارٍ التحميل…','أعياد ميلاد عائلتك في مكان واحد'],['en','ar-SA','ltr','Loading…','Your family’s birthdays in one place']]){
  const context=await browser.newContext({locale,serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage();let release;const gate=new Promise(resolve=>release=resolve);
  try{
   await context.addInitScript(value=>localStorage.setItem('kin.language',value),chosen);await page.route('**/app.js',async route=>{await gate;await route.continue()});await page.goto(baseURL,{waitUntil:'commit'});
   await expect(page.locator('#startup-status')).toHaveText(wait);await expect(page.locator('#startup-status')).toBeVisible();await expect(page.locator('html')).toHaveAttribute('lang',chosen);await expect(page.locator('html')).toHaveAttribute('dir',dir);
   await expect(page.locator('h1')).toBeAttached();await expect(page.locator('h1')).not.toBeVisible();expect(await page.locator('.loading-spinner').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
   release();await expect(page.locator('h1')).toHaveText(heading);await expect(page.locator('h1')).toBeVisible();await expect(page.locator('#startup-status')).toHaveCount(0);
  }finally{release();await context.close()}
 }
});

test('a page opened by double-click says why it does not work',async({browser,browserName})=>{
 test.skip(browserName==='firefox','The Firefox of these tests does open an app from a file.');
 for(const [locale,message] of [['en-GB','Open its web address instead'],['ar-LY','افتحه من عنوانه على الإنترنت']]){
  const context=await browser.newContext({locale}),page=await context.newPage();await page.goto(new URL('../dist/index.html',import.meta.url).href);
  await expect(page.locator('#startup-recovery')).toContainText(message);await expect(page.locator('#startup-recovery button')).toHaveCount(0);await context.close();
 }
});

test('an app that cannot start, or never arrives, says so in the right language and starts when tried again',async({browser,baseURL})=>{
 for(const [language,retry] of [['ar','إعادة المحاولة'],['en','Try again']]){
  const context=await browser.newContext({serviceWorkers:'block'}),page=await context.newPage();let mended=false,giveUp;const waiting=new Promise(resolve=>giveUp=resolve);
  try{
   await context.addInitScript(value=>localStorage.setItem('kin.language',value),language);await page.clock.install();
   // The first time the connection hangs, the second time it fails.
   await page.route('**/app.js',async route=>{if(mended)return route.continue();if(language==='ar')await waiting;await route.abort()});await page.goto(baseURL,{waitUntil:'commit'});if(language==='ar'){await expect(page.locator('#startup-status')).toBeVisible();await page.clock.fastForward(10001)}
   await expect(page.locator('#startup-recovery button')).toHaveText(retry);await expect(page.locator('#startup-status')).toHaveCount(0);await expect(page.locator('h1')).not.toBeVisible();
   mended=true;giveUp();await page.locator('#startup-recovery button').click();await expect(page.locator('#first-person')).toBeVisible();await expect(page.locator('#startup-recovery')).toHaveCount(0);
  }finally{giveUp();await context.close()}
 }
});

test('the letters are the app’s own, and without them nothing is lost',async({page,browser,baseURL})=>{
 const elsewhere=[];page.on('request',request=>{if(!request.url().startsWith(new URL(baseURL).origin)&&!/^(data|blob):/.test(request.url()))elsewhere.push(request.url())});
 await keep(page,family(ARABIC),{language:'ar'});await page.locator('#add-button').click();await page.evaluate(()=>document.fonts.ready);
 expect(await page.evaluate(()=>[...document.fonts].filter(face=>/App Plex/.test(face.family)).map(face=>face.status))).toContain('loaded');expect(elsewhere).toEqual([]);
 // Text is there in another letter until these have come.
 expect(await page.evaluate(()=>[...document.fonts].filter(face=>/App Plex/.test(face.family)).map(face=>face.display))).toEqual(['swap','swap','swap']);
 for(const part of ['#today','.row-name','#add-button','#modal-title','#person-name','#birth-month','#save-person'])expect(await page.locator(part).first().evaluate(el=>getComputedStyle(el).fontFamily),part).toMatch(/^"?App Plex/);
 const context=await browser.newContext({serviceWorkers:'block',locale:'ar',viewport:{width:320,height:850}}),plain=await context.newPage();
 try{
  await plain.route('**/*.woff2',route=>route.abort());await plain.goto(baseURL);await expect(plain.locator('#first-person')).toBeVisible();
  // Ask for every face: the browser only reports a failure once it has tried.
  expect(await plain.evaluate(async()=>{const faces=[...document.fonts].filter(face=>/App Plex/.test(face.family));await Promise.all(faces.map(face=>face.load().catch(()=>{})));return faces.map(face=>face.status)})).toEqual(['error','error','error']);
  await plain.locator('#first-person').click();await fillPerson(plain,'اختبار الخط البديل',{day:'١',month:'1',year:'٢٠٠٠'});await plain.locator('#save-person').click();await expect(names(plain)).toHaveText(['اختبار الخط البديل']);
  await largeText(plain,'150%');expect(await plain.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
 }finally{await context.close()}
});
