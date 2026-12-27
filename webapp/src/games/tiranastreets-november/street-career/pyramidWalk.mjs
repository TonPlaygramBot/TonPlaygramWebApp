import { NATIVE_LANDMARK_SPECS } from '../../tirana-landmarks/nativeLocations.mjs';

// Local metres from nativeModels.pyramidFlight. The existing roof cap extends
// half a metre beyond the last tread and stands higher than the stair nose.
// Cover the last ten treads with a shallower run to meet the actual deck.
export const PYRAMID = NATIVE_LANDMARK_SPECS.find(l=>l.id==='pyramid');
export const DECK = 18.8;
const front = 29, pitch = 22/86, base = .192, rise = 18/86;
const transition = 76, joinAt = front-transition*pitch, joinY = base+transition*rise;
export const STEPS = Object.freeze([
  {radius:29.4,y:base},
  ...Array.from({length:transition},(_,i)=>({radius:front-i*pitch,y:base+(i+1)*rise})),
  ...Array.from({length:11},(_,i)=>({radius:joinAt-(joinAt-7.5)*i/11,y:joinY+(DECK-joinY)*(i+1)/11,cap:true}))
]);
const c=Math.cos(PYRAMID.yaw),s=Math.sin(PYRAMID.yaw);
export function pyramidWalk(world) {
  const origin=world.landmarks.find(l=>l.id===PYRAMID.id);
  if(!origin)return;
  const {x,z}=origin, ground=.12;
  const solids=[];
  function volume(id,u,v,w,d,bottom,top,yaw=0,step=false){
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
      const dx=u+(a*w*cos+b*d*sin)/2,dz=v+(b*d*cos-a*w*sin)/2;
      return [x+dx*c+dz*s,z+dz*c-dx*s];
    });
    solids.push({id:'piramida-'+id,p,baseY:ground,minY:bottom,h:top,pyramidStep:step});
  }
  // Tiered volumes also serve sight lines and camera probes. Query floor
  // height analytically below so distant players never scan the tiers.
  let previous=-.15;
  for (const {radius,y} of STEPS){
    volume(solids.length,0,0,2*radius,2*radius,previous,y,0,true);
    previous=y;
  }
  volume('kiosk-w',-5,-3.4,5.6,5.1,DECK,22.9,.06);
  volume('kiosk-e',4.1,-4.7,4.7,4.5,DECK,22.2,.08);
  volume('kiosk-s',7.5,8.5,5.2,4.6,15.8,19.8,.06);
  volume('park',-22,30,6.8,6.2,-.15,4.8,.08);
  volume('entry',22,30,6.8,6.2,-.15,4.6,-.08);
  volume('ribbon',-30,-18,6.4,5.7,-.15,4.2,-.12);
  function floor(px,pz){
    const dx=px-x,dz=pz-z;
    if(Math.abs(dx)>35||Math.abs(dz)>35)return -Infinity;
    const r=Math.max(Math.abs(dx*c-dz*s),Math.abs(dx*s+dz*c));
    if(r>STEPS[0].radius)return -Infinity;
    let low=0,high=STEPS.length;
    while(low+1<high){
      const mid=(low+high)>>1;
      if(STEPS[mid].radius>=r)low=mid;else high=mid;
    }
    return ground+STEPS[low].y;
  }
  // Climb only on modeled treads. People landing elsewhere can still
  // retreat downhill or move sideways to a flight. East is a slide.
  function onFlight(px,pz){
    const dx=px-x,dz=pz-z;
    const u=dx*c-dz*s,v=dx*s+dz*c;
    return Math.max(Math.abs(u),Math.abs(v))<=7.5 ||
      Math.abs(u)<2.55 || (u<0&&Math.abs(v)<2.55) ||
      Math.abs(Math.abs(u)-Math.abs(v))<1.25*Math.SQRT2;
  }
  return {x,z,solids,floor,onFlight};
}

// Opposite flights leave the middle lane open to the player. Keep positions
// and the current destination in city state so a restored visit can continue.
export function pyramidVisitors(state, pyramid) {
  if (!pyramid) return;
  const {x,z}=pyramid;
  for (const side of [-1,1]) {
    const id = 'piramida-visitor-'+(side===1?'south':'north');
    if (state.npcs.some(n=>n.id===id)) continue;
    const path = [29.2,6.3].map(v=>({
      x:x+side*(.73*c+v*s), z:z+side*(v*c-.73*s)
    }));
    const start = side===1 ? 0 : 1;
    const p = path[start];
    state.npcs.push({
      id,kind:'civilian',role:'pyramid-visitor',motion:'walk',anim:'idle',
      ...p, y:pyramid.floor(p.x,p.z), heading:PYRAMID.yaw, speed:0,
      health:100,weapon:null,path,pathIndex:1-start,panicUntil:0,downUntil:0
    });
  }
}

export function walkVisitor(n,dt,now,pyramid) {
  if (!pyramid || n.role!=='pyramid-visitor') return false;
  n.speed=0;
  n.anim='idle';
  if (n.hitUntil>now) { n.anim='hit'; return true; }
  const flee=n.panicUntil>now;
  if (flee) n.pathIndex=0;
  else if (n.restUntil>now) return true;
  const goal=n.path[n.pathIndex], dx=goal.x-n.x, dz=goal.z-n.z;
  const length=Math.hypot(dx,dz);
  if (length<.001) {
    if (!flee) {
      n.restUntil=now+(n.pathIndex?6:3);
      n.pathIndex=1-n.pathIndex;
    }
    return true;
  }
  const angle=Math.atan2(-dx,-dz)-n.heading;
  const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
  n.heading+=Math.sign(turn)*Math.min(Math.abs(turn),dt*4);
  if (Math.abs(turn)>.15) return true;
  // Follow actual tread heights even at the distant pedestrian update rate.
  const reach=Math.min(length,dt*(flee ? 1.55 : n.pathIndex ? .84 : 1.04));
  n.x+=dx*reach/length;
  n.z+=dz*reach/length;
  n.y=pyramid.floor(n.x,n.z);
  n.speed=reach/dt;
  n.anim=flee?'run':'walk';
  return true;
}
