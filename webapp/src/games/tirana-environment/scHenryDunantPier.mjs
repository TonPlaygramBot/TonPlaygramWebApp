import * as T from 'three';

// © OpenStreetMap contributors (ODbL-1.0). Closed way/668630372 v3. First
// point not duplicated. Source timestamps and credits are in the companion note.
export const SC_HENRY_DUNANT_RING = Object.freeze([
 [41.3107462,19.8128805],[41.3107804,19.8128413],[41.3109409,19.8130894],
 [41.3109104,19.8131244],[41.3108827,19.8131562],[41.3107221,19.812908]
].map(Object.freeze));
export const SC_HENRY_DUNANT_SOURCE = 'https://www.openstreetmap.org/way/668630372';
const ORIGIN = [41.3275,19.8188];

export function scHenryDunantFootprint(origin=ORIGIN){
 if(origin?.[0]!==ORIGIN[0]||origin?.[1]!==ORIGIN[1])return [];
 const [lat,lon]=origin, xScale=111320*Math.cos(lat*Math.PI/180);
 return SC_HENRY_DUNANT_RING.map(([a,b])=>[(b-lon)*xScale,(lat-a)*111320]);
}

const clip=(points,offset,side)=>{
 const out=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],da=(a[1]-offset)*side,db=(b[1]-offset)*side;
  if(da>=0)out.push(a);
  if((da>=0)!==(db>=0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,offset]);}
 }
 return out;
};
const shade = (i)=>.82 + .18*((i*73+21)%97)/96;

/** Standalone original exterior visual. No mounting, collision, or copying of
 * imagery; the candidate is not walkable. Render dimensions are estimates.
 * Art intentionally omits railings, fixtures, and unmapped refinements. */
export function createScHenryDunantPier(origin=ORIGIN){
 const ring=scHenryDunantFootprint(origin);
 if(ring.length!==6)return null;
 const center=ring.reduce(([x,z],[u,v])=>[x+u/ring.length,z+v/ring.length],[0,0]);
 const local=ring.map(([x,z])=>[x-center[0],z-center[1]]);
 const [a,b]=[local[1],local[2]], len=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const u=(b[0]-a[0])/len,v=(b[1]-a[1])/len;
 const uv=local.map(([x,z])=>[u*x+v*z,u*z-v*x]);
 const bottom=.02, top=.32;
 const root=new T.Group();
 root.name='Parku i Madh · Moli Henry Dunant exterior visual';
 root.position.set(center[0],0,center[1]);
 root.userData={source:SC_HENRY_DUNANT_SOURCE,footprint:'OSM exact',height:'Authored deck above current render-only lake datum',walkability:'Not added; no physics change'};
 const material=(color,roughness=.96)=>new T.MeshStandardMaterial({color,roughness});
 const surface=new T.Shape(local.map(([x,z])=>new T.Vector2(x,-z)));
 const edge=new T.ExtrudeGeometry(surface,{depth:top-bottom,bevelEnabled:false,steps:1}).rotateX(-Math.PI/2).translate(0,bottom,0);
 const edgeMesh=new T.Mesh(edge,material(0x8c8471));edgeMesh.receiveShadow=true;root.add(edgeMesh);
 const pos=[], colors=[];
 const low=Math.floor(Math.min(...uv.map(p=>p[1]))/.19),high=Math.ceil(Math.max(...uv.map(p=>p[1]))/.19);
 for(let i=low;i<high;i++){
  const p=clip(clip(uv,i*.19+.003,1),(i+1)*.19-.003,-1);
  if(p.length<3)continue;
  const c=new T.Color(0xae8960).multiplyScalar(shade(i-low));
  for(const f of T.ShapeUtils.triangulateShape(p.map(q=>new T.Vector2(...q)),[])){
   let [p0,p1,p2]=f.map(j=>p[j]);
   const area=(p1[0]-p0[0])*(p2[1]-p0[1])-(p1[1]-p0[1])*(p2[0]-p0[0]);
   if(Math.abs(area)<1e-9)continue;
   if(area>0)[p1,p2]=[p2,p1];
   for(const [x,z] of [p0,p1,p2]){pos.push(u*x-v*z,top+.004,v*x+u*z);colors.push(c.r,c.g,c.b);}
  }
 }
 const planks=new T.BufferGeometry();
 planks.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 planks.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 planks.computeVertexNormals();
 const deck=new T.Mesh(planks,new T.MeshStandardMaterial({vertexColors:true,roughness:.83}));
 deck.receiveShadow=true;root.add(deck);
 return root;
}
