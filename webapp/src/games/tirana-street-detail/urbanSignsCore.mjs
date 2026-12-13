// OSM ways run from the first node to the last. The city's x,z plane is
// east,south, so the right kerb is (-dz,+dx) in the direction of travel.
const id=v=>String(v).split('/').at(-1);
const eligible=(r,t)=>!r.bridge&&!r.walk&&!r.tunnel&&!r.cycle&&r.w>=3&&r.w<=15&&
 Number(r.layer??t.layer??0)===0&&!t.junction&&t.area!=='yes'&&t.covered!=='yes'&&
 !['private','no'].includes(t.access)&&!['private','no'].includes(t.motor_vehicle)&&
 ['residential','secondary','tertiary','primary','unclassified','living_street'].includes(t.highway);
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const round=n=>+n.toFixed(2);
const zebra=t=>t.highway==='crossing'&&!['unmarked','no','informal','traffic_signals'].includes(t.crossing)&&
 t['crossing:markings']!=='no'&&(t.crossing_ref==='zebra'||t.crossing==='zebra'||t['crossing:markings']==='zebra');
export function planUrbanSigns(roads,archive,existing,clear){
 const ways=new Map(),tags=new Map(),joints=new Map();
 for(const e of archive){
  if(e.type==='node'&&(e.tags?.highway||e.tags?.traffic_sign))tags.set(id(e.id),e.tags);
  if(e.type==='way'&&e.tags?.highway)ways.set(id(e.id),e);
 }
 for(const r of roads){
  if(r.walk||r.cycle||r.nodeA==null||r.nodeB==null)continue;
  const source=ways.get(id(r.way)),a=id(r.nodeA),b=id(r.nodeB),t=source?.tags;
  if(!source||!eligible(r,t))continue;
  const ia=source.nodes.indexOf(+a),ib=source.nodes.indexOf(+b);
  if(ia<0||ib<0||Math.abs(ia-ib)!==1)continue;
  for(const [node,from,to,forward] of [[a,r.a,r.b,ib>ia],[b,r.b,r.a,ia>ib]]){
   if(!joints.has(node))joints.set(node,[]);
   const d=Math.hypot(to[0]-from[0],to[1]-from[1]);
   if(d<.05)continue;
   const one=t.oneway==='yes'||t.oneway==='-1';
   joints.get(node).push({way:source.id,from,length:d,dx:(to[0]-from[0])/d,dz:(to[1]-from[1])/d,
    width:r.w,forward,one,out:one&&(t.oneway==='yes'?forward:!forward)});
  }
 }
 const result=[],locations=new Set();
 const add=(node,arm,kind,along,travel)=>{
  const {from,dx,dz,width,way,length}=arm;
  const key=kind+':'+node+':'+way+':'+Number(arm.forward);
  if(locations.has(key))return;
  const yaw=+Math.atan2(-dx*travel,-dz*travel).toFixed(6);
  for(const shift of along){
   if(shift>length-.35)continue;
   for(const margin of [1.08,1.5,.79]){
    const off=travel*(width/2+margin);
    const x=round(from[0]+shift*dx-dz*off),z=round(from[1]+shift*dz+dx*off);
    if(result.some(p=>Math.hypot(x-p[1],z-p[2])<(kind==='oneway'&&p[3]===kind?24:3.2))||!clear(x,z,kind))continue;
    result.push([key,x,z,kind,yaw]);
    locations.add(key);
    return;
   }
  }
 };
 for(const [node,arms] of joints){
  if(arms.length!==2||!same(arms[0].from,arms[1].from))continue;
  const [a,b]=arms,t=tags.get(node);
  if(!t||a.dx*b.dx+a.dz*b.dz>-.91||existing.has('node/'+node))continue;
  if(zebra(t)){
   for(const arm of arms)if(!arm.out)add(node,arm,'crossing',[3,3.8,2.45,4.7],-1);
  }else if(a.way===b.way&&['forward','backward'].includes(t.direction)){
   const kind=['stop','give_way'].includes(t.highway)?t.highway:
    t.traffic_sign==='maxspeed'&&/^[2-9]0$/.test(t.maxspeed)?'speed'+t.maxspeed:null;
   const arm=arms.find(r=>r.forward===(t.direction==='backward'));
   if(kind&&arm&&!arm.out)add(node,arm,kind,[.55,1.2,2.1,3.25],-1);
  }
 }
 for(const [node,arms] of joints){
  if(arms.length<3||arms.length>4||arms.some(p=>!same(p.from,arms[0].from)))continue;
  for(const arm of arms){
   if(!arm.out||arm.width>10||arm.length<5||arms.some(a=>a!==arm&&a.way===arm.way))continue;
   if(!arms.some(p=>p!==arm&&!p.out&&Math.abs(p.dx*arm.dz-p.dz*arm.dx)>.64))continue;
   add(node,arm,'oneway',[4.5,5.5,6.5,7.5,8.5],1);
  }
 }
 return result;
}
