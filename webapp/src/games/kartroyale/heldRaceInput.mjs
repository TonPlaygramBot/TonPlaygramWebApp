/** Continuous dead zone gives thumbs room to rest without a steering jump.
 * Keep the screen-space sign and full lock at the edge of the joystick. */
export function steeringStickInput(value) {
  if (!Number.isFinite(value)) return 0;
  const magnitude = Math.min(1, Math.abs(value));
  return magnitude <= .08 ? 0 : Math.sign(value) * ((magnitude - .08) / .92) ** 1.25;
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
      for(const item of owners.values()){
        if(item.key==='steer')input.steer+=item.value;
        else input[item.key] ||= item.value;
      }
      input.steer=Math.max(-1,Math.min(1,input.steer));return input;
    }
  };
}

// After engagement, require a meaningful return toward neutral. A single thumb
// sample near the activation edge must not release drift and spend its charge.
export function isKartGestureActive(amount, wasActive, kind) {
  if (!Number.isFinite(amount)) return false;
  const engage = kind === 'drift' ? .55 : 30;
  const disengage = kind === 'drift' ? .45 : 20;
  return amount > (wasActive ? disengage : engage);
}

// Detached controls and canceled pointer IDs can throw when taking capture.
// Do not register an owner unless the browser (or DOM host) accepts capture.
export function captureKartControl(element, pointerId) {
  try {
    element.setPointerCapture(pointerId);
    return true;
  } catch {
    return false;
  }
}
