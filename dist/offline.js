// Offline setup and app updates. A new release waits until the person presses
// "Update app", so a form that is being filled in is never replaced.
export function createOffline({changed}){
 let state='preparing',updateReady=false,waiting=null,reloading=false,started=false;
 const set=next=>{state=next;changed()};
 function watch(worker,registration){
  worker?.addEventListener('statechange',()=>{
   if(worker.state==='installed')findUpdate(registration);
   // The browser gives up on an install as soon as one file cannot be fetched.
   if(worker.state==='redundant'&&!registration.active)set('failed');
  });
 }
 function findUpdate(registration){if(registration.waiting&&registration.active){waiting=registration.waiting;updateReady=true;changed()}}
 // Browsers may remove saved files to make space, so let the worker check.
 function complete(worker){
  return new Promise((resolve,reject)=>{
   const {port1,port2}=new MessageChannel();
   port1.onmessage=event=>event.data?resolve():reject(Error('Offline files are missing'));
   setTimeout(()=>reject(Error('Offline setup is taking too long')),60000);
   worker.postMessage({type:'COMPLETE'},[port2]);
  });
 }
 async function start(){
  if(import.meta.env?.DEV||!('serviceWorker'in navigator)){set('unsupported');return}
  try{
   if(!started){
    started=true;const controlled=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
     if(reloading){location.reload();return}
     state='ready';if(controlled)updateReady=true;changed();
    });
    window.addEventListener('online',()=>{if(state==='failed')start()});
   }
   set('preparing');
   const registration=await navigator.serviceWorker.register('./sw.js');
   registration.addEventListener('updatefound',()=>watch(registration.installing,registration));
   watch(registration.installing,registration);findUpdate(registration);
   if(!registration.installing&&!registration.waiting&&!registration.active)throw Error('Offline setup failed');
   await complete((await navigator.serviceWorker.ready).active);set('ready');
  }catch{set('failed')}
 }
 return {
  start,get state(){return state},get updateReady(){return updateReady},
  update(){
   reloading=true;
   // Another tab may have switched to the new release already. The waiting
   // worker is then active, and this tab only needs to load it.
   if(waiting?.state==='installed')waiting.postMessage({type:'SKIP_WAITING'});else location.reload();
  }
 };
}
