// Writes a fingerprint of the app's files, and a short one of each, into the
// offline worker (dist/sw.js).
// Run "npm run release:stamp" after any change in dist/. Browsers offer an
// update only when the worker itself changes, so without this step people who
// already have the app would keep the old files.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const dist=new URL('../dist/',import.meta.url),worker=new URL('sw.js',dist);
const stamp=/const CONTENT='([a-f0-9]*)';/,each=/const PRINTS=(\{[^}]*\});/;

// The files the worker keeps for offline use; './' is index.html.
export const offlineFiles=code=>[...new Set([...code.match(/const FILES=\[([^\]]+)\]/)[1].matchAll(/'\.\/([^']*)'/g)].map(([,path])=>path||'index.html'))].sort();
export const stamped=code=>({content:code.match(stamp)?.[1],prints:JSON.parse((code.match(each)?.[1]??'{}').replaceAll("'",'"'))});
export async function fingerprint(code){
 const hash=createHash('sha256'),prints={};
 for(const path of offlineFiles(code)){
  let data=await readFile(new URL(path,dist));
  // Windows may check out text with other line endings; those do not count.
  if(!/\.(png|woff2)$/.test(path))data=Buffer.from(data.toString('utf8').replaceAll('\r\n','\n'));
  hash.update(path+'\0').update(data).update('\0');
  prints[path]=createHash('sha256').update(data).digest('hex').slice(0,12);
 }
 return {content:hash.digest('hex'),prints};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const code=await readFile(worker,'utf8'),{content,prints}=await fingerprint(code);
 const next=code.replace(stamp,`const CONTENT='${content}';`).replace(each,`const PRINTS=${JSON.stringify(prints).replaceAll('"',"'")};`);
 if(next===code)console.log('The release fingerprint is already up to date.');
 else{await writeFile(worker,next);console.log(`Release fingerprint updated: ${content.slice(0,12)}`)}
}
