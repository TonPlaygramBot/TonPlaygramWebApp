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
