import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseAst} from 'rolldown/parseAst';
import './dist/vendor/pako.min.js';
const i=await import('./dist/i18n.js');const core=await import('./dist/core.js');const {helpSections}=await import('./dist/help.js');const {ageDisplay}=await import('./dist/views.js');

// Dates, numbers and typed digits. The language never enters the family link.
const records=[{id:'YXJhYmlj',name:'آمنة Al-Sayed',day:core.calendars.g.toDay(2000,1,1),calendar:'h'}];
i.setLanguage('en');const link=core.encode(records);assert.equal(i.date(records[0].day),'1 January 2000');assert.equal(i.weekday(records[0].day),'Saturday');
i.setLanguage('ar');assert.equal(i.date(records[0].day),'١ يناير ٢٠٠٠');assert.equal(i.date(core.calendars.g.toDay(2024,3,11),'h'),'١ رمضان ١٤٤٥\u00a0هـ','The era stays with its year');assert.equal(i.weekday(records[0].day),'السبت');
for(const [typed,value] of [['١٤٤٥',1445],['۱۴۴۵',1445],[' 2024 ',2024]])assert.equal(i.parseDigits(typed),value);
for(const typed of ['','12x','1e3','-5','1.5'])assert.ok(Number.isNaN(i.parseDigits(typed)),typed);
assert.equal(core.encode(records),link);assert.deepEqual(core.decode(link),records);

// Arabic counted nouns: 1, 2, 3–10, 11–99, whole hundreds, and hundreds that end in a small number.
const plurals={
 day:{0:'٠ يوم',1:'يوم واحد',2:'يومان',3:'٣ أيام',10:'١٠ أيام',11:'١١ يومًا',99:'٩٩ يومًا',100:'١٠٠ يوم',101:'١٠١ يوم',102:'١٠٢ يوم',103:'١٠٣ أيام',111:'١١١ يومًا',354:'٣٥٤ يومًا',2287:'٢٬٢٨٧ يومًا'},
 month:{1:'شهر واحد',2:'شهران',3:'٣ أشهر',11:'١١ شهرًا'},
 year:{1:'سنة واحدة',2:'سنتان',3:'٣ سنوات',10:'١٠ سنوات',11:'١١ سنة',25:'٢٥ سنة',100:'١٠٠ سنة',103:'١٠٣ سنوات'},
 hijriYear:{1:'سنة هجرية واحدة',2:'سنتان هجريتان',3:'٣ سنوات هجرية',11:'١١ سنة هجرية',80:'٨٠ سنة هجرية',100:'١٠٠ سنة هجرية'},
 person:{0:'لا أفراد',1:'فرد واحد',2:'فردان',5:'٥ أفراد',12:'١٢ فردًا',100:'١٠٠ فرد',150:'١٥٠ فردًا'},
 birthday:{0:'لا أعياد ميلاد',1:'عيد ميلاد واحد',2:'عيدا ميلاد',7:'٧ أعياد ميلاد',300:'٣٠٠ عيد ميلاد'}
};
for(const [noun,cases] of Object.entries(plurals))for(const [n,text] of Object.entries(cases))assert.equal(i.quantity(+n,noun),text);
assert.equal(i.quantity(2,'day','ar',{after:true}),'يومين');
// After a verb a second birthday is "سنتين". A greeting that is sent as text is a whole sentence.
assert.equal(i.turning(2,'g','ar'),'يصبح العمر سنتين');assert.equal(i.turned(2,'g','ar'),'أصبح العمر سنتين');assert.equal(i.turningShort(2,'g','ar'),'سنتان');
assert.equal(i.greeting('أمي',62,'g','ar'),'أمي، كل عام وأنت بخير! أتممت ٦٢ سنة.');assert.equal(i.greeting('أمي',0,'g','ar'),'أمي، كل عام وأنت بخير!');assert.equal(i.greeting('Mum',0,'g','en'),'Happy birthday, Mum!');
for(const [age,nth] of [[1,'1st'],[2,'2nd'],[3,'3rd'],[4,'4th'],[11,'11th'],[12,'12th'],[13,'13th'],[21,'21st'],[62,'62nd'],[103,'103rd'],[111,'111th']]){assert.equal(i.greeting('Mum',age,'g','en'),`Happy ${nth} birthday, Mum!`);assert.deepEqual(i.cardWords(age,'g','en'),[`Happy ${nth} birthday!`])}
assert.deepEqual(i.cardWords(2,'g','ar'),['كل عام وأنت بخير!','سنتان']);assert.deepEqual(i.cardWords(0,'h','ar'),['كل عام وأنت بخير!','']);assert.deepEqual(i.cardWords(0,'h','en'),['Happy birthday!','']);
// Whoever is 77 completes 80 years by the Hijri calendar, so nobody may read that as an ordinary age.
assert.deepEqual([i.turning(80,'h','ar'),i.turned(80,'h','ar'),i.turningShort(80,'h','ar'),i.greeting('أبي',80,'h','ar'),...i.cardWords(80,'h','ar')],['يصبح العمر ٨٠ سنة هجرية','أصبح العمر ٨٠ سنة هجرية','٨٠ سنة هجرية','أبي، كل عام وأنت بخير! أتممت ٨٠ سنة هجرية.','كل عام وأنت بخير!','٨٠ سنة هجرية']);
assert.equal(i.turning(2,'h','ar'),'يصبح العمر سنتين هجريتين');
i.setLanguage('en');assert.deepEqual([i.turning(80,'h'),i.turned(80,'h'),i.turningShort(80,'h','en'),i.greeting('Dad',80,'h','en'),...i.cardWords(80,'h','en')],['Turning 80 (Hijri)','Turned 80 (Hijri)','Turning 80 (Hijri)','Happy 80th Hijri birthday, Dad!','Happy 80th Hijri birthday!']);i.setLanguage('ar');
assert.equal(i.countdown(0),'اليوم!');assert.equal(i.countdown(1),'غدًا');assert.equal(i.countdown(2),'بعد يومين');assert.equal(i.countdown(3),'بعد ٣ أيام');

// ١٢٣ or 123, chosen by the person. Years never get a thousands separator.
i.setDigitStyle('latn');assert.equal(i.date(records[0].day),'1 يناير 2000');assert.equal(i.quantity(0,'day'),'0 يوم');assert.equal(i.quantity(25,'year'),'25 سنة');
for(const text of Object.keys(i.messages))assert.doesNotMatch(i.t(text),/[٠-٩]/,`Digit choice ignored: ${text}`);
i.setDigitStyle('arab');assert.equal(i.yearNumber(2026),'٢٠٢٦');assert.equal(i.yearNumber(2026,'en'),'2026');

// The largest part of an age leads, empty parts are left out, and babies are not "0 years".
const ages=[[{years:50,months:3,days:10},'50 years | 3 months · 10 days','٥٠ سنة | ٣ أشهر و١٠ أيام'],[{years:1,months:0,days:0},'1 year | exactly','سنة واحدة | تمامًا'],[{years:24,months:0,days:5},'24 years | 5 days','٢٤ سنة | ٥ أيام'],[{years:0,months:7,days:17},'7 months | 17 days','٧ أشهر | ١٧ يومًا'],[{years:0,months:0,days:12},'12 days','١٢ يومًا'],[{years:0,months:0,days:0},'Day of birth','يوم الولادة'],[null,'Not born yet','قبل الولادة']];
const read=age=>{const {main,rest}=ageDisplay(age);return [main,rest].filter(Boolean).join(' | ').replace(/<[^>]+>/g,'').replaceAll('\u00a0',' ')};
for(const [age,,arabic] of ages)assert.equal(read(age),arabic);
i.setLanguage('en');for(const [age,english] of ages)assert.equal(read(age),english);
assert.equal(ageDisplay({years:47,months:6,days:8}).next,'6 months');assert.equal(ageDisplay({years:47,months:0,days:0}).next,'');
assert.equal(core.encode(records),link);assert.equal(i.quantity(1,'month'),'1 month');assert.equal(i.quantity(2,'month'),'2 months');assert.equal(i.quantity(1234,'day'),'1,234 days');

// Every text a person can see has an Arabic version. Technical messages of the
// link and calendar code are the only exception: errorText() replaces them.
const technical=new Set(['Still changing','Unavailable','Invalid birthday range.','Invalid birthday event.','Invalid reference date.','Image export failed.','Offline files are missing','Offline setup is taking too long','Offline setup failed',
 'Date outside supported Hijri range (AH 1300–1600).','Invalid link encoding.','The family data contains an invalid or duplicate record.','This link is too large.','This link expands beyond the safe size limit.','This link is damaged or incomplete.','Invalid link size.','This link is incomplete or has been changed.','Incomplete family data.','Invalid number in link.','Too many family members.','Unknown calendar.','Invalid name in link.','Unexpected data in link.']);
const shown=new Map(),add=(text,file)=>{if(typeof text==='string'&&/[A-Za-z]{2}/.test(text))shown.set(text,file)};
const functions=new Set(['t','tr','modal','notice','toast','button','select','checkbox','noticeButton','setBusy','errorText','Error']);
function texts(node,file){
 if(node?.type==='Literal')add(node.value,file);
 else if(node?.type==='ConditionalExpression'){texts(node.consequent,file);texts(node.alternate,file)}
 else if(node?.type==='LogicalExpression'){texts(node.left,file);texts(node.right,file)}
}
const sentence=/^[A-Z{][^<>#]*\s\S/;
function walk(node,file){
 if(!node||typeof node!=='object')return;
 if(['CallExpression','NewExpression'].includes(node.type)&&functions.has(node.callee.name)){
  // What t() and tr() receive is always a text, also a single word.
  if(['t','tr'].includes(node.callee.name))texts(node.arguments[0],file);
  // button(id,text,kind) and similar: the first argument may be an id.
  for(const argument of node.arguments)if(argument.type!=='Literal'||sentence.test(argument.value)||/^[A-Z][a-z]/.test(argument.value))texts(argument,file);
 }
 // Texts in options, such as {message:'Copied.'}, or used when none is given.
 if(node.type==='Property'&&['message','label','title'].includes(node.key.name))texts(node.value,file);
 if(node.type==='AssignmentPattern'&&['message','label','key'].includes(node.left.name))texts(node.right,file);
 // Lists of labels, such as [['g','Gregorian'],…] and the help pages.
 if(node.type==='ArrayExpression'&&node.elements.length===2&&node.elements.every(item=>typeof item?.value==='string')&&/^[a-z]/.test(node.elements[0].value)&&/^[A-Z][a-z]/.test(node.elements[1].value))add(node.elements[1].value,file);
 if(node.type==='Literal'&&typeof node.value==='string'&&sentence.test(node.value)&&!/[;{]\s*[a-z-]+:|=>|^M\d/.test(node.value))add(node.value,file);
 for(const value of Object.values(node))if(value&&typeof value==='object'){if(Array.isArray(value))value.forEach(child=>walk(child,file));else walk(value,file)}
}
const notText=['arabic.js','hijri-data.js','sw.js','startup.js','bootstrap.js','icons.js'];
for(const file of fs.readdirSync('dist').filter(name=>name.endsWith('.js')&&!notText.includes(name)))walk(parseAst(fs.readFileSync('dist/'+file,'utf8'),{sourceType:'module'}),file);
for(const [,,text] of fs.readFileSync('dist/index.html','utf8').matchAll(/data-i18n(-label)?="([^"]+)"/g))add(text.replaceAll('&amp;','&'),'index.html');
for(const [,text] of helpSections)add(text,'help.js');
assert.ok(shown.size>240,`Only ${shown.size} texts were found; the search is broken`);
// Not translated texts: button styles, month names (i18n.js has its own), names
// of devices, and the two texts that are only shown in one of the languages.
const other=new Set(['primary','secondary','quiet',...core.gMonths,...core.hMonths,'Apple Computer, Inc.','Switch to English','Kul Aam — Family ages and birthdays',
 'PRODID:-//Kul Aam//Family birthdays//EN']);
const missing=[...shown].filter(([text])=>!Object.hasOwn(i.messages,text)&&!technical.has(text)&&!other.has(text));
assert.deepEqual(missing,[],'Missing Arabic translations');
for(const text of technical)assert.ok(shown.has(text),`No longer used, remove it from the list: ${text}`);
// And nothing is translated that no longer exists. The signs on paper are put together there.
const put=['Gregorian birthday and age','Hijri birthday and age'],source=fs.readdirSync('dist').filter(name=>/\.(js|html)$/.test(name)&&!['arabic.js','hijri-data.js'].includes(name)).map(name=>fs.readFileSync('dist/'+name,'utf8').replaceAll('&amp;','&')).join('\n');
assert.deepEqual(Object.keys(i.messages).filter(text=>!source.includes(text)&&!put.includes(text)),[],'Arabic texts that nothing uses');

// Same placeholders, and no middle dot: in Arabic it looks exactly like ٠.
const placeholders=text=>[...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]).sort();
for(const [text,arabic] of Object.entries(i.messages)){
 assert.deepEqual(placeholders(arabic),placeholders(text),`Interpolation mismatch: ${text}`);
 assert.doesNotMatch(arabic,/·/,`Middle dot: ${text}`);assert.ok(arabic.trim(),`Empty translation: ${text}`);
}
i.setLanguage('ar');assert.equal(i.sep(),'، ');assert.equal(i.list(['أ','ب']),'أ، ب');
assert.equal(i.errorText(Error('Invalid number in link.')),i.t('Something went wrong. Please try again.'),'Technical details never reach the screen');
i.setLanguage('en');
console.log(`PASS: Arabic/English dates, weekdays, plurals, ages, digit styles, Arabic/Persian/Western input, ${shown.size} translated texts and unchanged links.`);
