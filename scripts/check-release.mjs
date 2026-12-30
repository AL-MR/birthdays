import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFile, readdir} from 'node:fs/promises';
import {resolve, relative, sep} from 'node:path';
import {promisify} from 'node:util';
import {fingerprint, offlineFiles, stamped} from './stamp-release.mjs';

const root=resolve('dist'),run=promisify(execFile);
const read=path=>readFile(resolve(root,path),'utf8');
const version=JSON.parse(await readFile('package.json','utf8')).version;

// One version number everywhere.
const lock=JSON.parse(await readFile('package-lock.json','utf8'));
assert.equal(lock.version,version,'Keep the lockfile release version in sync');
assert.equal(lock.packages[''].version,version,'Keep the root package version in sync');
const worker=await read('sw.js');
assert.equal(worker.match(/const VERSION='([^']+)'/)?.[1],version,'Set the same version in dist/sw.js');
assert.equal((await read('help.js')).match(/export const VERSION='([^']+)'/)?.[1],version,'Set the same version in dist/help.js');
const described=[...(await readFile('CHANGELOG.md','utf8')).matchAll(/^## (\S+)/gm)].map(([,name])=>name);
assert.ok(described.includes(version),'Describe this version in CHANGELOG.md');
const readme=new TextDecoder('utf-8',{fatal:true}).decode(await readFile('README.md'));
assert.match(readme,/^# Kul Aam\b/,'The README must stay readable UTF-8 text');

// Every file of the app is available offline, and changes reach people.
const cached=new Set(offlineFiles(worker));
const files=(await readdir(root,{recursive:true,withFileTypes:true})).filter(entry=>entry.isFile()).map(entry=>relative(root,resolve(entry.parentPath,entry.name)).split(sep).join('/'));
for(const file of files)if(file!=='sw.js')assert.ok(cached.has(file),`Add ${file} to FILES in dist/sw.js`);
for(const file of cached)assert.ok(files.includes(file),`${file} is listed in dist/sw.js but does not exist`);
assert.deepEqual(stamped(worker),await fingerprint(worker),'The app files changed. Run "npm run release:stamp"');

// The code can be parsed, and everything it imports exists.
await Promise.all(files.filter(file=>file.endsWith('.js')).map(async file=>{
 const full=resolve(root,file);
 await run(process.execPath,['--check',full],{windowsHide:true}).catch(error=>assert.fail(`Invalid JavaScript: ${file}\n${error.stderr||error}`));
 const code=await read(file);
 for(const [,static_,dynamic] of code.matchAll(/(?:(?:import|export)\s+(?:[^'"\n]*?\sfrom\s*)?['"](\.\.?\/[^'"]+)['"])|import\(['"](\.\.?\/[^'"]+)['"]\)/g)){
  const target=relative(root,resolve(full,'..',static_||dynamic)).split(sep).join('/');
  assert.ok(files.includes(target),`${file} imports ${target}, which does not exist`);
 }
}));

// Both install files describe the same app, and their icons exist.
const [manifest,arabic]=await Promise.all(['manifest.webmanifest','manifest-ar.webmanifest'].map(async file=>JSON.parse(await read(file))));
for(const key of ['id','start_url','scope'])assert.equal(manifest[key],'./',`Do not change "${key}": installed copies depend on it`);
const sameApp=({name,short_name,description,lang,dir,...rest})=>rest;
assert.deepEqual(sameApp(arabic),sameApp(manifest),'Both install files must describe the same app');
for(const icon of manifest.icons)assert.ok(cached.has(icon.src.slice(2)),`Missing icon ${icon.src}`);

const html=await read('index.html');
assert.match(html,/<meta http-equiv="Content-Security-Policy"/,'The page needs its content security policy');
assert.doesNotMatch(html,/<(?:meta|link)[^>]*(?:og:url|canonical)/,'Browsers and chats could share that address without the family');
for(const [,file] of html.matchAll(/(?:src|href)="\.\/([^"]+)"/g))assert.ok(files.includes(file),`index.html refers to ${file}, which does not exist`);

// Bundled libraries must equal the audited packages. Only line endings and
// trailing whitespace may differ; nobody edits third-party code by hand.
for(const name of ['pako','pdf-lib']){
 const text=value=>value.replaceAll('\r\n','\n').trim();
 assert.equal(text(await read(`vendor/${name}.min.js`)),text(await readFile(`node_modules/${name}/dist/${name}.min.js`,'utf8')),`dist/vendor/${name}.min.js differs from the audited package`);
}
console.log(`PASS: Kul Aam ${version}: version numbers, offline files and fingerprint, imports, install files and bundled libraries.`);
