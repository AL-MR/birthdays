import './vendor/pako.min.js';
import {today,inputDay,encode,decode,fingerprint,familyHash,validate,mergePlan,merge,sameDetails} from './core.js';
import {nameFilter} from './domain.js';
import {t,language,setLanguage,digitStyle,setDigitStyle,number,quantity,errorText,linkErrorText} from './i18n.js';
import {helpSections,VERSION} from './help.js';
import {$,$$,esc,button,createDialogs,setBusy,download,drawNote,keepFocus,keepPlace,goOnFrom,focusTitle,say} from './ui.js';
import {icon} from './icons.js';
import {home,showAddress,adoptIndexFamily} from './address.js';
import {platform,separateAppStorage,installed} from './platform.js';
import {createFamilyStore} from './family-store.js';
import {state} from './state.js';
import {createSettings} from './settings.js';
import {createPersonForm} from './person-form.js';
import {createPersonPage} from './person-page.js';
import {createDatePage} from './date-page.js';
import {createSharing,compared} from './sharing.js';
import {createCalendarExport} from './calendar-export.js';
import {createInstall} from './install.js';
import {createOffline} from './offline.js';
import {dayView,nextView,comingBirthdays,recentBirthdays,byAge,peopleList,birthdayList,nameList} from './views.js';

// Saved names, addresses and file formats still say "kin", the app's first
// name. They must not change: families and links already use them.
const STORE='kin.family.v1:'+home();
const secondFamily=adoptIndexFamily(()=>localStorage);
const familyStore=createFamilyStore(STORE,()=>localStorage);
const {modal,close,confirmLeave,openedFrom,pressed}=createDialogs(state);
const settings=createSettings(state);
const people=createPersonForm({state,modal,close,confirmLeave,openedFrom,commit,toast,settings,visible,showEveryone});
const sharing=createSharing({state,modal,close,commit,toast,notice,ownFamily,ownAddress,showShared,settings,changeLanguage});
const showPerson=createPersonPage({state,modal,edit:people.edit,greet:openGreeting});
// Both birthdays of everybody, or those of one calendar. The choice is made on the page with
// the birthdays and is only for that page: reminders and printing begin with it, and Family
// always has both, or somebody would miss a birthday because of a choice they have forgotten.
// Versions before 2.0.0 kept it here as well. "all" is for whoever comes from a day on Family
// that has a birthday which the choice would hide. It lasts until they leave the page. What this
// tab shows does not change when somebody chooses something else in another one.
let all=false,chosen=settings.device.value.preferences.birthdayCalendar;
const which=()=>!all&&['g','h'].includes(chosen)?chosen:'both';
const showOtherDate=createDatePage({state,modal});
const install=createInstall({state,modal,close,copyFamilyLink:sharing.copyFamilyLink,hasOwnFamily,returnToFamily});
const offline=createOffline({changed:()=>{drawAppFacts();drawUpdate()}});
const reminders=createCalendarExport({state,modal,toast,settings,which:()=>which(),changed:()=>render()});
settings.connect({share:sharing.share,install:install.open});
// While somebody else's family is on screen: the own people, and the page they
// were on.
let sharedReturn=null;
// Another tab saved while a dialog was open here; look again when it closes.
let syncWaiting=false;
// People or details that only this tab still has, until somebody has decided
// about them. The address carries them meanwhile, so a reload asks again. Every
// page in the history that shows the question has its number: when it is over,
// Back does not ask it once more.
let undecided=null,question=0;
const over=new Set();
// What was in question about somebody who has been removed, in case of an Undo.
let setAside=[];
const among=rows=>p=>rows.some(q=>q.id===p.id),join=(rows,more)=>[...rows,...more.filter(p=>!among(rows)(p))];
// Others may be in question already. Somebody who was just removed is not asked
// about, until an Undo brings them back.
function ask(rows,before=[],now=[]){
 const removed=before.filter(p=>!among(now)(p)),all=join(join(rows,undecided??[]),setAside.filter(among(now)));
 setAside=join(all.filter(among(removed)),setAside.filter(p=>!among(now)(p)));
 // A link can hold 150 people.
 const left=all.filter(p=>!among(removed)(p)).slice(0,150);undecided=left.length?left:null;
 if(undecided)settings.device.forget(fingerprint(undecided));
}
// Another tab may have saved these people by now: then nothing is left to ask.
function settle(){
 if(!undecided||state.demo)return;
 const left=mergePlan(heldFamily(),undecided);if(!left.added.length&&!left.conflicts.length)undecided=null;
}

/* Messages: a notice stays at the top of the page, a toast passes. */
let noticeState=null,toastState=null,toastTimer,cameFrom=null;
const words=message=>typeof message==='function'?message():t(message);
// What stands there already is not said again.
function notice(message,{action=null,label='',dismiss=false}={}){
 const told=noticeState&&words(noticeState.message)===words(message);
 noticeState={message,action,label,dismiss};drawNotice();if(!told)say(words(message));
}
function clearNotice(){
 if(toastState?.key===ERASED)hideToast();
 if(undecided&&!state.demo&&!state.viewOnly)notice('Not everything in this tab is saved.',{action:decide,label:'See what is not saved'});
 else{noticeState=null;drawNotice()}
}
function drawNotice(){
 if(!noticeState){drawNote($('#notice'));return}
 const {message,action,label,dismiss}=noticeState,buttons=[];
 if(action)buttons.push([typeof label==='function'?label():label,action,action===returnToFamily?'return-family':'']);
 if(state.viewOnly&&action!==returnToFamily)buttons.push([hasOwnFamily()?'Return to my family':'Add my own family',returnToFamily,'return-family']);
 if(dismiss)buttons.push(['Dismiss',dismiss===true?clearNotice:dismiss]);
 drawNote($('#notice'),esc(words(message)),buttons);
}
function toast(key,{action=null,label='Undo',tone='status',stays=!!action,values={}}={}){
 cameFrom=null;toastState={key,action,label,tone,values,window:!stays&&$('#modal').open};drawToast();armToast();
 // Only what is still there by then. And that there is something to press, unless that has
 // the focus and is read out anyway.
 say(()=>toastState?t(toastState.key,toastState.values):'');
 say(()=>toastState?.action&&!$('#modal').open&&document.activeElement!==$('#toast-action')?t(toastState.label)+'.':'');
}
// Something to answer or to put right waits for that. Everything else passes by itself.
const waits=()=>!!toastState.action||toastState.tone==='error';
function hideToast(){
 clearTimeout(toastTimer);toastState=null;$('#dialog-feedback')?.remove();$('#toast').hidden=true;
}
// Somebody puts it away. "next" is what its button does, and may take the keyboard somewhere.
// When it goes by itself, nobody is led away from what they are reading.
function putAway(next){
 const had=$('#toast').contains(document.activeElement),from=cameFrom;hideToast();
 const done=next?.();if(had)Promise.resolve(done).then(()=>goOnFrom(from));
}
function drawToast(){
 $('#dialog-feedback')?.remove();$('#toast').hidden=!toastState;if(!toastState)return;
 const {key,values,action,label}=toastState;$('#toast-text').textContent=t(key,values);
 $('#toast-actions').hidden=!waits();$('#toast-action').hidden=!action;$('#toast-action').textContent=t(label);
 if(!$('#modal').open||action)return;
 // An open dialog covers the page, so say it inside the dialog as well: with
 // the buttons, which stay in view when the dialog is long.
 const feedback=document.createElement('p'),actions=$('#modal-body .dialog-actions');
 feedback.id='dialog-feedback';feedback.className='dialog-feedback';
 if(actions)actions.prepend(feedback);else $('#modal-body').append(feedback);
 feedback.textContent=t(key,values);
 const {top,bottom}=feedback.getBoundingClientRect(),room=$('#modal').getBoundingClientRect();
 if(top<room.top||bottom>room.bottom)feedback.scrollIntoView({block:'nearest'});
}
// Errors stay until they are dismissed. Nothing disappears under the pointer, while the
// keyboard is on it, or before somebody can answer it, because a window covers it.
function armToast(){
 clearTimeout(toastTimer);if(!toastState||toastState.tone==='error')return;
 const busy=()=>$('#toast').matches(':hover')||$('#toast :focus-visible')||waits()&&$('#modal').open;
 toastTimer=setTimeout(()=>busy()?armToast():hideToast(),toastState.action?20000:Math.max(4500,70*$('#toast-text').textContent.length));
}
$('#toast-dismiss').onclick=()=>putAway();
$('#toast-action').onclick=()=>putAway(toastState?.action);
$('#toast').addEventListener('focusin',({relatedTarget:from})=>{if(from&&!$('#toast').contains(from))cameFrom=from});
// With large text or on a small screen it lies over much of the page.
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&toastState&&!event.defaultPrevented&&!$('#modal').open)putAway()});

/* Loading and saving the family that belongs to this device. */
function loadFamily(){
 try{const rows=familyStore.load();state.storageAvailable=true;state.recovery=false;return rows}
 catch{state.recovery=familyStore.unreadable!==null;state.storageAvailable=state.recovery;return []}
}
// The address always carries the own family, so a bookmark of it is a backup.
// People in question come first, as the others are saved. When nobody is, it
// carries everyone.
function ownAddress(){
 settle();let rows=state.demo?[]:state.people;
 if(undecided){question=question||Date.now();rows=state.onlyHere&&!state.viewOnly?join(rows,undecided).slice(0,150):undecided}
 else{over.add(question);question=0}
 showAddress(rows,question);
}
const decide=()=>sharing.review(undecided,{unsaved:true,saved:decided});
function decided(){undecided=null;if(!state.recovery)ownAddress();settings.device.save();clearNotice()}
// The own people as this tab holds them, whatever is on screen.
const heldFamily=()=>state.demo?[]:state.viewOnly?sharedReturn?.people??[]:state.people;
// The family of this device: not the example, and not one opened for viewing.
function ownFamily(){
 const held=heldFamily();
 // Not every browser tells an open page that its data was erased.
 if(held.length&&familyStore.latest()===null)markErased();
 return state.onlyHere&&held.length?held:state.demo||state.viewOnly?loadFamily():state.people;
}
function hasOwnFamily(){
 if(heldFamily().length&&(state.onlyHere||familyStore.latest()===null))return true;
 try{return familyStore.peek().rows.length>0}catch{return !!familyStore.latest()}
}
// What would be lost if this tab took over what is saved now: people or details
// that were never saved, or everybody when a new family was begun after an
// erasure. Null when nothing would.
function missingFrom(newest){
 const held=heldFamily(),stranger=newest.length>0&&!newest.some(p=>held.some(q=>q.id===p.id));
 if(!state.onlyHere&&!stranger)return null;
 const plan=mergePlan(newest,held);return plan.added.length||plan.conflicts.length?plan:null;
}
// The saved copy was erased, so this tab may hold the last one. The address carries
// it at once, even behind an open window, and the page says so when that is closed.
function markErased(){
 const told=state.onlyHere;state.onlyHere=true;settings.device.erased();
 if(!state.viewOnly){if(!told)syncWaiting=true;return ownAddress()}
 drawNotice();if(!told)tellErased({action:returnToFamily,label:'Return to my family'});
}
// Another tab has saved these people again. Groups and settings are still only here.
// That tab is writing its own at this moment, so do it again when it is done.
function savedAgain(){const {device}=settings;state.onlyHere=false;if(toastState?.key===ERASED)hideToast();device.save();setTimeout(()=>{device.erased();device.save()},1000)}
// "change" receives the newest rows and returns the new ones, so a save in
// another tab is kept as well. It returns null when it no longer applies.
async function commit(change,options){
 if(state.saving)return false;
 const trigger=$('#modal').open?$('#modal .dialog-actions :is(.primary,.danger)'):null;
 setBusy(trigger,true);state.saving=true;$('#modal').setAttribute('aria-busy','true');$('#close-modal').disabled=true;
 try{return await familyStore.serialize(()=>commitNow(change,options))}
 catch{toast('Could not save right now. Try again or copy your current family link.',{tone:'error',stays:true});return false}
 finally{setBusy(trigger,false);state.saving=false;$('#modal').removeAttribute('aria-busy');$('#close-modal').disabled=false;syncLater()}
}
function commitNow(change,{message='Saved.',view='people'}={}){
 let before,rows,result,combined=false,open=[];
 try{
  before=ownFamily();rows=change(before);if(rows)result=familyStore.write(validate(rows));
  if(result?.conflict){
   combined=syncWaiting=true;const newest=familyStore.peek(),known=familyStore.known(),plan=missingFrom(newest.rows);
   // What this tab has changed since it last saw the saved family wins, and
   // anything else is newer over there. After an erasure the saved list may be
   // an old one, so that is asked about.
   const mine=plan?.conflicts.filter(c=>!known.some(p=>p.id===c.incoming.id&&sameDetails(p,c.incoming)))??[];
   if(state.storageAvailable&&plan?.conflicts.length>mine.length)open=rows;
   rows=change(plan?merge(newest.rows,plan,mine.map(c=>c.local.id)):newest.rows);if(rows)result=familyStore.write(validate(rows),newest.raw);
  }
 }catch(error){toast(errorText(error),{tone:'error'});return false}
 if(!rows){toast('This person was changed in your other tab. Close this form to see the latest details.',{tone:'error'});return false}
 if(result.conflict)throw Error('Still changing');
 if(state.demo||state.viewOnly)cleanPage();
 const {device}=settings,erased=state.onlyHere;
 state.people=rows;state.view=view;state.storageAvailable=result.persisted;state.onlyHere=!result.persisted;
 state.demo=state.viewOnly=state.recovery=false;sharedReturn=null;
 ask(open,before,rows);ownAddress();
 if(result.persisted){
  clearNotice();keepStorage();if(rows.length)device.remember(fingerprint(rows));
  // Groups and settings were erased together with the family.
  if(erased)device.save();
 }else storageNotice();
 render();
 // The notice may be far above what is on screen, so never just say "Saved."
 if(!result.persisted)toast('Not saved on this device. Copy your family link to keep this change.',{action:sharing.copyFamilyLink,label:'Copy family link',tone:'error'});
 else if(message)toast(combined?'Saved. Changes from your other tab were included.':message);
 return !result.persisted?'unsaved':combined?'combined':'saved';
}
function storageNotice(){
 if(state.people.length)notice('This browser is not saving on this device. Your family is only in this link, so copy or bookmark it before closing.',{action:sharing.copyFamilyLink,label:'Copy family link'});
 else notice('This browser is not saving on this device. Keep your family link or a copy after every change.',{dismiss:true});
}
// The notice is at the top of the page. Whoever has scrolled down, holds a phone
// sideways or uses large text may not see it there, so the message then appears at
// the bottom of the screen as well.
const ERASED='The copy saved on this device was erased. Your family is still open here.';
function erasedNotice(){
 const again={action:()=>commit(rows=>rows,{view:state.view}),label:'Save it again'};
 notice(ERASED,again);tellErased(again);
}
function tellErased(answer){
 const above=noticeState;
 const look=()=>{
  if(noticeState!==above||!state.onlyHere||toastState?.key===ERASED)return true;
  const {top,bottom,height}=$('#notice').getBoundingClientRect(),tabs=$('.view-tabs'),end=getComputedStyle(tabs).position==='fixed'?tabs.getBoundingClientRect().top:innerHeight;
  if(Math.min(bottom,end)-Math.max(top,0)>=height/2)return false;
  toast(ERASED,{...answer,tone:'error'});return true;
 };
 // Safari may scroll by itself once the message is there, so look again.
 if(!look())setTimeout(look,150);
}
// What there is to say about the own family once another message has gone.
function ownNotice(){
 if(state.demo)exampleNotice();
 else if(!state.storageAvailable)storageNotice();
 else if(state.onlyHere&&state.people.length)erasedNotice();
 else clearNotice();
}
// Ask the browser not to clear a saved family, once there is something to keep.
// Not in Firefox, which would put a question on the screen for that. It keeps
// what is saved for as long as the device has room.
let storageAsked=/Firefox\//.test(navigator.userAgent);
function keepStorage(){
 if(storageAsked)return;storageAsked=true;
 navigator.storage?.persisted?.().then(kept=>kept||navigator.storage.persist()).catch(()=>{});
}

/* The same family open in another tab. */
function syncLater(){if(syncWaiting&&!$('#modal').open&&!state.saving)syncFamily()}
function syncFamily(){
 const latest=familyStore.latest(),held=heldFamily();
 if(latest===null&&held.length)markErased();
 // Somebody else's family on screen has nothing to do with this one. The own
 // family behind it stays up to date, in case this tab holds the last copy.
 if(state.viewOnly){
  try{
   const {rows}=familyStore.peek(),again=state.onlyHere&&held.length>0&&rows.length>0&&!missingFrom(rows);
   if(again||!state.onlyHere&&latest!==familyStore.revision){const people=loadFamily();if(sharedReturn)sharedReturn.people=people;settle();if(again)savedAgain();drawNotice()}
  }catch{/* It is explained on the way back. */}
  return;
 }
 if($('#modal').open||state.saving){syncWaiting=true;return}
 syncWaiting=false;
 // Erased, and saved again by the other tab with exactly the same people.
 if(state.onlyHere&&held.length&&latest===encode(held)){loadFamily();savedAgain();clearNotice();render();return}
 if(latest===familyStore.revision)return;
 if(latest===null){if(held.length){erasedNotice();render()}return}
 let newest=[];try{newest=familyStore.peek().rows}catch{/* The page explains it below. */}
 // Show both instead of choosing, when this tab holds the only copy of somebody.
 const unsaved=missingFrom(newest)?held:null;
 if(unsaved)ask(unsaved);
 if(state.demo)cleanPage();
 state.people=loadFamily();if(state.onlyHere)savedAgain();state.demo=state.onlyHere=false;
 if(state.recovery)state.view='people';else ownAddress();
 clearNotice();render();
 if(unsaved){hideToast();decide()}
 // An offer such as Undo is still good: it works on the newest family.
 else if(!toastState?.action&&!state.recovery)toast('Updated with the changes from your other tab.');
}
window.addEventListener('storage',event=>{
 if(event.key!==STORE&&event.key!==null)return;
 // Somebody may have begun a new family since, so remember the erasure itself.
 if(event.newValue===null&&heldFamily().length)markErased();
 syncFamily();
});
// A page that slept in the background, or that Back brought back as it was left,
// may have missed that.
window.addEventListener('pageshow',event=>{if(event.persisted)syncFamily()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncFamily()});
$('#modal').addEventListener('close',()=>{
 // What went wrong in a window goes with it, unless something was not saved.
 if(toastState?.window&&toastState.tone==='error'&&!$('#modal').open)hideToast();
 queueMicrotask(syncLater);
});

/* Families from links, and the example. */
// Another family or another page begins at its top.
function toTop(){window.scrollTo({top:0,behavior:'auto'})}
// The search belongs to the family that was on screen.
function cleanPage(){state.search='';$('#family-search').value=''}
// On the first page the title says whose family it is, and on the others the notice does.
const whose=key=>state.view==='people'?'':t(key)+' ';
function showShared(rows,reopen){
 if(!state.viewOnly)sharedReturn=state.demo?null:{people:state.people,page:{view:state.view,search:state.search}};
 hideToast();
 cleanPage();Object.assign(state,{people:rows,demo:false,viewOnly:true,view:'people'});
 showAddress(rows);render();toTop();
 // Another tab may save the own family, or it may be erased, while this is on screen.
 const about=()=>whose('You are viewing a family someone shared.')+t(!hasOwnFamily()?'This family is not saved on this device.':state.onlyHere&&heldFamily().length?'Your own family is only in this tab, so return to it before closing.':undecided?'Not everything in your own family is saved, so return to it before closing.':'Your own family has not changed.');
 notice(about,{action:reopen,label:()=>hasOwnFamily()?'Add to my family':'Keep this family'});
}
function returnToFamily(){
 if($('#modal').open||!confirmLeave())return;
 const held=heldFamily();if(familyStore.latest()===null&&held.length)markErased();
 const kept=state.onlyHere&&held.length>0,rows=kept?held:loadFamily();
 // Only a family that was really saved can fail to open.
 if(!kept&&!state.storageAvailable&&familyStore.revision!==null){toast('The family saved on this device could not be opened. Try again.',{tone:'error'});return}
 Object.assign(state,{people:rows,demo:false,viewOnly:false,onlyHere:kept},rows.length&&sharedReturn?.page||{view:'people',search:''});
 sharedReturn=null;$('#family-search').value=state.search;
 if(!state.recovery)ownAddress();
 clearNotice();render();ownNotice();
 toTop();
 // Another tab may have saved something else meanwhile.
 if(kept)syncFamily();
 focusTitle();
}
function damagedLink(error){
 // This is another link, even when the same words are still there from the last one.
 noticeState=null;
 const own=state.viewOnly?hasOwnFamily():!state.demo&&state.people.length>0;
 const message=()=>linkErrorText(error)+(own&&state.storageAvailable&&!state.onlyHere?' '+t('Your saved family has not changed.'):'');
 if(state.viewOnly)return notice(message,{action:returnToFamily,label:own?'Return to my family':'Add my own family'});
 const leave=()=>{ownAddress();ownNotice()};
 notice(message,{action:leave,label:'Dismiss'});
}
// Read the family in the address. Fragments that are not ours are ignored.
// "launched" by the icon of the installed app, "reopened" by the offline worker.
function openAddress({launched=false,reopened=false}={}){
 const raw=location.hash.replace(/%23k1/i,'#k1');
 if(!/#k1/.test(raw)){if(!state.recovery)ownAddress();return}
 let incoming;
 try{incoming=decode(familyHash(raw)??raw)}catch(error){damagedLink(error);return}
 // Until 2.0.0 the address of an emptied family also had such a part, with nobody in it.
 if(!incoming.length){if(!state.recovery)ownAddress();return}
 // The page was loaded again before somebody had decided about these people. Or Back
 // leads to them: then this tab knows more about the same question than that page.
 const asked=history.state?.question,answered=()=>over.has(asked);
 if(asked&&!answered()&&!state.demo){
  if($('#modal').open)close();
  if(state.viewOnly)returnToFamily();
  if(!answered()&&!state.viewOnly&&state.people.length){
   if(asked!==question)undecided=join(undecided??[],incoming).slice(0,150);
   question=question||asked;ownAddress();ownNotice();
   // Once nobody is saved any more, saving comes first.
   if(undecided&&!state.onlyHere)decide();
   return;
  }
 }
 if(state.people.length&&!state.demo&&encode(incoming)===encode(state.people)){ownAddress();return}
 // The browser's Back button leads from somebody else's family to the own one.
 if(state.viewOnly&&[encode(heldFamily()),familyStore.latest()].includes(encode(incoming))){close();returnToFamily();return}
 // A Home Screen icon keeps the link it was made from and opens it every time.
 const {device}=settings,repeated=launched&&device.value.launchHash===raw&&state.people.length>0;
 if(launched){device.value.launchHash=raw;device.save()}
 if(repeated){ownAddress();return}
 const review=()=>sharing.review(incoming,{fromURL:true});
 // An old bookmark, or the message in a chat that somebody opens every time. Or
 // the offline worker opened the page again, with the address it once had.
 if(!state.demo&&(reopened||answered()||settings.device.knows(fingerprint(incoming)))){
  if($('#modal').open)close();
  if(state.viewOnly&&hasOwnFamily())returnToFamily();
  if(!state.viewOnly&&state.people.length){
   // Somebody may have closed it by mistake, or a relative has sent the right date
   // again. So say when the link has anything else in it.
   const {added,conflicts}=compared(state.people,incoming);ownAddress();
   toast(added.length?'You have opened this link before. This is your family as it is now. Someone in the link is not in your family.':conflicts.length?'You have opened this link before. This is your family as it is now. Some details in the link are different.':'You have opened this link before. This is your family as it is now.',{action:review,label:'Open it'});return;
  }
 }
 review();
}
window.addEventListener('hashchange',()=>{if(confirmLeave())openAddress();else if(!state.recovery)ownAddress()});
// Three generations. The grandfather knows his birthday by the Hijri calendar.
const EXAMPLE=[['ZGVtbzAx','Amina','آمنة','g',1991,4,18],['ZGVtbzAy','Yusuf','يوسف','g',2018,9,22],['ZGVtbzAz','Layla','ليلى','g',2022,2,14],['ZGVtbzA0','Omar','عمر','g',1988,7,2],['ZGVtbzA1','Salma','سلمى','g',1962,11,30],['ZGVtbzA2','Ibrahim','إبراهيم','h',1377,9,12]];
function showDemo(){
 Object.assign(state,{demo:true,viewOnly:false,people:EXAMPLE.map(([id,english,arabic,calendar,...born])=>({id,name:language()==='ar'?arabic:english,day:inputDay(calendar,...born),calendar}))});
 render();exampleNotice();
}
// The only way out of the example, so nothing else may take its place for long.
function exampleNotice(){notice(()=>whose('This is an example family.')+t('These people are not saved.'),{action:()=>{leaveDemo();people.edit()},label:'Add my own family'})}
function leaveDemo(){Object.assign(state,{people:[],demo:false,view:'people'});clearNotice();render()}

/* Drawing the page. */
// Below this number everybody is in sight anyway.
const MANY=12;
function visible(){
 const found=nameFilter(state.search,state.people.map(p=>p.name),language());
 return state.people.filter(p=>found(p.name));
}
function localizedShell(){
 document.documentElement.lang=language();document.documentElement.dir=language()==='ar'?'rtl':'ltr';
 document.title=language()==='ar'?'كل عام — أعمار العائلة وأعياد ميلادها':'Kul Aam — Family ages and birthdays';
 $$('[data-i18n]').forEach(el=>el.textContent=t(el.dataset.i18n));
 $$('[data-i18n-label]').forEach(el=>el.setAttribute('aria-label',t(el.dataset.i18nLabel)));
 $('#language-button').textContent=language()==='ar'?'English':'العربية';$('#language-button').lang=language()==='ar'?'en':'ar';
 $('#family-search').placeholder=t('Search');
 $$('[data-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.language===language())));
 $$('[data-digits]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.digits===digitStyle())));
 $('#digits-preference').hidden=language()!=='ar';
 drawNotice();drawAppFacts();drawUpdate();install.refresh();
}
// Only what is true and useful. While it is still being prepared, or in a browser
// that cannot do it, there is nothing anybody could do about it.
function drawAppFacts(){
 $('#app-facts').textContent=[offline.state==='ready'?t('Works without internet too.'):'',t('Version {version}',{version:VERSION})].filter(Boolean).join(' ');
}
function drawUpdate(){
 const box=$('#update-notice'),text=offline.updateReady?t('A new version is ready.'):'',told=!box.hidden;
 drawNote(box,text,[['Update app',updateApp]]);if(text&&!told)say(text);
}
function updateApp(){if(confirmLeave())offline.update()}
function redraw(pressed){inPlace(()=>{localizedShell();if(state.demo)showDemo();else render()},pressed)}
const inPlace=(change,pressed)=>keepPlace(document.documentElement,change,pressed);
function render(){keepFocus(()=>inPlace(draw))}
function draw(){
 if(!state.people.length)cleanPage();
 state.now=today();
 // There are no birthdays to show without people.
 if(!state.people.length&&state.view==='birthdays')state.view='people';
 const home=state.view==='people',birthdays=state.view==='birthdays',any=state.people.length>0,own=!state.demo&&!state.viewOnly,waiting=state.recovery&&!state.viewOnly,welcome=home&&!any&&!waiting;
 try{sessionStorage.setItem('kin.view',state.view)}catch{}
 $$('[data-view]').forEach(tab=>{const active=tab.dataset.view===state.view;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1});
 $('#birthdays-tab').hidden=!any;
 $('#people-panel').hidden=!home;$('#birthday-panel').hidden=!birthdays;$('#tools-panel').hidden=state.view!=='tools';
 // Each page has only its own buttons at the top. Nothing may be saved over a family
 // that is still waiting to be opened.
 $('#add-button').hidden=!home||!own||waiting||welcome;$('#share-button').hidden=!home||state.demo||!any;
 $('#print-open').hidden=!birthdays;$('#ics-open').hidden=!birthdays||state.demo;
 // For whoever opens the app for the first time. Its usual place is in More.
 $('#language-button').hidden=!home||any&&own;
 // Somebody else's family has other colours, as long as it is on screen.
 document.documentElement.toggleAttribute('data-shared',state.viewOnly);
 $('#page-title').textContent=t(welcome?'Your family’s birthdays in one place':{birthdays:'Birthdays',tools:'More'}[state.view]??(state.demo?'Example family':state.viewOnly?'Shared family':'Our family'));
 // The own family needs no title. Whoever sees another one has to know that at once.
 $('#page-title').classList.toggle('sr-only',home&&!welcome&&own);$('#welcome-line').hidden=!welcome;
 $('#birthday-choice').hidden=!birthdays;$('#both-line').hidden=!birthdays||which()!=='both';$$('[data-birthdays]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.birthdays===which())));
 drawBand(home&&any);drawPeople();
 if(birthdays)drawBirthdays();
 // About the example and a shared family the notice at the top says it.
 $('#data-status').textContent=!own?'':t(!any?'No account needed. Everything stays on your device.':state.storageAvailable&&!state.onlyHere?'Saved on this device only. Nothing is stored online.':'Your family is not saved on this device. Save a copy before closing.');
 $('#data-menu').hidden=!own;$('#backup-button').hidden=!any;
 settings.drawReminder();if(!own)drawNotice();
 watchBack();
}
// On Android the Back button first leads from the other pages to the family, as in other
// apps. An open window comes before that: the browser closes it by itself.
let back=null;
function watchBack(){
 if(state.view==='people'){back?.destroy();back=null}
 else if(!back&&platform==='android'&&'CloseWatcher' in window){back=new CloseWatcher();back.onclose=()=>{back=null;setView('people')}}
}
function drawBand(home){
 $('#today').innerHTML=dayView(state.now,`<span class="day-more">${t('Another date')}${icon('next')}</span>`);$('#today').hidden=state.view!=='people';
 const coming=home?comingBirthdays(state.people,state.now):[],recent=home?recentBirthdays(state.people,state.now):[];
 $('#next-birthday').innerHTML=home?nextView(coming,recent,state.demo||state.viewOnly):'';$('#next-birthday').hidden=!coming.length&&!recent.length;
}
function drawPeople(){
 const rows=byAge(visible()),box=$('#people'),total=state.people.length,search=$('#family-search-control');
 const found=state.search?t('{shown} of {people}',{shown:number(rows.length),people:quantity(total,'person',undefined,{after:true})}):'';
 search.hidden=total<=MANY&&!state.search||state.recovery&&!state.viewOnly;
 // A list that is made anew is not read out, so this line tells what was found.
 $('#search-status').textContent=rows.length?found:found&&t('Nobody with this name');
 if(state.recovery&&!state.viewOnly){drawRecovery(box);return}
 if(!total){drawWelcome(box);return}
 if(!rows.length){
  box.innerHTML=`<div class="empty"><h2>${t('Nobody with this name')}</h2><p>${t('Try another name, or show everyone.')}</p><div class="empty-actions">${button('clear-search','Show everyone')}</div></div>`;
  $('#clear-search').onclick=emptySearch;return;
 }
 box.innerHTML=peopleList(rows,state.now,found||quantity(total,'person'));
}
function showEveryone(){cleanPage();render()}
// With few people the field goes when it is empty, and the focus must not go with it.
function emptySearch(){showEveryone();($('#family-search-control').hidden?$('#people-tab'):$('#family-search')).focus()}
function drawWelcome(box){
 // An app just added to the Home Screen starts empty and needs the link first.
 const link=separateAppStorage&&installed();
 const buttons=[button('first-person','Add the first person',link?'secondary':'primary'),button('have-link','I have a family link or copy',link?'primary':'secondary')];
 box.innerHTML=`<div class="empty">${link?`<p>${t('The installed app keeps its own copy. Paste your family link once to bring everyone here.')}</p>`:''}<div class="empty-actions">${(link?buttons.reverse():buttons).join('')}<button type="button" class="quiet" id="demo-button">${t('See an example')}</button></div></div>`;
 $('#first-person').onclick=()=>people.edit();$('#have-link').onclick=sharing.openImport;$('#demo-button').onclick=()=>{cleanPage();showDemo();toTop();focusTitle()};
}
// The saved family is still there but this version cannot open it. Nothing is
// written over it, and every way forward is offered before a new start.
function drawRecovery(box){
 const title=t('Your saved family could not be opened'),text=t('Nothing has been deleted. Try again, or open your family link or a saved copy to get everyone back.');
 if(!$('.recovery'))say(title+'. '+text);
 box.innerHTML=`<div class="empty recovery"><h2>${title}</h2><p>${text}</p><div class="empty-actions">${button('retry-family','Try again','primary')}${button('have-link','I have a family link or copy')}${button('save-unreadable','Save the copy that cannot be opened')}<button type="button" class="quiet" id="new-family">${t('Start with an empty list')}</button></div></div>`;
 $('#retry-family').onclick=()=>location.reload();$('#have-link').onclick=sharing.openImport;
 $('#save-unreadable').onclick=()=>download(new Blob([familyStore.unreadable],{type:'text/plain;charset=utf-8'}),'kul-aam-unopened-family.txt');
 $('#new-family').onclick=()=>{
  modal('Start with an empty list',`<p class="prose">${t('The copy that cannot be opened stays on this device, but the app will show the new list from now on.')}</p><div class="dialog-actions">${button('keep-waiting','Cancel')}${button('confirm-new','Start with an empty list','primary')}</div>`);
  $('#keep-waiting').onclick=close;$('#confirm-new').onclick=()=>{state.recovery=false;close();render();people.edit()};
 };
}
function drawBirthdays(){
 const late=reminders.late();
 drawNote($('#reminder-due'),late.length?t('New or changed since you last added reminders: {names}.',{names:nameList(late)}):'',[['Add to my calendar',reminders.open,'remind-late'],['No, thanks',reminders.decline,'leave-late']]);
 $('#birthday-list').innerHTML=birthdayList(state.people,state.now,which());
}
// Printing and greetings load on first use: most visits do not need them.
const NOT_LOADED='This could not be opened. Check your connection and try again.';
async function openDocuments(open){
 const trigger=pressed(),inWindow=$('#modal').open;setBusy(trigger,true,'Loading…');
 if(toastState?.key===NOT_LOADED)hideToast();
 try{
  // After a failure Safari asks again only for a file that is wanted by itself.
  await import('./documents.js');const documents=await import('./document-ui.js');
  // Whoever has gone on to something else meanwhile is not interrupted.
  if(trigger.getClientRects().length&&$('#modal').open===inWindow)open(documents,{state,modal,copy:sharing.copy,device:settings.device,which:which()});
 }
 catch{
  // After an update in another tab, this tab still runs the older files. The button for
  // that is on the page, so the window makes room for it.
  if(offline.updateReady){if(inWindow&&trigger.getClientRects().length)close();toast('This needs the new version of the app.',{action:updateApp,label:'Update app',tone:'error'})}
  else toast(NOT_LOADED,{tone:'error'});
 }finally{setBusy(trigger,false)}
}
// "calendar" says which of the two birthdays it is about, when somebody comes from one of them.
// Otherwise it is the nearest one.
function openGreeting(person,calendar){return openDocuments((documents,parts)=>documents.openGreeting(parts,person,calendar))}
function help(){modal('Help',`<div class="prose">${helpSections.map(([tag,key])=>`<${tag}>${t(key)}</${tag}>`).join('')}</div>`)}

/* Navigation and controls. */
$$('[data-icon]').forEach(el=>{el.insertAdjacentHTML('afterbegin',el.dataset.icon.split(' ').map(name=>icon(name)).join(''))});
$$('.menu button.menu-row:not(#backup-button)').forEach(el=>el.insertAdjacentHTML('beforeend',icon('next')));
function setView(view,{everything=false}={}){all=everything;state.view=view;render();toTop()}
$$('[data-view]').forEach(b=>{
 b.onclick=()=>setView(b.dataset.view);
 b.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const tabs=$$('[data-view]').filter(tab=>!tab.hidden),step=(e.key==='ArrowRight')===(language()!=='ar')?1:-1;
  const next=tabs[e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(b)+step+tabs.length)%tabs.length];
  setView(next.dataset.view);next.focus();
 };
});
// A person opens the same way wherever their name is.
$('#main-content').addEventListener('click',e=>{
 const greet=e.target.closest('[data-greet]'),open=e.target.closest('[data-person]'),find=id=>state.people.find(p=>p.id===id);
 // Which birthday it is about: "id:calendar:day", and a word before that in the band.
 const about=key=>key?.split(':').slice(-3)??[];
 if(greet){const [id,calendar]=about(greet.dataset.greet);openGreeting(find(id),calendar)}else if(open)showPerson(find(open.dataset.person),about(open.dataset.eventKey)[1]);
 else if(e.target.closest('[data-goto]')){
  const kinds=e.target.closest('[data-goto]').dataset.goto;
  setView('birthdays',{everything:which()!=='both'&&kinds!==which()});$('#birthdays-tab').focus({preventScroll:true});
 }
});
$('#family-search').oninput=e=>{state.search=e.target.value;if(state.search)render();else emptySearch()};
$('#family-search').onkeydown=e=>{if(e.key==='Escape'&&state.search){e.preventDefault();emptySearch()}};
$$('[data-birthdays]').forEach(b=>b.onclick=()=>{all=false;chosen=b.dataset.birthdays;settings.device.set('birthdayCalendar',chosen);inPlace(draw,b);say(quantity($$('.birthday-row').length,'birthday'))});
$('#ics-open').onclick=reminders.open;$('#print-open').onclick=()=>openDocuments((documents,parts)=>documents.openPrint(parts));
$('#today').onclick=showOtherDate;
$('#skip-content').onclick=()=>$('#main-content').focus();
// The name leads to the family. Loading the page again would lose a family that is
// only in the address, so an ordinary click never does.
$('.brand').onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();setView('people')};
$('#add-button').onclick=()=>people.edit();$('#share-button').onclick=sharing.share;
$('#import-button').onclick=sharing.openImport;$('#backup-button').onclick=sharing.backup;
$('#about-button').onclick=help;$('#install-button').onclick=install.open;
function changeLanguage(value,pressed){
 setLanguage(value);redraw(pressed);
 // Undo must survive a change of language.
 if(toastState?.action)drawToast();else hideToast();
}
$('#language-button').onclick=event=>changeLanguage(language()==='ar'?'en':'ar',event.currentTarget);
$$('[data-language]').forEach(b=>b.onclick=()=>changeLanguage(b.dataset.language,b));
$$('[data-digits]').forEach(b=>b.onclick=()=>{setDigitStyle(b.dataset.digits);redraw(b)});
// Ages change at midnight, also in an app or a window that stays open.
const newDay=()=>{if(document.hidden||today()===state.now)return;render();if($('#modal').open)state.onNewDay?.()};
setInterval(newDay,30000);document.addEventListener('visibilitychange',newDay);

// Until 2.0.0 the app was called Kin and looked different. Whoever kept a family in it
// then is told once what has become of it, and everybody else never hears of it.
function tellNewName(){
 const {device}=settings;
 if(!state.storageAvailable||device.value.preferences.renamed)return;
 if(state.people.length){
  if($('#modal').open||noticeState)return;
  const grouped=device.value.groups.some(g=>g.members.length),count=state.people.length;
  notice(()=>[t('This app used to be called Kin. Now it is called Kul Aam, and it looks new. Your family has not changed: {people}.',{people:quantity(count,'person')}),
   grouped?t('The app no longer has groups.'):''].filter(Boolean).join(' '),{dismiss:true});
 }
 device.value.preferences.renamed=true;device.save();
}
// The list from the older address stays where it is until its people are here,
// so looking at it and closing the window costs nothing. Its groups come along.
function offerSecondFamily(){
 const saved=()=>{
  const {device}=settings,here=new Set(state.people.map(p=>p.id)),known=new Set(device.value.groups.map(g=>g.id));
  for(const group of secondFamily.groups){
   const members=group.members.filter(id=>here.has(id));
   if(members.length&&!known.has(group.id))device.value.groups.push({...group,members});
  }
  if(device.save())secondFamily.done();
  clearNotice();render();
 };
 notice('This device also has a family list from an older address.',{action:()=>sharing.review(secondFamily.rows,{saved}),label:'Look at it',dismiss:true});
}
// The offline worker opened a second old tab again after an update, with the
// address that this tab once had. Where nothing can be saved, whoever was added
// there is only on the page before.
function onlyOnPageBefore(){
 if(history.length<2)return false;
 try{localStorage.setItem('kin.room','x'.repeat(2000));localStorage.removeItem('kin.room');return false}catch{return true}
}
function start(){
 const reopened=location.search==='?new',before=reopened&&onlyOnPageBefore();
 if(reopened)history.replaceState(null,'',home()+location.hash);
 // Phones load a tab again that was away for a while. It then shows the same page.
 try{const last=sessionStorage.getItem('kin.view');if(['birthdays','tools'].includes(last))state.view=last}catch{}
 localizedShell();state.people=loadFamily();if(state.recovery)state.view='people';render();window.startupReady?.();
 if(!state.storageAvailable&&!location.hash)storageNotice();
 if(state.people.length)settings.device.remember(fingerprint(state.people));
 // Then nothing else is asked here, so that this message is not overlooked.
 if(before){
  if(state.people.length)ownAddress();
  notice('This browser is not saving on this device. Anyone you added here before the update is on the previous page.',{action:()=>history.back(),label:'Go back'});
 }else if(location.hash)openAddress({launched:separateAppStorage&&installed(),reopened});
 else if(state.people.length)showAddress(state.people);
 if(secondFamily&&!$('#modal').open&&!noticeState)offerSecondFamily();
 tellNewName();offline.start();
}
start();
