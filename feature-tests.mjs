import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import './dist/vendor/pako.min.js';
import {calendars,MIN,MAX,encode,decode,today,fingerprint} from './dist/core.js';
import {referenceDay,ageAt,yearBounds,eventsBetween,searchKey,nameFilter} from './dist/domain.js';
import {createDeviceStore} from './dist/device.js';
import {personFacts,peopleList,agesOn,agesAtBirth,byAge,comingBirthdays,recentBirthdays,greetingBirthday,greetingBirthdays,nextView,birthdayList,nameList} from './dist/views.js';
import {moonPath} from './dist/moon.js';
import {date,weekday,setLanguage} from './dist/i18n.js';
import {createFamilyStore} from './dist/family-store.js';
import {createCalendarDocument,createCardDocument,PAGE} from './dist/documents.js';
setLanguage('en');
const p=(i,year=2000,m=1,d=1,name='Person '+i)=>({id:Buffer.from('p'+String(i).padStart(5,'0')).toString('base64url'),name,calendar:'g',day:calendars.g.toDay(year,m,d)});
const a=p(1,1990),b=p(2,2000),same=p(3,1990),feb=p(4,2000,2,29);
assert.equal(ageAt(b,a.day),null);assert.deepEqual(ageAt(a,b.day),{years:10,months:0,days:0});
assert.deepEqual(ageAt(feb,calendars.g.toDay(2023,2,28)),{years:23,months:0,days:0});
// Another date: every day that both calendars know, and a clear answer to any other.
for(const c of ['g','h'])for(const day of [MIN,today(),MAX])assert.equal(referenceDay(c,...calendars[c].parts(day)),day);
for(const [c,...parts] of [['g',2025,2,31],['g',2030,2,30],['g',2025,13,1],['g',2025,0,1],['g',2025,1,0],['g',2025,NaN,1],['g',NaN,1,1],['h',1447,2,30],['h',1449,2,30]])assert.throws(()=>referenceDay(c,...parts),/^Error: This date does not exist/,c+parts);
assert.ok(referenceDay('h',1448,2,30));assert.ok(referenceDay('g',2170,1,1)>today(),'Dates to look at may be in the future');
for(const [c,...parts] of [['g',1899,12,31],['g',2174,12,31],['g',9999,1,1],['g',19,5,1],['g',85,5,1],['h',calendars.h.parts(MIN)[0],1,1]])assert.throws(()=>referenceDay(c,...parts),/^Error: Choose a date from/,c+parts);
for(const c of ['g','h']){const y=calendars[c].parts(today())[0],bounds=yearBounds(c,y);assert.equal(calendars[c].parts(bounds.start)[1],1);assert.equal(calendars[c].parts(bounds.end)[1],12);assert.ok(bounds.end-bounds.start>=353)}
const hash=encode([a,b]);
const memory=new Map(),storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const device=createDeviceStore('/kin/',storage);device.value.groups=[{id:'local',name:'Cousins',members:[a.id]}];device.save();
assert.equal(createDeviceStore('/kin/',storage).value.groups[0].name,'Cousins');
const tabOne=createDeviceStore('/kin/',storage),tabTwo=createDeviceStore('/kin/',storage);tabOne.value.groups.push({id:'second',name:'Friends',members:[]});tabOne.save();tabTwo.value.preferences.birthdays='h';tabTwo.save();assert.equal(tabTwo.value.groups.length,2,'Preference saves do not overwrite groups added in another tab');assert.equal(encode([a,b]),hash);assert.deepEqual(decode(hash),[a,b]);
const blocked=createDeviceStore('/blocked/',{getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}});blocked.value.groups.push({id:'temp',name:'Temporary',members:[]});assert.equal(blocked.save(),false);assert.equal(blocked.value.groups.length,1);
// Links used before: kept in both tabs, forgotten in both, limited, and never more than a short mark.
{
 const one=createDeviceStore('/links/',storage),two=createDeviceStore('/links/',storage),mark=fingerprint([a,b]);
 assert.match(mark,/^[\da-z]{1,7}$/);assert.equal(fingerprint(decode(encode([a,b]))),mark);assert.notEqual(fingerprint([a]),mark);assert.notEqual(fingerprint([a,{...b,day:b.day+1}]),mark);
 one.remember(mark);two.remember('abc');one.save();assert.ok(one.knows(mark)&&one.knows('abc')&&createDeviceStore('/links/',storage).knows(mark));
 one.forget(mark);two.save();assert.ok(!two.knows(mark)&&!createDeviceStore('/links/',storage).knows(mark)&&two.knows('abc'),'A forgotten link does not come back from another tab');
 // After an erasure the other tab may write what it still knew.
 one.remember(mark);const three=createDeviceStore('/links/',storage);memory.delete('kin.device.v1:/links/');one.erased();three.erased();three.save();one.forget(mark);one.save();
 assert.ok(!one.knows(mark)&&!createDeviceStore('/links/',storage).knows(mark)&&one.knows('abc'),'A forgotten link does not come back after an erasure');
 for(let i=0;i<400;i++)one.remember('m'+i.toString(36));assert.equal(createDeviceStore('/links/',storage).value.links.length,300);assert.ok(createDeviceStore('/links/',storage).knows('m'+(399).toString(36)));
 one.closed('later');assert.ok(!createDeviceStore('/links/',storage).knows('later'),'Closed once: asks again');createDeviceStore('/links/',storage).closed('later');assert.ok(createDeviceStore('/links/',storage).knows('later'),'Closed twice: known');
 storage.setItem('kin.device.v1:/links/',JSON.stringify({version:1,groups:[],preferences:{},links:['ok1',7,null,'<b>','x'.repeat(9),{}]}));assert.deepEqual(createDeviceStore('/links/',storage).value.links,['ok1']);
}
const store=createFamilyStore('family',()=>storage);assert.deepEqual(store.load(),[]);assert.equal((await store.serialize(()=>store.write([a]))).persisted,true);storage.setItem('family',encode([b]));assert.equal(store.write([a,b]).conflict,true);
// Everybody by one calendar, by the other one, or half of them by each.
const dense=Array.from({length:150},(_,i)=>p(i,1990,1,1,'آمنة عبد الرحمن '+i+' — Long family name for print testing')),mixes=['g','h','gh'].map(mix=>dense.map((person,i)=>({...person,calendar:mix[i%mix.length]})));
for(const calendar of ['g','h'])for(const locale of ['ar','en'])for(const layout of ['annual','monthly'])for(const family of mixes){
 const year=calendars[calendar].parts(today())[0],model=createCalendarDocument(family,{year,calendar,locale,layout});
 const eventKey=e=>e.person.id+'-'+e.calendar+'-'+e.day;
 assert.deepEqual(model.pages.flatMap(p=>p.events).map(eventKey).sort(),model.events.map(eventKey).sort(),'Every event is preserved exactly once');
 for(const page of model.pages){assert.deepEqual([page.width,page.height],[PAGE.width,PAGE.height]);for(const op of page.ops)if(op.type==='text'){assert.ok(op.y>0&&op.y<page.height);assert.ok(!op.text.includes('NaN'))}}
 assert.ok(model.pages.length>1,'Dense families have continuation pages');
}
const events=eventsBetween([a],yearBounds('g',2026).start,yearBounds('g',2026).end);
const card=createCardDocument(events[0]);assert.equal(card.pages[0].height,540);assert.deepEqual(card.pages[0].text,['Happy birthday!','1 January 2026']);
assert.deepEqual(createCardDocument(events[0],{showAges:true}).pages[0].text,['Happy 36th birthday!','1 January 2026']);assert.deepEqual(createCardDocument(events[0],{showAges:true,locale:'ar'}).pages[0].text,['كل عام وأنت بخير!','٣٦ سنة','١ يناير ٢٠٢٦']);
const edge={...a,day:calendars.h.toDay(1400,12,1)};assert.ok(ageAt(edge,MAX,'h').years>=0);
assert.throws(()=>yearBounds('h',1601));assert.throws(()=>eventsBetween([a],MIN-1,MAX));
console.log('PASS: shared age/reference/year services, groups/storage isolation, save conflicts, 24 dense prints without data loss, card privacy and supported bounds.');

// ---- A saved family that cannot be read is never treated as an empty family.
function box(value){const data=new Map(value===undefined?[]:[['family',value]]);let full=false;return {data,fill(){full=true},getItem:k=>data.get(k)??null,setItem(k,v){if(full)throw Error('QuotaExceededError');data.set(k,String(v))},removeItem:k=>data.delete(k)}}
for(const damaged of ['#k1rAAAA','not a family','#k9future',encode([a,b]).slice(0,-2)]){
 const place=box(damaged),safe=createFamilyStore('family',()=>place);
 assert.throws(()=>safe.load());assert.equal(safe.unreadable,damaged);assert.equal(place.getItem('family'),damaged,'Reading never changes the saved copy');
 // Starting a new family keeps the unreadable copy beside it, once.
 assert.equal(safe.write([a]).persisted,true);assert.equal(place.getItem('family'),encode([a]));assert.equal(place.getItem('family:unreadable'),damaged);assert.equal(safe.unreadable,null);
 safe.write([a,b]);assert.deepEqual([...place.data.keys()],['family','family:unreadable']);
 // A second, different damaged copy does not replace the first.
 place.setItem('family','other damage');const again=createFamilyStore('family',()=>place);assert.throws(()=>again.load());again.write([b]);
 assert.equal(place.getItem('family:unreadable'),damaged);assert.equal(place.getItem('family:unreadable-2'),'other damage');
}
{ // If the unreadable copy cannot be kept, nothing is replaced.
 const place=box('damaged'),safe=createFamilyStore('family',()=>place);assert.throws(()=>safe.load());place.fill();
 assert.equal(safe.write([a]).persisted,false);assert.equal(place.getItem('family'),'damaged');assert.equal(safe.persisted,false);
}
{ // Browser data cleared while the app is open: this tab still has everyone.
 const place=box(encode([a])),open=createFamilyStore('family',()=>place);assert.deepEqual(open.load(),[a]);place.data.clear();
 assert.equal(open.write([a,b]).persisted,true);assert.deepEqual(decode(place.getItem('family')),[a,b]);
}
{ // Another tab saved first. Nothing is written until its copy has been read.
 const place=box(encode([a])),one=createFamilyStore('family',()=>place),two=createFamilyStore('family',()=>place);one.load();two.load();
 assert.equal(one.write([a,b]).persisted,true);assert.equal(two.write([a,same]).conflict,true);assert.deepEqual(decode(place.getItem('family')),[a,b]);
 // Looking at the other tab's family is not the same as showing it.
 const newest=two.peek();assert.deepEqual(newest.rows,[a,b]);assert.equal(two.write([a,same]).conflict,true);
 assert.equal(two.write([a,b,same],newest.raw).persisted,true);assert.deepEqual(decode(place.getItem('family')),[a,b,same]);assert.equal(two.write([b]).persisted,true);
 assert.equal(one.write([a]).conflict,true);assert.deepEqual(one.load(),[b]);assert.equal(one.write([a]).persisted,true);
 // A third save between looking and writing is noticed as well.
 const seen=two.peek();one.write([a,feb]);assert.equal(two.write([b],seen.raw).conflict,true);assert.deepEqual(decode(place.getItem('family')),[a,feb]);
}
{ // Storage that is blocked or full is reported, and the link still holds everyone.
 const none=createFamilyStore('family',()=>{throw Error('SecurityError')});assert.throws(()=>none.load());
 const full=box(encode([a])),store=createFamilyStore('family',()=>full);store.load();full.fill();const result=store.write([a,b]);assert.equal(result.persisted,false);assert.deepEqual(decode(result.hash),[a,b]);
 assert.deepEqual(store.known(),[a]);assert.equal(store.write([a]).persisted,true,'This is saved already');
}

// ---- Search understands the ways people type Arabic names.
for(const [typed,name] of [['احمد','أحمد'],['امنه','آمِنة'],['ليلي','ليلى'],['فاطمه','فاطمة'],['محـمد','محمّد'],['zoe','Zoë'],['AMINA','amina'],['علیرضا','علی\u200cرضا'],['كريم','کریم'],['احمد السيد','\u202aأحمد\u200f السيد\u202c'],['Omar','O\u00admar\ufeff']])assert.equal(searchKey(typed,'ar'),searchKey(name,'ar'),name);
// Spaces and hyphens are often left out, and a first and last name are enough.
for(const [typed,name] of [['عبدالرحمن','عبد الرحمن السيد'],['عبد الله','عبدالله الورفلي'],['ابوبكر','أبو بكر علي'],['نورالدين','نور الدين'],['خالد السيد','خالد مصطفى السيد'],['alsayed','Omar Al-Sayed'],['al sayed','Omar Al-Sayed'],['mary ann','Mary-Ann'],['oneil','Sean O’Neil'],['عبدا','عبد الرحمن السيد'],['عبدال','عبد الله'],['أبوب','أبو بكر علي'],['نورالد','نور الدين'],['alsay','Omar Al-Sayed'],['abdulrah','Abdul-Rahman Ali'],['maryjo','Mary Jo'],['abdalrahman','Abd al-Rahman'],['  ','Anyone'],['-','Anyone'],['هناء','هنا'],['هنا','هناء'],['إسراء','اسرا'],['علاء الدين','علا الدين'],['علاالدين','علاء الدين'],['al-s','Omar Al-Sayed'],['al-sa','Omar Al-Sayed'],["o'n",'Sean O’Neil'],['anne-m','Anne-Marie'],['abdulr','Abdul Rahman'],['abdela','Abdel Aziz'],['abdurr','Abdur Rahim'],['abd al-r','Abd al-Rahman'],['j.r','J.R. Haddad'],['J.R. Haddad','J.R. Haddad']])assert.ok(nameFilter(typed)(name),`${typed} finds ${name}`);
for(const [typed,name] of [['omar','Amina'],['omar amina','Omar'],['خالد علي','خالد مصطفى السيد'],['منال','عبد الرحمن الورفلي'],['منال','أيمن السيد'],['جمال','نجم الدين السيد'],['ali','Layal Ibrahim'],['sara','Idris Arafa'],['nada','Eman Adam'],['karima','Karim Ahmed'],['samia','Sami Ali'],['ali','Omar Al-Idrisi'],['سميرة','سمير هاشم'],['نورا','نور السيد'],['نورا','نور الدين السيد'],['ساميا','سامي أحمد']])assert.ok(!nameFilter(typed)(name),`${typed} does not find ${name}`);
// While a name is typed, the list is not empty as long as somebody could be meant.
{const family=['Omar Al-Sayed','Karim Ahmed','Sean O’Neil','Anne Marie','J.R. Haddad'],who=(typed,names=family)=>names.filter(nameFilter(typed,names));
 for(const [name,typed] of [['Omar Al-Sayed','omaralsayed'],['Omar Al-Sayed','alsayed'],['Sean O’Neil','oneil'],['Anne Marie','annemarie'],['J.R. Haddad','jrhaddad']])for(let n=2;n<=typed.length;n++)assert.ok(who(typed.slice(0,n)).includes(name),typed.slice(0,n)+' still shows '+name);
 assert.deepEqual(who('karima'),['Karim Ahmed']);assert.deepEqual(who('karima',[...family,'Karima Salem']),['Karima Salem']);assert.deepEqual(who('ali',['Ali Omar','Sara Al-Idrisi']),['Ali Omar']);assert.deepEqual(who('zaid'),[]);
 assert.deepEqual(who('al-hassan',['Khaled Hassan','Omar Al-Hassan']),['Omar Al-Hassan']);assert.deepEqual(who('al-s',['Salma Yusuf','Omar Al-Sayed']),['Omar Al-Sayed']);assert.deepEqual(who('ali-',['Ali Omar','Sara Al-Idrisi']),['Ali Omar']);}

// ---- The moon: a thin crescent first, full in the middle of the month, never quite dark.
{const light=day=>{const [,width,sweep]=/A([\d.]+) 10 0 0 ([01]) 0 -10Z$/.exec(moonPath(day,10)),growing=moonPath(day,10).startsWith('M0 -10A10 10 0 0 1');return {width:+width,growing,crescent:(sweep==='0')===growing}};
 for(let day=1;day<=30;day++){const {width,growing,crescent}=light(day);assert.ok(width>=0&&width<=10,'day '+day);assert.equal(growing,day<=15,'day '+day);assert.equal(crescent,day<9||day>23,'day '+day);if(crescent)assert.ok(width<=8.6,'Always a little light')}
 assert.ok(light(15).width>9.5&&!light(15).crescent,'Full in the middle');
}

// ---- Which birthdays are shown, and what is said about them.
{const now=calendars.g.toDay(2026,12,29),h=(y,m,d)=>calendars.h.toDay(y,m,d);
 const khaled=p(70,2001,12,31,'Khaled'),fatima={...p(71,2000,1,1,'Fatima'),day:h(1373,3,12),calendar:'h'},layla=p(72,2014,12,27,'Layla'),noor=p(73,2020,12,29,'Noor'),baby=p(74,2026,12,29,'Baby'),family=[khaled,fatima,layla,noor,baby];
 const coming=comingBirthdays(family,now),said=events=>events.map(e=>e.person.name+' '+e.calendar+' '+e.inDays);
 assert.deepEqual(said(coming),['Noor g 0','Khaled g 2','Khaled h 85','Layla h 221','Fatima h 228','Noor h 289','Fatima g 325','Baby h 354','Layla g 363','Baby g 365'],'Both birthdays of everybody, the nearest first');
 for(const c of ['g','h'])assert.deepEqual(said(comingBirthdays(family,now,c)),said(coming).filter(text=>text.includes(' '+c+' ')),'Only the birthdays that were chosen');
 assert.equal(coming.at(-1).day,calendars.g.toDay(2027,12,29),'The day of birth is not a birthday');
 const recent=recentBirthdays(family,now);assert.deepEqual(recent.map(e=>[e.person.name,e.inDays,e.turns]),[['Layla',-2,12]]);assert.deepEqual(recentBirthdays(family,now,'h'),[]);
 assert.deepEqual(recentBirthdays(family,MIN),[],'The first supported days have nothing before them');
 // A greeting is for the nearest birthday: today, coming, or one of the last days.
 for(const [person,day,turns,which] of [[noor,now,6],[layla,now-2,12],[khaled,now+2,25],[khaled,now+85,26,'h'],[layla,now+221,13,'h'],[fatima,now+228,76],[fatima,now+325,74,'g']]){const event=greetingBirthday(person,now,which);assert.deepEqual([event.day,event.turns],[day,turns],person.name+' '+which)}
 const band=nextView(coming,recent),text=band.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.match(text,/Birthday today .*Noor .*Turning 6/);assert.match(text,/Next birthday .*in 2 days .*Khaled .*Turning 25 · Thursday 31 December/);assert.match(text,/Layla 2 days ago/);
 assert.match(band,new RegExp('data-greet="'+noor.id+':g:'+now+'"'));assert.equal(nextView([],[]),'');
 // Nobody is named twice: Khaled is the next one, so his other birthday makes room for Layla's.
 {const lines=(people,recent)=>[...nextView(comingBirthdays(people,now),recent).matchAll(/class="next-line".*?<bdi[^>]*>(.*?)<\/bdi>/g)].map(m=>m[1]);
  assert.deepEqual(lines(family,[]),['Layla']);assert.deepEqual(lines(family,recent),['Fatima','Layla'],'and whoever was just missed is only named there');assert.deepEqual(lines([khaled,layla,fatima],[]),['Layla','Fatima']);assert.deepEqual(lines([khaled],[]),[]);}
 // Around 33 and 65 the two birthdays of somebody are only days apart. Whoever celebrates today
 // is not next as well, if there is somebody else, and the nearer of a missed and a coming one counts.
 {const suad=p(77,1961,12,29,'Suad'),mona=p(78,1961,1,1,'Mona'),hani=p(79,1990,12,31,'Hani'),sara=p(80,1995,12,30,'Sara'),band=people=>nextView(comingBirthdays(people,now),recentBirthdays(people,now)).replace(/&#8288;|<[^>]+>/g,' ').replace(/\s+/g,' ');
  assert.match(band([suad,khaled]),/Birthday today .*Suad .*Turning 65 .*Next birthday .*in 2 days .*Khaled/);assert.equal(band([suad,khaled]).split('Suad').length,2);
  assert.match(band([suad]),/Birthday today .*Suad .*Next birthday .*Tomorrow .*Suad .*Turning 67 \(Hijri\)/,'Nobody else is there');
  assert.match(band([khaled,mona]),/Khaled .*Mona in 3 days $/);assert.match(band([sara,khaled,hani,mona]),/Next birthday .*Sara .*Hani in 2 days .*Khaled in 2 days .*Mona 7 days ago $/);
  // Whoever was missed is named there even if the next birthday of all is theirs as well.
  const rami=p(81,1994,12,28,'Rami');assert.match(band([rami]),/Next birthday in 5 days Rami Turning 33 \(Hijri\) · 25 Rajab · Sunday 3 January .*Rami Yesterday $/);
  // A day with birthdays of both calendars is named the way that everybody knows.
  assert.match(band([p(82,1970,9,28,'Hala'),p(83,2000,1,4,'Omar')]),/Next birthday in 6 days Hijri · Hala , Gregorian · Omar Monday 4 January $/,'and each name says which birthday it is');}
 // Two people on the same day are one birthday to look forward to, and nobody is left out.
 const twins=[p(75,2010,1,3,'Hala'),p(76,2012,1,3,'Hani')],both=nextView(comingBirthdays(twins,now,'g'),[]);assert.match(both.replace(/<[^>]+>/g,''),/Hala, Hani/);
 // A press leads to the one person, or to the page where each of several has a line.
 for(const c of ['g','h'])assert.match(nextView(comingBirthdays([twins[0],{...twins[1],day:twins[0].day}],now,c),[]),new RegExp('data-goto="'+c+'"'),'to the calendar in which they are shown');
 assert.match(both,/data-goto="g"/);assert.doesNotMatch(both,/data-person/);assert.match(band,new RegExp('class="next-soon" data-person="'+khaled.id));assert.doesNotMatch(band,/data-goto/);
 // The date somebody reads belongs to the calendar of that birthday. A Gregorian one never
 // shows a Hijri date beside it: people took that for the Hijri birthday.
 const list=birthdayList(family,now,'both'),rowOf=(person,c,html=list)=>html.split('<li>').find(row=>row.includes('data-event-key="'+person.id+':'+c)).split('</li>')[0].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 assert.ok(rowOf(fatima,'h').includes('(Hijri) · '+date(fatima.day,'h',true)),'A Hijri birthday also says its own date, and that the years are Hijri ones');
 assert.ok(!/Shawwal|Rajab|Muharram|AH|Hijri/.test(rowOf(khaled,'g')));assert.match(rowOf(khaled,'g'),/in 2 days\s· Turning 25/);assert.match(list,/>Turning 1</);
 // Whoever has just had a birthday stands at the top, and not once more at the end of the year.
 assert.match(list,/Just passed[^]*Layla[^]*2 days ago[^]*December 2026/);assert.equal(list.split('data-event-key="'+layla.id+':g').length,2);assert.equal(list.split('<li>').length-1,2*family.length);
 // The months of the chosen calendar. Both have the Gregorian ones, with the Hijri ones beside them, and a sign for each birthday.
 const heads=html=>[...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(m=>m[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
 assert.deepEqual(heads(list).slice(0,4),['Just passed','December 2026 Jumada II – Rajab 1448 AH','March 2027 Ramadan – Shawwal 1448 AH','August 2027 Safar – Rabi I 1449 AH']);
 {const omar={...p(78,2000,1,1,'Omar'),day:h(1400,7,19),calendar:'h'};assert.equal(heads(birthdayList([omar],now,'h'))[0],'Just passed Rajab 1448 AH','The large numbers there are days of this month')}
 const hijri=birthdayList(family,now,'h');assert.deepEqual(heads(hijri),['Shawwal 1448 AH','Rabi I 1449 AH','Jumada I 1449 AH','Rajab 1449 AH']);assert.doesNotMatch(hijri,/icon-/);
 assert.match(rowOf(khaled,'h',hijri),/^ 16 Wed Khaled · 16 Shawwal 1448 AH · Wednesday · in 85 days · Turning 26 \(Hijri\) · 24 March/,'Among Hijri months the day says its Gregorian date');
 // The oldest first, wherever the family stands in one list.
 assert.deepEqual(byAge(family).map(x=>x.name),['Fatima','Khaled','Layla','Noor','Baby']);
 const shown=peopleList(byAge(family),now,'5 people');assert.equal((shown.match(/class="person-row"/g)||[]).length,5);
 // At 65 both birthdays can be on one day: one line, with both ages.
 {const huda=p(79,1963,10,28,'Huda'),day=calendars.g.toDay(2028,10,28),said=day=>nextView(comingBirthdays([huda],day),[]).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
  assert.match(said(day),/Birthday today Huda Turning 65 Turning 67 \(Hijri\) Birthday greeting/);for(const [ago,near] of [[0,'gh'],[-14,'gh'],[-15,''],[7,'gh'],[8,'']])assert.equal(greetingBirthdays(huda,day+ago).map(e=>e.calendar).join(''),near,'A greeting asks only when it can be either');
  assert.match(said(day-3),/Next birthday in 3 days Huda Turning 65 · Turning 67 \(Hijri\) · 10 Jumada II · Saturday 28 October $/);}
 // Several birthdays today: a line and a greeting for each, but a name is not said twice.
 const party=['Hala "H"','Hani','Huda','Hoda'].map((name,i)=>p(80+i,2010+i,12,29,name)),today=n=>nextView(comingBirthdays(party.slice(0,n),now,'g'),[]);
 assert.equal((today(2).replace(/<[^>]+>/g,' ').match(/Hani/g)||[]).length,1);assert.match(today(2),/aria-label="Greeting for Hala &quot;H&quot;"/);assert.equal((today(4).match(/data-greet/g)||[]).length,3);
 assert.match(today(4),/data-goto="g">All birthdays today \(4\)</);assert.doesNotMatch(today(3),/All birthdays/);
 // Everybody's age when one person was born, and that person's age at each later birth.
 const words=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' '),[before,after]=agesAtBirth(khaled,[...family,p(78,2001,12,31,'Twin')]).split('Born on the same day');
 assert.match(words(before),/Their ages when Khaled was born .*Fatima .*48 years 1 month .*49 years 7 months/);assert.match(words(after),/^: Twin \. Khaled ’s age when they were born .*Layla .*12 years 11 months .*Noor .*18 years 11 months .*Baby .*24 years 11 months/);
 assert.doesNotMatch(before+after,/<button|id="/,'Only for reading');assert.doesNotMatch(words(before),/Layla|Twin/);
 assert.doesNotMatch(agesAtBirth(fatima,family),/Their ages when/,'Nobody was there before the oldest');assert.doesNotMatch(agesAtBirth(baby,family),/when they were born/);assert.equal(agesAtBirth(khaled,[khaled]),'');
 const then=agesOn(family,calendars.g.toDay(2010,1,1));assert.equal((then.match(/Not born yet/g)||[]).length,6,'Three were not born yet, in both calendars');assert.doesNotMatch(then,/<button|id="/,'Only for reading');
 // Both ages, both dates and both birthdays of a person, whichever the pages show.
 const facts=person=>words(personFacts(person,now));
 for(const part of ['24 years','11 months · 29 days','31 December 2001','25 years','9 months · 4 days','16 Shawwal 1422 AH','Born on a Monday','Next birthday in 2 days Thursday 31 December','Next birthday in 85 days 16 Shawwal falls on Wednesday 24 March'])assert.ok(facts(khaled).includes(part),part);
 assert.match(facts(fatima),/Gregorian .*Next birthday in 325 days Friday 19 November Hijri .*Next birthday in 228 days 12 Rabi I falls on Saturday 14 August/,'Each calendar has its own next birthday');assert.equal((personFacts(noor,now).match(/is-today/g)||[]).length,1);
 assert.equal(nameList(family.slice(0,3)).replace(/<[^>]+>/g,''),'Khaled, Fatima, Layla');assert.doesNotMatch(nameList(family.slice(0,4)),/more/,'Never "and 1 more": the fourth name takes no more room');assert.equal(nameList(family).replace(/<[^>]+>/g,''),'Khaled, Fatima, Layla, and 2 more');
 assert.ok(!nameList([p(77,1990,1,1,'<b>x')]).includes('<b>'),'Names are never markup');}

// ---- Names in the other script keep their brackets and full stop in place.
for(const locale of ['en','ar'])for(const [name,mark] of [['Mohamed (Dad)','\u200e'],['Khaled Jr.','\u200e'],['خالد (الأكبر)','\u200f'],['(أم) محمد','\u200f']]){
 const person=p(40,1990,5,5,name),drawn=mark+name+mark;
 const bare=text=>text.replace(/[\u200e\u200f]/g,''),lines=createCalendarDocument([person],{year:2027,locale,layout:'monthly'}).pages[4].ops.map(op=>op.text??'').filter(text=>/\p{L}/u.test(text)&&name.includes(bare(text)));
 assert.equal(lines.map(bare).join(' '),name);for(const line of lines)assert.ok(line.startsWith(mark)&&line.endsWith(mark),name);
 const event=eventsBetween([person],calendars.g.toDay(2027,1,1),calendars.g.toDay(2027,12,31))[0];assert.ok(createCardDocument(event,{locale}).pages[0].ops.some(op=>op.text===drawn),name);
}

// ---- After a name in the other script comes a mark for the page, so that a number that
// follows stays on its side: "14  (name) · 12 Rabi I" and not "14  12 · (name) Rabi I".
for(const [locale,name,own,page] of [['en','عبد الرحمن','\u200f','\u200e'],['ar','Mariam','\u200e','\u200f'],['en','Mariam','\u200e','\u200e'],['ar','عبد الرحمن','\u200f','\u200f']])for(const calendar of ['g','h']){
 const sheet=createCalendarDocument([p(40,1990,5,5,name)],{year:calendar==='g'?2027:1448,calendar,locale,layout:'annual',showAges:true}).pages[0];
 assert.ok(sheet.text.some(text=>text.includes(own+name+own+page)),`${name} on the ${locale} page`);
 // On the paper itself the name and what follows it are drawn one after the other.
 assert.ok(sheet.ops.some(op=>op.text===own+name+own),name);
}

// ---- The year stays on one page as long as it can: a full month gets room from the others.
{
 const born=[...Array.from({length:9},(_,i)=>[3,1+i]),[1,4],[2,8],[5,5],[6,6],[8,8],[9,9],[10,10],[11,11],[12,12]],family=born.map(([month,day],i)=>p(70+i,1950+i,month,day,'Yusuf '+(i+1)));
 const year=(people,options)=>createCalendarDocument(people,{year:2027,locale:'en',layout:'annual',birthdays:'g',...options}).pages,titles=page=>page.ops.filter(op=>op.type==='text'&&calendars.g.months.includes(op.text));
 const [page,...more]=year(family,{showAges:true});assert.equal(more.length,0);assert.equal(page.events.length,family.length);
 // Months beside each other begin at the same height, and the full one pushes the next row down.
 const rowsOf=page=>[...new Set(titles(page).map(op=>op.y))],rows=rowsOf(page);assert.deepEqual(titles(page).map(op=>op.text),calendars.g.months);assert.ok(rows.length===3||rows.length===4);
 const gaps=rows.slice(1).map((y,i)=>y-rows[i]);assert.ok(gaps[0]>Math.max(...gaps.slice(1))+20,'March has nine birthdays');
 // With few people the rows are equally far from each other.
 const calm=rowsOf(year(family.slice(9))[0]),even=calm.slice(1).map((y,i)=>y-calm[i]);assert.ok(Math.max(...even)-Math.min(...even)<20);
 // Every day of the year stands there once, and only a day with a birthday has a sign.
 for(const locale of ['en','ar'])for(const birthdays of ['g','h','both']){
  const [page]=year(family.slice(0,6),{locale,birthdays}),days=page.ops.filter(op=>op.type==='text'&&op.align==='center'&&/^[\d٠-٩]{1,2}$/.test(op.text));assert.equal(days.length,365);
  assert.equal(page.ops.filter(op=>op.type==='sign'&&op.around).length,new Set(page.events.map(e=>e.day)).size);
 }
}

// ---- Where a month has more names than room, the page that follows says which month it is.
// Many families have it: whoever only knows the year of a birthday enters 1 January.
{
 const many=Array.from({length:90},(_,i)=>i%2?p(200+i,1940+i%60,1,1,'Person '+i):p(200+i,1940+i%60,1+i%12,1+i%28,'Person '+i));
 for(const [locale,january] of [['en','January 2027'],['ar','يناير ٢٠٢٧']]){
  const pages=createCalendarDocument(many,{year:2027,locale,birthdays:'g'}).pages,after=pages.filter(page=>!page.ops.some(op=>op.type==='text'&&op.align==='center'&&/^[\d٠-٩]{1,2}$/.test(op.text)));
  assert.ok(after.length,'Forty-five birthdays in one month do not fit beside it');assert.equal(pages.flatMap(page=>page.events).length,90);
  for(const page of after){assert.equal(page.title,january);assert.ok(page.ops.some(op=>op.text===january));assert.ok(page.events.every(e=>calendars.g.parts(e.day)[1]===1))}
 }
}

// ---- The longest name the app accepts still prints, on every kind of page.
for(const name of ['م'.repeat(60),'N'.repeat(120)])for(const locale of ['en','ar']){
 const person=p(41,1990,5,5,name),event=eventsBetween([person],calendars.g.toDay(2027,1,1),calendars.g.toDay(2027,12,31))[0];
 for(const layout of ['annual','monthly'])for(const [calendar,year] of [['g',2027],['h',1448]])assert.equal(createCalendarDocument([person],{year,calendar,locale,layout,showAges:true}).events.length,2);
 const card=createCardDocument(event,{locale});assert.equal(card.pages.length,1);assert.ok(!card.pages[0].ops.some(op=>/Aam|تطبيق/.test(op.text??'')),'A greeting is from a person, not from an app');
}

// ---- A printed month shows every date once, in both calendars, inside the page.
const inside=(page,op)=>op.x>=-.01&&op.x+(op.width??op.size??op.r)<=page.width+.01&&op.y>0&&op.y+(op.height??0)<=page.height+.01;
// The numbers of the days are the only bold ones, and names always have a letter.
const dayNumbers=page=>page.ops.filter(op=>op.type==='text'&&op.bold===true&&/^[\d٠-٩]+$/.test(op.text));
for(const calendar of ['g','h'])for(const locale of ['ar','en']){
 const year=calendars[calendar].parts(today())[0]+1,family=[a,b,feb,p(30,1984,7,7,'سارة عبد الرحمن بن محمد آل الشيخ الطويل جدًا'),p(31,1984,7,7,'Second on the same day')];
 const model=createCalendarDocument(family,{year,calendar,locale,layout:'monthly'});
 assert.ok(model.pages.length>=12);
 assert.equal(model.title,createCalendarDocument(family,{year,calendar,locale,layout:'annual'}).title,'A PDF is named after the calendar, not after its first month');
 for(const page of model.pages)for(const op of page.ops)assert.ok(inside(page,op),`${op.type} ${op.text??''} leaves the page`);
 const digits=n=>new Intl.NumberFormat(locale==='ar'?'ar-u-nu-arab':'en').format(n);
 for(let month=1;month<=12;month++){
  const page=model.pages[month-1],days=calendars[calendar].days(year,month),start=calendars[calendar].toDay(year,month,1);
  assert.deepEqual(dayNumbers(page).map(op=>op.text),Array.from({length:days},(_,i)=>digits(i+1)),`Month ${month} has every date exactly once`);
  assert.equal(page.ops.filter(op=>op.type==='text'&&op.tone===(calendar==='g'?'h':'g')&&/[\d٠-٩]/.test(op.text)).length,days,'and the date in the other calendar');
  assert.deepEqual(page.ops.filter(op=>op.type==='phase'&&!op.night).map(op=>op.day),Array.from({length:days},(_,i)=>calendars.h.parts(start+i)[2]),'and the moon of that night');
 }
}
// Weeks start on Saturday in Arabic and Monday in English. 1 January 2027 is a Friday.
for(const [locale,first,friday,column] of [['en','Monday','Friday',4],['ar','السبت','الجمعة',6]]){
 const page=createCalendarDocument([a],{year:2027,locale,layout:'monthly'}).pages[0],week=Array.from({length:7},(_,i)=>weekday(calendars.g.toDay(2027,1,4)+i,locale)),names=page.ops.filter(op=>op.type==='text'&&week.includes(op.text)),[one]=dayNumbers(page);
 assert.equal(names.length,7);assert.equal(names[0].text,first);assert.equal(names[0].x,(locale==='ar'?Math.max:Math.min)(...names.map(op=>op.x)));assert.equal(names[column].text,friday);
 assert.ok(one.x>=names[column].x&&one.x+one.width<=names[column].x+names[column].width,`1 January 2027 in ${locale}`);
}
// Whoever has a birthday stands in that day, once, in letters that can be read from a step
// away. Only a day that is too full has "and 3 more" in it, and they stand elsewhere on the page.
{
 const names=['Mariam','Khaled Mustafa Al-Sayed','Fatima Ben Youssef','Omar','Layla'],family=names.map((name,i)=>({...p(50+i,1950+9*i,3,3+5*i,name),calendar:i%2?'h':'g'}));
 const said=page=>page.ops.filter(op=>op.type==='text').map(op=>({...op,text:op.text.replace(/[\u200e\u200f]/g,'')})),within=(box,op)=>op.x>=box.x&&op.x+op.width<=box.x+box.width&&op.y>box.y&&op.y<box.y+box.height;
 // The number of the day in whose box something stands.
 const dayOf=(page,op)=>{const box=page.ops.find(box=>box.type==='box'&&!box.sky&&within(box,op));return box&&dayNumbers(page).find(n=>within(box,n))?.text};
 for(const showAges of [false,true]){
  // Everybody by the calendar in which the date was entered here, so that each has one birthday.
  const pages=['g','h'].map(birthdays=>createCalendarDocument(family.filter(p=>p.calendar===birthdays),{year:2027,locale:'en',layout:'monthly',birthdays,showAges}).pages).reduce((a,b)=>a.map((page,i)=>({...page,ops:[...page.ops,...b[i].ops]})));assert.equal(pages.length,12);
  for(const [i,name] of names.entries())for(const word of name.split(' ')){
   const places=pages.flatMap((page,month)=>said(page).filter(op=>op.text.split(' ').includes(word)).map(op=>({...op,month})));assert.equal(places.length,names.filter(other=>other.split(' ').includes(word)).length,word+' is there once');
   if(names.filter(other=>other.split(' ').includes(word)).length>1)continue;
   const [{month,size}]=places;assert.ok(size>=12,`${word} in letters of ${size}`);if(i%2===0){assert.equal(month,2);assert.equal(dayOf(pages[2],places[0]),String(3+5*i),word+' stands in the day itself')}
  }
 }
 // Nine have room in one day, because its week gets higher. Of forty the others stand where
 // the page has no days, and then on a page that follows.
 for(const [n,full] of [[9,false],[40,true]]){
  const crowd=Array.from({length:n},(_,i)=>p(60+i,1960+i,3,14,'Person'+i)),pages=createCalendarDocument([...crowd,family[0]],{year:2027,locale:'en',layout:'monthly',birthdays:'g'}).pages,texts=pages.flatMap(page=>said(page).map(op=>({...op,page}))),more=texts.find(op=>/^and \d+ more$/.test(op.text));
  assert.equal(!!more,full,'A day that is too full says so');if(more)assert.equal(dayOf(more.page,more),'14');
  const there=crowd.map(({name})=>texts.filter(op=>op.text===name));assert.ok(there.every(ops=>ops.length===1),'Everybody is there once');assert.equal(texts.filter(op=>op.text==='Mariam').length,1);
  assert.equal(there.filter(([op])=>dayOf(op.page,op)!=='14').length,more?Number(more.text.match(/\d+/)[0]):0);
  assert.equal(pages.length,full?13:12);if(full){assert.equal(pages[3].title,'March 2027');assert.ok(said(pages[3]).some(op=>op.text==='Continued'))}
 }
}
// ---- What is on paper tells the two calendars apart. With birthdays of both, every name has a
// sun or a moon and the foot of the page explains them; with one kind nothing has to be explained.
{
 const family=[p(90,1975,1,4,'Mustafa'),p(91,1963,10,28,'Huda')],words=page=>page.ops.map(op=>op.text??'').join('|'),signs=page=>page.ops.filter(op=>op.type==='sign'&&!op.around);
 for(const layout of ['annual','monthly'])for(const [birthdays,events,legend] of [['both',4,['Gregorian birthday','Hijri birthday']],['g',2,[]],['h',2,[]]]){
  const {pages}=createCalendarDocument(family,{year:2027,locale:'en',layout,birthdays}),busy=pages.filter(page=>page.events.length);assert.equal(pages.flatMap(page=>page.events).length,events);
  for(const page of busy){const said=words(page);for(const text of ['Gregorian birthday','Hijri birthday'])assert.equal(said.includes(text),legend.includes(text),layout+' '+birthdays);assert.equal(signs(page).length>0,birthdays==='both')}
 }
 // The sign beside a name is that of the birthday, and the foot explains both the right way round.
 const told=page=>signs(page).map(({x,y,kind})=>page.ops.filter(op=>op.type==='text'&&op.x>x&&Math.abs(op.y-y)<7).sort((a,b)=>a.x-b.x)[0].text.replace(/[\u200e\u200f]/g,'')+' '+kind);
 for(const [year,layout,i] of [[2027,'annual',0],[2028,'monthly',9]]){const page=createCalendarDocument(family,{year,locale:'en',layout}).pages[i];assert.deepEqual(told(page),[...page.events.map(e=>e.person.name+' '+e.calendar),'Hijri birthday h','Gregorian birthday g'])}
 // Without the words for it, 85 at a Hijri birthday would look like a mistake.
 assert.match(words(createCalendarDocument(family,{year:2027,locale:'en',birthdays:'h',showAges:true}).pages[0]),/Ages in Hijri years/);
 // In a small family a Hijri birthday also says its own date. A Gregorian one never has a Hijri date.
 const lines=createCalendarDocument(family,{year:2027,locale:'en',showAges:true}).pages[0].text.map(line=>line.replace(/[\u200e\u200f]/g,''));assert.ok(lines.includes('4 January · Mustafa · Turning 52'));assert.ok(lines.some(line=>/^27 May · Mustafa · 21 Dhu al-Hijjah · Turning 54 \(Hijri\)$/.test(line)),lines.join('; '));
 // It stands at the end of the line, in the colour of the Hijri months, or below a long name.
 // So the names stay large: a family of eight has to be read from a step away.
 const eight=['Mohamed','Fatima Ben Youssef','Mustafa','Amina','Khaled','Mariam','Yusuf','Layla'].map((name,i)=>p(100+i,[1948,1953,1975,1979,2001,2004,2009,2015][i],[3,11,1,6,12,2,9,1][i],[2,19,4,21,31,29,14,8][i],name));
 for(const locale of ['en','ar'])for(const showAges of [false,true]){
  const [page,...more]=createCalendarDocument(eight,{year:2027,locale,showAges}).pages,texts=page.ops.filter(op=>op.type==='text'),named=texts.filter(op=>eight.some(({name})=>name.split(' ').includes(op.text.replace(/[\u200e\u200f]/g,'').split(' ')[0]))),one=op=>op.text.replace(/\s+/g,' ');
  assert.equal(more.length,0);assert.ok(Math.min(...named.map(op=>op.size))>=11,`Names of ${Math.min(...named.map(op=>op.size))} in ${locale}`);
  const dates=texts.filter(op=>op.tone==='h'&&/[\d٠-٩]/.test(op.text));assert.deepEqual(dates.map(one).sort(),page.events.filter(e=>e.calendar==='h').map(e=>date(e.day,'h',true,locale).replace(/\s+/g,' ')).sort(),'Every Hijri birthday says its own date, and no other');
  assert.ok(dates.filter(op=>op.align==='end').length>=3,'Most stand at the end of the line');
  for(const op of dates.filter(op=>op.align==='end'))assert.ok(texts.some(name=>name.y===op.y&&name.size>op.size),op.text+' stands beside a name');
 }
 // On 28 October 2028 both birthdays of Huda are on one day: the day has one sign for both.
 const both=createCalendarDocument([family[1]],{year:2028,locale:'en',layout:'monthly'}).pages[9];assert.equal(both.events.length,2);assert.deepEqual(both.ops.filter(op=>op.type==='sign'&&op.around).map(op=>op.kind),['gh']);
}
// ---- The QR code on paper: another program reads it, and it is never too small for a phone.
{
 const jsQR=(await import('jsqr')).default,{codeFor,STRENGTHS}=await import('./dist/code.js'),people=n=>Array.from({length:n},(_,i)=>p(100+i,1950+i%70,1+i%12,1+i%28,'Person '+(i*48271%99991).toString(36)));
 // Four dots for a square, and in the middle the emblem: dark, with a light sun.
 const scan=({rows,hole})=>{
  const n=rows.length,wide=(n+8)*4,dots=new Uint8ClampedArray(wide*wide*4).fill(255);
  for(let y=0;y<4*n;y++)for(let x=0;x<4*n;x++){const away=[x,y].map(at=>Math.abs((at+.5)/4-n/2)),at=((y+16)*wide+x+16)*4;if(Math.max(...away)<hole/2?Math.hypot(...away)>1.5:rows[y>>2][x>>2]==='1')dots.fill(0,at,at+3)}
  return jsQR(dots,wide,wide)?.data;
 };
 for(const locale of ['en','ar'])for(const layout of ['annual','monthly'])for(const n of [1,8,30,60,120]){
  const link='https://family.example/'+encode(people(n)),{pages}=createCalendarDocument(people(n),{year:2027,locale,layout,link}),codes=pages.flatMap(page=>page.ops.filter(op=>op.type==='code').map(op=>({...op,page})));
  // Beside every month, below the first window, or on a last page of its own.
  assert.ok(codes.length===1||codes.length===12,`${codes.length} codes for ${n}`);if(codes.length===1&&codes[0].page!==pages[0])assert.equal(codes[0].page,pages.at(-1));
  assert.equal(scan(codes[0].code),link,`${n} people, ${layout}`);
  for(const {code,x,y,width,height,page} of codes){
   assert.deepEqual(code,codes[0].code);assert.equal(width,height);assert.ok(inside(page,{x,y,width,height}));
   // Four empty squares on every side, and every square covers whole dots of a printer: at least six, half a millimetre.
   const dots=width/(code.rows.length+8)/72*300;assert.ok(dots>5.99&&Math.abs(dots-Math.round(dots))<1e-6,`${n} people: squares of ${dots} dots`);
   for(const op of page.ops)if(op.type==='text')assert.ok(op.x+op.width<=x||op.x>=x+width||op.y<=y||op.y-op.size*.7>=y+height,op.text+' is on the white around the code');
   // The invitation is drawn, and it is also in what a screen reader hears.
   for(const words of [[page.title,...page.text],page.ops.map(op=>op.type==='text'?op.text:'')])assert.match(words.join(' ').replace(/[\s\u200e\u200f]+/g,' '),locale==='ar'?/امسح الرمز/:/Scan to open our family/);
  }
 }
 assert.ok(createCalendarDocument(people(8),{year:2027}).pages.every(page=>page.ops.every(op=>op.type!=='code')),'Only when it was asked for');
 // A code takes nothing from the sheet of the year: no name, no date beside it, and no second sheet.
 const words=page=>page.ops.flatMap(op=>op.type==='text'?op.text.replace(/[,،\u200e\u200f]/g,'').split(/\s+/):[]).filter(Boolean);
 for(const locale of ['en','ar'])for(const showAges of [false,true])for(const [n,birthdays] of [[2],[3],[5],[8],[16],[19],[23],[30],[40,'h'],[42]]){
  const [bare,coded]=['','https://family.example/'+encode(people(n))].map(link=>createCalendarDocument(people(n),{year:2027,birthdays,locale,showAges,link}).pages.filter(page=>page.ops.every(op=>op.type!=='frame')));
  assert.equal(coded.length,bare.length,`${n} people: a second sheet`);
  coded.forEach((page,i)=>{const left=words(page);for(const word of words(bare[i])){const at=left.indexOf(word);assert.ok(at>=0,`${n} people, ${locale}: "${word}" has gone`);left.splice(at,1)}});
 }
 // Nor does it cut a name, and a long one that just fills its line stays whole.
 for(const [n,surname] of [[23,''],[11,'Al-Mohammed'],[11,'Schwarzenberg'],[14,'Schwarzenberg']])for(const showAges of [false,true]){
  const family=people(n).map((person,i)=>({...person,name:(['Abdulrahman','Huda','Mohammed','Noura','Abdulmohsen','Omar','Sara','Yusuf'][i%8]+' '+surname).trim()})),whole=family.flatMap(({name})=>name.split(' '));
  for(const link of ['','https://family.example/'+encode(family)])for(const {ops} of createCalendarDocument(family,{year:2027,locale:'en',showAges,link}).pages)for(const word of words({ops:ops.filter(op=>op.bold===500&&!op.tone)}))assert.ok(whole.includes(word),`${n} people: "${word}" is a piece of a name`);
 }
 // The emblem hides squares, and a code can repair only so many. It repairs itself in parts, and
 // the squares of every part lie all over it. None may lose half of its reserve to the emblem.
 const source=await readFile('dist/vendor/qr.js','utf8')+';export const Parts=require("./QRRSBlock")',{default:QR,Parts}=await import('data:text/javascript,'+encodeURIComponent(source));
 const lost=({rows,hole})=>{
  const n=rows.length,type=(n-17)/4,strength=(rows[8][0]==='1'?0:2)+ +rows[8][1],qr=new QR(type,strength),near=at=>Math.abs(at-(n-1)/2)<hole/2;let free;
  qr.addData('a');qr.getBestMaskPattern=()=>0;qr.mapData=()=>{free=qr.modules.map(row=>row.map(square=>square===null))};qr.make();
  const parts=Parts.getRSBlocks(type,strength).map(part=>({text:part.dataCount,reserve:part.totalCount-part.dataCount,hidden:new Set})),letters=[];
  for(const kind of ['text','reserve'])for(let i=0;i<Math.max(...parts.map(part=>part[kind]));i++)for(const part of parts)if(i<part[kind])letters.push([part,kind+i]);
  let bit=0,up=true;for(let right=n-1;right>0;right-=right===8?3:2,up=!up)for(let i=0;i<n;i++)for(const x of [right,right-1]){
   const y=up?n-1-i:i;if(!free[y][x])continue;const letter=letters[bit++>>3];if(letter&&near(x)&&near(y))letter[0].hidden.add(letter[1]);
  }
  assert.ok(letters.length<=bit/8);return [strength,Math.max(...parts.map(part=>part.hidden.size/(part.reserve>>1)))];
 };
 // Every size of every strength, whether a link happens to need it or not.
 for(const [strength,most,emblems] of STRENGTHS){
  assert.equal(emblems.length,(most-17)/4);
  for(let n=21;n<=most;n+=4){
   const half=parseInt(emblems[(n-21)/4],36),rows=Array.from({length:n},(_,y)=>(y===8?['10','11','00','01'][strength]:'').padEnd(n,'0'));if(!half){assert.ok(n<41,`No emblem in ${n}`);continue}
   const [found,part]=lost({rows,hole:2*half+1});assert.equal(found,strength);assert.ok(half>1&&part<=.45,`The emblem takes ${Math.round(part*100)} % of a code with ${n} squares`);
  }
 }
 // On paper a square covers whole dots of a printer. In the Share window every fraction counts,
 // and a long link has as few squares as it can.
 for(const length of [11,60,126,300,540,801,1300,1990]){
  const link='x'.repeat(length),few=new QR(-1,1);few.addData(link);few.make();
  for(const room of [430,491,625,1125]){const code=codeFor(link,room,6);if(code)assert.ok(code.dots>=6&&code.dots===Math.floor(room/(code.rows.length+8)));else assert.ok(room/(few.getModuleCount()+8)<6)}
  const code=codeFor(link,600);assert.equal(code.dots,600/(code.rows.length+8));if(length>400)assert.equal(code.rows.length,few.getModuleCount(),`${length} letters`);
 }
 assert.equal(codeFor('x'.repeat(2954),600),null,'More than a code can hold');
}
// Nobody turns 0, even on a print of the year they were born.
const birthYear=createCalendarDocument([p(40,2026,5,5,'Baby')],{year:2026,showAges:true});assert.equal(birthYear.events.length,0);
// Any name gets a card: long names become smaller and never run out of the card.
for(const name of ['A','Abdulrahman bin Mohammed Al-Sayed Al-Hashemi','ا'.repeat(60),'Wolfeschlegelsteinhausenbergerdorff'.repeat(3)])for(const locale of ['en','ar']){
 const card=createCardDocument({...events[0],person:{...a,name}},{locale,showAges:true}),page=card.pages[0];
 for(const op of page.ops)assert.ok(op.type==='moon'?op.y-op.r>=0:inside(page,op),`${name.slice(0,20)}: ${op.type} leaves the card`);
}
// The card has the moon of the day of birth, and only the date that is celebrated.
{const born={...a,day:calendars.h.toDay(1422,10,16),calendar:'h'},[own]=eventsBetween([born],calendars.g.toDay(2027,1,1),calendars.g.toDay(2027,12,31)),page=createCardDocument(own).pages[0],words=page.ops.map(op=>op.text??'').join(' ');
 assert.equal(page.ops.find(op=>op.type==='moon').day,16);assert.ok(words.includes(date(own.day,'h')));assert.ok(!words.includes('2027')&&!words.includes('2001')&&!words.includes('1422'));}
console.log('PASS: unreadable, cleared, blocked and full storage, saves from two tabs, Arabic name search, moon phases, whose birthday is next, today and just passed, both birthdays of everybody, printed years and months with their signs, moons and QR codes, week starts and long names on cards.');
