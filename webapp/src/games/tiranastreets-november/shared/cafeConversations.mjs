// Fit adjacent café guests into the authored walking strip, sharing the
// collision rules with existing pedestrians. A pair never straddles the path.
export function placeCafeConversation(path, fraction, pairIndex, clear, occupied=[]) {
  const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1];
  const length=Math.hypot(dx,dz),side=Math.min(1.05,path.w/2-.4);
  if(!path.walk||path.bridge||!Number.isFinite(length)||length<=10||!(side>=.9))return null;
  const ux=dx/length,uz=dz/length,mx=path.a[0]+dx*fraction,mz=path.a[1]+dz*fraction;
  for(const sign of [pairIndex%2?1:-1,pairIndex%2?-1:1]){
    const x=mx-uz*sign*side,z=mz+ux*sign*side;
    const a={x:x-ux*.63,z:z-uz*.63},c={x:x+ux*.63,z:z+uz*.63};
    if([a,c].some(p=>occupied.some(other=>Math.hypot(p.x-other.x,p.z-other.z)<1.05)))continue;
    if(!clear(a,c))continue;
    const heading=Math.atan2(-ux,-uz);
    return [{...a,heading},{...c,heading:heading+Math.PI}];
  }
  return null;
}

// One person nods, the second reacts shortly thereafter. No audio, camera
// tracking or added actors; time comes from the existing deterministic sim.
export function cafeNod(n,time) {
  if(n.role!=='cafe-guest'||!Number.isInteger(n.cafePair)||!Number.isFinite(time))return 0;
  const shifted=Math.max(0,time)+n.cafePair*1.61-(n.cafeReply ? .7 : 0);
  const t=((shifted%7.2)+7.2)%7.2;
  if(t>=.72)return 0;
  const swell=Math.sin(Math.PI*t/.72);
  return .14*swell*swell;
}
