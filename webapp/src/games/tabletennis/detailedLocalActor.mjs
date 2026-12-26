import { createArenaCivilianReservation } from '../../config/arenaCivilianCharacters.mjs';
import { RACKET_SHA, gripFit, racketProfiles } from '../tennis/racketProfiles.mjs';

export const DETAILED_TT_ID = 'neutral-detail-athletic-v1';
export const DETAILED_TT_SHA = RACKET_SHA.athletic;
export const CASUAL_WOMAN_TT_ID='neutral-detail-female-v1';
export const CASUAL_WOMAN_TT_SHA=RACKET_SHA.female;
export const CASUAL_WOMAN_TT_FIT=Object.freeze({...Object.freeze({"along":0.8561749507579952,"inward":0.02,"shaft":0,"finger":0.4915418645367027,"thumb":0.9185376248788089}),digits:Object.freeze({Thumb:Object.freeze([0.4421398136764765,0.3142900421167724,0.28263597181066874,0.16696219973023374]),Index:Object.freeze([0.5246885054055601,0.7024363345988095,0.5820799320880324,-0.07937936244998128]),Middle:Object.freeze([0.6332051660865545,0.8097482883720659,0.5220442954450846,-0.1204153364757076]),Ring:Object.freeze([0.3051327843219042,1.0398132294300013,0.27082875082269314,0.008541688616387544]),Pinky:Object.freeze([0.20699575431644918,0.38131543378112837,0.4441181187139591,0.06824411637615413])})});
export const BROADBUILD_TT_ID='neutral-detail-broadbuild-v1';
export const BROADBUILD_TT_SHA=RACKET_SHA.broadbuild;
// Exact Broadbuild grip fitted against the generated paddle and all five distal pads.
export const BROADBUILD_TT_FIT=Object.freeze({...{"along":0.8661749507579952,"inward":0.0228125,"shaft":0.0025,"finger":0.4915418645367027,"thumb":0.9185376248788089},digits:Object.freeze({
    Thumb:Object.freeze([0.36213981367647646,0.3142900421167724,0.28263597181066874,0.16696219973023374]),
    Index:Object.freeze([0.5246885054055601,0.7024363345988095,0.5820799320880324,-0.07937936244998128]),
    Middle:Object.freeze([0.6332051660865545,0.8097482883720659,0.5220442954450846,-0.1204153364757076]),
    Ring:Object.freeze([0.3051327843219042,1.0398132294300013,0.19082875082269313,0.008541688616387544]),
    Pinky:Object.freeze([0.20699575431644918,0.38131543378112837,0.4441181187139591,0.06824411637615413])
})});
// The Athletic hand shares four measured finger closures. Its narrower
// palm needs a different handle offset and greater thumb flexion.
export const DETAILED_TT_FIT = Object.freeze({
  ...BROADBUILD_TT_FIT,
  inward: .0224,
  digits: Object.freeze({
    ...BROADBUILD_TT_FIT.digits,
    Thumb: Object.freeze([.48, ...BROADBUILD_TT_FIT.digits.Thumb.slice(1)])
  })
});
export const CASUAL_CITIZEN_TT_ID='neutral-detail-male-v1';
export const CASUAL_CITIZEN_TT_SHA=RACKET_SHA.male;
// Independent exact-source contact measurements validate the same immutable hand and serve fit.
export const CASUAL_CITIZEN_TT_FIT=BROADBUILD_TT_FIT;
const SLUG = 'tabletennisroyal', ROLE = 'sport-local-player';
// Body-space wrist target and torso setback while holding the serve ball.
// The simulated ball and both players' match positions remain unchanged.
const pose = (fit, reach, setback = .075, lateral = .1) => ({
  fit, serve: Object.freeze({ reach, setback, lateral })
});
const palm = BROADBUILD_TT_FIT;
const PROFILES = racketProfiles(SLUG, {
  athletic: pose(DETAILED_TT_FIT, .181, .075, .106),
  female: pose(CASUAL_WOMAN_TT_FIT, .17),
  broadbuild: pose(palm, .181, .075, .106),
  male: pose(CASUAL_CITIZEN_TT_FIT, .181, .075, .106),
  formal: pose(gripFit(palm, .02175), .175, .09),
  olderformal: pose(gripFit(palm, .02, 0, {
    Thumb: [.01], Index: [-.02], Middle: [-.02], Ring: [-.02], Pinky: [-.02]
  }), .17, .09),
  workwear: pose(gripFit(palm, .02075, 0, {
    Index: [-.01], Middle: [-.01], Ring: [-.01], Pinky: [-.01]
  }), .175),
  darkbob: pose(gripFit(palm, .01975, 0, {
    Thumb: [.01, -.06], Index: [-.02, .02], Middle: [.01, -.02], Ring: [.02], Pinky: [-.01]
  }), .17),
  elegantcurls: pose(gripFit(palm, .01925, .005, {
    Thumb: [-.01], Middle: [.01, -.02], Ring: [.01], Pinky: [-.02]
  }), .175),
  olderjacket: pose(gripFit(palm, .02025, 0, {
    Index: [-.04], Middle: [-.04], Ring: [-.04], Pinky: [-.04]
  }), .16, .09),
  longhair: pose(gripFit(palm, .02, -.005, { Middle: [-.01], Ring: [.02] }), .175),
  sportbob: pose(CASUAL_WOMAN_TT_FIT, .17),
  workwearcurls: pose(gripFit(palm, .021, .01, { Index: [.02], Middle: [.01], Ring: [.01] }), .181, .075, .106),
  burgundy: pose(gripFit(palm, .0215, 0, {
    Index: [-.02], Middle: [-.02], Ring: [-.02], Pinky: [-.02]
  }), .17, .09),
  elegantbob: pose(gripFit(palm, .02025, -.005, { Thumb: [-.03], Ring: [.02] }), .175)
});
export function isDetailedTTId(id) {return PROFILES.some(p=>p.id===id);}
const matches=(c,p)=>c?.id===p.id&&c.sha256===p.sha256&&c.bytes===p.bytes&&c.url===p.url;
export function detailedTTProfile(id=DETAILED_TT_ID) {
  return PROFILES.find(profile => profile.id === id);
}
export function detailedLocalAppearance(id=DETAILED_TT_ID) {
 const c=detailedTTProfile(id);
 return c?{id:c.id,name:c.name,description:'High detail · local AI only',color:'#ededeb',model:c.id,urls:[c.url]}:undefined;
}
export function detailedLocalAppearances() {return PROFILES.map(p=>detailedLocalAppearance(p.id)).filter(Boolean);}
export { correctCasualWomanDepth } from '../shared/casualWomanMaterialDepth.mjs';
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
