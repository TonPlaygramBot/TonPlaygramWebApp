import {FallingPosts,type Falls} from '../tirana-environment/FixtureFall';
import {shardBins} from './shardBins.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {parkingSurface,parkingSurfaces,syncParkingScan,type ParkingOptions} from './ParkingSurface';
import {signMount} from './signMount.mjs';
import {paintSignAtlas,type Glyph} from './SignArtwork';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {fixtureBase,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {keepInferredTree,keepLampCollider} from '../tirana-environment/fixturePlacement.mjs';
import {keepStaticFixture} from '../tirana-environment/urbanLampRegistry.mjs';
import {directionBase,dressFixture,signalOptics,SIGNAL_MOUNT,SIGN_MOUNT} from './StreetOptics';
import {LitterBinDetail,DUMPSTER_DETAIL} from './LitterBinDetail';
import {LitterBins} from './LitterBins';
import {RECYCLING_DETAIL,updateWasteDetails} from './recyclingDetail';
import {todiWasteRestorations} from './todiWasteRestorations.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import * as T from 'three';
import {applyDecorativeUrbanFinish} from '../tirana-environment/decorativeUrbanFinish';
import {CITY_COMPLETION,type Fixture} from './data.mjs';
import type {CanopyTree} from '../tirana-street-life/canopyRegistry.mjs';
import {bakedParts,bakedMaterial} from './bakedGeometry';
import {MatureTreeLayer,type TreeLayerOptions} from '../tirana-street-life/MatureTreeLayer';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
type Point={x:number;z:number};
type HedgeOwner={readonly hedgeRevision:number;ownsShrub(p:Point & {sourceId?:string}):boolean};
export type SoloSignalPresentation = {
 fixtures:readonly Fixture[];
 phaseAt:(id:string,seconds:number)=>'red'|'amber'|'green'|null;
};
type Nearby<A>=(p:Point,radius:number,limit:number)=>A[];
type Placement=Fixture & {scale?:number} | Point & {kind?:undefined;y?:number;yaw?:number;scale?:number};
type Batch={meshes:T.InstancedMesh[];near:Nearby<Placement>;capacity:number};
const phases=[0xff3628,0xffb62a,0x3ce486];
const darkLens=0x17231e;
const signalLimit=96;

// Normalise the baked root once, then shade the lower leaves in the
// existing batch. Local height keeps the tint stable in all viewing angles.
function prepareShrub(geometry:T.BufferGeometry){
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox!;
 const span=max.y-min.y;
 geometry.translate(0,-min.y,0);
 const position=geometry.getAttribute('position');
 const tint=new T.Uint8BufferAttribute(new Uint8Array(position.count*3),3,true);
 for(let i=0;i<position.count;i++){
  const light=T.MathUtils.smoothstep(position.getY(i)/span,0,.85);
  tint.setXYZ(i,.46+.54*light,.54+.46*light,.50+.44*light);
 }
 geometry.setAttribute('color',tint);
}

/** Source-derived missing city fixtures. Hard visible-instance budgets, one
 * shared sign atlas, and no runtime API calls or per-object texture downloads. */
export class CityCompletionLayer {
 readonly group=new T.Group();
 readonly trees:MatureTreeLayer;
 private readonly litterDetail:LitterBins;
 private readonly dumpsterDetail=new LitterBinDetail(DUMPSTER_DETAIL);
 private readonly recyclingDetail=new LitterBinDetail(RECYCLING_DETAIL);
 private readonly recyclingEnabled:boolean;
 private batches=new Map<string,Batch>();private materials=new Map<string,T.Material>();
 private last=-Infinity;private dead=false;private disposed=false;private dummy=new T.Object3D();
 private signs:T.InstancedMesh;private signTexture:T.CanvasTexture;private glyphs=new Map<string,Glyph>();
 private lenses=signalOptics(signalLimit);private white=parkingSurface();
 private readonly parkingAsphalt?:ParkingOptions['parkingAsphalt'];
 private arrows:T.InstancedMesh;
 private arrowTexture:T.CanvasTexture;
 private bays:Nearby<Point&{yaw:number;w:number;d:number}>;private arrowPoints:Nearby<Point&{yaw:number}>;
 private activeLenses:{id:string;index:number;lit:number;cross:boolean}[]=[];
 private color=new T.Color();
 private readonly paving?:PavingSource;
 binMoves?:ReadonlyMap<string,Point & {y:number}>;
 binRevision=0;
 down?:Falls;
 private falls=new FallingPosts();
 private fallen(p:Placement){
   if(!this.down?.size||!p.kind)return;
   return this.down.get(p.kind==='traffic_signals'?'signal:'+p.id:'post:'+p.kind+':'+p.id);
 }
 private renderedRevision=0;
 private hedgeRevision=-1;
 constructor(options:TreeLayerOptions & ParkingOptions & {standalone?:boolean;careerDetail?:boolean;paving?:PavingSource}={},data=CITY_COMPLETION,private readonly controls?:SoloSignalPresentation, readTree?:(tree:CanopyTree)=>CanopyTree,
   private readonly hedges?:HedgeOwner){
  this.paving=options.paving;
  this.recyclingEnabled=data===CITY_COMPLETION;
  this.litterDetail=new LitterBins(data===CITY_COMPLETION);
  this.group.name='Tirana:mapped-city-completion';
  this.group.add(this.litterDetail.group,this.dumpsterDetail.group,this.recyclingDetail.group);
  const trackExclusion=options.track?ribbonExclusion(options.track):()=>false;
  const exclusion=(x:number,z:number,r:number)=>!pointInUrbanBounds({x,z},r)||trackExclusion(x,z,r);
  const controlPoints=controls?.fixtures||[];
  const restoredWaste=data===CITY_COMPLETION?todiWasteRestorations(data.fixtures,exclusion):[];
  // The standalone catalogue has no UrbanLighting pass.
  const keepFixture=options.standalone?keepLampCollider:keepStaticFixture;
  const reported=options.careerDetail&&data===CITY_COMPLETION?shardBins(WORLD.roads,groundHeight):[];
  const fixtures=[...reported,...restoredWaste,...data.fixtures
    .filter(p=>data!==CITY_COMPLETION||keepFixture(p))
    .filter(p=>!controls||p.kind!=='traffic_signals'||!controlPoints.some(s=>
    s.id===p.id||Math.hypot(s.point[0]-p.point[0],s.point[1]-p.point[1])<9)),...controlPoints]
    .map(signMount)
    .filter(p=>!exclusion(p.x,p.z,p.kind==='waste_container'?1.2:.5));
  const trees=data===CITY_COMPLETION?data.trees.filter(keepInferredTree):data.trees;
  this.trees=new MatureTreeLayer(readTree?trees.map(readTree):trees,options);this.group.add(this.trees.group);
  this.bays=nearbyIndex(parkingSurfaces(data.parking,exclusion));
  this.parkingAsphalt=options.parkingAsphalt;
  this.arrowPoints=nearbyIndex(data.arrows.filter(p=>!exclusion(p.x,p.z,2)));
  const model=(kind:string)=>['speed','stop','give_way','parking'].includes(kind)?'sign_pole':kind==='direction'?'direction_pole':kind;
  for(const name of new Set(fixtures.map(p=>model(p.kind)).concat('shrub'))){
   const capacity=name==='shrub'?220:name==='traffic_signals'?signalLimit:96;
   const meshes=bakedParts(name).map(p=>{
    const paintBin=name==='waste_container'&&p.material==='green';
    const signalPaint=name==='traffic_signals'&&p.material==='dark';
    const materialKey=signalPaint?'signal:hardware':paintBin?'waste_container:blue-painted-steel':p.material;
    if(!this.materials.has(materialKey)){
     const m=bakedMaterial(p.material);
     if(signalPaint){m.vertexColors=true;m.color.setScalar(1);}
     this.materials.set(materialKey,paintBin?applyDecorativeUrbanFinish(m,'blue-painted-steel'):m);
    }
    if(name==='shrub'){
     prepareShrub(p.geometry);
     this.materials.get(materialKey)!.vertexColors=true;
    }
    const mesh=new T.InstancedMesh(dressFixture(name,p.material,p.geometry),this.materials.get(materialKey)!,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=name!=='shrub';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);return mesh;
   });
   this.batches.set(name,{meshes,capacity,near:nearbyIndex(name==='shrub'?data.shrubs.filter(p=>!exclusion(p.x,p.z,1)):fixtures.filter(p=>model(p.kind)===name))});
  }
  const labels=fixtures.filter(p=>['speed','stop','give_way','parking','direction'].includes(p.kind));
  const keys=[...new Set(labels.map(p=>this.key(p)))];
  const canvas=paintSignAtlas(keys,this.glyphs);
  this.signTexture=new T.CanvasTexture(canvas);this.signTexture.colorSpace=T.SRGBColorSpace;this.signTexture.anisotropy=2;
  const material=new T.MeshStandardMaterial({map:this.signTexture,roughness:.52,alphaTest:.2,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});
  material.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec4 instanceAtlas;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv=vMapUv*instanceAtlas.zw+instanceAtlas.xy;\n#endif');
   // Read the same cutout for both faces. The galvanized back keeps the
   // sign outline without reversing the lettering or adding a second draw.
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.24, 0.265, 0.28);');
  };
  material.customProgramCacheKey=()=> 'tirana-completion-signs-v2';
  const geo=new T.PlaneGeometry(1,1);geo.setAttribute('instanceAtlas',new T.InstancedBufferAttribute(new Float32Array(128*4),4));
  this.signs=new T.InstancedMesh(geo,material,128);this.signs.count=0;this.signs.frustumCulled=false;this.group.add(this.signs);
  this.group.add(this.lenses);
  this.group.add(this.white);
  const arrowCanvas=document.createElement('canvas');arrowCanvas.width=128;arrowCanvas.height=256;const ac=arrowCanvas.getContext('2d')!;ac.fillStyle='#f0eee4';ac.beginPath();ac.moveTo(64,8);ac.lineTo(114,90);ac.lineTo(79,81);ac.lineTo(79,242);ac.lineTo(49,242);ac.lineTo(49,81);ac.lineTo(14,90);ac.closePath();ac.fill();
  this.arrowTexture=new T.CanvasTexture(arrowCanvas);this.arrowTexture.colorSpace=T.SRGBColorSpace;
  this.arrows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).rotateY(Math.PI),new T.MeshStandardMaterial({map:this.arrowTexture,alphaTest:.4,roughness:.95,polygonOffset:true,polygonOffsetFactor:-3}),160);this.arrows.count=0;this.arrows.frustumCulled=false;this.arrows.receiveShadow=true;this.group.add(this.arrows);
  this.group.userData={source:data.source,trees:trees.length,fixtures:fixtures.length,parkingAreas:data.parking.length,accuracy:'Mapped locations; authored models and estimated bay layout. See source coverage report.'};
 }
 private key(p:Fixture){return p.kind+'|'+(p.text||'');}
 private matrix(x:number,y:number,z:number,yaw=0,sx=1,sy=1,sz=1){this.dummy.position.set(x,y,z);this.dummy.rotation.set(0,yaw,0);this.dummy.scale.set(sx,sy,sz);this.dummy.updateMatrix();return this.dummy.matrix;}
 private updateSignalLenses(seconds:number){
  const cycle=((seconds%48)+48)%48;
  let changed=false;
  for(const lens of this.activeLenses){
   let lit:number;
   if(this.controls){
    // Solo uses the braking timer. Unbound mapped casings stay dark.
    const phase=this.controls.phaseAt(lens.id,seconds);
    lit=phase==='red'?0:phase==='amber'?1:phase==='green'?2:-1;
   }else{
    // Two cardinal phases with a two-second all-red interval after each.
    const local=lens.cross?(cycle+24)%48:cycle;
    lit=local<19?2:local<22?1:0;
   }
   if(lit===lens.lit)continue;
   lens.lit=lit;changed=true;
   for(let k=0;k<3;k++)this.lenses.setColorAt(lens.index+k,this.color.setHex(k===lit?phases[k]:darkLens));
  }
  if(changed&&this.lenses.instanceColor)this.lenses.instanceColor.needsUpdate=true;
 }
 update(seconds:number,viewer?:Point,battery=false,treeCamera?:T.Camera){
  if(this.dead||!viewer)return;
  this.trees.update(seconds,viewer,battery,false,treeCamera);
  const refresh=this.falls.refresh(this.down)||seconds<this.last||seconds-this.last>=.25;
  if(refresh)this.falls.clear();
  else this.falls.tick(seconds);
  const revision=this.hedges?.hedgeRevision??0;
  const moved=!!this.binMoves?.size, binsDirty=this.binRevision!==this.renderedRevision;
  this.renderedRevision=this.binRevision;
  const plantsDirty=revision!==this.hedgeRevision;
  if(!refresh&&!plantsDirty&&!binsDirty){this.updateSignalLenses(seconds);return;}
  this.hedgeRevision=revision;
  if(refresh)this.last=seconds;
  const radius=battery?110:210;
  // Each fixture has one support height for all its material batches,
  // label, signal lenses and replacement GLB. Never mutate source rows.
  const mounted=new Map<Placement,number>();
  let boards=battery?64:128;
  for(const [name,b] of this.batches){
   // Stream-in can precede the next fixture tick. Refresh just the
   // plants on that frame, keeping the other batches on their own clock.
   if(!refresh&&!(plantsDirty&&name==='shrub')&&!(binsDirty&&name==='waste_container'))continue;
   const owner=name==='shrub'?this.hedges:undefined;
   const isBoard=name==='sign_pole'||name==='direction_pole';
   const limit=battery?Math.min(b.capacity,40):b.capacity;
   // Filter before applying the 40/220 visible shrub cap. A hidden
   // sample must not consume a slot needed by its visible neighbour.
   const points=b.near(viewer,radius,owner?Infinity:isBoard?Math.min(limit,boards):limit);let n=0;
   if(name==='waste_container'&&moved)for(let i=0;i<points.length;i++){
    const p=points[i],q=p.kind&&this.binMoves?.get(p.id);
    if(q)points[i]={...p,x:q.x,z:q.z,y:q.y};
   }
   if(isBoard)boards-=points.length;
   if(name!=='shrub')for(const p of points)mounted.set(p,p.kind==='direction'
    ?directionBase(this.paving,p.x,p.z,p.yaw,p.y)
    :fixtureBase(this.paving,p.x,p.z,p.y??.065));
   const upgraded=name==='waste_container'?updateWasteDetails(points,viewer,battery,this.recyclingEnabled,this.dumpsterDetail,this.recyclingDetail,mounted):name==='litter_bin'?this.litterDetail.update(points,viewer,battery,mounted):undefined;
   // Baked small bins start at +8 cm. Both wheeled meshes start at +1.5 cm.
   const toe=name==='litter_bin' ? .08 : name==='waste_container' ? .015 : 0;
   for(const p of points){
    if(n>=limit)break;
    if(owner?.ownsShrub(p)||upgraded?.has(p))continue;
    const scale=p.scale||1;
    // Shrub roots meet the terrain underneath the decorative grass.
    const y=(mounted.get(p)??p.y??groundHeight(p.x,p.z))-toe*scale;
    const m=this.matrix(p.x,y,p.z,p.yaw||0,scale,scale,scale);
    const fallen=this.fallen(p);
    for(const mesh of b.meshes){
      if(fallen)this.falls.bind(mesh,n,m,p,y,fallen,seconds);
      else mesh.setMatrixAt(n,m);
    }
    n++;
   }
   for(const mesh of b.meshes){mesh.count=n;mesh.visible=n>0;mesh.castShadow=!battery&&name!=='shrub';mesh.instanceMatrix.needsUpdate=true;}
  }
  if(!refresh){this.updateSignalLenses(seconds);return;}
  this.signs.count=0;this.lenses.count=0;this.activeLenses.length=0;
  const uv=this.signs.geometry.getAttribute('instanceAtlas') as T.InstancedBufferAttribute;
  // Draw faces from the exact pole batches. A second, shared nearest-N
  // query could displace lenses with unrelated bins and street lamps.
  for(const [p,y] of mounted){
   if(p.kind===undefined)continue;
   const fallen=this.fallen(p);
   const glyph=this.glyphs.get(this.key(p));
   if(glyph!==undefined){const n=this.signs.count++,large=p.kind==='direction';
    const {depth,height,width,heightSpan}=large?SIGN_MOUNT.direction:SIGN_MOUNT.small;
    const m=this.matrix(p.x+Math.sin(p.yaw)*depth,y+height,p.z+Math.cos(p.yaw)*depth,p.yaw,width,heightSpan,1);
    if(fallen)this.falls.bind(this.signs,n,m,p,y,fallen,seconds);
    else this.signs.setMatrixAt(n,m);
    uv.setXYZW(n,glyph.u,glyph.v,glyph.w,glyph.h);
   }
   if(p.kind==='traffic_signals'&&!fallen){
    this.activeLenses.push({id:p.id,index:this.lenses.count,lit:-2,cross:Math.abs(Math.sin(p.yaw))>.707});
    const {height,step,depth}=SIGNAL_MOUNT;
    for(let k=0;k<3;k++){
     const n=this.lenses.count++;
     this.lenses.setMatrixAt(n,this.matrix(p.x+Math.sin(p.yaw)*depth,y+height-k*step,p.z+Math.cos(p.yaw)*depth,p.yaw));
    }
   }
  }
  this.updateSignalLenses(seconds);
  this.signs.instanceMatrix.needsUpdate=true;uv.needsUpdate=true;this.lenses.instanceMatrix.needsUpdate=true;
  this.white.count=0;
  for(const p of this.bays(viewer,radius,battery?90:240)){
   this.white.setMatrixAt(this.white.count++,this.matrix(p.x,.081,p.z,p.yaw,p.w,1,p.d));
  }
  if(this.white.count)syncParkingScan(this.white.material,this.parkingAsphalt?.());
  this.white.instanceMatrix.needsUpdate=true;
  this.arrows.count=0;for(const p of this.arrowPoints(viewer,radius,battery?55:160))this.arrows.setMatrixAt(this.arrows.count++,this.matrix(p.x,.111,p.z,p.yaw,1.1,1,3.5));this.arrows.instanceMatrix.needsUpdate=true;
  this.group.userData.visible={fixtures:mounted.size,bays:this.white.count,arrows:this.arrows.count};
 }
 retire(){this.dead=true;this.trees.retire();}
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.retire();this.trees.dispose();this.litterDetail.dispose();this.dumpsterDetail.dispose();this.recyclingDetail.dispose();
  for(const b of this.batches.values())for(const m of b.meshes){m.dispose();m.geometry.dispose();}
  this.materials.forEach(m=>m.dispose());
  this.lenses.material.map?.dispose();
  for(const m of [this.signs,this.lenses,this.white,this.arrows]){
   m.dispose();m.geometry.dispose();(m.material as T.Material).dispose();
  }
  this.signTexture.dispose();this.arrowTexture.dispose();this.group.clear();this.group.removeFromParent();
 }
}
