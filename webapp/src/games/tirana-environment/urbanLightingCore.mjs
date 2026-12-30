import {insideRing} from './surfaceCore.mjs';

// The municipality identifies these corridors as LED-served. This validates
// the presence of lighting, not exact pole spacing or the luminaire model.
// Tirana Ecën, p.29: https://tirana.al/uploads/2024/4/20240417132657_2024-04-tirana-ecen-walking-tirana-policy_compressed.pdf#page=29
const municipalLedRoads = new Set(['hoxha tahsin','hoxha tahsim','bardhyl','luigj gurakuqi']);
function isConfirmedLitRoad(r) {
  const lit=r.lit??r.tags?.lit;
  if(lit===false||lit==='no')return false;
  if(lit===true||lit==='yes'||lit==='24/7')return true;
  const name=(r.name??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/^rruga\s+/, '');
  return municipalLedRoads.has(name);
}

// BBB2021 2023-05-31 (Wikimedia, visual reference only). The radial crown is
// specific to the immediately photographed Lana crossing, not all of Tirana.
export function tiranaLampStyle(name,x,z,origin) {
  if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite))return 'street-arm';
  const road=typeof name==='string'?name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase():'';
  if(!road.includes('deshmoret e kombit'))return 'street-arm';
  const [lat,lon]=origin;
  const cx=(19.819561-lon)*111320*Math.cos(lat*Math.PI/180),cz=(lat-41.322815)*111320;
  return Math.hypot(x-cx,z-cz)<=65?'lana-boulevard-crown':'street-arm';
}

// Estimated spacing on recorded public carriageways, not a surveyed inventory.
export function streetLampPlacements(world) {
  const size=80,bins=new Map(),occupied=new Map(),out=[];
  const key=(x,z)=>`${Math.floor(x/size)}:${Math.floor(z/size)}`;
  for(const b of world.buildings||[]){
    const xs=b.p.map(p=>p[0]),zs=b.p.map(p=>p[1]);
    for(let x=Math.floor(Math.min(...xs)/size);x<=Math.floor(Math.max(...xs)/size);x++)
      for(let z=Math.floor(Math.min(...zs)/size);z<=Math.floor(Math.max(...zs)/size);z++){
        const k=`${x}:${z}`;if(!bins.has(k))bins.set(k,[]);bins.get(k).push(b);
      }
  }
  const acceptable=r=> !r.walk&&!r.cycle&&!r.tunnel&&!['no','private'].includes(r.access)&&
    (r.lit??r.tags?.lit)!=='no'&&(r.lit??r.tags?.lit)!==false;
  const add=(r,dx,dz,len,d,side,spacing)=>{
      const yaw=Math.atan2(dx,dz),nx=dz/len,nz=-dx/len;
      const x=r.a[0]+dx*d/len+nx*side*(r.w/2+1.45),z=r.a[1]+dz*d/len+nz*side*(r.w/2+1.45);
      if((bins.get(key(x,z))||[]).some(b=>insideRing([x,z],b.p)))return false;
      let close=false;
      for(let gx=Math.floor(x/size)-1;gx<=Math.floor(x/size)+1;gx++)for(let gz=Math.floor(z/size)-1;gz<=Math.floor(z/size)+1;gz++)
        if((occupied.get(`${gx}:${gz}`)||[]).some(p=>Math.hypot(p.x-x,p.z-z)<spacing))close=true;
      if(close)return false;
      const style=tiranaLampStyle(r.name,x,z,world.origin);
      const p={x,z,yaw:yaw+(side>0?Math.PI:0),height:style==='lana-boulevard-crown'?9.4:6.4,road:r.name||'',style};
      const k=key(x,z);if(!occupied.has(k))occupied.set(k,[]);occupied.get(k).push(p);out.push(p);
      return true;
  };
  const roads=world.roads||[];
  // Keep all pre-existing long-segment placements ahead of the infill.
  for(const r of roads){
    if(!acceptable(r)||r.w<5)continue;
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
    if(len<24)continue;
    for(let d=14,i=0;d<len-7;d+=26,i++)add(r,dx,dz,len,d,i%2?-1:1,23);
  }
  // Imported streets split at driveways and joins can have no long segment.
  // Infill those gaps only where street illumination itself is documented.
  for(const r of roads){
    if(!acceptable(r)||r.w<4||r.bridge||r.layer||!isConfirmedLitRoad(r))continue;
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
    if(len<5||len>=24)continue;
    if(!add(r,dx,dz,len,len/2,1,23))add(r,dx,dz,len,len/2,-1,23);
  }
  return out;
}
export function largeBuildingAprons(world,pad=3) {
  const rings=[];
  for(const b of world.buildings||[]){
    if(b.minHeight>0||b.minY>0||b.tags?.building==='construction')continue;
    const area=b.p.reduce((s,p,i)=>{const q=b.p[(i+1)%b.p.length];return s+p[0]*q[1]-q[0]*p[1];},0)/2;
    if(!area||b.h<18&&Math.abs(area)<350)continue;
    // Offset toward the outside only. At re-entrant corners the paving
    // partition also subtracts the footprint and any earlier strips.
    const outward=area>0?-pad:pad;
    for(let i=0;i<b.p.length;i++){
      const a=b.p[i],c=b.p[(i+1)%b.p.length],dx=c[0]-a[0],dz=c[1]-a[1],length=Math.hypot(dx,dz);if(length<.1)continue;
      const nx=-dz/length*outward,nz=dx/length*outward;
      rings.push([[a[0]+nx,a[1]+nz],[c[0]+nx,c[1]+nz],c,a]);
    }
  }
  return rings;
}
export function urbanLightLevel(environment,kind='street') {
  const dark=Math.max(environment.night||0,(1-(environment.daylight??1))*.8);
  const hour=environment.hour??12;
  if(kind==='business')return dark*(hour>=6&&hour<23?1:.16);
  if(kind==='apartment')return dark*(hour<5?.28:1);
  // Earlier, gradual switch-on beneath heavy cloud. Other modes and the
  // independent apartment / shop schedules retain the original envelope.
  return Math.max(dark,environment.streetLight??0);
}

// Improve useful reach of the same fixed light pool. Fixture and shadow counts stay unchanged.
export const URBAN_NIGHT_LAMPS=Object.freeze({streetRange:30,streetIntensity:320,shopRange:12,shopIntensity:46});

// Avoid a bright lamp jumping to a distant fixture when the fixed light pool
// changes membership. Fixtures outside the useful local range cost no light.
export function localLampStrength(distance) {
  if(!Number.isFinite(distance)||distance>=48)return 0;
  const t=Math.max(0,Math.min(1,(distance-24)/24));
  return 1-t*t*(3-2*t);
}
