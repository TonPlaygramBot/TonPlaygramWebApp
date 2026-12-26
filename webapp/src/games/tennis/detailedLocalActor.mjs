import { createArenaCivilianReservation } from '../../config/arenaCivilianCharacters.mjs';
import { RACKET_SHA, gripFit, racketProfiles } from './racketProfiles.mjs';

export const DETAILED_TENNIS_ID = 'neutral-detail-athletic-v1';
export const DETAILED_TENNIS_SHA = RACKET_SHA.athletic;
export const BROADBUILD_TENNIS_ID='neutral-detail-broadbuild-v1';
export const BROADBUILD_TENNIS_SHA=RACKET_SHA.broadbuild;
// Exact Broadbuild pose validated against its SHA and measured grip geometry.
// Precomputed per-digit closure, never a runtime solver or a default Turi edit.
export const BROADBUILD_TENNIS_FIT=Object.freeze({
  along: 0.8754741664245725, inward: 0.013872444716119208, shaft: -0.06498477849703282,
  finger: 0.2037212434411049, thumb: 0.5457180396080018,
  digits: Object.freeze({
    Thumb: Object.freeze([0.5893245786428452, 0.15584973769728094, 0.10174451894126833, 0.3082456450728307]),
    Index: Object.freeze([0.4324112467467785, 0.5987729245098308, 0.6279325692448765, 0.046226481324993074]),
    Middle: Object.freeze([0.04770641401410103, 1.32682724960614, 0.3532852542120964, -0.10804118948173709]),
    Ring: Object.freeze([0.33016755357384686, 0.6299379105912521, 0.6554472240025643, 0.11236807539942674]),
    Pinky: Object.freeze([0, 0.4178307767786086, 0.4751561602618173, -0.065]),
  })
});
// The Casual Woman grip provides a base for narrower hands.
export const CASUAL_WOMAN_TENNIS_ID='neutral-detail-female-v1';
export const CASUAL_WOMAN_TENNIS_SHA=RACKET_SHA.female;
export const CASUAL_WOMAN_TENNIS_FIT=Object.freeze({
  along:0.9008110632374883,inward:0.014165857654064895,shaft:-0.037982474477030334,
  finger:0.2008634771686047,thumb:0.7599022296257318,
  digits:Object.freeze({
    Thumb:Object.freeze([0.5239365559071303,0.15857942670118064,0.0011766107752919364,0.3652560473760321]),
    Index:Object.freeze([0.12038278893381357,0.8885410520788282,0.39483876421535385,0.13]),
    Middle:Object.freeze([0.004871794208884239,1.1477061024634168,0.626490243896842,-0.09858794374857098]),
    Ring:Object.freeze([0.32402909584343437,0.5992746952688321,0.41524582887068395,-0.10093300566542894]),
    Pinky:Object.freeze([0,0.3373400010270998,0.3345890008730348,0.037997402883134794])
  })
});
// Exact Casual Citizen grip: preserve the measured Broadbuild wrist and four
// finger profiles, with a separately validated small thumb closure.
export const CASUAL_CITIZEN_TENNIS_ID='neutral-detail-male-v1';
export const CASUAL_CITIZEN_TENNIS_SHA=RACKET_SHA.male;
export const CASUAL_CITIZEN_TENNIS_FIT=Object.freeze({...BROADBUILD_TENNIS_FIT,digits:Object.freeze({...BROADBUILD_TENNIS_FIT.digits,Thumb:Object.freeze([0.5293245786428451,0.09584973769728095,0.10174451894126833,0.3082456450728307])})});
// The uniform curl left three fingertips open on the Athletic model.
export const DETAILED_TENNIS_FIT = gripFit(CASUAL_CITIZEN_TENNIS_FIT, .01125);
const SLUG = 'tennisroyal', ROLE = 'sport-local-player';
const slim = CASUAL_WOMAN_TENNIS_FIT;
const PROFILES = racketProfiles(SLUG, {
  athletic: { fit: DETAILED_TENNIS_FIT },
  broadbuild: { fit: BROADBUILD_TENNIS_FIT },
  female: { fit: CASUAL_WOMAN_TENNIS_FIT, clearance: .0475 },
  male: { fit: CASUAL_CITIZEN_TENNIS_FIT },
  formal: { fit: gripFit(CASUAL_CITIZEN_TENNIS_FIT, .013, -.01) },
  olderformal: {
    fit: gripFit(slim, .0135, -.005, {
      Thumb: [.01], Index: [.01, .01], Middle: [.02], Ring: [.01], Pinky: [0, -.01]
    }), clearance: .047
  },
  workwear: { fit: gripFit(slim, .01525) },
  darkbob: { fit: gripFit(slim, .01325, 0, { Thumb: [.01] }), clearance: .047 },
  elegantcurls: { fit: gripFit(slim, .01325), clearance: .047 },
  olderjacket: {
    fit: Object.freeze({
      ...gripFit(slim, .0135, -.005, {
        Thumb: [.01], Middle: [-.01], Ring: [-.01], Pinky: [0, -.04]
      }),
      servePalmAdvance: .02
    }),
    clearance: .047
  },
  longhair: { fit: gripFit(slim, .0145) },
  sportbob: { fit: gripFit(slim, .01375), clearance: .047 },
  workwearcurls: {
    fit: gripFit(slim, .01475, .005, { Index: [0, .03], Middle: [.04, .01], Ring: [.01] })
  },
  burgundy: { fit: gripFit(slim, .016) },
  elegantbob: { fit: gripFit(slim, .015) }
});
const matches=(c,p)=>c?.id===p.id&&c.sha256===p.sha256&&c.bytes===p.bytes&&c.url===p.url;
export function detailedTennisProfile(id=DETAILED_TENNIS_ID) {
  return PROFILES.find(profile => profile.id === id);
}
export function detailedTennisAppearance() {
  const p=detailedTennisProfile();
  return p?{id:p.id,name:p.name}:undefined;
}
export function detailedTennisAppearances() {
  return detailedTennisOpponentAppearances();
}
export function detailedTennisOpponentAppearances() {
  return PROFILES.map(({ id, name }) => ({ id, name }));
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
    async load({manualOptIn=false, solo=false, saver=true, id=DETAILED_TENNIS_ID}={}) {
      if(closed || used || pending || !manualOptIn || !solo || saver) return null;
      const profile=detailedTennisProfile(id);
      if(!profile)return null;
      used=true;
      const c=reservation.request(profile.id,{manualHigh:true,solo:true,batterySaver:false});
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
