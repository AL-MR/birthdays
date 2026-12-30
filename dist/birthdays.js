import {calendars,today,validate,MAX,MIN} from './core.js';
import {birthdayKinds,eventsBetween,nextEvent} from './domain.js';
// What a calendar file holds. A Gregorian birthday is one event that repeats
// every year. A Hijri birthday moves through the Gregorian year, which calendar
// files cannot express as a rule, so its dates are listed for ten years.
export const HIJRI_EXPORT_DAYS=3653;
export function calendarFileEvents(records,{from=today(),which='both'}={}){
 const kinds=birthdayKinds(which),until=Math.min(MAX,from+HIJRI_EXPORT_DAYS);
 const yearly=kinds.includes('g')?records.map(p=>nextEvent(p,Math.max(from,p.day),'g')).filter(Boolean):[];
 return {yearly,dated:kinds.includes('h')?eventsBetween(records,from,until,'h'):[],until};
}
// When the calendar app alerts, counted from midnight at the start of the birthday:
// 9:00 that morning, 9:00 the day before, or 9:00 a week before.
export const reminders={day:'PT9H',before:'-PT15H',week:'-P6DT15H'};
const text=value=>String(value).replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');
const dateCode=day=>new Date(day*86400000).toISOString().slice(0,10).replaceAll('-','');
const utf8=new TextEncoder();
export function foldLine(line){let result='',width=0;for(const char of line){const size=utf8.encode(char).length;if(width+size>75){result+='\r\n ';width=1}result+=char;width+=size}return result}
// "summary" and "description" put the title and the note of a birthday into words.
export function createCalendar(events,{reminder,summary,description,stamp=new Date()}){
 if(!Object.hasOwn(reminders,reminder))throw Error('Invalid birthday event.');
 const timestamp=stamp.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Kul Aam//Family birthdays//EN','CALSCALE:GREGORIAN'];
 const series=new Set();
 for(const e of [...events].sort((a,b)=>a.day-b.day)){
  if(!Number.isInteger(e.day)||e.day<MIN||e.day>MAX||!['g','h'].includes(e.calendar)||!/^[\w-]{8}$/.test(e.person.id))throw Error('Invalid birthday event.');
  const recurring=e.calendar==='g';
  // The identity leaves out the birth date, so adding the file again after a
  // correction can move the existing birthday instead of adding another one.
  const uid=recurring?`${e.person.id}-g-yearly`:`${e.person.id}-${e.calendar}-${calendars[e.calendar].parts(e.day)[0]}`;
  let rule;
  if(recurring){
   validate([e.person]);if(series.has(uid))continue;series.add(uid);
   const [,month,day]=calendars.g.parts(e.person.day);
   rule=`RRULE:FREQ=YEARLY;BYMONTH=${month};BYMONTHDAY=${month===2&&day===29?-1:day}`;
  }
  const title=text(summary(e));
  lines.push('BEGIN:VEVENT',`UID:${uid}@kin-birthdays`,`DTSTAMP:${timestamp}`,`DTSTART;VALUE=DATE:${dateCode(e.day)}`,`DTEND;VALUE=DATE:${dateCode(e.day+1)}`,...(rule?[rule]:[]),
   `SUMMARY:${title}`,`DESCRIPTION:${text(description(e,{recurring}))}`,'TRANSP:TRANSPARENT','CLASS:PRIVATE',
   'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${title}`,`TRIGGER:${reminders[reminder]}`,'END:VALARM','END:VEVENT');
 }
 lines.push('END:VCALENDAR');return lines.map(foldLine).join('\r\n')+'\r\n';
}
