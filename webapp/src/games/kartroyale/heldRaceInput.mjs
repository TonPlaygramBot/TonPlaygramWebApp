const STEERING_PROFILES=Object.freeze({
  balanced:{dead:.08,range:.92,exponent:1.25},
  precision:{dead:.10,range:.90,exponent:1.68},
  quick:{dead:.055,range:.945,exponent:1.0}
});
export const steeringProfileKey='racingRoyal.steeringProfile';
const steeringGasKey='racingRoyal.steeringGas';
export const steeringGasOwner='steering:gas';

// Private WebViews can disallow persistent storage. Keep the opt-in for this
// session if that happens, without requiring storage access during a race.
let sessionGas;
export function readSteeringGas() {
  if(sessionGas!==undefined)return sessionGas;
  try{return globalThis.localStorage?.getItem(steeringGasKey)==='on';}
  catch{return false;}
}
export function saveSteeringGas(on) {
  sessionGas=on===true;
  try{
    if(globalThis.localStorage){
      globalThis.localStorage.setItem(steeringGasKey,sessionGas?'on':'off');
      sessionGas=undefined;
    }
  }catch{}
}

export function steeringProfile(value) {
  return typeof value==='string'&&Object.hasOwn(STEERING_PROFILES,value) ? value : 'balanced';
}
export function readSteeringProfile(){
  try{return steeringProfile(globalThis.localStorage?.getItem(steeringProfileKey));}
  catch{return 'balanced';}
}

/** Shape a normalized thumb input, not the kart physics. All profiles are
 * continuous, symmetric and have the same full lock; keys stay digital. */
export function steeringStickInput(value, profile='balanced') {
  if (!Number.isFinite(value)) return 0;
  const magnitude = Math.abs(value);
  if(magnitude>=1)return Math.sign(value);
  const {dead,range,exponent}=STEERING_PROFILES[steeringProfile(profile)];
  if(magnitude<=dead)return 0;
  const travel=(magnitude-dead)/range;
  // Compress small corrections near centre, then blend back into the old
  // response by 70% travel. This preserves countersteer and full-lock drift.
  const progress=Math.min(1,travel/.70);
  const ease=progress*progress*(3-2*progress);
  const soften=profile==='quick' ? 0 : profile==='precision' ? .32 : .22;
  return Math.sign(value)*travel**exponent*(1-soften*(1-ease));
}

/** Independent owners preserve multi-touch chords and keyboard + touch input. */
export function createHeldRaceInput() {
  const owners = new Map();
  const allowed = ['steer','throttle','brake','boost','drift','reverse','recover','fire','shield','useItem'];
  return {
    hold(id, key, value) {
      if(typeof id!=='string'||!id||id.length>64||!allowed.includes(key))return;
      if(!owners.has(id)&&owners.size>=32)return;
      if(key==='steer'&&!Number.isFinite(value))return;
      owners.set(id,{key,value:key==='steer'?Math.max(-1,Math.min(1,value)):value===true});
    },
    release(id){owners.delete(id);},
    clear(){owners.clear();},
    read(){
      const input={steer:0,throttle:false,brake:false,boost:false,drift:false,reverse:false,recover:false,shield:false,fire:false,useItem:false};
      const assisted=owners.get(steeringGasOwner);
      for(const item of owners.values()){
        if(item===assisted&&item.key==='throttle')continue;
        if(item.key==='steer')input.steer+=item.value;
        else input[item.key] ||= item.value;
      }
      // The keyboard may apply brakes independently of a captured stick.
      if(assisted?.key==='throttle'&&assisted.value&&!input.brake&&!input.reverse)input.throttle=true;
      input.steer=Math.max(-1,Math.min(1,input.steer));return input;
    }
  };
}

/** Cache the actual pedal edges for the lifetime of a captured touch. The
 * space over DRIFT is a coasting zone only for slides from GAS or BRAKE.
 * Tap DRIFT directly or slide up on the steering stick to drift as before. */
export function pedalLayout(brake,gas) {
  if(!brake||!gas||![brake.left,brake.right,gas.left,gas.right,gas.top].every(Number.isFinite)||
    brake.right<=brake.left||gas.right<=gas.left||gas.left<=brake.right)return null;
  return {
    left:brake.left,brake:brake.right,gas:gas.left,top:gas.top,
    slack:Math.min(10,(gas.left-brake.right)*.14)
  };
}

export function pedalAt(layout,held,x,y) {
  if(!layout||!Number.isFinite(x)||!Number.isFinite(y))return held;
  const {left,brake,gas,top,slack}=layout;
  // A thumb can wobble over an edge while the kart is cornering. Leave a
  // pedal slightly later than entering it, including along the BOOST row.
  if(x<left-slack)return 'coast';
  if(x<=brake+(held==='brake'?slack:0))return 'brake';
  if(x>=gas-(held==='throttle'?slack:0))return 'throttle';
  if(held==='throttle'&&y<top-slack&&x>brake+slack)return 'throttle';
  return 'coast';
}
