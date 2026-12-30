import {age,calendars,MIN,MAX,validate} from './core.js';
// Any day that both calendars know. It may be in the future.
export function referenceDay(calendar,y,m,d){
 const cal=calendars[calendar];
 if(![y,m,d].every(Number.isSafeInteger)||m<1||m>12||d<1||d>cal.days(y,m))throw Error('This date does not exist. Please check the day, month and year.');
 const day=cal.toDay(y,m,d);
 // The browser reads the years 0 to 99 as 1900 to 1999.
 if(!(day>=MIN&&day<=MAX)||cal.parts(day)[0]!==y)throw Error('Choose a date from {from} to {to}.');
 return day;
}
export function ageAt(person,day,calendar='g'){
 if(!Number.isInteger(day)||day<MIN||day>MAX||!calendars[calendar])throw Error('Invalid reference date.');
 return day<person.day?null:age(person.day,day,calendar);
}
export function yearBounds(calendar,year){
 if(!calendars[calendar]||!Number.isInteger(year))throw Error('Invalid reference date.');
 const start=referenceDay(calendar,year,1,1),end=referenceDay(calendar,year,12,calendars[calendar].days(year,12));
 return {start,end};
}
// Everybody has two birthdays a year: the Gregorian one, and the Hijri one that moves through
// the Gregorian year. "which" is 'both', or 'g' or 'h' for one of them only.
export const birthdayKinds=which=>which==='g'||which==='h'?[which]:['g','h'];
export function eventsBetween(records,start,end,which='both'){
 validate(records);
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<MIN||end>MAX||start>end)throw Error('Invalid birthday range.');
 const events=[];
 for(const person of records)for(const c of birthdayKinds(which)){
  const cal=calendars[c],[birthYear,month,day]=cal.parts(person.day),[first]=cal.parts(start),[last]=cal.parts(end);
  // The day of birth is not a birthday; the first one comes a year later.
  for(let year=Math.max(first,birthYear+1);year<=last;year++){
   const eventDay=cal.toDay(year,month,Math.min(day,cal.days(year,month)));
   if(eventDay>=start&&eventDay<=end)events.push({person,calendar:c,day:eventDay,inDays:eventDay-start,turns:year-birthYear});
  }
 }
 return events.sort((a,b)=>a.day-b.day||a.person.name.localeCompare(b.person.name,'en')||a.calendar.localeCompare(b.calendar));
}
// The next one of a person in one calendar.
export function nextEvent(person,day,calendar){
 return eventsBetween([person],day,Math.min(MAX,day+366),calendar)[0]||null;
}
// Many a grandson has the name of his grandfather. Where people are chosen by their names,
// the birth date tells them apart. This is everybody whose name somebody else has too,
// however it is typed.
export function namesakes(records){
 const keys=records.map(p=>searchKey(p.name)||p.name);
 return new Set(records.filter((_,i)=>keys.indexOf(keys[i])!==keys.lastIndexOf(keys[i])).map(p=>p.id));
}
// Compare names the way people type them: without spaces and hyphens, vowel marks,
// hamza forms, tatweel, or the differences between ى/ي and ة/ه. Names saved by version 1
// can also have characters in them that nobody sees.
export function searchKey(text,locale='en'){
 return String(text).normalize('NFKD').replace(/[\s\p{M}\p{P}\p{Cf}\u0640]/gu,'')
  .replace(/[ىی]/g,'ي').replace(/ة/g,'ه').replace(/ٱ/g,'ا').replace(/ک/g,'ك').toLocaleLowerCase(locale);
}
// Every word typed must occur, so a first and a last name are enough. A word may
// go on in the next part of a name: عبدالرحمن finds عبد الرحمن. One or two letters
// of the next part are not enough, or Karima would find Karim Ahmed as well. That is
// different in al-s, where the break was typed, after a word that is never a name
// alone, and when nobody else is found: whoever types alsayed must not see an empty
// list after als. A hamza standing alone is often left out: اسرا finds إسراء, and
// the other way round. That is for searching only: علا and علاء can be twins.
const NEVER_ALONE=/^(عبد|ابو|abd([ae]l|u\w)?|abu)$/;
function goesOn(word,[part,...next],least,before=''){
 if(!part)return false;
 if(word.length>part.length)return word.startsWith(part)&&goesOn(word.slice(part.length),next,least,before+part);
 return part.startsWith(word)&&(word.length>=least||word===part&&word.length>1||NEVER_ALONE.test(before));
}
export function nameFilter(search,names=[],locale='en'){
 const key=text=>searchKey(text,locale).replace(/ء/g,''),words=String(search).split(/\s+/).filter(key).map(word=>[key(word),/[^\p{P}]\p{P}+[^\p{P}]/u.test(word)]);
 const finder=least=>name=>{const parts=String(name).split(/[\s\p{P}]+/u).map(key).filter(Boolean);return words.every(([word,broken])=>parts.some((part,i)=>part.includes(word)||goesOn(word,parts.slice(i),broken?1:least)))};
 const sure=finder(3);return names.length&&!names.some(sure)?finder(1):sure;
}
