import {calendars,inputDay,id,cleanName,samePerson,today,age} from './core.js';
import {t,date,weekday,quantity,errorText,sep} from './i18n.js';
import {$,esc,nameTag,button,rowOf,focusField,tellBelow,SPOKEN} from './ui.js';
import {icon} from './icons.js';
import {dateFields,createDateFields} from './date-fields.js';

const sameRecord=(a,b)=>a.name===b.name&&a.day===b.day&&a.calendar===b.calendar;
// Whoever types a wrong year sees it at once.
const ageNow=day=>{const now=age(day,Math.max(day,today()),'g');return now.years?quantity(now.years,'year'):now.months?quantity(now.months,'month'):quantity(now.days,'day')};
// Whoever was just added or corrected lights up in the list: in the row that was tapped.
function shownRow(id,key){const row=rowOf(id,key,'.page ');row?.classList.add('is-new');return row}

export function createPersonForm({state,modal,close,confirmLeave,openedFrom,commit,toast,settings,visible,showEveryone}){
 // "added" is the name that has just been saved, when several are added in a row, and
 // "combined" says that others came from another tab with it.
 function edit(person,added='',combined=false){
  const preferences=settings.device.value.preferences,view=state.view;
  const calendar=person?.calendar||(preferences.entryCalendar==='h'?'h':'g');
  modal(person?'Edit person':'Add person',`<form id="person-form" novalidate>
   ${added?`<p id="just-added" class="form-preview">${t('{name} is saved. Who is next?',{name:nameTag(added)})}${combined?' '+t('Updated with the changes from your other tab.'):''}</p>`:''}
   <label class="form-field"><span>${t('Name')}</span><input name="name" id="person-name" aria-required="true" maxlength="80" autocomplete="off" dir="auto" placeholder="${t('e.g. Amina')}" value="${esc(person?.name||'')}"></label>
   ${dateFields('birth','Birth date')}
   <div id="date-preview" class="form-preview" ${SPOKEN}></div>
   <button type="button" id="switch-calendar" class="form-preview calendar-suggestion" hidden></button>
   <div id="form-error" class="form-error"></div>
   ${person?`<div class="person-danger">${button('remove-person','Remove person','quiet')}</div>`:''}
   <div class="dialog-actions">${button('save-person','Save','primary','submit')}${person?'':button('save-another','Save and add another','secondary','submit')}</div></form>`);
  const name=$('#person-name'),error=$('#form-error');
  const birth=createDateFields('birth',{calendar,day:person?.day,latest:today(),
   // A saved date stays valid, also on a device whose clock runs behind.
   toDay:(c,...typed)=>person&&calendars[c].parts(person.day).every((n,i)=>n===typed[i])?person.day:inputDay(c,...typed),
   changed(){
    error.textContent='';
    // No living person was born in Gregorian 1300–1500, but many were in Hijri. And no
    // Hijri year is as late as 1900 yet.
    const year=birth.typed('year'),preview=$('#date-preview'),hijri=birth.calendar==='h',other=$('#switch-calendar');
    other.hidden=hijri?!(year>=1900&&year<=2100):!(year>=1300&&year<=1500);
    other.innerHTML=icon(hijri?'sun':'moon')+`<span>${t(hijri?'Is this a Gregorian date? Switch to Gregorian':'Is this a Hijri date? Switch to Hijri')}</span>`;
    try{
     const d=birth.read(),lines=[weekday(d)+sep()+date(d,birth.calendar==='g'?'h':'g'),t('Age: {age}',{age:ageNow(d)})];
     preview.replaceChildren(...lines.map(text=>{const p=document.createElement('p');p.textContent=text;return p}));
    }
    catch{preview.replaceChildren()}
   }});
  birth.start();
  // The focus moves at the same moment, so that the words above the field might not be heard.
  if(added)name.setAttribute('aria-describedby','just-added');
  name.oninput=()=>{name.removeAttribute('aria-invalid');error.textContent=''};
  // Enter after the name goes on to the date, as long as there is none.
  name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&name.value.trim()&&!birth.values().slice(1).some(Boolean)){e.preventDefault();birth.field('day').focus()}};
  $('#switch-calendar').onclick=()=>{birth.switchTo(birth.calendar==='g'?'h':'g');birth.field('day').focus()};
  $('#person-form').onsubmit=async e=>{
   e.preventDefault();const another=e.submitter?.id==='save-another';
   name.removeAttribute('aria-invalid');birth.clearErrors();error.textContent='';
   try{
    const typed=cleanName(name.value).normalize('NFC');
    if(!typed)throw Error('Please enter a name.');
    if(new TextEncoder().encode(typed).length>120)throw Error('Please use a shorter name.');
    let day;try{day=birth.read()}catch(problem){birth.showProblem(problem,error);return}
    const record={id:person?.id||id(),name:typed,day,calendar:birth.calendar};
    if(state.people.some(x=>x.id!==record.id&&samePerson(x,record)))throw Error('This person is already in your family.');
    // Runs on the newest saved family, which another tab may have changed.
    const change=rows=>{
     if(rows.some(x=>x.id!==record.id&&samePerson(x,record)))throw Error('This person is already in your family.');
     if(!person)return [...rows,record];
     const current=rows.find(x=>x.id===record.id);
     return current&&sameRecord(current,person)?rows.map(x=>x.id===record.id?record:x):null;
    };
    const saved=await commit(change,{view:person?view:'people',message:''});if(!saved)return;
    preferences.entryCalendar=birth.calendar;settings.device.save();state.pendingDraft=null;
    // A search must not hide the person who was just added or corrected.
    if(!visible().some(x=>x.id===record.id))showEveryone();
    if(another&&saved!=='unsaved'){edit(undefined,record.name,saved==='combined');return}
    close(shownRow(record.id,openedFrom()));
    // commit() has said so already when this browser could not save.
    if(saved!=='unsaved')toast(saved==='combined'?'Saved. Changes from your other tab were included.':'Saved.');
   }catch(problem){tellBelow(name,error,errorText(problem))}
  };
  const signature=()=>JSON.stringify([name.value,...birth.values()]),initial=signature();
  state.pendingDraft=()=>signature()!==initial;
  // Whoever corrects something chooses the field.
  if(person)$('#modal-title').focus({preventScroll:true});
  $('#remove-person')?.addEventListener('click',()=>{if(confirmLeave())remove(person)});
 }
 function remove(person){
  modal('Remove person',`<p class="prose">${t('Remove {name} from your family? Links and copies you saved earlier, and this browser’s history, may still include their details.',{name:`<strong>${nameTag(person.name)}</strong>`})}</p>${settings.device.value.preferences.reminded?.[person.id]?`<p class="prose">${t('If this person’s birthdays are in your calendar app, delete them there too.')}</p>`:''}<div class="dialog-actions">${button('keep-person','Keep person')}${button('confirm-remove','Remove person','danger')}</div>`);
  $('#keep-person').onclick=()=>edit(person);
  $('#confirm-remove').onclick=async()=>{
   // Another tab may have corrected this person since. Remember the newest details.
   let gone=person,index=-1,twice=false;const view=state.view;
   const saved=await commit(rows=>{index=rows.findIndex(p=>p.id===person.id);gone=rows[index]??person;const left=rows.filter(p=>p.id!==person.id);twice=left.some(p=>samePerson(p,gone));return left},{message:'',view});if(!saved)return;
   // The window has just said that these birthdays have to go from the calendar app too. So
   // whoever comes back with a link is new there, and only an Undo leaves everything as it was.
   const {device}=settings,prefs=device.value.preferences,marks={};device.save();
   for(const key of ['reminded','reminderKinds','declined'])if(prefs[key]&&gone.id in prefs[key]){const {[gone.id]:mark,...others}=prefs[key];marks[key]=mark;prefs[key]=others}
   device.save();
   // Put the person back into whatever the family has become since, unless
   // somebody has entered them again. A second entry from before does not count.
   const undo=async()=>{
    device.save();for(const key in marks)prefs[key]={...prefs[key],[gone.id]:marks[key]};device.save();
    const done=await commit(rows=>{
     if(rows.some(p=>p.id===gone.id||!twice&&samePerson(p,gone)))return rows;
     const back=[...rows];back.splice(index<0?rows.length:index,0,gone);return back;
    },{message:'Removal undone.',view:state.view}),row=done&&shownRow(gone.id);
    if(row)focusField(row);
   };
   toast(saved==='unsaved'?'Person removed, but this change is not saved on this device.':'Person removed.',{action:undo,label:'Undo'});close($('#toast-action'));
  };
 }
 return {edit};
}
