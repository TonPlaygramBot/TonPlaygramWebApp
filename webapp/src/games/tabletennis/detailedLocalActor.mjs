import { createArenaCivilianReservation, listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';

export const DETAILED_TT_ID = 'neutral-detail-athletic-v1';
export const DETAILED_TT_SHA = 'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6';
export const DETAILED_TT_FIT = Object.freeze({along:0.8561749507579952,inward:0.013270600042305887,shaft:0.011307447805069384,finger:0.4915418645367027,thumb:0.9185376248788089});
const SLUG = 'tabletennisroyal', ROLE = 'sport-local-player';
const BYTES = 7753584;
const matches = c => c?.id === DETAILED_TT_ID && c.sha256 === DETAILED_TT_SHA && c.bytes === BYTES &&
  c.url === '/assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb';
export function detailedLocalAppearance() {
  const c = listArenaCharacters(SLUG, ROLE).find(matches);
  return c ? {id:c.id,name:c.name,description:'High detail · local AI only',color:'#ededeb',model:c.id,urls:[c.url]} : undefined;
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
    async load({manualOptIn=false, solo=false, saver=true}={}) {
      if(closed || used || pending || !manualOptIn || !solo || saver) return null;
      used=true;
      const c=reservation.request(DETAILED_TT_ID,{manualHigh:true,solo:true,batterySaver:false});
      if(!matches(c)){cancel();return null;}
      pending=true; controller=new AbortController();
      const signal=controller.signal;
      let model;
      const timeout=setTimeout(cancel,20000);
      try {
        const response=await fetcher(c.url,{signal,credentials:'same-origin'});
        const bytes=await readExact(response,BYTES,signal);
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
