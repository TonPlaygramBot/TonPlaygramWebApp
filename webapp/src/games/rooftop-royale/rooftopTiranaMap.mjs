import * as T from 'three';

export const TIRANA_MAP_URL='/assets/tirana-streets/world.json';
export const TIRANA_MAP_CREDIT='© OpenStreetMap contributors · ODbL 1.0';
// Local spectator backdrop only. Sports pads are neither attached to real
// roofs nor used as geographic routes. This is deliberately not a city runtime.
const anchor={x:-437,z:677};
const limits={loX:-158,hiX:158,loZ:-76,hiZ:222};
const maxBuildings=520,maxRoads=1350;
const point=q=>Array.isArray(q)&&Number.isFinite(q[0])&&Number.isFinite(q[1]);
const toLocal=([x,z])=>[x-anchor.x,z-anchor.z];
const range=p=>{
  let loX=Infinity,loZ=Infinity,hiX=-Infinity,hiZ=-Infinity;
  for(const [x,z] of p){loX=Math.min(loX,x);loZ=Math.min(loZ,z);hiX=Math.max(hiX,x);hiZ=Math.max(hiZ,z);}
  return {loX,loZ,hiX,hiZ};
};
const intersects=(a,b)=>a.loX<=b.hiX&&a.hiX>=b.loX&&a.loZ<=b.hiZ&&a.hiZ>=b.loZ;
const dist=b=>Math.hypot((b.loX+b.hiX)/2,(b.loZ+b.hiZ)/2-54);
const area=p=>p.reduce((v,a,i)=>v+a[0]*p[(i+1)%p.length][1]-a[1]*p[(i+1)%p.length][0],0)/2;
function cleanRing(value){
  if(!Array.isArray(value)||value.length<3||value.length>96||!value.every(point))return [];
  const p=value.map(toLocal).filter((item,i,a)=>i===0||item[0]!==a[i-1][0]||item[1]!==a[i-1][1]);
  if(p.length>3&&p.at(-1)[0]===p[0][0]&&p.at(-1)[1]===p[0][1])p.pop();
  return p.length>=3&&Math.abs(area(p))>.2?p:[];
}
export function planTiranaBackdrop(source){
  if(!Array.isArray(source?.buildings)||!Array.isArray(source?.roads)||
     !String(source.attribution).includes('OpenStreetMap'))throw Error('Tirana map data was unavailable');
  let buildings=source.buildings.flatMap(row=>{
    const p=cleanRing(row.p);if(!p.length||!Number.isFinite(row.h)||row.h<=0)return [];
    const bounds=range(p);
    return intersects(bounds,limits)?[{id:String(row.id),p,h:row.h,bounds}]:[];
  });
  buildings.sort((a,b)=>dist(a.bounds)-dist(b.bounds));
  buildings=buildings.slice(0,maxBuildings);
  const roads=source.roads.flatMap(row=>{
    if(!point(row.a)||!point(row.b)||!Number.isFinite(row.w)||row.w<1||row.tunnel)return [];
    const a=toLocal(row.a),b=toLocal(row.b),bounds=range([a,b]);
    return intersects(bounds,limits)&&Math.hypot(b[0]-a[0],b[1]-a[1])>.16?[{a,b,w:row.w,walk:!!row.walk,bridge:!!row.bridge,bounds}]:[];
  }).sort((a,b)=>dist(a.bounds)-dist(b.bounds)).slice(0,maxRoads);
  if(buildings.length<20||roads.length<15)throw Error('Tirana map scenery was incomplete');
  const clear={loX:-12,hiX:12,loZ:-15,hiZ:114};
  const maxAtPads=Math.max(17,...buildings.filter(b=>intersects(b.bounds,clear)).map(b=>b.h));
  return {buildings,roads,groundY:-maxAtPads-7};
}

const façades=['#b5aa9e','#a5927e','#b7adab','#b59b8d','#9fa3ab','#aaaeb8'];
const makeColor=s=>new T.Color(s);
const palette=façades.map(makeColor);
const roof=makeColor('#5c666f'),warm=makeColor('#947264'),street=makeColor('#495260'),walk=makeColor('#898379');
const c=new T.Color();
function tileFor(b){
  return Math.floor(((b.loX+b.hiX)/2)/62)+':'+Math.floor(((b.loZ+b.hiZ)/2)/62);
}
function addTri(bucket,a,b,d,color){
  for(const p of [a,b,d]){bucket.xyz.push(...p);bucket.rgb.push(color.r,color.g,color.b);}
}
function bucket(tiles,key){
  if(!tiles.has(key))tiles.set(key,{xyz:[],rgb:[]});return tiles.get(key);
}
export function buildTiranaBackdrop(source){
  const {buildings,roads,groundY}=planTiranaBackdrop(source);
  const layer=new T.Group();layer.name='Tirana 27 central map – visual backdrop only';
  const geometryMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.98,side:T.DoubleSide});
  const roadMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const patches=new Map(),streets=new Map();
  for(const row of buildings){
    const p=row.p,out=bucket(patches,tileFor(row.bounds)),height=groundY+row.h;
    const index=[...row.id].reduce((a,ch)=>a+ch.charCodeAt(0),0);
    const wall=palette[index%palette.length];
    const top=row.h>10?roof:warm;
    for(const f of T.ShapeUtils.triangulateShape(p.map(v=>new T.Vector2(...v)),[])){
      addTri(out,...f.map(i=>[p[i][0],height,p[i][1]]),top);
    }
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length],p0=[a[0],groundY,a[1]],p1=[b[0],groundY,b[1]],p2=[b[0],height,b[1]],p3=[a[0],height,a[1]];
      c.copy(wall).multiplyScalar(.86+.10*(i%3));
      addTri(out,p0,p1,p2,c);addTri(out,p0,p2,p3,c);
    }
  }
  for(const row of roads){
    const {a,b,w}=row,dx=b[0]-a[0],dz=b[1]-a[1],f=w*.5/Math.hypot(dx,dz),x=-dz*f,z=dx*f;
    const y=groundY+(row.bridge?.39:row.walk?.023:.014);
    const [p,q,r,s]=[[a[0]+x,y,a[1]+z],[a[0]-x,y,a[1]-z],[b[0]-x,y,b[1]-z],[b[0]+x,y,b[1]+z]];
    const out=bucket(streets,tileFor(row.bounds)),color=row.walk?walk:street;
    addTri(out,p,q,r,color);addTri(out,p,r,s,color);
  }
  for(const [tiles,material] of [[patches,geometryMaterial],[streets,roadMaterial]]){
    for(const out of tiles.values()){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(out.xyz,3));geo.setAttribute('color',new T.Float32BufferAttribute(out.rgb,3));
      if(material===geometryMaterial)geo.computeVertexNormals();
      geo.computeBoundingSphere();layer.add(new T.Mesh(geo,material));
    }
  }
  const base=new T.Mesh(new T.PlaneGeometry(470,462),new T.MeshStandardMaterial({color:'#76776e',roughness:1}));
  base.rotation.x=-Math.PI/2;base.position.set(0,groundY-.027,62);layer.add(base);
  layer.userData.mapEvidence={source:TIRANA_MAP_URL,buildings:buildings.length,roads:roads.length,tiles:layer.children.length};
  return layer;
}
