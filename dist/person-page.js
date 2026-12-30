import {t} from './i18n.js';
import {$,nameTag,button} from './ui.js';
import {icon} from './icons.js';
import {personFacts,agesAtBirth} from './views.js';

// Everything about one person, in one place: both ages, the birth date, the next
// birthday, and how old others were when they were born.
export function createPersonPage({state,modal,edit,greet}){
 // "calendar" is that of the birthday somebody has pressed, for the greeting.
 return function open(person,calendar){
  const own=!state.demo&&!state.viewOnly;
  modal('Person details',`${personFacts(person,state.now)}
   ${state.people.length>1?`<details id="compare" class="choose"><summary>${icon('people')}<span class="choose-title">${t('Compare with the family')}</span>${icon('chevron')}</summary><div id="comparison" class="comparison"></div></details>`:''}
   <div class="dialog-actions">${button('person-greeting','Birthday greeting','primary')}${own?button('person-edit','Edit'):''}</div>`);
  $('#modal-title').innerHTML=nameTag(person.name);
  $('#compare')?.addEventListener('toggle',()=>{$('#comparison').innerHTML=agesAtBirth(person,state.people)},{once:true});
  $('#person-greeting').onclick=()=>greet(person,calendar);
  $('#person-edit')?.addEventListener('click',()=>edit(person));
  // Reading comes first here, not the list of names.
  $('#modal-title').focus({preventScroll:true});
  state.onNewDay=()=>open(person,calendar);
 };
}
