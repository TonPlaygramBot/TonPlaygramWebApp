// Offline. A paired sign is only meaningful at an actual two-name junction.
// Other plates follow the individual street, including pedestrian streets.
import {planJunctionNames} from './junctionNameCore.mjs';
import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const block=value=>value==='private'||value==='no';
export function namedPublicWay(r) {
  const tags=r.tags??{};
  return !!r.name?.trim() && !r.bridge && !r.tunnel &&
    !block(r.access??tags.access) && !(r.walk?block(r.foot??tags.foot):block(r.motorVehicle??tags.motor_vehicle)) &&
    !['motorway','motorway_link','trunk_link'].includes(r.highway??tags.highway) &&
    +(r.layer??tags.layer??0)===0 && tags.covered!=='yes' && !tags.indoor &&
    Number.isFinite(r.w) && r.w>0;
}

function approach(r,index) {
  const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
  if (len<.3) return null;
  const name=r.name;
  return {r,index,len,name,ux:dx/len,uz:dz/len,yaw:+Math.atan2(-dz,dx).toFixed(5)};
}

export function planStreetNames(roads,pairs,fixtures,clear) {
  const byName=new Map(),out=[],occupied=new Map();
  const reserved=spatialIndex(fixtures,p=>[p.x,p.z,p.x,p.z]);
  const spots=new Map(),key=(x,z)=>x+' '+z;
  const add=(row,existing=false)=>{
    const [,x,z,first,second]=row;
    const tag=key(Math.floor(x/24),Math.floor(z/24));
    if (!spots.has(tag)) spots.set(tag,[]);
    spots.get(tag).push({x,z});
    for (const name of [first,second]) {
      if (!name) continue;
      if (!occupied.has(name)) occupied.set(name,[]);
      occupied.get(name).push({x,z});
    }
    if(!existing)out.push(row);
  };
  function available(p,distance) {
    const i=Math.floor(p.x/24),j=Math.floor(p.z/24);
    for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)
      if(spots.get(key(x,z))?.some(q=>gap(p,q)<distance))return false;
    return !reserved(p.x,p.z,5).some(q=>gap(p,q)<q.pad);
  }
  const repeated=(name,p,radius)=>occupied.get(name)?.some(q=>gap(p,q)<radius);
  for (const row of pairs)add(row,true);
  // Replace the legacy per-mode samples. Keep all earlier signed corners.
  const more=planJunctionNames(roads,(x,z)=>available({x,z},24)&&clear(x,z),[]);
  for (const s of more) {
    if(s.names.some(n=>repeated(n,s,125)))continue;
    add([s.id,s.x,s.z,...s.names,...s.angles]);
  }
  roads.forEach((r,index)=>{
    if(!namedPublicWay(r))return;
    const item=approach(r,index);
    if (!item) return;
    if(!byName.has(item.name))byName.set(item.name,[]);
    byName.get(item.name).push(item);
  });
  // Give short lanes first pick, then fill intervals along longer streets.
  const groups=[...byName.values()].sort((a,b)=>a.length-b.length);
  for(const group of groups)group.sort((a,b)=>b.len-a.len);
  function tryPlate(segment,tight,interval=145,target=null) {
    const {r,index,len,name,ux,uz,yaw}=segment;
    const d=Math.min(.5,8/len);
    const along=target?[]:len>=23?[d,1-d,.5]:tight?[.5,.16,.84]:[.5];
    // Some long source ways have no intermediate vertex.
    if(target) {
      const dot=(target.x-r.a[0])*ux+(target.z-r.a[1])*uz;
      const start=Math.min(len,Math.max(0,dot));
      along.push(start/len);
      for(let at=.65;at<94;at+=.65){
        if(start+at<len)along.push((start+at)/len);
        if(start-at>0)along.push((start-at)/len);
      }
    }else for(let at=66;at<len-32;at+=66)along.push(at/len);
    for (const f of along) {
      const cx=r.a[0]+ux*len*f,cz=r.a[1]+uz*len*f;
      if (repeated(name,{x:cx,z:cz},interval-1))continue;
      if(target&&Math.hypot(cx-target.x,cz-target.z)>90+r.w/2+2.22)continue;
      for (const extra of target?[1.4,.84,1.93,.46,2.22]:tight?[.46,1.05,2.22]:[1.91,1.4]) {
        for (const side of [-1,1]) {
          const offset=side*(r.w/2+extra);
          const x=+(cx+uz*offset).toFixed(2),z=+(cz-ux*offset).toFixed(2);
          if(target&&gap(target,{x,z})>=90)continue;
          if(repeated(name,{x,z},interval)||!available({x,z},tight?6:16))continue;
          if(tight) {
            // Narrow pavements need an oriented envelope. Sample the full
            // 2.094 x .136 m blade at intervals under 26 cm, plus its post.
            let safe=true;
            for(let i=0;i<=8;i++){
              const u=(i-4)*.26;
              if(!clear(x+ux*u,z+uz*u,.23)){safe=false;break;}
            }
            if(!safe)continue;
          }else if(!clear(x,z)||!clear(x-ux*1.04,z-uz*1.04,.23)||!clear(x+ux*1.04,z+uz*1.04,.23))continue;
          // A long source edge can carry several distinct mounts.
          add(['way:'+index+':'+Math.round(f*len*100),x,z,name,'',yaw,0]);
          return true;
        }
      }
    }
    return false;
  }
  for(const group of groups) {
    if(occupied.has(group[0].name))continue;
    if(!group.some(s=>tryPlate(s,false)))group.some(s=>tryPlate(s,true));
  }
  for(const group of groups)for(const s of group)tryPlate(s,false);
  // Work outwards from the most remote pieces first, including detached
  // stretches with the same name. Avoid putting a sign on every OSM fragment.
  const far=[];
  for(const group of groups)for(const s of group){
    const {r,name}=s;
    const mid={x:(r.a[0]+r.b[0])/2,z:(r.a[1]+r.b[1])/2};
    const distance=Math.min(...(occupied.get(name)??[]).map(p=>gap(mid,p)));
    if(distance>90)far.push({s,mid,distance});
  }
  far.sort((a,b)=>b.distance-a.distance);
  for(const {s,mid} of far){
    if(repeated(s.name,mid,90))continue;
    if(!tryPlate(s,false,87))tryPlate(s,true,87);
  }
  // A crowded junction or bridge approach can leave no space on the
  // original short edge. Look along the same named street for a nearby
  // verge. Keep the full clearance check even for the last isolated gaps.
  for(const {s,mid} of far){
    if(repeated(s.name,mid,90))continue;
    const distance=q=>{
      const dx=mid.x-q.r.a[0],dz=mid.z-q.r.a[1];
      const t=Math.min(q.len,Math.max(0,dx*q.ux+dz*q.uz));
      return Math.hypot(dx-t*q.ux,dz-t*q.uz);
    };
    const local=byName.get(s.name).filter(q=>distance(q)<90+q.r.w/2+2.22);
    local.sort((a,b)=>distance(a)-distance(b));
    local.some(q=>tryPlate(q,true,60,mid));
  }
  return out;
}
