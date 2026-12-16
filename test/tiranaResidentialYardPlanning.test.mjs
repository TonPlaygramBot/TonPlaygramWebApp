import test from 'node:test';
import assert from 'node:assert/strict';
import {compileYards} from '../webapp/scripts/compile-tirana-residential-yards.mjs';
import {WORLD as streets} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {REVIEWED_ROOF_SITES} from '../webapp/src/games/tirana-city-source/reviewedRoofSites.mjs';
import {BUSINESS_SIGN_BUILDING_IDS} from '../webapp/src/games/tirana-city-source/businessSignRegistry.mjs';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {hash,spatialIndex,bounds} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {wallWorldMask,wallSegmentDistance} from '../webapp/src/games/tirana-environment/perimeterWallCore.mjs';
import {planResidentialYards} from '../webapp/src/games/tirana-environment/yardPlan.mjs';
import {RESIDENTIAL_YARD_ROWS as rows, RESIDENTIAL_YARD_STATS as stats}
  from '../webapp/src/games/tirana-environment/residentialYardData.mjs';

const home={id:'test',p:[[0,0],[12,0],[12,9],[0,9]],h:6.4,tags:{building:'house'}};
const street={highway:'residential',a:[-40,-14],b:[40,-14],w:5,name:'Sample'};
const plan=(buildings=[home],roads=[street],options={})=>planResidentialYards({buildings,roads},options).plots;

test('a complete yard is preferred and only the frontage survives a tight side lane',()=>{
  const [yard]=plan();
  assert.equal(yard.partial,false);
  assert.ok(yard.p[0][1]<-3 && yard.p[0][0]<-2);
  assert.deepEqual(yard.access[1],[6,-14]);
  assert.equal(yard.path[0],0);
  assert.ok(yard.path[1]<-4.9 && yard.path[1]>-5.1);
  const pavement={a:[-15,-9],b:[25,-9],w:1,walk:true};
  const [crossed]=plan([home],[street,pavement]);
  assert.ok(crossed.path[1]<-3.8 && crossed.path[1]>-4);
  const lane={a:[-1.7,-10],b:[-1.7,30],w:1.2,walk:true};
  const [front]=plan([home],[street,lane]);
  assert.ok(front.partial);
  assert.ok(front.p[0][0]>0 && front.p[1][0]<12);
  assert.ok(front.p[2][1]-front.p[0][1]>=1.11);
  const crossing={a:[2,-1],b:[2,6],w:1.8,walk:true};
  assert.deepEqual(plan([home],[street,crossing]),[]);
  assert.deepEqual(plan([home],[street],{segments:[{a:[-6,-8],b:[20,-8],pad:.8}]}),[]);
  assert.deepEqual(plan([home],[street],{areas:[[[-20,-13],[14,-13],[14,12],[-20,12]]]}),[]);
});

test('nearby shops, apartment towers, named buildings and protected hosts are excluded',()=>{
  for(const attrs of [{tags:{building:'house',shop:'yes'}},{tags:{building:'apartments'}},
    {name:'Museum'},{h:15},{part:true},{special:'library'},{tags:{building:'yes',amenity:'clinic'}}]){
    assert.deepEqual(plan([{...home,...attrs}]),[]);
  }
  assert.deepEqual(plan([home],[street],{excludedIds:new Set([home.id])}),[]);
  assert.deepEqual(plan([{...home,tags:{building:'yes'}}],[{...street,highway:'tertiary'}]),[]);
  const next={...home,id:'next',p:home.p.map(([x,z])=>[x+16,z])};
  assert.deepEqual(plan([home,next]),plan([next,home]));
});

test('the packed city matches the offline planner, including real gate approaches',()=>{
  const compiled=compileYards();
  assert.deepEqual(compiled.stats,stats);
  assert.ok(stats.fullYards>2500 && stats.frontOnly>750 && stats.kmCells>50);
  const bySeed=new Map();
  for(const b of streets.buildings){
    const key=hash(b.id);
    bySeed.set(key,bySeed.has(key)?null:b);
  }
  const shops=new Set([...BUSINESS_SIGN_BUILDING_IDS,...NEIGHBOURHOOD.storefronts.map(s=>s.buildingId)]);
  let n=0;
  const seen=new Set();
  const nearby=spatialIndex(streets.roads.filter(r=>!r.tunnel && r.w>0),r=>bounds([r.a,r.b]),36);
  const aprons=[];
  for(const {p,partial,access,path,height,style,gateWidth,seed} of compiled.plots) {
    const b=bySeed.get(seed);
    assert.ok(b && !shops.has(b.id) && !seen.has(seed));
    seen.add(seed);
    assert.ok(gateWidth>=3.1 && gateWidth<=3.6 && style>=0 && style<4);
    for(let i=0;i<(partial?1:4);i++){
      const a=p[i],end=p[(i+1)%4];
      assert.deepEqual(rows[n++],[...a,...end,height,style,i?0:gateWidth,seed,...(i?[0,0]:path)]);
      const dx=end[0]-a[0], dz=end[1]-a[1], len=Math.hypot(dx,dz);
      const inward=([x,z])=>((z-a[1])*dx-(x-a[0])*dz)/len;
      assert.ok(b.p.every(q=>inward(q)>(i?1.1:1.5)));
      if(!i) assert.ok(inward(access[1])<0);
    }
    if (path.some(Boolean)) {
      const a=access[0], b=a.map((v,i)=>v+path[i]);
      for (const r of nearby(...a,60)) {
        assert.ok(wallSegmentDistance(a,b,r.a,r.b)>=r.w/2+(r.walk?0:1.9)+.25+.525);
      }
      aprons.push({a,b});
    }
  }
  assert.equal(aprons.length,stats.approaches);
  const near=spatialIndex(aprons,({a,b})=>bounds([a,b]),24);
  for(const apron of aprons)for(const other of near(...apron.a,40)) {
    if(apron!==other) assert.ok(wallSegmentDistance(apron.a,apron.b,other.a,other.b)>1.05);
  }
  assert.equal(n,rows.length);
  assert.equal(n,4*stats.fullYards+stats.frontOnly);
  assert.equal(seen.size,stats.yards);
  for(const {id} of REVIEWED_ROOF_SITES)assert.ok(!seen.has(hash(id)),id+' has no confirmed residential use');
});

test('no new walls intersect one another, either map mask, or a closed racing ribbon',()=>{
  const segments=rows.map(([x,z,x1,z1,,,gate,seed,px,pz])=>({a:[x,z],b:[x1,z1],gate,seed,px,pz}));
  const near=spatialIndex(segments,({a,b})=>bounds([a,b]),24);
  const clear=[wallWorldMask(streets),wallWorldMask(racing)];
  for (const {a,b,seed} of segments) {
    assert.ok(clear.every(check=>check(a,b,.36)));
    for(const other of near((a[0]+b[0])/2,(a[1]+b[1])/2,17)){
      if(other.seed!==seed)assert.ok(wallSegmentDistance(a,b,other.a,other.b)>.89);
    }
  }
  assert.equal(stats.routes,TRACKS.length);
  for(const {id} of TRACKS) {
    const track=makeTrack(id), exclude=ribbonExclusion(track);
    const [x,z,r,t]=track.bounds;
    for (const {a,b,gate,px,pz} of segments) {
      if(Math.max(a[0],b[0])<x-60 || Math.min(a[0],b[0])>r+60 ||
          Math.max(a[1],b[1])<z-60 || Math.min(a[1],b[1])>t+60) continue;
      const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.ceil(Math.hypot(dx,dz)/.65);
      for(let i=0;i<=n;i++) assert.ok(!exclude(a[0]+dx*i/n,a[1]+dz*i/n,gate?1.36:.7),id);
      const steps=Math.ceil(Math.hypot(px,pz));
      if(steps) for(let i=0;i<=steps;i++) {
        assert.ok(!exclude(a[0]+dx/2+px*i/steps,a[1]+dz/2+pz*i/steps,1.03),id);
      }
    }
  }
});
