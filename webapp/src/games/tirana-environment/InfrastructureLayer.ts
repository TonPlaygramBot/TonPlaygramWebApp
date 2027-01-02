import {CITY_GRID,cityHeightField} from '../tirana-east/cityTerrain.mjs';
import {RingRoadLayer} from './RingRoadLayer';
import {appendStreetStrip,compactStreetIndices} from '../tirana-neighbourhood/streetSampling';
import {cutJunctionStrip,roadRing} from './roadSurfaceCore.mjs';
import {reviewedBridgePavingFor} from './reviewedBridgePaving.mjs';
import {bridgeRailSections,lanaBridgeDeck} from './infrastructureCore.mjs';
import {CHANNEL_LINER_RUN} from './riverShapeCore.mjs';
import * as T from 'three';
import {clearRoadSegment} from '../tiranastreets/shared/streetSafety.mjs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {RAILINGS,MAPPED_ROADSIDE_GUARD_RAILS} from '../tiranastreets/shared/landscape.mjs';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {WATER_PATHS, BED_LEVEL} from './riverGeometry';
import {segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {PEDESTRIAN_RAILS} from './pedestrianRailData.mjs';

/** Painted public furniture is dielectric; the existing bright zinc-coloured
 * collars retain a metal response. No geometry, colour or placement change. */
function pedestrianCoat(){
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.53});
  // Existing palette separates collars from the darker blue-green coat.
  // Work in linear vertex colour; the neutral cutoff never changes the art.
  const zinc='step(.32,vColor.r)';
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(.67,.43,${zinc});`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor=mix(.09,.62,${zinc});`);
  };
  material.customProgramCacheKey=()=> 'tirana-pedestrian-paint-zinc-v1';
  return material;
}

// Both LODs stop at the source endpoints. The rail heads, narrow pickets
// and zinc collars share one vertex-colour draw per level.
export function pedestrianPanel(close:boolean) {
  const positions:number[]=[],colors:number[]=[];
  const color=new T.Color();
  const part=(x:number,y:number,w:number,h:number,d:number,paint:number,axis:'x'|'y',capEnds=false)=>{
    color.setHex(paint);
    const box=new T.BoxGeometry(w,h,d).translate(x,y,0);
    const p=box.attributes.position, n=box.attributes.normal, index=box.index!;
    for(let i=0;i<index.count;i++) {
      const k=index.getX(i);
      // Ends concealed in the frame and feet against paving.
      if(!capEnds&&(axis==='x'?n.getX(k)!==0:n.getY(k)<0||n.getY(k)>0&&y+h/2<.99))continue;
      positions.push(p.getX(k),p.getY(k),p.getZ(k));
      const shade=.77+.23*p.getY(k);
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
    box.dispose();
  };
  for(const x of [-.481,.481]){
    part(x,.5,.038,1,.073,0x344344,'y');
    if(close) {
      part(x,.121,.037,.091,.096,0x495457,'y',true);
      part(x,.91,.037,.026,.088,0xc3a66f,'y',true);
    }
  }
  part(0,.214,.94,.043,.048,0x324345,'x');
  if(close){
    // The exposed handrail is folded steel: chamfer its four long edges
    // within the existing envelope. The hidden ends still meet the same posts.
    const y=.961,w=.946,h=.064,d=.077,b=.006;
    const profile=[[-h/2,-d/2+b],[-h/2,d/2-b],[-h/2+b,d/2],[h/2-b,d/2],
      [h/2,d/2-b],[h/2,-d/2+b],[h/2-b,-d/2],[-h/2+b,-d/2]];
    color.setHex(0x657977);
    const point=(x:number,p:number[])=>{
      positions.push(x,y+p[0],p[1]);
      const shade=.77+.23*(y+p[0]);colors.push(color.r*shade,color.g*shade,color.b*shade);
    };
    for(let i=0;i<profile.length;i++){
      const a=profile[i],b=profile[(i+1)%profile.length];
      point(-w/2,a);point(w/2,a);point(w/2,b);
      point(-w/2,a);point(w/2,b);point(-w/2,b);
    }
  }else part(0,.961,.946,.064,.077,0x657977,'x');
  if(close)part(0,.82,.94,.028,.044,0x435354,'x');
  const count=close?9:3;
  for(let i=1;i<=count;i++)
    part(.94*(i/(count+1)-.5),.585,close?.014:.02,.724,.028,0x465b59,'y');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

type Road = typeof WORLD.roads[number];
// CityRelief samples height at vertices. A single quad can span over
// 41 metres while the edge posts sample the terrain every 1.6 metres.
const lanaDeckSteps=8;
const lanaSpans=WATER_PATHS.filter(p=>p.lana).flatMap(p=>p.line.slice(1).map((b,i)=>({a:p.line[i],b,radius:p.width/2+CHANNEL_LINER_RUN})));

// A bridge in the map can consist of several short road segments.
// Their shared nodes may lie in open water. Locate each full-width
// abutment on the dry bank instead of closing the channel at those nodes.
export function lanaBridgeSupports(r:Road) {
  const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
  if(length<1.5)return [];
  const half=r.w/2+(r.walk?.12:1.25),steps=Math.ceil(half/.7);
  const near=lanaSpans.filter(({a,b,radius})=>segmentDistance(r.a[0]+dx*.5,r.a[1]+dz*.5,a,b)<length/2+half+radius+1);
  const dry=(t:number)=>{
    // Include the full 70 cm depth and the interval between samples.
    for(let j=0;j<=steps;j++){
      const lateral=(2*j/steps-1)*half/length;
      const x=r.a[0]+dx*t+dz*lateral,z=r.a[1]+dz*t-dx*lateral;
      for(const s of near)if(segmentDistance(x,z,s.a,s.b)<s.radius+.8)return false;
    }
    return true;
  };
  const result:number[]=[];
  for(const end of [0,1]){
    const start=end ? .965 : .035;
    if(!dry(start))continue;
    let t=start;
    const increment=(end?-1:1)*.6/length;
    while(Math.abs(t-.5)>.1+Math.abs(increment)&&dry(t+increment))t+=increment;
    result.push(t);
  }
  return result;
}

/** The unit cube UVs otherwise stretch one board or tile over a 30 m
 * span. Keep all PBR channels aligned in metres, including the soffit,
 * headwalls and side faces. Terrain displacement happens afterwards. */
function bridgeSurface(material:T.MeshStandardMaterial,repeat:number){
  material.userData.bridgeRepeat=repeat;
  material.customProgramCacheKey=()=>'bridge-metres-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.bridgeRepeat={value:repeat};
    shader.vertexShader='uniform float bridgeRepeat;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_INSTANCING
        vec3 bridgeSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 bridgeUV=uv*(abs(normal.y)>.5?bridgeSize.xz:abs(normal.x)>.5?bridgeSize.zy:bridgeSize.xy)/bridgeRepeat;
        #ifdef USE_MAP
          vMapUv=bridgeUV;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv=bridgeUV;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv=bridgeUV;
        #endif
      #endif
    `);
  };
  return material;
}

// The structural slab stops at .14 m. Close just the exposed 3 cm
// perimeter, with separate vertices for the vertical face normals.
function bridgePavingGeometry({positions,indices}:{positions:number[];indices:number[]},repeat:number){
  const uv:number[]=[],edges=new Map<string,[number,number]>();
  for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/repeat,positions[i+2]/repeat);
  for(let i=0;i<indices.length;i+=3){
    for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3];
      if(!edges.delete(b+':'+a))edges.set(a+':'+b,[a,b]);
    }
  }
  for(const [a,b] of edges.values()){
    const x=positions[a*3],z=positions[a*3+2],u=positions[b*3],v=positions[b*3+2];
    const i=positions.length/3,span=Math.hypot(u-x,v-z)/repeat;
    positions.push(x,.17,z,u,.17,v,x,.14,z,u,.14,v);
    uv.push(0,.03/repeat,span,.03/repeat,0,0,span,0);
    indices.push(i+1,i,i+2,i+1,i+2,i+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function bridgeMaterials(source:EnvironmentMaterials,loadAssets:boolean){
  return {
    concrete:bridgeSurface(source.create('rough_concrete',0xb7b9b0),2.45),
    paving:bridgeSurface(source.create('concrete_pavement',loadAssets?0xffffff:0x988d7e),1.8),
    wood:bridgeSurface(source.create('weathered_brown_planks',loadAssets?0xffffff:0x816045),3),
    asphalt:bridgeSurface(source.create('asphalt_02',loadAssets?0xffffff:0x676663),3.7),
  };
}

type Cell = {x:number;z:number;roads:Road[];object?:T.Group;used:number};
/** All mapped bridge segments are represented. Street simulation still uses its
 * flat datum: no unverified flyover elevation is applied to a driveable lane. */
type RailPiece=(typeof RAILINGS)[number]&{y?:number};
type RailRow=RailPiece|T.Matrix4;

// CityRelief raises every vertex, including in the shadow pass. Bound each
// rail by the DEM samples touched by its footprint. Triangular interpolation
// stays within those extrema, even across cells or on sloping roads.
function relievedRailBox(profile:T.Box3,matrix:T.Matrix4){
  const box=profile.clone().applyMatrix4(matrix).expandByScalar(.05);
  const {x,z,nx,nz,step}=CITY_GRID,field=cityHeightField();
  const x0=T.MathUtils.clamp(Math.floor((box.min.x-x)/step),0,nx-1);
  const x1=T.MathUtils.clamp(Math.ceil((box.max.x-x)/step),0,nx-1);
  const z0=T.MathUtils.clamp(Math.floor((box.min.z-z)/step),0,nz-1);
  const z1=T.MathUtils.clamp(Math.ceil((box.max.z-z)/step),0,nz-1);
  let low=Infinity,high=-Infinity;
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
    const h=field[j*nx+i];
    low=Math.min(low,h);high=Math.max(high,h);
  }
  box.min.y+=low;box.max.y+=high;
  return box;
}

// One existing draw per stream. Share the union of camera and sun selections
// across passes, without changing the source rows used by the distance stream.
class RailView {
  private bounds=new WeakMap<RailRow,T.Box3>();
  private profile?:T.BufferGeometry;
  private readonly packed:Float32Array;
  private readonly order:RailRow[]=[];
  private readonly matrix=new T.Matrix4();
  private readonly identity=new T.Matrix4();
  private readonly source:T.InstancedBufferAttribute['array'];
  private full=0;
  constructor(private readonly mesh:T.InstancedMesh){
    this.source=mesh.instanceMatrix.array;
    this.packed=new Float32Array(this.source.length);
  }
  select(rows:readonly RailRow[],eye:T.Frustum,shadows:boolean,sun?:T.Frustum){
    const {mesh,source,packed,order}=this;
    if(!mesh.visible||!mesh.count)return;
    if(this.profile!==mesh.geometry){
      this.profile=mesh.geometry;
      if(!this.profile.boundingBox)this.profile.computeBoundingBox();
      this.bounds=new WeakMap();
    }
    mesh.updateWorldMatrix(true,false);
    const caster=shadows&&mesh.castShadow;
    const cull=(!caster||sun)&&mesh.matrixWorld.equals(this.identity);
    let count=0,dirty=false;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(cull){
        let box=this.bounds.get(row);
        if(!box){
          mesh.getMatrixAt(i,this.matrix);
          box=relievedRailBox(this.profile.boundingBox!,this.matrix);
          this.bounds.set(row,box);
        }
        if(!eye.intersectsBox(box)&&!(caster&&sun?.intersectsBox(box)))continue;
      }
      if(order[count]!==row){
        order[count]=row;
        for(let k=0;k<16;k++)packed[count*16+k]=source[i*16+k];
        dirty=true;
      }
      count++;
    }
    order.length=count;
    this.full=mesh.count;
    mesh.count=count;
    mesh.visible=count>0;
    mesh.instanceMatrix.array=packed;
    if(dirty){
      const attr=mesh.instanceMatrix;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  restore(){
    if(!this.full)return;
    this.mesh.instanceMatrix.array=this.source;
    this.mesh.count=this.full;
    this.mesh.visible=true;
    this.full=0;
  }
}
export class InfrastructureLayer {
  private damaged?:import('./FixtureFall').Falls;
  private revision=0;
  private bent=new Map<number,T.Matrix4>();
  setFalls(down?:import('./FixtureFall').Falls){
    if(this.damaged===down&&this.revision===(down?.size??0))return;
    this.damaged=down;this.revision=down?.size??0;
    if(!this.bent.size && !down?.size)return;
    this.bent.clear();
    // Only foot-rails can fold flat. Bridge barriers and motorway guards
    // remain solid. Use the actual bay direction, not the vehicle heading.
    if(down)for(const fall of down.values()){
      if(fall.panel===undefined)continue;
      const base=this.pedestrianBays[fall.panel];
      if(!base)continue;
      const e=base.elements;
      const side=e[8]*fall.dx+e[10]*fall.dz>=0?1:-1;
      const result=base.clone();
      const scale=new T.Vector3(),pos=new T.Vector3(),q=new T.Quaternion();
      base.decompose(pos,q,scale);
      q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),side*1.49));
      pos.y+=.082;
      result.compose(pos,q,scale);
      this.bent.set(fall.panel,result);
    }
    this.lastX=Infinity;
  }
  readonly group=new T.Group();
  private surfaces:EnvironmentMaterials;
  private finishes?:ReturnType<typeof bridgeMaterials>;
  private marker=new T.MeshStandardMaterial({color:0xf0deae,emissive:0xffbc72,emissiveIntensity:0,roughness:.27});
  private steel=new T.MeshStandardMaterial({color:0x465352,metalness:.72,roughness:.42});
  private bridgeFinish=new T.MeshStandardMaterial({metalness:.27,roughness:.64});
  private reflectors=new T.MeshStandardMaterial({color:0xd5cbb5,roughness:.35});
  private ring:RingRoadLayer;
  private ringSource?:EnvironmentMaterials;
  private unit=new T.BoxGeometry(1,1,1);
  // Keep one metric UV island and one transform for each authored span.
  // Share the denser box across all streamed cells containing a crossing.
  private spanUnit=new T.BoxGeometry(1,1,1,2,1,lanaDeckSteps);
  private dummy=new T.Object3D();
  private cells:Cell[]=[];
  private rails:T.InstancedMesh;
  private railGeometry:T.BufferGeometry;
  private mappedGuards:T.InstancedMesh;
  private guardGeometry:T.BufferGeometry;
  private guardSteel=new T.MeshStandardMaterial({color:0x8a9292,metalness:.55,roughness:.47});
  private pedestrianSteel=pedestrianCoat();
  private pedestrianBays:T.Matrix4[]=[];
  private pedestrianMeshes:T.InstancedMesh[]=[];
  private dead=false;private last=-Infinity;private tick=0;
  private lastX=Infinity;private lastZ=Infinity;private lastBattery?:boolean;
  private pendingBridges=false;
  private railBins=new Map<string,RailPiece[]>();
  private railViews=new Map<T.InstancedMesh,RailView>();
  private railRows=new Map<T.InstancedMesh,readonly RailRow[]>();
  private reviewedBridgePaving:ReturnType<typeof reviewedBridgePavingFor>;
  constructor(private loadAssets=true, private blocked?: (x:number,z:number,pad:number)=>boolean, reviewBridgePaving=false){
    this.group.name='Tirana:mapped-bridges-and-roadside-ironwork';
    this.ring=new RingRoadLayer(blocked);this.group.add(this.ring.group);
    this.surfaces=new EnvironmentMaterials(loadAssets);
    this.marker.name='Lana · recessed bridge markers';
    const bins=new Map<string,Cell>();
    const roads=WORLD.roads.filter(r=>r.bridge&&!r.tunnel&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>.2);
    this.reviewedBridgePaving=reviewedBridgePavingFor(roads,reviewBridgePaving);
    for(const road of roads){
      const x=Math.floor((road.a[0]+road.b[0])/480)*240+120,z=Math.floor((road.a[1]+road.b[1])/480)*240+120,key=`${x}:${z}`;
      if(!bins.has(key))bins.set(key,{x,z,roads:[],used:0});bins.get(key)!.roads.push(road);
    }
    this.cells=[...bins.values()];
    this.group.userData={bridgeSegments:roads.length,verticalDatum:'existing road datum; grade separation requires shared physics support'};
    // The same authored rail profile is also shipped as a local glTF asset.
    // Its synchronous fallback keeps every collision railing visible on load errors.
    const positions:number[]=[];
    for(const [x,y,z,w,h,d] of [[0,1.06,0,2.6,.07,.07],[0,.45,0,2.6,.05,.05],[-1.28,.55,0,.075,1.1,.075],[1.28,.55,0,.075,1.1,.075],...Array.from({length:11},(_,i)=>[-1.1+i*.22,.7,0,.025,.68,.025])]){
      const g=this.unit.clone().scale(w,h,d).translate(x,y,z).toNonIndexed();positions.push(...g.getAttribute('position').array);g.dispose();
    }
    this.railGeometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3));this.railGeometry.computeVertexNormals();
    this.rails=new T.InstancedMesh(this.railGeometry,this.steel,900);this.rails.count=0;this.rails.frustumCulled=false;this.rails.receiveShadow=true;this.rails.name='Roadside iron railings';this.group.add(this.rails);
    // A low folded steel beam and a support post, not a pedestrian fence.
    // OSM identifies the barrier type/coordinates; the beam dimensions are a visual estimate.
    const profile=new T.Shape();
    const fold=[[.054,.83],[.081,.77],[.013,.70],[.081,.62],[.054,.56],[.039,.58],[.059,.62],[-.009,.70],[.059,.77],[.039,.81]];
    fold.forEach(([z,y],i)=>i?profile.lineTo(z,y):profile.moveTo(z,y));profile.closePath();
    const beam=new T.ExtrudeGeometry(profile,{depth:2.6,bevelEnabled:false,steps:1}).rotateY(-Math.PI/2).translate(1.3,0,0);
    const post=this.unit.clone().scale(.09,.69,.12).translate(0,.345,-.045);
    const unindexed=post.toNonIndexed();
    const guardPositions=new Float32Array(beam.getAttribute('position').count*3+unindexed.getAttribute('position').count*3);
    const beamPositions=beam.getAttribute('position').array;
    guardPositions.set(beamPositions,0);guardPositions.set(unindexed.getAttribute('position').array,beamPositions.length);
    beam.dispose();post.dispose();unindexed.dispose();
    this.guardGeometry=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(guardPositions,3));
    this.guardGeometry.computeVertexNormals();
    this.mappedGuards=new T.InstancedMesh(this.guardGeometry,this.guardSteel,500);
    this.mappedGuards.count=0;this.mappedGuards.frustumCulled=false;this.mappedGuards.receiveShadow=true;
    this.mappedGuards.name='OSM mapped steel guardrails';this.group.add(this.mappedGuards);
    this.rails.name='Lana bank safety railings';
    for(const mesh of [this.rails,this.mappedGuards]){
      mesh.visible=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    this.group.userData.mappedGuardRailPieces=MAPPED_ROADSIDE_GUARD_RAILS.length;
    // Standalone visual fixtures. Keep them out of the ground collision
    // inventory and the instance limits used by Lana and the steel beams.
    for(const [,,ax,az,bx,bz,height] of PEDESTRIAN_RAILS){
      const dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
      const x=(ax+bx)/2,z=(az+bz)/2;
      if(blocked?.(x,z,len/2+.08))continue;
      this.dummy.position.set(x,0,z);
      this.dummy.rotation.set(0,Math.atan2(-dz,dx),0);
      this.dummy.scale.set(len,height,1);
      this.dummy.updateMatrix();
      this.pedestrianBays.push(this.dummy.matrix.clone());
    }
    this.group.userData.pedestrianBays=this.pedestrianBays.length;
    for(const close of [true,false]){
      const mesh=new T.InstancedMesh(pedestrianPanel(close),this.pedestrianSteel,this.pedestrianBays.length);
      mesh.name='OSM pedestrian railings '+(close?'near':'far');
      mesh.count=0;mesh.visible=false;mesh.receiveShadow=true;mesh.frustumCulled=false;
      mesh.raycast=()=>{};
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(mesh);
      this.pedestrianMeshes.push(mesh);
    }
    for(const r of [...RAILINGS,...MAPPED_ROADSIDE_GUARD_RAILS]){if(blocked?.(r.x,r.z,r.length/2+.08))continue;const key=`${Math.floor(r.x/64)}:${Math.floor(r.z/64)}`;if(!this.railBins.has(key))this.railBins.set(key,[]);this.railBins.get(key)!.push(r);}
    if(loadAssets)new GLTFLoader().load('/assets/tirana-streets/environment/roadside-rail.glb',g=>{
      const mesh=g.scene.getObjectByName('roadside-rail') as T.Mesh|undefined;
      if(!this.dead&&mesh?.isMesh){this.railGeometry.dispose();this.railGeometry=mesh.geometry;this.rails.geometry=mesh.geometry;}
      g.scene.traverse(o=>{if(o instanceof T.Mesh){if(o.geometry!==this.railGeometry)o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
    },undefined,()=>{if(!this.dead)this.group.userData.railAssetError=true;});
  }
  /** Share the landscape's texture cache when present. It already loads
   * the same asphalt, concrete and pavement maps for the river and aprons. */
  useLandscapeMaterials(source:EnvironmentMaterials){
    this.ringSource=source;
    this.finishes??=bridgeMaterials(source,this.loadAssets);
    return this;
  }
  private build(cell:Cell){
    const {concrete,paving,wood,asphalt}=this.finishes??=bridgeMaterials(this.surfaces,this.loadAssets);
    const root=new T.Group(),batches=new Map<T.Material,T.Matrix4[]>();
    // A box cannot follow an oblique carriageway edge. Batch the few
    // reviewed tops per material in this cell, leaving the original slab,
    // footings and rail transforms intact.
    const pavingCuts=new Map<T.Material,{positions:number[];indices:number[];styles:number[]}>();
    let lanaCell=false;
    const box=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>{
      this.dummy.position.set(x,y,z);this.dummy.rotation.set(0,yaw,0);this.dummy.scale.set(w,h,d);this.dummy.updateMatrix();
      if(!batches.has(material))batches.set(material,[]);batches.get(material)!.push(this.dummy.matrix.clone());
    };
    const details:{paint:number;matrix:T.Matrix4}[]=[];
    const detail=(paint:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>{
      this.dummy.position.set(x,y,z);this.dummy.rotation.set(0,yaw,0);this.dummy.scale.set(w,h,d);this.dummy.updateMatrix();
      details.push({paint,matrix:this.dummy.matrix.clone()});
    };
    for(const r of cell.roads){
      const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),nx=dz/length,nz=-dx/length;
      const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2,sidewalk=r.walk?.12:1.25,half=r.w/2+sidewalk;
      box(concrete,x,-.16,z,half*2,.6,length+.06,yaw);
      const deck=lanaBridgeDeck(r);
      if(r.walk){
        const finish=deck?.surface??('tags' in r?(r.tags as {surface?:string}|undefined)?.surface:undefined);
        const material=finish==='wood'?wood:finish==='concrete'?concrete:finish==='asphalt'?asphalt:paving;
        const reviewed=this.reviewedBridgePaving(r);
        const ring=reviewed&&roadRing(r,r.w,0);
        if(reviewed&&ring){
          const batch=pavingCuts.get(material)??{positions:[],indices:[],styles:[]};
          const first=batch.indices.length;
          appendStreetStrip(batch,ring,r.w,.17,0);
          cutJunctionStrip(batch,first,reviewed,.17,0);
          compactStreetIndices(batch,first);
          pavingCuts.set(material,batch);
        }else box(material,x,.155,z,r.w,.03,length,yaw);
      }
      // Use a flush shoulder on decks explicitly mapped without sidewalks.
      // A full-height curb would continue straight through exit slip roads.
      const shoulder=!r.walk&&'tags' in r&&(r.tags as {sidewalk?:string}|undefined)?.sidewalk==='no';
      for(const side of [-1,1]){
        if(!r.walk)box(shoulder?asphalt:paving,x+nx*side*(r.w/2+.64),shoulder?.148:.19,
          z+nz*side*(r.w/2+.64),1.24,shoulder?.016:.1,length,yaw);
      }
      const river=WATER_PATHS.find(p=>p.line.some((b,i)=>i>0&&segmentDistance(x,z,p.line[i-1],b)<p.width/2+8));
      if(river?.lana)lanaCell=true;
      // Full-length coping and stringers share the deck stations. Split
      // only these long pieces inside the existing colour batch, keeping
      // the many short spindles, collars and reflectors at their old cost.
      const band=(paint:number,across:number,y:number,w:number,h:number)=>{
        const steps=length>5 ? lanaDeckSteps : 1;
        for(let j=0;j<steps;j++){
          const t=(j+.5)/steps;
          detail(paint,r.a[0]+dx*t+nx*across,y,r.a[1]+dz*t+nz*across,w,h,length/steps,yaw);
        }
      };
      // Metal landing strips sit entirely within these two continuous
      // shared paths, never on the parallel cycleways or over an approach.
      const timber=deck?.way===459034652,etc=deck?.way===176211265;
      if(timber||etc){
        for(const side of [-1,1]){
          const across=side*(r.w/2-.063),along=side*(length/2-.14);
          band(timber?0x664934:0xb0a691,across,.174,.126,.012);
          for(const k of [-.035,.035]){
            detail(k<0?0x747b79:0x3c4343,x+dx*(along+k)/length,.176,z+dz*(along+k)/length,r.w-.26,.016,.052,yaw);
          }
        }
      }
      // The bridge parapet is centred on the concrete slab edge for a
      // walk, and on the raised sidewalk edge for a vehicle bridge.
      const baseY=r.walk?.14:shoulder?.156:.24;
      let previous:number[]|undefined;
      for(const rail of bridgeRailSections(r,clearRoadSegment)){
        const [px,pz]=rail.a,[qx,qz]=rail.b;
        if(this.blocked?.((px+qx)/2,(pz+qz)/2,rail.length/2+.08))continue;
        if(shoulder){
          box(concrete,(px+qx)/2,.27,(pz+qz)/2,.11,.23,rail.length,rail.yaw);
          detail(0xa5b2b3,(px+qx)/2,.48,(pz+qz)/2,.10,.16,rail.length,rail.yaw);
        }
        for(const height of [.67,1.32])box(this.steel,(px+qx)/2,height,(pz+qz)/2,.065,.065,rail.length,rail.yaw);
        // Consecutive bays share their end post. Test actual coordinates
        // so a clipped bay or a road entrance always keeps its end shoe.
        const joined=previous&&previous[0]===px&&previous[1]===pz;
        for(const [x,z] of joined?[rail.b]:[rail.a,rail.b]){
          box(this.steel,x,(baseY+1.33)/2,z,.075,1.33-baseY,.075,rail.yaw);
          if(river?.lana||deck)detail(0x394645,x,baseY+.058,z,.136,.116,.14,rail.yaw);
        }
        previous=rail.b;
        if(rail.index%3===0)box(this.reflectors,px,1.05,pz,.085,.15,.045,rail.yaw);
        if(river?.lana||deck){
          // Fine rails use the very same accepted runs as collision and
          // racing exclusions. Leave gaps in front of every road entrance.
          const cx=(px+qx)*.5,cz=(pz+qz)*.5;
          detail(timber?0x966e4a:etc?0xb0302c:0x657876,cx,1.36,cz,timber?.124:.09,timber?.072:.032,rail.length,rail.yaw);
          detail(0x344848,cx,.356,cz,.047,.055,rail.length,rail.yaw);
          if(deck?.lit&&rail.index%3===1&&rail.length>.95){
            // A shielded warm insert under the rail. No point lights,
            // freestanding poles or extra interaction/collision shapes.
            detail(0x31393a,cx,1.255,cz,.077,.074,.62,rail.yaw);
            box(this.marker,cx,1.247,cz,.081,.032,.53,rail.yaw);
          }
          if(timber||etc){
            // Fillet under the cap, nested end collars, plus a
            // transverse wooden lower rail or ETC arch-coloured spindles.
            detail(timber?0x825a3b:0x922621,cx,.674,cz,.081,.09,rail.length,rail.yaw);
            detail(0x89918a,px,1.29,pz,.114,.104,.088,rail.yaw);
          }
          const posts=Math.floor(rail.length/.29);
          for(let i=1;i<=posts;i++){
            const t=i/(posts+1);
            detail(etc?0x95312c:timber?0x544d42:0x455e5c,px+(qx-px)*t,.832,pz+(qz-pz)*t,.026,.945,.024,rail.yaw);
          }
        }
      }
      if(river){
        const base=river.lana?BED_LEVEL:-1.55,height=-.46-base;
        const supports=river.lana?lanaBridgeSupports(r):[.035,.965];
        for(const t of supports){
          const ax=r.a[0]+dx*t,az=r.a[1]+dz*t;
          box(concrete,ax,base+height/2,az,half*2,height,.7,yaw);
          if(deck&&river.lana){
            // Within the existing end support's footprint, under the
            // fascia. Expose only the end faces of the bearing course.
            for(const side of [-1,1]){
              const ex=ax+nx*side*half,ez=az+nz*side*half;
              detail(0x4a514f,ex,-.525,ez,.042,.128,.6,yaw);
              detail(0x98978b,ex,-.664,ez,.067,.15,.68,yaw);
            }
          }
        }
        for(const side of [-1,1])box(concrete,x+nx*side*half*.65,-.59,z+nz*side*half*.65,.42,.3,length,yaw);
        if(river.lana){
          // Overhang coping, recessed shadow course, flanged stringers
          // and cross members remain underneath the existing deck.
          for(const side of [-1,1]){
            band(0xbebcae,side*half,.048,.122,.17);
            band(0x555c58,side*half,-.064,.04,.045);
            band(0x505d5c,side*half*.87,-.599,.065,.29);
            band(0x697472,side*half*.87,-.754,.253,.052);
          }
          const panels=Math.min(12,Math.ceil(length/4.1));
          for(let j=0;j<panels;j++){
            const t=(j+.5)/panels;
            detail(0x717973,r.a[0]+dx*t,-.567,r.a[1]+dz*t,half*1.78,.196,.16,yaw);
          }
        }
      }
    }
    for(const [material,batch] of pavingCuts){
      const mesh=new T.Mesh(bridgePavingGeometry(batch,material.userData.bridgeRepeat),material);
      mesh.receiveShadow=true;
      root.add(mesh);
    }
    for(const [material,matrices] of batches){
      const shape=lanaCell&&material.userData.bridgeRepeat ? this.spanUnit : this.unit;
      const mesh=new T.InstancedMesh(shape,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.castShadow=material!==this.marker;
      if(material===this.marker){mesh.name=this.marker.name;mesh.raycast=()=>{};}
      root.add(mesh);
    }
    if(details.length){
      const mesh=new T.InstancedMesh(this.unit,this.bridgeFinish,details.length),color=new T.Color();
      mesh.name='Lana · bridge fascia and metalwork';
      details.forEach(({paint,matrix},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setHex(paint));});
      mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.raycast=()=>{};
      root.add(mesh);
    }
    return root;
  }
  selectRails(eye:T.Frustum,shadows:boolean,sun?:T.Frustum){
    for(const [mesh,rows] of this.railRows){
      if(!rows.length)continue;
      let view=this.railViews.get(mesh);
      if(!view)this.railViews.set(mesh,view=new RailView(mesh));
      view.select(rows,eye,shadows,sun);
    }
  }
  restoreRails(){for(const view of this.railViews.values())view.restore();}
  // Source pieces and bay transforms are immutable. Reuse unchanged slots and
  // upload just the live rows, including any still waiting for a render pass.
  private streamRails(mesh:T.InstancedMesh,rows:readonly RailRow[]){
    const previous=this.railRows.get(mesh);
    let dirty=false;
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(previous?.[i]===row)continue;
      if(row instanceof T.Matrix4)mesh.setMatrixAt(i,row);
      else{
        this.dummy.position.set(row.x,row.y??.03,row.z);
        this.dummy.rotation.set(0,row.yaw-Math.PI/2,0);
        this.dummy.scale.set(row.length/2.6,1,1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i,this.dummy.matrix);
      }
      dirty=true;
    }
    this.railRows.set(mesh,rows);
    mesh.count=rows.length;
    mesh.visible=rows.length>0;
    if(dirty){
      const attr=mesh.instanceMatrix;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,mesh.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  update(viewer:{x:number;z:number},seconds:number,battery=false,night=0){
    if(this.dead||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
    this.ring.update(viewer,battery,night,this.ringSource??this.surfaces);
    this.marker.emissiveIntensity=1.7*T.MathUtils.clamp(night,0,1);
    const moved2=(viewer.x-this.lastX)**2+(viewer.z-this.lastZ)**2;
    const steady=this.lastBattery===battery&&moved2===0;
    // Camera cuts and quality changes must not leave old railings on screen.
    // At rest the bridge queue still drains three cells at a time.
    if(seconds>=this.last&&this.lastBattery===battery){
      if(steady&&!this.pendingBridges)return;
      if(moved2<12*12&&seconds-this.last<.25)return;
    }
    this.last=seconds;this.lastX=viewer.x;this.lastZ=viewer.z;this.lastBattery=battery;this.tick++;
    const distance=(c:Cell)=>Math.hypot(c.x-viewer.x,c.z-viewer.z);
    const selected=this.cells.filter(c=>distance(c)<(battery?650:1100)).sort((a,b)=>distance(a)-distance(b)).slice(0,battery?18:36),keep=new Set(selected);let budget=3;
    this.pendingBridges=false;
    for(const c of selected){
      if(!c.object){
        if(budget>0){budget--;c.object=this.build(c);this.group.add(c.object);}
        else this.pendingBridges=true;
      }
      c.used=this.tick;
    }
    for(const c of this.cells)if(c.object){
      c.object.visible=keep.has(c);
      const d=distance(c);
      c.object.traverse(o=>{
        if(!(o instanceof T.Mesh))return;
        if(o.material===this.bridgeFinish||o.material===this.marker)o.visible=d<(battery?235:410);
        else o.castShadow=!battery&&d<200;
      });
    }
    const cached=this.cells.filter(c=>c.object).sort((a,b)=>a.used-b.used);while(cached.length>48){const c=cached.shift()!;this.release(c);}
    if(steady)return;
    const near:RailPiece[]=[],radius=battery?80:160,limit=battery?320:900;
    const distance2=(r:RailPiece)=>(r.x-viewer.x)**2+(r.z-viewer.z)**2;
    for(let x=Math.floor((viewer.x-radius)/64);x<=Math.floor((viewer.x+radius)/64);x++){
      for(let z=Math.floor((viewer.z-radius)/64);z<=Math.floor((viewer.z+radius)/64);z++){
        const bin=this.railBins.get(`${x}:${z}`);
        if(bin)for(const r of bin)if(distance2(r)<radius*radius)near.push(r);
      }
    }
    // Keep stable bin order unless the instance budget actually requires ranking.
    if(near.length>limit){
      near.sort((a,b)=>distance2(a)-distance2(b));
      near.length=limit;
    }
    const banks:RailPiece[]=[],guards:RailPiece[]=[];
    for(const r of near){
      if(r.river)banks.push(r);
      else if(guards.length<this.mappedGuards.instanceMatrix.count)guards.push(r);
    }
    this.rails.castShadow=this.mappedGuards.castShadow=!battery;
    this.streamRails(this.rails,banks);
    this.streamRails(this.mappedGuards,guards);
    const detail=battery?22:47;
    const close:T.Matrix4[]=[],far:T.Matrix4[]=[];
    for(let i=0;i<this.pedestrianBays.length;i++){
      const matrix=this.bent.get(i)??this.pedestrianBays[i];
      const e=matrix.elements,d2=(e[12]-viewer.x)**2+(e[14]-viewer.z)**2;
      if(d2>=radius*radius)continue;
      (d2<detail*detail?close:far).push(matrix);
    }
    this.streamRails(this.pedestrianMeshes[0],close);
    this.streamRails(this.pedestrianMeshes[1],far);
  }
  private release(cell:Cell){
    cell.object?.traverse(o=>{
      if(o instanceof T.InstancedMesh)o.dispose();
      else if(o instanceof T.Mesh)o.geometry.dispose();
    });
    cell.object?.removeFromParent();cell.object?.clear();cell.object=undefined;
  }
  dispose(){if(this.dead)return;this.dead=true;
    this.ring.dispose();
    this.railViews.clear();
    this.railRows.clear();
    for(const mesh of this.pedestrianMeshes){mesh.geometry.dispose();mesh.dispose();}
    this.pedestrianSteel.dispose();this.pedestrianBays=[];this.pedestrianMeshes=[];
    this.spanUnit.dispose();
    this.cells.forEach(c=>this.release(c));this.rails.dispose();this.mappedGuards.dispose();this.guardGeometry.dispose();this.guardSteel.dispose();this.group.clear();this.group.removeFromParent();this.railGeometry.dispose();this.unit.dispose();this.marker.dispose();this.bridgeFinish.dispose();this.steel.dispose();this.reflectors.dispose();this.surfaces.dispose();this.finishes=undefined;this.cells=[];this.railBins.clear();}
}
