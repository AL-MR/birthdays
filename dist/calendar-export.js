import {calendars,fingerprint} from './core.js';
import {calendarFileEvents,createCalendar} from './birthdays.js';
import {t,language,turning,date,yearName,calendarName,sep} from './i18n.js';
import {$,button,birthdayChoice,mountSelection,numbered,download,SPOKEN} from './ui.js';
import {birthdayKinds,namesakes} from './domain.js';
import {platform} from './platform.js';
import {byAge,nameList} from './views.js';

const steps={
 iphone:'Open the file, choose Add All, then choose a calendar.',
 android:'Open the file with your calendar app. If that does not work, import it at calendar.google.com on a computer.',
 computer:'Open the file with your calendar app. For Google Calendar, go to calendar.google.com instead, open Settings, then Import & export, and choose the file.'
};
// Puts birthdays, with reminders, in the phone's or computer's own calendar: this
// app cannot say anything while it is closed. The calendar never tells whether it
// took the file, so the words here only speak of the file.
// "which" gives the birthdays that the pages show.
export function createCalendarExport({state,modal,toast,settings,which,changed}){
 const {device}=settings,{preferences}=device.value;
 // The birth date of a person when it was put into a file. After a correction the birthday
 // in the calendar app is wrong. It is empty for whoever was left out of the file: they are
 // not asked about again.
 const mark=p=>fingerprint([{...p,name:'-',calendar:'g'}]);
 // That is only known about the own family, and never about one that somebody shared.
 const own=()=>!state.viewOnly&&!state.demo;
 const listed=p=>own()?preferences.reminded?.[p.id]:undefined,outdated=p=>!!listed(p)&&listed(p)!==mark(p),marks=of=>Object.fromEntries(state.people.map(p=>[p.id,of(p)]));
 // Which birthdays of a person are in the calendar app: "g", "h" or both. Whoever adds those of
 // the other calendar later has nothing to delete.
 const filed=p=>listed(p)?preferences.reminderKinds?.[p.id]??'gh':'',united=(...kinds)=>[...new Set(kinds.join(''))].sort().join('');
 // Who is not in it as they are now, once there has been a file for this family.
 const missing=()=>state.people.some(listed)?state.people.filter(p=>!['',mark(p)].includes(listed(p))):[];
 // "No, thanks" is remembered beside that: it does not change what is in the file.
 const late=()=>missing().filter(p=>preferences.declined?.[p.id]!==mark(p));
 function decline(){preferences.declined=marks(mark);device.save();changed()}
 // Of a corrected birth date all old birthdays have to go, otherwise only those that are in the
 // new file as well. Whoever is new and left out is not asked about again. A corrected date that
 // is left out stays wrong in the calendar app, so it is still mentioned.
 function settle(ids,now){
  const wrong=late().filter(p=>outdated(p)&&!ids.has(p.id));
  preferences.reminderKinds=marks(p=>!ids.has(p.id)?filed(p):united(outdated(p)?'':filed(p),...now));
  preferences.reminded=marks(p=>ids.has(p.id)?mark(p):listed(p)??'');preferences.declined=marks(p=>wrong.includes(p)?'':mark(p));device.save();changed();
 }
 // The calendar app only shows a line, so whoever shares a name also has the year of birth in
 // it. The space belongs to the name: a line may run in the other direction than the name.
 const called=(p,shared)=>shared.has(p.id)?p.name+' '+(language()==='ar'?'\u200f':'\u200e')+`(${yearName(calendars[p.calendar].parts(p.day)[0],p.calendar)})`:p.name;
 const leapDay=person=>{const [,month,day]=calendars.g.parts(person.day);return month===2&&day===29};
 function open(){
  // Another tab may have made a file since.
  device.save();
  const page=which(),first=!state.people.some(listed),asked=late(),some=asked.length?asked:missing();
  // After a correction it begins with the birthdays that this person has in the calendar app,
  // and for somebody new, or without anything new, with those that the family has there.
  const there=united(...(some.length&&some.every(outdated)?some:state.people).map(filed)),begin=page==='both'||asked.length?{g:'g',h:'h',gh:'both'}[there]??page:page;
  let selected=[],file=null;
  // What has to be deleted there first. That depends on who is ticked, and for which calendar.
  const already={both:'These birthdays were in a file already: {names}. Before you add them again, delete the old ones in your calendar app.',g:'These Gregorian birthdays were in a file already: {names}. Before you add them again, delete the old ones in your calendar app.',h:'These Hijri birthdays were in a file already: {names}. Before you add them again, delete the old ones in your calendar app.'};
  // Of two people with one name the line in the calendar app has the year as well.
  const names=rows=>{const shared=namesakes(state.people);return nameList(rows.map(p=>({...p,name:called(p,shared)})))};
  const before=kind=>{
   const changed=selected.filter(outdated),again=selected.filter(p=>!outdated(p)&&birthdayKinds(kind).some(c=>filed(p).includes(c)));
   const said=[changed.length&&t('These birthdays have changed: {names}. Delete the old ones in your calendar app first.',{names:names(changed)}),again.length&&!missing().length&&t('Nobody is new since the last file.'),again.length&&t(already[kind],{names:names(again)})].filter(Boolean);
   return said.length?said.join(' '):selected.length?t('These birthdays were not in a file yet, so nothing has to be deleted.'):'';
  };
  modal('Birthday reminders',`<p class="hint">${t('Your calendar app can remind you of each birthday, even when this app is closed.')}</p>
   <div><div class="fields">${birthdayChoice('calendar-birthdays',begin)}
    <label class="form-field"><span>${t('When?')}</span><select id="calendar-reminder" aria-describedby="calendar-times">${[['day','On the day, at 9 am'],['before','One day before'],['week','One week before']].map(([value,key])=>`<option value="${value}">${t(key)}</option>`).join('')}</select></label></div>
    <p id="calendar-times" class="hint">${t('Some calendar apps, such as Google Calendar, use their own reminder times.')}</p></div>
   ${own()?`<p id="calendar-before" class="form-preview" ${SPOKEN}></p>`:''}
   <div id="calendar-selection"></div>
   ${numbered(['Press the button below to download a file.',steps[platform]??steps.computer])}
   <div id="calendar-notes" class="hint"></div>
   <div class="dialog-actions">${button('download-calendar','Add to my calendar','primary')}</div>`);
  $('#calendar-reminder').value=['day','before','week'].includes(preferences.calendarReminder)?preferences.calendarReminder:'day';
  // Whoever goes from field to field with the keyboard comes past the sentences above the button.
  $('#download-calendar').setAttribute('aria-describedby','calendar-notes');
  const kinds=$('#calendar-birthdays'),box=$('#calendar-before');let words='';
  function prepare(){
   file=calendarFileEvents(selected,{which:kinds.value});
   // It is also true after a first file from this window. What had reminders before that is not
   // known: files from before 2.0.0 marked nobody, but those versions left the choice of an order,
   // and a family that came with a link may have had some elsewhere.
   const known=state.people.some(listed),notes=!known&&('sort' in preferences||preferences.received)?[t('Added birthdays before? Delete the old ones in your calendar app first, so that none appears twice.')]:[];
   if(kinds.value==='both')notes.push(t('Two reminders a year for each person, one for each calendar.'));
   if(file.dated.length)notes.push(t('Hijri birthdays are added for the next 10 years, until {date}. Add them again after that.',{date:date(file.until).replaceAll(' ','\u00a0')}));
   if(file.yearly.some(e=>leapDay(e.person)))notes.push(t('A 29 February birthday falls on 28 February in ordinary years.'));
   $('#calendar-notes').replaceChildren(...notes.map(text=>{const p=document.createElement('p');p.textContent=text;return p}));
   $('#download-calendar').disabled=!file.yearly.length&&!file.dated.length;
   const text=known?before(kinds.value):'';if(box&&text!==words)box.innerHTML=words=text;
  }
  // When nobody is new, it begins with the people of the files before.
  mountSelection($('#calendar-selection'),byAge(state.people),{selected:(some.length?some:first?state.people:state.people.filter(listed)).map(p=>p.id),changed:ids=>{selected=state.people.filter(p=>ids.includes(p.id));prepare()}});
  kinds.onchange=$('#calendar-reminder').onchange=prepare;
  $('#download-calendar').onclick=()=>{
   const reminder=$('#calendar-reminder').value,shared=namesakes(state.people);
   const content=createCalendar([...file.yearly,...file.dated],{reminder,
    summary:e=>e.calendar==='h'?t('{name}’s birthday ({calendar})',{name:called(e.person,shared),calendar:calendarName('h')}):t('{name}’s birthday',{name:called(e.person,shared)}),
    description:(e,{recurring})=>[...(recurring?[]:[date(e.day,'h'),turning(e.turns,e.calendar)]),t('Birth date: {date}',{date:date(e.person.day,'g')+sep()+date(e.person.day,'h')}),t('Added from Kul Aam.')].join('\n')});
   device.set('calendarReminder',reminder);if(own())settle(new Set(selected.map(p=>p.id)),birthdayKinds(kinds.value));
   download(new Blob([content],{type:'text/calendar;charset=utf-8'}),'kul-aam-birthdays.ics');
   toast('The file is downloading. Open it to finish.');
  };
 }
 return {open,late,decline};
}
