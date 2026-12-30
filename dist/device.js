// Device metadata never enters the portable family payload.
const unsafeKey=key=>['__proto__','constructor','prototype'].includes(key);
// Families already kept elsewhere, whose reminder was dismissed, or that the
// installed app opened with.
const HASHES=['keptHash','dismissedHash','launchHash'];
// How many links used on this device are remembered, the newest ones.
const LINKS=300;
const noHashes=()=>Object.fromEntries(HASHES.map(key=>[key,'']));
const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
function preferences(raw){
 const clean={};if(!record(raw))return clean;
 // Values are consumed through per-feature allowlists. Reject nested/prototype
 // keys here as well, including when receiving changes from another tab.
 for(const [key,value] of Object.entries(raw).slice(0,50)){
  if(unsafeKey(key)||key.length>80)continue;
  if(typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&value.length<=120)clean[key]=value;
  else if(key==='export'&&record(value)){
   clean[key]={};for(const [k,v] of Object.entries(value).slice(0,30))if(!unsafeKey(k)&&k.length<=80&&(typeof v==='boolean'||typeof v==='string'&&v.length<=120))clean[key][k]=v;
  }
  // Who is in a reminder file, with which birthdays, and who was not wanted in one: a few
  // letters for each person.
  else if(['reminded','reminderKinds','declined'].includes(key)&&record(value))clean[key]=Object.fromEntries(Object.entries(value).filter(([id,mark])=>/^[\w-]{8}$/.test(id)&&!unsafeKey(id)&&typeof mark==='string'&&/^([\da-z]{1,7}[a-z]*)?$/.test(mark)).slice(0,300));
 }return clean;
}
function snapshot(raw){
 const clean={version:1,groups:[],preferences:{},links:[],...noHashes()};
 if(!record(raw)||raw.version!==1)return clean;
 const ids=new Set();
 if(Array.isArray(raw.groups))for(const g of raw.groups){
  if(clean.groups.length>=100)break;
  if(!record(g)||typeof g.id!=='string'||!g.id||g.id.length>80||unsafeKey(g.id)||ids.has(g.id)||typeof g.name!=='string'||!g.name.trim()||!Array.isArray(g.members))continue;
  ids.add(g.id);clean.groups.push({id:g.id,name:g.name.trim().slice(0,80),members:[...new Set(g.members.filter(id=>typeof id==='string'&&/^[\w-]{8}$/.test(id)))].slice(0,150)});
 }
 clean.preferences=preferences(raw.preferences);
 for(const key of HASHES)if(typeof raw[key]==='string'&&raw[key].length<=30000)clean[key]=raw[key];
 if(Array.isArray(raw.links))clean.links=[...new Set(raw.links.filter(mark=>typeof mark==='string'&&/^[\da-z]{1,7}-?$/.test(mark)))].slice(-LINKS);
 return clean;
}
// null when nothing readable is stored.
function read(storage,key){
 const text=storage?.getItem(key);
 if(!text||text.length>262144)return null;
 try{const raw=JSON.parse(text);return record(raw)&&raw.version===1?snapshot(raw):null}catch{return null}
}
export function createDeviceStore(path,storage){
 const key='kin.device.v1:'+path;
 let available=true,value=snapshot(null);
 try{
  value=read(storage,key)??snapshot(null);
 }catch{available=false}
 let baseline=JSON.parse(JSON.stringify(value));
 return {get value(){return value},get available(){return available},save(){
  try{
   if(!storage)throw Error('Unavailable');
   // Without a record it was erased. That does not mean every group was deleted.
   const latest=read(storage,key);
   if(latest){
    const before=new Map(baseline.groups.map(g=>[g.id,g])),local=new Map(value.groups.map(g=>[g.id,g]));
    const merged=new Map(latest.groups.map(g=>[g.id,g]));
    for(const [id] of before)if(!local.has(id))merged.delete(id);
    for(const [id,g] of local)if(JSON.stringify(before.get(id))!==JSON.stringify(g))merged.set(id,g);
    value.groups=[...merged.values()];
    for(const [k,v] of Object.entries(latest.preferences)){
     if(JSON.stringify(value.preferences[k])===JSON.stringify(baseline.preferences[k]))value.preferences[k]=v;
    }
    for(const k of HASHES)if(value[k]===baseline[k]&&typeof latest[k]==='string')value[k]=latest[k];
    const forgotten=baseline.links.filter(mark=>!value.links.includes(mark)),added=value.links.filter(mark=>!baseline.links.includes(mark));
    value.links=[...new Set([...latest.links.filter(mark=>!forgotten.includes(mark)),...added])];
   }
   const clean=snapshot(value);value.groups=clean.groups;value.links=clean.links;Object.keys(value.preferences).forEach(k=>delete value.preferences[k]);Object.assign(value.preferences,clean.preferences);for(const k of HASHES)value[k]=clean[k];
   storage.setItem(key,JSON.stringify(value));baseline=JSON.parse(JSON.stringify(value));available=true;
  }catch{available=false}
  return available;
 },
 // What somebody has just chosen counts, even if this tab showed it already and another tab
 // has chosen something else since.
 set(name,choice){value.preferences[name]=choice;delete baseline.preferences[name];return this.save()},
 // After an erasure every group and setting here is new to the storage.
 erased(){baseline=snapshot(null)},
 // Links that hold what this family once was, or that were added to it. Opening
 // one again needs no new decision.
 knows(mark){return value.links.includes(mark)},
 remember(mark){if(!value.links.includes(mark)){value.links.push(mark);this.save()}},
 // Somebody who closes the window may only want to answer later. After the second
 // time the link counts as known, so that a bookmark does not ask at every visit.
 closed(mark){if(!this.knows(mark))this.remember(this.knows(mark+'-')?mark:mark+'-')},
 forget(mark){
  value.links=value.links.filter(other=>other!==mark);
  // After an erasure there may be nothing in the storage, or what another tab
  // still knew. So save() has to be told that it was there.
  let kept=false;try{kept=!!read(storage,key)?.links.includes(mark)}catch{}
  if(kept){baseline.links.push(mark);this.save()}
 }};
}
