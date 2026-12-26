// Cosmetic local-match AI assignment. It never loads a model, writes saved
// preferences, changes game logic, or fills unavailable seats with old models.
const validText=v=>typeof v==='string'&&v.trim().length>0;
export function eligibleArenaAiIdentities(admitted,profiles){
 const allowed=new Set((admitted??[]).map(c=>c?.id).filter(validText));
 return (profiles??[]).filter(p=>allowed.has(p?.asset?.id)&&validText(p?.sourceIdentitySha))
   .map(p=>Object.freeze({id:p.asset.id,identity:p.sourceIdentitySha}));
}
function eligiblePool(eligible,excludedIds=[],excludedIdentities=[]){
 const byIdentity=new Map(),byId=new Map(),ambiguous=new Set(),excluded=new Set(excludedIds),identities=new Set(excludedIdentities);
 for(const c of eligible??[]){
   if(!validText(c?.id)||!validText(c?.identity))continue;
   if(byId.has(c.id)&&byId.get(c.id)!==c.identity)ambiguous.add(c.id);
   else byId.set(c.id,c.identity);
   if(excluded.has(c.id))identities.add(c.identity);
 }
 for(const [id,identity] of [...byId].sort(([a],[b])=>a.localeCompare(b))){
   if(ambiguous.has(id)||excluded.has(id)||identities.has(identity)||byIdentity.has(identity))continue;
   byIdentity.set(identity,Object.freeze({id,identity}));
 }
 return [...byIdentity.values()];
}
const freezeRecord=(matchKey,status,seats)=>Object.freeze({matchKey,status,seats:Object.freeze(seats.map(v=>Object.freeze({...v})))});
export function createMatchAiRoster(random=Math.random){
 let record;
 const pick=(pool,count)=>{
   const result=[];
   for(let n=0;n<count;n++){
     const sample=random();if(!Number.isFinite(sample)||sample<0||sample>=1)throw new RangeError('Invalid random source');
     result.push(pool.splice(Math.floor(sample*pool.length),1)[0]);
   }
   return result;
 };
 function validRecord(snapshot,pool,count){
   if(snapshot.status!=='assigned'||snapshot.seats?.length!==count)return false;
   const identities=new Set(),ids=new Set();
   for(const c of snapshot.seats){
     if(identities.has(c?.identity)||ids.has(c?.id)||!pool.some(p=>p.id===c?.id&&p.identity===c?.identity))return false;
     identities.add(c.identity);ids.add(c.id);
   }
   return true;
 }
 function begin(matchKey,{eligible,excludedIds=[],excludedIdentities=[],count=1}){
   if(!validText(matchKey)||!Number.isSafeInteger(count)||count<1)throw new TypeError('Invalid local match roster');
   const pool=eligiblePool(eligible,excludedIds,excludedIdentities);
   if(record?.matchKey===matchKey){
     if(record.status==='assigned'&&!validRecord(record,pool,count))return freezeRecord(matchKey,'held',[]);
     return record; // never reroll following failed mount, rerender, or local choice conflict.
   }
   record=pool.length>=count?freezeRecord(matchKey,'assigned',pick(pool,count)):freezeRecord(matchKey,'insufficient',[]);
   return record;
 }
 function restore(snapshot,{eligible,excludedIds=[],excludedIdentities=[],count=1}){
   if(!validText(snapshot?.matchKey)||!Number.isSafeInteger(count)||count<1)return undefined;
   if(record?.matchKey===snapshot.matchKey)return begin(snapshot.matchKey,{eligible,excludedIds,excludedIdentities,count});
   const pool=eligiblePool(eligible,excludedIds,excludedIdentities);
   if(snapshot.status==='insufficient'&&Array.isArray(snapshot.seats)&&snapshot.seats.length===0)
     record=freezeRecord(snapshot.matchKey,'insufficient',[]);
   else if(validRecord(snapshot,pool,count))record=freezeRecord(snapshot.matchKey,'assigned',snapshot.seats);
   else return freezeRecord(snapshot.matchKey,'held',[]);
   return record;
 }
 return Object.freeze({begin,restore,current:()=>record});
}
