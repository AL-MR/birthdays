import {calendars} from './core.js';
import {arabic} from './arabic.js';
export const messages=arabic;
// Arabic can be shown with ١٢٣ or 123. Both are read when typed.
let lang=(typeof navigator!=='undefined'&&(navigator.language||'').toLowerCase().startsWith('ar'))?'ar':'en';
let digits='arab';
try{
 const saved=localStorage.getItem('kin.language');if(['ar','en'].includes(saved))lang=saved;
 if(localStorage.getItem('kin.digits')==='latn')digits='latn';
}catch{}
export const language=()=>lang;
export function setLanguage(value){lang=value==='ar'?'ar':'en';try{localStorage.setItem('kin.language',lang)}catch{}}
export const digitStyle=()=>digits;
export function setDigitStyle(value){digits=value==='latn'?'latn':'arab';try{localStorage.setItem('kin.digits',digits)}catch{}}

export function t(key,values={},locale=lang){
 let text=key;
 if(locale==='ar'){text=messages[key]??key;if(digits==='latn')text=text.replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))}
 return text.replace(/\{(\w+)\}/g,(_,name)=>String(values[name]??''));
}
const formats={};
function format(locale,useGrouping){
 const tag=locale==='ar'?'ar-u-nu-'+digits:'en',key=tag+useGrouping;
 return formats[key]??=new Intl.NumberFormat(tag,{useGrouping});
}
export const number=(n,locale=lang)=>format(locale,true).format(n);
// Years are names, not amounts: never "2,026".
export const yearNumber=(n,locale=lang)=>format(locale,false).format(n);
// In Arabic the middle dot looks exactly like the digit ٠, so never place it
// near a number: "٣ · ١" reads as "٣٠١". No line begins with either of them.
export const sep=(locale=lang)=>locale==='ar'?'، ':'\u00a0· ';
export const list=(items,locale=lang)=>items.join(locale==='ar'?'، ':', ');

// Arabic counted nouns: 1 and 2 are words of their own, 3–10 take the plural,
// 11–99 the singular accusative and 100 the singular. "after" is the form of 2
// that follows a preposition or a verb.
const nouns={
 day:{en:['day','days'],zero:'٠ يوم',one:'يوم واحد',two:'يومان',after:'يومين',few:'أيام',many:'يومًا',other:'يوم'},
 month:{en:['month','months'],zero:'٠ شهر',one:'شهر واحد',two:'شهران',after:'شهرين',few:'أشهر',many:'شهرًا',other:'شهر'},
 year:{en:['year','years'],zero:'٠ سنة',one:'سنة واحدة',two:'سنتان',after:'سنتين',few:'سنوات',many:'سنة',other:'سنة'},
 hijriYear:{en:['year','years'],zero:'٠ سنة هجرية',one:'سنة هجرية واحدة',two:'سنتان هجريتان',after:'سنتين هجريتين',few:'سنوات هجرية',many:'سنة هجرية',other:'سنة هجرية'},
 person:{en:['person','people'],zero:'لا أفراد',one:'فرد واحد',two:'فردان',after:'فردين',few:'أفراد',many:'فردًا',other:'فرد'},
 birthday:{en:['birthday','birthdays'],zero:'لا أعياد ميلاد',one:'عيد ميلاد واحد',two:'عيدا ميلاد',after:'عيدي ميلاد',few:'أعياد ميلاد',many:'عيد ميلاد',other:'عيد ميلاد'}
};
const arabicPlurals=new Intl.PluralRules('ar');
export function quantity(n,noun,locale=lang,{after=false}={}){
 const forms=nouns[noun];
 if(locale==='en')return `${number(n,locale)} ${forms.en[n===1?0:1]}`;
 const category=arabicPlurals.select(n);
 if(category==='zero')return digits==='latn'?forms.zero.replace('٠','0'):forms.zero;
 if(category==='one')return forms.one;
 if(category==='two')return after?forms.after:forms.two;
 return `${number(n,locale)} ${forms[category]}`;
}
export function countdown(days){
 if(days===0)return t('Today!');
 return days===1?t('Tomorrow'):t('in {days}',{days:quantity(days,'day',lang,{after:true})});
}

// "Turning 25" on a birthday that is still to come, and "Turned 25" once it is over. On a
// Hijri birthday the years are Hijri ones. They are more, so that has to be said.
const yearOf=c=>c==='h'?'hijriYear':'year';
const years=(age,c,locale)=>({age:locale==='ar'?quantity(age,yearOf(c),locale,{after:true}):number(age,locale)+(c==='h'?` (${calendarName(c,locale)})`:'')});
export const turning=(age,c,locale=lang)=>t('Turning {age}',years(age,c,locale),locale);
export const turned=(age,c,locale=lang)=>t('Turned {age}',years(age,c,locale),locale);
// Beside a name on paper the Arabic number of years says it all.
export const turningShort=(age,c,locale)=>locale==='ar'?quantity(age,yearOf(c),locale):turning(age,c,locale);
// "Happy 25th birthday", and in Arabic the number of years that are complete. On a
// card these are on a line of their own.
const ordinals=new Intl.PluralRules('en',{type:'ordinal'}),endings={one:'st',two:'nd',few:'rd',other:'th'},nth=(age,c)=>age+endings[ordinals.select(age)]+(c==='h'?' '+calendarName(c,'en'):'');
export const greeting=(name,age,c,locale)=>age?t('Happy {nth} birthday, {name}!',{name,nth:locale==='ar'?quantity(age,yearOf(c),locale,{after:true}):nth(age,c)},locale):t('Happy birthday, {name}!',{name},locale);
export const cardWords=(age,c,locale)=>age&&locale==='en'?[`Happy ${nth(age,c)} birthday!`]:[t('Happy birthday!',{},locale),age?quantity(age,yearOf(c),locale):''];

const arabicMonths={g:['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'],h:['محرّم','صفر','ربيع الأول','ربيع الآخر','جمادى الأولى','جمادى الآخرة','رجب','شعبان','رمضان','شوّال','ذو القعدة','ذو الحجة']};
export const months=(c,locale=lang)=>locale==='ar'?arabicMonths[c]:calendars[c].months;
export const calendarName=(c,locale=lang)=>t(c==='g'?'Gregorian':'Hijri',{},locale);
// "AH" stays on the line of its year.
export const yearName=(year,c,locale=lang)=>yearNumber(year,locale)+(c==='h'?(locale==='ar'?'\u00a0هـ':'\u00a0AH'):'');
export function date(n,c='g',short=false,locale=lang){
 const [y,m,d]=calendars[c].parts(n);
 return `${number(d,locale)} ${months(c,locale)[m-1]}${short?'':' '+yearName(y,c,locale)}`;
}
// The months of a calendar that a run of days goes through: "Rajab – Sha'ban 1448 AH".
export function monthsFrom(first,last,c,locale=lang,years=true){
 const [from,to]=[first,last].map(day=>calendars[c].parts(day)),name=([y,m],withYear)=>months(c,locale)[m-1]+(withYear?' '+yearName(y,c,locale):'');
 return from[0]===to[0]&&from[1]===to[1]?name(from,years):name(from,years&&from[0]!==to[0])+' – '+name(to,years);
}
const weekdayFormats={};
export function weekday(n,locale=lang,width='long'){
 return (weekdayFormats[locale+width]??=new Intl.DateTimeFormat(locale,{weekday:width,timeZone:'UTC'})).format(new Date(n*86400000));
}
export const parseDigits=s=>{const normalized=String(s).trim().replace(/[٠-٩]/g,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/g,x=>String(x.charCodeAt(0)-1776));return /^\d+$/.test(normalized)?Number(normalized):NaN};
// Show a problem in plain words. Anything without a translation is technical
// detail, so the caller's own general message is used instead.
export function errorText(error,fallback='Something went wrong. Please try again.',values={}){return t(Object.hasOwn(messages,error?.message)?error.message:fallback,values)}
export const linkErrorText=error=>errorText(error,'This link is damaged or incomplete. Ask for the whole link again, or for a saved copy.');
