import {calendars,MIN} from './core.js';
import {t,number,yearNumber,months,calendarName,date,parseDigits,errorText} from './i18n.js';
import {$,$$,tellBelow} from './ui.js';
import {icon} from './icons.js';

const parts=['day','month','year'];
const wrong={day:'Enter a day from 1 to {max}.',month:'Choose a month.',year:'Enter a year from {min} to {max}.'};
const hints={g:'Enter the date you know. The app works out the other one.',h:'Umm al-Qura calendar. Local moon sightings may differ by a day.'};

// Day, month and year in either calendar: for a birth date, which has a label and a
// hint, and for any other date. The names of the fields start with "prefix".
export const dateFields=(prefix,label='')=>`${label?`<div class="field-label">${t(label)}</div>`:''}
 <div class="segmented" role="group" aria-label="${t(label||'Calendar')}">${['g','h'].map(c=>`<button type="button" data-calendar="${c}">${icon(c==='g'?'sun':'moon')}<span>${calendarName(c)}</span></button>`).join('')}</div>
 ${label?'<p class="hint" id="calendar-hint"></p>':''}
 <div class="date-fields"><label>${t('Day')}<input id="${prefix}-day" type="text" inputmode="numeric" maxlength="2" aria-required="true" autocomplete="off" placeholder="${t('DD')}"></label><label>${t('Month')}<select id="${prefix}-month" aria-required="true"></select></label><label>${t('Year')}<input id="${prefix}-year" type="text" inputmode="numeric" maxlength="4" aria-required="true" autocomplete="off" placeholder="${t('YYYY')}"></label></div>`;

// "toDay" turns year, month and day into a day, or says what is wrong with them.
// "latest" is the last day that is allowed.
export function createDateFields(prefix,{calendar,day=null,latest,toDay,changed}){
 const field=part=>$('#'+prefix+'-'+part),typed=part=>parseDigits(field(part).value);
 const limits=()=>({day:[1,calendar==='g'?31:30],month:[1,12],year:[MIN,latest].map(d=>calendars[calendar].parts(d)[0])});
 const read=()=>toDay(calendar,typed('year'),typed('month'),typed('day'));
 function fill(d){const [y,m,n]=calendars[calendar].parts(d);field('year').value=yearNumber(y);field('day').value=number(n);return m}
 function show(month){
  $$('[data-calendar]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.calendar===calendar)));
  field('month').innerHTML=`<option value="">${t('Month')}</option>`+months(calendar).map((name,i)=>`<option value="${i+1}" ${i+1===+month?'selected':''}>${number(i+1)} – ${name}</option>`).join('');
  if($('#calendar-hint'))$('#calendar-hint').textContent=t(hints[calendar]);
  changed();
 }
 // A complete date is converted. Anything else was typed for the other
 // calendar by mistake, so keep the numbers and only change the calendar.
 function switchTo(next){
  if(next===calendar)return;
  let d=null;try{d=read()}catch{}
  calendar=next;clearErrors();show(d===null?field('month').value:fill(d));
 }
 const clearErrors=()=>parts.forEach(part=>field(part).removeAttribute('aria-invalid'));
 // Which part is missing or impossible, and in which words to say so.
 function problem(error){
  const fine=part=>{const n=typed(part),[min,max]=limits()[part];return n>=min&&n<=max},part=parts.find(part=>!fine(part)),[min,max]=(limits()[part]||[]).map(n=>yearNumber(n));
  // Of many grandparents only the year is known.
  const only=fine('year')&&!field('day').value&&!field('month').value?' '+t('If you only know the year, enter {date}.',{date:date(calendars[calendar].toDay(typed('year'),1,1),calendar,true)}):'';
  return {field:field(part||'day'),text:part?t(wrong[part],{min,max})+only:errorText(error,undefined,{from:date(MIN,calendar),to:date(latest,calendar)})};
 }
 const showProblem=(error,box)=>{const {field,text}=problem(error);tellBelow(field,box,text)};
 parts.forEach(part=>field(part).addEventListener('input',()=>{clearErrors();changed()}));
 // Whoever goes to a number that is there already wants to type another one, and a field
 // that is full takes no more digits. A part that was marked with the mouse stays marked.
 // Safari puts its cursor into the field a moment later. What is typed by then stays.
 for(const el of [field('day'),field('year')]){
  let later;const all=()=>{if(el.selectionStart===el.selectionEnd)el.setSelectionRange(0,el.value.length)};
  for(const come of ['focus','click'])el.addEventListener(come,()=>{all();clearTimeout(later);later=setTimeout(all)});
  el.addEventListener('input',()=>clearTimeout(later));
 }
 $$('[data-calendar]').forEach(b=>b.onclick=()=>switchTo(b.dataset.calendar));
 const start=()=>show(day===null?'':fill(day));
 return {start,read,typed,problem,showProblem,clearErrors,switchTo,field,get calendar(){return calendar},values:()=>[calendar,...parts.map(part=>field(part).value)]};
}
