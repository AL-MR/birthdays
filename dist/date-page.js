import {MAX,today} from './core.js';
import {referenceDay} from './domain.js';
import {t,countdown,date,weekday,list} from './i18n.js';
import {$,keepPlace,markWrong,say} from './ui.js';
import {dateFields,createDateFields} from './date-fields.js';
import {dayView,agesOn,ago} from './views.js';

// Any date in both calendars, and everybody's age on it. It starts with today.
export function createDatePage({state,modal}){
 return function open(){
  modal('Another date',`<p class="hint">${t('See a date in both calendars, and how old everyone is then.')}</p>${dateFields('other')}<p id="other-error" class="form-error"></p><div id="other-date"><div></div><div></div></div>`);
  const box=$('#other-date'),[seen,ages]=box.children,error=$('#other-error');
  let telling;
  function show(){
   let told;clearTimeout(telling);error.textContent='';box.classList.remove('unknown');
   // While somebody is still typing nothing is wrong. The date before stays, so that the
   // fields do not move under the finger.
   if(!other.values().every(Boolean)||other.values()[3].length<4)return;
   try{
    // Nobody can picture 1,461 days.
    const day=other.read(),away=day-today(),near=!away||Math.abs(away)>366?'':away>0?countdown(away):ago(-away);
    keepPlace(box,()=>{seen.innerHTML=`<div class="date-result">${dayView(day)}</div>${near?`<p class="hint">${near}</p>`:''}`;ages.innerHTML=agesOn(state.people,day)});
    told=list([weekday(day),date(day,'g'),date(day,'h'),...(near?[near]:[])]);
   }catch(problem){
    const {field,text}=other.problem(problem);markWrong(field,error,told=text);box.classList.add('unknown');
   }
   // A screen reader hears it in one sentence, once nobody types any more. The ages of the
   // whole family would be too much each time.
   telling=setTimeout(()=>{if(box.getClientRects().length)say(told)},600);
  }
  const other=createDateFields('other',{calendar:'g',day:today(),latest:MAX,toDay:referenceDay,changed:show});
  other.start();clearTimeout(telling);$('#modal-title').focus({preventScroll:true});state.onNewDay=show;
 };
}
