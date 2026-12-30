import {today} from './core.js';
export const state={
 people:[],view:'people',now:today(),search:'',
 demo:false,viewOnly:false,storageAvailable:true,pendingDraft:null,saving:false,
 // The own people are in no storage: this browser could not save them, or the
 // saved copy was erased. Then this tab holds the only copy.
 onlyHere:false,
 // A saved family that could not be opened is waiting for a decision.
 recovery:false
};
