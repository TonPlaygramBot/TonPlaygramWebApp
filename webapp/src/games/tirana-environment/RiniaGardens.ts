import * as T from 'three';
import { LANDMARK_DATA } from '../tirana-city-source/landmarkData.mjs';
import { GardenSurface } from '../tirana-landmarks/UrbanJunctionDetails';
import { BENCHES } from '../tirana-neighbourhood/benchSites.mjs';
import { RINIA_BEDS, RINIA_PONDS, RINIA_SEATS, type RiniaBed } from './riniaGardens.mjs';

type Blocked = (x:number, z:number, radius:number) => boolean;
type V = [number,number,number];
type Viewer = {x:number; z:number};
const tau = Math.PI * 2;
const flowers = [0xe54632,0xffeab4,0xa795db];

// A low clipped border with a dark soil line and individual rosettes.
// Local coordinates span one metre, scaled to each measured gap at upload.
function nursery() {
  const bed=new GardenSurface(), blades=new GardenSurface(), blooms=new GardenSurface();
  for(let i=0;i<12;i++){
    const rim=(j:number,y:number,k:number):V=>{
      const a=j*tau/12;
      const shape=(v:number)=>Math.sign(v)*Math.pow(Math.abs(v),.58);
      return [.49*k*shape(Math.cos(a)),y,.49*k*shape(Math.sin(a))];
    };
    bed.face(rim(i,.018,.99),rim(i+1,.018,.99),rim(i+1,.16,1),rim(i,.16,1),0x8e8474);
    bed.face(rim(i,.16,1),rim(i+1,.16,1),rim(i+1,.16,.91),rim(i,.16,.91),0xd6cbb1);
    bed.face(rim(i,.16,.91),rim(i+1,.16,.91),rim(i+1,.308,.81),rim(i,.308,.81),i%3?0x395d30:0x456d37);
    bed.triangle(rim(i,.308,.81),rim(i+1,.308,.81),[0,.385,0],0x4e723d,0x8d9e52);
  }
  for(let j=0;j<13;j++){
    const a=j*2.399963,length=Math.sqrt(j/13);
    const x=.366*length*Math.cos(a),z=.317*length*Math.sin(a);
    const y=.51+.064*Math.cos(j*4)-.068*length;
    for(let i=0;i<7;i++){
      const u=i*tau/7+a,dx=Math.cos(u),dz=Math.sin(u);
      blades.triangle([x-.036*dz,.27,z+.069*dx],[x+.036*dz,.27,z-.069*dx],
        [x+.115*dx,y-.053+.044*Math.sin(i),z+.139*dz],0x21452b,i%2?0x718c43:0x9cb654);
    }
    const point=(angle:number,r:number,h:number):V=>
      [x+Math.cos(angle)*r,y+h+Math.cos(angle)*r*.46,z+Math.sin(angle)*r*1.75];
    for(let i=0;i<5;i++){
      const u=i*tau/5+a, left=point(u-.63,.033,.007), right=point(u+.63,.033,.007);
      const outer=point(u,.049,.018),heart:V=[x,y, z];
      blooms.triangle(left,heart,outer,0xd6bcb1,0xffffff);
      blooms.triangle(heart,right,outer,0xf5e4d5,0xffffff);
    }
    blades.triangle(point(0,.015,.012),point(2.1,.015,.012),point(4.2,.015,.012),0xffc841,0xf8b739);
  }
  return [bed,blades,blooms];
}

// Trim detail on existing seat-pad tops only. A second scalar marks the
// known tile top; pond rims, foundations and the path itself remain intact.
function benchFlagMaterial(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
  const p=mesh.geometry.getAttribute('position');
  const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i+=6){
    if([0,1,2,3,4,5].some(j=>Math.abs(p.getY(i+j)-.083)>.0001))continue;
    // Each original flag is a quad with corners A B C / C D A.
    // Match its actual edges (including diagonal benches) in metres.
    const a=i,b=i+1,c=i+2;
    const w=Math.hypot(p.getX(c)-p.getX(b),p.getZ(c)-p.getZ(b));
    const h=Math.hypot(p.getX(b)-p.getX(a),p.getZ(b)-p.getZ(a));
    uv.set([0,0,0,h,w,h,w,h,w,0,0,0],i*2);
  }
  mesh.geometry.setAttribute('riniaFlagMetres',new T.BufferAttribute(uv,2));
  mesh.material.customProgramCacheKey=()=> 'rinia-bench-flag-grain-v1';
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
       attribute vec2 riniaFlagMetres;
       varying vec2 vRiniaFlag;
       varying vec2 vRiniaStone;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
       vRiniaFlag=riniaFlagMetres;
       vRiniaStone=position.xz;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
       varying vec2 vRiniaFlag;
       varying vec2 vRiniaStone;
       float riniaFlagHash(vec2 p){
         p=fract(p*vec2(.1031,.11369));
         return fract(dot(p,p.yx+19.19)*(p.x+p.y)*17.7);
       }`)
      .replace('#include <color_fragment>',`#include <color_fragment>
       vec2 dx=dFdx(vRiniaFlag),dy=dFdy(vRiniaFlag);
       vec2 span=max(abs(dx),abs(dy));
       float flagActive=step(.00000001,abs(dx.x*dy.y-dx.y*dy.x));
       float px=max(span.x,span.y);
       if(flagActive>.5 && px<.055){
        // Fine limestone pits and warmer mineral grains; fade before
        // aliasing, keeping flag joints and bench feet unchanged.
        vec2 stone=vRiniaStone*56.;
        vec2 cell=floor(stone);
        float seed=riniaFlagHash(cell);
        vec2 centre=vec2(seed,riniaFlagHash(cell+17.1))*.58+.21;
        float pore=(1.-smoothstep(.10,.34,length(fract(stone)-centre)))*
                   (1.-smoothstep(.008,.031,px));
        float patina=(riniaFlagHash(floor(vRiniaStone*4.0))-.5)*.08;
        // Bevel highlighted at the original lower/left tile edges.
        float rim=1.-smoothstep(.003,.020+px,min(vRiniaFlag.x,vRiniaFlag.y));
        float detail=1.-smoothstep(.028,.055,px);
        diffuseColor.rgb*=1.+detail*(patina+.14*rim+(seed-.63)*.36*pore);
       }`);
  };
}

/** Thin, jointed stone flags frame the outside of Taivani. The two smaller
 * ponds receive an inward edging only where their mapped rim clears paths. */
function hardscape(blocked?:Blocked,shadedFlags=false) {
  const stone=new GardenSurface();
  let pieces=0;
  for(const [id,ring] of [[233519336,LANDMARK_DATA.fountain.p],...RINIA_PONDS] as [number,number[][]][]){
    const main=id===233519336;
    const cx=ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
    const cz=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
    if(blocked?.(cx,cz,Math.max(...ring.map(p=>Math.hypot(p[0]-cx,p[1]-cz)))+2)) continue;
    for(let i=0;i<ring.length;i++){
      // The game widens the two footways crossing the north ends.
      if((id===1089190509&&i<6)||(id===1089190511&&(i<2||i>=17)))continue;
      const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length];
      const count=Math.ceil(Math.hypot(u-x,v-z)/1.19);
      const height=main?.108:.274;
      const at=(t:number,k:number,h=height):V=>[cx+(x+(u-x)*t-cx)*k,h,cz+(z+(v-z)*t-cz)*k];
      const inner=main?1.002:.925, outer=main?1.022:1;
      for(let j=0;j<count;j++){
        const a=(j+.01)/count, b=(j+.99)/count;
        stone.face(at(a,inner),at(b,inner),at(b,outer),at(a,outer),[(0xd2c7b2),0xc6beac,0xbbb5a6][(j+i)%3]);
        stone.face(at(a,outer),at(b,outer),at(b,outer,.01),at(a,outer,.01),0x85796a);
        if(!main)stone.face(at(a,inner),at(b,inner),at(b,inner,.02),at(a,inner,.02),0x777068);
        pieces++;
      }
    }
  }
  // Keep the joints clear of the supports at ±.615 m. The paving shares
  // the exact rotation of the bench instance, including at diagonal paths.
  const columns=[-1.215,-.7,0,.7,1.215];
  const corners=[[-1.21,-.635],[-1.21,.635],[1.21,.635],[1.21,-.635]];
  for(const [id,x,z] of RINIA_SEATS){
    const seat=BENCHES.find(row=>row[0]===id);
    if(!seat)continue;
    const c=Math.cos(seat[3]),s=Math.sin(seat[3]);
    // On the southern path the closest seat centre is .22 m from the
    // walkway edge. Leave .205 m of paving in front, towards local -Z.
    const offset=z>394?.43:0;
    if(blocked?.(x,z,Math.max(1.47,Math.hypot(1.21,.635+offset))))continue;
    const at=(u:number,v:number,y=.083):V=>[x+c*u+s*(v+offset),y,z-s*u+c*(v+offset)];
    // Recessed stone bed closes the exposed perimeter and the ten-mm joints.
    const bed=corners.map(([u,v])=>at(u,v,.074));
    stone.face(bed[0],bed[1],bed[2],bed[3],0x8d8579);
    for(let i=0;i<4;i++){
      const [a,b]=corners[i],[u,v]=corners[(i+1)%4];
      stone.face(at(a,b,.01),at(u,v,.01),at(u,v),at(a,b),0x988f80);
    }
    for(let j=0;j<4;j++)for(let i=0;i<2;i++){
      const a=columns[j]+.005,b=columns[j+1]-.005,v=-.635+i*.64;
      stone.face(at(a,v),at(a,v+.63),at(b,v+.63),at(b,v),
        (j+i)%2?0xbfb7a7:0xcfc8ba);
      pieces++;
    }
  }
  if(!pieces)return;
  const paving=stone.build('Rinia:pond-and-bench-paving');
  if(shadedFlags)benchFlagMaterial(paving);
  return paving;
}

type Instance = { bed:RiniaBed; distance:number };

/** All three vegetation batches reuse the same transforms. Detailed blooms
 * and leaves only enter the near budget on movement or a quality change. */
export class RiniaGardens {
  readonly group=new T.Group();
  private rows:Instance[]=[];
  private batches:T.InstancedMesh[]=[];
  private readonly pose=new T.Object3D();
  private readonly tint=new T.Color();
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastBattery?:boolean;
  private loaded=false;
  private dead=false;

  constructor(private blocked?:Blocked,private shadedFlags=false) {
    this.group.name='Parku Rinia · Taivani gardens';
  }

  private build() {
    this.loaded=true;
    const stones=hardscape(this.blocked,this.shadedFlags);
    if(stones)this.group.add(stones);
    for(const bed of RINIA_BEDS){
      const [,x,z,,length,width]=bed;
      if(!this.blocked?.(x,z,Math.hypot(length,width)/2+.12))this.rows.push({bed,distance:0});
    }
    if(!this.rows.length)return;
    const names=['Rinia:clipped-borders','Rinia:rosettes','Rinia:flowers'];
    this.batches=nursery().map((source,i)=>{
      const {geometry,material}=source.build(names[i]);
      const mesh=new T.InstancedMesh(geometry,material,Math.min(this.rows.length,i===0?260:110));
      mesh.name=names[i];
      mesh.receiveShadow=true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.group.add(mesh);
      return mesh;
    });
  }

  update(viewer:Viewer,battery=false) {
    if(this.dead)return;
    this.group.visible=Math.hypot(viewer.x+54,viewer.z-302)<(battery?202:304);
    if(!this.group.visible)return;
    if(!this.loaded)this.build();
    if(!this.rows.length || (this.lastBattery===battery&&Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<5))return;
    this.lastX=viewer.x; this.lastZ=viewer.z; this.lastBattery=battery;
    for(const row of this.rows)row.distance=(row.bed[1]-viewer.x)**2+(row.bed[2]-viewer.z)**2;
    this.rows.sort((a,b)=>a.distance-b.distance);
    const [borders,leaves,petals]=this.batches;
    let near=0, visible=0;
    for(const {bed,distance} of this.rows){
      if(distance>(battery?84:135)**2||visible>=(battery?118:260))break;
      const [,x,z,a,w,d,palette]=bed;
      this.pose.position.set(x,0,z);
      this.pose.scale.set(w,1+.062*Math.sin(x+z),d);
      this.pose.rotation.y=-a;
      this.pose.updateMatrix();
      borders.setMatrixAt(visible++,this.pose.matrix);
      if(distance>(battery?32:62)**2||near>=(battery?36:110))continue;
      leaves.setMatrixAt(near,this.pose.matrix);
      petals.setMatrixAt(near,this.pose.matrix);
      petals.setColorAt(near++,this.tint.setHex(flowers[palette]));
    }
    for(const batch of this.batches){
      batch.count=batch===borders?visible:near;
      batch.visible=batch.count>0;
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
      if(batch.visible)batch.computeBoundingSphere();
    }
  }

  dispose() {
    if(this.dead)return;
    this.dead=true;
    this.group.traverse(obj=>{
      if(obj instanceof T.Mesh){
        if(obj instanceof T.InstancedMesh)obj.dispose();
        obj.geometry.dispose();(obj.material as T.Material).dispose();
      }
    });
    this.group.clear();this.group.removeFromParent();
    this.batches=[];this.rows=[];
  }
}
