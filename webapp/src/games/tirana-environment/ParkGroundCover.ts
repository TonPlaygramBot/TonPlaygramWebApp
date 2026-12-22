import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { insideRing } from './surfaceCore.mjs';

type Ring = number[][];
export type CoverPatch = { rings: Ring[]; y: number };
type Bounded = CoverPatch & { minX: number; maxX: number; minZ: number; maxZ: number };
const STEP = .68;
const NAMES = ['grass-a','grass-b','grass-c','weed-a'];
const LIMITS = [1550,1550,1550,28];
const BATTERY_LIMITS = [580,580,580,8];
const ASSET = '/assets/tirana-streets/materials/tirana-ground-cover-v1.glb';

function random(x: number, z: number, salt: number) {
  let n = Math.imul(x ^ salt, 0x45d9f3b) ^ Math.imul(z, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function closeToEdge(x: number, z: number, ring: Ring, margin: number) {
  for (let n=0, prev=ring.length-1;n<ring.length;prev=n++) {
    const [a,b]=ring[prev], [c,d]=ring[n], dx=c-a, dz=d-b, sq=dx*dx+dz*dz;
    const t=sq?Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/sq)):0;
    if((x-a-t*dx)**2+(z-b-t*dz)**2<margin*margin)return true;
  }
  return false;
}

/** Upload only currently drawn matrices/colors. A newly visible mesh is
 * still written in full by the placement loop; the inactive tail is never
 * rendered, and the first GL buffer allocation remains unchanged. */
export function flushParkGroundCover(mesh:T.InstancedMesh,count:number){
  mesh.count=count;mesh.visible=!!count;
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    if(!attr)continue;
    attr.clearUpdateRanges();
    if(count){
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  if(count)mesh.computeBoundingSphere();
}

export class ParkGroundCover {
  readonly group=new T.Group();
  private patches: Bounded[]=[];
  private meshes: T.InstancedMesh[]=[];
  private source?: T.Group;
  private loading=false;
  private retired=false;
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastBattery?:boolean;

  constructor(private errors: string[], private blocked: (x:number,z:number,pad:number)=>boolean) {
    this.group.name='Tirana:3D park grass and groundcover';
  }

  add(rings: Ring[][], y: number) {
    for (const polygon of rings) {
      if (!polygon[0]?.length) continue;
      let minX=Infinity, maxX=-Infinity, minZ=Infinity, maxZ=-Infinity;
      for(const [x,z] of polygon[0]){
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
      }
      if(Number.isFinite(minX+maxX+minZ+maxZ))this.patches.push({rings:polygon,y,minX,maxX,minZ,maxZ});
    }
  }

  update(viewer?: {x:number;z:number}, battery=false) {
    if(this.retired||!viewer||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
    const radius=battery?17:28;
    if(!this.meshes.length){
      if(!this.loading&&this.patches.some(p=>p.minX<=viewer.x+radius&&p.maxX>=viewer.x-radius&&p.minZ<=viewer.z+radius&&p.maxZ>=viewer.z-radius)){
        this.loading=true;
        new GLTFLoader().load(ASSET, g=>{
          if(this.retired){this.release(g.scene);return;}
          const models=NAMES.map(n=>g.scene.getObjectByName(n));
          if(!models.every(m=>m instanceof T.Mesh)){this.release(g.scene);this.errors.push('Park ground cover: incomplete model pack');return;}
          this.source=g.scene;
          this.meshes=models.map((m,i)=>{
            const model=m as T.Mesh;
            // Thin leaves transmit light through their backs. A sky-facing
            // component keeps the double-sided cards from reading as black.
            if(model.material instanceof T.MeshStandardMaterial){
              model.material.customProgramCacheKey=()=> 'tirana-park-blades-v1';
              model.material.onBeforeCompile=shader=>{
                shader.fragmentShader=shader.fragmentShader
                  .replace('#include <color_fragment>',`
                    diffuseColor.rgb = .58*diffuseColor.rgb + vec3(.060,.109,.029);
                    #include <color_fragment>`)
                  .replace('#include <normal_fragment_begin>',`
                    #include <normal_fragment_begin>
                    normal = normalize(mix(normal,viewMatrix[1].xyz,.72));`);
              };
            }
            const mesh=new T.InstancedMesh(model.geometry,model.material,LIMITS[i]);
            mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
            mesh.count=0;mesh.receiveShadow=true;this.group.add(mesh);
            return mesh;
          });
        },undefined,()=>{if(!this.retired)this.errors.push('Park ground cover: glTF unavailable');});
      }
      return;
    }
    if(this.lastBattery===battery&&Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<2.3)return;
    this.lastBattery=battery;this.lastX=viewer.x;this.lastZ=viewer.z;
    const nearby=this.patches.filter(p=>p.minX<=viewer.x+radius&&p.maxX>=viewer.x-radius&&p.minZ<=viewer.z+radius&&p.maxZ>=viewer.z-radius);
    const limits=battery?BATTERY_LIMITS:LIMITS, counts=[0,0,0,0], d=new T.Object3D(), tint=new T.Color();
    if(nearby.length)for(let iz=Math.floor((viewer.z-radius)/STEP);iz<=Math.ceil((viewer.z+radius)/STEP);iz++){
      for(let ix=Math.floor((viewer.x-radius)/STEP);ix<=Math.ceil((viewer.x+radius)/STEP);ix++){
        const x=(ix+.12+.76*random(ix,iz,517))*STEP, z=(iz+.12+.76*random(ix,iz,917))*STEP;
        const distance=Math.hypot(x-viewer.x,z-viewer.z);
        if(distance>=radius)continue;
        const chance=random(ix,iz,147), n=chance<.006?3:Math.min(2,Math.floor(random(ix,iz,222)*3));
        if(counts[n]>=limits[n]||(distance>radius*.69&&chance>.58))continue;
        // Keep foliage clear of holes and outer edges even when individual meshes rotate.
        const margin=n===3?.30:.33;
        const patch=nearby.find(p=>x>=p.minX+margin&&x<=p.maxX-margin&&z>=p.minZ+margin&&z<=p.maxZ-margin&&
          insideRing([x,z],p.rings[0])&&!p.rings.slice(1).some(h=>insideRing([x,z],h))&&!p.rings.some(h=>closeToEdge(x,z,h,margin)));
        if(!patch||this.blocked(x,z,margin))continue;
        // Irregular stands and short mown gaps stay fixed as the camera moves.
        const cover=.5+.27*Math.sin(.97*x+.81*z)+.23*Math.cos(1.37*z-.64*x);
        if(n!==3&&random(ix,iz,782)>.41+.75*cover)continue;
        const variation=random(ix,iz,355), fade=Math.min(1,(radius-distance)/5);
        const growth=(.35+.65*cover)*(.65+.55*variation);
        const horizontal=(n===3?1.9+variation:3.7+growth*1.6)*fade;
        d.position.set(x,patch.y-.003,z);d.rotation.y=random(ix,iz,487)*Math.PI*2;
        d.scale.set(horizontal,(n===3?2.6+variation:2.1*growth)*fade,horizontal);d.updateMatrix();
        const brightness=.78+variation*.38;
        tint.setRGB((1.5-.66*cover)*brightness,brightness,.9*brightness);
        this.meshes[n].setMatrixAt(counts[n],d.matrix);
        this.meshes[n].setColorAt(counts[n]++,tint);
      }
    }
    this.meshes.forEach((m,i)=>flushParkGroundCover(m,counts[i]));
  }

  retire(){this.retired=true;}

  private release(root:T.Group){
    const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return;geometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material]){
        materials.add(m);for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);
      }
    });
    for(const g of geometries)g.dispose();for(const m of materials)m.dispose();
    for(const t of textures){t.dispose();const img=t.image;if(typeof ImageBitmap!=='undefined'&&img instanceof ImageBitmap)img.close();}
  }

  dispose(){
    this.retire();for(const m of this.meshes)m.dispose();
    if(this.source)this.release(this.source);
    this.source=undefined;this.meshes=[];this.patches=[];this.group.clear();this.group.removeFromParent();
  }
}
