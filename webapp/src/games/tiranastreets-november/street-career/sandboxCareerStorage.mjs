const CAREER_SAVE='tirana-streets:street-career:v1';
const PREFIX='tirana-streets:sandbox-career:v1:';
const ACCOUNT=/^[a-zA-Z0-9_-]{1,100}$/;
export function validSandboxShopAccount(value){return typeof value==='string'&&ACCOUNT.test(value);}

/**
 * Existing offline save is a read-only seed. Every write (including logout's
 * dispose/resume) goes to the scope captured at runtime creation. Its owner is
 * selected only by a verified quote; guessed local markers never choose a key.
 */
export function scopeSandboxCareerStorage(storage,verifiedAccountId=null){
 if(!storage)return undefined;
 if(verifiedAccountId!==null&&!validSandboxShopAccount(verifiedAccountId))throw new Error('Invalid signed shop profile.');
 const scope=verifiedAccountId===null?'guest':'account:'+verifiedAccountId;
 const key=PREFIX+scope;
 return {
  getItem(name){ return name===CAREER_SAVE ? (storage.getItem(key)??storage.getItem(CAREER_SAVE)) : storage.getItem(name); },
  setItem(name,value){ storage.setItem(name===CAREER_SAVE?key:name,value); },
  removeItem(name){ storage.removeItem(name===CAREER_SAVE?key:name); }
 };
}
