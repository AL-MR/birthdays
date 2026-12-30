import {calendars,today,cleanName} from './core.js';
import {yearBounds} from './domain.js';
import {t,language,number,date,yearName,errorText,greeting} from './i18n.js';
import {$,$$,esc,button,birthdayChoice,mountSelection,download,setBusy,SPOKEN} from './ui.js';
import {icon} from './icons.js';
import {familyURL} from './address.js';
import {loadExportFonts,createMeasure,createCalendarDocument,createCardDocument,renderDocumentPage,canvasBlob,documentPDF} from './documents.js';
import {byAge,greetingBirthday,greetingBirthdays,nameList} from './views.js';

const canShare=(name,type)=>{try{return navigator.canShare({files:[new File(['.'],name,{type})]})}catch{return false}};
// The picture has its room from the start, so nothing below it ever moves. What is
// on it can also be read as text.
const stage=shape=>`<div class="stage"><div id="document-preview" class="document-preview ${shape}"></div><p id="document-status" class="document-status" ${SPOKEN}></p><div id="document-text" class="sr-only"></div></div>`;

// Draws the pages again after every choice. "build" describes them, "done" is told
// when they are on screen. An older picture never replaces a newer one, and whoever
// presses a button meanwhile gets what was chosen last.
function createStage({state,build,done=()=>{},called=()=>t('Picture of the card')}){
 const box=$('#document-preview'),line=$('#document-status'),saving=()=>$$('[data-save]');
 let model=null,page=0,turn=0,drawing=0,drawn=null,controller=null,made=null;
 const open=()=>box.isConnected&&$('#modal').open,status=text=>{if(open())line.textContent=text};
 const problem=error=>errorText(error,'This page could not be made. Try again.');
 async function draw(){
  const ticket=++drawing,current=model,{pages,locale}=current;
  const canvas=await renderDocumentPage(pages[page],{scale:Math.min(1.8,1100/pages[page].width)});
  if(ticket!==drawing||!open()){canvas.width=canvas.height=1;return}
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',called(page,pages.length));
  box.replaceChildren(canvas);
  Object.assign($('#document-text'),{dir:locale==='ar'?'rtl':'ltr',lang:locale,innerHTML:`<h3>${esc(pages[page].title)}</h3><ul>${pages[page].text.map(text=>`<li>${esc(text)}</li>`).join('')}</ul>`});
  done(current,page);
 }
 // While somebody types, "wait" for the next letter.
 async function renew(wait){
  const ticket=++turn,newest=()=>ticket===turn&&open();
  drawing++;if(!wait)box.setAttribute('aria-busy','true');
  try{
   await Promise.all([loadExportFonts(),wait&&new Promise(done=>setTimeout(done,wait))]);if(!newest())return;
   model=null;model=build(createMeasure());page=Math.min(page,model.pages.length-1);status('');await draw();
  }catch(error){if(newest()){box.replaceChildren();$('#document-text').replaceChildren();status(problem(error));done(null,page=0)}}
  finally{if(newest()){box.removeAttribute('aria-busy');if(!controller)saving().forEach(b=>b.disabled=!model)}}
 }
 const refresh=(wait=0)=>drawn=renew(wait);
 const go=step=>{if(!model?.pages[page+step])return;page+=step;draw().catch(error=>status(problem(error)))};
 // "make" returns the file. Closing the window stops a long piece of work.
 async function save(trigger,make,{share=false,data=()=>({})}={}){
  if(controller)return;
  const {signal}=controller=new AbortController();
  // The same words are only heard again when the line was empty for a moment.
  status('');setBusy(trigger,true,'One moment…');saving().forEach(b=>b.disabled=true);
  try{
   for(let last;last!==drawn;)await (last=drawn);
   if(!model||signal.aborted)return;
   const file=made?.of===model&&made.page===page?made.file:await make(model,page,{signal,onProgress:(n,total)=>{if(total>1)status(t('Making page {page} of {total}…',{page:number(n),total:number(total)}))}});
   if(signal.aborted||!open())return;
   status('');made={of:model,page,file};
   // Browsers let a page send something only for a few seconds after a press. Twelve pages take
   // a slow phone longer, and then the finished file waits for the next press.
   if(share)try{await navigator.share({files:[file],...data()});return}catch(error){
    if(error.name==='AbortError')return;
    if(navigator.userActivation?.isActive===false){status(t('The file is ready. Press “Send…” again.'));return}
   }
   download(file,file.name);status(t('Download started.'));
  }catch(error){if(error.name!=='AbortError')status(problem(error))}
  finally{controller=null;setBusy(trigger,false);if(open())saving().forEach(b=>b.disabled=!model)}
 }
 state.onDialogClose=()=>{state.onDialogClose=null;turn++;controller?.abort();$('#modal').classList.remove('print-dialog')};
 return {refresh,go,save};
}

// Paper and pictures are often for somebody who reads the other language.
const languages=()=>`<div class="segmented" role="group" aria-label="${t('Language')}"><button type="button" data-locale="ar" lang="ar">العربية</button><button type="button" data-locale="en" lang="en">English</button></div>`;
function chooseLanguage(changed){
 let chosen=language();const all=$$('[data-locale]'),draw=()=>all.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.locale===chosen)));
 all.forEach(b=>b.onclick=()=>{chosen=b.dataset.locale;draw();changed()});draw();
 return ()=>chosen;
}

/* A year of birthdays on paper. */
const wholeYear=(calendar,year)=>{try{return !!yearBounds(calendar,year)}catch{return false}};
// More does not fit into a code that can still be read from paper.
const LONGEST_CODE=2000;
export function openPrint({state,modal,device,which}){
 const {preferences}=device.value,saved=preferences.export??{},sharing=canShare('kul-aam.pdf','application/pdf');
 const years=['g','h'].flatMap(c=>{const [year]=calendars[c].parts(today());return [year,year+1].filter(y=>wholeYear(c,y)).map(y=>[c+'-'+y,yearName(y,c)])});
 modal('Print a calendar',`<div class="fields"><label class="form-field"><span>${t('Year')}</span><select id="print-year">${years.map(([value,name])=>`<option value="${value}">${name}</option>`).join('')}</select></label>
   <label class="form-field"><span>${t('Pages')}</span><select id="print-layout"><option value="annual">${t('Whole year')}</option><option value="monthly">${t('Each month')}</option></select></label>
   ${birthdayChoice('print-birthdays',which==='both'?saved.birthdays??which:which)}
   <div class="form-field"><span>${t('Language')}</span>${languages()}</div>
   <div class="choices"><label class="check-row"><input id="print-ages" type="checkbox"><span>${t('Show ages')}</span></label><label class="check-row"><input id="print-code" type="checkbox"><span>${t('QR code')}</span></label></div>
   <p id="code-note" class="hint" ${SPOKEN}></p></div>
  <div class="print-stage">${stage('a4')}
  <div class="page-controls"><button type="button" id="previous-page" class="button secondary" aria-label="${t('Previous page')}">${t('Previous')}</button><span id="page-count" ${SPOKEN}></span><button type="button" id="next-page" class="button secondary" aria-label="${t('Next page')}">${t('Next')}</button></div></div>
  <div id="print-selection"></div>
  <p id="print-note" class="hint" ${SPOKEN}></p>
  <div class="dialog-actions">${button('save-pdf','Save to print (PDF)','primary')}${sharing?button('share-pdf','Send…'):''}</div>`);
 $$('#save-pdf,#share-pdf').forEach(b=>b.dataset.save='');$('#modal').classList.add('print-dialog');
 // It begins like the last time, unless the page shows the birthdays of one calendar only.
 // Wall calendars are printed for the year ahead, so the last two months of a
 // year already suggest the next one.
 const c=(which==='both'?saved.calendar:which)==='h'?'h':'g',[year,month]=calendars[c].parts(today()),ahead=c+'-'+(year+1);
 $('#print-year').value=month>=11&&years.some(([value])=>value===ahead)?ahead:c+'-'+year;
 $('#print-layout').value=saved.layout==='monthly'?'monthly':'annual';$('#print-ages').checked=saved.showAges===true;$('#print-code').checked=saved.code===true;
 // A year can pass without the birthday of a newborn, or in the shorter Hijri year
 // without a Gregorian one. Nobody should think that somebody was forgotten. It is said
 // in the place of the usual hint, so that nothing moves. What a code means stands right
 // below its tick, where it is seen before anything is printed.
 let said='';const say=(without,code='')=>{
  const text=without.length?t('No birthday in this year: {names}.',{names:nameList(without)}):t('Open the file to print it, or take it to a print shop.'),about=code&&t(code);
  if(text!==said)$('#print-note').innerHTML=said=text;
  if($('#code-note').textContent!==about)$('#code-note').textContent=about;
 };
 let ids=state.people.map(p=>p.id);const locale=chooseLanguage(()=>paper.refresh());
 const paper=createStage({state,build(measure){
  const [calendar,year]=$('#print-year').value.split('-'),layout=$('#print-layout').value,birthdays=$('#print-birthdays').value,showAges=$('#print-ages').checked,code=$('#print-code').checked;
  const people=state.people.filter(p=>ids.includes(p.id));if(!people.length){say([]);throw Error('Select at least one person.')}
  // The code opens the people who are ticked here, and nobody else.
  const link=code?familyURL(people):'',long=link.length>LONGEST_CODE;
  const model=createCalendarDocument(people,{calendar,year:+year,layout,birthdays,locale:locale(),showAges,link:long?'':link},measure);
  say(people.filter(p=>!model.events.some(e=>e.person.id===p.id)),long?'These are too many people for one QR code. Choose fewer.':code?'Whoever scans the QR code can see the names and birth dates of the people chosen here.':'');
  return model;
 },called:(page,total)=>t('Preview of page {page} of {total}',{page:number(page+1),total:number(total)}),done(model,page){
  const total=model?.pages.length??1,where=t('Page {page} of {total}',{page:number(page+1),total:number(total)});
  $('.page-controls').classList.toggle('one-page',total===1);if($('#page-count').textContent!==where)$('#page-count').textContent=where;
  // Not "disabled": then the keyboard would lose its place at the last page.
  $('#previous-page').setAttribute('aria-disabled',page===0);$('#next-page').setAttribute('aria-disabled',page===total-1);
 }});
 const pdf=async(model,_,options)=>new File([await documentPDF(model,options)],model.name+'.pdf',{type:'application/pdf'});
 $('#save-pdf').onclick=e=>paper.save(e.currentTarget,pdf);
 $('#share-pdf')?.addEventListener('click',e=>paper.save(e.currentTarget,pdf,{share:true}));
 $('#previous-page').onclick=()=>paper.go(-1);$('#next-page').onclick=()=>paper.go(1);
 // What somebody changes here is remembered, and not what the page had chosen for them.
 const keys={'print-year':'calendar','print-layout':'layout','print-birthdays':'birthdays','print-ages':'showAges','print-code':'code'};
 $$('.fields :is(select,input)').forEach(el=>el.onchange=()=>{device.set('export',{...preferences.export,[keys[el.id]]:el.type==='checkbox'?el.checked:el.value.split('-')[0]});paper.refresh()});
 say([]);mountSelection($('#print-selection'),byAge(state.people),{changed:next=>{ids=next;paper.refresh()}});
}

/* A picture and a few words for somebody's birthday. */
export function openGreeting({state,modal,copy,device},person,calendar){
 const {preferences}=device.value,near=greetingBirthdays(person,today()),sharing=canShare('card.png','image/png');
 let event=greetingBirthday(person,today(),calendar);if(!event)return;
 modal('Birthday greeting',`${stage('square')}
  ${near.length>1?`<div class="form-field"><span>${t('For which birthday?')}</span><div class="segmented" role="group" aria-label="${t('For which birthday?')}">${near.map(({calendar:c,day})=>`<button type="button" data-event="${c}">${icon(c==='g'?'sun':'moon')}<span>${date(day,c,true)}</span></button>`).join('')}</div></div>`:''}
  <label class="form-field"><span>${t('Name on the card')}</span><input id="greeting-name" maxlength="80" autocomplete="off" dir="auto" value="${esc(person.name)}"></label>
  <div class="choices"><label class="check-row"><input id="greeting-age" type="checkbox"><span>${t('Show the age')}</span></label>${languages()}</div>
  <div class="dialog-actions">${sharing?button('share-image','Send…','primary'):''}${button('save-image','Save picture',sharing?'secondary':'primary')}${button('copy-greeting','Copy as text')}</div>`);
 $$('#share-image,#save-image').forEach(b=>b.dataset.save='');
 const locale=chooseLanguage(()=>card.refresh());$('#greeting-age').checked=preferences.greetingAge===true;
 // Nobody writes a full name to their father. What is typed here is not saved.
 const showAge=()=>$('#greeting-age').checked,called=()=>cleanName($('#greeting-name').value)||person.name;
 const words=()=>greeting(called(),showAge()?event.turns:0,event.calendar,locale());
 const card=createStage({state,build:measure=>createCardDocument({...event,person:{...event.person,name:called()}},{locale:locale(),showAges:showAge()},measure)});
 const choices=$$('[data-event]'),mark=()=>choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.event===event.calendar)));mark();
 choices.forEach(b=>b.onclick=()=>{event=near.find(e=>e.calendar===b.dataset.event);mark();card.refresh()});
 $('#greeting-age').onchange=()=>{device.set('greetingAge',showAge());card.refresh()};
 const image=async(model,page,{signal})=>new File([await canvasBlob(await renderDocumentPage(model.pages[page],{scale:2,signal}))],model.name+'.png',{type:'image/png'});
 $('#save-image').onclick=e=>card.save(e.currentTarget,image);
 $('#share-image')?.addEventListener('click',e=>card.save(e.currentTarget,image,{share:true,data:()=>({text:words()})}));
 $('#copy-greeting').onclick=()=>copy(words(),{message:'Copied.',title:'Copy as text'});
 $('#greeting-name').oninput=()=>card.refresh(250);
 card.refresh();$('#modal-title').focus({preventScroll:true});
}
