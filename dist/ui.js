import {t,language,digitStyle,number,quantity,date} from './i18n.js';
import {nameFilter,namesakes} from './domain.js';
import {icon} from './icons.js';
export const $=s=>document.querySelector(s);
export const $$=s=>[...document.querySelectorAll(s)];
export const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// A name keeps its own direction, and "Al-Sayed" stays on one line.
export const nameTag=name=>`<bdi>${esc(name).split(' ').map(word=>/^[^-]{1,5}-[^-]{1,9}$/.test(word)?`<span class="whole">${word}</span>`:word).join(' ')}</bdi>`;
// A date goes to the next line as a whole.
export const together=text=>`<span class="together">${text}</span>`;
const actionIcons={'copy-share':'copy','native-share':'share','share-file':'backup','share-pdf':'share','share-image':'share','save-pdf':'download','save-image':'download','copy-greeting':'copy','person-greeting':'gift','person-edit':'edit','download-calendar':'bell','save-person':'check','save-another':'plus','first-person':'plus','have-link':'folder','copy-install-link':'copy'};
export const button=(id,key,kind='secondary',type='button')=>`<button id="${id}" type="${type}" class="${kind==='quiet'?'quiet':'button '+kind}">${actionIcons[id]?icon(actionIcons[id]):''}<span>${t(key)}</span></button>`;
const busyButtons=new WeakMap();
export function setBusy(el,busy,key='Saving…'){
 if(el?.tagName!=='BUTTON')return;
 if(busy){
  if(!busyButtons.has(el))busyButtons.set(el,{html:el.innerHTML,disabled:el.disabled,focused:el===document.activeElement});
  el.disabled=true;el.setAttribute('aria-busy','true');el.classList.add('is-busy');el.innerHTML='<span>'+t(key)+'</span>';
 }else if(busyButtons.has(el)){
  const previous=busyButtons.get(el);el.innerHTML=previous.html;el.disabled=previous.disabled;
  el.removeAttribute('aria-busy');el.classList.remove('is-busy');busyButtons.delete(el);
  // A button that is switched off loses the focus.
  if(previous.focused&&[null,document.body].includes(document.activeElement))el.focus({preventScroll:true});
 }
}
const isThere=el=>!!el?.isConnected&&el!==document.body&&el.getClientRects().length>0&&!el.disabled;
// Somebody can be on the page several times: in the list, with two birthdays, and above it
// among the next ones. "key" says which of them is meant: the birthday, its calendar and its
// day. After a correction the day is another one, but it is still the same birthday.
export function rowOf(person,key,within=''){
 const rows=$$(within+'[data-person="'+person+'"]').filter(isThere),its=row=>row.dataset.eventKey,which=key?.replace(/\d+$/,'');
 return rows.find(row=>its(row)===key)??rows.find(row=>which&&its(row)?.startsWith(which))??rows[0];
}
// What had the focus may have been drawn anew. Then the same thing gets it again. When it is
// simply gone, the browser itself goes on from that place, so leave that alone.
function sameAgain(el){
 if(isThere(el)||!el)return el;
 return el.id?$$('#'+CSS.escape(el.id)).find(isThere):el.dataset.person?rowOf(el.dataset.person,el.dataset.eventKey):undefined;
}
const openPage=()=>[$('[role="tab"][aria-selected="true"]'),$('#add-button')].find(isThere);
// A message has gone, and the keyboard was in it. Unless its button leads somewhere, go back
// to where the keyboard came from, or on with the first thing to press on the screen.
export function goOnFrom(el){
 if($('#modal').open||isThere(document.activeElement))return;
 const inSight=()=>$$('.page button').find(b=>isThere(b)&&b.getBoundingClientRect().top>=0&&!covered(b));
 (sameAgain(el)??inSight()??openPage())?.focus({preventScroll:true});
}
export function keepFocus(change){
 const had=document.activeElement;change();
 if(had&&had!==document.body&&!isThere(had)&&!$('#modal').open)sameAgain(had)?.focus({preventScroll:true});
}
// Safari first lays out a page or a window without what is new in it, because the styles ask
// how wide it is (@container). It would be too short for that moment, and jump to its top.
// Since version 27 it also tries to hold what is on the screen, and then goes by that moment.
// What was pressed stays under the finger, however long the words above it are now.
export function keepPlace(box,change,pressed){
 const {minHeight,overflowAnchor}=box.style,top=()=>pressed?.getBoundingClientRect().top??0,before=top();
 box.style.minHeight=box.offsetHeight+'px';box.style.overflowAnchor='none';
 box.getBoundingClientRect();change();box.getBoundingClientRect();
 Object.assign(box.style,{minHeight,overflowAnchor});
 if(pressed)scrollBy({top:top()-before,behavior:'instant'});
}
// A note on the page with its buttons, or none. Whoever comes to the first of them with the
// keyboard also hears what the note says.
export function drawNote(box,html='',buttons=[]){
 const had=[...box.querySelectorAll('button')].indexOf(document.activeElement),word=document.activeElement?.textContent;
 box.hidden=!html;
 box.innerHTML=html&&`<span id="${box.id}-text">${html}</span><div class="notice-actions">${buttons.map(([label,,id],i)=>`<button type="button" ${id?`id="${id}"`:''} ${i?'':`aria-describedby="${box.id}-text"`}>${t(label)}</button>`).join('')}</div>`;
 const all=[...box.querySelectorAll('button')];all.forEach((el,i)=>{el.onclick=buttons[i][1]});
 if(had>=0)(all.find(el=>el.textContent===word)??all[had])?.focus({preventScroll:true});
}
// Whoever moves with the keyboard must not end up behind something that stays in view: the
// pages at the bottom of a phone, or a message, which can be of any height. For a message the
// page gets longer at its end, and it stays that long. What stands there would move otherwise
// when the message goes, also under a finger.
let room=0;
function scrollRoom(on){
 const root=document.documentElement,over=[$('.view-tabs'),$('#toast')].filter(el=>isThere(el)&&getComputedStyle(el).position==='fixed');
 const behind=Math.max(0,...over.map(el=>innerHeight-el.getBoundingClientRect().top));
 root.style.setProperty('--behind',behind+'px');
 if(on&&over.includes($('#toast'))){room=Math.max(room,behind);root.style.setProperty('--room',room+'px')}
 root.toggleAttribute('data-scroll-room',on);
}
export function createDialogs(state){
 const box=$('#modal');
 let opener=null,activation=null,returnTo=null,lastFocus=null,press=null,shown=0,returned=true;
 // Many people press everything twice. The second press must not hit what has come up
 // under the finger meanwhile, nor fold away again what the first one has unfolded. On a
 // slow phone that takes a moment, so the time counts from when a window can be seen.
 const turn=()=>requestAnimationFrame(()=>{shown=performance.now()});
 // A press on a label goes on to its box by itself, and that is still the same press.
 const again=({timeStamp:at,clientX:x,clientY:y,detail,target})=>press&&detail>0&&target!==press.on.control&&at-Math.max(press.at,shown)<500&&Math.hypot(x-press.x,y-press.y)<30
  &&(press.on.matches?.('summary')||!press.on.contains(document.elementFromPoint(press.x,press.y)));
 document.addEventListener('mousedown',event=>{if(again(event))event.preventDefault()},true);
 document.addEventListener('click',event=>{
  if(again(event)){event.preventDefault();event.stopImmediatePropagation();return}
  const on=event.target.closest?.('button,a,select,input,textarea,summary')??null;
  press={at:event.timeStamp,x:event.clientX,y:event.clientY,on:on??event.target.closest?.('label')??event.target};
  if(!box.contains(event.target))activation=on;
 },true);
 // Whoever holds Enter a little too long has pressed it once. The next button would hear it too.
 document.addEventListener('keydown',event=>{if(event.repeat&&event.key==='Enter'&&!event.target.matches?.('textarea'))event.preventDefault()},true);
 // Whoever has pressed a key has seen what is there now.
 for(const typed of ['keydown','input'])document.addEventListener(typed,()=>{press=null},true);
 box.addEventListener('focusin',event=>{lastFocus=event.target});
 // Firefox leaves something half behind a bar when the keyboard comes to it.
 document.addEventListener('keydown',event=>{if(event.key==='Tab'){scrollRoom(true);requestAnimationFrame(()=>{const el=document.activeElement;if(isThere(el)&&covered(el))el.scrollIntoView({block:'nearest'})})}},true);
 document.addEventListener('pointerdown',()=>scrollRoom(false),true);
 // Once for each window. The browser tells a moment late that it has closed, and somebody
 // may have gone on by then.
 function restoreFocus(){
  if(box.open||returned)return;
  returned=true;
  if(typeof returnTo==='function')returnTo();else if(isThere(returnTo))focusField(returnTo);else (sameAgain(opener)??openPage())?.focus();
 }
 function confirmLeave(){if(state.saving)return false;if(state.pendingDraft?.()&&!window.confirm(t('Discard your unsaved changes?')))return false;state.pendingDraft=null;return true}
 // "next" is what gets the focus then, or a function that gives it. Otherwise it goes back.
 function close(next=null){if(!confirmLeave())return false;returnTo=typeof (next?.focus??next)==='function'?next:null;turn();box.close();queueMicrotask(restoreFocus);return true}
 // Every dialog opens at its title. Focus goes to the first field somebody types
 // in, or to the title when there is none or it sits below the fold.
 function modal(title,html){
  if(!box.open){
   opener=activation?.isConnected?activation:document.activeElement;activation=null;returnTo=null;
   // In the next message the same button means something else.
   if(opener?.closest('#toast'))opener=null;
  }
  hush();turn();state.onDialogClose?.();state.onNewDay=state.pendingDraft=null;box.onclose=null;
  $('#modal-title').textContent=t(title);$('#modal-body').innerHTML=html;
  if(!box.open)box.showModal();
  returned=false;
  const field=[...$('#modal-body').querySelectorAll('input:not([type=checkbox],[type=radio],[type=file],[readonly]),textarea:not([readonly])')].find(el=>!el.disabled&&el.getClientRects().length);
  field?.focus({preventScroll:true});box.scrollTop=0;
  if(!field||field.getBoundingClientRect().bottom>box.getBoundingClientRect().bottom)$('#modal-title').focus({preventScroll:true});
 }
 $('#close-modal').onclick=close;
 box.addEventListener('cancel',e=>{e.preventDefault();close()});
 box.addEventListener('close',event=>{
  // It comes a moment later. Then the next window may be open already, and nothing of this
  // is about that one.
  if(box.open){event.stopImmediatePropagation();return}
  // Browsers force a dialog shut on a repeated Escape or Back, even after the
  // person chose to keep editing. The form is still there, so show it again.
  if(state.pendingDraft?.()){const field=lastFocus;box.showModal();if(box.contains(field))field.focus();return}
  state.onDialogClose?.();restoreFocus();
 });
 box.addEventListener('click',e=>{if(e.target===box){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
 window.addEventListener('beforeunload',e=>{if(state.pendingDraft?.()){e.preventDefault();e.returnValue=''}});
 return {modal,close,confirmLeave,openedFrom:()=>opener?.dataset?.eventKey,pressed:()=>press.on};
}
export function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// Steps to follow, numbered in the digits that the reader has chosen. A web address
// stays in one piece, and goes on after a dot only where a line is too short for it.
export const numbered=keys=>`<ol class="steps${language()==='ar'&&digitStyle()==='arab'?' arabic-digits':''}">${keys.map(key=>`<li>${t(key).replace(/\w+(?:\.\w+)+/g,address=>`<bdi class="web-address" dir="ltr">${address.replaceAll('.','.<wbr>')}</bdi>`)}</li>`).join('')}</ol>`;
// Something above a row changes its height, and WebKit may scroll by itself. The
// row stays where it is on the screen, so that the next tap does not hit another.
function keepInPlace(row,change){
 const box=row.closest('dialog'),place=()=>row.getClientRects()[0]?.top,top=place();
 const hold=()=>{const moved=place()-top;if(moved)box.scrollTop+=moved};
 change();hold();requestAnimationFrame(hold);
}
// Of a box to tick the whole row counts.
function covered(el){
 const {left,width}=el.getBoundingClientRect(),{top,bottom}=(el.closest('.check-row')||el).getBoundingClientRect(),row=el.closest('label')||el,seen=y=>row.contains(document.elementFromPoint(left+width/2,y));
 return !seen(top+2)||!seen(bottom-2);
}
// Where the app itself sends somebody, no bar may cover the field, or the question
// it belongs to.
export function focusField(field,whole=field){
 field.focus({preventScroll:true});
 if(covered(whole))whole.scrollIntoView({block:'center',behavior:'auto'});
}
// A screen reader reads what is wrong together with the field, and with no other field.
export function markWrong(field,line,text){
 $$('[aria-describedby="'+line.id+'"]').forEach(el=>el.removeAttribute('aria-describedby'));
 line.textContent=text;field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',line.id);
}
// It stands directly below the field, where it is seen above a keyboard as well. When the
// keyboard is in that field already, nothing would be read again.
export function tellBelow(field,line,text){
 const row=field.closest('.date-fields,.form-field'),there=document.activeElement===field;
 row.after(line);markWrong(field,line,text);focusField(field,row);if(there)say(text);
}
// Another family is on screen: go on from its title, which also says whose it is.
export const focusTitle=()=>$('#page-title').focus({preventScroll:true});
// What has happened, for whoever cannot see it. A screen reader only speaks what changes in a
// place that has been there before, and only after it has told where the focus went. It cannot
// reach the page behind a window, so there is one such place in each.
// "text" can be a function, for what depends on where the focus is by then.
let sayings=[],speaking;
const hush=()=>$$('.said').forEach(el=>el.replaceChildren());
export function say(text){
 hush();sayings.push(text);clearTimeout(speaking);
 speaking=setTimeout(()=>{
  const all=sayings.map(text=>typeof text==='function'?text():text).filter(Boolean);sayings=[];
  $($('#modal').open?'#modal .said':'body>.said').textContent=[...new Set(all)].join(' ');speaking=setTimeout(hush,10000);
 },300);
}
// A line that is read out whenever it changes. The screen reader of Linux says nothing about
// role="status" when the words are directly in it.
export const SPOKEN='aria-live="polite" aria-atomic="true"';
// Both birthdays of everybody, or those of one calendar.
export const birthdayChoice=(id,which)=>`<label class="form-field"><span>${t('Birthdays')}</span><select id="${id}">${[['both','Both calendars'],['g','Gregorian'],['h','Hijri']].map(([value,key])=>`<option value="${value}"${value===which?' selected':''}>${t(key)}</option>`).join('')}</select></label>`;
// Which people. It stays closed and says who is chosen, because it is nearly always
// everybody. When it is not, the chosen ones come first. For one person there is
// nothing to choose, unless "nobody" is an answer too.
export function mountSelection(root,records,{selected=records.map(p=>p.id),changed=()=>{},nobody=false}={}){
 const ids=new Set(selected),single=records.length<2,shared=namesakes(records);records=[...records].sort((a,b)=>ids.has(b.id)-ids.has(a.id));
 root.hidden=single&&!nobody;
 root.innerHTML=`<details class="choose" ${ids.size===records.length?'':'open'}><summary><span class="choose-title">${t('People')}</span><span class="selection-count" ${SPOKEN}></span>${icon('chevron')}</summary>
  <label class="check-row check-all" ${single?'hidden':''}><input type="checkbox" class="selection-all"><span></span></label>
  ${records.length>8?`<input class="selection-search" type="search" dir="auto" autocomplete="off" aria-label="${t('Search family')}" placeholder="${t('Search')}">`:''}
  <div class="check-list">${records.map(p=>`<label class="check-row"><input class="selection-person" type="checkbox" value="${p.id}" ${ids.has(p.id)?'checked':''}><span>${nameTag(p.name)}${shared.has(p.id)?`<span class="meta">${date(p.day,p.calendar)}</span>`:''}</span></label>`).join('')}</div>
  <p class="selection-empty hint" ${SPOKEN}></p></details>`;
 const inputs=[...root.querySelectorAll('.selection-person')],rows=inputs.map(i=>i.closest('label')),all=root.querySelector('.selection-all'),search=root.querySelector('.selection-search');
 const values=()=>inputs.filter(i=>i.checked).map(i=>i.value);
 // While searching, "everyone" is whoever was found. Nobody is ticked unseen.
 const shown=()=>inputs.filter((_,i)=>!rows[i].hidden);
 function drawAll(){
  const list=shown(),n=list.filter(i=>i.checked).length;
  all.checked=n===list.length&&n>0;all.indeterminate=n>0&&n<list.length;all.disabled=!list.length;
  all.nextElementSibling.textContent=t(search?.value.trim()?'Everyone found':'Everyone');
 }
 function update(){
  const n=values().length;drawAll();
  root.querySelector('.selection-count').textContent=n===inputs.length?t('Everyone ({count})',{count:number(n)}):n?t('{shown} of {people}',{shown:number(n),people:quantity(inputs.length,'person',undefined,{after:true})}):t('Nobody');
  changed(values());
 }
 inputs.forEach(i=>i.onchange=()=>keepInPlace(i.closest('label'),update));all.onchange=()=>{shown().forEach(i=>i.checked=all.checked);keepInPlace(all.closest('label'),update)};
 if(search)search.oninput=()=>{const found=nameFilter(search.value,records.map(p=>p.name));rows.forEach((row,i)=>row.hidden=!found(records[i].name));root.querySelector('.selection-empty').textContent=rows.some(row=>!row.hidden)?'':t('Nobody with this name');drawAll()};
 update();return {values};
}
