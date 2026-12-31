import {test as base,expect} from '@playwright/test';
import jsQR from 'jsqr';
import '../dist/vendor/pako.min.js';
import {encode,decode,calendars} from '../dist/core.js';

// What the browser tests share: invented families, and the ways through the app.
export {expect,encode,decode,calendars};

// No test may leave an error in the page, whatever else it looks at.
export const test=base.extend({page:async({page},use)=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 // A test presses faster than anybody can look. The app ignores the second press of a double
 // click when something else has come up there, so tell it that a single press was meant.
 await page.context().addInitScript(()=>document.addEventListener('mousedown',event=>{if(event.detail<2)document.dispatchEvent(new Event('input'))},true));
 await use(page);expect(errors).toEqual([]);
}});

/* People. The calendar is the one in which somebody entered the birth date. */
export const person=(n,name,day,calendar='g')=>({id:Buffer.from('s'+String(n).padStart(5,'0')).toString('base64url'),name,day,calendar});
export const born=(year,month,day,calendar='g')=>calendars[calendar].toDay(year,month,day);
// With more people than twelve there is a field to search for a name.
export const crowd=n=>Array.from({length:n},(_,i)=>person(300+i,'Relative '+String(i+1).padStart(2,'0'),born(1950+i%70,1+i%12,1+i%28)));

/* The storage of the browser, before the app opens. */
const path=()=>location.pathname.replace(/icon\.svg$|index\.html$/,'');
// Written from a picture at the same address. Leaving the app in its first moment
// can make Firefox and Safari hang.
export async function store(page,family,{language,digits,preferences,groups}={}){
 await page.goto('./icon.svg');
 await page.evaluate(([family,language,digits,device])=>{
  const path=location.pathname.replace('icon.svg','');
  if(family!==null)localStorage.setItem('kin.family.v1:'+path,family);
  if(language)localStorage.setItem('kin.language',language);
  if(digits)localStorage.setItem('kin.digits',digits);
  if(device)localStorage.setItem('kin.device.v1:'+path,JSON.stringify(device));
 },[family,language,digits,preferences||groups?{version:1,groups:groups??[],preferences:{renamed:true,...preferences}}:null]);
 await page.goto('./');
}
// A family that was saved earlier, as somebody finds it when they open the app.
export async function keep(page,people,options){await store(page,encode(people),options);await expect(page.locator('.person-row')).toHaveCount(people.length)}
export const saved=(page,suffix='')=>page.evaluate(`localStorage.getItem('kin.family.v1:'+(${path})()+${JSON.stringify(suffix)})`);
export const savedPeople=async page=>decode(await saved(page));
export const device=page=>page.evaluate(`JSON.parse(localStorage.getItem('kin.device.v1:'+(${path})())||'null')`);

// The tests that name a date happen on 15 October 2026.
export const onTheDay=page=>page.clock.setFixedTime(new Date('2026-10-15T12:00:00+03:00'));

/* Ways through the app. */
export const rowOf=(page,{id})=>page.locator('.person-row[data-person="'+id+'"]');
export const names=page=>page.locator('.person-row .row-name bdi');
export const tab=(page,name)=>page.locator({family:'#people-tab',birthdays:'#birthdays-tab',more:'#tools-tab'}[name]).click();
// A tap on a name opens everything about that person, and there is the way to correct it.
export const edit=async(page,person)=>{await rowOf(page,person).click();await page.locator('#person-edit').click()};
// Both birthdays of everybody, or those of one calendar. The choice is on the Birthdays page.
export async function showBirthdays(page,which){
 await tab(page,'birthdays');const choice=page.locator('[data-birthdays="'+which+'"]');await choice.click();await expect(choice).toHaveAttribute('aria-pressed','true');
}
// The same day of birth, entered in the other calendar.
export async function enterIn(page,person,calendar){
 await tab(page,'family');await edit(page,person);await page.locator('#person-form [data-calendar="'+calendar+'"]').click();await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();
}
export async function fillPerson(page,name,{day='18',month='4',year='1991',calendar}={}){
 await page.locator('#person-name').fill(name);if(calendar)await page.locator('#person-form [data-calendar="'+calendar+'"]').click();
 await page.locator('#birth-day').fill(day);await page.locator('#birth-month').selectOption(month);await page.locator('#birth-year').fill(year);
}
// The first person is added with the button in the middle of the welcome page.
export async function addPerson(page,name,date){
 await page.locator('#add-button:visible,#first-person:visible').first().click();await fillPerson(page,name,date);
 await page.locator('#save-person').click();await expect(page.locator('#modal')).toBeHidden();await expect(names(page).filter({hasText:name})).toBeVisible();
}
// "Everyone" is folded up. Open it before somebody is ticked or left out.
export async function choose(page,{all,only}={}){
 const picker=page.locator('#modal details:has(.selection-all)');if(!await picker.evaluate(el=>el.open))await picker.locator('summary').click();
 if(all!==undefined)await picker.locator('.selection-all').setChecked(all);
 if(only){await picker.locator('.selection-all').check();await picker.locator('.selection-all').uncheck();for(const name of only)await picker.locator('.check-list label',{hasText:name}).locator('input').check()}
 return picker;
}
// A window glides into place when it opens.
export const still=page=>page.locator('#modal').evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished)));
export const setLanguage=async(page,language)=>{await page.evaluate(language=>localStorage.setItem('kin.language',language),language);await page.reload();await expect(page.locator('html')).toHaveAttribute('lang',language)};
export const largeText=(page,size='200%')=>page.evaluate(size=>{document.documentElement.style.fontSize=size},size);

/* What leaves the app. */
// What "Copy" puts on the clipboard. Call this before the page is opened.
export const watchClipboard=page=>page.addInitScript(()=>{window.copied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied.push(text)}}})});
export const copiedText=page=>page.evaluate(()=>window.copied.at(-1)??null);
export const copiedPeople=async page=>decode(new URL(await copiedText(page)).hash);

/* What a camera sees. */
// Another program reads the QR code, not the one that made it: on a canvas, or on a part of a
// JPEG file. The answer is the text in it, or null.
const grey=canvas=>{const {width,height}=canvas,{data}=canvas.getContext('2d').getImageData(0,0,width,height);let text='';for(let i=0;i<data.length;i+=4)text+=String.fromCharCode(Math.round(.3*data[i]+.59*data[i+1]+.11*data[i+2]));return [width,height,btoa(text)]};
const read=([width,height,text])=>{const dots=new Uint8ClampedArray(width*height*4).fill(255);Buffer.from(text,'base64').forEach((light,i)=>dots.fill(light,i*4,i*4+3));return jsQR(dots,width,height)?.data??null};
export const scan=async canvas=>read(await canvas.evaluate(grey));
export const scanPart=async(page,jpeg,[x,y,width])=>read(await page.evaluate(`(async()=>{
 const image=await createImageBitmap(new Blob([Uint8Array.from(atob('${Buffer.from(jpeg).toString('base64')}'),c=>c.charCodeAt())],{type:'image/jpeg'})),canvas=Object.assign(document.createElement('canvas'),{width:${width},height:${width}});
 canvas.getContext('2d').drawImage(image,${-x},${-y});return (${grey})(canvas);
})()`));
