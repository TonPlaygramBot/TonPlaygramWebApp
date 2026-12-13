import {bridgeRailSections} from './infrastructureCore.mjs';
import * as T from 'three';
import {clearRoadSegment} from '../tiranastreets/shared/streetSafety.mjs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {RAILINGS,MAPPED_ROADSIDE_GUARD_RAILS} from '../tiranastreets/shared/landscape.mjs';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {WATER_PATHS, BED_LEVEL} from './riverGeometry';
import {segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {PEDESTRIAN_RAILS} from './pedestrianRailData.mjs';

// Both LODs stop at the source endpoints. The rail heads, narrow pickets
// and zinc collars share one vertex-colour draw per level.
function pedestrianPanel(close:boolean) {
  const positions:number[]=[],colors:number[]=[];
  const color=new T.Color();
  const part=(x:number,y:number,w:number,h:number,d:number,paint:number,axis:'x'|'y')=>{
    color.setHex(paint);
    const box=new T.BoxGeometry(w,h,d).translate(x,y,0);
    const p=box.attributes.position, n=box.attributes.normal, index=box.index!;
    for(let i=0;i<index.count;i++) {
      const k=index.getX(i);
      // Ends concealed in the frame and feet against paving.
      if(axis==='x'?n.getX(k)!==0:n.getY(k)<0||n.getY(k)>0&&y+h/2<.99)continue;
      positions.push(p.getX(k),p.getY(k),p.getZ(k));
      const shade=.77+.23*p.getY(k);
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
    box.dispose();
  };
  for(const x of [-.481,.481]){
    part(x,.5,.038,1,.073,0x344344,'y');
    if(close) {
      part(x,.121,.037,.091,.096,0x495457,'y');
      part(x,.91,.037,.026,.088,0xc3a66f,'y');
    }
  }
  part(0,.214,.94,.043,.048,0x324345,'x');
  part(0,.961,.946,.064,.077,0x657977,'x');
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
type Cell = {x:number;z:number;roads:Road[];object?:T.Group;used:number};
/** All mapped bridge segments are represented. Street simulation still uses its
 * flat datum: no unverified flyover elevation is applied to a driveable lane. */
type RailPiece=(typeof RAILINGS)[number]&{y?:number};
export class InfrastructureLayer {
  readonly group=new T.Group();
  private surfaces:EnvironmentMaterials;
  private concrete:T.MeshStandardMaterial;
  private paving:T.MeshStandardMaterial;
  private wood:T.MeshStandardMaterial;
  private steel=new T.MeshStandardMaterial({color:0x465352,metalness:.72,roughness:.42});
  private reflectors=new T.MeshStandardMaterial({color:0xd5cbb5,roughness:.35});
  private unit=new T.BoxGeometry(1,1,1);
  private dummy=new T.Object3D();
  private cells:Cell[]=[];
  private rails:T.InstancedMesh;
  private railGeometry:T.BufferGeometry;
  private mappedGuards:T.InstancedMesh;
  private guardGeometry:T.BufferGeometry;
  private guardSteel=new T.MeshStandardMaterial({color:0x8a9292,metalness:.55,roughness:.47});
  private pedestrianSteel=new T.MeshStandardMaterial({vertexColors:true,metalness:.42,roughness:.53});
  private pedestrianBays:T.Matrix4[]=[];
  private pedestrianMeshes:T.InstancedMesh[]=[];
  private dead=false;private last=-Infinity;private tick=0;
  private railBins=new Map<string,RailPiece[]>();
  constructor(loadAssets=true, private blocked?: (x:number,z:number,pad:number)=>boolean){
    this.group.name='Tirana:mapped-bridges-and-roadside-ironwork';
    this.surfaces=new EnvironmentMaterials(loadAssets);
    this.concrete=this.surfaces.create('rough_concrete',0xb7b9b0);
    this.paving=this.surfaces.create('concrete_pavement');
    this.wood=this.surfaces.create('weathered_brown_planks');
    const bins=new Map<string,Cell>();
    const roads=WORLD.roads.filter(r=>r.bridge&&!r.tunnel&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>.2);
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
  private build(cell:Cell){
    const root=new T.Group(),batches=new Map<T.Material,T.Matrix4[]>();
    const box=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>{
      this.dummy.position.set(x,y,z);this.dummy.rotation.set(0,yaw,0);this.dummy.scale.set(w,h,d);this.dummy.updateMatrix();
      if(!batches.has(material))batches.set(material,[]);batches.get(material)!.push(this.dummy.matrix.clone());
    };
    for(const r of cell.roads){
      const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),nx=dz/length,nz=-dx/length;
      const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2,sidewalk=r.walk?.12:1.25,half=r.w/2+sidewalk;
      box(this.concrete,x,-.16,z,half*2,.6,length+.06,yaw);
      if(r.walk)box((r as any).tags?.surface==='wood'?this.wood:this.paving,x,.155,z,r.w,.03,length,yaw);
      for(const side of [-1,1]){
        if(!r.walk)box(this.paving,x+nx*side*(r.w/2+.64),.19,z+nz*side*(r.w/2+.64),1.24,.1,length,yaw);
      }
      for(const rail of bridgeRailSections(r,clearRoadSegment)){
        const [px,pz]=rail.a,[qx,qz]=rail.b;
        if(this.blocked?.((px+qx)/2,(pz+qz)/2,rail.length/2+.08))continue;
        for(const height of [.67,1.32])box(this.steel,(px+qx)/2,height,(pz+qz)/2,.065,.065,rail.length,rail.yaw);
        for(const [x,z] of [rail.a,rail.b])box(this.steel,x,.79,z,.075,1.08,.075,rail.yaw);
        if(rail.index%3===0)box(this.reflectors,px,1.05,pz,.085,.15,.045,rail.yaw);
      }
      const river=WATER_PATHS.find(p=>p.line.slice(1).some((b,i)=>segmentDistance(x,z,p.line[i],b)<p.width/2+8));
      if(river){
        const base=river.lana?BED_LEVEL:-1.55,height=-.46-base;
        for(const t of [.035,.965])box(this.concrete,r.a[0]+dx*t,base+height/2,r.a[1]+dz*t,half*2,height,.7,yaw);
        for(const side of [-1,1])box(this.concrete,x+nx*side*half*.65,-.59,z+nz*side*half*.65,.42,.3,length,yaw);
      }
    }
    for(const [material,matrices] of batches){const mesh=new T.InstancedMesh(this.unit,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.castShadow=true;root.add(mesh);}
    return root;
  }
  update(viewer:{x:number;z:number},seconds:number,battery=false){
    if(this.dead||seconds>=this.last&&seconds-this.last<.25)return;this.last=seconds;this.tick++;
    const distance=(c:Cell)=>Math.hypot(c.x-viewer.x,c.z-viewer.z);
    const selected=this.cells.filter(c=>distance(c)<(battery?650:1100)).sort((a,b)=>distance(a)-distance(b)).slice(0,battery?18:36),keep=new Set(selected);let budget=3;
    for(const c of selected){if(!c.object&&budget-->0){c.object=this.build(c);this.group.add(c.object);}c.used=this.tick;}
    for(const c of this.cells)if(c.object){c.object.visible=keep.has(c);c.object.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=!battery&&distance(c)<200;});}
    const cached=this.cells.filter(c=>c.object).sort((a,b)=>a.used-b.used);while(cached.length>48){const c=cached.shift()!;this.release(c);}
    const near:RailPiece[]=[];const radius=battery?80:160;
    for(let x=Math.floor((viewer.x-radius)/64);x<=Math.floor((viewer.x+radius)/64);x++)for(let z=Math.floor((viewer.z-radius)/64);z<=Math.floor((viewer.z+radius)/64);z++)for(const r of this.railBins.get(`${x}:${z}`)||[])if(Math.hypot(r.x-viewer.x,r.z-viewer.z)<radius)near.push(r);
    near.sort((a,b)=>Math.hypot(a.x-viewer.x,a.z-viewer.z)-Math.hypot(b.x-viewer.x,b.z-viewer.z));
    this.rails.count=this.mappedGuards.count=0;
    for(const r of near.slice(0,battery?320:900)){
      const target=r.river?this.rails:this.mappedGuards;
      if(target.count>=target.instanceMatrix.count)continue;
      this.dummy.position.set(r.x,r.y??.03,r.z);this.dummy.rotation.set(0,r.yaw-Math.PI/2,0);this.dummy.scale.set(r.length/2.6,1,1);this.dummy.updateMatrix();target.setMatrixAt(target.count++,this.dummy.matrix);
    }
    for(const target of [this.rails,this.mappedGuards]){target.instanceMatrix.needsUpdate=true;target.castShadow=!battery;}
    const detail=battery?22:47;
    const [close,far]=this.pedestrianMeshes;
    close.count=far.count=0;
    for(const matrix of this.pedestrianBays){
      const e=matrix.elements,d2=(e[12]-viewer.x)**2+(e[14]-viewer.z)**2;
      if(d2>=radius*radius)continue;
      const target=d2<detail*detail?close:far;
      target.setMatrixAt(target.count++,matrix);
    }
    for(const mesh of this.pedestrianMeshes){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  private release(cell:Cell){cell.object?.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();});cell.object?.removeFromParent();cell.object?.clear();cell.object=undefined;}
  dispose(){if(this.dead)return;this.dead=true;
    for(const mesh of this.pedestrianMeshes){mesh.geometry.dispose();mesh.dispose();}
    this.pedestrianSteel.dispose();this.pedestrianBays=[];this.pedestrianMeshes=[];
    this.cells.forEach(c=>this.release(c));this.rails.dispose();this.mappedGuards.dispose();this.guardGeometry.dispose();this.guardSteel.dispose();this.group.clear();this.group.removeFromParent();this.railGeometry.dispose();this.unit.dispose();this.steel.dispose();this.reflectors.dispose();this.surfaces.dispose();this.cells=[];this.railBins.clear();}
}
