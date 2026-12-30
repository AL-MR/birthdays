import assert from 'node:assert/strict';
import './dist/vendor/pako.min.js';
import {createBackup,readBackup,MAX_BACKUP_BYTES} from './dist/backup.js';
import {calendars,mergePlan,merge,id,encode,decode} from './dist/core.js';
const people=[{id:id(),name:'آمنة Al-Sayed',day:calendars.g.toDay(1990,4,12),calendar:'h'},{id:id(),name:'Élodie 🌸',day:calendars.g.toDay(2018,9,22),calendar:'g'}];
const text=createBackup(people);assert.deepEqual(readBackup(text),people);assert.ok(!text.includes('https://'),'Backups must not depend on a hosting origin');
assert.deepEqual(readBackup(createBackup([people[1]])),[people[1]]);assert.deepEqual(readBackup(createBackup([])),[]);
const plan=mergePlan([people[0]],readBackup(text));assert.equal(plan.duplicates.length,1);assert.deepEqual(merge([people[0]],plan),people);
const wrongFile=/not made by this app/;
assert.throws(()=>readBackup('not JSON'),/not a copy of a family/);assert.throws(()=>readBackup(JSON.stringify({format:'kin-family',version:2,data:'#k1rAAAA'})),wrongFile);assert.throws(()=>readBackup(JSON.stringify({format:'kin-family',version:1,data:'broken'})),/not a family link from this app/);assert.throws(()=>readBackup('x'.repeat(MAX_BACKUP_BYTES+1)),/too large/);
assert.throws(()=>readBackup(JSON.stringify({format:'kin-family',version:1,data:JSON.parse(text).data.slice(0,-4)})));
for(const text of ['null','[]','{}',JSON.stringify({format:'kin-family',version:1,data:123})])assert.throws(()=>readBackup(text),wrongFile);
// Links and a backup made by version 1.14.1, the last one called Kin. People
// have files and bookmarks like these: change the code, never these samples.
const oldPeople=[{id:'cDAwMDAx',name:'آمنة Al-Sayed',day:calendars.g.toDay(1990,4,12),calendar:'h'},{id:'cDAwMDAy',name:'Élodie 🌸',day:calendars.g.toDay(2018,9,22),calendar:'g'}];
const oldBackup='{\n  "format": "kin-family",\n  "version": 1,\n  "data": "#k1rAnAwMDAwMc2BAgER2KLZhdmG2KkgQWwtU2F5ZWRwMDAwMDLj0gIADMOJbG9kaWUg8J-MuM8GtO4"\n}\n';
assert.deepEqual(readBackup(oldBackup),oldPeople);assert.equal(createBackup(oldPeople),oldBackup,'Older releases must be able to read new backups');
const oldLink='#k1rAnAwMDAwMc2BAgER2KLZhdmG2KkgQWwtU2F5ZWRwMDAwMDLj0gIADMOJbG9kaWUg8J-MuM8GtO4';
assert.deepEqual(decode(oldLink),oldPeople);assert.equal(encode(oldPeople),oldLink,'The same family keeps the same link');
const oldCompressed='#k1zeNrjKTQAgY99jAySN3beWH5j2c2WGysVbiwHUotvrL3ZemO9ggFYjeGmuYyMONUYgtUYfVyNxxwjsBrjTbvwmGMMVmPy6QQec0zAakw3X8djjilYjdmXp3jMMQOrMd_6BY855mA1Ft-amHCbYwFWY7ltIhNucyxBagwNfsxnYpDCGYbggDY03LGOiRG3IsPM9YobAE-97jo';
const oldFamily=decode(oldCompressed);assert.equal(oldFamily.length,12);assert.deepEqual(oldFamily[11],{id:'cTAwMDEx',name:'عائلة الأحمد 11',day:calendars.g.toDay(2005,12,28),calendar:'h'});assert.equal(encode(oldFamily),oldCompressed);
console.log('PASS: Unicode backup round trips, selected people, independent hosting, merge review data, corrupt/oversized/wrong-version rejection, and links and backups from version 1.14.1.');
