// Runs in the head, before anything is painted: language, direction, loading
// and "could not open" messages. Written for old browsers too, so that they can
// at least say why the app does not open.
(function(){
 const root=document.documentElement;
 const arabicDevice=(navigator.language||'').toLowerCase().startsWith('ar');
 function box(id,text,action){
  const section=document.createElement('section');section.id=id;section.className='startup-recovery';section.setAttribute('role','alert');
  const message=document.createElement('p');message.textContent=text;section.append(message);
  if(action){action.className='button primary';section.append(action)}
  return section;
 }
 // Do not read even presentation storage when another page embeds the app. A
 // sandboxed frame can block module scripts, so the notice belongs here.
 if(window.self!==window.top){
  root.dataset.embedded='true';
  root.lang=arabicDevice?'ar':'en';root.dir=arabicDevice?'rtl':'ltr';
  document.addEventListener('DOMContentLoaded',function(){
   const link=document.createElement('a');link.href=location.href;link.target='_blank';link.rel='noopener noreferrer';
   link.textContent=arabicDevice?'فتح التطبيق':'Open Kul Aam';
   const notice=box('embedded-notice',arabicDevice?'لحماية بيانات عائلتك، افتح التطبيق في نافذة مستقلة.':'To protect your family data, open Kul Aam in its own window.',link);
   document.body.replaceChildren(notice);
  },{once:true});return;
 }
 let ar=arabicDevice;
 try{const saved=localStorage.getItem('kin.language');if(saved==='ar'||saved==='en')ar=saved==='ar'}catch(error){/* Storage is blocked. */}
 root.lang=ar?'ar':'en';root.dir=ar?'rtl':'ltr';root.dataset.booting='true';
 document.title=ar?'كل عام — أعمار العائلة وأعياد ميلادها':'Kul Aam — Family ages and birthdays';

 // Name of the installed app. On Apple devices the icon must keep the address
 // it was made from, with the family link in it, because the installed app has
 // storage of its own. A manifest would replace that address, so remove it.
 const manifest=document.querySelector('link[rel=manifest]'),title=document.querySelector('meta[name=apple-mobile-web-app-title]');
 if(ar&&title)title.content='كل عام';
 if(manifest){if(navigator.vendor==='Apple Computer, Inc.')manifest.remove();else if(ar)manifest.href='./manifest-ar.webmanifest'}

 const booting=function(){return root.hasAttribute('data-booting')};
 const remove=function(id){const el=document.getElementById(id);if(el)el.remove()};
 let observer,timer;
 function showLoading(){
  if(!document.body||!booting())return;
  observer.disconnect();
  const status=document.createElement('div');status.id='startup-status';status.setAttribute('role','status');
  const spinner=document.createElement('span');spinner.className='loading-spinner';spinner.setAttribute('aria-hidden','true');
  const label=document.createElement('span');label.textContent=ar?'جارٍ التحميل…':'Loading…';
  status.append(spinner,label);document.body.prepend(status);
 }
 function whenBodyExists(show){observer=new MutationObserver(show);observer.observe(root,{childList:true});show()}
 function done(){clearTimeout(timer);observer.disconnect();remove('startup-status')}
 // If loading the page again does not help, the copy saved for offline use may be
 // broken, for example because the site was changed while it was fetched. Use the
 // next version if it is already here, or fetch every file again. The family is
 // not part of that copy.
 function tryAgain(){
  const reload=function(){if(booting())location.reload()},worker=navigator.serviceWorker,visit=performance.getEntriesByType('navigation')[0];
  if(!worker||!worker.controller){reload();return}
  this.disabled=true;this.textContent=ar?'جارٍ التحميل…':'Loading…';setTimeout(reload,40000);
  // Right after an update Safari may still use files of the last version from its
  // memory. Asking for each of them once more replaces those.
  const again=function(){
   Promise.all(performance.getEntriesByType('resource').map(function(file){return fetch(file.name,{cache:'reload'}).catch(function(){})})).then(reload,reload);
  };
  if(!visit||visit.type!=='reload'){again();return}
  worker.getRegistration().then(function(registration){
   if(registration&&registration.waiting){worker.addEventListener('controllerchange',again);registration.waiting.postMessage({type:'SKIP_WAITING'});return}
   const channel=new MessageChannel();channel.port1.onmessage=again;
   worker.controller.postMessage({type:'COMPLETE',again:true},[channel.port2]);
  }).catch(again);
 }
 function failed(){
  if(!booting()||!document.body||document.getElementById('startup-recovery'))return;
  done();
  // Browsers do not run an app from a file that is opened by double-click.
  if(location.protocol==='file:'){document.body.append(box('startup-recovery',ar?'لا يعمل التطبيق عند فتح ملفه مباشرة. افتحه من عنوانه على الإنترنت. ولتجربته على هذا الجهاز، راجع الملف README.md.':'The app does not work when its file is opened directly. Open its web address instead. To try it on this computer, see README.md.'));return}
  const retry=document.createElement('button');retry.type='button';retry.textContent=ar?'إعادة المحاولة':'Try again';retry.onclick=tryAgain;
  document.body.append(box('startup-recovery',ar?'تعذّر فتح التطبيق حتى الآن. تحقق من الاتصال ثم أعد المحاولة. لم تتغير عائلتك المحفوظة.':'The app could not open yet. Check your connection and try again. Your saved family has not changed.',retry));
 }
 // What the app cannot do without. Waiting or trying again would not help.
 if(typeof HTMLDialogElement!=='function'||!('showModal' in HTMLDialogElement.prototype)||!Object.hasOwn){
  root.dataset.unsupported='true';
  whenBodyExists(function(){
   if(!document.body)return;
   observer.disconnect();
   document.body.append(box('startup-recovery',ar?'هذا المتصفح قديم ولا يستطيع تشغيل التطبيق. حدّث المتصفح، أو افتح رابطك على جهاز آخر. رابطك ما زال يعمل.':'This browser is too old for this app. Update it, or open your link on another device. Your link still works.'));
  });return;
 }
 whenBodyExists(showLoading);
 window.startupFailed=failed;
 window.startupReady=function(){done();remove('startup-recovery');root.removeAttribute('data-booting');delete window.startupReady;delete window.startupFailed};
 timer=setTimeout(failed,10000);
 // A script or style that cannot be fetched is reported at once.
 window.addEventListener('error',function(){if(booting())setTimeout(failed,0)},true);
})();
