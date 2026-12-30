import {encode,decode,sameDetails,today} from './core.js';
import {t} from './i18n.js';
import {$,drawNote} from './ui.js';
import {home} from './address.js';
import {separateAppStorage,installed} from './platform.js';
import {createDeviceStore} from './device.js';
import {nameList} from './views.js';

const FEW=3;
// What this device remembers: the choices made in windows, and whether this version of
// the family is kept somewhere else as well.
export function createSettings(state){
 let storage;try{storage=localStorage}catch{}
 const device=createDeviceStore(home(),storage),prefs=device.value.preferences;
 let actions={};
 const inCopy=()=>{try{return decode(device.value.keptHash)}catch{return []}};
 // Whoever is not in the last link or copy, or has another name or birth date there. Null when
 // there never was one.
 function newSinceCopy(){
  const kept=inCopy();return kept.length?state.people.filter(p=>!kept.some(k=>k.id===p.id&&sameDetails({...k,calendar:p.calendar},p))):null;
 }
 // One quiet reminder until this version of the family is kept somewhere else, but
 // not while somebody is still adding the first people, nor again on the same day.
 // Safari may erase even one person after a week, so there it does not wait.
 function drawReminder(){
  const hash=state.people.length?encode(state.people):'',box=$('#backup-reminder'),mayBeCleared=separateAppStorage&&!installed();
  const done=[device.value.keptHash,device.value.dismissedHash].includes(hash)||prefs.remindAfter>today();
  const quiet=state.people.length<(mayBeCleared?1:FEW)||done||state.demo||state.viewOnly||!state.storageAvailable||state.onlyHere;
  // After somebody was removed the last copy still has everyone.
  const fresh=quiet?[]:newSinceCopy();if(fresh?.length===0){drawNote(box);return}
  const later=()=>{device.value.dismissedHash=hash;prefs.remindAfter=today()+(mayBeCleared?1:30);device.save();drawReminder()};
  // Names say more, as long as they are the smaller part of the family.
  drawNote(box,fresh?.length*2<=state.people.length?t('New or changed, and saved on this device only: {names}. Send yourself the new family link, in case the device is lost.',{names:nameList(fresh)}):mayBeCleared?t('This browser may clear saved data after a week without a visit. Install the app, or send yourself the family link.'):t('Your family is saved on this device only. Send yourself the family link, in case the device is lost.'),
   [...(mayBeCleared?[['Install app',()=>actions.install(),'install-reminder']]:[]),['Send the link',()=>actions.share(),'send-link'],['Not now',later,'dismiss-reminder']]);
 }
 // The whole family is safe in a link or file that has just been sent or saved.
 function markKept(rows){
  if(state.demo||state.viewOnly||rows.length!==state.people.length||encode(rows)!==encode(state.people))return;
  device.value.keptHash=encode(rows);device.save();drawReminder();
 }
 // And so is whoever has just come from one. That family may have had reminders before, on
 // another device or in an older version, so the first window about them asks.
 function markReceived(rows){
  const others=inCopy().filter(k=>!rows.some(p=>p.id===k.id));
  device.value.keptHash=encode([...rows,...others].slice(0,150));prefs.received=true;device.save();drawReminder();
 }
 return {device,markKept,markReceived,drawReminder,connect(next){actions=next}};
}
