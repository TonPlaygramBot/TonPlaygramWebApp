import * as T from 'three';
import {CITY_GRID,cityAltitude} from '../tirana-east/cityTerrain.mjs';

// Both ordinary walk layers use the same relief shader. Their different
// triangulations must agree at terrain creases or the lower path can render
// through its detail surface. Split only the visually suspect flat faces.
const ERROR=.0015,EPS=1e-9;
// Slabs, backing and through-paths in the square are only 1 mm apart.
// Leave room for both adjoining interpolations and Float32 rounding.
const CONTACT_ERROR=.0002;
type Point={x:number;z:number;w:number[]};
const {x:originX,z:originZ,step}=CITY_GRID;
export const WALK_RELIEF_DIRECT_SPAN=step*7;
const mix=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,w:a.w.map((v,i)=>v+(b.w[i]-v)*t)});
function clip(poly:Point[],distance:(v:Point)=>number){
  if(!poly.length)return poly;
  const out:Point[]=[];let a=poly[poly.length-1],da=distance(a);
  for(const b of poly){const db=distance(b),ai=da>=-EPS,bi=db>=-EPS;
    if(ai!==bi&&Math.abs(da-db)>EPS)out.push(mix(a,b,Math.max(0,Math.min(1,da/(da-db)))));
    if(bi)out.push(b);
    a=b;da=db;
  }
  return out;
}
const area=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
function* piecesSteps(points:Point[],tolerance:number):Generator<void,Point[][]|undefined>{
  const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
  const minZ=Math.min(...points.map(p=>p.z)),maxZ=Math.max(...points.map(p=>p.z));
  const x0=Math.floor((minX-originX)/step),x1=Math.floor((maxX-originX)/step),z0=Math.floor((minZ-originZ)/step),z1=Math.floor((maxZ-originZ)/step);
  // Bound one clipping pass; the caller keeps the existing coarse subdivision for long polygons.
  if(x1-x0>8||z1-z0>8)return;
  const baseX=originX+x0*step,baseZ=originZ+z0*step;
  if(x0===x1&&z0===z1){const d=points.map(p=>p.x+p.z-baseX-baseZ-step);if(d.every(v=>v<=EPS)||d.every(v=>v>=-EPS))return;}
  const h=points.map(p=>cityAltitude(p.x,p.z)),out:Point[][]=[];
  let changed=false;
  let visited=0;
  for(let ix=x0;ix<=x1;ix++)for(let iz=z0;iz<=z1;iz++){
    if(visited>0&&visited%8===0)yield;
    visited++;
    const x=originX+ix*step,z=originZ+iz*step;
    const cell=clip(clip(clip(clip(points,p=>p.x-x),p=>x+step-p.x),p=>p.z-z),p=>z+step-p.z);
    for(const sign of [-1,1]){
      const part=clip(cell,p=>sign*(p.x+p.z-x-z-step));
      if(part.length<3)continue;
      for(let i=1;i<part.length-1;i++){
        const triangle=[part[0],part[i],part[i+1]];
        if(Math.abs(area(...triangle as [Point,Point,Point]))<EPS)continue;
        out.push(triangle);
        for(const p of triangle){const expected=p.w.reduce((s,w,i)=>s+w*h[i],0);if(Math.abs(cityAltitude(p.x,p.z)-expected)>tolerance)changed=true;}
      }
    }
  }
  return changed&&out.length?out:undefined;
}

/** Keep the original XZ coverage, local height, UV and material weights.
 * Preserve indexed/nonindexed input; never alter road or terrain meshes. */
export function* alignWalkReliefSteps(geometry:T.BufferGeometry,level:number,contactLevel?:number):Generator<void,T.BufferGeometry>{
  const position=geometry.getAttribute('position'),index=geometry.index;
  if(!position)return geometry;
  const attributes=Object.entries(geometry.attributes),count=index?.count??position.count;
  const changes=new Map<number,Point[][]>();
  for(let i=0;i<count;i+=3){
    if(i&&i%12===0)yield;
    const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);
    const contact=contactLevel!==undefined&&Math.abs(position.getY(ids[0])-contactLevel)<.00001;
    const height=contact?contactLevel:level;
    if(!ids.every(id=>Math.abs(position.getY(id)-height)<.00001))continue;
    const points=ids.map((id,j)=>({x:position.getX(id),z:position.getZ(id),w:[Number(j===0),Number(j===1),Number(j===2)]}));
    if(Math.abs(area(...points as [Point,Point,Point]))<EPS)continue;
    const parts=yield* piecesSteps(points,contact?CONTACT_ERROR:ERROR);if(parts)changes.set(i,parts);
  }
  if(!changes.size)return geometry;
  const values:number[][]=[],indices:number[]=[];
  for(const [,attr] of attributes){values.push(index?Array.from(attr.array):[]);yield;}
  for(let i=0;i<count;i+=3){
    if(i&&i%48===0)yield;
    const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j),parts=changes.get(i);
    if(!parts){if(index){indices.push(...ids);continue;}for(let j=0;j<3;j++)for(let a=0;a<attributes.length;a++){const attribute=attributes[a][1];for(let k=0;k<attribute.itemSize;k++)values[a].push(attribute.array[ids[j]*attribute.itemSize+k]);}continue;}
    for(const triangle of parts)for(const point of triangle){
      if(index)indices.push(values[0].length/attributes[0][1].itemSize);
      for(let a=0;a<attributes.length;a++){
        const [name,attribute]=attributes[a];
        for(let k=0;k<attribute.itemSize;k++){
          let v=point.w.reduce((s,w,j)=>s+w*attribute.array[ids[j]*attribute.itemSize+k],0);
          if(name==='position'){if(k===0)v=point.x;else if(k===2)v=point.z;}
          if(!(attribute.array instanceof Float32Array||attribute.array instanceof Float64Array))v=Math.round(v);
          values[a].push(v);
        }
      }
    }
  }
  // Stage complete typed attributes before committing any mesh change. A
  // cancelled generator therefore leaves the source geometry intact.
  const staged:Array<[string,T.BufferAttribute]>=[];
  for(let i=0;i<attributes.length;i++){
    const [name,attribute]=attributes[i],ArrayType=attribute.array.constructor as any;
    staged.push([name,new T.BufferAttribute(new ArrayType(values[i]),attribute.itemSize,attribute.normalized)]);
    yield;
  }
  // Stage index allocation and bounds separately too. Only the final reference
  // swap is atomic; cancellation before it cannot leave mixed attributes.
  const prepared=new T.BufferGeometry();
  for(const [name,attribute] of staged)prepared.setAttribute(name,attribute);
  prepared.morphAttributes=geometry.morphAttributes;
  prepared.morphTargetsRelative=geometry.morphTargetsRelative;
  if(index)prepared.setIndex(indices);
  yield;
  prepared.computeBoundingBox();yield;
  prepared.computeBoundingSphere();yield;
  for(const [name,attribute] of staged)geometry.setAttribute(name,attribute);
  if(index)geometry.setIndex(prepared.index);
  geometry.boundingBox=prepared.boundingBox;
  geometry.boundingSphere=prepared.boundingSphere;
  return geometry;
}


// Direct review callers use the same deterministic algorithm. Streaming
// callers advance it through the existing yielding job budget.
export function alignWalkRelief(geometry:T.BufferGeometry,level:number,contactLevel?:number){
  const work=alignWalkReliefSteps(geometry,level,contactLevel);let result=work.next();
  while(!result.done)result=work.next();
  return result.value;
}

/** Own the not-yet-published mesh until the visual refinement is complete.
 * Cancellation or failure must never attach a partial mesh or leak it. */
export function* publishWalkReliefMesh(root:T.Object3D,mesh:T.Mesh,level:number,contactLevel?:number):Generator<void,void>{
  let attached=false;
  try{yield* alignWalkReliefSteps(mesh.geometry,level,contactLevel);root.add(mesh);attached=true;}
  finally{if(!attached)mesh.geometry.dispose();}
}
