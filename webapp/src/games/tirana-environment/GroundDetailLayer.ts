import {EnvironmentMaterials} from './EnvironmentMaterials';
import {grassSurface} from './grassSurface';
import {MedianPlanting} from './MedianPlanting';
import {MappedCourts,overCourt} from './MappedCourts';
import {overParkApron} from './parkAprons';
import * as T from 'three';
import {squarePavingTexture,squareStonePalette} from './SquarePaving';
import {ParkGroundCover} from './ParkGroundCover';
import {CHANNEL_RINGS} from './riverGeometry';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {clipParkSurfaces,parkTrackCuts,ownParkSurfaceGeometry} from './parkClip.mjs';
import {fitSquareRelief,isSquarePavingPolygon,SQUARE_CONTACT_STONE_Y} from './squarePavingContact';
import {skenderbejStoneMask,squareGreenSurfaces,squareWaterCuts,europaUnderlayMask,hasCompleteParkSurface,type EuropaUnderlayMask} from './squareGreenSurfaces';
import {cityRoadMasks} from './cityRoadMasks';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {cutChannels} from './riverGeometry';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {seededParkPoints,PAVING_REFERENCES} from './surfaceCore.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
type Polygon=number[][][];
export type ParkGroundOptions={parkFinish?:'leafy-lawn';squareStoneFinish?:boolean;squarePavingContact?:boolean};
/** Add detail only inside recorded green/paved polygons. Trees are authored
 * infill within those boundaries, NOT claimed satellite-detected tree centres. */
export class GroundDetailLayer {
  readonly group=new T.Group();private dead=false;private disposed=false;private textures=new Set<T.Texture>();private source?:T.Group;
  coverExclusion?: (x:number,z:number,pad:number)=>boolean;
  private readonly cover:ParkGroundCover;
  readonly careerLawnAt=(x:number,z:number)=>this.cover.containsLawn(x,z);
  private readonly courts:MappedCourts;
  private readonly median:MedianPlanting;
  readonly europaUnderlay?:EuropaUnderlayMask;
  private squareStone?:T.MeshStandardMaterial;
  private squareGrain?:EnvironmentMaterials;
  private cells:{mesh:T.Object3D;x:number;z:number}[]=[];
  constructor(world:any,options:StreetDetailOptions&ParkGroundOptions={},errors:string[]=[]){
    this.group.name='Tirana:mapped-park-ground-and-stone-paving';this.group.userData={references:PAVING_REFERENCES,accuracy:'Existing OSM area boundaries; authored textures and vegetation infill'};
    const waterCuts=squareWaterCuts(world);
    const racingCuts=parkTrackCuts(options.track);
    const cutRings=[...CHANNEL_RINGS,...waterCuts,...(world.areas||[]),...(world.buildings||[]).map((b:any)=>b.p),...racingCuts];
    // Clip independently on every host. A coincident edge in one park
    // must never discard all the other ground surfaces in the city.
    const {polygons:parkCandidates,failures}=clipParkSurfaces(world.parks||[],cutRings,world.roads);
    // cityBase() gives each renderer its own array but retains static road objects.
    // Compare every identity: no edited network or race inherits the common mask.
    const activeRoadMask=options.parkFinish==='leafy-lawn'&&!options.track&&options.profile!=='racing'&&(world.roads===WORLD.roads||Array.isArray(world.roads)&&world.roads.length===WORLD.roads.length&&world.roads.every((r:any,i:number)=>r===WORLD.roads[i]))
    let roadMaskFailed=false;
    const parks=activeRoadMask
      ?parkCandidates.flatMap((p,i)=>{try{return cityRoadMasks().grass(p);}catch(e){roadMaskFailed=true;errors.push('Park pavement mask failed: '+i+' '+String(e));return [p];}})
      :parkCandidates;
    for(const failure of failures)errors.push(`Park ${failure.index+1} clipping failed: ${failure.message}`);
    const make=(polygon:Polygon,y:number)=>{const shape=new T.Shape(polygon[0].map(p=>new T.Vector2(p[0],-p[1])));for(const h of polygon.slice(1))shape.holes.push(new T.Path(h.map(p=>new T.Vector2(p[0],-p[1]))));const geo=new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,y,0),pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/6,pos.getZ(i)/6);return geo;};
    const grass=new T.MeshStandardMaterial({color:'#83916c',roughness:1,polygonOffset:true,polygonOffsetFactor:-1});
    const trackBlocked=options.track?ribbonExclusion(options.track):()=>false;
    this.median=new MedianPlanting(world.roads??[],trackBlocked);
    this.group.add(this.median.group);
    this.courts=new MappedCourts(trackBlocked);
    this.group.add(this.courts.group);
    this.cover=new ParkGroundCover(errors,(x,z,r)=>trackBlocked(x,z,r)||overParkApron(x,z,r)||overCourt(x,z,r)||!!this.coverExclusion?.(x,z,r),grass);
    this.group.add(this.cover.group);
    if(parks.length){
      // A numerically recovered park should not cost a draw per fragment.
      const y=options.profile==='racing'?.02:.061;
      const ownership=activeRoadMask&&!roadMaskFailed?ownParkSurfaceGeometry(parks,p=>make(p,y),hasCompleteParkSurface,g=>g.dispose()):undefined;
      for(const failure of ownership?.failures??[])errors.push('Park surface ownership held: '+failure.index+' '+failure.message);
      const parts=ownership?.parts??parks.map(p=>make(p,y));
      const geometry=mergeGeometries(parts);
      for(const part of parts)part.dispose();
      if(geometry){
        const mesh=new T.Mesh(geometry,grass);
        this.cover.add(parks,y);
        mesh.name='Tirana:clipped-park-surfaces';
        mesh.receiveShadow=true;
        this.group.add(mesh);
      }else errors.push('Park surface batch could not be merged');
    }
    const square=world.landmarks?.find((p:any)=>p.id==='square');
    // Change only mapped pedestrian areas containing the documented square anchor.
    if(square&&!options.track&&!options.useBasePaving){
      const area=(world.areas||[]).filter((p:number[][])=>isSquarePavingPolygon(square,p));
      if(area.length){
        const tex=squarePavingTexture(options.squareStoneFinish===true);
        this.textures.add(tex);
        const material=new T.MeshStandardMaterial({map:tex,roughness:.75,polygonOffset:true,polygonOffsetFactor:-2,
          vertexColors:options.squareStoneFinish===true,
          polygonOffsetUnits:options.squarePavingContact?-2:0});
        const trim=options.squarePavingContact&&world.origin?.[0]===41.3275&&world.origin?.[1]===19.8188?skenderbejStoneMask(world):undefined;
        for(const p of area){
          // Share the base plaza's at-grade asphalt and water boundaries.
          // This decorative layer must not expose additional stone before
          // streamed streets arrive or between road pieces.
          const visible=trim?cutChannels(p).flatMap(rings=>cityRoadMasks().plaza(rings)).flatMap(trim):[[p]];
          const parts=visible.map(polygon=>make(polygon,options.squarePavingContact?SQUARE_CONTACT_STONE_Y:.072));
          if(!parts.length)continue;
          const geometry=parts.length===1?parts[0]:mergeGeometries(parts);
          if(parts.length>1)for(const part of parts)part.dispose();
          if(!geometry)continue;
          if(trim)fitSquareRelief(geometry,SQUARE_CONTACT_STONE_Y);
          if(material.vertexColors)squareStonePalette(geometry);
          const mesh=new T.Mesh(geometry,material);
          mesh.name='Tirana:Skenderbej-square-stone';
          mesh.receiveShadow=true;
          this.group.add(mesh);
          if(trim&&options.squareStoneFinish)this.squareStone=material;
        }
      }
    }
    // The large OSM plaza polygon intentionally intersects these separately
    // mapped planting islands. Don't subtract the plaza from this local pass.
    if(square&&world.origin?.[0]===41.3275&&world.origin?.[1]===19.8188){
      const result=squareGreenSurfaces(world,racingCuts,false,waterCuts);
      for(const failure of result.failures)errors.push('Skenderbej planted island skipped: '+failure.index);
      const parts=result.polygons.map(p=>make(p,.112));
      const complete=result.polygons.filter((p,i)=>hasCompleteParkSurface(p,parts[i]));
      const geo=parts.length?mergeGeometries(parts):null;
      for(const part of parts)part.dispose();
      if(geo){
        const mesh=new T.Mesh(geo,grass);
        this.cover.add(result.polygons,.112);
        mesh.name='Tirana:Skenderbej-mapped-green-islands';
        mesh.receiveShadow=true;
        this.group.add(mesh);
        // Never carve a lower/fallback lawn unless the real upper surface
        // has been triangulated, merged and attached successfully.
        this.europaUnderlay=europaUnderlayMask(complete);
      }
    }
    if(this.group.children.some(o=>o instanceof T.Mesh&&o.material===grass)){
      const park=options.parkFinish==='leafy-lawn'&&options.profile!=='racing';
      grassSurface(grass,park?'park':'terrain');
      grass.normalScale.set(.22,.22);
      const loader=new T.TextureLoader();
      for(const [channel,key] of [['diff','map'],['nor_gl','normalMap'],['rough','roughnessMap']] as const){
        const file=park?`leafy-grass-${channel}.webp`:`grass_path_2-${channel}.jpg`;
        const t=loader.load('/assets/tirana-streets/materials/'+file,tex=>{
          if(this.dead){tex.dispose();return;}
          tex.wrapS=tex.wrapT=T.RepeatWrapping;
          if(park)tex.anisotropy=4;
          if(key==='map')tex.colorSpace=T.SRGBColorSpace;
          grass[key]=tex;
          grass.needsUpdate=true;
        },undefined,()=>{if(!this.dead)errors.push(`Ground texture: ${file}`);});
        this.textures.add(t);
      }
    }else grass.dispose();
    // Racing scenery previously used one primitive tree per park. Use the already
    // shipped glTF tree for bounded infill, never within roads, paving or buildings.
    if(options.profile==='racing'){const points=seededParkPoints(parks,{spacing:15,limit:100,excluded:(x:number,z:number)=>trackBlocked(x,z,3)||overCourt(x,z,3)});
      new GLTFLoader().load('/assets/tirana-streets/street-furniture.glb',g=>{if(this.dead){this.release(g.scene);return;}this.source=g.scene;g.scene.visible=false;this.group.add(g.scene);const tree=g.scene.getObjectByName('tree');if(!tree){errors.push('Existing tree model unavailable');return;}tree.updateWorldMatrix(true,true);const d=new T.Object3D();tree.traverse(o=>{if(!(o instanceof T.Mesh))return;const instance=new T.InstancedMesh(o.geometry,o.material,points.length);points.forEach((p,i)=>{d.position.set(p.x,.03,p.z);d.scale.setScalar(p.scale);d.rotation.y=i*2.399;d.updateMatrix();instance.setMatrixAt(i,new T.Matrix4().multiplyMatrices(d.matrix,o.matrixWorld));});instance.computeBoundingSphere();this.group.add(instance);});},undefined,()=>{if(!this.dead)errors.push('Existing park-tree glTF failed to load');});
    }
  }
  setCareerFootfall(active:boolean,seconds:number,feet:{x:number;z:number}|undefined,y:number,reduced:boolean){
    this.cover.setCareerFootfall(active,seconds,feet,y,reduced);
  }
  update(viewer?:{x:number;z:number},battery=false){
    if(this.dead)return;
    // Square vertices use six metres per UV. Use the existing CC0 aggregate
    // normal and roughness at 2 m without painting over the regional stone.
    // Defer until close to Skënderbej, preserving the lean battery path.
    if(this.squareStone&&!this.squareGrain&&!battery&&viewer&&viewer.x**2+(viewer.z+70)**2<360**2){
      this.squareGrain=new EnvironmentMaterials(true,true);
      this.squareStone.normalScale.setScalar(.17);
      this.squareStone.roughness=.96;
      this.squareGrain.applyGrain(this.squareStone,'rough_concrete',3);
    }
    this.cover.update(viewer,battery);if(viewer){this.courts.update(viewer,battery);this.median.update(viewer,battery);}}
  retire(){this.dead=true;this.squareGrain?.dispose();this.cover.retire();this.median.group.visible=false;}
  private release(root:T.Object3D){const g=new Set<T.BufferGeometry>(),m=new Set<T.Material>(),t=new Set<T.Texture>();root.traverse(o=>{if(o instanceof T.Mesh){g.add(o.geometry);for(const mat of Array.isArray(o.material)?o.material:[o.material]){m.add(mat);for(const v of Object.values(mat))if(v instanceof T.Texture)t.add(v);}}});g.forEach(x=>x.dispose());m.forEach(x=>x.dispose());t.forEach(x=>x.dispose());}
  dispose(){if(this.disposed)return;this.disposed=true;this.retire();this.median.dispose();this.courts.dispose();this.cover.dispose();this.release(this.group);for(const t of this.textures)t.dispose();this.group.removeFromParent();}
}
