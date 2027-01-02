import assert from 'node:assert/strict';
import * as T from 'three';
import {LANDMARK_DATA} from '../src/games/tirana-city-source/allLandmarks.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {NEIGHBOURHOOD} from '../src/games/tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../src/games/tirana-neighbourhood/assets.mjs';
import {COMPLETED_BUILDING_IDS} from '../src/games/tirana-city-completion/buildingRegistry.mjs';
import {MappedNeighbourhood} from '../src/games/tirana-neighbourhood/MappedNeighbourhood';
import {WORLD as streetWorld} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as careerWorld} from '../src/games/tiranastreets-november/shared/world.mjs';
import {buildingGround} from '../src/games/tirana-east/terrainCore.mjs';
import {beginCityFrame} from '../src/games/tiranastreets/renderSettings';

function interiorPoint(b:(typeof NEIGHBOURHOOD.buildings)[number]){
 const outer=b.p.map(([x,z])=>new T.Vector2(x,z));
 const holes=(b.holes??[]).map(ring=>ring.map(([x,z])=>new T.Vector2(x,z)));
 const faces=T.ShapeUtils.triangulateShape(outer,holes),vertices=[...outer,...holes.flat()];
 assert.ok(faces.length,'nonempty source footprint '+b.id);
 const triangle=faces.map(f=>f.map(i=>vertices[i])).sort((a,b)=>Math.abs(T.ShapeUtils.area(b))-Math.abs(T.ShapeUtils.area(a)))[0];
 return triangle[0].clone().add(triangle[1]).add(triangle[2]).multiplyScalar(1/3);
}

/** A catalog way is covered once by ReferenceFacades or by its actual production
 * neighbourhood owner. Merely being marked neighbourhood is not coverage.
 * Mount the real streamed layer and probe a roof inside its current footprint.
 * This is synchronous geometry proof; texture/GLB fetches and the full host
 * remain separate checks. No expected mesh counts or visibility budgets widen.
 */
export function verifyLandmarkOwnership(reference:T.Group){
 const omitted: {id:string;site:string;source:(typeof NEIGHBOURHOOD.buildings)[number];world:(typeof careerWorld.buildings)[number];legacyHeight:number;fallback:boolean}[]=[];
 let facadeCount=0;
 for(const b of LANDMARK_DATA.buildings){
  const id=String(b.id);
  const street=streetWorld.buildings.filter(w=>String(w.id)===id);
  const career=careerWorld.buildings.filter(w=>String(w.id)===id);
  const groups=reference.children.filter(g=>g.userData.osmWay===id);
  const neighbourhood=street.length===1&&street[0].neighbourhood&&!NEIGHBOURHOOD_REFERENCE_PROFILES[id];
  if(!neighbourhood){
   assert.equal(groups.length,1,'dedicated reference facade '+id);facadeCount++;continue;
  }
  assert.equal(groups.length,0,'duplicate reference facade for mapped owner '+id);
  assert.equal(career.length,1,'exactly one Career source row '+id);
  const world=career[0];assert.ok(world.neighbourhood,'Career neighbourhood ownership '+id);
  const sources=NEIGHBOURHOOD.buildings.filter(w=>String(w.id)===id);
  assert.equal(sources.length,1,'exactly one mapped source polygon '+id);
  const source=sources[0];
  assert.deepEqual(source.p,world.p,'mapped / Career footprint '+id);
  assert.deepEqual(source.p,street[0].p,'mapped / street footprint '+id);
  assert.deepEqual(source.holes??[],world.holes??[],'mapped / Career courtyards '+id);
  assert.equal(world.h,street[0].h,'street / Career collision height '+id);
  assert.ok(Number.isFinite(world.h)&&world.h>0,'positive active height '+id);
  omitted.push({id,site:b.site,source,world,legacyHeight:b.h,fallback:HERO_IDS.has(id)||COMPLETED_BUILDING_IDS.has(id)});
 }
 assert.equal(facadeCount+omitted.length,LANDMARK_DATA.buildings.length,'entire catalog coverage');
 // No duplicate or out-of-source skipping. Texture loading is intentionally
 // held in this geometry-only CLI; no fake successful texture callback.
 const load=T.TextureLoader.prototype.load,loadAsync=T.TextureLoader.prototype.loadAsync;
 T.TextureLoader.prototype.load=function(){return new T.Texture();};
 T.TextureLoader.prototype.loadAsync=function(){return new Promise<T.Texture>(()=>{});};
 const report=[] as {battery:boolean;site:string;frames:number;count:number;maxRoofError:number}[];
 try{
  for(const battery of [false,true]){
   const mapped=new MappedNeighbourhood(true,true,true,true,{value:new T.Vector2()},true);
   try{
    const actual=mapped as unknown as {buildingCells:{mountedWalls:Map<string,T.Group>}};
    for(const site of new Set(omitted.map(b=>b.site))){
     const local=omitted.filter(b=>b.site===site),vertices=local.flatMap(b=>b.source.p);
     const viewer={x:vertices.reduce((s,p)=>s+p[0],0)/vertices.length,z:vertices.reduce((s,p)=>s+p[1],0)/vertices.length};
     const ownerVisible=(row:typeof local[number])=>row.fallback?mapped.heroFallbacks.get(row.id)?.visible===true:mapped.hasWall(row.id);
     let frames=0;while(frames<900){
      beginCityFrame(60);mapped.update(viewer,battery);frames++;
      if(local.every(ownerVisible))break;
     }
     let maxRoofError=0;
     for(const row of local){
      assert.ok(ownerVisible(row),'actual streamed or hero-fallback owner '+row.id);
      assert.equal(mapped.heroFallbacks.has(row.id),row.fallback,'correct fallback category '+row.id);
      if(row.fallback)assert.ok(!mapped.hasWall(row.id),'hero also published as ordinary wall '+row.id);
      const root=row.fallback?mapped.heroFallbacks.get(row.id):actual.buildingCells.mountedWalls.get(row.id);
      assert.ok(root?.visible&&root.parent,'mounted geometry '+row.id);
      root.updateWorldMatrix(true,true);
      const p=interiorPoint(row.source);
      const expected=buildingGround(row.source)+row.world.h;
      const ray=new T.Raycaster(new T.Vector3(p.x,expected+100,p.y),new T.Vector3(0,-1,0));
      const hits=ray.intersectObject(root,true);
      assert.ok(hits.length,'actual roof inside mapped footprint '+row.id);
      const error=Math.abs(hits[0].point.y-expected);
      assert.ok(error<.05,'mapped roof agrees with active collision height '+row.id+': '+error);
      maxRoofError=Math.max(maxRoofError,error);
     }
     report.push({battery,site,frames,count:local.length,maxRoofError});
    }
   }finally{mapped.dispose();assert.equal(mapped.group.children.length,0);}
  }
 }finally{T.TextureLoader.prototype.load=load;T.TextureLoader.prototype.loadAsync=loadAsync;}
 const heightDisagreements=omitted.filter(row=>Math.abs(row.legacyHeight-row.world.h)>.05).map(row=>({id:row.id,site:row.site,legacyEstimate:row.legacyHeight,activeSource:row.world.h}));
 return {facadeCount,mappedCount:omitted.filter(r=>!r.fallback).length,fallbackCount:omitted.filter(r=>r.fallback).length,report,heightDisagreements};
}
