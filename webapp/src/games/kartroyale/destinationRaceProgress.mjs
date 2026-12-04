// Offline candidate only. No imports from the live circuit catalogue, client,
// match server, economy or leaderboard.
import {ALI_DEMI_ASTIR_NORTH} from './destinationRaceRoutes.mjs';

const GATE_POINT_INDEX={
  'via-myslym-shyri':[3,189],
  'via-lana':[29,216]
};
const GATE_HALF_WIDTH=2.4, MAX_SWEEP_METERS=12;
const finitePoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const dot=(p,c,[x,z])=>(p[0]-c[0])*x+(p[1]-c[1])*z;
function buildGate(route, i, kind) {
  const isFinish=kind==='finish';
  const a=route.points[isFinish?i-1:i],b=route.points[isFinish?i:i+1];
  // The measured anchor can be a corner. Move the leg gate midway down
  // the next mapped edge so the full signed crossing happens on one segment.
  const center=isFinish?b:a.map((x,k)=>(x+b[k])/2);
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if (!Number.isFinite(length)||length<.01) throw Error('Destination gate requires a directed edge');
  return Object.freeze({
    checkpoint:kind, pointIndex:i, center:Object.freeze([...center]), halfWidth:GATE_HALF_WIDTH,
    forward:Object.freeze([(b[0]-a[0])/length,(b[1]-a[1])/length])
  });
}
/** Candidate center-line gates. Road-surface, barriers and turning are unverified. */
export const OFFLINE_DESTINATION_GATES=Object.freeze(Object.fromEntries(
  ALI_DEMI_ASTIR_NORTH.routes.map(route=>[route.id,Object.freeze([
    buildGate(route,GATE_POINT_INDEX[route.id][0],'first-leg'),
    buildGate(route,GATE_POINT_INDEX[route.id][1],'second-leg'),
    buildGate(route,route.points.length-1,'finish')
  ])])
));

export function startOfflineDestination(routeId) {
  if(!Object.hasOwn(OFFLINE_DESTINATION_GATES,routeId)) throw Error('Unknown destination route');
  return Object.freeze({routeId,nextGate:0,finished:false});
}

/** Consume one contiguous position sample. Reset/teleport handling must retain
 * earlier gate state and clear the prior position; never submit the jump as a
 * valid sample. The maximum sweep is an extra guard against large jumps. */
export function advanceOfflineDestination(state, from, to) {
  if (!state || !Object.hasOwn(OFFLINE_DESTINATION_GATES,state.routeId))
    throw Error('Start a valid destination route first');
  const gates=OFFLINE_DESTINATION_GATES[state.routeId];
  if (!Number.isInteger(state.nextGate)||state.nextGate<0||state.nextGate>gates.length||
    state.finished!==(state.nextGate===gates.length)) throw Error('Invalid destination gate state');
  if (state.finished || !finitePoint(from) || !finitePoint(to) ||
      Math.hypot(to[0]-from[0],to[1]-from[1])>MAX_SWEEP_METERS) return state;
  const gate=gates[state.nextGate], front0=dot(from,gate.center,gate.forward), front1=dot(to,gate.center,gate.forward);
  if (!(front0<0 && front1>=0)) return state;
  const t=-front0/(front1-front0);
  const position=from.map((value,i)=>value+t*(to[i]-value));
  const lateral=dot(position,gate.center,[-gate.forward[1],gate.forward[0]]);
  if (Math.abs(lateral)>gate.halfWidth) return state;
  const nextGate=state.nextGate+1;
  return Object.freeze({routeId:state.routeId,nextGate,finished:nextGate===gates.length});
}
