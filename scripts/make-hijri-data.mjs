// Makes dist/hijri-data.js: the length of every Umm al-Qura month, AH 1300-1600.
// The app carries this table so that every device shows the same date. Changing
// it can move people's birthdays, so check first and read the differences:
//   node scripts/make-hijri-data.mjs --check   compare with this Node release
//   node scripts/make-hijri-data.mjs           write the file again
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {hijriData} from '../dist/hijri-data.js';

const DAY=86400000,FIRST=1300,LAST=1600;
const calendar=new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
const starts=[];
for(let day=Date.UTC(1882,0,1)/DAY;day<Date.UTC(2175,0,1)/DAY;day++){
 const part=Object.fromEntries(calendar.formatToParts(new Date(day*DAY)).map(({type,value})=>[type,Number.parseInt(value)]));
 if(part.day===1&&part.year>=FIRST&&part.year<=LAST+1)starts.push(day);
}
const count=(LAST-FIRST+1)*12,bits=new Uint8Array(Math.ceil(count/8));
assert.ok(starts.length>count,'This Node release cannot calculate the whole range');
for(let i=0;i<count;i++){
 const length=starts[i+1]-starts[i];assert.ok(length===29||length===30,`Month ${i} has ${length} days`);
 if(length===30)bits[i>>3]|=1<<(i%8);
}
const data={start:starts[0],year:FIRST,count,bits:Buffer.from(bits).toString('base64')};
if(process.argv.includes('--check')){
 assert.deepEqual(data,hijriData,`Node ICU ${process.versions.icu} disagrees with dist/hijri-data.js`);
 console.log(`PASS: ${count} Hijri months match Node ICU ${process.versions.icu}.`);
}else{
 const text=`// Umm al-Qura, AH ${FIRST}–${LAST}. Frozen from Node ICU ${process.versions.icu}.\nexport const hijriData={start:${data.start},year:${FIRST},count:${count},bits:'${data.bits}'};\n`;
 await writeFile(new URL('../dist/hijri-data.js',import.meta.url),text);console.log('Written. Run "npm run release:stamp" and "npm test" next.');
}
