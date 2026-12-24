import { createArenaCivilianReservation, listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';

export const DETAILED_TENNIS_ID = 'neutral-detail-athletic-v1';
export const DETAILED_TENNIS_SHA = 'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6';
export const DETAILED_TENNIS_FIT = Object.freeze({"along":0.9008110632374883,"inward":0.014165857654064895,"shaft":-0.037982474477030334,"finger":0.2008634771686047,"thumb":0.7599022296257318});
const SLUG = 'tennisroyal', ROLE = 'sport-local-player';
const BYTES = 7753584;
const matches = c => c?.id === DETAILED_TENNIS_ID && c.sha256 === DETAILED_TENNIS_SHA && c.bytes === BYTES &&
  c.url === '/assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb';
export function detailedTennisAppearance() {
  const c = listArenaCharacters(SLUG, ROLE).find(matches);
  return c ? {id:c.id,name:c.name} : undefined;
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
export function createDetailedTennisLoader({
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
      const c=reservation.request(DETAILED_TENNIS_ID,{manualHigh:true,solo:true,batterySaver:false});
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
        if(closed || signal.aborted || !reservation.claim(model,'tennis-local')) throw Error('Detailed player rig unavailable');
        return model;
      } catch {
        if(model)discard(model);
        cancel(); return null;
      } finally {clearTimeout(timeout); pending=false;}
    },
    cancel
  };
}

// Parsed resources belong exclusively to this one optional actor. No source
// cache or other actor shares its geometry, materials or texture images.
export function discardDetailedTennisModel(model){
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
 model.traverse(o=>{
   if(o.isSkinnedMesh)skeletons.add(o.skeleton);
   if(!o.isMesh)return;geometries.add(o.geometry);
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
     materials.add(m);
     for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
   }
 });
 for(const t of textures){const image=t.source?.data;if(typeof image?.close==='function')images.add(image);t.dispose();}
 for(const g of geometries)g.dispose();
 for(const m of materials)m.dispose();
 for(const s of skeletons)s.dispose();
 for(const image of images)image.close();
 model.removeFromParent();
}
