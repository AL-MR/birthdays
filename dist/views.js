import {calendars,MIN,MAX} from './core.js';
import {ageAt,birthdayKinds,nextEvent,eventsBetween} from './domain.js';
import {date,quantity,t,calendarName,number,weekday,months,monthsFrom,yearName,language,countdown,turning,turned,sep,list} from './i18n.js';
import {esc,nameTag,together} from './ui.js';
import {icon} from './icons.js';
import {moonPath} from './moon.js';

// Everything on the pages is described here as text, without touching the page.
const calendarIcon=c=>icon(c==='g'?'sun':'moon');
const named=c=>`<span class="sr-only">${calendarName(c)}${sep()}</span>`;

// Ages leave out the parts that are zero. The largest one leads: years, then months for
// a baby, then days. "next" is the part that follows it, and "rest" everything that does.
export function ageDisplay(a){
 if(!a)return {main:`<span class="age-word">${t('Not born yet')}</span>`,next:'',rest:''};
 const [first,...rest]=[[a.years,'year'],[a.months,'month'],[a.days,'day']].filter(([n])=>n).map(([n,unit])=>quantity(n,unit));
 if(!first)return {main:`<span class="age-word">${t('Day of birth')}</span>`,next:'',rest:''};
 const [value,...unit]=first.split(' ');
 const main=/^\p{N}/u.test(value)?`<span class="age-value">${value}</span> <span class="age-unit">${unit.join(' ')}</span>`:`<span class="age-word">${first}</span>`;
 // The Arabic "and" is part of the word that follows it.
 const joined=language()==='ar'?rest.map((part,i)=>`<span>${i?'و':''}${part}</span>`).join(' '):rest.map(part=>`<span>${part}</span>`).join(` <span aria-hidden="true">${sep().trim()}</span> `);
 return {main,next:rest[0]??'',rest:joined||(a.years||a.months?t('exactly'):'')};
}

/* The band at the top: today in both calendars with its moon, and who is next. */
const moon=day=>`<svg class="moon" viewBox="-41 -41 82 82" aria-hidden="true" focusable="false"><circle class="moon-dark" r="40"/><path class="moon-light" d="${moonPath(calendars.h.parts(day)[2],40)}"/></svg>`;
// A day in both calendars, with its moon.
export const dayView=(day,more='')=>`<span class="day"><span class="day-weekday">${weekday(day)}</span>${['g','h'].map(c=>`<span class="day-date date-${c}">${calendarIcon(c)}${named(c)}<bdi>${date(day,c)}</bdi></span>`).join('')}${more}</span>${moon(day)}`;

// The next birthday of every person in each calendar, or only in the one that was chosen.
export const comingBirthdays=(people,now,which)=>people.flatMap(p=>birthdayKinds(which).map(c=>nextEvent(p,Math.max(now,p.day),c))).filter(Boolean)
 .map(e=>({...e,inDays:e.day-now})).sort((a,b)=>a.day-b.day||a.person.name.localeCompare(b.person.name,language())||a.calendar.localeCompare(b.calendar));
// Whoever opens the app a little late can still call.
const RECENT=7;
export const recentBirthdays=(people,now,which)=>now-RECENT<MIN?[]:eventsBetween(people,now-RECENT,now-1,which).map(e=>({...e,inDays:e.day-now})).sort((a,b)=>b.day-a.day);
// Which birthday something on a page is about. Somebody can have both on one day.
const eventKey=e=>[e.person.id,e.calendar,e.day].join(':');

// The date people say: the day in the calendar of that birthday, and for a Hijri
// birthday also which day that is this year. The Hijri date of a Gregorian birthday
// is left out on purpose: it looks like that person's Hijri birthday, and it is not.
const eventDate=e=>(e.calendar==='h'?together(date(e.day,'h',true))+sep():'')+together(weekday(e.day)+' '+date(e.day,'g',true));
const eventFacts=events=>[...events.map(e=>turning(e.turns,e.calendar)),eventDate(events.at(-1))].join(sep());
// Which of the two birthdays it is, where no "(Hijri)" stands after the age.
const kind=e=>calendarIcon(e.calendar)+named(e.calendar);
// The calendars of some birthdays, "g", "h" or "gh": Birthdays has to show all of them then.
const kindsOf=events=>[...new Set(events.flat().map(e=>e.calendar))].sort().join('');
// Four names, or three and how many more there are. "before" gives what stands before a name.
export const nameList=(people,before=()=>'')=>{const all=people.length<5,shown=people.slice(0,all?4:3).map(p=>before(p)+nameTag(p.name));if(!all)shown.push(t('and {count} more',{count:number(people.length-3)}));return list(shown)};
// At 65 both birthdays of somebody can be on one day. That is one line then, with both ages.
const perPerson=events=>[...new Set(events.map(e=>e.person))].map(person=>events.filter(e=>e.person===person));

// "brief" leaves out everybody but the next one: then the note below it is in view.
export function nextView(coming,recent,brief=false){
 const today=perPerson(coming.filter(e=>e.inDays===0)),later=coming.filter(e=>e.inDays>0);
 // The other birthday of somebody who celebrates today comes next only if there is nobody else.
 const celebrating=new Set(today.map(([e])=>e.person)),others=later.filter(e=>!celebrating.has(e.person)),next=others.length?others:later,first=perPerson(next.filter(e=>e.day===next[0].day));
 const key=e=>`data-person="${e.person.id}" data-event-key="next:${eventKey(e)}"`;
 const line=e=>`<li><button type="button" class="next-line" ${key(e)}><span class="next-who">${kind(e)}${nameTag(e.person.name)}</span><span class="next-when">${e.inDays<0?ago(-e.inDays):countdown(e.inDays)}</span></button></li>`;
 // Everybody whose birthday it is has a line with a button. Three are enough up here.
 const party=([e,...more])=>`<li><button type="button" class="next-person" ${key(e)}><span class="next-names">${nameTag(e.person.name)}</span> <span class="next-turns">${[e,...more].map(e=>`<span>${calendarIcon(e.calendar)}${turning(e.turns,e.calendar)}</span>`).join(' ')}</span></button><button type="button" id="greet-${e.person.id}" class="button night" data-greet="${eventKey(e)}"${today.length>1?` aria-label="${esc(t('Greeting for {name}',{name:e.person.name}))}"`:''}>${icon('gift')}<span>${t(today.length===1?'Birthday greeting':'Greeting')}</span></button></li>`;
 const now=today.length?`<div class="next-today"><p class="next-title">${icon('cake')}${t('Birthday today')}</p><ul>${today.slice(0,3).map(party).join('')}</ul>${today.length>3?`<button type="button" id="all-today" class="next-others" data-goto="${kindsOf(today)}">${t('All birthdays today ({count})',{count:number(today.length)})}</button>`:''}</div>`:'';
 // Several people on one day are seen best where everybody has a line. If not all of them have
 // the same kind of birthday, a sign before each name tells which one it is. The last letter
 // is invisible: it keeps the sign and the name in one line.
 const signs=first.length>1&&kindsOf(first).length>1?p=>`<span class="next-sign">${first.find(([e])=>e.person===p).map(kind).join('')}&#8288;</span>`:undefined;
 const soon=!first.length?'':`<button type="button" class="next-soon" ${first.length===1?key(first[0][0]):`id="next-several" data-goto="${kindsOf(first)}"`}><span class="next-title">${t('Next birthday')}</span><span class="next-countdown">${countdown(first[0][0].inDays)}</span><span class="next-names">${nameList(first.map(([e])=>e.person),signs)}</span><span class="next-facts">${first.length===1?first[0].map(e=>calendarIcon(e.calendar)).join('')+eventFacts(first[0]):eventDate(first.flat().find(e=>e.calendar==='g')??first[0][0])}</span></button>`;
 // Everybody has one line up here, and the other birthday is on Birthdays. Whoever has just been
 // missed comes first, even if the next birthday of all is theirs: a call is still welcome. But
 // where somebody's next birthday is as near as the one that was missed, it counts more.
 const named=new Set(celebrating),pick=(events,most)=>{const shown=[];for(const e of brief?[]:events)if(shown.length<most&&!named.has(e.person)){named.add(e.person);shown.push(e)}return shown};
 const again=e=>later.some(x=>x.person===e.person&&x.inDays<=-e.inDays),missed=pick(recent.filter(e=>!again(e)),2);
 for(const [e] of first)named.add(e.person);
 const rest=pick(later,today.length?1:2);missed.push(...pick(recent,2-missed.length));missed.sort((a,b)=>b.day-a.day);
 return `${now}${soon}${rest.length?`<ul class="next-rest">${rest.map(line).join('')}</ul>`:''}${missed.length?`<ul class="next-rest next-missed">${missed.map(line).join('')}</ul>`:''}`;
}
// The birthday a greeting is for: the nearest one, today, soon, or in the last few days.
export const greetingBirthday=(person,now,which)=>[...comingBirthdays([person],now,which),...recentBirthdays([person],now,which)].sort((a,b)=>Math.abs(a.inDays)-Math.abs(b.inDays))[0];
// Around 33 and 65 the two birthdays of somebody are only days apart, and it can be either.
const SOON=14;
export const greetingBirthdays=(person,now)=>['g','h'].map(c=>greetingBirthday(person,now,c)).filter(e=>e?.inDays<=SOON);
export const ago=days=>days===1?t('Yesterday'):t('{days} ago',{days:quantity(days,'day',language(),{after:true})});

/* The family: one line for each person, the oldest first, with a column for each
   calendar. The same list shows ages on another date, and at somebody's birth. */
export const byAge=people=>[...people].sort((a,b)=>a.day-b.day||a.name.localeCompare(b.name,language()));
const row=(p,ages)=>`<span class="row-name">${nameTag(p.name)}</span>${['g','h'].map(c=>`<span class="row-age age-${c}"><span class="row-calendar">${calendarIcon(c)}<span>${calendarName(c)}</span></span>${ages(c)}</span>`).join('')}`;
const agesOf=(p,day)=>c=>`<span class="row-value">${ageDisplay(ageAt(p,day,c)).main}</span><span class="row-born">${date(p.day,c)}</span>`;
const listHead=summary=>`<div class="people-head">${summary}${['g','h'].map(c=>`<span class="head-calendar age-${c}" aria-hidden="true">${calendarIcon(c)}<span>${calendarName(c)}</span></span>`).join('')}</div>`;
export const peopleList=(people,now,summary)=>`${listHead(`<p id="results-summary">${summary}</p>`)}<ul class="people-list">${people.map(p=>`<li><button type="button" class="person-row" data-person="${p.id}">${row(p,agesOf(p,now))}</button></li>`).join('')}</ul>`;
export const agesOn=(people,day)=>`${listHead(`<p>${t('Ages on this date')}</p>`)}<ul class="people-list">${byAge(people).map(p=>`<li class="person-row">${row(p,agesOf(p,day))}</li>`).join('')}</ul>`;
// How old the others were when this person was born, and how old this person was at
// each birth after that. Here the second part of an age counts as well.
export function agesAtBirth(person,people){
 const others=byAge(people).filter(p=>p.id!==person.id),name=nameTag(person.name),same=others.filter(p=>p.day===person.day);
 const exact=a=>{const {main,next}=ageDisplay(a);return `<span class="row-value">${main}</span><span class="row-more">${next}</span>`};
 const part=(title,list,age)=>list.length?`<section><h3>${title}</h3>${listHead('<span></span>')}<ul class="people-list">${list.map(p=>`<li class="person-row">${row(p,c=>exact(age(p,c)))}</li>`).join('')}</ul></section>`:'';
 return part(t('Their ages when {name} was born',{name}),others.filter(p=>p.day<person.day),(p,c)=>ageAt(p,person.day,c))
  +(same.length?`<p>${t('Born on the same day: {names}.',{names:nameList(same)})}</p>`:'')
  +part(t('{name}’s age when they were born',{name}),others.filter(p=>p.day>person.day),(p,c)=>ageAt(person,p.day,c));
}

/* Everything about one person, in the window that opens with a tap: a column for each
   calendar, from the age down to the next birthday in it. */
export function personFacts(p,now){
 const column=c=>{
  const age=ageDisplay(ageAt(p,now,c)),next=nextEvent(p,Math.max(now,p.day),c),day=next&&`${weekday(next.day)} <bdi>${date(next.day,'g',true)}</bdi>`;
  return `<section class="fact age-${c}" aria-label="${calendarName(c)}"><h3>${calendarIcon(c)}${calendarName(c)}</h3><p class="fact-age">${age.main}</p><p class="fact-rest">${age.rest}</p><p class="fact-born"><span>${t('Born')}</span> ${date(p.day,c)}</p>
   ${next?`<p class="fact-next${next.day===now?' is-today':''}"><span>${t('Next birthday')}</span> <strong>${countdown(next.day-now)}</strong> ${c==='h'?`<b>${date(next.day,'h',true)}</b> <b>${t('falls on {day}',{day})}</b>`:`<b>${day}</b>`}</p>`:''}</section>`;
 };
 return `<div class="facts">${['g','h'].map(column).join('')}</div><p class="fact-line">${t('Born on a {day}',{day:weekday(p.day)})}</p>`;
}

/* Birthdays, in the order of the year, under the months of the calendar that was chosen.
   Both have the Gregorian months, with the Hijri ones beside them. */
export function birthdayList(people,now,which){
 const by=which==='h'?'h':'g',both=which==='both',recent=recentBirthdays(people,now,which);
 // Whoever has just had a birthday stands at the top, and not once more at the end of the year.
 const coming=comingBirthdays(people,now,which).filter(e=>!recent.some(past=>past.person===e.person&&past.calendar===e.calendar));
 const row=(e,past)=>{
  // The date in the calendar that is not the one of the months, where it helps: the own day
  // of a Hijri birthday, and among Hijri months the day on which that is.
  const own=e.calendar==='h'?date(e.day,by==='g'?'h':'g',true):'';
  return `<li><button type="button" class="birthday-row${e.inDays===0?' is-today':''}" data-person="${e.person.id}" data-event-key="${eventKey(e)}"><span class="birthday-day" aria-hidden="true"><b>${number(calendars[by].parts(e.day)[2])}</b><small>${weekday(e.day,language(),'short')}</small></span>
   <span class="birthday-who">${nameTag(e.person.name)}<span class="sr-only">${sep()}${date(e.day,by)}${sep()}${weekday(e.day)}${sep()}</span></span><span class="birthday-when">${past?ago(-e.inDays):countdown(e.inDays)}</span>
   <span class="birthday-facts"><span class="sr-only">${sep()}</span><span class="birthday-turns">${both?calendarIcon(e.calendar):''}<span>${(past?turned:turning)(e.turns,e.calendar)}</span></span>${own?`<span class="sr-only">${sep()}</span><span class="birthday-own">${own}</span>`:''}</span></button></li>`;
 };
 const groups=[];
 for(const e of coming){
  const [year,month]=calendars[by].parts(e.day),key=year+'-'+month;
  if(groups.at(-1)?.key!==key){
   const first=calendars[by].toDay(year,month,1),last=first+calendars[by].days(year,month)-1;
   groups.push({key,title:months(by)[month-1]+' '+yearName(year,by),beside:both?monthsFrom(Math.max(first,MIN),Math.min(last,MAX),'h'):'',events:[]});
  }
  groups.at(-1).events.push(e);
 }
 return (recent.length?`<section class="birthday-month recent"><h2><span>${t('Just passed')}</span>${by==='h'?` <small>${monthsFrom(recent.at(-1).day,recent[0].day,'h')}</small>`:''}</h2><ul>${recent.map(e=>row(e,true)).join('')}</ul></section>`:'')
  +groups.map(({title,beside,events})=>`<section class="birthday-month"><h2><span>${both?calendarIcon('g'):''}${title}</span>${both?` <small>${calendarIcon('h')}${beside}</small>`:''}</h2><ul>${events.map(e=>row(e)).join('')}</ul></section>`).join('');
}
