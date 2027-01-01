import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import * as T from 'three';
import {LANDMARK_DATA} from '../src/games/tirana-city-source/landmarkData.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {MappedNeighbourhood} from '../src/games/tirana-neighbourhood/MappedNeighbourhood';
import {ReferenceFacades} from '../src/games/tirana-city-source/ReferenceFacades';
import {WORLD as career} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as street} from '../src/games/tiranastreets/shared/world.mjs';
import {buildingGround} from '../src/games/tirana-east/terrainCore.mjs';
import {beginCityFrame} from '../src/games/tiranastreets/renderSettings';
const ids=['1184315630','1184315631'];const expected=Number(process.argv[2]);const prefix=process.argv[3];
const local=LANDMARK_DATA.buildings.filter(b=>b.site==='delijorgji');const allIds=new Set(local.map(b=>b.id));
const rows=career.buildings.filter(w=>allIds.has(w.id));assert.equal(rows.length,9);const verts=rows.flatMap(b=>b.p);
const center={x:verts.reduce((s,p)=>s+p[0],0)/verts.length,z:verts.reduce((s,p)=>s+p[1],0)/verts.length};
function interior(p:number[][]){const ring=p.map(([x,z])=>new T.Vector2(x,z));const faces=T.ShapeUtils.triangulateShape(ring,[]);const t=faces.map(f=>f.map(i=>ring[i])).sort((a,b)=>Math.abs(T.ShapeUtils.area(b))-Math.abs(T.ShapeUtils.area(a)))[0];return t[0].clone().add(t[1]).add(t[2]).multiplyScalar(1/3);}
type Probe={careerDetail:boolean;battery:boolean;frames:number;id:string;height:number;expectedRoof:number;actualRoof:number;roofError:number};
const report:Probe[]=[];
const load=T.TextureLoader.prototype.load,loadAsync=T.TextureLoader.prototype.loadAsync;
// Actual geometry/ownership proof only: texture fetch intentionally disabled;
// no fake load-success callback or WebGL/pixel claim.
T.TextureLoader.prototype.load=function(){return new T.Texture();};
T.TextureLoader.prototype.loadAsync=function(){return new Promise<T.Texture>(()=>{});};
try{
 const ref=new ReferenceFacades();
 try{for(const id of ids)assert.equal(ref.group.children.filter(g=>g.userData.osmWay===id).length,0,'no duplicate reference shell '+id);}
 finally{ref.dispose();}
 for(const careerDetail of [false,true]){
  for(const battery of [false,true]){
   const mapped=new MappedNeighbourhood(true,true,true,careerDetail,{value:new T.Vector2()},careerDetail);
   try{
    const cells=(mapped as unknown as {buildingCells:{mountedWalls:Map<string,T.Group>;build:(rows:unknown[])=>T.Group}}).buildingCells;
    let frames=0;while(frames<900&&!rows.every(b=>mapped.hasWall(b.id))){beginCityFrame(60);mapped.update(center,battery);frames++;}
    for(const b of rows){
     const source=NEIGHBOURHOOD.buildings.filter(x=>x.id===b.id);assert.equal(source.length,1);
     assert.deepEqual(source[0].p,b.p);assert.deepEqual(street.buildings.find(x=>x.id===b.id)?.p,b.p);
     assert.equal(street.buildings.find(x=>x.id===b.id)?.h,b.h);
     assert.ok(mapped.hasWall(b.id),'real streamed wall '+b.id);assert.ok(!mapped.heroFallbacks.has(b.id));
     const root=cells.mountedWalls.get(b.id);assert.ok(root?.visible&&root.parent);root.updateWorldMatrix(true,true);
     const point=interior(b.p),roof=buildingGround(source[0])+b.h;
     const hit=new T.Raycaster(new T.Vector3(point.x,roof+100,point.y),new T.Vector3(0,-1,0)).intersectObject(root,true)[0];
     assert.ok(hit);const error=Math.abs(hit.point.y-roof);assert.ok(error<.05,b.id+' roof error '+error);
     if(ids.includes(b.id))assert.equal(b.h,expected);
     report.push({careerDetail,battery,frames,id:b.id,height:b.h,expectedRoof:roof,actualRoof:hit.point.y,roofError:error});
    }
    if(careerDetail&&!battery&&prefix){
     // Same production mesh builder, with exact world rows post-height review.
     // Export position/indices and original linear vertex/material colors as
     // diagnostic Blender geometry, without claiming game shader parity.
     const geo=cells.build(rows);geo.updateMatrixWorld(true);const meshes:{xyz:number[];colors:number[];index:number[];roughness:number;metalness:number;material:string}[]=[];
     geo.traverse(o=>{if(!(o instanceof T.Mesh))return;
      const p=o.geometry.getAttribute('position');if(!p)return;
      const color=o.geometry.getAttribute('color');const mat=Array.isArray(o.material)?o.material[0]:o.material;
      assert.ok(mat instanceof T.MeshStandardMaterial,'expected standard mapped diagnostic material');
      const rgb=mat.color;const xyz:number[]=[],colors:number[]=[];
      for(let i=0;i<p.count;i++){const q=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);xyz.push(q.x-center.x,q.y,-(q.z-center.z));
       const c=color&&mat.vertexColors?[color.getX(i),color.getY(i),color.getZ(i)]:[1,1,1];colors.push(c[0]*rgb.r,c[1]*rgb.g,c[2]*rgb.b);}
      const ci=o.geometry.index;const index=ci?Array.from(ci.array):Array.from({length:p.count},(_,i)=>i);
      meshes.push({xyz,colors,index,roughness:mat.roughness??.85,metalness:mat.metalness??0,material:mat.name||mat.type});
     });
     writeFileSync(prefix+'-geometry.json',JSON.stringify({center,meshes,rows:rows.map(b=>({id:b.id,h:b.h,p:b.p})),label:'actual Three.js mapped geometry; no game textures/shaders'}));
     geo.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
    }
   }finally{mapped.dispose();assert.equal(mapped.group.children.length,0);}
  }
 }
}finally{T.TextureLoader.prototype.load=load;T.TextureLoader.prototype.loadAsync=loadAsync;}
const result={expected,probes:report.length,maximumRoofError:Math.max(...report.map(r=>r.roofError)),report};if(prefix)writeFileSync(prefix+'-owners.json',JSON.stringify(result,null,2));console.log(JSON.stringify({expected,probes:result.probes,maximumRoofError:result.maximumRoofError}));
