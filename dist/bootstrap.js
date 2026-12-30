// Nothing of the app is loaded inside another site's page: no imports, no
// storage and no offline worker, not only a hidden interface. Pages cannot send
// the frame-ancestors header themselves, so a host that can should add it too.
// startup.js has already explained it when the browser is too old.
if(window.self===window.top&&!document.documentElement.dataset.unsupported)import('./app.js').catch(error=>{console.error(error);window.startupFailed?.()});
