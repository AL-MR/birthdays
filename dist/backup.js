import {encode,decode} from './core.js';
export const MAX_BACKUP_BYTES=65536;
export function createBackup(records){return JSON.stringify({format:'kin-family',version:1,data:encode(records)},null,2)+'\n'}
export function readBackup(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BACKUP_BYTES)throw Error('This file is too large to be a copy of a family. Choose another file.');
 let file;try{file=JSON.parse(text)}catch{throw Error('This file is not a copy of a family.')}
 if(!file||Array.isArray(file)||file.format!=='kin-family'||file.version!==1||typeof file.data!=='string')throw Error('This file was not made by this app, or it comes from a newer version.');
 return decode(file.data);
}
