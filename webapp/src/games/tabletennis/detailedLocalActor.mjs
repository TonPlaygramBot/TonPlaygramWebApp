import { createArenaCivilianReservation, listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';

export const DETAILED_TT_ID = 'neutral-detail-athletic-v1';
export const DETAILED_TT_SHA = 'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6';
export const DETAILED_TT_FIT = Object.freeze({along:0.8561749507579952,inward:0.013270600042305887,shaft:0.011307447805069384,finger:0.4915418645367027,thumb:0.9185376248788089});
export const CASUAL_WOMAN_TT_ID='neutral-detail-female-v1';
export const CASUAL_WOMAN_TT_SHA='7540d6edaeeaab70f3e263db8f7503d3c9a91a4001cf8782a0155567013d0a8a';
export const CASUAL_WOMAN_TT_FIT=Object.freeze({...Object.freeze({"along":0.8561749507579952,"inward":0.02,"shaft":0,"finger":0.4915418645367027,"thumb":0.9185376248788089}),digits:Object.freeze({Thumb:Object.freeze([0.4421398136764765,0.3142900421167724,0.28263597181066874,0.16696219973023374]),Index:Object.freeze([0.5246885054055601,0.7024363345988095,0.5820799320880324,-0.07937936244998128]),Middle:Object.freeze([0.6332051660865545,0.8097482883720659,0.5220442954450846,-0.1204153364757076]),Ring:Object.freeze([0.3051327843219042,1.0398132294300013,0.27082875082269314,0.008541688616387544]),Pinky:Object.freeze([0.20699575431644918,0.38131543378112837,0.4441181187139591,0.06824411637615413])})});
const SLUG = 'tabletennisroyal', ROLE = 'sport-local-player';
const PROFILES = Object.freeze([
 Object.freeze({id:DETAILED_TT_ID,sha256:DETAILED_TT_SHA,bytes:7753584,url:'/assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb',fit:DETAILED_TT_FIT}),
 Object.freeze({id:CASUAL_WOMAN_TT_ID,sha256:CASUAL_WOMAN_TT_SHA,bytes:8044904,url:'/assets/tirana-streets/population/neutral-detail-female-7540d6ed.glb',fit:CASUAL_WOMAN_TT_FIT})
]);
export function isDetailedTTId(id) {return PROFILES.some(p=>p.id===id);}
const matches=(c,p)=>c?.id===p.id&&c.sha256===p.sha256&&c.bytes===p.bytes&&c.url===p.url;
export function detailedTTProfile(id=DETAILED_TT_ID) {
 const p=PROFILES.find(p=>p.id===id);if(!p)return;
 const c=listArenaCharacters(SLUG,ROLE).find(c=>matches(c,p));
 return c?{...p,name:c.name}:undefined;
}
export function detailedLocalAppearance(id=DETAILED_TT_ID) {
 const c=detailedTTProfile(id);
 return c?{id:c.id,name:c.name,description:'High detail · local AI only',color:'#ededeb',model:c.id,urls:[c.url]}:undefined;
}
export function detailedLocalAppearances() {return PROFILES.map(p=>detailedLocalAppearance(p.id)).filter(Boolean);}
// Female receipt 7540d6ed has an erroneous BLEND flag on every material.
// Only these five material names were verified against exact embedded alpha
// texels. Fully opaque body/shirt/shoes and binary eye/teeth masks write depth;
// true hair/brow/lash blending and all texture objects stay unchanged.
const FEMALE_OPAQUE=new Set(['Human.body','Human.female_casualsuit02','Human.shoes02']);
const FEMALE_MASK=new Set(['Human.low-poly','Human.teeth_base']);
const FEMALE_BLEND=new Set(['Human.eyebrow001','Human.eyelashes01','Human.ponytail01']);
export function correctCasualWomanDepth(model) {
  const materials=new Map();
  model.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(!m)return;
      if(!materials.has(m.name)) materials.set(m.name,new Set());
      materials.get(m.name).add(m);
    }
  });
  const names=[...FEMALE_OPAQUE,...FEMALE_MASK,...FEMALE_BLEND];
  if(materials.size!==names.length || !names.every(name=>materials.get(name)?.size===1))return false;
  const select=name=>[...materials.get(name)][0];
  if(!names.every(name=>select(name).transparent===true&&select(name).map))return false;
  for(const name of [...FEMALE_OPAQUE,...FEMALE_MASK]){
    const m=select(name);
    m.transparent=false;m.depthWrite=true;m.alphaTest=FEMALE_MASK.has(name) ? .5 : 0;m.needsUpdate=true;
  }
  return true;
}
export function dataSaverEnabled() {
  return typeof navigator !== 'undefined' && navigator.connection?.saveData === true;
}
// Exactly one bounded body is ever read, and parse happens only after SHA verification.
async function readExact(response, expected, signal) {
  if (!response.ok || !response.body) {await response.body?.cancel().catch(()=>{});throw Error('Detailed player unavailable');}
  const declared = response.headers.get('Content-Length');
  const encoding=response.headers.get('Content-Encoding');
  if (declared !== null && (!encoding || encoding==='identity') && Number(declared) !== expected) {await response.body.cancel().catch(()=>{});throw Error('Detailed player size mismatch');}
  const bytes = new Uint8Array(expected), reader = response.body.getReader();
  let offset = 0, complete = false;
  try {
    while (true) {
      if (signal.aborted) throw Error('Cancelled');
      const {done,value} = await reader.read();
      if (done) break;
      if (!value || offset + value.byteLength > expected) throw Error('Detailed player size mismatch');
      bytes.set(value,offset); offset += value.byteLength;
    }
    if(offset !== expected) throw Error('Detailed player size mismatch');
    complete = true;
    return bytes.buffer;
  } finally {
    if(!complete) await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
// Single scene-lifetime reservation: pending/success/failure consume the budget.
// No retry, no generic URL resolution, no automatic background fetch.
export function createDetailedLocalLoader({
  fetcher=(...args)=>fetch(...args), parse, discard,
  reservation=createArenaCivilianReservation(SLUG,ROLE)
}) {
  let used=false, closed=false, pending=false, controller;
  function cancel() {
    closed=true; controller?.abort(); reservation.close();
  }
  return {
    pending:()=>pending,
    async load({manualOptIn=false, solo=false, saver=true,id=DETAILED_TT_ID}={}) {
      if(closed || used || pending || !manualOptIn || !solo || saver) return null;
      const profile=detailedTTProfile(id);if(!profile)return null;
      used=true;
      const c=reservation.request(id,{manualHigh:true,solo:true,batterySaver:false});
      if(!matches(c,profile)){cancel();return null;}
      pending=true; controller=new AbortController();
      const signal=controller.signal;
      let model;
      const timeout=setTimeout(cancel,20000);
      try {
        const response=await fetcher(c.url,{signal,credentials:'same-origin'});
        const bytes=await readExact(response,profile.bytes,signal);
        if(closed || signal.aborted || !await reservation.verifyBytes(bytes)) throw Error('Detailed player verification failed');
        if(closed || signal.aborted) throw Error('Cancelled');
        model=await parse(bytes);
        if(closed || signal.aborted || !reservation.claim(model,'tabletennis-local')) throw Error('Detailed player rig unavailable');
        return model;
      } catch {
        if(model)discard(model);
        cancel(); return null;
      } finally {clearTimeout(timeout); pending=false;}
    },
    cancel
  };
}
