// Device-local cosmetic rules. This is not an account or rewards ledger.
export const ROYALE_WEEKLY_KEY='tonplaygram.tirana27.royale-weekly.v1';
export const ROYALE_WEEKLY_EVENT='tonplaygram:royale-weekly';
export const WEEKLY_TURI_PALETTE='royale-ember';
export const WEEKLY_ROUNDS=2;
export const WEEKLY_PLACEMENT=5;
export const WEEKLY_SKILL_SECONDS=25;
const DAY=86400000, MAX_RECEIPTS=128;
const empty=()=>({v:1,week:0,rounds:0,placed:false,unlocked:false,receipts:[]});
const issued=new WeakSet(), settled=new WeakSet();
let fallback=empty(), idCounter=0;
const fallbackByStorage=new WeakMap();

function storageDefault(){
 try{return globalThis.localStorage;}catch{return undefined;}
}
function weekAt(t){
 if(!Number.isFinite(t))return undefined;
 const date=new Date(t);
 if(!Number.isFinite(date.getTime()))return undefined;
 const utcDay=Math.floor(t/DAY);
 return utcDay-((date.getUTCDay()+6)%7);
}
function sanitize(raw){
 if(raw?.v!==1||!Number.isSafeInteger(raw.week))return empty();
 return {v:1,week:raw.week,rounds:Number.isInteger(raw.rounds)?Math.max(0,Math.min(WEEKLY_ROUNDS,raw.rounds)):0,
  placed:raw.placed===true,unlocked:raw.unlocked===true,receipts:Array.isArray(raw.receipts)?[...new Set(raw.receipts
   .filter(id=>typeof id==='string'&&id.length<=96).slice(0,MAX_RECEIPTS))]:[]};
}
function persisted(storage){
 let cached=storage?fallbackByStorage.get(storage):fallback;
 if(!storage)return cached??empty();
 try{
  const json=storage.getItem(ROYALE_WEEKLY_KEY);
  if(!json)return cached??empty();
  const data=sanitize(JSON.parse(json));
  if(!cached||cached.week>data.week)return cached??data;
  // Retain same-tab progress if localStorage has rejected a write.
  if(cached.week===data.week)return {...data,rounds:Math.max(data.rounds,cached.rounds),
   placed:data.placed||cached.placed,unlocked:data.unlocked||cached.unlocked,
   receipts:[...new Set([...data.receipts,...cached.receipts])].slice(0,MAX_RECEIPTS)};
  return {...data,unlocked:data.unlocked||cached.unlocked};
 }catch{return cached??empty();}
}
function current(now,storage){
 const data=persisted(storage),week=weekAt(now);
 return week===undefined||week<=data.week?data:{...empty(),week,unlocked:data.unlocked};
}
function publicView(data){
 return Object.freeze({rounds:data.rounds,placed:data.placed,unlocked:data.unlocked,
  resetAt:(data.week+7)*DAY});
}
function save(data,storage){
 if(storage)fallbackByStorage.set(storage,data);
 else fallback=data;
 try{storage?.setItem(ROYALE_WEEKLY_KEY,JSON.stringify(data));}catch{/* retain per-session progress */}
 try{globalThis.dispatchEvent?.(new Event(ROYALE_WEEKLY_EVENT));}catch{/* optional during SSR */}
}
export function readRoyaleWeekly(now=Date.now(),storage=storageDefault()){
 return publicView(current(now,storage));
}
export function newRoyaleWeeklyRun(mode,now=Date.now()){
 if(mode!=='vs-ai'||weekAt(now)===undefined)return null;
 const run=Object.freeze({id:globalThis.crypto?.randomUUID?.()??('r'+now+'-'+(++idCounter)+'-'+Math.random().toString(36).slice(2)),startedAt:now});
 issued.add(run);
 return run;
}
export function settleRoyaleWeekly(run,completion,now=Date.now(),storage=storageDefault()){
 const data=current(now,storage), snapshot=completion?.snapshot;
 const untouched=()=>({updated:false,unlockedNow:false,progress:publicView(data)});
 if(!run||!issued.has(run)||settled.has(run)||data.receipts.includes(run.id)||data.receipts.length>=MAX_RECEIPTS||
    completion?.source!=='match-end'||completion.landed!==true||typeof completion.playerId!=='string'||!completion.playerId||now<run.startedAt||
    weekAt(now)!==data.week||!snapshot||!Number.isFinite(snapshot.elapsed)||snapshot.elapsed<=0||snapshot.elapsed>136||
    !Number.isInteger(snapshot.remaining)||snapshot.remaining<0||snapshot.remaining>30||
    (snapshot.playerEliminated!==true&&typeof snapshot.winnerId!=='string'&&snapshot.result!=='Draw'&&snapshot.result!=='Time limit · draw'))return untouched();
 settled.add(run);
 const qualifies=snapshot.elapsed>=WEEKLY_SKILL_SECONDS&&(
  snapshot.winnerId===completion.playerId||
  snapshot.playerEliminated===true&&snapshot.remaining>0&&snapshot.remaining+1<=WEEKLY_PLACEMENT);
 const rounds=Math.min(WEEKLY_ROUNDS,data.rounds+1),placed=data.placed||qualifies;
 const unlocked=data.unlocked||rounds===WEEKLY_ROUNDS&&placed;
 const next={...data,rounds,placed,unlocked,receipts:[...data.receipts,run.id]};
 save(next,storage);
 return {updated:true,unlockedNow:unlocked&&!data.unlocked,progress:publicView(next)};
}
