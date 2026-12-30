import {encode,decode} from './core.js';
import {createDeviceStore} from './device.js';
// "/kin/" and "/kin/index.html" are the same app and share one saved family.
export const home=()=>location.pathname.replace(/index\.html$/,'');
const path=rows=>home()+(rows.length?encode(rows):'');
// With nobody in it, it only opens the app.
export const familyURL=rows=>location.origin+path(rows);
// The address always carries the family on screen, so a bookmark is a backup.
// "question" is the number of an open question about people whom only this tab has.
// It is still there when the page is loaded again, but a copied link does not carry it.
export function showAddress(rows=[],question=0){history.replaceState(question?{question}:null,'',path(rows))}
// Before version 2, "/kin/index.html" kept its own family. Bring it to the
// normal address, with its groups and settings. If both addresses have one,
// return the older one so the app can offer it, and call done() only when its
// people have arrived. One that cannot be read stays where it is.
export function adoptIndexFamily(storage){
 try{
  const box=storage(),to=home(),from=to+'index.html',FAMILY='kin.family.v1:',DEVICE='kin.device.v1:';
  const family=box.getItem(FAMILY+from),settings=box.getItem(DEVICE+from);
  const done=()=>{for(const key of [FAMILY,DEVICE])box.removeItem(key+from)};
  const both=family!==null&&box.getItem(FAMILY+to)!==null,rows=both?decode(family):[];
  if(rows.length)return {rows,groups:createDeviceStore(from,box).value.groups,done};
  if(family!==null&&!both)box.setItem(FAMILY+to,family);
  if(settings!==null&&(family!==null&&!both||box.getItem(DEVICE+to)===null))box.setItem(DEVICE+to,settings);
  done();return null;
 }catch{return null}
}
