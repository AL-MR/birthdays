import {decode,encode,validate} from './core.js';
// The whole family is one encoded string per installation. A saved value this
// version cannot open is never treated as "no family": it stays in place until
// something new is saved, and is then copied beside it, not overwritten.
export function createFamilyStore(key,storage){
 let revision=null,persisted=true,unreadable=null;
 const read=()=>storage()?.getItem(key)??null;
 function keepUnreadable(target){
  for(let n=1;;n++){
   const slot=key+':unreadable'+(n===1?'':'-'+n),kept=target.getItem(slot);
   if(kept===unreadable)return;
   if(kept===null){target.setItem(slot,unreadable);return}
  }
 }
 return {
  get revision(){return revision},get persisted(){return persisted},
  // The raw text of a saved family that could not be opened, otherwise null.
  get unreadable(){return unreadable},
  load(){
   unreadable=null;const raw=read();revision=raw;
   if(!raw)return [];
   try{return decode(raw)}catch(error){unreadable=raw;throw error}
  },
  latest(){try{return read()}catch{return revision}},
  // The people of that revision: what this tab knew to be saved.
  known(){try{return revision?decode(revision):[]}catch{return []}},
  // What another tab has saved, without taking it over. "revision" always
  // belongs to the family on screen, or a later save could undo the other tab.
  peek(){const raw=read();return {raw,rows:raw?decode(raw):[]}},
  // {conflict:true} means another tab saved first; peek() and try again.
  // Storage that was cleared meanwhile is not a conflict: this tab still holds
  // the family, so its copy is written back.
  write(rows,seen=revision){
   const latest=this.latest();
   if(latest!==seen&&latest!==null)return {conflict:true};
   validate(rows);const hash=encode(rows);
   try{
    const target=storage();if(!target)throw Error('Unavailable');
    if(unreadable!==null)keepUnreadable(target);
    // A full storage does not matter when exactly this is saved already.
    if(latest!==hash)target.setItem(key,hash);
    revision=hash;unreadable=null;persisted=true;
   }catch{persisted=false}
   return {hash,persisted};
  },
  async serialize(action){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
   try{
    if(!globalThis.navigator?.locks)return action();
    try{return await navigator.locks.request(key,{signal:controller.signal},async()=>{
     // Publish Firefox's storage snapshot before releasing the cross-tab lock.
     const result=action();await new Promise(resolve=>setTimeout(resolve,0));return result;
    })}catch(error){if(['SecurityError','NotSupportedError'].includes(error.name))return action();throw error}
   }finally{clearTimeout(timer)}
  }
 };
}
