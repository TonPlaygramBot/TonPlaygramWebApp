// Session-local. Never change a shared OSM polygon or another player's route.
// Values are tuning parameters in m/s and relative car masses, not crash ratings.
const profiles = {
  sign:   {release:2.6, drag:.055},
  bench:  {release:3.5, drag:.105},
  railing:{release:5.1, drag:.14},
  signal: {release:6.4, drag:.18}
};

export function breakawayLoss(kind, closing, mass) {
  const profile=profiles[kind];
  if(!profile || !Number.isFinite(closing) || !Number.isFinite(mass) || mass<=0) return null;
  // Pay a finite fracture energy plus momentum carried away by the fixture.
  // Retain tangent velocity. Heavy vehicles lose less speed at the same contact.
  const work=profile.release**2/mass;
  if(closing<=0 || closing**2<work)return null;
  const remaining=Math.sqrt(Math.max(0,closing**2-work))/(1+profile.drag/mass);
  return closing-remaining;
}

export class StreetImpacts {
  #world;
  constructor(world){
    this.now=0;
    this.#world=world;
    this.down=new Map();
    this.targets=new Map();
    this.poles=new Map();
  }
  register(solid){
    const kind=solid.breakaway || (typeof solid.id==='string' && solid.id.startsWith('signal:') ? 'signal' : null);
    if(!kind)return;
    const key=solid.mountId??solid.id;
    const target=this.targets.get(key)??{kind,parts:[],key,panel:solid.panel};
    target.parts.push(solid);
    this.targets.set(key,target);
    // These two classes are in the walking grid but absent from the shared
    // vehicle grid. Only index their small footprints for the driving solver.
    if(kind!=='sign' && kind!=='signal')return;
    const x=Math.floor((solid.minX+solid.maxX)/80),z=Math.floor((solid.minZ+solid.maxZ)/80);
    const cell=x*65536+z;
    let posts=this.poles.get(cell);
    if(!posts)this.poles.set(cell,posts=[]);
    posts.push(solid);
  }
  addPoles(found,car,r){
    r+=.15;
    for(let x=Math.floor((car.x-r)/40);x<=Math.floor((car.x+r)/40);x++)
      for(let z=Math.floor((car.z-r)/40);z<=Math.floor((car.z+r)/40);z++){
        const posts=this.poles.get(x*65536+z);
        if(posts)for(const pole of posts)found.add(pole);
      }
  }
  release(car,solid,hit,relativeMass){
    const key=solid.mountId??solid.id;
    const target=this.targets.get(key);
    if(!target || this.down.has(key) || !(hit.depth>0))return false;
    const nx=hit.x/hit.depth,nz=hit.z/hit.depth;
    const closing=-(nx*car.vx+nz*car.vz);
    const loss=breakawayLoss(target.kind,closing,relativeMass);
    if(loss===null)return false;
    const x=(solid.minX+solid.maxX)/2,z=(solid.minZ+solid.maxZ)/2;
    this.down.set(key,{kind:target.kind,panel:target.panel,at:this.now,x,z,dx:-nx,dz:-nz,closing});
    for(const part of target.parts)this.#world.removeFromCells(part);
    hit.point={x,z};
    hit.kind=target.kind;
    hit.breakawayLoss=loss;
    return true;
  }
}
