import * as T from 'three';
import {BoulevardPhotoFlowers} from './BoulevardPhotoFlowers';
import {applyDecorativeUrbanFinish} from './decorativeUrbanFinish';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {distanceToPolygon} from '../tirana-landmarks/nativeLocations.mjs';
import {MAPPED_CYCLING,MAPPED_TREES} from '../tirana-city-source/registry.mjs';
import {pavementHeight,SIGNALS} from '../tiranastreets/shared/streetLayout.mjs';
import type {WORLD} from '../tiranastreets/shared/world.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {BOULEVARD_PLANTER_REFERENCE as reference,boulevardPlanterPlacements,boulevardSquares} from './boulevardPlanters.mjs';

function trough() {
  const {length:w,depth:d,height:h}=reference;
  const shape=new T.Shape().moveTo(-w/2,-d/2).lineTo(w/2,-d/2).lineTo(w/2,d/2).lineTo(-w/2,d/2).closePath();
  shape.holes.push(new T.Path().moveTo(-w/2+.075,-d/2+.065).lineTo(-w/2+.075,d/2-.065)
    .lineTo(w/2-.075,d/2-.065).lineTo(w/2-.075,-d/2+.065).closePath());
  const geometry=new T.ExtrudeGeometry(shape,{depth:h-.054,steps:1,bevelEnabled:true,bevelSegments:1,bevelThickness:.018,bevelSize:.018})
    .rotateX(-Math.PI/2).translate(0,.025,0);
  // Meter-based planar UVs on the stock pot only; geometry/normal and
  // bounds remain untouched. Scale is an authored decorative tile size.
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv');
  for(let i=0;i<p.count;i++){
    const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    const xy=ny>=nx&&ny>=nz?[p.getX(i),p.getZ(i)]:nx>=nz?[p.getZ(i),p.getY(i)]:[p.getX(i),p.getY(i)];
    uv.setXY(i,xy[0]/1.4,xy[1]/1.4);
  }
  return geometry;
}

function foliage() {
  const parts:T.BufferGeometry[]=[];
  const put=(g:T.BufferGeometry,color:number)=>{
    const c=new T.Color(color),v=g.getAttribute('position');
    const rgb=new Float32Array(v.count*3);
    for(let i=0;i<v.count;i++)c.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  };
  put(new T.BoxGeometry(1.255,.045,.376).toNonIndexed().translate(0,.385,0),0x514634);
  for(let i=0;i<15;i++){
    const x=(i%8-3.5)*.147,z=(i%2?.102:-.099)+.024*Math.sin(i*5),h=.52+(i%4)*.024;
    put(new T.IcosahedronGeometry(1,0).scale(.115,.073,.101).translate(x,h-.051,z),
      [0x506333,0x677440,0x41552b][i%3]);
    put(new T.IcosahedronGeometry(1,0).scale(.039,.027,.038).translate(x+.022,h+.005,z),
      [0xc74f45,0xebb162,0xdd7b58,0xc45863][i%4]);
  }
  const merged=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return merged;
}

function detailedFoliage() {
  const parts:T.BufferGeometry[]=[];
  const put=(g:T.BufferGeometry,color:number)=>{
    const c=new T.Color(color),v=g.getAttribute('position');
    const rgb=new Float32Array(v.count*3);
    for(let i=0;i<v.count;i++)c.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(g);
  };
  // Thin folded leaves and petal surfaces share the existing instanced
  // planting material. Paired winding keeps both sides visible without
  // enabling a double-sided draw for the whole trough.
  const patch=(points:number[][],faces:number[][],twoSided=true)=>{
    const pos:number[]=[],uv:number[]=[],normal:number[]=[];
    const normals=points.map(()=>new T.Vector3());
    for(const [a,b,c] of faces){
      const u=new T.Vector3().fromArray(points[b]).sub(new T.Vector3().fromArray(points[a]));
      const v=new T.Vector3().fromArray(points[c]).sub(new T.Vector3().fromArray(points[a]));
      u.cross(v);for(const i of [a,b,c])normals[i].add(u);
    }
    normals.forEach(n=>n.normalize());
    const emit=(face:number[],side:number)=>face.forEach(j=>{
      pos.push(...points[j]);uv.push(0,0);normal.push(normals[j].x*side,normals[j].y*side,normals[j].z*side);
    });
    for(const face of faces){emit(face,1);if(twoSided)emit([face[0],face[2],face[1]],-1);}
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    return g;
  };
  const greens=[0x506333,0x677440,0x41552b],flowers=[0xc74f45,0xebb162,0xdd7b58,0xc45863];
  put(new T.BoxGeometry(1.255,.045,.376).toNonIndexed().translate(0,.385,0),0x514634);
  for(let i=0;i<15;i++){
    const x=(i%8-3.5)*.147,z=(i%2?.102:-.099)+.024*Math.sin(i*5),h=.52+(i%4)*.024;
    const base=.4075,top=h+.005,stem=.0035;
    const stemPoints=[
      [x-stem,base,z-stem],[x+stem,base,z-stem],[x+stem,base,z+stem],[x-stem,base,z+stem],
      [x+.022-stem,top,z-stem],[x+.022+stem,top,z-stem],[x+.022+stem,top,z+stem],[x+.022-stem,top,z+stem]
    ];
    put(patch(stemPoints,[[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]],false),0x596b39);
    const cy=h-.051;
    for(let j=0;j<4;j++){
      const angle=i*.71+j*Math.PI*.5,c=Math.cos(angle),s=Math.sin(angle);
      const leaf=(u:number,v:number,y:number)=>[x+u*c-v*s,cy+y,z+(u*s+v*c)*.9];
      const leafBaseY=cy-.037,leafBaseX=x+.022*(leafBaseY-base)/(top-base);
      const points=[[leafBaseX,leafBaseY,z],leaf(.05,-.034,.012),leaf(.095,0,.04),leaf(.05,.034,.012),leaf(.054,0,.028)];
      put(patch(points,[[0,1,4],[1,2,4],[2,3,4],[3,0,4]]),greens[(i+j)%greens.length]);
    }
    const fx=x+.022;
    for(let j=0;j<5;j++){
      const angle=i*.39+j*2*Math.PI/5,c=Math.cos(angle),s=Math.sin(angle);
      const petal=(u:number,v:number,y:number)=>[fx+u*c-v*s,top+y,z+u*s+v*c];
      put(patch([petal(.003,0,0),petal(.022,-.014,.002),petal(.036,0,.009),petal(.022,.014,.002)],[[0,1,2],[0,2,3]]),flowers[i%flowers.length]);
    }
    const center=[[fx,top+.002,z],...[0,1,2,3,4,5].map(j=>[fx+.008*Math.cos(j*Math.PI/3),top,z+.008*Math.sin(j*Math.PI/3)])];
    put(patch(center,[0,1,2,3,4,5].map(j=>[0,j+1,(j+1)%6+1])),0xc6a65b);
  }
  const merged=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return merged;
}

export class BoulevardPlanterLayer {
  readonly group=new T.Group();
  private meshes:T.InstancedMesh[]=[];
  private retired=false;
  private troughSurface?:EnvironmentMaterials;
  private basePlanting?:T.BufferGeometry;
  private highPlanting?:T.BufferGeometry;
  private photoFlowers?:BoulevardPhotoFlowers;
  private manualHighDetail=false;
  private sites:{x:number;z:number;matrix:T.Matrix4}[]=[];
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastRange=0;
  constructor(world:typeof WORLD,options:StreetDetailOptions={}) {
    this.group.name='Tirana: Dëshmorët e Kombit flower troughs';
    const exclude=options.track?ribbonExclusion(options.track):undefined;
    const entries:{id:string;x:number;z:number;yaw:number;square?:boolean}[]=
      boulevardPlanterPlacements(world.roads,MAPPED_CYCLING.segments,exclude);
    if(world.roads.length){
      const nearby=(x:number,z:number)=>z>50&&z<1050&&Math.abs(x-.207*z+14)<45;
      const facades=world.buildings.filter(b=>b.p.some(([x,z])=>nearby(x,z)));
      const trees=MAPPED_TREES.filter(t=>nearby(t.x,t.z));
      const blocked=(x:number,z:number,pad:number)=>!!exclude?.(x,z,pad)||
        SIGNALS.some(s=>Math.hypot(s.x-x,s.z-z)<s.width/2+2.7)||
        trees.some(t=>Math.hypot(t.x-x,t.z-z)<1.45)||
        facades.some(b=>distanceToPolygon(x,z,b.p)<1.2);
      entries.push(...boulevardSquares(world.roads,MAPPED_CYCLING.segments,blocked));
    }
    this.group.userData={reference,count:entries.length,accuracy:'Original model, approximate curb placement'};
    this.group.visible=false;
    if(!entries.length)return;
    const planting=foliage();
    this.basePlanting=planting;
    const troughMaterial=applyDecorativeUrbanFinish(new T.MeshStandardMaterial({color:0xd8cbb2,roughness:.96}),'cast-stone');
    this.troughSurface=new EnvironmentMaterials(true,true);
    this.troughSurface.apply(troughMaterial,'rough_concrete');
    const dummy=new T.Object3D();
    this.sites=entries.map(p=>{
      dummy.position.set(p.x,groundHeight(p.x,p.z)+pavementHeight(p.x,p.z)-.01,p.z);
      dummy.rotation.y=p.yaw;
      if(p.square)dummy.scale.set(.72/reference.length,1,.72/reference.depth);
      else dummy.scale.setScalar(1);
      dummy.updateMatrix();
      return {x:p.x,z:p.z,matrix:dummy.matrix.clone()};
    });
    for (const [g,m] of [
      [trough(),troughMaterial],
      [planting,new T.MeshStandardMaterial({vertexColors:true,roughness:.93})]
    ] as const) {
      const batch=new T.InstancedMesh(g,m,entries.length);
      this.sites.forEach(({matrix},i)=>batch.setMatrixAt(i,matrix));
      batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();
      batch.receiveShadow=true;this.meshes.push(batch);this.group.add(batch);
    }
    this.photoFlowers=new BoulevardPhotoFlowers(this.group,this.meshes[0],this.meshes[1]);
  }
  setManualHighDetail(enabled:boolean){
    if(this.retired||!this.basePlanting||this.meshes.length!==2)return;
    this.manualHighDetail=enabled;
    if(!enabled)this.photoFlowers?.sync(undefined,false);
    if(enabled&&!this.highPlanting)this.highPlanting=detailedFoliage()??undefined;
    const geometry=enabled?this.highPlanting:this.basePlanting;
    const batch=this.meshes[1];
    if(geometry&&batch.geometry!==geometry){
      batch.geometry=geometry;
      batch.computeBoundingSphere();
    }
    if(!enabled&&this.highPlanting){
      this.highPlanting.dispose();
      this.highPlanting=undefined;
    }
  }
  update(viewer?:{x:number;z:number},battery=false) {
    if(this.retired||!viewer||!this.meshes.length)return;
    // Repack only when crossing a small distance band. Two draw batches
    // follow the viewer, including when moving from one end of town to the other.
    const range=battery?85:145;
    if(range!==this.lastRange||Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)>8){
      this.lastX=viewer.x;this.lastZ=viewer.z;this.lastRange=range;
      this.photoFlowers?.sync(undefined,false);
      let n=0;
      for(const p of this.sites){
        if((p.x-viewer.x)**2+(p.z-viewer.z)**2>range*range)continue;
        for(const mesh of this.meshes)mesh.setMatrixAt(n,p.matrix);
        n++;
      }
      this.group.visible=n>0;
      for(const mesh of this.meshes){
        mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
        if(n)mesh.computeBoundingSphere();
      }
    }
    this.photoFlowers?.sync(viewer,this.manualHighDetail&&!battery&&this.group.visible);
  }
  retire(){this.retired=true;this.group.visible=false;this.photoFlowers?.dispose();this.photoFlowers=undefined;}
  dispose(){
    this.retire();
    const geometries=new Set(this.meshes.map(mesh=>mesh.geometry));
    if(this.basePlanting)geometries.add(this.basePlanting);
    if(this.highPlanting)geometries.add(this.highPlanting);
    geometries.forEach(g=>g.dispose());
    this.basePlanting=undefined;this.highPlanting=undefined;
    this.troughSurface?.dispose();this.troughSurface=undefined;
    for(const mesh of this.meshes){(mesh.material as T.Material).dispose();mesh.dispose();}
    this.sites=[];this.meshes=[];this.group.clear();this.group.removeFromParent();
  }
}
