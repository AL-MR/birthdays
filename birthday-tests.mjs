import assert from 'node:assert/strict';
import './dist/vendor/pako.min.js';
import {calendars,encode,MAX} from './dist/core.js';
import {calendarFileEvents,createCalendar,foldLine,reminders,HIJRI_EXPORT_DAYS} from './dist/birthdays.js';
import {eventsBetween,nextEvent} from './dist/domain.js';
const g=(y,m,d)=>calendars.g.toDay(y,m,d);
const person={id:'YmlydGgx',name:'آمنة 🌷',day:calendars.h.toDay(1400,9,1),calendar:'h'};
const hash=encode([person]),during=(records,from,days,which)=>eventsBetween(records,from,from+days-1,which);
const events=during([person],g(2024,3,11),365,'h');
assert.equal(events.length,2);assert.deepEqual(events.map(x=>x.day),[g(2024,3,11),g(2025,3,1)]);assert.deepEqual(events.map(x=>x.turns),[45,46]);assert.equal(events[0].inDays,0);assert.equal(encode([person]),hash);
const leap={id:'YmlydGgy',name:'Leap',day:g(2000,2,29),calendar:'g'};
assert.equal(during([leap],g(2023,2,27),2,'g')[0].day,g(2023,2,28));
assert.equal(during([leap],g(2024,2,28),1,'g').length,0);
assert.equal(during([leap],g(2024,2,29),1,'g')[0].turns,24);
assert.equal(during([],g(2024,1,1),30).length,0);assert.throws(()=>during([person],g(2024,1,1),0));
// Everybody has two birthdays a year, whichever calendar the birth date was entered in, and
// those of one calendar can be asked for alone.
{const of=which=>during([person,leap],g(2025,1,1),365,which),said=events=>events.map(e=>e.person.name[0]+e.calendar+' '+new Date(e.day*864e5).toISOString().slice(5,10)).sort();
 const both=['Lg 02-28','Lh 05-21','آg 07-14','آh 03-01'].sort();
 assert.deepEqual(said(of()),both);assert.deepEqual(said(of('both')),both);for(const c of ['g','h'])assert.deepEqual(said(of(c)),both.filter(x=>x[1]===c));
 assert.deepEqual(said(during([{...person,calendar:'g'},{...leap,calendar:'h'}],g(2025,1,1),365)),both,'How a date was entered changes no birthday');}
assert.equal(encode([person]),hash,'Looking for birthdays must not change the family');
// The words are up to the app. These are enough to see where they go.
const stamp=new Date('2026-09-16T12:34:56Z'),file=(events,options)=>createCalendar(events,{stamp,reminder:'day',summary:e=>e.person.name+'’s birthday',description:(e,{recurring})=>recurring?'Every year':'Turning '+e.turns,...options});
const ics=file(events);assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));assert.ok(ics.endsWith('END:VCALENDAR\r\n'));assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,2);assert.ok(ics.includes('DTSTART;VALUE=DATE:20240311\r\n'));assert.ok(ics.includes('DTEND;VALUE=DATE:20240312\r\n'));assert.ok(ics.includes('DTSTAMP:20260916T123456Z'));assert.ok(!ics.includes('RRULE'));assert.ok(!ics.includes('TZID'));assert.ok(!ics.includes('URL:'));assert.ok(!ics.includes('ATTENDEE'));assert.ok(ics.includes('TRANSP:TRANSPARENT'));
assert.equal(new Set([...ics.matchAll(/UID:([^\r]+)/g)].map(x=>x[1])).size,2);
const longName='آمنة، العائلة 🌷 '.repeat(20)+';comma,slash\\line\nBEGIN:VEVENT';const dangerous=file([{...events[0],person:{...person,name:longName}}]);assert.equal((dangerous.match(/^BEGIN:VEVENT\r?$/gm)||[]).length,1);assert.ok(dangerous.replace(/\r\n /g,'').includes('\\nBEGIN:VEVENT'));
for(const line of dangerous.split('\r\n'))assert.ok(Buffer.byteLength(line,'utf8')<=75,'Content line exceeds RFC 5545 byte limit');assert.ok(!dangerous.includes('\uFFFD'));assert.equal(foldLine('🌷'.repeat(100)).replace(/\r\n /g,''),'🌷'.repeat(100));
const uid=ics.match(/UID:[^\r]+/)[0],arabic=file(events,{summary:e=>`عيد ميلاد ${e.person.name}`});assert.ok(arabic.includes(uid),'Changing language must keep event identity');
console.log('PASS: twice-yearly Hijri birthdays, leap-day policy, inclusive/exclusive range bounds, stable event IDs, all-day dates, Unicode folding, calendar injection resistance.');
const leapEvents=[...during([leap],g(2023,2,28),1,'g'),...during([leap],g(2024,2,29),1,'g')];
const yearly=file(leapEvents);
assert.equal((yearly.match(/BEGIN:VEVENT/g)||[]).length,1,'One recurring series per person');
assert.ok(yearly.includes('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1\r\n'));
assert.ok(yearly.includes('DTSTART;VALUE=DATE:20230228\r\n'));
assert.ok(yearly.includes('DESCRIPTION:Every year\r\n')&&ics.includes('DESCRIPTION:Turning 45\r\n'),'Only a birthday that is listed once may have an age');
assert.ok(!yearly.includes('UNTIL=')&&!yearly.includes('COUNT='),'Yearly birthdays continue without an end');
const futureYear=file(during([leap],g(2024,2,29),1,'g'));
assert.equal(yearly.match(/UID:[^\r]+/)[0],futureYear.match(/UID:[^\r]+/)[0],'Series identity survives re-export in a different year');
const mixed=file([...leapEvents,...events]);assert.equal((mixed.match(/RRULE:/g)||[]).length,1);assert.equal((mixed.match(/BEGIN:VEVENT/g)||[]).length,3,'Both Hijri events remain separate');
const ordinary={...leap,id:'YmlydGgz',day:g(2001,12,31)};
const ordinaryICS=file(during([ordinary],g(2024,12,31),1,'g'));
assert.ok(ordinaryICS.includes('RRULE:FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=31\r\n'));assert.ok(ordinaryICS.includes('DTEND;VALUE=DATE:20250101\r\n'));
console.log('PASS: yearly Gregorian recurrence, leap-day rule, stable series IDs, deduplication, age-neutral descriptions and mixed Hijri exports.');

// The day somebody is born is not a birthday: nobody "turns 0".
const newborn={id:'YmlydGg0',name:'Newborn',day:g(2026,3,10),calendar:'g'};
assert.deepEqual(eventsBetween([newborn],g(2026,1,1),g(2027,12,31),'g').map(e=>[e.day,e.turns]),[[g(2027,3,10),1]]);
assert.deepEqual(eventsBetween([newborn],g(2026,1,1),g(2027,12,31),'h').map(e=>[e.day,e.turns]),[[g(2027,2,28),1]]);
for(const [c,day] of [['g',g(2027,3,10)],['h',g(2027,2,28)]])assert.deepEqual([nextEvent(newborn,g(2026,3,10),c).day,nextEvent(newborn,g(2026,3,10),c).calendar],[day,c]);

// What goes into a calendar file: each Gregorian birthday once, as a yearly
// series, and every Hijri birthday of the next ten years.
const gregorianPerson=ordinary,from=g(2026,12,29),people=[person,gregorianPerson];
const entered=calendarFileEvents(people,{from});
assert.deepEqual(entered.yearly.map(e=>[e.person.id,e.day,e.calendar]),[[person.id,g(2027,7,14),'g'],[gregorianPerson.id,g(2026,12,31),'g']]);
for(const {id} of people){const own=entered.dated.filter(e=>e.person.id===id);assert.ok([10,11].includes(own.length),'Ten years hold ten or eleven Hijri birthdays');assert.ok(own.every((e,i,all)=>e.calendar==='h'&&(!i||[354,355].includes(e.day-all[i-1].day))));assert.ok(own.at(-1).day>g(2035,12,29))}
assert.equal(entered.until,from+HIJRI_EXPORT_DAYS);
// Only one of the two, for whoever wants that.
assert.deepEqual(calendarFileEvents(people,{from,which:'g'}),{...entered,dated:[]});assert.deepEqual(calendarFileEvents(people,{from,which:'h'}),{...entered,yearly:[]});
assert.equal(new Set([...file([...entered.yearly,...entered.dated]).matchAll(/UID:([^\r]+)/g)].map(m=>m[1])).size,entered.yearly.length+entered.dated.length,'Every event has an identity of its own');
assert.deepEqual(calendarFileEvents([],{from}),{yearly:[],dated:[],until:from+HIJRI_EXPORT_DAYS});
// Somebody born tomorrow (another time zone) gets a series that starts after the birth.
const unborn={...newborn,id:'YmlydGg1',day:from+1};assert.equal(calendarFileEvents([unborn],{from}).yearly[0].day,g(2027,12,30));
// The end of the Hijri table is a limit, not an error.
assert.ok(calendarFileEvents([person],{from:MAX-400}).dated.every(e=>e.day<=MAX));

// Reminders: 9:00 on the day, the day before, or a week before.
assert.deepEqual(Object.keys(reminders),['day','before','week']);
for(const [reminder,trigger] of [['day','PT9H'],['before','-PT15H'],['week','-P6DT15H']]){
 const made=file([...entered.yearly,...entered.dated],{reminder}),count=what=>(made.match(new RegExp(what+'\\r\\n','g'))||[]).length,events=count('BEGIN:VEVENT');
 assert.ok(events>1);assert.equal(count('BEGIN:VALARM\\r\\nACTION:DISPLAY'),events);assert.equal(count('TRIGGER:'+trigger),events,reminder);
}
for(const reminder of ['constructor','none',undefined])assert.throws(()=>file(entered.yearly,{reminder}));
// A corrected birth date keeps the identity, so calendar apps can move the event.
const corrected=file(calendarFileEvents([{...gregorianPerson,day:gregorianPerson.day-3}],{from}).yearly);
const before=file(calendarFileEvents([gregorianPerson],{from}).yearly);
assert.equal(corrected.match(/UID:[^\r]+/)[0],before.match(/UID:[^\r]+/)[0]);assert.notEqual(corrected.match(/DTSTART[^\r]+/)[0],before.match(/DTSTART[^\r]+/)[0]);
assert.ok(before.includes('@kin-birthdays\r\n'),'Keep this suffix: calendars already contain these identities');
// A name reads the same in the calendar app: these characters have a meaning in the file.
const punctuated=file(calendarFileEvents([{...gregorianPerson,name:'Sami, Jr; A\\B'}],{from}).yearly).replaceAll('\r\n ','');
assert.ok(punctuated.includes('SUMMARY:Sami\\, Jr\\; A\\\\B’s birthday'),'Commas, semicolons and backslashes must be escaped');
console.log('PASS: no birthday on the day of birth, ten years of Hijri dates, yearly series, reminders and identities that survive corrections.');
