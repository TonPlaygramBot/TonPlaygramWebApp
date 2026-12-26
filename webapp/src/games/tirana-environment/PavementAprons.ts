import {refineSurface} from '../tirana-east/refineSurface';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {largeBuildingAprons} from './urbanLightingCore.mjs';
import {cutChannels} from './riverGeometry';
import {cutRoads} from './roadSurfaceRegistry';
import {bounds,clipRingToBounds,type Polygon,type Road} from './roadSurfaceCore.mjs';
import {PavingMasks,PavingPartition} from './pavingPartition';
import {groundPavingMask} from './groundCoverGeometry';
import {shopPavingMasks} from '../tirana-street-life/barrikadaPaving.mjs';
import {CellWorkQueue} from '../tirana-neighbourhood/cellWorkQueue.mjs';
import {apronWeathering} from './apronWeathering';

type Building=NonNullable<Parameters<typeof largeBuildingAprons>[0]['buildings']>[number];
type Cell={key:string;x:number;z:number;box:number[];buildings:Building[];mesh?:T.Mesh;used:number};
const SIZE=160,PAD=3;
const bin=(p:number)=>Math.floor(p/SIZE+.5);
let shopIndex:PavingMasks|undefined;
function shopMask(){
 if(!shopIndex){
  shopIndex=new PavingMasks();
  for(const mask of shopPavingMasks())shopIndex.add(mask);
 }
 return shopIndex;
}

// Same triangulation and metre UVs as surfaceGeometry, batched only within
// an existing four-ring work slice. Keep the merge's single-material grouping.
function apronShape(rings:Polygon){
 const shape=new T.Shape(rings[0].map(p=>new T.Vector2(p[0],-p[1])));
 for(const hole of rings.slice(1))shape.holes.push(new T.Path(hole.map(p=>new T.Vector2(p[0],-p[1]))));
 return shape;
}
function apronBatchGeometry(shapes:T.Shape[]){
 const geometry=new T.ShapeGeometry(shapes).rotateX(-Math.PI/2).translate(0,.074,0);
 const p=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
 for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/3,p.getZ(i)/3);
 geometry.clearGroups();
 return geometry;
}

/** A façade strip is the last paving layer. Leave all road and path donors
 * available to UrbanRoadCells regardless of which cell streams first. */
export class PavementAprons {
 readonly group=new T.Group();
 private cells:Cell[]=[];private tick=0;private last=-Infinity;private dead=false;
 private jobs=new CellWorkQueue();
 private readonly hasStreets:boolean;
 constructor(world:{buildings?:Building[];roads?:Road[]},private material:T.Material){
  this.hasStreets=!!world.roads?.length;
  // Only the dedicated concrete-pavement material, never the adjoining road/park.
  if(material instanceof T.MeshStandardMaterial && material.name==='Tirana PBR:concrete_pavement')
   apronWeathering(material);
  this.group.name='Paved large-building frontages';const bins=new Map<string,Cell>();
  for(const b of world.buildings||[]){
   // Centroid-only indexing left identical surfaces in neighbouring cells.
   // Cut strips at cell edges and include all potential blocking footprints.
   const [x,z,X,Z]=bounds(b.p);
   for(let i=bin(x-PAD);i<=bin(X+PAD);i++)
    for(let j=bin(z-PAD);j<=bin(Z+PAD);j++){
     const key=i+':'+j;
     if(!bins.has(key))bins.set(key,{key,x:i*SIZE,z:j*SIZE,box:[(i-.5)*SIZE,(j-.5)*SIZE,(i+.5)*SIZE,(j+.5)*SIZE],buildings:[],used:0});
     bins.get(key)!.buildings.push(b);
    }
  }
  this.cells=[...bins.values()];
 }
 private offStreets(polygon:Polygon){
  // Standalone building previews have no street network. Importing the live
  // city masks there would punch unrelated holes through their local ground.
  if(!this.hasStreets)return [polygon];
  return groundPavingMask()(polygon).flatMap(cutRoads).flatMap(area=>shopMask().cut(area));
 }
 private *build(cell:Cell){
  const parts:T.BufferGeometry[]=[],shapes:T.Shape[]=[],solids=new PavingMasks();
  // Bound each batch below the 16-bit index cutoff. A single exceptionally
  // large patch can exceed it exactly as before.
  let shapeVertexBudget=0;
  const flush=()=>{if(shapes.length){parts.push(apronBatchGeometry(shapes));shapes.length=0;shapeVertexBudget=0;}};
  const append=(patch:Polygon)=>{
   const bound=patch.reduce((n,ring)=>n+ring.length+1,0);
   if(shapes.length&&shapeVertexBudget+bound>60000)flush();
   shapes.push(apronShape(patch));shapeVertexBudget+=bound;
  };
  const partition=new PavingPartition(solids);
  for(const b of cell.buildings)solids.addBuilding(b);
  try{
   let count=0;
   for(const ring of largeBuildingAprons({buildings:cell.buildings},PAD)){
    if(count>0&&count%4===0){flush();yield;}
    count++;
    const strip=clipRingToBounds(ring,cell.box);
    if(strip.length<3)continue;
    for(const dry of cutChannels(strip))for(const candidate of this.offStreets(dry))
     for(const patch of partition.claim(candidate,false))append(patch);
   }
   flush();
   const geometry=parts.length?mergeGeometries(parts,false):new T.BufferGeometry();
   if(geometry){cell.mesh=new T.Mesh(refineSurface(geometry),this.material);cell.mesh.name='Pavement apron cell';cell.mesh.receiveShadow=true;this.group.add(cell.mesh);}
  }finally{for(const g of parts)g.dispose();}
 }
 update(viewer:{x:number;z:number},seconds:number,battery=false){
  if(this.dead)return;
  if(seconds<this.last||seconds-this.last>=.25){
   this.last=seconds;this.tick++;
   const distance=(cell:Cell)=>Math.hypot(cell.x-viewer.x,cell.z-viewer.z);
   const near=this.cells.filter(cell=>distance(cell)<(battery?360:600)).sort((a,b)=>distance(a)-distance(b)).slice(0,battery?12:28),keep=new Set(near);
   for(const cell of near)cell.used=this.tick;
   this.jobs.sync(near.filter(c=>!c.mesh).map(c=>({key:c.key,create:()=>this.build(c)})));
   for(const cell of this.cells)if(cell.mesh)cell.mesh.visible=keep.has(cell);
   const cached=this.cells.filter(c=>c.mesh).sort((a,b)=>a.used-b.used);
   while(cached.length>36)this.release(cached.shift()!);
  }
  if(this.jobs.length)this.jobs.run(battery?.65:1,24);
 }
 private release(cell:Cell){cell.mesh?.geometry.dispose();cell.mesh?.removeFromParent();cell.mesh=undefined;}
 dispose(){if(this.dead)return;this.dead=true;this.jobs.dispose();this.cells.forEach(c=>this.release(c));this.group.removeFromParent();this.group.clear();}
}
