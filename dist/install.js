import {t} from './i18n.js';
import {$,button,numbered} from './ui.js';
import {platform,separateAppStorage,installed} from './platform.js';

const steps={
 iphone:['Tap the browser’s own Share button, a square with an arrow. It may be behind the three dots.','Choose Add to Home Screen. If it is not there, open this page in Safari first.'],
 mac:['In Safari, open the File menu and choose Add to Dock.'],
 android:['Open your browser menu, then choose Install app or Add to Home screen.'],
 desktop:['Use the install icon in the address bar. If your browser has none, a bookmark works just as well.']
};
// On iPhone, iPad and Mac the installed app cannot see what Safari saved. The
// icon keeps the address it was made from, so the family link opens in it once.
const carryFamily=['Open the new icon and choose Keep this family.','If your family is not there, choose “I have a family link or copy” and paste your link.'];
export function createInstall({state,modal,close,copyFamilyLink,hasOwnFamily,returnToFamily}){
 let prompt=null;
 const refresh=()=>{$('#install-button').hidden=installed()};
 window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event});
 window.addEventListener('appinstalled',()=>{prompt=null;refresh()});
 async function open(){
  if(prompt){const current=prompt;prompt=null;await current.prompt();return}
  // The icon would open with the address on screen, which is the other family now.
  if(separateAppStorage&&state.viewOnly&&hasOwnFamily()){
   modal('Install app',`<p class="prose">${t('Somebody else’s family is on screen. Go back to yours first, so that the installed app opens with your family.')}</p><div class="dialog-actions">${button('return-first','Return to my family','primary')}</div>`);
   $('#return-first').onclick=()=>{close();returnToFamily();if(!state.viewOnly)open()};return;
  }
  const own=state.people.length&&!state.demo&&!state.viewOnly;
  const list=[...(separateAppStorage&&own?['Copy your family link, to have it ready.']:[]),...steps[platform],...(separateAppStorage&&own?carryFamily:[])];
  modal('Install app',`${list.length>1?numbered(list):`<p class="prose">${t(list[0])}</p>`}<p class="form-preview">${t(separateAppStorage?'The installed app keeps its own copy of your family, separate from Safari. Make later changes in only one of them.':'The installed app shows the family that is saved in this browser.')}</p>${separateAppStorage&&own?`<div class="dialog-actions">${button('copy-install-link','Copy family link','primary')}</div>`:''}`);
  $('#copy-install-link')?.addEventListener('click',copyFamilyLink);
 }
 return {open,refresh};
}
