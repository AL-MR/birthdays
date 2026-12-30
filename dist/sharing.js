import {decode,today,mergePlan,merge,sameDetails,cleanName,familyHash,fingerprint} from './core.js';
import {t,language,number,quantity,date,calendarName,sep,list,errorText,linkErrorText} from './i18n.js';
import {createBackup,readBackup,MAX_BACKUP_BYTES} from './backup.js';
import {searchKey} from './domain.js';
import {$,$$,esc,nameTag,together,button,mountSelection,download,focusField,tellBelow,focusTitle,say} from './ui.js';
import {familyURL} from './address.js';
import {icon} from './icons.js';
import {byAge} from './views.js';
import QRCode from './vendor/qr.js';

const LONG_LINK=2000;
function drawQR(canvas,url){
 const qr=new QRCode(-1,1);qr.addData(url);qr.make();
 const n=qr.getModuleCount(),scale=Math.ceil(960/(n+8)),ctx=canvas.getContext('2d');
 canvas.width=canvas.height=(n+8)*scale;canvas.classList.toggle('dense',n>69);
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#24213d';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(qr.isDark(r,c))ctx.fillRect((c+4)*scale,(r+4)*scale,scale,scale);
}

// What a received list would change. The same birthday and the same name written
// another way, like أحمد and احمد: the family has this person already. Twins may
// have such names, so only when there is no second one in either list. The calendar in
// which a birth date was typed changes nothing for anybody, so nobody is asked about it.
export function compared(existing,incoming){
 const plan=mergePlan(existing,incoming),typed=({local,incoming:p})=>sameDetails({...local,calendar:p.calendar},p);
 plan.duplicates.push(...plan.conflicts.filter(typed).map(c=>c.incoming));plan.conflicts=plan.conflicts.filter(c=>!typed(c));
 const spelling=p=>{const name=searchKey(p.name);return name&&p.day+name},only=(rows,key)=>rows.filter(x=>spelling(x)===key).length===1;
 const respelled=plan.added.filter(p=>{const key=spelling(p);return key&&only(existing,key)&&only(incoming,key)});
 if(respelled.length){
  const keys=respelled.map(spelling);
  plan.duplicates.push(...respelled);plan.added=plan.added.filter(p=>!respelled.includes(p));plan.absent=plan.absent.filter(x=>!keys.includes(spelling(x)));
 }
 return plan;
}

export function createSharing({state,modal,close,commit,toast,notice,ownFamily,ownAddress,showShared,settings,changeLanguage}){
 async function copy(text,{message='Link copied. Keep it somewhere safe.',title='Copy your family link'}={}){
  try{await navigator.clipboard.writeText(text)}
  catch{
   modal(title,`<p class="hint">${t('This browser does not copy by itself. Copy the text below.')}</p><textarea id="manual-copy" readonly aria-label="${t(title)}">${esc(text)}</textarea>`);
   $('#manual-copy').focus({preventScroll:true});$('#manual-copy').select();return false;
  }
  toast(message);return true;
 }
 async function copyFamilyLink(){if(await copy(familyURL(state.people)))settings.markKept(state.people)}
 function saveCopy(records){
  const day=new Date(today()*86400000).toISOString().slice(0,10);
  download(new Blob([createBackup(records)],{type:'application/json;charset=utf-8'}),'kul-aam-family-'+day+'.json');
  settings.markKept(records);
 }
 // Everybody, with one press. The file is the same that "Open" reads.
 function backup(){
  if(state.demo||state.viewOnly||!state.people.length)return;
  saveCopy(state.people);toast('The copy is downloading. The file is still on this device, so send it to yourself too.');
 }

 function share(){
  if(state.demo||!state.people.length)return;
  modal('Share family',`<div class="instead"><p class="hint of-family">${t('Whoever opens the link sees these names and birth dates, and can keep them. Send it only to people you trust.')}</p><p class="hint of-app">${t('This link only opens the app, without your family.')}</p></div>
   <div id="share-selection"></div>
   <div id="share-long" class="form-preview" hidden><p>${t('This is a long link, and some apps cut long links. A file is safer.')}</p>${button('share-file','Save as a file')}</div>
   <figure id="share-qr" class="share-qr"><canvas id="qr" aria-label="${t('QR code for this link')}" role="img"></canvas><figcaption>${t('Beside each other? Point the other phone’s camera at this code.')}</figcaption></figure>
   <p class="hint of-family">${t('The link holds the family as it is now, so send it again after changes. Send it to yourself too, in case this device is lost.')}</p>
   <div class="dialog-actions">${navigator.share?button('native-share','Send…','primary')+button('copy-share','Copy link'):button('copy-share','Copy link','primary')}</div>`);
  let selected=[],url='';
  const kept=()=>{if(selected.length)settings.markKept(selected)};
  // The address of the page has the family in it. So whoever only wants to show the app to
  // somebody gets another one here, by ticking nobody. The words change in their place.
  mountSelection($('#share-selection'),byAge(state.people),{nobody:true,changed:ids=>{
   selected=state.people.filter(p=>ids.includes(p.id));url=familyURL(selected);
   const any=selected.length>0,long=url.length>LONG_LINK;$('#share-long').hidden=!long;$('#share-qr').hidden=long;
   $$('.of-family').forEach(el=>el.classList.toggle('unseen',!any));$('.of-app').classList.toggle('unseen',any);if(!any)say(()=>selected.length?'':$('.of-app')?.textContent);
   if(!long)drawQR($('#qr'),url);
  }});
  $('#copy-share').onclick=async()=>{if(await copy(url,{message:selected.length?'Link copied. Paste it into a message.':'Link copied. It only opens the app, without your family.',title:'Copy link'}))kept()};
  $('#share-file').onclick=()=>{saveCopy(selected);toast('The file is downloading. Attach it to a message.')};
  let shared=-Infinity;
  $('#native-share')?.addEventListener('click',async()=>{
   const again=performance.now()-shared<5000;shared=performance.now();
   try{await navigator.share(selected.length?{title:t('Our family birthdays'),text:t('Our family birthdays. Open this link to see everyone:'),url}:{title:document.title,url});kept()}
   // A second tap while the phone is still opening its own window is no error.
   catch(error){if(error.name!=='AbortError'&&!(again&&error.name==='InvalidStateError'))toast('Sending is not possible here. Use Copy link.',{tone:'error'})}
  });
  $('#modal-title').focus({preventScroll:true});
 }

 function openImport(){
  modal('Open a family link or copy',`<p class="hint">${t('You see who is in it before anything is saved.')}</p>
   <form id="import-form" novalidate><label class="form-field"><span>${t('Family link')}</span><textarea id="import-url" dir="ltr" aria-required="true" placeholder="${t('Paste the link, or the whole message')}" spellcheck="false" autocapitalize="off"></textarea></label><p id="import-error" class="form-error"></p><div class="dialog-actions">${button('review-import','Continue','primary','submit')}</div></form>
   <div class="backup-import"><label class="form-field"><span>${t('Or a saved copy')}</span><span class="button secondary file-button">${icon('folder')}<span>${t('Choose a file')}</span><input type="file" id="backup-file" accept=".json,application/json"></span></label><p id="backup-error" class="form-error"></p></div>`);
  const link=$('#import-url'),wrong=$('#import-error'),input=$('#backup-file'),problem=$('#backup-error');
  // Whoever goes on, with a link or with a file, has seen what was wrong before.
  const clear=()=>{for(const field of [link,input])field.removeAttribute('aria-invalid');wrong.textContent=problem.textContent=''};
  link.oninput=clear;
  $('#import-form').onsubmit=e=>{
   e.preventDefault();clear();
   try{
    const hash=familyHash(link.value);if(!hash)throw Error('Paste the whole family link.');
    const rows=decode(hash);if(!rows.length)throw Error('There is nobody in this list.');
    review(rows);
   }catch(error){tellBelow(link,wrong,linkErrorText(error))}
  };
  input.onchange=async()=>{
   const file=input.files?.[0];if(!file)return;
   clear();
   try{
    if(file.size>MAX_BACKUP_BYTES)throw Error('This file is too large to be a copy of a family. Choose another file.');
    const rows=readBackup(await file.text().catch(()=>{throw Error('This file could not be read. Choose another file.')}));
    if(!rows.length)throw Error('There is nobody in this list.');
    if($('#modal').open&&input.isConnected)review(rows);
   }catch(error){if(problem.isConnected)tellBelow(input,problem,errorText(error,'This file is damaged. Choose another copy.'))}
   // The same file can be chosen again.
   finally{input.value=''}
  };
 }

 // What is different in one version of a person. A date is shown in both calendars: one relative
 // may have typed the Gregorian date and another the Hijri one.
 function details(person,other){
  const same=person.name===other.name,parts=same?[]:[nameTag(person.name)];
  if(same||person.day!==other.day)parts.push(together(date(person.day)),together(date(person.day,'h')));
  if(same&&person.day===other.day)parts.push(t('Entered in {calendar}',{calendar:calendarName(person.calendar)}));
  return parts.join(sep());
 }
 const choice=(name,value,className,key,text='',checked=false)=>`<label class="check-row"><input type="radio" name="${name}" value="${value}" class="${className}" ${checked?'checked':''}><span>${t(key,{details:text})}</span></label>`;
 // Ask before anything received is saved. Nobody is ever removed here. "unsaved"
 // are people of this tab that are in no storage. saved() is called once somebody
 // has decided: then this was the only copy, so there is no Undo. "viewed" is a family
 // that somebody has looked at already. "unticked" is who was left out before the window
 // was drawn again.
 function review(received,{fromURL=false,unsaved=false,saved=null,viewed=false,unticked=[]}={}){
  const incoming=received.map(p=>({...p,name:cleanName(p.name)||t('Unnamed')}));
  const existing=ownFamily(),plan=(unsaved?mergePlan:compared)(existing,incoming),first=!existing.length,mayView=fromURL&&!viewed;
  const nothingNew=!first&&!plan.added.length&&!plan.conflicts.length;
  const reopen=()=>review(received,{fromURL,unsaved,saved});
  // Two phones may hold the same person with a date that is a little off, or under another
  // name, and nobody should be in the family twice by accident. So the same name with another
  // date is a question. Up to three days apart it is nearly always the same person, also when
  // the other list has both dates already, and the own details stay unless somebody says
  // otherwise. Further away it may be a cousin. Nobody would notice that a cousin is missing,
  // so there has to be an answer. Another name on the same day is only pointed out, and left
  // unticked. Where unticked means deleted, everybody stays ticked.
  const apart=(x,p)=>Math.abs(x.day-p.day);
  const namesake=p=>{const name=searchKey(p.name);return name?existing.filter(x=>searchKey(x.name)===name&&(apart(x,p)<4||apart(x,p)<400&&plan.absent.includes(x))).sort((a,b)=>apart(a,p)-apart(b,p)):[]};
  const known=p=>[...new Set([...plan.absent.filter(x=>x.day===p.day),...namesake(p)])];
  const doubtful=saved?[]:plan.added.map(p=>({local:namesake(p)[0],incoming:p})).filter(({local})=>local);
  const listed=plan.added.filter(p=>!doubtful.some(d=>d.incoming===p));
  const hint=known=>known.length?`<span class="meta known">${t('Perhaps already in your family: {person}.',{person:list(known.map(x=>nameTag(x.name)+` (${date(x.day)})`))})}${saved?'':' '+t('Tick only if this is someone else.')}</span>`:'';
  let finished=false;const opened=location.hash;
  const mark=fingerprint(received),{device}=settings,here=plan.duplicates.length;
  const intro=nothingNew?`<p>${t('Nothing new here. Your family already has everyone in it.')}</p>`:`<p class="hint">${first?t(mayView?'Keep this family on this device, or just look at it. Nothing is saved until you choose.':'Choose the people to keep on this device. Nothing is saved until you choose.')
   :unsaved?t('Another tab saved a different list. In this tab: {incoming}. Saved now: {existing}.',{incoming:quantity(incoming.length,'person'),existing:quantity(existing.length,'person')})
   :(here?t('Already in your family: {people}.',{people:quantity(here,'person')})+' ':'')+t('Nobody is removed from your family.')}</p>`;
  const added=listed.length?`<h3 class="field-label">${t(first?'People':'New people')}</h3><p class="hint">${t(saved?'Anyone left unticked will be deleted.':'Anyone left unticked will not be added.')}</p><div class="check-list">${byAge(listed).map(p=>{const others=known(p);return `<label class="check-row"><input type="checkbox" class="merge-person" value="${p.id}" ${others.length&&!saved||unticked.includes(p.id)?'':'checked'}><span>${nameTag(p.name)}<span class="meta">${date(p.day)}${sep()}${date(p.day,'h')}</span>${hint(others)}</span></label>`}).join('')}</div>`:'';
  const questions=[...plan.conflicts,...doubtful];
  const conflicts=questions.length?`<h3 class="field-label">${t('Different details')}</h3><p class="hint">${t('Choose which details to keep for each person.')}</p>${questions.map(({local,incoming:other})=>`<fieldset class="conflict"><legend>${nameTag(local.name)}</legend>${choice('conflict-'+other.id,other.id,'keep-conflict',unsaved?'Saved now: {details}':'Keep mine: {details}',details(local,other),local.id!==other.id&&apart(local,other)<4)}${choice('conflict-'+other.id,other.id,'resolve-conflict',unsaved?'In this tab: {details}':'Use the received one: {details}',details(other,local))}${local.id===other.id?'':choice('conflict-'+other.id,other.id,'keep-both','Keep both: two different people')}</fieldset>`).join('')}`:'';
  // This is the first thing that somebody new sees of the app. Whoever reads the other
  // language better must not have to look for its button behind this window.
  const other=language()==='ar'?'en':'ar',newcomer=first&&mayView;
  const buttons=nothingNew?'':button('confirm-merge',first?'Keep this family':'Add to my family','primary')+(mayView?button('view-link','View only'):'');
  modal(first?(mayView?'Open a shared family':'Keep a family on this device'):'Add to your family',`${newcomer?`<div class="intro">${intro}<button type="button" id="other-language" class="button secondary" lang="${other}">${other==='en'?'English':'العربية'}</button></div>`:intro}${added}${conflicts}
   ${buttons?`<div class="dialog-actions"><p class="form-error" id="merge-error"></p>${buttons}</div>`:''}`);

  const ticked=selector=>$$(selector+':checked').map(input=>input.value);
  const update=()=>{$('#merge-error').textContent='';$('#confirm-merge').disabled=!saved&&!questions.length&&!ticked('.merge-person').length};
  if(!nothingNew){$$('#modal-body input').forEach(input=>input.addEventListener('change',update));update()}
  $('#other-language')?.addEventListener('click',()=>{const unticked=$$('.merge-person:not(:checked)').map(input=>input.value);changeLanguage(other);review(received,{fromURL,unticked})});
  $('#view-link')?.addEventListener('click',()=>{finished=true;close(focusTitle);showShared(incoming,()=>review(received,{fromURL,viewed:true}))});
  $('#confirm-merge')?.addEventListener('click',async()=>{
   const open=$$('.conflict').find(row=>!row.querySelector('input:checked'));
   if(open){const text=t('Choose which details to keep for each person.');$('#merge-error').textContent=text;focusField(open.querySelector('input'),open);say(text);return}
   const add=ticked(':is(.merge-person,.keep-both)'),replace=ticked('.resolve-conflict'),unreadable=state.recovery;
   // The same person, although the two phones do not know it. Only one can take that place.
   const same=new Map();for(const {local,incoming:other} of doubtful)if(replace.includes(other.id)){if(same.has(local.id))add.push(other.id);else same.set(local.id,{...other,id:local.id})}
   // Worked out again from the newest saved family, in case another tab saved.
   let before,after;
   const result=await commit(rows=>after=merge(before=rows,mergePlan(rows,incoming),replace,add).map(p=>same.get(p.id)??p),{message:''});if(!result)return;
   finished=true;close();
   // commit() has said so already when this browser could not save.
   if(result==='unsaved')return;
   device.remember(mark);if(saved)saved();else settings.markReceived(incoming);
   // A whole family of strangers is added with one press, so one press undoes it.
   // Another tab may have added the same people first, and that is left alone.
   const find=(rows,{id})=>rows.find(p=>p.id===id),added=after.filter(p=>!find(before,p));
   const updated=after.filter(p=>find(before,p)&&!sameDetails(p,find(before,p)));
   const undo=async()=>{
    const back=rows=>rows.filter(p=>!find(added,p)).map(p=>find(updated,p)&&sameDetails(p,find(updated,p))?find(before,p):p);
    if(await commit(back,{message:'Undone. Your family is as it was before.',view:state.view}))device.forget(mark);
   };
   toast(first?'Family saved.':added.length&&updated.length?'Saved. Added: {added}. Updated: {updated}.':added.length?'Saved. Added: {added}.':updated.length?'Saved. Updated: {updated}.':'Saved.',{values:{added:number(added.length),updated:number(updated.length)},action:saved||unreadable||!added.length&&!updated.length?null:undo});
  });
  if(fromURL)$('#modal').onclose=()=>{
   $('#modal').onclose=null;if(finished)return;
   if(!first)device.closed(mark);
   // While a saved family cannot be opened, this link may be the only good copy. And
   // another link may have been opened in the same moment.
   if(!state.recovery&&location.hash===opened)ownAddress();
   if(first&&!state.viewOnly&&!state.demo&&!state.people.length)notice('The shared family was not saved.',{action:reopen,label:'Open it again',dismiss:true});
  };
  if(nothingNew){device.remember(mark);if(saved)saved();else settings.markReceived(incoming)}
 }
 return {share,backup,openImport,review,copy,copyFamilyLink};
}
