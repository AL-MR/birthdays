// What kind of device this is. Used only to choose instructions and wording.
const nav=globalThis.navigator??{};
const apple=nav.vendor==='Apple Computer, Inc.';
const touch=/iPhone|iPad|iPod/.test(nav.userAgent)||nav.maxTouchPoints>1;
export const platform=apple?(touch?'iphone':'mac'):/Android/.test(nav.userAgent)?'android':'desktop';
// Safari and the Home Screen keep separate copies of saved data on iPhone, iPad
// and Mac, and Safari clears a site that was not visited for a week.
export const separateAppStorage=apple;
export const installed=()=>nav.standalone===true||globalThis.matchMedia?.('(display-mode: standalone)').matches===true;
